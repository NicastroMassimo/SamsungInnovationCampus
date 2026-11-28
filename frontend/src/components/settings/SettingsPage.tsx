/**
 * IMPOSTAZIONI DI LETTURA E VARIANTI INTERFACCIA (A · B · C)
 * ----------------------------------------------------------
 * Ogni scelta si applica subito (anteprima dal vivo) e viene salvata sul dispositivo.
 * Include il selettore delle 3 proposte UI + il tono della barra icone (chiara / scura).
 */
import type { CSSProperties, ReactNode } from 'react';
import {
  DEFAULT_SETTINGS,
  FONT_OPTIONS,
  FONT_SIZE_OPTIONS,
  THEME_OPTIONS,
  UI_VARIANT_LIST,
  UI_VARIANTS,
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
  const { settings, uiVariant, updateSettings, selectUiVariant } = useSettings();
  const railTone: RailTone = settings.railTone ?? UI_VARIANTS[uiVariant].railTone;

  const set =
    <K extends keyof AppSettings>(key: K) =>
    (value: AppSettings[K]) =>
      updateSettings({ [key]: value } as Partial<AppSettings>);

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6">
      <h1 className="text-3xl font-bold">Lettura e aspetto</h1>
      <p className="text-ink-soft">Non esiste un’impostazione giusta per tutti: prova e scegli quella con cui leggi meglio.</p>

      {/* Selettore delle 3 proposte UI (comodo anche per la prova su tablet) */}
      <Card className="flex flex-col gap-4">
        <div>
          <h2 className="text-xl font-semibold">Versione dell’interfaccia (A · B · C)</h2>
          <p className="text-sm text-ink-soft">
            Puoi provare le tre proposte e scegliere la tua preferita. Ogni proposta ha anche un link diretto (<code>?ui=a</code>, <code>?ui=b</code>, <code>?ui=c</code>).
          </p>
        </div>
        <div className="grid gap-3 md:grid-cols-3">
          {UI_VARIANT_LIST.map((v) => {
            const active = uiVariant === v.id;
            return (
              <button
                key={v.id}
                type="button"
                onClick={() => selectUiVariant(v.id)}
                aria-pressed={active}
                className={`flex flex-col gap-1.5 rounded-2xl border-2 p-4 text-left transition-colors ${
                  active ? 'border-accent bg-accent-soft' : 'border-line bg-paper hover:bg-surface-2'
                }`}
              >
                <span className="text-xs font-bold uppercase tracking-wider text-accent">{v.shortLabel}</span>
                <span className="text-lg font-bold">{v.name}</span>
                <span className="text-sm text-ink-soft">{v.description}</span>
              </button>
            );
          })}
        </div>

        <OptionGroup<RailTone>
          legend="Barra laterale icone"
          name="railTone"
          value={railTone}
          options={[
            { value: 'light', label: 'Chiara' },
            { value: 'dark', label: 'Scura' },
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
        <OptionGroup legend="Sfondo" name="theme" value={settings.theme} options={THEME_OPTIONS} onChange={set('theme')} />
      </Card>

      <Card>
        <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-ink-soft">Anteprima</p>
        <p className="max-w-prose text-lg">
          <strong>La fotosintesi</strong> trasforma la luce del Sole, acqua e anidride carbonica in <strong>glucosio</strong> e libera <strong>ossigeno</strong> nell’aria.
        </p>
      </Card>

      <Card className="flex flex-col gap-5">
        <Toggle checked={settings.spellcheck} onChange={set('spellcheck')}>
          <strong>Controllo ortografico</strong> — mentre scrivi, le parole sbagliate vengono sottolineate (e sul tablet la tastiera le corregge).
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
