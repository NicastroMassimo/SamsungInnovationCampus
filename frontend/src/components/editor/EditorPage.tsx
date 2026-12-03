/**
 * PAGINA EDITOR (semplificata e pulita)
 * -------------------------------------
 * - Testo originale SEMPRE A SINISTRA (con la × di chiusura integrata nella sua intestazione)
 *   e Schema SEMPRE A DESTRA.
 * - Una sola barra superiore pulita (eliminato il badge "Bozza dell'AI" e i controlli ridondanti).
 * - Pulsanti Annulla (indietro) e Ripristina (avanti) SEMPRE accessibili in tutte le varianti.
 * - Nella Variante C ("Focus Full-Screen") si apre subito a schermo intero, con un tasto chiaro
 *   "Esci da schermo intero".
 * - Nel menu Scarica: "JSON (importare / esportare nell'app)".
 */
import { useLiveQuery } from 'dexie-react-hooks';
import { useCallback, useEffect, useRef, useState } from 'react';
import { generateSchema, isBackendConfigured, learnFromCorrection } from '../../api/backend-client';
import { getSchemaType } from '../../domain/catalog';
import { UI_VARIANTS } from '../../domain/settings';
import { createStyleProfile, type StyleProfile } from '../../domain/style-dna';
import { navigate } from '../../hooks/useHashRoute';
import { useSchemaEditor, type SaveStatus } from '../../hooks/useSchemaEditor';
import { useSettings } from '../../hooks/useSettings';
import { schemaRepository } from '../../repositories/schema-repository';
import { styleProfileRepository } from '../../repositories/style-repository';
import { countCorrections, totalCorrections } from '../../services/correction-stats';
import { exportDocx, exportJson } from '../../services/export';
import { addChild, appendFromSchema, insertLine, newId, setBackground, setCellText, setSchemaType, setTitle, tableSize } from '../../services/schema-ops';
import { EditableText } from '../common/EditableText';
import { IconClose, IconDownload, IconExpand, IconFileText, IconPlus, IconRedo, IconShrink, IconSpark, IconUndo } from '../common/Icons';
import { SubjectPicker } from '../common/SubjectPicker';
import { Button, Modal, Toast } from '../common/ui';
import { type CanvasExporter } from '../editors/CanvasEditor';
import { BACKGROUNDS, ColorMenu } from '../editors/controls';
import { SchemaView } from '../editors/SchemaView';
import { SourcePanel } from '../editors/SourcePanel';
import { TypeChooser } from '../editors/TypePicker';
import { AppendNotesModal } from './AppendNotesModal';
import { plural } from '../../services/plural';

const SAVE_LABEL: Record<SaveStatus, string> = {
  saved: '✓ Salvato',
  saving: 'Salvataggio…',
  unsaved: 'Modifiche…',
  error: '⚠ Errore',
};

