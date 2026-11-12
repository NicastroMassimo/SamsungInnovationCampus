"""
CONTRATTO DATI: StudySchema (versione 2)
----------------------------------------
Specchio Pydantic di `frontend/src/domain/study-schema.ts` (Zod).
Ogni modifica va fatta in ENTRAMBI i file, poi `npm test` in `frontend/`.

Un solo modello per TUTTI i tipi di schema (pagina a rientri, elenco, mappa
mentale, mappa concettuale, linea del tempo, tabella, tela libera...).
L'idea: ogni schema è un insieme di ELEMENTI (parole, frasi, immagini) con, se
servono, alcune proprietà in più. Il tipo di schema decide quali proprietà usa
e come disegnarle; i dati restano gli stessi, quindi si può cambiare tipo senza
perdere nulla.

- `parentId`: l'elemento dipende da un altro (rientro, ramo). None = radice.
- `indent`:   rientro visivo, in "passi", per i tipi testuali (pagina, elenco).
- `links`:    frecce tra elementi qualsiasi, con etichetta facoltativa.
- `date`:     per linee del tempo.
- `cell`:     riga e colonna, per le tabelle.
- `position`: coordinate sulla tela, quando lo studente sposta un elemento.
- `look`:     colore, dimensione, forma, grassetto.
- `origin`:   il testo è copiato dal testo originale, riscritto, o scritto dallo studente.
- `sourceIndex`: da quale paragrafo del testo originale nasce l'elemento.

L'ordine degli elementi nella lista è l'ordine di lettura.
Dentro `text`, il carattere TAB separa gruppi di parole sulla stessa riga
("parola ⇥ altra parola"), come negli schemi a rientri liberi.
"""
from __future__ import annotations

from typing import Literal, Optional

from pydantic import BaseModel, Field

ElementKind = Literal["text", "question", "title", "image"]
ElementOrigin = Literal["copied", "rewritten", "student"]
SchemaMode = Literal["draft", "assist"]


class Position(BaseModel):
    x: float
    y: float


class Cell(BaseModel):
    row: int
    col: int


class Look(BaseModel):
    color: Optional[str] = None                                   # es. "#fde68a"
    size: Optional[Literal["s", "m", "l"]] = None
    bold: Optional[bool] = None
    shape: Optional[Literal["rect", "pill", "circle", "none"]] = None


class SchemaElement(BaseModel):
    id: str
    parentId: Optional[str] = None
    text: str = ""
    kind: ElementKind = "text"
    indent: Optional[int] = None
    imageData: Optional[str] = None          # immagine come data URL (solo kind="image")
    origin: Optional[ElementOrigin] = None
    sourceIndex: Optional[int] = None
    date: Optional[str] = None
    cell: Optional[Cell] = None
    position: Optional[Position] = None
    look: Optional[Look] = None


class SchemaLink(BaseModel):
    id: str
    source: str
    target: str
    label: Optional[str] = None


class SourceParagraph(BaseModel):
    """Un paragrafo del testo originale. `candidates` = parole suggerite (modalità assistenza)."""

    text: str
    candidates: list[str] = Field(default_factory=list)


class StudySchema(BaseModel):
    formatVersion: Literal[2] = 2
    id: str
    title: str
    createdAt: str
    updatedAt: str
    sourceDocumentId: Optional[str] = None
    styleProfileId: Optional[str] = None
    schemaType: str                          # id del catalogo (vedi catalog.py)
    mode: SchemaMode = "draft"
    sources: list[SourceParagraph] = Field(default_factory=list)
    elements: list[SchemaElement] = Field(default_factory=list)
    links: list[SchemaLink] = Field(default_factory=list)
