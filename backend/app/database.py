"""
database.py 

Conexión a MySQL con SQLAlchemy 2.0.

Define:
  - Engine      → conexión al servidor MySQL
  - SessionLocal → fábrica de sesiones de base de datos
  - Base        → clase base de la que heredan todos los modelos ORM
  - get_db()    → dependencia de FastAPI que entrega y cierra sesiones
"""

from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker, declarative_base, Session
from typing import Generator

from app.config import get_settings

settings = get_settings()

# ── Motor de base de datos ───────────────────────────────────

# pool_pre_ping=True: verifica la conexión antes de usarla
# pool_size=10: hasta 10 conexiones simultáneas en el pool
# max_overflow=20: hasta 20 conexiones extra en picos de carga
engine = create_engine(
    settings.database_url,
    pool_pre_ping=True,
    pool_size=10,
    max_overflow=20,
    echo=(settings.app_env == "development"),  # imprime SQL en dev
)

# ── Fábrica de sesiones ──────────────────────────────────────

# autocommit=False: los cambios requieren commit() explícito
# autoflush=False:  evita flushes automáticos inesperados
SessionLocal = sessionmaker(
    bind=engine,
    autocommit=False,
    autoflush=False,
)

# ── Clase base para todos los modelos ORM ───────────────────

Base = declarative_base()


# ── Dependencia de FastAPI ───────────────────────────────────

def get_db() -> Generator[Session, None, None]:
    """
    Generador que provee una sesión de base de datos por request.

    Uso en un router:
        @router.get("/")
        def endpoint(db: Session = Depends(get_db)):
            ...

    El bloque finally garantiza que la sesión siempre se cierre,
    incluso si ocurre una excepción durante el request.
    """
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
