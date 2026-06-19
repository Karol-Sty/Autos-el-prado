"""
schemas/compatibilidad.py

Esquemas Pydantic para la compatibilidad estructurada de autopartes.
"""

from pydantic import BaseModel, model_validator


class CompatibilidadCrear(BaseModel):
    """Agrega un registro de compatibilidad a una autoparte."""
    marca:      str
    modelo:     str
    anio_desde: int
    anio_hasta: int

    @model_validator(mode="after")
    def validar_anios(self) -> "CompatibilidadCrear":
        if self.anio_desde > self.anio_hasta:
            raise ValueError("anio_desde no puede ser mayor que anio_hasta.")
        if not (1900 <= self.anio_desde <= 2100) or not (1900 <= self.anio_hasta <= 2100):
            raise ValueError("Años fuera de rango válido (1900–2100).")
        return self


class CompatibilidadOut(BaseModel):
    """Datos de un registro de compatibilidad."""
    id:          int
    autoparte_id: int
    marca:       str
    modelo:      str
    anio_desde:  int
    anio_hasta:  int

    model_config = {"from_attributes": True}
