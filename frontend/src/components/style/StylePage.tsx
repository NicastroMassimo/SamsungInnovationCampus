/**
 * IL MIO STILE — 3 LAYOUT DISTINTI (A · B · C) E ZERO PAPIRO DI TESTO
 * -------------------------------------------------------------------
 * - L'analisi AI parte direttamente da "Appunti e schemi caricati" (con un discreto
 *   "Rianalizza" nel menu "Gestisci stili" se serve in seguito).
 * - Quando arriva il risultato dell'analisi: mostra 1 SOLA ANTEPRIMA GRANDE della scelta
 *   migliore + pillole compatte per provare le alternative (niente 3 colonne strette illeggibili,
 *   niente papiro di testo — i dettagli restano chiusi in un pannello a richiesta).
 * - Tre layout visivi diversi per A, B e C così lo studente può confrontarli dal vivo:
 *     A · Visual Card centrata (essenziale, un cassetto chiuso per descrivere a parole)
 *     B · Studio compatto a 2 colonne (anteprima a sinistra, chip + prompt rapido a destra)
 *     C · Minimal Focus Showcase (anteprima ampia al centro + 2 sole azioni + modale su richiesta)
 */
import { useLiveQuery } from 'dexie-react-hooks';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  isBackendConfigured,
  previewStyle,
  styleFromDescription,
  type AnalyzeStyleResponse,
  type PreviewResult,
} from '../../api/backend-client';
import { TYPE_EXAMPLES } from '../../data/demo/type-examples';
import { getSchemaType } from '../../domain/catalog';
import {
  createStyleProfile,
  getStyleReadiness,
  isAnalysisStale,
  mergeExamples,
  uploadedExamplesSignature,
  type StyleExample,
  type StyleProfile,
} from '../../domain/style-dna';
import type { StudySchema } from '../../domain/study-schema';
import { navigate } from '../../hooks/useHashRoute';
import { useSettings } from '../../hooks/useSettings';
import { useStyleAnalysis } from '../../hooks/useStyleAnalysis';
import { styleProfileRepository } from '../../repositories/style-repository';
import { isComplete, listPairs } from '../../services/example-pairs';
import { exportProfile, parseProfileFile } from '../../services/profile-file';
import { EditableText } from '../common/EditableText';
import { IconBook, IconChevronDown, IconEdit, IconPlus, IconSpark } from '../common/Icons';
import { MariaMascot, useMascotMode } from '../common/MariaMascot';
import { Button, Card, Modal, Toast } from '../common/ui';
import { SchemaView } from '../editors/SchemaView';
import { TypePicker } from '../editors/TypePicker';
import { LazyPreview } from '../library/TypeGallery';
import { plural } from '../../services/plural';

const SAMPLE_TEXT =
  "La fotosintesi è il processo con cui le piante verdi producono il proprio nutrimento. Nelle foglie la clorofilla cattura la luce del Sole; " +
  "con questa energia la pianta trasforma l'acqua assorbita dalle radici e l'anidride carbonica presa dall'aria in glucosio, uno zucchero. " +
  "Come prodotto di scarto la pianta libera ossigeno, indispensabile alla respirazione degli animali.";

const QUICK_ASKS = [
  'solo parole chiave',
  'frasi più complete',
  'domande tra parentesi',
  'più rientri',
  'a mappa con frecce',
  'un colore per ramo',
];

type Choice = Pick<StyleProfile, 'schemaType'> & Partial<Pick<StyleProfile, 'styleNotes' | 'description'>>;

