/** La chat usata come farebbe lo studente: incolla un testo, sceglie la materia, ottiene uno schema. */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { StudySchema } from '../../../domain/study-schema';
import { NO_SUBJECT } from '../../../domain/subject';
import { ChatProvider } from '../../../hooks/useChat';
import { parseHash, routeToHash, useHashRoute } from '../../../hooks/useHashRoute';
import { conversationRepository } from '../../../repositories/conversation-repository';
import { SettingsProvider } from '../../../hooks/useSettings';
import { db } from '../../../repositories/db';
import { schemaRepository } from '../../../repositories/schema-repository';
import { styleProfileRepository } from '../../../repositories/style-repository';
import { subjectRepository } from '../../../repositories/subject-repository';
import { paragraphsFromText, titleFor } from '../../../services/chat-request';
import { ChatPage } from '../ChatPage';

// Il backend è finto: nessuna chiamata vera all'AI nei test
const backend = vi.hoisted(() => ({ configured: true, generate: vi.fn(), extractPhotos: vi.fn() }));
vi.mock('../../../api/backend-client', () => ({
  isBackendConfigured: () => backend.configured,
  generateSchema: backend.generate,
  extractTextFromImages: backend.extractPhotos,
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
  await Promise.all([db.schemas.clear(), db.subjects.clear(), db.settings.clear(), db.styleProfiles.clear(), db.conversations.clear()]);
  window.location.hash = '#/';
  backend.configured = true;
  backend.generate.mockReset();
  backend.generate.mockImplementation(async (req: { title: string; paragraphs: string[] }) => fakeSchema(req.title, req.paragraphs));
  backend.extractPhotos.mockReset();
});
afterEach(cleanup);

/** Come in App: la pagina segue l'indirizzo (#/ = conversazione nuova, #/chat/<id> = salvata). */
function RoutedChat() {
  const route = useHashRoute();
  const id = route.page === 'chat' ? route.conversationId : undefined;
  return <ChatPage key={id ?? 'nuova'} conversationId={id} />;
}

async function renderChat(trained = true) {
  const profile = await styleProfileRepository.getActive(); // come fa App all'avvio
  if (trained && !profile.description) {
    await styleProfileRepository.save({
      ...profile,
      description: 'Stile pronto',
      uploadedExamples: [{ text: 'esempio', elements: [] }],
    });
  }
  render(
    <SettingsProvider>
      <ChatProvider>
        <RoutedChat />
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

  it('se lo stile non è allenato mostra il pop-up 3–5 schemi e permette di continuare comunque', async () => {
    await renderChat(false);
    fireEvent.change(screen.getByRole('textbox', { name: 'Testo da schematizzare' }), { target: { value: 'La fotosintesi delle piante.' } });
    await waitFor(() => expect((screen.getByRole('button', { name: 'Crea lo schema' }) as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(screen.getByRole('button', { name: 'Crea lo schema' }));

    await screen.findByText(/Il tuo stile non è ancora allenato/);
    expect(backend.generate).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Continua comunque' }));
    await screen.findByRole('button', { name: 'Apri e modifica' });
    expect(backend.generate).toHaveBeenCalledTimes(1);
  });

  it('se le coppie sono caricate ma non ancora analizzate avvisa prima di generare', async () => {
    const profile = await styleProfileRepository.getActive();
    await styleProfileRepository.save({ ...profile, description: '', styleNotes: [], uploadedExamples: [{ text: 'es', elements: [] }] });
    await renderChat(false);
    fireEvent.change(screen.getByRole('textbox', { name: 'Testo da schematizzare' }), { target: { value: 'La fotosintesi delle piante.' } });
    await waitFor(() => expect((screen.getByRole('button', { name: 'Crea lo schema' }) as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(screen.getByRole('button', { name: 'Crea lo schema' }));

    await screen.findByText(/Non hai ancora analizzato i tuoi schemi/);
    expect(backend.generate).not.toHaveBeenCalled();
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

describe('conversazioni salvate', () => {
  it('dopo un ricaricamento la conversazione è ancora lì, con il suo indirizzo', async () => {
    await renderChat();
    fireEvent.change(screen.getByRole('textbox', { name: 'Testo da schematizzare' }), { target: { value: 'La fotosintesi\n\nLe piante usano la luce.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Crea lo schema' }));
    await screen.findByRole('button', { name: 'Apri e modifica' }, { timeout: 5000 }); // più margine se il computer è carico
    const route = parseHash(window.location.hash);
    expect(route.page).toBe('chat');
    const id = route.page === 'chat' ? route.conversationId : undefined;
    expect(id).toBeTruthy();

    // "Ricarico la pagina": tutto si smonta e si rimonta allo stesso indirizzo
    cleanup();
    await renderChat();
    await screen.findByRole('button', { name: 'Apri e modifica' }, { timeout: 5000 }); // più margine se il computer è carico
    expect(screen.getAllByText(/La fotosintesi/).length).toBeGreaterThan(0);
    const saved = await conversationRepository.get(id!);
    expect(saved?.title).toBe('La fotosintesi');
    expect(saved?.messages.map((m) => m.role)).toEqual(['student', 'app']);
  });

  it('una richiesta interrotta dal ricaricamento diventa un errore con «Riprova»', async () => {
    const c = await conversationRepository.create('Prova', [
      { id: 'm1', role: 'student', text: 'Il ciclo dell’acqua.' },
      { id: 'm2', role: 'app', status: 'working', progress: 'Preparo…', request: { text: 'Il ciclo dell’acqua.', styleProfileId: 'x' } },
    ]);
    window.location.hash = routeToHash({ page: 'chat', conversationId: c.id });
    await renderChat();
    await screen.findByText(/pagina è stata ricaricata/);
    fireEvent.click(screen.getByRole('button', { name: 'Riprova' }));
    await screen.findByRole('button', { name: 'Apri e modifica' });
    expect(backend.generate).toHaveBeenCalledTimes(1);
  });

  it('spostare una conversazione nel cestino non cancella i suoi schemi e la rende ripristinabile', async () => {
    await renderChat();
    fireEvent.change(screen.getByRole('textbox', { name: 'Testo da schematizzare' }), { target: { value: 'Le stelle nascono nelle nebulose.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Crea lo schema' }));
    await screen.findByRole('button', { name: 'Apri e modifica' });
    const [conversation] = await conversationRepository.list();
    await conversationRepository.delete(conversation.id);
    expect(await conversationRepository.list()).toHaveLength(0);
    expect(await conversationRepository.listDeleted()).toHaveLength(1);
    expect(await schemaRepository.list()).toHaveLength(1);
    await screen.findByText(/spostata nel Cestino/);
    await conversationRepository.restore(conversation.id);
    expect(await conversationRepository.list()).toHaveLength(1);
  });

  it('caricare la foto di un libro la trasforma in testo pronto da schematizzare', async () => {
    backend.extractPhotos.mockResolvedValue({
      title: 'La rivoluzione industriale',
      text: 'Inizia in Inghilterra nel Settecento.\n\nLa macchina a vapore trasforma la produzione.',
      paragraphs: ['Inizia in Inghilterra nel Settecento.', 'La macchina a vapore trasforma la produzione.'],
      pages: 1,
    });
    await renderChat();
    const photoInput = screen.getByLabelText('Foto di un libro da schematizzare') as HTMLInputElement;
    const photo = new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], 'libro.png', { type: 'image/png' });
    fireEvent.change(photoInput, { target: { files: [photo] } });

    await screen.findByText(/Testo trascritto da 1 foto/);
    const box = screen.getByRole('textbox', { name: 'Testo da schematizzare' }) as HTMLTextAreaElement;
    expect(box.value).toContain('La rivoluzione industriale');
    expect(box.value).toContain('La macchina a vapore trasforma la produzione.');

    fireEvent.click(screen.getByRole('button', { name: 'Crea lo schema' }));
    await screen.findByRole('button', { name: 'Apri e modifica' });
    expect(backend.generate).toHaveBeenCalledTimes(1);
    expect(backend.generate.mock.calls[0][0].title).toBe('La rivoluzione industriale');
  });

  it('rotte delle conversazioni', () => {
    expect(parseHash('#/chat/chat_1')).toEqual({ page: 'chat', conversationId: 'chat_1' });
    expect(routeToHash({ page: 'chat' })).toBe('#/');
    expect(parseHash('#/esempi')).toEqual({ page: 'examples' });
    expect(parseHash('#/cestino')).toEqual({ page: 'trash' });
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
