/**
 * Test di regressione per i miglioramenti emersi dalla prova con Maria (29/11/2026):
 * - Variante B con font Lexend di default
 * - Elenco puntato su riga vuota
 * - Riattacco estremi frecce (reconnectLink)
 * - Schema incrementale ("Continua questo schema") e unione schemi (mergeSchemas)
 * - Pulizia righe vuote/solo pallino passando da pagina a tela
 * - Preferiti (toggleFavorite) in IndexedDB
 */
import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, UI_VARIANTS } from '../../domain/settings';
import { parseStudySchema, type StudySchema } from '../../domain/study-schema';
import { AppDatabase } from '../../repositories/db';
import { DexieSchemaRepository } from '../../repositories/schema-repository';
import { addLink, appendFromSchema, mergeSchemas, reconnectBranch, reconnectLink, setSchemaType } from '../schema-ops';
import { toggleList } from '../text-lists';

function sampleSchema(id: string, title: string, type = 'indented_page', texts = ['Corelli', 'sonate']): StudySchema {
  return {
    formatVersion: 2,
    id,
    title,
    createdAt: '2026-12-01T10:00:00Z',
    updatedAt: '2026-12-01T10:00:00Z',
    schemaType: type,
    mode: 'draft',
    sources: [{ text: `Appunti di ${title}`, candidates: [] }],
    links: [],
    elements: texts.map((text, i) => ({
      id: `${id}_e${i}`,
      parentId: i === 0 ? null : `${id}_e0`,
      text,
      kind: 'text' as const,
      indent: i === 0 ? 0 : 1,
      origin: 'copied' as const,
      sourceIndex: 0,
    })),
  };
}

describe('Miglioramenti dalla prova con Maria', () => {
  it('Tema marIA (crema e blu) con font Lexend, barra chiara e mascotte giocosa è il default', () => {
    expect(DEFAULT_SETTINGS.uiVariant).toBe('b');
    expect(DEFAULT_SETTINGS.font).toBe('lexend');
    expect(DEFAULT_SETTINGS.theme).toBe('maria');
    expect(DEFAULT_SETTINGS.railTone).toBe('light');
    expect(DEFAULT_SETTINGS.mascotMode).toBe('playful');
    expect(UI_VARIANTS.b.theme).toBe('maria');
    expect(UI_VARIANTS.b.railTone).toBe('light');
    expect(UI_VARIANTS.b.font).toBe('lexend');
    expect(UI_VARIANTS.b.welcomeLayout).toBe('spatial');
  });

  it('toggleList su una riga vuota inserisce subito il pallino o il numero', () => {
    expect(toggleList('', 'bullet')).toBe('• ');
    expect(toggleList('', 'number')).toBe('1. ');
  });

  it('reconnectLink sposta gli estremi di una freccia senza eliminarla e salva i lati scelti', () => {
    const s = sampleSchema('m1', 'Musica', 'mind_map', ['Corelli', 'sonate', 'chiesa']);
    s.links.push({ id: 'l1', source: 'm1_e0', target: 'm1_e1', look: { line: 'solid', curve: 'straight' } });
    reconnectLink('l1', 'm1_e1', 'm1_e2', { sourceSide: 'l', targetSide: 't' })(s);
    expect(s.links[0].source).toBe('m1_e1');
    expect(s.links[0].target).toBe('m1_e2');
    expect(s.links[0].look?.curve).toBe('straight');
    expect(s.links[0].look?.sourceSide).toBe('l');
    expect(s.links[0].look?.targetSide).toBe('t');
    expect(parseStudySchema(s).ok).toBe(true);
  });

  it('addLink e reconnectBranch salvano i lati di aggancio scelti (sopra, sinistra, sotto, destra)', () => {
    const s = sampleSchema('m2', 'Digital Humanities', 'free_canvas', ['Titolo', 'Informatica', 'Busa']);
    addLink('m2_e0', 'm2_e2', undefined, { sourceSide: 'b', targetSide: 'l' })(s);
    expect(s.links[0].look?.sourceSide).toBe('b');
    expect(s.links[0].look?.targetSide).toBe('l');

    // Sposta l'aggancio del ramo m2_e0 -> m2_e1 in alto (t) invece che a destra
    reconnectBranch('m2_e1', 'm2_e0', 'm2_e1', { sourceSide: 'l', targetSide: 't' })(s);
    expect(s.elements[1].parentId).toBe('m2_e0');
    expect(s.elements[1].branchLook?.sourceSide).toBe('l');
    expect(s.elements[1].branchLook?.targetSide).toBe('t');
    expect(parseStudySchema(s).ok).toBe(true);
  });

  it('appendFromSchema accoda nuovi elementi e sorgenti con id unici e sourceIndex aggiornato', () => {
    const base = sampleSchema('s1', 'Lezione 1', 'indented_page', ['Corelli', 'chiesa']);
    const next = sampleSchema('s2', 'Lezione 2', 'indented_page', ['Isabella d’Este', 'Mantova']);
    appendFromSchema(next)(base);

    expect(base.sources).toHaveLength(2);
    expect(base.elements).toHaveLength(4);
    expect(base.elements.map((e) => e.text)).toEqual(['Corelli', 'chiesa', 'Isabella d’Este', 'Mantova']);
    expect(base.elements[2].sourceIndex).toBe(1);
    expect(base.elements[3].parentId).toBe(base.elements[2].id);
    expect(new Set(base.elements.map((e) => e.id)).size).toBe(4);
  });

  it('mergeSchemas fonde più schemi dello stesso tipo senza modificare gli originali', () => {
    const a = sampleSchema('a', 'Cap 1', 'indented_page', ['Uno']);
    const b = sampleSchema('b', 'Cap 2', 'indented_page', ['Due']);
    const merged = mergeSchemas([a, b], 'Cap 1 + Cap 2');

    expect(merged.title).toBe('Cap 1 + Cap 2');
    expect(merged.id).not.toBe(a.id);
    expect(merged.elements.map((e) => e.text)).toEqual(['Uno', 'Due']);
    expect(a.elements).toHaveLength(1);
  });

  it('passando da pagina a mappa elimina righe vuote o contenenti solo il pallino', () => {
    const s = sampleSchema('p1', 'Test', 'indented_page', ['Corelli', '• ', '   ', 'sonate']);
    setSchemaType('mind_map')(s);
    expect(s.elements.map((e) => e.text)).toEqual(['Corelli', 'sonate']);
  });

  it('toggleFavorite mette e toglie la stellina sui record salvati', async () => {
    const database = new AppDatabase(`fav-test-${Date.now()}`);
    const repo = new DexieSchemaRepository(database);
    const s = sampleSchema('fav1', 'Storia');
    await repo.create(s, 'ai');
    expect((await repo.get('fav1'))?.favorite).toBeUndefined();

    await repo.toggleFavorite('fav1');
    expect((await repo.get('fav1'))?.favorite).toBe(true);

    await repo.toggleFavorite('fav1');
    expect((await repo.get('fav1'))?.favorite).toBeUndefined();
    database.close();
  });
});
