"""
ALLINEATORE AUTOMATICO CAVIARDAGE (`backend/app/nlp/caviardage_aligner.py`)
---------------------------------------------------------------------------
Cuore dell'apprendimento dello stile personale (Fase 1 richiesta da Elio):
Dato in input:
  1. `original_text`: il testo integrale degli appunti/libro (es. `estetica.pdf`, `Letteratura tedesca .pdf`);
  2. `user_schema_text`: lo schema Caviardage/Spaziale fatto dallo studente (es. `Vuoto 1.pdf`, `Vuoto 12.pdf`);

questo modulo:
- Allinea automaticamente ogni paragrafo del testo originale con tutti i blocchi/righe corrispondenti dello schema
  (allineamento **Many-to-One monotono**, fondamentale perché Maria spesso spezza un singolo paragrafo di appunti
  in 3-6 righe puntate separate da righe vuote, come in `Vuoto 12.pdf`);
- Ricostruisce parola per parola la **maschera di Caviardage** (quali parole l'utente ha tenuto e quali ha cancellato);
- Calcola le probabilità empiriche di mantenimento per ogni categoria grammaticale UD (`PROPN`, `NOUN`, `ADJ`, `VERB`, `DET`, `ADP`, `AUX`...);
- Estrae il dizionario di simboli/abbreviazioni usato dallo studente (`più -> +`, `non -> no`, `Cinquecento -> '500`...);
- Rileva tutte le **Domande-Trigger** tra parentesi usate da Maria: sia quelle col `?` (`(da cosa?)`, `(perchè?)`, `(cosa succede?)`,
  `(visto come?)`, `(sotto testo? )`), sia quelle coi puntini o parole-chiave (`(compito..)`, `(relazione con Freud..)`,
  `(fuggire)`, `(nome opera)`, `(cosa accade il 30)`).
"""
from __future__ import annotations

import re
from collections import Counter, defaultdict
from datetime import datetime, timezone
from typing import Optional, Sequence

from ..schemas.study_schema import (
    ConceptCell,
    MariaRow,
    MariaSubRow,
    RightTarget,
    TextVariants,
)
from ..schemas.style_dna import (
    AlignedCaviardagePair,
    CaviardageStyleAnalysis,
    FewShotExample,
    StyleProfile,
)
from .pdf_parser import split_into_paragraphs, split_schema_into_blocks
from .readability import calculate_gulpease
from .spacy_processor import DEFAULT_MARIA_SYMBOLS, SpacyItalianProcessor

try:
    from rapidfuzz import fuzz  # type: ignore

    HAS_RAPIDFUZZ = True
except ImportError:
    HAS_RAPIDFUZZ = False


# Pattern che identifica tutte le Domande-Trigger e i prompt di richiamo attivo tra parentesi usati da Maria
TRIGGER_PAREN_REGEX = re.compile(
    r"([A-Za-zÀ-ÖØ-öø-ÿ0-9'+]+)?\s*"
    r"(\("
    r"(?:[^()\n]*\?[^()\n]*|"
    r"[^()\n]*\.\.[^()\n]*|"
    r"\s*(?:cosa|che|chi|come|dove|quando|perch[eé]|qual['\s]?[eè]?|quali?|quanto|"
    r"da\s+\w+|a\s+\w+|in\s+\w+|con\s+\w+|contro\s+\w+|verso\s+\w+|"
    r"visto\b[^()\n]*|cio[eè]\b[^()\n]*|compito\b[^()\n]*|missione\b[^()\n]*|"
    r"relazione\b[^()\n]*|contrapposizione\b[^()\n]*|reazione\b[^()\n]*|"
    r"nome\s+opera|fuggire|rimanere|doppio|lavoro|scena\b[^()\n]*|quindi)"
    r"[^()\n]*)"
    r"\))",
    flags=re.IGNORECASE,
)


