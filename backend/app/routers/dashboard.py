"""
routers/dashboard.py

Métricas del dashboard y auditoría.
"""

from typing import Annotated
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session
from sqlalchemy import select, func, and_, desc, text
from datetime import date, timedelta, datetime

from app.database import get_db
from app.models.usuario import Usuario
from app.models.movimiento import Movimiento
from app.models.autoparte import Autoparte
from app.models.auditoria import Auditoria
from app.services.auth_service import get_usuario_actual, solo_admin
from app.repositories.autoparte_repo import autoparte_repo
from app.repositories.alerta_repo import alerta_repo
from app.repositories.movimiento_repo import movimiento_repo
from app.repositories.auditoria_repo import auditoria_repo

router = APIRouter(prefix="/api/dashboard", tags=["Dashboard"])

UsuarioActual = Annotated[Usuario, Depends(get_usuario_actual)]
SoloAdmin     = Annotated[Usuario, Depends(solo_admin)]
DB            = Annotated[Session, Depends(get_db)]


@router.get("/metricas")
def metricas_dashboard(db: DB, _usuario: UsuarioActual):
    """Métricas principales calculadas en BD."""
    metricas = autoparte_repo.metricas_resumen(db)
    metricas["alertas_pendientes"] = alerta_repo.contar_pendientes(db)
    metricas["movimientos_hoy"]    = movimiento_repo.contar_hoy(db)
    return metricas


@router.get("/movimientos-por-dia")
def movimientos_por_dia(
    db:       DB,
    _usuario: UsuarioActual,
    dias:     int = Query(7, ge=1, le=30, description="Últimos N días"),
):
    """Entradas y salidas agrupadas por día (cálculo en BD)."""
    fecha_inicio = date.today() - timedelta(days=dias - 1)
    stmt = (
        select(
            func.date(Movimiento.fecha).label("dia"),
            Movimiento.tipo,
            func.sum(Movimiento.cantidad).label("total"),
        )
        .where(func.date(Movimiento.fecha) >= fecha_inicio)
        .group_by(func.date(Movimiento.fecha), Movimiento.tipo)
        .order_by(func.date(Movimiento.fecha))
    )
    rows = db.execute(stmt).all()
    dias_range = [str(fecha_inicio + timedelta(days=i)) for i in range(dias)]
    resumen: dict[str, dict] = {d: {"dia": d, "Entrada": 0, "Salida": 0} for d in dias_range}
    for dia, tipo, total in rows:
        key = str(dia)
        if key in resumen:
            resumen[key][tipo] = int(total)
    return list(resumen.values())


@router.get("/stock-por-categoria")
def stock_por_categoria(db: DB, _usuario: UsuarioActual):
    """
    Cantidad total de unidades en stock agrupadas por categoría.
    Permite visualizar la distribución de inventario por tipo de pieza.
    """
    stmt = (
        select(
            Autoparte.categoria,
            func.sum(Autoparte.stock_actual).label("total_stock"),
            func.count(Autoparte.id).label("total_piezas"),
        )
        .group_by(Autoparte.categoria)
        .order_by(desc("total_stock"))
    )
    rows = db.execute(stmt).all()
    return [
        {"categoria": r.categoria, "total_stock": int(r.total_stock or 0),
         "total_piezas": int(r.total_piezas)}
        for r in rows
    ]


@router.get("/top-movimientos")
def top_autopartes_movidas(
    db:       DB,
    _usuario: UsuarioActual,
    dias:     int = Query(30, ge=1, le=90),
    limit:    int = Query(10, ge=1, le=50),
    tipo:     str = Query("Salida", pattern="^(Entrada|Salida)$"),
):
    """Top N autopartes con más movimientos en los últimos N días (cálculo en BD)."""
    fecha_inicio = date.today() - timedelta(days=dias)
    stmt = (
        select(
            Autoparte.id,
            Autoparte.nombre,
            Autoparte.codigo,
            Autoparte.categoria,
            func.sum(Movimiento.cantidad).label("total_movido"),
            func.count(Movimiento.id).label("num_movimientos"),
        )
        .join(Movimiento, Movimiento.autoparte_id == Autoparte.id)
        .where(
            and_(
                Movimiento.tipo == tipo,
                func.date(Movimiento.fecha) >= fecha_inicio,
            )
        )
        .group_by(Autoparte.id, Autoparte.nombre, Autoparte.codigo, Autoparte.categoria)
        .order_by(desc("total_movido"))
        .limit(limit)
    )
    rows = db.execute(stmt).all()
    return [
        {
            "autoparte_id":    r.id,
            "nombre":          r.nombre,
            "codigo":          r.codigo,
            "categoria":       r.categoria,
            "total_movido":    int(r.total_movido or 0),
            "num_movimientos": int(r.num_movimientos),
        }
        for r in rows
    ]