export function StylePage() {
  const { uiVariant } = useSettings();
  const { pick } = useMascotMode();
  const { job, startAnalysis, markRead, clearJob } = useStyleAnalysis();
  const [profiles, setProfiles] = useState<StyleProfile[]>([]);
  const [profile, setProfile] = useState<StyleProfile | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [describeOpen, setDescribeOpen] = useState(false);
  const [newStyleOpen, setNewStyleOpen] = useState(false);
  const [newStyleName, setNewStyleName] = useState('');
  const [newStyleType, setNewStyleType] = useState('indented_page');
  const importInput = useRef<HTMLInputElement>(null);

  const reload = useCallback(async () => {
    const active = await styleProfileRepository.getActive();
    setProfile(active);
    setProfiles(await styleProfileRepository.list());
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  useEffect(() => {
    if (job?.status === 'done' && job.unread && profile && job.profileId === profile.id) markRead();
  }, [job, markRead, profile]);

  const pairs = useLiveQuery(async () => (profile ? listPairs(profile.id) : []), [profile?.id]) ?? [];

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

  const completePairs = pairs.filter(isComplete).length;
  const pieces = profile.uploadedExamples?.length ?? 0;
  const readiness = getStyleReadiness(profile);
  const activeAnalysis = job?.profileId === profile.id && job.status === 'done' ? job.result : undefined;
  const isAnalyzing = job?.profileId === profile.id && job.status === 'analyzing';

  const switchProfile = async (id: string) => {
    await styleProfileRepository.setActive(id);
    await reload();
    setMenuOpen(false);
  };

  const deleteProfile = async () => {
    setMenuOpen(false);
    const ok = window.confirm(`Eliminare lo stile «${profile.name}»? Gli schemi già creati restano nelle tue materie.`);
    if (!ok) return;
    const deletedId = profile.id;
    const name = profile.name;
    if (job?.profileId === deletedId) clearJob();
    await styleProfileRepository.delete(deletedId);
    await reload();
    showToast(`Stile «${name}» eliminato.`);
  };

  const openNewProfileModal = () => {
    setMenuOpen(false);
    setNewStyleName('');
    setNewStyleType(profile.schemaType === 'indented_page' ? 'mind_map' : 'indented_page');
    setNewStyleOpen(true);
  };

  const confirmNewProfile = async () => {
    const clean = newStyleName.trim();
    if (!clean) return;
    const created = { ...createStyleProfile(clean), schemaType: newStyleType };
    await styleProfileRepository.save(created);
    await switchProfile(created.id);
    setNewStyleOpen(false);
    showToast(`Creato lo stile «${clean}».`);
  };

  const importFile = async (file: File) => {
    try {
      const parsed = parseProfileFile(await file.text());
      if (parsed.kind === 'examples') {
        const known = profile.uploadedExamples ?? [];
        const merged = mergeExamples(known, parsed.examples);
        await save({ uploadedExamples: merged });
        showToast(`Aggiunti ${plural(merged.length - known.length, 'pezzo', 'pezzi')} allo stile «${profile.name}».`);
        return;
      }
      await styleProfileRepository.save(parsed.profile);
      await switchProfile(parsed.profile.id);
      showToast(`Stile «${parsed.profile.name}» importato.`);
    } catch (err) {
      showToast(`Importazione non riuscita: ${(err as Error).message}`);
    }
  };

  const applyChoice = async (patch: Choice, msg: string, markAnalyzed = false) => {
    const extra: Partial<StyleProfile> = markAnalyzed
      ? {
          analyzedSignature: job?.analyzedSignature ?? uploadedExamplesSignature(profile.uploadedExamples),
          analyzedExamplesCount: profile.uploadedExamples?.length ?? 0,
          ...(activeAnalysis?.stats ? { stats: activeAnalysis.stats } : {}),
        }
      : {};
    await save({ ...patch, ...extra });
    clearJob();
    showToast(msg);
  };

  const header = (
    <header className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="text-3xl font-bold">I miei stili</h1>
          <div className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-3 py-1">
            <EditableText label="Nome dello stile attivo" value={profile.name} onSave={(v) => v && void save({ name: v })} className="text-sm font-semibold" />
            <IconEdit size={13} className="text-ink-soft" />
          </div>
          <StatusBadge readiness={readiness} stale={isAnalysisStale(profile)} completePairs={completePairs} />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="primary" onClick={openNewProfileModal}>
            <IconPlus size={16} /> Nuovo stile
          </Button>
          <Button variant="secondary" onClick={() => navigate({ page: 'chat' })}>
            Crea schema →
          </Button>
          <div className="relative">
            <Button onClick={() => setMenuOpen((v) => !v)} aria-expanded={menuOpen}>
              Gestisci <IconChevronDown size={15} />
            </Button>
            {menuOpen && (
              <>
                <div className="fixed inset-0 z-20" onClick={() => setMenuOpen(false)} />
                <div className="absolute right-0 z-30 mt-2 flex w-64 flex-col gap-1 rounded-2xl border border-line bg-surface p-2 shadow-xl">
                  {pieces > 0 && isBackendConfigured() && (
                    <button
                      type="button"
                      className="w-full rounded-lg px-3 py-2 text-left text-sm font-medium text-accent hover:bg-surface-2"
                      onClick={() => {
                        setMenuOpen(false);
                        void startAnalysis(profile);
                      }}
                    >
                      ✦ Rianalizza coppie caricate
                    </button>
                  )}
                  <button
                    type="button"
                    className="w-full rounded-lg px-3 py-2 text-left text-sm font-medium hover:bg-surface-2"
                    onClick={() => {
                      setMenuOpen(false);
                      exportProfile(profile);
                    }}
                  >
                    Salva stile su file
                  </button>
                  <button
                    type="button"
                    className="w-full rounded-lg px-3 py-2 text-left text-sm font-medium hover:bg-surface-2"
                    onClick={() => {
                      setMenuOpen(false);
                      importInput.current?.click();
                    }}
                  >
                    Importa stile da file
                  </button>
                  <div className="my-0.5 h-px bg-line" />
                  <button type="button" className="w-full rounded-lg px-3 py-2 text-left text-sm font-medium text-danger hover:bg-surface-2" onClick={() => void deleteProfile()}>
                    Elimina questo stile
                  </button>
                </div>
              </>
            )}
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
        </div>
      </div>

      {/* Tutti gli stili sempre visibili in chiaro, uno accanto/sotto l'altro (mai nascosti nel menu!) */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" role="list" aria-label="Elenco dei tuoi stili">
        {profiles.map((p) => {
          const t = getSchemaType(p.schemaType);
          const isCurrent = p.id === profile.id;
          const r = getStyleReadiness(p);
          const stale = isAnalysisStale(p);
          return (
            <button
              key={p.id}
              type="button"
              role="listitem"
              onClick={() => void switchProfile(p.id)}
              aria-pressed={isCurrent}
              className={`flex items-center justify-between gap-3 rounded-2xl border-2 p-3.5 text-left transition-colors ${
                isCurrent ? 'border-accent bg-accent-soft shadow-xs' : 'border-line bg-surface hover:border-accent/40 hover:bg-surface-2'
              }`}
            >
              <div className="min-w-0 flex-1">
                <p className="truncate font-bold text-ink">{p.name}</p>
                <p className="truncate text-xs text-ink-soft">
                  {t.icon} {t.name}
                </p>
              </div>
              <span
                className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                  stale
                    ? 'bg-target text-question'
                    : r === 'ready'
                      ? 'bg-accent text-accent-ink'
                      : r === 'needs_analysis'
                        ? 'bg-target text-question'
                        : 'bg-paper text-ink-soft'
                }`}
              >
                {stale ? 'Da aggiornare' : r === 'ready' ? '✓ Pronto' : r === 'needs_analysis' ? 'Da analizzare' : 'Nuovo'}
              </span>
            </button>
          );
        })}
      </div>

      {newStyleOpen && (
        <Modal title="Crea un nuovo stile" onClose={() => setNewStyleOpen(false)}>
          <form
            className="flex flex-col gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              void confirmNewProfile();
            }}
          >
            <p className="text-sm text-ink-soft">
              Puoi tenere uno stile per gli schemi a rientri e crearne un altro (es. per le mappe mentali o per una materia diversa) senza mescolarli.
            </p>
            <label className="flex flex-col gap-1.5 text-sm font-semibold">
              Nome del nuovo stile
              <input
                autoFocus
                value={newStyleName}
                onChange={(e) => setNewStyleName(e.target.value)}
                placeholder="Es. Mappe di Storia, Schemi rapidi…"
                className="min-h-10 rounded-xl border border-line bg-paper px-3 font-normal outline-none focus:border-accent"
              />
            </label>
            <div className="flex flex-col gap-1.5 text-sm font-semibold">
              <span>Tipo di partenza</span>
              <TypePicker id="new-style-type" value={newStyleType} onChange={setNewStyleType} />
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setNewStyleOpen(false)}>
                Annulla
              </Button>
              <Button type="submit" variant="primary" disabled={!newStyleName.trim()}>
                Crea stile
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </header>
  );

  // Stato analisi in corso o errore
  const analysisBanner = isAnalyzing ? (
    <div className="flex items-center gap-3 rounded-2xl border border-accent/40 bg-accent-soft px-5 py-4">
      <MariaMascot
        mood="mastica"
        size="sm"
        fallback={<span aria-hidden="true" className="h-3 w-3 animate-pulse rounded-full bg-accent" />}
      />
      <span className="font-semibold text-accent">{pick('marIA sta masticando i tuoi schemi…', 'Sto analizzando i tuoi schemi…')}</span>
    </div>
  ) : job?.profileId === profile.id && job.status === 'error' ? (
    <div className="flex items-center gap-3 rounded-xl border border-danger px-4 py-3 text-sm text-danger">
      <MariaMascot mood="affamata" size="xs" />
      <span>Analisi non riuscita: {job.error}</span>
    </div>
  ) : null;

  // Risultato dell'analisi (ZERO papiro, 1 SOLA anteprima grande + pillole alternative compatte!)
  const analysisResultView = activeAnalysis ? (
    <SingleWinnerAnalysis
      key={`${profile.id}:${job?.analyzedSignature ?? ''}`}
      profile={profile}
      analysis={activeAnalysis}
      onChoose={(patch) => void applyChoice(patch, `Stile aggiornato: «${getSchemaType(patch.schemaType).name}».`, true)}
      onDismiss={clearJob}
    />
  ) : null;

  // =========================================================================
  // VARIANTE A — VISUAL CARD CENTRATA (quasi zero testo, un cassetto chiuso)
  // =========================================================================
  if (uiVariant === 'a') {
    const type = getSchemaType(profile.schemaType);
    const example = TYPE_EXAMPLES[profile.schemaType];
    return (
      <div className="mx-auto flex max-w-3xl flex-col gap-5">
        {header}
        {analysisBanner}
        {analysisResultView}

        <Card className="flex flex-col gap-5 rounded-3xl p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-2xl font-bold">{type.name}</h2>
            <TypePicker id="style-a-type" value={profile.schemaType} onChange={(schemaType) => void save({ schemaType })} />
          </div>

          {example && (
            <div className="overflow-hidden rounded-2xl border border-line bg-paper p-3">
              <LazyPreview label={`Anteprima ${type.name}`}>
                {type.editor === 'table' ? (
                  <div style={{ width: '160%', transform: 'scale(0.625)', transformOrigin: 'top left' }}>
                    <SchemaView schema={example} readOnly />
                  </div>
                ) : (
                  <SchemaView schema={example} readOnly canvasHeight={250} />
                )}
              </LazyPreview>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <Button variant="primary" onClick={() => navigate({ page: 'examples' })}>
              <IconBook size={17} /> {completePairs > 0 ? `Le tue coppie (${completePairs})` : 'Carica 3–5 schemi →'}
            </Button>
            <button
              type="button"
              onClick={() => setDescribeOpen((v) => !v)}
              className="rounded-xl px-3 py-2 text-sm font-semibold text-accent hover:bg-accent-soft"
            >
              {describeOpen ? 'Chiudi personalizzazione ▴' : 'Personalizza a parole ▾'}
            </button>
          </div>

          {describeOpen && (
            <div className="border-t border-line pt-4">
              <CompactDescribe
                profile={profile}
                onChoose={(patch) => {
                  setDescribeOpen(false);
                  void applyChoice(patch, 'Stile aggiornato.');
                }}
              />
            </div>
          )}
        </Card>
        <Toast message={toast} />
      </div>
    );
  }

  // =========================================================================
  // VARIANTE B — STUDIO COMPATTO A 2 COLONNE (anteprima SX + chip & prompt DX)
  // =========================================================================
  if (uiVariant === 'b') {
    const type = getSchemaType(profile.schemaType);
    const example = TYPE_EXAMPLES[profile.schemaType];
    return (
      <div className="mx-auto flex max-w-5xl flex-col gap-5">
        {header}
        {analysisBanner}
        {analysisResultView}

        <div className="grid gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <Card className="flex flex-col gap-4 rounded-2xl p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-xl font-bold">{type.name}</h2>
              <TypePicker id="style-b-type" value={profile.schemaType} onChange={(schemaType) => void save({ schemaType })} />
            </div>
            {example && (
              <div className="overflow-hidden rounded-xl border border-line bg-paper p-2.5">
                <LazyPreview label={`Anteprima ${type.name}`}>
                  {type.editor === 'table' ? (
                    <div style={{ width: '160%', transform: 'scale(0.625)', transformOrigin: 'top left' }}>
                      <SchemaView schema={example} readOnly />
                    </div>
                  ) : (
                    <SchemaView schema={example} readOnly canvasHeight={260} />
                  )}
                </LazyPreview>
              </div>
            )}
          </Card>

          <div className="flex flex-col gap-4">
            <Card className="flex flex-col gap-3 rounded-2xl p-5">
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold">Esempi caricati</span>
                <span className="rounded-full bg-accent-soft px-2.5 py-0.5 text-xs font-bold text-accent">
                  {plural(completePairs, 'coppia', 'coppie')} · {plural(pieces, 'pezzo', 'pezzi')}
                </span>
              </div>
              <Button variant="primary" className="w-full" onClick={() => navigate({ page: 'examples' })}>
                <IconBook size={16} /> {completePairs > 0 ? 'Apri coppie e analisi →' : 'Carica 3–5 schemi →'}
              </Button>
            </Card>

            <Card className="flex flex-col gap-3 rounded-2xl p-5">
              <span className="text-sm font-bold">Chiedi una modifica allo stile</span>
              <CompactDescribe
                key={profile.id}
                profile={profile}
                onChoose={(patch) => void applyChoice(patch, 'Stile aggiornato.')}
              />
            </Card>
          </div>
        </div>
        <Toast message={toast} />
      </div>
    );
  }

  // =========================================================================
  // VARIANTE C — MINIMAL FOCUS SHOWCASE (anteprima ampia + 2 sole azioni + modale)
  // =========================================================================
  const type = getSchemaType(profile.schemaType);
  const example = TYPE_EXAMPLES[profile.schemaType];
  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-5">
      {header}
      {analysisBanner}
      {analysisResultView}

      <Card className="flex flex-col items-center gap-6 rounded-3xl p-6 text-center shadow-sm sm:p-8">
        <h2 className="text-2xl font-bold">{type.name}</h2>

        {example && (
          <div className="w-full overflow-hidden rounded-2xl border border-line bg-paper p-3 text-left">
            <LazyPreview label={`Anteprima ${type.name}`}>
              {type.editor === 'table' ? (
                <div style={{ width: '160%', transform: 'scale(0.625)', transformOrigin: 'top left' }}>
                  <SchemaView schema={example} readOnly />
                </div>
              ) : (
                <SchemaView schema={example} readOnly canvasHeight={280} />
              )}
            </LazyPreview>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-center gap-3">
          <Button variant="primary" className="px-6" onClick={() => navigate({ page: 'examples' })}>
            <IconBook size={16} /> {completePairs > 0 ? `Gestisci coppie (${completePairs})` : 'Carica 3–5 schemi →'}
          </Button>
          <TypePicker id="style-c-type" value={profile.schemaType} onChange={(schemaType) => void save({ schemaType })} />
          <Button variant="ghost" onClick={() => setDescribeOpen(true)}>
            <IconSpark size={15} /> Descrivi a parole
          </Button>
        </div>
      </Card>

      {describeOpen && (
        <Modal title="Descrivi come vuoi i tuoi schemi" onClose={() => setDescribeOpen(false)}>
          <CompactDescribe
            profile={profile}
            onChoose={(patch) => {
              setDescribeOpen(false);
              void applyChoice(patch, 'Stile aggiornato.');
            }}
          />
        </Modal>
      )}
      <Toast message={toast} />
    </div>
  );
}

function StatusBadge({ readiness, stale = false, completePairs }: { readiness: 'empty' | 'needs_analysis' | 'ready'; stale?: boolean; completePairs: number }) {
  if (stale) {
    return <span className="rounded-full bg-target px-3 py-1 text-xs font-semibold text-question">Da aggiornare · {completePairs} coppie</span>;
  }
  if (readiness === 'ready') {
    return (
      <span className="rounded-full bg-accent-soft px-3 py-1 text-xs font-semibold text-accent">
        ✓ Pronto{completePairs > 0 ? ` · ${completePairs} coppie` : ''}
      </span>
    );
  }
  if (readiness === 'needs_analysis') {
    return <span className="rounded-full bg-target px-3 py-1 text-xs font-semibold text-question">Da analizzare</span>;
  }
  return <span className="rounded-full bg-surface-2 px-3 py-1 text-xs font-semibold text-ink-soft">Non ancora allenato</span>;
}

/** Invia al backend solo max 6 esempi campionati + stats già calcolate (payload 50x più piccolo!). */
function slimProfileForPreview(profile: StyleProfile, stats?: AnalyzeStyleResponse['stats']): StyleProfile {
  const uploaded = profile.uploadedExamples ?? [];
  let sampled: StyleExample[] = uploaded;
  if (uploaded.length > 6) {
    const step = Math.max(1, Math.floor(uploaded.length / 6));
    sampled = uploaded.filter((_, i) => i % step === 0).slice(0, 6);
  }
  return {
    ...profile,
    stats: stats ?? profile.stats,
    examples: profile.examples.slice(0, 3),
    uploadedExamples: sampled,
    corrections: [],
  };
}

/**
 * RISULTATO DELL'ANALISI — PATTERN "1 VINCITORE GRANDE + ALTERNATIVE COMPATTE"
 * ----------------------------------------------------------------------------
 * Sostituisce il papiro di testo e le 3 colonne strette illeggibili:
 *  - mostra SUBITO solo la proposta migliore, larga e respirabile;
 *  - toggle pulito "Proposta AI | Il mio schema vero";
 *  - altre proposte accessibili con 1 clic da pillole compatte (che sostituiscono l'anteprima grande);
 *  - il testo esplicativo dell'AI resta chiuso di default dentro "Dettagli analisi ▾".
 */
function SingleWinnerAnalysis({
  profile,
  analysis,
  onChoose,
  onDismiss,
}: {
  profile: StyleProfile;
  analysis: AnalyzeStyleResponse;
  onChoose: (patch: Choice) => void;
  onDismiss: () => void;
}) {
  const best = analysis.ranking.find((r) => r.match === 'same') ?? analysis.ranking[0];
  const [selectedType, setSelectedType] = useState(best?.schemaType ?? profile.schemaType);
  const [showAllOptions, setShowAllOptions] = useState(false);
  const [showDetails, setShowDetails] = useState(false);
  const [showMine, setShowMine] = useState(false);
  const [cache, setCache] = useState<Record<string, PreviewResult>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const cacheRef = useRef<Record<string, PreviewResult>>({});
  const inFlightRef = useRef<Map<string, Promise<PreviewResult>>>(new Map());
  const slimProfileRef = useRef<StyleProfile>(slimProfileForPreview(profile, analysis.stats));

  useEffect(() => {
    if (cacheRef.current[selectedType]) {
      setLoading(false);
      setError(null);
      return;
    }
    let active = true;
    setLoading(true);
    setError(null);

    let req = inFlightRef.current.get(selectedType);
    if (!req) {
      req = previewStyle({
        styleProfile: slimProfileRef.current,
        schemaType: selectedType,
        styleNotes: analysis.styleNotes,
      });
      inFlightRef.current.set(selectedType, req);
    }

    req
      .then((r) => {
        cacheRef.current[selectedType] = r;
        if (active) setCache((prev) => ({ ...prev, [selectedType]: r }));
      })
      .catch((err) => {
        if ((err as Error).name === 'AbortError') return;
        inFlightRef.current.delete(selectedType);
        if (active) setError((err as Error).message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [selectedType, analysis.styleNotes]);

  const currentType = getSchemaType(selectedType);
  const currentPreview = cache[selectedType];
  const isRecommended = selectedType === best?.schemaType;
  const visibleOptions = showAllOptions ? analysis.ranking.slice(0, 6) : analysis.ranking.slice(0, 3);

  return (
    <Card className="flex flex-col gap-4 rounded-3xl border-2 border-accent bg-surface p-6 shadow-md">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="rounded-full bg-accent px-3 py-1 text-xs font-bold text-accent-ink">
            {isRecommended ? '✓ Consigliato per te' : 'Alternativa'}
          </span>
          <h2 className="text-2xl font-bold">{currentType.name}</h2>
        </div>

        <div className="flex items-center gap-2">
          {currentPreview?.studentExample && (
            <div role="tablist" className="inline-flex rounded-full bg-paper p-0.5 text-xs font-semibold">
              <button
                type="button"
                role="tab"
                aria-selected={!showMine}
                onClick={() => setShowMine(false)}
                className={`rounded-full px-3 py-1 ${!showMine ? 'bg-surface text-ink shadow-sm' : 'text-ink-soft'}`}
              >
                Proposta AI
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={showMine}
                onClick={() => setShowMine(true)}
                className={`rounded-full px-3 py-1 ${showMine ? 'bg-surface text-ink shadow-sm' : 'text-ink-soft'}`}
              >
                Il mio schema
              </button>
            </div>
          )}
          <button type="button" onClick={onDismiss} className="rounded-lg px-2 py-1 text-sm text-ink-soft hover:bg-surface-2">
            Chiudi
          </button>
        </div>
      </div>

      {/* UN'UNICA ANTEPRIMA GRANDE E LEGGIBILE */}
      <div className="overflow-hidden rounded-2xl border border-line bg-paper p-3">
        {error ? (
          <p className="p-4 text-sm text-danger">{error}</p>
        ) : loading || !currentPreview ? (
          <div className="flex flex-col gap-3 px-4 py-8" aria-live="polite">
            <p className="text-center text-sm font-medium text-ink-soft">Sto preparando una rapida anteprima sul tuo testo…</p>
            <div className="mx-auto flex w-full max-w-md flex-col gap-2.5">
              <div className="h-3.5 w-2/3 animate-pulse rounded-full bg-surface-2" />
              <div className="ml-8 h-3 w-4/5 animate-pulse rounded-full bg-surface-2" />
              <div className="ml-16 h-3 w-3/5 animate-pulse rounded-full bg-surface-2" />
              <div className="h-3.5 w-1/2 animate-pulse rounded-full bg-surface-2" />
            </div>
          </div>
        ) : showMine && currentPreview.studentExample ? (
          <SchemaView schema={exampleAsSchema(currentPreview.studentExample)} readOnly canvasHeight={320} />
        ) : (
          <SchemaView schema={currentPreview.schema} readOnly canvasHeight={320} />
        )}
      </div>

      {/* 1 CTA chiara + Alternative compatte a pillola */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-ink-soft">Altre opzioni:</span>
          {visibleOptions.map((opt) => {
            const t = getSchemaType(opt.schemaType);
            const active = opt.schemaType === selectedType;
            return (
              <button
                key={opt.schemaType}
                type="button"
                onClick={() => {
                  setSelectedType(opt.schemaType);
                  setShowMine(false);
                }}
                className={`rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
                  active ? 'border-accent bg-accent-soft text-accent' : 'border-line bg-paper text-ink-soft hover:text-ink'
                }`}
              >
                {t.name}
              </button>
            );
          })}
          {!showAllOptions && analysis.ranking.length > 3 && (
            <button type="button" onClick={() => setShowAllOptions(true)} className="text-xs font-semibold text-accent hover:underline">
              Altri…
            </button>
          )}
        </div>

        <Button
          variant="primary"
          onClick={() => onChoose({ schemaType: selectedType, styleNotes: analysis.styleNotes, description: analysis.description })}
        >
          Usa «{currentType.name}» ✓
        </Button>
      </div>

      {/* Il dettaglio testuale dell'AI resta chiuso di default (niente papiro!) */}
      <div className="border-t border-line/70 pt-2">
        <button type="button" onClick={() => setShowDetails((v) => !v)} className="text-xs font-semibold text-ink-soft hover:text-accent">
          {showDetails ? 'Nascondi dettagli analisi ▴' : 'Dettagli analisi ▾'}
        </button>
        {showDetails && (
          <div className="mt-2 rounded-xl bg-paper p-3 text-sm text-ink-soft">
            <p className="mb-2 text-ink">{analysis.description}</p>
            {analysis.styleNotes.length > 0 && (
              <ul className="list-inside list-disc space-y-1 text-xs">
                {analysis.styleNotes.map((n) => (
                  <li key={n}>{n}</li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </Card>
  );
}

/** Descrizione compatta a parole: poche righe, zero sovrastimolazione. */
function CompactDescribe({ profile, onChoose }: { profile: StyleProfile; onChoose: (patch: Choice) => void }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [answer, setAnswer] = useState<{ schemaType: string; styleNotes: string[] } | null>(null);
  const [preview, setPreview] = useState<PreviewResult | null>(null);

  const tryIt = async () => {
    if (!text.trim()) return;
    setBusy(true);
    setError(null);
    setPreview(null);
    try {
      const res = await styleFromDescription(text, profile);
      setAnswer(res);
      const prev = await previewStyle({
        styleProfile: profile,
        schemaType: res.schemaType,
        styleNotes: res.styleNotes,
        sampleText: profile.stats?.examples ? undefined : SAMPLE_TEXT,
      });
      setPreview(prev);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex gap-2">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && void tryIt()}
          placeholder="Es. «mappa con poche parole e frecce»"
          className="min-h-11 flex-1 rounded-xl border border-line bg-paper px-3 text-sm"
        />
        <Button variant="primary" className="min-h-11 px-4 text-sm" onClick={() => void tryIt()} disabled={busy || !text.trim() || !isBackendConfigured()}>
          {busy ? '…' : 'Prova'}
        </Button>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {QUICK_ASKS.map((q) => (
          <button
            key={q}
            type="button"
            onClick={() => setText((t) => (t ? `${t}, ${q}` : q))}
            className="rounded-full border border-line bg-paper px-2.5 py-1 text-xs text-ink-soft hover:bg-surface-2 hover:text-ink"
          >
            + {q}
          </button>
        ))}
      </div>
      {error && <p className="text-sm text-danger">{error}</p>}
      {answer && preview && (
        <div className="flex flex-col gap-3 rounded-2xl border border-accent/50 bg-paper p-3">
          <div className="flex items-center justify-between">
            <span className="text-sm font-bold">{getSchemaType(answer.schemaType).name}</span>
            <Button
              variant="primary"
              className="min-h-9 px-3.5 py-1 text-xs"
              onClick={() => onChoose({ schemaType: answer.schemaType, styleNotes: answer.styleNotes, description: `Descritto da te: «${text.trim()}»` })}
            >
              Usa questo ✓
            </Button>
          </div>
          <SchemaView schema={preview.schema} readOnly canvasHeight={240} />
        </div>
      )}
    </div>
  );
}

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
