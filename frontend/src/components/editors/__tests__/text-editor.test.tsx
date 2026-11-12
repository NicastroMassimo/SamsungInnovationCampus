/** L'editor di testo usato come farebbe lo studente: scrive, va a capo, rientra. */
import { fireEvent, render, screen } from '@testing-library/react';
import { produce } from 'immer';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import type { StudySchema } from '../../../domain/study-schema';
import type { Recipe } from '../../../services/schema-ops';
import { TextEditor } from '../TextEditor';

const start: StudySchema = {
  formatVersion: 2, id: 's', title: 'T', createdAt: '', updatedAt: '', schemaType: 'indented_page', mode: 'draft', sources: [], links: [],
  elements: [{ id: 'a', parentId: null, text: 'Ariosto', kind: 'text', indent: 0 }],
};

let latest = start;
function Harness() {
  const [schema, setSchema] = useState(start);
  latest = schema;
  return <TextEditor schema={schema} apply={(r: Recipe) => setSchema((s) => produce(s, r))} />;
}

describe('TextEditor', () => {
  it('Invio crea una riga, Tab a inizio riga la rientra', () => {
    render(<Harness />);
    const line = screen.getByDisplayValue('Ariosto') as HTMLTextAreaElement;
    line.setSelectionRange(7, 7);
    fireEvent.keyDown(line, { key: 'Enter' });
    expect(latest.elements).toHaveLength(2);
    const second = screen.getAllByRole('textbox')[1] as HTMLTextAreaElement;
    fireEvent.change(second, { target: { value: 'ironia' } });
    second.setSelectionRange(0, 0);
    fireEvent.keyDown(second, { key: 'Tab' });
    expect(latest.elements[1]).toMatchObject({ text: 'ironia', indent: 1, parentId: 'a' });
  });
});
