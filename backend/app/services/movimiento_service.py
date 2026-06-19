"""
movimiento_service.py

Lógica de negocio de movimientos de inventario.

Valida stock, actualiza autopartes y registra auditoría en cada movimiento.
Todas las escrituras ocurren en una sola transacción: si cualquiera falla
el rollback deja la base de datos en el estado anterior.
"""

from datetime import date

from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.models.movimiento import Movimiento
from app.models.alerta import Alerta
from app.models.auditoria import Auditoria
from app.repositories.autoparte_repo import autoparte_repo
from app.repositories.auditoria_repo import auditoria_repo
from app.repositories.movimiento_repo import movimiento_repo
from app.repositories.alerta_repo import alerta_repo


class MovimientoService:
    """
    Reglas de negocio de movimientos de inventario.
    Una salida no puede superar el stock actual disponible.
    """

    # ── Escritura ─────────────────────────────────────────────

    def registrar(
        self,
        db: Session,
        *,
        autoparte_id: int,
        usuario_id: int,
        tipo: str,
        cantidad: int,
        motivo: str | None = None,
    ) -> Movimiento:
        """
        Registra un movimiento y actualiza el stock de la autoparte.

        Todas las operaciones de escritura (movimiento, stock, alerta, auditoría)
        ocurren dentro de una única transacción. Si algo falla, SQLAlchemy
        hace rollback automático al salir del bloque sin commit.
        """
        autoparte = autoparte_repo.obtener_por_id(db, autoparte_id)
        if not autoparte:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Autoparte con ID {autoparte_id} no encontrada.",
            )

        if tipo == "Salida" and cantidad > autoparte.stock_actual:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=(
                    f"Stock insuficiente. Disponible: {autoparte.stock_actual} "
                    f"| Solicitado: {cantidad}."
                ),
            )

        nuevo_stock = (
            autoparte.stock_actual + cantidad
            if tipo == "Entrada"
            else autoparte.stock_actual - cantidad
        )

        try:
            # 1. Crear el movimiento (sin commit individual)
            movimiento = Movimiento(
                autoparte_id=autoparte_id,
                usuario_id=usuario_id,
                tipo=tipo,
                cantidad=cantidad,
                motivo=motivo,
                stock_resultante=nuevo_stock,
            )
            db.add(movimiento)

            # 2. Actualizar el stock (sin commit individual)
            autoparte.stock_actual = nuevo_stock

            # 3. Evaluar y crear alerta si corresponde (sin commit individual)
            self._evaluar_alerta_en_sesion(db, autoparte)

            # 4. Registrar auditoría (sin commit individual)
            db.add(Auditoria(
                usuario_id=usuario_id,
                accion=f"Movimiento: {tipo}",
                detalle=(
                    f"Autoparte: {autoparte.nombre} | Motivo: {motivo or 'No especificado'} "
                    f"| Cantidad: {cantidad} | Stock resultante: {nuevo_stock}"
                ),
            ))

            # 5. Un solo commit cubre todo — atómico
            db.commit()
            db.refresh(movimiento)
            return movimiento

        except Exception:
            db.rollback()
            raise

    # ── Consultas ─────────────────────────────────────────────
    
    def listar(
        self,
        db: Session,
        *,
        skip: int = 0,
        limit: int = 100,
        autoparte_id: int | None = None,
        tipo: str | None = None,
        fecha_desde: date | None = None,
        fecha_hasta: date | None = None,
    ) -> list[dict]:
        """Lista movimientos con filtros opcionales y paginación."""
        return movimiento_repo.obtener_con_nombres(
            db,
            skip=skip,
            limit=limit,
            autoparte_id=autoparte_id,
            tipo=tipo,
            fecha_desde=fecha_desde,
            fecha_hasta=fecha_hasta,
        )

    # ── Helper privado ────────────────────────────────────────

    def _evaluar_alerta_en_sesion(self, db: Session, autoparte) -> None:
        """
        Evalúa si se debe crear una alerta de stock.
        Opera sobre la sesión abierta sin hacer commit propio,
        para participar en la transacción del llamador.
        """
        if autoparte.stock_actual == 0:
            tipo_alerta = "Sin stock"
        elif autoparte.stock_actual < autoparte.stock_minimo:
            tipo_alerta = "Stock bajo"
        else:
            return

        if not alerta_repo.existe_pendiente(db, autoparte.id, tipo_alerta):
            db.add(Alerta(
                autoparte_id=autoparte.id,
                tipo_alerta=tipo_alerta,
            ))


movimiento_service = MovimientoService()