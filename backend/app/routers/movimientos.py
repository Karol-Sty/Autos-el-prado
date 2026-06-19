"""
routers/movimientos.py 

Registro y consulta de movimientos.
"""

from datetime import date
from typing import Annotated
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.usuario import Usuario
from app.schemas.movimiento import MovimientoCrear, MovimientoOut
from app.services.auth_service import get_usuario_actual
from app.services.movimiento_service import movimiento_service

router = APIRouter(prefix="/api/movimientos", tags=["Movimientos"])

UsuarioActual = Annotated[Usuario, Depends(get_usuario_actual)]
DB            = Annotated[Session, Depends(get_db)]


@router.post("", response_model=MovimientoOut, status_code=201)
def registrar_movimiento(
    datos:   MovimientoCrear,
    db:      DB,
    usuario: UsuarioActual,
):
    """Registra una entrada o salida. Disponible para Administrador y Empleado."""
    return movimiento_service.registrar(
        db,
        autoparte_id=datos.autoparte_id,
        usuario_id=usuario.id,
        tipo=datos.tipo,
        cantidad=datos.cantidad,
        motivo=datos.motivo,
    )


@router.get("", response_model=list[MovimientoOut])
def listar_movimientos(
    db:           DB,
    _usuario:     UsuarioActual,
    skip:         int        = Query(0,   ge=0),
    limit:        int        = Query(100, ge=1, le=500),
    autoparte_id: int | None = Query(None),
    tipo:         str | None = Query(None, pattern="^(Entrada|Salida)$"),
    fecha_desde:  date | None = Query(None),
    fecha_hasta:  date | None = Query(None),
):
    """Lista movimientos con filtros opcionales."""
    return movimiento_service.listar(
        db,
        skip=skip,
        limit=limit,
        autoparte_id=autoparte_id,
        tipo=tipo,
        fecha_desde=fecha_desde,
        fecha_hasta=fecha_hasta,
    )
