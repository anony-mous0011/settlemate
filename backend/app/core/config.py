import os
from pathlib import Path
from pydantic import BaseModel
from dotenv import load_dotenv

# Always locate the database file relative to backend or project root consistently
BACKEND_DIR = Path(__file__).resolve().parent.parent.parent

# Load backend/.env regardless of the directory uvicorn was started from,
# so the server always talks to the same database file.
load_dotenv(BACKEND_DIR / ".env")
ROOT_DIR = BACKEND_DIR.parent
ROOT_DB = ROOT_DIR / "settlemate.db"
BACKEND_DB = BACKEND_DIR / "settlemate.db"

# Prefer existing populated root db if present
if ROOT_DB.exists():
    DEFAULT_SQLITE_URL = f"sqlite:///{ROOT_DB.as_posix()}"
else:
    DEFAULT_SQLITE_URL = f"sqlite:///{BACKEND_DB.as_posix()}"

INSECURE_DEFAULT_SECRET = "settlemate-insecure-secret-key-change-in-prod-xyz789"
LOCAL_ORIGIN_REGEX = r"https?://(localhost|127\.0\.0\.1)(:[0-9]+)?"


def _csv(name: str, default: str) -> list[str]:
    return [v.strip().rstrip("/") for v in os.getenv(name, default).split(",") if v.strip()]


class Settings(BaseModel):
    # "development" (default) or "production". Production refuses unsafe defaults.
    ENV: str = os.getenv("SETTLEMATE_ENV", "development").strip().lower()
    DATABASE_URL: str = os.getenv("DATABASE_URL", DEFAULT_SQLITE_URL)
    SECRET_KEY: str = os.getenv("SECRET_KEY", INSECURE_DEFAULT_SECRET)
    ALGORITHM: str = os.getenv("ALGORITHM", "HS256")
    ACCESS_TOKEN_EXPIRE_MINUTES: int = int(os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES", "10080"))  # 7 days
    # Exact allowed browser origins, e.g. "https://settlemate.vercel.app"
    CORS_ORIGINS: list[str] = _csv("CORS_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000")
    # Optional regex, e.g. r"https://settlemate(-[a-z0-9-]+)?\.vercel\.app" to allow Vercel preview URLs.
    # In development localhost is always allowed.
    CORS_ORIGIN_REGEX: str = os.getenv("CORS_ORIGIN_REGEX", "")
    # Seed demo data automatically on first start when the database has no users (handy on a new host)
    AUTO_SEED: bool = os.getenv("AUTO_SEED", "false").strip().lower() in ("1", "true", "yes")

    @property
    def is_production(self) -> bool:
        return self.ENV == "production"

    @property
    def cors_origin_regex(self) -> str | None:
        parts = [p for p in (self.CORS_ORIGIN_REGEX,) if p]
        if not self.is_production:
            parts.append(LOCAL_ORIGIN_REGEX)
        return "|".join(f"(?:{p})" for p in parts) or None


settings = Settings()

if settings.is_production:
    if settings.SECRET_KEY == INSECURE_DEFAULT_SECRET or len(settings.SECRET_KEY) < 32:
        raise RuntimeError(
            "SECRET_KEY must be set to a long random value (32+ characters) when SETTLEMATE_ENV=production."
        )
