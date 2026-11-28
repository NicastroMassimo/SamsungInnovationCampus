/** Presentazione iniziale semplificata (2 passi: carosello ampio → insegna lo stile, senza step 02/03). */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { createStyleProfile } from '../../../domain/style-dna';
import { parseHash } from '../../../hooks/useHashRoute';
import { SettingsProvider } from '../../../hooks/useSettings';
import { settingsRepository, styleProfileRepository } from '../../../repositories/style-repository';
import { isExistingUser } from '../../../services/onboarding';
import { OnboardingPage } from '../OnboardingPage';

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

describe('presentazione iniziale semplificata', () => {
  it('porta dal carosello direttamente a «Insegna il tuo stile» (senza step 02/03) e permette di saltare', async () => {
    const profile = await styleProfileRepository.getActive();
    render(
      <SettingsProvider>
        <OnboardingPage />
      </SettingsProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: /Insegna il mio stile ora/ }));

    // Passo unico di insegnamento stile: "Inizia a studiare" è disabilitato senza file, ma si può saltare
    await screen.findByRole('heading', { name: /Insegna a marIA il tuo stile/ });
    expect((screen.getByRole('button', { name: 'Inizia a studiare' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Salta per ora' }));

    await waitFor(async () => expect((await settingsRepository.get()).onboardingDone).toBe(true));
    const saved = await settingsRepository.get();
    expect(saved.activeStyleProfileId).toBe(profile.id);
    expect(window.location.hash).toBe('#/');
  });
});
