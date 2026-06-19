"""
repositories/alerta_repo.py 

Repositorio de Alerta.

Este módulo implementa "AlertaRepository", encargado de gestionar
las consultas, creación y actualización de alertas de inventario.

"""

from sqlalchemy.orm import Session
from sqlalchemy import select, and_, func

from app.repositories.base import BaseRepository
from app.models.alerta    import Alerta
from app.models.autoparte import Autoparte
from app.schemas.alerta   import AlertaActualizar


class AlertaRepository(
    BaseRepository[Alerta, AlertaActualizar, AlertaActualizar]
):
    """
    Repositorio de acceso a datos para la entidad Alerta.
    Gestiona la creación, consulta y actualización de alertas
    de stock bajo y sin stock generadas automáticamente.
    """

    def __init__(self) -> None:
        super().__init__(Alerta)

    def existe_pendiente(
        self, db: Session, autoparte_id: int, tipo_alerta: str
    ) -> bool:
        """
        Verifica si ya existe una alerta pendiente del mismo tipo
        para la autoparte. Evita duplicados al recalcular alertas.
        """
        stmt = select(Alerta).where(
            and_(
                Alerta.autoparte_id == autoparte_id,
                Alerta.tipo_alerta  == tipo_alerta,
                Alerta.estado       == "Pendiente",
            )
        )
        return db.execute(stmt).scalar_one_or_none() is not None

    def crear_alerta(
        self, db: Session, *, autoparte_id: int, tipo_alerta: str
    ) -> Alerta:
        """Crea una alerta nueva para una autoparte."""
        alerta = Alerta(autoparte_id=autoparte_id, tipo_alerta=tipo_alerta)
        db.add(alerta)
        db.commit()
        db.refresh(alerta)
        return alerta

    def obtener_pendientes(self, db: Session) -> list[dict]:
        """Retorna alertas pendientes con nombre de autoparte."""
        stmt = (
            select(Alerta, Autoparte.nombre.label("autoparte_nombre"))
            .join(Autoparte, Alerta.autoparte_id == Autoparte.id)
            .where(Alerta.estado == "Pendiente")
            .order_by(Alerta.fecha_alerta.desc())
        )
        rows = db.execute(stmt).all()
        resultado = []
        for alerta, nombre in rows:
            d = {c.name: getattr(alerta, c.name) for c in alerta.__table__.columns}
            d["autoparte_nombre"] = nombre
            resultado.append(d)
        return resultado

    def obtener_todas_con_nombre(self, db: Session) -> list[dict]:
        """Retorna todas las alertas con nombre de autoparte."""
        stmt = (
            select(Alerta, Autoparte.nombre.label("autoparte_nombre"))
            .join(Autoparte, Alerta.autoparte_id == Autoparte.id)
            .order_by(Alerta.fecha_alerta.desc())
        )
        rows = db.execute(stmt).all()
        resultado = []
        for alerta, nombre in rows:
            d = {c.name: getattr(alerta, c.name) for c in alerta.__table__.columns}
            d["autoparte_nombre"] = nombre
            resultado.append(d)
        return resultado

    def marcar_cumplida(self, db: Session, alerta_id: int) -> Alerta | None:
        """Cambia el estado de una alerta a 'Cumplida'."""
        alerta = db.get(Alerta, alerta_id)
        if alerta:
            alerta.estado = "Cumplida"
            db.commit()
            db.refresh(alerta)
        return alerta

    def contar_pendientes(self, db: Session) -> int:
        """Total de alertas pendientes (para el dashboard)."""
        stmt = (
            select(func.count()).select_from(Alerta)
            .where(Alerta.estado == "Pendiente")
        )
        return db.execute(stmt).scalar_one()


alerta_repo = AlertaRepository()
