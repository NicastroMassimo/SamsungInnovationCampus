"""
ENDPOINT DEL BACKEND
--------------------
GET    /api/health                      stato del servizio
GET    /api/usage                       token e costi delle chiamate all'AI, per tipo di operazione
GET    /api/catalog                     tipi di schema disponibili
POST   /api/generate-schema             testo + profilo -> StudySchema (bozza completa o assistenza)
POST   /api/learn-from-files            testo + schema già fatto (PDF o immagini) -> esempi salvati in locale
GET    /api/styles/{id}                 quanti esempi locali ha uno stile, e le sue misure
DELETE /api/styles/{id}/examples        cancella gli esempi locali di uno stile
POST   /api/style/analyze               esempi -> descrizione, indicazioni, tipi ordinati dal più vicino
POST   /api/style/preview               anteprima di un tipo su un brano (con lo schema vero, se c'è)
POST   /api/style/from-description      descrizione a parole -> tipo + indicazioni
POST   /api/learn-from-correction       schema corretto -> profilo con nuovi esempi
POST   /api/correct-text                ortografia corretta in locale (pyspellchecker), senza AI e senza costi
POST   /api/suggest-sections            testo lungo -> sezioni di significato (uno schema per sezione)
"""
from __future__ import annotations

from fastapi import APIRouter, File, Form, HTTPException, UploadFile

from .. import usage
from ..ai import llm_client
from ..ai.llm_client import LLMError
from ..config import get_settings
from ..generation.schema_builder import apply_layout_style, build_schema, raw_to_elements
from ..schemas.catalog import BY_ID, CATALOG, get_type
from ..schemas.study_schema import StudySchema
from ..schemas.style_dna import (
    AnalyzeStyleRequest,
    CorrectTextRequest,
    CorrectTextResponse,
    WordChange,
    AnalyzeStyleResponse,
    DescribeStyleRequest,
    DescribeStyleResponse,
    GenerateSchemaRequest,
    LearnFromCorrectionRequest,
    PreviewRequest,
    PreviewResponse,
    Section,
    StyleExample,
    StyleProfile,
    SuggestSectionsRequest,
    SuggestSectionsResponse,
    TypeProposal,
)
from ..style import examples as ex
from ..style.stats import measure
from ..text import spelling

router = APIRouter(prefix="/api")

MAX_PROFILE_EXAMPLES = 20          # esempi dalle correzioni tenuti nel profilo
MAX_ANALYSIS_EXAMPLES = 8          # esempi mostrati all'LLM per descrivere lo stile


def _llm_error(error: LLMError) -> HTTPException:
    # 503: il frontend lo mostra allo studente così com'è
    return HTTPException(status_code=503, detail=str(error))


def _type_or_422(type_id: str | None):
    try:
        return get_type(type_id)
    except ValueError as error:
        raise HTTPException(status_code=422, detail=str(error)) from error


def _examples_or_422(style_id: str) -> list[StyleExample]:
    try:
        return ex.load_local_examples(style_id)
    except ValueError as error:
        raise HTTPException(status_code=422, detail=str(error)) from error


@router.get("/health")
def health() -> dict:
    settings = get_settings()
    return {"status": "ok", "model": settings.gemini_model, "llmKeyConfigured": bool(settings.gemini_api_key)}


@router.get("/usage")
def usage_summary() -> dict:
    """Quanto costa ogni tipo di operazione (vedi app/usage.py)."""
    return usage.summary(get_settings())


@router.get("/catalog")
def catalog() -> list[dict]:
    return [{"id": t.id, "name": t.name, "family": t.family, "editor": t.editor, "description": t.description} for t in CATALOG]


# ---------------------------------------------------------------------------
# Generazione
# ---------------------------------------------------------------------------

def _generate(request: GenerateSchemaRequest, exclude_text: str | None = None, operation: str | None = None) -> StudySchema:
    settings = get_settings()
    usage.start(operation or ("suggerimenti" if request.mode == "assist" else "genera_schema"))
    profile = request.styleProfile
    schema_type = _type_or_422(request.schemaType or profile.schemaType)
    paragraphs = [p.strip() for p in request.paragraphs if p.strip()]
    if not paragraphs:
        raise HTTPException(status_code=422, detail="Nessun testo da schematizzare.")
    keywords = list(request.userKeywords or [])[: len(paragraphs)]
    keywords += [[] for _ in range(len(paragraphs) - len(keywords))]

    _examples_or_422(profile.id)                     # formato dell'archivio valido?
    examples = ex.choose_examples(profile, settings.max_examples, exclude_text=exclude_text)
    stats = measure(ex.all_examples(profile))
    common = dict(
        title=request.title, paragraphs=paragraphs, schema_type=schema_type.id, style_profile_id=profile.id,
        source_document_id=request.sourceDocumentId, mode=request.mode,
    )
    try:
        if request.mode == "assist":
            words = llm_client.select_words(paragraphs, examples, keywords, stats, settings)
            candidates = [w + k for w, k in zip(words, keywords)]     # le parole dello studente restano
            return build_schema(elements=[], links=[], candidates=candidates, **common)
        raw_elements, raw_links = llm_client.generate_elements(
            paragraphs, schema_type, examples, profile.styleNotes, stats, keywords, settings
        )
    except LLMError as error:
        raise _llm_error(error) from error
    elements, links = raw_to_elements(raw_elements, raw_links, schema_type.editor, paragraphs, schema_type.id)
    schema = build_schema(elements=elements, links=links, **common)
    # Disposizione, colori e forme come nei suoi schemi (se li abbiamo letti dalle immagini)
    types_seen = {e.schemaType for e in ex.all_examples(profile) if e.schemaType}
    apply_layout_style(schema, stats.layout, schema_type.editor, types_seen)
    return schema


