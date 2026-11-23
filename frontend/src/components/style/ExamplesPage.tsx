/**
 * APPUNTI E SCHEMI CARICATI
 * -------------------------
 * Le coppie "appunti + schema già fatto" con cui lo studente ha insegnato il suo stile.
 * Per ogni coppia si vedono i due file, si possono aprire e si può togliere una parte o
 * tutta la coppia con UN pulsante ("Rimuovi…", che poi chiede cosa togliere).
 *
 * Regola mostrata allo studente: una coppia insegna solo quando ha entrambe le parti.
 * Tolta una parte, al suo posto compare la casella per caricarne una nuova; appena la
 * coppia è di nuovo completa viene riletta (servizio `services/example-pairs.ts`).
 */
import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { isBackendConfigured } from '../../api/backend-client';
import type { ExamplePairRecord, StoredFile } from '../../repositories/db';
import { db } from '../../repositories/db';
import { styleProfileRepository } from '../../repositories/style-repository';
import { navigate } from '../../hooks/useHashRoute';
import {
  createPair,
  examplesByPair,
  isComplete,
  listPairs,
  readPair,
  removeFromPair,
  removeOlderExamples,
  setPairPart,
  type PairPart,
} from '../../services/example-pairs';
import { DropZone, formatSize } from '../common/DropZone';
import { Button, Card, Toast } from '../common/ui';

const SOURCE_ACCEPT = 'application/pdf';
const SCHEMA_ACCEPT = 'application/pdf,image/*';

/** Stato della lettura di ogni coppia, solo per questa pagina. */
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
  const backend = isBackendConfigured();

  if (!profileId || profile === undefined) return <p className="py-16 text-center text-ink-soft">Caricamento…</p>;
  if (profile === null) return <p className="py-16 text-center text-ink-soft">Questo stile non esiste più.</p>;

  const counts = examplesByPair(profile, pairs);
  const older = counts.get(null) ?? 0;

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 5000);
  };

  /** Legge di nuovo una coppia completa con l'AI; gli errori restano sulla coppia, con "Riprova". */
  const read = async (pairId: string) => {
    setReading((r) => ({ ...r, [pairId]: { busy: true } }));
    try {
      const { added, summary } = await readPair(pairId);
      setReading((r) => ({ ...r, [pairId]: { busy: false } }));
      showToast(added ? `Letto! ${added} pezzi di schema aggiunti al tuo stile.` : `Letto, ma i ${summary.esempi} pezzi erano già nel tuo stile da un’altra coppia.`);
    } catch (err) {
      setReading((r) => ({ ...r, [pairId]: { busy: false, error: (err as Error).message } }));
    }
  };

  /** Una parte nuova: se ora la coppia è completa, si legge subito. */
  const replacePart = async (pairId: string, part: 'source' | 'schema', files: File[]) => {
    const next = await setPairPart(pairId, part, files);
    if (next && isComplete(next)) await read(pairId);
  };

  /** Coppia nuova: si salva al primo file scelto, si legge quando ha entrambe le parti. */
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
        : `${part === 'source' ? 'Appunti rimossi' : 'Schema rimosso'}: la coppia non insegna finché non carichi la parte mancante.`,
    );
  };

  const switchProfile = async (id: string) => {
    await styleProfileRepository.setActive(id);
    setProfileId(id);
  };

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-6">
      <header className="flex flex-col gap-3">
        <h1 className="text-3xl font-semibold">Appunti e schemi caricati</h1>
        <p className="text-ink-soft">
          Ogni coppia è fatta dei tuoi <strong>appunti</strong> e dello <strong>schema</strong> che ne hai ricavato: così l’app impara il tuo stile. Una coppia insegna
          solo quando ha entrambe le parti. I file restano solo in questo browser.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="examples-profile" className="font-semibold">
            Stile di
          </label>
          <select
            id="examples-profile"
            value={profileId}
            onChange={(e) => void switchProfile(e.target.value)}
            className="min-h-11 rounded-lg border border-line bg-surface px-3 font-semibold"
          >
            {profiles.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <span className="text-ink-soft">
            · {pairs.length === 1 ? '1 coppia' : `${pairs.length} coppie`} · {profile.uploadedExamples?.length ?? 0} pezzi di schema nello stile
          </span>
          <Button variant="ghost" className="ml-auto" onClick={() => navigate({ page: 'style' })}>
            🧬 Torna a «Il mio stile» per analizzarli
          </Button>
        </div>
        {!backend && (
          <p className="rounded-lg border border-line bg-target px-4 py-3">
            <strong>Il server dell’app non è collegato:</strong> puoi vedere e togliere le coppie, ma per leggerne di nuove serve l’AI.
          </p>
        )}
      </header>

      <div>
        {adding ? (
          <NewPair onStart={startPair} onCancel={() => setAdding(false)} />
        ) : (
          <Button variant="primary" onClick={() => setAdding(true)}>
            ＋ Aggiungi una coppia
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
          onReplace={(part, files) => void replacePart(pair.id, part, files)}
          onRemove={(part) => void remove(pair, part)}
        />
      ))}

      {older > 0 && (
        <Card className="flex flex-wrap items-center gap-3">
          <p className="flex-1">
            <strong>{older} pezzi di schema caricati in precedenza.</strong>{' '}
            <span className="text-ink-soft">Vengono da coppie caricate prima che l’app conservasse i file, quindi non si possono mostrare qui.</span>
          </p>
          <Button
            variant="danger"
            onClick={async () => {
              if (!window.confirm(`Togliere dal tuo stile i ${older} pezzi di schema caricati in precedenza?`)) return;
              await removeOlderExamples(profileId);
              showToast('Pezzi di schema rimossi.');
            }}
          >
            🗑 Rimuovili
          </Button>
        </Card>
      )}
      <Toast message={toast} />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Una coppia
