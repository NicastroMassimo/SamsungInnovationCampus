/**
 * CORREZIONE ORTOGRAFICA MENTRE SI SCRIVE (in locale sul backend, senza AI)
 * ------------------------------------------------------------------------
 * Quando lo studente termina una parola con spazio o punteggiatura, controlla
 * la frase corrente tramite `/api/correct-text` (pyspellchecker) e restituisce
 * la sola sostituzione dell'ultima parola se serve.
 */
import { correctText, isBackendConfigured } from '../api/backend-client';

export interface LiveFix {
  at: number;
  before: string;
  after: string;
}

export function shouldTriggerLiveCorrect(prev: string, next: string, caret: number): boolean {
  if (!isBackendConfigured() || import.meta.env.MODE === 'test') return false;
  if (next.length <= prev.length || caret < 2) return false;
  return /[\s.,;:!?)]/.test(next[caret - 1] ?? '') && /[A-Za-zÀ-ÿ]/.test(next[caret - 2] ?? '');
}

/**
 * Controlla l'ultima parola appena completata prima del cursore.
 * Restituisce `null` se corretta o se il backend non risponde.
 */
export async function checkLastWord(value: string, caret: number): Promise<LiveFix | null> {
  const before = value.slice(0, caret - 1);
  const m = before.match(/([A-Za-zÀ-ÿ]+['’])?([A-Za-zÀ-ÿ]+)$/);
  if (!m) return null;
  const wordStart = before.length - m[0].length;
  const sentenceStart = Math.max(before.lastIndexOf('.'), before.lastIndexOf('!'), before.lastIndexOf('?'), before.lastIndexOf('\n')) + 1;
  try {
    const { changes } = await correctText(before.slice(sentenceStart));
    const change = changes.length ? changes[changes.length - 1] : undefined;
    if (!change || change.before !== m[0] || change.after === m[0]) return null;
    return { at: wordStart, before: m[0], after: change.after };
  } catch {
    return null;
  }
}
