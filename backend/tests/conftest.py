import os

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import event
from sqlalchemy.engine import make_url
from sqlalchemy.ext.asyncio import AsyncSession, create_async_engine

from app.db import Base, database
from app.main import app


@pytest.fixture
async def db():
    url = os.getenv("TEST_DATABASE_URL", "sqlite+aiosqlite://")
    if url != "sqlite+aiosqlite://" and not (make_url(url).database or "").endswith("_test"):
        raise ValueError("Use a dedicated database ending in _test")
    engine = create_async_engine(url)
    if engine.dialect.name == "sqlite":

        @event.listens_for(engine.sync_engine, "connect")
        def foreign_keys(connection, _):
            connection.execute("PRAGMA foreign_keys=ON")

        async with engine.begin() as conn:
            await conn.run_sync(Base.metadata.create_all)
    try:
        async with engine.connect() as conn:
            transaction = await conn.begin()
            async with AsyncSession(
                conn, expire_on_commit=False, join_transaction_mode="rollback_only"
            ) as session:
                yield session
            if transaction.is_active:
                await transaction.rollback()
    finally:
        await engine.dispose()


@pytest.fixture
async def client(db):
    app.dependency_overrides[database] = lambda: db
    try:
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
            yield client
    finally:
        app.dependency_overrides.clear()
