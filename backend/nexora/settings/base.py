"""NEXORA base settings (Integrator-owned)."""

from pathlib import Path

import environ

from nexora.dbconfig import role_url

BACKEND_DIR = Path(__file__).resolve().parent.parent.parent
REPO_DIR = BACKEND_DIR.parent

env = environ.Env()
for candidate in (REPO_DIR / ".env", BACKEND_DIR / ".env"):
    if candidate.exists():
        environ.Env.read_env(str(candidate), overwrite=False)
        break

SECRET_KEY = env("SECRET_KEY", default="dev-insecure-change-me")
DEBUG = env.bool("DEBUG", default=False)
ALLOWED_HOSTS = env.list("ALLOWED_HOSTS", default=["localhost", "127.0.0.1"])
CSRF_TRUSTED_ORIGINS = env.list("CSRF_TRUSTED_ORIGINS", default=["http://localhost:3000", "http://localhost:8080"])

# --- Apps: ALL planned NEXORA apps are pre-registered (shared file; agents never edit) -------------
NEXORA_APPS = [
    "apps.core",
    "apps.accounts",
    "apps.orgs",
    "apps.governance",
    "apps.ai",
    "apps.connectors",
    "apps.datasets",
    "apps.warehouse",
    "apps.quality",
    "apps.lineage",
    "apps.pipelines",
    "apps.semantic",
    "apps.sqlguard",
    "apps.nl2sql",
    "apps.bi",
    "apps.documents",
    "apps.ml",
    "apps.customers",
    "apps.products",
    "apps.automation",
    "apps.platform_admin",
]

INSTALLED_APPS = [
    "django.contrib.contenttypes",
    "django.contrib.auth",
    "django.contrib.sessions",
    "django.contrib.staticfiles",
    "django.contrib.postgres",
    "rest_framework",
    "django_filters",
    "drf_spectacular",
    "django_celery_beat",
    "django_otp",
    "django_otp.plugins.otp_totp",
    *NEXORA_APPS,
]

AUTH_USER_MODEL = "accounts.User"

MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django_otp.middleware.OTPMiddleware",
    "apps.core.middleware.SessionTimeoutMiddleware",
    "apps.core.middleware.RequestIdMiddleware",
    "apps.core.middleware.ApiSecurityHeadersMiddleware",
    "apps.core.tenancy.middleware.TenantContextClearMiddleware",
]

ROOT_URLCONF = "nexora.urls"
ASGI_APPLICATION = "nexora.asgi.application"
WSGI_APPLICATION = "nexora.wsgi.application"

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [],
        "APP_DIRS": True,
        "OPTIONS": {"context_processors": ["django.template.context_processors.request"]},
    }
]

# --- Databases ---------------------------------------------------------------------------------
# default: nexora_app role (RLS enforced). DJANGO_DB_ROLE=migrator switches default to the migrator
# role acting as nexora_owner (only for `manage.py migrate`). `ops`: BYPASSRLS, platform modules only.
_DB_ROLE = env("DJANGO_DB_ROLE", default="app")


def _db(url_var: str, default: str, *, owner: bool = False) -> dict:
    cfg = env.db_url(url_var, default=default)
    cfg["ENGINE"] = "django.db.backends.postgresql"
    cfg["CONN_MAX_AGE"] = env.int("DB_CONN_MAX_AGE", default=60)
    cfg["CONN_HEALTH_CHECKS"] = True
    options = {"prepare_threshold": None, "connect_timeout": env.int("DB_CONNECT_TIMEOUT", default=5)}
    if owner:
        options["options"] = "-c role=nexora_owner"
    cfg["OPTIONS"] = options
    return cfg


# Simple local config: .env holds only POSTGRES_HOST/PORT/USER/PASSWORD + APP_DB_NAME + WAREHOUSE_DB_NAME.
# The app connects with NEXORA's internal roles (passwords derived from SECRET_KEY; created by scripts/setup_local.py).
POSTGRES_HOST = env("POSTGRES_HOST", default="localhost")
POSTGRES_PORT = env.int("POSTGRES_PORT", default=5432)
APP_DB_NAME = env("APP_DB_NAME", default="nexora_app")
WAREHOUSE_DB_NAME = env("WAREHOUSE_DB_NAME", default="nexora_wh")
_DB_LOC = {"host": POSTGRES_HOST, "port": POSTGRES_PORT, "app_db": APP_DB_NAME, "wh_db": WAREHOUSE_DB_NAME,
           "secret_key": SECRET_KEY}
