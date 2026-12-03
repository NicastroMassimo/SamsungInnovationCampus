import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, type MascotMode } from '../../../domain/settings';
import { SettingsProvider } from '../../../hooks/useSettings';
import { db } from '../../../repositories/db';
import { settingsRepository } from '../../../repositories/style-repository';
import { MariaLogo, MariaMascot, useMascotMode } from '../MariaMascot';

beforeEach(async () => {
  await db.settings.clear();
});

afterEach(cleanup);

function SampleView() {
  const { pick } = useMascotMode();
  return (
    <div>
      <MariaLogo />
      <MariaMascot mood="mastica" decorative={false} fallback={<span>fallback-attivo</span>} />
      <p>{pick('marIA sta masticando…', 'Preparo lo schema…')}</p>
    </div>
  );
}

async function renderWithMode(mascotMode: MascotMode) {
  await settingsRepository.save({ ...DEFAULT_SETTINGS, mascotMode });
  render(
    <SettingsProvider>
      <SampleView />
    </SettingsProvider>,
  );
}

describe('MariaLogo e MariaMascot', () => {
  it('in modalità playful mostra logo, mascotte e frase simpatica', async () => {
    await renderWithMode('playful');
    expect(await screen.findByText('marIA sta masticando…')).toBeTruthy();
    const mascot = screen.getByRole('img', { name: /Mascotte marIA che elabora/i });
    expect(mascot.getAttribute('src')).toMatch(/mascot\/maria-mastica\.png$/);
    const logo = screen.getByRole('img', { name: 'Logo marIA' });
    expect(logo.getAttribute('src')).toMatch(/mascot\/maria-icona\.png$/);
  });

  it('in modalità calm mantiene la mascotte ma usa il tono sobrio', async () => {
    await renderWithMode('calm');
    expect(await screen.findByText('Preparo lo schema…')).toBeTruthy();
    expect(screen.getByRole('img', { name: /Mascotte marIA che elabora/i })).toBeTruthy();
  });

  it('in modalità logo_only nasconde la mascotte, mostra il fallback e mantiene il logo', async () => {
    await renderWithMode('logo_only');
    expect(await screen.findByText('fallback-attivo')).toBeTruthy();
    expect(screen.getByText('Preparo lo schema…')).toBeTruthy();
    expect(screen.queryByRole('img', { name: /Mascotte marIA/i })).toBeNull();
    expect(screen.getByRole('img', { name: 'Logo marIA' })).toBeTruthy();
  });
});
