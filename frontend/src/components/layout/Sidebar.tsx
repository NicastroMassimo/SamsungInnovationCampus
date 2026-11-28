/**
 * BARRA LATERALE (dal progetto grafico docs/Progetto_UI_DSA-1.pdf)
 * ---------------------------------------------------------------
 * Nuovo schema · Materie (cartelle con il loro colore) · Mappe recenti · Conversazioni
 * (salvate nel browser, si riaprono o si cancellano) · Impostazioni e stile.
 * È sempre uguale in tutte le pagine (prevedibilità).
 */
import { useLiveQuery } from 'dexie-react-hooks';
import { APP_NAME } from '../../domain/app-info';
import { useState } from 'react';
import { NO_SUBJECT, SUBJECT_COLORS, type Subject } from '../../domain/subject';
import { navigate, type Route } from '../../hooks/useHashRoute';
import { useChat } from '../../hooks/useChat';
import { conversationRepository } from '../../repositories/conversation-repository';
import { schemaRepository } from '../../repositories/schema-repository';
import { subjectRepository } from '../../repositories/subject-repository';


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
  const [settingsOpen, setSettingsOpen] = useState(route.page === 'style' || route.page === 'settings' || route.page === 'examples');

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
    <nav aria-label="Navigazione principale" className="flex h-full flex-col gap-6 overflow-y-auto bg-surface-2 px-4 py-6">
      <div className="flex items-center gap-2">
        <button type="button" onClick={() => go({ page: 'chat' })} className="flex items-center gap-2 px-2 text-2xl font-bold">
          <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full bg-accent" />
          {APP_NAME}
        </button>
        {/* Sugli schermi piccoli il menu sta sopra la pagina: un pulsante grande per chiuderlo */}
        {onClose && (
          <button type="button" onClick={onClose} aria-label="Chiudi il menu" className="ml-auto flex h-11 w-11 items-center justify-center rounded-lg text-xl hover:bg-surface">
            ✕
          </button>
        )}
      </div>

      <button
        type="button"
        // Una conversazione nuova; le precedenti restano in "Conversazioni"
        onClick={() => go({ page: 'chat' })}
        className="flex items-center gap-3 rounded-xl border border-line bg-surface px-4 py-3 text-left font-semibold shadow-sm hover:bg-paper"
      >
        <span aria-hidden="true" className="text-xl">
          ＋
        </span>
        Nuovo schema
      </button>

      <section aria-labelledby="materie-title" className="flex flex-col gap-1">
        <div className="flex items-center justify-between px-2">
          <h2 id="materie-title" className="text-xs font-semibold uppercase tracking-wide text-ink-soft">
            Materie
          </h2>
          <button type="button" className="text-sm font-semibold text-accent" onClick={() => setAdding(true)}>
            + Nuova
          </button>
        </div>
        {adding && (
          <form
            className="flex gap-2 px-1"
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
              className="min-h-10 w-full rounded-lg border border-line bg-surface px-3"
            />
          </form>
        )}
        <NavItem icon="▦" label="Tutte le materie" active={route.page === 'library' && !activeSubject} onClick={() => go({ page: 'library' })} />
        {subjects.map((s) => (
          <div key={s.id}>
            <div className="flex items-center">
              <NavItem icon="🗀" label={s.name} active={activeSubject === s.id} onClick={() => go({ page: 'library', subjectId: s.id })} />
              <button
                type="button"
                aria-label={`Cambia il colore di ${s.name}`}
                aria-expanded={palette === s.id}
                onClick={() => setPalette(palette === s.id ? null : s.id)}
                className="ml-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-full hover:bg-surface"
              >
                <span className="h-3 w-3 rounded-full" style={{ background: s.color }} />
              </button>
            </div>
            {palette === s.id && <ColorPalette subject={s} onDone={() => setPalette(null)} />}
          </div>
        ))}
        {withoutSubject > 0 && (
          <NavItem
            icon="🗀"
            label={`Senza materia (${withoutSubject})`}
            active={activeSubject === NO_SUBJECT}
            muted
            onClick={() => go({ page: 'library', subjectId: NO_SUBJECT })}
          />
        )}
      </section>

      <section aria-labelledby="recenti-title" className="flex flex-col gap-1">
        <h2 id="recenti-title" className="px-2 text-xs font-semibold uppercase tracking-wide text-ink-soft">
          Mappe recenti
        </h2>
        {schemas.length === 0 && <p className="px-2 text-sm text-ink-soft">Ancora nessuno schema.</p>}
        {schemas.slice(0, RECENT).map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => go({ page: 'editor', schemaId: s.id })}
            aria-current={route.page === 'editor' && route.schemaId === s.id ? 'page' : undefined}
            className={`flex items-center gap-3 rounded-lg px-2 py-2 text-left text-sm hover:bg-surface ${route.page === 'editor' && route.schemaId === s.id ? 'bg-surface font-semibold' : 'text-ink-soft'}`}
          >
            <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full" style={{ background: colorOf(s.subjectId) ?? 'var(--line)' }} />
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
            <div key={c.id} className={`flex items-center rounded-lg ${active ? 'bg-surface' : 'hover:bg-surface'}`}>
              <button
                type="button"
                onClick={() => go({ page: 'chat', conversationId: c.id })}
                aria-current={active ? 'page' : undefined}
                className={`flex min-w-0 flex-1 items-center gap-3 px-2 py-2 text-left text-sm ${active ? 'font-semibold' : 'text-ink-soft'}`}
              >
                <span aria-hidden="true" className="shrink-0">
                  💬
                </span>
                <span className="truncate">{c.title}</span>
              </button>
              <button
                type="button"
                aria-label={`Cancella la conversazione «${c.title}»`}
                title="Cancella la conversazione (gli schemi restano)"
                onClick={async () => {
                  if (!window.confirm(`Cancellare la conversazione «${c.title}»?\nGli schemi creati restano nelle tue materie.`)) return;
                  await remove(c.id);
                  // Se era aperta, si torna a una conversazione nuova
                  if (active) go({ page: 'chat' });
                }}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-ink-soft hover:bg-surface-2 hover:text-danger"
              >
                🗑
              </button>
            </div>
          );
        })}
        {conversations.length > RECENT && (
          <button type="button" onClick={() => setAllChats((v) => !v)} className="px-2 text-left text-sm font-semibold text-accent">
            {allChats ? 'Mostra meno' : `Mostra tutte (${conversations.length})`}
          </button>
        )}
      </section>

      <section className="mt-auto flex flex-col gap-1 border-t border-line pt-4">
        <button
          type="button"
          aria-expanded={settingsOpen}
          onClick={() => setSettingsOpen((v) => !v)}
          className="flex items-center gap-3 rounded-lg px-2 py-2 text-left font-semibold hover:bg-surface"
        >
          <span aria-hidden="true">⚙️</span> Impostazioni e stile
          <span aria-hidden="true" className="ml-auto text-ink-soft">
            {settingsOpen ? '▴' : '▾'}
          </span>
        </button>
        {settingsOpen && (
          <div className="flex flex-col gap-1 pl-6">
            <NavItem icon="🧬" label="Il mio stile" active={route.page === 'style'} onClick={() => go({ page: 'style' })} />
            <NavItem icon="📑" label="Appunti e schemi caricati" active={route.page === 'examples'} onClick={() => go({ page: 'examples' })} />
            <NavItem icon="Aa" label="Lettura" active={route.page === 'settings'} onClick={() => go({ page: 'settings' })} />
          </div>
        )}
      </section>
    </nav>
  );
}

function NavItem({ icon, label, active, muted, onClick }: { icon: string; label: string; active: boolean; muted?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? 'page' : undefined}
      className={`flex min-w-0 flex-1 items-center gap-3 rounded-xl px-3 py-2 text-left ${active ? 'bg-surface font-semibold' : muted ? 'text-ink-soft hover:bg-surface' : 'hover:bg-surface'}`}
    >
      <span aria-hidden="true" className="w-5 shrink-0 text-center text-ink-soft">
        {icon}
      </span>
      <span className="truncate">{label}</span>
    </button>
  );
}

function ColorPalette({ subject, onDone }: { subject: Subject; onDone: () => void }) {
  return (
    <div role="radiogroup" aria-label={`Colore di ${subject.name}`} className="mx-2 my-1 flex justify-around rounded-xl bg-surface px-2 py-2 shadow-sm">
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
