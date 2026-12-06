"""
CORREZIONE ORTOGRAFICA (gratuita, in locale, senza AI)
------------------------------------------------------
Usa `pyspellchecker` con il suo dizionario italiano (parole e loro frequenze):
per una parola che non è nel dizionario sceglie la parola più frequente a una o due
lettere di distanza ("francse" -> "francese", "perchè" -> "perché").

Regole per non fare danni:
- si correggono solo parole che il dizionario non conosce;
- se non c'è una correzione sicura, la parola resta com'è;
- non si toccano numeri, sigle in maiuscolo e parole con la maiuscola in mezzo alla frase
  (di solito nomi propri: "Napoleone", "Semper");
- la maiuscola iniziale e l'apostrofo ("l'imperatore") vengono mantenuti;
- tutto il resto del testo (spazi, a capo, punteggiatura) resta identico.
"""
from __future__ import annotations

import re
from functools import lru_cache

from spellchecker import SpellChecker

# Parola con eventuale articolo apostrofato davanti ("dell'", "l'")
_WORD = re.compile(r"(?P<prefix>(?:[A-Za-zÀ-ÿ]+['’])?)(?P<word>[A-Za-zÀ-ÿ]+)")
_SENTENCE_END = re.compile(r"[.!?:\n]\s*$")


@lru_cache(maxsize=1)
def _checker() -> SpellChecker:
    return SpellChecker(language="it")


def _fix(word: str, sentence_start: bool) -> str:
    if len(word) < 3 or len(word) > 30 or word.isupper():
        return word                                   # parole cortissime, lunghissime e sigle
    if word[0].isupper() and not sentence_start:
        return word                                   # probabile nome proprio
    lower = word.lower()
    checker = _checker()
    if lower in checker:
        return word
    candidate = checker.correction(lower)
    if not candidate or candidate == lower:
        return word
    return candidate[0].upper() + candidate[1:] if word[0].isupper() else candidate


def correct_text(text: str) -> tuple[str, list[tuple[str, str]]]:
    """Testo corretto e l'elenco delle parole cambiate (prima, dopo)."""
    out: list[str] = []
    changes: list[tuple[str, str]] = []
    last = 0
    seen_non_space = False
    for m in _WORD.finditer(text):
        tail = text[max(0, m.start() - 16) : m.start()]
        sentence_start = not seen_non_space or bool(_SENTENCE_END.search(tail))
        seen_non_space = True
        word = m.group("word")
        fixed = _fix(word, sentence_start)
        out.append(text[last : m.start("word")])
        out.append(fixed)
        last = m.end("word")
        if fixed != word:
            changes.append((m.group(0), m.group("prefix") + fixed))
    out.append(text[last:])
    return "".join(out), changes
