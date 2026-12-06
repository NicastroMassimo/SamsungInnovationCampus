/** Le coppie "appunti + schema": una coppia insegna solo quando è completa. Backend finto. */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { StyleExample } from '../../domain/style-dna';
import { createStyleProfile } from '../../domain/style-dna';
import { db } from '../../repositories/db';
import { styleProfileRepository } from '../../repositories/style-repository';
import { addPair, examplesByPair, listPairs, readPair, removeFromPair, removeOlderExamples, setPairPart } from '../example-pairs';

const backend = vi.hoisted(() => ({ learn: vi.fn() }));
vi.mock('../../api/backend-client', () => ({ learnFromFiles: backend.learn }));

const example = (text: string): StyleExample => ({ text, elements: [{ id: 'e1', parentId: null, text: text.split(' ')[0], kind: 'text', origin: 'copied' }] });
const pdf = (name: string) => new File(['%PDF'], name, { type: 'application/pdf' });

beforeEach(async () => {
  await Promise.all([db.examplePairs.clear(), db.styleProfiles.clear(), db.settings.clear()]);
  backend.learn.mockReset();
  // Ogni lettura restituisce un esempio diverso per ogni file di appunti
  backend.learn.mockImplementation(async (source: File) => ({ paroleTesto: 10, esempi: 2, examples: [example(`${source.name} uno`), example(`${source.name} due`)] }));
});

async function profileWithOlderExample() {
  const profile = { ...createStyleProfile('Maria'), uploadedExamples: [example('caricato prima')] };
  await styleProfileRepository.save(profile);
  return profile;
}

describe('coppie appunti + schema', () => {
  it('una coppia nuova salva i file e porta i suoi esempi nello stile', async () => {
    const profile = await profileWithOlderExample();
    const { pairId, added } = await addPair(profile.id, pdf('storia.pdf'), [pdf('schema.pdf')]);
    expect(added).toBe(2);
    const [pair] = await listPairs(profile.id);
    expect(pair.source?.name).toBe('storia.pdf');
    expect(pair.schema.map((f) => f.name)).toEqual(['schema.pdf']);
    const saved = (await styleProfileRepository.get(profile.id))!;
    expect(saved.uploadedExamples).toHaveLength(3);
    expect(examplesByPair(saved, [pair])).toEqual(
      new Map<string | null, number>([
        [null, 1],
        [pairId, 2],
      ]),
    );
  });

  it('togliere gli appunti toglie gli esempi ma tiene lo schema; con appunti nuovi la coppia si rilegge', async () => {
    const profile = await profileWithOlderExample();
    const { pairId } = await addPair(profile.id, pdf('storia.pdf'), [pdf('schema.pdf')]);

    await removeFromPair(pairId, 'source');
    let [pair] = await listPairs(profile.id);
    expect(pair.source).toBeUndefined();
    expect(pair.schema).toHaveLength(1);
    expect((await styleProfileRepository.get(profile.id))!.uploadedExamples!.map((e) => e.text)).toEqual(['caricato prima']);

    await setPairPart(pairId, 'source', [pdf('storia-corretta.pdf')]);
    await readPair(pairId);
    [pair] = await listPairs(profile.id);
    expect(pair.source?.name).toBe('storia-corretta.pdf');
    const texts = (await styleProfileRepository.get(profile.id))!.uploadedExamples!.map((e) => e.text);
    expect(texts).toEqual(['caricato prima', 'storia-corretta.pdf uno', 'storia-corretta.pdf due']);
  });

  it('togliere tutta la coppia la cancella; togliere l’ultima parte rimasta anche', async () => {
    const profile = await profileWithOlderExample();
    const a = await addPair(profile.id, pdf('a.pdf'), [pdf('sa.pdf')]);
    const b = await addPair(profile.id, pdf('b.pdf'), [pdf('sb.pdf')]);
    await removeFromPair(a.pairId, 'both');
    await removeFromPair(b.pairId, 'schema');
    await removeFromPair(b.pairId, 'source');
    expect(await listPairs(profile.id)).toHaveLength(0);
    expect((await styleProfileRepository.get(profile.id))!.uploadedExamples!.map((e) => e.text)).toEqual(['caricato prima']);
  });

  it('gli esempi caricati prima delle coppie si possono togliere da soli', async () => {
    const profile = await profileWithOlderExample();
    await addPair(profile.id, pdf('a.pdf'), [pdf('sa.pdf')]);
    await removeOlderExamples(profile.id);
    expect((await styleProfileRepository.get(profile.id))!.uploadedExamples!.map((e) => e.text)).toEqual(['a.pdf uno', 'a.pdf due']);
  });

  it('se la lettura fallisce la coppia resta salvata e lo stile non cambia', async () => {
    const profile = await profileWithOlderExample();
    backend.learn.mockRejectedValueOnce(new Error('Server spento'));
    await expect(addPair(profile.id, pdf('a.pdf'), [pdf('sa.pdf')])).rejects.toThrow('Server spento');
    expect(await listPairs(profile.id)).toHaveLength(1);
    expect((await styleProfileRepository.get(profile.id))!.uploadedExamples).toHaveLength(1);
  });
});
