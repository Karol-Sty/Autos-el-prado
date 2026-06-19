"""
models/usuario.py

Modelo ORM de la tabla "usuario".
"""

from sqlalchemy import Column, Integer, String, Enum, DateTime, Boolean
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func

from app.database import Base


class Usuario(Base):
    """
    Representa un usuario del sistema.

    Roles:
      - Administrador: acceso total (CRUD, alertas, predicciones)
      - Empleado: solo consulta y registro de movimientos básicos

    Estado:
      - activo=True  → puede iniciar sesión (estado normal)
      - activo=False → cuenta desactivada; el token existente es
                       rechazado en get_usuario_actual
    """

    __tablename__ = "usuario"

    id              = Column(Integer, primary_key=True, index=True, autoincrement=True)
    nombre          = Column(String(100), nullable=False)
    correo          = Column(String(150), nullable=False, unique=True, index=True)
    contrasena_hash = Column(String(255), nullable=False)
    rol             = Column(
                        Enum("Administrador", "Empleado", name="rol_enum"),
                        nullable=False,
                        default="Empleado",
                    )
    activo          = Column(Boolean, nullable=False, default=True, index=True)
    creado_en       = Column(DateTime, server_default=func.now(), nullable=False)

    # ── Relaciones ───────────────────────────────────────────

    # Un usuario puede registrar muchos movimientos
    movimientos = relationship("Movimiento", back_populates="usuario",
                               lazy="select")
    # Un usuario genera muchos registros de auditoría
    auditorias  = relationship("Auditoria",  back_populates="usuario",
                               lazy="select")

    def __repr__(self) -> str:
        return f"<Usuario id={self.id} correo={self.correo} rol={self.rol} activo={self.activo}>"
