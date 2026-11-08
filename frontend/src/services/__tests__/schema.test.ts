/**
 * Test del contratto dati, delle operazioni di modifica e del DiffCalculator.
 * Esegui con:  npm test
 */
import { produce } from 'immer';
import { describe, expect, it } from 'vitest';
import { parseStudySchema, type StudySchema } from '../../domain/study-schema';
import { createMariaStyleProfile } from '../../domain/style-dna';
import { getDemoSchema } from '../demo-loader';
import { applyDiffToProfile, calculateDiff } from '../diff-calculator';
import { createOfflineDraft, normalizeWord, tokenizeItalian } from '../offline-draft';
import {
  addEdge,
  addSubRow,
  editCellText,
  removeNodes,
  setGlobalGranularity,
  setOperator,
  stepCellLevel,
  toggleToken,
  toggleTriggerQuestion,
  type Recipe,
} from '../schema-service';

const run = (s: StudySchema, ...recipes: Recipe[]) => recipes.reduce((acc, r) => produce(acc, r), s);

describe('StudySchema (Zod)', () => {
  it('il dataset demo di Maria rispetta il contratto', () => {
    const demo = getDemoSchema();
    expect(demo.blocks.length).toBeGreaterThan(0);
    for (const b of demo.blocks) {
      expect(b.mariaRow.centerConcept.variants.keyword).toBeTruthy();
      expect(b.mariaRow.centerConcept.variants.full).toBeTruthy();
    }
  });

  it("accetta il JSON d'esempio dell'architettura (subRows senza leftAnchor)", () => {
    const demo = structuredClone(getDemoSchema()) as unknown as Record<string, unknown>;
    const parsed = parseStudySchema(demo);
    expect(parsed.ok).toBe(true);
  });

  it('rifiuta un JSON senza blocchi con un messaggio leggibile', () => {
    const parsed = parseStudySchema({ id: 'x', title: 'x' });
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) expect(parsed.error).toContain('blocks');
  });
});

describe('Operazioni di modifica', () => {
  const demo = getDemoSchema();
  const b1 = demo.blocks[0];

  it('toggleToken inverte kept', () => {
    const t = b1.caviardageTokens[1];
    const next = run(demo, toggleToken(b1.id, t.id));
    expect(next.blocks[0].caviardageTokens[1].kept).toBe(!t.kept);
    expect(demo.blocks[0].caviardageTokens[1].kept).toBe(t.kept); // immutabile
  });

  it('slider globale imposta la granularità ovunque', () => {
    const next = run(demo, setGlobalGranularity('full'));
    expect(next.defaultGranularity).toBe('full');
    expect(next.blocks.every((b) => b.mariaRow.centerConcept.activeLevel === 'full')).toBe(true);
    expect(next.blocks.every((b) => b.graphRepresentation.nodes.every((n) => n.activeLevel === 'full'))).toBe(true);
  });

  it('[+]/[-] restano nei limiti', () => {
    const ref = { kind: 'center' as const, blockId: b1.id };
    const up = run(demo, stepCellLevel(ref, 1), stepCellLevel(ref, 1), stepCellLevel(ref, 1));
    expect(up.blocks[0].mariaRow.centerConcept.activeLevel).toBe('full');
    const down = run(up, stepCellLevel(ref, -1), stepCellLevel(ref, -1), stepCellLevel(ref, -1));
    expect(down.blocks[0].mariaRow.centerConcept.activeLevel).toBe('keyword');
  });

  it('editCellText modifica solo la variante del livello attivo', () => {
    const next = run(demo, editCellText({ kind: 'center', blockId: b1.id }, 'attacchi ++'));
    expect(next.blocks[0].mariaRow.centerConcept.variants.keyword).toBe('attacchi ++');
    expect(next.blocks[0].mariaRow.centerConcept.variants.full).toBe(b1.mariaRow.centerConcept.variants.full);
  });

  it('removeNodes elimina anche le frecce collegate', () => {
    const next = run(demo, removeNodes(b1.id, ['b1_n2']));
    const g = next.blocks[0].graphRepresentation;
    expect(g.nodes.some((n) => n.id === 'b1_n2')).toBe(false);
    expect(g.edges.some((e) => e.source === 'b1_n2' || e.target === 'b1_n2')).toBe(false);
  });

  it('addEdge non duplica una freccia esistente', () => {
    const next = run(demo, addEdge(b1.id, 'b1_n1', 'b1_n2'));
    expect(next.blocks[0].graphRepresentation.edges.length).toBe(b1.graphRepresentation.edges.length);
  });
});

