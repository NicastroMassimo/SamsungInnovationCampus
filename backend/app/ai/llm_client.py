"""
CLIENT LLM (Google Gemini)
--------------------------
Tutte le chiamate all'LLM passano da qui. Ogni funzione chiede una risposta
JSON con forma fissa (output strutturato) e la restituisce già letta.

Due scelte importanti:
- NIENTE RIPIEGHI SILENZIOSI. Se manca la chiave, il credito è finito o il modello
  non risponde, viene sollevato `LLMError` con un messaggio chiaro, che il
  frontend mostra allo studente.
- POCHE RICHIESTE. I brani viaggiano insieme, a gruppi di al massimo
  `MAX_WORDS_PER_CALL` parole.
"""
from __future__ import annotations

import json
import logging
import time

from google import genai
from google.genai import types

from .. import usage
from ..config import Settings
from ..generation.schema_builder import raw_to_elements
from ..schemas.catalog import SchemaType, get_type
from ..schemas.style_dna import ExampleLayout, StyleExample, StyleStats
from . import prompt_builder as pb

logger = logging.getLogger("maria.llm")

MAX_WORDS_PER_CALL = 4000
MAX_BATCHES_PER_CALL = 6
MAX_IMAGES_PER_CALL = 6
TEMPORARY_ERROR_RETRIES = 2          # solo per errori temporanei (503, timeout)
SHORT_PROMPT_WORDS = 500
SHORT_ATTEMPT_TIMEOUT_S = 45         # evita di aspettare 120s su un testo breve appeso


class LLMError(Exception):
    """L'LLM non ha potuto rispondere. Il messaggio è pensato per essere mostrato."""


def _client(settings: Settings, timeout_seconds: int | None = None) -> genai.Client:
    if not settings.gemini_api_key:
        raise LLMError("Servizio AI non configurato sul server.")
    timeout = timeout_seconds if timeout_seconds is not None else settings.llm_timeout_seconds
    return genai.Client(
        api_key=settings.gemini_api_key,
        http_options=types.HttpOptions(timeout=timeout * 1000),   # millisecondi
    )


def _call_json(
    settings: Settings,
    system: str,
    contents,
    response_schema: dict,
    temperature: float = 0.0,
    first_attempt_timeout: int | None = None,
    thinking_budget: int | None = None,
) -> dict:
    op = usage.current_operation.get()
    last_error = ""
    total_attempts = TEMPORARY_ERROR_RETRIES + 1
    for attempt in range(total_attempts):
        # Primo tentativo più reattivo per richieste brevi; eventuali retry usano il timeout pieno
        timeout_s = (
            min(settings.llm_timeout_seconds, first_attempt_timeout)
            if (attempt == 0 and first_attempt_timeout)
            else settings.llm_timeout_seconds
        )
        client = _client(settings, timeout_seconds=timeout_s)
        t0 = time.monotonic()
        logger.info("op=%s model=%s attempt=%d/%d timeout=%ds thinking=%s", op, settings.gemini_model, attempt + 1, total_attempts, timeout_s, thinking_budget)
        config_kwargs: dict = dict(
            system_instruction=system,
            temperature=temperature,
            response_mime_type="application/json",
            response_schema=response_schema,
        )
        if thinking_budget is not None:
            config_kwargs["thinking_config"] = types.ThinkingConfig(thinking_budget=thinking_budget)
        try:
            response = client.models.generate_content(
                model=settings.gemini_model,
                contents=contents,
                config=types.GenerateContentConfig(**config_kwargs),
            )
            elapsed = time.monotonic() - t0
            meta = response.usage_metadata
            logger.info(
                "op=%s ok in %.2fs (in=%s out=%s thoughts=%s)",
                op,
                elapsed,
                getattr(meta, "prompt_token_count", 0) if meta else 0,
                getattr(meta, "candidates_token_count", 0) if meta else 0,
                getattr(meta, "thoughts_token_count", 0) if meta else 0,
            )
            usage.record(settings.gemini_model, meta)   # anche se poi il JSON fosse rovinato
            return json.loads(response.text)
        except json.JSONDecodeError as exc:
            elapsed = time.monotonic() - t0
            last_error = f"risposta non in formato JSON ({exc})"
            logger.warning("op=%s attempt=%d/%d json error in %.2fs: %s", op, attempt + 1, total_attempts, elapsed, last_error)
        except Exception as exc:
            elapsed = time.monotonic() - t0
            last_error = str(exc)
            logger.warning("op=%s attempt=%d/%d error in %.2fs: %s", op, attempt + 1, total_attempts, elapsed, last_error[:240])
            if "RESOURCE_EXHAUSTED" in last_error:
                raise LLMError("Quota o credito dell'API Gemini esauriti per questo modello.") from exc
            if "NOT_FOUND" in last_error or "PERMISSION_DENIED" in last_error or "API key" in last_error:
                raise LLMError("Configurazione del modello AI non valida sul server.") from exc
        if attempt + 1 < total_attempts:
            time.sleep(2 * (attempt + 1))
    raise LLMError("Il modello AI non ha risposto in tempo. Riprova tra qualche secondo.")


