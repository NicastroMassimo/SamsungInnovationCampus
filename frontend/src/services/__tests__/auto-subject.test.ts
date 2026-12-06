import { describe, expect, it } from 'vitest';
import { suggestSubject } from '../auto-subject';
import type { Subject } from '../../domain/subject';

const SUBJECTS: Subject[] = [
  { id: 'sub_bio', name: 'Biologia', color: '#2e8b67', createdAt: '2026-11-01T00:00:00Z' },
  { id: 'sub_lit', name: 'Letteratura tedesca', color: '#3456c6', createdAt: '2026-11-01T00:00:00Z' },
  { id: 'sub_storia', name: 'Storia contemporanea', color: '#c6841d', createdAt: '2026-11-01T00:00:00Z' },
];

describe('suggestSubject', () => {
  it('riconosce la materia dal titolo o dal nome del file', () => {
    expect(suggestSubject({ fileName: 'Appunti_Biologia_Cap2.pdf' }, SUBJECTS)).toBe('sub_bio');
    expect(suggestSubject({ title: 'Letteratura tedesca - Zweig' }, SUBJECTS)).toBe('sub_lit');
  });

  it('usa anche i titoli degli schemi già presenti nella materia', () => {
    const schemas = [{ title: 'Stefan Zweig - Grand Budapest', subjectId: 'sub_lit' }];
    expect(suggestSubject({ title: 'Lezione su Stefan Zweig' }, SUBJECTS, schemas)).toBe('sub_lit');
  });

  it('non tira a indovinare quando non c’è corrispondenza', () => {
    expect(suggestSubject({ title: 'Appunti vari', text: 'Testo completamente generico senza riferimenti.' }, SUBJECTS)).toBeUndefined();
  });
});
