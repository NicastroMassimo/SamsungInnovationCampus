/** Esporta / importa lo stile: il profilo vive solo nel browser, il file è l'unica copia di riserva. */
import { describe, expect, it } from 'vitest';
import { createStyleProfile, mergeExamples, type StyleExample } from '../../domain/style-dna';
import { parseProfileFile } from '../profile-file';

const example = (text: string, words: string[]): StyleExample => ({
  text,
  elements: words.map((w, i) => ({ id: `e${i}`, text: w, kind: 'text', indent: 0 })),
});

describe('file dello stile', () => {
  it('un profilo esportato si reimporta identico, schemi caricati compresi', () => {
    const profile = { ...createStyleProfile('Prova', 'style_prova'), uploadedExamples: [example('Il ciclo dell’acqua.', ['acqua', 'evapora'])] };
    const parsed = parseProfileFile(JSON.stringify(profile));
    expect(parsed).toEqual({ kind: 'profile', profile });
  });

  it('un profilo salvato prima del campo uploadedExamples si importa con l’elenco vuoto', () => {
    const { uploadedExamples: _omesso, ...vecchio } = createStyleProfile('Vecchio', 'style_vecchio');
    const parsed = parseProfileFile(JSON.stringify(vecchio));
    expect(parsed.kind === 'profile' && parsed.profile.uploadedExamples).toEqual([]);
  });

  it('un elenco di esempi (script o vecchio archivio del backend) viene riconosciuto come tale', () => {
    const parsed = parseProfileFile(JSON.stringify([example('a', ['x'])]));
    expect(parsed.kind).toBe('examples');
  });

  it('rifiuta con un messaggio chiaro i file non validi', () => {
    expect(() => parseProfileFile('non è json')).toThrow('JSON');
    expect(() => parseProfileFile(JSON.stringify({ id: 'x', name: 'X', schemaType: 'inventato' }))).toThrow('schemaType');
    expect(() => parseProfileFile(JSON.stringify([{ text: 'senza elementi' }]))).toThrow('esempi non validi');
  });
});

describe('mergeExamples', () => {
  it('aggiunge in coda solo gli esempi nuovi', () => {
    const a = example('a', ['x']);
    const b = example('b', ['y']);
    expect(mergeExamples([a], [a, b, b]).map((e) => e.text)).toEqual(['a', 'b']);
  });
});
