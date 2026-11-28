/**
 * PAGINA EDITOR
 * -------------
 * Mostra lo schema nel suo tipo (pagina, mappa, tabella...) e il testo originale
 * accanto. Lo schema si corregge a mano, con clic e tastiera: non si rigenera.
 *
 * "Salva e insegna al mio stile" manda lo schema corretto al backend, che lo
 * trasforma in esempi del profilo: dalla generazione successiva l'AI li vede per primi.
 */
import { useLiveQuery } from 'dexie-react-hooks';
import { useCallback, useEffect, useRef, useState } from 'react';
import { learnFromCorrection } from '../../api/backend-client';
import { getSchemaType } from '../../domain/catalog';
import { navigate } from '../../hooks/useHashRoute';
import { useSchemaEditor, type SaveStatus } from '../../hooks/useSchemaEditor';
import { schemaRepository } from '../../repositories/schema-repository';
import { styleProfileRepository } from '../../repositories/style-repository';
import { countCorrections, totalCorrections } from '../../services/correction-stats';
import { exportDocx, exportJson } from '../../services/export';
import { addChild, insertLine, setBackground, setCellText, setSchemaType, setTitle, tableSize } from '../../services/schema-ops';
import { type CanvasExporter } from '../editors/CanvasEditor';
import { BACKGROUNDS, ColorMenu } from '../editors/controls';
import { EditableText } from '../common/EditableText';
import { SubjectPicker } from '../common/SubjectPicker';
import { Button, Toast } from '../common/ui';
import { SchemaView } from '../editors/SchemaView';
import { SourcePanel } from '../editors/SourcePanel';
import { TypeChooser } from '../editors/TypePicker';

const SAVE_LABEL: Record<SaveStatus, string> = {
  saved: '✓ Salvato sul dispositivo',
  saving: 'Salvataggio…',
  unsaved: 'Modifiche in corso…',
  error: '⚠ Errore di salvataggio',
};

