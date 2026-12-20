# Starts Cortix in fast production mode: backend in its own window, frontend here, then opens the browser.
# Rebuilds the frontend only when code changed since the last build (or when `npm run dev` touched the build).
# Usage: double-click start-cortix.bat in the project folder (or run this file in PowerShell).

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$backend = Join-Path $root "backend"
$frontend = Join-Path $root "frontend"
$python = Join-Path $root ".venv\Scripts\python.exe"

if (-not (Test-Path $python)) {
    Write-Host "Python virtual environment not found: $python" -ForegroundColor Red
    Write-Host "Follow README step 2 (create .venv and install backend packages) first." -ForegroundColor Red
    exit 1
}

# Stop if something already uses port 3000 (for example a running `npm run dev`).
$busy = Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue
if ($busy) {
    Write-Host "Port 3000 is already in use. Stop the running frontend (Ctrl+C in its window) and try again." -ForegroundColor Yellow
    exit 1
}

# Phones and other computers on the same Wi-Fi open http://<this laptop's IP>:3000. Django only accepts a login from
# an origin it trusts, so add this laptop's current network addresses to the origins from .env (the IP can change).
$lanIps = @(Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue |
    Where-Object { $_.IPAddress -notlike "127.*" -and $_.IPAddress -notlike "169.254.*" } |
    Select-Object -ExpandProperty IPAddress -Unique)
$trusted = "http://localhost:3000,http://localhost:8080"
$envFile = Join-Path $root ".env"
if (Test-Path $envFile) {
    $line = Get-Content $envFile | Where-Object { $_ -match '^\s*CSRF_TRUSTED_ORIGINS\s*=' } | Select-Object -Last 1
    if ($line) { $trusted = ($line -split '=', 2)[1].Trim().Trim('"').Trim("'") }
}
$origins = @($trusted -split ',' | ForEach-Object { $_.Trim() } | Where-Object { $_ })
$origins += $lanIps | ForEach-Object { "http://$($_):3000" }
$env:CSRF_TRUSTED_ORIGINS = (($origins | Select-Object -Unique) -join ',')

# Security: never show Django's debug pages (code, file paths, settings) - the site is reachable from other devices
# on the Wi-Fi. This overrides DEBUG=true in .env for this window only; .env itself is not changed.
$env:DEBUG = "false"

# 0. Database: apply schema updates that came with new code (new tables or columns). Migrations need the
#    migrator role; the variable is removed again so the backend itself runs with the normal, restricted role.
Write-Host "Checking the database for updates ..." -ForegroundColor Cyan
Push-Location $backend
$env:DJANGO_DB_ROLE = "migrator"
& $python manage.py migrate --noinput
$migrated = ($LASTEXITCODE -eq 0)
Remove-Item Env:DJANGO_DB_ROLE -ErrorAction SilentlyContinue
Pop-Location
if (-not $migrated) {
    Write-Host "The database update failed (see the error above). Is PostgreSQL running?" -ForegroundColor Red
    exit 1
}

# 1. Backend (Django API) in its own window, unless it is already running.
$apiUp = $false
try { Invoke-WebRequest -UseBasicParsing "http://127.0.0.1:8000/healthz" -TimeoutSec 2 | Out-Null; $apiUp = $true } catch { }
if (-not $apiUp) {
    Write-Host "Starting the backend on http://127.0.0.1:8000 ..." -ForegroundColor Cyan
    Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$backend'; & '$python' manage.py runserver 8000"
} else {
    Write-Host "Backend is already running." -ForegroundColor Green
    if ($lanIps) {
        Write-Host "To log in from a phone, close the backend window and start again (it must pick up this laptop's IP)." -ForegroundColor Yellow
    }
}

# 2. Frontend: install packages when package-lock.json changed (e.g. a security update), then decide whether a new
#    production build is needed.
Set-Location $frontend
$installedLock = Join-Path $frontend "node_modules\.package-lock.json"
$lockFile = Join-Path $frontend "package-lock.json"
if (-not (Test-Path $installedLock) -or (Get-Item $lockFile).LastWriteTime -gt (Get-Item $installedLock).LastWriteTime) {
    Write-Host "Installing updated frontend packages ..." -ForegroundColor Cyan
    npm install --no-audit --no-fund
    if ($LASTEXITCODE -ne 0) {
        Write-Host "npm install failed. Check the internet connection and run this again." -ForegroundColor Red
        exit 1
    }
}
$buildIdFile = Join-Path $frontend ".next\BUILD_ID"
$needBuild = $true
if (Test-Path $buildIdFile) {
    $built = (Get-Item $buildIdFile).LastWriteTime
    $sources = @()
    $sources += Get-ChildItem -Path (Join-Path $frontend "src") -Recurse -File -ErrorAction SilentlyContinue
    $sources += Get-ChildItem -Path (Join-Path $frontend "public") -Recurse -File -ErrorAction SilentlyContinue
    $sources += Get-ChildItem -Path $frontend -File | Where-Object { $_.Name -in @("package.json", "package-lock.json", "next.config.ts", "postcss.config.mjs", "tsconfig.json") }
    $newestSource = $sources | Sort-Object LastWriteTime -Descending | Select-Object -First 1
    # `npm run dev` rewrites the manifests in .next; a production start on top of that can break.
    $devTouched = Get-ChildItem -Path (Join-Path $frontend ".next") -File | Where-Object { $_.LastWriteTime -gt $built.AddMinutes(2) }
    if ((-not $newestSource -or $newestSource.LastWriteTime -le $built) -and -not $devTouched) { $needBuild = $false }
}

if ($needBuild) {
    Write-Host "Building the frontend for production (takes 1-3 minutes, only after code changes) ..." -ForegroundColor Cyan
    npm run build
    if ($LASTEXITCODE -ne 0) {
        Write-Host "Frontend build failed. Fix the error above and run this again." -ForegroundColor Red
        exit 1
    }
} else {
    Write-Host "Using the existing production build (no code changes)." -ForegroundColor Green
}

# 3. Open the browser as soon as the site answers, then run the frontend in this window.
Start-Job -ScriptBlock {
    for ($i = 0; $i -lt 90; $i++) {
        try {
            Invoke-WebRequest -UseBasicParsing "http://localhost:3000" -TimeoutSec 2 | Out-Null
            Start-Process "http://localhost:3000"
            break
        } catch { Start-Sleep -Seconds 1 }
    }
} | Out-Null

Write-Host "Cortix is starting on http://localhost:3000  (press Ctrl+C to stop)" -ForegroundColor Green
foreach ($ip in $lanIps) { Write-Host "  On a phone on the same Wi-Fi: http://$($ip):3000" -ForegroundColor Green }
npm run start
