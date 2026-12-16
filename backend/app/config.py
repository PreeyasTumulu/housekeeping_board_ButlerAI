import os

DATABASE_URL = os.getenv("DATABASE_URL", "sqlite:///./housekeeping.db")

OPENROUTER_API_KEY = os.getenv("OPENROUTER_API_KEY", "")
LLM_MODEL = os.getenv("LLM_MODEL", "")
LLM_FALLBACK_MODEL = os.getenv("LLM_FALLBACK_MODEL", "")
LLM_TIMEOUT_SECONDS = 8

GUEST_REQUEST_MAX_CHARS = 500
GUEST_REQUESTS_PER_MINUTE = 5
# A request still "pending" after this long is shown to staff for review.
PENDING_REVIEW_AFTER_SECONDS = 120
