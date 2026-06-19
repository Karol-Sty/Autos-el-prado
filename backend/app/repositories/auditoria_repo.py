"""
repositories/auditoria_repo.py

Repositorio de Auditoría con:
- Filtros por usuario, acción, rango de fechas
- Política de retención (archivado automático)
"""

from datetime import date, datetime, timedelta, timezone
from sqlalchemy import select, and_
from sqlalchemy.orm import Session

from app.models.auditoria import Auditoria
from app.models.usuario import Usuario


class AuditoriaRepository:

    def registrar(
        self,
        db: Session,
        *,
        usuario_id: int | None,
        accion: str,
        detalle: str | None = None,
    ) -> Auditoria:
        entrada = Auditoria(usuario_id=usuario_id, accion=accion, detalle=detalle)
        db.add(entrada)
        db.commit()
        db.refresh(entrada)
        return entrada

    def obtener_todos(
        self,
        db: Session,
        *,
        skip: int = 0,
        limit: int = 200,
        usuario_id: int | None = None,
    ) -> list[dict]:
        return self.obtener_filtrado(
            db, skip=skip, limit=limit, usuario_id=usuario_id
        )

    def obtener_filtrado(
        self,
        db: Session,
        *,
        skip: int = 0,
        limit: int = 200,
        usuario_id: int | None = None,
        accion: str | None = None,
        fecha_desde: date | None = None,
        fecha_hasta: date | None = None,
    ) -> list[dict]:
        """
        Retorna registros de auditoría con filtros opcionales.
        Los filtros se aplican en BD, no en Python.
        """
        stmt = (
            select(Auditoria, Usuario.nombre.label("usuario_nombre"))
            .outerjoin(Usuario, Auditoria.usuario_id == Usuario.id)
            .order_by(Auditoria.fecha.desc())
        )
        filtros = []
        if usuario_id is not None:
            filtros.append(Auditoria.usuario_id == usuario_id)
        if accion:
            filtros.append(Auditoria.accion.ilike(f"%{accion}%"))
        if fecha_desde:
            filtros.append(Auditoria.fecha >= datetime.combine(fecha_desde, datetime.min.time()))
        if fecha_hasta:
            filtros.append(Auditoria.fecha <= datetime.combine(fecha_hasta, datetime.max.time()))
        if filtros:
            stmt = stmt.where(and_(*filtros))
        stmt = stmt.offset(skip).limit(limit)
        rows = db.execute(stmt).all()
        return [
            {
                **{c.name: getattr(aud, c.name) for c in aud.__table__.columns},
                "usuario_nombre": usr_nombre,
            }
            for aud, usr_nombre in rows
        ]

    def archivar_antiguos(self, db: Session, *, dias_retencion: int = 365) -> int:
        """
        Política de retención: elimina registros de auditoría más
        antiguos que 'dias_retencion' días.
        Retorna el número de registros eliminados.
        Llamar desde un job periódico (cron / APScheduler).
        """
        umbral = datetime.now(timezone.utc) - timedelta(days=dias_retencion)
        stmt = select(Auditoria).where(Auditoria.fecha < umbral)
        antiguos = db.execute(stmt).scalars().all()
        count = len(antiguos)
        for reg in antiguos:
            db.delete(reg)
        if count:
            db.commit()
            # Registrar la operación de archivado
            self.registrar(
                db,
                usuario_id=None,
                accion="Archivado de auditoría",
                detalle=f"Se eliminaron {count} registros anteriores a {umbral.date()}.",
            )
        return count


auditoria_repo = AuditoriaRepository()
