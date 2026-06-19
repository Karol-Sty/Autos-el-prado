"""
repositories/usuario_repo.py

Repositorio de Usuario.
"""

from sqlalchemy.orm import Session
from sqlalchemy import select

from app.repositories.base import BaseRepository
from app.models.usuario import Usuario
from app.schemas.usuario import UsuarioCrear, UsuarioActualizar


class UsuarioRepository(
    BaseRepository[Usuario, UsuarioCrear, UsuarioActualizar]
):
    """Repositorio de acceso a datos para la entidad Usuario."""

    def __init__(self) -> None:
        super().__init__(Usuario)

    def obtener_por_correo(
        self,
        db: Session,
        correo: str,
        *,
        incluir_inactivos: bool = False,
    ) -> Usuario | None:
        """
        Busca un usuario por correo.

        Por defecto solo devuelve usuarios activos. Pasar
        incluir_inactivos=True para validar credenciales y mostrar
        un mensaje de "cuenta desactivada" en lugar de "no existe".
        """
        stmt = select(Usuario).where(Usuario.correo == correo.lower().strip())
        if not incluir_inactivos:
            stmt = stmt.where(Usuario.activo.is_(True))
        return db.execute(stmt).scalar_one_or_none()

    def correo_existe(self, db: Session, correo: str) -> bool:
        """Verifica si un correo ya está registrado (activo o no)."""
        stmt = select(Usuario).where(Usuario.correo == correo.lower().strip())
        return db.execute(stmt).scalar_one_or_none() is not None

    def crear_con_hash(
        self, db: Session, *, nombre: str, correo: str,
        contrasena_hash: str, rol: str
    ) -> Usuario:
        """
        Crea un usuario recibiendo el hash ya calculado.
        El hash lo genera AuthService con bcrypt — el repo
        solo persiste datos, no tiene lógica de negocio.
        """
        usuario = Usuario(
            nombre=nombre,
            correo=correo.lower().strip(),
            contrasena_hash=contrasena_hash,
            rol=rol,
            activo=True,
        )
        db.add(usuario)
        db.commit()
        db.refresh(usuario)
        return usuario

    def cambiar_contrasena(
        self, db: Session, usuario: Usuario, nuevo_hash: str
    ) -> Usuario:
        """Actualiza el hash de contraseña de un usuario."""
        usuario.contrasena_hash = nuevo_hash
        db.commit()
        db.refresh(usuario)
        return usuario

    def set_activo(
        self, db: Session, usuario: Usuario, *, activo: bool
    ) -> Usuario:
        """Activa o desactiva una cuenta de usuario."""
        usuario.activo = activo
        db.commit()
        db.refresh(usuario)
        return usuario

    def listar_todos(
        self,
        db: Session,
        *,
        incluir_inactivos: bool = True,
    ) -> list[Usuario]:
        """Lista usuarios. Por defecto incluye inactivos para el panel admin."""
        stmt = select(Usuario).order_by(Usuario.creado_en.desc())
        if not incluir_inactivos:
            stmt = stmt.where(Usuario.activo.is_(True))
        return list(db.execute(stmt).scalars().all())


usuario_repo = UsuarioRepository()
