"""
CLIENT LLM MODULARE CON SUPPORTO GOOGLE GEMINI (`backend/app/ai/llm_client.py`)
-------------------------------------------------------------------------------
Gestisce la generazione dello `StudySchema` combinando:
1. Memoria Episodica (`find_matching_aligned_pair`): se il paragrafo appartiene a un documento
   già schemizzato da Maria e caricato nell'archivio, applica direttamente lo schema di Maria;
2. Pre-analisi morfosintattica UD e Caviardage data-driven (`SpacyItalianProcessor`);
3. Selezione dinamica dei 3 esempi *Few-Shot* più simili (`SemanticExampleMatcher`);
4. Chiamata a **Google Gemini** (`gemini-2.5-flash` / `gemini-2.5-pro`) tramite:
   - SDK ufficiale `google-genai` (se installato nell'ambiente);
   - oppure chiamata HTTPS nativa (`urllib.request`) sia verso **Google AI Studio**
     (`generativelanguage.googleapis.com` per chiavi `AIzaSy...`) sia verso **Vertex AI Express**
     (`aiplatform.googleapis.com` per chiavi `AQ....`).
"""
from __future__ import annotations

import json
import re
import urllib.error
import urllib.request
from datetime import datetime, timezone
from typing import Optional, Sequence

from ..core.config import Settings, get_settings
from ..nlp.semantic_matcher import SemanticExampleMatcher
from ..nlp.spacy_processor import SpacyItalianProcessor
from ..schemas.study_schema import (
    CaviardageToken,
    ConceptCell,
    MariaRow,
    MariaSubRow,
    RightTarget,
    StudyBlock,
    StudySchema,
    TextVariants,
    ViewType,
)
from ..schemas.style_dna import AlignedCaviardagePair, CaviardageStyleAnalysis, StyleProfile
from .prompt_builder import build_caviardage_system_prompt, build_caviardage_user_prompt


