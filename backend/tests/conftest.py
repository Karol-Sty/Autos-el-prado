"""
tests/conftest.py

Configuración global de pytest.

Usa SQLite en memoria para que las pruebas corran sin MySQL.
Crea las tablas automáticamente antes de cada test y las elimina al terminar.
"""

import pytest
from typing import Generator
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker, Session

from app.database import Base
# Importar todos los modelos para que Base los registre
from app.models.autoparte  import Autoparte   # noqa: F401
from app.models.movimiento import Movimiento  # noqa: F401
from app.models.usuario    import Usuario     # noqa: F401
from app.models.alerta     import Alerta      # noqa: F401
from app.models.auditoria       import Auditoria                # noqa: F401
from app.models.prediccion      import Prediccion               # noqa: F401
from app.models.compatibilidad  import AutoparteCompatibilidad  # noqa: F401


# ── Motor SQLite en memoria ──────────────────────────────────
# check_same_thread=False es necesario porque pytest puede usar hilos.
SQLITE_URL = "sqlite:///:memory:?check_same_thread=False"

engine = create_engine(SQLITE_URL, connect_args={"check_same_thread": False})
TestingSession = sessionmaker(bind=engine, autocommit=False, autoflush=False)


@pytest.fixture(scope="function")
def db() -> Generator[Session, None, None]:
    """
    Fixture que provee una sesión de base de datos limpia por test.
    Crea todas las tablas al inicio y las elimina al finalizar.
    """
    Base.metadata.create_all(bind=engine)
    session = TestingSession()
    try:
        yield session
    finally:
        session.close()
        Base.metadata.drop_all(bind=engine)


# ── Fixtures de entidades comunes ────────────────────────────

@pytest.fixture()
def autoparte_normal(db: Session) -> Autoparte:
    """Autoparte con stock suficiente."""
    ap = Autoparte(
        nombre="Alternador Toyota",
        codigo="ALT-TOY-001",
        categoria="Eléctrico",
        estado="Bueno",
        stock_actual=10,
        stock_minimo=3,
    )
    db.add(ap)
    db.commit()
    db.refresh(ap)
    return ap


@pytest.fixture()
def autoparte_stock_bajo(db: Session) -> Autoparte:
    """Autoparte con stock por debajo del mínimo."""
    ap = Autoparte(
        nombre="Filtro de aceite",
        codigo="FLT-ACE-001",
        categoria="Motor",
        estado="Bueno",
        stock_actual=1,
        stock_minimo=5,
    )
    db.add(ap)
    db.commit()
    db.refresh(ap)
    return ap


@pytest.fixture()
def autoparte_sin_stock(db: Session) -> Autoparte:
    """Autoparte sin unidades disponibles."""
    ap = Autoparte(
        nombre="Bomba de agua",
        codigo="BMB-AGU-001",
        categoria="Refrigeración",
        estado="Regular",
        stock_actual=0,
        stock_minimo=2,
    )
    db.add(ap)
    db.commit()
    db.refresh(ap)
    return ap


@pytest.fixture()
def usuario_admin(db: Session) -> Usuario:
    """Usuario con rol Administrador."""
    u = Usuario(
        nombre="Admin Test",
        correo="admin@elprado.com",
        contrasena_hash="hash_no_importa_en_tests",
        rol="Administrador",
    )
    db.add(u)
    db.commit()
    db.refresh(u)
    return u


@pytest.fixture()
def usuario_empleado(db: Session) -> Usuario:
    """Usuario con rol Empleado."""
    u = Usuario(
        nombre="Empleado Test",
        correo="empleado@elprado.com",
        contrasena_hash="hash_no_importa_en_tests",
        rol="Empleado",
    )
    db.add(u)
    db.commit()
    db.refresh(u)
    return u