_APP_URL = role_url("nexora_app", **_DB_LOC)
_MIG_URL = role_url("nexora_migrator", **_DB_LOC)
_OPS_URL = role_url("nexora_ops", **_DB_LOC)

DATABASES = {
    "default": (
        _db("DATABASE_URL_MIGRATOR", _MIG_URL, owner=True)
        if _DB_ROLE == "migrator"
        else _db("DATABASE_URL_APP", _APP_URL)
    ),
    "ops": _db("DATABASE_URL_OPS", _OPS_URL),
    # Separate connection (same RLS-bound app role) for log rows that must survive a rolled-back request
    # transaction, e.g. ai.AIRequestLog. Callers set the tenant GUC on this alias inside their own atomic block.
    "durable": _db("DATABASE_URL_APP", _APP_URL),
}
DATABASES["ops"]["TEST"] = {"MIRROR": "default"}
DATABASES["durable"]["TEST"] = {"MIRROR": "default"}
DATABASE_ROUTERS: list[str] = []
WH_DATABASE_URL_LOADER = env("WH_DATABASE_URL_LOADER", default=role_url("wh_loader", **_DB_LOC))
WH_DATABASE_URL_EXECUTOR = env("WH_DATABASE_URL_EXECUTOR", default=role_url("wh_executor", **_DB_LOC))
# Test runs isolate warehouse objects per agent/test session with this schema prefix ("org_" in prod).
WH_SCHEMA_PREFIX = env("WH_SCHEMA_PREFIX", default="org_")
DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

# --- Auth / security ----------------------------------------------------------------------------
PASSWORD_HASHERS = [
    "django.contrib.auth.hashers.Argon2PasswordHasher",
    "django.contrib.auth.hashers.PBKDF2PasswordHasher",
]
AUTH_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator"},
    {"NAME": "django.contrib.auth.password_validation.MinimumLengthValidator", "OPTIONS": {"min_length": 12}},
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
    {"NAME": "django.contrib.auth.password_validation.NumericPasswordValidator"},
]
SESSION_COOKIE_HTTPONLY = True
SESSION_COOKIE_SAMESITE = "Lax"
# Security: log out after 1 hour without any request (closing the site), and 12 hours after login at the latest.
# The idle expiry slides forward at most every 5 minutes (apps.core.middleware.SessionTimeoutMiddleware).
SESSION_COOKIE_AGE = env.int("SESSION_IDLE_TIMEOUT_SECONDS", default=60 * 60)
SESSION_ABSOLUTE_TIMEOUT = env.int("SESSION_ABSOLUTE_TIMEOUT_SECONDS", default=60 * 60 * 12)
SESSION_REFRESH_EVERY = env.int("SESSION_REFRESH_EVERY_SECONDS", default=5 * 60)
SESSION_SAVE_EVERY_REQUEST = env.bool("SESSION_SAVE_EVERY_REQUEST", default=False)
CSRF_COOKIE_SAMESITE = "Lax"
CSRF_COOKIE_HTTPONLY = False  # SPA reads it to send X-CSRFToken
SECURE_CONTENT_TYPE_NOSNIFF = True
X_FRAME_OPTIONS = "DENY"
API_KEY_PEPPER = env("API_KEY_PEPPER", default="dev-pepper-change-me")
NEXORA_KEK = env("NEXORA_KEK", default="ZGV2LW9ubHkta2V5LWNoYW5nZS1tZS0zMi1ieXRlcyE=")

