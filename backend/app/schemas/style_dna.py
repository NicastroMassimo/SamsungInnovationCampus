"""
PROFILO DI STILE E RICHIESTE DELLE API
--------------------------------------
Specchio di `frontend/src/domain/style-dna.ts` e `frontend/src/api/backend-client.ts`.
Ogni modifica va fatta in entrambi i posti.

Il profilo lo conserva il frontend (IndexedDB) e viaggia con ogni richiesta:
il backend non salva nessun dato degli studenti (può girare su un server che a
ogni riavvio cancella il disco, es. il piano gratuito di Render).
Lo stile di uno studente è fatto di tre cose, e tutte e tre entrano in OGNI generazione:
1. `schemaType`: il tipo di schema scelto (catalogo);
2. `styleNotes` + `stats`: com'è il suo stile, a parole e in numeri misurati sui suoi schemi;
3. gli ESEMPI: le sue correzioni (`examples`) e i suoi schemi già fatti (`uploadedExamples`).
"""
from __future__ import annotations

from datetime import datetime, timezone
from typing import Literal, Optional

from pydantic import BaseModel, Field

from .study_schema import Arrangement, SchemaElement, SchemaLink, SchemaMode, StudySchema

ColorRule = Literal["per_branch", "mixed", "none"]


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


class ExampleLayout(BaseModel):
    """Com'è disposto uno schema dello studente (letto dall'immagine): regole, non coordinate."""

    arrangement: Optional[Arrangement] = None
    colorRule: Optional[ColorRule] = None         # un colore per ramo, colori vari, nessun colore
    rootFramed: Optional[bool] = None             # il titolo centrale ha un riquadro?
    shape: Optional[Literal["rect", "pill", "none"]] = None   # forma più usata per gli altri elementi


class StyleExample(BaseModel):
    """Un esempio dello stile: testo originale (se c'è) -> schema che lo studente ne ha ricavato."""

    text: str = ""                                    # vuoto se lo schema non ha un testo collegato
    elements: list[SchemaElement]
    links: list[SchemaLink] = Field(default_factory=list)
    schemaType: Optional[str] = None
    layout: Optional[ExampleLayout] = None
    savedAt: str = Field(default_factory=_now)
    pairId: Optional[str] = None                      # coppia appunti + schema da cui viene (solo per il frontend)


class StyleStats(BaseModel):
    """Misure descrittive ricavate dagli schemi dello studente. Nessun valore è imposto a mano."""

    examples: int = 0
    elementsPer100Words: Optional[float] = None       # quante righe/nodi ogni 100 parole di testo
    wordsPerElement: Optional[float] = None
    copiedShare: Optional[float] = None               # quota di parole dello schema presenti nel testo
    questionShare: Optional[float] = None             # quota di elementi che sono domande
    indentedShare: Optional[float] = None             # quota di elementi con rientro
    multiGroupShare: Optional[float] = None           # quota di righe con più gruppi di parole
    maxIndent: Optional[int] = None
    linksPerElement: Optional[float] = None
    symbols: dict[str, int] = Field(default_factory=dict)
    layout: Optional["LayoutStats"] = None


class LayoutStats(ExampleLayout):
    """La disposizione più frequente nei suoi schemi, e su quanti schemi è stata osservata."""

    observed: int = 0


StyleStats.model_rebuild()


class CorrectionEntry(BaseModel):
    """Riepilogo di un salvataggio con correzioni (serve anche a misurare le prove con lo studente)."""

    schemaId: str
    savedAt: str = Field(default_factory=_now)
    added: int = 0
    removed: int = 0
    changed: int = 0
    moved: int = 0


class StyleProfile(BaseModel):
    id: str
    name: str = "Il mio stile"
    schemaType: str = "bullet_list"
    description: str = ""                             # descrizione dello stile, rivolta allo studente
    styleNotes: list[str] = Field(default_factory=list)   # indicazioni operative per l'LLM
    stats: Optional[StyleStats] = None
    examples: list[StyleExample] = Field(default_factory=list)   # dalle correzioni, la più recente prima
    uploadedExamples: list[StyleExample] = Field(default_factory=list)   # dai suoi schemi già fatti (caricati)
    corrections: list[CorrectionEntry] = Field(default_factory=list)
    analyzedSignature: Optional[str] = None           # impronta delle coppie al momento dell'ultima analisi
    analyzedExamplesCount: Optional[int] = None
    updatedAt: str = Field(default_factory=_now)


# ---------------------------------------------------------------------------
# Richieste delle API
# ---------------------------------------------------------------------------

class GenerateSchemaRequest(BaseModel):
    title: str
    paragraphs: list[str]
    userKeywords: Optional[list[list[str]]] = None    # parole evidenziate dallo studente, una lista per paragrafo
    sourceDocumentId: Optional[str] = None
    styleProfile: StyleProfile
    schemaType: Optional[str] = None                  # se assente si usa quello del profilo
    mode: SchemaMode = "draft"


class AnalyzeStyleRequest(BaseModel):
    styleProfile: StyleProfile


TypeMatch = Literal["same", "similar", "different"]


class TypeProposal(BaseModel):
    schemaType: str
    reason: str = ""
    match: Optional[TypeMatch] = None                 # quanto somiglia ai suoi schemi, secondo l'analisi


class AnalyzeStyleResponse(BaseModel):
    stats: StyleStats
    description: str
    styleNotes: list[str]
    ranking: list[TypeProposal]                       # tutti i tipi del catalogo, dal più vicino


class PreviewRequest(BaseModel):
    styleProfile: StyleProfile
    schemaType: str
    styleNotes: Optional[list[str]] = None            # se presenti sostituiscono quelle del profilo
    sampleText: Optional[str] = None                  # brano su cui fare l'anteprima; se assente, uno dei suoi esempi


class PreviewResponse(BaseModel):
    schema_: StudySchema = Field(alias="schema")
    studentExample: Optional[StyleExample] = None     # lo schema vero dello studente sullo stesso brano

    model_config = {"populate_by_name": True}


class DescribeStyleRequest(BaseModel):
    description: str
    styleProfile: StyleProfile


class CorrectTextRequest(BaseModel):
    text: str


class WordChange(BaseModel):
    before: str
    after: str


class CorrectTextResponse(BaseModel):
    text: str
    changes: list[WordChange]


class ExtractTextResponse(BaseModel):
    title: str = ""
    text: str
    paragraphs: list[str]
    pages: int


class SuggestSectionsRequest(BaseModel):
    paragraphs: list[str]
    headings: Optional[list[bool]] = None          # quali paragrafi sono titoli (dal PDF)


class Section(BaseModel):
    title: str
    start: int                                     # primo paragrafo (compreso)
    end: int                                       # ultimo paragrafo (compreso)
    words: int
    skip: bool = False                             # indice, bibliografia...: proposta di non generarla


class SuggestSectionsResponse(BaseModel):
    sections: list[Section]


class DescribeStyleResponse(BaseModel):
    schemaType: str
    styleNotes: list[str]
    alternatives: list[str]


class LearnFromCorrectionRequest(BaseModel):
    styleProfile: StyleProfile
    schema_: StudySchema = Field(alias="schema")
    correction: CorrectionEntry

    model_config = {"populate_by_name": True}

