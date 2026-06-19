"""
schemas/alerta.py 

Schemas Pydantic para Alerta.
"""

from pydantic import BaseModel
from typing import Literal
from datetime import datetime


class AlertaOut(BaseModel):
    id:               int
    autoparte_id:     int
    tipo_alerta:      str
    fecha_alerta:     datetime
    estado:           str
    autoparte_nombre: str | None = None

    model_config = {"from_attributes": True}


class AlertaActualizar(BaseModel):
    estado: Literal["Pendiente", "Cumplida"]
