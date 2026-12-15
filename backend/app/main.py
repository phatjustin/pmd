from typing import Annotated, Literal
from uuid import UUID

from fastapi import Depends, FastAPI, HTTPException, Query, Request
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from . import services
from .db import Note, Patient, database
from .observability import log_request
from .schemas import Dashboard, NoteIn, NoteOut, Page, PatientOut, Profile, Status, Summary

app = FastAPI(title="PMD", version="0.1.0")
app.middleware("http")(log_request)


@app.middleware("http")
async def proxy_prefix(request: Request, call_next):
    if request.headers.get("x-forwarded-prefix") == "/api":
        request.scope["root_path"] = "/api"
    return await call_next(request)


DB = Annotated[AsyncSession, Depends(database)]


async def get_patient(id: UUID, db: DB):
    patient = await db.get(Patient, id)
    if not patient:
        raise HTTPException(404, "Patient not found")
    return patient


Record = Annotated[Patient, Depends(get_patient)]


@app.get("/health")
async def health():
    return {"status": "ok"}


@app.get("/dashboard")
async def dashboard(db: DB, days: Literal["7", "14", "30"] = "14") -> Dashboard:
    return await services.overview(db, int(days))


@app.get("/patients")
async def patients(
    db: DB,
    search: Annotated[str, Query(max_length=120)] = "",
    status: Status | None = None,
    sort_by: Literal["first_name", "last_name", "age", "status", "last_visit"] = "last_name",
    sort_order: Literal["asc", "desc"] = "asc",
    page: Annotated[int, Query(ge=1, le=1000000)] = 1,
    page_size: Annotated[int, Query(ge=1, le=100)] = 20,
) -> Page:
    return await services.list_patients(db, search, status, sort_by, sort_order, page, page_size)


@app.post("/patients", status_code=201, response_model=PatientOut)
async def create_patient(data: Profile, db: DB):
    patient = Patient(**data.model_dump())
    db.add(patient)
    await db.commit()
    return patient


@app.get("/patients/{id}", response_model=PatientOut)
async def patient(record: Record):
    return record


@app.put("/patients/{id}", response_model=PatientOut)
async def update_patient(record: Record, data: Profile, db: DB):
    for key, value in data.model_dump().items():
        setattr(record, key, value)
    await db.commit()
    return record


@app.delete("/patients/{id}", status_code=204)
async def delete_patient(record: Record, db: DB):
    await db.delete(record)
    await db.commit()


@app.get("/patients/{id}/notes", response_model=list[NoteOut])
async def notes(record: Record, db: DB):
    return await patient_notes(db, record.id)


async def patient_notes(db: AsyncSession, patient_id: UUID):
    query = (
        select(Note)
        .where(Note.patient_id == patient_id)
        .order_by(Note.timestamp.desc(), Note.id.desc())
    )
    return (await db.scalars(query)).all()


@app.post("/patients/{id}/notes", status_code=201, response_model=NoteOut)
async def add_note(record: Record, data: NoteIn, db: DB):
    note = Note(patient_id=record.id, **data.model_dump())
    db.add(note)
    await db.commit()
    return note


@app.delete("/patients/{id}/notes/{note_id}", status_code=204)
async def remove_note(record: Record, note_id: UUID, db: DB):
    note = await db.get(Note, note_id)
    if not note or note.patient_id != record.id:
        raise HTTPException(404, "Note not found")
    await db.delete(note)
    await db.commit()


@app.get("/patients/{id}/summary")
async def summary(record: Record, db: DB) -> Summary:
    return services.summarize(record, reversed(await patient_notes(db, record.id)))
