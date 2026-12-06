/**
 * Cosa mostrare davanti a ogni riga nei tipi testuali:
 * niente (pagina a rientri), pallino (elenco puntato), numero gerarchico
 * (1, 1.1, 1.2, 2...) per l'elenco numerato. Graffe e Cornell sono disegnate
 * dall'editor, non con un prefisso.
 */
import { getSchemaType } from '../domain/catalog';
import type { StudySchema } from '../domain/study-schema';

const BULLETS = ['•', '◦', '▪', '–'];

export function lineMarkers(schema: StudySchema): Map<string, string> {
  const marker = getSchemaType(schema.schemaType).marker ?? 'none';
  const out = new Map<string, string>();
  if (marker === 'bullet') {
    for (const e of schema.elements) out.set(e.id, `${BULLETS[(e.indent ?? 0) % BULLETS.length]} `);
  } else if (marker === 'number') {
    const counters: number[] = [];
    for (const e of schema.elements) {
      const level = e.indent ?? 0;
      counters.length = level + 1;
      for (let i = 0; i < level; i += 1) counters[i] ??= 1;
      counters[level] = (counters[level] ?? 0) + 1;
      out.set(e.id, `${counters.join('.')}. `);
    }
  }
  return out;
}
