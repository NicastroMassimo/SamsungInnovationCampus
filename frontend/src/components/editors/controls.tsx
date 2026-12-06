/**
 * COMANDI CONDIVISI DAGLI EDITOR (pagina, tela, tabella)
 * -----------------------------------------------------
 * Colori pronti, selettore di colore libero, carattere e la barra "Testo" con
 * carattere, grassetto, corsivo, sottolineato, dimensione, allineamento e colore.
 * Così ogni tipo di schema ha gli stessi comandi di base per modificare il testo.
 *
 * I comandi sono COMPATTI: colori, dimensione e allineamento stanno in una tendina
 * (`Dropdown`) invece di essere tutti in fila. Le tendine non rubano il cursore alla
 * casella in cui si scrive, così il formato vale anche per le lettere selezionate.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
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

/** Icona di allineamento verticale del testo dentro un riquadro (in alto, al centro, in basso). */
export function ValignIcon({ valign }: { valign: 'top' | 'middle' | 'bottom' }) {
  const y1 = valign === 'top' ? 2 : valign === 'middle' ? 5 : 8;
  return (
    <svg width="18" height="14" viewBox="0 0 20 14" aria-hidden="true" fill="currentColor">
      <rect x="2" y={y1} width="16" height="2" rx="1" />
      <rect x="5" y={y1 + 3.5} width="10" height="2" rx="1" opacity="0.65" />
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

/**
 * Tendina: un pulsante che apre un pannello sotto (o sopra, con `up`). Resta aperta mentre
 * si usa (si possono provare più colori) e si chiude con Esc, con un clic fuori o con `close`.
 * `children` può essere una funzione che riceve `close`, per le scelte che chiudono la tendina.
 */
export function Dropdown({
  label,
  trigger,
  children,
  up = false,
  align = 'left',
  disabled = false,
  active = false,
}: {
  label: string;
  trigger: ReactNode;
  children: ReactNode | ((close: () => void) => ReactNode);
  up?: boolean;
  align?: 'left' | 'right';
  disabled?: boolean;
  active?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);
  const close = () => setOpen(false);
  return (
    <div ref={box} className="relative">
      <button
        type="button"
        title={label}
        aria-label={label}
        aria-haspopup="true"
        aria-expanded={open}
        disabled={disabled}
        // mousedown: il pulsante non ruba il cursore alla casella in cui si scrive
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => setOpen((v) => !v)}
        className={`flex min-h-9 items-center gap-1 rounded-lg border px-2 text-sm font-semibold disabled:opacity-40 ${active || open ? 'border-accent bg-accent-soft' : 'border-line bg-surface hover:bg-surface-2'}`}
      >
        {trigger}
        <span aria-hidden="true" className="text-xs text-ink-soft">
          ▾
        </span>
      </button>
      {open && (
        <div
          role="group"
          aria-label={label}
          className={`absolute z-50 min-w-max rounded-xl border border-line bg-surface p-2 text-ink shadow-lg ${up ? 'bottom-full mb-1' : 'top-full mt-1'} ${align === 'right' ? 'right-0' : 'left-0'}`}
        >
          {typeof children === 'function' ? children(close) : children}
        </div>
      )}
    </div>
  );
}

/** Voce di una tendina (pulsante a tutta larghezza). */
export function MenuItem({ children, onClick, active, danger, disabled }: { children: ReactNode; onClick: () => void; active?: boolean; danger?: boolean; disabled?: boolean }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={`flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm disabled:opacity-40 ${active ? 'bg-accent-soft font-semibold' : 'hover:bg-surface-2'} ${danger ? 'text-danger' : ''}`}
    >
      {children}
    </button>
  );
}

/**
 * Colore in una tendina: sul pulsante si vede il colore attuale; dentro ci sono i colori
 * pronti, il colore libero (🎨) e "normale" per toglierlo.
 */
export function ColorMenu({
  label,
  icon,
  colors,
  value,
  onPick,
  up,
  disabled,
}: {
  label: string;
  /** Cosa si vede sul pulsante (es. "A" per il testo, un quadratino per il riquadro). */
  icon: ReactNode;
  colors: string[];
  value?: string;
  /** `undefined` = torna al colore normale. */
  onPick: (color: string | undefined) => void;
  up?: boolean;
  disabled?: boolean;
}) {
  return (
    <Dropdown
      label={label}
      up={up}
      disabled={disabled}
      trigger={
        <span className="flex flex-col items-center leading-none">
          {icon}
          <span aria-hidden="true" className="mt-0.5 h-1 w-5 rounded-full border border-line" style={{ background: value ?? 'transparent' }} />
        </span>
      }
    >
      {(close) => (
        <div className="flex flex-col gap-2">
          <div className="grid grid-cols-6 gap-1">
            {colors.map((c) => (
              <button
                key={c}
                type="button"
                aria-label={`${label}: ${c}`}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  onPick(c);
                  close();
                }}
                style={{ background: c }}
                className={`h-8 w-8 rounded-full border-2 ${value === c ? 'border-ink' : 'border-line'}`}
              />
            ))}
          </div>
          <div className="flex items-center gap-2">
            <ColorPicker
              label={`${label}: scegli un altro colore`}
              onPick={(c) => {
                onPick(c);
                close();
              }}
            />
            <span className="text-sm text-ink-soft">Altro colore</span>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                onPick(undefined);
                close();
              }}
              className="ml-auto rounded-lg px-2 py-1 text-sm hover:bg-surface-2"
            >
              ✕ Normale
            </button>
          </div>
        </div>
      )}
    </Dropdown>
  );
}

