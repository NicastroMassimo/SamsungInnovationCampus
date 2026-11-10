"""
CONFIGURAZIONE BACKEND (`backend/app/core/config.py`)
-----------------------------------------------------
Carica le variabili d'ambiente da `backend/.env` senza dipendere obbligatoriamente
da pacchetti esterni (usa `python-dotenv` se presente, altrimenti un parser nativo).
"""
from __future__ import annotations

import os
from dataclasses import dataclass, field
from pathlib import Path

# Percorsi principali del backend
BACKEND_DIR = Path(__file__).resolve().parents[2]
DATA_DIR = BACKEND_DIR / "data"
CORPUS_DIR = DATA_DIR / "maria_corpus"
LEARNED_PROFILES_DIR = DATA_DIR / "learned_profiles"
OUTPUT_DIR = DATA_DIR / "output"
ENV_FILE = BACKEND_DIR / ".env"


def _load_env_file(env_path: Path) -> None:
    """Carica il file `.env` in `os.environ` (con fallback nativo se `python-dotenv` non è installato)."""
    if not env_path.exists():
        return
    try:
        from dotenv import load_dotenv  # type: ignore

        load_dotenv(dotenv_path=env_path, override=False)
        return
    except ImportError:
        pass

    # Parser nativo leggero per file .env
    for raw_line in env_path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, _, value = line.partition("=")
        key = key.strip()
        value = value.strip().strip('"').strip("'")
        if key and key not in os.environ:
            os.environ[key] = value


_load_env_file(ENV_FILE)


@dataclass
class Settings:
    """Impostazioni globali del backend."""

    llm_provider: str = field(default_factory=lambda: os.getenv("LLM_PROVIDER", "gemini").strip().lower())
    gemini_api_key: str = field(default_factory=lambda: os.getenv("GEMINI_API_KEY", "").strip())
    gemini_model: str = field(default_factory=lambda: os.getenv("GEMINI_MODEL", "gemini-2.5-flash").strip())
    llm_temperature: float = field(default_factory=lambda: float(os.getenv("LLM_TEMPERATURE", "0.15")))
    ollama_base_url: str = field(default_factory=lambda: os.getenv("OLLAMA_BASE_URL", "http://localhost:11434").strip())
    ollama_model: str = field(default_factory=lambda: os.getenv("OLLAMA_MODEL", "llama3.1:8b").strip())
    cors_origins: list[str] = field(
        default_factory=lambda: [
            origin.strip()
            for origin in os.getenv("CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173").split(",")
            if origin.strip()
        ]
    )

    @property
    def is_gemini_configured(self) -> bool:
        """Restituisce True se l'utente ha inserito una GEMINI_API_KEY valida in `backend/.env`."""
        return bool(self.gemini_api_key and len(self.gemini_api_key) > 10)


def get_settings() -> Settings:
    """Ricarica eventuali modifiche a `.env` e restituisce l'oggetto Settings."""
    _load_env_file(ENV_FILE)
    return Settings()
