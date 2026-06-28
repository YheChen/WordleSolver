"""Vercel Python Serverless Function entry point.

Vercel's @vercel/python runtime serves the module-level ``app`` (an ASGI
application). All routes are defined on the FastAPI app in ``solver_api``; this
file just exposes it. ``vercel.json`` includes the ``solver_api`` package and
``data`` directory in the function bundle.
"""

import os
import sys

# Make the project root importable so ``solver_api`` resolves inside the
# serverless bundle.
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from solver_api.main import app  # noqa: E402

__all__ = ["app"]