def _batches(paragraphs: list[str]) -> list[list[int]]:
    """Raggruppa gli indici dei brani in gruppi che stanno sotto il limite di parole."""
    groups: list[list[int]] = [[]]
    words = 0
    for i, paragraph in enumerate(paragraphs):
        n = len(paragraph.split())
        if groups[-1] and words + n > MAX_WORDS_PER_CALL:
            groups.append([])
            words = 0
        groups[-1].append(i)
        words += n
    return groups


# ---------------------------------------------------------------------------
# 1. Generazione di uno schema nel tipo scelto
# ---------------------------------------------------------------------------

def generate_elements(
    paragraphs: list[str],
    schema_type: SchemaType,
    examples: list[StyleExample],
    notes: list[str],
    stats: StyleStats | None,
    user_keywords: list[list[str]],
    settings: Settings,
    thinking_budget: int | None = None,
) -> tuple[list[dict], list[dict]]:
    """
    Restituisce (elementi, collegamenti) nel formato del prompt, con 'brano' già
    riportato all'indice del paragrafo (da 0) e id unici su tutti i gruppi.
    """
    batches = _batches(paragraphs)
    if len(batches) > MAX_BATCHES_PER_CALL:
        raise LLMError(f"Il testo è troppo lungo per una sola richiesta (massimo {MAX_BATCHES_PER_CALL * MAX_WORDS_PER_CALL} parole): seleziona un capitolo alla volta.")
    system = pb.generation_system(schema_type)
    elements: list[dict] = []
    links: list[dict] = []
    for g, group in enumerate(batches):
        batch_paragraphs = [paragraphs[i] for i in group]
        batch_words = sum(len(p.split()) for p in batch_paragraphs)
        prompt = pb.generation_user(batch_paragraphs, examples, notes, stats, [user_keywords[i] for i in group])
        data = _call_json(
            settings,
            system,
            prompt,
            pb.SCHEMA_RESPONSE,
            first_attempt_timeout=SHORT_ATTEMPT_TIMEOUT_S if batch_words <= SHORT_PROMPT_WORDS else None,
            thinking_budget=thinking_budget,
        )
        prefix = f"g{g}_" if g else ""
        for item in data.get("elementi", []):
            item = dict(item)
            number = item.get("brano")
            item["brano"] = group[number - 1] if isinstance(number, int) and 1 <= number <= len(group) else None
            item["id"] = prefix + str(item.get("id", ""))
            item["padre"] = prefix + str(item["padre"]) if item.get("padre") else ""
            elements.append(item)
        for link in data.get("collegamenti", []) or []:
            links.append({**link, "da": prefix + str(link.get("da", "")), "a": prefix + str(link.get("a", ""))})
    return elements, links


# ---------------------------------------------------------------------------
# 2. Parole da suggerire (modalità assistenza alla costruzione)
# ---------------------------------------------------------------------------

def select_words(
    paragraphs: list[str],
    examples: list[StyleExample],
    user_keywords: list[list[str]],
    stats: StyleStats | None,
    settings: Settings,
) -> list[list[str]]:
    """Per ogni brano, le parole (o gruppi di parole) da suggerire."""
    result: list[list[str]] = [[] for _ in paragraphs]
    for group in _batches(paragraphs):
        prompt = pb.words_user([paragraphs[i] for i in group], examples, stats, [user_keywords[i] for i in group])
        data = _call_json(settings, pb.WORDS_SYSTEM, prompt, pb.WORDS_RESPONSE)
        by_number = {int(b["numero"]): [str(x) for x in b["tenute"]] for b in data.get("brani", [])}
        for n, i in enumerate(group, start=1):
            result[i] = by_number.get(n, [])
    return result


