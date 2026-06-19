"""
repositories/prediccion_repo.py

Repositorio de Predicción — crea y consulta predicciones de demanda
generadas por el modelo de IA.
"""

from sqlalchemy.orm import Session
from sqlalchemy import select

from app.repositories.base import BaseRepository
from app.models.prediccion import Prediccion
from app.models.autoparte import Autoparte
from app.schemas.prediccion import PrediccionCrear, PrediccionActualizar


class PrediccionRepository(
    BaseRepository[Prediccion, PrediccionCrear, PrediccionActualizar]
):
    """Persistencia y consulta de predicciones de demanda."""

    def __init__(self) -> None:
        super().__init__(Prediccion)

    # ── Helpers ──────────────────────────────────────────────

    @staticmethod
    def _serializar_filas(rows: list) -> list[dict]:
        """Convierte filas ``(Prediccion, nombre)`` en dicts."""
        return [
            {
                **{c.name: getattr(pred, c.name) for c in pred.__table__.columns},
                "autoparte_nombre": nombre,
            }
            for pred, nombre in rows
        ]

    # ── Escritura ─────────────────────────────────────────────

    def crear_prediccion(
        self,
        db: Session,
        *,
        autoparte_id: int,
        valor_prediccion: float,
        periodo: str,
        modelo_usado: str,
    ) -> Prediccion:
        """Persiste una predicción de IA. Redondea el valor a 2 decimales."""
        pred = Prediccion(
            autoparte_id=autoparte_id,
            valor_prediccion=round(valor_prediccion, 2),
            periodo=periodo,
            modelo_usado=modelo_usado,
        )
        db.add(pred)
        db.commit()
        db.refresh(pred)
        return pred

    # ── Consultas ─────────────────────────────────────────────
    
    def obtener_por_autoparte(
        self,
        db: Session,
        autoparte_id: int,
    ) -> list[dict]:
        """Historial de predicciones de una autoparte con su nombre."""
        stmt = (
            select(Prediccion, Autoparte.nombre.label("autoparte_nombre"))
            .join(Autoparte, Prediccion.autoparte_id == Autoparte.id)
            .where(Prediccion.autoparte_id == autoparte_id)
            .order_by(Prediccion.fecha_generada.desc())
        )
        return self._serializar_filas(db.execute(stmt).all())

    def obtener_todas_con_nombre(
        self,
        db: Session,
        *,
        skip: int = 0,
        limit: int = 200,
    ) -> list[dict]:
        """Todas las predicciones con nombre de autoparte. Soporta paginación."""
        stmt = (
            select(Prediccion, Autoparte.nombre.label("autoparte_nombre"))
            .join(Autoparte, Prediccion.autoparte_id == Autoparte.id)
            .order_by(Prediccion.fecha_generada.desc())
            .offset(skip)
            .limit(limit)
        )
        return self._serializar_filas(db.execute(stmt).all())


prediccion_repo = PrediccionRepository()