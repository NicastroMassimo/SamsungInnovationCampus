/**
 * CAROSELLO DELLA PAGINA DI BENVENUTO
 * -----------------------------------
 * Il problema e cosa fa l'app, una slide alla volta (testi e immagini in `data/welcome-slides.ts`).
 *
 * Si muove SOLO a mano (frecce, pallini, tasti ← →, scorrimento col dito): per chi ha DSA un
 * testo che cambia da solo è difficile da seguire. Le animazioni hanno "pausa" e restano ferme
 * se è attivo "Riduci le animazioni" (nell'app o nel sistema). I video partono solo con un clic.
 */
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { WELCOME_SLIDES, type SlideMedia, type WelcomeSlide } from '../../data/welcome-slides';
import { APP_NAME } from '../../domain/app-info';
import { useSettings } from '../../hooks/useSettings';

/** I file in `public/` si trovano sotto l'indirizzo di base dell'app. */
const asset = (path: string) => `${import.meta.env.BASE_URL}${path}`;

/** "Riduci le animazioni" scelto nell'app o nelle impostazioni del sistema. */
function useReducedMotion(): boolean {
  const { settings } = useSettings();
  const [system, setSystem] = useState(() => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  useEffect(() => {
    const query = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (!query) return;
    const onChange = () => setSystem(query.matches);
    query.addEventListener?.('change', onChange);
    return () => query.removeEventListener?.('change', onChange);
  }, []);
  return settings.reduceMotion || system;
}

export function WelcomeCarousel({ slides = WELCOME_SLIDES }: { slides?: WelcomeSlide[] }) {
  const [index, setIndex] = useState(0);
  const swipeStart = useRef<number | null>(null);
  const slide = slides[index];
  const go = (next: number) => setIndex((next + slides.length) % slides.length);

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      go(index + 1);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      go(index - 1);
    }
  };
  // Scorrimento col dito: almeno 50 px in orizzontale
  const onPointerDown = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse') swipeStart.current = e.clientX;
  };
  const onPointerUp = (e: PointerEvent) => {
    if (swipeStart.current === null) return;
    const dx = e.clientX - swipeStart.current;
    swipeStart.current = null;
    if (Math.abs(dx) > 50) go(index + (dx < 0 ? 1 : -1));
  };

  return (
    <section aria-roledescription="carosello" aria-label={`Il problema e cosa fa ${APP_NAME}`} onKeyDown={onKeyDown} className="flex w-full max-w-5xl flex-col gap-3 text-left">
      <div
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onPointerCancel={() => (swipeStart.current = null)}
        style={{ touchAction: 'pan-y' }}
        // Stessa altezza minima per tutte le slide: sfogliando, "Inizia ora" non si sposta
        className={`grid items-center gap-5 rounded-2xl border border-line bg-surface p-4 shadow-sm md:min-h-[25rem] md:p-5 ${slide.media ? 'md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]' : ''}`}
      >
        {/* aria-live: chi usa un lettore di schermo sente la slide nuova quando cambia */}
        <div key={slide.id} role="group" aria-roledescription="slide" aria-label={`${index + 1} di ${slides.length}: ${slide.title}`} aria-live="polite" className="contents">
          {slide.media && <Media media={slide.media} />}
          <div className={`flex flex-col gap-2 ${slide.media ? '' : 'mx-auto max-w-3xl md:gap-4'}`}>
            <span className="text-sm font-semibold uppercase tracking-wide text-accent">{slide.section === 'problema' ? (
                'Il problema'
              ) : (
                <>
                  {/* Il nome resta scritto "marIA" anche nell'etichetta in maiuscolo */}
                  Cosa fa <span className="normal-case">{APP_NAME}</span>
                </>
              )}</span>
            <h2 className={`font-bold ${slide.media ? 'text-2xl' : 'text-3xl'}`}>{slide.title}</h2>
            <p className={`text-ink-soft ${slide.media ? 'text-lg' : 'text-xl'}`}>{slide.text}</p>
          </div>
        </div>
      </div>

      <div className="flex items-center justify-center gap-2">
        <NavButton label="Slide precedente" onClick={() => go(index - 1)}>
          ←
        </NavButton>
        <div className="flex items-center justify-center sm:gap-1">
          {slides.map((s, i) => (
            <button
              key={s.id}
              type="button"
              aria-label={`Vai alla slide ${i + 1}: ${s.title}`}
              aria-current={i === index ? 'true' : undefined}
              onClick={() => setIndex(i)}
              // Pallini piccoli ma con un'area di tocco grande
              className="flex h-9 w-5 items-center justify-center sm:w-6"
            >
              <span className={`block rounded-full ${i === index ? 'h-3 w-3 bg-accent' : 'h-2.5 w-2.5 bg-line'} ${s.section === 'problema' && i !== index ? 'ring-1 ring-accent/60' : ''}`} />
            </button>
          ))}
        </div>
        <NavButton label="Slide successiva" onClick={() => go(index + 1)}>
          →
        </NavButton>
        {/* Sul telefono bastano i pallini: il contatore andrebbe a capo */}
        <span className="ml-2 hidden w-12 text-sm text-ink-soft sm:inline" aria-hidden="true">
          {index + 1} / {slides.length}
        </span>
      </div>
    </section>
  );
}

function NavButton({ label, onClick, children }: { label: string; onClick: () => void; children: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="flex h-11 w-11 items-center justify-center rounded-full border border-line bg-surface text-xl font-semibold hover:bg-surface-2"
    >
      {children}
    </button>
  );
}

/** Immagine, animazione (con pausa), video (parte con un clic) o numeri grandi. */
function Media({ media }: { media: SlideMedia }) {
  const reduced = useReducedMotion();
  const [paused, setPaused] = useState(reduced);
  useEffect(() => setPaused(reduced), [reduced]);
  const frame = 'w-full overflow-hidden rounded-xl border border-line bg-paper';

  if (media.kind === 'figures') {
    return (
      <div className="grid gap-3 sm:grid-cols-2">
        {media.figures.map((f) => (
          <div key={f.value} className="flex flex-col gap-1 rounded-xl bg-accent-soft p-5">
            <span className="text-4xl font-bold text-accent">{f.value}</span>
            <span className="text-ink-soft">{f.label}</span>
          </div>
        ))}
      </div>
    );
  }
  if (media.kind === 'video') {
    return (
      <video className={frame} src={asset(media.src)} poster={media.poster ? asset(media.poster) : undefined} controls muted playsInline loop preload="metadata" aria-label={media.alt} />
    );
  }
  if (media.kind === 'animation') {
    return (
      <div className="relative">
        {/* In pausa (o con "Riduci le animazioni") si vede l'ultimo fotogramma, fermo */}
        <img src={asset(paused ? media.still : media.src)} alt={media.alt} className={frame} width={1100} height={688} />
        <button
          type="button"
          onClick={() => setPaused((p) => !p)}
          aria-label={paused ? 'Avvia l’animazione' : 'Metti in pausa l’animazione'}
          className="absolute bottom-2 right-2 rounded-full border border-line bg-surface px-3 py-1.5 text-sm font-semibold shadow-md hover:bg-surface-2"
        >
          {paused ? '▶ Guarda' : '❚❚ Pausa'}
        </button>
      </div>
    );
  }
  return <img src={asset(media.src)} alt={media.alt} className={frame} width={1100} height={688} loading="lazy" />;
}
