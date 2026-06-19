"""
main.py

Punto de entrada de la aplicación FastAPI.
"""

from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from slowapi import Limiter, _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded
from slowapi.util import get_remote_address

from app.config import get_settings
from app.database import engine, Base

import app.models  # noqa: F401

from app.routers.auth            import router as router_auth
from app.routers.autopartes      import router as router_autopartes
from app.routers.movimientos     import router as router_movimientos
from app.routers.alertas         import router as router_alertas
from app.routers.predicciones    import router as router_predicciones
from app.routers.usuarios        import router as router_usuarios
from app.routers.dashboard       import router as router_dashboard
from app.routers.perfil          import router as router_perfil
from app.routers.compatibilidad  import router as router_compatibilidad

settings = get_settings()

# ── Rate limiter global ───────────────────────────────────────
limiter = Limiter(key_func=get_remote_address)


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Ciclo de vida: crea tablas en startup."""
    Base.metadata.create_all(bind=engine)
    yield


app = FastAPI(
    title=settings.app_name,
    version="10.0.0",
    description=(
        "API REST del sistema de gestión de inventario de autopartes "
        "para Autos El Prado S.A.S."
    ),
    docs_url="/docs",
    redoc_url="/redoc",
    lifespan=lifespan,
)

# ── Middleware de rate limiting ───────────────────────────────
app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)

# ── CORS ─────────────────────────────────────────────────────
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ── Routers ───────────────────────────────────────────────────
app.include_router(router_auth)
app.include_router(router_autopartes)
app.include_router(router_compatibilidad)
app.include_router(router_movimientos)
app.include_router(router_alertas)
app.include_router(router_predicciones)
app.include_router(router_usuarios)
app.include_router(router_dashboard)
app.include_router(router_perfil)


@app.get("/health", tags=["Sistema"])
def health():
    """Health check para Docker y monitoreo."""
    return {"status": "ok", "app": settings.app_name}


@app.get("/", tags=["Sistema"])
def raiz():
    return {"mensaje": "API Autos El Prado funcionando.", "docs": "/docs"}