# --- DRF -----------------------------------------------------------------------------------------
REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": [
        "apps.accounts.authentication.ApiKeyAuthentication",
        "apps.core.auth.CsrfEnforcedSessionAuthentication",
    ],
    "DEFAULT_PERMISSION_CLASSES": ["rest_framework.permissions.IsAuthenticated"],
    "DEFAULT_PAGINATION_CLASS": "apps.core.pagination.DefaultCursorPagination",
    "PAGE_SIZE": 50,
    "DEFAULT_FILTER_BACKENDS": ["django_filters.rest_framework.DjangoFilterBackend"],
    "DEFAULT_SCHEMA_CLASS": "drf_spectacular.openapi.AutoSchema",
    "EXCEPTION_HANDLER": "apps.core.exceptions.problem_exception_handler",
    "DEFAULT_THROTTLE_CLASSES": [
        "rest_framework.throttling.AnonRateThrottle",
        "rest_framework.throttling.UserRateThrottle",
    ],
    "DEFAULT_THROTTLE_RATES": {
        "anon": "60/min",
        "user": "600/min",
        "login": "10/min",
        "signup": "5/min",
        "reauth": "10/min",
        "upload": "30/min",
        "ai": "30/min",
    },
    # Reverse proxies in front of the app (apps.core.net.client_ip). 0 = X-Forwarded-For is ignored, so a forged
    # header cannot dodge rate limits; production sets 1 (one TLS proxy).
    "NUM_PROXIES": env.int("NUM_PROXIES", default=0),
}
FRONTEND_BASE_URL = env("FRONTEND_BASE_URL", default="http://localhost:3000")
# Public self-signup (anyone can create an account and an organization). Set SIGNUP_ENABLED=false for a private
# installation: people then join only through an invitation from an org admin.
SIGNUP_ENABLED = env.bool("SIGNUP_ENABLED", default=True)
SPECTACULAR_SETTINGS = {
    "TITLE": "Cortix Enterprise AI API",
    "VERSION": "1.0.0",
    "SERVE_INCLUDE_SCHEMA": False,
    "COMPONENT_SPLIT_REQUEST": True,
}

# --- Runtime: LOCAL (PostgreSQL only, no Docker) vs FULL (Redis + MinIO + Celery workers) ---------------
# PostgreSQL is the ONLY required service. Redis, S3/MinIO and pgvector are optional; when absent the app uses the
# local fallbacks below (contract: contracts/api/CONTRACT.md "Local runtime").
REDIS_URL = env("REDIS_URL", default="")  # empty => no Redis
# TASK_RUNNER: "thread" = background tasks run in an in-process thread pool (local, no broker);
#              "celery" = real Celery workers (needs REDIS_URL); "eager" = inline (tests).
TASK_RUNNER = env("TASK_RUNNER", default="celery" if REDIS_URL else "thread")
TASK_RUNNER_THREADS = env.int("TASK_RUNNER_THREADS", default=4)
# JOB_EVENTS_BACKEND: "redis" (Redis Streams) or "db" (core.JobEvent rows; SSE polls the DB).
JOB_EVENTS_BACKEND = env("JOB_EVENTS_BACKEND", default="redis" if REDIS_URL else "db")
# LOCAL_SCHEDULER: when no Celery beat runs, an in-process thread ticks the scheduled-pipeline dispatcher every minute.
LOCAL_SCHEDULER = env.bool("LOCAL_SCHEDULER", default=TASK_RUNNER != "celery")
if REDIS_URL:
    CACHES = {"default": {"BACKEND": "django.core.cache.backends.redis.RedisCache", "LOCATION": REDIS_URL}}
else:
    # `manage.py createcachetable` creates it (shared across processes; used by throttles + AI quota counters).
    CACHES = {"default": {"BACKEND": "django.core.cache.backends.db.DatabaseCache", "LOCATION": "nexora_cache"}}
CELERY_BROKER_URL = REDIS_URL or "memory://"
CELERY_RESULT_BACKEND = REDIS_URL or None
CELERY_TASK_ALWAYS_EAGER = env.bool("CELERY_TASK_ALWAYS_EAGER", default=TASK_RUNNER == "eager")
CELERY_TASK_EAGER_PROPAGATES = True
CELERY_TASK_ACKS_LATE = True
CELERY_WORKER_PREFETCH_MULTIPLIER = 1
CELERY_TASK_SOFT_TIME_LIMIT = 60 * 30
CELERY_TIMEZONE = "UTC"

