"""
ESEMPI DELLO STILE DELLO STUDENTE
---------------------------------
Lo stile non è descritto da regole scritte a mano: è mostrato all'LLM con esempi
reali "testo originale -> schema che lo studente ne ha ricavato".
Ogni esempio è un piccolo schema (`StyleExample`), nella stessa forma degli schemi dell'app.

Gli esempi arrivano da due fonti:
1. le CORREZIONI fatte nell'editor: lo schema corretto torna al backend e
   diventa uno o più esempi nel profilo (`styleProfile.examples`);
2. gli SCHEMI GIÀ FATTI dallo studente (coppie testo + schema), salvati in
   `backend/local_data/` (fuori da git, per la privacy). Due casi:
   - schema con testo selezionabile (es. fatto con Pages o Word): si leggono
     righe, rientri e gruppi, e si allinea al testo per sapere quale riga nasce
     da quale brano;
   - schema fatto di immagini (mappe esportate, foto, disegni): lo legge un
     modello visivo, che lo trascrive nella stessa forma.

Le correzioni hanno la precedenza: sono le più recenti e le ha approvate lo studente.
"""
from __future__ import annotations

import json
import statistics
from collections import defaultdict
from typing import Callable

from pydantic import ValidationError

from ..config import LOCAL_DATA_DIR
from ..schemas.study_schema import SchemaElement, SchemaLink, StudySchema
from ..schemas.style_dna import StyleExample, StyleProfile
from ..text.alignment import align, chunk_spans
from ..text.pdf_text import QUESTION, has_text_layer, page_images, schema_layout, source_words
from ..text.words import is_punctuation, key, tokenize

# Funzione che trascrive immagini di schemi: restituisce un esempio (senza testo) per immagine
Transcriber = Callable[[list[bytes]], list[StyleExample]]


# ---------------------------------------------------------------------------
# Costruzione di elementi da righe con rientro
# ---------------------------------------------------------------------------

def elements_from_lines(lines: list[tuple[str, int, str]]) -> list[SchemaElement]:
    """
    (testo, rientro, tipo) -> elementi. Il genitore di una riga è la riga precedente
    più vicina con rientro minore: così il rientro diventa anche una gerarchia.
    """
    elements: list[SchemaElement] = []
    stack: list[tuple[int, str]] = []                 # (rientro, id) delle righe "aperte"
    base = min((indent for _, indent, _ in lines), default=0)
    for n, (text, indent, kind) in enumerate(lines, start=1):
        indent -= base
        while stack and stack[-1][0] >= indent:
            stack.pop()
        element = SchemaElement(
            id=f"e{n}", parentId=stack[-1][1] if stack else None, text=text, kind=kind, indent=indent
        )
        elements.append(element)
        stack.append((indent, element.id))
    return elements


def _line_kind(text: str) -> str:
    """Una riga fatta solo di una domanda tra parentesi è una domanda."""
    return "question" if QUESTION.fullmatch(text.replace("\t", " ").strip()) else "text"


# ---------------------------------------------------------------------------
# 1. Esempi dalle correzioni
# ---------------------------------------------------------------------------

def examples_from_schema(schema: StudySchema, max_words: int = 320) -> list[StyleExample]:
    """
    Uno schema corretto -> esempi. I paragrafi consecutivi vengono uniti fino a circa
    `max_words` parole; ogni esempio contiene gli elementi nati da quei paragrafi.
    """
    if not schema.sources:
        return [StyleExample(elements=schema.elements, links=schema.links, schemaType=schema.schemaType)] if schema.elements else []

    groups: list[list[int]] = [[]]
    words = 0
    for i, source in enumerate(schema.sources):
        n = len(source.text.split())
        if groups[-1] and words + n > max_words:
            groups.append([])
            words = 0
        groups[-1].append(i)
        words += n

    group_of = {i: g for g, members in enumerate(groups) for i in members}
    by_group: dict[int, list[SchemaElement]] = defaultdict(list)
    last = 0
    for element in schema.elements:          # elementi senza paragrafo: stanno con il precedente
        if element.sourceIndex is not None and element.sourceIndex in group_of:
            last = group_of[element.sourceIndex]
        by_group[last].append(element)

    examples = []
    for g, members in enumerate(groups):
        elements = by_group.get(g, [])
        if not elements:
            continue
        ids = {e.id for e in elements}
        examples.append(
            StyleExample(
                text="\n\n".join(schema.sources[i].text for i in members),
                elements=[e.model_copy(update={"parentId": e.parentId if e.parentId in ids else None}) for e in elements],
                links=[link for link in schema.links if link.source in ids and link.target in ids],
                schemaType=schema.schemaType,
            )
        )
    return examples


# ---------------------------------------------------------------------------
# 2. Esempi dagli schemi già fatti
# ---------------------------------------------------------------------------

