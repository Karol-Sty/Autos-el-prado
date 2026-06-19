"""
tests/test_inventario_service.py

Pruebas unitarias para InventarioService y validaciones de schemas.

Cubre:
- Creación de autopartes con código duplicado.
- Estado de stock calculado como propiedad del modelo.
- Validación de contraseña mínima en schemas.
- Filtrado server-side del repositorio.
"""

import pytest
from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.models.autoparte import Autoparte
from app.schemas.usuario  import UsuarioCrear, UsuarioCambiarContrasena
from app.services.inventario_service import InventarioService
from app.repositories.autoparte_repo import AutoparteRepository

service   = InventarioService()
repo      = AutoparteRepository()


# ════════════════════════════════════════════════════════════
# 1. CREACIÓN DE AUTOPARTES
# ════════════════════════════════════════════════════════════

class TestCreacionAutopartes:

    def test_crear_autoparte_retorna_entidad_con_id(
        self, db: Session, usuario_admin
    ):
        """Una autoparte válida debe persistirse y recibir un ID."""
        from app.schemas.autoparte import AutoparteCrear
        datos = AutoparteCrear(
            nombre="Motor completo",
            codigo="MOT-001",
            categoria="Motor",
            estado="Bueno",
            stock_actual=1,
            stock_minimo=1,
            marca_origen="Toyota",
            modelo_origen="Corolla",
            anio_origen="2019",
        )
        ap = service.registrar_autoparte(db, datos=datos, usuario_id=usuario_admin.id)
        assert ap.id is not None
        assert ap.codigo == "MOT-001"

    def test_codigo_duplicado_lanza_http_409(
        self, db: Session, autoparte_normal: Autoparte, usuario_admin
    ):
        """Intentar crear una autoparte con un código ya existente debe lanzar 409."""
        from app.schemas.autoparte import AutoparteCrear
        datos = AutoparteCrear(
            nombre="Otro alternador",
            codigo=autoparte_normal.codigo,   # código ya registrado
            categoria="Eléctrico",
            estado="Regular",
            stock_actual=2,
            stock_minimo=1,
            marca_origen="Honda",
            modelo_origen="Civic",
            anio_origen="2020",
        )
        with pytest.raises(HTTPException) as exc:
            service.registrar_autoparte(db, datos=datos, usuario_id=usuario_admin.id)
        assert exc.value.status_code == 409

    def test_codigo_se_normaliza_a_mayusculas(
        self, db: Session, usuario_admin
    ):
        """El código debe almacenarse en mayúsculas independientemente del input."""
        from app.schemas.autoparte import AutoparteCrear
        datos = AutoparteCrear(
            nombre="Radiador",
            codigo="rad-cool-001",
            categoria="Refrigeración",
            estado="Bueno",
            stock_actual=3,
            stock_minimo=1,
            marca_origen="Mazda",
            modelo_origen="CX-5",
            anio_origen="2021",
        )
        ap = service.registrar_autoparte(db, datos=datos, usuario_id=usuario_admin.id)
        assert ap.codigo == "RAD-COOL-001"


# ════════════════════════════════════════════════════════════
# 2. PROPIEDADES CALCULADAS DEL MODELO
# ════════════════════════════════════════════════════════════

class TestPropiedadesModelo:

    def test_estado_stock_normal(self, autoparte_normal: Autoparte):
        """Stock >= mínimo → estado 'Normal'."""
        # stock_actual=10, stock_minimo=3
        assert autoparte_normal.estado_stock == "Normal"

    def test_estado_stock_bajo(self, autoparte_stock_bajo: Autoparte):
        """0 < stock < mínimo → estado 'Stock bajo'."""
        # stock_actual=1, stock_minimo=5
        assert autoparte_stock_bajo.estado_stock == "Stock bajo"

    def test_estado_stock_sin_stock(self, autoparte_sin_stock: Autoparte):
        """stock == 0 → estado 'Sin stock'."""
        assert autoparte_sin_stock.estado_stock == "Sin stock"

    def test_necesita_alerta_true_cuando_stock_bajo(
        self, autoparte_stock_bajo: Autoparte
    ):
        assert autoparte_stock_bajo.necesita_alerta is True

    def test_necesita_alerta_false_cuando_stock_normal(
        self, autoparte_normal: Autoparte
    ):
        assert autoparte_normal.necesita_alerta is False

    def test_necesita_alerta_true_sin_stock(
        self, autoparte_sin_stock: Autoparte
    ):
        assert autoparte_sin_stock.necesita_alerta is True


# ════════════════════════════════════════════════════════════
# 3. VALIDACIÓN DE SCHEMAS
# ════════════════════════════════════════════════════════════

