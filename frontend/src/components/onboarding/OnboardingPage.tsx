/**
 * PRESENTAZIONE INIZIALE (onboarding)
 * -----------------------------------
 * Dal progetto grafico in docs/Progetto_UI_DSA.pdf. Quattro schermate:
 *  0. Benvenuto;
 *  1. Comfort di lettura: sfondo, carattere e spaziatura, con un testo di prova che cambia subito;
 *  2. Il tuo modo di imparare: tutti i 17 tipi di schema, ciascuno con il suo esempio disegnato
 *     dagli editor veri; la scelta diventa il tipo del profilo di stile attivo;
 *  3. Insegna all'app il tuo stile: una o più coppie "testo di partenza + schema" (come in
 *     "Il mio stile"), oppure "Salta per ora".
 * Ogni scelta si salva subito; tutto si può cambiare dopo in "Lettura" e "Il mio stile".
 * Alla fine `settings.onboardingDone` diventa true e si va alla chat (pagina principale).
 */
import { useEffect, useRef, useState, type DragEvent, type ReactNode, type RefObject } from 'react';
import { isBackendConfigured, learnFromFiles } from '../../api/backend-client';
import { catalogByFamily, type SchemaTypeInfo } from '../../domain/catalog';
import { FONT_OPTIONS, SPACING_OPTIONS, THEME_OPTIONS, type FontChoice } from '../../domain/settings';
import { mergeExamples } from '../../domain/style-dna';
import { TYPE_EXAMPLES } from '../../data/demo/type-examples';
import { navigate } from '../../hooks/useHashRoute';
import { useSettings } from '../../hooks/useSettings';
import { styleProfileRepository } from '../../repositories/style-repository';
import { SchemaView } from '../editors/SchemaView';
import { LazyPreview } from '../library/TypeGallery';
import { Button } from '../common/ui';

const APP_NAME = 'Schemi DSA';
const STEP_TITLES = ['Comfort di lettura', 'Il tuo modo di imparare', 'Il tuo modo di imparare'];

export function OnboardingPage() {
  const { updateSettings } = useSettings();
  const [step, setStep] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);

  // A ogni schermata il lettore di schermo (e la tastiera) ripartono dal titolo.
  useEffect(() => {
    heading.current?.focus();
    window.scrollTo({ top: 0 });
  }, [step]);

  const finish = () => {
    updateSettings({ onboardingDone: true });
    navigate({ page: 'chat' });
  };

  if (step === 0) return <Welcome onStart={() => setStep(1)} />;
  return (
    <div className="min-h-screen bg-paper text-ink">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-8 md:px-8">
        <Progress step={step} />
        {step === 1 && <ReadingStep heading={heading} onNext={() => setStep(2)} />}
        {step === 2 && <TypeStep heading={heading} onBack={() => setStep(1)} onNext={() => setStep(3)} />}
        {step === 3 && <ExamplesStep heading={heading} onBack={() => setStep(2)} onFinish={finish} />}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Parti comuni
// ---------------------------------------------------------------------------

function Welcome({ onStart }: { onStart: () => void }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-10 bg-paper px-4 text-center text-ink">
      <h1 className="text-5xl font-bold tracking-tight md:text-6xl">{APP_NAME}</h1>
      <p className="w-full max-w-2xl rounded-2xl bg-surface-2/60 px-6 py-10 text-xl text-ink-soft">I tuoi appunti, organizzati a modo tuo</p>
      <Button variant="primary" className="min-w-52 px-10 py-3 text-lg" onClick={onStart}>
        Inizia ora
      </Button>
    </div>
  );
}

function Progress({ step }: { step: number }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3 text-sm font-semibold uppercase tracking-wide text-accent">
      <span>Il tuo spazio di studio</span>
      <div className="flex flex-col items-end gap-2">
        <span>
          0{step} / 03 · {STEP_TITLES[step - 1]}
        </span>
        <div className="flex gap-2" role="progressbar" aria-label="Avanzamento della presentazione" aria-valuemin={1} aria-valuemax={3} aria-valuenow={step}>
          {[1, 2, 3].map((n) => (
            <span key={n} className={`h-1 w-14 rounded-full ${n <= step ? 'bg-accent' : 'bg-line'}`} />
          ))}
        </div>
      </div>
    </div>
  );
}

