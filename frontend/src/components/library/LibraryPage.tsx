/**
 * I MIEI SCHEMI — ARCHIVIO VISIVO A TUTTO SCHERMO
 * -----------------------------------------------
 * Si apre direttamente dall'icona cartella sulla barra sinistra (niente cassetto a colonna):
 *  - 3 sezioni pulite a tab: Schemi · Chat · PDF (tutto l'archivio in un unico posto ordinato).
 *  - Anteprima visiva reale su ogni card per riconoscere uno schema a colpo d'occhio.
 *  - Stellina Preferiti (★/☆), filtri per materia (inclusa "Senza materia") e ricerca testuale.
 *  - Personalizzazione colore delle materie e pulsante "✦ Riusa questo stile" su ogni schema.
 *  - Modalità "⊕ Unisci schemi" per fondere più schemi dello stesso tipo in uno solo.
 *  - Zero gergo tecnico ("JSON" → "Importa schema" / "Salva file").
 */
import { useLiveQuery } from 'dexie-react-hooks';
import { useRef, useState } from 'react';
import { getSchemaType } from '../../domain/catalog';
import { createStyleProfile } from '../../domain/style-dna';
import { parseStudySchema } from '../../domain/study-schema';
import { NO_SUBJECT, SUBJECT_COLORS } from '../../domain/subject';
import { useChat } from '../../hooks/useChat';
import { navigate, type LibraryTab } from '../../hooks/useHashRoute';
import { useSettings } from '../../hooks/useSettings';
import type { SchemaRecord } from '../../repositories/db';
import { conversationRepository } from '../../repositories/conversation-repository';
import { documentRepository } from '../../repositories/document-repository';
import { schemaRepository } from '../../repositories/schema-repository';
import { styleProfileRepository } from '../../repositories/style-repository';
import { subjectRepository } from '../../repositories/subject-repository';
import { installDemoSchema } from '../../services/demo-loader';
import { mergeSchemas, newId } from '../../services/schema-ops';
import { SchemaPreview } from '../chat/ChatPage';
import { IconChat, IconDownload, IconFileText, IconPlus, IconSpark, IconTrash } from '../common/Icons';
import { MariaMascot, useMascotMode } from '../common/MariaMascot';
import { SubjectPicker } from '../common/SubjectPicker';
import { Button, Card, Modal, Toast } from '../common/ui';
import { TypeGallery } from './TypeGallery';

const ORIGIN_LABEL: Record<SchemaRecord['origin'], string> = {
  demo: 'Esempio',
  offline_draft: 'Fatto a mano',
  ai: 'Con AI',
  import: 'Importato',
};

/** Raccolte di schemi (stesso testo diviso in sezioni), ciascuna ordinata per sezione. */
function groupCollections(records: SchemaRecord[]): [string, SchemaRecord[]][] {
  const groups = new Map<string, SchemaRecord[]>();
  for (const r of records) {
    const c = r.current.collection;
    if (c) groups.set(c.id, [...(groups.get(c.id) ?? []), r]);
  }
  return [...groups.entries()].map(([id, g]) => [id, g.sort((a, b) => a.current.collection!.index - b.current.collection!.index)]);
}

