/**
 * TEST DI REGRESSIONE ROUND 2
 * ---------------------------
 * Copre:
 * 1. Eliminazione stile senza schermata bianca (anche eliminando l'unico stile o con AppLayout montato).
 * 2. Badge "Stile già imparato" invalidato quando si aggiungono/tolgono coppie (`isAnalysisStale`).
 * 3. Routing sicuro su hash malformati, `#main` e nuovi alias/tab archivio.
 * 4. ErrorBoundary mostra schermata di recupero in italiano invece di pagina bianca.
 * 5. Sicurezza contratto `parseStudySchema` (blocca colori XSS e immagini SVG) e `readImageFile`.
 */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ErrorBoundary } from '../../components/common/ErrorBoundary';
import { shouldWarnLongGraphic } from '../../components/common/LongGraphicWarning';
import { Modal } from '../../components/common/ui';
import { readImageFile } from '../../components/editors/image-input';
import { AppLayout } from '../../components/layout/AppLayout';
import { StylePage } from '../../components/style/StylePage';
import { createStyleProfile, isAnalysisStale, uploadedExamplesSignature } from '../../domain/style-dna';
import { parseStudySchema } from '../../domain/study-schema';
import { parseHash } from '../../hooks/useHashRoute';
import { SettingsProvider } from '../../hooks/useSettings';
import { StyleAnalysisProvider } from '../../hooks/useStyleAnalysis';
import { db } from '../../repositories/db';
import { styleProfileRepository } from '../../repositories/style-repository';

