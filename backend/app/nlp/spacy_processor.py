"""
PROCESSORE MORFOSINTATTICO ITALIANO & CAVIARDAGE (`backend/app/nlp/spacy_processor.py`)
---------------------------------------------------------------------------------------
Implementa l'analisi morfosintattica Universal Dependencies (UD) descritta nelle
slide di NLP del corso (Prof. Gervasi) e applicata al Caviardage di Maria:

1. **Classi Chiuse (Closed Classes — svuotate nel Caviardage):**
   - `DET` (Articoli e determinanti: *il, lo, la, i, gli, le, un, una, questo, quello*)
   - `ADP` (Preposizioni semplici e articolate: *di, a, da, in, con, su, per, del, nel, al, dal...*)
   - `AUX` (Ausiliari e copule: *essere, avere, è, era, fu, sono, sia, stato, vennero...*)
   - `PRON` (Pronomi clitici, relativi e dimostrativi deboli: *ci, si, che, cui, quest'ultimo...*)
   - `CCONJ` / `SCONJ` (Congiunzioni: *e, ma, che, perché, nonostante, quindi, poiché...*)

2. **Classi Aperte (Open Classes — mantenute selettivamente nel Caviardage in base al profilo appreso):**
   - `PROPN` (Nomi propri / Autori / Opere: *Hegel, Ariosto, Tasso, Schnitzler, Freud*) -> `role="anchor"`
   - `NUM` (Date e secoli: *1474-1533, '400-'500, 1895-1939*) -> `role="anchor"`
   - `NOUN` + `ADJ` (Sintagmi nominali concettuali) -> `role="concept"` calibrati su `posRetentionRates` e `keptTokenRatio`
   - `VERB` (Distinzione morfologica fondamentale in Maria):
     * **Verbi finiti di supporto/collegamento** (*scrive, cercava, voleva, afferma, sostiene, consiste*) -> **eliminati** (`kept=False`);
     * **Participi (`VerbForm=Part`), Gerundi (`VerbForm=Ger`) e Infiniti (`VerbForm=Inf`)** (*regolato, discusso, criticato, rispettando, fuggire, emanciparsi*) -> **mantenuti** (`kept=True`) e usati come gancio per le **Domande-Trigger**.

3. **Memoria Episodica + Generalizzazione Data-Driven:**
   - Se un paragrafo corrisponde a una coppia `(Libro + Schema di Maria)` già caricata dall'utente (`matched_pair`),
     applica direttamente la maschera di Caviardage, le righe spaziali e le domande-trigger reali scritte da Maria.
   - Se il paragrafo appartiene a un testo nuovo mai visto prima, calcola uno score di mantenimento per ogni
     token basato sui tassi empirici `posRetentionRates`, `target_kept_ratio` e sui pattern di `triggerQuestionPatterns`
     appresi dai documenti caricati.
"""
from __future__ import annotations

import re
from collections import Counter
from dataclasses import dataclass
from typing import Any, Optional, Sequence

from ..schemas.study_schema import (
    CaviardageToken,
    ConceptCell,
    GraphEdge,
    GraphNode,
    GraphRepresentation,
    MariaRow,
    MariaSubRow,
    NodePosition,
    RightTarget,
    StudyBlock,
    TextVariants,
)
from ..schemas.style_dna import AlignedCaviardagePair

# ---------------------------------------------------------------------------
# Dizionari Lessicali e Morfologici UD per l'Italiano
# ---------------------------------------------------------------------------

ITALIAN_DETERMINERS = {
    "il", "lo", "la", "i", "gli", "le", "l'", "un", "uno", "una", "un'",
    "questo", "questa", "questi", "queste", "quello", "quella", "quelli", "quelle", "quel", "quell'",
    "alcuni", "alcune", "ogni", "qualche", "tutto", "tutta", "tutti", "tutte", "suo", "sua", "suoi", "sue",
    "loro", "proprio", "propria", "propri", "proprie", "stesso", "stessa", "stessi", "stesse",
}

ITALIAN_PREPOSITIONS = {
    "di", "a", "da", "in", "con", "su", "per", "tra", "fra", "contro", "verso", "presso", "secondo",
    "del", "dello", "della", "dei", "degli", "delle", "dell'",
    "al", "allo", "alla", "ai", "agli", "alle", "all'",
    "dal", "dallo", "dalla", "dai", "dagli", "dalle", "dall'",
    "nel", "nello", "nella", "nei", "negli", "nelle", "nell'",
    "sul", "sullo", "sulla", "sui", "sugli", "sulle", "sull'",
    "col", "coi", "pel",
}

ITALIAN_AUXILIARIES = {
    "è", "e'", "sono", "era", "erano", "fu", "furono", "sia", "siano", "fosse", "fossero",
    "essere", "stato", "stata", "stati", "state", "essendo",
    "ha", "hanno", "aveva", "avevano", "ebbe", "ebbero", "abbia", "abbiano", "avere", "avuto",
    "viene", "vengono", "venne", "vennero", "veniva", "venivano", "venuto",
    "può", "possono", "poteva", "potevano", "potesse", "potessero", "potere",
    "deve", "devono", "doveva", "dovevano", "dovere",
    "vuole", "vogliono", "voleva", "volevano", "volere",
}

# Verbi finiti "leggeri" o discorsivi che Maria cancella quasi sempre nel Caviardage
LIGHT_FINITE_VERBS = {
    "scrive", "scrisse", "cercava", "cerca", "trova", "trovano", "dice", "dicono", "parla", "parlano",
    "esprime", "muove", "afferma", "riguarda", "indica", "indicava", "appartiene", "avviene",
    "assistette", "assistiamo", "diventa", "diventano", "rappresenta", "riflettono", "propone",
    "trascorse", "nacquero", "diffusero", "uniscono", "sorgevano", "decide", "decise", "inizia",
}

ITALIAN_PRONOUNS = {
    "io", "tu", "lui", "lei", "esso", "essa", "noi", "voi", "essi", "esse", "egli", "ella",
    "mi", "ti", "ci", "vi", "si", "ne", "lo", "la", "li", "le", "gli",
    "che", "cui", "chi", "quale", "quali", "quanto", "quanta", "quanti", "quante",
    "quest'ultimo", "quest’ultimo", "quest'ultima", "ciò", "cio'", "qualcosa", "chiunque",
}

