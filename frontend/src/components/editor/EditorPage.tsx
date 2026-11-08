/**
 * PAGINA EDITOR: carica lo schema e mostra la vista scelta.
 * Tutte e 3 le viste lavorano sullo STESSO schema: cambiare vista è istantaneo.
 */
import { useEffect, useState } from 'react';
import { GRANULARITY_LABELS, GRANULARITY_LEVELS, type Granularity, type ViewType } from '../../domain/study-schema';
import type { SchemaDiff } from '../../domain/style-dna';
import { useSchemaEditor, type SaveStatus } from '../../hooks/useSchemaEditor';
import { useSettings } from '../../hooks/useSettings';
import { navigate } from '../../hooks/useHashRoute';
import { calculateDiff, applyDiffToProfile } from '../../services/diff-calculator';
import { revealAll, setActiveView, setGlobalGranularity, setTitle } from '../../services/schema-service';
import { styleProfileRepository } from '../../repositories/style-repository';
import { EditableText } from '../common/EditableText';
import { Button, Toast } from '../common/ui';
import { DiffFeedbackModal } from '../style-trainer/DiffFeedbackModal';
import { CaviardageView } from '../views/CaviardageView';
import { ConceptGraphView } from '../views/ConceptGraphView';
import { MariaGridView } from '../views/MariaGridView';

const VIEWS: { value: ViewType; label: string; icon: string }[] = [
  { value: 'maria_grid', label: 'Griglia', icon: '▦' },
  { value: 'caviardage', label: 'Caviardage', icon: '✎' },
  { value: 'concept_graph', label: 'Mappa', icon: '⬡' },
];

const SAVE_LABEL: Record<SaveStatus, string> = {
  saved: '✓ Salvato sul dispositivo',
  saving: 'Salvataggio…',
  unsaved: 'Modifiche in corso…',
  error: '⚠ Errore di salvataggio',
};

