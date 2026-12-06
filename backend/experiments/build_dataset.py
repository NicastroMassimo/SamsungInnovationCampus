"""
PASSO 1 — COSTRUIRE LE ETICHETTE REALI
--------------------------------------
Per ogni fascicolo (testo originale + schema di Maria) ricava, parola per parola,
quali parole del testo Maria ha tenuto nello schema.

Usa lo stesso allineamento del backend (`app/text/alignment.py`), poi taglia il
testo in pezzi di circa 250 parole (a fine frase) per gli esperimenti.

Uso:
    python build_dataset.py "/percorso/Appunti Maria"

I PDF non vanno nel repository: la cartella si passa come argomento.
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

from common import DATASET_PATH, OUT_DIR, norm

from app.text.alignment import align, split_into_chunks
from app.text.pdf_text import schema_words, source_words

# Per ogni cartella: (testo originale, schema di Maria)
PAIRS = {
    "Appunti1": ("Digital Humanities per le arti dello spettacolo.pdf", "Vuoto 2.pdf"),
    "Appunti2": ("estetica.pdf", "Vuoto 1.pdf"),
    "Appunti3": ("FORME E LINGUAGGI DELLA MUSICAriassunto.pdf", "Vuoto 9.pdf"),
    "Appunti4": ("storia dei linguaggi della narrazione televisiva.pdf", "Vuoto 13.pdf"),
    "Appunti5": ("appuntiAriosto.pdf", "Schemi Ariosto .pdf"),
    "Appunti6": ("appuntiTasso.pdf", "Schemi tasso.pdf"),
    "Appunti7": ("Letteratura tedesca .pdf", "Vuoto 12.pdf"),
}

def main() -> None:
    root = Path(sys.argv[1])
    OUT_DIR.mkdir(exist_ok=True)
    docs = []
    print(f"{'fascicolo':<10} {'parole testo':>12} {'parole schema':>13} {'ritrovate':>10} {'pezzi':>6} {'tenute':>7} {'domande':>8}")
    for name, (orig, schema) in PAIRS.items():
        src = source_words(str(root / name / orig))
        sch, question_list = schema_words(str(root / name / schema))
        questions = len(question_list)
        sch_real = [w for w in sch if norm(w)]
        result = align(src, sch)
        matched = result.schema_words_found
        chunks = [
            {"words": words, "kept": [int(k) for k in flags]}
            for words, flags in split_into_chunks(src, result.kept, result.start, result.end)
        ]
        n_words = sum(len(c["words"]) for c in chunks)
        n_kept = sum(sum(c["kept"]) for c in chunks)
        docs.append({
            "name": name,
            "sourceWords": len(src),
            "schemaWords": len(sch_real),
            "schemaWordsFound": matched,
            "questions": questions,
            "chunks": chunks,
        })
        print(f"{name:<10} {len(src):>12} {len(sch_real):>13} {matched / len(sch_real):>10.0%} {len(chunks):>6} {n_kept / n_words:>7.1%} {questions:>8}")
    DATASET_PATH.write_text(json.dumps({"docs": docs}, ensure_ascii=False), encoding="utf-8")
    print(f"\nSalvato in {DATASET_PATH}")


if __name__ == "__main__":
    main()
