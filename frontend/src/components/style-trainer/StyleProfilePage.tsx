/**
 * IL MIO STILE: mostra il profilo Style DNA appreso finora.
 * Utile anche in presentazione per far vedere come l'app si adatta allo studente.
 */
import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect } from 'react';
import { createMariaStyleProfile, GRANULARITY_PREFERENCE_LABELS } from '../../domain/style-dna';
import { db } from '../../repositories/db';
import { styleProfileRepository } from '../../repositories/style-repository';
import { stripBold } from '../common/RichText';
import { Button, Card } from '../common/ui';

const pct = (x: number) => `${Math.round(x * 100)}%`;

export function StyleProfilePage() {
  useEffect(() => {
    void styleProfileRepository.ensureDefaults();
  }, []);
  // Lettura reattiva: la pagina si aggiorna da sola dopo ogni "Salva e aggiorna il mio stile"
  const profiles = useLiveQuery(() => db.styleProfiles.toArray(), []);

  if (!profiles) return <p className="text-ink-soft">Caricamento…</p>;

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6">
      <h1 className="text-3xl font-semibold">Il mio stile</h1>
      <p className="text-ink-soft">
        Ogni volta che premi <strong className="text-ink">"Salva e aggiorna il mio stile"</strong> nell'editor, l'app confronta la proposta iniziale con le tue
        modifiche e aggiorna questo profilo. I prossimi schemi seguiranno il tuo metodo.
      </p>

      {profiles.map((p) => {
        const maxSymbol = Math.max(1, ...Object.values(p.symbolUsage));
        return (
          <Card key={p.id} className="flex flex-col gap-5">
            <div>
              <h2 className="text-2xl font-semibold">{p.name}</h2>
              <p className="text-ink-soft">{p.description}</p>
            </div>

            <dl className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-lg border border-line p-3">
                <dt className="text-sm text-ink-soft">Densità preferita</dt>
                <dd className="text-lg font-semibold">{GRANULARITY_PREFERENCE_LABELS[p.preferredGranularity]}</dd>
              </div>
              <div className="rounded-lg border border-line p-3">
                <dt className="text-sm text-ink-soft">Parole tenute nel caviardage</dt>
                <dd className="text-lg font-semibold">{pct(p.keptTokenRatio)}</dd>
              </div>
              <div className="rounded-lg border border-line p-3">
                <dt className="text-sm text-ink-soft">Righe con domanda-trigger</dt>
                <dd className="text-lg font-semibold">{pct(p.triggerQuestionRatio)}</dd>
              </div>
            </dl>

            <div>
              <h3 className="mb-2 text-lg font-semibold">Regole del mio stile</h3>
              <ul className="list-disc pl-6">
                {p.rules.map((r) => (
                  <li key={r}>{r}</li>
                ))}
              </ul>
            </div>

            <div>
              <h3 className="mb-2 text-lg font-semibold">Simboli che uso di più</h3>
              <ul className="flex flex-col gap-1">
                {Object.entries(p.symbolUsage).map(([symbol, count]) => (
                  <li key={symbol} className="flex items-center gap-3">
                    <span className="w-8 text-center text-xl font-semibold text-accent">{symbol}</span>
                    <span className="h-3 rounded-full bg-accent" style={{ width: `${(count / maxSymbol) * 60}%`, minWidth: 4 }} aria-hidden="true" />
                    <span className="text-sm text-ink-soft">{count}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <h3 className="mb-2 text-lg font-semibold">I miei esempi personali ({p.fewShotExamples.length})</h3>
              {p.fewShotExamples.length === 0 ? (
                <p className="text-ink-soft">Ancora nessuno: modifica uno schema e salvalo per crearne.</p>
              ) : (
                <ul className="flex flex-col gap-2">
                  {p.fewShotExamples.slice(0, 5).map((ex, i) => (
                    <li key={i} className="rounded-lg border border-line p-3 text-sm">
                      <p className="mb-1 text-ink-soft">{ex.sourceParagraph}</p>
                      <p className="font-semibold">
                        {ex.userRow.leftAnchor} | {stripBold(ex.userRow.centerConcept.variants[ex.userRow.centerConcept.activeLevel])}{' '}
                        {ex.userRow.logicalOperator}{' '}
                        {ex.userRow.rightTarget.isTriggerQuestion
                          ? ex.userRow.rightTarget.questionText
                          : stripBold(ex.userRow.rightTarget.answerVariants[ex.userRow.rightTarget.activeLevel])}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <p className="text-sm text-ink-soft">Salvataggi con apprendimento: {p.diffHistory.length}</p>
            <div>
              <Button
                variant="danger"
                onClick={() =>
                  window.confirm('Riportare il profilo allo stato iniziale? Gli esempi personali verranno cancellati.') &&
                  styleProfileRepository.save({ ...createMariaStyleProfile(), id: p.id, name: p.name })
                }
              >
                Reimposta profilo
              </Button>
            </div>
          </Card>
        );
      })}
    </div>
  );
}
