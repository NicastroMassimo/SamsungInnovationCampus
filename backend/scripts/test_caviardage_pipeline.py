"""
CLI INTERATTIVA PER INSERIMENTO (LIBRO + SCHEMA DI MARIA) E GENERAZIONE SU NUOVO TESTO
(`backend/scripts/test_caviardage_pipeline.py`)
--------------------------------------------------------------------------------------
Permette a te (fingendo di essere Maria) di:
1. Inserire uno o più abbinamenti `(Libro/Appunti Originali + Schema fatto da Maria)`
   scegliendo i file `.pdf` / `.doc` / `.docx` / `.txt` (da `backend/data/input_maria/`,
   da `Desktop/Appunti Maria`, oppure incollando qualsiasi percorso Windows/WSL);
2. Vedere in diretta cosa il software ha imparato dallo schema di Maria;
3. Inserire un **Testo Nuovo** (file `.pdf` / `.doc` / `.txt` oppure testo incollato)
   e far generare lo schema Caviardage a **NLP + Google Gemini**, salvando il JSON
   in `backend/data/output/schema_caviardage_nuovo_testo.json` (pronto per "⬆ Importa JSON" nel frontend).

Esecuzione da terminale (dalla root del progetto):
    python3 backend/scripts/test_caviardage_pipeline.py
"""
from __future__ import annotations

import sys
from pathlib import Path

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.api.routes.schema_routes import backend_service
from app.core.config import DATA_DIR, OUTPUT_DIR, get_settings
from app.nlp.pdf_parser import resolve_user_path, split_into_paragraphs
from app.nlp.readability import compute_caviardage_metrics
from app.schemas.style_dna import GenerateSchemaRequest

INPUT_MARIA_DIR = DATA_DIR / "input_maria"


def discover_available_files() -> list[Path]:
    """
    Trova automaticamente i file `.pdf`, `.doc`, `.docx`, `.txt` presenti in:
    - `backend/data/input_maria/`
    - `C:\\Users\\User\\Desktop\\Appunti Maria` (o `/mnt/c/Users/User/Desktop/Appunti Maria` su WSL)
    così l'utente può selezionarli digitando un numero oppure inserendo un percorso a mano.
    """
    INPUT_MARIA_DIR.mkdir(parents=True, exist_ok=True)
    candidates: list[Path] = []

    search_roots = [
        INPUT_MARIA_DIR,
        Path("/mnt/c/Users/User/Desktop/Appunti Maria"),
        Path(r"C:\Users\User\Desktop\Appunti Maria"),
    ]
    seen: set[str] = set()
    for root in search_roots:
        try:
            if not root.exists():
                continue
            for p in sorted(root.rglob("*")):
                if p.is_file() and p.suffix.lower() in {".pdf", ".doc", ".docx", ".txt"} and p.name != "LEGGIMI.txt":
                    key = str(p.resolve())
                    if key not in seen:
                        seen.add(key)
                        candidates.append(p)
        except Exception:
            continue
    return candidates


def prompt_file_selection(prompt_label: str, available_files: list[Path]) -> Path:
    """Chiede all'utente di scegliere un file dalla lista numerata o di incollare un percorso."""
    while True:
        choice = input(f"\n👉 {prompt_label} (inserisci il NUMERO dalla lista sopra oppure il PERCORSO del file): ").strip()
        if not choice:
            continue
        if choice.isdigit():
            idx = int(choice) - 1
            if 0 <= idx < len(available_files):
                return available_files[idx]
            print(f"⚠️ Numero fuori intervallo (scegli tra 1 e {len(available_files)}).")
            continue

        resolved = resolve_user_path(choice)
        if resolved.exists() and resolved.is_file():
            return resolved
        print(f"⚠️ File non trovato: {resolved}. Riprova.")


def print_available_files(files: list[Path]) -> None:
    if not files:
        print("  (Nessun file pre-trovato in `backend/data/input_maria/` — puoi incollare direttamente il percorso del file)")
        return
    print("\n📂 FILE TROVATI AUTOMATICAMENTE (puoi scegliere il numero corrispondente o incollare un altro percorso):")
    for idx, f in enumerate(files, start=1):
        parent_label = f.parent.name
        print(f"  [{idx:2d}] {parent_label}/{f.name}")


