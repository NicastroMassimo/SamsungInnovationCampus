/**
 * Mostra allo studente, in modo trasparente, cosa l'app ha imparato dalle sue
 * modifiche (Diff Learning). Trasparenza = fiducia + nessuna "scatola nera".
 */
import type { SchemaDiff } from '../../domain/style-dna';
import { GRANULARITY_PREFERENCE_LABELS } from '../../domain/style-dna';
import { stripBold } from '../common/RichText';
import { Button, Modal } from '../common/ui';

interface Props {
  diff: SchemaDiff;
  learned: string[];
  profileName: string;
  onClose: () => void;
}

export function DiffFeedbackModal({ diff, learned, profileName, onClose }: Props) {
  const stats: [string, number][] = [
    ['Parole barrate', diff.tokensRemoved.length],
    ['Parole riattivate', diff.tokensReactivated.length],
    ['Testi riscritti', diff.textEdits.length],
    ['Domande-trigger aggiunte', diff.triggerQuestionsAdded],
    ['Domande-trigger tolte', diff.triggerQuestionsRemoved],
    ['Simboli cambiati', diff.operatorChanges.length],
    ['Righe aggiunte / tolte', diff.rowsAdded + diff.rowsRemoved],
    ['Nodi e frecce modificati', diff.graphNodesAdded + diff.graphNodesRemoved + diff.graphEdgesAdded + diff.graphEdgesRemoved],
  ];

  return (
    <Modal title="Ho imparato dal tuo schema" onClose={onClose}>
      <p className="mb-4 text-ink-soft">
        Profilo aggiornato: <strong className="text-ink">{profileName}</strong> · Densità preferita:{' '}
        <strong className="text-ink">{GRANULARITY_PREFERENCE_LABELS[diff.granularityPreference]}</strong>
      </p>

      <ul className="mb-5 flex flex-col gap-2">
        {learned.map((line, i) => (
          <li key={i} className="flex gap-2 rounded-lg bg-accent-soft px-3 py-2">
            <span aria-hidden="true">✓</span>
            <span>{line}</span>
          </li>
        ))}
      </ul>

      <dl className="mb-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {stats.map(([label, value]) => (
          <div key={label} className="rounded-lg border border-line p-2 text-center">
            <dt className="text-sm text-ink-soft">{label}</dt>
            <dd className="text-2xl font-semibold">{value}</dd>
          </div>
        ))}
      </dl>

      {diff.textEdits.length > 0 && (
        <details className="mb-5">
          <summary className="cursor-pointer font-semibold">Vedi i testi che hai riscritto ({diff.textEdits.length})</summary>
          <ul className="mt-2 flex flex-col gap-2">
            {diff.textEdits.slice(0, 30).map((e, i) => (
              <li key={i} className="rounded-lg border border-line p-2 text-sm">
                <p className="text-ink-soft">{e.where}</p>
                <p>
                  <span className="line-through opacity-60">{stripBold(e.before) || '(vuoto)'}</span> → <strong>{stripBold(e.after) || '(vuoto)'}</strong>
                </p>
              </li>
            ))}
          </ul>
        </details>
      )}

      <div className="flex justify-end">
        <Button variant="primary" onClick={onClose}>
          Continua a studiare
        </Button>
      </div>
    </Modal>
  );
}
