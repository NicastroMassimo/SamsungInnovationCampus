/** Galleria della pagina iniziale: un esempio valido per ognuno dei tipi del catalogo. */
import { describe, expect, it } from 'vitest';
import { CATALOG } from '../../domain/catalog';
import { parseStudySchema } from '../../domain/study-schema';
import { TYPE_EXAMPLES } from '../../data/demo/type-examples';

describe('esempi dei tipi di schema', () => {
  it.each(CATALOG.map((t) => [t.id]))('%s ha un esempio che rispetta il contratto', (id) => {
    const example = TYPE_EXAMPLES[id];
    expect(example?.schemaType).toBe(id);
    const parsed = parseStudySchema(example);
    expect(parsed.ok).toBe(true);
    expect(example.elements.length).toBeGreaterThan(0);
    // frecce e genitori puntano a elementi che esistono
    const ids = new Set(example.elements.map((e) => e.id));
    expect(ids.size).toBe(example.elements.length);
    for (const l of example.links) expect(ids.has(l.source) && ids.has(l.target)).toBe(true);
    for (const e of example.elements) if (e.parentId) expect(ids.has(e.parentId)).toBe(true);
  });
});
