/**
 * STRUTTURA PRINCIPALE — ICON RAIL CHIARA/SCURA + CASSETTO CONTESTUALE
 * --------------------------------------------------------------------
 * Barra icone sottile a sinistra (68px, sempre commutabile tra chiara e scura),
 * zero sovrastimolazione. Un clic sull'icona pannello (o su Materie/Chat) apre
 * il cassetto con Materie, Mappe recenti e Conversazioni, comodo anche su tablet.
 */
import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState, type ReactNode } from 'react';
import { APP_NAME } from '../../domain/app-info';
import { UI_VARIANT_LIST, UI_VARIANTS } from '../../domain/settings';
import { getStyleReadiness } from '../../domain/style-dna';
import { NO_SUBJECT } from '../../domain/subject';
import { navigate, type Route } from '../../hooks/useHashRoute';
import { useSettings } from '../../hooks/useSettings';
import { useStyleAnalysis } from '../../hooks/useStyleAnalysis';
import { conversationRepository } from '../../repositories/conversation-repository';
import { styleProfileRepository } from '../../repositories/style-repository';
import { subjectRepository } from '../../repositories/subject-repository';
import { FirstTimeTour } from '../common/FirstTimeTour';
import {
  IconBook,
  IconFolder,
  IconMoon,
  IconPlus,
  IconSidebar,
  IconSliders,
  IconSpark,
  IconSun,
  IconTrash,
} from '../common/Icons';
import { Sidebar } from './Sidebar';

const PAGE_TITLES: Record<Route['page'], string> = {
  chat: 'Nuovo schema',
  library: 'Tutte le materie',
  editor: 'Schema',
  import: 'Selezione avanzata',
  settings: 'Lettura',
  style: 'Il mio stile',
  examples: 'Appunti e schemi caricati',
  trash: 'Cestino',
  onboarding: 'Presentazione',
};

