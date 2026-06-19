"""
services/inventario_service.py

Lógica de negocio del inventario.

Orquesta AutoparteRepository + AlertaRepository + AuditoriaRepository.
Los routers nunca tocan los repositorios directamente — siempre pasan
por el service para garantizar que las reglas de negocio se cumplan.
"""

from fastapi import HTTPException, status
from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError

from app.models.autoparte import Autoparte
from app.repositories.autoparte_repo import autoparte_repo
from app.repositories.alerta_repo import alerta_repo
from app.repositories.auditoria_repo import auditoria_repo
from app.schemas.autoparte import AutoparteCrear, AutoparteActualizar, LoteVehiculo


class InventarioService:
    """Reglas de negocio sobre autopartes y alertas de inventario."""

    # ── CRUD de autopartes ───────────────────────────────────

    def registrar_autoparte(
        self,
        db: Session,
        *,
        datos: AutoparteCrear,
        usuario_id: int,
    ) -> Autoparte:
        """Registra una autoparte nueva. El código debe ser único en el sistema."""
        if autoparte_repo.obtener_por_codigo(db, datos.codigo):
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Ya existe una autoparte con el código '{datos.codigo}'.",
            )
        autoparte = autoparte_repo.crear(db, datos=datos)
        self._evaluar_alertas(db, autoparte)
        auditoria_repo.registrar(
            db,
            usuario_id=usuario_id,
            accion="Registro de autoparte",
            detalle=f"Código: {autoparte.codigo} | Origen: "
                    f"{autoparte.marca_origen} {autoparte.modelo_origen} {autoparte.anio_origen}",
        )
        return autoparte

    def editar_autoparte(
        self,
        db: Session,
        *,
        autoparte_id: int,
        datos: AutoparteActualizar,
        usuario_id: int,
    ) -> Autoparte:
        """Edita campos de una autoparte existente (PATCH parcial)."""
        autoparte = self._obtener_o_404(db, autoparte_id)
        autoparte = autoparte_repo.actualizar(db, db_obj=autoparte, datos=datos)
        self._evaluar_alertas(db, autoparte)
        auditoria_repo.registrar(
            db,
            usuario_id=usuario_id,
            accion="Edición de autoparte",
            detalle=f"ID: {autoparte_id} | Código: {autoparte.codigo}",
        )
        return autoparte

    def eliminar_autoparte(
        self,
        db: Session,
        *,
        autoparte_id: int,
        usuario_id: int,
    ) -> Autoparte:
        """Elimina una autoparte. Falla si tiene movimientos asociados (FK RESTRICT)."""
        autoparte = self._obtener_o_404(db, autoparte_id)
        nombre = autoparte.nombre
        try:
            autoparte_repo.eliminar(db, id=autoparte_id)
        except IntegrityError:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="No se puede eliminar: la autoparte tiene movimientos registrados.",
            )
        auditoria_repo.registrar(
            db,
            usuario_id=usuario_id,
            accion="Eliminación de autoparte",
            detalle=f"Nombre: {nombre} | ID: {autoparte_id}",
        )
        return autoparte

    def obtener_autoparte(self, db: Session, autoparte_id: int) -> Autoparte:
        """Retorna una autoparte o lanza 404."""
        return self._obtener_o_404(db, autoparte_id)

    def listar_autopartes(
        self,
        db: Session,
        *,
        skip: int = 0,
        limit: int = 100,
        busqueda: str | None = None,
        categoria: str | None = None,
        estado: str | None = None,
        marca_origen: str | None = None,
        modelo_origen: str | None = None,
        anio_desde: str | None = None,
        anio_hasta: str | None = None,
        ubicacion: str | None = None,
        vin_origen: str | None = None,
        solo_stock_bajo: bool = False,
        solo_sin_stock: bool = False,
    ) -> list[Autoparte]:
        """
        Lista autopartes con soporte de búsqueda full-text y filtros avanzados.
        Todo el filtrado ocurre en la base de datos (server-side).
        """
        if busqueda:
            return autoparte_repo.buscar(db, busqueda)

        tiene_filtros = any([
            categoria, estado, marca_origen, modelo_origen,
            anio_desde, anio_hasta, ubicacion, vin_origen,
            solo_stock_bajo, solo_sin_stock,
        ])

        if tiene_filtros:
            return autoparte_repo.filtrar(
                db,
                skip=skip,
                limit=limit,
                categoria=categoria,
                estado=estado,
                marca_origen=marca_origen,
                modelo_origen=modelo_origen,
                anio_desde=anio_desde,
                anio_hasta=anio_hasta,
                ubicacion=ubicacion,
                vin_origen=vin_origen,
                solo_stock_bajo=solo_stock_bajo,
                solo_sin_stock=solo_sin_stock,
            )

        return list(autoparte_repo.obtener_todos(db, skip=skip, limit=limit))

    # ── Alertas ──────────────────────────────────────────────

    def evaluar_alertas_para(self, db: Session, autoparte: Autoparte) -> None:
        """Método público para evaluar alertas de una autoparte."""
        self._evaluar_alertas(db, autoparte)

    def _evaluar_alertas(self, db: Session, autoparte: Autoparte) -> bool:
        """Retorna True si se creó una alerta nueva."""
        if autoparte.stock_actual == 0:
            tipo = "Sin stock"
        elif autoparte.stock_actual < autoparte.stock_minimo:
            tipo = "Stock bajo"
        else:
            return False

        if not alerta_repo.existe_pendiente(db, autoparte.id, tipo):
            alerta_repo.crear_alerta(db, autoparte_id=autoparte.id, tipo_alerta=tipo)
            return True
        return False

    def recalcular_todas_alertas(self, db: Session) -> int:
        autopartes = autoparte_repo.obtener_todos(db, limit=9999)
        return sum(self._evaluar_alertas(db, ap) for ap in autopartes)

    # ── Helper privado ───────────────────────────────────────
    
    def _obtener_o_404(self, db: Session, autoparte_id: int) -> Autoparte:
        """Busca una autoparte por ID o lanza HTTP 404."""
        autoparte = autoparte_repo.obtener_por_id(db, autoparte_id)
        if not autoparte:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Autoparte con ID {autoparte_id} no encontrada.",
            )
        return autoparte

    # ── Importación masiva ──────────────────────────────

    def registrar_lote(
        self,
        db: Session,
        *,
        lote: LoteVehiculo,
        usuario_id: int,
    ) -> dict:
        """
        Registra un lote de autopartes de un vehículo desguazado en una sola
        transacción. Los datos del vehículo (marca, modelo, año, VIN) se
        heredan en cada pieza que no los sobreescriba.

        Retorna { creadas, omitidas, errores, autopartes }.
        """
        from app.schemas.autoparte import AutoparteCrear

        creadas    = []
        omitidas   = 0
        errores    = []

        for i, pieza in enumerate(lote.piezas):
            try:
                # Heredar datos del vehículo si la pieza no los tiene
                datos = AutoparteCrear(
                    nombre=pieza.nombre,
                    categoria=pieza.categoria,
                    codigo=pieza.codigo,
                    ubicacion=pieza.ubicacion,
                    estado=pieza.estado,
                    stock_actual=pieza.stock_actual,
                    stock_minimo=pieza.stock_minimo,
                    compatibilidad=pieza.compatibilidad,
                    marca_origen=pieza.marca_origen  or lote.marca,
                    modelo_origen=pieza.modelo_origen or lote.modelo,
                    anio_origen=pieza.anio_origen   or lote.anio,
                    vin_origen=pieza.vin_origen     or lote.vin,
                )

                # Saltar si el código ya existe (sin abortar todo el lote)
                if autoparte_repo.obtener_por_codigo(db, datos.codigo):
                    omitidas += 1
                    errores.append(
                        f"Pieza {i + 1} '{pieza.nombre}': código '{datos.codigo}' ya existe, omitida."
                    )
                    continue

                autoparte = self.registrar_autoparte(db, datos=datos, usuario_id=usuario_id)
                creadas.append(autoparte)

            except Exception as exc:  # noqa: BLE001
                errores.append(f"Pieza {i + 1} '{pieza.nombre}': {str(exc)}")

        return {
            "creadas":    len(creadas),
            "omitidas":   omitidas,
            "errores":    errores,
            "autopartes": creadas,
        }

inventario_service = InventarioService()