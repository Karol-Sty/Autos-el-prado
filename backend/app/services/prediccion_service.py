"""
services/prediccion_service.py

Predicción de demanda con LSTM (PyTorch).
"""

import asyncio
import uuid
import numpy as np
import pandas as pd
import torch
import torch.nn as nn
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.database import SessionLocal
from app.repositories.movimiento_repo import movimiento_repo
from app.repositories.prediccion_repo import prediccion_repo
from app.repositories.auditoria_repo import auditoria_repo
from app.repositories.autoparte_repo import autoparte_repo

# ── Pool de hilos para el entrenamiento ──────────────────────
# max_workers=2: limita a 2 entrenamientos simultáneos para no saturar CPU
_executor = ThreadPoolExecutor(max_workers=2, thread_name_prefix="lstm_worker")

# ── Store en memoria de jobs activos ─────────────────────────
# { job_id: { "estado": "procesando"|"completado"|"error",
#             "resultado": dict | None,
#             "error": str | None,
#             "creado_en": datetime } }
_jobs: dict[str, dict] = {}

# Limpieza automática: eliminar jobs con más de 1 hora de antigüedad
_JOB_TTL_SEGUNDOS = 3600


def _limpiar_jobs_viejos() -> None:
    ahora = datetime.now(timezone.utc)
    expirados = [
        jid for jid, j in _jobs.items()
        if (ahora - j["creado_en"]).total_seconds() > _JOB_TTL_SEGUNDOS
    ]
    for jid in expirados:
        del _jobs[jid]


# ── Arquitectura LSTM ────────────────────────────────────────

class _LSTMDemanda(nn.Module):
    """
    Red LSTM para predecir demanda semanal de una autoparte.

    Entrada:    1 feature (cantidad vendida esa semana).
    LSTM:       2 capas de 64 unidades con dropout del 20 %.
    Capa densa: 64 → 1 (unidades predichas para la siguiente semana).
    """

    def __init__(
        self,
        input_size:  int = 1,
        hidden_size: int = 64,
        num_layers:  int = 2,
        dropout:     float = 0.2,
    ) -> None:
        super().__init__()
        self.lstm = nn.LSTM(
            input_size,
            hidden_size,
            num_layers=num_layers,
            batch_first=True,
            dropout=dropout if num_layers > 1 else 0.0,
        )
        self.fc = nn.Linear(hidden_size, 1)

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        out, _ = self.lstm(x)
        return self.fc(out[:, -1, :])


# ── Servicio principal ────────────────────────────────────────

