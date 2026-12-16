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

# 1. Backend (Django API) in its own window, unless it is already running.
$apiUp = $false
try { Invoke-WebRequest -UseBasicParsing "http://127.0.0.1:8000/healthz" -TimeoutSec 2 | Out-Null; $apiUp = $true } catch { }
if (-not $apiUp) {
    Write-Host "Starting the backend on http://127.0.0.1:8000 ..." -ForegroundColor Cyan
    Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$backend'; & '$python' manage.py runserver 8000"
} else {
    Write-Host "Backend is already running." -ForegroundColor Green
}

# 2. Frontend: decide whether a new production build is needed.
Set-Location $frontend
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
npm run start
