"""
tests/test_movimiento_service.py

Pruebas unitarias para MovimientoService.

Cubre las reglas de negocio críticas:
- Una salida no puede superar el stock disponible.
- El stock se actualiza correctamente en entradas y salidas.
- Se crea auditoría en cada movimiento.
- Se genera alerta automática cuando el stock cae bajo el mínimo.
- No se generan alertas duplicadas.
- Todos los cambios son atómicos (rollback si algo falla).
"""

import pytest
from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.models.autoparte  import Autoparte
from app.models.usuario    import Usuario
from app.models.alerta     import Alerta
from app.models.auditoria  import Auditoria
from app.models.movimiento import Movimiento
from app.services.movimiento_service import MovimientoService

# Instancia real del servicio (no mock) — prueba comportamiento real
service = MovimientoService()


# ════════════════════════════════════════════════════════════
# 1. VALIDACIONES DE ENTRADA
# ════════════════════════════════════════════════════════════

class TestValidaciones:

    def test_salida_supera_stock_lanza_http_400(
        self, db: Session, autoparte_normal: Autoparte, usuario_admin: Usuario
    ):
        """Intentar retirar más unidades de las disponibles debe lanzar 400."""
        with pytest.raises(HTTPException) as exc:
            service.registrar(
                db,
                autoparte_id=autoparte_normal.id,
                usuario_id=usuario_admin.id,
                tipo="Salida",
                cantidad=999,   # Stock actual = 10
            )
        assert exc.value.status_code == 400
        assert "Stock insuficiente" in exc.value.detail

    def test_autoparte_inexistente_lanza_http_404(
        self, db: Session, usuario_admin: Usuario
    ):
        """Registrar un movimiento sobre una autoparte que no existe debe lanzar 404."""
        with pytest.raises(HTTPException) as exc:
            service.registrar(
                db,
                autoparte_id=99999,
                usuario_id=usuario_admin.id,
                tipo="Entrada",
                cantidad=5,
            )
        assert exc.value.status_code == 404

    def test_salida_exactamente_igual_al_stock_es_valida(
        self, db: Session, autoparte_normal: Autoparte, usuario_admin: Usuario
    ):
        """Sacar exactamente lo que hay disponible es válido (stock resultante = 0)."""
        mov = service.registrar(
            db,
            autoparte_id=autoparte_normal.id,
            usuario_id=usuario_admin.id,
            tipo="Salida",
            cantidad=10,   # Stock actual = 10
        )
        assert mov.stock_resultante == 0


# ════════════════════════════════════════════════════════════
# 2. ACTUALIZACIÓN DE STOCK
# ════════════════════════════════════════════════════════════

class TestActualizacionStock:

    def test_entrada_incrementa_stock_correctamente(
        self, db: Session, autoparte_normal: Autoparte, usuario_admin: Usuario
    ):
        """Una entrada de 5 unidades debe sumar al stock actual."""
        stock_antes = autoparte_normal.stock_actual   # 10
        mov = service.registrar(
            db,
            autoparte_id=autoparte_normal.id,
            usuario_id=usuario_admin.id,
            tipo="Entrada",
            cantidad=5,
        )
        db.refresh(autoparte_normal)
        assert autoparte_normal.stock_actual == stock_antes + 5
        assert mov.stock_resultante == stock_antes + 5

    def test_salida_decrementa_stock_correctamente(
        self, db: Session, autoparte_normal: Autoparte, usuario_admin: Usuario
    ):
        """Una salida de 3 unidades debe restar al stock actual."""
        stock_antes = autoparte_normal.stock_actual   # 10
        mov = service.registrar(
            db,
            autoparte_id=autoparte_normal.id,
            usuario_id=usuario_admin.id,
            tipo="Salida",
            cantidad=3,
        )
        db.refresh(autoparte_normal)
        assert autoparte_normal.stock_actual == stock_antes - 3
        assert mov.stock_resultante == stock_antes - 3

    def test_stock_resultante_en_movimiento_refleja_estado_real(
        self, db: Session, autoparte_normal: Autoparte, usuario_admin: Usuario
    ):
        """
        stock_resultante en el registro del movimiento debe coincidir
        con el stock_actual de la autoparte tras el movimiento.
        """
        mov = service.registrar(
            db,
            autoparte_id=autoparte_normal.id,
            usuario_id=usuario_admin.id,
            tipo="Salida",
            cantidad=4,
        )
        db.refresh(autoparte_normal)
        assert mov.stock_resultante == autoparte_normal.stock_actual


