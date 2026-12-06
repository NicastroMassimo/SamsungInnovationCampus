/**
 * GALLERIA DEI TIPI DI SCHEMA (pagina iniziale)
 * ---------------------------------------------
 * Un esempio per ognuno dei 17 tipi, disegnato dagli editor veri dell'app: lo studente
 * si fa un'idea di come può essere il suo schema prima di scegliere lo stile.
 * Il tipo si sceglie una volta in "Il mio stile"; negli schemi di tutti i giorni non serve
 * vedere l'elenco completo.
 *
 * Le anteprime si disegnano solo quando arrivano sullo schermo (le mappe sono pesanti),
 * e la sezione si può chiudere: la scelta resta ricordata sul dispositivo, se possibile.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { catalogByFamily, type SchemaTypeInfo } from '../../domain/catalog';
import { TYPE_EXAMPLES } from '../../data/demo/type-examples';
import { navigate } from '../../hooks/useHashRoute';
import { schemaRepository } from '../../repositories/schema-repository';
import { styleProfileRepository } from '../../repositories/style-repository';
import { newId } from '../../services/schema-ops';
import { SchemaView } from '../editors/SchemaView';
import { Button } from '../common/ui';

const OPEN_KEY = 'type-gallery-open';

function useRemembered(key: string, initial: boolean): [boolean, (v: boolean) => void] {
  const [value, setValue] = useState(() => {
    try {
      const saved = localStorage.getItem(key);
      return saved === null ? initial : saved === '1';
    } catch {
      return initial;
    }
  });
  const set = (v: boolean) => {
    setValue(v);
    try {
      localStorage.setItem(key, v ? '1' : '0');
    } catch {
      /* archivio del browser non disponibile: la scelta vale solo per ora */
    }
  };
  return [value, set];
}

export function TypeGallery() {
  const [open, setOpen] = useRemembered(OPEN_KEY, true);
  const [myType, setMyType] = useState<string | undefined>();
  useEffect(() => {
    void styleProfileRepository.getActive().then((p) => setMyType(p.schemaType));
  }, []);

  return (
    <section aria-labelledby="tipi-title" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <h2 id="tipi-title" className="text-2xl font-semibold">
          I tipi di schema
        </h2>
        <Button className="min-h-9 px-3 py-1" onClick={() => setOpen(!open)} aria-expanded={open}>
          {open ? 'Nascondi' : 'Mostra gli esempi'}
        </Button>
      </div>
      {open && (
        <>
          <p className="text-ink-soft">
            Ecco come può essere uno schema: un esempio per ogni tipo. Il tipo che usi di solito si sceglie una volta sola in{' '}
            <button type="button" className="font-semibold underline" onClick={() => navigate({ page: 'style' })}>
              Il mio stile
            </button>
            , caricando i tuoi schemi già fatti.
          </p>
          {catalogByFamily().map(([family, types]) => (
            <div key={family} className="flex flex-col gap-2">
              <h3 className="text-lg font-semibold">{family}</h3>
              <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {types.map((t) => (
                  <li key={t.id}>
                    <TypeCard type={t} mine={t.id === myType} />
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </>
      )}
    </section>
  );
}

function TypeCard({ type, mine }: { type: SchemaTypeInfo; mine: boolean }) {
  const example = TYPE_EXAMPLES[type.id];
  /** Una copia dell'esempio nella libreria, da modificare liberamente. */
  const tryIt = async () => {
    const now = new Date().toISOString();
    const copy = { ...example, id: newId('schema'), title: `Esempio – ${example.title}`, createdAt: now, updatedAt: now };
    await schemaRepository.create(copy, 'demo');
    navigate({ page: 'editor', schemaId: copy.id });
  };
  return (
    <article className={`flex h-full flex-col gap-2 rounded-xl border bg-surface p-3 ${mine ? 'border-accent ring-2 ring-accent/30' : 'border-line'}`}>
      <header className="flex items-baseline gap-2">
        <span aria-hidden="true" className="text-lg">
          {type.icon}
        </span>
        <h4 className="font-semibold">{type.name}</h4>
        {mine && <span className="ml-auto rounded-full bg-accent px-2 py-0.5 text-xs font-semibold text-accent-ink">il tuo tipo</span>}
      </header>
      <p className="text-sm text-ink-soft">{type.description}</p>
      <LazyPreview label={`Esempio di ${type.name}: ${example.title}`}>
        {type.editor === 'table' ? (
          // Le tabelle hanno colonne larghe: si disegnano più grandi e si rimpiccioliscono
          <div style={{ width: '160%', transform: 'scale(0.625)', transformOrigin: 'top left' }}>
            <SchemaView schema={example} readOnly />
          </div>
        ) : (
          <SchemaView schema={example} readOnly canvasHeight={220} />
        )}
      </LazyPreview>
      <Button className="mt-auto min-h-9 px-3 py-1 text-sm" onClick={() => void tryIt()}>
        Prova a modificarlo
      </Button>
    </article>
  );
}

/**
 * Anteprima che si disegna solo quando entra nello schermo. È solo da guardare: non si
 * trascina e non ruba lo scorrimento della pagina (`pointer-events: none`).
 */
export function LazyPreview({ children, label, height = 220 }: { children: ReactNode; label: string; height?: number }) {
  const box = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const el = box.current;
    if (!el || visible) return;
    if (typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && setVisible(true), { rootMargin: '200px' });
    observer.observe(el);
    return () => observer.disconnect();
  }, [visible]);
  return (
    <div ref={box} role="img" aria-label={label} style={{ height }} className="pointer-events-none select-none overflow-hidden rounded-lg">
      {visible ? children : <div className="h-full w-full animate-pulse rounded-lg bg-surface-2" />}
    </div>
  );
}
