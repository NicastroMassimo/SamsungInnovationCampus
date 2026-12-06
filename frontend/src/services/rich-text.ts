/**
 * TESTO RICCO: FORMATO DI SINGOLE LETTERE O PAROLE
 * ------------------------------------------------
 * Il testo di un elemento resta testo semplice (`text`); il formato dei pezzi sta in
 * `marks`: [{ start, end, bold, font, textColor, ... }], come le "porzioni" di Word.
 * Il formato di un carattere = formato dell'elemento (`look`) + quello del suo pezzo.
 *
 * Per restare semplici e senza errori, le operazioni lavorano carattere per carattere
 * (le righe di uno schema sono corte): si espande in un elenco di stili, si modifica,
 * e si ricompatta in pezzi.
 *
 * Qui stanno anche le funzioni per la casella modificabile (RichLine): da testo e pezzi
 * a HTML, dall'HTML della casella a testo e pezzi, e la posizione del cursore.
 */
import { fontCss } from '../domain/fonts';
import type { Look, TextMark } from '../domain/study-schema';

export type MarkStyle = Omit<TextMark, 'start' | 'end'>;
const KEYS = ['bold', 'italic', 'underline', 'font', 'fontSize', 'textColor', 'lineSpacing'] as const;
type Key = (typeof KEYS)[number];
const SAFE_HEX_COLOR = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;

const clean = (style: MarkStyle): MarkStyle => {
  const out: MarkStyle = {};
  for (const k of KEYS) if (style[k] !== undefined) (out as Record<Key, unknown>)[k] = style[k];
  return out;
};
const same = (a: MarkStyle, b: MarkStyle) => KEYS.every((k) => a[k] === b[k]);

/** Lo stile di ogni carattere del testo. */
export function perChar(text: string, marks: TextMark[] = []): MarkStyle[] {
  const styles: MarkStyle[] = Array.from({ length: text.length }, () => ({}));
  for (const m of marks) {
    const s = clean(m);
    for (let i = Math.max(0, m.start); i < Math.min(text.length, m.end); i += 1) styles[i] = { ...styles[i], ...s };
  }
  return styles;
}

/** Da stili per carattere a pezzi: solo dove c'è un formato, unendo i caratteri vicini uguali. */
export function compress(styles: MarkStyle[]): TextMark[] {
  const out: TextMark[] = [];
  styles.forEach((style, i) => {
    const s = clean(style);
    if (!Object.keys(s).length) return;
    const last = out[out.length - 1];
    if (last && last.end === i && same(last, s)) last.end = i + 1;
    else out.push({ start: i, end: i + 1, ...s });
  });
  return out;
}

/**
 * Applica un formato ai caratteri da `start` a `end`. Un valore `undefined` toglie quella
 * proprietà (torna al formato dell'elemento); `false` la spegne esplicitamente.
 */
export function applyStyle(text: string, marks: TextMark[] | undefined, start: number, end: number, patch: Partial<MarkStyle>): TextMark[] {
  const styles = perChar(text, marks);
  for (let i = Math.max(0, start); i < Math.min(text.length, end); i += 1) styles[i] = { ...styles[i], ...patch };
  return compress(styles);
}

/** Pezzi dal carattere `from` al carattere `to`, con le posizioni riportate a partire da 0. */
export function sliceMarks(text: string, marks: TextMark[] | undefined, from: number, to = text.length): TextMark[] {
  return compress(perChar(text, marks).slice(from, to));
}

/** Pezzi di due testi messi uno dopo l'altro. */
export function concatMarks(a: string, aMarks: TextMark[] | undefined, b: string, bMarks: TextMark[] | undefined): TextMark[] {
  return compress([...perChar(a, aMarks), ...perChar(b, bMarks)]);
}

/**
 * Il testo è cambiato senza passare dalla casella ricca (Tab inserito, elenco, correzione...):
 * i pezzi prima e dopo la parte cambiata restano dov'erano; i caratteri nuovi prendono il
 * formato del carattere che li precede, come quando si scrive in Word.
 */
export function adjustMarks(oldText: string, newText: string, marks: TextMark[] | undefined): TextMark[] | undefined {
  if (!marks?.length || oldText === newText) return marks;
  let p = 0;
  while (p < oldText.length && p < newText.length && oldText[p] === newText[p]) p += 1;
  let s = 0;
  while (s < oldText.length - p && s < newText.length - p && oldText[oldText.length - 1 - s] === newText[newText.length - 1 - s]) s += 1;
  const old = perChar(oldText, marks);
  const inserted = newText.length - p - s;
  const inherit = p > 0 ? old[p - 1] : {};
  const styles = [...old.slice(0, p), ...Array.from({ length: inserted }, () => ({ ...inherit })), ...old.slice(oldText.length - s)];
  const out = compress(styles);
  return out.length ? out : undefined;
}

