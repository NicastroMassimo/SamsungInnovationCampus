/**
 * DIFF CALCULATOR (Apprendimento dalle modifiche)
 * -----------------------------------------------
 * Confronta lo schema proposto dall'AI (`initialAiSchema`) con quello
 * modificato dallo studente e:
 *   1. elenca cosa è cambiato (parole, testi, domande, simboli, granularità);
 *   2. aggiorna il profilo di stile LOCALE (Style DNA).
 *
 * Nota: le modifiche "di studio" (svelare una risposta, cambiare vista,
 * spostare un nodo) NON sono considerate preferenze di stile e vengono ignorate.
 * Quando il backend sarà pronto, lo stesso diff verrà inviato a
 * `POST /api/learn-from-diff` per un aggiornamento più intelligente.
 */
import type { MariaRow, MariaSubRow, StudyBlock, StudySchema } from '../domain/study-schema';
import { GRANULARITY_PREFERENCE_LABELS, type GranularityPreference, type SchemaDiff, type StyleProfile, type TextEdit } from '../domain/style-dna';
import { keptRatio } from './schema-service';

const MAX_FEW_SHOT = 20;
const MAX_HISTORY = 50;

/** "1 parola" / "3 parole" */
const n = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

function rowsOf(block: StudyBlock): (MariaRow | MariaSubRow)[] {
  return [block.mariaRow, ...block.mariaRow.subRows];
}

/** Livello di granularità più usato -> preferenza di stile. */
function preferenceFrom(counts: SchemaDiff['granularityCounts']): GranularityPreference {
  if (counts.full > counts.phrase && counts.full > counts.keyword) return 'full_discourse';
  if (counts.phrase > counts.keyword) return 'conceptual_phrases';
  return 'telegraphic';
}

