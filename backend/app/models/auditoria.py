"""
models/auditoria.py 

Modelo ORM de la tabla "auditoria".
"""

from sqlalchemy import Column, Integer, String, Text, DateTime, ForeignKey
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func

from app.database import Base


class Auditoria(Base):
    """
    Registro de trazabilidad de todas las acciones del sistema.
    usuario_id es nullable para conservar el log aunque el
    usuario sea eliminado (ON DELETE SET NULL en la FK).
    """

    __tablename__ = "auditoria"

    id         = Column(Integer, primary_key=True, index=True, autoincrement=True)
    usuario_id = Column(Integer, ForeignKey("usuario.id", ondelete="SET NULL"),
                        nullable=True, index=True)
    accion     = Column(String(100), nullable=False, index=True)
    detalle    = Column(Text, nullable=True)
    fecha      = Column(DateTime, server_default=func.now(),
                        nullable=False, index=True)

    # ── Relaciones ───────────────────────────────────────────
    
    usuario = relationship("Usuario", back_populates="auditorias")

    def __repr__(self) -> str:
        return (
            f"<Auditoria id={self.id} accion={self.accion} "
            f"usuario_id={self.usuario_id}>"
        )
