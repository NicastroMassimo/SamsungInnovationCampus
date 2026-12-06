/**
 * COPPIE "APPUNTI + SCHEMA" CARICATE PER LO STILE
 * -----------------------------------------------
 * Lo studente insegna il suo stile caricando coppie: gli appunti (testo di partenza) e lo
 * schema che ne ha ricavato. Il backend legge la coppia e restituisce gli esempi, senza
 * salvarli; gli esempi entrano nel profilo (`uploadedExamples`) con l'id della coppia.
 *
 * I file della coppia restano nel browser (tabella `examplePairs`), così nella pagina
 * "Appunti e schemi caricati" lo studente vede cosa ha caricato e può togliere gli appunti,
 * lo schema o tutta la coppia. Regola semplice: **una coppia insegna solo quando è completa**.
 * Togliendo una delle due parti i suoi esempi escono dallo stile; caricando di nuovo la parte
 * mancante la coppia viene riletta.
 */
import { learnFromFiles, type UploadSummary } from '../api/backend-client';
import { mergeExamples, uploadedExamplesSignature, type StyleExample, type StyleProfile } from '../domain/style-dna';
import { db, type ExamplePairRecord, type StoredFile } from '../repositories/db';
import { styleProfileRepository } from '../repositories/style-repository';
import { newId } from './schema-ops';

/** Se il profilo era già analizzato senza impronta salvata, fissa l'impronta PRIMA della modifica così diventa subito "da aggiornare". */
function preserveAnalyzedSignature(profile: StyleProfile): string | undefined {
  if (profile.analyzedSignature) return profile.analyzedSignature;
  const hasAnalysis = profile.description.trim().length > 0 || profile.styleNotes.length > 0;
  return hasAnalysis ? uploadedExamplesSignature(profile.uploadedExamples) : undefined;
}

export type PairPart = 'source' | 'schema' | 'both';

const store = (file: File): StoredFile => ({ name: file.name, size: file.size, file });
const toFile = (f: StoredFile) => new File([f.file], f.name, { type: f.file.type });

export const isComplete = (pair: ExamplePairRecord) => !!pair.source && pair.schema.length > 0;

/** Le coppie di un profilo, la più recente prima. */
export async function listPairs(profileId: string): Promise<ExamplePairRecord[]> {
  const pairs = await db.examplePairs.where('profileId').equals(profileId).toArray();
  return pairs.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** Salva una coppia (anche incompleta) senza leggerla. Restituisce il suo id. */
export async function createPair(profileId: string, source: File | null, schema: File[]): Promise<string> {
  const id = newId('coppia');
  await db.examplePairs.put({ id, profileId, createdAt: new Date().toISOString(), source: source ? store(source) : undefined, schema: schema.map(store) });
  return id;
}

/** Il profilo senza gli esempi di una coppia. */
const withoutPair = (profile: StyleProfile, pairId: string): StyleExample[] => (profile.uploadedExamples ?? []).filter((e) => e.pairId !== pairId);

/**
 * Legge una coppia completa con il backend e mette i suoi esempi nel profilo, al posto di
 * quelli che aveva prima. Restituisce quanti esempi sono entrati (0 = erano già presenti).
 */
export async function readPair(pairId: string): Promise<{ added: number; summary: UploadSummary }> {
  const pair = await db.examplePairs.get(pairId);
  if (!pair) throw new Error('Questa coppia non c’è più.');
  if (!pair.source || pair.schema.length === 0) throw new Error('Per insegnare il tuo stile servono sia gli appunti sia lo schema.');
  const summary = await learnFromFiles(toFile(pair.source), pair.schema.map(toFile));
  const profile = await styleProfileRepository.get(pair.profileId);
  if (!profile) throw new Error('Lo stile di questa coppia non esiste più.');
  const analyzedSignature = preserveAnalyzedSignature(profile);
  const others = withoutPair(profile, pairId);
  const merged = mergeExamples(
    others,
    summary.examples.map((e) => ({ ...e, pairId })),
  );
  await styleProfileRepository.save({
    ...profile,
    uploadedExamples: merged,
    ...(analyzedSignature ? { analyzedSignature } : {}),
  });
  return { added: merged.length - others.length, summary };
}

/** Salva e legge una coppia nuova (pagina "Il mio stile" e presentazione iniziale). */
export async function addPair(profileId: string, source: File, schema: File[]) {
  const pairId = await createPair(profileId, source, schema);
  return { pairId, ...(await readPair(pairId)) };
}

/** Rinomina una coppia (nome vuoto = torna all'etichetta automatica "Coppia #N"). */
export async function renamePair(pairId: string, name: string): Promise<void> {
  const trimmed = name.trim();
  await db.examplePairs
    .where('id')
    .equals(pairId)
    .modify((p) => {
      if (trimmed) p.name = trimmed;
      else delete p.name;
    });
}

/** Sostituisce una parte della coppia (es. dopo averla tolta). Non la legge: se è completa, va poi letta con `readPair`. */
export async function setPairPart(pairId: string, part: 'source' | 'schema', files: File[]): Promise<ExamplePairRecord | undefined> {
  const pair = await db.examplePairs.get(pairId);
  if (!pair) return undefined;
  const next: ExamplePairRecord = part === 'source' ? { ...pair, source: files[0] ? store(files[0]) : undefined } : { ...pair, schema: files.map(store) };
  await db.examplePairs.put(next);
  return next;
}

/**
 * Toglie gli appunti, lo schema o tutta la coppia. In ogni caso gli esempi della coppia
 * escono dallo stile (una coppia a metà non insegna niente); se non resta nessun file,
 * la coppia si cancella.
 */
export async function removeFromPair(pairId: string, part: PairPart): Promise<void> {
  const pair = await db.examplePairs.get(pairId);
  if (!pair) return;
  const profile = await styleProfileRepository.get(pair.profileId);
  if (profile) {
    const analyzedSignature = preserveAnalyzedSignature(profile);
    await styleProfileRepository.save({
      ...profile,
      uploadedExamples: withoutPair(profile, pairId),
      ...(analyzedSignature ? { analyzedSignature } : {}),
    });
  }
  const next: ExamplePairRecord = {
    ...pair,
    source: part === 'schema' ? pair.source : undefined,
    schema: part === 'source' ? pair.schema : [],
  };
  if (part === 'both' || (!next.source && next.schema.length === 0)) await db.examplePairs.delete(pairId);
  else await db.examplePairs.put(next);
}

/** Quanti esempi dello stile vengono da ciascuna coppia; `null` = esempi caricati prima che le coppie fossero salvate. */
export function examplesByPair(profile: StyleProfile, pairs: ExamplePairRecord[]): Map<string | null, number> {
  const known = new Set(pairs.map((p) => p.id));
  const counts = new Map<string | null, number>();
  for (const e of profile.uploadedExamples ?? []) {
    const key = e.pairId && known.has(e.pairId) ? e.pairId : null;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return counts;
}

/** Toglie dallo stile gli esempi caricati prima che le coppie fossero salvate (non hanno file da mostrare). */
export async function removeOlderExamples(profileId: string): Promise<void> {
  const profile = await styleProfileRepository.get(profileId);
  if (!profile) return;
  const known = new Set((await listPairs(profileId)).map((p) => p.id));
  const analyzedSignature = preserveAnalyzedSignature(profile);
  await styleProfileRepository.save({
    ...profile,
    uploadedExamples: (profile.uploadedExamples ?? []).filter((e) => e.pairId && known.has(e.pairId)),
    ...(analyzedSignature ? { analyzedSignature } : {}),
  });
}
