"""Runtime configuration sourced from environment variables."""

from __future__ import annotations

import os

VERSION = "1.0.0"


def cors_origins() -> list[str]:
    """Allowed CORS origins.

    Set ``CORS_ORIGINS`` to a comma-separated list in production (e.g. the
    deployed Vercel URL). Defaults to the common local dev origins. The literal
    value ``*`` allows any origin.
    """
    raw = os.getenv("CORS_ORIGINS", "").strip()
    if raw == "*":
        return ["*"]
    if raw:
        return [o.strip() for o in raw.split(",") if o.strip()]
    return [
        "http://localhost:3000",
        "http://127.0.0.1:3000",
    ]