describe('DiffCalculator', () => {
  const demo = getDemoSchema();
  const b1 = demo.blocks[0];

  it('nessuna modifica = zero cambiamenti', () => {
    expect(calculateDiff(demo, demo).totalChanges).toBe(0);
  });

  it('rileva parole, testi, simboli, domande e granularità', () => {
    const struckToken = b1.caviardageTokens.find((t) => !t.kept)!;
    const edited = run(
      demo,
      toggleToken(b1.id, struckToken.id),
      editCellText({ kind: 'anchor', blockId: b1.id }, 'G. Hegel'),
      setOperator(b1.id, '≠'),
      toggleTriggerQuestion(b1.id), // da domanda a risposta esplicita
      addSubRow(b1.id),
      setGlobalGranularity('full'),
    );
    const diff = calculateDiff(demo, edited);
    expect(diff.tokensReactivated).toContain(struckToken.text);
    expect(diff.textEdits.some((e) => e.after === 'G. Hegel')).toBe(true);
    expect(diff.operatorChanges[0]).toMatchObject({ before: '→', after: '≠' });
    expect(diff.triggerQuestionsRemoved).toBe(1);
    expect(diff.rowsAdded).toBe(1);
    expect(diff.granularityPreference).toBe('full_discourse');
  });

  it('aggiorna lo Style DNA locale con esempi few-shot', () => {
    const edited = run(demo, setOperator(b1.id, '='), editCellText({ kind: 'center', blockId: b1.id }, 'attacchi duri'));
    const diff = calculateDiff(demo, edited);
    const { profile, learned } = applyDiffToProfile(createMariaStyleProfile(), diff, edited);
    expect(profile.symbolUsage['=']).toBe(1);
    expect(profile.fewShotExamples).toHaveLength(1);
    expect(profile.fewShotExamples[0].sourceParagraph).toBe(b1.sourceParagraph);
    expect(profile.diffHistory).toHaveLength(1);
    expect(learned.length).toBeGreaterThan(0);
  });
});

describe('Bozza offline', () => {
  it('separa elisioni e punteggiatura', () => {
    expect(tokenizeItalian("Per Hegel l'arte è bella, dell'Oriente.")).toEqual(['Per', 'Hegel', "l'", 'arte', 'è', 'bella', ',', "dell'", 'Oriente', '.']);
  });

  it('barra le parole vuote e produce uno schema valido', () => {
    const draft = createOfflineDraft(["L'arte è la prima forma dello spirito assoluto."], { title: 'Test' });
    expect(parseStudySchema(draft).ok).toBe(true);
    const kept = draft.blocks[0].caviardageTokens.filter((t) => t.kept).map((t) => t.text);
    expect(kept).toEqual(['arte', 'prima', 'forma', 'spirito', 'assoluto']);
    expect(draft.blocks[0].mariaRow.leftAnchor).toBe('arte');
  });

  it('normalizza le parole evidenziate sul PDF', () => {
    expect(normalizeWord("l'arte")).toBe('arte');
    expect(normalizeWord('Estetico,')).toBe('estetico');
    expect(normalizeWord("dell'")).toBe('');
  });

  it('con parole chiave scelte sul PDF tiene solo quelle', () => {
    const draft = createOfflineDraft(
      [{ text: "Hegel muove gli attacchi più duri contro l'arte romantica.", keywords: ['Hegel', 'attacchi', 'duri', "l'arte"] }],
      {
        title: 'Test',
      },
    );
    const kept = draft.blocks[0].caviardageTokens.filter((t) => t.kept).map((t) => t.text);
    expect(kept).toEqual(['Hegel', 'attacchi', 'duri', 'arte']);
    expect(draft.blocks[0].mariaRow.leftAnchor).toBe('Hegel');
    expect(draft.blocks[0].mariaRow.centerConcept.variants.keyword).toBe('attacchi duri arte');
  });
});
