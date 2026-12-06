"""
PROMPT PER L'LLM
----------------
Cinque compiti, tutti con risposta JSON strutturata:
1. GENERARE uno schema nel tipo scelto, imitando gli esempi dello studente;
2. SCEGLIERE LE PAROLE da suggerire (modalità "assistenza alla costruzione");
3. ANALIZZARE lo stile dai suoi esempi e ordinare i tipi del catalogo;
4. TRADURRE una descrizione a parole in tipo + indicazioni;
5. TRASCRIVERE schemi fatti di immagini (mappe, foto, disegni).

Lo stile non è descritto da regole fisse: lo danno gli esempi, le misure
ricavate dagli esempi (stats.py) e le indicazioni scelte dallo studente.
Nel prompt gli elementi usano nomi italiani brevi (id, padre, testo...) perché
l'LLM li legge e li scrive meglio; `llm_client` li converte nel contratto.
"""
from __future__ import annotations

import json

from collections import Counter

from ..schemas.catalog import BY_ID, SchemaType, catalog_for_prompt
from ..schemas.style_dna import StyleExample, StyleStats
from ..style.stats import describe_for_prompt

KIND_TO_PROMPT = {"text": "testo", "question": "domanda", "title": "titolo", "image": "immagine"}
PROMPT_TO_KIND = {v: k for k, v in KIND_TO_PROMPT.items()}

# Disposizione sulla pagina, letta dalle immagini (nomi italiani nel prompt -> valori del contratto)
LAYOUT_FROM_PROMPT = {
    "bilanciata": "balanced", "raggiera": "radial", "albero": "tree", "verso_destra": "right",
    "linea_del_tempo": "timeline", "ciclo": "cycle", "libera": "free",
}
COLORS_FROM_PROMPT = {"un_colore_per_ramo": "per_branch", "colori_vari": "mixed", "nessun_colore": "none"}
SHAPE_FROM_PROMPT = {"rettangoli": "rect", "ovali": "pill", "senza_riquadro": "none"}

# ---------------------------------------------------------------------------
# Forma delle risposte (output strutturato di Gemini)
# ---------------------------------------------------------------------------

_ELEMENT = {
    "type": "OBJECT",
    "properties": {
        "id": {"type": "STRING"},
        "padre": {"type": "STRING", "description": "id dell'elemento da cui dipende; vuoto se è una radice"},
        "testo": {"type": "STRING"},
        "tipo": {"type": "STRING", "enum": ["testo", "domanda", "titolo"]},
        "brano": {"type": "INTEGER", "description": "numero del brano da cui nasce"},
        "rientro": {"type": "INTEGER"},
        "data": {"type": "STRING"},
        "riga": {"type": "INTEGER"},
        "colonna": {"type": "INTEGER"},
    },
    "required": ["id", "padre", "testo", "tipo"],
}
_LINK = {
    "type": "OBJECT",
    "properties": {"da": {"type": "STRING"}, "a": {"type": "STRING"}, "etichetta": {"type": "STRING"}},
    "required": ["da", "a"],
}
SCHEMA_RESPONSE = {
    "type": "OBJECT",
    "properties": {"elementi": {"type": "ARRAY", "items": _ELEMENT}, "collegamenti": {"type": "ARRAY", "items": _LINK}},
    "required": ["elementi"],
}
WORDS_RESPONSE = {
    "type": "OBJECT",
    "properties": {
        "brani": {
            "type": "ARRAY",
            "items": {
                "type": "OBJECT",
                "properties": {"numero": {"type": "INTEGER"}, "tenute": {"type": "ARRAY", "items": {"type": "STRING"}}},
                "required": ["numero", "tenute"],
            },
        }
    },
    "required": ["brani"],
}
ANALYZE_RESPONSE = {
    "type": "OBJECT",
    "properties": {
        "descrizione": {"type": "STRING"},
        "indicazioni": {"type": "ARRAY", "items": {"type": "STRING"}},
        "classifica": {
            "type": "ARRAY",
            "items": {
                "type": "OBJECT",
                "properties": {
                    "tipo": {"type": "STRING"},
                    "motivo": {"type": "STRING"},
                    "somiglianza": {"type": "STRING", "enum": ["uguale", "simile", "diversa"]},
                },
                "required": ["tipo", "motivo", "somiglianza"],
            },
        },
    },
    "required": ["descrizione", "indicazioni", "classifica"],
}
SECTIONS_RESPONSE = {
    "type": "OBJECT",
    "properties": {
        "sezioni": {
            "type": "ARRAY",
            "items": {
                "type": "OBJECT",
                "properties": {
                    "inizio": {"type": "INTEGER", "description": "numero del primo paragrafo della sezione"},
                    "titolo": {"type": "STRING"},
                    "salta": {"type": "BOOLEAN", "description": "true per parti che non sono contenuto da studiare"},
                },
                "required": ["inizio", "titolo"],
            },
        }
    },
    "required": ["sezioni"],
}
DESCRIBE_RESPONSE = {
    "type": "OBJECT",
    "properties": {
        "tipo": {"type": "STRING"},
        "indicazioni": {"type": "ARRAY", "items": {"type": "STRING"}},
        "alternative": {"type": "ARRAY", "items": {"type": "STRING"}},
    },
    "required": ["tipo", "indicazioni", "alternative"],
}
TRANSCRIBE_RESPONSE = {
    "type": "OBJECT",
    "properties": {
        "schemi": {
            "type": "ARRAY",
            "items": {
                "type": "OBJECT",
                "properties": {
                    "immagine": {"type": "INTEGER"},
                    "tipo": {"type": "STRING"},
                    "elementi": {"type": "ARRAY", "items": _ELEMENT},
                    "collegamenti": {"type": "ARRAY", "items": _LINK},
                    "disposizione": {
                        "type": "OBJECT",
                        "properties": {
                            "forma": {"type": "STRING", "enum": list(LAYOUT_FROM_PROMPT)},
                            "colori": {"type": "STRING", "enum": list(COLORS_FROM_PROMPT)},
                            "titolo_con_riquadro": {"type": "BOOLEAN"},
                            "riquadri": {"type": "STRING", "enum": list(SHAPE_FROM_PROMPT)},
                        },
                    },
                },
                "required": ["immagine", "elementi"],
            },
        }
    },
    "required": ["schemi"],
}
EXTRACT_TEXT_RESPONSE = {
    "type": "OBJECT",
    "properties": {
        "titolo": {"type": "STRING", "description": "titolo principale della pagina o dell'argomento, se presente"},
        "paragrafi": {"type": "ARRAY", "items": {"type": "STRING"}},
    },
    "required": ["paragrafi"],
}