@router.post("/generate-schema", response_model=StudySchema, response_model_exclude_none=True)
def generate_schema(request: GenerateSchemaRequest) -> StudySchema:
    return _generate(request)


# ---------------------------------------------------------------------------
# Schemi già fatti dello studente
# ---------------------------------------------------------------------------

@router.post("/learn-from-files")
async def learn_from_files(
    styleProfileId: str = Form(...),
    originalPdf: UploadFile = File(..., description="PDF del testo originale"),
    schemaFiles: list[UploadFile] = File(..., description="Schema dello studente: PDF o immagini"),
) -> dict:
    """Legge testo e schema e salva gli esempi sul computer che esegue il backend (non su git)."""
    settings = get_settings()
    usage.start("lettura_immagini")              # solo gli schemi fatti di immagini chiamano l'AI
    files = [(f.filename or "schema", await f.read()) for f in schemaFiles]
    try:
        examples, summary = ex.examples_from_files(
            await originalPdf.read(), files, transcribe=lambda images: llm_client.transcribe_images(images, settings)
        )
    except LLMError as error:
        raise _llm_error(error) from error
    except ValueError as error:
        raise HTTPException(status_code=422, detail=str(error)) from error
    if not examples:
        raise HTTPException(status_code=422, detail="Non ho trovato parti dello schema collegate a questo testo.")
    _examples_or_422(styleProfileId)
    summary["esempiTotaliDelloStile"] = ex.add_local_examples(styleProfileId, examples)
    summary["misure"] = measure(ex.load_local_examples(styleProfileId)).model_dump()
    return summary


@router.get("/styles/{style_profile_id}")
def style_summary(style_profile_id: str) -> dict:
    examples = _examples_or_422(style_profile_id)
    return {"styleProfileId": style_profile_id, "localExamples": len(examples), "stats": measure(examples).model_dump()}


@router.delete("/styles/{style_profile_id}/examples")
def clear_style_examples(style_profile_id: str) -> dict:
    ex.clear_local_examples(style_profile_id)
    return {"styleProfileId": style_profile_id, "localExamples": 0}


# ---------------------------------------------------------------------------
# Scelta dello stile
# ---------------------------------------------------------------------------

