"""
routers/predicciones.py

Generación y consulta de predicciones IA.
"""

from typing import Annotated
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.usuario import Usuario
from app.schemas.prediccion import PrediccionCrear, PrediccionOut
from app.services.auth_service import solo_admin
from app.services.prediccion_service import prediccion_service
from app.repositories.prediccion_repo import prediccion_repo

router = APIRouter(prefix="/api/predicciones", tags=["Predicciones"])

SoloAdmin = Annotated[Usuario, Depends(solo_admin)]
DB        = Annotated[Session, Depends(get_db)]


@router.post("", status_code=202)
def generar_prediccion(datos: PrediccionCrear, db: DB, usuario: SoloAdmin):
    """
    Lanza el entrenamiento LSTM en segundo plano.

    Retorna HTTP 202 Accepted con { job_id, estado: "procesando" }.
    El cliente debe hacer polling a GET /job/{job_id} para el resultado.
    """
    return prediccion_service.generar(
        db,
        autoparte_id=datos.autoparte_id,
        periodo=datos.periodo,
        modelo=datos.modelo,
        usuario_id=usuario.id,
    )


@router.get("/job/{job_id}")
def estado_prediccion(job_id: str, _usuario: SoloAdmin):
    """
    Polling del estado de un job de predicción.

    Estados posibles:
      - "procesando" → sigue entrenando, reintentar en 2 s
      - "completado" → resultado disponible en .resultado
      - "error"      → .error contiene el mensaje de fallo
    """
    return prediccion_service.estado_job(job_id)


@router.get("", response_model=list[PrediccionOut])
def listar_predicciones(db: DB, _usuario: SoloAdmin):
    """Lista todas las predicciones generadas. Solo admin."""
    return prediccion_repo.obtener_todas_con_nombre(db)


@router.get("/autoparte/{autoparte_id}", response_model=list[PrediccionOut])
def predicciones_por_autoparte(autoparte_id: int, db: DB, _usuario: SoloAdmin):
    """Historial de predicciones de una autoparte específica."""
    return prediccion_repo.obtener_por_autoparte(db, autoparte_id)
