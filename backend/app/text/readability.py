"""
METRICHE DI LEGGIBILITÀ E COMPRESSIONE (`backend/app/nlp/readability.py`)
-------------------------------------------------------------------------
Calcola l'Indice Gulpease (specifico per la lingua italiana, Lucisano-Piemontese 1988)
e le metriche di compressione testuale prima e dopo lo svuotamento (Caviardage).

Formula Gulpease:
    G = 89 + (300 * numero_frasi - 10 * numero_lettere) / numero_parole

Interpretazione per studenti (scala 0 - 100):
- < 40  : molto difficile (testo accademico denso)
- 40-60 : difficile / medio (scuola superiore)
- 60-80 : facile / alta leggibilità (ideale per ripasso rapido DSA)
- > 80  : molto facile / telegrafico
"""
from __future__ import annotations

import re
from typing import Sequence


def calculate_gulpease(text: str) -> float:
    """Calcola l'indice di leggibilità Gulpease su un testo in italiano."""
    cleaned = text.strip()
    if not cleaned:
        return 100.0

    words = re.findall(r"[A-Za-zÀ-ÖØ-öø-ÿ0-9']+", cleaned)
    num_words = len(words)
    if num_words == 0:
        return 100.0

    # Conta le lettere alfanumeriche
    letters = sum(len( re.sub(r"[^A-Za-zÀ-ÖØ-öø-ÿ0-9]", "", w) ) for w in words)

    # Nel testo svuotato/caviardage ogni riga o punto/punto e virgola/freccia conta come unità proposizionale
    sentences = re.split(r"[.!?;\n→]+", cleaned)
    num_sentences = max(1, len([s for s in sentences if s.strip()]))

    gulpease = 89.0 + (300.0 * num_sentences - 10.0 * letters) / float(num_words)
    return round(max(0.0, min(100.0, gulpease)), 1)


def compute_caviardage_metrics(original_text: str, kept_tokens: Sequence[str]) -> dict[str, float]:
    """
    Confronta il paragrafo originale con i soli token mantenuti nel Caviardage.
    Restituisce il tasso di mantenimento (`kept_ratio`), il tasso di compressione
    e il miglioramento dell'Indice Gulpease.
    """
    orig_words = re.findall(r"[A-Za-zÀ-ÖØ-öø-ÿ0-9']+", original_text)
    total_orig = max(1, len(orig_words))
    kept_clean = [t for t in kept_tokens if re.search(r"[A-Za-zÀ-ÖØ-öø-ÿ0-9+≠=→]", t)]
    kept_count = len(kept_clean)

    kept_ratio = round(min(1.0, kept_count / float(total_orig)), 3)
    compression_pct = round((1.0 - kept_ratio) * 100.0, 1)

    gulpease_before = calculate_gulpease(original_text)
    # Nel caviardage i concetti sono separati in brevi blocchi visivi (~4-5 parole per segmento)
    chunked_kept = " . ".join(
        " ".join(kept_clean[i : i + 4]) for i in range(0, max(1, len(kept_clean)), 4)
    )
    gulpease_after = calculate_gulpease(chunked_kept) if kept_clean else gulpease_before

    return {
        "total_words": float(total_orig),
        "kept_words": float(kept_count),
        "kept_token_ratio": kept_ratio,
        "compression_percentage": compression_pct,
        "gulpease_before": gulpease_before,
        "gulpease_after": gulpease_after,
        "gulpease_gain": round(gulpease_after - gulpease_before, 1),
    }
