import os
from datetime import date, datetime
from uuid import UUID, uuid4

from sqlalchemy import JSON, CheckConstraint, DateTime, ForeignKey, Index
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column

URL = os.getenv("DATABASE_URL", "postgresql+asyncpg://pmd:pmd@localhost:5432/pmd")
engine = create_async_engine(URL, pool_pre_ping=True)
Session = async_sessionmaker(engine, expire_on_commit=False)


async def database():
    async with Session() as session:
        yield session


class Base(DeclarativeBase):
    pass


class Patient(Base):
    __tablename__ = "patients"
    __table_args__ = (
        Index("ix_patient_name", "last_name", "first_name"),
        CheckConstraint("status IN ('active', 'inactive', 'pending')", name="valid_status"),
        CheckConstraint("last_visit >= date_of_birth", name="valid_visit"),
    )

    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    first_name: Mapped[str]
    last_name: Mapped[str]
    date_of_birth: Mapped[date]
    email: Mapped[str | None]
    phone: Mapped[str | None]
    address: Mapped[str | None]
    city: Mapped[str | None]
    state: Mapped[str | None]
    zip_code: Mapped[str | None]
    blood_type: Mapped[str | None]
    allergies: Mapped[list[str] | None] = mapped_column(JSON(none_as_null=True))
    conditions: Mapped[list[str] | None] = mapped_column(JSON(none_as_null=True))
    status: Mapped[str] = mapped_column(index=True)
    last_visit: Mapped[date | None] = mapped_column(index=True)


class Note(Base):
    __tablename__ = "notes"
    __table_args__ = (Index("ix_notes_patient_time", "patient_id", "timestamp"),)

    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    patient_id: Mapped[UUID] = mapped_column(ForeignKey("patients.id", ondelete="CASCADE"))
    timestamp: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    content: Mapped[str]


class Seed(Base):
    __tablename__ = "seeds"
    name: Mapped[str] = mapped_column(primary_key=True)