const formatDate = (iso: string) => new Date(iso).toLocaleString('it-IT', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

export function LibraryPage({ subjectId, initialTab = 'schemi' }: { subjectId?: string; initialTab?: LibraryTab }) {
  const allSchemas = useLiveQuery(() => schemaRepository.list(), []);
  const subjects = useLiveQuery(() => subjectRepository.list(), []);
  const documents = useLiveQuery(() => documentRepository.list(), []) ?? [];
  const conversations = useLiveQuery(() => conversationRepository.list(), []) ?? [];
  const trashedCount = useLiveQuery(async () => (await conversationRepository.listDeleted()).length, []) ?? 0;
  const profiles = useLiveQuery(() => styleProfileRepository.list(), []) ?? [];
  const { remove: removeChat } = useChat();
  const { updateSettings } = useSettings();
  const { pick } = useMascotMode();

  const [tab, setTab] = useState<LibraryTab>(subjectId ? 'schemi' : initialTab);
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [query, setQuery] = useState('');
  const [showGallery, setShowGallery] = useState(false);
  const [mergeMode, setMergeMode] = useState(false);
  const [mergeIds, setMergeIds] = useState<string[]>([]);
  const [mergeModalOpen, setMergeModalOpen] = useState(false);
  const [mergeTitle, setMergeTitle] = useState('');
  const [newSubjectOpen, setNewSubjectOpen] = useState(false);
  const [newSubjectName, setNewSubjectName] = useState('');
  const [newSubjectColor, setNewSubjectColor] = useState<string>(SUBJECT_COLORS[0].hex);
  const [colorPickerOpen, setColorPickerOpen] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 4000);
  };

  const subject = subjects?.find((x) => x.id === subjectId);
  const subjectNotFound = !!subjectId && subjectId !== NO_SUBJECT && subjects !== undefined && !subject;
  const known = (id?: string) => !!id && !!subjects?.some((x) => x.id === id);

  const withoutSubjectCount =
    allSchemas && subjects ? allSchemas.filter((r) => !known(r.subjectId)).length : 0;

  const baseSchemas =
    allSchemas && subjects
      ? allSchemas.filter((r) => (!subjectId ? true : subjectId === NO_SUBJECT ? !known(r.subjectId) : r.subjectId === subjectId))
      : undefined;

  const favoriteCount = baseSchemas?.filter((r) => r.favorite).length ?? 0;

  const schemas = baseSchemas
    ?.filter((r) => (!onlyFavorites || !!r.favorite))
    .filter((r) => {
      const q = query.trim().toLowerCase();
      if (!q) return true;
      return r.title.toLowerCase().includes(q) || getSchemaType(r.current.schemaType).name.toLowerCase().includes(q);
    })
    .sort((a, b) => Number(!!b.favorite) - Number(!!a.favorite));

  const filteredChats = conversations.filter((c) => {
    const q = query.trim().toLowerCase();
    return !q || c.title.toLowerCase().includes(q);
  });

  const inSubject = subject ? subject.id : undefined;
  const title =
    subjectId === NO_SUBJECT
      ? 'Senza materia'
      : subject
        ? subject.name
        : subjectNotFound
          ? 'Materia non trovata'
          : 'I miei schemi';

  const openDemo = async () => navigate({ page: 'editor', schemaId: await installDemoSchema() });

  const importSchemaFile = async (file: File) => {
    try {
      const parsed = parseStudySchema(JSON.parse(await file.text()));
      if (!parsed.ok) return showToast(parsed.error);
      const exists = await schemaRepository.get(parsed.schema.id);
      const schema = exists ? { ...parsed.schema, id: newId('schema') } : parsed.schema;
      await schemaRepository.create(schema, 'import', inSubject);
      navigate({ page: 'editor', schemaId: schema.id });
    } catch {
      showToast('Questo file non è uno schema valido di marIA.');
    }
  };

  const exportSchemaFile = (record: SchemaRecord) => {
    const blob = new Blob([JSON.stringify(record.current, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${record.title.replace(/[^\p{L}\p{N}]+/gu, '_')}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const reuseStyleOf = async (record: SchemaRecord) => {
    const typeId = record.current.schemaType;
    const typeName = getSchemaType(typeId).name;
    let target =
      (record.current.styleProfileId ? profiles.find((p) => p.id === record.current.styleProfileId && p.schemaType === typeId) : undefined) ??
      profiles.find((p) => p.schemaType === typeId);
    if (!target) {
      target = { ...createStyleProfile(`${typeName} (${record.title.slice(0, 24)})`), schemaType: typeId };
      await styleProfileRepository.save(target);
    }
    await styleProfileRepository.setActive(target.id);
    updateSettings({ lastSubjectId: record.subjectId });
    navigate({ page: 'chat' });
  };

  const newInSubject = () => {
    updateSettings({ lastSubjectId: inSubject });
    navigate({ page: 'chat' });
  };

  const renameSubject = async () => {
    if (!subject) return;
    const name = window.prompt('Nuovo nome della materia:', subject.name)?.trim();
    if (name) await subjectRepository.save({ ...subject, name });
  };

  const deleteSubject = async () => {
    if (!subject) return;
    if (!window.confirm(`Eliminare la materia "${subject.name}"? I suoi schemi non vengono cancellati: passano in "Senza materia".`)) return;
    await subjectRepository.delete(subject.id);
    navigate({ page: 'library' });
  };

  const deleteSchema = async (record: SchemaRecord) => {
    if (window.confirm(`Eliminare lo schema "${record.title}"? L'operazione non si può annullare.`)) {
      await schemaRepository.delete(record.id);
      setMergeIds((ids) => ids.filter((id) => id !== record.id));
    }
  };

  const createSubjectQuick = async () => {
    const clean = newSubjectName.trim();
    if (!clean) return;
    const created = await subjectRepository.create(clean);
    if (newSubjectColor && newSubjectColor !== created.color) {
      await subjectRepository.save({ ...created, color: newSubjectColor });
    }
    setNewSubjectName('');
    setNewSubjectOpen(false);
    navigate({ page: 'library', subjectId: created.id });
  };

  const mergeRecords = (allSchemas ?? []).filter((r) => mergeIds.includes(r.id));
  const mergeType = mergeRecords[0]?.current.schemaType;

  const toggleMergePick = (record: SchemaRecord) => {
    if (mergeIds.includes(record.id)) {
      setMergeIds((prev) => prev.filter((id) => id !== record.id));
      return;
    }
    if (mergeType && record.current.schemaType !== mergeType) {
      showToast(`Puoi unire solo schemi dello stesso tipo (${getSchemaType(mergeType).name}).`);
      return;
    }
    setMergeIds((prev) => [...prev, record.id]);
  };

  const openMergeConfirm = () => {
    if (mergeRecords.length < 2) return;
    setMergeTitle(`${mergeRecords[0].title} + ${mergeRecords[1].title}`.slice(0, 60));
    setMergeModalOpen(true);
  };

  const runMerge = async () => {
    if (mergeRecords.length < 2) return;
    const ordered = mergeIds.map((id) => mergeRecords.find((r) => r.id === id)!).filter(Boolean);
    const merged = mergeSchemas(
      ordered.map((r) => r.current),
      mergeTitle,
    );
    await schemaRepository.create(merged, 'ai', ordered[0].subjectId);
    setMergeModalOpen(false);
    setMergeMode(false);
    setMergeIds([]);
    navigate({ page: 'editor', schemaId: merged.id });
  };

  const subjectOf = (id?: string) => subjects?.find((s) => s.id === id);

  if (subjectNotFound) {
    return (
      <div className="mx-auto max-w-xl py-16 text-center">
        <h1 className="mb-2 text-2xl font-bold">Questa materia non esiste più</h1>
        <p className="mb-5 text-ink-soft">Gli schemi che erano qui non sono andati persi: li ritrovi tra tutti i tuoi schemi.</p>
        <Button variant="primary" onClick={() => navigate({ page: 'library' })}>
          Torna a «I miei schemi»
        </Button>
      </div>
    );
  }

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-6">
      <header className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            {subject && (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setColorPickerOpen((v) => !v)}
                  aria-label="Cambia il colore della materia"
                  title="Cambia il colore della materia"
                  className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-line bg-surface hover:border-accent"
                >
                  <span className="h-4 w-4 rounded-full" style={{ background: subject.color }} />
                </button>
                {colorPickerOpen && (
                  <>
                    <div className="fixed inset-0 z-20" onClick={() => setColorPickerOpen(false)} />
                    <div className="absolute left-0 z-30 mt-2 flex gap-2 rounded-2xl border border-line bg-surface p-2.5 shadow-xl">
                      {SUBJECT_COLORS.map((c) => (
                        <button
                          key={c.hex}
                          type="button"
                          aria-label={c.label}
                          onClick={async () => {
                            await subjectRepository.save({ ...subject, color: c.hex });
                            setColorPickerOpen(false);
                          }}
                          className={`h-7 w-7 rounded-full ${subject.color === c.hex ? 'ring-2 ring-ink ring-offset-2 ring-offset-surface' : ''}`}
                          style={{ background: c.hex }}
                        />
                      ))}
                    </div>
                  </>
                )}
              </div>
            )}
            <h1 className="text-3xl font-bold">{title}</h1>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button variant="primary" onClick={newInSubject}>
              <IconPlus size={16} /> {subject ? 'Nuovo schema qui' : 'Nuovo schema'}
            </Button>
            {tab === 'schemi' && (
              <>
                <Button onClick={() => navigate({ page: 'import' })}>
                  <IconFileText size={16} /> Scegli pagine PDF
                </Button>
                <Button onClick={() => fileInput.current?.click()}>⬆ Importa schema</Button>
                {(baseSchemas?.length ?? 0) >= 2 && (
                  <Button
                    variant={mergeMode ? 'primary' : 'secondary'}
                    onClick={() => {
                      setMergeMode((v) => !v);
                      setMergeIds([]);
                    }}
                  >
                    {mergeMode ? 'Esci da Unisci' : '⊕ Unisci schemi'}
                  </Button>
                )}
                {!subjectId && <Button onClick={openDemo}>Esempio</Button>}
              </>
            )}
            {subject && (
              <>
                <Button onClick={() => void renameSubject()}>Rinomina</Button>
                <Button variant="danger" onClick={() => void deleteSubject()}>
                  Elimina materia
                </Button>
              </>
            )}
            <input
              ref={fileInput}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void importSchemaFile(f);
                e.target.value = '';
              }}
            />
          </div>
        </div>

        {/* Tab principali dell'archivio a tutto schermo: Schemi · Chat · PDF */}
        {!subjectId && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-3">
            <div role="tablist" aria-label="Sezioni dell'archivio" className="inline-flex rounded-xl border border-line bg-surface p-1">
              {(
                [
                  ['schemi', `Schemi (${allSchemas?.length ?? 0})`],
                  ['chat', `Chat (${conversations.length})`],
                  ['pdf', `PDF (${documents.length})`],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={tab === key}
                  onClick={() => {
                    setTab(key);
                    setMergeMode(false);
                    setMergeIds([]);
                  }}
                  className={`rounded-lg px-4 py-1.5 text-sm font-semibold transition-colors ${
                    tab === key ? 'bg-accent text-accent-ink shadow-xs' : 'text-ink-soft hover:text-ink'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={tab === 'chat' ? 'Cerca una chat…' : 'Cerca uno schema…'}
              aria-label="Cerca nell'archivio"
              className="min-h-10 w-full rounded-full border border-line bg-surface px-4 text-sm outline-none focus:border-accent sm:w-64"
            />
          </div>
        )}

        {/* Pillole materie e preferiti (nel tab Schemi) */}
        {tab === 'schemi' && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setOnlyFavorites(false);
                navigate({ page: 'library' });
              }}
              className={`rounded-full px-3.5 py-1.5 text-sm font-semibold transition-colors ${
                !subjectId && !onlyFavorites ? 'bg-accent text-accent-ink' : 'border border-line bg-surface text-ink-soft hover:text-ink'
              }`}
            >
              Tutti ({allSchemas?.length ?? 0})
            </button>
            <button
              type="button"
              onClick={() => setOnlyFavorites((v) => !v)}
              className={`rounded-full px-3.5 py-1.5 text-sm font-semibold transition-colors ${
                onlyFavorites ? 'bg-amber-500 text-white' : 'border border-line bg-surface text-ink-soft hover:text-ink'
              }`}
            >
              ★ Preferiti ({favoriteCount})
            </button>
            {subjects?.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => {
                  setOnlyFavorites(false);
                  navigate({ page: 'library', subjectId: s.id });
                }}
                className={`inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-sm font-semibold transition-colors ${
                  subjectId === s.id ? 'bg-accent text-accent-ink' : 'border border-line bg-surface text-ink-soft hover:text-ink'
                }`}
              >
                <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full" style={{ background: subjectId === s.id ? 'currentColor' : s.color }} />
                {s.name}
              </button>
            ))}
            {withoutSubjectCount > 0 && (
              <button
                type="button"
                onClick={() => {
                  setOnlyFavorites(false);
                  navigate({ page: 'library', subjectId: NO_SUBJECT });
                }}
                className={`rounded-full px-3.5 py-1.5 text-sm font-semibold transition-colors ${
                  subjectId === NO_SUBJECT ? 'bg-accent text-accent-ink' : 'border border-line bg-surface text-ink-soft hover:text-ink'
                }`}
              >
                Senza materia ({withoutSubjectCount})
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setNewSubjectColor(SUBJECT_COLORS[(subjects?.length ?? 0) % SUBJECT_COLORS.length].hex);
                setNewSubjectOpen(true);
              }}
              className="rounded-full border border-dashed border-line bg-paper px-3 py-1.5 text-sm font-semibold text-accent hover:bg-surface"
            >
              + Nuova materia
            </button>
          </div>
        )}

        {mergeMode && tab === 'schemi' && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-accent bg-accent-soft px-4 py-3 text-sm">
            <div>
              <p className="font-bold text-accent">Modalità Unisci schemi</p>
              <p className="text-ink-soft">
                {mergeType
                  ? `Hai scelto ${mergeIds.length} schemi (${getSchemaType(mergeType).name}). Tocca altri schemi dello stesso tipo da aggiungere in coda.`
                  : 'Tocca 2 o più schemi dello stesso tipo per fonderli in un unico schema.'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Button variant="secondary" className="min-h-9 px-3 text-sm" onClick={() => (setMergeMode(false), setMergeIds([]))}>
                Annulla
              </Button>
              <Button variant="primary" className="min-h-9 px-4 text-sm" disabled={mergeIds.length < 2} onClick={openMergeConfirm}>
                Unisci {mergeIds.length} schemi →
              </Button>
            </div>
          </div>
        )}
      </header>

      {/* TAB 1: SCHEMI */}
      {tab === 'schemi' && (
        <>
          <section aria-labelledby="schemi-title">
            <h2 id="schemi-title" className="sr-only">
              Schemi salvati
            </h2>
            {schemas === undefined ? (
              <p className="text-ink-soft">Caricamento…</p>
            ) : schemas.length === 0 ? (
              <Card className="flex flex-col items-center gap-3 py-12 text-center">
                <MariaMascot mood="affamata" size="lg" animate="float" />
                <p className="text-xl font-semibold">
                  {onlyFavorites
                    ? 'Non hai ancora nessun preferito.'
                    : query.trim()
                      ? 'Nessuno schema corrisponde alla ricerca.'
                      : subjectId
                        ? pick('marIA ha fame di appunti anche qui!', 'Qui non c’è ancora nessuno schema.')
                        : pick('marIA ha fame di appunti! Qui è ancora tutto vuoto.', 'Non hai ancora nessuno schema.')}
                </p>
                <p className="text-ink-soft">
                  {onlyFavorites
                    ? 'Tocca la stellina ☆ su uno schema per tenerlo subito a portata di mano.'
                    : 'Incolla un testo o allega un PDF nella chat: lo schema arriverà qui con la sua anteprima visiva.'}
                </p>
              </Card>
            ) : (
              <div className="flex flex-col gap-5">
                {groupCollections(schemas).map(([id, group]) => (
                  <Card key={id} className="flex flex-col gap-2">
                    <h3 className="text-xl font-semibold">
                      <span aria-hidden="true">📚</span> {group[0].current.collection!.title}
                    </h3>
                    <p className="text-sm text-ink-soft">
                      {group.length} {group.length === 1 ? 'schema' : 'schemi'} su {group[0].current.collection!.total} sezioni del testo
                    </p>
                    <ol className="flex flex-col gap-1">
                      {group.map((s) => (
                        <li key={s.id} className="flex flex-wrap items-center gap-2 rounded-lg px-2 py-1 hover:bg-surface-2">
                          <span className="w-8 text-right text-ink-soft">{s.current.collection!.index}.</span>
                          <button
                            type="button"
                            className="flex-1 text-left font-semibold hover:underline"
                            onClick={() => navigate({ page: 'editor', schemaId: s.id })}
                          >
                            {s.title.replace(`${s.current.collection!.title} – `, '')}
                          </button>
                          <Button variant="danger" className="min-h-8 px-2 py-0.5 text-sm" onClick={() => deleteSchema(s)}>
                            Elimina
                          </Button>
                        </li>
                      ))}
                    </ol>
                  </Card>
                ))}

                <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                  {schemas
                    .filter((s) => !s.current.collection)
                    .map((s) => {
                      const typeInfo = getSchemaType(s.current.schemaType);
                      const subj = subjectOf(s.subjectId);
                      const pickedIndex = mergeIds.indexOf(s.id);
                      const incompatible = mergeMode && !!mergeType && s.current.schemaType !== mergeType;
                      return (
                        <li key={s.id}>
                          <Card
                            className={`flex h-full flex-col gap-3 p-4 transition-all ${
                              pickedIndex >= 0
                                ? 'border-2 border-accent ring-2 ring-accent/30'
                                : incompatible
                                  ? 'opacity-45'
                                  : 'hover:border-accent/50'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0 flex-1">
                                <button
                                  type="button"
                                  onClick={() => (mergeMode ? toggleMergePick(s) : navigate({ page: 'editor', schemaId: s.id }))}
                                  className="block max-w-full text-left"
                                >
                                  <h3 className="truncate text-lg font-bold hover:text-accent hover:underline">{s.title}</h3>
                                </button>
                                <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-ink-soft">
                                  <span className="rounded-full bg-paper px-2 py-0.5 font-semibold text-ink">
                                    {typeInfo.icon} {typeInfo.name}
                                  </span>
                                  {subj && (
                                    <span className="inline-flex items-center gap-1 rounded-full bg-paper px-2 py-0.5 font-medium">
                                      <span aria-hidden="true" className="h-2 w-2 rounded-full" style={{ background: subj.color }} />
                                      {subj.name}
                                    </span>
                                  )}
                                  <span>· {ORIGIN_LABEL[s.origin]}</span>
                                </div>
                              </div>

                              {mergeMode ? (
                                <button
                                  type="button"
                                  disabled={incompatible}
                                  onClick={() => toggleMergePick(s)}
                                  aria-label={pickedIndex >= 0 ? `Togli ${s.title} dall'unione` : `Aggiungi ${s.title} all'unione`}
                                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 text-sm font-bold ${
                                    pickedIndex >= 0 ? 'border-accent bg-accent text-accent-ink' : 'border-line bg-paper text-ink-soft'
                                  }`}
                                >
                                  {pickedIndex >= 0 ? pickedIndex + 1 : '+'}
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => void schemaRepository.toggleFavorite(s.id)}
                                  aria-label={s.favorite ? `Togli ${s.title} dai preferiti` : `Metti ${s.title} nei preferiti`}
                                  aria-pressed={!!s.favorite}
                                  title={s.favorite ? 'Togli dai preferiti' : 'Aggiungi ai preferiti'}
                                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xl transition-colors hover:bg-surface-2 ${
                                    s.favorite ? 'text-amber-500' : 'text-ink-soft/60 hover:text-amber-500'
                                  }`}
                                >
                                  {s.favorite ? '★' : '☆'}
                                </button>
                              )}
                            </div>

                            <button
                              type="button"
                              onClick={() => (mergeMode ? toggleMergePick(s) : navigate({ page: 'editor', schemaId: s.id }))}
                              aria-label={`Apri anteprima di ${s.title}`}
                              className="block w-full overflow-hidden rounded-xl border border-line bg-paper text-left transition-opacity hover:opacity-95"
                            >
                              <SchemaPreview schema={s.current} height={175} />
                            </button>

                            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-soft">
                              <span>
                                {s.current.elements.length} elementi · {formatDate(s.updatedAt)}
                              </span>
                              {!mergeMode && (
                                <SubjectPicker
                                  id={`materia-${s.id}`}
                                  label={`Materia di ${s.title}`}
                                  value={s.subjectId}
                                  onChange={(id) => void schemaRepository.setSubject(s.id, id)}
                                  className="text-xs"
                                />
                              )}
                            </div>

                            {!mergeMode && (
                              <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-line/60 pt-2.5">
                                <Button variant="primary" className="min-h-9 px-3 py-1 text-sm" onClick={() => navigate({ page: 'editor', schemaId: s.id })}>
                                  Apri
                                </Button>
                                <Button
                                  variant="secondary"
                                  className="min-h-9 px-3 py-1 text-sm text-accent"
                                  onClick={() => void reuseStyleOf(s)}
                                  title={`Crea un nuovo schema usando lo stile di «${s.title}» (${typeInfo.name})`}
                                >
                                  <IconSpark size={14} /> Riusa questo stile
                                </Button>
                                <div className="ml-auto flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => exportSchemaFile(s)}
                                    title="Salva file per portarlo su un altro dispositivo"
                                    aria-label={`Salva su file ${s.title}`}
                                    className="flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-paper text-ink-soft hover:bg-surface-2 hover:text-ink"
                                  >
                                    <IconDownload size={15} />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => void deleteSchema(s)}
                                    title="Elimina schema"
                                    aria-label={`Elimina ${s.title}`}
                                    className="flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-paper text-danger hover:bg-surface-2"
                                  >
                                    <IconTrash size={15} />
                                  </button>
                                </div>
                              </div>
                            )}
                          </Card>
                        </li>
                      );
                    })}
                </ul>
              </div>
            )}
          </section>

          {!subjectId && (
            <section className="border-t border-line pt-4">
              <button
                type="button"
                onClick={() => setShowGallery((v) => !v)}
                aria-expanded={showGallery}
                className="flex w-full items-center justify-between rounded-2xl border border-line bg-surface px-5 py-3.5 text-left font-semibold hover:bg-surface-2"
              >
                <span>Esplora tutti i 17 formati di schema con esempi</span>
                <span className="text-sm text-accent">{showGallery ? 'Nascondi ▴' : 'Mostra ▾'}</span>
              </button>
              {showGallery && (
                <div className="mt-4">
                  <TypeGallery />
                </div>
              )}
            </section>
          )}
        </>
      )}

      {/* TAB 2: CHAT */}
      {tab === 'chat' && (
        <section aria-label="Conversazioni salvate" className="flex flex-col gap-3">
          {trashedCount > 0 && (
            <div className="flex items-center justify-between rounded-xl border border-line bg-surface px-4 py-2.5 text-sm">
              <span className="text-ink-soft">
                Hai <strong>{trashedCount}</strong> {trashedCount === 1 ? 'conversazione' : 'conversazioni'} nel Cestino.
              </span>
              <button type="button" onClick={() => navigate({ page: 'trash' })} className="font-semibold text-accent hover:underline">
                Apri Cestino →
              </button>
            </div>
          )}
          {filteredChats.length === 0 ? (
            <Card className="py-12 text-center">
              <p className="mb-2 text-lg font-semibold">{query.trim() ? 'Nessuna chat trovata.' : 'Nessuna conversazione salvata.'}</p>
              <p className="text-ink-soft">Ogni volta che crei uno schema dalla home, la conversazione resta qui.</p>
            </Card>
          ) : (
            <ul className="grid gap-3 sm:grid-cols-2">
              {filteredChats.map((c) => (
                <li key={c.id}>
                  <Card className="flex items-center justify-between gap-3 p-4">
                    <button type="button" onClick={() => navigate({ page: 'chat', conversationId: c.id })} className="min-w-0 flex-1 text-left">
                      <div className="flex items-center gap-2">
                        <IconChat size={16} className="shrink-0 text-accent" />
                        <span className="truncate font-bold hover:text-accent hover:underline">{c.title}</span>
                      </div>
                      <p className="mt-1 text-xs text-ink-soft">
                        {c.messages.length} messaggi · {formatDate(c.updatedAt)}
                      </p>
                    </button>
                    <div className="flex items-center gap-1.5">
                      <Button variant="secondary" className="min-h-9 px-3 py-1 text-sm" onClick={() => navigate({ page: 'chat', conversationId: c.id })}>
                        Apri
                      </Button>
                      <button
                        type="button"
                        aria-label={`Sposta nel cestino «${c.title}»`}
                        title="Sposta nel cestino"
                        onClick={() => void removeChat(c.id)}
                        className="flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-paper text-danger hover:bg-surface-2"
                      >
                        <IconTrash size={15} />
                      </button>
                    </div>
                  </Card>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {/* TAB 3: PDF */}
      {tab === 'pdf' && (
        <section aria-label="I miei PDF" className="flex flex-col gap-3">
          {documents.length === 0 ? (
            <Card className="py-12 text-center">
              <p className="mb-2 text-lg font-semibold">Nessun PDF salvato sul dispositivo.</p>
              <p className="text-ink-soft">I PDF che carichi per creare schemi restano qui così puoi riprenderli quando vuoi.</p>
            </Card>
          ) : (
            <ul className="flex flex-col gap-2.5">
              {documents.map((d) => (
                <li key={d.id} className="flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-surface px-4 py-3.5">
                  <span className="inline-flex items-center gap-1.5 font-semibold">
                    <IconFileText size={15} className="shrink-0 text-accent" /> {d.name}
                  </span>
                  <span className="text-sm text-ink-soft">
                    {d.pageCount} pagine · {(d.sizeBytes / 1024 / 1024).toFixed(1)} MB
                  </span>
                  <div className="ml-auto flex gap-2">
                    <Button variant="primary" className="min-h-9 px-3 py-1 text-sm" onClick={() => navigate({ page: 'import', documentId: d.id })}>
                      Scegli pagine e crea schema
                    </Button>
                    <Button
                      variant="danger"
                      className="min-h-9 px-3 py-1 text-sm"
                      onClick={() => window.confirm(`Eliminare "${d.name}" dal dispositivo?`) && documentRepository.delete(d.id)}
                    >
                      Elimina
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {mergeModalOpen && (
        <Modal title="Unisci gli schemi scelti" onClose={() => setMergeModalOpen(false)}>
          <p className="text-sm text-ink-soft">
            Verrà creato un nuovo schema unico che unisce <strong>{mergeIds.length} schemi</strong> in ordine, lasciando intatti quelli originali.
          </p>
          <label className="flex flex-col gap-1.5 text-sm font-semibold">
            Titolo del nuovo schema unito
            <input
              autoFocus
              value={mergeTitle}
              onChange={(e) => setMergeTitle(e.target.value)}
              className="min-h-10 rounded-xl border border-line bg-paper px-3 font-normal outline-none focus:border-accent"
            />
          </label>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setMergeModalOpen(false)}>
              Annulla
            </Button>
            <Button variant="primary" onClick={() => void runMerge()}>
              Crea schema unito →
            </Button>
          </div>
        </Modal>
      )}

      {newSubjectOpen && (
        <Modal title="Nuova materia" onClose={() => setNewSubjectOpen(false)}>
          <form
            className="flex flex-col gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              void createSubjectQuick();
            }}
          >
            <label className="flex flex-col gap-1.5 text-sm font-semibold">
              Nome della materia (es. Storia della Musica, Letteratura)
              <input
                autoFocus
                value={newSubjectName}
                onChange={(e) => setNewSubjectName(e.target.value)}
                placeholder="Scrivi il nome…"
                className="min-h-10 rounded-xl border border-line bg-paper px-3 font-normal outline-none focus:border-accent"
              />
            </label>
            <div className="flex flex-col gap-1.5">
              <span className="text-sm font-semibold">Colore</span>
              <div className="flex flex-wrap gap-2">
                {SUBJECT_COLORS.map((c) => (
                  <button
                    key={c.hex}
                    type="button"
                    aria-label={c.label}
                    onClick={() => setNewSubjectColor(c.hex)}
                    className={`h-8 w-8 rounded-full ${newSubjectColor === c.hex ? 'ring-2 ring-ink ring-offset-2 ring-offset-surface' : ''}`}
                    style={{ background: c.hex }}
                  />
                ))}
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setNewSubjectOpen(false)}>
                Annulla
              </Button>
              <Button type="submit" variant="primary" disabled={!newSubjectName.trim()}>
                Crea materia
              </Button>
            </div>
          </form>
        </Modal>
      )}

      <Toast message={toast} />
    </div>
  );
}
