/**
 * ELENCHI PUNTATI E NUMERATI DENTRO UN TESTO
 * ------------------------------------------
 * Il testo di un elemento resta testo semplice: un elenco è fatto di righe che
 * iniziano con "• " (puntato) o con "1. ", "2. "... (numerato). Così si vede uguale
 * sulla tela, nella pagina, nel file Word e nella stampa, e l'AI lo legge e lo scrive
 * senza regole speciali (molte mappe vere hanno già elenchi così nei riquadri).
 */
export type ListKind = 'bullet' | 'number';

const BULLET = /^(\s*)[•●▪◦‣∙-]\s+/;
const NUMBER = /^(\s*)\d+[.)]\s+/;

/** Toglie l'eventuale segno di elenco all'inizio della riga, tenendo il rientro. */
function bare(line: string): string {
  return line.replace(BULLET, '$1').replace(NUMBER, '$1');
}

export function listKindOf(line: string): ListKind | null {
  if (BULLET.test(line)) return 'bullet';
  if (NUMBER.test(line)) return 'number';
  return null;
}

/**
 * Mette o toglie l'elenco su tutte le righe non vuote del testo.
 * Se tutte le righe sono già un elenco di quel tipo, l'elenco viene tolto;
 * altrimenti ogni riga diventa una voce (un elenco di altro tipo viene convertito).
 */
export function toggleList(text: string, kind: ListKind): string {
  const lines = text.split('\n');
  const filled = lines.filter((l) => l.trim());
  // Riga vuota singola: mostra subito il pallino o il numero così lo studente lo vede comparire
  if (filled.length === 0) {
    return lines.map((_, idx) => (kind === 'bullet' ? '• ' : `${idx + 1}. `)).join('\n');
  }
  const already = filled.every((l) => listKindOf(l) === kind);
  let n = 0;
  return lines
    .map((line) => {
      if (!line.trim()) return line;
      const plain = bare(line);
      if (already) return plain;
      const indent = plain.match(/^\s*/)?.[0] ?? '';
      n += 1;
      return `${indent}${kind === 'bullet' ? '• ' : `${n}. `}${plain.trimStart()}`;
    })
    .join('\n');
}

/**
 * Tasto Invio dentro una voce di elenco: restituisce cosa inserire per andare a capo
 * continuando l'elenco ("\n• " oppure "\n3. "), o null se la riga non è un elenco.
 * `before` è il testo che precede il cursore.
 */
export function continueList(before: string): string | null {
  const line = before.slice(before.lastIndexOf('\n') + 1);
  const bullet = line.match(BULLET);
  if (bullet) return `\n${bullet[0]}`;
  const number = line.match(/^(\s*)(\d+)([.)])\s+/);
  if (number) return `\n${number[1]}${Number(number[2]) + 1}${number[3]} `;
  return null;
}

/** true se la riga del cursore è una voce vuota (solo il segno): Invio la chiude e termina l'elenco. */
export function isEmptyItem(before: string): boolean {
  const line = before.slice(before.lastIndexOf('\n') + 1);
  return listKindOf(line) !== null && bare(line).trim() === '';
}
