"""
SERVIZIO E ROUTE PER APPRENDIMENTO STILE E GENERAZIONE SCHEMI (`backend/app/api/routes/schema_routes.py`)
---------------------------------------------------------------------------------------------------------
Permette all'utente di inserire una o più coppie `(Libro/Appunti Originali + Schema di Maria)`
in formato `.pdf`, `.doc`, `.docx` o `.txt` per addestrare il profilo Caviardage personale
e poi generare schemi su testi completamente nuovi.

Espone:
- `GET  /api/health`
- `GET  /api/learned-style`          (Restituisce il profilo Caviardage attualmente appreso)
- `POST /api/learn-style`            (Da testo/JSON o base64 di file `.pdf`/`.doc`/`.txt`)
- `POST /api/reset-style`            (Azzera le coppie caricate per ripartire da zero)
- `POST /api/generate-schema`        (Genera `StudySchema` JSON da paragrafi o da un nuovo file)
- `POST /api/learn-from-diff`        (Aggiorna lo `StyleProfile` dalle modifiche nell'editor)
"""
from __future__ import annotations

import base64
import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Optional

from ...ai.llm_client import GeminiStudySchemaGenerator
from ...core.config import CORPUS_DIR, DATA_DIR, LEARNED_PROFILES_DIR, OUTPUT_DIR, get_settings
from ...nlp.caviardage_aligner import CaviardageAligner
from ...nlp.pdf_parser import (
    extract_text_from_bytes,
    extract_text_from_file,
    repair_extracted_pdf_text,
    split_into_paragraphs,
)
from ...nlp.spacy_processor import SpacyItalianProcessor
from ...schemas.study_schema import StudySchema
from ...schemas.style_dna import (
    CaviardageStyleAnalysis,
    DiffHistoryEntry,
    FewShotExample,
    GenerateSchemaRequest,
    LearnFromDiffRequest,
    LearnStyleFromFilesRequest,
    StyleProfile,
)

USER_UPLOADS_DIR = DATA_DIR / "user_uploads"
UPLOADED_PAIRS_REGISTRY = USER_UPLOADS_DIR / "uploaded_pairs_registry.json"