function StepHeader({ heading, title, subtitle }: { heading: RefObject<HTMLHeadingElement>; title: string; subtitle: string }) {
  return (
    <header className="flex flex-col gap-3">
      <h1 ref={heading} tabIndex={-1} className="text-4xl font-bold tracking-tight outline-none md:text-5xl">
        {title}
      </h1>
      <p className="text-lg text-ink-soft">{subtitle}</p>
    </header>
  );
}

function Footer({ note, children }: { note: string; children: ReactNode }) {
  return (
    <footer className="flex flex-wrap items-center justify-between gap-4 pt-2">
      <p className="text-ink-soft">{note}</p>
      <div className="ml-auto flex flex-wrap justify-end gap-3">{children}</div>
    </footer>
  );
}

function Panel({ number, title, subtitle, children }: { number: string; title: string; subtitle: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-4 rounded-2xl border border-line bg-surface p-5">
      <div>
        <p className="text-sm font-semibold text-accent">{number}</p>
        <h2 className="text-2xl font-semibold">{title}</h2>
        <p className="text-ink-soft">{subtitle}</p>
      </div>
      {children}
    </section>
  );
}

// ---------------------------------------------------------------------------
// 1. Comfort di lettura
// ---------------------------------------------------------------------------

/** Come descriviamo i caratteri dell'app a chi non ne conosce i nomi. */
const FONT_HINTS: Record<FontChoice, string> = {
  lexend: 'Scorrevole',
  atkinson: 'Alta leggibilità',
  opendyslexic: 'Pensato per la dislessia',
  system: 'Lineare classico',
};
const SPACING_NAMES = ['Compatto', 'Bilanciata', 'Ampia'];

function ReadingStep({ heading, onNext }: { heading: RefObject<HTMLHeadingElement>; onNext: () => void }) {
  const { settings, updateSettings } = useSettings();
  const spacingIndex = Math.max(0, SPACING_OPTIONS.findIndex((o) => o.value === settings.spacing));
  const spacing = SPACING_OPTIONS[spacingIndex];
  const letterPercent = (parseFloat(spacing.letter) * 100).toLocaleString('it-IT');

  return (
    <>
      <StepHeader heading={heading} title="Partiamo da ciò che vedi." subtitle="Scegli le impostazioni più comode per te. Non c’è una scelta giusta per tutti." />

      <section aria-label="Il tuo testo di prova" className="flex flex-col gap-3 rounded-2xl border-2 border-ink/70 bg-paper p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-semibold uppercase tracking-wide">Il tuo testo di prova</p>
          <span className="rounded-full bg-accent-soft px-3 py-1 text-sm font-semibold">Anteprima di lettura</span>
        </div>
        <p className="max-w-4xl text-2xl">
          Ogni foglia è un piccolo laboratorio. Con la luce del sole, le piante trasformano acqua e anidride carbonica in energia e liberano ossigeno nell’aria.
        </p>
        <p className="text-sm text-ink-soft">Osserva il testo mentre regoli sfondo, carattere e spaziatura.</p>
      </section>

      <div className="grid gap-4 lg:grid-cols-3">
        <Panel number="01" title="Sfondo e contrasto" subtitle="Trova il contrasto che riposa gli occhi.">
          <fieldset>
            <legend className="sr-only">Sfondo</legend>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-2">
              {THEME_OPTIONS.map((t) => {
                const active = settings.theme === t.value;
                return (
                  <label
                    key={t.value}
                    className={`flex cursor-pointer flex-col items-center gap-1 rounded-xl border-2 p-2 text-center ${active ? 'border-accent bg-accent-soft' : 'border-transparent'}`}
                  >
                    <input type="radio" name="theme" className="sr-only" checked={active} onChange={() => updateSettings({ theme: t.value })} />
                    <span aria-hidden="true" className="flex h-12 w-full items-center justify-center rounded-lg border border-line text-2xl" style={{ background: t.paper, color: t.ink }}>
                      Aa
                    </span>
                    <span className="text-sm font-semibold">{t.label}</span>
                    <span className="text-xs text-ink-soft">{t.paper}</span>
                  </label>
                );
              })}
            </div>
          </fieldset>
          <p className="mt-auto text-sm text-ink-soft">Il colore scelto diventa il tuo sfondo.</p>
        </Panel>

        <Panel number="02" title="Carattere" subtitle="Scegli la forma delle tue parole.">
          <fieldset className="flex flex-col gap-2">
            <legend className="sr-only">Carattere</legend>
            {FONT_OPTIONS.map((f) => {
              const active = settings.font === f.value;
              return (
                <label
                  key={f.value}
                  className={`flex cursor-pointer items-center gap-3 rounded-xl border-2 px-3 py-2 ${active ? 'border-accent bg-accent-soft' : 'border-transparent'}`}
                >
                  <input type="radio" name="font" className="h-5 w-5 accent-accent" checked={active} onChange={() => updateSettings({ font: f.value })} />
                  <span className="flex flex-col">
                    <span className="text-lg" style={{ fontFamily: f.css }}>
                      {FONT_HINTS[f.value]}
                    </span>
                    <span className="text-sm text-ink-soft">{f.label}</span>
                  </span>
                </label>
              );
            })}
          </fieldset>
        </Panel>

        <Panel number="03" title="Spaziatura e interlinea" subtitle="Lascia alle parole lo spazio che serve.">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="spacing" className="font-semibold">
              Ritmo di lettura
            </label>
            <span className="rounded-lg bg-accent-soft px-3 py-1 font-semibold">{SPACING_NAMES[spacingIndex]}</span>
          </div>
          <input
            id="spacing"
            type="range"
            min={0}
            max={SPACING_OPTIONS.length - 1}
            step={1}
            value={spacingIndex}
            aria-valuetext={SPACING_NAMES[spacingIndex]}
            onChange={(e) => updateSettings({ spacing: SPACING_OPTIONS[Number(e.target.value)].value })}
            className="w-full accent-accent"
          />
          <div className="flex justify-between text-sm text-ink-soft" aria-hidden="true">
            {SPACING_NAMES.map((n, i) => (
              <span key={n} className={i === spacingIndex ? 'font-semibold text-accent' : ''}>
                {n}
              </span>
            ))}
          </div>
          <p className="mt-auto text-sm text-ink-soft">
            Interlinea {spacing.line.toLocaleString('it-IT')}× · Lettere +{letterPercent}%
          </p>
        </Panel>
      </div>

      <Footer note="Potrai cambiare queste preferenze in qualsiasi momento, nella pagina «Lettura».">
        <Button variant="primary" className="min-w-40 px-8 py-3 text-lg" onClick={onNext}>
          Continua
        </Button>
      </Footer>
    </>
  );
}

