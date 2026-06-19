"""
routers/usuarios.py

Gestión de usuarios (solo admin).
"""

from typing import Annotated
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from sqlalchemy import select

from app.database import get_db
from app.models.usuario import Usuario
from app.models.movimiento import Movimiento
from app.schemas.usuario import UsuarioCrear, UsuarioOut, UsuarioActualizar
from app.services.auth_service import solo_admin, get_usuario_actual, auth_service
from app.repositories.usuario_repo import usuario_repo
from app.repositories.auditoria_repo import auditoria_repo

router = APIRouter(prefix="/api/usuarios", tags=["Usuarios"])

SoloAdmin     = Annotated[Usuario, Depends(solo_admin)]
UsuarioActual = Annotated[Usuario, Depends(get_usuario_actual)]
DB            = Annotated[Session, Depends(get_db)]


@router.get("", response_model=list[UsuarioOut])
def listar_usuarios(db: DB, _usuario: SoloAdmin):
    """Lista todos los usuarios (activos e inactivos). Solo administradores."""
    return usuario_repo.listar_todos(db, incluir_inactivos=True)


@router.post("", response_model=UsuarioOut, status_code=201)
def crear_usuario(datos: UsuarioCrear, db: DB, usuario: SoloAdmin):
    """Crea un nuevo usuario. Solo administradores."""
    if usuario_repo.correo_existe(db, datos.correo):
        raise HTTPException(status_code=409, detail="El correo ya está registrado.")
    contrasena_hash = auth_service.hashear_contrasena(datos.contrasena)
    nuevo = usuario_repo.crear_con_hash(
        db,
        nombre=datos.nombre,
        correo=datos.correo,
        contrasena_hash=contrasena_hash,
        rol=datos.rol,
    )
    auditoria_repo.registrar(
        db,
        usuario_id=usuario.id,
        accion="Creación de usuario",
        detalle=f"Nuevo usuario: {nuevo.nombre} | Rol: {nuevo.rol} | ID: {nuevo.id}",
    )
    return nuevo


@router.patch("/{usuario_id}", response_model=UsuarioOut)
def actualizar_usuario(
    usuario_id: int,
    datos: UsuarioActualizar,
    db: DB,
    usuario: SoloAdmin,
):
    objetivo = usuario_repo.obtener_por_id(db, usuario_id)
    if not objetivo:
        raise HTTPException(status_code=404, detail="Usuario no encontrado.")

    # No puede desactivarse a sí mismo
    if datos.activo is False and usuario_id == usuario.id:
        raise HTTPException(
            status_code=400,
            detail="No puedes desactivar tu propia cuenta.",
        )

    actualizado = usuario_repo.actualizar(db, db_obj=objetivo, datos=datos)

    cambios = datos.model_dump(exclude_unset=True)
    auditoria_repo.registrar(
        db,
        usuario_id=usuario.id,
        accion="Actualización de usuario",
        detalle=f"Usuario ID: {usuario_id} | Cambios: {cambios}",
    )
    return actualizado


@router.patch("/{usuario_id}/desactivar", response_model=UsuarioOut)
def desactivar_usuario(usuario_id: int, db: DB, usuario: SoloAdmin):
    """
    Atajo explícito para desactivar una cuenta sin eliminarla.
    Útil cuando el empleado tiene movimientos y no puede ser borrado.
    Su sesión activa se rechazará en el próximo request gracias a la
    verificación de `activo` en get_usuario_actual.
    """
    if usuario_id == usuario.id:
        raise HTTPException(status_code=400, detail="No puedes desactivar tu propia cuenta.")

    objetivo = usuario_repo.obtener_por_id(db, usuario_id)
    if not objetivo:
        raise HTTPException(status_code=404, detail="Usuario no encontrado.")
    if not objetivo.activo:
        raise HTTPException(status_code=409, detail="La cuenta ya está desactivada.")

    resultado = usuario_repo.set_activo(db, objetivo, activo=False)
    auditoria_repo.registrar(
        db,
        usuario_id=usuario.id,
        accion="Desactivación de usuario",
        detalle=f"Cuenta desactivada: {objetivo.nombre} | ID: {usuario_id}",
    )
    return resultado


@router.patch("/{usuario_id}/reactivar", response_model=UsuarioOut)
def reactivar_usuario(usuario_id: int, db: DB, usuario: SoloAdmin):
    """Reactiva una cuenta previamente desactivada."""
    objetivo = usuario_repo.obtener_por_id(db, usuario_id)
    if not objetivo:
        raise HTTPException(status_code=404, detail="Usuario no encontrado.")
    if objetivo.activo:
        raise HTTPException(status_code=409, detail="La cuenta ya está activa.")

    resultado = usuario_repo.set_activo(db, objetivo, activo=True)
    auditoria_repo.registrar(
        db,
        usuario_id=usuario.id,
        accion="Reactivación de usuario",
        detalle=f"Cuenta reactivada: {objetivo.nombre} | ID: {usuario_id}",
    )
    return resultado


@router.delete("/{usuario_id}", status_code=200)
def eliminar_usuario(usuario_id: int, db: DB, usuario: SoloAdmin):
    """
    Elimina un usuario permanentemente.
    Si tiene movimientos, sugiere desactivarlo en su lugar.
    """
    if usuario_id == usuario.id:
        raise HTTPException(status_code=400, detail="No puedes eliminar tu propio usuario.")

    objetivo = usuario_repo.obtener_por_id(db, usuario_id)
    if not objetivo:
        raise HTTPException(status_code=404, detail="Usuario no encontrado.")

    stmt = select(Movimiento).where(Movimiento.usuario_id == usuario_id).limit(1)
    if db.scalars(stmt).first():
        raise HTTPException(
            status_code=409,
            detail=(
                f"'{objetivo.nombre}' tiene movimientos registrados y no puede eliminarse. "
                "Usa PATCH /desactivar para bloquear su acceso sin perder el historial."
            ),
        )

    nombre = objetivo.nombre
    usuario_repo.eliminar(db, id=usuario_id)
    auditoria_repo.registrar(
        db,
        usuario_id=usuario.id,
        accion="Eliminación de usuario",
        detalle=f"Usuario eliminado: {nombre} | ID: {usuario_id}",
    )
    return {"mensaje": f"Usuario '{nombre}' eliminado correctamente."}
