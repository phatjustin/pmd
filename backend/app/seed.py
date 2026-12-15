import asyncio
from datetime import UTC, date, datetime, time, timedelta
from random import Random
from uuid import NAMESPACE_DNS, uuid5

from .db import Note, Patient, Seed, Session, engine
from .schemas import today

FIRST = "Avery Olivia Maya Ethan James Sofia Emma Alex Priya Daniel Isla Ada Henry Marcus Kai Lina Mia Noah Rafael Alice Theo Hannah Mateo Leila Aaron Amelia Ben Simone Lucia Jordan".split()
LAST = "Rivera Thompson Chen Patel Brooks Williams Davis Park Lee Okafor Johnson Kim Moore Wilson Nguyen Shah Miller Garcia Rossi Carter Brown Lopez Stone Ali Walker Robinson Singh Reed Martin Bell".split()
NOTES = [
    "Patient requested a printed copy of the visit summary.",
    "Updated the preferred pharmacy and confirmed contact details.",
    "Reviewed the medication list with the patient. No changes reported.",
    "Patient brought a home blood pressure log to the visit.",
    "Follow-up appointment requested for next month.",
    "Reviewed prior records and updated the family history.",
]
CITIES = [
    ("Pasadena", "91101"),
    ("Los Angeles", "90012"),
    ("Arcadia", "91006"),
    ("Glendale", "91203"),
]
CONDITIONS = [
    [],
    ["Asthma"],
    ["Hypertension"],
    ["Seasonal allergies"],
    ["Migraine"],
    ["Hypertension", "Arthritis"],
    None,
]


async def seed(db):
    if await db.get(Seed, "demo-v1"):
        return
    db.add(Seed(name="demo-v1"))
    rng = Random(37)
    visits = (
        [0, 0, 0, 1, 1, 2, 2, 2, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]
        + [rng.randrange(30) for _ in range(78)]
        + [rng.randrange(30, 240) for _ in range(52)]
    )
    notes = []
    for i, offset in enumerate(visits):
        first = FIRST[i % 30]
        last = LAST[(i * 7 + i // 30) % 30]
        city, zipcode = rng.choice(CITIES)
        day = today() - timedelta(days=offset)
        patient_id = uuid5(NAMESPACE_DNS, f"pmd-{i}.example.com")
        status = "pending" if i % 6 == 2 else "inactive" if i % 9 == 5 else "active"
        db.add(
            Patient(
                id=patient_id,
                first_name=first,
                last_name=last,
                date_of_birth=date(rng.randint(1945, 2007), rng.randint(1, 12), rng.randint(1, 28)),
                status=status,
                last_visit=day,
                city=city,
                state="CA",
                zip_code=zipcode,
                address=f"{101 + i} {rng.choice(['Oak', 'Maple', 'Cedar', 'Pine'])} Street",
                email=f"{first}.{last}@example.com".lower(),
                phone=f"({213 if i < 100 else 626}) 555-01{i % 100:02}",
                blood_type=rng.choice(["O+", "A+", "A-", "B+", "O-", "AB+", None]),
                conditions=rng.choice(CONDITIONS),
                allergies=rng.choice([[], None, ["Latex"], ["Penicillin"], ["Peanuts"]]),
            )
        )
        for k in range(1 + i % 3):
            notes.append(
                Note(
                    patient_id=patient_id,
                    timestamp=datetime.combine(
                        day - timedelta(days=k * 70), time(10 + i % 6, 30), UTC
                    ),
                    content=NOTES[(i + k) % len(NOTES)],
                )
            )
    await db.flush()
    db.add_all(notes)
    await db.commit()


async def main():
    async with Session() as db:
        await seed(db)
    await engine.dispose()


if __name__ == "__main__":
    asyncio.run(main())
