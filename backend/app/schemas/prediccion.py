"""
schemas/prediccion.py 

Schemas Pydantic para Prediccion.
"""

from pydantic import BaseModel
from typing import Literal
from datetime import datetime


class PrediccionCrear(BaseModel):
    """Solicitud de predicción enviada desde el frontend."""
    autoparte_id: int
    periodo:      Literal["30 días", "60 días", "90 días"]
    modelo:       Literal["LSTM", "Lineal", "Polinomial grado 2", "Polinomial grado 3"] = "LSTM"


class PrediccionOut(BaseModel):
    id:               int
    autoparte_id:     int
    fecha_generada:   datetime
    valor_prediccion: float
    periodo:          str
    modelo_usado:     str | None
    autoparte_nombre: str | None = None

    model_config = {"from_attributes": True}


class PrediccionActualizar(BaseModel):
    """Schema de actualización de predicción (no se usa actualmente)."""
    periodo:          str | None = None
    valor_prediccion: float | None = None
    modelo_usado:     str | None = None