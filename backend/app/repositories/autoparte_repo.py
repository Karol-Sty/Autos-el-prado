"""
repositories/autoparte_repo.py

Repositorio de Autoparte.

Hereda el CRUD de BaseRepository y agrega consultas específicas
del dominio de inventario de autopartes.
"""

from sqlalchemy.orm import Session
from sqlalchemy import select, func, or_

from app.repositories.base import BaseRepository
from app.models.autoparte import Autoparte
from app.schemas.autoparte import AutoparteCrear, AutoparteActualizar


class AutoparteRepository(
    BaseRepository[Autoparte, AutoparteCrear, AutoparteActualizar]
):
    """
    Repositorio de acceso a datos para la entidad Autoparte.
    Hereda el CRUD genérico de BaseRepository y agrega consultas
    específicas de inventario: búsqueda, filtros de stock y métricas.
    """

    def __init__(self) -> None:
        super().__init__(Autoparte)

    # ── Consultas específicas ────────────────────────────────

    def obtener_por_codigo(self, db: Session, codigo: str) -> Autoparte | None:
        """Busca una autoparte por su código único."""
        stmt = select(Autoparte).where(Autoparte.codigo == codigo.upper())
        return db.execute(stmt).scalar_one_or_none()

    def obtener_con_stock_bajo(self, db: Session) -> list[Autoparte]:
        """Retorna autopartes cuyo stock actual < stock mínimo."""
        stmt = select(Autoparte).where(
            Autoparte.stock_actual < Autoparte.stock_minimo
        )
        return list(db.execute(stmt).scalars().all())

    def obtener_sin_stock(self, db: Session) -> list[Autoparte]:
        """Retorna autopartes sin unidades disponibles."""
        stmt = select(Autoparte).where(Autoparte.stock_actual == 0)
        return list(db.execute(stmt).scalars().all())

    def obtener_por_categoria(
        self, db: Session, categoria: str
    ) -> list[Autoparte]:
        """Filtra autopartes por categoría."""
        stmt = select(Autoparte).where(Autoparte.categoria == categoria)
        return list(db.execute(stmt).scalars().all())

    def buscar(self, db: Session, termino: str) -> list[Autoparte]:
        """Búsqueda por nombre, código o compatibilidad (LIKE)."""
        like = f"%{termino}%"
        stmt = select(Autoparte).where(
            or_(
                Autoparte.nombre.ilike(like),
                Autoparte.codigo.ilike(like),
                Autoparte.compatibilidad.ilike(like),
                Autoparte.marca_origen.ilike(like),
            )
        )
        return list(db.execute(stmt).scalars().all())

    def filtrar(
        self,
        db: Session,
        *,
        skip: int = 0,
        limit: int = 100,
        categoria: str | None = None,
        estado: str | None = None,
        marca_origen: str | None = None,
        modelo_origen: str | None = None,
        anio_desde: str | None = None,
        anio_hasta: str | None = None,
        ubicacion: str | None = None,
        vin_origen: str | None = None,
        solo_stock_bajo: bool = False,
        solo_sin_stock: bool = False,
    ) -> list[Autoparte]:
        """
        Filtrado avanzado completamente en el servidor.
        Reemplaza el filtrado client-side del frontend de Inventario.
        Solo descarga al cliente los registros que cumplen los criterios.
        """
        from sqlalchemy import and_

        filtros = []

        if categoria:
            filtros.append(Autoparte.categoria == categoria)
        if estado:
            filtros.append(Autoparte.estado == estado)
        if marca_origen:
            filtros.append(Autoparte.marca_origen.ilike(f"%{marca_origen}%"))
        if modelo_origen:
            filtros.append(Autoparte.modelo_origen.ilike(f"%{modelo_origen}%"))
        if anio_desde:
            filtros.append(Autoparte.anio_origen >= anio_desde)
        if anio_hasta:
            filtros.append(Autoparte.anio_origen <= anio_hasta)
        if ubicacion:
            filtros.append(Autoparte.ubicacion.ilike(f"%{ubicacion}%"))
        if vin_origen:
            filtros.append(Autoparte.vin_origen.ilike(f"%{vin_origen}%"))
        if solo_sin_stock:
            filtros.append(Autoparte.stock_actual == 0)
        elif solo_stock_bajo:
            filtros.append(Autoparte.stock_actual < Autoparte.stock_minimo)
            filtros.append(Autoparte.stock_actual > 0)

        stmt = select(Autoparte)
        if filtros:
            stmt = stmt.where(and_(*filtros))
        stmt = stmt.offset(skip).limit(limit)

        return list(db.execute(stmt).scalars().all())

    def actualizar_stock(
        self, db: Session, autoparte: Autoparte, nuevo_stock: int
    ) -> Autoparte:
        """Actualiza directamente el stock_actual de una autoparte."""
        autoparte.stock_actual = nuevo_stock
        db.commit()
        db.refresh(autoparte)
        return autoparte

    def metricas_resumen(self, db: Session) -> dict:
        """Retorna métricas generales del inventario para el dashboard."""
        total       = db.execute(select(func.count()).select_from(Autoparte)).scalar_one()
        sin_stock   = db.execute(
            select(func.count()).select_from(Autoparte)
            .where(Autoparte.stock_actual == 0)
        ).scalar_one()
        stock_bajo  = db.execute(
            select(func.count()).select_from(Autoparte)
            .where(Autoparte.stock_actual < Autoparte.stock_minimo)
            .where(Autoparte.stock_actual > 0)
        ).scalar_one()
        unidades    = db.execute(
            select(func.coalesce(func.sum(Autoparte.stock_actual), 0))
        ).scalar_one()

        return {
            "total_autopartes": total,
            "sin_stock":        sin_stock,
            "stock_bajo":       stock_bajo,
            "unidades_totales": unidades,
        }


# Instancia singleton — se importa directamente en services y routers
autoparte_repo = AutoparteRepository()