def format_caviardage_preview(block) -> str:
    """Formatta i token del Caviardage mostrando le parole tenute e quelle nascoste/sostituite."""
    parts: list[str] = []
    hidden_buffer: list[str] = []
    questions = [block.mariaRow.rightTarget.questionText] + [
        sr.rightTarget.questionText for sr in block.mariaRow.subRows if sr.rightTarget.questionText
    ]
    q_idx = 0

    for tok in block.caviardageTokens:
        if tok.isHiddenAnswer:
            hidden_buffer.append(tok.text)
            continue
        elif hidden_buffer:
            q_label = questions[min(q_idx, len(questions) - 1)] if questions else "(cosa?)"
            q_only = q_label[q_label.find("(") :] if "(" in q_label else q_label
            parts.append(f"👉 [{q_only} -> nascosto: \"{' '.join(hidden_buffer)}\"]")
            hidden_buffer = []
            q_idx += 1

        if tok.kept:
            display = tok.symbolReplacement if tok.symbolReplacement else tok.text
            parts.append(display)

    if hidden_buffer:
        q_label = questions[min(q_idx, len(questions) - 1)] if questions else "(cosa?)"
        q_only = q_label[q_label.find("(") :] if "(" in q_label else q_label
        parts.append(f"👉 [{q_only} -> nascosto: \"{' '.join(hidden_buffer)}\"]")

    return "   ".join(parts)


def print_analysis_summary(analysis) -> None:
    print("\n" + "=" * 88)
    print(f"📊 PROFILO CAVIARDAGE APPRESO DA: {analysis.corpusName}")
    print("=" * 88)
    print(f"  • Paragrafi del libro analizzati : {analysis.totalParagraphsAnalyzed}")
    print(f"  • Blocchi schema allineati       : {analysis.alignedPairsCount}")
    print(
        f"  • Parole mantenute (keptRatio)   : {analysis.averageKeptTokenRatio * 100:.1f}% "
        f"(svuotamento del {(1 - analysis.averageKeptTokenRatio) * 100:.1f}%)"
    )
    print("  • Categorie grammaticali UD mantenute da Maria:")
    for pos_tag, rate in sorted(analysis.posRetentionRates.items(), key=lambda x: -x[1]):
        bar = "█" * int(rate * 20)
        print(f"      - {pos_tag:<6}: {rate * 100:5.1f}%  {bar}")

    if analysis.triggerQuestionPatterns:
        print("\n  • Domande-Trigger rilevate nello schema di Maria (prime 8):")
        for trig in analysis.triggerQuestionPatterns[:8]:
            print(
                f"      - '{trig.get('hookWord', '')} {trig.get('question', '')}' "
                f"-> risposta nascosta nel libro: \"{trig.get('hiddenAnswer', '')[:75]}\""
            )


def interactive_add_pair(files: list[Path], append: bool = True) -> None:
    print_available_files(files)
    orig_path = prompt_file_selection(
        "Seleziona il file del LIBRO / APPUNTI ORIGINALI (es. estetica.pdf o appuntiAriosto.pdf)",
        files,
    )
    schema_path = prompt_file_selection(
        "Seleziona il file dello SCHEMA DI MARIA corrispondente (es. Vuoto 1.pdf o Schemi Ariosto .pdf)",
        files,
    )
    print(f"\n⏳ Lettura ed estrazione stile da:\n   - Libro  : {orig_path}\n   - Schema : {schema_path} ...")
    analysis = backend_service.learn_style_from_file_paths(
        original_file_path=orig_path,
        schema_file_path=schema_path,
        append_to_existing=append,
    )
    print_analysis_summary(analysis)


def interactive_generate_on_new_text(files: list[Path]) -> None:
    print("\nCome vuoi inserire il NUOVO TESTO da schematizzare?")
    print("  [1] Scelgo un file (.pdf, .doc, .docx, .txt)")
    print("  [2] Incollo un paragrafo di testo qui nel terminale")
    mode = input("Scelta (1 o 2) [default: 1]: ").strip() or "1"

    if mode == "2":
        print("\nIncolla il testo nuovo (premi Invio due volte per terminare):")
        lines: list[str] = []
        while True:
            line = input()
            if not line.strip() and lines:
                break
            lines.append(line)
        raw_text = "\n".join(lines)
        paragraphs = split_into_paragraphs(raw_text, min_chars=25) or [raw_text.strip()]
        doc_title = "Schema Caviardage — Testo Incollato"
    else:
        print_available_files(files)
        new_file = prompt_file_selection("Seleziona il file del NUOVO TESTO da schematizzare", files)
        limit_str = input("Quanti paragrafi vuoi schematizzare per il test? (es. 5, oppure Invio per tutti): ").strip()
        max_p = int(limit_str) if limit_str.isdigit() and int(limit_str) > 0 else None
        print(f"\n⏳ Generazione nuovo schema Caviardage su '{new_file.name}' (Modalità: {backend_service.generator.active_mode})...")
        schema = backend_service.generate_schema_from_new_file(
            file_path=new_file,
            title=f"Schema Caviardage — {new_file.stem}",
            max_paragraphs=max_p,
        )
        _display_generated_schema(schema)
        return

    print(f"\n⏳ Generazione nuovo schema Caviardage ({len(paragraphs)} paragrafi, Modalità: {backend_service.generator.active_mode})...")
    req = GenerateSchemaRequest(
        title=doc_title,
        paragraphs=paragraphs,
        preferredView="caviardage",
    )
    schema = backend_service.generate_schema_for_new_text(req)
    _display_generated_schema(schema)