class CaviardageBackendService:
    """
    Orchestratore centrale del backend:
    1. Gestisce l'inserimento di coppie `(Libro/Testo Originale + Schema di Maria)` da file PDF/DOC/TXT;
    2. Accumula gli esempi caricati dall'utente ed estrae lo `StyleProfile` Caviardage;
    3. Genera schemi `StudySchema` su testi nuovi (con Gemini + NLP);
    4. Aggiorna il profilo quando lo studente modifica lo schema nell'editor (`learn_from_diff`).
    """

    def __init__(self) -> None:
        self.processor = SpacyItalianProcessor()
        self.aligner = CaviardageAligner(processor=self.processor)
        self.generator = GeminiStudySchemaGenerator(processor=self.processor)
        self._cached_analysis: Optional[CaviardageStyleAnalysis] = None
        LEARNED_PROFILES_DIR.mkdir(parents=True, exist_ok=True)
        OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
        USER_UPLOADS_DIR.mkdir(parents=True, exist_ok=True)

    # -----------------------------------------------------------------------
    # Gestione archivio coppie (Libro + Schema di Maria) inserite dall'utente
    # -----------------------------------------------------------------------

    def get_uploaded_pairs_registry(self) -> list[dict[str, str]]:
        """Restituisce l'elenco delle coppie `(Libro + Schema)` inserite finora dall'utente (riparando eventuali legature PDF)."""
        if not UPLOADED_PAIRS_REGISTRY.exists():
            return []
        try:
            data = json.loads(UPLOADED_PAIRS_REGISTRY.read_text(encoding="utf-8"))
            if not isinstance(data, list):
                return []
            for item in data:
                if isinstance(item, dict):
                    if "originalText" in item:
                        item["originalText"] = repair_extracted_pdf_text(str(item["originalText"]), preserve_layout=False)
                    if "userSchemaText" in item:
                        item["userSchemaText"] = repair_extracted_pdf_text(str(item["userSchemaText"]), preserve_layout=True)
            return data
        except Exception:
            return []

    def reset_uploaded_pairs(self) -> None:
        """Cancella tutte le coppie caricate e il profilo appreso, per ripartire da zero."""
        if UPLOADED_PAIRS_REGISTRY.exists():
            UPLOADED_PAIRS_REGISTRY.unlink()
        saved_path = LEARNED_PROFILES_DIR / "maria_caviardage_learned.json"
        if saved_path.exists():
            saved_path.unlink()
        self._cached_analysis = None

    def learn_style_from_file_paths(
        self,
        original_file_path: str | Path,
        schema_file_path: str | Path,
        corpus_name: Optional[str] = None,
        append_to_existing: bool = True,
    ) -> CaviardageStyleAnalysis:
        """
        Carica da disco un file `Libro/Appunti Originali` (`.pdf`, `.doc`, `.docx`, `.txt`)
        e il corrispondente file `Schema di Maria` (`.pdf`, `.txt`), estrae i testi
        preservando il layout spaziale dello schema, e aggiorna il profilo Caviardage.
        """
        orig_text = extract_text_from_file(original_file_path, preserve_layout=False)
        schema_text = extract_text_from_file(schema_file_path, preserve_layout=True)
        name = corpus_name or f"{Path(original_file_path).name} + {Path(schema_file_path).name}"
        return self.add_pair_and_learn(
            original_text=orig_text,
            user_schema_text=schema_text,
            corpus_name=name,
            append_to_existing=append_to_existing,
        )

    def learn_style_from_uploaded_bytes(
        self,
        original_bytes: bytes,
        original_filename: str,
        schema_bytes: bytes,
        schema_filename: str,
        corpus_name: Optional[str] = None,
        append_to_existing: bool = True,
    ) -> CaviardageStyleAnalysis:
        """
        Carica i byte di due file scelti dall'utente (es. tramite browser o API),
        estrae il testo dal libro e il layout spaziale dallo schema di Maria, e impara lo stile.
        """
        orig_text = extract_text_from_bytes(original_bytes, filename=original_filename, preserve_layout=False)
        schema_text = extract_text_from_bytes(schema_bytes, filename=schema_filename, preserve_layout=True)
        name = corpus_name or f"{original_filename} + {schema_filename}"
        return self.add_pair_and_learn(
            original_text=orig_text,
            user_schema_text=schema_text,
            corpus_name=name,
            append_to_existing=append_to_existing,
        )

    def add_pair_and_learn(
        self,
        original_text: str,
        user_schema_text: str,
        corpus_name: str = "Coppia Libro + Schema Maria",
        append_to_existing: bool = True,
        existing_profile: Optional[StyleProfile] = None,
    ) -> CaviardageStyleAnalysis:
        """
        Registra una nuova coppia `(original_text, user_schema_text)` nell'archivio dell'utente
        e ricalcola lo `StyleProfile` Caviardage su tutte le coppie caricate.
        """
        registry = self.get_uploaded_pairs_registry() if append_to_existing else []
        registry.append(
            {
                "corpusName": corpus_name,
                "originalText": original_text,
                "userSchemaText": user_schema_text,
                "addedAt": datetime.now(timezone.utc).isoformat(),
            }
        )
        UPLOADED_PAIRS_REGISTRY.write_text(
            json.dumps(registry, ensure_ascii=False, indent=2),
            encoding="utf-8",
        )

        analysis = self.aligner.analyze_multiple_pairs(
            document_pairs=registry,
            existing_profile=existing_profile,
        )
        self._cached_analysis = analysis
        saved_path = LEARNED_PROFILES_DIR / "maria_caviardage_learned.json"
        saved_path.write_text(analysis.model_dump_json(indent=2), encoding="utf-8")
        return analysis

    def learn_style_from_texts(
        self,
        original_text: str,
        user_schema_text: str,
        corpus_name: str = "Stile Caviardage Utente",
        existing_profile: Optional[StyleProfile] = None,
    ) -> CaviardageStyleAnalysis:
        """
        Allinea `(original_text, user_schema_text)`, estrae lo `StyleProfile` Caviardage
        e salva il risultato in `backend/data/learned_profiles/maria_caviardage_learned.json`.
        """
        analysis = self.aligner.analyze_and_learn_style(
            original_text=original_text,
            user_schema_text=user_schema_text,
            corpus_name=corpus_name,
            existing_profile=existing_profile,
        )
        self._cached_analysis = analysis
        saved_path = LEARNED_PROFILES_DIR / "maria_caviardage_learned.json"
        saved_path.write_text(analysis.model_dump_json(indent=2), encoding="utf-8")
        return analysis

    def get_or_learn_default_maria_style(self) -> CaviardageStyleAnalysis:
        """
        Carica il profilo Caviardage appreso dai file inseriti dall'utente;
        se l'archivio `uploaded_pairs_registry.json` è presente ma il profilo salvato
        usa il vecchio allineamento 1-a-1, lo ricalcola automaticamente con il nuovo
        allineatore Many-to-One documento per documento.
        """
        if self._cached_analysis is not None:
            return self._cached_analysis

        registry = self.get_uploaded_pairs_registry()
        saved_path = LEARNED_PROFILES_DIR / "maria_caviardage_learned.json"
        if saved_path.exists():
            try:
                raw_str = saved_path.read_text(encoding="utf-8")
                has_broken_ligatures = (" lm " in raw_str) or ("loso a" in raw_str) or ("autobiogra a" in raw_str)
                raw = json.loads(raw_str)
                loaded = CaviardageStyleAnalysis.model_validate(raw)
                has_new_ids = any(p.pairId.startswith("d") for p in loaded.alignedExamples)
                if (not registry or has_new_ids) and not has_broken_ligatures:
                    self._cached_analysis = loaded
                    return self._cached_analysis
            except Exception:
                pass

        if registry:
            analysis = self.aligner.analyze_multiple_pairs(document_pairs=registry)
            self._cached_analysis = analysis
            saved_path.write_text(analysis.model_dump_json(indent=2), encoding="utf-8")
            return analysis

        orig_parts: list[str] = []
        schema_parts: list[str] = []
        for prefix in ("ariosto", "estetica"):
            o_file = CORPUS_DIR / f"{prefix}_originale.txt"
            s_file = CORPUS_DIR / f"{prefix}_schema_maria.txt"
            if o_file.exists() and s_file.exists():
                orig_parts.append(o_file.read_text(encoding="utf-8"))
                schema_parts.append(s_file.read_text(encoding="utf-8"))

        return self.learn_style_from_texts(
            original_text="\n\n".join(orig_parts),
            user_schema_text="\n\n".join(schema_parts),
            corpus_name="Corpus Default Maria",
        )

    def generate_schema_for_new_text(self, req: GenerateSchemaRequest) -> StudySchema:
        """
        Genera uno `StudySchema` completo su un testo nuovo usando lo stile Caviardage appreso.
        """
        learned = self.get_or_learn_default_maria_style()
        profile = req.styleProfile or learned.updatedStyleProfile
        view = req.preferredView if req.preferredView in {"caviardage", "maria_grid", "concept_graph"} else "caviardage"

        schema = self.generator.generate_study_schema(
            title=req.title,
            paragraphs=req.paragraphs,
            style_profile=profile,
            learned_analysis=learned,
            user_keywords=req.userKeywords,
            source_document_id=req.sourceDocumentId,
            active_view=view,  # type: ignore[arg-type]
        )

        latest_out = OUTPUT_DIR / "latest_generated_schema.json"
        latest_out.write_text(schema.model_dump_json(indent=2), encoding="utf-8")
        out_named = OUTPUT_DIR / "schema_caviardage_nuovo_testo.json"
        out_named.write_text(schema.model_dump_json(indent=2), encoding="utf-8")
        return schema

    def generate_schema_from_new_file(
        self,
        file_path: str | Path,
        title: Optional[str] = None,
        max_paragraphs: Optional[int] = None,
    ) -> StudySchema:
        """
        Estrae i paragrafi da un nuovo file (`.pdf`, `.doc`, `.docx`, `.txt`) scelto dall'utente
        e genera lo `StudySchema` applicando lo stile Caviardage appreso + Gemini.
        """
        raw_text = extract_text_from_file(file_path, preserve_layout=False)
        paragraphs = split_into_paragraphs(raw_text, min_chars=45)
        if max_paragraphs is not None and max_paragraphs > 0:
            paragraphs = paragraphs[:max_paragraphs]

        doc_title = title or f"Schema Caviardage — {Path(file_path).stem}"
        req = GenerateSchemaRequest(
            title=doc_title,
            paragraphs=paragraphs,
            preferredView="caviardage",
        )
        return self.generate_schema_for_new_text(req)

    def update_style_from_diff(self, req: LearnFromDiffRequest) -> StyleProfile:
        """Aggiorna lo `StyleProfile` dalle modifiche fatte nell'editor."""
        profile = req.styleProfile
        diff = req.diff
        now_iso = datetime.now(timezone.utc).isoformat()

        delta_tokens = len(diff.tokensReactivated) - len(diff.tokensRemoved)
        if delta_tokens != 0:
            adjustment = max(-0.08, min(0.08, delta_tokens * 0.01))
            profile.keptTokenRatio = round(max(0.15, min(0.75, profile.keptTokenRatio + adjustment)), 3)

        q_delta = diff.triggerQuestionsAdded - diff.triggerQuestionsRemoved
        if q_delta != 0:
            q_adj = max(-0.10, min(0.10, q_delta * 0.05))
            profile.triggerQuestionRatio = round(max(0.0, min(1.0, profile.triggerQuestionRatio + q_adj)), 2)

        profile.preferredGranularity = diff.granularityPreference
        for op_change in diff.operatorChanges:
            after_op = op_change.after
            profile.symbolUsage[after_op] = profile.symbolUsage.get(after_op, 0) + 1

        for block in req.currentSchema.blocks[:3]:
            profile.fewShotExamples.insert(
                0,
                FewShotExample(
                    sourceParagraph=block.sourceParagraph,
                    userRow=block.mariaRow,
                    savedAt=now_iso,
                ),
            )
        profile.fewShotExamples = profile.fewShotExamples[:12]

        profile.diffHistory.append(
            DiffHistoryEntry(
                schemaId=req.currentSchema.id,
                savedAt=now_iso,
                totalChanges=diff.totalChanges,
                granularityPreference=diff.granularityPreference,
            )
        )
        profile.updatedAt = now_iso
        return profile

    def get_latest_schema(self) -> Optional[dict[str, Any]]:
        """Restituisce l'ultimo `StudySchema` generato o salvato dall'utente (se presente)."""
        for candidate in (OUTPUT_DIR / "latest_generated_schema.json", OUTPUT_DIR / "schema_caviardage_nuovo_testo.json"):
            if candidate.exists():
                try:
                    return json.loads(candidate.read_text(encoding="utf-8"))
                except Exception:
                    continue
        return None

    def save_and_learn_from_word_editor(self, payload: dict[str, Any]) -> dict[str, Any]:
        """
        Riceve le modifiche fatte dall'utente nell'Editor Word integrato nel browser:
        - `title`: titolo del documento;
        - `blocks`: lista di `{ "sourceParagraph": "...", "editedWordText": "..." }`.
        1. Allinea ogni paragrafo originale con il blocco modificato dall'utente nell'Editor Word;
        2. Salva/aggiorna questa coppia `(Testo Originale + Schema Modificato nell'Editor Word)`
           nell'archivio `uploaded_pairs_registry.json` e ri-addestra lo `StyleProfile` (`maria_caviardage_learned.json`);
        3. Ricostruisce lo `StudySchema` JSON completo riflettendo parola per parola le modifiche fatte nell'Editor Word.
        """
        title = str(payload.get("title") or "Schema Modificato nell'Editor Word").strip()
        raw_blocks = payload.get("blocks", [])
        if not isinstance(raw_blocks, list) or not raw_blocks:
            raise ValueError("Nessun blocco ricevuto dall'Editor Word.")

        orig_paragraphs: list[str] = []
        edited_schema_blocks: list[str] = []
        study_blocks = []

        learned = self.get_or_learn_default_maria_style()
        symbols = learned.learnedSymbolDictionary or {}

        for idx, item in enumerate(raw_blocks):
            if not isinstance(item, dict):
                continue
            src_para = repair_extracted_pdf_text(str(item.get("sourceParagraph") or "").strip(), preserve_layout=False)
            edited_txt = repair_extracted_pdf_text(str(item.get("editedWordText") or "").strip(), preserve_layout=True)
            if not src_para:
                continue

            orig_paragraphs.append(src_para)
            edited_schema_blocks.append(edited_txt or src_para[:40])

            # Allinea il singolo blocco modificato dall'utente con il suo paragrafo originale
            aligned_pair = self.aligner._analyze_single_aligned_pair(
                pair_id=f"editor_p_{idx + 1:02d}",
                similarity_score=1.0,
                paragraph=src_para,
                schema_block=edited_txt or src_para[:40],
            )
            block_obj = self.processor._build_block_from_aligned_pair(
                paragraph=src_para,
                block_order=len(study_blocks) + 1,
                matched_pair=aligned_pair,
                symbols=symbols,
            )
            study_blocks.append(block_obj)

        # Salva o aggiorna la coppia nell'archivio di apprendimento automatico
        corpus_label = f"Editor Word — {title}"
        registry = self.get_uploaded_pairs_registry()
        combined_orig_doc = "\n\n".join(orig_paragraphs)
        combined_edited_schema = "\n\n".join(edited_schema_blocks)

        updated_existing = False
        for entry in registry:
            if entry.get("corpusName") == corpus_label:
                entry["originalText"] = combined_orig_doc
                entry["userSchemaText"] = combined_edited_schema
                entry["addedAt"] = datetime.now(timezone.utc).isoformat()
                updated_existing = True
                break

        if not updated_existing:
            registry.append(
                {
                    "corpusName": corpus_label,
                    "originalText": combined_orig_doc,
                    "userSchemaText": combined_edited_schema,
                    "addedAt": datetime.now(timezone.utc).isoformat(),
                }
            )

        UPLOADED_PAIRS_REGISTRY.write_text(
            json.dumps(registry, ensure_ascii=False, indent=2),
            encoding="utf-8",
        )

        # Ricalcola il profilo Caviardage globale includendo le modifiche fatte nell'Editor Word
        updated_analysis = self.aligner.analyze_multiple_pairs(
            document_pairs=registry,
            existing_profile=learned.updatedStyleProfile,
        )
        self._cached_analysis = updated_analysis
        saved_profile_path = LEARNED_PROFILES_DIR / "maria_caviardage_learned.json"
        saved_profile_path.write_text(updated_analysis.model_dump_json(indent=2), encoding="utf-8")

        now_iso = datetime.now(timezone.utc).isoformat()
        updated_schema = StudySchema(
            id=str(payload.get("schemaId") or f"schema_word_edited_{int(datetime.now().timestamp())}"),
            title=title,
            createdAt=now_iso,
            updatedAt=now_iso,
            sourceDocumentId="doc_word_editor",
            styleProfileId=updated_analysis.updatedStyleProfile.id,
            activeView="caviardage",
            defaultGranularity="keyword",
            blocks=study_blocks,
        )

        for out_file in (OUTPUT_DIR / "latest_generated_schema.json", OUTPUT_DIR / "schema_caviardage_nuovo_testo.json"):
            out_file.write_text(updated_schema.model_dump_json(indent=2), encoding="utf-8")

        return {
            "ok": True,
            "message": f"Modifiche salvate! Il sistema ha imparato da {len(study_blocks)} blocchi modificati nell'Editor Word.",
            "schema": updated_schema.model_dump(exclude_none=True),
            "analysis": updated_analysis.model_dump(exclude_none=True),
        }