def _examples_from_text_layer(source: list[str], schema_pdf: str | bytes) -> tuple[list[StyleExample], dict]:
    lines = schema_layout(schema_pdf)
    # parole dello schema con la riga a cui appartengono (le domande non vengono allineate)
    schema_tokens: list[str] = []
    line_of: list[int] = []
    for n, line in enumerate(lines):
        for word in QUESTION.sub(" ", line.text).split():
            schema_tokens.append(word)
            line_of.append(n)
    alignment = align(source, schema_tokens)
    summary = {
        "paroleSchema": sum(1 for w in schema_tokens if not is_punctuation(w)),
        "paroleSchemaRitrovate": alignment.schema_words_found,
        "righeSchema": len(lines),
        "domandeTraParentesi": sum(len(QUESTION.findall(line.text)) for line in lines),
        "letturaSchema": "testo",
    }
    if not alignment.matches:
        return [], summary

    # Posizione nel testo di ogni riga: la mediana delle sue parole ritrovate (o quella della riga prima)
    positions: dict[int, list[int]] = defaultdict(list)
    for j, i in alignment.matches:
        positions[line_of[j]].append(i)
    line_pos, last = [], alignment.start
    for n in range(len(lines)):
        if positions[n]:
            last = int(statistics.median(positions[n]))
        line_pos.append(last)

    spans = chunk_spans(source, alignment.start, alignment.end)
    by_span: dict[int, list[int]] = defaultdict(list)
    for n, pos in enumerate(line_pos):
        span = next((s for s, (a, b) in enumerate(spans) if pos < b), len(spans) - 1)
        by_span[span].append(n)

    examples = []
    for s, (a, b) in enumerate(spans):
        members = by_span.get(s)
        if members:
            rows = [(lines[n].text, lines[n].indent, _line_kind(lines[n].text)) for n in members]
            examples.append(StyleExample(text=" ".join(source[a:b]), elements=elements_from_lines(rows)))
    return examples, summary


# Fino a questa lunghezza il testo caricato si considera un'unica unità (un capitolo, una lezione):
# chi fa una mappa per capitolo la fa su tutto il capitolo, non su un pezzo di 300 parole.
WHOLE_TEXT_MAX_WORDS = 4000


def _best_source_chunk(source: list[str], example: StyleExample) -> str:
    """Per uno schema trascritto da immagine: il pezzo di testo con più parole in comune."""
    words = {key(t) for el in example.elements for t in tokenize(el.text) if len(key(t)) >= 4}
    best, best_overlap = "", 0
    for a, b in chunk_spans(source, 0, len(source) - 1):
        overlap = len(words & {key(w) for w in source[a:b]})
        if overlap > best_overlap:
            best, best_overlap = " ".join(source[a:b]), overlap
    return best


def examples_from_files(
    source_pdf: str | bytes,
    schema_files: list[tuple[str, bytes]],
    transcribe: Transcriber,
) -> tuple[list[StyleExample], dict]:
    """
    Testo originale (PDF) + file dello schema (PDF con testo, PDF di immagini, foto).
    Restituisce gli esempi e un riepilogo leggibile.
    """
    source = source_words(source_pdf)
    if not source:
        raise ValueError("Il testo originale non contiene testo selezionabile (forse è una scansione).")

    examples: list[StyleExample] = []
    summary: dict = {"paroleTesto": len(source)}
    images: list[bytes] = []
    for name, data in schema_files:
        if name.lower().endswith(".pdf"):
            if has_text_layer(data):
                found, info = _examples_from_text_layer(source, data)
                examples += found
                summary.update(info)
            else:
                images += page_images(data)
        else:
            images.append(data)

    if images:
        transcribed = transcribe(images)
        whole = len(source) <= WHOLE_TEXT_MAX_WORDS
        for example in transcribed:
            example.text = " ".join(source) if whole else _best_source_chunk(source, example)
        examples += [e for e in transcribed if e.elements]
        summary["letturaSchema"] = "immagini" if "letturaSchema" not in summary else "testo e immagini"
        summary["immaginiLette"] = len(images)
    summary["esempi"] = len(examples)
    return examples, summary


# ---------------------------------------------------------------------------
# Archivio locale (fuori da git)
# ---------------------------------------------------------------------------

def _store_path(style_id: str):
    safe = "".join(c for c in style_id if c.isalnum() or c in "-_") or "default"
    return LOCAL_DATA_DIR / "examples" / f"{safe}.json"


def load_local_examples(style_id: str) -> list[StyleExample]:
    path = _store_path(style_id)
    if not path.exists():
        return []
    try:
        return [StyleExample.model_validate(item) for item in json.loads(path.read_text(encoding="utf-8"))]
    except (ValidationError, TypeError) as error:
        raise ValueError(
            f"L'archivio {path.name} ha un formato vecchio o rovinato: cancellalo e ricarica gli schemi."
        ) from error


def add_local_examples(style_id: str, examples: list[StyleExample]) -> int:
    """Aggiunge esempi all'archivio locale dello stile e restituisce quanti ce ne sono in tutto."""
    path = _store_path(style_id)
    path.parent.mkdir(parents=True, exist_ok=True)
    known = load_local_examples(style_id)
    seen = {(e.text, len(e.elements)) for e in known}
    known.extend(e for e in examples if (e.text, len(e.elements)) not in seen)
    path.write_text(json.dumps([e.model_dump(exclude_none=True) for e in known], ensure_ascii=False), encoding="utf-8")
    return len(known)


def clear_local_examples(style_id: str) -> None:
    _store_path(style_id).unlink(missing_ok=True)


# ---------------------------------------------------------------------------
# Scelta degli esempi da mostrare all'LLM
# ---------------------------------------------------------------------------

def all_examples(profile: StyleProfile) -> list[StyleExample]:
    return list(profile.examples) + load_local_examples(profile.id)


def choose_examples(profile: StyleProfile, max_examples: int, exclude_text: str | None = None) -> list[StyleExample]:
    """
    Prima le correzioni dello studente (le più recenti per prime), poi gli esempi
    dai suoi schemi, distribuiti lungo tutto l'archivio (coprono materie diverse).
    `exclude_text`: un brano da NON mostrare (es. quello usato per un'anteprima).
    """
    corrections = [e for e in profile.examples if e.text != exclude_text or not exclude_text][:max_examples]
    local = [e for e in load_local_examples(profile.id) if not exclude_text or e.text != exclude_text]
    remaining = max_examples - len(corrections)
    if remaining > 0 and local:
        step = max(1, len(local) // remaining)
        corrections.extend(local[::step][:remaining])
    return corrections
