"""Application configuration loaded strictly from environment variables."""

import os
from pathlib import Path
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")


class Config:
    """Central Flask and Oracle Database configuration."""

    _raw_secret = os.getenv("SECRET_KEY", "").strip()
    SECRET_KEY = (
        _raw_secret
        if _raw_secret and _raw_secret != "replace-with-a-strong-random-secret-key"
        else os.urandom(32).hex()
    )
    DEBUG = os.getenv("FLASK_DEBUG", "0").lower() in ("1", "true", "yes")
    SESSION_COOKIE_HTTPONLY = True
    SESSION_COOKIE_SAMESITE = "Lax"

    # Oracle Database settings (never hardcode passwords)
    ORACLE_USER = os.getenv("ORACLE_USER", "").strip()
    ORACLE_PASSWORD = os.getenv("ORACLE_PASSWORD", "")
    ORACLE_HOST = os.getenv("ORACLE_HOST", "localhost").strip()
    ORACLE_PORT = os.getenv("ORACLE_PORT", "1521").strip()
    ORACLE_SERVICE_NAME = os.getenv("ORACLE_SERVICE_NAME", "XEPDB1").strip()
    ORACLE_DSN = os.getenv("ORACLE_DSN", "").strip() or (
        f"{ORACLE_HOST}:{ORACLE_PORT}/{ORACLE_SERVICE_NAME}"
        if ORACLE_HOST and ORACLE_SERVICE_NAME
        else ""
    )

    ORACLE_POOL_MIN = int(os.getenv("ORACLE_POOL_MIN", "1"))
    ORACLE_POOL_MAX = int(os.getenv("ORACLE_POOL_MAX", "5"))
    ORACLE_POOL_INCREMENT = int(os.getenv("ORACLE_POOL_INCREMENT", "1"))
    ORACLE_LIB_DIR = os.getenv("ORACLE_LIB_DIR", "").strip() or None

    REPORTS_DIR = BASE_DIR / "reports"
    DATA_DIR = BASE_DIR / "data"
