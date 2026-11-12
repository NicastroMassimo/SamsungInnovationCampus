/**
 * Struttura della pagina: barra in alto con navigazione sempre uguale
 * (prevedibilità: i pulsanti sono sempre nello stesso posto) + contenuto.
 */
import type { ReactNode } from 'react';
import { navigate, type Route } from '../../hooks/useHashRoute';

const NAV: { route: Route; label: string; icon: string; match: Route['page'][] }[] = [
  { route: { page: 'library' }, label: 'I miei schemi', icon: '📚', match: ['library', 'editor'] },
  { route: { page: 'import' }, label: 'Nuovo', icon: '➕', match: ['import'] },
  { route: { page: 'style' }, label: 'Il mio stile', icon: '🧬', match: ['style'] },
  { route: { page: 'settings' }, label: 'Lettura', icon: '⚙️', match: ['settings'] },
];

export function AppLayout({ route, children }: { route: Route; children: ReactNode }) {
  return (
    <div className="min-h-screen bg-paper text-ink">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:rounded focus:bg-surface focus:p-2">
        Vai al contenuto
      </a>
      <header className="border-b border-line bg-surface print:hidden">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
          <button type="button" onClick={() => navigate({ page: 'library' })} className="flex items-center gap-2 text-xl font-semibold">
            <img src="/icon.svg" alt="" className="h-8 w-8" />
            Schemi DSA
          </button>
          <nav aria-label="Navigazione principale" className="flex flex-wrap gap-1">
            {NAV.map((item) => {
              const active = item.match.includes(route.page);
              return (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => navigate(item.route)}
                  aria-current={active ? 'page' : undefined}
                  className={`rounded-lg px-3 py-2 font-semibold ${active ? 'bg-accent-soft text-ink' : 'text-ink-soft hover:bg-surface-2'}`}
                >
                  <span aria-hidden="true">{item.icon}</span> {item.label}
                </button>
              );
            })}
          </nav>
        </div>
      </header>
      <main id="main" className="mx-auto max-w-7xl px-4 py-6 print:max-w-none print:p-0">
        {children}
      </main>
    </div>
  );
}
