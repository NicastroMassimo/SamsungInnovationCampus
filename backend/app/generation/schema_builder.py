"""
DALLA RISPOSTA DELL'LLM ALLO `StudySchema`
------------------------------------------
L'LLM restituisce elementi e collegamenti nel formato breve del prompt.
Qui vengono controllati e convertiti nel contratto, senza fidarsi ciecamente:
- id duplicati rinominati, genitori inesistenti o circolari tolti;
- frecce verso elementi che non esistono scartate;
- elementi vuoti tolti (i loro figli salgono di un livello);
- per i tipi testuali il genitore si ricava dal rientro, così le due cose sono sempre coerenti;
- `origin` ("copied" o "rewritten") è CALCOLATO confrontando il testo con il brano,
  non dichiarato dall'LLM.
"""
from __future__ import annotations

import re
from datetime import datetime, timezone

from ..schemas.study_schema import Cell, Look, SchemaElement, SchemaLink, SourceParagraph, StudySchema
from ..schemas.style_dna import LayoutStats
from ..text.words import is_punctuation, key, kept_groups, mark_kept, tokenize

PROMPT_TO_KIND = {"testo": "text", "domanda": "question", "titolo": "title", "immagine": "image"}
# Tipi che disegnano da soli il segno davanti alla riga: un pallino scritto nel testo sarebbe doppio
TYPES_WITH_MARKERS = {"bullet_list", "numbered_list"}
_LEADING_BULLET = re.compile(r"^\s*[•●▪◦‣∙]\s*")


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _int(value) -> int | None:
    try:
        return int(value)
    except (TypeError, ValueError):
        return None


def _origin(text: str, paragraph: str | None) -> str | None:
    if paragraph is None:
        return None
    words = [key(t) for t in tokenize(text.replace("\t", " ")) if not is_punctuation(t)]
    source = {key(t) for t in tokenize(paragraph)}
    return "copied" if words and all(w in source for w in words) else "rewritten"


def parents_from_indent(elements: list[SchemaElement]) -> None:
    """Per i tipi testuali: il genitore è la riga precedente più vicina con rientro minore."""
    stack: list[tuple[int, str]] = []
    for element in elements:
        indent = element.indent or 0
        while stack and stack[-1][0] >= indent:
            stack.pop()
        element.parentId = stack[-1][1] if stack else None
        stack.append((indent, element.id))


def _break_cycles(elements: list[SchemaElement]) -> None:
    parents = {e.id: e.parentId for e in elements}
    for element in elements:
        seen, current = {element.id}, element.parentId
        while current is not None:
            if current in seen:
                element.parentId = None
                parents[element.id] = None
                break
            seen.add(current)
            current = parents.get(current)


def raw_to_elements(
    raw_elements: list[dict], raw_links: list[dict], editor: str, paragraphs: list[str] | None = None,
    schema_type: str | None = None,
) -> tuple[list[SchemaElement], list[SchemaLink]]:
    elements: list[SchemaElement] = []
    seen: set[str] = set()
    renamed: dict[str, str] = {}
    dropped_parent: dict[str, str | None] = {}

    for n, raw in enumerate(raw_elements, start=1):
        raw_id = str(raw.get("id") or f"e{n}")
        element_id = raw_id if raw_id not in seen else f"{raw_id}_{n}"
        renamed.setdefault(raw_id, element_id)
        text = str(raw.get("testo", "")).strip("\n ")
        if schema_type in TYPES_WITH_MARKERS:
            text = _LEADING_BULLET.sub("", text)
        parent = str(raw.get("padre") or "") or None
        if not text:
            dropped_parent[element_id] = parent          # i figli passeranno al genitore
            continue
        seen.add(element_id)
        source_index = _int(raw.get("brano"))
        if paragraphs is not None and (source_index is None or not 0 <= source_index < len(paragraphs)):
            source_index = None
        row, col = _int(raw.get("riga")), _int(raw.get("colonna"))
        elements.append(
            SchemaElement(
                id=element_id,
                parentId=parent,
                text=text,
                kind=PROMPT_TO_KIND.get(str(raw.get("tipo")), "text"),
                indent=max(0, _int(raw.get("rientro")) or 0) if editor == "text" else None,
                sourceIndex=source_index,
                origin=_origin(text, paragraphs[source_index]) if paragraphs is not None and source_index is not None else None,
                date=str(raw["data"]) if raw.get("data") else None,
                cell=Cell(row=row, col=col) if editor == "table" and row is not None and col is not None else None,
            )
        )

    ids = {e.id for e in elements}

    def resolve(parent: str | None) -> str | None:
        hops = 0
        while parent is not None and hops < 50:
            parent = renamed.get(parent, parent)
            if parent in ids:
                return parent
            parent = dropped_parent.get(parent)
            hops += 1
        return None

    for element in elements:
        element.parentId = resolve(element.parentId)
        if element.parentId == element.id:
            element.parentId = None
    if editor == "text":
        parents_from_indent(elements)
    _break_cycles(elements)

    links: list[SchemaLink] = []
    for n, raw in enumerate(raw_links, start=1):
        source, target = renamed.get(str(raw.get("da")), str(raw.get("da"))), renamed.get(str(raw.get("a")), str(raw.get("a")))
        if source in ids and target in ids and source != target:
            label = str(raw.get("etichetta") or "").strip() or None
            links.append(SchemaLink(id=f"l{n}", source=source, target=target, label=label))
    return elements, links


