import pytest
from fastapi.testclient import TestClient
from sqlalchemy.pool import StaticPool
from sqlmodel import Session, create_engine

from app.db import get_session, init_db
from app.main import app
from app.routes.guest_requests import get_extractor


class FakeLLM:
    """Stands in for the real LLM: returns `result`, or raises `error`."""

    def __init__(self):
        self.result = None
        self.error = None
        self.calls = []

    def __call__(self, text):
        self.calls.append(text)
        if self.error:
            raise self.error
        return self.result


@pytest.fixture
def engine():
    engine = create_engine(
        "sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool
    )
    init_db(engine)  # tables + the same seed data as the live demo
    return engine


@pytest.fixture
def llm():
    return FakeLLM()


@pytest.fixture
def client(engine, llm):
    def session_override():
        with Session(engine) as session:
            yield session

    app.dependency_overrides[get_session] = session_override
    app.dependency_overrides[get_extractor] = lambda: llm
    with TestClient(app) as client:
        yield client
    app.dependency_overrides.clear()