# --- Object storage --------------------------------------------------------------------------------
# STORAGE_BACKEND: "fs" (local directory LOCAL_STORAGE_DIR; default when S3_ENDPOINT_URL is empty) or "s3".
S3_ENDPOINT_URL = env("S3_ENDPOINT_URL", default="")
STORAGE_BACKEND = env("STORAGE_BACKEND", default="s3" if S3_ENDPOINT_URL else "fs")
LOCAL_STORAGE_DIR = Path(env("LOCAL_STORAGE_DIR", default="") or (REPO_DIR / "var" / "storage"))
# Signs short-lived download URLs served by the API when STORAGE_BACKEND=fs.
STORAGE_URL_SIGNING_KEY = env("STORAGE_URL_SIGNING_KEY", default=SECRET_KEY)
S3_ACCESS_KEY = env("S3_ACCESS_KEY", default="nexora")
S3_SECRET_KEY = env("S3_SECRET_KEY", default="nexora_minio_dev")
S3_BUCKET = env("S3_BUCKET", default="nexora")
S3_REGION = env("S3_REGION", default="us-east-1")
MAX_UPLOAD_BYTES = env.int("MAX_UPLOAD_BYTES", default=200 * 1024 * 1024)
DATASET_MAX_COLUMNS = env.int("DATASET_MAX_COLUMNS", default=1000)
DATASET_MAX_ROWS = env.int("DATASET_MAX_ROWS", default=50_000_000)
DATA_UPLOAD_MAX_MEMORY_SIZE = env.int("DATA_UPLOAD_MAX_MEMORY_SIZE", default=MAX_UPLOAD_BYTES + 1024 * 1024)
FILE_UPLOAD_MAX_MEMORY_SIZE = 5 * 1024 * 1024

# --- Email -----------------------------------------------------------------------------------------
EMAIL_BACKEND = env("EMAIL_BACKEND", default="django.core.mail.backends.smtp.EmailBackend")
EMAIL_HOST = env("EMAIL_HOST", default="localhost")
EMAIL_PORT = env.int("EMAIL_PORT", default=1025)
EMAIL_HOST_USER = env("EMAIL_HOST_USER", default="")
EMAIL_HOST_PASSWORD = env("EMAIL_HOST_PASSWORD", default="")
EMAIL_USE_TLS = env.bool("EMAIL_USE_TLS", default=False)
EMAIL_USE_SSL = env.bool("EMAIL_USE_SSL", default=False)
EMAIL_TIMEOUT = env.int("EMAIL_TIMEOUT", default=10)
DEFAULT_FROM_EMAIL = env("DEFAULT_FROM_EMAIL", default="Cortix <no-reply@cortix.local>")