def _sources(paragraphs: list[str], candidates: list[list[str]] | None = None) -> list[SourceParagraph]:
    if candidates is None:
        return [SourceParagraph(text=p) for p in paragraphs]
    sources = []
    for paragraph, chosen in zip(paragraphs, candidates):
        tokens = tokenize(paragraph)
        # Solo parole che esistono davvero nel brano, ricomposte come gruppi del testo
        sources.append(SourceParagraph(text=paragraph, candidates=kept_groups(tokens, mark_kept(tokens, chosen))))
    return sources


def build_schema(
    *,
    title: str,
    paragraphs: list[str],
    schema_type: str,
    elements: list[SchemaElement],
    links: list[SchemaLink],
    style_profile_id: str | None,
    source_document_id: str | None,
    mode: str = "draft",
    candidates: list[list[str]] | None = None,
) -> StudySchema:
    now = _now()
    return StudySchema(
        id=f"schema_{int(datetime.now(timezone.utc).timestamp() * 1000)}",
        title=title,
        createdAt=now,
        updatedAt=now,
        sourceDocumentId=source_document_id,
        styleProfileId=style_profile_id,
        schemaType=schema_type,
        mode=mode,
        sources=_sources(paragraphs, candidates),
        elements=elements,
        links=links,
    )


# ---------------------------------------------------------------------------
# Disposizione imparata dagli schemi dello studente
# ---------------------------------------------------------------------------

# Coppie (colore del ramo, colore più chiaro delle sue voci). Le stesse di
# frontend/src/services/layout.ts (pulsante "Colori per ramo").
BRANCH_COLORS = [
    ("#f87171", "#fee2e2"), ("#fb923c", "#ffedd5"), ("#facc15", "#fef9c3"), ("#4ade80", "#dcfce7"),
    ("#22d3ee", "#cffafe"), ("#60a5fa", "#dbeafe"), ("#c084fc", "#f3e8ff"), ("#f472b6", "#fce7f3"),
]


def color_by_branch(elements: list[SchemaElement]) -> None:
    """Ogni ramo principale ha un colore deciso; tutte le sue voci lo stesso colore, più chiaro."""
    ids = {e.id for e in elements}
    roots = [e for e in elements if not e.parentId or e.parentId not in ids]
    # Con un solo centro i rami sono i suoi figli; con più radici ogni radice è un ramo
    branches = [e for e in elements if roots and len(roots) == 1 and e.parentId == roots[0].id] or roots
    children: dict[str, list[SchemaElement]] = {}
    for e in elements:
        if e.parentId:
            children.setdefault(e.parentId, []).append(e)
    for n, branch in enumerate(branches):
        strong, light = BRANCH_COLORS[n % len(BRANCH_COLORS)]
        branch.look = (branch.look or Look()).model_copy(update={"color": strong})
        stack = list(children.get(branch.id, []))
        while stack:
            e = stack.pop()
            e.look = (e.look or Look()).model_copy(update={"color": light})
            stack.extend(children.get(e.id, []))


def apply_layout_style(schema: StudySchema, layout: LayoutStats | None, editor: str, types_seen: set[str]) -> None:
    """
    Applica allo schema generato le regole di disposizione osservate nei suoi schemi
    (solo per i tipi a tela, e solo se lo studente usa davvero quel tipo: la disposizione
    di una mappa mentale non va imposta, per esempio, a una linea del tempo).
    """
    if layout is None or editor != "canvas" or schema.schemaType not in types_seen:
        return
    if layout.arrangement:
        schema.arrangement = layout.arrangement
    if layout.colorRule == "per_branch":
        color_by_branch(schema.elements)
    ids = {e.id for e in schema.elements}
    for e in schema.elements:
        is_root = not e.parentId or e.parentId not in ids
        if is_root and layout.rootFramed is not None:
            update = {"bold": True, "size": "xl" if not layout.rootFramed else "l"}
            if not layout.rootFramed:
                update["shape"] = "none"
            e.look = (e.look or Look()).model_copy(update=update)
        elif not is_root and layout.shape and layout.shape != "rect":
            e.look = (e.look or Look()).model_copy(update={"shape": layout.shape})
