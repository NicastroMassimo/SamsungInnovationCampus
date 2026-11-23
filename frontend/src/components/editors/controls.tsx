/**
 * COMANDI CONDIVISI DAGLI EDITOR (pagina, tela, tabella)
 * -----------------------------------------------------
 * Colori pronti, selettore di colore libero, carattere e la barra "Testo" con
 * carattere, grassetto, corsivo, sottolineato, dimensione, allineamento e colore.
 * Così ogni tipo di schema ha gli stessi comandi di base per modificare il testo.
 */
import { useEffect, useRef, type ReactNode } from 'react';
import { SCHEMA_FONTS } from '../../domain/fonts';
import type { Look } from '../../domain/study-schema';
import { setLookMany, type Recipe } from '../../services/schema-ops';

/** Pochi colori pronti (si sceglie in fretta); con 🎨 si può scegliere qualunque colore. */
export const NODE_COLORS = ['#fde68a', '#fecaca', '#bbf7d0', '#bfdbfe', '#e9d5ff', '#e5e7eb'];
/** Sfondi del foglio: chiari, per non stancare la vista e per stampare bene. */
export const BACKGROUNDS = ['#ffffff', '#fffcf4', '#f7f2e7', '#eef6ff', '#f0fdf4', '#fdf2f8'];
/** Colori scuri per testo e linee: si leggono bene su qualunque riquadro chiaro. */
export const INK_COLORS = ['#1f2937', '#1d4ed8', '#15803d', '#b91c1c', '#a16207', '#7e22ce'];

/** Dimensione del testo in px per i passi che può proporre l'AI; lo studente poi sceglie i px. */
export const SIZE_PX: Record<NonNullable<Look['size']>, number> = { s: 14, m: 16, l: 20, xl: 30 };
export const fontPx = (look: Look) => look.fontSize ?? SIZE_PX[look.size ?? 'm'];
/** Selettore di colore libero (RGB) del sistema operativo. */
export function ColorPicker({ label, onPick }: { label: string; onPick: (color: string) => void }) {
  // Il colore si applica quando la finestra del colore si chiude (evento "change" del browser),
  // non a ogni movimento: un solo passo di "annulla" e la selezione del testo non si perde.
  const input = useRef<HTMLInputElement>(null);
  const pick = useRef(onPick);
  pick.current = onPick;
  useEffect(() => {
    const el = input.current;
    if (!el) return;
    const onChange = () => pick.current(el.value);
    el.addEventListener('change', onChange);
    return () => el.removeEventListener('change', onChange);
  }, []);
  return (
    <label className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border-2 border-line" title={label}>
      <span aria-hidden="true">🎨</span>
      <input ref={input} type="color" className="sr-only" aria-label={label} />
    </label>
  );
}

/** Icona di allineamento: tre righe allineate a sinistra, al centro o a destra. */
export function AlignIcon({ align }: { align: 'left' | 'center' | 'right' }) {
  const x = (w: number) => (align === 'left' ? 2 : align === 'center' ? (18 - w) / 2 + 1 : 18 - w);
  return (
    <svg width="18" height="14" viewBox="0 0 20 14" aria-hidden="true" fill="currentColor">
      <rect x={x(16)} y="1" width="16" height="2" rx="1" />
      <rect x={x(10)} y="6" width="10" height="2" rx="1" />
      <rect x={x(14)} y="11" width="14" height="2" rx="1" />
    </svg>
  );
}

export function Swatches({ colors, value, onPick, label }: { colors: string[]; value?: string; onPick: (c: string) => void; label: string }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap items-center gap-1">
      {colors.map((c) => (
        <button
          key={c}
          type="button"
          aria-label={`${label} ${c}`}
          onClick={() => onPick(c)}
          style={{ background: c }}
          className={`h-8 w-8 rounded-full border-2 ${value === c ? 'border-ink' : 'border-line'}`}
        />
      ))}
    </div>
  );
}

/** Menu del carattere: "Normale" = quello scelto in "Lettura" per tutta l'app. */
export function FontPicker({ value, onChange }: { value?: string; onChange: (font: string | undefined) => void }) {
  return (
    <select
      aria-label="Carattere"
      title="Carattere"
      value={value ?? ''}
      onChange={(e) => onChange(e.target.value || undefined)}
      className="min-h-9 rounded-lg border border-line bg-surface px-2 text-sm font-semibold"
    >
      <option value="">Carattere normale</option>
      {SCHEMA_FONTS.map((f) => (
        <option key={f.id} value={f.id} style={{ fontFamily: f.css }}>
          {f.label}
        </option>
      ))}
    </select>
  );
}

