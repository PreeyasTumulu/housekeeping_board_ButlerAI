import threading

from sqlmodel import Session, SQLModel, create_engine

from app import config, models  # noqa: F401  (models registers the tables)
from app.seed import seed_if_empty


def make_engine(url: str):
    # Neon and most hosts hand out postgres:// URLs; SQLAlchemy needs the driver named.
    for prefix in ("postgres://", "postgresql://"):
        if url.startswith(prefix):
            url = "postgresql+psycopg://" + url.removeprefix(prefix)
    if url.startswith("sqlite"):
        return create_engine(url, connect_args={"check_same_thread": False})
    # prepare_threshold=None: Neon's pooled endpoint (PgBouncer) and
    # server-side prepared statements don't mix.
    return create_engine(url, pool_pre_ping=True, connect_args={"prepare_threshold": None})


def init_db(engine) -> None:
    """Create tables and seed demo data. Safe to run on every cold start."""
    SQLModel.metadata.create_all(engine)
    with Session(engine) as session:
        seed_if_empty(session)


engine = make_engine(config.DATABASE_URL)
_ready = False
_lock = threading.Lock()


def get_session():
    # Initialised lazily on first use rather than at startup, because serverless
    # platforms don't reliably run ASGI startup hooks.
    global _ready
    if not _ready:
        with _lock:
            if not _ready:
                init_db(engine)
                _ready = True
    with Session(engine) as session:
        yield session
