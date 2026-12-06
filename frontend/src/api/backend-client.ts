/**
 * CLIENT HTTP VERSO IL BACKEND FASTAPI
 * ------------------------------------
 * Indirizzo del backend: `VITE_API_BASE_URL` (file .env). Se non è impostato,
 * in sviluppo (`npm run dev`) si usa http://localhost:8000.
 * Nessuna chiave API passa mai da qui: le chiavi stanno solo in backend/.env.
 *
 * Gli errori del backend arrivano come { detail: "messaggio" } e vengono
 * mostrati allo studente così come sono (niente ripieghi silenziosi).
 */
import { parseStudySchema, type StudySchema } from '../domain/study-schema';
import type { CorrectionEntry, StyleExample, StyleProfile, StyleStats } from '../domain/style-dna';

const CONFIGURED = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, '') ?? '';
const BASE_URL = CONFIGURED || (import.meta.env.DEV ? 'http://localhost:8000' : '');

export function isBackendConfigured(): boolean {
  return BASE_URL.length > 0;
}

/** Sveglia il backend (es. Render free tier) o lo tiene attivo mentre lo studente lavora. */
export async function pingBackend(): Promise<boolean> {
  if (!isBackendConfigured()) return false;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15_000);
    try {
      const res = await fetch(`${BASE_URL}/api/health`, { signal: controller.signal });
      return res.ok;
    } finally {
      clearTimeout(timer);
    }
  } catch {
    return false;
  }
}

export class BackendError extends Error {}