def _display_generated_schema(schema) -> None:
    out_file = OUTPUT_DIR / "schema_caviardage_nuovo_testo.json"
    print("\n" + "=" * 88)
    print(f"✨ SCHEMA GENERATO: {schema.title} ({len(schema.blocks)} blocchi)")
    print("=" * 88)
    for block in schema.blocks[:8]:
        kept_words = [
            (t.symbolReplacement or t.text) for t in block.caviardageTokens if t.kept and t.pos != "PUNCT"
        ]
        metrics = compute_caviardage_metrics(block.sourceParagraph, kept_words)
        print(f"\n--- BLOCCO {block.order} ---")
        print(f"TESTO ORIGINALE ({int(metrics['total_words'])} parole, Gulpease: {metrics['gulpease_before']}):")
        print(f"  \"{block.sourceParagraph}\"")
        print(
            f"\nCAVIARDAGE GENERATO ({int(metrics['kept_words'])} parole tenute, "
            f"Compressione: -{metrics['compression_percentage']}%, Gulpease: {metrics['gulpease_after']}):"
        )
        print(f"  • {format_caviardage_preview(block)}")
        row = block.mariaRow
        right_str = (
            f"❓ {row.rightTarget.questionText} [Risposta: {row.rightTarget.answerVariants.keyword}]"
            if row.rightTarget.isTriggerQuestion
            else row.rightTarget.answerVariants.keyword
        )
        print(f"  GRIGLIA: [{row.leftAnchor}] | [{row.centerConcept.variants.keyword}] {row.logicalOperator} [{right_str}]")

    if len(schema.blocks) > 8:
        print(f"\n... (+ altri {len(schema.blocks) - 8} blocchi salvati nel file JSON)")

    print("\n" + "=" * 88)
    print(f"✅ File JSON salvato in: {out_file}")
    print("👉 Ora puoi aprire il Frontend -> Libreria -> '⬆ Importa JSON' e selezionare questo file!")
    print("=" * 88)


def main() -> None:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")

    while True:
        settings = get_settings()
        pairs = backend_service.get_uploaded_pairs_registry()
        files = discover_available_files()

        print("\n" + "=" * 88)
        print("🎓 LABORATORIO STILE MARIA — INSERIMENTO (LIBRO + SCHEMA) E GENERAZIONE CAVIARDAGE")
        print("=" * 88)
        print(f"• Modalità AI attiva         : {backend_service.generator.active_mode}")
        print(f"• Chiave Gemini in .env      : {'✅ SÌ' if settings.is_gemini_configured else '⚠️ NO (usando solo NLP)'}")
        print(f"• Coppie (Libro+Schema) tue  : {len(pairs)} ({', '.join(p['corpusName'] for p in pairs) or 'nessuna ancora caricata da te'})")
        print("-" * 88)
        print("Cosa vuoi fare?")
        print("  [1] 📥 Inserisci una nuova coppia (Libro/Appunti Originali + Schema di Maria)")
        print("  [2] 🔄 Sostituisci tutto e inserisci una coppia (Libro + Schema di Maria) partendo da zero")
        print("  [3] 🚀 Genera uno schema Caviardage su un TESTO COMPLETAMENTE NUOVO (file o testo)")
        print("  [4] 📊 Mostra il profilo Caviardage attualmente appreso")
        print("  [5] 🗑️  Azzera tutte le coppie caricate")
        print("  [0] Esci")

        cmd = input("\nSeleziona un'opzione (0-5): ").strip()
        if cmd == "1":
            interactive_add_pair(files, append=True)
        elif cmd == "2":
            interactive_add_pair(files, append=False)
        elif cmd == "3":
            interactive_generate_on_new_text(files)
        elif cmd == "4":
            analysis = backend_service.get_or_learn_default_maria_style()
            print_analysis_summary(analysis)
        elif cmd == "5":
            backend_service.reset_uploaded_pairs()
            print("✅ Archivio coppie (Libro + Schema) azzerato.")
        elif cmd == "0":
            print("A presto!")
            break
        else:
            print("Opzione non valida, scegli un numero tra 0 e 5.")


if __name__ == "__main__":
    main()
