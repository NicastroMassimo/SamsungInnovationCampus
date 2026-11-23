/**
 * IL MIO STILE
 * ------------
 * Il percorso con cui lo studente insegna all'app come fa i suoi schemi:
 *  1. carica i suoi schemi già fatti (testo originale + schema: PDF o immagini);
 *  2. l'app gli propone 3 tipi di schema, con un'anteprima sul suo testo
 *     (e, accanto, il suo schema vero dello stesso brano); può chiederne altri;
 *  3. se nessuno va bene, descrive a parole lo schema ideale (anche a voce, o
 *     con i pulsanti rapidi) e vede subito il risultato.
 * La scelta (tipo + indicazioni) finisce nel profilo ed entra in ogni generazione.
 * Il profilo, compresi gli schemi caricati, sta solo in questo browser: si salva e
 * si sposta su un altro dispositivo con "Esporta questo stile" / "Importa da file".
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  analyzeStyle,
  isBackendConfigured,
  previewStyle,
  styleFromDescription,
  type AnalyzeStyleResponse,
  type PreviewResult,
  type UploadSummary,
} from '../../api/backend-client';
import { getSchemaType } from '../../domain/catalog';
import { createStyleProfile, describeStats, mergeExamples, type StyleExample, type StyleProfile } from '../../domain/style-dna';
import type { StudySchema } from '../../domain/study-schema';
import { styleProfileRepository } from '../../repositories/style-repository';
import { navigate } from '../../hooks/useHashRoute';
import { addPair, removeAllPairs } from '../../services/example-pairs';
import { exportProfile, parseProfileFile } from '../../services/profile-file';
import { Button, Card, Toast } from '../common/ui';
import { SchemaView } from '../editors/SchemaView';
import { TypePicker } from '../editors/TypePicker';

/** Brano neutro per le anteprime quando lo studente non ha ancora caricato nulla (non è lo schema di nessuno). */
const SAMPLE_TEXT =
  "La fotosintesi è il processo con cui le piante verdi producono il proprio nutrimento. Nelle foglie la clorofilla cattura la luce del Sole; " +
  "con questa energia la pianta trasforma l'acqua assorbita dalle radici e l'anidride carbonica presa dall'aria in glucosio, uno zucchero. " +
  "Come prodotto di scarto la pianta libera ossigeno, indispensabile alla respirazione degli animali.";

const QUICK_ASKS = [
  'più corto, solo parole chiave',
  'frasi più complete',
  'con domande tra parentesi',
  'parole copiate dal testo',
  'più rientri e sottolivelli',
  'più a mappa, con frecce',
  'con colori diversi per argomento',
];

const PAGE_SIZE = 3;

