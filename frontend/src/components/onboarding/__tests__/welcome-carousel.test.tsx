/** Il carosello della pagina di benvenuto: si muove solo a mano e rispetta "Riduci le animazioni". */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { WELCOME_SLIDES, type WelcomeSlide } from '../../../data/welcome-slides';
import { SettingsProvider } from '../../../hooks/useSettings';
import { settingsRepository } from '../../../repositories/style-repository';
import { DEFAULT_SETTINGS } from '../../../domain/settings';
import { WelcomeCarousel } from '../WelcomeCarousel';

afterEach(cleanup);

const slides: WelcomeSlide[] = [
  { id: 'a', section: 'problema', title: 'Primo', text: 'uno', media: { kind: 'figures', figures: [{ value: '1', label: 'x' }] } },
  { id: 'b', section: 'app', title: 'Secondo', text: 'due', media: { kind: 'animation', src: 'b.webp', still: 'b-fermo.webp', alt: 'animazione' } },
  { id: 'c', section: 'app', title: 'Terzo', text: 'tre', media: { kind: 'image', src: 'c.webp', alt: 'immagine' } },
];

const current = () => screen.getByRole('heading', { level: 2 }).textContent;

function show(list = slides) {
  return render(
    <SettingsProvider>
      <WelcomeCarousel slides={list} />
    </SettingsProvider>,
  );
}

describe('carosello di benvenuto', () => {
  it('si va avanti e indietro con frecce, pallini e tastiera (e dall’ultima si torna alla prima)', () => {
    show();
    expect(current()).toBe('Primo');
    fireEvent.click(screen.getByRole('button', { name: 'Slide successiva' }));
    expect(current()).toBe('Secondo');
    fireEvent.click(screen.getByRole('button', { name: 'Vai alla slide 3: Terzo' }));
    expect(current()).toBe('Terzo');
    fireEvent.click(screen.getByRole('button', { name: 'Slide successiva' }));
    expect(current()).toBe('Primo');
    fireEvent.keyDown(screen.getByRole('button', { name: 'Slide successiva' }), { key: 'ArrowLeft' });
    expect(current()).toBe('Terzo');
  });

  it('non va avanti da solo', () => {
    vi.useFakeTimers();
    try {
      show();
      act(() => vi.advanceTimersByTime(60_000));
      expect(current()).toBe('Primo');
    } finally {
      vi.useRealTimers();
    }
  });

  it('un’animazione si può mettere in pausa: si vede l’immagine ferma', () => {
    show();
    fireEvent.click(screen.getByRole('button', { name: 'Slide successiva' }));
    expect(screen.getByRole('img', { name: 'animazione' }).getAttribute('src')).toMatch(/b\.webp$/);
    fireEvent.click(screen.getByRole('button', { name: 'Metti in pausa l’animazione' }));
    expect(screen.getByRole('img', { name: 'animazione' }).getAttribute('src')).toMatch(/b-fermo\.webp$/);
  });

  it('con "Riduci le animazioni" le animazioni partono ferme', async () => {
    await settingsRepository.save({ ...DEFAULT_SETTINGS, reduceMotion: true });
    show();
    fireEvent.click(screen.getByRole('button', { name: 'Slide successiva' }));
    expect((await screen.findByRole('button', { name: 'Avvia l’animazione' })).textContent).toContain('Guarda');
    expect(screen.getByRole('img', { name: 'animazione' }).getAttribute('src')).toMatch(/b-fermo\.webp$/);
    await settingsRepository.save(DEFAULT_SETTINGS);
  });

  it('le slide vere hanno tutte un titolo, un testo e un’alternativa per le immagini', () => {
    expect(WELCOME_SLIDES).toHaveLength(8);
    expect(WELCOME_SLIDES.some((s) => s.id === 'chat')).toBe(false);
    expect(WELCOME_SLIDES[0].text).toContain('oltre 15 template');
    expect(WELCOME_SLIDES[1].title).toBe('Schematizzare fa parte dello studio');
    expect(WELCOME_SLIDES[6].text).toContain('ambiente che più si adatta alle tue esigenze');
    expect(WELCOME_SLIDES[7].text).toContain('visualizzazione a schermo intero');
    for (const s of WELCOME_SLIDES) {
      expect(s.title && s.text).toBeTruthy();
      if (s.media && s.media.kind !== 'figures') expect(s.media.alt.length).toBeGreaterThan(10);
    }
    expect(WELCOME_SLIDES.some((s) => s.section === 'problema')).toBe(true);
  });
});
