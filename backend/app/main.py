from contextlib import asynccontextmanager
from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from app.core.config import settings
from app.core.database import Base, engine
from app.core.migrations import run_migrations
import app.models.models  # Ensure models are imported before creating tables
import app.models.verification  # noqa: F401  (verification, audit and report tables)
import app.models.rental  # noqa: F401  (localities, tenancies, reviews)
import app.models.paperwork  # noqa: F401  (Paperwork Copilot library)
import app.models.agreements  # noqa: F401  (AI agreement assistant)
from app.api.v1 import api_v1_router

def _auto_seed_if_empty() -> None:
    """On a fresh host (empty database) optionally load the demo data once."""
    import importlib.util
    from pathlib import Path
    from app.core.database import SessionLocal
    from app.models.models import User

    db = SessionLocal()
    try:
        if db.query(User).count() > 0:
            return
    finally:
        db.close()
    seed_path = Path(__file__).resolve().parent.parent / "seed.py"
    spec = importlib.util.spec_from_file_location("settlemate_seed", seed_path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    module.seed()


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Create tables on startup (no Alembic yet)
    Base.metadata.create_all(bind=engine)
    run_migrations(engine)
    if settings.AUTO_SEED:
        _auto_seed_if_empty()
    yield

app = FastAPI(
    title="SettleMate API",
    version="1.0.0",
    description="Minimal backend for SettleMate flatmate discovery and connection management",
    lifespan=lifespan,
    # Interactive API docs are handy locally but shouldn't be public in production
    docs_url=None if settings.is_production else "/docs",
    redoc_url=None if settings.is_production else "/redoc",
    openapi_url=None if settings.is_production else "/openapi.json",
)

# CORS Middleware for Next.js dev origin
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_origin_regex=settings.cors_origin_regex,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.exception_handler(RequestValidationError)
async def validation_exception_handler(request: Request, exc: RequestValidationError):
    """Return a single human-readable message instead of Pydantic's error list."""
    messages = []
    for err in exc.errors():
        field = str(err["loc"][-1]) if err.get("loc") else "input"
        msg = err.get("msg", "is invalid").removeprefix("Value error, ")
        messages.append(f"{field}: {msg}")
    return JSONResponse(
        status_code=422,
        content={"detail": "; ".join(messages) or "Invalid request"},
    )

# Mount API v1 router
app.include_router(api_v1_router, prefix="/api/v1")

@app.get("/")
def root():
    return {"name": "SettleMate API", "version": "1.0.0", "status": "running"}

@app.get("/api/v1/health")
def health():
    return {"status": "healthy"}