// ---------------------------------------------------------------------------
// 2. Il tuo modo di imparare: i 17 tipi
// ---------------------------------------------------------------------------

function TypeStep({ heading, onBack, onNext }: { heading: RefObject<HTMLHeadingElement>; onBack: () => void; onNext: () => void }) {
  const [chosen, setChosen] = useState<string | null>(null);
  useEffect(() => {
    void styleProfileRepository.getActive().then((p) => setChosen(p.schemaType));
  }, []);

  /** La scelta diventa subito il tipo dello stile attivo (lo stesso menu di "Il mio stile"). */
  const choose = async (id: string) => {
    setChosen(id);
    const profile = await styleProfileRepository.getActive();
    await styleProfileRepository.save({ ...profile, schemaType: id });
  };

  return (
    <>
      <StepHeader
        heading={heading}
        title="Quale schermata ti aiuta di più a ricordare?"
        subtitle="Ecco tutti i modi in cui l’app può fare i tuoi schemi, ognuno con un esempio. Guardali e scegli quello più vicino al tuo."
      />
      <fieldset className="flex flex-col gap-6">
        <legend className="sr-only">Tipo di schema</legend>
        {catalogByFamily().map(([family, types]) => (
          <div key={family} className="flex flex-col gap-3">
            <h2 className="text-xl font-semibold">{family}</h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {types.map((t) => (
                <TypeChoice key={t.id} type={t} selected={chosen === t.id} onChoose={() => void choose(t.id)} />
              ))}
            </div>
          </div>
        ))}
      </fieldset>
      <Footer note="Non è una scelta definitiva: potrai cambiare visualizzazione quando vuoi.">
        <Button className="min-w-32 px-8 py-3 text-lg" onClick={onBack}>
          Indietro
        </Button>
        <Button variant="primary" className="min-w-40 px-8 py-3 text-lg" onClick={onNext} disabled={!chosen}>
          Continua
        </Button>
      </Footer>
    </>
  );
}

