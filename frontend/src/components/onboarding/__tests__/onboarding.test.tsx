/** Presentazione iniziale semplificata (2 passi: carosello ampio → insegna lo stile, senza step 02/03). */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import App from '../../../App';
import { createStyleProfile } from '../../../domain/style-dna';
import { ChatProvider } from '../../../hooks/useChat';
import { parseHash } from '../../../hooks/useHashRoute';
import { SettingsProvider } from '../../../hooks/useSettings';
import { StyleAnalysisProvider } from '../../../hooks/useStyleAnalysis';
import { db } from '../../../repositories/db';
import { settingsRepository, styleProfileRepository } from '../../../repositories/style-repository';
import { isExistingUser } from '../../../services/onboarding';
import { OnboardingPage } from '../OnboardingPage';

afterEach(cleanup);

// Il backend è finto: nessuna chiamata vera all'AI nei test
const backend = vi.hoisted(() => ({ learn: vi.fn(), analyze: vi.fn() }));
vi.mock('../../../api/backend-client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../api/backend-client')>()),
  isBackendConfigured: () => true,
  learnFromFiles: backend.learn,
  analyzeStyle: backend.analyze,
}));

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

  it('al primissimo avvio apre subito il carosello iniziale con tema e font marIA', async () => {
    await Promise.all([db.schemas.clear(), db.styleProfiles.clear(), db.settings.clear()]);
    window.location.hash = '';
    render(
      <SettingsProvider>
        <StyleAnalysisProvider>
          <ChatProvider>
            <App />
          </ChatProvider>
        </StyleAnalysisProvider>
      </SettingsProvider>,
    );

    await screen.findByRole('heading', { level: 2, name: 'Ogni studente studia a modo suo' });
    expect(window.location.hash).toBe('#/benvenuto');
    expect(document.documentElement.dataset.theme).toBe('maria');
    expect(document.documentElement.dataset.railTone).toBe('light');
    expect(document.documentElement.style.getPropertyValue('--app-font')).toContain('Lexend');
    expect(document.documentElement.style.getPropertyValue('--app-heading-font')).toContain('Fredoka');
  });
});

describe('presentazione iniziale semplificata', () => {
  it('porta dal carosello direttamente a «Insegna il tuo stile» (senza step 02/03) e permette di saltare', async () => {
    const profile = await styleProfileRepository.getActive();
    render(
      <SettingsProvider>
        <OnboardingPage />
      </SettingsProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: /Insegna il mio stile ora/ }));

    // Passo unico di insegnamento stile: "Analizza il mio stile" è disabilitato senza file, ma si può saltare
    await screen.findByRole('heading', { name: /Insegna a marIA il tuo stile/ });
    expect((screen.getByRole('button', { name: /Analizza il mio stile/ }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Salta per ora' }));

    await waitFor(async () => expect((await settingsRepository.get()).onboardingDone).toBe(true));
    const saved = await settingsRepository.get();
    expect(saved.activeStyleProfileId).toBe(profile.id);
    expect(window.location.hash).toBe('#/');
  });
});

describe('fine della presentazione con le coppie caricate', () => {
  it('avvia subito l’analisi e porta in «I miei stili», senza fermarsi in chat', async () => {
    backend.learn.mockResolvedValue({ paroleTesto: 120, esempi: 1, examples: [{ text: 'testo di prova', elements: [{ id: 'e1', kind: 'text', text: 'prova' }] }] });
    backend.analyze.mockResolvedValue({ description: '', styleNotes: [], ranking: [] });
    render(
      <SettingsProvider>
        <OnboardingPage />
      </SettingsProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: /Insegna il mio stile ora/ }));
    await screen.findByRole('heading', { name: /Insegna a marIA il tuo stile/ });

    const [source, schema] = Array.from(document.querySelectorAll<HTMLInputElement>('input[type=file]'));
    fireEvent.change(source, { target: { files: [new File(['%PDF'], 'appunti.pdf', { type: 'application/pdf' })] } });
    fireEvent.change(schema, { target: { files: [new File(['jpg'], 'schema.jpg', { type: 'image/jpeg' })] } });

    // Singolare corretto: "1 pezzo", non "1 pezzi"
    await screen.findByText(/1 pezzo di schema aggiunto/);
    fireEvent.click(screen.getByRole('button', { name: /Analizza il mio stile/ }));

    await waitFor(() => expect(backend.analyze).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(window.location.hash).toBe('#/style'));
    expect((await settingsRepository.get()).onboardingDone).toBe(true);
  });
});
