"""
repositories/movimiento_repo.py

Repositorio de Movimiento.

Gestiona el registro y consulta de entradas y salidas de inventario.
Provee los datos históricos que usa el módulo de predicción LSTM.
"""

from datetime import date
from sqlalchemy.orm import Session
from sqlalchemy import select, func, and_

from app.repositories.base import BaseRepository
from app.models.movimiento import Movimiento
from app.models.autoparte  import Autoparte
from app.models.usuario    import Usuario
from app.schemas.movimiento import MovimientoCrear


class MovimientoRepository(
    BaseRepository[Movimiento, MovimientoCrear, MovimientoCrear]
):
    """
    Repositorio de acceso a datos para la entidad Movimiento.
    Registra entradas y salidas de inventario con soporte de filtros
    por autoparte, tipo, y rango de fechas.
    """

    def __init__(self) -> None:
        super().__init__(Movimiento)

    def crear_movimiento(
        self,
        db: Session,
        *,
        autoparte_id:     int,
        usuario_id:       int,
        tipo:             str,
        cantidad:         int,
        stock_resultante: int,
    ) -> Movimiento:
        """
        Registra un movimiento con todos sus campos.
        El stock_resultante ya viene calculado desde el Service.
        """
        mov = Movimiento(
            autoparte_id=autoparte_id,
            usuario_id=usuario_id,
            tipo=tipo,
            cantidad=cantidad,
            stock_resultante=stock_resultante,
        )
        db.add(mov)
        db.commit()
        db.refresh(mov)
        return mov

    def obtener_con_nombres(
        self,
        db: Session,
        *,
        skip: int = 0,
        limit: int = 100,
        autoparte_id: int | None = None,
        tipo: str | None = None,
        fecha_desde: date | None = None,
        fecha_hasta: date | None = None,
    ) -> list[dict]:
        """
        Retorna movimientos enriquecidos con nombre de autoparte
        y usuario. Aplica filtros opcionales.
        """
        stmt = (
            select(
                Movimiento,
                Autoparte.nombre.label("autoparte_nombre"),
                Usuario.nombre.label("usuario_nombre"),
            )
            .join(Autoparte, Movimiento.autoparte_id == Autoparte.id)
            .join(Usuario,   Movimiento.usuario_id   == Usuario.id)
        )

        filtros = []
        if autoparte_id:
            filtros.append(Movimiento.autoparte_id == autoparte_id)
        if tipo:
            filtros.append(Movimiento.tipo == tipo)
        if fecha_desde:
            filtros.append(func.date(Movimiento.fecha) >= fecha_desde)
        if fecha_hasta:
            filtros.append(func.date(Movimiento.fecha) <= fecha_hasta)
        if filtros:
            stmt = stmt.where(and_(*filtros))

        stmt = stmt.order_by(Movimiento.fecha.desc()).offset(skip).limit(limit)
        rows = db.execute(stmt).all()

        resultado = []
        for mov, ap_nombre, usr_nombre in rows:
            d = {c.name: getattr(mov, c.name) for c in mov.__table__.columns}
            d["autoparte_nombre"] = ap_nombre
            d["usuario_nombre"]   = usr_nombre
            resultado.append(d)
        return resultado

    def obtener_salidas_por_autoparte(
        self, db: Session, autoparte_id: int
    ) -> list[Movimiento]:
        """
        Retorna todas las salidas de una autoparte ordenadas por fecha.
        Usado por el módulo de predicción para construir la serie histórica.
        """
        stmt = (
            select(Movimiento)
            .where(
                and_(
                    Movimiento.autoparte_id == autoparte_id,
                    Movimiento.tipo == "Salida",
                )
            )
            .order_by(Movimiento.fecha.asc())
        )
        return list(db.execute(stmt).scalars().all())

    def contar_hoy(self, db: Session) -> int:
        """Cuenta movimientos registrados hoy (para el dashboard)."""
        stmt = select(func.count()).select_from(Movimiento).where(
            func.date(Movimiento.fecha) == func.curdate()
        )
        return db.execute(stmt).scalar_one()


movimiento_repo = MovimientoRepository()
