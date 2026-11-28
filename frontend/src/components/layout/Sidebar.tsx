/**
 * CASSETTO LATERALE CONTESTUALE
 * -----------------------------
 * Materie (cartelle con pallino colorato) · Mappe recenti · Conversazioni
 * (eliminarle le sposta nel Cestino, sempre recuperabili). Zero emoji caotiche.
 */
import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { NO_SUBJECT, SUBJECT_COLORS, type Subject } from '../../domain/subject';
import { navigate, type Route } from '../../hooks/useHashRoute';
import { useChat } from '../../hooks/useChat';
import { conversationRepository } from '../../repositories/conversation-repository';
import { schemaRepository } from '../../repositories/schema-repository';
import { subjectRepository } from '../../repositories/subject-repository';
import { IconChat, IconClose, IconFileText, IconFolder, IconPlus, IconTrash } from '../common/Icons';

const RECENT = 5;

export function Sidebar({ route, onNavigate, onClose }: { route: Route; onNavigate: () => void; onClose?: () => void }) {
  const subjects = useLiveQuery(() => subjectRepository.list(), []) ?? [];
  const schemas = useLiveQuery(() => schemaRepository.list(), []) ?? [];
  const conversations = useLiveQuery(() => conversationRepository.list(), []) ?? [];
  const { remove } = useChat();
  const [allChats, setAllChats] = useState(false);
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState('');
  const [palette, setPalette] = useState<string | null>(null);

  const go = (r: Route) => {
    navigate(r);
    onNavigate();
  };
  const colorOf = (subjectId?: string) => subjects.find((s) => s.id === subjectId)?.color;
  const withoutSubject = schemas.filter((s) => !s.subjectId || !subjects.some((x) => x.id === s.subjectId)).length;
  const activeSubject = route.page === 'library' ? route.subjectId : undefined;

  const addSubject = async () => {
    const name = newName.trim();
    if (!name) return setAdding(false);
    const created = await subjectRepository.create(name);
    setNewName('');
    setAdding(false);
    go({ page: 'library', subjectId: created.id });
  };

  return (
    <div className="flex h-full flex-col gap-5 overflow-y-auto bg-surface px-4 py-5">
      <div className="flex items-center justify-between gap-2">
        <span className="px-1 text-lg font-bold">Il tuo archivio</span>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Chiudi il pannello"
            className="flex h-10 w-10 items-center justify-center rounded-lg text-ink-soft hover:bg-surface-2 hover:text-ink"
          >
            <IconClose size={18} />
          </button>
        )}
      </div>

      <button
        type="button"
        onClick={() => go({ page: 'chat' })}
        className="flex min-h-11 items-center justify-center gap-2 rounded-xl bg-accent px-4 py-2.5 font-semibold text-accent-ink hover:opacity-90"
      >
        <IconPlus size={18} />
        Nuovo schema
      </button>

      <section aria-labelledby="materie-title" className="flex flex-col gap-1">
        <div className="flex items-center justify-between px-2">
          <h2 id="materie-title" className="text-xs font-semibold uppercase tracking-wide text-ink-soft">
            Materie
          </h2>
          <button type="button" className="text-sm font-semibold text-accent hover:underline" onClick={() => setAdding(true)}>
            + Nuova
          </button>
        </div>
        {adding && (
          <form
            className="flex gap-2 px-1 py-1"
            onSubmit={(e) => {
              e.preventDefault();
              void addSubject();
            }}
          >
            <input
              autoFocus
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              onBlur={() => void addSubject()}
              onKeyDown={(e) => e.key === 'Escape' && (setNewName(''), setAdding(false))}
              placeholder="Nome della materia"
              aria-label="Nome della nuova materia"
              className="min-h-10 w-full rounded-lg border border-line bg-paper px-3"
            />
          </form>
        )}
        <button
          type="button"
          onClick={() => go({ page: 'library' })}
          className={`flex min-h-10 items-center gap-3 rounded-xl px-3 py-2 text-left text-sm ${
            route.page === 'library' && !activeSubject ? 'bg-accent-soft font-semibold text-accent' : 'hover:bg-paper'
          }`}
        >
          <IconFolder size={16} className="shrink-0" />
          <span className="truncate">Tutte le materie</span>
        </button>

        {subjects.map((s) => (
          <div key={s.id}>
            <div className="flex items-center">
              <button
                type="button"
                onClick={() => go({ page: 'library', subjectId: s.id })}
                className={`flex min-h-10 min-w-0 flex-1 items-center gap-3 rounded-xl px-3 py-2 text-left text-sm ${
                  activeSubject === s.id ? 'bg-accent-soft font-semibold text-accent' : 'hover:bg-paper'
                }`}
              >
                <span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: s.color }} />
                <span className="truncate">{s.name}</span>
              </button>
              <button
                type="button"
                aria-label={`Cambia il colore di ${s.name}`}
                aria-expanded={palette === s.id}
                onClick={() => setPalette(palette === s.id ? null : s.id)}
                className="ml-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-full hover:bg-paper"
              >
                <span className="h-3 w-3 rounded-full border border-line" style={{ background: s.color }} />
              </button>
            </div>
            {palette === s.id && <ColorPalette subject={s} onDone={() => setPalette(null)} />}
          </div>
        ))}

        {withoutSubject > 0 && (
          <button
            type="button"
            onClick={() => go({ page: 'library', subjectId: NO_SUBJECT })}
            className={`flex min-h-10 items-center gap-3 rounded-xl px-3 py-2 text-left text-sm ${
              activeSubject === NO_SUBJECT ? 'bg-accent-soft font-semibold text-accent' : 'text-ink-soft hover:bg-paper'
            }`}
          >
            <IconFolder size={16} className="shrink-0" />
            <span className="truncate">Senza materia ({withoutSubject})</span>
          </button>
        )}
      </section>

      <section aria-labelledby="recenti-title" className="flex flex-col gap-1">
        <h2 id="recenti-title" className="px-2 text-xs font-semibold uppercase tracking-wide text-ink-soft">
          Schemi recenti
        </h2>
        {schemas.length === 0 && <p className="px-2 text-sm text-ink-soft">Ancora nessuno schema.</p>}
        {schemas.slice(0, RECENT).map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => go({ page: 'editor', schemaId: s.id })}
            aria-current={route.page === 'editor' && route.schemaId === s.id ? 'page' : undefined}
            className={`flex min-h-10 items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-sm hover:bg-paper ${
              route.page === 'editor' && route.schemaId === s.id ? 'bg-accent-soft font-semibold text-accent' : 'text-ink-soft'
            }`}
          >
            <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full" style={{ background: colorOf(s.subjectId) ?? 'var(--line)' }} />
            <IconFileText size={15} className="shrink-0" />
            <span className="truncate">{s.title}</span>
          </button>
        ))}
      </section>

      <section aria-labelledby="chat-title" className="flex flex-col gap-1">
        <h2 id="chat-title" className="px-2 text-xs font-semibold uppercase tracking-wide text-ink-soft">
          Conversazioni
        </h2>
        {conversations.length === 0 && <p className="px-2 text-sm text-ink-soft">Ancora nessuna conversazione.</p>}
        {(allChats ? conversations : conversations.slice(0, RECENT)).map((c) => {
          const active = route.page === 'chat' && route.conversationId === c.id;
          return (
            <div key={c.id} className={`flex items-center rounded-xl ${active ? 'bg-accent-soft' : 'hover:bg-paper'}`}>
              <button
                type="button"
                onClick={() => go({ page: 'chat', conversationId: c.id })}
                aria-current={active ? 'page' : undefined}
                className={`flex min-h-10 min-w-0 flex-1 items-center gap-2.5 px-2.5 py-2 text-left text-sm ${
                  active ? 'font-semibold text-accent' : 'text-ink-soft'
                }`}
              >
                <IconChat size={15} className="shrink-0" />
                <span className="truncate">{c.title}</span>
              </button>
              <button
                type="button"
                aria-label={`Sposta nel cestino «${c.title}»`}
                title="Sposta nel cestino (potrai ripristinarla)"
                onClick={async () => {
                  await remove(c.id);
                  if (active) go({ page: 'chat' });
                }}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-ink-soft hover:bg-surface-2 hover:text-danger"
              >
                <IconTrash size={15} />
              </button>
            </div>
          );
        })}
        {conversations.length > RECENT && (
          <button type="button" onClick={() => setAllChats((v) => !v)} className="px-2 py-1 text-left text-sm font-semibold text-accent hover:underline">
            {allChats ? 'Mostra meno' : `Mostra tutte (${conversations.length})`}
          </button>
        )}
      </section>
    </div>
  );
}

function ColorPalette({ subject, onDone }: { subject: Subject; onDone: () => void }) {
  return (
    <div role="radiogroup" aria-label={`Colore di ${subject.name}`} className="mx-2 my-1 flex justify-around rounded-xl bg-paper px-2 py-2">
      {SUBJECT_COLORS.map((c) => (
        <button
          key={c.hex}
          type="button"
          role="radio"
          aria-checked={subject.color === c.hex}
          aria-label={c.label}
          onClick={async () => {
            await subjectRepository.save({ ...subject, color: c.hex });
            onDone();
          }}
          className={`h-7 w-7 rounded-full ${subject.color === c.hex ? 'ring-2 ring-ink ring-offset-2 ring-offset-surface' : ''}`}
          style={{ background: c.hex }}
        />
      ))}
    </div>
  );
}
