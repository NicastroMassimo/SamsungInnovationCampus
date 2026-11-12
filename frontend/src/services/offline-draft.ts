/**
 * SCHEMA SENZA AI (quando il backend non c'è o lo studente sceglie di fare da sé)
 * -------------------------------------------------------------------------------
 * Nessuna regola automatica che "indovina" cosa tenere: le regole grammaticali
 * fisse non descrivono come gli studenti fanno gli schemi (vedi backend/experiments).
 * Lo schema parte con il testo originale accanto e:
 *  - le parole che lo studente ha evidenziato sul PDF, una per riga, se ce ne sono;
 *  - altrimenti vuoto, da costruire selezionando parti del testo.
 */
import type { StudySchema } from '../domain/study-schema';
import { newId } from './schema-ops';

export function createManualSchema(
  paragraphs: { text: string; keywords: string[] }[],
  options: { title: string; schemaType: string; sourceDocumentId?: string; styleProfileId?: string },
): StudySchema {
  const now = new Date().toISOString();
  const elements = paragraphs.flatMap((p, sourceIndex) =>
    p.keywords.map((text) => ({ id: newId('el'), parentId: null, text, kind: 'text' as const, indent: 0, origin: 'student' as const, sourceIndex })),
  );
  return {
    formatVersion: 2,
    id: newId('schema'),
    title: options.title,
    createdAt: now,
    updatedAt: now,
    sourceDocumentId: options.sourceDocumentId,
    styleProfileId: options.styleProfileId,
    schemaType: options.schemaType,
    mode: 'assist',
    sources: paragraphs.map((p) => ({ text: p.text, candidates: [] })),
    elements,
    links: [],
  };
}