# --- AI (Gemini ONLY) ----------------------------------------------------------------------------------
GEMINI_API_KEY = env("GEMINI_API_KEY", default="")
GEMINI_TIER = env("GEMINI_TIER", default="free")  # free | paid | vertex
GEMINI_MODEL_FAST = env("GEMINI_MODEL_FAST", default="gemini-3.5-flash-lite")
GEMINI_MODEL_REASONING = env("GEMINI_MODEL_REASONING", default="gemini-3.8-flash")
GEMINI_MODEL_VISION = env("GEMINI_MODEL_VISION", default="gemini-3.5-flash-lite")
GEMINI_MAX_OUTPUT_TOKENS = env.int("GEMINI_MAX_OUTPUT_TOKENS", default=2048)
GEMINI_VERTEX_PROJECT = env("GEMINI_VERTEX_PROJECT", default="")
GEMINI_VERTEX_LOCATION = env("GEMINI_VERTEX_LOCATION", default="us-central1")
GEMINI_REQUEST_TIMEOUT_S = env.int("GEMINI_REQUEST_TIMEOUT_S", default=60)
AI_CONSENT_TEXT_VERSION = env("AI_CONSENT_TEXT_VERSION", default="2026-11-v1")
DEV_AGENT_RPD = env.int("DEV_AGENT_RPD", default=40)
EMBEDDING_PROVIDER = env("EMBEDDING_PROVIDER", default="local")
EMBEDDING_MODEL = env("EMBEDDING_MODEL", default="intfloat/multilingual-e5-base")
EMBEDDING_DIM = env.int("EMBEDDING_DIM", default=768)
# VECTOR_BACKEND: "pgvector" (vector column + HNSW, SQL cosine) or "array" (double precision[] + cosine ranked in
# numpy; for PostgreSQL builds without pgvector, e.g. stock Windows installs). "auto" = detect the extension.
VECTOR_BACKEND = env("VECTOR_BACKEND", default="auto")
# Local embedding model cache (empty = Hugging Face default, or HF_HOME). AUTO_DOWNLOAD=False -> run `manage.py download_models`.
EMBEDDING_CACHE_DIR = env("EMBEDDING_CACHE_DIR", default="")
EMBEDDING_AUTO_DOWNLOAD = env.bool("EMBEDDING_AUTO_DOWNLOAD", default=True)
DOCUMENT_VECTOR_MAX_SCAN = env.int("DOCUMENT_VECTOR_MAX_SCAN", default=20000)  # array backend: max candidates ranked
# ML artifacts (trained models) live in object storage under orgs/<id>/ml/; CPU-only training limits:
ML_MAX_TRAIN_ROWS = env.int("ML_MAX_TRAIN_ROWS", default=500_000)
ML_MAX_TRAIN_SECONDS = env.int("ML_MAX_TRAIN_SECONDS", default=900)

# --- Connectors / SQL guard ---------------------------------------------------------------------------
ALLOW_PRIVATE_DB_HOSTS = env.bool("ALLOW_PRIVATE_DB_HOSTS", default=False)
CONNECTOR_CONNECT_TIMEOUT_S = env.int("CONNECTOR_CONNECT_TIMEOUT_S", default=10)
CONNECTOR_STATEMENT_TIMEOUT_S = env.int("CONNECTOR_STATEMENT_TIMEOUT_S", default=30)
CONNECTOR_DENY_CIDRS = env.list("CONNECTOR_DENY_CIDRS", default=[]) or None  # extra denied ranges (recommended in prod)
PIPELINE_MAX_ROWS = env.int("PIPELINE_MAX_ROWS", default=50_000_000)
PIPELINE_HEARTBEAT_TIMEOUT_S = env.int("PIPELINE_HEARTBEAT_TIMEOUT_S", default=900)
PIPELINE_MIN_SCHEDULE_INTERVAL_S = env.int("PIPELINE_MIN_SCHEDULE_INTERVAL_S", default=300)
# --- Documents ----------------------------------------------------------------------------------------
DOCUMENT_MAX_UPLOAD_BYTES = env.int("DOCUMENT_MAX_UPLOAD_BYTES", default=50 * 1024 * 1024)
DOCUMENT_MAX_PAGES = env.int("DOCUMENT_MAX_PAGES", default=500)
NL2SQL_ROW_CAP = env.int("NL2SQL_ROW_CAP", default=1000)
NL2SQL_BYTE_CAP = env.int("NL2SQL_BYTE_CAP", default=5 * 1024 * 1024)
NL2SQL_TIMEOUT_S = env.int("NL2SQL_TIMEOUT_S", default=15)
NL2SQL_MAX_COST = env.float("NL2SQL_MAX_COST", default=5e6)

# --- I18N / static ------------------------------------------------------------------------------------
LANGUAGE_CODE = "en-us"
TIME_ZONE = "UTC"
USE_I18N = True
USE_TZ = True
STATIC_URL = "static/"
STATIC_ROOT = BACKEND_DIR / "staticfiles"

LOGGING = {
    "version": 1,
    "disable_existing_loggers": False,
    "formatters": {"plain": {"format": "%(asctime)s %(levelname)s %(name)s %(message)s"}},
    "handlers": {"console": {"class": "logging.StreamHandler", "formatter": "plain"}},
    "root": {"handlers": ["console"], "level": env("LOG_LEVEL", default="INFO")},
}