export function EditorPage({ schemaId }: { schemaId: string }) {
  const { settings, uiVariant, updateSettings } = useSettings();
  const { editor, notFound } = useSchemaEditor(schemaId);
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const [showSource, setShowSource] = useState(true);
  const subjectId = useLiveQuery(async () => (await schemaRepository.get(schemaId))?.subjectId, [schemaId]);
  const profiles = useLiveQuery(() => styleProfileRepository.list(), []) ?? [];
  const [toast, setToast] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [pendingType, setPendingType] = useState<string | null>(null);
  const [convertingType, setConvertingType] = useState(false);
  const [styleMismatch, setStyleMismatch] = useState<{ currentProfile: StyleProfile; matchingProfiles: StyleProfile[] } | null>(null);
  const [appendOpen, setAppendOpen] = useState(false);
  // Variante C: apre subito lo schema a schermo intero (sempre uscibile con il pulsante "Esci")
  const [fullScreen, setFullScreen] = useFullScreen(UI_VARIANTS[uiVariant].autoFullScreenEditor);
  const exporter = useRef<CanvasExporter | null>(null);
  const onExporterReady = useCallback((fn: CanvasExporter | null) => {
    exporter.current = fn;
  }, []);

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
  const type = getSchemaType(schema.schemaType);
  const showToast = (msg: string, ms = 4000) => {
    setToast(msg);
    setTimeout(() => setToast(null), ms);
  };

  const addFromSource = (text: string, sourceIndex: number) => {
    const input = { text, sourceIndex, origin: 'copied' as const };
    if (type.editor === 'text') apply(insertLine(focusedId ?? schema.elements[schema.elements.length - 1]?.id ?? null, input));
    else if (type.editor === 'canvas') apply(addChild(focusedId, input));
    else apply(setCellText({ row: tableSize(schema).rows, col: 0 }, text));
  };

  const linkedProfile =
    (schema.styleProfileId ? profiles.find((p) => p.id === schema.styleProfileId) : undefined) ??
    profiles.find((p) => p.id === settings.activeStyleProfileId) ??
    profiles[0];
  const isWrongStyleType = !!linkedProfile && linkedProfile.schemaType !== schema.schemaType;

  const saveCorrectionIntoProfile = async (targetProfile: StyleProfile, makeActive = false) => {
    setStyleMismatch(null);
    setBusy(true);
    try {
      await editor.flush();
      const correction = countCorrections(editor.initialAiSchema, schema);
      const updated = await learnFromCorrection(targetProfile, { ...schema, styleProfileId: targetProfile.id }, correction);
      await styleProfileRepository.save(updated);
      if (makeActive) await styleProfileRepository.setActive(updated.id);
      if (schema.styleProfileId !== updated.id) {
        apply((d) => {
          d.styleProfileId = updated.id;
        }, { history: false });
      }
      await editor.rebaseInitial();
      showToast(
        `Imparato in «${updated.name}»! ${plural(correction.added, 'aggiunta', 'aggiunte')}, ${plural(correction.removed, 'tolta', 'tolte')}, ${plural(correction.changed, 'cambiata', 'cambiate')}, ${plural(correction.moved, 'spostata', 'spostate')}.`,
        7000,
      );
    } catch (err) {
      showToast(`Non ho potuto aggiornare il tuo stile: ${(err as Error).message}`, 7000);
    } finally {
      setBusy(false);
    }
  };

  const learn = async () => {
    await editor.flush();
    const profile = (schema.styleProfileId && (await styleProfileRepository.get(schema.styleProfileId))) || (await styleProfileRepository.getActive());
    // Impossibile contaminare uno stile con uno schema di tipo diverso!
    if (profile.schemaType !== schema.schemaType) {
      const matching = (await styleProfileRepository.list()).filter((p) => p.schemaType === schema.schemaType);
      setStyleMismatch({ currentProfile: profile, matchingProfiles: matching });
      return;
    }
    const correction = countCorrections(editor.initialAiSchema, schema);
    if (totalCorrections(correction) === 0 && schema.mode === 'draft') {
      showToast('Nessuna modifica rispetto alla proposta: non c’è niente di nuovo da imparare.');
      return;
    }
    await saveCorrectionIntoProfile(profile);
  };

  const createStyleFromSchema = async () => {
    const newProfile = { ...createStyleProfile(`${type.name} (personale)`), schemaType: schema.schemaType };
    await styleProfileRepository.save(newProfile);
    await saveCorrectionIntoProfile(newProfile, true);
  };

  const copyToTypeOffline = async (nextTypeId: string) => {
    await editor.flush();
    const targetName = getSchemaType(nextTypeId).name;
    const now = new Date().toISOString();
    const copy = structuredClone(schema);
    copy.id = newId('schema');
    copy.title = `${schema.title} (${targetName})`;
    copy.createdAt = now;
    copy.updatedAt = now;
    delete copy.collection;
    setSchemaType(nextTypeId)(copy);
    // Se esiste uno stile dello stesso tipo lo colleghiamo, altrimenti lo stacchiamo dallo stile vecchio
    const matching = profiles.find((p) => p.schemaType === nextTypeId);
    copy.styleProfileId = matching?.id;
    await schemaRepository.create(copy, 'ai', subjectId);
    updateSettings({ typeSwitchGuideDone: true });
    setPendingType(null);
    navigate({ page: 'editor', schemaId: copy.id });
  };

  const copyToTypeWithAi = async (nextTypeId: string) => {
    if (!schema.sources.length || !isBackendConfigured()) {
      await copyToTypeOffline(nextTypeId);
      return;
    }
    setConvertingType(true);
    try {
      const targetName = getSchemaType(nextTypeId).name;
      const matching = profiles.find((p) => p.schemaType === nextTypeId);
      const baseProfile = matching ?? { ...createStyleProfile(targetName), schemaType: nextTypeId };
      const generated = await generateSchema({
        title: `${schema.title} (${targetName})`,
        paragraphs: schema.sources.map((s) => s.text),
        userKeywords: schema.sources.map(() => []),
        sourceDocumentId: schema.sourceDocumentId,
        styleProfile: baseProfile,
        schemaType: nextTypeId,
        mode: 'draft',
      });
      generated.styleProfileId = matching?.id;
      await schemaRepository.create(generated, 'ai', subjectId);
      updateSettings({ typeSwitchGuideDone: true });
      setPendingType(null);
      navigate({ page: 'editor', schemaId: generated.id });
    } catch (err) {
      showToast(`Non ho potuto rigenerare nel nuovo formato: ${(err as Error).message}`, 6000);
    } finally {
      setConvertingType(false);
    }
  };

  const handleAppendedSchema = (incoming: typeof schema) => {
    apply(appendFromSchema(incoming));
    setAppendOpen(false);
    showToast(`Aggiunti ${incoming.elements.length} nuovi elementi allo schema!`);
  };

  const downloadDocx = async () => {
    try {
      const png = type.editor === 'canvas' && exporter.current ? await exporter.current() : undefined;
      await exportDocx(schema, png);
    } catch (err) {
      showToast(`Esportazione non riuscita: ${(err as Error).message}`);
    }
  };

  const printSchema = async () => {
    const prevTitle = document.title;
    const restoreTitle = () => {
      document.title = prevTitle;
      window.removeEventListener('afterprint', restoreTitle);
    };
    document.title = schema.title || prevTitle;

    if (type.editor !== 'canvas' || !exporter.current) {
      window.addEventListener('afterprint', restoreTitle);
      window.print();
      return;
    }
    try {
      const png = await exporter.current({ aspect: 297 / 200 });
      const sheet = document.createElement('div');
      sheet.id = 'print-map';
      const title = document.createElement('h1');
      title.textContent = schema.title;
      const img = document.createElement('img');
      img.src = png;
      img.alt = '';
      sheet.append(title, img);
      const pageStyle = document.createElement('style');
      pageStyle.textContent = `
        @page { size: A4 landscape; margin: 0; }
        @media print {
          html, body { height: auto !important; min-height: 0 !important; margin: 0 !important; padding: 0 !important; }
          body.printing-map > *:not(#print-map) { display: none !important; }
          #print-map { display: flex !important; flex-direction: column; height: 210mm; padding: 10mm; box-sizing: border-box; overflow: hidden; break-after: avoid; }
          #print-map h1 { margin: 0 0 3mm; font-size: 14pt; font-weight: 600; }
          #print-map img { flex: 1; min-height: 0; width: 100%; object-fit: contain; }
        }
        #print-map { display: none; }`;
      document.head.appendChild(pageStyle);
      document.body.appendChild(sheet);
      document.body.classList.add('printing-map');
      const cleanup = () => {
        pageStyle.remove();
        sheet.remove();
        document.body.classList.remove('printing-map');
        document.title = prevTitle;
        window.removeEventListener('afterprint', cleanup);
      };
      window.addEventListener('afterprint', cleanup);
      await img.decode();
      requestAnimationFrame(() => window.print());
    } catch (err) {
      document.title = prevTitle;
      showToast(`Stampa non riuscita: ${(err as Error).message}`);
    }
  };

  const downloadPng = async () => {
    if (!exporter.current) return;
    const a = document.createElement('a');
    a.href = await exporter.current();
    a.download = `${schema.title}.png`;
    a.click();
  };

  const history = { undo: editor.undo, redo: editor.redo, canUndo: editor.canUndo, canRedo: editor.canRedo };
  const isCanvas = type.editor === 'canvas';
  const hasSource = schema.sources.length > 0;
  const sourceShown = showSource && hasSource;

  const saveLabel = (
    <span className={`text-xs font-medium ${editor.saveStatus === 'error' ? 'text-danger' : 'text-ink-soft'}`} aria-live="polite">
      {SAVE_LABEL[editor.saveStatus]}
    </span>
  );

  const exportMenu = (
    <ExportMenu onDocx={downloadDocx} onPng={isCanvas ? downloadPng : undefined} onPrint={printSchema} onJson={() => exportJson(schema)} />
  );

  const undoRedoControls = (
    <div className="flex items-center gap-1" role="group" aria-label="Annulla e ripristina">
      <button
        type="button"
        onClick={editor.undo}
        disabled={!editor.canUndo}
        title="Annulla (Ctrl+Z)"
        aria-label="Annulla"
        className="flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-surface text-ink hover:bg-surface-2 disabled:opacity-35"
      >
        <IconUndo size={16} />
      </button>
      <button
        type="button"
        onClick={editor.redo}
        disabled={!editor.canRedo}
        title="Ripristina (Ctrl+Y)"
        aria-label="Ripristina"
        className="flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-surface text-ink hover:bg-surface-2 disabled:opacity-35"
      >
        <IconRedo size={16} />
      </button>
    </div>
  );

  // Pannello "Testo originale" SEMPRE A SINISTRA, con la X di chiusura in alto e "+ Aggiungi altri appunti" fisso in basso!
  const sourcePanel = sourceShown && (
    <aside
      aria-label="Testo originale"
      className={`flex flex-col overflow-hidden rounded-2xl border border-line bg-surface p-4 print:hidden ${fullScreen ? 'max-h-full' : 'max-h-[78vh] lg:sticky lg:top-0'}`}
    >
      <div className="mb-3 flex shrink-0 items-center justify-between gap-2 border-b border-line/70 pb-2.5">
        <h2 className="text-base font-bold">Testo originale</h2>
        <button
          type="button"
          onClick={() => setShowSource(false)}
          aria-label="Chiudi il testo originale"
          title="Nascondi il testo originale"
          className="flex h-8 w-8 items-center justify-center rounded-lg bg-paper text-ink-soft hover:bg-surface-2 hover:text-ink"
        >
          <IconClose size={16} />
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto pr-1">
        <SourcePanel schema={schema} onAdd={addFromSource} />
      </div>
      <div className="mt-3 shrink-0 border-t border-line/70 pt-3">
        <Button
          variant="secondary"
          className="min-h-10 w-full border-accent/35 bg-accent-soft/60 text-sm text-accent hover:bg-accent-soft"
          onClick={() => setAppendOpen(true)}
          disabled={!isBackendConfigured()}
          title="Continua dal PDF iniziale, incolla altro testo o carica un nuovo PDF scegliendo solo le pagine che vuoi"
        >
          <IconPlus size={15} /> Aggiungi altri appunti
        </Button>
      </div>
    </aside>
  );

  const view = (
    <SchemaView
      schema={schema}
      apply={apply}
      focusedId={focusedId}
      onFocusChange={setFocusedId}
      onExporterReady={onExporterReady}
      history={history}
      canvasHeight={fullScreen ? '100%' : 'max(28rem, calc(100vh - 14rem))'}
    />
  );

  if (fullScreen) {
    const pills = (
      <>
        <div className="pointer-events-auto flex min-w-0 items-center gap-2 rounded-full border border-line bg-surface py-1.5 pl-4 pr-3 shadow-md">
          <span className="truncate font-bold">{schema.title}</span>
          <span className="hidden rounded-full bg-accent-soft px-2.5 py-0.5 text-xs font-semibold text-accent sm:inline">{type.name}</span>
          <span className="hidden sm:inline">{saveLabel}</span>
          {hasSource && !showSource && (
            <button
              type="button"
              onClick={() => setShowSource(true)}
              className="inline-flex items-center gap-1 rounded-full bg-paper px-2.5 py-1 text-xs font-semibold text-ink hover:bg-surface-2"
            >
              <IconFileText size={13} /> Testo
            </button>
          )}
          {!sourceShown && (
            <button
              type="button"
              onClick={() => setAppendOpen(true)}
              disabled={!isBackendConfigured()}
              className="inline-flex items-center gap-1 rounded-full bg-accent-soft px-2.5 py-1 text-xs font-semibold text-accent hover:opacity-90 disabled:opacity-40"
            >
              <IconPlus size={13} /> Appunti
            </button>
          )}
        </div>

        <div className="pointer-events-auto flex flex-wrap items-center gap-1.5 rounded-full border border-line bg-surface px-2.5 py-1.5 shadow-md">
          {undoRedoControls}
          {exportMenu}
          <Button variant="primary" className="min-h-9 rounded-full px-3.5 py-1 text-sm" onClick={learn} disabled={busy}>
            <IconSpark size={14} /> {busy ? 'Imparo…' : 'Salva e insegna'}
          </Button>
          <Button
            variant="secondary"
            className="min-h-9 rounded-full border-accent/40 bg-accent-soft px-3.5 py-1 text-sm text-accent"
            onClick={() => setFullScreen(false)}
            title="Esci dallo schermo intero (Esc)"
          >
            <IconShrink size={15} /> Esci da schermo intero
          </Button>
        </div>
      </>
    );

    return (
      <div className="fixed inset-0 z-40 flex flex-col bg-paper print:static" role="dialog" aria-modal="true" aria-label={`Schema a schermo intero: ${schema.title}`}>
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 print:hidden">{pills}</div>
        <div className={`grid min-h-0 flex-1 gap-4 px-4 pb-4 ${isCanvas ? '' : 'overflow-y-auto'} ${sourceShown ? 'lg:grid-cols-[minmax(0,1fr)_minmax(0,2.3fr)]' : ''}`}>
          {/* Testo originale a SINISTRA, Schema a DESTRA */}
          {sourcePanel}
          <div className="min-h-0 min-w-0">{view}</div>
        </div>
        {styleMismatch && (
          <Modal title="Per non contaminare il tuo stile" onClose={() => setStyleMismatch(null)}>
            <p className="text-sm leading-relaxed text-ink-soft">
              Questo schema è di tipo <strong>{type.name}</strong>, mentre <strong>«{styleMismatch.currentProfile.name}»</strong> usa{' '}
              <strong>{getSchemaType(styleMismatch.currentProfile.schemaType).name}</strong>. Per non contaminare il tuo stile non li mescoliamo.
            </p>
            <div className="flex flex-col gap-2.5">
              {styleMismatch.matchingProfiles.map((p) => (
                <Button key={p.id} variant="primary" onClick={() => void saveCorrectionIntoProfile(p)} className="w-full justify-start">
                  <IconSpark size={16} /> Insegna a «{p.name}» ({getSchemaType(p.schemaType).name})
                </Button>
              ))}
              <Button variant={styleMismatch.matchingProfiles.length ? 'secondary' : 'primary'} onClick={() => void createStyleFromSchema()} className="w-full justify-start">
                <IconPlus size={16} /> Crea un nuovo stile «{type.name}» da questo schema
              </Button>
            </div>
          </Modal>
        )}
        {appendOpen && <AppendNotesModal schema={schema} onClose={() => setAppendOpen(false)} onAppend={handleAppendedSchema} />}
        <Toast message={toast} />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <h1 className="hidden text-2xl font-semibold print:block">{schema.title}</h1>

      {/* UNA sola barra superiore pulita: niente "Bozza dell'AI", niente 3 barre impilate */}
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-line bg-surface px-3.5 py-2.5 shadow-sm print:hidden">
        <div className="min-w-36 max-w-xs flex-1">
          <EditableText label="Titolo dello schema" value={schema.title} onSave={(v) => v && apply(setTitle(v))} className="text-lg font-bold" />
        </div>

        <TypeChooser
          value={schema.schemaType}
          onChange={(id) => {
            if (id !== schema.schemaType) setPendingType(id);
          }}
        />
        <SubjectPicker id="editor-subject" label="Materia dello schema" value={subjectId} onChange={(id) => void schemaRepository.setSubject(schemaId, id)} />
        <ColorMenu label="Sfondo dello schema" icon={<span className="text-xs font-medium">Sfondo</span>} colors={BACKGROUNDS} value={schema.background} onPick={(c) => apply(setBackground(c))} />

        {hasSource && !showSource && (
          <Button variant="ghost" className="min-h-9 px-2.5 text-sm" onClick={() => setShowSource(true)}>
            <IconFileText size={15} /> Mostra testo
          </Button>
        )}

        {!sourceShown && (
          <Button
            variant="secondary"
            className="min-h-9 px-3 py-1 text-sm"
            onClick={() => setAppendOpen(true)}
            disabled={!isBackendConfigured()}
            title="Continua dal PDF iniziale, incolla altro testo o carica un nuovo PDF scegliendo solo le pagine che vuoi"
          >
            <IconPlus size={14} /> Aggiungi appunti
          </Button>
        )}

        <div className="ml-auto flex flex-wrap items-center gap-2">
          <span className="hidden sm:inline">{saveLabel}</span>
          {undoRedoControls}
          {exportMenu}
          <Button
            variant={isWrongStyleType ? 'secondary' : 'primary'}
            className="min-h-9 px-3.5 py-1.5 text-sm"
            onClick={learn}
            disabled={busy}
            title={
              isWrongStyleType
                ? `Questo schema è ${type.name}, diverso dal tuo stile attuale: clicca per salvarlo in uno stile separato senza contaminazioni`
                : 'Lo schema corretto diventa un esempio del tuo stile'
            }
          >
            <IconSpark size={15} /> {busy ? 'Imparo…' : isWrongStyleType ? 'Salva come stile…' : 'Salva e insegna'}
          </Button>
          <button
            type="button"
            onClick={() => setFullScreen(true)}
            title="Apri a schermo intero"
            aria-label="Apri a schermo intero"
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-paper text-ink hover:bg-surface-2"
          >
            <IconExpand size={16} />
          </button>
        </div>
      </div>

      {/* Testo originale a SINISTRA, Schema a DESTRA */}
      <div className={`grid gap-4 ${sourceShown ? 'lg:grid-cols-[minmax(0,1fr)_minmax(0,2.2fr)]' : ''}`}>
        {sourcePanel}
        <div className="min-w-0">{view}</div>
      </div>

      {/* Modale cambio tipo non distruttivo (con spiegazione chiara la prima volta) */}
      {pendingType && (
        <Modal
          title={`Provare questo schema come «${getSchemaType(pendingType).name}»?`}
          onClose={() => !convertingType && setPendingType(null)}
        >
          {!settings.typeSwitchGuideDone && (
            <div className="rounded-xl border-2 border-accent bg-accent-soft p-3.5 text-sm text-ink">
              <p className="font-bold text-accent">Come funziona provare altri tipi senza rovinare il tuo stile</p>
              <p className="mt-1 text-ink-soft">
                Puoi giocare e provare qualsiasi formato: creiamo una <strong>copia separata</strong>, così lo schema originale in <strong>{type.name}</strong> resta intatto e il tuo stile non viene contaminato.
              </p>
            </div>
          )}
          <p className="text-sm text-ink-soft">
            Lo schema attuale resta salvato nei tuoi schemi così com’è. Come vuoi creare la nuova versione in <strong>{getSchemaType(pendingType).name}</strong>?
          </p>
          <div className="flex flex-col gap-2.5">
            {schema.sources.length > 0 && isBackendConfigured() && (
              <Button variant="primary" disabled={convertingType} onClick={() => void copyToTypeWithAi(pendingType)} className="w-full justify-start">
                <IconSpark size={16} />
                {convertingType ? 'Ricreo con l’AI nel nuovo formato…' : `Ricrea con l’AI in «${getSchemaType(pendingType).name}» (consigliato)`}
              </Button>
            )}
            <Button variant="secondary" disabled={convertingType} onClick={() => void copyToTypeOffline(pendingType)} className="w-full justify-start">
              Crea copia subito (senza AI) per giocarci a mano
            </Button>
          </div>
        </Modal>
      )}

      {/* Guardia anti-contaminazione per "Salva e insegna" */}
      {styleMismatch && (
        <Modal title="Per non contaminare il tuo stile" onClose={() => setStyleMismatch(null)}>
          <p className="text-sm leading-relaxed text-ink-soft">
            Questo schema è di tipo <strong>{type.name}</strong>, mentre il tuo stile <strong>«{styleMismatch.currentProfile.name}»</strong> usa{' '}
            <strong>{getSchemaType(styleMismatch.currentProfile.schemaType).name}</strong>.
          </p>
          <p className="text-sm leading-relaxed text-ink-soft">
            Per evitare di mescolare formati diversi e confondere l’AI, non lo salviamo nello stile vecchio. Scegli dove insegnarlo:
          </p>
          <div className="flex flex-col gap-2.5">
            {styleMismatch.matchingProfiles.map((p) => (
              <Button key={p.id} variant="primary" onClick={() => void saveCorrectionIntoProfile(p)} className="w-full justify-start">
                <IconSpark size={16} /> Insegna a «{p.name}» ({getSchemaType(p.schemaType).name})
              </Button>
            ))}
            <Button
              variant={styleMismatch.matchingProfiles.length ? 'secondary' : 'primary'}
              onClick={() => void createStyleFromSchema()}
              className="w-full justify-start"
            >
              <IconPlus size={16} /> Crea un nuovo stile «{type.name}» da questo schema
            </Button>
          </div>
        </Modal>
      )}

      {/* Modale "Continua questo schema": continua dal PDF iniziale, incolla testo o scegli pagine da un nuovo PDF */}
      {appendOpen && <AppendNotesModal schema={schema} onClose={() => setAppendOpen(false)} onAppend={handleAppendedSchema} />}

      <Toast message={toast} />
    </div>
  );
}

function ExportMenu({ onDocx, onPng, onPrint, onJson }: { onDocx: () => void; onPng?: () => void; onPrint: () => void; onJson: () => void }) {
  const [open, setOpen] = useState(false);
  const item = 'block w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-surface-2';
  return (
    <div className="relative">
      <Button className="min-h-9 px-3 py-1.5 text-sm" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
        <IconDownload size={15} /> Scarica
      </Button>
      {open && (
        <>
          <div className="fixed inset-0 z-20" onClick={() => setOpen(false)} />
          <div className="absolute right-0 z-30 mt-1.5 w-64 rounded-xl border border-line bg-surface p-1.5 shadow-xl" onClick={() => setOpen(false)}>
            <button type="button" className={item} onClick={onDocx}>
              Word (.docx)
            </button>
            {onPng && (
              <button type="button" className={item} onClick={onPng}>
                Immagine (.png)
              </button>
            )}
            <button type="button" className={item} onClick={onPrint}>
              Stampa o salva come PDF
            </button>
            <button type="button" className={item} onClick={onJson}>
              File per altro dispositivo (importa/esporta)
            </button>
          </div>
        </>
      )}
    </div>
  );
}

function useFullScreen(initial = false): [boolean, (on: boolean) => void] {
  const [on, setOn] = useState(initial);

  const set = useCallback((next: boolean) => {
    setOn(next);
    try {
      if (next && !document.fullscreenElement) void document.documentElement.requestFullscreen?.().catch(() => undefined);
      if (!next && document.fullscreenElement) void document.exitFullscreen?.().catch(() => undefined);
    } catch {
      /* copertura finestra sufficiente su tablet/Safari */
    }
  }, []);

  useEffect(() => {
    if (!on) return;
    const onChange = () => !document.fullscreenElement && setOn(false);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !document.fullscreenElement && setOn(false);
    document.addEventListener('fullscreenchange', onChange);
    window.addEventListener('keydown', onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('fullscreenchange', onChange);
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
    };
  }, [on]);

  useEffect(
    () => () => {
      if (document.fullscreenElement) void document.exitFullscreen?.().catch(() => undefined);
    },
    [],
  );

  return [on, set];
}
