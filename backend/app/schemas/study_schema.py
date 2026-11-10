"""
CONTRATTO DATI CONDIVISO: StudySchema (`backend/app/schemas/study_schema.py`)
-----------------------------------------------------------------------------
Specchio Python / Pydantic v2 del contratto TypeScript + Zod definito in
`frontend/src/domain/study-schema.ts`.

Qualsiasi JSON prodotto da questo modulo può essere:
1. restituito direttamente da `POST /api/generate-schema` al frontend React;
2. importato manualmente nel frontend tramite il pulsante "⬆ Importa JSON".

Supporta contemporaneamente:
- Vista Caviardage (`caviardageTokens`): svuotamento morfosintattico del testo originale;
- Vista Griglia a 3 colonne Stile Maria (`mariaRow`): Ancora | Concetto | Target/Domanda-Trigger;
- Vista Mappa a Nodi (`graphRepresentation`): nodi ed archi per React Flow;
- 3 livelli di granularità (`keyword` | `phrase` | `full`) per ogni concetto.
"""
from __future__ import annotations

from typing import Literal, Optional
from ._compat import BaseModel, Field

Granularity = Literal["keyword", "phrase", "full"]
ViewType = Literal["maria_grid", "caviardage", "concept_graph"]
LogicalOperator = Literal["→", "=", "≠", "+", "//"]


# ---------------------------------------------------------------------------
# Testo a 3 granularità
# ---------------------------------------------------------------------------


class TextVariants(BaseModel):
    """Le 3 varianti di densità testuale di uno stesso concetto (zoom offline)."""

    keyword: str = Field(default="", description="Parola chiave telegrafica (1-4 parole)")
    phrase: str = Field(default="", description="Sintagma concettuale intermedio")
    full: str = Field(default="", description="Frase discorsiva completa")


class ConceptCell(BaseModel):
    """Cella concettuale con le 3 varianti e il livello attualmente attivo."""

    activeLevel: Granularity = Field(default="keyword")
    variants: TextVariants


# ---------------------------------------------------------------------------
# 1. Vista Caviardage (Svuotamento Sintattico e Spaziale di Maria)
# ---------------------------------------------------------------------------


class CaviardageToken(BaseModel):
    """
    Singolo token del paragrafo originale per la vista Caviardage.
    In `Vuoto 1.pdf` e `Schemi Ariosto .pdf`, Maria tiene (`kept=True`) solo i
    concetti portanti (~25-40% dei token) e cancella (`kept=False`) articoli,
    preposizioni, verbi di supporto e parti discorsive.
    """

    id: str
    text: str
    kept: bool = Field(description="True = parola tenuta nello schema; False = parola barrata/svuotata")
    pos: Optional[str] = Field(
        default=None,
        description="Universal Dependencies POS tag (PROPN, NOUN, ADJ, VERB, ADV, DET, ADP, AUX, PUNCT...)",
    )
    role: Optional[str] = Field(
        default=None,
        description="Ruolo spaziale nello schema di Maria: 'anchor' (sx) | 'concept' (centro) | 'target' (dx)",
    )
    symbolReplacement: Optional[str] = Field(
        default=None,
        description="Simbolo abbreviato usato da Maria al posto della parola (es. 'più' -> '+', 'non' -> 'no', 'per' -> 'x')",
    )
    isHiddenAnswer: Optional[bool] = Field(
        default=None,
        description="True se il token fa parte della risposta nascosta dietro una domanda-trigger come (da cosa?) o (a cosa?)",
    )


# ---------------------------------------------------------------------------
# 2. Vista Griglia "Stile Maria" (3 Colonne + Sotto-righe a gradini)
# ---------------------------------------------------------------------------


class RightTarget(BaseModel):
    """Colonna destra: complemento/conseguenza oppure domanda-trigger tra parentesi."""

    isTriggerQuestion: bool = Field(default=False)
    questionText: str = Field(default="", description="Domanda-trigger tra parentesi, es. '(da cosa?)', '(a cosa?)'")
    answerVariants: TextVariants
    activeLevel: Granularity = Field(default="keyword")
    isRevealed: bool = Field(default=False)


class MariaSubRow(BaseModel):
    """Sotto-riga a gradini (staircase) che prosegue il ragionamento sotto la riga principale."""

    leftAnchor: Optional[str] = Field(default=None)
    centerConcept: ConceptCell
    logicalOperator: str = Field(default="→")
    rightTarget: RightTarget


class MariaRow(BaseModel):
    """Riga principale a 3 colonne dello schema di Maria."""

    leftAnchor: str = Field(default="", description="Ancora a sinistra: Autore, Data, Opera o Tema portante")
    centerConcept: ConceptCell
    logicalOperator: str = Field(default="→", description="Operatore logico/simbolico: →, =, ≠, +, //")
    rightTarget: RightTarget
    subRows: list[MariaSubRow] = Field(default_factory=list)


# ---------------------------------------------------------------------------
# 3. Vista Mappa a Nodi (`@xyflow/react`)
# ---------------------------------------------------------------------------


class NodePosition(BaseModel):
    x: float = Field(default=0.0)
    y: float = Field(default=0.0)


class GraphNode(BaseModel):
    id: str
    kind: str = Field(default="concept", description="'anchor' | 'concept' | 'question'")
    activeLevel: Granularity = Field(default="keyword")
    variants: TextVariants
    questionText: Optional[str] = Field(default=None)
    isRevealed: Optional[bool] = Field(default=False)
    position: NodePosition


class GraphEdge(BaseModel):
    id: str
    source: str
    target: str
    label: Optional[str] = Field(default=None)


class GraphRepresentation(BaseModel):
    nodes: list[GraphNode] = Field(default_factory=list)
    edges: list[GraphEdge] = Field(default_factory=list)


# ---------------------------------------------------------------------------
# Blocco e Schema di Studio Completo
# ---------------------------------------------------------------------------


class StudyBlock(BaseModel):
    """Un blocco corrisponde a un paragrafo del testo originale con le sue 3 viste."""

    id: str
    order: int
    sourceParagraph: str
    caviardageTokens: list[CaviardageToken] = Field(default_factory=list)
    mariaRow: MariaRow
    graphRepresentation: GraphRepresentation


class StudySchema(BaseModel):
    """Contratto principale dello schema di studio."""

    id: str
    title: str
    createdAt: str
    updatedAt: str
    sourceDocumentId: Optional[str] = Field(default=None)
    styleProfileId: Optional[str] = Field(default="style_maria_v1")
    activeView: ViewType = Field(default="caviardage")
    defaultGranularity: Granularity = Field(default="keyword")
    blocks: list[StudyBlock] = Field(default_factory=list)