# Istanza singleton del servizio
backend_service = CaviardageBackendService()


def handle_learn_from_word_editor_payload(payload: dict[str, Any]) -> dict[str, Any]:
    """Gestisce `POST /api/learn-from-word-editor`."""
    return backend_service.save_and_learn_from_word_editor(payload)


def handle_learn_style_payload(payload: dict[str, Any]) -> dict[str, Any]:
    """
    Gestisce `POST /api/learn-style` sia quando il client invia testo puro (`originalText`, `userSchemaText`),
    sia quando invia file codificati in base64 (`originalFileBase64` + `schemaFileBase64`),
    sia quando invia percorsi file locali (`originalFilePath` + `schemaFilePath`).
    """
    append = bool(payload.get("append", True))
    corpus_name = str(payload.get("corpusName") or "").strip() or None

    if payload.get("originalFileBase64") and payload.get("schemaFileBase64"):
        orig_bytes = base64.b64decode(payload["originalFileBase64"])
        schema_bytes = base64.b64decode(payload["schemaFileBase64"])
        orig_name = str(payload.get("originalFileName") or "libro.pdf")
        schema_name = str(payload.get("schemaFileName") or "schema_maria.pdf")
        analysis = backend_service.learn_style_from_uploaded_bytes(
            original_bytes=orig_bytes,
            original_filename=orig_name,
            schema_bytes=schema_bytes,
            schema_filename=schema_name,
            corpus_name=corpus_name,
            append_to_existing=append,
        )
        return analysis.model_dump(exclude_none=True)

    if payload.get("originalFilePath") and payload.get("schemaFilePath"):
        analysis = backend_service.learn_style_from_file_paths(
            original_file_path=str(payload["originalFilePath"]),
            schema_file_path=str(payload["schemaFilePath"]),
            corpus_name=corpus_name,
            append_to_existing=append,
        )
        return analysis.model_dump(exclude_none=True)

    req = LearnStyleFromFilesRequest.model_validate(payload)
    analysis = backend_service.add_pair_and_learn(
        original_text=req.originalText,
        user_schema_text=req.userSchemaText,
        corpus_name=req.corpusName,
        append_to_existing=append,
        existing_profile=req.existingProfile,
    )
    return analysis.model_dump(exclude_none=True)


