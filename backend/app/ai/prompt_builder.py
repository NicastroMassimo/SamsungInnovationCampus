"""
COSTRUTTORE DI PROMPT FEW-SHOT PER CAVIARDAGE (`backend/app/ai/prompt_builder.py`)
----------------------------------------------------------------------------------
Costruisce il prompt strutturato per Google Gemini (In-Context Few-Shot Learning)
iniettando:
1. Le regole empiriche dello `StyleProfile` estratte dagli schemi reali dello studente;
2. I 3 esempi `AlignedCaviardagePair` / `FewShotExample` più simili al nuovo paragrafo;
3. I token indicizzati del nuovo paragrafo con i tag Universal Dependencies (UD POS),
   così che Gemini non alteri mai il testo originale del Caviardage ma decida con
   precisione chirurgica quali token tenere (`kept`), quali simboli usare (`symbolReplacement`)
   e quali complementi trasformare in Domande-Trigger (`isHiddenAnswer` + `questionText`).
"""
from __future__ import annotations

import json
from typing import Sequence

from ..schemas.study_schema import StudyBlock
from ..schemas.style_dna import AlignedCaviardagePair, StyleProfile


def build_caviardage_system_prompt(
    style_profile: StyleProfile,
    pos_retention_rates: dict[str, float] | None = None,
    learned_symbols: dict[str, str] | None = None,
) -> str:
    """Genera il System Prompt che istruisce Gemini a replicare lo stile Caviardage di Maria."""
    rules_text = "\n".join(f"- {r}" for r in style_profile.rules) if style_profile.rules else (
        "- Elimina articoli (DET), preposizioni deboli (ADP), ausiliari (AUX) e verbi finiti discorsivi.\n"
        "- Mantieni solo i concetti portanti (PROPN, NUM, NOUN, ADJ) e i participi/gerundi/infiniti.\n"
        "- Sostituisci 'più' con '+', 'non' con 'no', i secoli con '400/'500.\n"
        "- Sostituisci i complementi chiave dopo participi/gerundi con Domande-Trigger tra parentesi: (da cosa?), (cosa?), (a cosa?), (da chi?)."
    )

    pos_info = ""
    if pos_retention_rates:
        sorted_pos = ", ".join(f"{k}: {int(v * 100)}%" for k, v in sorted(pos_retention_rates.items(), key=lambda x: -x[1]))
        pos_info = f"\nTassi empirici di mantenimento per categoria grammaticale UD dello studente:\n  {sorted_pos}\n"

    sym_info = ""
    if learned_symbols:
        sym_str = ", ".join(f"'{k}' -> '{v}'" for k, v in list(learned_symbols.items())[:12])
        sym_info = f"\nDizionario simboli dello studente:\n  {sym_str}\n"

    return f"""Sei un assistente pedagogico specializzato nell'apprendimento inclusivo per studenti universitari con DSA (caso studio: "Stile Maria" - Caviardage e Griglia Spaziale).

Il tuo compito è trasformare un nuovo paragrafo di studio in uno schema **Caviardage + Griglia a 3 Colonne** che replichi fedelmente lo stile personale dello studente.

PROFILO DI STILE DELLO STUDENTE ({style_profile.name}):
- Percentuale target di parole mantenute nel Caviardage (`keptTokenRatio`): {int(style_profile.keptTokenRatio * 100)}% (svuota il restante {int((1 - style_profile.keptTokenRatio) * 100)}%)
- Frequenza Domande-Trigger (`triggerQuestionRatio`): {int(style_profile.triggerQuestionRatio * 100)}%
- Granularità preferita: {style_profile.preferredGranularity}
{pos_info}{sym_info}
REGOLE STILISTICHE APPRESE DAGLI APPUNTI DELLO STUDENTE:
{rules_text}

VINCOLI FONDAMENTALI (ZERO ALLUCINAZIONI):
1. Nel Caviardage NON devi mai cambiare l'ordine o il testo delle parole del paragrafo originale: riceverai i token già numerati e dovrai indicare quali tenere (`kept: true/false`), eventuali simboli (`symbolReplacement`) e quali token costituiscono la risposta nascosta di una domanda-trigger (`isHiddenAnswer: true`).
2. Nella Griglia di Maria (`mariaRow`), usa:
   - `leftAnchor`: il soggetto, autore, data o concetto-ancora iniziale;
   - `centerConcept`: l'azione o concetto centrale svuotato (con le 3 varianti `keyword`, `phrase`, `full`);
   - `logicalOperator`: uno tra `"→"`, `"="`, `"≠"`, `"+"`, `"//"`;
   - `rightTarget`: la conseguenza/complemento oppure una Domanda-Trigger attiva tra parentesi (es. `"regolato (da cosa?)"`, `"rispettando (cosa?)"`, `"attacchi + duri (a cosa?)"`) con la risposta esatta in `answerVariants`.
3. Rispondi ESCLUSIVAMENTE con un oggetto JSON valido conforme allo schema richiesto."""


def build_caviardage_user_prompt(
    baseline_block: StudyBlock,
    aligned_examples: Sequence[AlignedCaviardagePair] = (),
) -> str:
    """
    Costruisce il prompt utente per un paragrafo specifico, includendo gli esempi
    Few-Shot reali allineati (`Testo Originale -> Schema Caviardage di Maria`) e
    la pre-analisi morfosintattica UD.
    """
    examples_section = ""
    if aligned_examples:
        ex_blocks: list[str] = []
        for idx, ex in enumerate(aligned_examples[:3], start=1):
            triggers_str = ", ".join(
                f"{t.get('hookWord', '')} {t.get('question', '')} [risposta nascosta: '{t.get('hiddenAnswer', '')}']"
                for t in ex.triggerQuestionsDetected
            ) or "nessuna"
            ex_blocks.append(
                f"--- ESEMPIO REALE {idx} (Compressione: {int((1 - ex.keptTokenRatio) * 100)}% parole barrate) ---\n"
                f"TESTO ORIGINALE:\n{ex.sourceParagraph}\n\n"
                f"SCHEMA CAVIARDAGE FATTO DALLO STUDENTE:\n{ex.userSchemaRaw}\n"
                f"PAROLE TENUTE: {', '.join(ex.keptWords[:25])}\n"
                f"DOMANDE-TRIGGER INSERITE: {triggers_str}\n"
            )
        examples_section = "ESEMPI REALI DI COME LO STUDENTE TRASFORMA IL TESTO IN CAVIARDAGE:\n\n" + "\n".join(ex_blocks) + "\n"

    # Passiamo la bozza pre-analizzata da SpacyItalianProcessor così Gemini ha già gli ID esatti dei token
    draft_json = baseline_block.model_dump_json(indent=2)

    return f"""{examples_section}
ORA APPLICA LO STESSO IDENTICO STILE CAVIARDAGE AL SEGUENTE NUOVO PARAGRAFO:

TESTO ORIGINALE DEL NUOVO PARAGRAFO:
\"\"\"{baseline_block.sourceParagraph}\"\"\"

BOZZA PRE-ANALIZZATA DAL MOTORE MORFOSINTATTICO UD (mantieni gli stessi `id` e `text` dei `caviardageTokens`, ma perfeziona `kept`, `symbolReplacement`, `isHiddenAnswer`, `role` e perfeziona `mariaRow` e `graphRepresentation` imitando gli esempi reali dello studente):
{draft_json}

Restituisci l'oggetto JSON `StudyBlock` perfezionato (senza markdown di contorno)."""