async function request<T>(path: string, init: RequestInit, timeoutMs: number, externalSignal?: AbortSignal): Promise<T> {
  if (!isBackendConfigured()) throw new BackendError('Backend non configurato (VITE_API_BASE_URL vuoto).');
  const controller = new AbortController();
  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) controller.abort();
    else externalSignal.addEventListener('abort', onExternalAbort, { once: true });
  }
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${BASE_URL}${path}`, { ...init, signal: controller.signal });
    const body = await res.json().catch(() => null);
    if (!res.ok) {
      const detail = body && typeof body.detail === 'string' ? body.detail : `errore ${res.status}`;
      throw new BackendError(detail);
    }
    return body as T;
  } catch (err) {
    if (err instanceof BackendError) throw err;
    if ((err as Error).name === 'AbortError') {
      if (externalSignal?.aborted) throw err;
      throw new BackendError('Il backend non ha risposto in tempo.');
    }
    const msg = import.meta.env.DEV
      ? 'Backend non raggiungibile: è avviato? (uvicorn app.main:app --port 8000)'
      : 'Impossibile raggiungere il server (potrebbe essersi riavviato o aver impiegato troppo tempo). Riprova tra qualche secondo.';
    throw new BackendError(msg);
  } finally {
    clearTimeout(timer);
    externalSignal?.removeEventListener('abort', onExternalAbort);
  }
}

const postJson = <T>(path: string, body: unknown, timeoutMs = 120_000, signal?: AbortSignal) =>
  request<T>(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }, timeoutMs, signal);

function validSchema(raw: unknown): StudySchema {
  const parsed = parseStudySchema(raw);
  if (!parsed.ok) throw new BackendError(parsed.error);
  return parsed.schema;
}

// ---------------------------------------------------------------------------

export interface GenerateSchemaRequest {
  title: string;
  paragraphs: string[];
  /** Parole evidenziate dallo studente sul PDF, una lista per paragrafo. */
  userKeywords?: string[][];
  sourceDocumentId?: string;
  styleProfile: StyleProfile;
  schemaType?: string;
  /** 'draft' = bozza completa; 'assist' = l'AI evidenzia le parole, lo studente costruisce. */
  mode: 'draft' | 'assist';
}

/** Genera lo schema; la risposta è sempre validata con Zod. Un capitolo lungo può richiedere minuti. */
export async function generateSchema(req: GenerateSchemaRequest): Promise<StudySchema> {
  return validSchema(await postJson<unknown>('/api/generate-schema', req, 600_000));
}

export interface UploadSummary {
  paroleTesto: number;
  esempi: number;
  letturaSchema?: string;
  righeSchema?: number;
  paroleSchema?: number;
  paroleSchemaRitrovate?: number;
  domandeTraParentesi?: number;
  immaginiLette?: number;
  /** Gli esempi letti: il backend non li salva, li aggiunge il chiamante a `profile.uploadedExamples`. */
  examples: StyleExample[];
}

/** Legge un testo originale e il suo schema (PDF con testo, PDF di immagini o foto) e restituisce gli esempi. */
export async function learnFromFiles(originalPdf: File, schemaFiles: File[]): Promise<UploadSummary> {
  const form = new FormData();
  form.append('originalPdf', originalPdf);
  for (const f of schemaFiles) form.append('schemaFiles', f);
  return request<UploadSummary>('/api/learn-from-files', { method: 'POST', body: form }, 600_000);
}

export type TypeMatch = 'same' | 'similar' | 'different';

export interface AnalyzeStyleResponse {
  stats: StyleStats;
  description: string;
  styleNotes: string[];
  /** Tutti i tipi, dal più vicino ai suoi schemi. `match`: quanto somiglia ai suoi schemi secondo l'analisi (al massimo uno è 'same'). */
  ranking: { schemaType: string; reason: string; match?: TypeMatch }[];
}

export const analyzeStyle = (styleProfile: StyleProfile) => postJson<AnalyzeStyleResponse>('/api/style/analyze', { styleProfile }, 180_000);

export interface PreviewResult {
  schema: StudySchema;
  /** Lo schema vero dello studente sullo stesso brano, se l'anteprima usa un suo esempio. */
  studentExample?: StyleExample;
}

export async function previewStyle(
  body: {
    styleProfile: StyleProfile;
    schemaType: string;
    styleNotes?: string[];
    sampleText?: string;
  },
  signal?: AbortSignal,
): Promise<PreviewResult> {
  const raw = await postJson<{ schema: unknown; studentExample?: StyleExample }>('/api/style/preview', body, 120_000, signal);
  return { schema: validSchema(raw.schema), studentExample: raw.studentExample };
}

export const styleFromDescription = (description: string, styleProfile: StyleProfile) =>
  postJson<{ schemaType: string; styleNotes: string[]; alternatives: string[] }>('/api/style/from-description', { description, styleProfile });

/** Lo schema corretto diventa un esempio del profilo: chiude il ciclo di apprendimento. */
export const learnFromCorrection = (styleProfile: StyleProfile, schema: StudySchema, correction: CorrectionEntry) =>
  postJson<StyleProfile>('/api/learn-from-correction', { styleProfile, schema, correction });

export interface Section {
  title: string;
  /** Primo e ultimo paragrafo della sezione (compresi), negli stessi indici dei paragrafi inviati. */
  start: number;
  end: number;
  words: number;
  /** L'AI propone di non generarla (indice, bibliografia...). */
  skip: boolean;
}

/** Divide un testo lungo in sezioni di significato (capitoli, sezioni, argomenti): una sola chiamata all'AI. */
export const suggestSections = (paragraphs: string[], headings: boolean[]) =>
  postJson<{ sections: Section[] }>('/api/suggest-sections', { paragraphs, headings }, 300_000);

export interface WordChange {
  before: string;
  after: string;
}

/**
 * Corregge solo ortografia e battitura con un dizionario italiano sul backend (nessuna AI, nessun costo).
 * Le parole e il significato restano quelli dello studente.
 */
export const correctText = (text: string) => postJson<{ text: string; changes: WordChange[] }>('/api/correct-text', { text }, 30_000);

export interface ExtractTextFromImagesResponse {
  title: string;
  text: string;
  paragraphs: string[];
  pages: number;
}

/** Trascrive una o più foto di pagine di libro o appunti in testo pulito usando Gemini sul backend. */
export async function extractTextFromImages(images: File[]): Promise<ExtractTextFromImagesResponse> {
  const form = new FormData();
  for (const img of images) form.append('images', img);
  return request<ExtractTextFromImagesResponse>('/api/extract-text-from-images', { method: 'POST', body: form }, 180_000);
}
