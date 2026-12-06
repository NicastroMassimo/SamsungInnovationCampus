/**
 * STRUTTURA PRINCIPALE — ICON RAIL CHIARA/SCURA + NAVIGAZIONE DIRETTA A TUTTO SCHERMO
 * -----------------------------------------------------------------------------------
 * Barra icone sottile a sinistra (68px, sempre commutabile tra chiara e scura), zero
 * sovrastimolazione. Cliccando l'icona cartella "I miei schemi" si apre subito la pagina
 * archivio a tutto schermo (niente cassetto stretto a colonna).
 */
import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, type ReactNode } from 'react';
import { pingBackend } from '../../api/backend-client';
import { APP_NAME } from '../../domain/app-info';
import { UI_VARIANTS } from '../../domain/settings';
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
  IconSliders,
  IconSpark,
  IconSun,
  IconTrash,
} from '../common/Icons';
import { MariaLogo, MariaMascot, useMascotMode } from '../common/MariaMascot';

const PAGE_TITLES: Record<Route['page'], string> = {
  chat: 'Nuovo schema',
  library: 'I miei schemi',
  editor: 'Schema',
  import: 'Selezione avanzata',
  settings: 'Lettura e aspetto',
  style: 'I miei stili',
  examples: 'Appunti e schemi caricati',
  trash: 'Cestino',
  onboarding: 'Presentazione',
};