@router.post("/style/analyze", response_model=AnalyzeStyleResponse)
def analyze_style(request: AnalyzeStyleRequest) -> AnalyzeStyleResponse:
    _examples_or_422(request.styleProfile.id)
    examples = ex.all_examples(request.styleProfile)
    if not examples:
        raise HTTPException(status_code=422, detail="Carica almeno un tuo schema già fatto, oppure descrivi a parole come lo vorresti.")
    stats = measure(examples)
    usage.start("analisi_stile")
    step = max(1, len(examples) // MAX_ANALYSIS_EXAMPLES)
    try:
        data = llm_client.analyze_style(examples[::step][:MAX_ANALYSIS_EXAMPLES], stats, get_settings())
    except LLMError as error:
        raise _llm_error(error) from error
    ranking, seen = [], set()
    for item in data.get("classifica", []):
        type_id = item.get("tipo")
        if type_id in BY_ID and type_id not in seen:
            seen.add(type_id)
            ranking.append(TypeProposal(schemaType=type_id, reason=str(item.get("motivo", ""))))
    ranking += [TypeProposal(schemaType=t.id) for t in CATALOG if t.id not in seen]     # nessun tipo resta fuori
    return AnalyzeStyleResponse(
        stats=stats, description=str(data.get("descrizione", "")), styleNotes=[str(n) for n in data.get("indicazioni", [])],
        ranking=ranking,
    )


@router.post("/style/preview", response_model=PreviewResponse, response_model_exclude_none=True, response_model_by_alias=True)
def style_preview(request: PreviewRequest) -> PreviewResponse:
    """
    Anteprima di un tipo su un brano breve. Se il brano è uno dei suoi esempi, quell'esempio
    NON viene mostrato all'LLM (sarebbe come dargli la soluzione) e torna indietro per il confronto.
    """
    student_example = None
    sample = (request.sampleText or "").strip()
    if not sample:
        with_text = [e for e in ex.all_examples(request.styleProfile) if e.text.strip()]
        if not with_text:
            raise HTTPException(status_code=422, detail="Serve un brano di prova: carica un tuo schema o incolla un testo.")
        student_example = with_text[len(with_text) // 2]
        sample = student_example.text
    profile = request.styleProfile.model_copy(update={"schemaType": request.schemaType})
    if request.styleNotes is not None:
        profile.styleNotes = request.styleNotes
    schema = _generate(
        GenerateSchemaRequest(title="Anteprima", paragraphs=[sample], styleProfile=profile, schemaType=request.schemaType),
        exclude_text=sample,
        operation="anteprima",
    )
    return PreviewResponse(schema=schema, studentExample=student_example)


@router.post("/style/from-description", response_model=DescribeStyleResponse)
def style_from_description(request: DescribeStyleRequest) -> DescribeStyleResponse:
    if not request.description.strip():
        raise HTTPException(status_code=422, detail="La descrizione è vuota.")
    profile = request.styleProfile
    usage.start("descrizione_stile")
    try:
        data = llm_client.describe_style(request.description, profile.styleNotes, profile.schemaType, get_settings())
    except LLMError as error:
        raise _llm_error(error) from error
    chosen = data.get("tipo") if data.get("tipo") in BY_ID else profile.schemaType
    alternatives = [t for t in data.get("alternative", []) if t in BY_ID and t != chosen][:2]
    return DescribeStyleResponse(schemaType=chosen, styleNotes=[str(n) for n in data.get("indicazioni", [])], alternatives=alternatives)


# ---------------------------------------------------------------------------
# Apprendimento dalle correzioni
# ---------------------------------------------------------------------------

@router.post("/learn-from-correction", response_model=StyleProfile, response_model_exclude_none=True)
def learn_from_correction(request: LearnFromCorrectionRequest) -> StyleProfile:
    """
    Lo schema corretto dallo studente diventa uno o più esempi del suo stile, messi
    per primi: alla generazione successiva `choose_examples` li mostra all'LLM prima
    di tutti gli altri. È questo il passaggio che chiude il ciclo "correggo -> la prossima proposta migliora".
    """
    profile = request.styleProfile.model_copy(deep=True)
    new_examples = [e for e in ex.examples_from_schema(request.schema_) if e.elements]
    new_texts = {e.text for e in new_examples}
    profile.examples = (new_examples + [e for e in profile.examples if e.text not in new_texts])[:MAX_PROFILE_EXAMPLES]
    profile.corrections.insert(0, request.correction)
    profile.stats = measure(ex.all_examples(profile))
    profile.updatedAt = request.correction.savedAt
    return profile


# ---------------------------------------------------------------------------
# Suddivisione di un testo lungo
# ---------------------------------------------------------------------------

def normalize_sections(raw: list[dict], paragraphs: list[str]) -> list[Section]:
    """
    Dalle sezioni proposte dall'LLM a sezioni sicure: confini dentro il testo, in ordine,
    senza buchi né sovrapposizioni (ognuna finisce dove inizia la successiva).
    """
    n = len(paragraphs)
    starts: dict[int, dict] = {}
    for item in raw:
        try:
            start = int(item.get("inizio"))
        except (TypeError, ValueError):
            continue
        if 0 <= start < n and start not in starts:
            starts[start] = item
    if 0 not in starts:                     # il testo prima della prima sezione non va perso
        starts[0] = {"titolo": "Inizio", "salta": False}
    ordered = sorted(starts)
    sections = []
    for i, start in enumerate(ordered):
        end = (ordered[i + 1] - 1) if i + 1 < len(ordered) else n - 1
        item = starts[start]
        title = str(item.get("titolo") or "").strip() or paragraphs[start][:60]
        words = sum(len(p.split()) for p in paragraphs[start : end + 1])
        sections.append(Section(title=title, start=start, end=end, words=words, skip=bool(item.get("salta"))))
    return sections


@router.post("/suggest-sections", response_model=SuggestSectionsResponse)
def suggest_sections(request: SuggestSectionsRequest) -> SuggestSectionsResponse:
    paragraphs = [p.strip() for p in request.paragraphs]
    if not any(paragraphs):
        raise HTTPException(status_code=422, detail="Nessun testo da dividere.")
    headings = list(request.headings or [])[: len(paragraphs)]
    headings += [False] * (len(paragraphs) - len(headings))
    usage.start("suddivisione")
    try:
        raw = llm_client.suggest_sections(paragraphs, headings, get_settings())
    except LLMError as error:
        raise _llm_error(error) from error
    return SuggestSectionsResponse(sections=normalize_sections(raw, paragraphs))


# ---------------------------------------------------------------------------
# Correzione ortografica
# ---------------------------------------------------------------------------

@router.post("/correct-text", response_model=CorrectTextResponse)
def correct_text(request: CorrectTextRequest) -> CorrectTextResponse:
    """
    Solo ortografia e battitura, con un dizionario italiano in locale (nessuna chiamata all'AI):
    parole, ordine e significato restano quelli dello studente.
    """
    if not request.text.strip():
        raise HTTPException(status_code=422, detail="Il testo è vuoto.")
    text, changes = spelling.correct_text(request.text)
    return CorrectTextResponse(text=text, changes=[WordChange(before=b, after=a) for b, a in changes])
