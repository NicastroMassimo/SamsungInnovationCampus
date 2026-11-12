"""
PASSO 3 — LLM CON 0, 3, 10, 30 ESEMPI DI MARIA
-----------------------------------------------
Domanda dell'esperimento: se mostriamo all'LLM alcuni esempi reali
(testo -> parole tenute da Maria), le sue scelte si avvicinano a quelle di Maria?
E si avvicinano di più con più esempi?

- 0 esempi: l'LLM riceve solo la consegna generica ("fai uno schema di parole chiave").
- k esempi: gli stessi k pezzi presi a caso dai fascicoli NON di prova.

L'LLM deve restituire parole copiate dal testo; le ritroviamo nel pezzo e le
confrontiamo con quelle tenute davvero da Maria.

IMPORTANTE — limite del piano gratuito dell'API Gemini: 20 richieste al giorno
per modello. Per questo mandiamo molti pezzi in una sola richiesta (BATCH_SIZE):
66 pezzi x 4 condizioni = 16 richieste in tutto. Ogni risposta viene salvata
subito in out/llm_cache.json, così un secondo avvio non spende altre richieste.

Uso (dopo build_dataset.py; la chiave sta in backend/.env):
    python run_llm.py
    EXPERIMENT_MODEL=gemini-3.7-flash python run_llm.py     # per cambiare modello

Nota: i testi dei pezzi vengono inviati al servizio Gemini.
"""
from __future__ import annotations

import json
import os
import random
import time
from pathlib import Path

from dotenv import load_dotenv
from google import genai
from google.genai import types

from common import OUT_DIR, key, load_dataset, norm, save_result, score, split_train_test

load_dotenv(Path(__file__).parents[1] / ".env")
MODEL = os.environ.get("EXPERIMENT_MODEL", "gemini-3.5-flash")
CACHE_PATH = OUT_DIR / "llm_cache.json"
K_VALUES = [0, 3, 10, 30]
BATCH_SIZE = 17            # pezzi per richiesta (circa 4.000 parole)

SYSTEM_BASE = (
    "Aiuti una studentessa universitaria con DSA a preparare i suoi schemi di studio. "
    "Ricevi alcuni brani numerati dei suoi appunti. Per OGNI brano devi scegliere le parole "
    "che lei terrebbe nello schema.\n"
    "Regole:\n"
    "- copia le parole ESATTAMENTE come sono scritte nel brano, senza cambiarle né aggiungerne;\n"
    "- mantieni l'ordine in cui compaiono nel brano;\n"
    "- ogni elemento della lista è una parola o un gruppo di poche parole vicine;\n"
    "- se un brano non contiene nulla che lei terrebbe, restituisci una lista vuota;\n"
    "- restituisci un risultato per ogni brano, con lo stesso numero."
)
SYSTEM_ZERO = SYSTEM_BASE + "\nLo schema è fatto di sole parole chiave: tieni i concetti essenziali."
SYSTEM_FEW = SYSTEM_BASE + (
    "\nPrima dei brani trovi esempi reali di come lei ha lavorato su altri testi. "
    "Imita le sue scelte: quante parole tiene, di che tipo, e cosa invece tralascia."
)

RESPONSE_SCHEMA = {
    "type": "OBJECT",
    "properties": {
        "brani": {
            "type": "ARRAY",
            "items": {
                "type": "OBJECT",
                "properties": {
                    "numero": {"type": "INTEGER"},
                    "tenute": {"type": "ARRAY", "items": {"type": "STRING"}},
                },
                "required": ["numero", "tenute"],
            },
        }
    },
    "required": ["brani"],
}


def kept_groups(chunk: dict) -> list[str]:
    """Parole tenute da Maria, unendo quelle consecutive: ['notazione musicale', 'nasce', ...]."""
    groups, current = [], []
    for w, k in zip(chunk["words"], chunk["kept"]):
        if k:
            current.append(w.strip(".,;:!?()\"“”«»"))
        elif current:
            groups.append(" ".join(current))
            current = []
    if current:
        groups.append(" ".join(current))
    return groups