export function calculateDiff(initial: StudySchema, current: StudySchema): SchemaDiff {
  const diff: SchemaDiff = {
    tokensReactivated: [],
    tokensRemoved: [],
    textEdits: [],
    triggerQuestionsAdded: 0,
    triggerQuestionsRemoved: 0,
    operatorChanges: [],
    granularityCounts: { keyword: 0, phrase: 0, full: 0 },
    granularityPreference: 'telegraphic',
    rowsAdded: 0,
    rowsRemoved: 0,
    graphNodesAdded: 0,
    graphNodesRemoved: 0,
    graphEdgesAdded: 0,
    graphEdgesRemoved: 0,
    totalChanges: 0,
  };

  const initialBlocks = new Map(initial.blocks.map((b) => [b.id, b]));

  for (const block of current.blocks) {
    // Granularità finale scelta dallo studente (conta anche i blocchi nuovi)
    for (const row of rowsOf(block)) {
      diff.granularityCounts[row.centerConcept.activeLevel] += 1;
      diff.granularityCounts[row.rightTarget.activeLevel] += 1;
    }

    const before = initialBlocks.get(block.id);
    if (!before) continue;

    // 1) Caviardage: parole riattivate / barrate
    const beforeTokens = new Map(before.caviardageTokens.map((t) => [t.id, t]));
    for (const token of block.caviardageTokens) {
      const old = beforeTokens.get(token.id);
      if (!old || old.kept === token.kept) continue;
      (token.kept ? diff.tokensReactivated : diff.tokensRemoved).push(token.text);
    }

    // 2) Griglia: confronto riga per riga (stessa posizione)
    const oldRows = rowsOf(before);
    const newRows = rowsOf(block);
    diff.rowsAdded += Math.max(0, newRows.length - oldRows.length);
    diff.rowsRemoved += Math.max(0, oldRows.length - newRows.length);

    newRows.forEach((row, i) => {
      const old = oldRows[i];
      if (!old) return;
      const label = i === 0 ? 'Griglia' : `Griglia › sotto-riga ${i}`;
      const edit = (where: string, a: string | undefined, b: string | undefined) => {
        if ((a ?? '') !== (b ?? '')) diff.textEdits.push({ blockId: block.id, where: `${label} › ${where}`, before: a ?? '', after: b ?? '' });
      };
      edit('ancora', old.leftAnchor, row.leftAnchor);
      for (const lvl of ['keyword', 'phrase', 'full'] as const) {
        edit(`concetto (${lvl})`, old.centerConcept.variants[lvl], row.centerConcept.variants[lvl]);
        edit(`risposta (${lvl})`, old.rightTarget.answerVariants[lvl], row.rightTarget.answerVariants[lvl]);
      }
      if (row.rightTarget.isTriggerQuestion) edit('domanda', old.rightTarget.questionText, row.rightTarget.questionText);

      if (!old.rightTarget.isTriggerQuestion && row.rightTarget.isTriggerQuestion) diff.triggerQuestionsAdded += 1;
      if (old.rightTarget.isTriggerQuestion && !row.rightTarget.isTriggerQuestion) diff.triggerQuestionsRemoved += 1;
      if (old.logicalOperator !== row.logicalOperator)
        diff.operatorChanges.push({ blockId: block.id, before: old.logicalOperator, after: row.logicalOperator });
    });

    // 3) Mappa: nodi/frecce aggiunti o rimossi e testi modificati (le posizioni sono ignorate)
    const oldNodes = new Map(before.graphRepresentation.nodes.map((n) => [n.id, n]));
    const newNodeIds = new Set(block.graphRepresentation.nodes.map((n) => n.id));
    for (const node of block.graphRepresentation.nodes) {
      const old = oldNodes.get(node.id);
      if (!old) {
        diff.graphNodesAdded += 1;
        continue;
      }
      for (const lvl of ['keyword', 'phrase', 'full'] as const)
        if (old.variants[lvl] !== node.variants[lvl])
          diff.textEdits.push({ blockId: block.id, where: `Mappa › nodo (${lvl})`, before: old.variants[lvl], after: node.variants[lvl] });
    }
    diff.graphNodesRemoved += [...oldNodes.keys()].filter((id) => !newNodeIds.has(id)).length;

    const edgeKey = (e: { source: string; target: string }) => `${e.source}->${e.target}`;
    const oldEdges = new Set(before.graphRepresentation.edges.map(edgeKey));
    const newEdges = new Set(block.graphRepresentation.edges.map(edgeKey));
    diff.graphEdgesAdded += [...newEdges].filter((k) => !oldEdges.has(k)).length;
    diff.graphEdgesRemoved += [...oldEdges].filter((k) => !newEdges.has(k)).length;
  }

  // Granularità: conta come modifica solo se diversa dalla proposta iniziale
  const initialCounts = { keyword: 0, phrase: 0, full: 0 };
  for (const b of initial.blocks)
    for (const row of rowsOf(b)) {
      initialCounts[row.centerConcept.activeLevel] += 1;
      initialCounts[row.rightTarget.activeLevel] += 1;
    }
  const granularityChanged = (['keyword', 'phrase', 'full'] as const).some((l) => initialCounts[l] !== diff.granularityCounts[l]);

  diff.granularityPreference = preferenceFrom(diff.granularityCounts);
  diff.totalChanges =
    diff.tokensReactivated.length +
    diff.tokensRemoved.length +
    diff.textEdits.length +
    diff.triggerQuestionsAdded +
    diff.triggerQuestionsRemoved +
    diff.operatorChanges.length +
    diff.rowsAdded +
    diff.rowsRemoved +
    diff.graphNodesAdded +
    diff.graphNodesRemoved +
    diff.graphEdgesAdded +
    diff.graphEdgesRemoved +
    (granularityChanged ? 1 : 0);
  return diff;
}

/**
 * Aggiorna il profilo di stile con quanto appreso dal diff (regole semplici e
 * trasparenti, così lo studente capisce cosa è cambiato).
 * Restituisce un nuovo profilo + frasi leggibili da mostrare nella modale.
 */
