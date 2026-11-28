/**
 * APPUNTI E SCHEMI CARICATI
 * -------------------------
 * - Consente di rinominare SIA lo stile SIA ogni singola coppia (per ricordare subito cosa si è caricato).
 * - CTA ben visibile ed evidente per tornare a «Il mio stile» e far analizzare le coppie all'IA.
 */
import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { isBackendConfigured } from '../../api/backend-client';
import type { ExamplePairRecord, StoredFile } from '../../repositories/db';
import { db } from '../../repositories/db';
import { styleProfileRepository } from '../../repositories/style-repository';
import { navigate } from '../../hooks/useHashRoute';
import { useStyleAnalysis } from '../../hooks/useStyleAnalysis';
import {
  createPair,
  examplesByPair,
  isComplete,
  listPairs,
  readPair,
  removeFromPair,
  removeOlderExamples,
  renamePair,
  setPairPart,
  type PairPart,
} from '../../services/example-pairs';
import { DropZone, formatSize } from '../common/DropZone';
import { EditableText } from '../common/EditableText';
import { IconEdit, IconPlus, IconSpark, IconTrash } from '../common/Icons';
import { Button, Card, Toast } from '../common/ui';

const SOURCE_ACCEPT = 'application/pdf';
const SCHEMA_ACCEPT = 'application/pdf,image/*';

type Reading = Record<string, { busy: boolean; error?: string }>;

