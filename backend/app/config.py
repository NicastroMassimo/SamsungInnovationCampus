"""
IMPOSTAZIONI DEL BACKEND
------------------------
Lette da `backend/.env` (mai su git; il modello da copiare è `backend/.env.example`).
"""
from __future__ import annotations

import os
from dataclasses import dataclass, field
from pathlib import Path

from dotenv import load_dotenv

BACKEND_DIR = Path(__file__).resolve().parents[1]
# Esempi di stile ricavati dai PDF reali degli studenti: restano sul computer, fuori da git
LOCAL_DATA_DIR = BACKEND_DIR / "local_data"

load_dotenv(BACKEND_DIR / ".env")


def _origins() -> list[str]:
    raw = os.getenv("CORS_ORIGINS", "http://localhost:5173,http://localhost:4173")
    return [o.strip() for o in raw.split(",") if o.strip()]


def _price(name: str) -> float | None:
    raw = os.getenv(name, "").strip().replace(",", ".")
    return float(raw) if raw else None


@dataclass
class Settings:
    gemini_api_key: str = field(default_factory=lambda: os.getenv("GEMINI_API_KEY", "").strip())
    gemini_model: str = field(default_factory=lambda: os.getenv("GEMINI_MODEL", "gemini-3.5-flash").strip())
    # Quanti esempi dello studente mostrare all'LLM a ogni richiesta
    max_examples: int = field(default_factory=lambda: int(os.getenv("MAX_EXAMPLES", "10")))
    # Secondi massimi di attesa per una chiamata all'LLM
    llm_timeout_seconds: int = field(default_factory=lambda: int(os.getenv("LLM_TIMEOUT_SECONDS", "120")))
    cors_origins: list[str] = field(default_factory=_origins)
    # Prezzi del modello in euro per milione di token (dalla pagina prezzi di Google), per stimare i costi.
    # Vuoti = il riepilogo dei costi mostra solo i token.
    price_input_per_million: float | None = field(default_factory=lambda: _price("PRICE_INPUT_PER_MILLION"))
    price_output_per_million: float | None = field(default_factory=lambda: _price("PRICE_OUTPUT_PER_MILLION"))


def get_settings() -> Settings:
    return Settings()
