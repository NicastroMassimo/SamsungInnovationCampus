/**
 * CLIENT HTTP VERSO IL BACKEND FASTAPI (parte di Elio)
 * ----------------------------------------------------
 * PREDISPOSTO MA NON ANCORA ATTIVO: finché `VITE_API_BASE_URL` (file .env)
 * è vuoto, `isBackendConfigured()` restituisce false e l'app usa la bozza
 * offline o il dataset demo. Nessuna chiave API passa mai da qui.
 *
 * Endpoint previsti (vedi Architettura, sezione 7):
 *   POST /api/generate-schema   -> StudySchema
 *   POST /api/learn-from-diff   -> StyleProfile aggiornato
 */
import { parseStudySchema, type StudySchema } from '../domain/study-schema';
import type { SchemaDiff, StyleProfile } from '../domain/style-dna';

const BASE_URL = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, '') ?? '';

export function isBackendConfigured(): boolean {
  return BASE_URL.length > 0;
}

async function postJson<T>(path: string, body: unknown, timeoutMs = 60_000): Promise<T> {
  if (!isBackendConfigured()) throw new Error('Backend non configurato (VITE_API_BASE_URL vuoto).');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${BASE_URL}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`Errore dal server (${res.status})`);
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

export interface GenerateSchemaRequest {
  title: string;
  paragraphs: string[];
  /** Parole chiave evidenziate dallo studente sul PDF, una lista per paragrafo (stesso ordine). */
  userKeywords?: string[][];
  sourceDocumentId?: string;
  styleProfile: StyleProfile;
}

/** Chiede al backend di generare lo schema; la risposta è sempre validata con Zod. */
export async function generateSchema(req: GenerateSchemaRequest): Promise<StudySchema> {
  const raw = await postJson<unknown>('/api/generate-schema', req);
  const parsed = parseStudySchema(raw);
  if (!parsed.ok) throw new Error(parsed.error);
  return parsed.schema;
}

/** Invia il diff al backend per un aggiornamento "intelligente" dello Style DNA. */
export async function learnFromDiff(body: {
  initialAiSchema: StudySchema;
  currentSchema: StudySchema;
  diff: SchemaDiff;
  styleProfile: StyleProfile;
}): Promise<StyleProfile> {
  return postJson<StyleProfile>('/api/learn-from-diff', body);
}
