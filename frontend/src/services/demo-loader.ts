/**
 * SCHEMA DI ESEMPIO (funziona offline, senza AI)
 * ----------------------------------------------
 * È un esempio GENERICO, scritto per mostrare l'app: non è lo stile di nessuno
 * studente. Uno schema di esempio nello stile di Maria va ricavato da un suo
 * schema vero, con il suo consenso (CLAUDE.md, regola 9), e non va su git.
 */
import demoJson from '../data/demo/esempio-generico.json';
import { parseStudySchema, type StudySchema } from '../domain/study-schema';
import { schemaRepository } from '../repositories/schema-repository';

export const DEMO_SCHEMA_ID = 'schema_demo_generico';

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
