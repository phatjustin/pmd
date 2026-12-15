import re
from datetime import UTC, date, datetime
from typing import Annotated, Literal
from uuid import UUID

from pydantic import (
    AwareDatetime,
    BaseModel,
    ConfigDict,
    Field,
    StringConstraints,
    computed_field,
    field_validator,
    model_validator,
)

Status = Literal["active", "pending", "inactive"]
Text = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=120)]
Blood = Literal["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"]


def today():
    return datetime.now(UTC).date()


def age_at(born: date, on: date) -> int:
    return on.year - born.year - ((on.month, on.day) < (born.month, born.day))


class Profile(BaseModel):
    model_config = ConfigDict(extra="forbid", from_attributes=True)
    first_name: Text
    last_name: Text
    date_of_birth: date
    email: Text | None = None
    phone: Text | None = None
    address: Text | None = None
    city: Text | None = None
    state: Text | None = None
    zip_code: Text | None = None
    blood_type: Blood | None = None
    allergies: list[Text] | None = Field(None, max_length=50)
    conditions: list[Text] | None = Field(None, max_length=50)
    status: Status = "active"
    last_visit: date | None = None

    @field_validator("phone")
    @classmethod
    def check_phone(cls, value):
        if value and (
            not re.fullmatch(r"\+?[0-9 ().-]+", value)
            or not 7 <= len(re.sub(r"\D", "", value)) <= 15
        ):
            raise ValueError("Enter a phone number with 7 to 15 digits")
        return value

    @field_validator("email")
    @classmethod
    def check_email(cls, value):
        if value and not re.fullmatch(r"[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+", value):
            raise ValueError("Enter a valid email address")
        return value

    @field_validator("date_of_birth", "last_visit")
    @classmethod
    def no_future_dates(cls, value):
        if value and value > today():
            raise ValueError("Date cannot be in the future")
        return value

    @model_validator(mode="after")
    def dates_in_order(self):
        if self.last_visit and self.last_visit < self.date_of_birth:
            raise ValueError("Last visit cannot be before birth")
        return self


class PatientOut(Profile):
    id: UUID

    @computed_field
    @property
    def age(self) -> int:
        return age_at(self.date_of_birth, today())


class Row(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    first_name: str
    last_name: str
    status: Status
    last_visit: date | None
    date_of_birth: date

    @computed_field
    @property
    def age(self) -> int:
        return age_at(self.date_of_birth, today())


class Page(BaseModel):
    items: list[Row]
    page: int
    page_size: int
    total: int
    total_pages: int


class NoteIn(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    timestamp: AwareDatetime
    content: str = Field(min_length=1, max_length=5000)

    @field_validator("timestamp")
    @classmethod
    def to_utc(cls, value):
        return value.astimezone(UTC)


class NoteOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    patient_id: UUID
    timestamp: datetime
    content: str

    @field_validator("timestamp")
    @classmethod
    def restore_utc(cls, value):
        return value.astimezone(UTC) if value.tzinfo else value.replace(tzinfo=UTC)


class Dashboard(BaseModel):
    counts: dict[Status, int]
    visits: list[int]
    start: date
    recent: list[Row]
    notes: int


class Summary(BaseModel):
    summary: str
