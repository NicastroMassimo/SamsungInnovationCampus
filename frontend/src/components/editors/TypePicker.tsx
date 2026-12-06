/** Menu a tendina con tutti i tipi di schema del catalogo, raggruppati per famiglia. */
import { useState } from 'react';
import { catalogByFamily, getSchemaType } from '../../domain/catalog';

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

/**
 * Il tipo dello schema, senza l'elenco completo: quasi sempre lo studente usa il tipo scelto
 * nel suo stile e non lo cambia. "Cambia" apre il menu con tutti i tipi (per un caso particolare);
 * gli esempi di ogni tipo sono nella pagina iniziale.
 */
export function TypeChooser({
  value,
  onChange,
  id = 'schema-type',
  label = 'Tipo',
}: {
  value: string;
  onChange: (id: string) => void;
  id?: string;
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  const type = getSchemaType(value);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="font-semibold">{label}</span>
      {open ? (
        <TypePicker
          id={id}
          value={value}
          onChange={(next) => {
            onChange(next);
            setOpen(false);
          }}
        />
      ) : (
        <span className="rounded-lg bg-surface-2 px-3 py-1.5 font-semibold">
          <span aria-hidden="true">{type.icon}</span> {type.name}
        </span>
      )}
      <button type="button" className="rounded-md px-2 py-1 text-sm underline hover:bg-surface-2" onClick={() => setOpen(!open)} aria-expanded={open}>
        {open ? 'Chiudi' : 'Cambia'}
      </button>
    </div>
  );
}