export function ExamplesPage() {
  const [profileId, setProfileId] = useState<string | null>(null);
  useEffect(() => {
    void styleProfileRepository.getActive().then((p) => setProfileId(p.id));
  }, []);
  const profiles = useLiveQuery(() => styleProfileRepository.list(), []) ?? [];
  const profile = useLiveQuery(async () => (profileId ? ((await db.styleProfiles.get(profileId)) ?? null) : undefined), [profileId]);
  const pairs = useLiveQuery(async () => (profileId ? listPairs(profileId) : []), [profileId]) ?? [];
  const [reading, setReading] = useState<Reading>({});
  const [adding, setAdding] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const { job, startAnalysis } = useStyleAnalysis();
  const backend = isBackendConfigured();
  const analyzing = job?.status === 'analyzing';

  if (!profileId || profile === undefined) return <p className="py-16 text-center text-ink-soft">Caricamento…</p>;
  if (profile === null) return <p className="py-16 text-center text-ink-soft">Questo stile non esiste più.</p>;

  const counts = examplesByPair(profile, pairs);
  const older = counts.get(null) ?? 0;

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 5000);
  };

  const read = async (pairId: string) => {
    setReading((r) => ({ ...r, [pairId]: { busy: true } }));
    try {
      const { added, summary } = await readPair(pairId);
      setReading((r) => ({ ...r, [pairId]: { busy: false } }));
      showToast(added ? `Letto! ${added} pezzi di schema aggiunti al tuo stile.` : `Letto, ma i ${summary.esempi} pezzi erano già nel tuo stile.`);
    } catch (err) {
      setReading((r) => ({ ...r, [pairId]: { busy: false, error: (err as Error).message } }));
    }
  };

  const replacePart = async (pairId: string, part: 'source' | 'schema', files: File[]) => {
    const next = await setPairPart(pairId, part, files);
    if (next && isComplete(next)) await read(pairId);
  };

  const startPair = async (part: 'source' | 'schema', files: File[]) => {
    const pairId = await createPair(profileId, part === 'source' ? files[0] : null, part === 'schema' ? files : []);
    setAdding(false);
    showToast('Coppia salvata. Ora carica l’altra parte.');
    return pairId;
  };

  const remove = async (pair: ExamplePairRecord, part: PairPart) => {
    await removeFromPair(pair.id, part);
    showToast(
      part === 'both'
        ? 'Coppia rimossa: non insegna più il tuo stile.'
        : `${part === 'source' ? 'Appunti rimossi' : 'Schema rimosso'}: carica la parte mancante per farla leggere di nuovo.`,
    );
  };

  const switchProfile = async (id: string) => {
    await styleProfileRepository.setActive(id);
    setProfileId(id);
  };

  const renameCurrentStyle = async (nextName: string) => {
    const clean = nextName.trim();
    if (!clean || clean === profile.name) return;
    await styleProfileRepository.save({ ...profile, name: clean });
    showToast(`Stile rinominato in «${clean}».`);
  };

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-6">
      <header className="flex flex-col gap-3">
        <h1 className="text-3xl font-bold">Appunti e schemi caricati</h1>
        <p className="text-ink-soft">
          Carica <strong>3–5 coppie</strong> di appunti e schema già fatto: così marIA impara davvero come studi. I file restano solo nel tuo browser.
        </p>

        {/* Selettore stile + Rinomina stile direttamente da qui */}
        <div className="flex flex-wrap items-center gap-2.5">
          <label htmlFor="examples-profile" className="text-sm font-semibold text-ink-soft">
            Stile attivo
          </label>
          {profiles.length > 1 && (
            <select
              id="examples-profile"
              value={profileId}
              onChange={(e) => void switchProfile(e.target.value)}
              className="min-h-10 rounded-xl border border-line bg-surface px-3 text-sm font-semibold"
            >
              {profiles.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          )}
          <div className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-3 py-1">
            <EditableText label="Rinomina questo stile" value={profile.name} onSave={(v) => void renameCurrentStyle(v)} className="text-sm font-semibold" />
            <IconEdit size={13} className="text-ink-soft" />
          </div>
          <span className="text-sm text-ink-soft">
            · {pairs.length === 1 ? '1 coppia' : `${pairs.length} coppie`} · {profile.uploadedExamples?.length ?? 0} pezzi nello stile
          </span>
        </div>

        {/* Analisi diretta con l'IA da questa pagina: avvia subito e notifica quando è pronta */}
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-accent px-5 py-4 text-accent-ink shadow-sm">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15">
              <IconSpark size={20} />
            </span>
            <div>
              <p className="font-bold">
                {analyzing
                  ? 'Analisi in corso…'
                  : job?.status === 'done' && job.profileId === profile.id
                    ? 'Analisi completata!'
                    : 'Pronto per far imparare il tuo stile?'}
              </p>
              <p className="text-sm opacity-90">
                {analyzing
                  ? 'L’IA sta studiando le tue coppie: puoi continuare a navigare, ti avviseremo appena pronta.'
                  : job?.status === 'done' && job.profileId === profile.id
                    ? 'Il risultato è pronto in «Il mio stile».'
                    : 'Avvia l’analisi delle coppie caricate: il risultato apparirà in «Il mio stile».'}
              </p>
            </div>
          </div>
          {job?.status === 'done' && job.profileId === profile.id ? (
            <button
              type="button"
              onClick={() => navigate({ page: 'style' })}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-surface px-5 py-2.5 text-sm font-bold text-accent shadow-sm hover:opacity-95"
            >
              Vedi risultato su «Il mio stile» →
            </button>
          ) : (
            <button
              type="button"
              disabled={analyzing || !backend || (profile.uploadedExamples?.length ?? 0) === 0}
              onClick={() => void startAnalysis(profile)}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-surface px-5 py-2.5 text-sm font-bold text-accent shadow-sm hover:opacity-95 disabled:opacity-50"
            >
              <IconSpark size={16} />
              {analyzing ? 'Sto analizzando…' : 'Analizza i miei schemi ora'}
            </button>
          )}
        </div>

        {!backend && (
          <p className="rounded-xl border border-line bg-target px-4 py-3 text-sm">
            <strong>Il server dell’app non è collegato:</strong> puoi vedere e togliere le coppie, ma per leggerne di nuove serve l’AI.
          </p>
        )}
      </header>

      <div>
        {adding ? (
          <NewPair onStart={startPair} onCancel={() => setAdding(false)} />
        ) : (
          <Button variant="primary" onClick={() => setAdding(true)}>
            <IconPlus size={17} /> Aggiungi una coppia
          </Button>
        )}
      </div>

      {pairs.length === 0 && older === 0 && !adding && (
        <Card>
          <p className="text-ink-soft">Non hai ancora caricato nessuna coppia per questo stile.</p>
        </Card>
      )}

      {pairs.map((pair, i) => (
        <PairCard
          key={pair.id}
          number={pairs.length - i}
          pair={pair}
          examples={counts.get(pair.id) ?? 0}
          state={reading[pair.id]}
          onRead={() => void read(pair.id)}
          onRename={async (name) => {
            await renamePair(pair.id, name);
            showToast('Nome della coppia aggiornato.');
          }}
          onReplace={(part, files) => void replacePart(pair.id, part, files)}
          onRemove={(part) => void remove(pair, part)}
        />
      ))}

      {older > 0 && (
        <Card className="flex flex-wrap items-center gap-3">
          <p className="flex-1 text-sm">
            <strong>{older} pezzi di schema caricati in precedenza.</strong>{' '}
            <span className="text-ink-soft">Vengono da coppie caricate prima che l’app conservasse i file.</span>
          </p>
          <Button
            variant="danger"
            onClick={async () => {
              if (!window.confirm(`Togliere dal tuo stile i ${older} pezzi di schema caricati in precedenza?`)) return;
              await removeOlderExamples(profileId);
              showToast('Pezzi di schema rimossi.');
            }}
          >
            <IconTrash size={15} /> Rimuovili
          </Button>
        </Card>
      )}
      <Toast message={toast} />
    </div>
  );
}