class PrediccionService:
    """
    Servicio de predicción de demanda basado en LSTM.
    """

    VENTANA      = 4
    MINIMO_DATOS = 12
    EPOCAS       = 300
    LR           = 0.001

    _SEMANAS_POR_PERIODO = {"30 días": 4, "60 días": 9, "90 días": 13}
    _MODELO_NOMBRE       = "LSTM"

    # ── API pública ───────────────────────────────────────────

    def generar(
        self,
        db: Session,
        *,
        autoparte_id: int,
        periodo:      str,
        modelo:       str,
        usuario_id:   int,
    ) -> dict:
        """
        Valida la autoparte y dispara el entrenamiento en un hilo separado.
        Retorna inmediatamente con { job_id, estado: "procesando" }.
        """
        # Validar autoparte de forma síncrona (rápido, sin bloquear mucho)
        autoparte = autoparte_repo.obtener_por_id(db, autoparte_id)
        if not autoparte:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Autoparte con ID {autoparte_id} no encontrada.",
            )

        # Verificar datos suficientes antes de lanzar el hilo
        salidas = movimiento_repo.obtener_salidas_por_autoparte(db, autoparte_id)
        serie, _ = self._construir_serie(salidas)
        if len(serie) < self.MINIMO_DATOS:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=(
                    f"Datos insuficientes para la LSTM. "
                    f"Se necesitan al menos {self.MINIMO_DATOS} semanas con movimientos. "
                    f"Semanas disponibles: {len(serie)}. "
                    f"Sugerencia: usa el modelo 'Lineal' si el historial es reciente."
                ),
            )

        # Crear job
        _limpiar_jobs_viejos()
        job_id = str(uuid.uuid4())
        _jobs[job_id] = {
            "estado":     "procesando",
            "resultado":  None,
            "error":      None,
            "creado_en":  datetime.now(timezone.utc),
        }

        # Lanzar entrenamiento en hilo separado (no bloquea Uvicorn)
        _executor.submit(
            self._worker,
            job_id=job_id,
            autoparte_id=autoparte_id,
            autoparte_nombre=autoparte.nombre,
            periodo=periodo,
            usuario_id=usuario_id,
        )

        return {
            "job_id":  job_id,
            "estado":  "procesando",
            "mensaje": (
                "El modelo LSTM está entrenando en segundo plano. "
                f"Consulta GET /api/predicciones/job/{job_id} para el resultado."
            ),
        }

    def estado_job(self, job_id: str) -> dict:
        """
        Endpoint de polling: devuelve el estado actual del job.
        Estados posibles: "procesando" | "completado" | "error"
        """
        job = _jobs.get(job_id)
        if not job:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Job no encontrado o expirado.",
            )
        return {
            "job_id":    job_id,
            "estado":    job["estado"],
            "resultado": job.get("resultado"),
            "error":     job.get("error"),
        }

    # ── Worker (corre en hilo separado) ──────────────────────

    def _worker(
        self,
        *,
        job_id:           str,
        autoparte_id:     int,
        autoparte_nombre: str,
        periodo:          str,
        usuario_id:       int,
    ) -> None:
        """
        Ejecuta el entrenamiento LSTM completo en un hilo del ThreadPoolExecutor.
        Actualiza _jobs[job_id] al terminar.
        """
        # Cada hilo necesita su propia sesión de BD
        db = SessionLocal()
        try:
            salidas = movimiento_repo.obtener_salidas_por_autoparte(db, autoparte_id)
            serie, hist_df = self._construir_serie(salidas)
            serie_norm, minv, maxv = self._normalizar(serie)
            X, y = self._hacer_secuencias(serie_norm)
            modelo_lstm = self._entrenar(X, y)

            semanas_futuras = self._SEMANAS_POR_PERIODO.get(periodo, 4)
            preds_norm      = self._predecir(modelo_lstm, serie_norm, semanas_futuras)
            preds           = self._desnormalizar(preds_norm, minv, maxv)
            total           = float(preds.sum())

            ultima_semana  = hist_df["semana"].iloc[-1]
            fechas_futuras = [
                ultima_semana + pd.Timedelta(weeks=i + 1)
                for i in range(semanas_futuras)
            ]

            registro = prediccion_repo.crear_prediccion(
                db,
                autoparte_id=autoparte_id,
                valor_prediccion=total,
                periodo=periodo,
                modelo_usado=self._MODELO_NOMBRE,
            )
            auditoria_repo.registrar(
                db,
                usuario_id=usuario_id,
                accion="Predicción generada",
                detalle=(
                    f"Autoparte: {autoparte_nombre} | Período: {periodo} "
                    f"| Modelo: {self._MODELO_NOMBRE} "
                    f"| Demanda estimada: {round(total, 1)}"
                ),
            )

            resultado = {
                "prediccion_id":    registro.id,
                "autoparte_id":     autoparte_id,
                "autoparte_nombre": autoparte_nombre,
                "periodo":          periodo,
                "modelo":           self._MODELO_NOMBRE,
                "valor_total":      round(total, 2),
                "detalle_semanal": [
                    {
                        "semana":   f"S{i + 1}",
                        "fecha":    str(f.date()),
                        "cantidad": round(float(v), 2),
                    }
                    for i, (f, v) in enumerate(zip(fechas_futuras, preds))
                ],
                "historico": [
                    {
                        "semana":   str(row["semana"].date()),
                        "cantidad": int(row["cantidad"]),
                    }
                    for _, row in hist_df.iterrows()
                ],
            }

            _jobs[job_id]["estado"]    = "completado"
            _jobs[job_id]["resultado"] = resultado

        except Exception as exc:  # noqa: BLE001
            _jobs[job_id]["estado"] = "error"
            _jobs[job_id]["error"]  = str(exc)
        finally:
            db.close()

    # ── Helpers privados ──────────────────────────────────────

    def _construir_serie(self, salidas) -> tuple[np.ndarray, pd.DataFrame]:
        df = pd.DataFrame(
            [{"fecha": s.fecha, "cantidad": s.cantidad} for s in salidas],
            columns=["fecha", "cantidad"],
        )

        # Sin movimientos de salida no hay serie que construir. Devolvemos
        # vacío en vez de dejar que pd.date_range reciba NaT y truene más
        # abajo; el llamador (generar()) ya valida MINIMO_DATOS y responde
        # con el 422 "Datos insuficientes" en este caso.
        if df.empty:
            return np.array([], dtype=float), pd.DataFrame(columns=["semana", "cantidad"])

        df["fecha"]  = pd.to_datetime(df["fecha"])
        df["semana"] = df["fecha"].dt.to_period("W").apply(lambda r: r.start_time)

        hist = (
            df.groupby("semana")["cantidad"]
            .sum()
            .reset_index()
            .sort_values("semana")
        )
        rango = pd.date_range(
            start=hist["semana"].min(),
            end=hist["semana"].max(),
            freq="W-MON",
        )
        hist = (
            hist.set_index("semana")
            .reindex(rango, fill_value=0)
            .reset_index()
            .rename(columns={"index": "semana"})
        )
        return hist["cantidad"].values.astype(float), hist

    @staticmethod
    def _normalizar(serie: np.ndarray) -> tuple[np.ndarray, float, float]:
        minv = serie.min()
        maxv = serie.max()
        rango = maxv - minv if maxv != minv else 1.0
        return (serie - minv) / rango, minv, maxv

    @staticmethod
    def _desnormalizar(serie_norm: np.ndarray, minv: float, maxv: float) -> np.ndarray:
        rango = maxv - minv if maxv != minv else 1.0
        return np.maximum(0, serie_norm * rango + minv)

    def _hacer_secuencias(self, serie_norm: np.ndarray) -> tuple[torch.Tensor, torch.Tensor]:
        X, y = [], []
        for i in range(len(serie_norm) - self.VENTANA):
            X.append(serie_norm[i : i + self.VENTANA])
            y.append(serie_norm[i + self.VENTANA])
        X_t = torch.tensor(np.array(X), dtype=torch.float32).unsqueeze(-1)
        y_t = torch.tensor(np.array(y), dtype=torch.float32).unsqueeze(-1)
        return X_t, y_t

    def _entrenar(self, X: torch.Tensor, y: torch.Tensor) -> _LSTMDemanda:
        modelo      = _LSTMDemanda()
        optimizador = torch.optim.Adam(modelo.parameters(), lr=self.LR)
        criterio    = nn.MSELoss()
        modelo.train()
        for _ in range(self.EPOCAS):
            pred = modelo(X)
            loss = criterio(pred, y)
            optimizador.zero_grad()
            loss.backward()
            optimizador.step()
        modelo.eval()
        return modelo

    def _predecir(
        self,
        modelo:          _LSTMDemanda,
        serie_norm:      np.ndarray,
        semanas_futuras: int,
    ) -> np.ndarray:
        ventana = list(serie_norm[-self.VENTANA:])
        preds   = []
        with torch.no_grad():
            for _ in range(semanas_futuras):
                x_in = torch.tensor(
                    np.array(ventana[-self.VENTANA:], dtype=np.float32)
                    .reshape(1, self.VENTANA, 1)
                )
                pred_val = modelo(x_in).item()
                preds.append(pred_val)
                ventana.append(pred_val)
        return np.array(preds)


prediccion_service = PrediccionService()