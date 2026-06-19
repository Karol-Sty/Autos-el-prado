"""
services/auth_service.py

Autenticación JWT y hashing con bcrypt.
"""

import bcrypt
from datetime import datetime, timedelta, timezone
from typing import Annotated

from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from jose import JWTError, jwt
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import get_db
from app.models.usuario import Usuario
from app.repositories.usuario_repo import usuario_repo
from app.schemas.usuario import TokenData

settings = get_settings()

# ── OAuth2 — apunta al endpoint de login ─────────────────────

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/auth/login")

# ── Blacklist de refresh tokens revocados ────────────────────
# Estructura: {jti: expiry_datetime}
# Se limpia automáticamente al comprobar tokens expirados.
_refresh_blacklist: dict[str, datetime] = {}


class AuthService:
    """
    Servicio de autenticación.
    Se instancia una sola vez como singleton al final del archivo.
    """

    # ── Contraseñas ──────────────────────────────────────────

    def hashear_contrasena(self, contrasena: str) -> str:
        """Genera un hash bcrypt de la contraseña en texto plano."""
        return bcrypt.hashpw(
            contrasena.encode("utf-8")[:72],
            bcrypt.gensalt(),
        ).decode("utf-8")

    def verificar_contrasena(
        self, contrasena_plana: str, hash_guardado: str
    ) -> bool:
        """Compara una contraseña en texto plano contra su hash."""
        return bcrypt.checkpw(
            contrasena_plana.encode("utf-8")[:72],
            hash_guardado.encode("utf-8"),
        )

    # ── JWT ──────────────────────────────────────────────────

    def _crear_token(self, data: dict, expires_delta: timedelta, tipo: str) -> str:
        """Base interna para crear cualquier token JWT."""
        import uuid
        payload = data.copy()
        expira  = datetime.now(timezone.utc) + expires_delta
        payload.update({
            "exp":  expira,
            "tipo": tipo,
            "jti":  str(uuid.uuid4()),   # ID único para poder revocar
        })
        return jwt.encode(payload, settings.secret_key, algorithm=settings.algorithm)

    def crear_access_token(self, data: dict) -> str:
        """Genera un access token con vida corta (ACCESS_TOKEN_EXPIRE_MINUTES)."""
        return self._crear_token(
            data,
            timedelta(minutes=settings.access_token_expire_minutes),
            tipo="access",
        )

    def crear_refresh_token(self, data: dict) -> str:
        """Genera un refresh token con vida larga (REFRESH_TOKEN_EXPIRE_DAYS)."""
        return self._crear_token(
            data,
            timedelta(days=settings.refresh_token_expire_days),
            tipo="refresh",
        )

    def decodificar_token(self, token: str, *, tipo_esperado: str = "access") -> TokenData:
        """
        Decodifica y valida un JWT.
        - Valida que el claim `tipo` coincida con tipo_esperado.
        - Lanza HTTPException 401 si el token es inválido o expiró.
        """
        credenciales_exc = HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token inválido o expirado.",
            headers={"WWW-Authenticate": "Bearer"},
        )
        try:
            payload    = jwt.decode(token, settings.secret_key, algorithms=[settings.algorithm])
            correo:     str | None = payload.get("sub")
            rol:        str | None = payload.get("rol")
            usuario_id: int | None = payload.get("usuario_id")
            tipo:       str | None = payload.get("tipo", "access")
            jti:        str | None = payload.get("jti")

            if not correo or not rol or not usuario_id:
                raise credenciales_exc

            if tipo != tipo_esperado:
                raise credenciales_exc

            # Verificar blacklist (solo para refresh tokens)
            if tipo == "refresh" and jti and jti in _refresh_blacklist:
                raise credenciales_exc

            return TokenData(sub=correo, rol=rol, usuario_id=usuario_id, tipo=tipo)

        except JWTError:
            raise credenciales_exc

    def revocar_refresh(self, token: str) -> None:
        """
        Añade un refresh token a la blacklist en memoria.
        Limpia entradas ya expiradas para evitar crecimiento ilimitado.
        """
        try:
            payload = jwt.decode(
                token, settings.secret_key, algorithms=[settings.algorithm]
            )
            jti = payload.get("jti")
            exp = payload.get("exp")
            if jti and exp:
                expira = datetime.fromtimestamp(exp, tz=timezone.utc)
                _refresh_blacklist[jti] = expira

            # Limpiar tokens expirados de la blacklist
            ahora = datetime.now(timezone.utc)
            expirados = [k for k, v in _refresh_blacklist.items() if v < ahora]
            for k in expirados:
                del _refresh_blacklist[k]
        except JWTError:
            pass   # Token inválido; ignorar silenciosamente

    # ── Login ────────────────────────────────────────────────

    def autenticar(
        self, db: Session, correo: str, contrasena: str
    ) -> Usuario:
        """
        Valida credenciales y retorna el usuario autenticado.

        Distingue tres casos:
          1. Correo no existe      → 401 genérico
          2. Cuenta desactivada    → 403 con mensaje específico
          3. Contraseña incorrecta → 401 genérico
        """
        # Incluir inactivos para poder dar mensaje específico
        usuario = usuario_repo.obtener_por_correo(db, correo, incluir_inactivos=True)

        if not usuario:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Correo o contraseña incorrectos.",
            )

        if not self.verificar_contrasena(contrasena, usuario.contrasena_hash):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Correo o contraseña incorrectos.",
            )

        # Verificar cuenta activa DESPUÉS de validar credenciales
        if not usuario.activo:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Esta cuenta ha sido desactivada. Contacta al administrador.",
            )

        return usuario


# ── Singleton ────────────────────────────────────────────────

auth_service = AuthService()


# ── Dependencias FastAPI ─────────────────────────────────────

def get_usuario_actual(
    token: Annotated[str, Depends(oauth2_scheme)],
    db:    Annotated[Session, Depends(get_db)],
) -> Usuario:
    """
    Dependencia que decodifica el JWT e inyecta el usuario actual.
    Verifica usuario.activo; lanza 403 si la cuenta fue desactivada
    """
    token_data = auth_service.decodificar_token(token, tipo_esperado="access")
    usuario    = usuario_repo.obtener_por_id(db, token_data.usuario_id)

    if not usuario:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Usuario no encontrado.",
        )

    # bloquear tokens de cuentas desactivadas mid-sesión
    if not usuario.activo:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Tu cuenta ha sido desactivada. Contacta al administrador.",
        )

    return usuario


def solo_admin(
    usuario_actual: Annotated[Usuario, Depends(get_usuario_actual)],
) -> Usuario:
    """
    Dependencia que restringe el acceso solo a administradores.
    Lanza 403 si el usuario es Empleado.
    """
    if usuario_actual.rol != "Administrador":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Se requiere rol Administrador para esta acción.",
        )
    return usuario_actual


# Alias para claridad en routers donde ambos roles son válidos
empleado_o_admin = get_usuario_actual