# ════════════════════════════════════════════════════════════
# 3. AUDITORÍA
# ════════════════════════════════════════════════════════════

class TestAuditoria:

    def test_registrar_movimiento_crea_entrada_de_auditoria(
        self, db: Session, autoparte_normal: Autoparte, usuario_admin: Usuario
    ):
        """Cada movimiento debe generar exactamente un registro de auditoría."""
        registros_antes = db.query(Auditoria).count()
        service.registrar(
            db,
            autoparte_id=autoparte_normal.id,
            usuario_id=usuario_admin.id,
            tipo="Entrada",
            cantidad=2,
        )
        registros_despues = db.query(Auditoria).count()
        assert registros_despues == registros_antes + 1

    def test_auditoria_registra_usuario_correcto(
        self, db: Session, autoparte_normal: Autoparte, usuario_empleado: Usuario
    ):
        """La auditoría debe atribuir el movimiento al usuario que lo realizó."""
        service.registrar(
            db,
            autoparte_id=autoparte_normal.id,
            usuario_id=usuario_empleado.id,
            tipo="Salida",
            cantidad=1,
        )
        auditoria = db.query(Auditoria).order_by(Auditoria.id.desc()).first()
        assert auditoria is not None
        assert auditoria.usuario_id == usuario_empleado.id

    def test_auditoria_incluye_motivo_cuando_se_proporciona(
        self, db: Session, autoparte_normal: Autoparte, usuario_admin: Usuario
    ):
        """Si se proporciona motivo, debe aparecer en el detalle de auditoría."""
        service.registrar(
            db,
            autoparte_id=autoparte_normal.id,
            usuario_id=usuario_admin.id,
            tipo="Salida",
            cantidad=1,
            motivo="Venta",
        )
        auditoria = db.query(Auditoria).order_by(Auditoria.id.desc()).first()
        assert "Venta" in (auditoria.detalle or "")

    def test_auditoria_indica_no_especificado_sin_motivo(
        self, db: Session, autoparte_normal: Autoparte, usuario_admin: Usuario
    ):
        """Sin motivo, el detalle debe indicar 'No especificado'."""
        service.registrar(
            db,
            autoparte_id=autoparte_normal.id,
            usuario_id=usuario_admin.id,
            tipo="Entrada",
            cantidad=1,
            motivo=None,
        )
        auditoria = db.query(Auditoria).order_by(Auditoria.id.desc()).first()
        assert "No especificado" in (auditoria.detalle or "")


# ════════════════════════════════════════════════════════════
# 4. ALERTAS AUTOMÁTICAS
# ════════════════════════════════════════════════════════════