function TypeChoice({ type, selected, onChoose }: { type: SchemaTypeInfo; selected: boolean; onChoose: () => void }) {
  const example = TYPE_EXAMPLES[type.id];
  return (
    <label className={`flex cursor-pointer flex-col gap-3 rounded-2xl border-2 bg-surface p-4 ${selected ? 'border-accent' : 'border-line'}`}>
      <div>
        <h3 className="text-xl font-semibold">
          <span aria-hidden="true">{type.icon}</span> {type.name}
        </h3>
        <p className="text-sm text-ink-soft">{type.description}</p>
      </div>
      <div className="rounded-xl bg-paper p-2">
        <LazyPreview label={`Esempio di ${type.name}: ${example.title}`}>
          {type.editor === 'table' ? (
            // Le tabelle hanno colonne larghe: si disegnano più grandi e si rimpiccioliscono
            <div style={{ width: '160%', transform: 'scale(0.625)', transformOrigin: 'top left' }}>
              <SchemaView schema={example} readOnly />
            </div>
          ) : (
            <SchemaView schema={example} readOnly canvasHeight={220} />
          )}
        </LazyPreview>
      </div>
      <span className={`mt-auto flex items-center gap-3 rounded-xl px-3 py-2 font-semibold ${selected ? 'bg-accent-soft' : 'bg-surface-2'}`}>
        <input type="radio" name="schema-type" className="h-5 w-5 accent-accent" checked={selected} onChange={onChoose} />
        {selected ? 'Selezionata' : 'Scegli questa visualizzazione'}
      </span>
    </label>
  );
}

// ---------------------------------------------------------------------------
// 3. Insegna all'app il tuo stile
// ---------------------------------------------------------------------------

interface Pair {
  id: number;
  source: File | null;
  schema: File[];
  status: 'waiting' | 'reading' | 'done' | 'error';
  found?: number;
  error?: string;
}

const emptyPair = (id: number): Pair => ({ id, source: null, schema: [], status: 'waiting' });

function ExamplesStep({ heading, onBack, onFinish }: { heading: RefObject<HTMLHeadingElement>; onBack: () => void; onFinish: () => void }) {
  const [pairs, setPairs] = useState<Pair[]>([emptyPair(1)]);
  // Le coppie si leggono una alla volta: ognuna aggiunge esempi allo stesso profilo.
  const queue = useRef<Promise<void>>(Promise.resolve());
  const backend = isBackendConfigured();

  const patch = (id: number, change: Partial<Pair>) => setPairs((all) => all.map((p) => (p.id === id ? { ...p, ...change } : p)));

  /** Il backend legge la coppia e restituisce gli esempi; li conserva il profilo, qui nel browser. */
  const read = (pair: Pair) => {
    if (!pair.source || pair.schema.length === 0) return;
    const { id, source, schema } = pair;
    patch(id, { status: 'reading', error: undefined });
    queue.current = queue.current.then(async () => {
      try {
        const summary = await learnFromFiles(source, schema);
        const profile = await styleProfileRepository.getActive();
        await styleProfileRepository.save({ ...profile, uploadedExamples: mergeExamples(profile.uploadedExamples ?? [], summary.examples) });
        patch(id, { status: 'done', found: summary.esempi });
      } catch (err) {
        patch(id, { status: 'error', error: (err as Error).message });
      }
    });
  };

  /** Appena una coppia ha entrambi i file, parte la lettura. */
  const setFiles = (pair: Pair, change: { source?: File; schema?: File[] }) => {
    const next = { ...pair, ...change, status: 'waiting' as const };
    patch(pair.id, next);
    read(next);
  };

  const reading = pairs.some((p) => p.status === 'reading');
  const anyDone = pairs.some((p) => p.status === 'done');

  return (
    <>
      <StepHeader
        heading={heading}
        title="Insegna all’app il tuo stile"
        subtitle="Carica esempi reali: abbina una fonte di partenza allo schema che hai creato. L’app imparerà a organizzare le idee come fai tu."
      />
      {!backend && (
        <p className="rounded-lg border border-line bg-target px-4 py-3">
          <strong>Il server dell’app non è collegato:</strong> per leggere i tuoi schemi serve l’AI. Puoi saltare questo passo e caricarli più tardi in «Il mio stile».
        </p>
      )}
      <div className="flex flex-col gap-4">
        {pairs.map((pair, i) => (
          <PairCard key={pair.id} number={i + 1} pair={pair} disabled={!backend} onFiles={(change) => setFiles(pair, change)} onRetry={() => read(pair)} />
        ))}
        <button
          type="button"
          onClick={() => setPairs((all) => [...all, emptyPair(Math.max(...all.map((p) => p.id)) + 1)])}
          disabled={!backend}
          className="rounded-xl border-2 border-dashed border-line px-4 py-3 font-semibold text-ink-soft hover:bg-surface-2 disabled:opacity-40"
        >
          + Aggiungi un’altra coppia fonte e schema
        </button>
      </div>
      {reading && <p className="text-ink-soft">Sto leggendo i tuoi schemi… Se sono fatti di immagini, l’AI può metterci qualche minuto.</p>}
      <Footer note="Puoi aggiungere altri schemi quando vuoi, nella pagina «Il mio stile».">
        <Button className="min-w-32 px-8 py-3 text-lg" onClick={onBack} disabled={reading}>
          Indietro
        </Button>
        <Button className="min-w-32 px-8 py-3 text-lg" onClick={onFinish} disabled={reading}>
          Salta per ora
        </Button>
        <Button variant="primary" className="min-w-40 px-8 py-3 text-lg" onClick={onFinish} disabled={reading || !anyDone}>
          Inizia a studiare
        </Button>
      </Footer>
    </>
  );
}

