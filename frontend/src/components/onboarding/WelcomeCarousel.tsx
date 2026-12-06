/**
 * CAROSELLO AMPIO DELLA PAGINA DI BENVENUTO (PC & TABLET)
 * -------------------------------------------------------
 * Sfrutta bene lo schermo su PC e tablet senza sovrastimolare.
 * Si muove SOLO a mano (frecce, indicatori, tasti ← →, swipe).
 * Nella Variante B adotta uno stile split geometrico; nelle Varianti A e C una card spaziale ampia.
 */
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { WELCOME_SLIDES, type SlideMedia, type WelcomeSlide } from '../../data/welcome-slides';
import { APP_NAME } from '../../domain/app-info';
import { UI_VARIANTS } from '../../domain/settings';
import { useSettings } from '../../hooks/useSettings';

const asset = (path: string) => `${import.meta.env.BASE_URL}${path}`;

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
  const { settings, uiVariant } = useSettings();
  const isSplit = settings.theme !== 'maria' && UI_VARIANTS[uiVariant].welcomeLayout === 'split';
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
    <section
      aria-roledescription="carosello"
      aria-label={`Il problema e cosa fa ${APP_NAME}`}
      onKeyDown={onKeyDown}
      className="flex w-full max-w-6xl flex-col gap-4 text-left"
    >
      <div
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onPointerCancel={() => (swipeStart.current = null)}
        style={{ touchAction: 'pan-y' }}
        className={`grid items-stretch overflow-hidden rounded-3xl border border-line bg-surface shadow-sm md:min-h-[30rem] ${
          slide.media
            ? isSplit
              ? 'md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]'
              : 'gap-6 p-6 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] md:items-center md:p-10'
            : 'p-8 md:p-14'
        }`}
      >
        <div key={slide.id} role="group" aria-roledescription="slide" aria-label={`${index + 1} di ${slides.length}: ${slide.title}`} aria-live="polite" className="contents">
          {/* Nella Variante B (split geometrico) la colonna testo ha un pannello scuro a contrasto pulito */}
          {isSplit && slide.media ? (
            <>
              <div className="flex flex-col justify-center gap-4 bg-[#1a1b22] p-8 text-white md:p-10">
                <span className="self-start rounded-full bg-white/10 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-[#c9c2fb]">
                  {slide.section === 'problema' ? 'Il problema' : <>Cosa fa <span className="normal-case">{APP_NAME}</span></>}
                </span>
                <h2 className="text-3xl font-bold leading-tight md:text-4xl">{slide.title}</h2>
                <p className="whitespace-pre-line text-lg leading-relaxed text-[#cfd2df]">{slide.text}</p>
              </div>
              <div className="flex items-center justify-center bg-paper p-6 md:p-8">
                <Media media={slide.media} />
              </div>
            </>
          ) : (
            <>
              {slide.media && <Media media={slide.media} />}
              <div className={`flex flex-col justify-center gap-3 ${slide.media ? '' : 'mx-auto max-w-3xl text-center md:gap-5'}`}>
                <span
                  className={`inline-block rounded-full bg-accent-soft px-3 py-1 text-xs font-semibold uppercase tracking-wider text-accent ${
                    slide.media ? 'self-start' : 'self-center'
                  }`}
                >
                  {slide.section === 'problema' ? (
                    'Il problema'
                  ) : (
                    <>
                      Cosa fa <span className="normal-case">{APP_NAME}</span>
                    </>
                  )}
                </span>
                <h2 className={`font-bold leading-tight ${slide.media ? 'text-2xl md:text-3xl' : 'text-3xl md:text-5xl'}`}>{slide.title}</h2>
                <p className={`whitespace-pre-line leading-relaxed text-ink-soft ${slide.media ? 'text-lg' : 'text-xl md:text-2xl'}`}>{slide.text}</p>
              </div>
            </>
          )}
        </div>
      </div>

      <div className="flex items-center justify-center gap-3">
        <NavButton label="Slide precedente" onClick={() => go(index - 1)}>
          ←
        </NavButton>
        <div className="flex items-center justify-center gap-1.5">
          {slides.map((s, i) => (
            <button
              key={s.id}
              type="button"
              aria-label={`Vai alla slide ${i + 1}: ${s.title}`}
              aria-current={i === index ? 'true' : undefined}
              onClick={() => setIndex(i)}
              className="flex h-10 items-center justify-center px-1"
            >
              <span
                className={`block h-2.5 rounded-full transition-all ${
                  i === index ? 'w-7 bg-accent' : 'w-2.5 bg-line hover:bg-ink-soft/40'
                }`}
              />
            </button>
          ))}
        </div>
        <NavButton label="Slide successiva" onClick={() => go(index + 1)}>
          →
        </NavButton>
        <span className="ml-2 hidden text-sm font-medium text-ink-soft sm:inline" aria-hidden="true">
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

function Media({ media }: { media: SlideMedia }) {
  const reduced = useReducedMotion();
  const [paused, setPaused] = useState(reduced);
  useEffect(() => setPaused(reduced), [reduced]);
  const frame = 'w-full overflow-hidden rounded-2xl border border-line bg-paper shadow-sm';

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
      <div className="relative w-full">
        <img src={asset(paused ? media.still : media.src)} alt={media.alt} className={frame} width={1100} height={688} />
        <button
          type="button"
          onClick={() => setPaused((p) => !p)}
          aria-label={paused ? 'Avvia l’animazione' : 'Metti in pausa l’animazione'}
          className="absolute bottom-3 right-3 rounded-full border border-line bg-surface px-3.5 py-1.5 text-sm font-semibold shadow-md hover:bg-surface-2"
        >
          {paused ? '▶ Guarda' : '❚❚ Pausa'}
        </button>
      </div>
    );
  }
  return <img src={asset(media.src)} alt={media.alt} className={frame} width={1100} height={688} loading="lazy" />;
}
