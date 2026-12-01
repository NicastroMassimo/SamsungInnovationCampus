"""
AVVIO DEL BACKEND (FastAPI)
---------------------------
    cd backend
    uvicorn app.main:app --reload --port 8000

Documentazione interattiva degli endpoint: http://localhost:8000/docs
"""
from __future__ import annotations

import logging

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .api.routes import router
from .config import get_settings

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s [%(name)s] %(message)s",
)

app = FastAPI(title="marIA — backend")
app.add_middleware(
    CORSMiddleware,
    allow_origins=get_settings().cors_origins,
    # In sviluppo Vite cambia porta se quella di default è occupata (5174, 5175...):
    # qualsiasi porta di localhost è accettata, così l'app non si blocca.
    allow_origin_regex=r"http://(localhost|127\.0\.0\.1):\d+",
    allow_methods=["*"],
    allow_headers=["*"],
)
app.include_router(router)