export function AppLayout({ route, children }: { route: Route; children: ReactNode }) {
  const { settings, uiVariant, updateSettings, selectUiVariant } = useSettings();
  const { job, clearJob } = useStyleAnalysis();
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    if (!drawerOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setDrawerOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [drawerOpen]);

  const subjectName = useLiveQuery(
    async () => (route.page === 'library' && route.subjectId && route.subjectId !== NO_SUBJECT ? (await subjectRepository.get(route.subjectId))?.name : undefined),
    [route],
  );
  const conversationTitle = useLiveQuery(
    async () => (route.page === 'chat' && route.conversationId ? (await conversationRepository.get(route.conversationId))?.title : undefined),
    [route],
  );
  const trashedCount = useLiveQuery(async () => (await conversationRepository.listDeleted()).length, []) ?? 0;
  const untrainedStyle = useLiveQuery(async () => {
    const p = await styleProfileRepository.getActive();
    return getStyleReadiness(p) !== 'ready';
  }, []) ?? false;

  const title = route.page === 'library' && route.subjectId === NO_SUBJECT ? 'Senza materia' : (subjectName ?? conversationTitle ?? PAGE_TITLES[route.page]);
  const railTone = settings.railTone ?? UI_VARIANTS[uiVariant].railTone;

  const toggleRailTone = () => updateSettings({ railTone: railTone === 'dark' ? 'light' : 'dark' });

  const go = (r: Route) => {
    navigate(r);
    setDrawerOpen(false);
  };

  return (
    <div className="flex min-h-screen bg-paper text-ink">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded focus:bg-surface focus:p-2">
        Vai al contenuto
      </a>

      {/* Icon Rail fissa a sinistra (68px, comoda al tocco su PC e tablet) */}
      <nav
        aria-label="Navigazione principale"
        className="sticky top-0 z-30 flex h-screen w-[68px] shrink-0 flex-col items-center gap-2 border-r border-rail-line bg-rail py-4 print:hidden"
      >
        <button
          type="button"
          onClick={() => go({ page: 'chat' })}
          title={`${APP_NAME} — Nuovo schema`}
          aria-label={`${APP_NAME} — torna alla home`}
          className="mb-1 flex h-11 w-11 items-center justify-center rounded-xl bg-accent font-bold text-accent-ink shadow-sm hover:opacity-90"
        >
          {uiVariant === 'b' ? <span className="text-lg">m</span> : <IconSpark size={20} />}
        </button>

        <div className="my-1 h-px w-8 bg-rail-line" aria-hidden="true" />

        <RailButton label="Nuovo schema" active={route.page === 'chat' || route.page === 'import'} onClick={() => go({ page: 'chat' })}>
          <IconPlus size={20} />
        </RailButton>

        <RailButton
          label="Materie e conversazioni"
          active={drawerOpen || route.page === 'library'}
          onClick={() => setDrawerOpen((v) => !v)}
          ariaExpanded={drawerOpen}
        >
          <IconFolder size={20} />
        </RailButton>

        <RailButton
          label="Il mio stile"
          active={route.page === 'style'}
          badge={untrainedStyle ? '!' : undefined}
          onClick={() => go({ page: 'style' })}
        >
          <IconSpark size={20} />
        </RailButton>

        <RailButton label="Appunti e schemi caricati" active={route.page === 'examples'} onClick={() => go({ page: 'examples' })}>
          <IconBook size={20} />
        </RailButton>

        <div className="mt-auto flex flex-col items-center gap-2 pt-3">
          <div className="mb-1 h-px w-8 bg-rail-line" aria-hidden="true" />
          <RailButton
            label={trashedCount > 0 ? `Cestino (${trashedCount})` : 'Cestino'}
            active={route.page === 'trash'}
            badge={trashedCount > 0 ? String(trashedCount) : undefined}
            onClick={() => go({ page: 'trash' })}
          >
            <IconTrash size={20} />
          </RailButton>

          <RailButton label="Lettura, font e temi" active={route.page === 'settings'} onClick={() => go({ page: 'settings' })}>
            <IconSliders size={20} />
          </RailButton>

          <RailButton
            label={railTone === 'dark' ? 'Passa a barra laterale chiara' : 'Passa a barra laterale scura'}
            active={false}
            onClick={toggleRailTone}
          >
            {railTone === 'dark' ? <IconSun size={18} /> : <IconMoon size={18} />}
          </RailButton>
        </div>
      </nav>

      {/* Cassetto contestuale (Materie, Mappe recenti, Conversazioni) */}
      {drawerOpen && (
        <div className="fixed inset-y-0 left-[68px] right-0 z-30 print:hidden">
          <div aria-hidden="true" className="absolute inset-0 bg-ink/25" onClick={() => setDrawerOpen(false)} />
          <aside className="relative h-full w-72 max-w-[82vw] border-r border-line bg-surface shadow-xl">
            <Sidebar route={route} onNavigate={() => setDrawerOpen(false)} onClose={() => setDrawerOpen(false)} />
          </aside>
        </div>
      )}

      {/* Contenuto principale */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex flex-wrap items-center gap-2 border-b border-line/70 bg-surface/80 px-4 py-2.5 backdrop-blur-sm print:hidden">
          <button
            type="button"
            onClick={() => setDrawerOpen((v) => !v)}
            aria-label="Apri o chiudi materie e conversazioni"
            title="Materie e conversazioni"
            className="flex h-10 w-10 items-center justify-center rounded-lg text-ink-soft hover:bg-surface-2 hover:text-ink"
          >
            <IconSidebar size={19} />
          </button>
          <span className="truncate font-semibold text-ink">{title}</span>

          {/* Selettore compatto Proposte A / B / C per test comparativi su tablet */}
          <div className="ml-auto flex items-center gap-2">
            <div
              role="group"
              aria-label="Scegli versione dell'interfaccia"
              className="hidden items-center gap-0.5 rounded-full border border-line bg-paper p-0.5 sm:flex"
            >
              {UI_VARIANT_LIST.map((v) => {
                const active = uiVariant === v.id;
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => selectUiVariant(v.id)}
                    title={`${v.shortLabel} — ${v.name}: ${v.description}`}
                    aria-pressed={active}
                    className={`rounded-full px-2.5 py-1 text-xs font-semibold transition-colors ${
                      active ? 'bg-accent text-accent-ink' : 'text-ink-soft hover:text-ink'
                    }`}
                  >
                    {v.id.toUpperCase()}
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => updateSettings({ tourDone: false })}
              className="rounded-lg px-2.5 py-1.5 text-sm text-ink-soft hover:bg-surface-2 hover:text-ink"
            >
              Guida
            </button>
          </div>
        </header>

        <main id="main" className="mx-auto w-full max-w-7xl flex-1 px-4 py-5 sm:px-6 print:max-w-none print:p-0">
          {children}
        </main>
      </div>

      {/* Notifica globale dell'analisi stile in corso / completata */}
      {job && (job.status === 'analyzing' || (job.unread && route.page !== 'style')) && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-40 flex max-w-md items-center gap-3 rounded-2xl border border-line bg-surface px-4 py-3 shadow-xl print:hidden"
        >
          {job.status === 'analyzing' && (
            <>
              <span aria-hidden="true" className="h-3 w-3 shrink-0 animate-pulse rounded-full bg-accent" />
              <span className="text-sm font-medium">Sto analizzando i tuoi schemi… ti avviso appena pronto.</span>
            </>
          )}
          {job.status === 'done' && (
            <>
              <span className="text-sm font-semibold text-accent">✓ Analisi completata!</span>
              <button
                type="button"
                onClick={() => navigate({ page: 'style' })}
                className="rounded-xl bg-accent px-3 py-1.5 text-xs font-bold text-accent-ink hover:opacity-90"
              >
                Vedi in «Il mio stile» →
              </button>
              <button type="button" onClick={clearJob} aria-label="Chiudi notifica" className="px-1 text-ink-soft hover:text-ink">
                ✕
              </button>
            </>
          )}
          {job.status === 'error' && (
            <>
              <span className="text-sm text-danger">Analisi non riuscita: {job.error}</span>
              <button type="button" onClick={clearJob} aria-label="Chiudi notifica" className="px-1 text-ink-soft hover:text-ink">
                ✕
              </button>
            </>
          )}
        </div>
      )}

      {/* Tour guidato al primo ingresso nella home */}
      {!settings.tourDone && route.page === 'chat' && (
        <FirstTimeTour
          onDone={() => updateSettings({ tourDone: true })}
          onGoToStyle={() => {
            updateSettings({ tourDone: true });
            navigate({ page: 'style' });
          }}
        />
      )}
    </div>
  );
}

function RailButton({
  label,
  active,
  badge,
  ariaExpanded,
  onClick,
  children,
}: {
  label: string;
  active: boolean;
  badge?: string;
  ariaExpanded?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={label}
      aria-label={label}
      aria-current={active ? 'page' : undefined}
      aria-expanded={ariaExpanded}
      className={`relative flex h-11 w-11 items-center justify-center rounded-xl transition-colors ${
        active ? 'bg-rail-active text-rail-ink' : 'text-rail-muted hover:bg-rail-active/60 hover:text-rail-ink'
      }`}
    >
      {children}
      {badge && (
        <span
          aria-hidden="true"
          className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-accent px-1 text-[10px] font-bold text-accent-ink"
        >
          {badge}
        </span>
      )}
    </button>
  );
}
