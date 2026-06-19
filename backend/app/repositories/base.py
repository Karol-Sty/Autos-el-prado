"""
repositories/base.py 

Repositorio base genérico con CRUD completo.

Patrón Repository con Generics de Python:
  - ModelType: el modelo SQLAlchemy (ej: Autoparte)
  - CreateSchemaType: schema Pydantic de creación
  - UpdateSchemaType: schema Pydantic de actualización

Todos los repositorios concretos heredan de esta clase y
obtienen el CRUD básico sin repetir código.
"""

from typing import Generic, TypeVar, Type, Sequence
from sqlalchemy.orm import Session
from sqlalchemy import select, func
from pydantic import BaseModel

from app.database import Base

ModelType        = TypeVar("ModelType", bound=Base)
CreateSchemaType = TypeVar("CreateSchemaType", bound=BaseModel)
UpdateSchemaType = TypeVar("UpdateSchemaType", bound=BaseModel)


class BaseRepository(Generic[ModelType, CreateSchemaType, UpdateSchemaType]):
    """
    Repositorio base con operaciones CRUD genéricas.

    Uso:
        class AutoparteRepository(BaseRepository[Autoparte, AutoparteCrear, AutoparteActualizar]):
            def __init__(self):
                super().__init__(Autoparte)
    """

    def __init__(self, model: Type[ModelType]) -> None:
        self.model = model

    # ── CREATE ───────────────────────────────────────────────

    def crear(self, db: Session, *, datos: CreateSchemaType) -> ModelType:
        """
        Crea un nuevo registro en la base de datos.
        model_dump() convierte el schema Pydantic a dict,
        **unpacking lo pasa como kwargs al constructor del modelo.
        """
        obj = self.model(**datos.model_dump())
        db.add(obj)
        db.commit()
        db.refresh(obj)
        return obj

    # ── READ ─────────────────────────────────────────────────

    def obtener_por_id(self, db: Session, id: int) -> ModelType | None:
        """Retorna un registro por su PK, o None si no existe."""
        return db.get(self.model, id)

    def obtener_todos(
        self,
        db: Session,
        *,
        skip: int = 0,
        limit: int = 100,
    ) -> Sequence[ModelType]:
        """Retorna una lista paginada de registros."""
        stmt = select(self.model).offset(skip).limit(limit)
        return db.execute(stmt).scalars().all()

    # ── UPDATE ───────────────────────────────────────────────

    def actualizar(
        self,
        db: Session,
        *,
        db_obj: ModelType,
        datos: UpdateSchemaType,
    ) -> ModelType:
        """
        Actualiza solo los campos que vienen con valor (exclude_unset).
        Esto soporta PATCH parcial: solo se modifican los campos enviados.
        """
        cambios = datos.model_dump(exclude_unset=True)
        for campo, valor in cambios.items():
            setattr(db_obj, campo, valor)
        db.commit()
        db.refresh(db_obj)
        return db_obj

    # ── DELETE ───────────────────────────────────────────────

    def eliminar(self, db: Session, *, id: int) -> ModelType | None:
        """Elimina un registro por su PK. Retorna el objeto eliminado."""
        obj = db.get(self.model, id)
        if obj:
            db.delete(obj)
            db.commit()
        return obj

    # ── HELPERS ──────────────────────────────────────────────
    
    def contar(self, db: Session) -> int:
        """Retorna el total de registros en la tabla."""
        return db.execute(
            select(func.count()).select_from(self.model)
        ).scalar_one()