/** Dimensioni proposte nella tendina (px); con A− / A+ si va di 2 px alla volta. */
const SIZES = [12, 14, 16, 18, 20, 24, 28, 32, 40, 48];

/** Dimensione del testo in una tendina: "16 ▾", dentro A− / A+ e le misure pronte. */
export function SizeMenu({ size, onStep, onSet, up, disabled }: { size: number; onStep: (delta: 1 | -1) => void; onSet: (px: number) => void; up?: boolean; disabled?: boolean }) {
  return (
    <Dropdown label={`Dimensione del testo: ${size} px`} trigger={<span className="w-6 text-center">{size}</span>} up={up} disabled={disabled}>
      {(close) => (
        <div className="flex w-36 flex-col gap-1">
          <div className="flex items-center justify-between gap-1">
            <FormatTool onClick={() => onStep(-1)} label="Testo più piccolo">
              A−
            </FormatTool>
            <span className="text-sm" aria-live="polite">
              {size} px
            </span>
            <FormatTool onClick={() => onStep(1)} label="Testo più grande">
              A+
            </FormatTool>
          </div>
          <div className="grid grid-cols-2 gap-1">
            {SIZES.map((px) => (
              <MenuItem
                key={px}
                active={px === size}
                onClick={() => {
                  onSet(px);
                  close();
                }}
              >
                {px} px
              </MenuItem>
            ))}
          </div>
        </div>
      )}
    </Dropdown>
  );
}

/** Allineamento in una tendina: orizzontale e, sulla tela, anche verticale dentro il riquadro. */
export function AlignMenu({
  value,
  onPick,
  valign,
  onPickValign,
  up,
  disabled,
}: {
  value?: 'left' | 'center' | 'right';
  onPick: (align: 'left' | 'center' | 'right') => void;
  valign?: 'top' | 'middle' | 'bottom';
  onPickValign?: (valign: 'top' | 'middle' | 'bottom') => void;
  up?: boolean;
  disabled?: boolean;
}) {
  const current = value ?? 'left';
  const currentV = valign ?? 'middle';
  return (
    <Dropdown label="Allineamento" trigger={<AlignIcon align={current} />} up={up} disabled={disabled}>
      {(close) => (
        <div className="flex flex-col gap-2">
          <div className="flex flex-col gap-1">
            {onPickValign && <span className="px-1 text-[11px] font-semibold uppercase tracking-wide text-ink-soft">Orizzontale</span>}
            <div className="flex gap-1">
              {(['left', 'center', 'right'] as const).map((align) => (
                <FormatTool
                  key={align}
                  active={current === align}
                  onClick={() => {
                    onPick(align);
                    close();
                  }}
                  label={align === 'left' ? 'Allinea a sinistra' : align === 'center' ? 'Centra' : 'Allinea a destra'}
                >
                  <AlignIcon align={align} />
                </FormatTool>
              ))}
            </div>
          </div>
          {onPickValign && (
            <div className="flex flex-col gap-1 border-t border-line pt-1.5">
              <span className="px-1 text-[11px] font-semibold uppercase tracking-wide text-ink-soft">Verticale</span>
              <div className="flex gap-1">
                {(
                  [
                    ['top', 'In alto'],
                    ['middle', 'Al centro'],
                    ['bottom', 'In basso'],
                  ] as const
                ).map(([v, lbl]) => (
                  <FormatTool
                    key={v}
                    active={currentV === v}
                    onClick={() => {
                      onPickValign(v);
                      close();
                    }}
                    label={`Allineamento verticale: ${lbl}`}
                  >
                    <ValignIcon valign={v} />
                  </FormatTool>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </Dropdown>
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
      className="min-h-9 max-w-36 rounded-lg border border-line bg-surface px-2 text-sm font-semibold"
    >
      <option value="">Normale</option>
      {SCHEMA_FONTS.map((f) => (
        <option key={f.id} value={f.id} style={{ fontFamily: f.css }}>
          {f.label}
        </option>
      ))}
    </select>
  );
}

export function FormatTool({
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
      className={`min-h-9 min-w-9 rounded-lg border px-2 text-sm font-semibold disabled:opacity-40 ${active ? 'border-accent bg-accent text-accent-ink' : 'border-line bg-surface hover:bg-surface-2'}`}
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
  const sameAlign = looks.length && looks.every((l) => l.align === looks[0].align) ? looks[0].align : undefined;
  const sameInk = looks.length && looks.every((l) => l.textColor === looks[0].textColor) ? looks[0].textColor : undefined;
  const off = disabled || looks.length === 0;
  return (
    <div className="flex flex-wrap items-center gap-1" aria-label="Formato del testo">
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
      <SizeMenu
        size={size}
        disabled={off}
        onStep={(delta) => (onStepSize ? onStepSize(delta) : onChange({ fontSize: Math.max(10, Math.min(72, size + 2 * delta)) }))}
        onSet={(px) => onChange({ fontSize: px })}
      />
      {showAlign && <AlignMenu value={sameAlign} disabled={off} onPick={(align) => onChange({ align: align === 'left' ? undefined : align })} />}
      <ColorMenu label="Colore del testo" icon={<span className="font-bold">A</span>} colors={INK_COLORS} value={sameInk} disabled={off} onPick={(c) => onChange({ textColor: c })} />
    </div>
  );
}
