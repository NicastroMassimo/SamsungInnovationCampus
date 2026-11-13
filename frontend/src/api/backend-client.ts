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

export class BackendError extends Error {}

async function request<T>(path: string, init: RequestInit, timeoutMs: number): Promise<T> {
  if (!isBackendConfigured()) throw new BackendError('Backend non configurato (VITE_API_BASE_URL vuoto).');
  const controller = new AbortController();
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
    if ((err as Error).name === 'AbortError') throw new BackendError('Il backend non ha risposto in tempo.');
    throw new BackendError('Backend non raggiungibile: è avviato? (uvicorn app.main:app --port 8000)');
  } finally {
    clearTimeout(timer);
  }
}

const postJson = <T>(path: string, body: unknown, timeoutMs = 120_000) =>
  request<T>(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }, timeoutMs);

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
  esempiTotaliDelloStile: number;
  letturaSchema?: string;
  righeSchema?: number;
  paroleSchema?: number;
  paroleSchemaRitrovate?: number;
  domandeTraParentesi?: number;
  immaginiLette?: number;
  misure: StyleStats;
}

/** Carica un testo originale e il suo schema (PDF con testo, PDF di immagini o foto). */
export async function learnFromFiles(styleProfileId: string, originalPdf: File, schemaFiles: File[]): Promise<UploadSummary> {
  const form = new FormData();
  form.append('styleProfileId', styleProfileId);
  form.append('originalPdf', originalPdf);
  for (const f of schemaFiles) form.append('schemaFiles', f);
  return request<UploadSummary>('/api/learn-from-files', { method: 'POST', body: form }, 600_000);
}

export async function styleSummary(styleProfileId: string): Promise<{ localExamples: number; stats: StyleStats }> {
  return request(`/api/styles/${encodeURIComponent(styleProfileId)}`, { method: 'GET' }, 20_000);
}

export async function clearStyleExamples(styleProfileId: string): Promise<void> {
  await request(`/api/styles/${encodeURIComponent(styleProfileId)}/examples`, { method: 'DELETE' }, 20_000);
}

export interface AnalyzeStyleResponse {
  stats: StyleStats;
  description: string;
  styleNotes: string[];
  ranking: { schemaType: string; reason: string }[];
}

export const analyzeStyle = (styleProfile: StyleProfile) => postJson<AnalyzeStyleResponse>('/api/style/analyze', { styleProfile }, 180_000);

export interface PreviewResult {
  schema: StudySchema;
  /** Lo schema vero dello studente sullo stesso brano, se l'anteprima usa un suo esempio. */
  studentExample?: StyleExample;
}

export async function previewStyle(body: {
  styleProfile: StyleProfile;
  schemaType: string;
  styleNotes?: string[];
  sampleText?: string;
}): Promise<PreviewResult> {
  const raw = await postJson<{ schema: unknown; studentExample?: StyleExample }>('/api/style/preview', body, 180_000);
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