export function EditorPage({ schemaId }: { schemaId: string }) {
  const { editor, notFound } = useSchemaEditor(schemaId);
  const { settings, updateSettings } = useSettings();
  const [feedback, setFeedback] = useState<{ diff: SchemaDiff; learned: string[]; profileName: string } | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Scorciatoie da tastiera: Ctrl+Z annulla, Ctrl+Y / Ctrl+Maiusc+Z ripristina
  useEffect(() => {
    if (!editor) return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (target.tagName === 'TEXTAREA' || target.tagName === 'INPUT') return;
      if (!(e.ctrlKey || e.metaKey)) return;
      if (e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        editor.undo();
      } else if (e.key.toLowerCase() === 'y' || (e.key.toLowerCase() === 'z' && e.shiftKey)) {
        e.preventDefault();
        editor.redo();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [editor]);

  if (notFound) {
    return (
      <div className="mx-auto max-w-xl py-16 text-center">
        <p className="mb-4 text-xl">Questo schema non esiste più sul dispositivo.</p>
        <Button variant="primary" onClick={() => navigate({ page: 'library' })}>
          Torna ai miei schemi
        </Button>
      </div>
    );
  }
  if (!editor) return <p className="py-16 text-center text-ink-soft">Caricamento…</p>;

  const { schema, apply } = editor;
  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3000);
  };

  /** "Salva e aggiorna il mio stile": calcola il diff e aggiorna lo Style DNA locale. */
  const learnFromChanges = async () => {
    await editor.flush();
    const diff = calculateDiff(editor.initialAiSchema, schema);
    if (diff.totalChanges === 0) {
      showToast('Nessuna modifica rispetto alla proposta: niente di nuovo da imparare.');
      return;
    }
    await styleProfileRepository.ensureDefaults();
    const profileId = schema.styleProfileId ?? 'style_maria_v1';
    const profile = (await styleProfileRepository.get(profileId)) ?? (await styleProfileRepository.get('style_maria_v1'));
    if (!profile) return;
    const { profile: updated, learned } = applyDiffToProfile(profile, diff, schema);
    await styleProfileRepository.save(updated);
    // TODO (quando il backend è pronto): inviare anche a POST /api/learn-from-diff
    await editor.rebaseInitial();
    setFeedback({ diff, learned, profileName: updated.name });
  };

  const levelIndex = GRANULARITY_LEVELS.indexOf(schema.defaultGranularity);

  return (
    <div className="flex flex-col gap-4">
      {/* Titolo + stato salvataggio */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 flex-1">
          <EditableText label="Titolo dello schema" value={schema.title} onSave={(v) => v && apply(setTitle(v))} className="text-2xl font-semibold" />
        </div>
        <span className={`text-sm ${editor.saveStatus === 'error' ? 'text-danger' : 'text-ink-soft'}`} aria-live="polite">
          {SAVE_LABEL[editor.saveStatus]}
        </span>
      </div>

      {/* Barra strumenti */}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3 rounded-xl border border-line bg-surface px-4 py-3">
        {/* Scelta vista */}
        <div role="tablist" aria-label="Vista dello schema" className="inline-flex rounded-lg border border-line bg-surface-2 p-1">
          {VIEWS.map((v) => (
            <button
              key={v.value}
              role="tab"
              type="button"
              aria-selected={schema.activeView === v.value}
              onClick={() => apply(setActiveView(v.value), { history: false })}
              className={`rounded-md px-3 py-1.5 font-semibold ${schema.activeView === v.value ? 'bg-accent text-accent-ink' : 'text-ink hover:bg-surface'}`}
            >
              <span aria-hidden="true">{v.icon}</span> {v.label}
            </button>
          ))}
        </div>

        {/* Slider globale di granularità (Zoom semantico) */}
        {schema.activeView !== 'caviardage' && (
          <div className="flex items-center gap-3">
            <label htmlFor="granularity" className="font-semibold">
              Testo:
            </label>
            <input
              id="granularity"
              type="range"
              min={0}
              max={2}
              step={1}
              value={levelIndex}
              onChange={(e) => apply(setGlobalGranularity(GRANULARITY_LEVELS[Number(e.target.value)] as Granularity))}
              aria-valuetext={GRANULARITY_LABELS[schema.defaultGranularity]}
              className="w-28 accent-accent"
            />
            <span className="w-32 whitespace-nowrap text-sm">{GRANULARITY_LABELS[schema.defaultGranularity]}</span>
          </div>
        )}

        {/* Studio Attivo */}
        {schema.activeView !== 'caviardage' && (
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex cursor-pointer items-center gap-2 font-semibold">
              <input
                type="checkbox"
                className="h-5 w-5 accent-accent"
                checked={settings.activeStudyMode}
                onChange={(e) => updateSettings({ activeStudyMode: e.target.checked })}
              />
              Studio Attivo
            </label>
            {settings.activeStudyMode && (
              <>
                <Button className="min-h-9 px-3 py-1 text-sm" onClick={() => apply(revealAll(true), { history: false })}>
                  Svela tutto
                </Button>
                <Button className="min-h-9 px-3 py-1 text-sm" onClick={() => apply(revealAll(false), { history: false })}>
                  Nascondi tutto
                </Button>
              </>
            )}
          </div>
        )}

        <div className="ml-auto flex flex-wrap items-center gap-2">
          <Button variant="ghost" onClick={editor.undo} disabled={!editor.canUndo} aria-label="Annulla" title="Annulla (Ctrl+Z)">
            ↶ Annulla
          </Button>
          <Button variant="ghost" onClick={editor.redo} disabled={!editor.canRedo} aria-label="Ripristina" title="Ripristina (Ctrl+Y)">
            ↷ Ripristina
          </Button>
          <Button variant="primary" onClick={learnFromChanges} title="Confronta con la proposta iniziale e aggiorna il tuo profilo di stile">
            Salva e aggiorna il mio stile
          </Button>
        </div>
      </div>

      {/* Vista attiva */}
      {schema.activeView === 'maria_grid' && <MariaGridView schema={schema} apply={apply} activeStudyMode={settings.activeStudyMode} />}
      {schema.activeView === 'caviardage' && <CaviardageView schema={schema} apply={apply} activeStudyMode={settings.activeStudyMode} />}
      {schema.activeView === 'concept_graph' && <ConceptGraphView schema={schema} apply={apply} activeStudyMode={settings.activeStudyMode} />}

      {feedback && <DiffFeedbackModal {...feedback} onClose={() => setFeedback(null)} />}
      <Toast message={toast} />
    </div>
  );
}