class TestAlertasAutomaticas:

    def test_salida_que_lleva_stock_bajo_minimo_genera_alerta(
        self, db: Session, autoparte_normal: Autoparte, usuario_admin: Usuario
    ):
        """
        Autoparte con stock=10 y mínimo=3.
        Salida de 8 → stock resultante = 2 < 3 → debe generarse alerta 'Stock bajo'.
        """
        service.registrar(
            db,
            autoparte_id=autoparte_normal.id,
            usuario_id=usuario_admin.id,
            tipo="Salida",
            cantidad=8,
        )
        alerta = (
            db.query(Alerta)
            .filter_by(autoparte_id=autoparte_normal.id, estado="Pendiente")
            .first()
        )
        assert alerta is not None
        assert alerta.tipo_alerta == "Stock bajo"

    def test_salida_que_lleva_stock_a_cero_genera_alerta_sin_stock(
        self, db: Session, autoparte_normal: Autoparte, usuario_admin: Usuario
    ):
        """
        Agotar el stock completamente debe crear alerta 'Sin stock'.
        """
        service.registrar(
            db,
            autoparte_id=autoparte_normal.id,
            usuario_id=usuario_admin.id,
            tipo="Salida",
            cantidad=10,   # stock_actual = 10 → queda en 0
        )
        alerta = (
            db.query(Alerta)
            .filter_by(autoparte_id=autoparte_normal.id, tipo_alerta="Sin stock")
            .first()
        )
        assert alerta is not None
        assert alerta.estado == "Pendiente"

    def test_entrada_que_mantiene_stock_sobre_minimo_no_genera_alerta(
        self, db: Session, autoparte_normal: Autoparte, usuario_admin: Usuario
    ):
        """
        Una entrada que deja el stock por encima del mínimo no debe crear alertas.
        """
        alertas_antes = db.query(Alerta).count()
        service.registrar(
            db,
            autoparte_id=autoparte_normal.id,
            usuario_id=usuario_admin.id,
            tipo="Entrada",
            cantidad=5,   # stock 10 → 15, muy sobre mínimo 3
        )
        assert db.query(Alerta).count() == alertas_antes

    def test_no_se_generan_alertas_duplicadas(
        self, db: Session, autoparte_normal: Autoparte, usuario_admin: Usuario
    ):
        """
        Si ya existe una alerta 'Stock bajo' pendiente para una autoparte,
        un segundo movimiento que también deje el stock bajo no debe crear otra.
        """
        # Primer movimiento → crea alerta
        service.registrar(
            db,
            autoparte_id=autoparte_normal.id,
            usuario_id=usuario_admin.id,
            tipo="Salida",
            cantidad=8,   # stock 10 → 2 (bajo mínimo 3)
        )
        alertas_tras_primer_movimiento = (
            db.query(Alerta)
            .filter_by(autoparte_id=autoparte_normal.id, estado="Pendiente")
            .count()
        )

        # Segundo movimiento → stock baja más, pero la alerta ya existe
        service.registrar(
            db,
            autoparte_id=autoparte_normal.id,
            usuario_id=usuario_admin.id,
            tipo="Salida",
            cantidad=1,   # stock 2 → 1
        )
        alertas_tras_segundo_movimiento = (
            db.query(Alerta)
            .filter_by(autoparte_id=autoparte_normal.id, estado="Pendiente")
            .count()
        )

        assert alertas_tras_primer_movimiento == alertas_tras_segundo_movimiento == 1


# ════════════════════════════════════════════════════════════
# 5. CAMPO MOTIVO
# ════════════════════════════════════════════════════════════

class TestMotivo:

    def test_movimiento_persiste_motivo_correctamente(
        self, db: Session, autoparte_normal: Autoparte, usuario_admin: Usuario
    ):
        """El motivo enviado debe guardarse en la base de datos."""
        mov = service.registrar(
            db,
            autoparte_id=autoparte_normal.id,
            usuario_id=usuario_admin.id,
            tipo="Salida",
            cantidad=1,
            motivo="Venta",
        )
        db.refresh(mov)
        assert mov.motivo == "Venta"

    def test_movimiento_sin_motivo_queda_como_none(
        self, db: Session, autoparte_normal: Autoparte, usuario_admin: Usuario
    ):
        """Sin motivo, el campo debe quedar NULL (None)."""
        mov = service.registrar(
            db,
            autoparte_id=autoparte_normal.id,
            usuario_id=usuario_admin.id,
            tipo="Entrada",
            cantidad=2,
        )
        db.refresh(mov)
        assert mov.motivo is None


# ════════════════════════════════════════════════════════════
# 6. ATOMICIDAD
# ════════════════════════════════════════════════════════════

class TestAtomicidad:

    def test_movimiento_invalido_no_deja_registros_huerfanos(
        self, db: Session, autoparte_normal: Autoparte, usuario_admin: Usuario
    ):
        """
        Una salida inválida (más de lo disponible) no debe crear movimiento,
        no debe alterar el stock, y no debe crear auditoría ni alerta.
        """
        stock_antes      = autoparte_normal.stock_actual
        movimientos_antes = db.query(Movimiento).count()
        auditorias_antes  = db.query(Auditoria).count()
        alertas_antes     = db.query(Alerta).count()

        with pytest.raises(HTTPException):
            service.registrar(
                db,
                autoparte_id=autoparte_normal.id,
                usuario_id=usuario_admin.id,
                tipo="Salida",
                cantidad=999,
            )

        db.refresh(autoparte_normal)
        assert autoparte_normal.stock_actual == stock_antes
        assert db.query(Movimiento).count() == movimientos_antes
        assert db.query(Auditoria).count() == auditorias_antes
        assert db.query(Alerta).count() == alertas_antes
