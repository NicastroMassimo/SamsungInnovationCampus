"""
QUANTO COSTA OGNI CHIAMATA ALL'AI
---------------------------------
Ogni risposta di Gemini dice quanti token ha letto (ingresso) e quanti ne ha
scritti (uscita, compresi i token di "ragionamento", che si pagano come uscita).
Qui li registriamo, una riga per chiamata, in `backend/local_data/usage.csv`
(fuori da git), insieme al tipo di operazione:

    genera_schema · anteprima · suggerimenti · analisi_stile · descrizione_stile · lettura_immagini

Un'operazione dello studente può fare più chiamate (un capitolo lungo viene
diviso in parti): per questo il riepilogo conta anche le RICHIESTE, cioè le
operazioni vere, raggruppando le chiamate con lo stesso `request_id`.

Il costo si calcola con i prezzi scritti in `backend/.env` (euro per milione di
token, presi dalla pagina prezzi di Google per il modello in uso). Se i prezzi
non ci sono, il riepilogo mostra solo i token: non inventiamo cifre.
"""
from __future__ import annotations

import csv
import uuid
from collections import defaultdict
from contextvars import ContextVar
from datetime import datetime, timezone

from .config import LOCAL_DATA_DIR, Settings

FIELDS = ["time", "request_id", "operation", "model", "input_tokens", "output_tokens"]

# Operazione in corso e identificativo della richiesta (impostati dalle route, letti da llm_client)
current_operation: ContextVar[str] = ContextVar("current_operation", default="altro")
current_request: ContextVar[str] = ContextVar("current_request", default="")


def usage_path():
    return LOCAL_DATA_DIR / "usage.csv"


def start(operation: str) -> None:
    """Da chiamare all'inizio di un'operazione: le chiamate successive vengono contate insieme."""
    current_operation.set(operation)
    current_request.set(uuid.uuid4().hex[:12])


def record(model: str, usage) -> None:
    """Salva i token di una risposta. `usage` è `response.usage_metadata` di google-genai."""
    if usage is None:
        return
    input_tokens = usage.prompt_token_count or 0
    output_tokens = (usage.candidates_token_count or 0) + (usage.thoughts_token_count or 0)
    path = usage_path()
    path.parent.mkdir(parents=True, exist_ok=True)
    new_file = not path.exists()
    with path.open("a", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=FIELDS)
        if new_file:
            writer.writeheader()
        writer.writerow({
            "time": datetime.now(timezone.utc).isoformat(timespec="seconds"),
            "request_id": current_request.get() or uuid.uuid4().hex[:12],
            "operation": current_operation.get(),
            "model": model,
            "input_tokens": input_tokens,
            "output_tokens": output_tokens,
        })


def cost(input_tokens: float, output_tokens: float, settings: Settings) -> float | None:
    if settings.price_input_per_million is None or settings.price_output_per_million is None:
        return None
    return (input_tokens * settings.price_input_per_million + output_tokens * settings.price_output_per_million) / 1_000_000


def summary(settings: Settings) -> dict:
    """Riepilogo per tipo di operazione: richieste, chiamate, token e costo medi e totali."""
    path = usage_path()
    rows = list(csv.DictReader(path.open(encoding="utf-8"))) if path.exists() else []
    requests: dict[str, dict] = {}
    for row in rows:
        r = requests.setdefault(row["request_id"], {"operation": row["operation"], "calls": 0, "in": 0, "out": 0})
        r["calls"] += 1
        r["in"] += int(row["input_tokens"])
        r["out"] += int(row["output_tokens"])

    by_op: dict[str, list[dict]] = defaultdict(list)
    for r in requests.values():
        by_op[r["operation"]].append(r)

    def rounded(value: float | None, digits: int = 4) -> float | None:
        return None if value is None else round(value, digits)

    operations = {}
    for op, items in sorted(by_op.items()):
        tot_in = sum(r["in"] for r in items)
        tot_out = sum(r["out"] for r in items)
        total_cost = cost(tot_in, tot_out, settings)
        operations[op] = {
            "richieste": len(items),
            "chiamate": sum(r["calls"] for r in items),
            "tokenIngressoMedi": round(tot_in / len(items)),
            "tokenUscitaMedi": round(tot_out / len(items)),
            "costoMedioEuro": rounded(total_cost / len(items)) if total_cost is not None else None,
            "costoTotaleEuro": rounded(total_cost),
        }
    all_in = sum(int(r["input_tokens"]) for r in rows)
    all_out = sum(int(r["output_tokens"]) for r in rows)
    return {
        "dal": rows[0]["time"] if rows else None,
        "prezziConfigurati": cost(0, 0, settings) is not None,
        "operazioni": operations,
        "totale": {"chiamate": len(rows), "tokenIngresso": all_in, "tokenUscita": all_out,
                   "costoEuro": rounded(cost(all_in, all_out, settings))},
    }
