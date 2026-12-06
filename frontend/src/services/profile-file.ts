/**
 * PROFILO DI STILE SU FILE (esporta / importa)
 * --------------------------------------------
 * Il profilo (tipo, indicazioni, correzioni, schemi già fatti) vive solo in questo
 * browser: il backend non conserva niente. Per non perderlo quando si cancellano i
 * dati del sito, o per portarlo su un altro computer o tablet, lo si salva su file.
 *
 * Un file importato può essere:
 *  - un PROFILO intero (esportato con "Esporta questo stile"): oggetto con `id` e `name`;
 *  - un ELENCO DI ESEMPI (array), come quelli scritti da `backend/scripts/import_pair.py`
 *    o i vecchi archivi `backend/local_data/examples/<id>.json`: si aggiungono allo stile attivo.
 * Tutto viene controllato con Zod prima di entrare in IndexedDB.
 */
import { z } from 'zod';
import { CATALOG } from '../domain/catalog';
import { ArrangementSchema, SchemaElementSchema, SchemaLinkSchema } from '../domain/study-schema';
import type { StyleExample, StyleProfile, StyleStats } from '../domain/style-dna';
import { download, safeFileName } from './export';

const StyleExampleSchema = z.object({
  text: z.string().default(''),
  elements: z.array(SchemaElementSchema),
  links: z.array(SchemaLinkSchema).optional(),
  schemaType: z.string().optional(),
  layout: z
    .object({
      arrangement: ArrangementSchema.optional(),
      colorRule: z.enum(['per_branch', 'mixed', 'none']).optional(),
      rootFramed: z.boolean().optional(),
      shape: z.enum(['rect', 'pill', 'none']).optional(),
    })
    .optional(),
  savedAt: z.string().optional(),
  pairId: z.string().optional(),
});

const CorrectionEntrySchema = z.object({
  schemaId: z.string(),
  savedAt: z.string(),
  added: z.number().default(0),
  removed: z.number().default(0),
  changed: z.number().default(0),
  moved: z.number().default(0),
});

const KNOWN_TYPES = new Set(CATALOG.map((t) => t.id));

const StyleProfileSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  schemaType: z.string().refine((id) => KNOWN_TYPES.has(id), { message: 'tipo di schema sconosciuto' }),
  description: z.string().default(''),
  styleNotes: z.array(z.string()).default([]),
  // Le misure le ricalcola comunque il backend: qui basta che siano un oggetto.
  stats: z.custom<StyleStats>((v) => typeof v === 'object' && v !== null).optional(),
  examples: z.array(StyleExampleSchema).default([]),
  uploadedExamples: z.array(StyleExampleSchema).default([]),
  corrections: z.array(CorrectionEntrySchema).default([]),
  analyzedSignature: z.string().optional(),
  analyzedExamplesCount: z.number().optional(),
  updatedAt: z.string().default(() => new Date().toISOString()),
});

export type ProfileFile = { kind: 'profile'; profile: StyleProfile } | { kind: 'examples'; examples: StyleExample[] };

/** Legge il contenuto di un file. Se non è valido lancia un errore con un messaggio leggibile. */
export function parseProfileFile(text: string): ProfileFile {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('Il file non è un JSON valido.');
  }
  if (Array.isArray(data)) {
    const parsed = z.array(StyleExampleSchema).safeParse(data);
    if (!parsed.success) throw new Error(`Il file contiene esempi non validi: ${parsed.error.issues[0]?.message ?? 'formato sconosciuto'}.`);
    return { kind: 'examples', examples: parsed.data };
  }
  const parsed = StyleProfileSchema.safeParse(data);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    throw new Error(`Il file non è uno stile valido (${issue?.path.join('.') || 'file'}: ${issue?.message ?? 'formato sconosciuto'}).`);
  }
  return { kind: 'profile', profile: parsed.data };
}

/** Scarica il profilo come file .json. */
export function exportProfile(profile: StyleProfile) {
  const blob = new Blob([JSON.stringify(profile)], { type: 'application/json' });
  download(blob, `stile_${safeFileName(profile.name)}.json`);
}
