/** La presentazione iniziale usata come farebbe un nuovo studente: lettura → tipo → esempi (saltati). */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CATALOG } from '../../../domain/catalog';
import { createStyleProfile } from '../../../domain/style-dna';
import { parseHash } from '../../../hooks/useHashRoute';
import { SettingsProvider } from '../../../hooks/useSettings';
import { settingsRepository, styleProfileRepository } from '../../../repositories/style-repository';
import { isExistingUser } from '../../../services/onboarding';
import { OnboardingPage } from '../OnboardingPage';

// Le anteprime disegnano le mappe con la tela, che jsdom non sa disegnare: qui basta un riquadro vuoto.
vi.mock('../../library/TypeGallery', () => ({
  LazyPreview: ({ label }: { label: string; children: ReactNode }) => <div role="img" aria-label={label} />,
}));

afterEach(cleanup);

describe('a chi mostrare la presentazione', () => {
  it('un dispositivo nuovo la vede, chi ha già schemi o uno stile allenato no', () => {
    const empty = createStyleProfile('Nuovo', 'style_nuovo');
    expect(isExistingUser(0, empty)).toBe(false);
    expect(isExistingUser(3, empty)).toBe(true);
    expect(isExistingUser(0, { ...empty, styleNotes: ['poche parole'] })).toBe(true);
    expect(isExistingUser(0, { ...empty, uploadedExamples: [{ text: 'x', elements: [] }] })).toBe(true);
  });

  it('ha un suo indirizzo, per poterla rivedere', () => {
    expect(parseHash('#/benvenuto')).toEqual({ page: 'onboarding' });
  });
});

describe('presentazione iniziale', () => {
  it('salva le scelte di lettura e il tipo, mostra tutti i 17 tipi e si può saltare il caricamento', async () => {
    const profile = await styleProfileRepository.getActive();   // come fa App all'avvio
    render(
      <SettingsProvider>
        <OnboardingPage />
      </SettingsProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Inizia ora' }));

    // 1. Lettura: lo sfondo cambia subito tutta l'app
    fireEvent.click(await screen.findByRole('radio', { name: /Notte/ }));
    expect(document.documentElement.dataset.theme).toBe('scuro');
    fireEvent.click(screen.getByRole('button', { name: 'Continua' }));

    // 2. Tipi: ci sono tutti, e la scelta va nel profilo di stile attivo
    await screen.findByRole('heading', { name: /Quale schermata/ });
    expect(screen.getAllByRole('radio')).toHaveLength(CATALOG.length);
    fireEvent.click(screen.getByRole('radio', { name: /Mappa mentale/ }));
    await waitFor(async () => expect((await styleProfileRepository.getActive()).schemaType).toBe('mind_map'));
    fireEvent.click(screen.getByRole('button', { name: 'Continua' }));

    // 3. Esempi: senza file, "Inizia a studiare" è spento ma si può saltare
    await screen.findByRole('heading', { name: /Insegna all’app il tuo stile/ });
    expect((screen.getByRole('button', { name: 'Inizia a studiare' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Salta per ora' }));

    await waitFor(async () => expect((await settingsRepository.get()).onboardingDone).toBe(true));
    const saved = await settingsRepository.get();
    expect(saved.theme).toBe('scuro');
    expect(saved.activeStyleProfileId).toBe(profile.id);   // cambiare le preferenze non perde il profilo attivo
    expect(window.location.hash).toBe('#/');
  });
});
