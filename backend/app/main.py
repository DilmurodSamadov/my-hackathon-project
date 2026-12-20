from __future__ import annotations

from contextlib import asynccontextmanager
from pathlib import Path

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from .database import PROJECT_ROOT
from .routes import ai_chat, analytics, assets, dashboard, inventory, purchases, reports

load_dotenv(PROJECT_ROOT / ".env")

FRONTEND_DIST = PROJECT_ROOT / "frontend" / "dist"


@asynccontextmanager
async def lifespan(_app: FastAPI):
    import sys

    backend_dir = str(Path(__file__).resolve().parent.parent)
    if backend_dir not in sys.path:
        sys.path.insert(0, backend_dir)
    from seed import ensure_seeded_once

    ensure_seeded_once()
    from .services.public_lots import load_public_lots
    load_public_lots()
    yield


app = FastAPI(
    title="AssetGuard AI • MVP 1.0",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:8000",
        "http://127.0.0.1:8000",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(HTTPException)
async def http_exception_handler(_request: Request, exc: HTTPException):
    if isinstance(exc.detail, dict) and "code" in exc.detail:
        return JSONResponse(status_code=exc.status_code, content=exc.detail)
    return JSONResponse(
        status_code=exc.status_code,
        content={"code": "HTTP_ERROR", "message": str(exc.detail), "field": None},
    )


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(_request: Request, exc: RequestValidationError):
    first = exc.errors()[0] if exc.errors() else {}
    loc = first.get("loc", [])
    field = str(loc[-1]) if loc else None
    msg = first.get("msg", "Kiritilgan ma’lumot noto‘g‘ri")
    return JSONResponse(
        status_code=422,
        content={"code": "VALIDATION_ERROR", "message": msg, "field": field},
    )


# Register API routes BEFORE SPA fallback
@app.get("/api/v1/health")
def health():
    return {"status": "ok", "app": "AssetGuard AI MVP 1.0"}


app.include_router(dashboard.router)
app.include_router(assets.router)
app.include_router(inventory.router)
app.include_router(reports.router)
app.include_router(analytics.router)
app.include_router(ai_chat.router)
app.include_router(purchases.router)


if (FRONTEND_DIST / "assets").exists():
    app.mount("/assets", StaticFiles(directory=str(FRONTEND_DIST / "assets")), name="frontend-assets")


@app.get("/{full_path:path}")
def spa_fallback(full_path: str):
    if full_path.startswith("api/"):
        raise HTTPException(
            status_code=404,
            detail={"code": "NOT_FOUND", "message": "API yo‘li topilmadi", "field": None},
        )
    if FRONTEND_DIST.exists():
        candidate = (FRONTEND_DIST / full_path).resolve()
        if (
            full_path
            and str(candidate).startswith(str(FRONTEND_DIST.resolve()))
            and candidate.is_file()
        ):
            return FileResponse(str(candidate))
        index_file = FRONTEND_DIST / "index.html"
        if index_file.exists():
            return FileResponse(str(index_file))
    return JSONResponse(
        status_code=200,
        content={
            "message": "AssetGuard AI backend ishlamoqda. Frontend build hali tayyorlanmagan.",
            "api_docs": "/docs",
        },
    )
