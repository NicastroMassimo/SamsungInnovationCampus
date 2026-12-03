/**
 * PRESENTAZIONE INIZIALE SEMPLIFICATA (2 PASSI)
 * ---------------------------------------------
 * 0. Benvenuto con carosello ampio per PC e tablet (senza step 02/03, font e colori già calibrati
 *    e personalizzabili in qualsiasi momento in «Lettura»).
 * 1. Insegna all'app il tuo stile: spiega chiaramente PERCHÉ caricare 3–5 schemi reali è il cuore
 *    di marIA, con possibilità di caricare subito le coppie oppure "Salta per ora".
 */
import { useEffect, useRef, useState, type RefObject } from 'react';
import { isBackendConfigured } from '../../api/backend-client';
import { APP_NAME } from '../../domain/app-info';
import { navigate } from '../../hooks/useHashRoute';
import { useSettings } from '../../hooks/useSettings';
import { useStyleAnalysis } from '../../hooks/useStyleAnalysis';
import { styleProfileRepository } from '../../repositories/style-repository';
import { createPair, readPair, setPairPart } from '../../services/example-pairs';
import { DropZone } from '../common/DropZone';
import { IconSpark } from '../common/Icons';
import { MariaLogo, MariaMascot, useMascotMode } from '../common/MariaMascot';
import { Button } from '../common/ui';
import { WelcomeCarousel } from './WelcomeCarousel';
import { plural } from '../../services/plural';

export function OnboardingPage() {
  const { updateSettings } = useSettings();
  const { startAnalysis } = useStyleAnalysis();
  const [step, setStep] = useState<0 | 1>(0);
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    heading.current?.focus();
    window.scrollTo({ top: 0 });
  }, [step]);

  const finish = () => {
    updateSettings({ onboardingDone: true });
    navigate({ page: 'chat' });
  };

  // Dopo aver caricato le coppie l'onboarding non deve fermarsi a metà: avvia subito l'analisi
  // e porta lo studente in «I miei stili», dove vede la descrizione e sceglie il tipo di schema.
  // Senza questo passo arrivava in chat con l'avviso «manca l'analisi» e un tipo predefinito non suo.
  const analyzeAndFinish = async () => {
    const profile = await styleProfileRepository.getActive();
    void startAnalysis(profile);
    updateSettings({ onboardingDone: true });
    navigate({ page: 'style' });
  };

  if (step === 0) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-between gap-6 bg-paper px-4 py-6 text-ink sm:px-8 md:py-8">
        <header className="flex w-full max-w-6xl flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <MariaLogo variant="icona" size={48} />
            <h1 className="font-brand text-3xl font-bold tracking-tight text-accent md:text-4xl">{APP_NAME}</h1>
          </div>
          <p className="rounded-full border border-line bg-surface px-4 py-1.5 text-sm text-ink-soft">
            Font e colori già calibrati · Modificabili dopo in «Lettura»
          </p>
        </header>

        <WelcomeCarousel />

        <div className="flex flex-wrap items-center justify-center gap-3 pb-2">
          <Button variant="primary" className="min-w-56 px-8 py-3 text-lg" onClick={() => setStep(1)}>
            <IconSpark size={18} /> Insegna il mio stile ora
          </Button>
          <Button variant="secondary" className="px-6 py-3 text-base" onClick={finish}>
            Salta ed entra nell’app
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-paper text-ink">
      <div className="mx-auto flex max-w-5xl flex-col gap-6 px-4 py-8 md:px-8">
        <ExamplesStep heading={heading} onBack={() => setStep(0)} onSkip={finish} onAnalyze={() => void analyzeAndFinish()} />
      </div>
    </div>
  );
}

interface Pair {
  id: number;
  pairId?: string;
  source: File | null;
  schema: File[];
  status: 'waiting' | 'reading' | 'done' | 'error';
  found?: number;
  error?: string;
}

const emptyPair = (id: number): Pair => ({ id, source: null, schema: [], status: 'waiting' });