ITALIAN_CONJUNCTIONS = {
    "e", "ed", "o", "od", "ma", "però", "eppure", "bensì", "oppure", "ovvero", "ossia", "né", "ne'",
    "che", "perché", "poiché", "giacché", "siccome", "quando", "mentre", "se", "benché", "sebbene",
    "nonostante", "affinché", "cosicché", "finché", "quindi", "dunque", "perciò", "pertanto", "inoltre",
    "infatti", "tuttavia", "anche", "pure", "solo", "soltanto", "soprattutto", "invece", "altrimenti",
}

# Aggettivi generici che vengono sfoltiti per primi quando lo stile appreso è molto telegrafico
GENERIC_ADJECTIVES = {
    "grande", "grandi", "piccolo", "piccoli", "primo", "prima", "primi", "prime",
    "ultimo", "ultima", "ultimi", "ultime", "nuovo", "nuova", "nuovi", "nuove",
    "vario", "varia", "vari", "varie", "certo", "certa", "certi", "certe",
    "particolare", "particolari", "importante", "importanti", "possibile", "possibili",
    "vero", "vera", "veri", "vere", "proprio", "propria", "numerosi", "numerose",
}

# Dizionario base di sostituzioni simboliche usate da Maria (arricchito dinamicamente da `learn-style`)
DEFAULT_MARIA_SYMBOLS: dict[str, str] = {
    "più": "+",
    "non": "no",
    "uguale": "=",
    "coincide": "=",
    "equivale": "=",
    "diverso": "≠",
    "differente": "≠",
    "opposto": "≠",
    "contrario": "≠",
    "conseguenza": "→",
    "porta": "→",
    "quindi": "→",
    "per": "x",
    "duecento": "'200",
    "trecento": "'300",
    "quattrocento": "'400",
    "cinquecento": "'500",
    "seicento": "'600",
    "settecento": "'700",
    "ottocento": "'800",
    "novecento": "'900",
}


@dataclass
class AnalyzedToken:
    """Rappresentazione linguistica arricchita di un token (UD POS + Morfologia)."""

    index: int
    text: str
    clean_lower: str
    pos: str  # PROPN, NOUN, ADJ, VERB, AUX, ADV, NUM, DET, ADP, PRON, CCONJ, SCONJ, PUNCT
    verb_form: Optional[str] = None  # "Part" | "Ger" | "Inf" | "Fin"
    is_open_class: bool = False
    is_light_verb: bool = False


