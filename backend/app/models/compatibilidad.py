"""
models/compatibilidad.py

Tabla de compatibilidad estructurada de autopartes.
"""

from sqlalchemy import Column, Integer, SmallInteger, String, ForeignKey
from sqlalchemy.orm import relationship

from app.database import Base


class AutoparteCompatibilidad(Base):
    """
    Registro de compatibilidad: una autoparte sirve para
    los vehículos [marca] [modelo] entre [anio_desde] y [anio_hasta].

    Una autoparte puede tener múltiples registros de compatibilidad.
    """

    __tablename__ = "autoparte_compatibilidad"

    id           = Column(Integer,     primary_key=True, autoincrement=True)
    autoparte_id = Column(Integer,     ForeignKey("autoparte.id", ondelete="CASCADE"),
                          nullable=False, index=True)
    marca        = Column(String(80),  nullable=False, index=True)
    modelo       = Column(String(80),  nullable=False, index=True)
    anio_desde   = Column(SmallInteger, nullable=False)
    anio_hasta   = Column(SmallInteger, nullable=False)

    # Relación inversa
    autoparte = relationship("Autoparte", back_populates="compatibilidades")

    def __repr__(self) -> str:
        return (
            f"<Compatibilidad autoparte={self.autoparte_id} "
            f"{self.marca} {self.modelo} {self.anio_desde}-{self.anio_hasta}>"
        )