function PairCard({
  number,
  pair,
  disabled,
  onFiles,
  onRetry,
}: {
  number: number;
  pair: Pair;
  disabled: boolean;
  onFiles: (change: { source?: File; schema?: File[] }) => void;
  onRetry: () => void;
}) {
  const locked = disabled || pair.status === 'reading' || pair.status === 'done';
  const loaded = (pair.source ? 1 : 0) + pair.schema.length;
  return (
    <section aria-label={`Coppia ${number}`} className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-2xl font-semibold">Coppia #{number}</h2>
        <span className="text-sm text-accent">{loaded === 1 ? '1 file caricato' : `${loaded} file caricati`}</span>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <DropZone label="1. Fonte di partenza" accept="application/pdf" files={pair.source ? [pair.source] : []} disabled={locked} onFiles={(f) => onFiles({ source: f[0] })} />
        <DropZone label="2. Schema associato" accept="application/pdf,image/*" multiple files={pair.schema} disabled={locked} onFiles={(f) => onFiles({ schema: f })} />
      </div>
      {pair.status === 'reading' && <p className="text-ink-soft">Sto leggendo questa coppia…</p>}
      {pair.status === 'done' && (
        <p className="font-semibold text-accent">✓ Letto: {pair.found} pezzi di schema collegati al testo, aggiunti al tuo stile.</p>
      )}
      {pair.status === 'error' && (
        <div className="flex flex-wrap items-center gap-3 rounded-lg border border-danger px-3 py-2 text-danger">
          <span className="flex-1">{pair.error}</span>
          <Button onClick={onRetry}>Riprova</Button>
        </div>
      )}
    </section>
  );
}

const formatSize = (bytes: number) =>
  bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toLocaleString('it-IT', { maximumFractionDigits: 1 })} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
const fileKind = (f: File) => (f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf') ? 'PDF' : 'Immagine');

/** Casella per scegliere un file con il clic o trascinandolo dentro. */
function DropZone({
  label,
  accept,
  multiple = false,
  files,
  disabled,
  onFiles,
}: {
  label: string;
  accept: string;
  multiple?: boolean;
  files: File[];
  disabled: boolean;
  onFiles: (files: File[]) => void;
}) {
  const [over, setOver] = useState(false);
  const drop = (e: DragEvent) => {
    e.preventDefault();
    setOver(false);
    if (disabled) return;
    const dropped = [...e.dataTransfer.files];
    if (dropped.length) onFiles(multiple ? dropped : dropped.slice(0, 1));
  };
  return (
    <div className="flex flex-col gap-1">
      <span className="text-ink-soft">{label}</span>
      <label
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled) setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={drop}
        className={`flex min-h-32 flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed px-4 py-6 text-center ${
          files.length ? 'border-accent bg-accent-soft' : over ? 'border-accent bg-surface-2' : 'border-line bg-paper'
        } ${disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'}`}
      >
        <input
          type="file"
          accept={accept}
          multiple={multiple}
          disabled={disabled}
          className="sr-only"
          onChange={(e) => {
            const chosen = [...(e.target.files ?? [])];
            e.target.value = '';
            if (chosen.length) onFiles(chosen);
          }}
        />
        {files.length === 0 ? (
          <>
            <span className="font-semibold text-accent">↑ Carica un file</span>
            <span className="text-sm text-ink-soft">oppure trascinalo qui</span>
          </>
        ) : (
          files.map((f) => (
            <span key={f.name} className="flex flex-col">
              <span className="font-semibold">{f.name}</span>
              <span className="text-sm text-ink-soft">
                {fileKind(f)} · {formatSize(f.size)}
              </span>
            </span>
          ))
        )}
      </label>
    </div>
  );
}
