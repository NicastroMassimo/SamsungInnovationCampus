/** La chat usata come farebbe lo studente: incolla un testo, sceglie la materia, ottiene uno schema. */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { StudySchema } from '../../../domain/study-schema';
import { NO_SUBJECT } from '../../../domain/subject';
import { ChatProvider } from '../../../hooks/useChat';
import { parseHash, routeToHash } from '../../../hooks/useHashRoute';
import { SettingsProvider } from '../../../hooks/useSettings';
import { db } from '../../../repositories/db';
import { schemaRepository } from '../../../repositories/schema-repository';
import { styleProfileRepository } from '../../../repositories/style-repository';
import { subjectRepository } from '../../../repositories/subject-repository';
import { paragraphsFromText, titleFor } from '../../../services/chat-request';
import { ChatPage } from '../ChatPage';

// Il backend è finto: nessuna chiamata vera all'AI nei test
const backend = vi.hoisted(() => ({ configured: true, generate: vi.fn() }));
vi.mock('../../../api/backend-client', () => ({
  isBackendConfigured: () => backend.configured,
  generateSchema: backend.generate,
}));
// Le anteprime disegnano le mappe con la tela, che jsdom non sa disegnare
vi.mock('../../library/TypeGallery', () => ({
  LazyPreview: ({ label }: { label: string; children: ReactNode }) => <div role="img" aria-label={label} />,
}));

function fakeSchema(title: string, paragraphs: string[]): StudySchema {
  return {
    formatVersion: 2,
    id: `schema_${Math.random().toString(36).slice(2)}`,
    title,
    createdAt: '2026-11-22T10:00:00Z',
    updatedAt: '2026-11-22T10:00:00Z',
    schemaType: 'bullet_list',
    mode: 'draft',
    sources: paragraphs.map((text) => ({ text, candidates: [] })),
    links: [],
    elements: [{ id: 'e1', parentId: null, text: 'fotosintesi', kind: 'text', indent: 0, origin: 'copied', sourceIndex: 0 }],
  };
}

beforeEach(async () => {
  await Promise.all([db.schemas.clear(), db.subjects.clear(), db.settings.clear(), db.styleProfiles.clear()]);
  backend.configured = true;
  backend.generate.mockReset();
  backend.generate.mockImplementation(async (req: { title: string; paragraphs: string[] }) => fakeSchema(req.title, req.paragraphs));
});
afterEach(cleanup);

async function renderChat() {
  await styleProfileRepository.getActive(); // come fa App all'avvio
  render(
    <SettingsProvider>
      <ChatProvider>
        <ChatPage />
      </ChatProvider>
    </SettingsProvider>,
  );
  await waitFor(() => expect((screen.getByRole('button', { name: 'Crea lo schema' }) as HTMLButtonElement).disabled).toBe(true));
}

describe('chat', () => {
  it('un testo incollato diventa uno schema, salvato nella materia scelta', async () => {
    const bio = await subjectRepository.create('Biologia');
    await renderChat();

    await screen.findByRole('option', { name: 'Biologia' }); // l'elenco delle materie arriva da IndexedDB
    fireEvent.change(screen.getByRole('combobox', { name: 'Materia del nuovo schema' }), { target: { value: bio.id } });
    fireEvent.change(screen.getByRole('textbox', { name: 'Testo da schematizzare' }), {
      target: { value: 'La fotosintesi\n\nLe piante usano la luce.\n\nProducono ossigeno.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Crea lo schema' }));

    await screen.findByRole('button', { name: 'Apri e modifica' });
    const request = backend.generate.mock.calls[0][0];
    expect(request.title).toBe('La fotosintesi');
    expect(request.paragraphs).toEqual(['La fotosintesi', 'Le piante usano la luce.', 'Producono ossigeno.']);
    expect(request.styleProfile.id).toBe((await styleProfileRepository.getActive()).id);

    const [saved] = await schemaRepository.list();
    expect(saved.subjectId).toBe(bio.id);
    expect(saved.origin).toBe('ai');
  });

  it('senza server lo dice chiaramente e permette di costruirlo a mano', async () => {
    backend.configured = false;
    await renderChat();

    fireEvent.change(screen.getByRole('textbox', { name: 'Testo da schematizzare' }), { target: { value: 'Il ciclo dell’acqua: evaporazione e pioggia.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Crea lo schema' }));

    await screen.findByText(/server dell’app non è collegato/);
    expect(backend.generate).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Costruiscilo a mano' }));
    await waitFor(async () => expect((await schemaRepository.list())[0]?.origin).toBe('offline_draft'));
  });
});

describe('materie', () => {
  it('cancellare una materia non cancella i suoi schemi', async () => {
    const dir = await subjectRepository.create('Diritto privato');
    await schemaRepository.create(fakeSchema('Fonti del diritto', ['testo']), 'ai', dir.id);
    await subjectRepository.delete(dir.id);
    const [record] = await schemaRepository.list();
    expect(record.title).toBe('Fonti del diritto');
    expect(record.subjectId).toBeUndefined();
  });

  it('ogni nuova materia prende un colore diverso', async () => {
    const a = await subjectRepository.create('A');
    const b = await subjectRepository.create('B');
    expect(a.color).not.toBe(b.color);
  });

  it('rotte: la chat è la pagina principale, le materie hanno il loro indirizzo', () => {
    expect(parseHash('#/')).toEqual({ page: 'chat' });
    expect(parseHash('#/materie')).toEqual({ page: 'library' });
    expect(parseHash(routeToHash({ page: 'library', subjectId: NO_SUBJECT }))).toEqual({ page: 'library', subjectId: NO_SUBJECT });
  });
});

describe('testo della richiesta', () => {
  it('paragrafi separati da righe vuote', () => {
    expect(paragraphsFromText('uno\n due\n\n\ntre  ')).toEqual(['uno due', 'tre']);
  });

  it('titolo: il testo accanto al PDF, il nome del file, la prima riga o le prime parole', () => {
    expect(titleFor('Capitolo 3', 'dispensa.pdf')).toBe('Capitolo 3');
    expect(titleFor('', 'appunti_di_biologia.pdf')).toBe('appunti di biologia');
    expect(titleFor('La cellula\n\nLa cellula è l’unità della vita.')).toBe('La cellula');
    expect(titleFor('Le piante verdi producono ossigeno con la luce del sole')).toBe('Le piante verdi producono ossigeno con…');
  });
});
