/**
 * VISTA 2 — CAVIARDAGE DIDATTICO
 * ------------------------------
 * Il testo originale del libro, parola per parola. Clic su una parola:
 * la barra (kept=false) o la riattiva (kept=true).
 * Le parole sottolineate a puntini sono risposte nascoste delle domande-trigger.
 */
import { useState } from 'react';
import type { CaviardageToken } from '../../domain/study-schema';
import { keptRatio, setTokensByPos, toggleToken } from '../../services/schema-service';
import type { ViewProps } from './view-props';

/** Tipi grammaticali (da spaCy) che si possono barrare tutti insieme. */
const POS_GROUPS: { pos: string; label: string }[] = [
  { pos: 'DET', label: 'Articoli' },
  { pos: 'ADP', label: 'Preposizioni' },
  { pos: 'AUX', label: 'Ausiliari' },
  { pos: 'CCONJ', label: 'Congiunzioni' },
  { pos: 'FUNC', label: 'Parole vuote' },
];

const isPunct = (t: CaviardageToken) => t.pos === 'PUNCT' || /^[,.;:!?()«»"]$/.test(t.text);

export function CaviardageView({ schema, apply }: ViewProps) {
  const [useSymbols, setUseSymbols] = useState(true);
  const [showReduced, setShowReduced] = useState(true);
  const stats = keptRatio(schema.blocks);
  const presentPos = new Set(schema.blocks.flatMap((b) => b.caviardageTokens.map((t) => t.pos)));

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-5">
      {/* Barra strumenti del caviardage */}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3 rounded-xl border border-line bg-surface px-4 py-3">
        <p className="font-semibold">
          Parole tenute: {stats.kept}/{stats.total}{' '}
          <span className="font-normal text-ink-soft">(testo ridotto del {Math.round((1 - stats.ratio) * 100)}%)</span>
        </p>
        <label className="flex cursor-pointer items-center gap-2">
          <input type="checkbox" className="h-5 w-5 accent-accent" checked={useSymbols} onChange={(e) => setUseSymbols(e.target.checked)} />
          Usa i simboli (+, ≠…)
        </label>
        <label className="flex cursor-pointer items-center gap-2">
          <input type="checkbox" className="h-5 w-5 accent-accent" checked={showReduced} onChange={(e) => setShowReduced(e.target.checked)} />
          Mostra testo ridotto
        </label>
        <div className="flex flex-wrap items-center gap-2">
          {POS_GROUPS.filter((g) => presentPos.has(g.pos)).map((g) => (
            <span key={g.pos} className="inline-flex overflow-hidden rounded-lg border border-line text-sm">
              <span className="bg-surface-2 px-2 py-1">{g.label}</span>
              <button
                type="button"
                className="px-2 py-1 hover:bg-surface-2"
                onClick={() => apply(setTokensByPos(g.pos, false))}
                title={`Barra tutti: ${g.label}`}
              >
                barra
              </button>
              <button
                type="button"
                className="border-l border-line px-2 py-1 hover:bg-surface-2"
                onClick={() => apply(setTokensByPos(g.pos, true))}
                title={`Riattiva tutti: ${g.label}`}
              >
                riattiva
              </button>
            </span>
          ))}
        </div>
      </div>

      <ol className="flex flex-col gap-5">
        {schema.blocks.map((block) => {
          const reduced = block.caviardageTokens
            .filter((t) => t.kept && !isPunct(t))
            .map((t) => (useSymbols && t.symbolReplacement ? t.symbolReplacement : t.text))
            .join(' ');
          return (
            <li key={block.id} className="rounded-xl border border-line bg-surface p-5">
              <p className="mb-2 text-sm font-semibold uppercase tracking-wide text-ink-soft">Paragrafo {block.order}</p>
              <p className="text-xl leading-[2.1]">
                {block.caviardageTokens.map((token, i) =>
                  isPunct(token) ? (
                    <span key={token.id} className="text-ink-soft">
                      {token.text}
                    </span>
                  ) : (
                    <span key={token.id}>
                      {i > 0 && ' '}
                      <TokenButton token={token} useSymbols={useSymbols} onToggle={() => apply(toggleToken(block.id, token.id))} />
                    </span>
                  ),
                )}
              </p>
              {showReduced && (
                <p className="mt-3 rounded-lg bg-anchor px-3 py-2 font-semibold text-anchor-ink">
                  <span className="sr-only">Testo ridotto: </span>
                  {reduced || '—'}
                </p>
              )}
            </li>
          );
        })}
      </ol>

      <p className="text-sm text-ink-soft">
        Legenda: <span className="line-through opacity-50">parola barrata</span> ·{' '}
        <span className="underline decoration-question decoration-dotted decoration-2 underline-offset-4">risposta nascosta</span> ·{' '}
        <span className="rounded bg-accent-soft px-1">+</span> simbolo
      </p>
    </div>
  );
}

function TokenButton({ token, useSymbols, onToggle }: { token: CaviardageToken; useSymbols: boolean; onToggle: () => void }) {
  const showSymbol = useSymbols && token.kept && token.symbolReplacement;
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={token.kept}
      aria-label={`${token.text}: ${token.kept ? 'tenuta' : 'barrata'}`}
      className={[
        'rounded px-0.5 hover:bg-surface-2',
        token.kept ? 'font-semibold text-ink' : 'text-ink-soft line-through decoration-2 opacity-50',
        token.isHiddenAnswer ? 'underline decoration-question decoration-dotted decoration-2 underline-offset-4' : '',
        showSymbol ? 'bg-accent-soft px-1.5' : '',
      ].join(' ')}
      title={token.pos ? `Tipo: ${token.pos}` : undefined}
    >
      {showSymbol ? token.symbolReplacement : token.text}
    </button>
  );
}
