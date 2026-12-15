"""patients and notes

Revision ID: 0001
Revises:
Create Date: 2026-12-14 07:24:58.988177

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0001"
down_revision: str | Sequence[str] | None = None
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Upgrade schema."""
    op.create_table(
        "patients",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("first_name", sa.String(), nullable=False),
        sa.Column("last_name", sa.String(), nullable=False),
        sa.Column("date_of_birth", sa.Date(), nullable=False),
        sa.Column("email", sa.String(), nullable=True),
        sa.Column("phone", sa.String(), nullable=True),
        sa.Column("address", sa.String(), nullable=True),
        sa.Column("city", sa.String(), nullable=True),
        sa.Column("state", sa.String(), nullable=True),
        sa.Column("zip_code", sa.String(), nullable=True),
        sa.Column("blood_type", sa.String(), nullable=True),
        sa.Column("allergies", sa.JSON(none_as_null=True), nullable=True),
        sa.Column("conditions", sa.JSON(none_as_null=True), nullable=True),
        sa.Column("status", sa.String(), nullable=False),
        sa.Column("last_visit", sa.Date(), nullable=True),
        sa.CheckConstraint("status IN ('active', 'inactive', 'pending')", name="valid_status"),
        sa.CheckConstraint("last_visit >= date_of_birth", name="valid_visit"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_patient_name", "patients", ["last_name", "first_name"], unique=False)
    op.create_index(op.f("ix_patients_last_visit"), "patients", ["last_visit"], unique=False)
    op.create_index(op.f("ix_patients_status"), "patients", ["status"], unique=False)
    op.create_table(
        "seeds", sa.Column("name", sa.String(), nullable=False), sa.PrimaryKeyConstraint("name")
    )
    op.create_table(
        "notes",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("patient_id", sa.Uuid(), nullable=False),
        sa.Column("timestamp", sa.DateTime(timezone=True), nullable=False),
        sa.Column("content", sa.String(), nullable=False),
        sa.ForeignKeyConstraint(["patient_id"], ["patients.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_notes_patient_time", "notes", ["patient_id", "timestamp"], unique=False)


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_index("ix_notes_patient_time", table_name="notes")
    op.drop_table("notes")
    op.drop_table("seeds")
    op.drop_index(op.f("ix_patients_status"), table_name="patients")
    op.drop_index(op.f("ix_patients_last_visit"), table_name="patients")
    op.drop_index("ix_patient_name", table_name="patients")
    op.drop_table("patients")