export function StylePage() {
  const [profiles, setProfiles] = useState<StyleProfile[]>([]);
  const [profile, setProfile] = useState<StyleProfile | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const importInput = useRef<HTMLInputElement>(null);

  const reload = useCallback(async () => {
    const active = await styleProfileRepository.getActive();
    setProfile(active);
    setProfiles(await styleProfileRepository.list());
  }, []);
  useEffect(() => {
    void reload();
  }, [reload]);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 5000);
  };

  const save = async (patch: Partial<StyleProfile>) => {
    if (!profile) return;
    const next = { ...profile, ...patch };
    await styleProfileRepository.save(next);
    setProfile(next);
    setProfiles(await styleProfileRepository.list());
  };

  if (!profile) return <p className="py-16 text-center text-ink-soft">Caricamento…</p>;

  const switchProfile = async (id: string) => {
    await styleProfileRepository.setActive(id);
    await reload();
  };
  const newProfile = async () => {
    const name = window.prompt('Nome del nuovo stile (es. il nome dello studente):', '')?.trim();
    if (!name) return;
    const created = createStyleProfile(name);
    await styleProfileRepository.save(created);
    await switchProfile(created.id);
  };

  /** Un profilo intero diventa uno stile (e quello attivo); un elenco di esempi si aggiunge allo stile attivo. */
  const importFile = async (file: File) => {
    try {
      const parsed = parseProfileFile(await file.text());
      if (parsed.kind === 'examples') {
        const known = profile.uploadedExamples ?? [];
        const merged = mergeExamples(known, parsed.examples);
        await save({ uploadedExamples: merged });
        showToast(`Aggiunti ${merged.length - known.length} pezzi di schema allo stile «${profile.name}».`);
        return;
      }
      const existing = await styleProfileRepository.get(parsed.profile.id);
      if (existing && !window.confirm(`Lo stile «${existing.name}» c’è già su questo dispositivo. Sostituirlo con quello del file?`)) return;
      await styleProfileRepository.save(parsed.profile);
      await switchProfile(parsed.profile.id);
      showToast(`Stile «${parsed.profile.name}» importato.`);
    } catch (err) {
      showToast(`Non ho potuto importare il file: ${(err as Error).message}`);
    }
  };

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-6">
      <header className="flex flex-col gap-3">
        <h1 className="text-3xl font-semibold">Il mio stile</h1>
        <p className="text-ink-soft">Ogni studente fa gli schemi a modo suo. Qui insegni all’app il tuo modo, così le proposte ti somigliano.</p>
        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="profile" className="font-semibold">
            Stile di
          </label>
          <select id="profile" value={profile.id} onChange={(e) => void switchProfile(e.target.value)} className="min-h-11 rounded-lg border border-line bg-surface px-3 font-semibold">
            {profiles.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <Button onClick={() => void save({ name: window.prompt('Nuovo nome:', profile.name)?.trim() || profile.name })}>Rinomina</Button>
          <Button onClick={() => void newProfile()}>＋ Nuovo studente</Button>
          <Button onClick={() => exportProfile(profile)}>Esporta questo stile</Button>
          <Button onClick={() => importInput.current?.click()}>Importa da file</Button>
          <input
            ref={importInput}
            type="file"
            accept="application/json,.json"
            className="hidden"
            aria-label="File dello stile da importare"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (file) void importFile(file);
            }}
          />
        </div>
        <p className="text-sm text-ink-soft">
          Lo stile e gli schemi caricati restano solo in questo browser. Esportalo ogni tanto: se cancelli i dati del sito o cambi dispositivo, lo recuperi con «Importa da file».
        </p>
      </header>

      {!isBackendConfigured() && (
        <p className="rounded-lg border border-line bg-target px-4 py-3">
          <strong>Backend non collegato:</strong> per caricare i tuoi schemi e ricevere proposte serve il backend con l’AI. Puoi comunque scegliere un tipo a mano qui sotto.
        </p>
      )}

      <CurrentStyle profile={profile} onSave={save} />
      <UploadCard profile={profile} onChanged={reload} onDone={showToast} />
      <Proposals key={`p-${profile.id}`} profile={profile} onChoose={async (patch) => (await save(patch), showToast(`Ora il tuo tipo di schema è «${getSchemaType(patch.schemaType!).name}».`))} />
      <Describe key={`d-${profile.id}`} profile={profile} onChoose={async (patch) => (await save(patch), showToast('Stile aggiornato con la tua descrizione.'))} />
      <Toast message={toast} />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Stile attuale
// ---------------------------------------------------------------------------

