"""
MISURE DELLO STILE
------------------
Numeri descrittivi ricavati dagli schemi veri dello studente: quante righe o
nodi scrive ogni 100 parole di testo, quante parole per riga, quanto copia dal
testo, quante domande, quanti rientri...

Servono a due cose:
- dire all'LLM QUANTO scrivere (l'esperimento del 12/11 ha mostrato che dagli
  esempi l'LLM copia soprattutto la quantità, e che esempi di altre materie
  possono dare l'indicazione sbagliata: meglio dirgliela esplicitamente);
- mostrare allo studente, in parole semplici, com'è il suo stile.

Nessun valore è fissato a mano: tutto è misurato sugli esempi.
"""
from __future__ import annotations

import re
from collections import Counter

from ..schemas.style_dna import LayoutStats, StyleExample, StyleStats
from ..text.words import key, tokenize

# Un "simbolo" è un segno che non è né lettera né cifra né punteggiatura comune (+, =, →, //, ≠, ...)
_SYMBOL = re.compile(r"(?<!\S)[^\w\s.,;:!?'’\"«»()\[\]\-–—…]+(?!\S)")


def depth_of(element_id: str, parents: dict[str, str | None]) -> int:
    depth, current, seen = 0, parents.get(element_id), set()
    while current is not None and current not in seen:
        seen.add(current)
        depth += 1
        current = parents.get(current)
    return depth


def _words(text: str) -> list[str]:
    return [t for t in tokenize(text.replace("\t", " ")) if key(t)]


def _round(value: float | None, digits: int = 3) -> float | None:
    return None if value is None else round(value, digits)


def _layout(examples: list[StyleExample]) -> LayoutStats | None:
    """Per ogni regola della disposizione, il valore più frequente nei suoi schemi (letti dalle immagini)."""
    layouts = [e.layout for e in examples if e.layout]
    if not layouts:
        return None

    def most_common(field: str):
        values = [getattr(l, field) for l in layouts if getattr(l, field) is not None]
        return Counter(values).most_common(1)[0][0] if values else None

    return LayoutStats(
        arrangement=most_common("arrangement"), colorRule=most_common("colorRule"),
        rootFramed=most_common("rootFramed"), shape=most_common("shape"), observed=len(layouts),
    )


def measure(examples: list[StyleExample]) -> StyleStats:
    elements = [el for ex in examples for el in ex.elements if el.kind != "image"]
    if not elements:
        return StyleStats(examples=len(examples), layout=_layout(examples))

    word_counts = [len(_words(el.text)) for el in elements]
    indents: list[int] = []
    for ex in examples:
        # Solo il rientro vero delle pagine e degli elenchi: in una mappa un ramo non è un rientro
        indents.extend(el.indent for el in ex.elements if el.indent is not None)

    # Misure che hanno bisogno del testo originale
    with_text = [ex for ex in examples if ex.text.strip()]
    per_100 = copied = None
    if with_text:
        source_words = sum(len(_words(ex.text)) for ex in with_text)
        schema_elements = sum(len(ex.elements) for ex in with_text)
        per_100 = 100 * schema_elements / source_words if source_words else None
        found = total = 0
        for ex in with_text:
            source_keys = {key(w) for w in _words(ex.text)}
            for el in ex.elements:
                for w in _words(el.text):
                    total += 1
                    found += key(w) in source_keys
        copied = found / total if total else None

    symbols = Counter(m for el in elements for m in _SYMBOL.findall(el.text.replace("\t", " ")))
    links = sum(len(ex.links) for ex in examples)
    n = len(elements)
    return StyleStats(
        examples=len(examples),
        elementsPer100Words=_round(per_100, 2),
        wordsPerElement=_round(sum(word_counts) / n, 2),
        copiedShare=_round(copied),
        questionShare=_round(sum(el.kind == "question" for el in elements) / n),
        indentedShare=_round(sum(i > 0 for i in indents) / len(indents)) if indents else None,
        multiGroupShare=_round(sum("\t" in el.text for el in elements) / n),
        maxIndent=max(indents) if indents else None,
        linksPerElement=_round(links / n),
        symbols=dict(symbols.most_common(10)),
        layout=_layout(examples),
    )


def describe_for_prompt(stats: StyleStats | None) -> str:
    """Le misure in frasi semplici, da dare all'LLM."""
    if stats is None or not stats.examples:
        return ""
    parts = [f"Misure ricavate da {stats.examples} schemi veri dello studente:"]
    if stats.elementsPer100Words is not None:
        parts.append(f"- scrive circa {stats.elementsPer100Words:g} righe o nodi ogni 100 parole di testo originale;")
    if stats.wordsPerElement is not None:
        parts.append(f"- in media {stats.wordsPerElement:g} parole per riga o nodo;")
    if stats.copiedShare is not None:
        parts.append(f"- il {round(stats.copiedShare * 100)}% delle parole del suo schema è copiato identico dal testo;")
    if stats.questionShare:
        parts.append(f"- il {round(stats.questionShare * 100, 1):g}% delle righe è una domanda tra parentesi;")
    if stats.indentedShare is not None:
        parts.append(f"- il {round(stats.indentedShare * 100)}% delle righe è rientrato (rientro massimo {stats.maxIndent});")
    if stats.multiGroupShare:
        parts.append(f"- il {round(stats.multiGroupShare * 100)}% delle righe contiene più gruppi di parole separati da TAB;")
    if stats.linksPerElement:
        parts.append(f"- in media {stats.linksPerElement:g} frecce trasversali per nodo;")
    if stats.layout and stats.layout.arrangement:
        parts.append(f"- disposizione dei suoi schemi: {stats.layout.arrangement}"
                     + (f", colori: {stats.layout.colorRule}" if stats.layout.colorRule else "") + ";")
    if stats.symbols:
        parts.append("- simboli che usa: " + ", ".join(f"{s} ({n} volte)" for s, n in stats.symbols.items()) + ".")
    return "\n".join(parts)
