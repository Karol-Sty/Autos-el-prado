"""
schemas/movimiento.py 

Esquemas Pydantic para Movimiento.
"""

from pydantic import BaseModel, field_validator
from typing import Literal
from datetime import datetime

MOTIVOS_ENTRADA = Literal["Compra", "Devolución", "Ajuste de inventario", "Otro"]
MOTIVOS_SALIDA  = Literal["Venta", "Uso interno", "Desecho", "Devolución a proveedor", "Otro"]


class MovimientoCrear(BaseModel):
    """Datos para registrar un movimiento de inventario."""
    autoparte_id: int
    tipo:         Literal["Entrada", "Salida"]
    cantidad:     int
    motivo:       str | None = None   # libre pero validado por tipo en el service

    @field_validator("cantidad")
    @classmethod
    def cantidad_positiva(cls, v: int) -> int:
        if v <= 0:
            raise ValueError("La cantidad debe ser mayor a cero.")
        return v


class MovimientoOut(BaseModel):
    """Movimiento devuelto al cliente."""
    id:               int
    autoparte_id:     int
    usuario_id:       int
    tipo:             str
    cantidad:         int
    motivo:           str | None
    fecha:            datetime
    stock_resultante: int
    # Campos enriquecidos desde JOIN
    autoparte_nombre: str | None = None
    usuario_nombre:   str | None = None

    model_config = {"from_attributes": True}
