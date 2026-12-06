/**
 * APPUNTI / CLIPBOARD PER PC E TABLET
 * -----------------------------------
 * Su tablet o contesti non-HTTPS il browser può bloccare `navigator.clipboard.readText()`.
 * Manteniamo quindi sia gli appunti di sistema sia una copia interna in memoria:
 *  - Copia / Taglia scrive sempre in entrambi;
 *  - Incolla legge dagli appunti di sistema (così funziona anche da altre app) e,
 *    se il browser non lo permette o è vuoto, usa subito l'ultimo testo copiato in marIA.
 */

let internalBuffer = '';

export async function writeClipboard(text: string): Promise<void> {
  internalBuffer = text;
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return;
    } catch {
      // Prosegue con il ripiego compatibile su browser/tablet più restrittivi
    }
  }
  if (typeof document === 'undefined') return;
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  try {
    document.execCommand('copy');
  } catch {
    /* la copia interna resta comunque disponibile */
  }
  ta.remove();
}

export async function readClipboard(): Promise<string> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.readText) {
    try {
      const text = await navigator.clipboard.readText();
      if (text) return text.replace(/\r\n?/g, '\n');
    } catch {
      // Su iPad/tablet o senza permesso: usa il testo copiato dentro l'app
    }
  }
  return internalBuffer.replace(/\r\n?/g, '\n');
}

export function clearInternalClipboard(): void {
  internalBuffer = '';
}