export function AppLayout({ route, children }: { route: Route; children: ReactNode }) {
  const { settings, uiVariant, updateSettings } = useSettings();
  const { pick } = useMascotMode();
  const { job, clearJob, markRead } = useStyleAnalysis();

  // Sveglia Render appena si apre l'app e lo tiene attivo finché la scheda è visibile
  useEffect(() => {
    void pingBackend();
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') void pingBackend();
    }, 10 * 60 * 1000);
    return () => window.clearInterval(id);
  }, []);

  // La notifica "Analisi completata!" si chiude da sola dopo 10s
  useEffect(() => {
    if (!job || job.status !== 'done' || !job.unread || route.page === 'style') return;
    const timer = window.setTimeout(() => markRead(), 10_000);
    return () => window.clearTimeout(timer);
  }, [job, route.page, markRead]);

  const subjectName = useLiveQuery(
    async () => (route.page === 'library' && route.subjectId && route.subjectId !== NO_SUBJECT ? (await subjectRepository.get(route.subjectId))?.name : undefined),
    [route],
  );
  const conversationTitle = useLiveQuery(
    async () => (route.page === 'chat' && route.conversationId ? (await conversationRepository.get(route.conversationId))?.title : undefined),
    [route],
  );
  const trashedCount = useLiveQuery(async () => (await conversationRepository.listDeleted()).length, []) ?? 0;
  // Lettura pura (getActiveReadOnly): mai scrivere in IndexedDB dentro useLiveQuery!
  const untrainedStyle =
    useLiveQuery(async () => {
      const p = await styleProfileRepository.getActiveReadOnly();
      return p ? getStyleReadiness(p) !== 'ready' : false;
    }, []) ?? false;

  const title = route.page === 'library' && route.subjectId === NO_SUBJECT ? 'Senza materia' : (subjectName ?? conversationTitle ?? PAGE_TITLES[route.page]);
  const railTone = settings.railTone ?? UI_VARIANTS[uiVariant].railTone;
  const toggleRailTone = () => updateSettings({ railTone: railTone === 'dark' ? 'light' : 'dark' });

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
          onClick={() => navigate({ page: 'chat' })}
          title={`${APP_NAME} — Nuovo schema`}
          aria-label={`${APP_NAME} — torna alla home`}
          className="mb-1 flex h-12 w-12 items-center justify-center rounded-2xl transition-transform hover:scale-105"
        >
          <MariaLogo variant="icona" size={46} />
        </button>

        <div className="my-1 h-px w-8 bg-rail-line" aria-hidden="true" />

        <RailButton label="Nuovo schema" active={route.page === 'chat' || route.page === 'import'} onClick={() => navigate({ page: 'chat' })}>
          <IconPlus size={20} />
        </RailButton>

        <RailButton label="I miei schemi e archivio" active={route.page === 'library'} onClick={() => navigate({ page: 'library' })}>
          <IconFolder size={20} />
        </RailButton>

        <RailButton
          label="I miei stili"
          active={route.page === 'style'}
          badge={untrainedStyle ? '!' : undefined}
          onClick={() => navigate({ page: 'style' })}
        >
          <IconSpark size={20} />
        </RailButton>

        <RailButton label="Appunti e schemi caricati" active={route.page === 'examples'} onClick={() => navigate({ page: 'examples' })}>
          <IconBook size={20} />
        </RailButton>

        <div className="mt-auto flex flex-col items-center gap-2 pt-3">
          <div className="mb-1 h-px w-8 bg-rail-line" aria-hidden="true" />
          <RailButton
            label={trashedCount > 0 ? `Cestino (${trashedCount})` : 'Cestino'}
            active={route.page === 'trash'}
            badge={trashedCount > 0 ? String(trashedCount) : undefined}
            onClick={() => navigate({ page: 'trash' })}
          >
            <IconTrash size={20} />
          </RailButton>

          <RailButton label="Lettura, font e colori" active={route.page === 'settings'} onClick={() => navigate({ page: 'settings' })}>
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

      {/* Contenuto principale a tutto schermo */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex flex-wrap items-center gap-2 border-b border-line/70 bg-surface/85 px-5 py-2.5 backdrop-blur-sm print:hidden">
          <button
            type="button"
            onClick={() => navigate({ page: 'chat' })}
            className="font-brand text-xl font-bold tracking-tight text-accent hover:opacity-85"
          >
            {APP_NAME}
          </button>
          <span aria-hidden="true" className="text-line">
            /
          </span>
          {route.page === 'library' && route.subjectId && (
            <button
              type="button"
              onClick={() => navigate({ page: 'library' })}
              className="rounded-lg px-2 py-1 text-sm font-semibold text-accent hover:bg-surface-2"
            >
              ← I miei schemi
            </button>
          )}
          <span className="truncate font-semibold text-ink">{title}</span>

          <div className="ml-auto flex items-center gap-2">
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
              <MariaMascot
                mood="mastica"
                size="xs"
                fallback={<span aria-hidden="true" className="h-3 w-3 shrink-0 animate-pulse rounded-full bg-accent" />}
              />
              <span className="text-sm font-medium">
                {pick('marIA sta masticando i tuoi schemi… ti avviso appena pronta!', 'Sto analizzando i tuoi schemi… ti avviso appena pronto.')}
              </span>
            </>
          )}
          {job.status === 'done' && (
            <>
              <MariaMascot mood="entusiasta" size="xs" />
              <span className="text-sm font-semibold text-accent">
                {pick('marIA è sazia! Analisi completata!', '✓ Analisi completata!')}
              </span>
              <button
                type="button"
                onClick={() => navigate({ page: 'style' })}
                className="rounded-xl bg-accent px-3 py-1.5 text-xs font-bold text-accent-ink hover:opacity-90"
              >
                Vedi in «I miei stili» →
              </button>
              <button type="button" onClick={clearJob} aria-label="Chiudi notifica" className="px-1 text-ink-soft hover:text-ink">
                ✕
              </button>
            </>
          )}
          {job.status === 'error' && (
            <>
              <MariaMascot mood="affamata" size="xs" />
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
  onClick,
  children,
}: {
  label: string;
  active: boolean;
  badge?: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      aria-current={active ? 'page' : undefined}
      title={label}
      className={`relative flex h-11 w-11 items-center justify-center rounded-xl transition-colors ${
        active ? 'bg-rail-active text-rail-ink' : 'text-rail-muted hover:bg-rail-active/60 hover:text-rail-ink'
      }`}
    >
      {children}
      {badge && (
        <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-accent px-1 text-[10px] font-bold text-accent-ink">
          {badge}
        </span>
      )}
    </button>
  );
}
