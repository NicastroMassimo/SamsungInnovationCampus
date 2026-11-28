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
import { learnFromCorrection } from '../../api/backend-client';
import { getSchemaType } from '../../domain/catalog';
import { UI_VARIANTS } from '../../domain/settings';
import { navigate } from '../../hooks/useHashRoute';
import { useSchemaEditor, type SaveStatus } from '../../hooks/useSchemaEditor';
import { useSettings } from '../../hooks/useSettings';
import { schemaRepository } from '../../repositories/schema-repository';
import { styleProfileRepository } from '../../repositories/style-repository';
import { countCorrections, totalCorrections } from '../../services/correction-stats';
import { exportDocx, exportJson } from '../../services/export';
import { addChild, insertLine, setBackground, setCellText, setSchemaType, setTitle, tableSize } from '../../services/schema-ops';
import { EditableText } from '../common/EditableText';
import { IconClose, IconDownload, IconExpand, IconFileText, IconRedo, IconShrink, IconSpark, IconUndo } from '../common/Icons';
import { SubjectPicker } from '../common/SubjectPicker';
import { Button, Toast } from '../common/ui';
import { type CanvasExporter } from '../editors/CanvasEditor';
import { BACKGROUNDS, ColorMenu } from '../editors/controls';
import { SchemaView } from '../editors/SchemaView';
import { SourcePanel } from '../editors/SourcePanel';
import { TypeChooser } from '../editors/TypePicker';

const SAVE_LABEL: Record<SaveStatus, string> = {
  saved: '✓ Salvato',
  saving: 'Salvataggio…',
  unsaved: 'Modifiche…',
  error: '⚠ Errore',
};

export function EditorPage({ schemaId }: { schemaId: string }) {
  const { uiVariant } = useSettings();
  const { editor, notFound } = useSchemaEditor(schemaId);
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const [showSource, setShowSource] = useState(true);
  const subjectId = useLiveQuery(async () => (await schemaRepository.get(schemaId))?.subjectId, [schemaId]);
  const [toast, setToast] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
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

  const learn = async () => {
    await editor.flush();
    const correction = countCorrections(editor.initialAiSchema, schema);
    if (totalCorrections(correction) === 0 && schema.mode === 'draft') {
      showToast('Nessuna modifica rispetto alla proposta: non c’è niente di nuovo da imparare.');
      return;
    }
    setBusy(true);
    try {
      const profile = (schema.styleProfileId && (await styleProfileRepository.get(schema.styleProfileId))) || (await styleProfileRepository.getActive());
      const updated = await learnFromCorrection(profile, schema, correction);
      await styleProfileRepository.save(updated);
      await editor.rebaseInitial();
      showToast(
        `Imparato! ${correction.added} aggiunte, ${correction.removed} tolte, ${correction.changed} cambiate, ${correction.moved} spostate. ` +
          `Dalla prossima generazione l’AI userà questo schema come esempio del tuo stile.`,
        7000,
      );
    } catch (err) {
      showToast(`Non ho potuto aggiornare il tuo stile: ${(err as Error).message}`, 7000);
    } finally {
      setBusy(false);
    }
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
    if (type.editor !== 'canvas' || !exporter.current) {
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
        @page { size: A4 landscape; margin: 8mm; }
        @media print {
          html, body { height: auto !important; min-height: 0 !important; margin: 0 !important; }
          body.printing-map > *:not(#print-map) { display: none !important; }
          #print-map { display: flex !important; flex-direction: column; height: 190mm; overflow: hidden; break-after: avoid; }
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
        window.removeEventListener('afterprint', cleanup);
      };
      window.addEventListener('afterprint', cleanup);
      await img.decode();
      requestAnimationFrame(() => window.print());
    } catch (err) {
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

  // Pannello "Testo originale" SEMPRE A SINISTRA, con la X di chiusura integrata nella sua intestazione!
  const sourcePanel = sourceShown && (
    <aside
      aria-label="Testo originale"
      className={`flex flex-col overflow-y-auto rounded-2xl border border-line bg-surface p-4 print:hidden ${fullScreen ? 'max-h-full' : 'max-h-[78vh] lg:sticky lg:top-0'}`}
    >
      <div className="mb-3 flex items-center justify-between gap-2 border-b border-line/70 pb-2.5">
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
      <SourcePanel schema={schema} onAdd={addFromSource} />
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

        <TypeChooser value={schema.schemaType} onChange={(id) => apply(setSchemaType(id))} />
        <SubjectPicker id="editor-subject" label="Materia dello schema" value={subjectId} onChange={(id) => void schemaRepository.setSubject(schemaId, id)} />
        <ColorMenu label="Sfondo dello schema" icon={<span className="text-xs font-medium">Sfondo</span>} colors={BACKGROUNDS} value={schema.background} onPick={(c) => apply(setBackground(c))} />

        {hasSource && !showSource && (
          <Button variant="ghost" className="min-h-9 px-2.5 text-sm" onClick={() => setShowSource(true)}>
            <IconFileText size={15} /> Mostra testo
          </Button>
        )}

        <div className="ml-auto flex flex-wrap items-center gap-2">
          <span className="hidden sm:inline">{saveLabel}</span>
          {undoRedoControls}
          {exportMenu}
          <Button variant="primary" className="min-h-9 px-3.5 py-1.5 text-sm" onClick={learn} disabled={busy} title="Lo schema corretto diventa un esempio del tuo stile">
            <IconSpark size={15} /> {busy ? 'Imparo…' : 'Salva e insegna'}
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
              JSON (importare / esportare nell’app)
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
