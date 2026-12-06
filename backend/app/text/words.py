"""
PAROLE: normalizzazione e confronto
-----------------------------------
Tutto il backend ragiona su una cosa sola: quali parole del testo originale
finiscono nello schema. Qui stanno le funzioni base per confrontare parole.
"""
from __future__ import annotations

import re

_NON_WORD = re.compile(r"[^a-zà-ÿ0-9]+")
# Un token è: una parola (con eventuale apostrofo finale: "l'", "dell'") oppure un segno di punteggiatura
_TOKEN = re.compile(r"[^\W_]+['’]?|[^\w\s]")


def norm(word: str) -> str:
    """"L'estetica," -> "estetica". Minuscolo, senza punteggiatura, senza articolo con apostrofo."""
    w = word.lower().replace("’", "'")
    if "'" in w:
        w = w.split("'")[-1] or w.split("'")[0]
    return _NON_WORD.sub("", w)


def key(word: str) -> str:
    """Chiave di confronto: le prime 5 lettere, così "romantico" e "romantica" coincidono."""
    n = norm(word)
    return n[:5] if len(n) >= 5 else n


def tokenize(text: str) -> list[str]:
    """"L'arte, per Hegel" -> ["L'", "arte", ",", "per", "Hegel"]."""
    return _TOKEN.findall(text)


def is_punctuation(token: str) -> bool:
    return norm(token) == ""


def mark_kept(tokens: list[str], selected: list[str]) -> list[bool]:
    """
    Dato l'elenco di parole o gruppi di parole scelti (dall'LLM o dallo studente),
    restituisce per ogni token del testo se è tenuto.
    Le parole vengono cercate in ordine; se una non si trova più avanti, si cerca dall'inizio.
    Le parole che nel testo non esistono vengono ignorate: lo schema resta una selezione del testo.
    """
    keys = [key(t) for t in tokens]
    kept = [False] * len(tokens)
    cursor = 0
    for item in selected:
        for piece in tokenize(str(item)):
            k = key(piece)
            if not k:
                continue
            found = next((i for i in range(cursor, len(keys)) if keys[i] == k and not kept[i]), None)
            if found is None:
                found = next((i for i in range(len(keys)) if keys[i] == k and not kept[i]), None)
            if found is not None:
                kept[found] = True
                cursor = max(cursor, found + 1)
    return kept


def kept_groups(tokens: list[str], kept: list[bool]) -> list[str]:
    """Unisce le parole tenute consecutive: ["notazione musicale", "nasce", ...]."""
    groups: list[str] = []
    current: list[str] = []
    for token, is_kept in zip(tokens, kept):
        if is_kept and not is_punctuation(token):
            current.append(token)
        elif current and not (is_kept and is_punctuation(token)):
            groups.append(join_tokens(current))
            current = []
    if current:
        groups.append(join_tokens(current))
    return groups


def join_tokens(tokens: list[str]) -> str:
    """Ricompone il testo: niente spazio dopo l'apostrofo né prima della punteggiatura."""
    text = ""
    for token in tokens:
        if not text or text[-1] in "'’" or (is_punctuation(token) and token not in "(«“\""):
            text += token
        else:
            text += " " + token
    return text
