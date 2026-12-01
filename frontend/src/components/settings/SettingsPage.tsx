/**
 * IMPOSTAZIONI DI LETTURA E VARIANTI INTERFACCIA (A · B · C)
 * ----------------------------------------------------------
 * Ogni scelta si applica subito (anteprima dal vivo) e viene salvata sul dispositivo.
 * Include il selettore delle 3 proposte UI + il tono della barra icone (chiara / scura).
 */
import type { CSSProperties, ReactNode } from 'react';
import {
  ACCENT_OPTIONS,
  DEFAULT_SETTINGS,
  FONT_OPTIONS,
  FONT_SIZE_OPTIONS,
  THEME_OPTIONS,
  UI_VARIANTS,
  type AccentChoice,
  type AppSettings,
  type RailTone,
} from '../../domain/settings';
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
            className={`cursor-pointer rounded-xl border-2 px-4 py-2 ${value === o.value ? 'border-accent bg-accent-soft font-semibold text-accent' : 'border-line bg-surface'}`}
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
  const { settings, uiVariant, updateSettings } = useSettings();
  const railTone: RailTone = settings.railTone ?? UI_VARIANTS[uiVariant].railTone;
  const accent: AccentChoice = settings.accent ?? 'default';

  const set =
    <K extends keyof AppSettings>(key: K) =>
    (value: AppSettings[K]) =>
      updateSettings({ [key]: value } as Partial<AppSettings>);

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6">
      <h1 className="text-3xl font-bold">Lettura e aspetto</h1>
      <p className="text-ink-soft">Non esiste un’impostazione giusta per tutti: scegli colori, carattere e spaziatura con cui studi meglio.</p>

      {/* Personalizzazione colori e aspetto */}
      <Card className="flex flex-col gap-5">
        <OptionGroup legend="Sfondo della pagina" name="theme" value={settings.theme} options={THEME_OPTIONS} onChange={set('theme')} />

        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-lg font-semibold">Colore principale</legend>
          <div className="flex flex-wrap gap-2">
            {ACCENT_OPTIONS.map((o) => (
              <label
                key={o.value}
                className={`inline-flex cursor-pointer items-center gap-2 rounded-xl border-2 px-3.5 py-2 ${
                  accent === o.value ? 'border-accent bg-accent-soft font-semibold text-accent' : 'border-line bg-surface'
                }`}
              >
                <input
                  type="radio"
                  name="accent"
                  className="sr-only"
                  checked={accent === o.value}
                  onChange={() => set('accent')(o.value)}
                />
                <span aria-hidden="true" className="h-4 w-4 rounded-full border border-black/15" style={{ background: o.swatch }} />
                {o.label}
              </label>
            ))}
          </div>
        </fieldset>

        <OptionGroup<RailTone>
          legend="Barra laterale icone"
          name="railTone"
          value={railTone}
          options={[
            { value: 'dark', label: 'Scura' },
            { value: 'light', label: 'Chiara' },
          ]}
          onChange={set('railTone')}
        />
      </Card>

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
      </Card>

      <Card>
        <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-ink-soft">Anteprima</p>
        <p className="max-w-prose text-lg">
          <strong>La fotosintesi</strong> trasforma la luce del Sole, acqua e anidride carbonica in <strong>glucosio</strong> e libera <strong>ossigeno</strong> nell’aria.
        </p>
      </Card>

      <Card className="flex flex-col gap-5">
        <Toggle checked={settings.spellcheck} onChange={set('spellcheck')}>
          <strong>Controllo ortografico</strong> — mentre scrivi (in chat, pagina e mappe), le parole sbagliate vengono sottolineate.
        </Toggle>
        <Toggle checked={settings.autoCorrect ?? true} onChange={set('autoCorrect')}>
          <strong>Correggi errori mentre scrivo</strong> — sistema in automatico piccoli errori di battitura a fine frase (in locale, senza costi AI).
        </Toggle>
        <Toggle checked={settings.reduceMotion} onChange={set('reduceMotion')}>
          <strong>Riduci le animazioni</strong> — meno movimento sullo schermo.
        </Toggle>
      </Card>

      <div className="flex flex-wrap gap-3">
        <Button onClick={() => updateSettings({ ...DEFAULT_SETTINGS, onboardingDone: settings.onboardingDone, tourDone: settings.tourDone })}>
          Ripristina impostazioni iniziali
        </Button>
        <Button onClick={() => navigate({ page: 'onboarding' })}>Rivedi il carosello iniziale</Button>
        <Button
          onClick={() => {
            updateSettings({ tourDone: false });
            navigate({ page: 'chat' });
          }}
        >
          Rivedi la guida rapida
        </Button>
      </div>
    </div>
  );
}
