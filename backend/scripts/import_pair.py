"""
IMPORTARE GLI SCHEMI GIÀ FATTI DA UNO STUDENTE (da riga di comando)
-------------------------------------------------------------------
Fa la stessa cosa del pulsante "Carica i tuoi schemi" dell'app: legge il testo
originale e lo schema dello studente (PDF con testo, PDF di immagini o foto) e
salva gli esempi in `backend/local_data/` (cartella fuori da git).

Uso:
    cd backend
    python scripts/import_pair.py <id_stile> "/percorso/appunti.pdf" "/percorso/schema.pdf" [altri file dello schema...]

Il primo argomento è l'`id` del profilo di stile usato dal frontend.
Gli schemi fatti di immagini vengono letti con Gemini (serve la chiave in backend/.env).
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.ai.llm_client import transcribe_images  # noqa: E402
from app.config import get_settings  # noqa: E402
from app.style.examples import add_local_examples, examples_from_files  # noqa: E402


def main() -> None:
    if len(sys.argv) < 4:
        raise SystemExit(__doc__)
    style_id, original_pdf, *schema_paths = sys.argv[1:]
    settings = get_settings()
    files = [(Path(p).name, Path(p).read_bytes()) for p in schema_paths]
    examples, summary = examples_from_files(
        Path(original_pdf).read_bytes(), files, transcribe=lambda images: transcribe_images(images, settings)
    )
    summary["esempiTotaliDelloStile"] = add_local_examples(style_id, examples)
    print(json.dumps(summary, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
