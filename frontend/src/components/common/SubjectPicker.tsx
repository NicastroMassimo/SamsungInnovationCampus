/** Menu "Materia": in quale cartella sta (o andrà) uno schema. Vuoto = "Senza materia". */
import { useLiveQuery } from 'dexie-react-hooks';
import { subjectRepository } from '../../repositories/subject-repository';

export function SubjectPicker({
  value,
  onChange,
  id,
  label = 'Materia',
  className = '',
}: {
  value: string | undefined;
  onChange: (subjectId: string | undefined) => void;
  id: string;
  label?: string;
  className?: string;
}) {
  const subjects = useLiveQuery(() => subjectRepository.list(), []) ?? [];
  // Una materia cancellata nel frattempo vale come "Senza materia"
  const current = subjects.some((s) => s.id === value) ? value : '';
  return (
    <select
      id={id}
      aria-label={label}
      value={current}
      onChange={(e) => onChange(e.target.value || undefined)}
      className={`min-h-10 rounded-lg border border-line bg-surface px-3 ${className}`}
    >
      <option value="">Senza materia</option>
      {subjects.map((s) => (
        <option key={s.id} value={s.id}>
          {s.name}
        </option>
      ))}
    </select>
  );
}