function PairCard({
  number,
  pair,
  examples,
  state,
  onRead,
  onRename,
  onReplace,
  onRemove,
}: {
  number: number;
  pair: ExamplePairRecord;
  examples: number;
  state?: { busy: boolean; error?: string };
  onRead: () => void;
  onRename: (name: string) => void;
  onReplace: (part: 'source' | 'schema', files: File[]) => void;
  onRemove: (part: PairPart) => void;
}) {
  const [choosing, setChoosing] = useState(false);
  const complete = isComplete(pair);
  const busy = !!state?.busy;
  const date = new Date(pair.createdAt).toLocaleDateString('it-IT', { day: 'numeric', month: 'long', year: 'numeric' });
  const displayName = pair.name || `Coppia #${number}`;

  return (
    <section aria-label={displayName} className="flex flex-col gap-4 rounded-2xl border border-line bg-surface p-5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <div className="flex items-center gap-1.5">
          <EditableText label={`Rinomina ${displayName}`} value={displayName} onSave={onRename} className="text-xl font-bold" />
          <IconEdit size={14} className="text-ink-soft" />
        </div>
        <span className="text-sm text-ink-soft">caricata il {date}</span>
        <span className="ml-auto">
          <PairStatus complete={complete} examples={examples} busy={busy} pair={pair} />
        </span>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Part
          title="Appunti"
          hint="Il testo di partenza (PDF)"
          files={pair.source ? [pair.source] : []}
          accept={SOURCE_ACCEPT}
          disabled={busy}
          onFiles={(files) => onReplace('source', files.slice(0, 1))}
        />
        <Part
          title="Schema"
          hint="Lo schema che ne hai fatto (PDF o immagini)"
          files={pair.schema}
          accept={SCHEMA_ACCEPT}
          multiple
          disabled={busy}
          onFiles={(files) => onReplace('schema', files)}
        />
      </div>

      {state?.error && (
        <div className="flex flex-wrap items-center gap-3 rounded-lg border border-danger px-3 py-2 text-danger">
          <span className="flex-1">{state.error}</span>
          {complete && <Button onClick={onRead}>Riprova</Button>}
        </div>
      )}

      {choosing ? (
        <RemoveChoice
          hasSource={!!pair.source}
          hasSchema={pair.schema.length > 0}
          onChoose={(part) => {
            setChoosing(false);
            onRemove(part);
          }}
          onCancel={() => setChoosing(false)}
        />
      ) : (
        <div className="flex flex-wrap gap-2">
          <Button variant="ghost" disabled={busy} onClick={() => setChoosing(true)}>
            <IconTrash size={15} /> Rimuovi…
          </Button>
          {complete && examples === 0 && !busy && !state?.error && <Button onClick={onRead}>Leggi la coppia</Button>}
        </div>
      )}
    </section>
  );
}

