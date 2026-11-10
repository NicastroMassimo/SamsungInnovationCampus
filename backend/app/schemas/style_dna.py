"""
PROFILO DI STILE (Style DNA) E ALLINEAMENTO CAVIARDAGE (`backend/app/schemas/style_dna.py`)
------------------------------------------------------------------------------------------
Specchio Python / Pydantic v2 di `frontend/src/domain/style-dna.ts`, esteso con i modelli
per l'apprendimento automatico dello stile a partire da `(Testo Originale + Schema Utente)`.
"""
from __future__ import annotations

from datetime import datetime, timezone
from typing import Literal, Optional
from ._compat import BaseModel, Field
from .study_schema import Granularity, MariaRow, StudySchema

GranularityPreference = Literal["telegraphic", "conceptual_phrases", "full_discourse"]


class FewShotExample(BaseModel):
    """Coppia (paragrafo originale -> riga/schema di Maria) usata come esempio Few-Shot."""

    sourceParagraph: str
    userRow: MariaRow
    savedAt: str


class DiffHistoryEntry(BaseModel):
    schemaId: str
    savedAt: str
    totalChanges: int
    granularityPreference: GranularityPreference


class StyleProfile(BaseModel):
    """
    DNA stilistico dello studente DSA.
    Compatibile al 100% con `StyleProfile` in `frontend/src/domain/style-dna.ts`.
    """

    id: str = Field(default="style_maria_v1")
    name: str = Field(default="Stile Maria (Caviardage + Griglia Spaziale)")
    description: str = Field(
        default="Svuotamento morfosintattico (caviardage), disposizione spaziale a gradini e domande-trigger tra parentesi."
    )
    rules: list[str] = Field(default_factory=list)
    preferredGranularity: GranularityPreference = Field(default="telegraphic")
    symbolUsage: dict[str, int] = Field(
        default_factory=lambda: {"→": 0, "=": 0, "≠": 0, "+": 0, "//": 0}
    )
    keptTokenRatio: float = Field(
        default=0.32,
        description="Frazione di parole mantenute nel caviardage (0..1). Nei 'Vuoto' di Maria è ~0.25-0.38.",
    )
    triggerQuestionRatio: float = Field(
        default=0.65,
        description="Frazione di blocchi che contengono almeno una domanda-trigger tra parentesi (0..1).",
    )
    fewShotExamples: list[FewShotExample] = Field(default_factory=list)
    diffHistory: list[DiffHistoryEntry] = Field(default_factory=list)
    updatedAt: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())


# ---------------------------------------------------------------------------
# Modelli per l'estrazione dello stile Caviardage da (Testo + Schema Utente)
# ---------------------------------------------------------------------------


class AlignedCaviardagePair(BaseModel):
    """
    Rappresenta l'allineamento automatico tra un paragrafo del testo originale
    (es. da `estetica.pdf` o `appuntiAriosto.pdf`) e il corrispondente blocco
    dello schema Caviardage fatto da Maria (es. da `Vuoto 1.pdf` o `Schemi Ariosto .pdf`).
    """

    pairId: str
    similarityScore: float = Field(description="Punteggio di allineamento lessicale/semantico (0..1)")
    sourceParagraph: str = Field(description="Paragrafo completo del testo originale")
    userSchemaRaw: str = Field(description="Testo grezzo dello schema dell'utente (con tabulazioni e domande-trigger)")
    keptWords: list[str] = Field(default_factory=list, description="Parole del paragrafo originale mantenute da Maria")
    deletedWords: list[str] = Field(default_factory=list, description="Parole del paragrafo originale barrate/eliminate da Maria")
    keptPosCounts: dict[str, int] = Field(default_factory=dict, description="Conteggio POS tag mantenuti (NOUN, PROPN, ADJ...)")
    deletedPosCounts: dict[str, int] = Field(default_factory=dict, description="Conteggio POS tag eliminati (DET, ADP, AUX, VERB...)")
    symbolReplacementsDetected: dict[str, str] = Field(
        default_factory=dict,
        description="Mappa parola_originale -> simbolo trovata nella coppia (es. {'più': '+', 'non': 'no', 'Cinquecento': \"'500\"})",
    )
    triggerQuestionsDetected: list[dict[str, str]] = Field(
        default_factory=list,
        description="Lista di domande-trigger trovate con il contesto e la risposta nascosta nel testo originale",
    )
    keptTokenRatio: float = Field(default=0.3)
    gulpeaseBefore: float = Field(default=50.0)
    gulpeaseAfter: float = Field(default=75.0)


