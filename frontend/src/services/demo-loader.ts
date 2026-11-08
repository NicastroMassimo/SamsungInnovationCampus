/**
 * DATASET DEMO "MARIA" (Modalità Offline / Demo-Safe)
 * ---------------------------------------------------
 * Lo schema demo è un file JSON identico a quello che produrrà il backend.
 * Permette di usare e presentare l'app senza connessione e senza crediti API.
 */
import demoJson from '../data/demo/estetica-hegel.json';
import { parseStudySchema, type StudySchema } from '../domain/study-schema';
import { schemaRepository } from '../repositories/schema-repository';

export const DEMO_SCHEMA_ID = 'schema_demo_hegel';

export function getDemoSchema(): StudySchema {
  const parsed = parseStudySchema(demoJson);
  if (!parsed.ok) throw new Error(`Il file demo non rispetta lo StudySchema: ${parsed.error}`);
  return parsed.schema;
}

/** Crea (o ripristina, se `reset`) lo schema demo in IndexedDB e ne restituisce l'id. */
export async function installDemoSchema(reset = false): Promise<string> {
  const existing = await schemaRepository.get(DEMO_SCHEMA_ID);
  if (existing && !reset) return existing.id;
  const now = new Date().toISOString();
  await schemaRepository.create({ ...getDemoSchema(), createdAt: now, updatedAt: now }, 'demo');
  return DEMO_SCHEMA_ID;
}
