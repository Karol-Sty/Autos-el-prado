"""
routers/alertas.py 

Gestión de alertas de stock.
"""

from typing import Annotated
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.usuario import Usuario
from app.schemas.alerta import AlertaOut
from app.services.auth_service import get_usuario_actual, solo_admin
from app.services.inventario_service import inventario_service
from app.repositories.alerta_repo import alerta_repo
from app.repositories.auditoria_repo import auditoria_repo

router = APIRouter(prefix="/api/alertas", tags=["Alertas"])

UsuarioActual = Annotated[Usuario, Depends(get_usuario_actual)]
SoloAdmin     = Annotated[Usuario, Depends(solo_admin)]
DB            = Annotated[Session, Depends(get_db)]


@router.get("", response_model=list[AlertaOut])
def listar_alertas(db: DB, _usuario: UsuarioActual):
    """Lista todas las alertas con nombre de autoparte."""
    return alerta_repo.obtener_todas_con_nombre(db)


@router.get("/pendientes", response_model=list[AlertaOut])
def alertas_pendientes(db: DB, _usuario: UsuarioActual):
    """Lista solo alertas con estado Pendiente."""
    return alerta_repo.obtener_pendientes(db)


@router.patch("/{alerta_id}/cumplida", response_model=AlertaOut)
def marcar_cumplida(alerta_id: int, db: DB, usuario: SoloAdmin):
    """Marca una alerta como Cumplida. Solo administradores."""
    alerta = alerta_repo.marcar_cumplida(db, alerta_id)
    if not alerta:
        raise HTTPException(status_code=404, detail="Alerta no encontrada.")
    auditoria_repo.registrar(
        db,
        usuario_id=usuario.id,
        accion="Alerta marcada cumplida",
        detalle=f"Alerta ID: {alerta_id}",
    )
    return alerta


@router.post("/recalcular", status_code=200)
def recalcular_alertas(db: DB, usuario: SoloAdmin):
    """Recalcula todas las alertas del inventario. Solo admin."""
    nuevas = inventario_service.recalcular_todas_alertas(db)
    return {"mensaje": f"Recálculo completo. Alertas nuevas generadas: {nuevas}"}
