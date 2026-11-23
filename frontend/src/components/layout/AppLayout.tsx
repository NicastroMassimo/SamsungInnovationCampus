/**
 * Struttura della pagina (dal progetto grafico docs/Progetto_UI_DSA-1.pdf):
 * barra laterale sempre uguale + in alto il nome della pagina e "Rivedi setup".
 * Su schermi piccoli la barra laterale si apre sopra la pagina con ☰; su quelli grandi
 * sta accanto e ☰ la nasconde, per lasciare più spazio allo schema.
 */
import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState, type ReactNode } from 'react';
import { NO_SUBJECT } from '../../domain/subject';
import { navigate, type Route } from '../../hooks/useHashRoute';
import { conversationRepository } from '../../repositories/conversation-repository';
import { subjectRepository } from '../../repositories/subject-repository';
import { Sidebar } from './Sidebar';

const PAGE_TITLES: Record<Route['page'], string> = {
  chat: 'Nuovo schema',
  library: 'Tutte le materie',
  editor: 'Schema',
  import: 'Selezione avanzata',
  settings: 'Lettura',
  style: 'Il mio stile',
  examples: 'Appunti e schemi caricati',
  onboarding: 'Presentazione',
};

export function AppLayout({ route, children }: { route: Route; children: ReactNode }) {
  const [wideOpen, setWideOpen] = useState(true);
  const [narrowOpen, setNarrowOpen] = useState(false);
  // Esc chiude il menu aperto sopra la pagina
  useEffect(() => {
    if (!narrowOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setNarrowOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [narrowOpen]);
  const subjectName = useLiveQuery(
    async () => (route.page === 'library' && route.subjectId && route.subjectId !== NO_SUBJECT ? (await subjectRepository.get(route.subjectId))?.name : undefined),
    [route],
  );
  const conversationTitle = useLiveQuery(
    async () => (route.page === 'chat' && route.conversationId ? (await conversationRepository.get(route.conversationId))?.title : undefined),
    [route],
  );
  const title = route.page === 'library' && route.subjectId === NO_SUBJECT ? 'Senza materia' : (subjectName ?? conversationTitle ?? PAGE_TITLES[route.page]);

  const toggle = () => {
    // Un solo pulsante: su schermi piccoli apre il pannello sopra, su quelli grandi nasconde la colonna
    if (window.matchMedia('(min-width: 1024px)').matches) setWideOpen((v) => !v);
    else setNarrowOpen((v) => !v);
  };

  return (
    <div className="flex min-h-screen bg-paper text-ink">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded focus:bg-surface focus:p-2">
        Vai al contenuto
      </a>

      {/* Colonna fissa sugli schermi grandi */}
      {wideOpen && (
        <aside className="sticky top-0 hidden h-screen w-72 shrink-0 border-r border-line lg:block print:hidden">
          <Sidebar route={route} onNavigate={() => undefined} />
        </aside>
      )}
      {/* Pannello sopra la pagina sugli schermi piccoli */}
      {narrowOpen && (
        <div className="fixed inset-0 z-40 lg:hidden print:hidden">
          <div aria-hidden="true" className="absolute inset-0 bg-ink/30" onClick={() => setNarrowOpen(false)} />
          <aside className="relative h-full w-72 max-w-[85vw] shadow-xl">
            <Sidebar route={route} onNavigate={() => setNarrowOpen(false)} onClose={() => setNarrowOpen(false)} />
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center gap-3 px-4 py-3 print:hidden">
          <button type="button" onClick={toggle} aria-label="Mostra o nascondi il menu" className="flex h-11 w-11 items-center justify-center rounded-lg text-xl hover:bg-surface-2">
            ☰
          </button>
          <span className="truncate text-ink-soft">{title}</span>
          <button type="button" onClick={() => navigate({ page: 'onboarding' })} className="ml-auto rounded-lg px-3 py-2 text-sm text-ink-soft hover:bg-surface-2">
            Rivedi setup
          </button>
        </header>
        <main id="main" className="mx-auto w-full max-w-7xl flex-1 px-4 pb-6 print:max-w-none print:p-0">
          {children}
        </main>
      </div>
    </div>
  );
}
