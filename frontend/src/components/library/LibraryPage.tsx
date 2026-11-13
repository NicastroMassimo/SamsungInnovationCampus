/**
 * LIBRERIA: elenco degli schemi e dei PDF salvati sul dispositivo.
 * `useLiveQuery` (Dexie) aggiorna la lista da sola quando i dati cambiano.
 */
import { useLiveQuery } from 'dexie-react-hooks';
import { useRef, useState } from 'react';
import { parseStudySchema } from '../../domain/study-schema';
import { navigate } from '../../hooks/useHashRoute';
import { documentRepository } from '../../repositories/document-repository';
import { schemaRepository } from '../../repositories/schema-repository';
import { installDemoSchema } from '../../services/demo-loader';
import { newId } from '../../services/schema-ops';
import { getSchemaType } from '../../domain/catalog';
import type { SchemaRecord } from '../../repositories/db';
import { Button, Card, Toast } from '../common/ui';
import { TypeGallery } from './TypeGallery';

const ORIGIN_LABEL: Record<SchemaRecord['origin'], string> = {
  demo: 'Esempio generico',
  offline_draft: 'Bozza offline',
  ai: 'Generato con AI',
  import: 'Importato (JSON)',
};

/** Raccolte di schemi (stesso testo diviso in sezioni), ciascuna ordinata per sezione. */
function groupCollections(records: SchemaRecord[]): [string, SchemaRecord[]][] {
  const groups = new Map<string, SchemaRecord[]>();
  for (const r of records) {
    const c = r.current.collection;
    if (c) groups.set(c.id, [...(groups.get(c.id) ?? []), r]);
  }
  return [...groups.entries()].map(([id, g]) => [id, g.sort((a, b) => a.current.collection!.index - b.current.collection!.index)]);
}

const formatDate = (iso: string) => new Date(iso).toLocaleString('it-IT', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });

