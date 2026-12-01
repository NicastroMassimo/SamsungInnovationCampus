/**
 * PROFILO DI STILE
 * ----------------
 * Specchio di `backend/app/schemas/style_dna.py`. Ogni modifica va fatta in entrambi.
 *
 * Lo stile di uno studente è fatto di tre cose, e tutte e tre entrano in OGNI generazione:
 *  1. `schemaType`: il tipo di schema scelto (catalogo);
 *  2. `description` / `styleNotes` / `stats`: com'è il suo stile, a parole e in numeri
 *     misurati sui suoi schemi (nessun valore inventato o fissato a mano);
 *  3. gli esempi: le correzioni salvate nell'editor (`examples`) e i suoi schemi
 *     già fatti (`uploadedExamples`).
 *
 * Tutto il profilo sta nel browser (IndexedDB) e viaggia con ogni richiesta: il
 * backend non conserva dati degli studenti. Per non perderlo, o per portarlo su
 * un altro dispositivo, si esporta e si importa come file (`services/profile-file.ts`).
 */
import type { Arrangement, SchemaElement, SchemaLink } from './study-schema';
import { DEFAULT_SCHEMA_TYPE } from './catalog';

/** Com'è disposto uno schema dello studente (letto dall'immagine): regole, non coordinate. */
export interface ExampleLayout {
  arrangement?: Arrangement;
  colorRule?: 'per_branch' | 'mixed' | 'none';
  rootFramed?: boolean;
  shape?: 'rect' | 'pill' | 'none';
}

export interface StyleExample {
  text: string;
  elements: SchemaElement[];
  links?: SchemaLink[];
  schemaType?: string;
  layout?: ExampleLayout;
  savedAt?: string;
  /** La coppia appunti + schema da cui viene (pagina "Appunti e schemi caricati"); assente per gli esempi più vecchi. */
  pairId?: string;
}

export interface StyleStats {
  examples: number;
  elementsPer100Words?: number;
  wordsPerElement?: number;
  copiedShare?: number;
  questionShare?: number;
  indentedShare?: number;
  multiGroupShare?: number;
  maxIndent?: number;
  linksPerElement?: number;
  symbols?: Record<string, number>;
  /** La disposizione più frequente nei suoi schemi, e su quanti è stata osservata. */
  layout?: ExampleLayout & { observed: number };
}

/** Riepilogo di un salvataggio con correzioni: serve anche a misurare le prove con lo studente. */
export interface CorrectionEntry {
  schemaId: string;
  savedAt: string;
  added: number;
  removed: number;
  changed: number;
  moved: number;
}

export interface StyleProfile {
  id: string;
  name: string;
  schemaType: string;
  description: string;
  styleNotes: string[];
  stats?: StyleStats;
  /** Dalle correzioni, la più recente prima. */
  examples: StyleExample[];
  /** Dai suoi schemi già fatti (pagina "Il mio stile"). Facoltativo: i profili salvati prima del 15/11 non lo hanno. */
  uploadedExamples?: StyleExample[];
  corrections: CorrectionEntry[];
  /** Impronta deterministica di `uploadedExamples` al momento dell'ultima analisi AI. */
  analyzedSignature?: string;
  /** Numero di pezzi caricati inclusi nell'ultima analisi AI. */
  analyzedExamplesCount?: number;
  updatedAt: string;
}

/** Firma deterministica degli esempi caricati: cambia se si aggiungono o tolgono coppie. */
export function uploadedExamplesSignature(examples: StyleExample[] = []): string {
  const byPair = new Map<string, number>();
  let totalElements = 0;
  for (const e of examples) {
    const k = e.pairId ?? '__legacy__';
    byPair.set(k, (byPair.get(k) ?? 0) + 1);
    totalElements += e.elements.length;
  }
  const parts = [...byPair.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, count]) => `${k}=${count}`)
    .join(',');
  return `v1:${examples.length}:${totalElements}:${parts}`;
}

