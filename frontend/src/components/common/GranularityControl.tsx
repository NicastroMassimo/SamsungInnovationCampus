/**
 * Pulsanti [-] / [+] per lo "zoom semantico" di una singola cella:
 * Parole chiave  <->  Sintagmi  <->  Frasi complete.
 * I 3 pallini mostrano il livello attuale.
 */
import { GRANULARITY_LABELS, GRANULARITY_LEVELS, type Granularity } from '../../domain/study-schema';

interface Props {
  level: Granularity;
  onStep: (delta: 1 | -1) => void;
  compact?: boolean;
}

export function GranularityControl({ level, onStep, compact = false }: Props) {
  const index = GRANULARITY_LEVELS.indexOf(level);
  const btn =
    'nodrag inline-flex h-7 w-7 items-center justify-center rounded-md border border-line bg-surface text-base font-semibold text-ink hover:bg-surface-2 disabled:cursor-not-allowed disabled:opacity-35';
  return (
    <div className="inline-flex items-center gap-1" role="group" aria-label={`Quantità di testo: ${GRANULARITY_LABELS[level]}`}>
      <button type="button" className={btn} onClick={() => onStep(-1)} disabled={index === 0} aria-label="Meno testo" title="Meno testo">
        −
      </button>
      <span className="flex gap-0.5 px-0.5" aria-hidden="true" title={GRANULARITY_LABELS[level]}>
        {GRANULARITY_LEVELS.map((l, i) => (
          <span key={l} className={`h-2 w-2 rounded-full ${i <= index ? 'bg-accent' : 'bg-line'}`} />
        ))}
      </span>
      {!compact && <span className="sr-only">{GRANULARITY_LABELS[level]}</span>}
      <button
        type="button"
        className={btn}
        onClick={() => onStep(1)}
        disabled={index === GRANULARITY_LEVELS.length - 1}
        aria-label="Più testo"
        title="Più testo"
      >
        +
      </button>
    </div>
  );
}
