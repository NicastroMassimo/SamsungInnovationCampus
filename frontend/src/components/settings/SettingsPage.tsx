/**
 * IMPOSTAZIONI DI ACCESSIBILITÀ
 * Ogni scelta si applica subito (anteprima dal vivo) e viene salvata sul dispositivo.
 */
import type { CSSProperties, ReactNode } from 'react';
import { DEFAULT_SETTINGS, FONT_OPTIONS, FONT_SIZE_OPTIONS, THEME_OPTIONS, type AppSettings } from '../../domain/settings';
import { navigate } from '../../hooks/useHashRoute';
import { useSettings } from '../../hooks/useSettings';
import { SpacingSlider } from '../common/SpacingSlider';
import { Button, Card } from '../common/ui';

function OptionGroup<T extends string>({
  legend,
  value,
  options,
  onChange,
  name,
}: {
  legend: string;
  name: string;
  value: T;
  options: { value: T; label: string; style?: CSSProperties }[];
  onChange: (v: T) => void;
}) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 text-lg font-semibold">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => (
          <label
            key={o.value}
            style={o.style}
            className={`cursor-pointer rounded-lg border-2 px-4 py-2 ${value === o.value ? 'border-accent bg-accent-soft font-semibold' : 'border-line bg-surface'}`}
          >
            <input type="radio" name={name} className="sr-only" checked={value === o.value} onChange={() => onChange(o.value)} />
            {o.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function Toggle({ checked, onChange, children }: { checked: boolean; onChange: (v: boolean) => void; children: ReactNode }) {
  return (
    <label className="flex cursor-pointer items-start gap-3">
      <input type="checkbox" className="mt-1 h-5 w-5 accent-accent" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>{children}</span>
    </label>
  );
}

export function SettingsPage() {
  const { settings, updateSettings } = useSettings();
  const set =
    <K extends keyof AppSettings>(key: K) =>
    (value: AppSettings[K]) =>
      updateSettings({ [key]: value } as Partial<AppSettings>);

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6">
      <h1 className="text-3xl font-semibold">Impostazioni di lettura</h1>
      <p className="text-ink-soft">Non esiste un'impostazione giusta per tutti: prova e scegli quella con cui leggi meglio.</p>

      <Card className="flex flex-col gap-6">
        <OptionGroup
          legend="Carattere"
          name="font"
          value={settings.font}
          options={FONT_OPTIONS.map((f) => ({ value: f.value, label: f.label, style: { fontFamily: f.css } }))}
          onChange={set('font')}
        />
        <OptionGroup legend="Dimensione del testo" name="size" value={settings.fontSize} options={FONT_SIZE_OPTIONS} onChange={set('fontSize')} />
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-lg font-semibold">Spaziatura (lettere, parole e righe insieme)</legend>
          <div className="max-w-xl">
            <SpacingSlider id="settings-spacing" label="Trascina per allargare o stringere" />
          </div>
        </fieldset>
        <OptionGroup legend="Sfondo" name="theme" value={settings.theme} options={THEME_OPTIONS} onChange={set('theme')} />
      </Card>

      <Card>
        <p className="mb-2 text-sm font-semibold uppercase tracking-wide text-ink-soft">Anteprima</p>
        <p className="max-w-prose text-lg">
          <strong>Hegel</strong> muove gli <strong>attacchi più duri</strong> contro il romanticismo estetico, affermando una nuova categoria: il{' '}
          <strong>bello artistico</strong>.
        </p>
      </Card>

      <Card className="flex flex-col gap-6">
        <Toggle checked={settings.spellcheck} onChange={set('spellcheck')}>
          <strong>Controllo ortografico</strong> — mentre scrivi, le parole sbagliate vengono sottolineate (e sul tablet la tastiera le corregge).
        </Toggle>
        <Toggle checked={settings.reduceMotion} onChange={set('reduceMotion')}>
          <strong>Riduci le animazioni</strong> — meno movimento sullo schermo.
        </Toggle>
      </Card>

      <div className="flex flex-wrap gap-3">
        {/* Il ripristino riguarda la lettura: non rimanda alla presentazione iniziale. */}
        <Button onClick={() => updateSettings({ ...DEFAULT_SETTINGS, onboardingDone: settings.onboardingDone })}>Ripristina impostazioni iniziali</Button>
        <Button onClick={() => navigate({ page: 'onboarding' })}>Rivedi la presentazione iniziale</Button>
      </div>
    </div>
  );
}
