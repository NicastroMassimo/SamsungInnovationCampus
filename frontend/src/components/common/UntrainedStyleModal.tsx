/**
 * POP-UP STILE NON ANCORA ALLENATO O NON ANCORA ANALIZZATO
 * --------------------------------------------------------
 * Gestisce entrambi i casi:
 *  - `empty`: nessuna coppia caricata → consiglia di caricare 3–5 schemi e farli analizzare.
 *  - `needs_analysis`: coppie già caricate ma MAI analizzate dall'IA → permette di lanciare
 *    subito l'analisi o continuare comunque.
 */
import { useEffect } from 'react';
import { IconSpark } from './Icons';
import { Button } from './ui';

export function UntrainedStyleModal({
  reason = 'empty',
  onGoToExamples,
  onAnalyzeNow,
  onContinueAnyway,
  onClose,
}: {
  reason?: 'empty' | 'needs_analysis';
  onGoToExamples: () => void;
  onAnalyzeNow?: () => void;
  onContinueAnyway: () => void;
  onClose: () => void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const needsAnalysis = reason === 'needs_analysis';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={needsAnalysis ? 'Schemi caricati ma non ancora analizzati' : 'Il tuo stile non è ancora allenato'}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex w-full max-w-md flex-col gap-4 rounded-2xl border border-line bg-surface p-7 shadow-2xl"
      >
        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-target text-question">
          <IconSpark size={22} />
        </div>
        <h2 className="text-2xl font-bold">
          {needsAnalysis ? 'Non hai ancora analizzato i tuoi schemi' : 'Il tuo stile non è ancora allenato'}
        </h2>
        <p className="leading-relaxed text-ink-soft">
          {needsAnalysis ? (
            <>
              Hai già caricato le tue coppie, ma <strong>l’IA non le ha ancora analizzate</strong>. Avvia l’analisi ora per generare uno schema davvero fedele al tuo stile.
            </>
          ) : (
            <>
              Per un risultato migliore carica <strong>3–5 tuoi schemi</strong> già fatti e falli analizzare all’IA: così lo schema seguirà davvero il tuo metodo di studio.
            </>
          )}
        </p>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
          <Button variant="secondary" onClick={onContinueAnyway}>
            Continua comunque
          </Button>
          {needsAnalysis && onAnalyzeNow ? (
            <Button variant="primary" onClick={onAnalyzeNow}>
              <IconSpark size={16} /> Analizza ora →
            </Button>
          ) : (
            <Button variant="primary" onClick={onGoToExamples}>
              Carica 3–5 schemi →
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
