/**
 * BARRA DELLA SPAZIATURA
 * ----------------------
 * Una barra che scorre davvero: ogni posizione (da 0 a 100) allarga o stringe insieme
 * lettere, parole e righe, in proporzione. Sotto ci sono tre nomi di riferimento
 * (cliccabili, per chi preferisce un tocco solo) e i valori esatti.
 * Usata nella presentazione iniziale e nella pagina "Lettura".
 */
import { SPACING_MARKS, spacingFor, spacingName } from '../../domain/settings';
import { useSettings } from '../../hooks/useSettings';

export function SpacingSlider({ id = 'spacing', label = 'Ritmo di lettura' }: { id?: string; label?: string }) {
  const { settings, updateSettings } = useSettings();
  const level = settings.spacingLevel;
  const values = spacingFor(level);
  const name = spacingName(level);
  const letterPercent = Math.round(values.letter * 1000) / 10;

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id} className="font-semibold">
          {label}
        </label>
        <span className="rounded-lg bg-accent-soft px-3 py-1 font-semibold">{name}</span>
      </div>
      <input
        id={id}
        type="range"
        min={0}
        max={100}
        step={1}
        value={level}
        aria-valuetext={`${name}, ${level} su 100`}
        onChange={(e) => updateSettings({ spacingLevel: Number(e.target.value) })}
        className="w-full accent-accent"
      />
      <div className="flex justify-between text-sm">
        {SPACING_MARKS.map((m) => (
          <button
            key={m.level}
            type="button"
            onClick={() => updateSettings({ spacingLevel: m.level })}
            className={`rounded px-1 hover:bg-surface-2 ${m.label === name ? 'font-semibold text-accent' : 'text-ink-soft'}`}
          >
            {m.label}
          </button>
        ))}
      </div>
      <p className="text-sm text-ink-soft">
        Interlinea {values.line.toLocaleString('it-IT')}× · Lettere +{letterPercent.toLocaleString('it-IT')}%
      </p>
    </div>
  );
}
