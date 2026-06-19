"""
tests/test_compatibilidad.py

Pruebas unitarias para la compatibilidad estructurada de autopartes
(modelo AutoparteCompatibilidad y la lógica de búsqueda por
marca/modelo/año usada en routers/compatibilidad.py).

Cubre:
- Alta de registros de compatibilidad y relación inversa con Autoparte.
- Borrado en cascada al eliminar la autoparte (cascade="all, delete-orphan").
- Búsqueda de piezas compatibles con un vehículo (marca + modelo + año).
- Insensibilidad a mayúsculas/minúsculas en la búsqueda (ilike).
- Una autoparte con múltiples vehículos compatibles.
"""

import pytest
from sqlalchemy.orm import Session
from sqlalchemy import select, and_

from app.models.autoparte import Autoparte
from app.models.compatibilidad import AutoparteCompatibilidad
from app.schemas.compatibilidad import CompatibilidadCrear


def _buscar_compatibles(db: Session, *, marca: str, modelo: str, anio: int):
    """
    Reproduce la query de GET /api/compatibilidad/buscar
    (routers/compatibilidad.py) para probarla sin necesitar un cliente HTTP.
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
    )
    return list(db.execute(stmt).scalars().all())


# ════════════════════════════════════════════════════════════
# 1. SCHEMA — VALIDACIÓN DE AÑOS
# ════════════════════════════════════════════════════════════

class TestValidacionSchema:

    def test_anio_desde_mayor_que_anio_hasta_invalido(self):
        """anio_desde no puede ser mayor que anio_hasta."""
        with pytest.raises(ValueError):
            CompatibilidadCrear(marca="Toyota", modelo="Corolla",
                                anio_desde=2020, anio_hasta=2015)

    def test_anio_fuera_de_rango_invalido(self):
        """Años fuera de 1900–2100 deben rechazarse."""
        with pytest.raises(ValueError):
            CompatibilidadCrear(marca="Toyota", modelo="Corolla",
                                anio_desde=1850, anio_hasta=2015)

    def test_rango_valido_se_acepta(self):
        """Un rango de años válido no debe lanzar excepción."""
        datos = CompatibilidadCrear(marca="Toyota", modelo="Corolla",
                                     anio_desde=2015, anio_hasta=2020)
        assert datos.anio_desde == 2015


# ════════════════════════════════════════════════════════════
# 2. RELACIÓN Y CASCADA
# ════════════════════════════════════════════════════════════

class TestRelacionYCascada:

    def test_compatibilidad_se_asocia_a_la_autoparte(
        self, db: Session, autoparte_normal: Autoparte
    ):
        """Un registro de compatibilidad debe quedar enlazado a su autoparte."""
        comp = AutoparteCompatibilidad(
            autoparte_id=autoparte_normal.id,
            marca="Toyota", modelo="Corolla",
            anio_desde=2015, anio_hasta=2020,
        )
        db.add(comp)
        db.commit()
        db.refresh(autoparte_normal)

        assert len(autoparte_normal.compatibilidades) == 1
        assert autoparte_normal.compatibilidades[0].marca == "Toyota"
        assert autoparte_normal.compatibilidades[0].autoparte_id == autoparte_normal.id

    def test_una_autoparte_admite_multiples_vehiculos(
        self, db: Session, autoparte_normal: Autoparte
    ):
        """Una misma pieza puede servir para varios vehículos distintos."""
        db.add_all([
            AutoparteCompatibilidad(autoparte_id=autoparte_normal.id,
                                     marca="Toyota", modelo="Corolla",
                                     anio_desde=2015, anio_hasta=2020),
            AutoparteCompatibilidad(autoparte_id=autoparte_normal.id,
                                     marca="Toyota", modelo="Camry",
                                     anio_desde=2016, anio_hasta=2021),
        ])
        db.commit()
        db.refresh(autoparte_normal)

        assert len(autoparte_normal.compatibilidades) == 2

    def test_eliminar_autoparte_elimina_sus_compatibilidades(
        self, db: Session, autoparte_normal: Autoparte
    ):
        """Al borrar la autoparte (cascade='all, delete-orphan') no deben
        quedar registros de compatibilidad huérfanos."""
        comp = AutoparteCompatibilidad(
            autoparte_id=autoparte_normal.id,
            marca="Honda", modelo="Civic",
            anio_desde=2017, anio_hasta=2022,
        )
        db.add(comp)
        db.commit()
        comp_id = comp.id

        db.delete(autoparte_normal)
        db.commit()

        restante = db.get(AutoparteCompatibilidad, comp_id)
        assert restante is None


# ════════════════════════════════════════════════════════════
# 3. BÚSQUEDA POR VEHÍCULO
# ════════════════════════════════════════════════════════════

class TestBusquedaPorVehiculo:

    @pytest.fixture()
    def autoparte_con_compatibilidad(self, db: Session, autoparte_normal: Autoparte):
        """Autoparte compatible con Toyota Corolla 2015-2020."""
        db.add(AutoparteCompatibilidad(
            autoparte_id=autoparte_normal.id,
            marca="Toyota", modelo="Corolla",
            anio_desde=2015, anio_hasta=2020,
        ))
        db.commit()
        return autoparte_normal

    def test_anio_dentro_del_rango_encuentra_la_pieza(
        self, db: Session, autoparte_con_compatibilidad: Autoparte
    ):
        resultado = _buscar_compatibles(db, marca="Toyota", modelo="Corolla", anio=2018)
        assert autoparte_con_compatibilidad.id in [a.id for a in resultado]

    def test_anio_fuera_del_rango_no_encuentra_la_pieza(
        self, db: Session, autoparte_con_compatibilidad: Autoparte
    ):
        resultado = _buscar_compatibles(db, marca="Toyota", modelo="Corolla", anio=2022)
        assert resultado == []

    def test_marca_distinta_no_encuentra_la_pieza(
        self, db: Session, autoparte_con_compatibilidad: Autoparte
    ):
        resultado = _buscar_compatibles(db, marca="Honda", modelo="Corolla", anio=2018)
        assert resultado == []

    def test_busqueda_es_insensible_a_mayusculas(
        self, db: Session, autoparte_con_compatibilidad: Autoparte
    ):
        """marca/modelo se guardan 'Toyota Corolla' pero la búsqueda en
        minúsculas también debe encontrar la pieza (ilike)."""
        resultado = _buscar_compatibles(db, marca="toyota", modelo="corolla", anio=2018)
        assert autoparte_con_compatibilidad.id in [a.id for a in resultado]

    def test_pieza_compatible_con_dos_modelos_aparece_en_ambas_busquedas(
        self, db: Session, autoparte_normal: Autoparte
    ):
        db.add_all([
            AutoparteCompatibilidad(autoparte_id=autoparte_normal.id,
                                     marca="Toyota", modelo="Corolla",
                                     anio_desde=2015, anio_hasta=2020),
            AutoparteCompatibilidad(autoparte_id=autoparte_normal.id,
                                     marca="Toyota", modelo="Camry",
                                     anio_desde=2016, anio_hasta=2021),
        ])
        db.commit()

        en_corolla = _buscar_compatibles(db, marca="Toyota", modelo="Corolla", anio=2017)
        en_camry   = _buscar_compatibles(db, marca="Toyota", modelo="Camry",   anio=2017)

        assert autoparte_normal.id in [a.id for a in en_corolla]
        assert autoparte_normal.id in [a.id for a in en_camry]

    def test_no_duplica_resultado_si_coincide_mas_de_un_registro(
        self, db: Session, autoparte_normal: Autoparte
    ):
        """.distinct() debe evitar filas repetidas si dos rangos solapados
        de la misma autoparte calzan con la búsqueda."""
        db.add_all([
            AutoparteCompatibilidad(autoparte_id=autoparte_normal.id,
                                     marca="Toyota", modelo="Corolla",
                                     anio_desde=2015, anio_hasta=2018),
            AutoparteCompatibilidad(autoparte_id=autoparte_normal.id,
                                     marca="Toyota", modelo="Corolla",
                                     anio_desde=2017, anio_hasta=2020),
        ])
        db.commit()

        resultado = _buscar_compatibles(db, marca="Toyota", modelo="Corolla", anio=2017)
        ids = [a.id for a in resultado]
        assert ids.count(autoparte_normal.id) == 1
