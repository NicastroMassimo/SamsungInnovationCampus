/** Menu a tendina con tutti i tipi di schema del catalogo, raggruppati per famiglia. */
import { catalogByFamily } from '../../domain/catalog';

export function TypePicker({ value, onChange, id = 'schema-type' }: { value: string; onChange: (id: string) => void; id?: string }) {
  return (
    <select id={id} value={value} onChange={(e) => onChange(e.target.value)} className="min-h-11 rounded-lg border border-line bg-surface px-3 font-semibold">
      {catalogByFamily().map(([family, types]) => (
        <optgroup key={family} label={family}>
          {types.map((t) => (
            <option key={t.id} value={t.id}>
              {t.icon} {t.name}
            </option>
          ))}
        </optgroup>
      ))}
    </select>
  );
}