class TestValidacionSchemas:

    # --- UsuarioCrear ---

    def test_contrasena_menor_a_8_caracteres_invalida(self):
        """Contraseñas de menos de 8 caracteres deben ser rechazadas."""
        with pytest.raises(Exception):
            UsuarioCrear(
                nombre="Test",
                correo="t@t.com",
                contrasena="abc1",   # 4 chars
                rol="Empleado",
            )

    def test_contrasena_sin_numero_invalida(self):
        """Contraseña sin números debe ser rechazada."""
        with pytest.raises(Exception):
            UsuarioCrear(
                nombre="Test",
                correo="t@t.com",
                contrasena="abcdefgh",   # 8 chars pero sin número
                rol="Empleado",
            )

    def test_contrasena_valida_8_chars_con_numero(self):
        """Contraseña de 8+ caracteres con al menos un número es válida."""
        u = UsuarioCrear(
            nombre="Test",
            correo="test@elprado.com",
            contrasena="segura12",
            rol="Empleado",
        )
        assert u.contrasena == "segura12"

    def test_correo_invalido_rechazado(self):
        """Emails malformados deben ser rechazados por Pydantic."""
        with pytest.raises(Exception):
            UsuarioCrear(
                nombre="Test",
                correo="no-es-un-email",
                contrasena="segura12",
                rol="Empleado",
            )

    def test_nombre_vacio_invalido(self):
        """Nombre vacío o con solo espacios debe ser rechazado."""
        with pytest.raises(Exception):
            UsuarioCrear(
                nombre="   ",
                correo="t@t.com",
                contrasena="segura12",
                rol="Empleado",
            )

    # --- UsuarioCambiarContrasena ---

    def test_nueva_contrasena_corta_invalida(self):
        with pytest.raises(Exception):
            UsuarioCambiarContrasena(
                contrasena_actual="actual12",
                contrasena_nueva="abc",
            )

    def test_nueva_contrasena_sin_numero_invalida(self):
        with pytest.raises(Exception):
            UsuarioCambiarContrasena(
                contrasena_actual="actual12",
                contrasena_nueva="sinNumeros",
            )


# ════════════════════════════════════════════════════════════
# 4. FILTRADO SERVER-SIDE
# ════════════════════════════════════════════════════════════

class TestFiltradoServerSide:

    def _poblar(self, db: Session):
        """Crea varias autopartes para probar los filtros."""
        items = [
            Autoparte(nombre="Motor V6",      codigo="MOT-V6",   categoria="Motor",       estado="Bueno",   stock_actual=5,  stock_minimo=2, marca_origen="Toyota"),
            Autoparte(nombre="Alternador 12V", codigo="ALT-12V",  categoria="Eléctrico",   estado="Regular", stock_actual=1,  stock_minimo=3, marca_origen="Honda"),
            Autoparte(nombre="Filtro aire",    codigo="FLT-AIR",  categoria="Motor",       estado="Bueno",   stock_actual=0,  stock_minimo=2, marca_origen="Toyota"),
            Autoparte(nombre="Frenos ABS",     codigo="FRN-ABS",  categoria="Frenos",      estado="Bueno",   stock_actual=8,  stock_minimo=2, marca_origen="Ford"),
        ]
        for i in items:
            db.add(i)
        db.commit()

    def test_filtro_por_categoria(self, db: Session):
        self._poblar(db)
        result = repo.filtrar(db, categoria="Motor")
        assert len(result) == 2
        assert all(r.categoria == "Motor" for r in result)

    def test_filtro_solo_sin_stock(self, db: Session):
        self._poblar(db)
        result = repo.filtrar(db, solo_sin_stock=True)
        assert len(result) == 1
        assert result[0].stock_actual == 0

    def test_filtro_solo_stock_bajo(self, db: Session):
        self._poblar(db)
        result = repo.filtrar(db, solo_stock_bajo=True)
        # stock_actual=1 < stock_minimo=3 (Alternador 12V) — el de sin_stock no entra
        assert len(result) == 1
        assert result[0].codigo == "ALT-12V"

    def test_filtro_por_marca_origen(self, db: Session):
        self._poblar(db)
        result = repo.filtrar(db, marca_origen="Toyota")
        assert len(result) == 2
        assert all("Toyota" in r.marca_origen for r in result)

    def test_filtro_combinado_categoria_y_estado(self, db: Session):
        self._poblar(db)
        result = repo.filtrar(db, categoria="Motor", estado="Bueno")
        # Motor + Bueno → Motor V6 (el filtro aire es Motor pero stock=0; estado=Bueno)
        assert all(r.categoria == "Motor" and r.estado == "Bueno" for r in result)

    def test_paginacion_funciona(self, db: Session):
        self._poblar(db)
        pagina_1 = repo.filtrar(db, skip=0, limit=2)
        pagina_2 = repo.filtrar(db, skip=2, limit=2)
        assert len(pagina_1) == 2
        assert len(pagina_2) == 2
        ids_p1 = {a.id for a in pagina_1}
        ids_p2 = {a.id for a in pagina_2}
        assert ids_p1.isdisjoint(ids_p2)   # sin registros repetidos entre páginas
