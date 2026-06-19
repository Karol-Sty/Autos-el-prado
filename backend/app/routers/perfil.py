"""
routers/perfil.py 

Endpoints del perfil del usuario autenticado.

GET   /api/perfil              → datos del usuario actual
PATCH /api/perfil              → editar nombre
POST  /api/perfil/cambiar-contrasena → cambiar contraseña
GET   /api/perfil/actividad    → últimas 50 acciones del usuario
"""

from typing import Annotated
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from sqlalchemy import select

from app.database import get_db
from app.models.usuario import Usuario
from app.models.auditoria import Auditoria
from app.schemas.usuario import (
    UsuarioOut,
    PerfilActualizar,
    UsuarioCambiarContrasena,
    ActividadOut,
)
from app.services.auth_service import auth_service, get_usuario_actual
from app.repositories.usuario_repo import usuario_repo
from app.repositories.auditoria_repo import auditoria_repo

router = APIRouter(prefix="/api/perfil", tags=["Perfil"])


@router.get("", response_model=UsuarioOut)
def obtener_perfil(
    usuario_actual: Annotated[Usuario, Depends(get_usuario_actual)],
):
    """Retorna los datos del usuario autenticado."""
    return usuario_actual


@router.patch("", response_model=UsuarioOut)
def actualizar_perfil(
    datos:          PerfilActualizar,
    usuario_actual: Annotated[Usuario, Depends(get_usuario_actual)],
    db:             Annotated[Session, Depends(get_db)],
):
    """Permite al usuario editar su propio nombre."""
    usuario_actual.nombre = datos.nombre
    db.commit()
    db.refresh(usuario_actual)

    auditoria_repo.registrar(
        db,
        usuario_id=usuario_actual.id,
        accion="Editó perfil",
        detalle=f"Nuevo nombre: {datos.nombre}",
    )

    return usuario_actual


@router.post("/cambiar-contrasena", status_code=status.HTTP_200_OK)
def cambiar_contrasena(
    datos:          UsuarioCambiarContrasena,
    usuario_actual: Annotated[Usuario, Depends(get_usuario_actual)],
    db:             Annotated[Session, Depends(get_db)],
):
    """Permite al usuario cambiar su propia contraseña."""
    if not auth_service.verificar_contrasena(
        datos.contrasena_actual, usuario_actual.contrasena_hash
    ):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="La contraseña actual es incorrecta.",
        )

    usuario_actual.contrasena_hash = auth_service.hashear_contrasena(
        datos.contrasena_nueva
    )
    db.commit()

    auditoria_repo.registrar(
        db,
        usuario_id=usuario_actual.id,
        accion="Cambió contraseña",
        detalle="Contraseña actualizada desde el perfil.",
    )

    return {"mensaje": "Contraseña actualizada correctamente."}


@router.get("/actividad", response_model=list[ActividadOut])
def obtener_actividad(
    usuario_actual: Annotated[Usuario, Depends(get_usuario_actual)],
    db: Annotated[Session, Depends(get_db)],
):
    """Retorna las últimas 50 acciones del usuario autenticado."""

    stmt = (
        select(Auditoria)
        .where(Auditoria.usuario_id == usuario_actual.id)
        .order_by(Auditoria.fecha.desc())
        .limit(50)
    )

    return db.scalars(stmt).all()