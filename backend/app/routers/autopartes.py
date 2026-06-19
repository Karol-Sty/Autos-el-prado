"""
routers/autopartes.py

CRUD de autopartes.
"""

from typing import Annotated
from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.usuario import Usuario
from app.schemas.autoparte import (
    AutoparteCrear, AutoparteActualizar, AutoparteOut,
    LoteVehiculo, ImportacionLoteOut,
)
from app.services.auth_service import get_usuario_actual, solo_admin
from app.services.inventario_service import inventario_service

router = APIRouter(prefix="/api/autopartes", tags=["Autopartes"])

UsuarioActual = Annotated[Usuario, Depends(get_usuario_actual)]
SoloAdmin     = Annotated[Usuario, Depends(solo_admin)]
DB            = Annotated[Session, Depends(get_db)]


@router.get("", response_model=list[AutoparteOut])
def listar_autopartes(
    db:              DB,
    _usuario:        UsuarioActual,
    skip:            int        = Query(0,    ge=0),
    limit:           int        = Query(100,  ge=1, le=500),
    busqueda:        str | None = Query(None),
    categoria:       str | None = Query(None),
    estado:          str | None = Query(None),
    marca_origen:    str | None = Query(None),
    modelo_origen:   str | None = Query(None),
    anio_desde:      str | None = Query(None),
    anio_hasta:      str | None = Query(None),
    ubicacion:       str | None = Query(None),
    vin_origen:      str | None = Query(None),
    solo_stock_bajo: bool       = Query(False),
    solo_sin_stock:  bool       = Query(False),
):
    """Lista autopartes con paginación y filtros server-side."""
    return inventario_service.listar_autopartes(
        db,
        skip=skip, limit=limit, busqueda=busqueda,
        categoria=categoria, estado=estado,
        marca_origen=marca_origen, modelo_origen=modelo_origen,
        anio_desde=anio_desde, anio_hasta=anio_hasta,
        ubicacion=ubicacion, vin_origen=vin_origen,
        solo_stock_bajo=solo_stock_bajo, solo_sin_stock=solo_sin_stock,
    )


@router.get("/{autoparte_id}", response_model=AutoparteOut)
def obtener_autoparte(autoparte_id: int, db: DB, _usuario: UsuarioActual):
    """Retorna el detalle de una autoparte por su ID."""
    return inventario_service.obtener_autoparte(db, autoparte_id)


@router.post("", response_model=AutoparteOut, status_code=status.HTTP_201_CREATED)
def crear_autoparte(datos: AutoparteCrear, db: DB, usuario: SoloAdmin):
    """Registra una nueva autoparte. Solo administradores."""
    return inventario_service.registrar_autoparte(db, datos=datos, usuario_id=usuario.id)


@router.post(
    "/lote",
    response_model=ImportacionLoteOut,
    status_code=status.HTTP_201_CREATED,
)
def crear_lote(lote: LoteVehiculo, db: DB, usuario: SoloAdmin):
    """
    Importación masiva: registra hasta 100 piezas de un vehículo desguazado.

    Los datos del vehículo (marca, modelo, año, VIN) se heredan en cada pieza
    que no los sobreescriba explícitamente. Las piezas con código duplicado
    se omiten (no provocan error 400 para no bloquear el lote completo).

    Ejemplo de body:
    {
      "marca": "Toyota", "modelo": "Corolla", "anio": "2018", "vin": "1NXBR12E4WZ186213",
      "piezas": [
        { "nombre": "Alternador 12V", "categoria": "Eléctrico", "codigo": "ALT-TOY-001", "stock_actual": 1 },
        { "nombre": "Radiador", "categoria": "Refrigeración", "codigo": "RAD-TOY-001" }
      ]
    }
    """
    return inventario_service.registrar_lote(db, lote=lote, usuario_id=usuario.id)


@router.patch("/{autoparte_id}", response_model=AutoparteOut)
def editar_autoparte(autoparte_id: int, datos: AutoparteActualizar, db: DB, usuario: SoloAdmin):
    """Edita parcialmente una autoparte. Solo administradores."""
    return inventario_service.editar_autoparte(
        db, autoparte_id=autoparte_id, datos=datos, usuario_id=usuario.id
    )


@router.delete("/{autoparte_id}", status_code=status.HTTP_200_OK)
def eliminar_autoparte(autoparte_id: int, db: DB, usuario: SoloAdmin):
    """Elimina una autoparte. Solo administradores."""
    autoparte = inventario_service.eliminar_autoparte(
        db, autoparte_id=autoparte_id, usuario_id=usuario.id
    )
    return {"mensaje": f"Autoparte '{autoparte.nombre}' eliminada correctamente."}