def handle_generate_schema_payload(payload: dict[str, Any]) -> dict[str, Any]:
    """
    Gestisce `POST /api/generate-schema` sia quando riceve `paragraphs` (dal frontend React),
    sia quando riceve un file in base64 (`newFileBase64`, `newFileName`) o un percorso (`newFilePath`).
    """
    max_p = payload.get("maxParagraphs")
    max_paragraphs = int(max_p) if max_p else None

    if payload.get("newFileBase64"):
        raw_bytes = base64.b64decode(payload["newFileBase64"])
        fname = str(payload.get("newFileName") or "nuovo_testo.pdf")
        raw_text = extract_text_from_bytes(raw_bytes, filename=fname, preserve_layout=False)
        paragraphs = split_into_paragraphs(raw_text, min_chars=45)
        if max_paragraphs:
            paragraphs = paragraphs[:max_paragraphs]
        payload = {
            **payload,
            "title": payload.get("title") or f"Schema Caviardage — {Path(fname).stem}",
            "paragraphs": paragraphs,
        }
    elif payload.get("newFilePath"):
        schema = backend_service.generate_schema_from_new_file(
            file_path=str(payload["newFilePath"]),
            title=payload.get("title"),
            max_paragraphs=max_paragraphs,
        )
        return schema.model_dump(exclude_none=True)

    req = GenerateSchemaRequest.model_validate(payload)
    schema = backend_service.generate_schema_for_new_text(req)
    return schema.model_dump(exclude_none=True)


