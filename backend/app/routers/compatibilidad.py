"""
routers/compatibilidad.py

Endpoints para gestión de compatibilidad estructurada de autopartes.

GET    /api/autopartes/{id}/compatibilidad          → listar compatibilidades
POST   /api/autopartes/{id}/compatibilidad          → agregar compatibilidad
DELETE /api/autopartes/{id}/compatibilidad/{comp_id} → eliminar compatibilidad
GET    /api/compatibilidad/buscar?marca=Toyota&modelo=Corolla&anio=2018
                                                    → buscar piezas compatibles
"""

from typing import Annotated
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session
from sqlalchemy import select, and_

from app.database import get_db
from app.models.usuario import Usuario
from app.models.autoparte import Autoparte
from app.models.compatibilidad import AutoparteCompatibilidad
from app.schemas.compatibilidad import CompatibilidadCrear, CompatibilidadOut
from app.schemas.autoparte import AutoparteOut
from app.services.auth_service import get_usuario_actual, solo_admin
from app.repositories.auditoria_repo import auditoria_repo

router = APIRouter(tags=["Compatibilidad"])

UsuarioActual = Annotated[Usuario, Depends(get_usuario_actual)]
SoloAdmin     = Annotated[Usuario, Depends(solo_admin)]
DB            = Annotated[Session, Depends(get_db)]


@router.get("/api/autopartes/{autoparte_id}/compatibilidad",
            response_model=list[CompatibilidadOut])
def listar_compatibilidades(
    autoparte_id: int,
    db:           DB,
    _usuario:     UsuarioActual,
):
    """Lista todos los registros de compatibilidad de una autoparte."""
    stmt = (
        select(AutoparteCompatibilidad)
        .where(AutoparteCompatibilidad.autoparte_id == autoparte_id)
        .order_by(AutoparteCompatibilidad.marca, AutoparteCompatibilidad.modelo)
    )
    return list(db.execute(stmt).scalars().all())


@router.post("/api/autopartes/{autoparte_id}/compatibilidad",
             response_model=CompatibilidadOut,
             status_code=status.HTTP_201_CREATED)
def agregar_compatibilidad(
    autoparte_id: int,
    datos:        CompatibilidadCrear,
    db:           DB,
    usuario:      SoloAdmin,
):
    """Agrega un registro de compatibilidad estructurado. Solo administradores."""
    # Verificar que la autoparte existe
    autoparte = db.get(Autoparte, autoparte_id)
    if not autoparte:
        raise HTTPException(status_code=404, detail="Autoparte no encontrada.")

    comp = AutoparteCompatibilidad(
        autoparte_id=autoparte_id,
        marca=datos.marca.strip().title(),
        modelo=datos.modelo.strip().title(),
        anio_desde=datos.anio_desde,
        anio_hasta=datos.anio_hasta,
    )
    db.add(comp)
    db.commit()
    db.refresh(comp)

    auditoria_repo.registrar(
        db,
        usuario_id=usuario.id,
        accion="Compatibilidad agregada",
        detalle=(
            f"Autoparte: {autoparte.nombre} | "
            f"{comp.marca} {comp.modelo} {comp.anio_desde}–{comp.anio_hasta}"
        ),
    )
    return comp


@router.delete("/api/autopartes/{autoparte_id}/compatibilidad/{comp_id}",
               status_code=status.HTTP_200_OK)
def eliminar_compatibilidad(
    autoparte_id: int,
    comp_id:      int,
    db:           DB,
    usuario:      SoloAdmin,
):
    """Elimina un registro de compatibilidad. Solo administradores."""
    comp = db.get(AutoparteCompatibilidad, comp_id)
    if not comp or comp.autoparte_id != autoparte_id:
        raise HTTPException(status_code=404, detail="Registro de compatibilidad no encontrado.")
    db.delete(comp)
    db.commit()
    return {"mensaje": "Compatibilidad eliminada."}


@router.get("/api/compatibilidad/buscar")
def buscar_compatibles(
    db:     DB,
    _u:     UsuarioActual,
    marca:  str = Query(..., description="Marca del vehículo (ej. Toyota)"),
    modelo: str = Query(..., description="Modelo del vehículo (ej. Corolla)"),
    anio:   int = Query(..., ge=1900, le=2100, description="Año del vehículo"),
):
    """
    Busca autopartes compatibles con un vehículo específico.
    Retorna todas las autopartes que tienen un registro de compatibilidad
    que cubre la combinación marca/modelo/año solicitada.
    """
    stmt = (
        select(Autoparte)
        .join(
            AutoparteCompatibilidad,
            AutoparteCompatibilidad.autoparte_id == Autoparte.id,
        )
        .where(
            and_(
                AutoparteCompatibilidad.marca.ilike(marca),
                AutoparteCompatibilidad.modelo.ilike(modelo),
                AutoparteCompatibilidad.anio_desde <= anio,
                AutoparteCompatibilidad.anio_hasta >= anio,
            )
        )
        .distinct()
        .order_by(Autoparte.categoria, Autoparte.nombre)
    )
    autopartes = list(db.execute(stmt).scalars().all())
    return autopartes