function FormatTool({
  children,
  onClick,
  label,
  active,
  disabled,
}: {
  children: ReactNode;
  onClick: () => void;
  label: string;
  active?: boolean;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      disabled={disabled}
      // mousedown: il pulsante non ruba il cursore alla casella in cui si scrive
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={`min-h-9 min-w-9 rounded-lg border px-2.5 text-sm font-semibold disabled:opacity-40 ${active ? 'border-accent bg-accent text-accent-ink' : 'border-line bg-surface hover:bg-surface-2'}`}
    >
      {children}
    </button>
  );
}

/** Ogni elemento indicato cresce o cala di 2 px dalla sua dimensione (da 10 a 72 px). */
export const stepFontSizes =
  (ids: string[], delta: 1 | -1): Recipe =>
  (d) => {
    for (const id of ids) {
      const el = d.elements.find((e) => e.id === id);
      if (el) setLookMany([id], { fontSize: Math.max(10, Math.min(72, fontPx(el.look ?? {}) + 2 * delta)) })(d);
    }
  };

/**
 * Barra "Testo": vale per gli elementi indicati in `looks` (riga, cella, riquadri selezionati).
 * Un pulsante è acceso se lo è per tutti; la dimensione cresce o cala di 2 px alla volta.
 */
export function TextFormatBar({
  looks,
  onChange,
  onStepSize,
  showAlign = true,
  disabled = false,
}: {
  looks: Look[];
  onChange: (patch: Partial<Look>) => void;
  /** Se c'è, A− / A+ cambiano ogni elemento di 2 px a partire dalla SUA dimensione (titoli più grandi restano più grandi). */
  onStepSize?: (delta: 1 | -1) => void;
  showAlign?: boolean;
  disabled?: boolean;
}) {
  const all = (pick: (l: Look) => boolean) => looks.length > 0 && looks.every(pick);
  const toggle = (key: 'bold' | 'italic' | 'underline') => onChange({ [key]: all((l) => !!l[key]) ? undefined : true });
  const size = looks.length ? fontPx(looks[0]) : 16;
  const sameFont = looks.length && looks.every((l) => l.font === looks[0].font) ? looks[0].font : undefined;
  const off = disabled || looks.length === 0;
  return (
    <div className="flex flex-wrap items-center gap-1" aria-label="Formato del testo">
      <span className="mr-1 text-sm font-semibold text-ink-soft">Testo</span>
      <FontPicker value={sameFont} onChange={(font) => !off && onChange({ font })} />
      <FormatTool disabled={off} active={all((l) => !!l.bold)} onClick={() => toggle('bold')} label="Grassetto">
        <b>G</b>
      </FormatTool>
      <FormatTool disabled={off} active={all((l) => !!l.italic)} onClick={() => toggle('italic')} label="Corsivo">
        <i>C</i>
      </FormatTool>
      <FormatTool disabled={off} active={all((l) => !!l.underline)} onClick={() => toggle('underline')} label="Sottolineato">
        <u>S</u>
      </FormatTool>
      <FormatTool disabled={off} onClick={() => (onStepSize ? onStepSize(-1) : onChange({ fontSize: Math.max(10, size - 2) }))} label="Testo più piccolo">
        A−
      </FormatTool>
      <span className="w-12 text-center text-sm">{size} px</span>
      <FormatTool disabled={off} onClick={() => (onStepSize ? onStepSize(1) : onChange({ fontSize: Math.min(72, size + 2) }))} label="Testo più grande">
        A+
      </FormatTool>
      {showAlign &&
        (['left', 'center', 'right'] as const).map((align) => (
          <FormatTool
            key={align}
            disabled={off}
            active={all((l) => (l.align ?? 'left') === align)}
            onClick={() => onChange({ align: align === 'left' ? undefined : align })}
            label={align === 'left' ? 'Allinea a sinistra' : align === 'center' ? 'Centra' : 'Allinea a destra'}
          >
            <AlignIcon align={align} />
          </FormatTool>
        ))}
      <Swatches
        colors={INK_COLORS}
        value={looks.length === 1 ? looks[0].textColor : undefined}
        onPick={(c) => !off && onChange({ textColor: c })}
        label="Colore del testo"
      />
      <ColorPicker label="Scegli un altro colore per il testo" onPick={(c) => !off && onChange({ textColor: c })} />
      <FormatTool disabled={off} onClick={() => onChange({ textColor: undefined })} label="Colore del testo normale">
        ✕
      </FormatTool>
    </div>
  );
}