# ---------------------------------------------------------------------------
# Esempi nel formato del prompt
# ---------------------------------------------------------------------------


def example_to_prompt(example: StyleExample) -> dict:
    """Uno schema dello studente nello stesso formato JSON che l'LLM deve produrre."""
    elements = []
    for el in example.elements:
        if el.kind == "image":
            continue
        item = {"id": el.id, "padre": el.parentId or "", "testo": el.text, "tipo": KIND_TO_PROMPT[el.kind]}
        if el.indent is not None:
            item["rientro"] = el.indent
        if el.date:
            item["data"] = el.date
        if el.cell:
            item["riga"], item["colonna"] = el.cell.row, el.cell.col
        elements.append(item)
    links = [{"da": l.source, "a": l.target, **({"etichetta": l.label} if l.label else {})} for l in example.links]
    return {"elementi": elements, **({"collegamenti": links} if links else {})}


def _examples_block(examples: list[StyleExample]) -> str:
    parts = []
    for n, example in enumerate(examples, start=1):
        text = f"TESTO ORIGINALE:\n{example.text}\n" if example.text else "(schema senza testo originale collegato)\n"
        # Il tipo è quello riconosciuto leggendo lo schema vero (es. una mappa mentale): senza, una mappa
        # scritta come elenco di elementi con il loro genitore sembrerebbe un elenco puntato.
        kind = f" (tipo: {BY_ID[example.schemaType].name})" if example.schemaType in BY_ID else ""
        parts.append(f"ESEMPIO {n}\n{text}SCHEMA DELLO STUDENTE{kind}:\n{json.dumps(example_to_prompt(example), ensure_ascii=False)}\n")
    return "\n".join(parts)


def _style_block(notes: list[str], stats: StyleStats | None) -> str:
    parts = []
    if notes:
        parts.append("Indicazioni sullo stile dello studente:\n" + "\n".join(f"- {n}" for n in notes))
    measured = describe_for_prompt(stats)
    if measured:
        parts.append(measured)
    return "\n\n".join(parts)


# ---------------------------------------------------------------------------
# 1. Generazione di uno schema
# ---------------------------------------------------------------------------