class CaviardageStyleAnalysis(BaseModel):
    """Risultato completo dell'analisi di una coppia (Testo Originale + Schema Utente)."""

    corpusName: str
    totalParagraphsAnalyzed: int
    alignedPairsCount: int
    averageKeptTokenRatio: float
    posRetentionRates: dict[str, float] = Field(
        default_factory=dict,
        description="Probabilità empirica (0..1) che l'utente mantenga ciascuna categoria grammaticale UD",
    )
    learnedSymbolDictionary: dict[str, str] = Field(
        default_factory=dict,
        description="Dizionario appreso di sostituzioni parola -> simbolo (es. 'più' -> '+', 'non' -> 'no')",
    )
    triggerQuestionPatterns: list[dict[str, str]] = Field(
        default_factory=list,
        description="Pattern appresi per trasformare complementi in domande-trigger (es. participio + 'da ...' -> '(da cosa?)')",
    )
    alignedExamples: list[AlignedCaviardagePair] = Field(default_factory=list)
    updatedStyleProfile: StyleProfile


# ---------------------------------------------------------------------------
# Modelli per `POST /api/learn-from-diff` e `POST /api/generate-schema`
# ---------------------------------------------------------------------------


class TextEdit(BaseModel):
    blockId: str
    where: str
    before: str
    after: str


class OperatorChange(BaseModel):
    blockId: str
    before: str
    after: str


class SchemaDiff(BaseModel):
    tokensReactivated: list[str] = Field(default_factory=list)
    tokensRemoved: list[str] = Field(default_factory=list)
    textEdits: list[TextEdit] = Field(default_factory=list)
    triggerQuestionsAdded: int = 0
    triggerQuestionsRemoved: int = 0
    operatorChanges: list[OperatorChange] = Field(default_factory=list)
    granularityCounts: dict[str, int] = Field(default_factory=lambda: {"keyword": 0, "phrase": 0, "full": 0})
    granularityPreference: GranularityPreference = "telegraphic"
    rowsAdded: int = 0
    rowsRemoved: int = 0
    graphNodesAdded: int = 0
    graphNodesRemoved: int = 0
    graphEdgesAdded: int = 0
    graphEdgesRemoved: int = 0
    totalChanges: int = 0


class GenerateSchemaRequest(BaseModel):
    """Payload inviato da `frontend/src/api/backend-client.ts` a `POST /api/generate-schema`."""

    title: str
    paragraphs: list[str]
    userKeywords: Optional[list[list[str]]] = Field(default=None)
    sourceDocumentId: Optional[str] = Field(default=None)
    styleProfile: Optional[StyleProfile] = Field(default=None)
    preferredView: Optional[str] = Field(default="caviardage")


class LearnStyleFromFilesRequest(BaseModel):
    """Payload per insegnare al backend uno stile a partire da (Testo Originale + Schema Utente)."""

    corpusName: str = Field(default="Stile Caviardage Personalizzato")
    originalText: str = Field(description="Testo integrale degli appunti o del capitolo originale")
    userSchemaText: str = Field(description="Testo dello schema Caviardage/Spaziale creato dallo studente")
    existingProfile: Optional[StyleProfile] = Field(default=None)


class LearnFromDiffRequest(BaseModel):
    """Payload inviato da `frontend/src/api/backend-client.ts` a `POST /api/learn-from-diff`."""

    initialAiSchema: StudySchema
    currentSchema: StudySchema
    diff: SchemaDiff
    styleProfile: StyleProfile
