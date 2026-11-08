/**
 * PROFILO DI STILE (Style DNA) e risultato del DIFF
 * -------------------------------------------------
 * Il profilo descrive "come piace lo schema" allo studente. Per ora viene
 * aggiornato localmente dal DiffCalculator; quando il backend sarà pronto
 * verrà anche inviato a `POST /api/learn-from-diff` e `/api/generate-schema`.
 */
import type { MariaRow } from './study-schema';

/** Preferenza di densità testuale dedotta dalle modifiche. */
export type GranularityPreference = 'telegraphic' | 'conceptual_phrases' | 'full_discourse';

export const GRANULARITY_PREFERENCE_LABELS: Record<GranularityPreference, string> = {
  telegraphic: 'Telegrafico (parole chiave)',
  conceptual_phrases: 'Sintagmi concettuali',
  full_discourse: 'Frasi complete',
};

/** Coppia (testo originale -> schema corretto dallo studente) usata come esempio Few-Shot. */
export interface FewShotExample {
  sourceParagraph: string;
  userRow: MariaRow;
  savedAt: string;
}

/** Riassunto compatto di un salvataggio con diff (cronologia). */
export interface DiffHistoryEntry {
  schemaId: string;
  savedAt: string;
  totalChanges: number;
  granularityPreference: GranularityPreference;
}

export interface StyleProfile {
  id: string;
  name: string;
  description: string;
  /** Regole testuali leggibili (verranno iniettate nel prompt dall'LLM). */
  rules: string[];
  preferredGranularity: GranularityPreference;
  /** Quante volte lo studente ha usato ciascun simbolo (=, ≠, +, //, →). */
  symbolUsage: Record<string, number>;
  /** Percentuale di parole tenute nel caviardage (0..1): più bassa = più sintesi. */
  keptTokenRatio: number;
  /** Percentuale di righe con domanda-trigger (0..1). */
  triggerQuestionRatio: number;
  fewShotExamples: FewShotExample[];
  diffHistory: DiffHistoryEntry[];
  updatedAt: string;
}

/** Profilo iniziale "Stile Maria" (caso studio principale). */
export function createMariaStyleProfile(): StyleProfile {
  return {
    id: 'style_maria_v1',
    name: 'Stile Maria',
    description: 'Griglia a 3 colonne + caviardage + domande-trigger tra parentesi.',
    rules: [
      'Elimina articoli, preposizioni e verbi ausiliari (svuotamento sintattico).',
      'Usa simboli al posto delle parole: =, ≠, +, //, →.',
      'Ancora a sinistra, concetto al centro, conseguenza a destra.',
      'Sostituisci i complementi chiave con domande-trigger, es. (contro cosa?).',
    ],
    preferredGranularity: 'telegraphic',
    symbolUsage: { '→': 0, '=': 0, '≠': 0, '+': 0, '//': 0 },
    keptTokenRatio: 0.4,
    triggerQuestionRatio: 0.8,
    fewShotExamples: [],
    diffHistory: [],
    updatedAt: new Date().toISOString(),
  };
}

// ---------------------------------------------------------------------------
// Risultato del confronto tra schema proposto dall'AI e schema modificato
// ---------------------------------------------------------------------------

export interface TextEdit {
  blockId: string;
  /** Dove è avvenuta la modifica, es. "Griglia › concetto centrale (keyword)". */
  where: string;
  before: string;
  after: string;
}

export interface SchemaDiff {
  /** Parole riattivate nel caviardage (erano barrate, ora tenute). */
  tokensReactivated: string[];
  /** Parole barrate dallo studente (erano tenute). */
  tokensRemoved: string[];
  textEdits: TextEdit[];
  triggerQuestionsAdded: number;
  triggerQuestionsRemoved: number;
  operatorChanges: { blockId: string; before: string; after: string }[];
  /** Quanti testi sono mostrati per ciascun livello nello schema finale. */
  granularityCounts: Record<'keyword' | 'phrase' | 'full', number>;
  granularityPreference: GranularityPreference;
  rowsAdded: number;
  rowsRemoved: number;
  graphNodesAdded: number;
  graphNodesRemoved: number;
  graphEdgesAdded: number;
  graphEdgesRemoved: number;
  totalChanges: number;
}
