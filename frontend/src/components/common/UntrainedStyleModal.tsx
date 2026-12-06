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
import { MariaLogo, MariaMascot, useMascotMode } from './MariaMascot';
import { Button } from './ui';

export function UntrainedStyleModal({
  reason = 'empty',
  activeStyleName,
  readyAlternative,
  onUseAlternative,
  onGoToExamples,
  onAnalyzeNow,
  onContinueAnyway,
  onClose,
}: {
  reason?: 'empty' | 'needs_analysis';
  activeStyleName?: string;
  readyAlternative?: { id: string; name: string };
  onUseAlternative?: (id: string) => void;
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

  const { isPlayful } = useMascotMode();
  const needsAnalysis = reason === 'needs_analysis';
  const styleLabel = activeStyleName ? `«${activeStyleName}»` : 'Il tuo stile';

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
        <div className="flex items-center gap-3">
          <MariaMascot mood="affamata" size="md" fallback={<MariaLogo size={48} />} />
          {isPlayful && (
            <span className="rounded-full bg-pink-badge px-3 py-1 text-xs font-semibold text-pink-badge-ink">
              {needsAnalysis ? 'marIA non ha ancora assaggiato le tue coppie!' : 'marIA ha fame dei tuoi schemi!'}
            </span>
          )}
        </div>
        <h2 className="text-2xl font-bold">
          {needsAnalysis ? 'Non hai ancora analizzato i tuoi schemi' : 'Il tuo stile non è ancora allenato'}
        </h2>
        <p className="leading-relaxed text-ink-soft">
          {needsAnalysis ? (
            <>
              Hai già caricato le tue coppie per <strong>{styleLabel}</strong>, ma <strong>l’IA non le ha ancora analizzate</strong>. Avvia l’analisi ora per generare uno schema davvero fedele al tuo stile.
            </>
          ) : (
            <>
              Stai usando <strong>{styleLabel}</strong>, che non ha ancora esempi. Carica <strong>3–5 tuoi schemi</strong> già fatti e falli analizzare all’IA
              {readyAlternative ? `, oppure passa subito allo stile già pronto «${readyAlternative.name}».` : ': così lo schema seguirà davvero il tuo metodo di studio.'}
            </>
          )}
        </p>
        {readyAlternative && onUseAlternative && (
          <Button variant="primary" onClick={() => onUseAlternative(readyAlternative.id)} className="w-full">
            <IconSpark size={16} /> Usa «{readyAlternative.name}» (già pronto) →
          </Button>
        )}
        <div className="mt-1 flex flex-wrap items-center justify-between gap-3">
          <Button variant="secondary" onClick={onContinueAnyway}>
            Continua comunque
          </Button>
          {needsAnalysis && onAnalyzeNow ? (
            <Button variant={readyAlternative ? 'secondary' : 'primary'} onClick={onAnalyzeNow}>
              <IconSpark size={16} /> Analizza ora →
            </Button>
          ) : (
            <Button variant={readyAlternative ? 'secondary' : 'primary'} onClick={onGoToExamples}>
              Carica 3–5 schemi →
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
