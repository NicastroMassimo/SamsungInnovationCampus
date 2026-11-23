/** Test dei repository Dexie su un IndexedDB simulato (fake-indexeddb). */
import { describe, expect, it } from 'vitest';
import { produce } from 'immer';
import { AppDatabase } from '../db';
import { DexieSchemaRepository } from '../schema-repository';
import { DexieDocumentRepository } from '../document-repository';
import { DexieSettingsRepository, DexieStyleProfileRepository } from '../style-repository';
import { getDemoSchema } from '../../services/demo-loader';
import { DEFAULT_SETTINGS } from '../../domain/settings';
import { createStyleProfile } from '../../domain/style-dna';

const freshDb = () => new AppDatabase(`test-${Math.random()}`);

describe('SchemaRepository', () => {
  it('create salva anche initialAiSchema; saveCurrent non lo tocca; rebaseInitial lo aggiorna', async () => {
    const repo = new DexieSchemaRepository(freshDb());
    const demo = getDemoSchema();
    await repo.create(demo, 'demo');

    const edited = produce(demo, (d) => {
      d.title = 'Modificato';
    });
    await repo.saveCurrent(edited);
    let rec = await repo.get(demo.id);
    expect(rec?.current.title).toBe('Modificato');
    expect(rec?.initialAiSchema.title).toBe(demo.title);

    await repo.rebaseInitial(demo.id);
    rec = await repo.get(demo.id);
    expect(rec?.initialAiSchema.title).toBe('Modificato');
    expect(await repo.list()).toHaveLength(1);
  });
});

describe('DocumentRepository', () => {
  it('salva PDF + paragrafi e li elimina insieme', async () => {
    const repo = new DexieDocumentRepository(freshDb());
    await repo.saveWithText({ id: 'doc1', name: 'libro.pdf', sizeBytes: 10, pageCount: 2, uploadedAt: new Date().toISOString(), file: new Blob(['x']) }, [
      { page: 2, paragraphIndex: 0, text: 'secondo' },
      { page: 1, paragraphIndex: 0, text: 'primo' },
    ]);
    expect((await repo.getTexts('doc1')).map((t) => t.text)).toEqual(['primo', 'secondo']);
    await repo.delete('doc1');
    expect(await repo.getTexts('doc1')).toHaveLength(0);
  });
});

describe('Profili e impostazioni', () => {
  it('al primo avvio crea un profilo vuoto e lo rende attivo; si può cambiare profilo', async () => {
    const database = freshDb();
    const styles = new DexieStyleProfileRepository(database);
    const first = await styles.getActive();
    expect(first.name).toBe('Il mio stile');
    expect(first.styleNotes).toEqual([]);
    expect((await styles.getActive()).id).toBe(first.id);

    const other = createStyleProfile('Secondo studente');
    await styles.save(other);
    await styles.setActive(other.id);
    expect((await styles.getActive()).name).toBe('Secondo studente');

    const settings = new DexieSettingsRepository(database);
    expect((await settings.get()).theme).toBe(DEFAULT_SETTINGS.theme);
  });

  it('eliminare uno stile toglie anche le sue coppie; se era attivo si passa a un altro, o a uno nuovo e vuoto', async () => {
    const database = freshDb();
    const styles = new DexieStyleProfileRepository(database);
    const a = await styles.getActive();
    const b = createStyleProfile('Secondo studente');
    await styles.save(b);
    const now = new Date().toISOString();
    await database.examplePairs.bulkPut([
      { id: 'p1', profileId: a.id, createdAt: now, schema: [] },
      { id: 'p2', profileId: b.id, createdAt: now, schema: [] },
    ]);

    await styles.delete(a.id);
    expect(await styles.get(a.id)).toBeUndefined();
    expect((await database.examplePairs.toArray()).map((p) => p.id)).toEqual(['p2']);
    expect((await styles.getActive()).id).toBe(b.id);

    await styles.delete(b.id);
    const fresh = await styles.getActive();
    expect(fresh.id).not.toBe(b.id);
    expect(fresh.uploadedExamples ?? []).toEqual([]);
    expect(await database.examplePairs.count()).toBe(0);
  });
});

describe('Preferenze salvate prima della spaziatura continua', () => {
  it('i vecchi preset diventano il livello corrispondente', async () => {
    const database = freshDb();
    const repo = new DexieSettingsRepository(database);
    // Una preferenza scritta come prima del 23/11, con il preset al posto del livello
    const { spacingLevel: _unused, ...old } = DEFAULT_SETTINGS;
    void _unused;
    await database.settings.put({ ...old, spacing: 'molto_ampia' } as never);
    const settings = await repo.get();
    expect(settings.spacingLevel).toBe(100);
    expect('spacing' in settings).toBe(false);
  });
});