# ---------------------------------------------------------------------------
# 3-4. Analisi dello stile e descrizione a parole
# ---------------------------------------------------------------------------

def analyze_style(examples: list[StyleExample], stats: StyleStats, settings: Settings) -> dict:
    return _call_json(settings, pb.with_catalog(pb.ANALYZE_SYSTEM), pb.analyze_user(examples, stats), pb.ANALYZE_RESPONSE)


def suggest_sections(paragraphs: list[str], headings: list[bool], settings: Settings) -> list[dict]:
    """Sezioni proposte: [{"inizio", "titolo", "salta"}] nell'ordine del testo (una sola chiamata)."""
    data = _call_json(settings, pb.SECTIONS_SYSTEM, pb.sections_user(paragraphs, headings), pb.SECTIONS_RESPONSE)
    return list(data.get("sezioni", []))


def describe_style(description: str, notes: list[str], current_type: str, settings: Settings) -> dict:
    return _call_json(
        settings, pb.with_catalog(pb.DESCRIBE_SYSTEM), pb.describe_user(description, notes, current_type), pb.DESCRIBE_RESPONSE
    )


# ---------------------------------------------------------------------------
# 5. Trascrizione di schemi fatti di immagini
# ---------------------------------------------------------------------------

def _mime(data: bytes) -> str:
    if data[:3] == b"\xff\xd8\xff":
        return "image/jpeg"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "image/webp"
    return "image/png"


def transcribe_images(images: list[bytes], settings: Settings) -> list[StyleExample]:
    """Ogni immagine diventa un esempio (senza testo originale: lo abbina examples.py)."""
    examples: list[StyleExample] = []
    for start in range(0, len(images), MAX_IMAGES_PER_CALL):
        batch = images[start : start + MAX_IMAGES_PER_CALL]
        parts = [types.Part.from_text(text=f"Ci sono {len(batch)} immagini, numerate da 1 nell'ordine.")]
        parts += [types.Part.from_bytes(data=img, mime_type=_mime(img)) for img in batch]
        data = _call_json(settings, pb.with_catalog(pb.TRANSCRIBE_SYSTEM), parts, pb.TRANSCRIBE_RESPONSE)
        for item in data.get("schemi", []):
            type_id = item.get("tipo")
            try:
                editor = get_type(type_id).editor
            except ValueError:
                type_id, editor = None, "canvas"
            elements, links = raw_to_elements(item.get("elementi", []), item.get("collegamenti", []) or [], editor)
            raw = item.get("disposizione") or {}
            layout = ExampleLayout(
                arrangement=pb.LAYOUT_FROM_PROMPT.get(raw.get("forma")),
                colorRule=pb.COLORS_FROM_PROMPT.get(raw.get("colori")),
                rootFramed=raw.get("titolo_con_riquadro") if isinstance(raw.get("titolo_con_riquadro"), bool) else None,
                shape=pb.SHAPE_FROM_PROMPT.get(raw.get("riquadri")),
            )
            examples.append(StyleExample(elements=elements, links=links, schemaType=type_id,
                                         layout=layout if layout.model_dump(exclude_none=True) else None))
    return examples


def extract_text_from_images(images: list[bytes], settings: Settings) -> tuple[str, list[str]]:
    """Trascrive foto di pagine di libro o appunti in (titolo, lista di paragrafi) usando Gemini."""
    title = ""
    paragraphs: list[str] = []
    for start in range(0, len(images), MAX_IMAGES_PER_CALL):
        batch = images[start : start + MAX_IMAGES_PER_CALL]
        parts = [types.Part.from_text(text=f"Ci sono {len(batch)} foto di pagine di studio, nell'ordine di lettura.")]
        parts += [types.Part.from_bytes(data=img, mime_type=_mime(img)) for img in batch]
        data = _call_json(
            settings,
            pb.EXTRACT_TEXT_SYSTEM,
            parts,
            pb.EXTRACT_TEXT_RESPONSE,
            thinking_budget=0,
        )
        if not title:
            title = str(data.get("titolo") or "").strip()
        for p in data.get("paragrafi") or []:
            clean = str(p).strip()
            if clean:
                paragraphs.append(clean)
    return title, paragraphs