@router.get("/top-productos")
def top_productos(
    db:       DB,
    _usuario: UsuarioActual,
    limite:   int = Query(8, ge=1, le=20),
    dias:     int = Query(30, ge=1, le=365),
):
    """Alias de top-movimientos para compatibilidad"""
    return top_autopartes_movidas(db, _usuario, dias=dias, limit=limite, tipo="Salida")


@router.get("/distribucion-categoria")
def distribucion_categoria(db: DB, _usuario: UsuarioActual):
    """Alias de stock-por-categoria para compatibilidad"""
    return stock_por_categoria(db, _usuario)


@router.get("/alertas-por-categoria")
def alertas_por_categoria(db: DB, _usuario: UsuarioActual):
    """
    Autopartes con stock bajo o sin stock, agrupadas por categoría.
    Permite priorizar reabastecimiento por área del taller.
    """
    stmt = (
        select(
            Autoparte.categoria,
            func.sum(
                func.if_(Autoparte.stock_actual == 0, 1, 0)
            ).label("sin_stock"),
            func.sum(
                func.if_(
                    and_(Autoparte.stock_actual > 0,
                         Autoparte.stock_actual < Autoparte.stock_minimo),
                    1, 0
                )
            ).label("stock_bajo"),
        )
        .group_by(Autoparte.categoria)
        .having(
            func.sum(func.if_(Autoparte.stock_actual < Autoparte.stock_minimo, 1, 0)) > 0
        )
        .order_by(desc("sin_stock"))
    )
    rows = db.execute(stmt).all()
    return [
        {"categoria": r.categoria,
         "sin_stock": int(r.sin_stock or 0),
         "stock_bajo": int(r.stock_bajo or 0)}
        for r in rows
    ]


@router.get("/auditoria")
def ver_auditoria(
    db:          DB,
    _usuario:    SoloAdmin,
    skip:        int             = Query(0,    ge=0),
    limit:       int             = Query(100,  ge=1, le=500),
    usuario_id:  int | None      = Query(None, description="Filtrar por ID de usuario"),
    accion:      str | None      = Query(None, description="Filtrar por nombre de acción"),
    fecha_desde: date | None     = Query(None, description="Desde esta fecha"),
    fecha_hasta: date | None     = Query(None, description="Hasta esta fecha"),
):
    """
    Log de auditoría con filtros por usuario, acción y rango de fechas.
    Solo administradores.
    """
    return auditoria_repo.obtener_filtrado(
        db,
        skip=skip,
        limit=limit,
        usuario_id=usuario_id,
        accion=accion,
        fecha_desde=fecha_desde,
        fecha_hasta=fecha_hasta,
    )


@router.get("/acciones-auditoria")
def acciones_disponibles(db: DB, _usuario: SoloAdmin):
    """Lista de tipos de acción únicos en la auditoría para poblar el filtro dropdown."""
    stmt = select(Auditoria.accion).distinct().order_by(Auditoria.accion)
    return [r for r in db.execute(stmt).scalars().all()]


@router.delete("/auditoria/archivar", status_code=200)
def archivar_auditoria(
    db:       DB,
    _usuario: SoloAdmin,
    dias:     int = Query(365, ge=90, description="Eliminar registros más antiguos que N días"),
):
    """
    Política de retención: elimina registros de auditoría más antiguos que N días.
    Mínimo 90 días de retención obligatoria.
    Solo administradores.
    """
    eliminados = auditoria_repo.archivar_antiguos(db, dias_retencion=dias)
    return {"mensaje": f"Se archivaron {eliminados} registros anteriores a {dias} días.", "eliminados": eliminados}
