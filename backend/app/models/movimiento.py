"""
models/movimiento.py 

Modelo ORM de la tabla "movimiento".
"""

from sqlalchemy import Column, Integer, String, Enum, DateTime, ForeignKey
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func

from app.database import Base


class Movimiento(Base):
    """
    Registra cada entrada o salida de una autoparte del inventario.
    Cada movimiento guarda el stock resultante para garantizar
    la trazabilidad histórica aunque el stock cambie después.
    """

    __tablename__ = "movimiento"

    id               = Column(Integer, primary_key=True, index=True, autoincrement=True)
    autoparte_id     = Column(Integer, ForeignKey("autoparte.id", ondelete="RESTRICT"),
                              nullable=False, index=True)
    usuario_id       = Column(Integer, ForeignKey("usuario.id",   ondelete="RESTRICT"),
                              nullable=False)
    tipo             = Column(
                         Enum("Entrada", "Salida"),
                         nullable=False,
                         index=True,
                       )
    cantidad         = Column(Integer, nullable=False)
    motivo           = Column(String(100), nullable=True)
    fecha            = Column(DateTime, server_default=func.now(),
                              nullable=False, index=True)
    stock_resultante = Column(Integer, nullable=False)

    # ── Relaciones ───────────────────────────────────────────
    
    autoparte = relationship("Autoparte", back_populates="movimientos")
    usuario   = relationship("Usuario",   back_populates="movimientos")

    def __repr__(self) -> str:
        return (
            f"<Movimiento id={self.id} tipo={self.tipo} "
            f"cantidad={self.cantidad} autoparte_id={self.autoparte_id}>"
        )
