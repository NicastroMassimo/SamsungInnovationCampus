"""
ESTRAZIONE DEL TESTO DAI PDF (PyMuPDF)
--------------------------------------
Tre letture diverse:
- il testo originale (appunti, libro): parole nell'ordine di lettura;
- lo schema dello studente con testo selezionabile: righe dall'alto in basso, con
  il RIENTRO di ogni riga e i GRUPPI di parole separati da spazi larghi;
- lo schema senza testo (mappe esportate come immagini, foto, disegni): pagine
  trasformate in immagini, da far leggere a un modello visivo (vedi llm_client).

PyMuPDF restituisce già le legature ("fi", "fl") come lettere normali.
"""
from __future__ import annotations

import re
from collections import Counter, defaultdict
from dataclasses import dataclass, field

import pymupdf

# Domande tra parentesi come "(come?)": sono appunti dello studente, non parole del testo
QUESTION = re.compile(r"\([^()]*\?\s*\)")


def _open(source: str | bytes) -> pymupdf.Document:
    """Accetta un percorso oppure i byte di un PDF caricato."""
    if isinstance(source, bytes):
        return pymupdf.open(stream=source, filetype="pdf")
    return pymupdf.open(source)


MAX_IMAGE_PDF_PAGES = 30


def source_words(source: str | bytes) -> list[str]:
    """Parole del testo originale (con la punteggiatura attaccata), nell'ordine di lettura."""
    words: list[str] = []
    with _open(source) as doc:
        for page in doc:
            words.extend(page.get_text().split())
    return words


def has_text_layer(source: str | bytes) -> bool:
    """True se il PDF contiene testo selezionabile (non solo immagini)."""
    with _open(source) as doc:
        return any(page.get_text().strip() for page in doc)


def page_images(source: str | bytes, dpi: int = 110) -> list[bytes]:
    """Tutte le pagine come immagini PNG, per i PDF fatti di sole immagini (con tetto di sicurezza)."""
    with _open(source) as doc:
        if len(doc) > MAX_IMAGE_PDF_PAGES:
            raise ValueError(f"Il PDF di sole immagini ha troppe pagine ({len(doc)}): il massimo è {MAX_IMAGE_PDF_PAGES}.")
        return [page.get_pixmap(dpi=dpi).tobytes("png") for page in doc]


# ---------------------------------------------------------------------------
# Schema con testo: righe, rientri, gruppi
# ---------------------------------------------------------------------------

@dataclass
class SchemaLine:
    groups: list[str]        # gruppi di parole sulla riga, da sinistra a destra
    x: float                 # posizione orizzontale della prima parola
    indent: int = 0          # rientro in "passi" (calcolato su tutto il documento)
    spans: list[tuple[float, float]] = field(default_factory=list)   # (inizio, fine) orizzontali di ogni gruppo
    tabs: list[int] = field(default_factory=list)                    # quanti TAB prima di ogni gruppo dopo il primo

    @property
    def text(self) -> str:
        """Gruppi separati da TAB: tanti TAB quanti "passi" della griglia separano i gruppi sulla pagina."""
        out = self.groups[0] if self.groups else ""
        for group, n in zip(self.groups[1:], self.tabs or [1] * (len(self.groups) - 1)):
            out += "\t" * n + group
        return out


def _indent_step(xs: list[float]) -> float:
    """
    Passo del rientro, ricavato dal documento: la distanza più frequente tra due
    posizioni di inizio riga vicine (negli schemi di un editor di testo è il passo del TAB).
    """
    positions = sorted({round(x) for x in xs})
    gaps = Counter(b - a for a, b in zip(positions, positions[1:]) if b - a >= 4)
    return float(gaps.most_common(1)[0][0]) if gaps else 1.0


def schema_layout(source: str | bytes) -> list[SchemaLine]:
    """
    Righe dello schema con rientro e gruppi.
    - Parole alla stessa altezza = stessa riga.
    - Uno spazio più largo dell'altezza delle lettere separa due gruppi sulla stessa riga.
    """
    lines: list[SchemaLine] = []
    for page in _open(source):
        rows: dict[int, list] = defaultdict(list)
        for word in page.get_text("words"):        # (x0, y0, x1, y1, testo, ...)
            rows[round(word[1] / 6)].append(word)
        for y in sorted(rows):
            words = sorted(rows[y], key=lambda w: w[0])
            groups: list[list] = [[]]
            for prev, word in zip([None, *words], words):
                height = word[3] - word[1]
                if prev is not None and word[0] - prev[2] > height:
                    groups.append([])
                groups[-1].append(word)
            lines.append(SchemaLine(
                groups=[" ".join(w[4] for w in g) for g in groups],
                x=words[0][0],
                spans=[(g[0][0], g[-1][2]) for g in groups],
            ))
    if lines:
        left = min(line.x for line in lines)
        step = _indent_step([line.x for line in lines])
        for line in lines:
            line.indent = round((line.x - left) / step)
            # Negli editor di testo i gruppi stanno su una griglia di "fermi" (come i TAB di Word):
            # contiamo quanti fermi separano la fine di un gruppo dall'inizio del successivo.
            line.tabs = [
                max(1, int((start - left) // step) - int((end - left) // step))
                for (_, end), (start, _) in zip(line.spans, line.spans[1:])
            ]
    return lines


def schema_lines(source: str | bytes) -> list[str]:
    """Righe dello schema come testo semplice (gruppi uniti da uno spazio)."""
    return [" ".join(line.groups) for line in schema_layout(source)]


def schema_words(source: str | bytes) -> tuple[list[str], list[str]]:
    """Restituisce (parole dello schema senza le domande, domande tra parentesi trovate)."""
    words: list[str] = []
    questions: list[str] = []
    for line in schema_lines(source):
        questions.extend(QUESTION.findall(line))
        words.extend(QUESTION.sub(" ", line).split())
    return words, questions