/** true se lo stile era già stato analizzato ma le coppie caricate sono cambiate dopo l'ultima analisi. */
export function isAnalysisStale(profile: StyleProfile): boolean {
  const hasAnalysis = profile.description.trim().length > 0 || profile.styleNotes.length > 0;
  if (!hasAnalysis || !profile.analyzedSignature) return false;
  return uploadedExamplesSignature(profile.uploadedExamples) !== profile.analyzedSignature;
}

/** Aggiunge in coda gli esempi nuovi, saltando quelli già presenti (stesso brano, stesso numero di elementi). Come `merge_examples` nel backend. */
export function mergeExamples(known: StyleExample[], incoming: StyleExample[]): StyleExample[] {
  const key = (e: StyleExample) => `${e.text}\u0000${e.elements.length}`;
  const seen = new Set(known.map(key));
  const merged = [...known];
  for (const e of incoming) {
    if (seen.has(key(e))) continue;
    seen.add(key(e));
    merged.push(e);
  }
  return merged;
}

/** Stato di preparazione dello stile: vuoto, caricato ma non ancora analizzato dall'IA, oppure pronto. */
export type StyleReadiness = 'empty' | 'needs_analysis' | 'ready';

export function getStyleReadiness(profile: StyleProfile): StyleReadiness {
  const hasAnalysis = profile.description.trim().length > 0 || profile.styleNotes.length > 0;
  if (hasAnalysis || profile.examples.length > 0) return 'ready';
  if ((profile.uploadedExamples?.length ?? 0) > 0) return 'needs_analysis';
  return 'empty';
}

/** Un profilo nuovo e vuoto: lo stile si costruisce caricando schemi o descrivendolo. */
export function createStyleProfile(
  name: string,
  id = `style_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
): StyleProfile {
  return {
    id,
    name,
    schemaType: DEFAULT_SCHEMA_TYPE,
    description: '',
    styleNotes: [],
    examples: [],
    uploadedExamples: [],
    corrections: [],
    updatedAt: new Date().toISOString(),
  };
}

/** Le misure in frasi semplici, per lo studente. */
export function describeStats(stats: StyleStats | undefined): string[] {
  if (!stats || !stats.examples) return [];
  const out: string[] = [];
  const pct = (v: number) => `${Math.round(v * 100)}%`;
  if (stats.elementsPer100Words != null) out.push(`Scrivi circa ${stats.elementsPer100Words.toLocaleString('it-IT')} righe ogni 100 parole di testo.`);
  if (stats.wordsPerElement != null) out.push(`In media ${stats.wordsPerElement.toLocaleString('it-IT')} parole per riga.`);
  if (stats.copiedShare != null) out.push(`${pct(stats.copiedShare)} delle tue parole è copiato identico dal testo.`);
  if (stats.indentedShare != null) out.push(`${pct(stats.indentedShare)} delle righe è rientrato.`);
  if (stats.multiGroupShare) out.push(`${pct(stats.multiGroupShare)} delle righe ha più gruppi di parole distanziati.`);
  if (stats.questionShare) out.push(`${pct(stats.questionShare)} delle righe è una domanda tra parentesi.`);
  const l = stats.layout;
  if (l?.arrangement) {
    const name = {
      balanced: 'a due lati, bilanciate',
      radial: 'a raggiera',
      tree: 'ad albero dall’alto',
      right: 'da sinistra a destra',
      timeline: 'a linea del tempo',
      cycle: 'a ciclo',
      free: 'libere, sparse sulla pagina',
    }[l.arrangement];
    const colors = l.colorRule === 'per_branch' ? ', con un colore per ogni ramo' : l.colorRule === 'none' ? ', senza colori' : '';
    out.push(`Le tue mappe sono ${name}${colors} (visto in ${l.observed} schemi).`);
  }
  if (stats.symbols && Object.keys(stats.symbols).length) out.push(`Simboli che usi: ${Object.keys(stats.symbols).join(' ')}`);
  return out;
}
