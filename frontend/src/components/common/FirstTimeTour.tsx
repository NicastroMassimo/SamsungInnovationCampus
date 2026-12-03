/**
 * GUIDA RAPIDA AL PRIMO INGRESSO (SPOTLIGHT TOUR)
 * -----------------------------------------------
 * Entra con una transizione morbida e sobria (breve ritardo + fade/scale leggero,
 * azzerata se "Riduci le animazioni" è attivo) così il passaggio dal carosello alla home è fluido.
 */
import { useEffect, useState } from 'react';
import { IconFolder, IconSpark, IconTrash } from './Icons';
import { MariaLogo, MariaMascot } from './MariaMascot';
import { Button } from './ui';

interface Step {
  badge: string;
  title: string;
  body: string;
  positionClass: string;
  icon: 'style' | 'create' | 'archive';
}

const STEPS: Step[] = [
  {
    badge: 'Guida rapida · 1 di 3',
    title: 'Il tuo stile è qui',
    body: 'Dalla stellina nella barra a sinistra apri «I miei stili»: aggiungi schemi già fatti da te o cambi il tipo di schema. Più esempi dai a marIA, più le proposte ti somigliano.',
    positionClass: 'md:left-24 md:top-36',
    icon: 'style',
  },
  {
    badge: 'Guida rapida · 2 di 3',
    title: 'Crea il tuo schema qui',
    body: 'Incolla gli appunti o allega un PDF nella casella centrale. La materia viene proposta in automatico e puoi sempre modificarla.',
    positionClass: 'md:left-1/2 md:top-1/2 md:-translate-x-1/2 md:-translate-y-1/2',
    icon: 'create',
  },
  {
    badge: 'Guida rapida · 3 di 3',
    title: 'Archivio, Cestino e Lettura',
    body: 'Dalla cartella nella barra a sinistra apri l’archivio a tutto schermo (schemi per materia, chat e PDF); sotto trovi il Cestino e le impostazioni di lettura.',
    positionClass: 'md:bottom-16 md:left-24',
    icon: 'archive',
  },
];

export function FirstTimeTour({ onDone, onGoToStyle }: { onDone: () => void; onGoToStyle: () => void }) {
  const [index, setIndex] = useState(0);
  const [visible, setVisible] = useState(false);
  const step = STEPS[index];

  // Breve pausa morbida prima del fade-in: la home si assesta e la guida entra senza scatto brusco
  useEffect(() => {
    const t = window.setTimeout(() => setVisible(true), 220);
    return () => window.clearTimeout(t);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onDone();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onDone]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Guida rapida all'app"
      className={`fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 transition-opacity duration-300 ease-out md:block ${
        visible ? 'opacity-100' : 'pointer-events-none opacity-0'
      }`}
      onClick={onDone}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-sm rounded-2xl border border-line bg-surface p-6 shadow-2xl transition-all duration-300 ease-out md:fixed ${step.positionClass} ${
          visible ? 'translate-y-0 scale-100 opacity-100' : 'translate-y-2 scale-[0.98] opacity-0'
        }`}
      >
        <div className="mb-3 flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent-soft text-accent">
              {step.icon === 'style' && <IconSpark size={18} />}
              {step.icon === 'create' && <IconFolder size={18} />}
              {step.icon === 'archive' && <IconTrash size={18} />}
            </span>
            <span className="text-xs font-semibold uppercase tracking-wider text-accent">{step.badge}</span>
          </div>
          <MariaMascot mood={index === 0 ? 'base' : index === 1 ? 'entusiasta' : 'base'} size="xs" fallback={<MariaLogo size={34} />} />
        </div>

        <h2 className="mb-2 text-xl font-bold">{step.title}</h2>
        <p className="mb-5 text-sm leading-relaxed text-ink-soft">{step.body}</p>

        <div className="flex items-center justify-between gap-2">
          <button type="button" onClick={onDone} className="rounded-lg px-2 py-1.5 text-sm font-medium text-ink-soft hover:bg-surface-2 hover:text-ink">
            Salta guida
          </button>
          <div className="flex items-center gap-2">
            {index === 0 && (
              <Button variant="secondary" className="min-h-9 px-3 py-1.5 text-sm" onClick={onGoToStyle}>
                Vai allo stile
              </Button>
            )}
            {index < STEPS.length - 1 ? (
              <Button variant="primary" className="min-h-9 px-4 py-1.5 text-sm" onClick={() => setIndex((i) => i + 1)}>
                Avanti →
              </Button>
            ) : (
              <Button variant="primary" className="min-h-9 px-4 py-1.5 text-sm" onClick={onDone}>
                Ho capito
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
