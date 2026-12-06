"""
FUNZIONI CONDIVISE DAGLI ESPERIMENTI
------------------------------------
Il compito che misuriamo è uno solo: dato un pezzo di testo originale,
decidere QUALI PAROLE Maria terrebbe nel suo schema.
Ogni metodo (casuale, regole grammaticali, classificatore, LLM) restituisce
una lista di 0/1 lunga quanto le parole del pezzo; qui stanno le funzioni
per normalizzare le parole e per calcolare il punteggio.
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

# Gli esperimenti usano le stesse funzioni del backend (backend/app)
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app.text.words import key, norm  # noqa: E402,F401

OUT_DIR = Path(__file__).parent / "out"          # contiene testi reali: NON va su git
DATASET_PATH = OUT_DIR / "dataset.json"

# Fascicoli tenuti da parte: nessun metodo li vede mentre "impara".
# Sono di materie diverse da quelle usate come esempi (musica, letteratura tedesca).
TEST_DOCS = ["Appunti3", "Appunti7"]

def load_dataset() -> dict:
    return json.loads(DATASET_PATH.read_text(encoding="utf-8"))


def split_train_test(dataset: dict) -> tuple[list[dict], list[dict]]:
    """Restituisce (pezzi per imparare, pezzi di prova). Ogni pezzo: {doc, words, kept}."""
    train, test = [], []
    for doc in dataset["docs"]:
        for chunk in doc["chunks"]:
            item = {"doc": doc["name"], **chunk}
            (test if doc["name"] in TEST_DOCS else train).append(item)
    return train, test


def score(test_chunks: list[dict], predictions: list[list[int]]) -> dict:
    """
    Confronta le parole scelte dal metodo con quelle scelte da Maria.
    - precisione: delle parole proposte, quante le avrebbe tenute anche Maria;
    - richiamo:   delle parole tenute da Maria, quante sono state proposte;
    - F1:         media armonica delle due (1 = identico a Maria);
    - tenute:     quota di parole che il metodo tiene (Maria: circa 11%).
    """
    tp = fp = fn = total = 0
    for chunk, pred in zip(test_chunks, predictions):
        for gold, p in zip(chunk["kept"], pred):
            total += 1
            if p and gold:
                tp += 1
            elif p:
                fp += 1
            elif gold:
                fn += 1
    precision = tp / (tp + fp) if tp + fp else 0.0
    recall = tp / (tp + fn) if tp + fn else 0.0
    f1 = 2 * precision * recall / (precision + recall) if precision + recall else 0.0
    return {
        "precisione": round(precision, 3),
        "richiamo": round(recall, 3),
        "F1": round(f1, 3),
        "tenute": round((tp + fp) / total, 3) if total else 0.0,
    }


def save_result(name: str, result: dict) -> None:
    """Aggiunge il risultato di un metodo a out/results.json (i numeri non contengono testi)."""
    path = OUT_DIR / "results.json"
    results = json.loads(path.read_text(encoding="utf-8")) if path.exists() else {}
    results[name] = result
    path.write_text(json.dumps(results, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"{name:<42} {result}")