_TYPE_RULES = {
    "text": "Usa 'rientro' (0 = margine sinistro) per disporre le righe; 'padre' è la riga sopra con rientro minore. "
    "Nel 'testo' puoi separare più gruppi di parole sulla stessa riga con dei TAB (\\t): ogni TAB è un passo "
    "della stessa griglia del rientro, quindi più TAB consecutivi = gruppi più distanti, come negli esempi.",
    "canvas": "Usa 'padre' per tutti i rami principali (anche frecce verso destra o verso il basso che collegano un titolo ai suoi paragrafi); "
    "aggiungi 'collegamenti' solo per vere relazioni trasversali tra rami diversi e solo se lo studente le usa davvero nei suoi esempi (altrimenti lascia 'collegamenti' vuoto).",
    "table": "Usa 'riga' e 'colonna' (da 0). La riga 0 contiene le intestazioni.",
}


def generation_system(schema_type: SchemaType) -> str:
    extra = ""
    if "date" in schema_type.uses:
        extra = " Metti la data di ogni evento nel campo 'data'."
    if schema_type.id == "concept_map":
        extra += " Le frecce hanno un'etichetta breve che dice la relazione."
    elif "links" in schema_type.uses:
        extra += " Aggiungi un'etichetta su una freccia solo se lo studente usa etichette sulle frecce nei suoi esempi."
    return (
        "Aiuti uno studente con DSA a preparare i suoi schemi di studio, nel SUO stile personale.\n"
        f"Tipo di schema da produrre: {schema_type.name}. {schema_type.description}\n"
        f"{_TYPE_RULES[schema_type.editor]}{extra}\n"
        "Regole:\n"
        "- usa solo contenuti presenti nei brani; non aggiungere informazioni esterne;\n"
        "- imita lo studente: quanto scrive, come dispone, se copia le parole dal testo o le riscrive, "
        "se usa domande tra parentesi o simboli;\n"
        "- segui l'ordine dei brani e indica in 'brano' il numero del brano da cui nasce ogni elemento;\n"
        "- 'tipo' è 'domanda' solo per le domande tra parentesi, 'titolo' per i titoli, altrimenti 'testo';\n"
        "- gli id sono brevi e unici (e1, e2, ...)."
    )


def generation_user(paragraphs: list[str], examples: list[StyleExample], notes: list[str], stats: StyleStats | None,
                    user_keywords: list[list[str]]) -> str:
    parts = []
    style = _style_block(notes, stats)
    if style:
        parts.append(style)
    if examples:
        parts.append("Esempi reali di come lo studente ha schematizzato altri testi:\n\n" + _examples_block(examples))
    parts.append("BRANI DA SCHEMATIZZARE:")
    for n, paragraph in enumerate(paragraphs, start=1):
        parts.append(f"\nBRANO {n}:\n{paragraph}")
        if user_keywords[n - 1]:
            parts.append(f"(Lo studente ha evidenziato queste parole, che devono comparire: {json.dumps(user_keywords[n - 1], ensure_ascii=False)})")
    return "\n".join(parts)


# ---------------------------------------------------------------------------
# 2. Parole da suggerire (assistenza alla costruzione)
# ---------------------------------------------------------------------------

WORDS_SYSTEM = (
    "Aiuti uno studente con DSA a preparare i suoi schemi di studio. "
    "Ricevi alcuni brani numerati. Per OGNI brano scegli le parole che lo studente terrebbe nello schema.\n"
    "Regole:\n"
    "- copia le parole ESATTAMENTE come sono scritte nel brano, senza cambiarle né aggiungerne;\n"
    "- mantieni l'ordine in cui compaiono nel brano;\n"
    "- ogni elemento della lista è una parola o un gruppo di poche parole vicine;\n"
    "- se un brano non contiene nulla da tenere, restituisci una lista vuota;\n"
    "- restituisci un risultato per ogni brano, con lo stesso numero."
)


def words_user(paragraphs: list[str], examples: list[StyleExample], stats: StyleStats | None,
               user_keywords: list[list[str]]) -> str:
    parts = []
    measured = describe_for_prompt(stats)
    if measured:
        parts.append(measured)
    for n, example in enumerate([e for e in examples if e.text], start=1):
        kept = [g for el in example.elements for g in el.text.split("\t") if g.strip()]
        parts.append(f"ESEMPIO {n}\nTESTO:\n{example.text}\nPAROLE TENUTE DALLO STUDENTE:\n{json.dumps(kept, ensure_ascii=False)}\n")
    parts.append("BRANI SU CUI LAVORARE:")
    for n, paragraph in enumerate(paragraphs, start=1):
        parts.append(f"\nBRANO {n}:\n{paragraph}")
        if user_keywords[n - 1]:
            parts.append(f"(Lo studente ha già evidenziato queste parole, che vanno tenute: {json.dumps(user_keywords[n - 1], ensure_ascii=False)})")
    return "\n".join(parts)


