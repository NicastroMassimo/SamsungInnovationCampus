/** Spaziatura continua e rientri che restano sempre dentro il foglio. */
import { describe, expect, it } from 'vitest';
import { spacingFor, spacingName } from '../../domain/settings';
import { indentStep } from '../../components/editors/TextEditor';
import type { SchemaElement } from '../../domain/study-schema';

describe('spaziatura', () => {
  it('cresce in proporzione: gli estremi e il centro sono i vecchi preset', () => {
    expect(spacingFor(0)).toEqual({ letter: 0, word: 0, line: 1.5 });
    expect(spacingFor(50)).toEqual({ letter: 0.03, word: 0.12, line: 1.7 });
    expect(spacingFor(100)).toEqual({ letter: 0.06, word: 0.24, line: 1.9 });
    expect(spacingFor(25).line).toBeCloseTo(1.6);
    expect(spacingFor(80).line).toBeGreaterThan(spacingFor(79).line - 0.001);
  });

  it('il nome è quello del punto di riferimento più vicino', () => {
    expect(spacingName(10)).toBe('Compatta');
    expect(spacingName(60)).toBe('Bilanciata');
    expect(spacingName(90)).toBe('Ampia');
  });
});

describe('rientri della pagina', () => {
  const lines = (...indents: number[]): SchemaElement[] =>
    indents.map((indent, i) => ({ id: `e${i}`, parentId: null, text: 'riga', kind: 'text', indent, origin: 'copied' }));

  it('con rientri normali il passo è quello di sempre', () => {
    expect(indentStep(lines(0, 1, 3, 10))).toBe(6);
  });

  it('con rientri molto profondi il passo si restringe e la riga più rientrata resta nel foglio', () => {
    const step = indentStep(lines(0, 4, 20));
    expect(step).toBeLessThan(6);
    expect(20 * step).toBeLessThanOrEqual(60);
  });
});