/** Il testo diviso in pezzi con lo stesso formato (per disegnarlo o per il file Word). */
export function segments(text: string, marks: TextMark[] | undefined): { text: string; style: MarkStyle }[] {
  const styles = perChar(text, marks);
  const out: { text: string; style: MarkStyle }[] = [];
  for (let i = 0; i < text.length; i += 1) {
    const last = out[out.length - 1];
    if (last && same(last.style, styles[i])) last.text += text[i];
    else out.push({ text: text[i], style: clean(styles[i]) });
  }
  return out;
}

// ---------------------------------------------------------------------------
// Casella modificabile: HTML, lettura del contenuto, posizione del cursore
// ---------------------------------------------------------------------------

const escapeHtml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

/**
 * Testo + pezzi -> HTML della casella. Ogni pezzo è uno <span> con il formato scritto
 * in `data-*` (per rileggerlo) e in `style` (per vederlo). `unit`: 'px' sulla tela e nelle
 * tabelle; 'em' nella pagina, dove tutto è proporzionato al foglio (16 px = 1 em).
 */
export function toHtml(text: string, marks: TextMark[] | undefined, unit: 'px' | 'em' = 'px'): string {
  return segments(text, marks)
    .map(({ text: t, style }) => {
      if (!Object.keys(style).length) return escapeHtml(t);
      const data: string[] = [];
      const css: string[] = [];
      if (style.bold !== undefined) (data.push(`data-b="${style.bold ? 1 : 0}"`), css.push(`font-weight:${style.bold ? 600 : 400}`));
      if (style.italic !== undefined) (data.push(`data-i="${style.italic ? 1 : 0}"`), css.push(`font-style:${style.italic ? 'italic' : 'normal'}`));
      if (style.underline !== undefined)
        (data.push(`data-u="${style.underline ? 1 : 0}"`), css.push(`text-decoration:${style.underline ? 'underline' : 'none'}`));
      if (style.font) {
        const family = fontCss(style.font);
        if (family) (data.push(`data-f="${escapeHtml(style.font)}"`), css.push(`font-family:${family}`));
      }
      if (typeof style.fontSize === 'number' && Number.isFinite(style.fontSize) && style.fontSize >= 6 && style.fontSize <= 120) {
        data.push(`data-s="${style.fontSize}"`);
        css.push(`font-size:${unit === 'em' ? `${style.fontSize / 16}em` : `${style.fontSize}px`}`);
      }
      if (style.textColor && SAFE_HEX_COLOR.test(style.textColor)) {
        data.push(`data-c="${escapeHtml(style.textColor)}"`);
        css.push(`color:${style.textColor}`);
      }
      if (typeof style.lineSpacing === 'number' && Number.isFinite(style.lineSpacing) && style.lineSpacing >= 0.8 && style.lineSpacing <= 4) {
        data.push(`data-lh="${style.lineSpacing}"`);
        css.push(`line-height:${style.lineSpacing}`);
      }
      if (!data.length) return escapeHtml(t);
      return `<span ${data.join(' ')} style="${css.join(';')}">${escapeHtml(t)}</span>`;
    })
    .join('') + (text.endsWith('\n') ? '<br>' : '');
}

/** Il formato scritto in un elemento della casella (attributi data-*). */
function styleOf(el: Element): MarkStyle {
  const s: MarkStyle = {};
  const flag = (name: string) => {
    const v = el.getAttribute(name);
    return v === null ? undefined : v === '1';
  };
  const b = flag('data-b');
  const i = flag('data-i');
  const u = flag('data-u');
  if (b !== undefined) s.bold = b;
  if (i !== undefined) s.italic = i;
  if (u !== undefined) s.underline = u;
  const f = el.getAttribute('data-f');
  if (f && fontCss(f)) s.font = f;
  const size = el.getAttribute('data-s');
  if (size) {
    const n = Number(size);
    if (Number.isFinite(n) && n >= 6 && n <= 120) s.fontSize = n;
  }
  const c = el.getAttribute('data-c');
  if (c && SAFE_HEX_COLOR.test(c)) s.textColor = c;
  const lh = el.getAttribute('data-lh');
  if (lh) {
    const n = Number(lh);
    if (Number.isFinite(n) && n >= 0.8 && n <= 4) s.lineSpacing = n;
  }
  return s;
}

