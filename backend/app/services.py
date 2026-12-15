from datetime import timedelta
from math import ceil

from sqlalchemy import func, select
from sqlalchemy.orm import load_only

from .db import Note, Patient
from .schemas import Dashboard, Page, PatientOut, Summary, today

ROW_FIELDS = load_only(
    Patient.id,
    Patient.first_name,
    Patient.last_name,
    Patient.date_of_birth,
    Patient.status,
    Patient.last_visit,
)


async def list_patients(db, search, status, sort_by, sort_order, page, page_size):
    criteria = []
    if search.strip():
        name = Patient.first_name + " " + Patient.last_name
        criteria.append(name.icontains(search.strip(), autoescape=True))
    if status:
        criteria.append(Patient.status == status)
    column = Patient.date_of_birth if sort_by == "age" else getattr(Patient, sort_by)
    descending = (sort_order == "desc") != (sort_by == "age")
    order = column.desc() if descending else column.asc()
    total = await db.scalar(select(func.count()).select_from(Patient).where(*criteria))
    query = (
        select(Patient)
        .options(ROW_FIELDS)
        .where(*criteria)
        .order_by(order.nulls_last(), Patient.id)
        .offset((page - 1) * page_size)
        .limit(page_size)
    )
    return Page(
        items=(await db.scalars(query)).all(),
        page=page,
        page_size=page_size,
        total=total,
        total_pages=ceil(total / page_size),
    )


async def overview(db, days):
    start = today() - timedelta(days=days - 1)
    counts = {"active": 0, "pending": 0, "inactive": 0}
    counts.update(
        (await db.execute(select(Patient.status, func.count()).group_by(Patient.status))).all()
    )
    visits = [0] * days
    dates = (
        select(Patient.last_visit, func.count())
        .where(Patient.last_visit.between(start, today()))
        .group_by(Patient.last_visit)
    )
    for day, n in await db.execute(dates):
        visits[(day - start).days] = n
    recent = (
        select(Patient)
        .options(ROW_FIELDS)
        .where(Patient.last_visit.is_not(None))
        .order_by(Patient.last_visit.desc(), Patient.id)
        .limit(6)
    )
    return Dashboard(
        counts=counts,
        visits=visits,
        start=start,
        recent=(await db.scalars(recent)).all(),
        notes=await db.scalar(select(func.count()).select_from(Note)),
    )


def recorded(values):
    if values is None:
        return "not recorded"
    return ", ".join(values) or "none reported"


def summarize(patient, notes):
    p = PatientOut.model_validate(patient)
    profile = (
        f"{p.first_name} {p.last_name} is {p.age} years old. "
        f"Blood type: {p.blood_type or 'not recorded'}. "
        f"Conditions: {recorded(p.conditions)}. Allergies: {recorded(p.allergies)}."
    )
    entries = []
    for note in notes:
        text = note.content.strip()
        if not text.endswith((".", "!", "?")):
            text += "."
        date = note.timestamp.strftime("%b %d, %Y at %H:%M UTC")
        entries.append((date, text))

    if not entries:
        narrative = "No clinical notes have been recorded."
    elif len(entries) == 1:
        date, text = entries[0]
        narrative = f"The note from {date} reads: {text}"
    else:
        first, last = entries[0], entries[-1]
        lines = [f"The first note, recorded on {first[0]}, reads: {first[1]}"]
        lines.extend(f"On {date}, the chart notes: {text}" for date, text in entries[1:-1])
        lines.append(f"The latest entry, from {last[0]}, reads: {last[1]}")
        narrative = " ".join(lines)
    return Summary(summary=f"{profile}\n\n{narrative}")