function PairStatus({ complete, examples, busy, pair }: { complete: boolean; examples: number; busy: boolean; pair: ExamplePairRecord }) {
  const chip = 'rounded-full px-3 py-1 text-xs font-semibold';
  if (busy) return <span className={`${chip} bg-surface-2`}>Sto leggendo la coppia…</span>;
  if (!complete) return <span className={`${chip} bg-target text-question`}>Incompleta: {!pair.source ? 'mancano gli appunti' : 'manca lo schema'}</span>;
  if (examples === 0) return <span className={`${chip} bg-surface-2`}>Non ancora letta</span>;
  return <span className={`${chip} bg-accent-soft text-accent`}>✓ Insegna il tuo stile · {examples === 1 ? '1 pezzo' : `${examples} pezzi`}</span>;
}

function Part({
  title,
  hint,
  files,
  accept,
  multiple = false,
  disabled,
  onFiles,
}: {
  title: string;
  hint: string;
  files: StoredFile[];
  accept: string;
  multiple?: boolean;
  disabled: boolean;
  onFiles: (files: File[]) => void;
}) {
  if (files.length === 0) {
    return <DropZone label={`${title} — da caricare. ${hint}`} accept={accept} multiple={multiple} files={[]} disabled={disabled} onFiles={onFiles} />;
  }
  return (
    <div className="flex flex-col gap-1">
      <span className="text-sm font-medium text-ink-soft">{title}</span>
      <ul className="flex min-h-28 flex-col justify-center gap-2 rounded-xl border border-accent/40 bg-accent-soft/60 px-4 py-3">
        {files.map((f, i) => (
          <li key={`${f.name}-${i}`} className="flex flex-wrap items-center gap-2">
            <span className="min-w-0 flex-1 break-words font-semibold">{f.name}</span>
            <span className="text-xs text-ink-soft">{formatSize(f.size)}</span>
            <button type="button" className="rounded-md px-2 py-1 text-sm font-semibold text-accent underline hover:bg-surface" onClick={() => openFile(f)}>
              Apri
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function openFile(f: StoredFile) {
  const url = URL.createObjectURL(f.file);
  window.open(url, '_blank', 'noopener');
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

function RemoveChoice({
  hasSource,
  hasSchema,
  onChoose,
  onCancel,
}: {
  hasSource: boolean;
  hasSchema: boolean;
  onChoose: (part: PairPart) => void;
  onCancel: () => void;
}) {
  const both = hasSource && hasSchema;
  return (
    <div role="group" aria-label="Cosa vuoi rimuovere?" className="flex flex-col gap-3 rounded-xl border border-danger/60 bg-paper p-4">
      <p className="font-semibold">Cosa vuoi rimuovere?</p>
      <div className="flex flex-wrap gap-2">
        {both && <Button onClick={() => onChoose('source')}>Solo gli appunti</Button>}
        {both && <Button onClick={() => onChoose('schema')}>Solo lo schema</Button>}
        <Button variant="danger" onClick={() => onChoose('both')}>
          {both ? 'Entrambi (tutta la coppia)' : 'Tutta la coppia'}
        </Button>
        <Button variant="ghost" onClick={onCancel}>
          Annulla
        </Button>
      </div>
    </div>
  );
}

function NewPair({ onStart, onCancel }: { onStart: (part: 'source' | 'schema', files: File[]) => Promise<string>; onCancel: () => void }) {
  return (
    <section aria-label="Nuova coppia" className="flex flex-col gap-3 rounded-2xl border-2 border-dashed border-accent bg-surface p-5">
      <h2 className="text-xl font-bold">Nuova coppia</h2>
      <div className="grid gap-4 md:grid-cols-2">
        <DropZone label="1. Appunti (PDF)" accept={SOURCE_ACCEPT} files={[]} disabled={false} onFiles={(f) => void onStart('source', f.slice(0, 1))} />
        <DropZone label="2. Schema (PDF o immagini)" accept={SCHEMA_ACCEPT} multiple files={[]} disabled={false} onFiles={(f) => void onStart('schema', f)} />
      </div>
      <div>
        <Button variant="ghost" onClick={onCancel}>
          Annulla
        </Button>
      </div>
    </section>
  );
}