def build_prompt(batch: list[dict], examples: list[dict]) -> str:
    parts = []
    for n, ex in enumerate(examples, start=1):
        parts.append(
            f"ESEMPIO {n}\nTESTO:\n{' '.join(ex['words'])}\n"
            f"PAROLE TENUTE DA LEI:\n{json.dumps(kept_groups(ex), ensure_ascii=False)}\n"
        )
    parts.append("BRANI SU CUI LAVORARE:")
    for n, chunk in enumerate(batch, start=1):
        parts.append(f"\nBRANO {n}:\n{' '.join(chunk['words'])}")
    return "\n".join(parts)


def to_mask(words: list[str], selected: list[str]) -> list[int]:
    """Ritrova nel brano le parole restituite dall'LLM (in ordine; se non trova, cerca dall'inizio)."""
    keys = [key(norm(w)) for w in words]
    mask = [0] * len(words)
    cursor = 0
    for item in selected:
        for piece in str(item).split():
            k = key(norm(piece))
            if not k:
                continue
            found = next((i for i in range(cursor, len(keys)) if keys[i] == k and not mask[i]), None)
            if found is None:
                found = next((i for i in range(len(keys)) if keys[i] == k and not mask[i]), None)
            if found is not None:
                mask[found] = 1
                cursor = max(cursor, found + 1)
    return mask


def call_llm(client: genai.Client, system: str, prompt: str, n_chunks: int) -> list[list[str]]:
    """Una richiesta per un gruppo di brani. Riprova solo sugli errori temporanei (503, timeout)."""
    for attempt in range(4):
        try:
            response = client.models.generate_content(
                model=MODEL,
                contents=prompt,
                config=types.GenerateContentConfig(
                    system_instruction=system,
                    temperature=0.0,
                    response_mime_type="application/json",
                    response_schema=RESPONSE_SCHEMA,
                ),
            )
            by_number = {int(b["numero"]): list(b["tenute"]) for b in json.loads(response.text)["brani"]}
            return [by_number.get(n, []) for n in range(1, n_chunks + 1)]
        except Exception as exc:
            message = str(exc)
            print(f"  [tentativo {attempt + 1}] {message[:160]}", flush=True)
            if "RESOURCE_EXHAUSTED" in message or "NOT_FOUND" in message or "PERMISSION_DENIED" in message:
                # Quota finita o modello non disponibile: riprovare sprecherebbe solo richieste
                raise SystemExit(f"Interrotto: {message[:400]}")
            time.sleep(15 * (attempt + 1))
    raise SystemExit("Interrotto: il modello non risponde (errori temporanei ripetuti).")


def main() -> None:
    train, test = split_train_test(load_dataset())
    # Gli stessi esempi per tutte le condizioni: i 3 sono contenuti nei 10, i 10 nei 30
    pool = list(train)
    random.Random(0).shuffle(pool)
    batches = [test[i : i + BATCH_SIZE] for i in range(0, len(test), BATCH_SIZE)]

    client = genai.Client(
        api_key=os.environ["GEMINI_API_KEY"],
        http_options=types.HttpOptions(timeout=300_000),   # millisecondi
    )
    cache = json.loads(CACHE_PATH.read_text(encoding="utf-8")) if CACHE_PATH.exists() else {}
    print(f"Modello: {MODEL} — pezzi di prova: {len(test)} in {len(batches)} richieste per condizione\n")

    for k in K_VALUES:
        examples = pool[:k]
        system = SYSTEM_FEW if k else SYSTEM_ZERO
        answers: list[list[str]] = []
        for b, batch in enumerate(batches):
            cache_key = f"{MODEL}|k={k}|batch={b}|size={BATCH_SIZE}"
            if cache_key not in cache:
                cache[cache_key] = call_llm(client, system, build_prompt(batch, examples), len(batch))
                CACHE_PATH.write_text(json.dumps(cache, ensure_ascii=False), encoding="utf-8")
            answers.extend(cache[cache_key])

        preds = [to_mask(c["words"], a) for c, a in zip(test, answers)]
        empty = sum(1 for a in answers if not a)
        name = f"5. LLM ({MODEL}), {k} esempi di Maria" if k else f"5. LLM ({MODEL}), nessun esempio"
        save_result(name, {**score(test, preds), "brani_senza_risposta": empty})


if __name__ == "__main__":
    main()
