"""
models/__init__.py

Exporta todos los modelos ORM para que SQLAlchemy los registre
en Base.metadata al importar este paquete.
"""

from app.models.usuario         import Usuario
from app.models.autoparte       import Autoparte
from app.models.movimiento      import Movimiento
from app.models.alerta          import Alerta
from app.models.prediccion      import Prediccion
from app.models.auditoria       import Auditoria
from app.models.compatibilidad  import AutoparteCompatibilidad

__all__ = [
    "Usuario",
    "Autoparte",
    "Movimiento",
    "Alerta",
    "Prediccion",
    "Auditoria",
    "AutoparteCompatibilidad",
]