// ---------------------------------------------------------------------------

function PairCard({
  number,
  pair,
  examples,
  state,
  onRead,
  onReplace,
  onRemove,
}: {
  number: number;
  pair: ExamplePairRecord;
  examples: number;
  state?: { busy: boolean; error?: string };
  onRead: () => void;
  onReplace: (part: 'source' | 'schema', files: File[]) => void;
  onRemove: (part: PairPart) => void;
}) {
  const [choosing, setChoosing] = useState(false);
  const complete = isComplete(pair);
  const busy = !!state?.busy;
  const date = new Date(pair.createdAt).toLocaleDateString('it-IT', { day: 'numeric', month: 'long', year: 'numeric' });

  return (
    <section aria-label={`Coppia ${number}`} className="flex flex-col gap-4 rounded-2xl border border-line bg-surface p-5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <h2 className="text-xl font-semibold">Coppia #{number}</h2>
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
            🗑 Rimuovi…
          </Button>
          {complete && examples === 0 && !busy && !state?.error && <Button onClick={onRead}>Leggi la coppia</Button>}
        </div>
      )}
    </section>
  );
}

function PairStatus({ complete, examples, busy, pair }: { complete: boolean; examples: number; busy: boolean; pair: ExamplePairRecord }) {
  const chip = 'rounded-full px-3 py-1 text-sm font-semibold';
  if (busy) return <span className={`${chip} bg-surface-2`}>Sto leggendo la coppia…</span>;
  if (!complete) {
    return <span className={`${chip} bg-target`}>Incompleta: {!pair.source ? 'mancano gli appunti' : 'manca lo schema'}</span>;
  }
  if (examples === 0) return <span className={`${chip} bg-surface-2`}>Non ancora letta</span>;
  return <span className={`${chip} bg-accent-soft text-accent`}>✓ Insegna il tuo stile · {examples === 1 ? '1 pezzo' : `${examples} pezzi`}</span>;
}

/** Una delle due parti: i file (che si possono aprire) o, se manca, la casella per caricarla. */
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
      <span className="text-ink-soft">{title}</span>
      <ul className="flex min-h-32 flex-col justify-center gap-2 rounded-xl border-2 border-accent bg-accent-soft px-4 py-3">
        {files.map((f, i) => (
          <li key={`${f.name}-${i}`} className="flex flex-wrap items-center gap-2">
            <span aria-hidden="true">{f.file.type.startsWith('image/') ? '🖼' : '📄'}</span>
            <span className="min-w-0 flex-1 break-words font-semibold">{f.name}</span>
            <span className="text-sm text-ink-soft">{formatSize(f.size)}</span>
            <button type="button" className="rounded-md px-2 py-1 text-sm font-semibold text-accent underline hover:bg-surface" onClick={() => openFile(f)}>
              Apri
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Apre il file salvato in una nuova scheda del browser. */
function openFile(f: StoredFile) {
  const url = URL.createObjectURL(f.file);
  window.open(url, '_blank', 'noopener');
  // L'indirizzo temporaneo serve solo il tempo di aprire il file
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** Il pulsante "Rimuovi…" porta qui: si sceglie cosa togliere, con un tocco. */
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
    <div role="group" aria-label="Cosa vuoi rimuovere?" className="flex flex-col gap-3 rounded-xl border-2 border-danger/60 bg-paper p-4">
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
      <p className="text-sm text-ink-soft">
        {both
          ? 'Se togli solo una parte, al suo posto potrai caricarne una nuova: la coppia verrà riletta.'
          : 'La coppia ha una sola parte: si toglie tutta.'}
      </p>
    </div>
  );
}

/** Una coppia nuova: due caselle; al primo file la coppia si salva e compare nell'elenco. */
function NewPair({ onStart, onCancel }: { onStart: (part: 'source' | 'schema', files: File[]) => Promise<string>; onCancel: () => void }) {
  return (
    <section aria-label="Nuova coppia" className="flex flex-col gap-3 rounded-2xl border-2 border-dashed border-accent bg-surface p-5">
      <h2 className="text-xl font-semibold">Nuova coppia</h2>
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
