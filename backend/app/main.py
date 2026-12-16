import logging

from fastapi import APIRouter, FastAPI

from app.errors import register_error_handlers
from app.routes import demo, events, guest_requests, rooms, staff, tasks

logging.basicConfig(level=logging.INFO)

app = FastAPI(
    title="Housekeeping Board API",
    docs_url="/api/docs",
    openapi_url="/api/openapi.json",
)
register_error_handlers(app)

api = APIRouter(prefix="/api")
for module in (rooms, tasks, staff, guest_requests, events, demo):
    api.include_router(module.router)


@api.get("/health", tags=["health"])
def health():
    return {"ok": True}


app.include_router(api)