def register_routes(app: Any) -> None:
    """Registra gli endpoint sull'istanza FastAPI `app`."""

    @app.get("/api/health")
    def health_check() -> dict[str, Any]:
        settings = get_settings()
        return {
            "status": "ok",
            "llmProvider": settings.llm_provider,
            "geminiConfigured": settings.is_gemini_configured,
            "geminiModel": settings.gemini_model,
            "activeGenerationMode": backend_service.generator.active_mode,
            "nlpEngine": backend_service.processor.engine_name,
            "uploadedPairsCount": len(backend_service.get_uploaded_pairs_registry()),
        }

    @app.get("/api/learned-style")
    def get_learned_style() -> dict[str, Any]:
        analysis = backend_service.get_or_learn_default_maria_style()
        return {
            "uploadedPairs": [
                {"corpusName": p["corpusName"], "addedAt": p["addedAt"]}
                for p in backend_service.get_uploaded_pairs_registry()
            ],
            "analysis": analysis.model_dump(exclude_none=True),
        }

    @app.get("/api/latest-schema")
    def get_latest_schema_endpoint() -> dict[str, Any]:
        schema = backend_service.get_latest_schema()
        return {"hasSchema": schema is not None, "schema": schema}

    @app.post("/api/reset-style")
    def reset_style_endpoint() -> dict[str, Any]:
        backend_service.reset_uploaded_pairs()
        return {"ok": True, "message": "Archivio coppie (Libro + Schema) azzerato."}

    @app.post("/api/learn-style")
    def learn_style_endpoint(payload: dict[str, Any]) -> dict[str, Any]:
        return handle_learn_style_payload(payload)

    @app.post("/api/generate-schema")
    def generate_schema_endpoint(payload: dict[str, Any]) -> dict[str, Any]:
        return handle_generate_schema_payload(payload)

    @app.post("/api/learn-from-word-editor")
    def learn_from_word_editor_endpoint(payload: dict[str, Any]) -> dict[str, Any]:
        return handle_learn_from_word_editor_payload(payload)

    @app.post("/api/learn-from-diff")
    def learn_from_diff_endpoint(payload: dict[str, Any]) -> dict[str, Any]:
        req = LearnFromDiffRequest.model_validate(payload)
        updated_profile = backend_service.update_style_from_diff(req)
        return updated_profile.model_dump(exclude_none=True)