function ExamplesStep({
  heading,
  onBack,
  onSkip,
  onAnalyze,
}: {
  heading: RefObject<HTMLHeadingElement>;
  onBack: () => void;
  onSkip: () => void;
  onAnalyze: () => void;
}) {
  const [pairs, setPairs] = useState<Pair[]>([emptyPair(1)]);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const backend = isBackendConfigured();
  const { pick } = useMascotMode();

  const patch = (id: number, change: Partial<Pair>) => setPairs((all) => all.map((p) => (p.id === id ? { ...p, ...change } : p)));

  const read = (pair: Pair) => {
    if (!pair.source || pair.schema.length === 0) return;
    const { id, source, schema } = pair;
    patch(id, { status: 'reading', error: undefined });
    queue.current = queue.current.then(async () => {
      let pairId = pair.pairId;
      try {
        if (pairId) {
          await setPairPart(pairId, 'source', [source]);
          await setPairPart(pairId, 'schema', schema);
        } else {
          pairId = await createPair((await styleProfileRepository.getActive()).id, source, schema);
          patch(id, { pairId });
        }
        const { summary } = await readPair(pairId);
        patch(id, { status: 'done', found: summary.esempi });
      } catch (err) {
        patch(id, { status: 'error', error: (err as Error).message });
      }
    });
  };

  const setFiles = (pair: Pair, change: { source?: File; schema?: File[] }) => {
    const next = { ...pair, ...change, status: 'waiting' as const };
    patch(pair.id, next);
    read(next);
  };

  const reading = pairs.some((p) => p.status === 'reading');
  const anyDone = pairs.some((p) => p.status === 'done');

  return (
    <>
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 flex-1 flex-col gap-3">
          <span className="self-start rounded-full bg-pink-badge px-3.5 py-1 text-xs font-semibold uppercase tracking-wider text-pink-badge-ink">
            {pick('marIA ha fame dei tuoi schemi!', 'Il passo più importante')}
          </span>
          <h1 ref={heading} tabIndex={-1} className="text-3xl font-bold tracking-tight outline-none md:text-5xl">
            Insegna a {APP_NAME} il tuo stile
          </h1>
          <p className="max-w-3xl text-lg text-ink-soft">
            Ogni studente schematizza in modo unico. Carica <strong>3–5 coppie</strong> di appunti e schemi che hai già fatto (anche{' '}
            <strong>foto di schemi scritti a mano</strong>): così {APP_NAME} impara davvero la tua struttura invece di generare uno schema generico.
          </p>
        </div>
        <MariaMascot mood={reading ? 'mastica' : anyDone ? 'entusiasta' : 'base'} size="lg" animate={reading ? 'chew' : 'float'} />
      </header>

      <section className="grid gap-3 rounded-2xl border border-line bg-surface p-5 md:grid-cols-3">
        <div className="flex flex-col gap-1">
          <span className="text-xs font-semibold uppercase tracking-wide text-accent">1 · Lunghezza reale</span>
          <p className="text-sm text-ink-soft">Impara se preferisci poche parole chiave oppure frasi più complete.</p>
        </div>
        <div className="flex flex-col gap-1">
          <span className="text-xs font-semibold uppercase tracking-wide text-accent">2 · La tua struttura</span>
          <p className="text-sm text-ink-soft">Riconosce mappe, rientri, elenchi, domande-gancio e simboli che usi già.</p>
        </div>
        <div className="flex flex-col gap-1">
          <span className="text-xs font-semibold uppercase tracking-wide text-accent">3 · Salvato sul tuo dispositivo</span>
          <p className="text-sm text-ink-soft">
            I file si salvano solo nel tuo browser. Per leggerli passano dal nostro server, che non ne tiene copia, e il loro contenuto arriva all’AI (Google Gemini).
          </p>
        </div>
      </section>

      {!backend && (
        <p className="rounded-xl border border-line bg-target px-4 py-3 text-sm">
          <strong>Il server dell’app non è collegato:</strong> per leggere i tuoi schemi serve l’AI. Puoi saltare questo passo e caricarli più tardi in «I miei stili».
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

      {reading && (
        <div className="flex items-center gap-3 rounded-2xl border border-line bg-surface px-4 py-3 text-ink-soft">
          <MariaMascot mood="mastica" size="xs" />
          <p>
            {pick(
              'marIA sta masticando i tuoi schemi… Se sono foto o immagini, ci vorrà ancora qualche secondo.',
              'Sto leggendo i tuoi schemi… Se sono fatti di immagini, l’AI può metterci qualche minuto.',
            )}
          </p>
        </div>
      )}

      <footer className="flex flex-wrap items-center justify-between gap-4 pt-2">
        <p className="text-sm text-ink-soft">Puoi aggiungere o cambiare i tuoi schemi quando vuoi in «I miei stili».</p>
        <div className="ml-auto flex flex-wrap justify-end gap-3">
          <Button className="px-6 py-3" onClick={onBack} disabled={reading}>
            Indietro
          </Button>
          <Button className="px-6 py-3" onClick={onSkip} disabled={reading}>
            Salta per ora
          </Button>
          <Button variant="primary" className="min-w-44 px-8 py-3" onClick={onAnalyze} disabled={reading || !anyDone}>
            <IconSpark size={16} /> Analizza il mio stile
          </Button>
        </div>
      </footer>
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
        <h2 className="text-xl font-semibold">Coppia #{number}</h2>
        <span className="text-sm text-accent">{loaded === 1 ? '1 file caricato' : `${loaded} file caricati`}</span>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <DropZone label="1. Appunti di partenza (PDF con testo)" accept="application/pdf" files={pair.source ? [pair.source] : []} disabled={locked} onFiles={(f) => onFiles({ source: f[0] })} />
        <DropZone label="2. Schema associato (PDF o foto, anche scritto a mano)" accept="application/pdf,image/png,image/jpeg,image/webp" multiple files={pair.schema} disabled={locked} onFiles={(f) => onFiles({ schema: f })} />
      </div>
      {pair.status === 'reading' && <p className="text-ink-soft">Sto leggendo questa coppia…</p>}
      {pair.status === 'done' && <p className="font-semibold text-accent">✓ Letto: {plural(pair.found ?? 0, 'pezzo di schema aggiunto', 'pezzi di schema aggiunti')} al tuo stile.</p>}
      {pair.status === 'error' && (
        <div className="flex flex-wrap items-center gap-3 rounded-lg border border-danger px-3 py-2 text-danger">
          <span className="flex-1">{pair.error}</span>
          <Button onClick={onRetry}>Riprova</Button>
        </div>
      )}
    </section>
  );
}