function CurrentStyle({ profile, onSave }: { profile: StyleProfile; onSave: (patch: Partial<StyleProfile>) => Promise<void> }) {
  const [newNote, setNewNote] = useState('');
  const facts = describeStats(profile.stats);
  return (
    <Card className="flex flex-col gap-4">
      <h2 className="text-2xl font-semibold">Il tuo stile adesso</h2>
      <div className="flex flex-wrap items-center gap-3">
        <label htmlFor="current-type" className="font-semibold">
          Tipo di schema
        </label>
        <TypePicker id="current-type" value={profile.schemaType} onChange={(schemaType) => void onSave({ schemaType })} />
      </div>
      {profile.description && <p className="text-lg">{profile.description}</p>}
      <div>
        <h3 className="mb-1 font-semibold">Indicazioni che l’AI segue</h3>
        {profile.styleNotes.length === 0 && <p className="text-ink-soft">Nessuna ancora: arriveranno dall’analisi dei tuoi schemi o dalla tua descrizione.</p>}
        <ul className="flex flex-col gap-1">
          {profile.styleNotes.map((note, i) => (
            <li key={i} className="flex items-start gap-2">
              <span className="flex-1">• {note}</span>
              <button
                type="button"
                className="text-sm text-danger"
                aria-label={`Togli l'indicazione: ${note}`}
                onClick={() => void onSave({ styleNotes: profile.styleNotes.filter((_, j) => j !== i) })}
              >
                togli
              </button>
            </li>
          ))}
        </ul>
        <form
          className="mt-2 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (newNote.trim()) void onSave({ styleNotes: [...profile.styleNotes, newNote.trim()] });
            setNewNote('');
          }}
        >
          <input value={newNote} onChange={(e) => setNewNote(e.target.value)} placeholder="Aggiungi un’indicazione, es. «una o due parole per riga»" className="min-h-11 flex-1 rounded-lg border border-line bg-paper px-3" />
          <Button type="submit">Aggiungi</Button>
        </form>
      </div>
      {facts.length > 0 && (
        <div>
          <h3 className="mb-1 font-semibold">Misurato sui tuoi schemi</h3>
          <ul className="list-inside list-disc text-ink-soft">
            {facts.map((f) => (
              <li key={f}>{f}</li>
            ))}
          </ul>
        </div>
      )}
      <p className="text-sm text-ink-soft">
        Correzioni salvate: {profile.corrections.length} · esempi dalle correzioni: {profile.examples.length}
      </p>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// 1. Caricare gli schemi già fatti
// ---------------------------------------------------------------------------