# ---------------------------------------------------------------------------
# 3. Analisi dello stile
# ---------------------------------------------------------------------------

ANALYZE_SYSTEM = (
    "Analizzi gli schemi di studio di uno studente con DSA per capire il suo stile.\n"
    "Restituisci:\n"
    "- 'descrizione': 2-4 frasi semplici, rivolte allo studente (dagli del tu), che descrivono come fa i suoi schemi;\n"
    "- 'indicazioni': 3-8 indicazioni operative e concrete per chi dovesse imitarlo (quanto scrive, come dispone, "
    "se copia o riscrive, domande, simboli, colori...). Basati solo su ciò che vedi negli esempi;\n"
    "- 'classifica': TUTTI i tipi del catalogo, dal più vicino al meno vicino ai suoi schemi, con un motivo breve "
    "e la 'somiglianza' ai suoi schemi: 'uguale' se è proprio il tipo che usa già (stessa forma sulla pagina, "
    "anche se lui non sa come si chiama), 'simile' se gli somiglia ma cambia qualcosa di visibile, 'diversa' altrimenti. "
    "Al massimo un tipo è 'uguale', e solo se gli esempi lo mostrano chiaramente: se nessun tipo lo è, non usarlo.\n"
    "Se ti viene detto quale tipo è stato riconosciuto nei suoi schemi originali (per esempio una mappa mentale), "
    "è un'osservazione diretta della forma: mettilo in cima e descrivi lo stile tenendone conto. Gli schemi sono "
    "scritti come elenco di elementi con il loro genitore solo per comodità: il genitore indica un ramo della mappa, "
    "non un rientro, a meno che il tipo sia testuale.\n"
    "Catalogo dei tipi (usa esattamente questi id):\n"
)


def recognized_types(examples: list[StyleExample]) -> str:
    """Quali tipi di schema sono stati riconosciuti negli schemi veri dello studente, e quante volte."""
    counts = Counter(e.schemaType for e in examples if e.schemaType in BY_ID)
    if not counts:
        return ""
    found = ", ".join(f"{BY_ID[t].name} [{t}] in {n} schemi su {len(examples)}" for t, n in counts.most_common())
    return f"Tipi riconosciuti guardando i suoi schemi originali: {found}."


def analyze_user(examples: list[StyleExample], stats: StyleStats) -> str:
    return "\n\n".join(p for p in (recognized_types(examples), describe_for_prompt(stats), _examples_block(examples)) if p)


# ---------------------------------------------------------------------------
# 4. Descrizione a parole
# ---------------------------------------------------------------------------

DESCRIBE_SYSTEM = (
    "Uno studente con DSA descrive a parole come vorrebbe i suoi schemi. Traduci la descrizione in:\n"
    "- 'tipo': l'id del tipo del catalogo più adatto;\n"
    "- 'indicazioni': 3-8 indicazioni operative che rispettano ESATTAMENTE quello che ha chiesto "
    "(se chiede di cambiare solo una cosa rispetto alle indicazioni attuali, tieni le altre);\n"
    "- 'alternative': due altri id del catalogo che potrebbero andargli bene.\n"
    "Catalogo dei tipi (usa esattamente questi id):\n"
)


def describe_user(description: str, current_notes: list[str], current_type: str) -> str:
    current = "\n".join(f"- {n}" for n in current_notes) or "(nessuna)"
    return f"Tipo attuale: {current_type}\nIndicazioni attuali:\n{current}\n\nCOSA CHIEDE LO STUDENTE:\n{description}"


# ---------------------------------------------------------------------------
# 5. Trascrizione di schemi fatti di immagini
# ---------------------------------------------------------------------------

