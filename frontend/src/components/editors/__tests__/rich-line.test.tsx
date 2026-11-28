/** Casella di testo ricco: scrivendo, il cursore resta dopo l'ultima lettera scritta. */
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { getOffsets, setOffsets } from '../../../services/rich-text';
import { RichLine } from '../RichLine';

afterEach(cleanup);

/** Come la tela: dopo una modifica si ridisegna PRIMA con il testo vecchio, POI con quello nuovo. */
let update: (text: string) => void = () => {};
let redrawOld: () => void = () => {};
function LaggingBox() {
  const [text, setText] = useState('Nuovo');
  const [, setTick] = useState(0);
  update = setText;
  redrawOld = () => setTick((t) => t + 1);
  return <RichLine editable text={text} onChange={() => redrawOld()} />;
}

const type = (box: HTMLElement, text: string) => {
  box.textContent = text;
  setOffsets(box, text.length);
  fireEvent.input(box);
};

describe('RichLine', () => {
  it('il testo in ritardo non riporta indietro il cursore', () => {
    const { getByRole } = render(<LaggingBox />);
    const box = getByRole('textbox');
    act(() => box.focus());
    // scrive "E": la casella riceve prima "Nuovo" (vecchio), poi "NuovoE"
    act(() => type(box, 'NuovoE'));
    expect(box.textContent).toBe('NuovoE');
    act(() => update('NuovoE'));
    expect(box.textContent).toBe('NuovoE');
    expect(getOffsets(box)).toEqual({ start: 6, end: 6 });
    // due lettere prima che arrivi il testo nuovo
    act(() => type(box, 'NuovoEf'));
    act(() => type(box, 'NuovoEff'));
    act(() => update('NuovoEf'));
    expect(box.textContent).toBe('NuovoEff');
    act(() => update('NuovoEff'));
    expect(getOffsets(box)).toEqual({ start: 8, end: 8 });
  });

  it('Annulla mentre si scrive riporta davvero il testo di prima (anche se è "vecchio")', () => {
    vi.useFakeTimers();
    try {
      const { getByRole } = render(<LaggingBox />);
      const box = getByRole('textbox');
      act(() => box.focus());
      act(() => type(box, 'NuovoE'));
      act(() => update('NuovoE'));
      // Annulla: torna "Nuovo", e dopo non arriva nessun testo più nuovo
      act(() => update('Nuovo'));
      act(() => vi.advanceTimersByTime(400));
      expect(box.textContent).toBe('Nuovo');
    } finally {
      vi.useRealTimers();
    }
  });

  it('un cambio da fuori (es. Annulla) si vede subito', () => {
    const { getByRole } = render(<LaggingBox />);
    const box = getByRole('textbox');
    act(() => box.focus());
    act(() => type(box, 'NuovoE'));
    act(() => update('NuovoE'));
    act(() => update('Altro'));
    expect(box.textContent).toBe('Altro');
  });
});