function UploadCard({ profile, onChanged, onDone }: { profile: StyleProfile; onChanged: () => Promise<void>; onDone: (msg: string) => void }) {
  const [original, setOriginal] = useState<File | null>(null);
  const [schemaFiles, setSchemaFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<{ name: string; summary: UploadSummary }[]>([]);
  const [formKey, setFormKey] = useState(0);
  const count = profile.uploadedExamples?.length ?? 0;

  const upload = async () => {
    if (!original || schemaFiles.length === 0) return;
    setBusy(true);
    setError(null);
    try {
      // Il backend non salva niente: la coppia (con i suoi file) e gli esempi restano qui nel browser.
      const { summary } = await addPair(profile.id, original, schemaFiles);
      await onChanged();
      setResults((r) => [{ name: original.name, summary }, ...r]);
      setOriginal(null);
      setSchemaFiles([]);
      setFormKey((k) => k + 1);
      onDone(`Letto! ${summary.esempi} pezzi di schema collegati al testo.`);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const clear = async () => {
    if (!window.confirm('Cancellare tutti gli schemi caricati per questo stile? Restano le correzioni salvate.')) return;
    await removeAllPairs(profile.id);
    await onChanged();
    setResults([]);
  };

  return (
    <Card className="flex flex-col gap-4">
      <h2 className="text-2xl font-semibold">1. Carica i tuoi schemi già fatti</h2>
      <p className="text-ink-soft">
        Per ogni schema serve anche il testo da cui l’hai fatto (appunti o libro, in PDF). Lo schema può essere un PDF, un PDF di immagini o delle foto. Il server li legge
        e non li conserva: i pezzi di schema ricavati restano in questo browser.
      </p>
      <div key={formKey} className="grid gap-3 md:grid-cols-2">
        <label className="flex flex-col gap-1 rounded-lg border-2 border-dashed border-line p-3">
          <span className="font-semibold">Testo originale (PDF)</span>
          <input type="file" accept="application/pdf" onChange={(e) => setOriginal(e.target.files?.[0] ?? null)} />
        </label>
        <label className="flex flex-col gap-1 rounded-lg border-2 border-dashed border-line p-3">
          <span className="font-semibold">Il tuo schema (PDF o immagini)</span>
          <input type="file" multiple accept="application/pdf,image/*" onChange={(e) => setSchemaFiles([...(e.target.files ?? [])])} />
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="primary" onClick={upload} disabled={busy || !original || schemaFiles.length === 0 || !isBackendConfigured()}>
          {busy ? 'Sto leggendo…' : 'Carica questa coppia'}
        </Button>
        <span className="text-ink-soft">Pezzi di schema già caricati per questo stile: {count}</span>
        <Button variant="ghost" onClick={() => navigate({ page: 'examples' })}>
          📑 Vedi le coppie caricate
        </Button>
        {count ? (
          <Button variant="danger" onClick={clear}>
            Cancella gli schemi caricati
          </Button>
        ) : null}
      </div>
      {busy && <p className="text-ink-soft">Se lo schema è fatto di immagini, l’AI deve leggerle: può volerci qualche minuto.</p>}
      {error && <p className="rounded-lg border border-danger px-3 py-2 text-danger">{error}</p>}
      {results.length > 0 && (
        <ul className="flex flex-col gap-2">
          {results.map((r, i) => (
            <li key={i} className="rounded-lg bg-surface-2 px-3 py-2">
              <strong>{r.name}</strong>: {r.summary.esempi} pezzi collegati
              {r.summary.righeSchema ? ` · ${r.summary.righeSchema} righe di schema` : ''}
              {r.summary.paroleSchema ? ` · ritrovate nel testo ${r.summary.paroleSchemaRitrovate} parole su ${r.summary.paroleSchema}` : ''}
              {r.summary.immaginiLette ? ` · ${r.summary.immaginiLette} immagini lette dall’AI` : ''}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

// ---------------------------------------------------------------------------
// 2. Tre proposte (e poi altre)
// ---------------------------------------------------------------------------

type Choice = Pick<StyleProfile, 'schemaType'> & Partial<Pick<StyleProfile, 'styleNotes' | 'description'>>;

function Proposals({ profile, onChoose }: { profile: StyleProfile; onChoose: (patch: Choice) => Promise<void> }) {
  const [analysis, setAnalysis] = useState<AnalyzeStyleResponse | null>(null);
  const [page, setPage] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const analyze = async () => {
    setBusy(true);
    setError(null);
    try {
      setAnalysis(await analyzeStyle(profile));
      setPage(0);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const shown = analysis?.ranking.slice(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE) ?? [];
  // Il tipo da evidenziare: quello che l'analisi riconosce come "uguale" ai suoi schemi;
  // se non c'è, il primo della classifica solo se l'analisi lo trova "simile". Mai più di uno.
  const top = analysis?.ranking[0];
  const recommended = analysis?.ranking.find((r) => r.match === 'same') ?? (top?.match === 'similar' ? top : undefined);
  return (
    <Card className="flex flex-col gap-4">
      <h2 className="text-2xl font-semibold">2. Scegli come vuoi i tuoi schemi</h2>
      <p className="text-ink-soft">L’AI guarda i tuoi schemi, ti dice cosa ha capito e ti propone tre tipi, ciascuno provato su un pezzo del tuo testo.</p>
      <div>
        <Button variant="primary" onClick={analyze} disabled={busy || !isBackendConfigured()}>
          {busy ? 'Sto guardando i tuoi schemi…' : analysis ? 'Analizza di nuovo' : 'Analizza i miei schemi'}
        </Button>
      </div>
      {error && <p className="rounded-lg border border-danger px-3 py-2 text-danger">{error}</p>}
      {analysis && (
        <>
          <div className="rounded-lg bg-accent-soft p-4">
            <p className="text-lg">{analysis.description}</p>
            {analysis.styleNotes.length > 0 && (
              <ul className="mt-2 list-inside list-disc">
                {analysis.styleNotes.map((n) => (
                  <li key={n}>{n}</li>
                ))}
              </ul>
            )}
          </div>
          <div className="grid gap-4 lg:grid-cols-3">
            {shown.map((p) => (
              <PreviewCard
                key={`${p.schemaType}-${page}`}
                profile={profile}
                schemaType={p.schemaType}
                reason={p.reason}
                notes={analysis.styleNotes}
                highlight={recommended?.schemaType === p.schemaType ? recommended.match : recommended ? 'other' : undefined}
                onChoose={() => onChoose({ schemaType: p.schemaType, styleNotes: analysis.styleNotes, description: analysis.description })}
              />
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            {page > 0 && <Button onClick={() => setPage((n) => n - 1)}>← Proposte precedenti</Button>}
            {(page + 1) * PAGE_SIZE < analysis.ranking.length && <Button onClick={() => setPage((n) => n + 1)}>Mostrami altre proposte →</Button>}
          </div>
        </>
      )}
    </Card>
  );
}

/** Un tipo provato sul testo dello studente, con accanto (se c'è) il suo schema vero dello stesso brano. */
function PreviewCard({
  profile,
  schemaType,
  reason,
  notes,
  sampleText,
  highlight,
  onChoose,
}: {
  profile: StyleProfile;
  schemaType: string;
  reason?: string;
  notes?: string[];
  sampleText?: string;
  /**
   * 'same' = il tipo che lo studente usa già; 'similar' = il più vicino ai suoi schemi: la scheda è
   * evidenziata. 'other' = un'altra scheda è evidenziata (questa resta sobria). Assente = nessuna evidenza.
   */
  highlight?: 'same' | 'similar' | 'different' | 'other';
  onChoose: () => void;
}) {
  const [result, setResult] = useState<PreviewResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showMine, setShowMine] = useState(false);
  const type = getSchemaType(schemaType);

  useEffect(() => {
    let cancelled = false;
    previewStyle({ styleProfile: profile, schemaType, styleNotes: notes, sampleText })
      .then((r) => !cancelled && setResult(r))
      .catch((err) => !cancelled && setError((err as Error).message));
    return () => {
      cancelled = true;
    };
    // L'anteprima si chiede una volta sola per scheda
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const featured = highlight === 'same' || highlight === 'similar';
  return (
    <div
      className={`flex flex-col gap-3 rounded-xl p-3 ${featured ? 'match-glow border-2 border-accent bg-accent-soft/40 shadow-md' : 'border border-line bg-paper'}`}
      aria-label={featured ? `${type.name}: ${highlight === 'same' ? 'è il tuo tipo di schema' : 'il più vicino ai tuoi schemi'}` : undefined}
    >
      {featured && (
        <span className="self-start rounded-full bg-accent px-3 py-1 text-sm font-semibold text-accent-ink">
          {highlight === 'same' ? '✓ È il tuo tipo di schema' : '★ Il più vicino ai tuoi schemi'}
        </span>
      )}
      <h3 className="text-xl font-semibold">
        <span aria-hidden="true">{type.icon}</span> {type.name}
      </h3>
      {reason && <p className="text-sm text-ink-soft">{reason}</p>}
      {error ? (
        <p className="text-danger">{error}</p>
      ) : !result ? (
        <p className="py-8 text-center text-ink-soft">Sto preparando l’anteprima…</p>
      ) : showMine && result.studentExample ? (
        <SchemaView schema={exampleAsSchema(result.studentExample)} readOnly canvasHeight={300} />
      ) : (
        <SchemaView schema={result.schema} readOnly canvasHeight={300} />
      )}
      {result?.studentExample && (
        <Button variant="ghost" onClick={() => setShowMine((v) => !v)}>
          {showMine ? 'Mostra la proposta' : 'Confronta con il mio schema vero'}
        </Button>
      )}
      {/* Se un'altra scheda è quella consigliata, questa ha un pulsante meno in evidenza */}
      <Button variant={highlight === 'other' ? 'secondary' : 'primary'} onClick={onChoose} disabled={!result}>
        {featured ? 'Scelgo questo (consigliato)' : 'Scelgo questo'}
      </Button>
    </div>
  );
}

/** Uno schema vero dello studente, mostrato con lo stesso visualizzatore. */
function exampleAsSchema(example: StyleExample): StudySchema {
  const now = new Date().toISOString();
  const hasIndent = example.elements.some((e) => e.indent !== undefined);
  return {
    formatVersion: 2,
    id: 'student_example',
    title: 'Il mio schema',
    createdAt: now,
    updatedAt: now,
    schemaType: example.schemaType ?? (hasIndent ? 'indented_page' : 'free_canvas'),
    mode: 'draft',
    sources: [],
    elements: example.elements,
    links: example.links ?? [],
  };
}

// ---------------------------------------------------------------------------
// 3. Descrivere a parole
// ---------------------------------------------------------------------------

type SpeechCtor = new () => {
  lang: string;
  interimResults: boolean;
  onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
  onend: () => void;
  start: () => void;
};

function Describe({ profile, onChoose }: { profile: StyleProfile; onChoose: (patch: Choice) => Promise<void> }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [answer, setAnswer] = useState<{ schemaType: string; styleNotes: string[]; alternatives: string[] } | null>(null);
  const [round, setRound] = useState(0);
  const [sample, setSample] = useState('');
  const Speech = (window as unknown as { SpeechRecognition?: SpeechCtor; webkitSpeechRecognition?: SpeechCtor }).SpeechRecognition ??
    (window as unknown as { webkitSpeechRecognition?: SpeechCtor }).webkitSpeechRecognition;

  const dictate = () => {
    if (!Speech) return;
    const rec = new Speech();
    rec.lang = 'it-IT';
    rec.interimResults = false;
    rec.onresult = (e) => setText((t) => `${t} ${e.results[0][0].transcript}`.trim());
    rec.onend = () => setListening(false);
    setListening(true);
    rec.start();
  };

  const tryIt = async () => {
    setBusy(true);
    setError(null);
    try {
      setAnswer(await styleFromDescription(text, profile));
      setRound((r) => r + 1);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const hasOwnText = profile.stats?.examples;
  return (
    <Card className="flex flex-col gap-4">
      <h2 className="text-2xl font-semibold">3. Nessuna va bene? Descrivi il tuo schema ideale</h2>
      <p className="text-ink-soft">Scrivi o detta come lo vorresti, anche poche parole. Puoi usare i pulsanti per aggiungere richieste veloci.</p>
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={3}
        placeholder="Es. «una o due parole per riga, rientrate quando dipendono dalla riga sopra, ogni tanto una domanda tra parentesi»"
        className="rounded-lg border border-line bg-paper p-3"
      />
      <div className="flex flex-wrap gap-2">
        {QUICK_ASKS.map((q) => (
          <button key={q} type="button" onClick={() => setText((t) => (t ? `${t}; ${q}` : q))} className="rounded-full border border-line bg-surface px-3 py-1.5 hover:bg-surface-2">
            ＋ {q}
          </button>
        ))}
      </div>
      {!hasOwnText && (
        <label className="flex flex-col gap-1">
          <span className="font-semibold">Testo su cui provare (facoltativo)</span>
          <textarea value={sample} onChange={(e) => setSample(e.target.value)} rows={2} placeholder="Incolla un paragrafo dei tuoi appunti, o lascia vuoto per usare un testo di prova." className="rounded-lg border border-line bg-paper p-2" />
        </label>
      )}
      <div className="flex flex-wrap gap-2">
        <Button variant="primary" onClick={tryIt} disabled={busy || !text.trim() || !isBackendConfigured()}>
          {busy ? 'Ci penso…' : 'Prova così'}
        </Button>
        {Speech && (
          <Button onClick={dictate} disabled={listening}>
            {listening ? '🎙 Ti ascolto…' : '🎙 Detta'}
          </Button>
        )}
      </div>
      {error && <p className="rounded-lg border border-danger px-3 py-2 text-danger">{error}</p>}
      {answer && (
        <>
          <ul className="list-inside list-disc rounded-lg bg-accent-soft p-4">
            {answer.styleNotes.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
          <div className="grid gap-4 lg:grid-cols-3">
            {[answer.schemaType, ...answer.alternatives].map((t) => (
              <PreviewCard
                key={`${t}-${round}`}
                profile={profile}
                schemaType={t}
                notes={answer.styleNotes}
                sampleText={hasOwnText ? undefined : sample.trim() || SAMPLE_TEXT}
                onChoose={() => onChoose({ schemaType: t, styleNotes: answer.styleNotes, description: `Descritto da te: «${text.trim()}»` })}
              />
            ))}
          </div>
        </>
      )}
    </Card>
  );
}
