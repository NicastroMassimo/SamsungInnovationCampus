/** L'editor di testo usato come farebbe lo studente: scrive, va a capo, rientra. */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { produce } from 'immer';
import { useState } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import type { StudySchema } from '../../../domain/study-schema';
import type { Recipe } from '../../../services/schema-ops';
import { TextEditor } from '../TextEditor';
import { SettingsProvider } from '../../../hooks/useSettings';
import { setOffsets } from '../../../services/rich-text';

const start: StudySchema = {
  formatVersion: 2,
  id: 's',
  title: 'T',
  createdAt: '',
  updatedAt: '',
  schemaType: 'indented_page',
  mode: 'draft',
  sources: [],
  links: [],
  elements: [{ id: 'a', parentId: null, text: 'Ariosto', kind: 'text', indent: 0 }],
};

let latest = start;
function Harness() {
  const [schema, setSchema] = useState(start);
  const [focused, setFocused] = useState<string | null>(null);
  latest = schema;
  return <TextEditor schema={schema} apply={(r: Recipe) => setSchema((s) => produce(s, r))} focusedId={focused} onFocusChange={setFocused} />;
}

const renderEditor = () =>
  render(
    <SettingsProvider>
      <Harness />
    </SettingsProvider>,
  );

afterEach(cleanup);

describe('TextEditor', () => {
  it('Invio crea una riga, Tab a inizio riga la rientra', () => {
    renderEditor();
    const line = screen.getAllByRole('textbox')[0];
    expect(line.textContent).toBe('Ariosto');
    setOffsets(line, 7);
    fireEvent.keyDown(line, { key: 'Enter' });
    expect(latest.elements).toHaveLength(2);
    const second = screen.getAllByRole('textbox')[1];
    second.textContent = 'ironia';
    fireEvent.input(second);
    setOffsets(second, 0);
    fireEvent.keyDown(second, { key: 'Tab' });
    expect(latest.elements[1]).toMatchObject({ text: 'ironia', indent: 1, parentId: 'a' });
  });

  it('il formato si dà anche a poche lettere: barra "Testo" e Ctrl+I', () => {
    renderEditor();
    const line = screen.getAllByRole('textbox')[0];
    fireEvent.focus(line);
    setOffsets(line, 0, 3);
    fireEvent.mouseUp(line);
    fireEvent.click(screen.getByRole('button', { name: 'Grassetto' }));
    expect(latest.elements[0].marks).toEqual([{ start: 0, end: 3, bold: true }]);
    expect(latest.elements[0].look?.bold).toBeUndefined();
    // la riga mostra il pezzo in grassetto e il resto normale
    expect(line.querySelector('[data-b="1"]')?.textContent).toBe('Ari');
    setOffsets(line, 3, 7);
    fireEvent.keyDown(line, { key: 'i', ctrlKey: true });
    expect(latest.elements[0].marks).toEqual([
      { start: 0, end: 3, bold: true },
      { start: 3, end: 7, italic: true },
    ]);
  });
});
