<div align="center">

# 🧠 Cortix Enterprise AI

### **Ask Questions in Plain Language. Clean Data Visually. Predict What Happens Next.**

*An all-in-one, privacy-first **Enterprise AI & Data Intelligence Platform** — combining Conversational BI, Visual ETL Pipelines, No-Code Machine Learning, Multilingual Document OCR/RAG, Customer & Product 360, and Governed Automation under one roof.*

<br/>

[![Python 3.12](https://img.shields.io/badge/Python-3.12-3776AB?style=for-the-badge&logo=python&logoColor=white)](backend/requirements.txt)
[![Django 5.2](https://img.shields.io/badge/Django-5.2%20%2B%20DRF-092E20?style=for-the-badge&logo=django&logoColor=white)](backend/)
[![Next.js](https://img.shields.io/badge/Next.js-App%20Router%20%2B%20TS-000000?style=for-the-badge&logo=nextdotjs&logoColor=white)](frontend/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16%2F17%20%2B%20FORCE%20RLS-336791?style=for-the-badge&logo=postgresql&logoColor=white)](docs/MULTI_TENANCY_DESIGN.md)
[![Google Gemini](https://img.shields.io/badge/AI-Google%20Gemini%20%2B%20Local%20ML-4285F4?style=for-the-badge&logo=googlegemini&logoColor=white)](docs/AI_ARCHITECTURE.md)
[![AI Privacy](https://img.shields.io/badge/AI%20Policy-Privacy--First%20(synthetic__only)-16A34A?style=for-the-badge)](docs/AI_ARCHITECTURE.md)
[![Starter Infra](https://img.shields.io/badge/Starter%20Infra-PostgreSQL%20Only-16A34A?style=for-the-badge)](docs/RUN_GUIDE.md)

<br/>

[✨ Why Cortix](#why-cortix) ·
[🛡️ Enterprise Trust](#enterprise-trust) ·
[🏗️ Architecture](#architecture) ·
[🧩 10 Modules](#modules) ·
[🆚 Comparison](#comparison) ·
[💰 Low Cost](#low-cost) ·
[🚀 Run Guide](#run-guide)

</div>

---

## 🎯 What Is Cortix Enterprise AI?

Every growing company sits on valuable data scattered across **Excel/CSV sheets, business databases, CRM records, and PDF documents**. Yet turning that raw data into reliable daily decisions usually forces companies to buy **4–5 expensive software tools** and wait on technical specialists for every report.

**Cortix Enterprise AI replaces that entire fragmented stack with one intuitive, secure platform:**

* 💬 **Ask Business Questions Without SQL:** Managers type plain questions (e.g., *"Show total monthly revenue by region"*), see transparent SQL + charts + AI insights in seconds, and pin live widgets to dashboards.
* 🧹 **Clean Messy Data Without Coding:** Analysts drag-and-drop visual ETL steps to remove duplicates, filter outliers, fill missing values, and track data quality (`0–100` score).
* 🤖 **Predict Future Outcomes With No-Code ML:** Build, explain (SHAP), deploy, and monitor churn or forecasting models directly from the UI — plus serve live predictions via built-in Playground and REST API.
* 📄 **Search Scanned PDFs & Policies (`OCR + RAG`):** Extract text from English, Hindi, and Gujarati documents and get accurate answers backed by **exact page citations**.
* 🔐 **Enterprise Security Built In From Day One:** Strict organization isolation (`FORCE ROW LEVEL SECURITY`), column masking (`****-1234`), a 13-step read-only AI SQL firewall, and privacy policies so confidential company data stays under your control.

> [!NOTE]
> **Honest Engineering Documentation:**
> * 📊 **Live Module Status:** [`docs/FEATURE_STATUS.md`](docs/FEATURE_STATUS.md) tracks every capability transparently (**Working** / **Prototype** / **Planned**).
> * 📘 **Product Deep Dive:** [`docs/PRODUCT_OVERVIEW.md`](docs/PRODUCT_OVERVIEW.md) · ⚙️ **Ops & Production Guide:** [`docs/RUN_GUIDE.md`](docs/RUN_GUIDE.md) · 🇮🇳 **Gujarati Guide:** [`docs/PROJECT_EXPLANATION_GUJARATI.md`](docs/PROJECT_EXPLANATION_GUJARATI.md)

---

<a id="why-cortix"></a>
## ✨ Why Cortix: Before vs. After

| Everyday Business Challenge | ❌ Without Cortix *(Traditional Setup)* | ✅ With Cortix Enterprise AI |
|---|---|---|
| **Getting quick business numbers** | Wait days for an analyst to write SQL or build a Power BI report | Ask in plain language → get **live SQL + Chart + Insights** in seconds |
| **Cleaning dirty Excel/CSV data** | Hours spent manually fixing duplicates, blanks, and broken formats | **13-step Visual ETL Pipeline** + instant **0–100 Data Quality Report** |
| **Predicting churn or revenue** | Hire specialized ML engineers or buy separate cloud AutoML tools | **Guided No-Code ML Wizard** with auto-EDA, SHAP charts & **1-click Playground** |
| **Using AI on sensitive company data** | Risk leaking customer emails, phone numbers, or financials to public AI | **`synthetic_only` default policy**, automatic **PII masking**, and **read-only SQLGuard** |
| **Software & infrastructure bills** | Pay separate seat licenses for BI + ETL + AutoML + Doc AI + Automation | **1 unified platform** that runs on standard **PostgreSQL + CPU** *(zero GPU/Vector-DB tax)* |

---

<a id="enterprise-trust"></a>
## 🛡️ Why Clients Immediately Trust Cortix

> [!IMPORTANT]
> **Security by Architecture — Not Just Promises.**  
> Most AI tools bolt security on at the end. Cortix enforces tenant boundaries, privacy rules, and query safety directly inside the database and query compiler before any data is ever read or sent to an LLM.

| Trust Pillar | How Cortix Protects Your Business |
|---|---|
| 🔒 **Privacy-First AI (`AIDataPolicy`)** | Defaults to **`synthetic_only`** — meaning internal/confidential datasets are **never** sent to external AI without authorization. Admins can enable **`schema_only`** *(column names & types only — never row values)* via explicit consent + password confirmation. |
| 🛡️ **13-Step `SQLGuard` Firewall** | Every AI-generated or manual query is parsed by `SQLGlot` AST validation: read-only `SELECT` only, blocked `DROP`/`DELETE`/`INSERT`/`pg_sleep`, table & function allowlists, automatic row/column mask rewrites, `EXPLAIN` cost gate, and `LIMIT 1001` safety cap. |
| 🏢 **Zero Cross-Tenant Data Leaks** | **Hybrid Isolation:** App metadata (`nexora_app`) enforces PostgreSQL **`FORCE ROW LEVEL SECURITY`** bound to transaction-local `app.org_id` (fails closed if unset). Analytics data (`nexora_wh`) lives in an isolated per-org schema queried through a dedicated read-only role. |
| 🔐 **Human-in-the-Loop Approvals & Audit** | High-impact actions (promoting an ML model to live production, running sensitive workflows, changing privacy settings) require **password re-authentication** and write tamper-resistant **SHA-256 chained audit logs**. |

---

<a id="architecture"></a>
## 🏗️ How Cortix Works (Architecture)

```text
  [1] 📥 DATA SOURCES        CSV · Excel · JSON · External Postgres · PDF/DOCX
            │
            ▼
  [2] 🧹 DATA ENG HUB        Auto Profiling · PII Detection · Quality (0-100) · Visual ETL
            │
            ▼
  [3] 🏛️ ISOLATED WAREHOUSE  nexora_wh (Per-Org Schema) + nexora_app (FORCE RLS)
            │
            ▼
  [4] 🛡️ SECURITY & GUARD    RBAC · Row/Column Masks · AIDataPolicy · 13-Step SQLGuard
            │
            ▼
  [5] 🧠 UNIFIED AI SUITE    Ask AI · Dashboards · ML & SHAP · Customer/Product 360 · Doc RAG
```

* **Local-First Simplicity:** Runs completely on **PostgreSQL alone** using built-in in-process adapters (background task threads, DB-backed SSE & cache, local file storage, NumPy vector search).
* **Enterprise Scale Ready:** Add Docker Compose, Redis + Celery workers, Cloudflare R2 / AWS S3 / MinIO, and `pgvector` purely via `.env` switches — zero code rewrites needed.

---

<a id="modules"></a>
## 🧩 What You Get: All 10 Built-In Modules

| # | Module | Key Capabilities | Direct Business Impact |
|---|---|---|---|
| **A** | 📊 **Executive Dashboards** | KPI cards with period deltas, drag-and-drop widget grid, AI insights feed, **1-click "Pin to Dashboard"** from Ask AI | Every decision-maker sees live numbers tailored to their access rights |
| **B** | 🧹 **Data Engineering Hub** | File uploads + SSRF-safe encrypted Postgres connector, auto profiling & PII flags, `0–100` quality score, **13-step Visual ETL**, lineage graph & Semantic Layer | Cuts analyst data prep time by automating cleaning, checks & naming |
| **C** | 💬 **Conversational BI (`Ask AI`)** | Plain-language questions → live SSE stages → transparent SQL + auto-chart + table + written insights, follow-up memory, manual SQL editor & safe Excel/CSV export | Business teams get verified self-serve answers in seconds |
| **D** | 👥 **Customer 360** | Cross-source fuzzy identity matching (`RapidFuzz`) + human review queue, unified timeline, RFM segments, ML churn/CLV scoring & next-best actions | Turn fragmented signups, orders & tickets into 1 customer truth |
| **E** | 📦 **Product 360** | SKU normalization, brand cleanup, unit conversion (`500 ml` = `0.5 L`), attribute extraction, duplicate review queue & semantic product search | Eliminates messy duplicate supplier catalogs |
| **F** | 📄 **Document Intelligence** | PDF/DOCX/XLSX/CSV upload, **Tesseract OCR (`eng`, `hin`, `guj`)**, hybrid keyword + local semantic search, **page-cited Q&A**, entity extraction & doc comparison | Unlock insights from contracts, bills & policies with verifiable proof |
| **G** | 🤖 **No-Code ML Workspace** | Auto task detection, automated **EDA** (outliers, correlations, target & leakage checks), plain-English model recommendations, CPU training (`sklearn`, `XGBoost`), **SHAP** explainability, approval-gated registry, **Playground UI**, **Prediction API** & **PSI Drift Monitoring** | Empowers data analysts to ship predictive ML without MLOps engineers |
| **H** | ⚡ **Workflow Automation** | Visual workflow builder, cron schedules, HMAC replay-protected webhooks, event triggers & **password-gated Approvals Inbox** | Automate recurring reports, scoring & alerts safely |
| **I** | ⚖️ **Governance & Security** | 7-layer RBAC, dataset ACLs, column masks (`allow`/`deny`/`mask`), row-level filters, **"Preview as Member"** simulator, retention dry-runs & SHA-256 audit log | Prove compliance to auditors with exact per-user access simulation |
| **J** | 🎛️ **Admin & Platform Console** | Team invitations, role management, TOTP MFA, daily AI token budgets & `/platform` super-admin console (zero tenant row exposure) | Full operational control for IT & SaaS administrators |

---

<a id="comparison"></a>
## 🆚 Cortix vs. Power BI & Fragmented Tools

| Feature / Capability | 📊 Traditional BI *(Power BI / Tableau)* | 🔗 Multi-Vendor SaaS Stack *(BI + ETL + AutoML + Doc AI)* | 🧠 **Cortix Enterprise AI** |
|---|---|---|---|
| **Conversational BI (`NL → SQL`)** | ⚠️ Paid Copilot add-on required | ⚠️ Separate chat tool; ignores BI row/col rules | ✅ **Built-in** streaming NL→SQL + cache + SQL editor + pinning |
| **AI Query Firewall (`SQLGuard`)** | ❌ Relies solely on DB login permissions | ⚠️ Inconsistent across tools | ✅ **13-step SQLGlot AST guard** on every query |
| **Visual Data Cleaning & Quality** | ⚠️ Manual Power Query / DAX | ⚠️ Requires separate ETL vendor *(Fivetran/dbt)* | ✅ **Built-in 13-step Visual ETL**, quality `0–100` & lineage |
| **No-Code ML, SHAP & Live API** | ❌ External Python / Azure ML needed | ⚠️ Separate AutoML & MLOps license | ✅ **Built-in** auto EDA, CPU training, SHAP, Drift & REST API |
| **Multilingual Document OCR + RAG** | ❌ Basic PDF tables only; no RAG | ⚠️ Separate OCR + Vector DB vendor | ✅ **Built-in** `eng`/`hin`/`guj` OCR + local RAG with citations |
| **Customer 360 & Product 360** | ❌ Custom SQL/Python required | ⚠️ Separate CDP / MDM software | ✅ **Built-in** fuzzy matching, review queue & RFM segments |
| **AI Privacy & Masking Simulator** | ⚠️ Cloud prompts; no unified AI policy | ❌ Split across 4–5 admin portals | ✅ **4-tier `AIDataPolicy`**, **Preview as Member** & FORCE RLS |
| **Total Cost of Ownership (TCO)** | 💸 Per-seat BI + external ETL/ML/DB | 💸💸 **Very High** *(multiple SaaS bills)* | 💚 **Lowest TCO:** 1 platform · PostgreSQL-only · CPU ML |

---

<a id="low-cost"></a>
## 💰 Why Cortix Costs Far Less to Run

1. **🔄 5 Products Consolidated Into 1:** Replace separate bills for BI dashboards, ETL pipelines, AutoML platforms, document OCR/RAG search, and workflow approvals with a single deployment.
2. **🐘 Runs Locally on PostgreSQL Alone:** Unlike platforms that force Kafka, Kubernetes, Redis clusters, and managed cloud vector databases just to boot, Cortix works cleanly with **just PostgreSQL** on a single Windows/Linux machine or VPS.
3. **🖥️ Zero Cloud GPU or Vector-DB Fees:** Multilingual document embeddings (`intfloat/multilingual-e5-base`) and all tabular/forecasting models (`scikit-learn`, `XGBoost`, `SHAP`, `statsmodels`) run locally on CPU.
4. **🪙 Built-In Gemini Quota Shield:** Cortix's deterministic SQL builder and `nl2sql` query cache resolve common BI questions locally with **0 LLM API tokens spent** (`>= 45/48` accuracy on the golden BI benchmark), and the platform still runs gracefully even without a `GEMINI_API_KEY`.

---

## 🧑‍💻 Designed for Analysts, Business Teams & Clients

* **🗣️ Zero-Code Daily Analytics:** Non-technical users ask questions in plain English *(or regional languages when Gemini is enabled)*, see exact SQL transparency, and pin charts to dashboards with one click.
* **🎨 Drag-and-Drop Everything:** Build data cleaning pipelines (`Filter rows`, `Deduplicate`, `Fill nulls`, `Join`, `Aggregate`) visually with intermediate row previews before saving.
* **👁️ Instant Trust for Admins:** Use **"Preview as Member"** under Governance to verify exact column masking (`****-1234`) and row-level filters live before assigning permissions.
* **🎁 Built-In Demo Company Included:** One command (`seed_demo`) populates realistic datasets (`Sales`, `Customer churn`, `Customers`, `Orders`, `Products`, `Support tickets`), sample insights, and dashboards — ready to demo to clients immediately.

---

## 🏭 Who Uses Cortix?

* **🛒 Retail & E-Commerce:** Predict customer churn early, unify web + CRM customer identities, and clean supplier product catalogs.
* **🏦 Banking & FinTech (BFSI):** Enforce `synthetic_only` AI privacy defaults, mask financial PII, and maintain tamper-proof SHA-256 audit trails.
* **🏥 Healthcare & Pharma:** Digitize English, Hindi, and Gujarati scanned medical/vendor records with OCR and cited semantic search.
* **🏭 Manufacturing & Supply Chain:** Automate multi-source ETL quality checks, monitor drift, and trigger approval-gated alerts.
* **☁️ B2B SaaS Builders:** Deploy multi-tenant analytics + AI SaaS out of the box with PostgreSQL-enforced tenant isolation.

---

## 🛠️ Technology Stack

| Layer | Technologies |
|---|---|
| **Backend & Real-Time API** | Python 3.12 · Django 5.2 · Django REST Framework · ASGI (`uvicorn`) · Server-Sent Events (SSE) · Celery + Redis *(optional)* |
| **Database & Data Engine** | PostgreSQL 16/17 (+ optional `pgvector`) · `nexora_app` (`FORCE RLS`) · `nexora_wh` (isolated schemas) · Polars · pandas · SQLGlot |
| **AI, Search & OCR** | `google-genai` (Gemini) · `sentence-transformers` (`intfloat/multilingual-e5-base`) · Tesseract OCR (`eng`, `hin`, `guj`) |
| **Machine Learning & Matching** | `scikit-learn` · `XGBoost` · `SHAP` · `statsmodels` · `RapidFuzz` |
| **Frontend UI** | Next.js (App Router) · TypeScript · Tailwind CSS · TanStack Query · Recharts · React Flow · Framer Motion |
| **Infra, Storage & QA** | Docker Compose · Caddy · MinIO / Cloudflare R2 / AWS S3 · Mailpit · Pytest · Vitest · Playwright · k6 · Ruff |

---

<a id="run-guide"></a>
## 🚀 5-Minute Quick Start & Run Guide

> [!TIP]
> **Two Ways to Run Cortix:**
> * **Option A — Local Run (Recommended for Windows / Mac / Linux & Demos):** Needs **only PostgreSQL** — no Docker, Redis, or cloud accounts required.
> * **Option B — Docker Compose:** Spins up Postgres, Redis, MinIO, Mailpit, API, and Caddy together.

---

### Option A: Local Setup (PostgreSQL Only)

#### Step 1 — Prerequisites
| Tool | Version | Quick Check |
|---|---|---|
| **PostgreSQL** | 16 or 17 (`pgvector` optional) | Service running on `localhost:5432` |
| **Python** | 3.12 | `python --version` |
| **Node.js** | 20+ *(includes `npm`)* | `node --version` |
| **Tesseract OCR** *(optional)* | with `eng`, `hin`, `guj` language packs | Needed only for scanned PDFs |

#### Step 2 — Create Virtual Environment & Install Backend Packages
From the repository root:

```powershell
# Windows (PowerShell)
python -m venv .venv
.\.venv\Scripts\pip install -r backend/requirements-dev.txt
```

```bash
# macOS / Linux
python3 -m venv .venv
./.venv/bin/pip install -r backend/requirements-dev.txt
```

#### Step 3 — Create & Configure `.env`
Copy `.env.example` to `.env` in the repository root:
```powershell
Copy-Item .env.example .env
```
Open `.env` and fill in your PostgreSQL password *(everything else works out of the box locally)*:
```env
POSTGRES_HOST=localhost
POSTGRES_PORT=5432
POSTGRES_USER=postgres
POSTGRES_PASSWORD=<your_postgres_password>
APP_DB_NAME=nexora_app
WAREHOUSE_DB_NAME=nexora_wh

# Optional: enables live Gemini NL->SQL & generative Document Q&A (degrades gracefully if empty)
GEMINI_API_KEY=<your_key_from_aistudio.google.com>
```

#### Step 4 — Initialize Databases, Roles & Tables (One Command)
From the repository root *(safe to re-run anytime after pulling updates)*:
```powershell
.\.venv\Scripts\python.exe scripts\setup_local.py
```
Wait for: `DONE. The local database is ready.`

#### Step 5 — Load Demo Company & Platform Admin Access (Once)
```powershell
cd backend
..\.venv\Scripts\python.exe manage.py seed_demo --password "Cortix@Demo2026"
..\.venv\Scripts\python.exe manage.py create_platform_admin --email demo@cortix.local
```
> *Optional extras from `backend/`:*
> * `..\.venv\Scripts\python.exe manage.py download_models` — downloads ~1.1 GB local multilingual embedding model *(otherwise falls back to full-text search)*.
> * `..\.venv\Scripts\python.exe manage.py verify_gemini` — verifies your Gemini API key & configured model names without sending tenant data.

#### Step 6 — Start Backend & Frontend (Two Terminals)

**Terminal 1 — Backend API (`http://localhost:8000`):**
```powershell
cd backend
..\.venv\Scripts\python.exe manage.py runserver 8000
```

**Terminal 2 — Frontend Web App (`http://localhost:3000`):**
```powershell
cd frontend
npm ci
npm run build
npm run start
```
*(For live hot-reload during UI edits, run `npm run dev` instead of `build` + `start`.)*

#### Step 7 — Log In & Explore
Open **http://localhost:3000** and sign in:
* 📧 **Email:** `demo@cortix.local`
* 🔑 **Password:** `Cortix@Demo2026`

*(If you passed `--email` or `--org-name` to `seed_demo`, use those custom credentials instead.)*

---

### Option B: Docker Compose Full Stack

```bash
cp .env.example .env
docker compose up -d --build
cd frontend && npm install && npm run dev
```
Starts Postgres (`5433`), Redis (`6380`), MinIO (`9000/9001`), Mailpit (`8025`), Django API (`8000`), and Caddy (`8080`).  
Open **http://localhost:8080** *(single-origin Caddy proxy)* or **http://localhost:3000**.

---

## 🧭 10-Minute Client Walkthrough (What to Test First)

| # | Screen | What to Try | What You Will Experience |
|---|---|---|---|
| 1 | 📊 **Home Dashboard** | Open `/` after login | Live KPI cards and seeded Sales overview charts |
| 2 | 🗂️ **Datasets & Quality** | Open `Data → Datasets → Sales` or `Book 2099` | Column statistics, PII badges, `0–100` data quality score & sample preview |
| 3 | 💬 **Ask AI (NL → SQL)** | Select `Sales` → ask `"total revenue by region"` | Live streaming stages, transparent SQL, bar chart + table & **Pin to dashboard** |
| 4 | 🛡️ **SQLGuard Test** | Open Ask AI → SQL Editor → try `DELETE` or `pg_sleep` | Safe `SELECT` runs cleanly; destructive/admin commands are rejected immediately |
| 5 | 🔧 **Visual ETL Pipeline** | Build `Source → Filter rows → Destination` → Preview & Run | Filters out bad rows cleanly, generates a new dataset version & updates lineage |
| 6 | 👥 **Customer 360** | Add customer sources → Run resolution → Review queue | Fuzzy identity matching, unified customer timeline, RFM segments & churn score |
| 7 | 📦 **Product 360** | Add supplier catalogs → Normalize | Variant/duplicate matching, approval-gated corrections & quality scores |
| 8 | 📄 **Documents (OCR + RAG)** | Upload a PDF/DOCX → Search → Ask a question | Extracted pages/entities and cited answers pointing to exact page & quote |
| 9 | 🤖 **ML Workspace** | Open `Customer churn model` → EDA → Train → Register → Promote | Outlier & correlation charts, SHAP explanations, **Playground** predictions & approval gate |
| 10 | ⚖️ **Governance Preview** | Open `Settings → Governance` → Mask a column → **Preview as member** | Simulates exact masked output for restricted team members |
| 11 | 🎛️ **Platform Console** | Visit `/platform` | Multi-org counts, worker/job health, AI usage & structured logs *(zero tenant data)* |

---

## 🧪 Automated Testing & Quality Verification

Backend tests execute directly against PostgreSQL using the `nexora_app` database role so **Row-Level Security (RLS)** isolation is verified continuously.

```powershell
# Backend tests (uses an isolated test DB; local dev data is untouched)
cd backend
..\.venv\Scripts\python.exe -m pytest -q -p no:cacheprovider --create-db
```
*(Set `PYTEST_DB_SUFFIX=<worker>` when running parallel test runners so each uses a separate test DB.)*

```powershell
# Frontend checks
cd frontend
npm run lint
npm run typecheck
npm test -- --run
npm run build
```

<details>
<summary><strong>🚢 Production Deployment Checklist (Click to Expand)</strong></summary>

Full details live in [`docs/RUN_GUIDE.md`](docs/RUN_GUIDE.md#part-6-production-checklist-before-selling-to-customers) and [`docs/DEPLOYMENT_ARCHITECTURE.md`](docs/DEPLOYMENT_ARCHITECTURE.md):

1. **Production Mode & HTTPS:** Set `DJANGO_SETTINGS_MODULE=nexora.settings.prod`, run ASGI (`uvicorn nexora.asgi:application --workers 4`), and serve behind HTTPS (Caddy/Nginx or Vercel frontend + dedicated Python API host).
2. **Hardened Secrets:** Replace all local defaults (`prod` refuses to boot with dev secrets) — set unique `SECRET_KEY` (64+ chars), `API_KEY_PEPPER`, `NEXORA_KEK` (32 random bytes, base64), strict `ALLOWED_HOSTS`, and `CSRF_TRUSTED_ORIGINS`.
3. **Paid Gemini / Vertex AI Tier:** Free-tier Gemini keys are strictly for synthetic/demo evaluation. Configure `GEMINI_TIER=paid` or Vertex AI for real customer data alongside org `AIDataPolicy`.
4. **Managed Scale Stack:** Enable managed PostgreSQL (+ `pgvector`), `REDIS_URL` with `TASK_RUNNER=celery`, and S3-compatible object storage (Cloudflare R2, AWS S3, or MinIO) via `S3_*`.
5. **Backups, SMTP & Monitoring:** Automate nightly `pg_dump` backups + object-storage snapshots, configure SMTP (`EMAIL_HOST`, TLS/SSL) for user invitations/notifications, and collect structured JSON logs.

</details>

---

## 📁 Repository Structure & Reference Docs

```text
├── backend/       # Django 5.2 + DRF modular monolith (nexora/ project + apps/* modules)
├── frontend/      # Next.js App Router + TypeScript + Tailwind + Recharts + React Flow
├── infra/         # PostgreSQL init scripts & Caddy reverse-proxy config
├── scripts/       # setup_local.py, CI hygiene & module ownership verification
├── docs/          # Architecture, multi-tenancy, security, ML, UX, run guide & status docs
├── contracts/     # Binding backend <-> frontend API specifications
├── coordination/  # Multi-agent module ownership & delivery handoffs
├── testdata/      # Synthetic dataset generators for demo & QA benchmarks
├── e2e/           # Playwright end-to-end browser test suite
└── perf/          # k6 performance & load-testing scripts
```

| Document | Description |
|---|---|
| [`docs/PRODUCT_OVERVIEW.md`](docs/PRODUCT_OVERVIEW.md) | Detailed breakdown of Modules A–J, use cases & capabilities |
| [`docs/FEATURE_STATUS.md`](docs/FEATURE_STATUS.md) | Live truth matrix of Working, Prototype & Planned features + test verification |
| [`docs/RUN_GUIDE.md`](docs/RUN_GUIDE.md) | Full Windows/Linux installation, CLI command reference & production checklist |
| [`docs/SYSTEM_ARCHITECTURE.md`](docs/SYSTEM_ARCHITECTURE.md) | Modular monolith design, dependency rules & technical decisions |
| [`docs/SECURITY_ARCHITECTURE.md`](docs/SECURITY_ARCHITECTURE.md) | Threat model, `SQLGuard`, RBAC, credential encryption & OWASP controls |
| [`docs/MULTI_TENANCY_DESIGN.md`](docs/MULTI_TENANCY_DESIGN.md) | Hybrid PostgreSQL `FORCE RLS` + isolated warehouse schema architecture |
| [`docs/AI_ARCHITECTURE.md`](docs/AI_ARCHITECTURE.md) | Gemini integration, quota caching, `AIDataPolicy`, NL→SQL & local RAG |
| [`docs/PROJECT_EXPLANATION_GUJARATI.md`](docs/PROJECT_EXPLANATION_GUJARATI.md) | Complete platform explanation in Gujarati |
| [`coordination/OWNERSHIP.md`](coordination/OWNERSHIP.md) | Multi-agent domain ownership (Backend, Data Eng, AI/ML, Frontend, QA/Security) |
