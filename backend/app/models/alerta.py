"""
models/alerta.py

Modelo ORM que define la entidad "alerta".
"""

from sqlalchemy import Column, Integer, String, Enum, DateTime, ForeignKey
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func

from app.database import Base


class Alerta(Base):
    """
    Alerta generada automáticamente cuando el stock de una
    autoparte cae por debajo del mínimo o llega a cero.
    """

    __tablename__ = "alerta"

    id           = Column(Integer, primary_key=True, index=True, autoincrement=True)
    autoparte_id = Column(Integer, ForeignKey("autoparte.id", ondelete="CASCADE"),
                          nullable=False, index=True)
    tipo_alerta  = Column(String(50), nullable=False)   # 'Stock bajo' | 'Sin stock'
    fecha_alerta = Column(DateTime, server_default=func.now(), nullable=False, index=True)
    estado       = Column(
                     Enum("Pendiente", "Cumplida"),
                     nullable=False,
                     default="Pendiente",
                     index=True,
                   )

    # ── Relaciones ───────────────────────────────────────────
    
    autoparte = relationship("Autoparte", back_populates="alertas")

    def __repr__(self) -> str:
        return (
            f"<Alerta id={self.id} tipo={self.tipo_alerta} "
            f"estado={self.estado} autoparte_id={self.autoparte_id}>"
        )
