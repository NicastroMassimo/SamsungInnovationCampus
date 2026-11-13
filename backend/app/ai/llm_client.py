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
import time

from google import genai
from google.genai import types

from .. import usage
from ..config import Settings
from ..generation.schema_builder import raw_to_elements
from ..schemas.catalog import SchemaType, get_type
from ..schemas.style_dna import ExampleLayout, StyleExample, StyleStats
from . import prompt_builder as pb

MAX_WORDS_PER_CALL = 4000
MAX_IMAGES_PER_CALL = 6
TEMPORARY_ERROR_RETRIES = 2          # solo per errori temporanei (503, timeout)


class LLMError(Exception):
    """L'LLM non ha potuto rispondere. Il messaggio è pensato per essere mostrato."""


def _client(settings: Settings) -> genai.Client:
    if not settings.gemini_api_key:
        raise LLMError("Chiave GEMINI_API_KEY assente in backend/.env.")
    return genai.Client(
        api_key=settings.gemini_api_key,
        http_options=types.HttpOptions(timeout=settings.llm_timeout_seconds * 1000),   # millisecondi
    )


def _call_json(settings: Settings, system: str, contents, response_schema: dict, temperature: float = 0.0) -> dict:
    client = _client(settings)
    last_error = ""
    for attempt in range(TEMPORARY_ERROR_RETRIES + 1):
        try:
            response = client.models.generate_content(
                model=settings.gemini_model,
                contents=contents,
                config=types.GenerateContentConfig(
                    system_instruction=system,
                    temperature=temperature,
                    response_mime_type="application/json",
                    response_schema=response_schema,
                ),
            )
            usage.record(settings.gemini_model, response.usage_metadata)   # anche se poi il JSON fosse rovinato
            return json.loads(response.text)
        except json.JSONDecodeError as exc:
            last_error = f"risposta non in formato JSON ({exc})"
        except Exception as exc:
            last_error = str(exc)
            if "RESOURCE_EXHAUSTED" in last_error:
                raise LLMError("Quota o credito dell'API Gemini esauriti per questo modello.") from exc
            if "NOT_FOUND" in last_error or "PERMISSION_DENIED" in last_error or "API key" in last_error:
                raise LLMError(f"Modello o chiave non validi ({settings.gemini_model}): {last_error[:200]}") from exc
        time.sleep(5 * (attempt + 1))
    raise LLMError(f"Il modello {settings.gemini_model} non risponde: {last_error[:200]}")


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
) -> tuple[list[dict], list[dict]]:
    """
    Restituisce (elementi, collegamenti) nel formato del prompt, con 'brano' già
    riportato all'indice del paragrafo (da 0) e id unici su tutti i gruppi.
    """
    system = pb.generation_system(schema_type)
    elements: list[dict] = []
    links: list[dict] = []
    for g, group in enumerate(_batches(paragraphs)):
        prompt = pb.generation_user([paragraphs[i] for i in group], examples, notes, stats, [user_keywords[i] for i in group])
        data = _call_json(settings, system, prompt, pb.SCHEMA_RESPONSE)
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
