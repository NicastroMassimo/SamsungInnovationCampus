/**
 * PROFILO DI STILE
 * ----------------
 * Specchio di `backend/app/schemas/style_dna.py`. Ogni modifica va fatta in entrambi.
 *
 * Lo stile di uno studente è fatto di tre cose, e tutte e tre entrano in OGNI generazione:
 *  1. `schemaType`: il tipo di schema scelto (catalogo);
 *  2. `description` / `styleNotes` / `stats`: com'è il suo stile, a parole e in numeri
 *     misurati sui suoi schemi (nessun valore inventato o fissato a mano);
 *  3. gli esempi: i suoi schemi già fatti (archivio locale del backend) e le
 *     correzioni salvate nell'editor (`examples`).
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
  examples: StyleExample[];
  corrections: CorrectionEntry[];
  updatedAt: string;
}

/** Un profilo nuovo e vuoto: lo stile si costruisce caricando schemi o descrivendolo. */
export function createStyleProfile(name: string, id = `style_${Date.now().toString(36)}`): StyleProfile {
  return {
    id,
    name,
    schemaType: DEFAULT_SCHEMA_TYPE,
    description: '',
    styleNotes: [],
    examples: [],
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