TRANSCRIBE_SYSTEM = (
    "Ricevi immagini di schemi di studio fatti a mano o con un programma (mappe, elenchi, disegni). "
    "Per OGNI immagine trascrivi lo schema così com'è, senza correggerlo né completarlo:\n"
    "- ogni nodo, riquadro o riga è un elemento con il suo 'testo' esatto;\n"
    "- 'padre' indica da quale elemento parte il ramo o la riga (vuoto per le radici); anche una freccia verso destra o verso il basso da un titolo al suo blocco di testo è un normale rapporto 'padre', NON un collegamento trasversale;\n"
    "- 'collegamenti' solo per vere frecce trasversali tra due rami distinti (non ripetere mai un rapporto già espresso da 'padre'), con l'etichetta solo se scritta;\n"
    "- per gli elenchi e le pagine a rientri usa 'rientro';\n"
    "- disegni senza testo: un elemento con testo tra parentesi quadre che descrive il disegno, es. [disegno di un cuore];\n"
    "- 'tipo' è l'id del catalogo che descrive meglio lo schema;\n"
    "- 'disposizione' descrive come sono disposti gli elementi sulla pagina (regole, non coordinate):\n"
    "  'forma': bilanciata = centro con rami divisi tra destra e sinistra e voci incolonnate; "
    "raggiera = rami tutto intorno al centro; albero = dall'alto in basso; verso_destra = da sinistra a destra; "
    "linea_del_tempo; ciclo; libera = sparsi sulla pagina senza un ordine geometrico;\n"
    "  'colori': un_colore_per_ramo (ogni ramo e le sue voci hanno lo stesso colore), colori_vari, nessun_colore;\n"
    "  'titolo_con_riquadro': se l'elemento centrale o principale è dentro un riquadro;\n"
    "  'riquadri': la forma più usata per gli altri elementi.\n"
    "Catalogo dei tipi:\n"
)


def with_catalog(system: str) -> str:
    return system + catalog_for_prompt()


# ---------------------------------------------------------------------------
# 5b. Trascrizione di foto di pagine di libro o appunti in testo pulito
# ---------------------------------------------------------------------------

EXTRACT_TEXT_SYSTEM = (
    "Ricevi una o più foto di pagine di un libro, dispensa o appunti di studio, nell'ordine in cui vanno lette. "
    "Trascrivi fedelmente tutto il testo leggibile in ordine naturale di lettura, diviso in paragrafi puliti:\n"
    "- se la pagina ha più colonne o riquadri di approfondimento, segui l'ordine di lettura naturale (colonna sinistra poi destra, dall'alto in basso);\n"
    "- conserva titoli, sottotitoli, elenchi puntati/numerati e didascalie utili allo studio come paragrafi separati;\n"
    "- riunisci le parole spezzate con il trattino a fine riga;\n"
    "- ignora numeri di pagina isolati, intestazioni ripetute del libro e margini tagliati fuori tema;\n"
    "- NON riassumere, NON commentare e NON inventare parole che non si vedono;\n"
    "- in 'titolo' metti il titolo principale visibile sulla pagina (oppure lascia vuoto se non c'è)."
)


# ---------------------------------------------------------------------------
# 6. Suddivisione di un testo lungo in sezioni (uno schema per sezione)
# ---------------------------------------------------------------------------

SECTIONS_SYSTEM = (
    "Ricevi i paragrafi numerati di un testo di studio (libro, dispensa, appunti). Per ogni paragrafo vedi "
    "l'inizio e quante parole contiene; i titoli sono segnati con [TITOLO].\n"
    "Dividi il testo in SEZIONI DI SIGNIFICATO, ciascuna adatta a diventare uno schema di studio da sola:\n"
    "- segui la struttura del testo: capitoli, paragrafi con titolo, lezioni; dove non ci sono titoli, i cambi di argomento;\n"
    "- una sezione inizia SEMPRE all'inizio di un argomento (di solito su un titolo) e comprende tutto l'argomento, "
    "senza pezzi dell'argomento precedente o successivo;\n"
    "- se un capitolo è molto lungo, dividilo nei suoi sotto-argomenti; non unire argomenti diversi solo perché sono brevi;\n"
    "- non tagliare mai a un numero fisso di righe o di parole;\n"
    "- segna con 'salta' le parti che non sono contenuto da studiare (indice, bibliografia, avvisi, intestazioni ripetute);\n"
    "- per ogni sezione indica il numero del paragrafo da cui inizia e un titolo breve che dica l'argomento.\n"
    "Le sezioni sono in ordine e coprono tutto il testo: ognuna finisce dove inizia la successiva."
)

SECTION_PREVIEW_WORDS = 50     # dell'interno di un paragrafo basta l'inizio per capirne l'argomento


def sections_user(paragraphs: list[str], headings: list[bool]) -> str:
    lines = []
    for n, (text, is_heading) in enumerate(zip(paragraphs, headings)):
        words = text.split()
        preview = " ".join(words[:SECTION_PREVIEW_WORDS]) + (" …" if len(words) > SECTION_PREVIEW_WORDS else "")
        lines.append(f"[{n}]{' [TITOLO]' if is_heading else ''} ({len(words)} parole) {preview}")
    return "\n".join(lines)