/**
 * Contenuto della casella -> testo + pezzi. Conta i testi e gli "a capo" (<br>) nell'ordine,
 * con il formato degli <span> che li contengono. Elementi estranei (incollati da fuori)
 * valgono solo per il loro testo.
 */
export function fromDom(root: Node): { text: string; marks: TextMark[] } {
  let text = '';
  const styles: MarkStyle[] = [];
  let endsWithBr = false;
  const walk = (node: Node, inherited: MarkStyle) => {
    node.childNodes.forEach((child) => {
      if (child.nodeType === Node.TEXT_NODE) {
        const t = child.textContent ?? '';
        text += t;
        for (let k = 0; k < t.length; k += 1) styles.push(inherited);
        if (t) endsWithBr = false;
      } else if (child.nodeName === 'BR') {
        text += '\n';
        styles.push(inherited);
        endsWithBr = true;
      } else if (child instanceof Element) {
        walk(child, { ...inherited, ...styleOf(child) });
      }
    });
  };
  walk(root, {});
  // Il browser lascia un <br> in fondo alla casella quando la si svuota: non è un "a capo" vero
  if (endsWithBr) {
    text = text.slice(0, -1);
    styles.pop();
  }
  return { text, marks: compress(styles) };
}

/** Quanti caratteri ci sono dall'inizio della casella fino al punto (node, offset). */
function offsetOf(root: Node, node: Node, offset: number): number {
  const range = document.createRange();
  range.setStart(root, 0);
  range.setEnd(node, offset);
  return fromDom(range.cloneContents()).text.length;
}

/** Inizio e fine della selezione dentro la casella (in caratteri), o null se non è lì. */
export function getOffsets(root: HTMLElement): { start: number; end: number } | null {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0) return null;
  const range = sel.getRangeAt(0);
  if (!root.contains(range.startContainer) || !root.contains(range.endContainer)) return null;
  return { start: offsetOf(root, range.startContainer, range.startOffset), end: offsetOf(root, range.endContainer, range.endOffset) };
}

/** Il punto della casella che corrisponde al carattere `pos`. */
function pointAt(root: Node, pos: number): { node: Node; offset: number } {
  let left = pos;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let last: Node | null = null;
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const len = n.textContent?.length ?? 0;
    if (left <= len) return { node: n, offset: left };
    left -= len;
    last = n;
  }
  return last ? { node: last, offset: last.textContent?.length ?? 0 } : { node: root, offset: root.childNodes.length };
}

/** Mette il cursore (o la selezione) ai caratteri indicati. */
export function setOffsets(root: HTMLElement, start: number, end = start) {
  const sel = window.getSelection();
  if (!sel) return;
  const a = pointAt(root, start);
  const b = pointAt(root, end);
  const range = document.createRange();
  range.setStart(a.node, a.offset);
  range.setEnd(b.node, b.offset);
  sel.removeAllRanges();
  sel.addRange(range);
}

// ---------------------------------------------------------------------------
// Barra "Testo" su una parte selezionata
// ---------------------------------------------------------------------------

/**
 * Il formato effettivo di ogni carattere selezionato (formato dell'elemento + quello del
 * pezzo), nella stessa forma del formato di una riga: così la barra "Testo" mostra acceso
 * il grassetto se tutta la selezione è in grassetto, la dimensione del primo carattere, ecc.
 */
export function selectionLooks(look: Look | undefined, text: string, marks: TextMark[] | undefined, start: number, end: number): Look[] {
  const base = look ?? {};
  const styles = perChar(text, marks).slice(start, end);
  return styles.map((s) => {
    const out: Look = { ...base };
    for (const k of KEYS) if (s[k] !== undefined) (out as Record<Key, unknown>)[k] = s[k];
    return out;
  });
}

/**
 * Da una modifica della barra (pensata per righe intere) a una modifica di pezzi.
 * Un valore uguale a quello dell'elemento si toglie dal pezzo (resta quello della riga);
 * "togliere il grassetto" da una parte di una riga in grassetto diventa `false`.
 * L'allineamento vale per la riga intera e qui non c'entra.
 */
export function markPatch(look: Look | undefined, patch: Partial<Look>): Partial<MarkStyle> {
  const base = look ?? {};
  const out: Partial<MarkStyle> = {};
  for (const k of KEYS) {
    if (!(k in patch)) continue;
    const isFlag = k === 'bold' || k === 'italic' || k === 'underline';
    const value = isFlag ? !!patch[k] : patch[k];
    const lineValue = isFlag ? !!base[k] : base[k];
    (out as Record<Key, unknown>)[k] = value === lineValue ? undefined : value;
  }
  return out;
}