beforeEach(async () => {
  await db.delete();
  await db.open();
  window.location.hash = '#/style';
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('eliminazione stile (niente schermata bianca)', () => {
  it('eliminare uno stile con AppLayout + StylePage montati resta su I miei stili senza crash', async () => {
    const p1 = { ...createStyleProfile('Stile A'), schemaType: 'indented_page' };
    const p2 = { ...createStyleProfile('Stile B'), schemaType: 'mind_map' };
    await styleProfileRepository.save(p1);
    await styleProfileRepository.save(p2);
    await styleProfileRepository.setActive(p1.id);
    vi.spyOn(window, 'confirm').mockReturnValue(true);

    render(
      <ErrorBoundary>
        <SettingsProvider>
          <StyleAnalysisProvider>
            <AppLayout route={{ page: 'style' }}>
              <StylePage />
            </AppLayout>
          </StyleAnalysisProvider>
        </SettingsProvider>
      </ErrorBoundary>,
    );

    const manageBtn = await screen.findByRole('button', { name: /Gestisci/i });
    fireEvent.click(manageBtn);
    fireEvent.click(screen.getByRole('button', { name: /Elimina questo stile/i }));

    await waitFor(async () => {
      const remaining = await styleProfileRepository.list();
      expect(remaining.map((p) => p.id)).toEqual([p2.id]);
    });
    expect(await screen.findByRole('button', { name: /Gestisci/i })).toBeTruthy();
    expect(screen.queryByText(/Qualcosa è andato storto/i)).toBeNull();
  });

  it('eliminare l’unico stile crea un nuovo stile pulito senza schermata bianca', async () => {
    const only = { ...createStyleProfile('Unico'), schemaType: 'indented_page' };
    await styleProfileRepository.save(only);
    await styleProfileRepository.setActive(only.id);
    vi.spyOn(window, 'confirm').mockReturnValue(true);

    render(
      <ErrorBoundary>
        <SettingsProvider>
          <StyleAnalysisProvider>
            <AppLayout route={{ page: 'style' }}>
              <StylePage />
            </AppLayout>
          </StyleAnalysisProvider>
        </SettingsProvider>
      </ErrorBoundary>,
    );

    const manageBtn = await screen.findByRole('button', { name: /Gestisci/i });
    fireEvent.click(manageBtn);
    fireEvent.click(screen.getByRole('button', { name: /Elimina questo stile/i }));

    await waitFor(async () => {
      const remaining = await styleProfileRepository.list();
      expect(remaining).toHaveLength(1);
      expect(remaining[0].id).not.toBe(only.id);
    });
    expect(await screen.findByRole('button', { name: /Gestisci/i })).toBeTruthy();
    expect(screen.queryByText(/Qualcosa è andato storto/i)).toBeNull();
  });
});

describe('badge stile aggiornato vs da rianalizzare', () => {
  it('aggiungere una nuova coppia rende lo stile da rianalizzare', () => {
    const base = createStyleProfile('Maria');
    const ex1 = { pairId: 'pair_1', text: 'testo 1', elements: [{ id: 'e1', parentId: null, text: 'uno', kind: 'text' as const }] };
    const ex2 = { pairId: 'pair_2', text: 'testo 2', elements: [{ id: 'e2', parentId: null, text: 'due', kind: 'text' as const }] };
    const analyzed = {
      ...base,
      uploadedExamples: [ex1],
      description: 'Stile analizzato',
      analyzedSignature: uploadedExamplesSignature([ex1]),
      analyzedExamplesCount: 1,
    };
    expect(isAnalysisStale(analyzed)).toBe(false);

    const withNewPair = { ...analyzed, uploadedExamples: [ex1, ex2] };
    expect(isAnalysisStale(withNewPair)).toBe(true);
  });
});

describe('routing e indirizzi robusti', () => {
  it('non va in crash con percent-encoding malformato e gestisce alias e tab', () => {
    expect(parseHash('#/schema/%E0%A4%A')).toEqual({ page: 'editor', schemaId: '%E0%A4%A' });
    expect(parseHash('#/stile')).toEqual({ page: 'style' });
    expect(parseHash('#/archivio')).toEqual({ page: 'library' });
    expect(parseHash('#/materie?tab=chat')).toEqual({ page: 'library', tab: 'chat' });
    expect(parseHash('#/materie?tab=pdf')).toEqual({ page: 'library', tab: 'pdf' });
    expect(parseHash('#/materia/sub_1')).toEqual({ page: 'library', subjectId: 'sub_1' });
  });
});

describe('ErrorBoundary', () => {
  it('intercetta errori di rendering e mostra un pulsante di recupero', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    function Boom(): never {
      throw new Error('esplosione finta');
    }
    render(
      <ErrorBoundary>
        <Boom />
      </ErrorBoundary>,
    );
    expect(screen.getByText(/Qualcosa è andato storto/i)).toBeTruthy();
    expect(screen.getByRole('button', { name: /Torna alla home/i })).toBeTruthy();
  });
});

describe('sicurezza contratto e immagini', () => {
  it('parseStudySchema rifiuta colori non esadecimali e immagini SVG', () => {
    const base = {
      formatVersion: 2,
      id: 's1',
      title: 'Test',
      createdAt: '2026-12-01T00:00:00Z',
      updatedAt: '2026-12-01T00:00:00Z',
      schemaType: 'indented_page',
      mode: 'draft',
      sources: [],
      links: [],
      elements: [],
    };
    expect(parseStudySchema({ ...base, background: 'url(javascript:alert(1))' }).ok).toBe(false);
    expect(
      parseStudySchema({
        ...base,
        elements: [{ id: 'e1', parentId: null, text: 'x', kind: 'image', imageData: 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=' }],
      }).ok,
    ).toBe(false);
    expect(parseStudySchema({ ...base, background: '#fffcf4' }).ok).toBe(true);
  });

  it('readImageFile rifiuta file SVG', async () => {
    const svg = new File(['<svg xmlns="http://www.w3.org/2000/svg"></svg>'], 'evil.svg', { type: 'image/svg+xml' });
    await expect(readImageFile(svg)).rejects.toThrow(/non supportato/i);
  });
});

describe('Modal focus stability', () => {
  it('scrivere in un input dentro Modal non perde il fuoco quando il genitore si ridisegna', () => {
    function Harness() {
      const [val, setVal] = useState('');
      return (
        <Modal title="Nuova materia" onClose={() => undefined}>
          <input autoFocus aria-label="Nome materia" value={val} onChange={(e) => setVal(e.target.value)} />
        </Modal>
      );
    }
    render(<Harness />);
    const input = screen.getByLabelText('Nome materia');
    expect(document.activeElement).toBe(input);
    fireEvent.change(input, { target: { value: 'L' } });
    expect(document.activeElement).toBe(input);
    fireEvent.change(input, { target: { value: 'Letteratura' } });
    expect(document.activeElement).toBe(input);
  });
});

describe('avviso testo lungo per schemi grafici', () => {
  it('avvisa su mappe e tabelle con troppe pagine/parole, non sui tipi testuali', () => {
    expect(shouldWarnLongGraphic({ schemaType: 'mind_map', pages: 6 })).toBe(true);
    expect(shouldWarnLongGraphic({ schemaType: 'comparison_table', words: 1500 })).toBe(true);
    expect(shouldWarnLongGraphic({ schemaType: 'mind_map', pages: 2, words: 400 })).toBe(false);
    expect(shouldWarnLongGraphic({ schemaType: 'indented_page', pages: 25, words: 13000 })).toBe(false);
  });
});