class SpacyItalianProcessor:
    """
    Analizzatore morfosintattico e generatore Caviardage / Griglia Maria.
    Carica `spaCy` se presente, altrimenti usa il motore UD italiano integrato.
    """

    def __init__(self) -> None:
        self._nlp = None
        self._spacy_loaded = False
        try:
            import spacy  # type: ignore

            for model_name in ("it_core_news_md", "it_core_news_sm"):
                try:
                    self._nlp = spacy.load(model_name)
                    self._spacy_loaded = True
                    break
                except Exception:
                    continue
        except ImportError:
            self._spacy_loaded = False

    @property
    def engine_name(self) -> str:
        return "spacy_it" if self._spacy_loaded else "ud_italian_rule_engine"

    def tokenize_and_tag(self, text: str) -> list[AnalyzedToken]:
        """
        Tokenizza il testo e assegna a ogni token il tag POS Universal Dependencies
        e i tratti morfologici (`VerbForm=Part|Ger|Inf|Fin`).
        """
        if self._spacy_loaded and self._nlp is not None:
            doc = self._nlp(text)
            tokens: list[AnalyzedToken] = []
            for idx, tok in enumerate(doc):
                if tok.is_space:
                    continue
                vf_list = tok.morph.get("VerbForm")
                vf = vf_list[0] if vf_list else None
                pos = tok.pos_
                clean_l = tok.text.lower().strip(".,;:!?\"'«»()[]")
                is_light = clean_l in LIGHT_FINITE_VERBS
                is_open = pos in {"PROPN", "NOUN", "ADJ", "NUM"} or (
                    pos in {"VERB", "ADV"} and not is_light
                )
                tokens.append(
                    AnalyzedToken(
                        index=idx,
                        text=tok.text,
                        clean_lower=clean_l,
                        pos=pos,
                        verb_form=vf,
                        is_open_class=is_open,
                        is_light_verb=is_light,
                    )
                )
            return tokens

        # Fallback nativo UD Italiano ad alta precisione (include numeri a 1-4+ cifre come "61", "18/19", "'800-'900")
        raw_tokens = re.findall(
            r"\(\d{1,2}/\d{1,2}/\d{2,4}\)|'\d{3}(?:-'\d{3})?|\d+(?:[./-]\d+)*|[A-Za-zÀ-ÖØ-öø-ÿ]+(?:'[A-Za-zÀ-ÖØ-öø-ÿ]+)?|[A-Za-zÀ-ÖØ-öø-ÿ]+'|[.,;:!?()\"«»—–-]",
            text,
        )
        analyzed: list[AnalyzedToken] = []
        for idx, raw in enumerate(raw_tokens):
            pos, vf = self._classify_italian_token(raw, idx, raw_tokens)
            clean_l = raw.lower().strip(".,;:!?\"'«»()[]")
            is_light = clean_l in LIGHT_FINITE_VERBS
            is_open = pos in {"PROPN", "NOUN", "ADJ", "NUM"} or (
                pos in {"VERB", "ADV"} and not is_light
            )
            analyzed.append(
                AnalyzedToken(
                    index=idx,
                    text=raw,
                    clean_lower=clean_l,
                    pos=pos,
                    verb_form=vf,
                    is_open_class=is_open,
                    is_light_verb=is_light,
                )
            )
        return analyzed

    def _classify_italian_token(
        self, token: str, idx: int, all_tokens: list[str]
    ) -> tuple[str, Optional[str]]:
        """Classificatore morfosintattico Universal Dependencies per la lingua italiana."""
        if re.fullmatch(r"[.,;:!?()\"«»—–-]+", token):
            return "PUNCT", None

        if re.fullmatch(r"('\d{3}(?:-'\d{3})?|\d+(?:[./-]\d+)*)", token):
            return "NUM", None

        lower = token.lower()
        prev_tok = all_tokens[idx - 1] if idx > 0 else "."

        # Gestione forme con apostrofo (es. "l'arte", "un'epoca", "dell'uomo")
        if "'" in lower or "’" in lower:
            parts = re.split(r"['’]", lower, maxsplit=1)
            prefix = parts[0]
            rest = parts[1] if len(parts) > 1 else ""
            if prefix in {"l", "un", "quest", "quell"} and not rest:
                return "DET", None
            if prefix in {"dell", "all", "dall", "nell", "sull"} and not rest:
                return "ADP", None
            if rest:
                if token[0].isupper() or rest[0].isupper():
                    return "PROPN", None
                return "NOUN", None

        if lower in ITALIAN_DETERMINERS:
            return "DET", None
        if lower in ITALIAN_PREPOSITIONS:
            return "ADP", None
        if lower in ITALIAN_AUXILIARIES:
            return "AUX", "Fin"
        if lower in ITALIAN_PRONOUNS:
            return "PRON", None
        if lower in ITALIAN_CONJUNCTIONS:
            return "CCONJ" if lower in {"e", "ed", "o", "ma", "però", "né"} else "SCONJ", None

        if lower in {"non", "più", "molto", "poco", "spesso", "sempre", "mai", "già", "ancora", "così", "bene", "male"} or lower.endswith("mente"):
            return "ADV", None

        is_sentence_start = idx == 0 or prev_tok in {".", "!", "?", ":", ";", "«", '"', "("}
        known_propn = {
            "hegel", "kant", "ariosto", "ludovico", "tasso", "torquato", "orlando", "furioso",
            "ferrara", "estensi", "este", "rinascimento", "umanesimo", "michelangelo", "david",
            "botticelli", "venere", "firenze", "medici", "guarino", "veronese", "quintiliano",
            "cicerone", "valla", "boiardo", "angelica", "rinaldo", "rugger", "ruggero", "bradamante",
            "atlante", "astolfo", "sacripante", "medoro", "cloridano", "baumgarten", "winckelmann",
            "schiller", "goethe", "schelling", "fichte", "platone", "aristotele", "italia", "europa",
            "schnitzler", "arthur", "hofmannsthal", "hugo", "freud", "vienna", "austria", "berlino",
            "kubrick", "busa", "roncaglia", "prensky", "bloch", "febvre", "wikipedia",
        }
        if lower in known_propn or (token[0].isupper() and not is_sentence_start and len(token) > 1):
            return "PROPN", None

        if lower.endswith(("ando", "endo", "endosi", "andosi")):
            return "VERB", "Ger"
        if lower.endswith(("are", "ere", "ire", "arsi", "ersi", "irsi", "arlo", "arla", "arli", "arle")) and len(lower) > 4:
            return "VERB", "Inf"
        if lower.endswith(("ato", "ata", "ati", "ate", "uto", "uta", "uti", "ute", "ito", "ita", "iti", "ite", "usso", "ussa", "ussi", "usse", "olto", "olta", "into", "inta")) and len(lower) > 4:
            return "VERB", "Part"
        if lower in LIGHT_FINITE_VERBS or lower.endswith(("ava", "avano", "eva", "evano", "iva", "ivano", "ò", "arono", "erono", "irono")):
            return "VERB", "Fin"

        if lower.endswith((
            "ico", "ica", "ici", "iche",
            "ale", "ali",
            "ile", "ili",
            "oso", "osa", "osi", "ose",
            "ivo", "iva", "ivi", "ive",
            "esco", "esca", "eschi", "esche",
            "ario", "aria", "ari", "arie",
            "ente", "enti", "ante", "anti",
            "iore", "iori", "issimo", "issima", "issimi", "issime",
        )) and len(lower) > 4:
            return "ADJ", None

        return "NOUN", None

    # -----------------------------------------------------------------------
    # Generazione Caviardage + Griglia Maria + Grafo
    # -----------------------------------------------------------------------

    def build_study_block_from_paragraph(
        self,
        paragraph: str,
        block_order: int,
        target_kept_ratio: float = 0.34,
        pos_retention_rates: Optional[dict[str, float]] = None,
        symbol_dict: Optional[dict[str, str]] = None,
        trigger_question_ratio: float = 0.70,
        user_keywords: Optional[list[str]] = None,
        matched_pair: Optional[AlignedCaviardagePair] = None,
        learned_triggers: Optional[Sequence[dict[str, str]]] = None,
    ) -> StudyBlock:
        """
        Trasforma un paragrafo in uno `StudyBlock` completo:
        - Se `matched_pair` è presente (il paragrafo corrisponde a un brano già schemizzato da Maria
          e caricato dall'utente, es. `Letteratura tedesca .pdf` + `Vuoto 12.pdf`), applica direttamente
          lo schema reale di Maria (`_build_block_from_aligned_pair`)!
        - Se il paragrafo appartiene a un testo nuovo non presente nell'archivio, calcola uno score
          di ritenzione continuo per ogni token basato sui tassi empirici `pos_retention_rates`,
          `target_kept_ratio` e `learned_triggers` appresi dai documenti caricati.
        """
        symbols = {**DEFAULT_MARIA_SYMBOLS, **(symbol_dict or {})}

        if matched_pair is not None:
            return self._build_block_from_aligned_pair(
                paragraph=paragraph,
                block_order=block_order,
                matched_pair=matched_pair,
                symbols=symbols,
            )

        block_id = f"block_{block_order:02d}"
        user_kw_set = {kw.lower().strip() for kw in (user_keywords or []) if kw.strip()}
        analyzed_tokens = self.tokenize_and_tag(paragraph)

        # 1. Identifica i segmenti di risposta nascosta (Domande-Trigger),
        #    arricchiti dai pattern di domande appresi dallo stile dell'utente (`learned_triggers`)
        trigger_spans = self._detect_trigger_question_spans(
            tokens=analyzed_tokens,
            learned_triggers=learned_triggers,
        )

        hidden_indices: set[int] = set()
        for span in trigger_spans:
            for i in range(span["start"], span["end"]):
                hidden_indices.add(i)

        # 2. Calcola per ogni token la decisione iniziale e uno score continuo guidato da `pos_retention_rates`
        pos_rates = pos_retention_rates or {}
        noun_rate = pos_rates.get("NOUN", 0.38)
        adj_rate = pos_rates.get("ADJ", 0.32)
        verb_rate = pos_rates.get("VERB", 0.22)
        propn_rate = pos_rates.get("PROPN", 0.55)
        adv_rate = pos_rates.get("ADV", 0.20)

        seen_lemmas: set[str] = set()
        token_scores: dict[int, float] = {}
        caviardage_tokens: list[CaviardageToken] = []
        anchor_found = False

        for tok in analyzed_tokens:
            t_id = f"b{block_order}_t{tok.index + 1}"
            lower = tok.clean_lower
            root5 = lower[:5] if len(lower) >= 5 else lower
            is_repeated = root5 in seen_lemmas and len(root5) >= 4
            if len(root5) >= 4:
                seen_lemmas.add(root5)

            sym_rep = symbols.get(lower)
            is_hidden = tok.index in hidden_indices

            # Calcolo score di importanza concettuale basato sul profilo appreso
            score = 0.0
            if is_hidden:
                kept = False
                score = -1.0
            elif any(uk in lower or lower in uk for uk in user_kw_set if len(lower) > 2):
                kept = True
                score = 1.0
            elif sym_rep is not None:
                kept = True
                score = 0.92
            elif tok.pos == "PUNCT":
                kept = tok.text in {'"', "«", "»", "(", ")"}
                score = 0.50 if kept else 0.0
            elif tok.pos in {"DET", "AUX", "PRON", "SCONJ"}:
                kept = False
                score = 0.0
            elif tok.pos == "ADP":
                next_pos = analyzed_tokens[tok.index + 1].pos if tok.index + 1 < len(analyzed_tokens) else ""
                kept = lower in {"con", "nel", "contro", "per"} and next_pos in {"PROPN", "NUM"}
                score = 0.55 if kept else 0.0
            elif tok.pos == "CCONJ":
                prev_pos = analyzed_tokens[tok.index - 1].pos if tok.index > 0 else ""
                next_pos = analyzed_tokens[tok.index + 1].pos if tok.index + 1 < len(analyzed_tokens) else ""
                kept = (lower == "e" and prev_pos == "ADJ" and next_pos == "ADJ") or (
                    lower == "ma" and next_pos in {"NOUN", "ADJ"}
                )
                score = 0.45 if kept else 0.0
            elif tok.pos == "PROPN":
                kept = True
                score = 0.85 + 0.15 * propn_rate - (0.15 if is_repeated else 0.0)
            elif tok.pos == "NUM":
                kept = True
                score = 0.88
            elif tok.pos == "VERB":
                if tok.verb_form in {"Part", "Ger", "Inf"} and not tok.is_light_verb:
                    kept = True
                    score = 0.72 + 0.25 * verb_rate
                elif tok.is_light_verb:
                    kept = False
                    score = 0.05
                else:
                    score = 0.35 + 0.50 * verb_rate - (0.10 if is_repeated else 0.0)
                    kept = score >= 0.52 and len(lower) >= 6
            elif tok.pos == "NOUN":
                pos_bonus = 0.12 if tok.index < 10 else 0.0
                rep_penalty = 0.22 if is_repeated else 0.0
                score = 0.48 + 0.45 * noun_rate + pos_bonus - rep_penalty
                kept = score >= 0.46
            elif tok.pos == "ADJ":
                gen_penalty = 0.25 if lower in GENERIC_ADJECTIVES else 0.0
                rep_penalty = 0.18 if is_repeated else 0.0
                score = 0.40 + 0.48 * adj_rate - gen_penalty - rep_penalty
                kept = score >= 0.45
            elif tok.pos == "ADV":
                score = 0.30 + 0.50 * adv_rate
                kept = (lower in {"molto", "spesso", "insieme", "contro", "solo"} and score >= 0.38) or sym_rep is not None
            else:
                kept = False
                score = 0.0

            token_scores[tok.index] = score

            role: Optional[str] = None
            if kept:
                if not anchor_found and tok.pos in {"PROPN", "NUM", "NOUN"} and tok.index < max(8, len(analyzed_tokens) // 3):
                    role = "anchor"
                    if tok.pos in {"PROPN", "NOUN"}:
                        anchor_found = True
                elif tok.index >= int(len(analyzed_tokens) * 0.65):
                    role = "target"
                else:
                    role = "concept"

            caviardage_tokens.append(
                CaviardageToken(
                    id=t_id,
                    text=tok.text,
                    kept=kept,
                    pos=tok.pos,
                    role=role,
                    symbolReplacement=sym_rep,
                    isHiddenAnswer=True if is_hidden else None,
                )
            )

        # 3. Calibrazione dinamica della densità su TUTTE le classi aperte (`ADV`, `VERB`, `ADJ`, `NOUN`)
        #    così che variazioni di `target_kept_ratio` e `pos_retention_rates` producano schemi
        #    visibilmente più telegrafici o più densi a seconda degli appunti caricati!
        effective_target = max(0.20, min(0.56, target_kept_ratio))
        word_indices = [i for i, t in enumerate(caviardage_tokens) if t.pos != "PUNCT"]
        if word_indices:
            target_kept_count = max(4, int(round(len(word_indices) * effective_target)))
            currently_kept = [
                i for i in word_indices
                if caviardage_tokens[i].kept
            ]
            if len(currently_kept) > target_kept_count:
                # Ordina i token tenuti dal meno importante al più importante secondo il profilo appreso
                prunable = [
                    i for i in currently_kept
                    if caviardage_tokens[i].role != "anchor"
                    and not caviardage_tokens[i].symbolReplacement
                    and caviardage_tokens[i].pos in {"ADV", "VERB", "ADJ", "NOUN", "CCONJ", "ADP"}
                ]
                prunable.sort(key=lambda idx: (token_scores.get(idx, 0.5), -idx))
                to_remove = len(currently_kept) - target_kept_count
                for idx in prunable[:to_remove]:
                    caviardage_tokens[idx].kept = False
                    caviardage_tokens[idx].role = None

        # 4. Costruisci la Griglia a 3 colonne (`MariaRow` + `subRows` a gradini)
        maria_row = self._build_maria_row_from_tokens(
            paragraph=paragraph,
            analyzed_tokens=analyzed_tokens,
            caviardage_tokens=caviardage_tokens,
            trigger_spans=trigger_spans,
            trigger_question_ratio=trigger_question_ratio,
        )

        # 5. Costruisci il Grafo a Nodi (`GraphRepresentation`) sincronizzato
        graph_rep = self._build_graph_from_maria_row(block_order, maria_row)

        return StudyBlock(
            id=block_id,
            order=block_order,
            sourceParagraph=paragraph,
            caviardageTokens=caviardage_tokens,
            mariaRow=maria_row,
            graphRepresentation=graph_rep,
        )

    def _build_block_from_aligned_pair(
        self,
        paragraph: str,
        block_order: int,
        matched_pair: AlignedCaviardagePair,
        symbols: dict[str, str],
    ) -> StudyBlock:
        """
        Costruisce uno `StudyBlock` applicando direttamente lo schema reale fatto da Maria
        (`matched_pair.userSchemaRaw`, `matched_pair.keptWords`, `matched_pair.triggerQuestionsDetected`)
        al paragrafo corrispondente.
        """
        block_id = f"block_{block_order:02d}"
        analyzed_tokens = self.tokenize_and_tag(paragraph)

        # Costruisci il bag delle parole che Maria ha effettivamente mantenuto in questo paragrafo
        kept_bag: Counter[str] = Counter(
            w.lower().strip(".,;:!?\"'«»()[]•-") for w in matched_pair.keptWords if w.strip()
        )
        kept_roots: Counter[str] = Counter(
            w[:5] for w in kept_bag.keys() if len(w) >= 5
        )
        pair_symbols = {**symbols, **(matched_pair.symbolReplacementsDetected or {})}

        # Individua i token che fanno parte delle risposte nascoste dalle domande-trigger di Maria
        hidden_words_set: set[str] = set()
        for trig in matched_pair.triggerQuestionsDetected:
            ans = trig.get("hiddenAnswer", "")
            for w in re.findall(r"[A-Za-zÀ-ÖØ-öø-ÿ0-9']+", ans.lower()):
                if len(w) >= 4:
                    hidden_words_set.add(w)

        caviardage_tokens: list[CaviardageToken] = []
        anchor_found = False

        for tok in analyzed_tokens:
            t_id = f"b{block_order}_t{tok.index + 1}"
            lower = tok.clean_lower
            sym_rep = matched_pair.symbolReplacementsDetected.get(lower) or (
                pair_symbols.get(lower) if pair_symbols.get(lower, "").lower() in kept_bag else None
            )

            is_kept = False
            if sym_rep is not None:
                is_kept = True
            elif kept_bag.get(lower, 0) > 0:
                is_kept = True
                kept_bag[lower] -= 1
                if len(lower) >= 5 and kept_roots.get(lower[:5], 0) > 0:
                    kept_roots[lower[:5]] -= 1
            elif len(lower) >= 5 and kept_roots.get(lower[:5], 0) > 0:
                is_kept = True
                kept_roots[lower[:5]] -= 1

            is_hidden = (not is_kept) and (lower in hidden_words_set)

            role: Optional[str] = None
            if is_kept:
                if not anchor_found and tok.pos in {"PROPN", "NUM", "NOUN"} and tok.index < max(8, len(analyzed_tokens) // 3):
                    role = "anchor"
                    anchor_found = True
                elif tok.index >= int(len(analyzed_tokens) * 0.65):
                    role = "target"
                else:
                    role = "concept"

            caviardage_tokens.append(
                CaviardageToken(
                    id=t_id,
                    text=tok.text,
                    kept=is_kept,
                    pos=tok.pos,
                    role=role,
                    symbolReplacement=sym_rep,
                    isHiddenAnswer=True if is_hidden else None,
                )
            )

        # Costruisci la MariaRow direttamente dalle righe dello schema di Maria (`userSchemaRaw`)
        maria_row = self._build_maria_row_from_raw_schema_text(
            raw_schema_text=matched_pair.userSchemaRaw,
            source_paragraph=paragraph,
            triggers_detected=matched_pair.triggerQuestionsDetected,
            fallback_kept_words=matched_pair.keptWords,
        )
        graph_rep = self._build_graph_from_maria_row(block_order, maria_row)

        return StudyBlock(
            id=block_id,
            order=block_order,
            sourceParagraph=paragraph,
            caviardageTokens=caviardage_tokens,
            mariaRow=maria_row,
            graphRepresentation=graph_rep,
        )

    def _build_maria_row_from_raw_schema_text(
        self,
        raw_schema_text: str,
        source_paragraph: str,
        triggers_detected: Sequence[dict[str, str]],
        fallback_kept_words: Sequence[str],
    ) -> MariaRow:
        """
        Trasforma il blocco di testo reale scritto da Maria (`userSchemaRaw`,es. i punti
        di `Vuoto 12.pdf` o `Vuoto 1.pdf`) in una `MariaRow` + `subRows` fedele all'originale.
        """
        lines = [
            ln.strip()
            for ln in raw_schema_text.splitlines()
            if ln.strip() and not re.fullmatch(r"\d+", ln.strip())
        ]
        if not lines:
            lines = [" ".join(fallback_kept_words[:8]) or source_paragraph[:60]]

        trig_idx = 0
        parsed_rows: list[dict[str, Any]] = []

        for ln in lines:
            clean_ln = re.sub(r"^[-•*→]+\s*", "", ln).strip()
            paren_m = re.search(r"([A-Za-zÀ-ÖØ-öø-ÿ0-9'+]+)?\s*(\([^()\n]+\))", clean_ln)
            is_date_paren = bool(paren_m and re.fullmatch(r"\(\s*\d[\d\s/.,-]*\)", paren_m.group(2)))

            has_trig = paren_m is not None and not is_date_paren
            line_no_trig = (
                clean_ln[: paren_m.start()] + " " + (paren_m.group(1) or "") + " " + clean_ln[paren_m.end() :]
                if has_trig and paren_m
                else clean_ln
            ).strip()

            cols = [c.strip() for c in re.split(r"\t+|\s{2,}|\s*→\s*", line_no_trig) if c.strip()]
            words = [w for w in line_no_trig.split() if w]

            if len(cols) >= 3:
                anchor = cols[0]
                center_kw = " ".join(cols[1:-1])
                right_kw = cols[-1]
            elif len(cols) == 2:
                anchor = cols[0]
                center_kw = cols[1]
                right_kw = cols[1]
            else:
                anchor = " ".join(words[:2]) if len(words) >= 2 else (words[0] if words else "Concetto")
                mid = max(2, (len(words) + 1) // 2)
                center_kw = " ".join(words[1:mid]) if len(words) > 2 else clean_ln
                right_kw = " ".join(words[mid:]) if len(words) > mid else center_kw

            operator = "→"
            if "≠" in clean_ln or " no " in f" {clean_ln.lower()} ":
                operator = "≠"
            elif "=" in clean_ln:
                operator = "="
            elif "+" in clean_ln:
                operator = "+"

            if has_trig and paren_m:
                hook_w = (paren_m.group(1) or "").strip()
                q_str = paren_m.group(2).strip()
                q_display = f"{hook_w} {q_str}".strip()
                ans_text = right_kw
                if trig_idx < len(triggers_detected):
                    ans_text = triggers_detected[trig_idx].get("hiddenAnswer") or right_kw
                    trig_idx += 1

                parsed_rows.append(
                    {
                        "anchor": anchor,
                        "operator": operator,
                        "center": ConceptCell(
                            activeLevel="keyword",
                            variants=TextVariants(
                                keyword=center_kw or anchor,
                                phrase=clean_ln,
                                full=source_paragraph,
                            ),
                        ),
                        "right": RightTarget(
                            isTriggerQuestion=True,
                            questionText=q_display,
                            answerVariants=TextVariants(
                                keyword=ans_text[:48] or right_kw,
                                phrase=ans_text or clean_ln,
                                full=source_paragraph,
                            ),
                            activeLevel="keyword",
                            isRevealed=False,
                        ),
                    }
                )
            else:
                parsed_rows.append(
                    {
                        "anchor": anchor,
                        "operator": operator,
                        "center": ConceptCell(
                            activeLevel="keyword",
                            variants=TextVariants(
                                keyword=center_kw or anchor,
                                phrase=clean_ln,
                                full=source_paragraph,
                            ),
                        ),
                        "right": RightTarget(
                            isTriggerQuestion=False,
                            questionText="",
                            answerVariants=TextVariants(
                                keyword=right_kw or center_kw,
                                phrase=clean_ln,
                                full=source_paragraph,
                            ),
                            activeLevel="keyword",
                            isRevealed=False,
                        ),
                    }
                )

        first = parsed_rows[0]
        sub_rows = [
            MariaSubRow(
                leftAnchor=pr["anchor"] or None,
                centerConcept=pr["center"],
                logicalOperator=pr["operator"],
                rightTarget=pr["right"],
            )
            for pr in parsed_rows[1:]
        ]

        return MariaRow(
            leftAnchor=first["anchor"] or "Concetto",
            centerConcept=first["center"],
            logicalOperator=first["operator"],
            rightTarget=first["right"],
            subRows=sub_rows,
        )

    def _detect_trigger_question_spans(
        self,
        tokens: list[AnalyzedToken],
        learned_triggers: Optional[Sequence[dict[str, str]]] = None,
    ) -> list[dict]:
        """
        Rileva nel paragrafo i complementi o le proposizioni da trasformare in Domande-Trigger
        nello stile di Maria, combinando i pattern morfosintattici UD con i pattern appresi
        dai documenti caricati dall'utente (`learned_triggers`, es. `(perchè?)`, `(cosa succede?)`,
        `(cioè?)`, `(visto come?)`, `(da cosa?)`, `(cosa?)`).
        """
        learned_q_set = {
            t.get("question", "").lower().strip()
            for t in (learned_triggers or [])
            if t.get("question")
        }
        uses_perche = any("perch" in q for q in learned_q_set)
        uses_cioe = any("cio" in q for q in learned_q_set)
        uses_visto = any("vist" in q or "come" in q for q in learned_q_set)

        spans: list[dict] = []
        n = len(tokens)
        i = 0
        while i < n - 2:
            tok = tokens[i]

            # Pattern A (Appreso da Letteratura Tedesca / Vuoto 12): Causale "perché / poiché / per far" -> "(perchè?)"
            if uses_perche and tok.clean_lower in {"perché", "poiché", "siccome"} and i > 1:
                end_idx = self._find_phrase_end(tokens, i + 1)
                if end_idx > i + 2:
                    hook_tok = tokens[i - 1]
                    answer_str = self._join_tokens(tokens[i:end_idx])
                    spans.append(
                        {
                            "hook_index": i - 1,
                            "hook_word": hook_tok.text,
                            "start": i,
                            "end": end_idx,
                            "question": "(perchè?)",
                            "answer": answer_str,
                        }
                    )
                    i = end_idx
                    continue

            # Pattern B (Appreso da Vuoto 12): Esplicativo "cioè / ovvero / ossia" -> "(cioè?)"
            if uses_cioe and tok.clean_lower in {"cioè", "ovvero", "ossia"} and i > 1:
                end_idx = self._find_phrase_end(tokens, i + 1)
                if end_idx > i + 2:
                    hook_tok = tokens[i - 1]
                    answer_str = self._join_tokens(tokens[i + 1 : end_idx])
                    spans.append(
                        {
                            "hook_index": i - 1,
                            "hook_word": hook_tok.text,
                            "start": i,
                            "end": end_idx,
                            "question": "(cioè?)",
                            "answer": answer_str,
                        }
                    )
                    i = end_idx
                    continue

            # Pattern C (Appreso da Vuoto 12): "visto come / considerato come / inteso come" -> "(visto come?)"
            if uses_visto and tok.clean_lower in {"visto", "vista", "considerato", "considerata", "inteso", "intesa"}:
                next_t = tokens[i + 1]
                if next_t.clean_lower == "come":
                    end_idx = self._find_phrase_end(tokens, i + 2)
                    if end_idx > i + 2:
                        answer_str = self._join_tokens(tokens[i + 1 : end_idx])
                        spans.append(
                            {
                                "hook_index": i,
                                "hook_word": tok.text,
                                "start": i + 1,
                                "end": end_idx,
                                "question": "(visto come?)",
                                "answer": answer_str,
                            }
                        )
                        i = end_idx
                        continue

            # Pattern 1: Participio + "da / dal / dalla / dai / dagli / dalle" + complemento
            if tok.pos == "VERB" and tok.verb_form == "Part":
                next_t = tokens[i + 1]
                if next_t.clean_lower in {"da", "dal", "dallo", "dalla", "dai", "dagli", "dalle", "dall'"}:
                    end_idx = self._find_phrase_end(tokens, i + 1)
                    if end_idx > i + 2:
                        has_person = any(t.pos == "PROPN" for t in tokens[i + 2 : end_idx])
                        q_text = "(da chi?)" if has_person else "(da cosa?)"
                        answer_str = self._join_tokens(tokens[i + 1 : end_idx])
                        spans.append(
                            {
                                "hook_index": i,
                                "hook_word": tok.text,
                                "start": i + 1,
                                "end": end_idx,
                                "question": q_text,
                                "answer": answer_str,
                            }
                        )
                        i = end_idx
                        continue

            # Pattern 2: Gerundio (es. "rispettando", "affermando", "creando") + oggetto diretto
            if tok.pos == "VERB" and tok.verb_form == "Ger":
                end_idx = self._find_phrase_end(tokens, i + 1)
                if end_idx > i + 2:
                    answer_str = self._join_tokens(tokens[i + 1 : end_idx])
                    spans.append(
                        {
                            "hook_index": i,
                            "hook_word": tok.text,
                            "start": i + 1,
                            "end": end_idx,
                            "question": "(cosa?)",
                            "answer": answer_str,
                        }
                    )
                    i = end_idx
                    continue

            # Pattern 3: Sostantivo/Participio d'azione + "al / alla / contro / verso / per" + complemento
            if tok.clean_lower in {
                "attacchi", "critiche", "opposizione", "destinata", "destinato",
                "legato", "legata", "superiore", "inferiore", "interesse", "ricerca",
                "compito", "missione", "reazione", "contrapposizione", "relazione",
            }:
                for j in range(i + 1, min(n - 1, i + 4)):
                    prep = tokens[j].clean_lower
                    if prep in {"al", "allo", "alla", "ai", "agli", "alle", "all'", "a", "contro", "verso", "per", "della", "del", "dell'", "con"}:
                        end_idx = self._find_phrase_end(tokens, j)
                        if end_idx > j + 1:
                            if prep.startswith("contr"):
                                q_text = "(contro cosa?)"
                            elif prep == "con":
                                q_text = "(con chi?)"
                            elif prep == "per":
                                q_text = "(perchè?)" if uses_perche else "(per cosa?)"
                            elif prep.startswith("d"):
                                q_text = "(di cosa?)"
                            else:
                                q_text = "(a cosa?)"
                            answer_str = self._join_tokens(tokens[j:end_idx])
                            spans.append(
                                {
                                    "hook_index": j - 1,
                                    "hook_word": tokens[j - 1].text,
                                    "start": j,
                                    "end": end_idx,
                                    "question": q_text,
                                    "answer": answer_str,
                                }
                            )
                            i = end_idx
                            break
            i += 1

        return spans[:3]

    def _find_phrase_end(self, tokens: list[AnalyzedToken], start_idx: int) -> int:
        """Trova la fine di un sintagma nominale/preposizionale (fino a punteggiatura, congiunzione subordinante o nuovo verbo)."""
        n = len(tokens)
        idx = start_idx
        words_seen = 0
        while idx < n:
            t = tokens[idx]
            if t.pos in {"PUNCT", "SCONJ"}:
                break
            if words_seen >= 1 and t.pos in {"VERB", "AUX"}:
                break
            if words_seen >= 2 and t.pos == "CCONJ" and idx + 1 < n and tokens[idx + 1].pos in {"VERB", "AUX"}:
                break
            if words_seen >= 6:
                break
            words_seen += 1
            idx += 1
        return idx

    @staticmethod
    def _join_tokens(tokens: list[AnalyzedToken]) -> str:
        out = " ".join(t.text for t in tokens)
        out = re.sub(r"\s+([.,;:!?)])", r"\1", out)
        out = re.sub(r"(['’])\s+", r"\1", out)
        return out.strip()

    def _build_maria_row_from_tokens(
        self,
        paragraph: str,
        analyzed_tokens: list[AnalyzedToken],
        caviardage_tokens: list[CaviardageToken],
        trigger_spans: list[dict],
        trigger_question_ratio: float,
    ) -> MariaRow:
        """
        Costruisce la `MariaRow` (e le `subRows` a gradini se il paragrafo ha più frasi)
        usando esattamente i token sopravvissuti al Caviardage, così le 3 viste sono
        perfettamente coerenti tra loro.
        """
        sentences = [s.strip() for s in re.split(r"(?<=[.!?])\s+", paragraph) if s.strip()]
        if not sentences:
            sentences = [paragraph]

        sentence_rows: list[dict] = []
        tok_cursor = 0
        total_toks = len(caviardage_tokens)

        for sent in sentences:
            sent_word_count = len(re.findall(r"\S+", sent))
            end_cursor = min(total_toks, tok_cursor + max(4, int(sent_word_count * 1.25)))
            for k in range(tok_cursor, min(total_toks, tok_cursor + sent_word_count + 8)):
                if caviardage_tokens[k].text in {".", "!", "?"}:
                    end_cursor = k + 1
                    break

            sent_cav = caviardage_tokens[tok_cursor:end_cursor]
            sent_ana = analyzed_tokens[tok_cursor:end_cursor]

            sent_trigger = next(
                (sp for sp in trigger_spans if tok_cursor <= sp["hook_index"] < end_cursor),
                None,
            )

            row_data = self._sentence_to_columns(sent, sent_ana, sent_cav, sent_trigger, trigger_question_ratio)
            sentence_rows.append(row_data)
            tok_cursor = end_cursor
            if tok_cursor >= total_toks:
                break

        first = sentence_rows[0]
        sub_rows: list[MariaSubRow] = []
        for sr in sentence_rows[1:]:
            sub_rows.append(
                MariaSubRow(
                    leftAnchor=sr["anchor"] or None,
                    centerConcept=sr["center"],
                    logicalOperator=sr["operator"],
                    rightTarget=sr["right"],
                )
            )

        return MariaRow(
            leftAnchor=first["anchor"] or "Concetto chiave",
            centerConcept=first["center"],
            logicalOperator=first["operator"],
            rightTarget=first["right"],
            subRows=sub_rows,
        )

    def _sentence_to_columns(
        self,
        sentence: str,
        ana_tokens: list[AnalyzedToken],
        cav_tokens: list[CaviardageToken],
        trigger_span: Optional[dict],
        trigger_question_ratio: float,
    ) -> dict:
        """Converte una singola frase nei 3 elementi della riga di Maria (Ancora | Concetto | Target)."""
        kept_display = [
            (t.symbolReplacement if t.symbolReplacement else t.text)
            for t in cav_tokens
            if t.kept and t.pos != "PUNCT"
        ]
        if not kept_display:
            kept_display = [t.text for t in cav_tokens if t.pos in {"PROPN", "NOUN", "ADJ"}][:5]

        anchor_parts: list[str] = []
        concept_start_idx = 0
        for idx, (at, ct) in enumerate(zip(ana_tokens, cav_tokens)):
            if idx > 6:
                break
            if at.pos in {"PROPN", "NUM"} or ct.text in {"(", ")"}:
                anchor_parts.append(ct.symbolReplacement or ct.text)
                concept_start_idx = idx + 1
            elif anchor_parts and at.pos == "ADP" and at.clean_lower in {"di", "da", "del", "d'"}:
                anchor_parts.append(ct.text)
                concept_start_idx = idx + 1
            elif anchor_parts:
                break

        if not anchor_parts:
            for idx, (at, ct) in enumerate(zip(ana_tokens, cav_tokens)):
                if ct.kept and at.pos in {"PROPN", "NOUN", "NUM"}:
                    anchor_parts.append(ct.symbolReplacement or ct.text)
                    concept_start_idx = idx + 1
                    break

        anchor_str = " ".join(anchor_parts).replace("( ", "(").replace(" )", ")").strip()

        remaining_kept = [
            (ct.symbolReplacement if ct.symbolReplacement else ct.text)
            for ct in cav_tokens[concept_start_idx:]
            if ct.kept and ct.pos != "PUNCT"
        ]

        operator = "→"
        if "≠" in remaining_kept or "no" in remaining_kept:
            operator = "≠"
        elif "=" in remaining_kept:
            operator = "="
        elif "+" in remaining_kept:
            operator = "+"

        if trigger_span is not None:
            center_kw = " ".join(remaining_kept[:4]) if remaining_kept else anchor_str
            center_phrase = " ".join(remaining_kept) if remaining_kept else sentence[:70]
            ans_full = trigger_span["answer"]
            ans_kw_tokens = [
                t.text
                for t in self.tokenize_and_tag(ans_full)
                if t.pos in {"PROPN", "NOUN", "ADJ", "NUM"}
            ]
            ans_kw = " ".join(ans_kw_tokens[:4]) if ans_kw_tokens else ans_full

            return {
                "anchor": anchor_str,
                "operator": operator,
                "center": ConceptCell(
                    activeLevel="keyword",
                    variants=TextVariants(
                        keyword=center_kw,
                        phrase=center_phrase,
                        full=sentence,
                    ),
                ),
                "right": RightTarget(
                    isTriggerQuestion=True,
                    questionText=f"{trigger_span['hook_word']} {trigger_span['question']}".strip(),
                    answerVariants=TextVariants(
                        keyword=ans_kw,
                        phrase=ans_full,
                        full=ans_full,
                    ),
                    activeLevel="keyword",
                    isRevealed=False,
                ),
            }

        mid = max(1, len(remaining_kept) // 2)
        center_tokens = remaining_kept[:mid]
        right_tokens = remaining_kept[mid:] or remaining_kept[-2:]

        center_kw = " ".join(center_tokens[:4]) or anchor_str
        right_kw = " ".join(right_tokens[:4]) or center_kw

        use_question = trigger_question_ratio >= 0.55 and len(right_tokens) >= 2
        q_label = "(quale?)" if any(t.pos == "ADJ" for t in ana_tokens[-4:]) else "(cosa?)"

        return {
            "anchor": anchor_str,
            "operator": operator,
            "center": ConceptCell(
                activeLevel="keyword",
                variants=TextVariants(
                    keyword=center_kw,
                    phrase=" ".join(center_tokens) or center_kw,
                    full=sentence,
                ),
            ),
            "right": RightTarget(
                isTriggerQuestion=use_question,
                questionText=q_label if use_question else "",
                answerVariants=TextVariants(
                    keyword=right_kw,
                    phrase=" ".join(right_tokens) or right_kw,
                    full=sentence,
                ),
                activeLevel="keyword",
                isRevealed=False,
            ),
        }

    def _build_graph_from_maria_row(self, block_order: int, row: MariaRow) -> GraphRepresentation:
        """Costruisce la vista a nodi `@xyflow/react` sincronizzata con la `MariaRow`."""
        b_prefix = f"b{block_order}"
        nodes: list[GraphNode] = [
            GraphNode(
                id=f"{b_prefix}_n_anchor",
                kind="anchor",
                activeLevel="keyword",
                variants=TextVariants(
                    keyword=row.leftAnchor,
                    phrase=row.leftAnchor,
                    full=row.leftAnchor,
                ),
                position=NodePosition(x=30.0, y=60.0),
            ),
            GraphNode(
                id=f"{b_prefix}_n_concept",
                kind="concept",
                activeLevel=row.centerConcept.activeLevel,
                variants=row.centerConcept.variants,
                position=NodePosition(x=290.0, y=60.0),
            ),
            GraphNode(
                id=f"{b_prefix}_n_target",
                kind="question" if row.rightTarget.isTriggerQuestion else "concept",
                activeLevel=row.rightTarget.activeLevel,
                variants=row.rightTarget.answerVariants,
                questionText=row.rightTarget.questionText if row.rightTarget.isTriggerQuestion else None,
                isRevealed=row.rightTarget.isRevealed,
                position=NodePosition(x=570.0, y=60.0),
            ),
        ]
        edges: list[GraphEdge] = [
            GraphEdge(
                id=f"{b_prefix}_e1",
                source=f"{b_prefix}_n_anchor",
                target=f"{b_prefix}_n_concept",
                label="",
            ),
            GraphEdge(
                id=f"{b_prefix}_e2",
                source=f"{b_prefix}_n_concept",
                target=f"{b_prefix}_n_target",
                label=row.logicalOperator,
            ),
        ]

        for idx, sub in enumerate(row.subRows, start=1):
            y_pos = 60.0 + idx * 120.0
            c_id = f"{b_prefix}_sub{idx}_c"
            t_id = f"{b_prefix}_sub{idx}_t"
            nodes.append(
                GraphNode(
                    id=c_id,
                    kind="concept",
                    activeLevel=sub.centerConcept.activeLevel,
                    variants=sub.centerConcept.variants,
                    position=NodePosition(x=290.0, y=y_pos),
                )
            )
            nodes.append(
                GraphNode(
                    id=t_id,
                    kind="question" if sub.rightTarget.isTriggerQuestion else "concept",
                    activeLevel=sub.rightTarget.activeLevel,
                    variants=sub.rightTarget.answerVariants,
                    questionText=sub.rightTarget.questionText if sub.rightTarget.isTriggerQuestion else None,
                    isRevealed=sub.rightTarget.isRevealed,
                    position=NodePosition(x=570.0, y=y_pos),
                )
            )
            edges.append(
                GraphEdge(
                    id=f"{b_prefix}_sub{idx}_e1",
                    source=f"{b_prefix}_n_anchor",
                    target=c_id,
                    label="",
                )
            )
            edges.append(
                GraphEdge(
                    id=f"{b_prefix}_sub{idx}_e2",
                    source=c_id,
                    target=t_id,
                    label=sub.logicalOperator,
                )
            )

        return GraphRepresentation(nodes=nodes, edges=edges)
