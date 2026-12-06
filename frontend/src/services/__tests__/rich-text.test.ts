/** Formato di singole lettere o parole: operazioni sul testo e casella modificabile. */
import { describe, expect, it } from 'vitest';
import { produce } from 'immer';
import { adjustMarks, applyStyle, concatMarks, fromDom, getOffsets, markPatch, segments, selectionLooks, setOffsets, sliceMarks, toHtml } from '../rich-text';
import { setLookMany } from '../schema-ops';
import type { StudySchema } from '../../domain/study-schema';

describe('pezzi formattati', () => {
  const text = 'Stefan Zweig rinascita';

  it('grassetto su una parola, poi colore su una parte che si sovrappone', () => {
    let marks = applyStyle(text, [], 0, 6, { bold: true });
    expect(marks).toEqual([{ start: 0, end: 6, bold: true }]);
    marks = applyStyle(text, marks, 3, 12, { textColor: '#b91c1c' });
    expect(segments(text, marks).map((s) => [s.text, s.style])).toEqual([
      ['Ste', { bold: true }],
      ['fan', { bold: true, textColor: '#b91c1c' }],
      [' Zweig', { textColor: '#b91c1c' }],
      [' rinascita', {}],
    ]);
  });

  it('togliere un formato (undefined) e spegnerlo (false) sono cose diverse', () => {
    const bold = applyStyle(text, [], 0, 6, { bold: true });
    expect(applyStyle(text, bold, 0, 6, { bold: undefined })).toEqual([]);
    expect(applyStyle(text, bold, 0, 3, { bold: false })).toEqual([
      { start: 0, end: 3, bold: false },
      { start: 3, end: 6, bold: true },
    ]);
  });

  it('dividere e unire righe porta con sé i pezzi', () => {
    const marks = applyStyle(text, [], 7, 12, { italic: true });
    expect(sliceMarks(text, marks, 7)).toEqual([{ start: 0, end: 5, italic: true }]);
    expect(concatMarks('ab', [{ start: 0, end: 1, bold: true }], 'cd', [{ start: 1, end: 2, italic: true }])).toEqual([
      { start: 0, end: 1, bold: true },
      { start: 3, end: 4, italic: true },
    ]);
  });

  it('testo cambiato da fuori: i pezzi si spostano, i caratteri nuovi prendono il formato di quello prima', () => {
    const marks = [{ start: 7, end: 12, bold: true }];
    expect(adjustMarks(text, `• ${text}`, marks)).toEqual([{ start: 9, end: 14, bold: true }]);
    expect(adjustMarks('ab', 'aXb', [{ start: 0, end: 1, bold: true }])).toEqual([{ start: 0, end: 2, bold: true }]);
  });
});

describe('barra "Testo" su una parte', () => {
  it('formato effettivo delle lettere selezionate e modifica giusta dei pezzi', () => {
    const marks = [{ start: 0, end: 3, bold: true }];
    expect(selectionLooks({ textColor: '#1d4ed8' }, 'Ariosto', marks, 0, 4).map((l) => !!l.bold)).toEqual([true, true, true, false]);
    // in una riga in grassetto, togliere il grassetto a una parte = false; rimetterlo = torna quello della riga
    expect(markPatch({ bold: true }, { bold: undefined })).toEqual({ bold: false });
    expect(markPatch({ bold: true }, { bold: true })).toEqual({ bold: undefined });
    expect(markPatch(undefined, { textColor: '#b91c1c', align: 'center' })).toEqual({ textColor: '#b91c1c' });
  });

  it('un formato dato alla riga intera vale per tutte le sue lettere', () => {
    const schema = {
      formatVersion: 2,
      id: 's',
      title: 'T',
      createdAt: '',
      updatedAt: '',
      schemaType: 'indented_page',
      mode: 'draft',
      sources: [],
      links: [],
      elements: [{ id: 'a', parentId: null, text: 'Ariosto', kind: 'text', marks: [{ start: 0, end: 3, bold: true, textColor: '#b91c1c' }] }],
    } as StudySchema;
    const next = produce(schema, setLookMany(['a'], { textColor: '#15803d' }));
    expect(next.elements[0].marks).toEqual([{ start: 0, end: 3, bold: true }]);
    expect(next.elements[0].look).toEqual({ textColor: '#15803d' });
  });

  it('il <br> lasciato dal browser in una casella vuota non è un "a capo"', () => {
    const box = document.createElement('div');
    box.innerHTML = '<br>';
    expect(fromDom(box).text).toBe('');
  });

  it('un "a capo" finale resta visibile (<br>) e si rilegge esattamente come \\n', () => {
    const box = document.createElement('div');
    const html = toHtml('prima riga\n', []);
    expect(html).toBe('prima riga\n<br>');
    box.innerHTML = html;
    expect(fromDom(box).text).toBe('prima riga\n');
  });
});

describe('casella modificabile', () => {
  it('HTML -> testo e pezzi uguali a quelli di partenza, anche con TAB e caratteri speciali', () => {
    const text = 'a <b> & c\tfine';
    const marks = [{ start: 2, end: 5, bold: true, textColor: '#1d4ed8', fontSize: 20, font: 'comic' }];
    const box = document.createElement('div');
    box.innerHTML = toHtml(text, marks);
    expect(fromDom(box)).toEqual({ text, marks });
  });

  it('posizione del cursore: si legge e si scrive in caratteri', () => {
    const box = document.createElement('div');
    document.body.appendChild(box);
    box.innerHTML = toHtml('Stefan Zweig', [{ start: 0, end: 6, bold: true }]);
    setOffsets(box, 3, 9);
    expect(getOffsets(box)).toEqual({ start: 3, end: 9 });
    box.remove();
  });

  it('interlinea parziale (lineSpacing) sopravvive al passaggio HTML -> DOM', () => {
    const text = 'sinistra\tdestra';
    const marks = [{ start: 9, end: 15, lineSpacing: 2 }];
    const box = document.createElement('div');
    box.innerHTML = toHtml(text, marks);
    expect(box.querySelector('[data-lh="2"]')?.textContent).toBe('destra');
    expect(fromDom(box)).toEqual({ text, marks });
  });

  it('blocca payload XSS in colori, font e valori fuori scala', () => {
    const html = toHtml('ciao', [
      { start: 0, end: 4, textColor: '" onmouseover="alert(1)', font: 'evil;background:url(javascript:alert(1))' },
    ]);
    expect(html).not.toContain('onmouseover');
    expect(html).not.toContain('javascript:');
    expect(html).toBe('ciao');
  });
});
