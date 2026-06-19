"""
models/prediccion.py 

Modelo ORM de la tabla "prediccion".
"""

from sqlalchemy import Column, Integer, String, Float, DateTime, ForeignKey
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func

from app.database import Base


class Prediccion(Base):
    """
    Guarda el resultado de cada predicción de demanda generada
    por el módulo de IA para una autoparte específica.
    """

    __tablename__ = "prediccion"

    id               = Column(Integer, primary_key=True, index=True, autoincrement=True)
    autoparte_id     = Column(Integer, ForeignKey("autoparte.id", ondelete="CASCADE"),
                              nullable=False, index=True)
    fecha_generada   = Column(DateTime, server_default=func.now(),
                              nullable=False, index=True)
    valor_prediccion = Column(Float, nullable=False)
    periodo          = Column(String(20), nullable=False)  # '30 días', '60 días', '90 días'
    modelo_usado     = Column(String(80), nullable=True)

    # ── Relaciones ───────────────────────────────────────────
    
    autoparte = relationship("Autoparte", back_populates="predicciones")

    def __repr__(self) -> str:
        return (
            f"<Prediccion id={self.id} autoparte_id={self.autoparte_id} "
            f"valor={self.valor_prediccion} periodo={self.periodo}>"
        )
