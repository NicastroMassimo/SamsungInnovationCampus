"""
RIEPILOGO DEI COSTI DELLE CHIAMATE ALL'AI
-----------------------------------------
Legge `backend/local_data/usage.csv` (scritto dal backend a ogni chiamata) e stampa,
per ogni tipo di operazione, quante richieste ci sono state e quanto costano in media.
Per avere i costi in euro, impostare PRICE_INPUT_PER_MILLION e PRICE_OUTPUT_PER_MILLION
in backend/.env con i prezzi del modello in uso (pagina prezzi di Google).

Uso:
    cd backend
    python scripts/usage_report.py
"""
from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.config import get_settings  # noqa: E402
from app.usage import summary  # noqa: E402


def euro(value: float | None) -> str:
    return "—" if value is None else f"{value:.4f} €"


def main() -> None:
    data = summary(get_settings())
    if not data["totale"]["chiamate"]:
        raise SystemExit("Nessuna chiamata registrata finora (local_data/usage.csv non esiste o è vuoto).")
    print(f"Chiamate registrate dal {data['dal']}\n")
    print(f"{'operazione':<20} {'richieste':>9} {'chiamate':>9} {'token in (media)':>17} {'token out (media)':>18} {'costo medio':>13} {'totale':>12}")
    for op, r in data["operazioni"].items():
        print(f"{op:<20} {r['richieste']:>9} {r['chiamate']:>9} {r['tokenIngressoMedi']:>17,} {r['tokenUscitaMedi']:>18,} "
              f"{euro(r['costoMedioEuro']):>13} {euro(r['costoTotaleEuro']):>12}")
    t = data["totale"]
    print(f"\nTotale: {t['chiamate']} chiamate, {t['tokenIngresso']:,} token in ingresso, {t['tokenUscita']:,} in uscita, costo {euro(t['costoEuro'])}")
    if not data["prezziConfigurati"]:
        print("Prezzi non impostati in backend/.env: i costi in euro non sono calcolati.")


if __name__ == "__main__":
    main()