export function EditorPage({ schemaId }: { schemaId: string }) {
  const { editor, notFound } = useSchemaEditor(schemaId);
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const [showSource, setShowSource] = useState(true);
  // La materia sta nel record salvato (non nello StudySchema): si legge e si cambia da lì
  const subjectId = useLiveQuery(async () => (await schemaRepository.get(schemaId))?.subjectId, [schemaId]);
  const [toast, setToast] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [fullScreen, setFullScreen] = useFullScreen();
  const exporter = useRef<CanvasExporter | null>(null);
  const onExporterReady = useCallback((fn: CanvasExporter | null) => {
    exporter.current = fn;
  }, []);

  // Ctrl+Z annulla, Ctrl+Y / Ctrl+Maiusc+Z ripristina (fuori dalle caselle di testo)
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

  /** Una parte del testo originale entra nello schema, dove serve per il tipo attuale. */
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

  /**
   * Stampa / PDF. Per le mappe non si stampa la tela così come è sullo schermo (si vedrebbe solo
   * la parte inquadrata): si crea un'immagine di tutta la mappa con le proporzioni di un A4
   * orizzontale, si chiede al browser un foglio A4 orizzontale e si stampa quell'immagine, centrata.
   */
  const printSchema = async () => {
    if (type.editor !== 'canvas' || !exporter.current) {
      window.print();
      return;
    }
    try {
      const png = await exporter.current({ aspect: 297 / 200 });
      // Un foglio a parte, solo per la stampa: titolo + immagine, alto esattamente una pagina.
      // Tutto il resto della pagina viene nascosto, così non può "spingere" contenuto su una seconda pagina.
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
      // Aspetta che l'immagine sia pronta prima di aprire la finestra di stampa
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
  const sourceShown = showSource && schema.sources.length > 0;
  const saveLabel = (
    <span className={`text-sm ${editor.saveStatus === 'error' ? 'text-danger' : 'text-ink-soft'}`} aria-live="polite">
      {SAVE_LABEL[editor.saveStatus]}
    </span>
  );
  const exportMenu = (
    <ExportMenu onDocx={downloadDocx} onPng={isCanvas ? downloadPng : undefined} onPrint={printSchema} onJson={() => exportJson(schema)} />
  );
  const sourcePanel = sourceShown && (
    <aside
      aria-label="Testo originale"
      className={`overflow-y-auto rounded-xl border border-line bg-surface p-4 print:hidden ${fullScreen ? 'max-h-full' : 'max-h-[80vh] lg:sticky lg:top-0'}`}
    >
      <h2 className="mb-2 text-lg font-semibold">Testo originale</h2>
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
      // A schermo intero la tela occupa tutto lo schermo; altrimenti sta nella finestra sotto le barre,
      // così anche la sua barra in basso si vede senza scorrere la pagina
      canvasHeight={fullScreen ? '100%' : 'max(26rem, calc(100vh - 19rem))'}
    />
  );

  if (fullScreen) {
    /*
      Schermo intero: solo lo schema. Due "pillole" in alto: a sinistra uscita + titolo, a destra
      salvataggio, testo originale, scarica ed esci. Sulle mappe stanno sopra la tela; sulle pagine
      e sulle tabelle stanno in una riga sopra, e la barra compatta del testo resta com'è.
    */
    const pills = (
      <>
        <div className="pointer-events-auto flex min-w-0 items-center gap-1 rounded-full border border-line bg-surface py-1 pl-1 pr-4 shadow-md">
          <button type="button" onClick={() => setFullScreen(false)} aria-label="Esci dallo schermo intero" title="Esci dallo schermo intero (Esc)" className="flex h-9 w-9 items-center justify-center rounded-full text-lg hover:bg-surface-2">
            ←
          </button>
          <span className="truncate font-semibold">{schema.title}</span>
        </div>
        <div className="pointer-events-auto flex items-center gap-1 rounded-full border border-line bg-surface px-2 py-1 shadow-md">
          <span className="hidden px-1 sm:inline">{saveLabel}</span>
          {!isCanvas && (
            <>
              <Button variant="ghost" className="min-h-9 px-2" onClick={editor.undo} disabled={!editor.canUndo} title="Annulla (Ctrl+Z)" aria-label="Annulla">
                ↶
              </Button>
              <Button variant="ghost" className="min-h-9 px-2" onClick={editor.redo} disabled={!editor.canRedo} title="Ripristina (Ctrl+Y)" aria-label="Ripristina">
                ↷
              </Button>
            </>
          )}
          {schema.sources.length > 0 && (
            <Button variant="ghost" className="min-h-9 px-2" onClick={() => setShowSource((v) => !v)} aria-pressed={showSource} title={showSource ? 'Nascondi il testo originale' : 'Mostra il testo originale'}>
              ◧
            </Button>
          )}
          {exportMenu}
          <Button variant="primary" className="min-h-9 px-3 py-1" onClick={() => setFullScreen(false)} title="Esci dallo schermo intero (Esc)">
            ✕ Esci
          </Button>
        </div>
      </>
    );
    return (
      <div className="fixed inset-0 z-40 flex flex-col bg-paper print:static" role="dialog" aria-modal="true" aria-label={`Schema a schermo intero: ${schema.title}`}>
        {!isCanvas && <div className="flex items-center justify-between gap-2 p-3 print:hidden">{pills}</div>}
        <div className={`relative grid min-h-0 flex-1 gap-3 ${isCanvas ? '' : 'overflow-y-auto px-3 pb-3'} ${sourceShown ? 'lg:grid-cols-[minmax(0,3fr)_minmax(0,1fr)]' : ''}`}>
          <div className="min-h-0 min-w-0">{view}</div>
          {sourcePanel}
          {/* Sulle mappe le pillole stanno sopra la tela */}
          {isCanvas && <div className="pointer-events-none absolute inset-x-3 top-3 z-20 flex items-start justify-between gap-2 print:hidden">{pills}</div>}
        </div>
        <Toast message={toast} />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div className="min-w-0 flex-1">
          <EditableText label="Titolo dello schema" value={schema.title} onSave={(v) => v && apply(setTitle(v))} className="text-2xl font-semibold" />
        </div>
        {saveLabel}
        <Button onClick={() => setFullScreen(true)} title="Modifica lo schema su tutto lo schermo">
          ⛶ Schermo intero
        </Button>
      </div>
      <h1 className="hidden text-2xl font-semibold print:block">{schema.title}</h1>
      {/* Barra dello schema: tipo, materia, sfondo, testo originale, scarica, insegna */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-line bg-surface px-3 py-2 print:hidden">
        <TypeChooser value={schema.schemaType} onChange={(id) => apply(setSchemaType(id))} />
        <SubjectPicker id="editor-subject" label="Materia dello schema" value={subjectId} onChange={(id) => void schemaRepository.setSubject(schemaId, id)} />
        <span className="rounded-full bg-surface-2 px-3 py-1 text-sm">{schema.mode === 'assist' ? '🖍 Costruisci tu' : '✨ Bozza dell’AI'}</span>
        <ColorMenu label="Sfondo dello schema" icon={<span className="text-sm">Sfondo</span>} colors={BACKGROUNDS} value={schema.background} onPick={(c) => apply(setBackground(c))} />
        <Button variant="ghost" onClick={() => setShowSource((v) => !v)} disabled={schema.sources.length === 0}>
          {showSource ? '◧ Nascondi testo' : '◧ Mostra testo'}
        </Button>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {/* Sulle mappe annulla/ripristina stanno nella barra in basso sulla tela */}
          {!isCanvas && (
            <>
              <Button variant="ghost" onClick={editor.undo} disabled={!editor.canUndo} title="Annulla (Ctrl+Z)">
                ↶ Annulla
              </Button>
              <Button variant="ghost" onClick={editor.redo} disabled={!editor.canRedo} title="Ripristina (Ctrl+Y)">
                ↷ Ripristina
              </Button>
            </>
          )}
          {exportMenu}
          <Button variant="primary" onClick={learn} disabled={busy} title="Lo schema corretto diventa un esempio del tuo stile">
            {busy ? 'Sto imparando…' : 'Salva e insegna al mio stile'}
          </Button>
        </div>
      </div>

      <div className={`grid gap-4 ${sourceShown ? 'lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]' : ''}`}>
        <div className="min-w-0">{view}</div>
        {sourcePanel}
      </div>
      <Toast message={toast} />
    </div>
  );
}

function ExportMenu({ onDocx, onPng, onPrint, onJson }: { onDocx: () => void; onPng?: () => void; onPrint: () => void; onJson: () => void }) {
  const [open, setOpen] = useState(false);
  const item = 'block w-full rounded-md px-3 py-2 text-left hover:bg-surface-2';
  return (
    <div className="relative">
      <Button onClick={() => setOpen((v) => !v)} aria-expanded={open}>
        ⬇ Scarica
      </Button>
      {open && (
        <div className="absolute right-0 z-30 mt-1 w-56 rounded-xl border border-line bg-surface p-1 shadow-lg" onClick={() => setOpen(false)}>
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
            File dell’app (.json)
          </button>
        </div>
      )}
    </div>
  );
}

/**
 * Schermo intero per l'editor. Prima di tutto copre la finestra con l'editor (funziona su
 * ogni dispositivo); dove il browser lo permette, chiede anche lo schermo intero "vero"
 * (sparisce anche la barra del browser). Si esce con il pulsante "Esci" o con Esc.
 */
function useFullScreen(): [boolean, (on: boolean) => void] {
  const [on, setOn] = useState(false);

  const set = useCallback((next: boolean) => {
    setOn(next);
    try {
      if (next && !document.fullscreenElement) void document.documentElement.requestFullscreen?.().catch(() => undefined);
      if (!next && document.fullscreenElement) void document.exitFullscreen?.().catch(() => undefined);
    } catch {
      /* il browser non lo permette: resta la copertura della finestra, che basta */
    }
  }, []);

  useEffect(() => {
    if (!on) return;
    // Esc nel browser fa uscire dallo schermo intero "vero": usciamo anche noi
    const onChange = () => !document.fullscreenElement && setOn(false);
    // Senza schermo intero "vero" (es. su iPhone) Esc lo gestiamo noi
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !document.fullscreenElement && setOn(false);
    document.addEventListener('fullscreenchange', onChange);
    window.addEventListener('keydown', onKey);
    // La pagina sotto non scorre mentre l'editor la copre
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('fullscreenchange', onChange);
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
    };
  }, [on]);

  // Uscendo dall'editor (altra pagina) si esce anche dallo schermo intero
  useEffect(
    () => () => {
      if (document.fullscreenElement) void document.exitFullscreen?.().catch(() => undefined);
    },
    [],
  );

  return [on, set];
}
