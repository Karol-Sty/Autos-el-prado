"""
schemas/autoparte.py

Esquemas Pydantic para Autoparte.
"""

from pydantic import BaseModel, field_validator
from typing import Literal
from datetime import datetime


CATEGORIAS = Literal[
    "Motor", "Transmisión", "Carrocería", "Eléctrico",
    "Suspensión", "Refrigeración", "Dirección",
    "Iluminación", "Frenos", "A/C", "Otro"
]

ESTADOS = Literal["Bueno", "Regular", "Dañado"]


# ── Schema base de autoparte ──────────────────────────────────

class AutoparteCrear(BaseModel):
    """Datos necesarios para registrar una autoparte nueva."""
    nombre:         str
    categoria:      CATEGORIAS
    codigo:         str
    compatibilidad: str | None = None
    ubicacion:      str | None = None
    estado:         ESTADOS    = "Bueno"
    stock_actual:   int        = 0
    stock_minimo:   int        = 2
    marca_origen:   str
    modelo_origen:  str
    anio_origen:    str
    vin_origen:     str | None = None

    @field_validator("stock_actual", "stock_minimo")
    @classmethod
    def no_negativo(cls, v: int) -> int:
        if v < 0:
            raise ValueError("El stock no puede ser negativo.")
        return v

    @field_validator("codigo")
    @classmethod
    def codigo_upper(cls, v: str) -> str:
        return v.strip().upper()

    @field_validator("anio_origen")
    @classmethod
    def validar_anio(cls, v: str) -> str:
        if not v.isdigit() or not (1900 <= int(v) <= 2100):
            raise ValueError("Año de origen inválido.")
        return v


class AutoparteActualizar(BaseModel):
    """Todos los campos son opcionales para edición parcial (PATCH)."""
    nombre:         str | None = None
    categoria:      CATEGORIAS | None = None
    compatibilidad: str | None = None
    ubicacion:      str | None = None
    estado:         ESTADOS    | None = None
    stock_minimo:   int        | None = None
    marca_origen:   str        | None = None
    modelo_origen:  str        | None = None
    anio_origen:    str        | None = None
    vin_origen:     str        | None = None


class AutoparteOut(BaseModel):
    """Datos de autoparte devueltos al cliente."""
    id:             int
    nombre:         str
    categoria:      str
    codigo:         str
    compatibilidad: str | None
    ubicacion:      str | None
    estado:         str
    stock_actual:   int
    stock_minimo:   int
    marca_origen:   str | None
    modelo_origen:  str | None
    anio_origen:    str | None
    vin_origen:     str | None
    estado_stock:   str
    creado_en:      datetime
    actualizado_en: datetime

    model_config = {"from_attributes": True}


# ── Schemas de importación masiva ───────────────────────

class AutoparteLoteItem(BaseModel):
    """
    Una autoparte dentro de un lote de desguazado.

    Si no se especifican marca_origen/modelo_origen/anio_origen/vin_origen,
    se heredan del vehículo padre definido en el LoteVehiculo.
    """
    nombre:         str
    categoria:      CATEGORIAS
    codigo:         str
    ubicacion:      str | None = None
    estado:         ESTADOS    = "Bueno"
    stock_actual:   int        = 1
    stock_minimo:   int        = 1
    compatibilidad: str | None = None
    # Sobreescribir origen si difiere del vehículo
    marca_origen:   str | None = None
    modelo_origen:  str | None = None
    anio_origen:    str | None = None
    vin_origen:     str | None = None

    @field_validator("codigo")
    @classmethod
    def codigo_upper(cls, v: str) -> str:
        return v.strip().upper()


class LoteVehiculo(BaseModel):
    """
    Cuerpo del POST /api/autopartes/lote.

    Representa un vehículo desguazado con todas sus piezas.
    Los datos del vehículo se heredan en cada pieza que no los sobreescriba.
    """
    # Datos del vehículo fuente (se heredan en todas las piezas)
    marca:   str
    modelo:  str
    anio:    str
    vin:     str | None = None

    # Lista de piezas a registrar (mínimo 1, máximo 100 por lote)
    piezas:  list[AutoparteLoteItem]

    @field_validator("piezas")
    @classmethod
    def validar_piezas(cls, v: list) -> list:
        if not v:
            raise ValueError("El lote debe contener al menos una pieza.")
        if len(v) > 100:
            raise ValueError("Un lote no puede superar las 100 piezas.")
        return v

    @field_validator("anio")
    @classmethod
    def validar_anio(cls, v: str) -> str:
        if not v.isdigit() or not (1900 <= int(v) <= 2100):
            raise ValueError("Año del vehículo inválido.")
        return v


class ImportacionLoteOut(BaseModel):
    """Respuesta del endpoint POST /api/autopartes/lote."""
    creadas:    int
    omitidas:   int         # piezas con código duplicado
    errores:    list[str]   # mensajes de validación por pieza
    autopartes: list[AutoparteOut]
