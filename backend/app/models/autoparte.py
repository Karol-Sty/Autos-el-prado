"""
models/autoparte.py 

Modelo ORM de la tabla "autoparte".
"""

from sqlalchemy import Column, Integer, String, Enum, DateTime
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func

from app.database import Base


class Autoparte(Base):
    """
    Representa una autoparte del inventario. 
    Incluye datos de la pieza (nombre, categoría, stock) y
    datos del vehículo de origen del que fue extraída.
    """

    __tablename__ = "autoparte"

    id             = Column(Integer, primary_key=True, index=True, autoincrement=True)
    nombre         = Column(String(150), nullable=False)
    categoria      = Column(String(80),  nullable=False, index=True)
    codigo         = Column(String(50),  nullable=False, unique=True, index=True)
    compatibilidad = Column(String(300), nullable=True)
    ubicacion      = Column(String(150), nullable=True)
    estado         = Column(
                       Enum("Bueno", "Regular", "Dañado"),
                       nullable=False,
                       default="Bueno",
                       index=True,
                   )
    stock_actual   = Column(Integer, nullable=False, default=0)
    stock_minimo   = Column(Integer, nullable=False, default=2)

    # ── Datos del vehículo de origen ─────────────────────────

    marca_origen   = Column(String(80), nullable=True)
    modelo_origen  = Column(String(80), nullable=True)
    anio_origen    = Column(String(4),  nullable=True)
    vin_origen     = Column(String(50), nullable=True)

    creado_en      = Column(DateTime, server_default=func.now(), nullable=False)
    actualizado_en = Column(DateTime, server_default=func.now(),
                            onupdate=func.now(), nullable=False)

    # ── Relaciones ───────────────────────────────────────────

    movimientos      = relationship("Movimiento",      back_populates="autoparte", lazy="select")
    compatibilidades = relationship("AutoparteCompatibilidad", back_populates="autoparte",
                                   cascade="all, delete-orphan", lazy="select")
    alertas      = relationship("Alerta",      back_populates="autoparte",
                                cascade="all, delete-orphan", lazy="select")
    predicciones = relationship("Prediccion",  back_populates="autoparte",
                                cascade="all, delete-orphan", lazy="select")

    # ── Propiedades calculadas ───────────────────────────────
    
    @property
    def estado_stock(self) -> str:
        """Calcula el estado de stock en tiempo real."""
        if self.stock_actual == 0:
            return "Sin stock"
        if self.stock_actual < self.stock_minimo:
            return "Stock bajo"
        return "Normal"

    @property
    def necesita_alerta(self) -> bool:
        """True si el stock está por debajo del mínimo."""
        return self.stock_actual < self.stock_minimo

    def __repr__(self) -> str:
        return f"<Autoparte id={self.id} codigo={self.codigo} stock={self.stock_actual}>"
