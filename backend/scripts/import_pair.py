"""
IMPORTARE GLI SCHEMI GIÀ FATTI DA UNO STUDENTE (da riga di comando)
-------------------------------------------------------------------
Fa la stessa cosa del pulsante "Carica questa coppia" dell'app: legge il testo
originale e lo schema dello studente (PDF con testo, PDF di immagini o foto) e
scrive gli esempi in un file JSON. Il backend non conserva niente: il file si
carica poi nell'app con "Importa da file" (pagina "Il mio stile"), e gli esempi
finiscono nel profilo dello studente, nel browser.

Uso:
    cd backend
    python scripts/import_pair.py <file_esempi.json> "/percorso/appunti.pdf" "/percorso/schema.pdf" [altri file dello schema...]

Se <file_esempi.json> esiste già, gli esempi nuovi si aggiungono a quelli che contiene,
così si possono importare più fascicoli nello stesso file. Tenere il file FUORI da git
(es. in backend/local_data/, che è già escluso).
Gli schemi fatti di immagini vengono letti con Gemini (serve la chiave in backend/.env).
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.ai.llm_client import transcribe_images  # noqa: E402
from app.config import get_settings  # noqa: E402
from app.schemas.style_dna import StyleExample  # noqa: E402
from app.style.examples import examples_from_files, merge_examples  # noqa: E402


def main() -> None:
    if len(sys.argv) < 4:
        raise SystemExit(__doc__)
    out_path, original_pdf, *schema_paths = sys.argv[1:]
    out = Path(out_path)
    settings = get_settings()
    files = [(Path(p).name, Path(p).read_bytes()) for p in schema_paths]
    examples, summary = examples_from_files(
        Path(original_pdf).read_bytes(), files, transcribe=lambda images: transcribe_images(images, settings)
    )
    known = [StyleExample.model_validate(e) for e in json.loads(out.read_text(encoding="utf-8"))] if out.exists() else []
    merged = merge_examples(known, examples)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps([e.model_dump(exclude_none=True) for e in merged], ensure_ascii=False), encoding="utf-8")
    summary["esempiNelFile"] = len(merged)
    print(json.dumps(summary, indent=2, ensure_ascii=False))
    print(f"\nScritto {out}. Caricalo nell'app: Il mio stile -> Importa da file.")


if __name__ == "__main__":
    main()