export function LibraryPage() {
  const schemas = useLiveQuery(() => schemaRepository.list(), []);
  const documents = useLiveQuery(() => documentRepository.list(), []);
  const fileInput = useRef<HTMLInputElement>(null);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 4000);
  };

  const openDemo = async () => navigate({ page: 'editor', schemaId: await installDemoSchema() });

  /** Importa uno StudySchema da file .json (es. l'output del backend di Elio). */
  const importJson = async (file: File) => {
    try {
      const parsed = parseStudySchema(JSON.parse(await file.text()));
      if (!parsed.ok) return showToast(parsed.error);
      // Nuovo id per non sovrascrivere uno schema già presente
      const exists = await schemaRepository.get(parsed.schema.id);
      const schema = exists ? { ...parsed.schema, id: newId('schema') } : parsed.schema;
      await schemaRepository.create(schema, 'import');
      navigate({ page: 'editor', schemaId: schema.id });
    } catch {
      showToast('Il file non è un JSON valido.');
    }
  };

  const exportJson = (record: SchemaRecord) => {
    const blob = new Blob([JSON.stringify(record.current, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${record.title.replace(/[^\p{L}\p{N}]+/gu, '_')}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const deleteSchema = async (record: SchemaRecord) => {
    if (window.confirm(`Eliminare lo schema "${record.title}"? L'operazione non si può annullare.`)) await schemaRepository.delete(record.id);
  };

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-8">
      <header className="flex flex-col gap-4">
        <h1 className="text-3xl font-semibold">I miei schemi</h1>
        <div className="flex flex-wrap gap-3">
          <Button variant="primary" onClick={() => navigate({ page: 'import' })}>
            📄 Nuovo schema da PDF o testo
          </Button>
          <Button onClick={openDemo}>⭐ Apri lo schema di esempio</Button>
          <Button onClick={() => fileInput.current?.click()}>⬆ Importa JSON</Button>
          <input
            ref={fileInput}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void importJson(f);
              e.target.value = '';
            }}
          />
        </div>
      </header>

      <section aria-labelledby="schemi-title">
        <h2 id="schemi-title" className="sr-only">
          Schemi salvati
        </h2>
        {schemas === undefined ? (
          <p className="text-ink-soft">Caricamento…</p>
        ) : schemas.length === 0 ? (
          <Card className="text-center">
            <p className="mb-2 text-xl">Non hai ancora nessuno schema.</p>
            <p className="text-ink-soft">Carica un PDF del tuo libro, oppure apri lo schema di esempio per provare l’app.</p>
          </Card>
        ) : (
          <div className="flex flex-col gap-4">
            {/* Gli schemi nati dallo stesso testo diviso in sezioni stanno insieme, in ordine di sezione */}
            {groupCollections(schemas).map(([id, group]) => (
              <Card key={id} className="flex flex-col gap-2">
                <h3 className="text-xl font-semibold">
                  <span aria-hidden="true">📚</span> {group[0].current.collection!.title}
                </h3>
                <p className="text-sm text-ink-soft">
                  {group.length} {group.length === 1 ? 'schema' : 'schemi'} su {group[0].current.collection!.total} sezioni del testo
                </p>
                <ol className="flex flex-col gap-1">
                  {group.map((s) => (
                    <li key={s.id} className="flex flex-wrap items-center gap-2 rounded-lg px-2 py-1 hover:bg-surface-2">
                      <span className="w-8 text-right text-ink-soft">{s.current.collection!.index}.</span>
                      <button
                        type="button"
                        className="flex-1 text-left font-semibold hover:underline"
                        onClick={() => navigate({ page: 'editor', schemaId: s.id })}
                      >
                        {s.title.replace(`${s.current.collection!.title} – `, '')}
                      </button>
                      <Button variant="danger" className="min-h-8 px-2 py-0.5 text-sm" onClick={() => deleteSchema(s)}>
                        Elimina
                      </Button>
                    </li>
                  ))}
                </ol>
              </Card>
            ))}
            <ul className="grid gap-4 sm:grid-cols-2">
              {schemas
                .filter((s) => !s.current.collection)
                .map((s) => (
                  <li key={s.id}>
                    <Card className="flex h-full flex-col gap-3">
                      <button type="button" onClick={() => navigate({ page: 'editor', schemaId: s.id })} className="text-left">
                        <h3 className="text-xl font-semibold hover:underline">{s.title}</h3>
                      </button>
                      <p className="text-sm text-ink-soft">
                        {getSchemaType(s.current.schemaType).name} · {ORIGIN_LABEL[s.origin]} · {s.current.elements.length} elementi · modificato il{' '}
                        {formatDate(s.updatedAt)}
                      </p>
                      <div className="mt-auto flex flex-wrap gap-2">
                        <Button variant="primary" className="min-h-9 px-3 py-1" onClick={() => navigate({ page: 'editor', schemaId: s.id })}>
                          Apri
                        </Button>
                        <Button className="min-h-9 px-3 py-1" onClick={() => exportJson(s)}>
                          Esporta JSON
                        </Button>
                        {s.origin === 'demo' && (
                          <Button className="min-h-9 px-3 py-1" onClick={async () => (await installDemoSchema(true), showToast('Demo ripristinata.'))}>
                            Ripristina demo
                          </Button>
                        )}
                        <Button variant="danger" className="min-h-9 px-3 py-1" onClick={() => deleteSchema(s)}>
                          Elimina
                        </Button>
                      </div>
                    </Card>
                  </li>
                ))}
            </ul>
          </div>
        )}
      </section>

      <TypeGallery />

      <section aria-labelledby="doc-title" className="flex flex-col gap-3">
        <h2 id="doc-title" className="text-2xl font-semibold">
          I miei PDF
        </h2>
        {documents && documents.length > 0 ? (
          <ul className="flex flex-col gap-2">
            {documents.map((d) => (
              <li key={d.id} className="flex flex-wrap items-center gap-3 rounded-lg border border-line bg-surface px-4 py-3">
                <span className="font-semibold">📄 {d.name}</span>
                <span className="text-sm text-ink-soft">
                  {d.pageCount} pagine · {(d.sizeBytes / 1024 / 1024).toFixed(1)} MB
                </span>
                <div className="ml-auto flex gap-2">
                  <Button className="min-h-9 px-3 py-1" onClick={() => navigate({ page: 'import', documentId: d.id })}>
                    Crea schema
                  </Button>
                  <Button
                    variant="danger"
                    className="min-h-9 px-3 py-1"
                    onClick={() => window.confirm(`Eliminare "${d.name}" dal dispositivo?`) && documentRepository.delete(d.id)}
                  >
                    Elimina
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-ink-soft">Nessun PDF caricato.</p>
        )}
      </section>
      <Toast message={toast} />
    </div>
  );
}