class CaviardageAligner:
    """Allinea `(Testo Originale, Schema Caviardage Utente)` ed estrae lo `StyleProfile` empirico."""

    def __init__(self, processor: Optional[SpacyItalianProcessor] = None) -> None:
        self.processor = processor or SpacyItalianProcessor()

    def analyze_multiple_pairs(
        self,
        document_pairs: Sequence[dict[str, str]],
        existing_profile: Optional[StyleProfile] = None,
    ) -> CaviardageStyleAnalysis:
        """
        Allinea separatamente ogni coppia di documenti `(originalText, userSchemaText)` caricata
        dall'utente (evitando contaminazioni incrociate tra libri diversi, es. Ariosto vs Letteratura Tedesca)
        e poi aggrega tutte le coppie di paragrafi allineate in un unico `CaviardageStyleAnalysis`.
        """
        all_aligned_pairs: list[AlignedCaviardagePair] = []
        total_paragraphs = 0
        corpus_names: list[str] = []

        for doc_idx, item in enumerate(document_pairs):
            orig_text = item.get("originalText", "")
            schema_text = item.get("userSchemaText", "")
            c_name = item.get("corpusName") or f"Coppia_{doc_idx + 1}"
            corpus_names.append(c_name)

            paragraphs = split_into_paragraphs(orig_text, min_chars=40)
            schema_blocks = split_schema_into_blocks(schema_text)
            total_paragraphs += len(paragraphs)

            doc_pairs = self.align_paragraphs_with_schema(
                paragraphs=paragraphs,
                schema_blocks=schema_blocks,
                pair_id_prefix=f"d{doc_idx + 1}_p",
            )
            all_aligned_pairs.extend(doc_pairs)

        combined_name = " | ".join(corpus_names) if corpus_names else "Appunti Maria — Caviardage"
        return self._build_analysis_from_aligned_pairs(
            aligned_pairs=all_aligned_pairs,
            total_paragraphs=total_paragraphs,
            corpus_name=combined_name,
            existing_profile=existing_profile,
        )

    def analyze_and_learn_style(
        self,
        original_text: str,
        user_schema_text: str,
        corpus_name: str = "Appunti Maria — Caviardage",
        existing_profile: Optional[StyleProfile] = None,
    ) -> CaviardageStyleAnalysis:
        """
        Esegue la pipeline completa di allineamento ed estrazione dello stile Caviardage
        a partire da una singola coppia `(original_text, user_schema_text)`.
        """
        paragraphs = split_into_paragraphs(original_text, min_chars=40)
        schema_blocks = split_schema_into_blocks(user_schema_text)
        aligned_pairs = self.align_paragraphs_with_schema(paragraphs, schema_blocks)

        return self._build_analysis_from_aligned_pairs(
            aligned_pairs=aligned_pairs,
            total_paragraphs=len(paragraphs),
            corpus_name=corpus_name,
            existing_profile=existing_profile,
        )

    def _build_analysis_from_aligned_pairs(
        self,
        aligned_pairs: list[AlignedCaviardagePair],
        total_paragraphs: int,
        corpus_name: str,
        existing_profile: Optional[StyleProfile] = None,
    ) -> CaviardageStyleAnalysis:
        """Aggrega statistiche UD, simboli, domande-trigger e Few-Shot da una lista di `AlignedCaviardagePair`."""
        kept_pos_total: Counter[str] = Counter()
        deleted_pos_total: Counter[str] = Counter()
        symbol_counts: Counter[str] = Counter()
        learned_symbols: dict[str, str] = dict(DEFAULT_MARIA_SYMBOLS)
        all_triggers: list[dict[str, str]] = []

        for pair in aligned_pairs:
            for pos_tag, count in pair.keptPosCounts.items():
                kept_pos_total[pos_tag] += count
            for pos_tag, count in pair.deletedPosCounts.items():
                deleted_pos_total[pos_tag] += count
            for word, sym in pair.symbolReplacementsDetected.items():
                learned_symbols[word] = sym
                symbol_counts[sym] += 1
            all_triggers.extend(pair.triggerQuestionsDetected)

        # Calcola il tasso di mantenimento per ogni POS tag UD
        pos_retention_rates: dict[str, float] = {}
        all_pos_tags = set(kept_pos_total.keys()) | set(deleted_pos_total.keys())
        for tag in sorted(all_pos_tags):
            k = kept_pos_total[tag]
            d = deleted_pos_total[tag]
            total = k + d
            if total > 0:
                pos_retention_rates[tag] = round(k / float(total), 3)

        # Calcola il rapporto di parole mantenute (filtrando eventuali match parziali troppo bassi)
        valid_ratios = [p.keptTokenRatio for p in aligned_pairs if p.keptTokenRatio >= 0.12]
        if not valid_ratios and aligned_pairs:
            valid_ratios = [p.keptTokenRatio for p in aligned_pairs]

        raw_avg_ratio = (
            sum(valid_ratios) / float(len(valid_ratios))
            if valid_ratios
            else 0.32
        )
        # Mantieni il ratio in un intervallo realistico per il Caviardage (18% - 58%)
        avg_kept_ratio = round(max(0.18, min(0.58, raw_avg_ratio)), 3)

        pairs_with_triggers = sum(1 for p in aligned_pairs if p.triggerQuestionsDetected)
        trigger_ratio = (
            round(pairs_with_triggers / float(len(aligned_pairs)), 2) if aligned_pairs else 0.65
        )

        # Costruisci gli esempi Few-Shot strutturati (prendendo i migliori esempi distribuiti su tutti i documenti caricati)
        few_shot_examples: list[FewShotExample] = []
        now_iso = datetime.now(timezone.utc).isoformat()
        sorted_for_few_shot = sorted(
            aligned_pairs,
            key=lambda p: (len(p.triggerQuestionsDetected) > 0, p.similarityScore, p.keptTokenRatio),
            reverse=True,
        )
        for pair in sorted_for_few_shot[:24]:
            few_shot_examples.append(
                FewShotExample(
                    sourceParagraph=pair.sourceParagraph,
                    userRow=self._schema_block_to_maria_row(pair),
                    savedAt=now_iso,
                )
            )

        # Estrai le domande-trigger più frequenti per inserirle nelle regole esplicite
        top_trigger_questions = [
            q for q, _ in Counter(t.get("question", "") for t in all_triggers if t.get("question")).most_common(8)
        ]
        trigger_examples_str = ", ".join(top_trigger_questions[:6]) if top_trigger_questions else "(da cosa?), (cosa?), (perchè?), (cosa succede?)"

        learned_rules = [
            f"Svuotamento Caviardage: mantieni circa il {int(avg_kept_ratio * 100)}% delle parole del testo originale (elimina il {int((1 - avg_kept_ratio) * 100)}% di parole funzionali/discorsive).",
            "Elimina sistematicamente articoli (DET), preposizioni deboli (ADP), ausiliari (AUX) e verbi finiti di supporto (es. 'scrive', 'ci sono state', 'fu', 'cercava di').",
            f"Tassi empirici di mantenimento per categoria grammaticale: PROPN={int(pos_retention_rates.get('PROPN', 0.55)*100)}%, NOUN={int(pos_retention_rates.get('NOUN', 0.42)*100)}%, ADJ={int(pos_retention_rates.get('ADJ', 0.36)*100)}%, VERB={int(pos_retention_rates.get('VERB', 0.25)*100)}%.",
            "Sostituisci parole ricorrenti con simboli rapidi: 'più' -> '+', 'non' -> 'no', 'uguale' -> '=', 'diverso/opposto' -> '≠', 'Cinquecento' -> \"'500\".",
            f"Inserisci Domande-Trigger di richiamo attivo tra parentesi come: {trigger_examples_str}.",
        ]

        base = existing_profile or StyleProfile()
        merged_symbols = dict(base.symbolUsage)
        for sym, cnt in symbol_counts.items():
            merged_symbols[sym] = merged_symbols.get(sym, 0) + cnt

        updated_profile = StyleProfile(
            id=base.id or "style_maria_caviardage",
            name=f"Stile Caviardage ({corpus_name[:60]})",
            description=(
                f"Profilo appreso da {len(aligned_pairs)} blocchi allineati ({corpus_name}): "
                f"compressione Caviardage {int((1 - avg_kept_ratio) * 100)}%, "
                f"{len(all_triggers)} domande-trigger rilevate ({int(trigger_ratio * 100)}% dei paragrafi)."
            ),
            rules=learned_rules,
            preferredGranularity="telegraphic" if avg_kept_ratio <= 0.42 else "conceptual_phrases",
            symbolUsage=merged_symbols,
            keptTokenRatio=avg_kept_ratio,
            triggerQuestionRatio=max(0.45, trigger_ratio),
            fewShotExamples=few_shot_examples,
            diffHistory=base.diffHistory,
            updatedAt=now_iso,
        )

        return CaviardageStyleAnalysis(
            corpusName=corpus_name,
            totalParagraphsAnalyzed=total_paragraphs,
            alignedPairsCount=len(aligned_pairs),
            averageKeptTokenRatio=avg_kept_ratio,
            posRetentionRates=pos_retention_rates,
            learnedSymbolDictionary=learned_symbols,
            triggerQuestionPatterns=all_triggers,
            alignedExamples=aligned_pairs,
            updatedStyleProfile=updated_profile,
        )

    def align_paragraphs_with_schema(
        self,
        paragraphs: list[str],
        schema_blocks: list[str],
        min_similarity: float = 0.26,
        pair_id_prefix: str = "pair",
    ) -> list[AlignedCaviardagePair]:
        """
        Allineamento **Many-to-One con prior posizionale**:
        In molti schemi reali di Maria (es. `Vuoto 12.pdf` su `Letteratura tedesca .pdf`),
        un singolo paragrafo degli appunti viene spezzato da Maria in 3-6 blocchi/righe puntate.
        Questo metodo:
        1. Assegna ogni blocco dello schema al paragrafo originale che meglio lo contiene
           (tenendo conto della posizione relativa nel documento);
        2. Raggruppa tutti i blocchi dello schema che appartengono allo stesso paragrafo;
        3. Per i paragrafi ancora senza match, cerca il miglior blocco residuo.
        """
        if not paragraphs or not schema_blocks:
            return []

        num_p = len(paragraphs)
        num_b = len(schema_blocks)

        # Mappa: indice_paragrafo -> lista di (indice_blocco, similarity_score)
        para_to_blocks: dict[int, list[tuple[int, float]]] = defaultdict(list)
        assigned_blocks: set[int] = set()

        for b_idx, block in enumerate(schema_blocks):
            rel_b = b_idx / float(max(1, num_b - 1))
            best_p_idx = -1
            best_combined_score = 0.0
            best_raw_sim = 0.0

            for p_idx, paragraph in enumerate(paragraphs):
                rel_p = p_idx / float(max(1, num_p - 1))
                pos_dist = abs(rel_p - rel_b)
                # Prior posizionale morbido: favorisce i paragrafi nella stessa zona del PDF
                pos_bonus = max(0.0, 0.08 * (1.0 - min(1.0, pos_dist * 2.5)))
                raw_sim = self._compute_alignment_similarity(paragraph, block)
                combined = raw_sim + (pos_bonus if raw_sim >= 0.20 else 0.0)

                if combined > best_combined_score:
                    best_combined_score = combined
                    best_raw_sim = raw_sim
                    best_p_idx = p_idx

            if best_p_idx >= 0 and best_raw_sim >= min_similarity:
                para_to_blocks[best_p_idx].append((b_idx, best_raw_sim))
                assigned_blocks.add(b_idx)

        # Costruisci le coppie allineate nell'ordine dei paragrafi del testo originale
        aligned: list[AlignedCaviardagePair] = []
        for p_idx, paragraph in enumerate(paragraphs):
            matched_list = para_to_blocks.get(p_idx, [])
            if not matched_list:
                # Fallback: cerca un blocco non ancora assegnato con buona similarità
                best_b = -1
                best_s = 0.0
                for b_idx, block in enumerate(schema_blocks):
                    if b_idx in assigned_blocks:
                        continue
                    s = self._compute_alignment_similarity(paragraph, block)
                    if s > best_s:
                        best_s = s
                        best_b = b_idx
                if best_b >= 0 and best_s >= min_similarity:
                    matched_list = [(best_b, best_s)]
                    assigned_blocks.add(best_b)

            if not matched_list:
                continue

            matched_list.sort(key=lambda item: item[0])
            combined_schema_block = "\n".join(schema_blocks[b_idx] for b_idx, _ in matched_list)
            avg_sim = sum(s for _, s in matched_list) / float(len(matched_list))

            pair = self._analyze_single_aligned_pair(
                pair_id=f"{pair_id_prefix}_{len(aligned) + 1:02d}",
                similarity_score=round(avg_sim, 3),
                paragraph=paragraph,
                schema_block=combined_schema_block,
            )
            aligned.append(pair)

        return aligned

    def _compute_alignment_similarity(self, paragraph: str, schema_block: str) -> float:
        """
        Misura quanto un blocco dello schema di Maria è lo "svuotamento" di uno specifico paragrafo:
        calcola la percentuale di parole concettuali dello schema che compaiono nel paragrafo.
        """
        schema_without_questions = TRIGGER_PAREN_REGEX.sub(r"\1 ", schema_block)

        stop_q = {"cosa", "chi", "come", "quale", "quali", "dove", "perché", "perche", "quando", "cioè"}
        p_words = {
            w.lower()
            for w in re.findall(r"[A-Za-zÀ-ÖØ-öø-ÿ0-9']+", paragraph)
            if len(w) >= 3
        }
        s_words = [
            w.lower()
            for w in re.findall(r"[A-Za-zÀ-ÖØ-öø-ÿ0-9']+", schema_without_questions)
            if len(w) >= 3 and w.lower() not in stop_q
        ]
        if not p_words or not s_words:
            return 0.0

        matches = 0
        p_Wait_roots = {pw[:5] for pw in p_words if len(pw) >= 5}
        p_stripped = {pw.lstrip("'") for pw in p_words}

        for sw in s_words:
            if sw in p_words or sw.lstrip("'") in p_stripped:
                matches += 1
            elif len(sw) >= 5 and sw[:5] in p_Wait_roots:
                matches += 1

        containment_ratio = matches / float(len(s_words))

        if HAS_RAPIDFUZZ:
            rf_score = fuzz.token_set_ratio(paragraph.lower(), schema_without_questions.lower()) / 100.0
            return 0.70 * containment_ratio + 0.30 * rf_score

        return containment_ratio

    def _analyze_single_aligned_pair(
        self,
        pair_id: str,
        similarity_score: float,
        paragraph: str,
        schema_block: str,
    ) -> AlignedCaviardagePair:
        """
        Data una coppia allineata `(paragraph, schema_block)`:
        1. Allinea i token del paragrafo originale con quelli dello schema di Maria;
        2. Identifica le parole mantenute (`keptWords`) e quelle barrate/svuotate (`deletedWords`);
        3. Rileva i simboli usati (`+`, `no`, `'500`, `=`, `≠`, `→`) e tutte le domande-trigger
           (es. `(da cosa?)`, `(perchè?)`, `(cosa succede?)`, `(visto come?)`, `(compito..)`).
        """
        orig_tokens = self.processor.tokenize_and_tag(paragraph)

        # Estrai tutte le domande-trigger scritte da Maria nello schema
        trigger_matches = list(TRIGGER_PAREN_REGEX.finditer(schema_block))
        schema_clean = TRIGGER_PAREN_REGEX.sub(r"\1 ", schema_block)

        schema_words_lower = [
            w.lower().strip(".,;:!?\"'«»()[]•-")
            for w in re.findall(r"'\d{3}(?:-'\d{3})?|\d{2,4}(?:/\d{1,2})?|[A-Za-zÀ-ÖØ-öø-ÿ0-9']+|[+≠=→]", schema_clean)
            if w.strip(".,;:!?\"'«»()[]•-")
        ]
        schema_word_bag = Counter(schema_words_lower)
        schema_roots_bag: Counter[str] = Counter(
            w[:5] for w in schema_words_lower if len(w) >= 5
        )

        kept_words: list[str] = []
        deleted_words: list[str] = []
        kept_pos: Counter[str] = Counter()
        deleted_pos: Counter[str] = Counter()
        symbols_detected: dict[str, str] = {}

        for tok in orig_tokens:
            if tok.pos == "PUNCT":
                continue
            w_low = tok.clean_lower
            if not w_low:
                continue

            # Controlla se la parola è stata sostituita da un simbolo nello schema
            mapped_symbol = DEFAULT_MARIA_SYMBOLS.get(w_low)
            if mapped_symbol and mapped_symbol.lower() in schema_word_bag:
                kept_words.append(mapped_symbol)
                kept_pos[tok.pos] += 1
                symbols_detected[w_low] = mapped_symbol
                continue

            # Controlla se la parola compare nello schema di Maria (match esatto o radice morfologica >= 5 caratteri)
            is_kept = False
            if schema_word_bag.get(w_low, 0) > 0:
                is_kept = True
                schema_word_bag[w_low] -= 1
                if len(w_low) >= 5 and schema_roots_bag.get(w_low[:5], 0) > 0:
                    schema_roots_bag[w_low[:5]] -= 1
            elif len(w_low) >= 5 and schema_roots_bag.get(w_low[:5], 0) > 0:
                is_kept = True
                schema_roots_bag[w_low[:5]] -= 1

            if is_kept:
                kept_words.append(tok.text)
                kept_pos[tok.pos] += 1
            else:
                deleted_words.append(tok.text)
                deleted_pos[tok.pos] += 1

        # Ricostruisci per ogni domanda-trigger trovata nello schema quale parte del paragrafo originale nascondeva
        triggers_detected: list[dict[str, str]] = []
        for m in trigger_matches:
            hook_word = (m.group(1) or "").strip()
            question_str = m.group(2).strip()
            # Evita di classificare date pure come "(1895-1939)" come domande
            if re.fullmatch(r"\(\s*\d[\d\s/.,-]*\)", question_str):
                continue
            hidden_answer = self._find_hidden_answer_in_paragraph(paragraph, hook_word, question_str)
            triggers_detected.append(
                {
                    "hookWord": hook_word,
                    "question": question_str,
                    "hiddenAnswer": hidden_answer,
                }
            )

        total_words = max(1, len(kept_words) + len(deleted_words))
        kept_ratio = round(len(kept_words) / float(total_words), 3)

        return AlignedCaviardagePair(
            pairId=pair_id,
            similarityScore=similarity_score,
            sourceParagraph=paragraph,
            userSchemaRaw=schema_block,
            keptWords=kept_words,
            deletedWords=deleted_words,
            keptPosCounts=dict(kept_pos),
            deletedPosCounts=dict(deleted_pos),
            symbolReplacementsDetected=symbols_detected,
            triggerQuestionsDetected=triggers_detected,
            keptTokenRatio=kept_ratio,
            gulpeaseBefore=calculate_gulpease(paragraph),
            gulpeaseAfter=calculate_gulpease(schema_block),
        )

    @staticmethod
    def _find_hidden_answer_in_paragraph(paragraph: str, hook_word: str, question: str) -> str:
        """
        Trova nel paragrafo originale il complemento o la proposizione che Maria ha sostituito
        con la domanda-trigger (es. dopo `hook_word="regolato"` e `question="(da cosa?)"`,
        oppure `(perchè?)` -> proposizione causale con `perché / poiché / per`).
        """
        if hook_word and len(hook_word) >= 3:
            pattern = re.compile(
                rf"\b{re.escape(hook_word[:5])}[A-Za-zÀ-ÖØ-öø-ÿ]*\b\s+([^.,;!?]+)",
                flags=re.IGNORECASE,
            )
            match = pattern.search(paragraph)
            if match:
                return match.group(1).strip()

        q_clean = question.strip("().? ").lower()
        if q_clean.startswith("perch"):
            causal = re.search(r"\b(?:perché|poiché|siccome|in quanto|per\s+far)\b\s+([^.,;!?]+)", paragraph, flags=re.IGNORECASE)
            if causal:
                return causal.group(0).strip()
        if "cioè" in q_clean or "cioe" in q_clean:
            expl = re.search(r"(?:[:–—-]|cioè|ossia|ovvero)\s*([^.,;!?]+)", paragraph, flags=re.IGNORECASE)
            if expl:
                return expl.group(1).strip()

        first_prep = q_clean.split()[0] if q_clean else ""
        if first_prep in {"da", "a", "al", "alla", "contro", "per", "in", "con", "verso"}:
            prep_pattern = re.compile(
                rf"\b{first_prep}(?:l|llo|lla|i|gli|lle|ll')?\b\s+([^.,;!?]+)",
                flags=re.IGNORECASE,
            )
            match = prep_pattern.search(paragraph)
            if match:
                return f"{first_prep} {match.group(1).strip()}"

        # Fallback: restituisci l'ultima proposizione/complemento significativo del paragrafo
        clauses = [c.strip() for c in re.split(r"[.,;:–—-]+", paragraph) if len(c.strip()) > 10]
        return clauses[-1] if clauses else paragraph[:80]

    def _schema_block_to_maria_row(self, pair: AlignedCaviardagePair) -> MariaRow:
        """
        Converte una coppia allineata in un oggetto `MariaRow` completo (inclusi tutti i
        bullet/sotto-righe di `pair.userSchemaRaw` in `subRows`), preservando esattamente
        il testo e le domande-trigger scritte da Maria.
        """
        raw_lines = [
            ln.strip()
            for ln in pair.userSchemaRaw.splitlines()
            if ln.strip() and not re.fullmatch(r"\d+", ln.strip())
        ]
        if not raw_lines:
            raw_lines = [pair.userSchemaRaw.strip() or " ".join(pair.keptWords[:6])]

        parsed_rows = [self._parse_single_schema_line(ln, pair) for ln in raw_lines]
        first = parsed_rows[0]

        sub_rows: list[MariaSubRow] = []
        for pr in parsed_rows[1:]:
            sub_rows.append(
                MariaSubRow(
                    leftAnchor=pr["anchor"] or None,
                    centerConcept=pr["center"],
                    logicalOperator=pr["operator"],
                    rightTarget=pr["right"],
                )
            )

        return MariaRow(
            leftAnchor=first["anchor"] or (pair.keptWords[0] if pair.keptWords else "Tema"),
            centerConcept=first["center"],
            logicalOperator=first["operator"],
            rightTarget=first["right"],
            subRows=sub_rows,
        )

    def _parse_single_schema_line(self, line: str, pair: AlignedCaviardagePair) -> dict:
        """Converte una singola riga dello schema di Maria nelle 3 colonne `(anchor, center, right)`."""
        clean_line = re.sub(r"^[-•*→]+\s*", "", line).strip()

        # Controlla se la riga contiene una domanda-trigger di Maria
        trig_match = TRIGGER_PAREN_REGEX.search(clean_line)
        line_without_trig = TRIGGER_PAREN_REGEX.sub(r"\1 ", clean_line).strip()

        # Spezza su tabulazioni, doppi spazi o frecce/uguali
        cols = [c.strip() for c in re.split(r"\t+|\s{2,}|\s*→\s*", line_without_trig) if c.strip()]
        words = [w for w in line_without_trig.split() if w]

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
            center_kw = " ".join(words[1:mid]) if len(words) > 2 else clean_line
            right_kw = " ".join(words[mid:]) if len(words) > mid else center_kw

        operator = "→"
        if "≠" in clean_line or " no " in f" {clean_line.lower()} ":
            operator = "≠"
        elif "=" in clean_line:
            operator = "="
        elif "+" in clean_line:
            operator = "+"

        if trig_match:
            hook_w = (trig_match.group(1) or "").strip()
            q_str = trig_match.group(2).strip()
            q_display = f"{hook_w} {q_str}".strip()
            ans_text = self._find_hidden_answer_in_paragraph(pair.sourceParagraph, hook_w, q_str) or right_kw
            return {
                "anchor": anchor,
                "operator": operator,
                "center": ConceptCell(
                    activeLevel="keyword",
                    variants=TextVariants(
                        keyword=center_kw or anchor,
                        phrase=line_without_trig or clean_line,
                        full=pair.sourceParagraph,
                    ),
                ),
                "right": RightTarget(
                    isTriggerQuestion=True,
                    questionText=q_display,
                    answerVariants=TextVariants(
                        keyword=ans_text[:48],
                        phrase=ans_text,
                        full=ans_text,
                    ),
                    activeLevel="keyword",
                    isRevealed=False,
                ),
            }

        return {
            "anchor": anchor,
            "operator": operator,
            "center": ConceptCell(
                activeLevel="keyword",
                variants=TextVariants(
                    keyword=center_kw or anchor,
                    phrase=clean_line,
                    full=pair.sourceParagraph,
                ),
            ),
            "right": RightTarget(
                isTriggerQuestion=False,
                questionText="",
                answerVariants=TextVariants(
                    keyword=right_kw or center_kw,
                    phrase=clean_line,
                    full=pair.sourceParagraph,
                ),
                activeLevel="keyword",
                isRevealed=False,
            ),
        }
