"""
CATALOGO DEI TIPI DI SCHEMA
---------------------------
Un tipo di schema NON è un formato di dati diverso: è un modo di disporre gli
stessi elementi (vedi study_schema.py). Per aggiungere un tipo basta una voce qui
e una in `frontend/src/domain/catalog.ts` (stesso `id`; un test controlla che
i due elenchi coincidano).

- `editor`: quale editor del frontend lo modifica ("text", "canvas", "table").
- `uses`:   quali proprietà degli elementi servono (per il prompt dell'LLM).
- `description`: spiegazione per l'LLM e per lo studente.
"""
from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class SchemaType:
    id: str
    name: str
    family: str
    editor: str
    uses: tuple[str, ...]
    description: str


CATALOG: tuple[SchemaType, ...] = (
    # --- Testo su più livelli -------------------------------------------------
    SchemaType("indented_page", "Pagina a rientri", "testo", "text", ("indent",),
               "Righe brevi una sotto l'altra; il rientro verso destra indica che la riga dipende da quella sopra. "
               "Su una stessa riga possono esserci più gruppi di parole separati da uno spazio largo (TAB)."),
    SchemaType("bullet_list", "Elenco puntato", "testo", "text", ("indent",),
               "Elenco puntato a più livelli: ogni punto è una voce, i sottopunti sono rientrati."),
    SchemaType("numbered_list", "Elenco numerato", "testo", "text", ("indent",),
               "Elenco numerato a più livelli (1, 1.1, 1.2, 2...), utile per passaggi in ordine."),
    SchemaType("brace", "Schema a graffe", "testo", "text", ("indent",),
               "Un concetto a sinistra e, dentro una graffa, i concetti che lo compongono; le graffe si annidano."),
    SchemaType("cornell", "Appunti Cornell", "testo", "text", ("indent",),
               "A sinistra parole chiave o domande (rientro 0), a destra gli appunti che le spiegano (rientro 1 o più)."),
    # --- Mappe e grafi ---------------------------------------------------------
    SchemaType("mind_map", "Mappa mentale", "mappa", "canvas", ("parent",),
               "Un argomento centrale da cui partono rami e sottorami a raggiera; poche parole per nodo."),
    SchemaType("concept_map", "Mappa concettuale", "mappa", "canvas", ("parent", "links"),
               "Concetti nei nodi, collegati da frecce con un'etichetta che dice la relazione (es. 'causa', 'è un tipo di')."),
    SchemaType("tree", "Albero gerarchico", "mappa", "canvas", ("parent",),
               "Struttura dall'alto in basso: il concetto generale in cima, quelli particolari sotto."),
    SchemaType("flowchart", "Diagramma di flusso", "mappa", "canvas", ("parent", "links"),
               "Passaggi o eventi collegati da frecce nell'ordine in cui avvengono."),
    SchemaType("fishbone", "Lisca di pesce", "mappa", "canvas", ("parent",),
               "Un effetto o problema centrale (radice) e le sue cause raggruppate in rami."),
    SchemaType("cycle", "Ciclo", "sequenza", "canvas", ("links",),
               "Fasi che si ripetono in cerchio: l'ultima riporta alla prima."),
    SchemaType("steps", "Processo a passi", "sequenza", "canvas", ("links",),
               "Passi numerati uno dopo l'altro, da sinistra a destra."),
    SchemaType("timeline", "Linea del tempo", "sequenza", "canvas", ("date",),
               "Eventi in ordine cronologico, ciascuno con la sua data; sotto ogni evento i dettagli."),
    # --- Tabelle ---------------------------------------------------------------
    SchemaType("comparison_table", "Tabella di confronto", "tabella", "table", ("cell",),
               "Tabella: la prima riga contiene le cose da confrontare, la prima colonna gli aspetti confrontati."),
    SchemaType("category_grid", "Griglia per categorie", "tabella", "table", ("cell",),
               "Tabella in cui ogni colonna è una categoria e sotto ci sono gli elementi che vi appartengono."),
    # --- Spazio libero -------------------------------------------------------
    SchemaType("free_canvas", "Tela libera", "spazio", "canvas", ("parent", "links"),
               "Parole, frasi e immagini disposte liberamente sulla pagina, collegate da frecce dove serve."),
    SchemaType("venn", "Insiemi (Venn)", "spazio", "canvas", ("parent",),
               "Due o tre insiemi (radici) con gli elementi che appartengono a ciascuno."),
)

BY_ID: dict[str, SchemaType] = {t.id: t for t in CATALOG}
# Tipo usato quando lo studente non ha ancora scelto: un elenco puntato, il più neutro
DEFAULT_TYPE = "bullet_list"


def get_type(type_id: str | None) -> SchemaType:
    """Il tipo richiesto; se l'id non esiste si solleva un errore (niente ripieghi silenziosi)."""
    if type_id is None:
        return BY_ID[DEFAULT_TYPE]
    if type_id not in BY_ID:
        raise ValueError(f"Tipo di schema sconosciuto: {type_id}")
    return BY_ID[type_id]


def catalog_for_prompt() -> str:
    """Elenco leggibile per l'LLM: 'id: nome — descrizione'."""
    return "\n".join(f"- {t.id}: {t.name} — {t.description}" for t in CATALOG)
