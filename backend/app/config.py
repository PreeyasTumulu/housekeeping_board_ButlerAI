import os

DATABASE_URL = os.getenv("DATABASE_URL", "sqlite:///./housekeeping.db")

OPENROUTER_API_KEY = os.getenv("OPENROUTER_API_KEY", "")
LLM_MODEL = os.getenv("LLM_MODEL", "")
LLM_FALLBACK_MODEL = os.getenv("LLM_FALLBACK_MODEL", "")
LLM_TIMEOUT_SECONDS = 8

# Key for hashing guest IPs (rate limit only). Falls back to DATABASE_URL, which is
# already secret and the same on every serverless instance.
IP_HASH_SECRET = os.getenv("IP_HASH_SECRET") or DATABASE_URL

GUEST_REQUEST_MAX_CHARS = 500
GUEST_REQUESTS_PER_MINUTE = 5
# A request still "pending" after this long is shown to staff for review.
PENDING_REVIEW_AFTER_SECONDS = 120
