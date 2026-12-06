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
- `look`:     colore, dimensione del testo e del riquadro, forma, grassetto, corsivo, sottolineato.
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
# Come disporre gli elementi sulla tela (vedi frontend/src/services/layout.ts):
# bilanciata a due lati, raggiera, albero dall'alto, verso destra, linea del tempo, ciclo, libera
Arrangement = Literal["balanced", "radial", "tree", "right", "timeline", "cycle", "free"]


class Position(BaseModel):
    x: float
    y: float


class Cell(BaseModel):
    row: int
    col: int


class Look(BaseModel):
    color: Optional[str] = None                                   # es. "#fde68a"
    size: Optional[Literal["s", "m", "l", "xl"]] = None           # dimensione del testo (a passi)
    font: Optional[str] = None                                    # carattere (id di frontend/src/domain/fonts.ts)
    fontSize: Optional[float] = None                              # dimensione del testo in px (vince su `size`)
    textColor: Optional[str] = None
    align: Optional[Literal["left", "center", "right"]] = None
    valign: Optional[Literal["top", "middle", "bottom"]] = None   # allineamento verticale nei riquadri sulla tela
    lineSpacing: Optional[float] = None                           # interlinea (es. 1, 1.5, 2)
    bold: Optional[bool] = None
    italic: Optional[bool] = None
    underline: Optional[bool] = None
    shape: Optional[Literal["rect", "pill", "circle", "none"]] = None
    width: Optional[float] = None                                 # dimensioni del riquadro sulla tela (px)
    height: Optional[float] = None


class TextMark(BaseModel):
    """
    Formato di un pezzo del testo, come in Word: caratteri da `start` (compreso) a `end`
    (escluso). Vince sul formato dell'intero elemento (`look`). Il testo resta testo semplice.
    """

    start: int
    end: int
    bold: Optional[bool] = None
    italic: Optional[bool] = None
    underline: Optional[bool] = None
    font: Optional[str] = None
    fontSize: Optional[float] = None
    textColor: Optional[str] = None
    lineSpacing: Optional[float] = None                           # interlinea sulla porzione selezionata (es. 1, 1.5, 2)


HandleSide = Literal["t", "r", "b", "l"]


class LinkLook(BaseModel):
    """Aspetto di una freccia o di un ramo sulla tela."""

    line: Optional[Literal["solid", "dashed", "dotted"]] = None
    width: Optional[float] = None                                 # spessore della linea (px)
    color: Optional[str] = None
    arrow: Optional[Literal["none", "end", "both"]] = None        # punta: nessuna, alla fine, a entrambi i capi
    curve: Optional[Literal["smooth", "straight"]] = None         # forma: curva o dritta
    sourceSide: Optional[HandleSide] = None                       # lato di partenza scelto dallo studente (t/r/b/l)
    targetSide: Optional[HandleSide] = None                       # lato di arrivo scelto dallo studente (t/r/b/l)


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
    marks: Optional[list[TextMark]] = None   # formato di singole lettere o parole dentro `text`
    branchLook: Optional[LinkLook] = None    # aspetto del ramo che arriva a questo elemento dal genitore


class SchemaLink(BaseModel):
    id: str
    source: str
    target: str
    label: Optional[str] = None
    look: Optional[LinkLook] = None


class SourceParagraph(BaseModel):
    """Un paragrafo del testo originale. `candidates` = parole suggerite (modalità assistenza)."""

    text: str
    candidates: list[str] = Field(default_factory=list)


class Collection(BaseModel):
    """Più schemi nati dallo stesso testo diviso in sezioni (es. i capitoli di un libro)."""

    id: str
    title: str                               # titolo del libro o del documento
    index: int                               # posizione della sezione (da 1)
    total: int                               # quante sezioni ha il testo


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
    background: Optional[str] = None         # colore di sfondo del foglio o della tela (anche in stampa)
    arrangement: Optional[Arrangement] = None   # disposizione sulla tela; se manca, quella del tipo
    collection: Optional[Collection] = None  # se lo schema è una sezione di un testo più lungo
    sources: list[SourceParagraph] = Field(default_factory=list)
    elements: list[SchemaElement] = Field(default_factory=list)
    links: list[SchemaLink] = Field(default_factory=list)
