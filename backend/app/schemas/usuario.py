"""
schemas/usuario.py

Esquemas Pydantic para Usuario y autenticación.
"""

from pydantic import BaseModel, EmailStr, field_validator
from typing import Literal
from datetime import datetime


# ── Schemas de Token (JWT) ───────────────────────────────────

class Token(BaseModel):
    """Respuesta del endpoint de login — incluye access y refresh token."""
    access_token:  str
    refresh_token: str
    token_type:    str = "bearer"


class TokenRefresh(BaseModel):
    """Body para el endpoint POST /auth/refresh."""
    refresh_token: str


class TokenData(BaseModel):
    """Payload decodificado del JWT."""
    sub:        str   # correo del usuario
    rol:        str
    usuario_id: int
    tipo:       str = "access"   # "access" | "refresh"


# ── Schemas de Usuario ───────────────────────────────────────

class UsuarioCrear(BaseModel):
    """Datos requeridos para crear un usuario (solo admin)."""
    nombre:     str
    correo:     EmailStr
    contrasena: str
    rol:        Literal["Administrador", "Empleado"] = "Empleado"

    @field_validator("contrasena")
    @classmethod
    def validar_contrasena(cls, v: str) -> str:
        if len(v) < 8:
            raise ValueError("La contraseña debe tener al menos 8 caracteres.")
        if not any(c.isdigit() for c in v):
            raise ValueError("La contraseña debe contener al menos un número.")
        return v

    @field_validator("nombre")
    @classmethod
    def validar_nombre(cls, v: str) -> str:
        if not v.strip():
            raise ValueError("El nombre no puede estar vacío.")
        return v.strip()


class UsuarioActualizar(BaseModel):
    """Campos editables de un usuario (todos opcionales)."""
    nombre: str | None = None
    rol:    Literal["Administrador", "Empleado"] | None = None
    activo: bool | None = None   # permite desactivar/reactivar


class UsuarioCambiarContrasena(BaseModel):
    """Schema para cambio de contraseña desde el perfil."""
    contrasena_actual: str
    contrasena_nueva:  str

    @field_validator("contrasena_nueva")
    @classmethod
    def validar_nueva(cls, v: str) -> str:
        if len(v) < 8:
            raise ValueError("La nueva contraseña debe tener al menos 8 caracteres.")
        if not any(c.isdigit() for c in v):
            raise ValueError("La nueva contraseña debe contener al menos un número.")
        return v


class UsuarioOut(BaseModel):
    """Datos de usuario que se devuelven al cliente (sin hash)."""
    id:        int
    nombre:    str
    correo:    str
    rol:       str
    activo:    bool
    creado_en: datetime

    model_config = {"from_attributes": True}


# ── Schemas de Perfil ────────────────────────────────────────

class PerfilActualizar(BaseModel):
    """Solo el nombre es editable desde el perfil propio."""
    nombre: str

    @field_validator("nombre")
    @classmethod
    def validar_nombre(cls, v: str) -> str:
        if not v.strip():
            raise ValueError("El nombre no puede estar vacío.")
        return v.strip()


class ActividadOut(BaseModel):
    """Una entrada de auditoría del usuario actual."""
    id:      int
    accion:  str
    detalle: str | None
    fecha:   datetime

    model_config = {"from_attributes": True}
