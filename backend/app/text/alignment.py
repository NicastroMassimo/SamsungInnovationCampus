"""
ALLINEAMENTO TESTO ORIGINALE <-> SCHEMA DELLO STUDENTE
------------------------------------------------------
Dato il testo originale e lo schema che lo studente ne ha ricavato, stabilisce
parola per parola quali parole del testo sono finite nello schema.
È da qui che nascono gli esempi reali ("testo -> parole tenute") usati per imitare lo stile.

Si basa su due fatti misurati sugli schemi di Maria:
- circa il 92% delle parole dello schema compare identico nel testo;
- lo schema segue l'ordine del testo (dal 70% all'88% delle parole rare è in ordine).

Passi:
1. "Ancore": parole dello schema che nel testo sono rare. Teniamo la catena più
   lunga di ancore in ordine crescente (sottosequenza crescente più lunga).
2. Tra un'ancora e la successiva, cerchiamo le altre parole dello schema nel
   tratto di testo corrispondente.

Limite noto: ritrova dal 67% all'86% delle parole di schema. Le altre sono
riformulazioni, abbreviazioni o parole troppo comuni per essere collocate con certezza.
"""
from __future__ import annotations

import bisect
from collections import Counter, defaultdict
from dataclasses import dataclass, field

from .words import key

MAX_ANCHOR_FREQ = 8     # una parola è "ancora" se compare al massimo 8 volte nel testo
SLACK = 30              # parole fuori dal tratto tra due ancore in cui possiamo ancora cercare
SLACK_SHORT = 5         # per le parole corte (ambigue) la finestra è stretta


@dataclass
class Alignment:
    kept: list[bool]        # per ogni parola del testo: è finita nello schema?
    schema_words_found: int
    start: int              # prima parola del testo coperta dallo schema
    end: int                # ultima parola del testo coperta dallo schema
    # coppie (indice parola schema, indice parola testo) ritrovate
    matches: list[tuple[int, int]] = field(default_factory=list)


def _longest_ordered_chain(pairs: list[tuple[int, int]]) -> list[tuple[int, int]]:
    """Più lunga sottosequenza di coppie (parola schema, parola testo) crescente in entrambe."""
    tails: list[int] = []        # per ogni lunghezza di catena, la posizione finale più piccola
    tails_idx: list[int] = []
    parent = [-1] * len(pairs)
    for n, (_, i) in enumerate(pairs):
        x = bisect.bisect_left(tails, i)
        if x == len(tails):
            tails.append(i)
            tails_idx.append(n)
        else:
            tails[x] = i
            tails_idx[x] = n
        parent[n] = tails_idx[x - 1] if x > 0 else -1
    chain: list[tuple[int, int]] = []
    n = tails_idx[-1] if tails_idx else -1
    while n >= 0:
        chain.append(pairs[n])
        n = parent[n]
    return chain[::-1]


def align(source: list[str], schema: list[str]) -> Alignment:
    """`source` e `schema` sono liste di parole (vedi `pdf_text.py`)."""
    src_keys = [key(w) for w in source]
    sch_keys = [key(w) for w in schema]
    positions: dict[str, list[int]] = defaultdict(list)
    for i, k in enumerate(src_keys):
        if k:
            positions[k].append(i)
    freq = Counter(src_keys)

    # 1) Ancore: parole rare, in ordine
    candidates: list[tuple[int, int]] = []
    for j, k in enumerate(sch_keys):
        if len(k) >= 4 and 0 < freq[k] <= MAX_ANCHOR_FREQ:
            for i in reversed(positions[k]):     # ordine decrescente: al massimo una per parola di schema
                candidates.append((j, i))
    anchors = _longest_ordered_chain(candidates)
    kept = [False] * len(source)
    if not anchors:
        return Alignment(kept, 0, 0, -1)
    matches = list(anchors)
    for _, i in anchors:
        kept[i] = True
    found = len(anchors)

    # 2) Parole tra un'ancora e la successiva
    bounds = [(-1, anchors[0][1] - SLACK)] + anchors + [(len(schema), anchors[-1][1] + SLACK)]
    for (j0, i0), (j1, i1) in zip(bounds, bounds[1:]):
        for j in range(j0 + 1, j1):
            k = sch_keys[j]
            if not k:
                continue
            expected = i0 + (i1 - i0) * (j - j0) / max(1, j1 - j0)   # posizione attesa, in proporzione
            slack = SLACK if len(k) >= 4 else SLACK_SHORT
            options = [i for i in positions.get(k, ()) if i0 - slack <= i <= i1 + slack and not kept[i]]
            if options:
                best = min(options, key=lambda i: abs(i - expected))
                kept[best] = True
                matches.append((j, best))
                found += 1
    return Alignment(kept, found, anchors[0][1], anchors[-1][1], sorted(matches))


def chunk_spans(
    source: list[str], start: int, end: int, min_words: int = 200, max_words: int = 320, merge_short_tail: bool = True
) -> list[tuple[int, int]]:
    """
    Intervalli [inizio, fine) del tratto coperto dallo schema, tagliati a fine frase.
    Una coda di meno di 40 parole si unisce all'ultimo pezzo (o si scarta, se `merge_short_tail` è False).
    """
    spans: list[tuple[int, int]] = []
    first = start
    for i in range(start, end + 1):
        length = i - first + 1
        ends_sentence = source[i][-1:] in ".!?"
        if (length >= min_words and ends_sentence) or length >= max_words:
            spans.append((first, i + 1))
            first = i + 1
    if end + 1 - first >= 40:
        spans.append((first, end + 1))
    elif merge_short_tail and first <= end:
        if spans:
            spans[-1] = (spans[-1][0], end + 1)  # coda corta: si unisce all'ultimo pezzo
        else:
            spans.append((first, end + 1))       # testo corto: un solo pezzo
    return spans


def split_into_chunks(
    source: list[str], kept: list[bool], start: int, end: int, min_words: int = 200, max_words: int = 320
) -> list[tuple[list[str], list[bool]]]:
    """Come `chunk_spans`, ma restituisce parole e segni "tenuta" di ogni pezzo."""
    return [(source[a:b], kept[a:b]) for a, b in chunk_spans(source, start, end, min_words, max_words, merge_short_tail=False)]