class GeminiStudySchemaGenerator:
    """
    Generatore ibrido NLP + Google Gemini per creare nuovi schemi di studio
    a partire dallo stile Caviardage appreso dallo studente.
    """

    def __init__(
        self,
        settings: Optional[Settings] = None,
        processor: Optional[SpacyItalianProcessor] = None,
    ) -> None:
        self.settings = settings or get_settings()
        self.processor = processor or SpacyItalianProcessor()
        self.matcher = SemanticExampleMatcher()
        self.last_api_error: Optional[str] = None

    @property
    def active_mode(self) -> str:
        """Restituisce la modalità di generazione attiva ('gemini_api' oppure 'nlp_caviardage_engine')."""
        self.settings = get_settings()
        if self.settings.llm_provider == "gemini" and self.settings.is_gemini_configured:
            return f"gemini ({self.settings.gemini_model})"
        return f"nlp_caviardage_engine ({self.processor.engine_name})"

    def generate_study_schema(
        self,
        title: str,
        paragraphs: Sequence[str],
        style_profile: Optional[StyleProfile] = None,
        learned_analysis: Optional[CaviardageStyleAnalysis] = None,
        user_keywords: Optional[Sequence[Sequence[str]]] = None,
        source_document_id: Optional[str] = None,
        active_view: ViewType = "caviardage",
    ) -> StudySchema:
        """
        Genera uno `StudySchema` completo applicando lo stile Caviardage appreso:
        - Se un paragrafo ha un match diretto negli appunti di Maria già caricati (`matched_pair`),
          riproduce lo schema reale di Maria per quel paragrafo;
        - Sui paragrafi nuovi non visti, applica le probabilità `posRetentionRates`, `keptTokenRatio`,
          `triggerQuestionPatterns` e il raffinamento Few-Shot con Gemini.
        """
        self.settings = get_settings()
        self.last_api_error = None
        profile = style_profile or (
            learned_analysis.updatedStyleProfile if learned_analysis else StyleProfile()
        )
        pos_rates = learned_analysis.posRetentionRates if learned_analysis else None
        symbol_dict = learned_analysis.learnedSymbolDictionary if learned_analysis else None
        learned_triggers = learned_analysis.triggerQuestionPatterns if learned_analysis else None
        aligned_candidates: Sequence[AlignedCaviardagePair] = (
            learned_analysis.alignedExamples if learned_analysis else []
        )

        gemini_available = (
            self.settings.llm_provider == "gemini" and self.settings.is_gemini_configured
        )

        blocks: list[StudyBlock] = []
        for idx, raw_para in enumerate(paragraphs):
            para = raw_para.strip()
            if not para:
                continue
            block_order = len(blocks) + 1
            kw_for_para = (
                list(user_keywords[idx])
                if user_keywords and idx < len(user_keywords)
                else None
            )

            # Controlla se questo paragrafo appartiene a una coppia (Libro + Schema di Maria) già caricata
            matched_pair = self.matcher.find_matching_aligned_pair(
                query_paragraph=para,
                candidates=aligned_candidates,
                min_similarity=0.72,
            )

            # Costruisci il blocco con il motore morfosintattico (o da `matched_pair` se già presente in archivio)
            baseline_block = self.processor.build_study_block_from_paragraph(
                paragraph=para,
                block_order=block_order,
                target_kept_ratio=profile.keptTokenRatio,
                pos_retention_rates=pos_rates,
                symbol_dict=symbol_dict,
                trigger_question_ratio=profile.triggerQuestionRatio,
                user_keywords=kw_for_para,
                matched_pair=matched_pair,
                learned_triggers=learned_triggers,
            )

            # Se il paragrafo era già stato schemizzato da Maria (`matched_pair`), usa direttamente lo schema di Maria!
            if matched_pair is not None:
                blocks.append(baseline_block)
                continue

            # Altrimenti, su un paragrafo nuovo, affina con Gemini Few-Shot (se la chiave API è attiva e valida)
            if gemini_available:
                top_examples = self.matcher.select_top_k_aligned_pairs(
                    query_paragraph=para,
                    candidates=aligned_candidates,
                    k=3,
                )
                refined_block, api_ok = self._refine_block_with_gemini(
                    baseline_block=baseline_block,
                    style_profile=profile,
                    pos_retention_rates=pos_rates,
                    learned_symbols=symbol_dict,
                    aligned_examples=top_examples,
                )
                if not api_ok:
                    # Circuit-breaker: se la chiave API o la rete fallisce al primo paragrafo,
                    # evita di ripetere chiamate errate per gli altri 80+ paragrafi
                    gemini_available = False
                blocks.append(refined_block)
            else:
                blocks.append(baseline_block)

        now_iso = datetime.now(timezone.utc).isoformat()
        schema_id = f"schema_{re.sub(r'[^a-z0-9]+', '_', title.lower()).strip('_')[:28]}_{int(datetime.now().timestamp())}"

        default_gran = (
            "keyword"
            if profile.preferredGranularity == "telegraphic"
            else ("phrase" if profile.preferredGranularity == "conceptual_phrases" else "full")
        )

        return StudySchema(
            id=schema_id,
            title=title,
            createdAt=now_iso,
            updatedAt=now_iso,
            sourceDocumentId=source_document_id or "doc_new_text",
            styleProfileId=profile.id,
            activeView=active_view,
            defaultGranularity=default_gran,
            blocks=blocks,
        )

    def _refine_block_with_gemini(
        self,
        baseline_block: StudyBlock,
        style_profile: StyleProfile,
        pos_retention_rates: Optional[dict[str, float]],
        learned_symbols: Optional[dict[str, str]],
        aligned_examples: Sequence[AlignedCaviardagePair],
    ) -> tuple[StudyBlock, bool]:
        """
        Chiama Google Gemini con gli esempi Few-Shot e valida che i token del Caviardage
        rimangano allineati al 100% con il testo originale del paragrafo.
        Restituisce `(blocco_risultante, api_success)`.
        """
        sys_prompt = build_caviardage_system_prompt(
            style_profile=style_profile,
            pos_retention_rates=pos_retention_rates,
            learned_symbols=learned_symbols,
        )
        user_prompt = build_caviardage_user_prompt(
            baseline_block=baseline_block,
            aligned_examples=aligned_examples,
        )

        try:
            raw_json_str = self._call_gemini_json(sys_prompt, user_prompt)
            cleaned = re.sub(r"^```(?:json)?\s*|\s*```$", "", raw_json_str.strip(), flags=re.IGNORECASE)
            data = json.loads(cleaned)

            merged_tokens: list[CaviardageToken] = []
            llm_tokens_by_id: dict[str, dict] = {}
            if "caviardageTokens" in data and isinstance(data["caviardageTokens"], list):
                llm_tokens_by_id = {
                    str(t.get("id")): t for t in data["caviardageTokens"] if isinstance(t, dict)
                }

            for orig_tok in baseline_block.caviardageTokens:
                llm_t = llm_tokens_by_id.get(orig_tok.id, {})
                kept_val = bool(llm_t.get("kept", orig_tok.kept))
                sym_val = llm_t.get("symbolReplacement", orig_tok.symbolReplacement)
                hid_val = llm_t.get("isHiddenAnswer", orig_tok.isHiddenAnswer)
                role_val = llm_t.get("role", orig_tok.role)
                merged_tokens.append(
                    CaviardageToken(
                        id=orig_tok.id,
                        text=orig_tok.text,
                        kept=kept_val,
                        pos=orig_tok.pos,
                        role=str(role_val) if role_val else None,
                        symbolReplacement=str(sym_val) if sym_val else None,
                        isHiddenAnswer=bool(hid_val) if hid_val is not None else None,
                    )
                )

            maria_row = self._parse_maria_row(data.get("mariaRow"), baseline_block.mariaRow)
            graph_rep = self.processor._build_graph_from_maria_row(baseline_block.order, maria_row)

            return (
                StudyBlock(
                    id=baseline_block.id,
                    order=baseline_block.order,
                    sourceParagraph=baseline_block.sourceParagraph,
                    caviardageTokens=merged_tokens,
                    mariaRow=maria_row,
                    graphRepresentation=graph_rep,
                ),
                True,
            )
        except Exception as exc:
            self.last_api_error = str(exc)
            print(f"[AVVISO Gemini API] Chiamata LLM non riuscita ({exc}). Uso il motore NLP calibrato sullo stile di Maria.")
            return baseline_block, False

    def _parse_maria_row(self, raw_row: object, fallback: MariaRow) -> MariaRow:
        """Converte il dizionario `mariaRow` restituito da Gemini in un oggetto `MariaRow` tipizzato."""
        if not isinstance(raw_row, dict):
            return fallback
        try:
            c_raw = raw_row.get("centerConcept", {}) or {}
            c_var = c_raw.get("variants", {}) if isinstance(c_raw, dict) else {}
            r_raw = raw_row.get("rightTarget", {}) or {}
            r_var = r_raw.get("answerVariants", {}) if isinstance(r_raw, dict) else {}

            sub_rows: list[MariaSubRow] = []
            for sr in raw_row.get("subRows", []) or []:
                if not isinstance(sr, dict):
                    continue
                sc_raw = sr.get("centerConcept", {}) or {}
                sc_var = sc_raw.get("variants", {}) if isinstance(sc_raw, dict) else {}
                sr_raw = sr.get("rightTarget", {}) or {}
                sr_var = sr_raw.get("answerVariants", {}) if isinstance(sr_raw, dict) else {}
                sub_rows.append(
                    MariaSubRow(
                        leftAnchor=str(sr["leftAnchor"]) if sr.get("leftAnchor") else None,
                        centerConcept=ConceptCell(
                            activeLevel="keyword",
                            variants=TextVariants(
                                keyword=str(sc_var.get("keyword") or ""),
                                phrase=str(sc_var.get("phrase") or sc_var.get("keyword") or ""),
                                full=str(sc_var.get("full") or sc_var.get("phrase") or ""),
                            ),
                        ),
                        logicalOperator=str(sr.get("logicalOperator") or "→"),
                        rightTarget=RightTarget(
                            isTriggerQuestion=bool(sr_raw.get("isTriggerQuestion", False)),
                            questionText=str(sr_raw.get("questionText") or ""),
                            answerVariants=TextVariants(
                                keyword=str(sr_var.get("keyword") or ""),
                                phrase=str(sr_var.get("phrase") or sr_var.get("keyword") or ""),
                                full=str(sr_var.get("full") or sr_var.get("phrase") or ""),
                            ),
                            activeLevel="keyword",
                            isRevealed=False,
                        ),
                    )
                )

            return MariaRow(
                leftAnchor=str(raw_row.get("leftAnchor") or fallback.leftAnchor),
                centerConcept=ConceptCell(
                    activeLevel="keyword",
                    variants=TextVariants(
                        keyword=str(c_var.get("keyword") or fallback.centerConcept.variants.keyword),
                        phrase=str(c_var.get("phrase") or fallback.centerConcept.variants.phrase),
                        full=str(c_var.get("full") or fallback.centerConcept.variants.full),
                    ),
                ),
                logicalOperator=str(raw_row.get("logicalOperator") or fallback.logicalOperator),
                rightTarget=RightTarget(
                    isTriggerQuestion=bool(r_raw.get("isTriggerQuestion", fallback.rightTarget.isTriggerQuestion)),
                    questionText=str(r_raw.get("questionText") or fallback.rightTarget.questionText),
                    answerVariants=TextVariants(
                        keyword=str(r_var.get("keyword") or fallback.rightTarget.answerVariants.keyword),
                        phrase=str(r_var.get("phrase") or fallback.rightTarget.answerVariants.phrase),
                        full=str(r_var.get("full") or fallback.rightTarget.answerVariants.full),
                    ),
                    activeLevel="keyword",
                    isRevealed=False,
                ),
                subRows=sub_rows,
            )
        except Exception:
            return fallback

    def _call_gemini_json(self, system_prompt: str, user_prompt: str) -> str:
        """
        Invoca Google Gemini supportando sia chiavi Google AI Studio (`AIzaSy...`)
        sia chiavi Google Cloud Vertex AI Express Mode (`AQ....`).
        """
        api_key = self.settings.gemini_api_key.strip()
        model_name = self.settings.gemini_model or "gemini-2.5-flash"
        temperature = self.settings.llm_temperature
        is_vertex_key = api_key.startswith("AQ.")

        # 1. Prova prima con l'SDK ufficiale `google-genai` se installato
        try:
            from google import genai  # type: ignore
            from google.genai import types  # type: ignore

            client = (
                genai.Client(vertexai=True, api_key=api_key)
                if is_vertex_key
                else genai.Client(api_key=api_key)
            )
            response = client.models.generate_content(
                model=model_name,
                contents=user_prompt,
                config=types.GenerateContentConfig(
                    system_instruction=system_prompt,
                    temperature=temperature,
                    response_mime_type="application/json",
                ),
            )
            if response and response.text:
                return response.text
        except ImportError:
            pass
        except Exception:
            # Se l'SDK fallisce, procedi al tentativo REST con gli endpoint dedicati
            pass

        # 2. Chiamata HTTPS REST diretta (supporta sia Vertex AI Express per chiavi `AQ.` sia AI Studio per chiavi `AIzaSy`)
        endpoints = (
            [
                f"https://aiplatform.googleapis.com/v1/publishers/google/models/{model_name}:generateContent?key={api_key}",
                f"https://generativelanguage.googleapis.com/v1beta/models/{model_name}:generateContent?key={api_key}",
            ]
            if is_vertex_key
            else [
                f"https://generativelanguage.googleapis.com/v1beta/models/{model_name}:generateContent?key={api_key}",
                f"https://aiplatform.googleapis.com/v1/publishers/google/models/{model_name}:generateContent?key={api_key}",
            ]
        )

        payload = {
            "systemInstruction": {"parts": [{"text": system_prompt}]},
            "contents": [{"role": "user", "parts": [{"text": user_prompt}]}],
            "generationConfig": {
                "temperature": temperature,
                "responseMimeType": "application/json",
            },
        }
        body_bytes = json.dumps(payload).encode("utf-8")
        last_err: Optional[Exception] = None

        for url in endpoints:
            try:
                req = urllib.request.Request(
                    url,
                    data=body_bytes,
                    headers={"Content-Type": "application/json"},
                    method="POST",
                )
                with urllib.request.urlopen(req, timeout=35) as resp:
                    resp_data = json.loads(resp.read().decode("utf-8"))
                    candidates = resp_data.get("candidates", [])
                    if candidates:
                        parts = candidates[0].get("content", {}).get("parts", [])
                        if parts and "text" in parts[0]:
                            return str(parts[0]["text"])
            except urllib.error.HTTPError as http_err:
                err_body = ""
                try:
                    err_body = http_err.read().decode("utf-8", errors="ignore")[:240]
                except Exception:
                    pass
                last_err = RuntimeError(f"HTTP {http_err.code}: {err_body}")
            except Exception as exc:
                last_err = exc

        if last_err is not None:
            raise last_err
        raise RuntimeError("Risposta Gemini vuota o non valida.")