export function applyDiffToProfile(profile: StyleProfile, diff: SchemaDiff, current: StudySchema): { profile: StyleProfile; learned: string[] } {
  const learned: string[] = [];
  const next: StyleProfile = structuredClone(profile);

  // Granularità preferita
  if (next.preferredGranularity !== diff.granularityPreference) {
    learned.push(`Preferisci una densità di testo diversa: ora "${GRANULARITY_PREFERENCE_LABELS[diff.granularityPreference]}".`);
    next.preferredGranularity = diff.granularityPreference;
  }

  // Simboli usati
  for (const change of diff.operatorChanges) {
    next.symbolUsage[change.after] = (next.symbolUsage[change.after] ?? 0) + 1;
  }
  if (diff.operatorChanges.length) {
    const symbols = [...new Set(diff.operatorChanges.map((c) => c.after))].join(' ');
    learned.push(`Hai scelto questi simboli: ${symbols}. Li userò più spesso.`);
  }

  // Grado di sintesi del caviardage (media mobile: 70% storico, 30% nuovo)
  const ratio = keptRatio(current.blocks).ratio;
  const oldRatio = next.keptTokenRatio;
  next.keptTokenRatio = Math.round((oldRatio * 0.7 + ratio * 0.3) * 100) / 100;
  if (diff.tokensRemoved.length > diff.tokensReactivated.length)
    learned.push(`Hai barrato ${n(diff.tokensRemoved.length, 'parola', 'parole')}: aumento il grado di sintesi.`);
  else if (diff.tokensReactivated.length > diff.tokensRemoved.length)
    learned.push(`Hai riattivato ${n(diff.tokensReactivated.length, 'parola', 'parole')}: lascerò più testo nel caviardage.`);

  // Frequenza delle domande-trigger
  const rows = current.blocks.flatMap(rowsOf);
  const triggerRatio = rows.length ? rows.filter((r) => r.rightTarget.isTriggerQuestion).length / rows.length : 0;
  next.triggerQuestionRatio = Math.round((next.triggerQuestionRatio * 0.7 + triggerRatio * 0.3) * 100) / 100;
  if (diff.triggerQuestionsAdded) learned.push(`Hai aggiunto ${n(diff.triggerQuestionsAdded, 'domanda-trigger', 'domande-trigger')}: ne proporrò di più.`);
  if (diff.triggerQuestionsRemoved) learned.push(`Hai tolto ${n(diff.triggerQuestionsRemoved, 'domanda-trigger', 'domande-trigger')}: ne proporrò di meno.`);

  // Esempi Few-Shot: i blocchi modificati diventano esempi del "tuo" stile
  const editedBlockIds = new Set<string>(diff.textEdits.map((e: TextEdit) => e.blockId));
  diff.operatorChanges.forEach((c) => editedBlockIds.add(c.blockId));
  for (const block of current.blocks) {
    if (!editedBlockIds.has(block.id)) continue;
    next.fewShotExamples.unshift({
      sourceParagraph: block.sourceParagraph,
      userRow: structuredClone(block.mariaRow),
      savedAt: new Date().toISOString(),
    });
  }
  next.fewShotExamples = next.fewShotExamples.slice(0, MAX_FEW_SHOT);
  if (editedBlockIds.size)
    learned.push(`Salvat${editedBlockIds.size === 1 ? 'o 1 esempio personale' : `i ${editedBlockIds.size} esempi personali`} per i prossimi schemi.`);

  next.diffHistory = [
    { schemaId: current.id, savedAt: new Date().toISOString(), totalChanges: diff.totalChanges, granularityPreference: diff.granularityPreference },
    ...next.diffHistory,
  ].slice(0, MAX_HISTORY);

  if (!learned.length) learned.push('Nessuna nuova preferenza: lo schema rispecchia già il tuo stile.');
  return { profile: next, learned };
}
