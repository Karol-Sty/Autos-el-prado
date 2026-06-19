"""
routers/auth.py

Endpoints de autenticación.
"""

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request, status
from fastapi.security import OAuth2PasswordRequestForm
from slowapi import Limiter
from slowapi.util import get_remote_address
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import get_db
from app.models.usuario import Usuario
from app.schemas.usuario import Token, TokenRefresh, UsuarioOut
from app.services.auth_service import auth_service, get_usuario_actual
from app.repositories.auditoria_repo import auditoria_repo

settings = get_settings()
router   = APIRouter(prefix="/api/auth", tags=["Autenticación"])
limiter  = Limiter(key_func=get_remote_address)


@router.post("/login", response_model=Token)
@limiter.limit(settings.login_rate_limit)
def login(
    request:   Request,                                           # requerido por slowapi
    form_data: Annotated[OAuth2PasswordRequestForm, Depends()],
    db:        Annotated[Session, Depends(get_db)],
):
    """
    Autentica al usuario y devuelve access_token + refresh_token.

    Rate limit: máx 5 intentos por minuto por IP (configurable en .env).
    """
    usuario = auth_service.autenticar(db, form_data.username, form_data.password)

    payload = {
        "sub":        usuario.correo,
        "rol":        usuario.rol,
        "usuario_id": usuario.id,
    }

    access_token  = auth_service.crear_access_token(payload)
    refresh_token = auth_service.crear_refresh_token(payload)

    auditoria_repo.registrar(
        db,
        usuario_id=usuario.id,
        accion="Inicio de sesión",
        detalle=f"Usuario: {usuario.nombre} | Rol: {usuario.rol}",
    )

    return Token(access_token=access_token, refresh_token=refresh_token)


@router.post("/refresh", response_model=Token)
def renovar_token(
    body: TokenRefresh,
    db:   Annotated[Session, Depends(get_db)],
):
    """
    Renueva el access token usando un refresh token válido.

    El refresh token anterior se revoca (rotación de tokens) y se emiten
    un nuevo par access + refresh. Si el refresh token está en la blacklist
    o ha expirado, retorna 401.
    """
    from app.repositories.usuario_repo import usuario_repo

    token_data = auth_service.decodificar_token(
        body.refresh_token, tipo_esperado="refresh"
    )
    usuario = usuario_repo.obtener_por_id(db, token_data.usuario_id)

    if not usuario or not usuario.activo:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Usuario no encontrado o desactivado.",
        )

    # Revocar el refresh token usado (rotación)
    auth_service.revocar_refresh(body.refresh_token)

    payload = {
        "sub":        usuario.correo,
        "rol":        usuario.rol,
        "usuario_id": usuario.id,
    }
    return Token(
        access_token=auth_service.crear_access_token(payload),
        refresh_token=auth_service.crear_refresh_token(payload),
    )


@router.post("/logout", status_code=status.HTTP_200_OK)
def logout(
    body:           TokenRefresh,
    usuario_actual: Annotated[Usuario, Depends(get_usuario_actual)],
):
    """
    Cierra sesión revocando el refresh token.
    El access token expirará por su propio TTL.
    """
    auth_service.revocar_refresh(body.refresh_token)
    return {"mensaje": "Sesión cerrada correctamente."}


@router.get("/me", response_model=UsuarioOut)
def obtener_perfil(
    usuario_actual: Annotated[Usuario, Depends(get_usuario_actual)],
):
    """Retorna los datos del usuario autenticado (desde el JWT)."""
    return usuario_actual
