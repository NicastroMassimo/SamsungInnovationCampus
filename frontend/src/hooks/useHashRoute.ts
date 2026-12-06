/**
 * Navigazione basata sull'hash dell'URL (#/schema/123, #/materie/<id>, #/cestino).
 * Mantiene i parametri query (`?ui=a|b|c`) intatti durante tutta la navigazione.
 */
import { useEffect, useState } from 'react';

export type LibraryTab = 'schemi' | 'chat' | 'pdf';

export type Route =
  | { page: 'chat'; conversationId?: string }
  | { page: 'library'; subjectId?: string; tab?: LibraryTab }
  | { page: 'editor'; schemaId: string }
  | { page: 'import'; documentId?: string }
  | { page: 'settings' }
  | { page: 'style' }
  | { page: 'examples' }
  | { page: 'trash' }
  | { page: 'onboarding' };

function safeDecode(part: string): string {
  try {
    return decodeURIComponent(part);
  } catch {
    return part;
  }
}

export function parseHash(hash: string): Route {
  const [rawPath, rawQuery] = hash.replace(/^#\/?/, '').split('?');
  const parts = rawPath.split('/').filter(Boolean).map(safeDecode);
  const tabParam = rawQuery ? new URLSearchParams(rawQuery).get('tab') : null;
  const tab: LibraryTab | undefined = tabParam === 'chat' || tabParam === 'pdf' || tabParam === 'schemi' ? tabParam : undefined;
  switch (parts[0]) {
    case 'schema':
      return parts[1] ? { page: 'editor', schemaId: parts[1] } : { page: 'library' };
    case 'materie':
    case 'materia':
    case 'archivio':
      return parts[1] ? { page: 'library', subjectId: parts[1] } : { page: 'library', ...(tab ? { tab } : {}) };
    case 'import':
      return { page: 'import', documentId: parts[1] };
    case 'settings':
      return { page: 'settings' };
    case 'style':
    case 'stile':
      return { page: 'style' };
    case 'benvenuto':
      return { page: 'onboarding' };
    case 'chat':
      return parts[1] ? { page: 'chat', conversationId: parts[1] } : { page: 'chat' };
    case 'esempi':
      return { page: 'examples' };
    case 'cestino':
      return { page: 'trash' };
    default:
      return { page: 'chat' };
  }
}

export function routeToHash(route: Route): string {
  switch (route.page) {
    case 'library':
      if (route.subjectId) return `#/materie/${encodeURIComponent(route.subjectId)}`;
      return route.tab && route.tab !== 'schemi' ? `#/materie?tab=${route.tab}` : '#/materie';
    case 'editor':
      return `#/schema/${encodeURIComponent(route.schemaId)}`;
    case 'import':
      return route.documentId ? `#/import/${encodeURIComponent(route.documentId)}` : '#/import';
    case 'settings':
      return '#/settings';
    case 'style':
      return '#/style';
    case 'onboarding':
      return '#/benvenuto';
    case 'examples':
      return '#/esempi';
    case 'trash':
      return '#/cestino';
    case 'chat':
      return route.conversationId ? `#/chat/${encodeURIComponent(route.conversationId)}` : '#/';
    default:
      return '#/';
  }
}

const routeListeners = new Set<() => void>();

export function navigate(route: Route) {
  const next = routeToHash(route);
  if (window.location.hash !== next) window.location.hash = next;
  // Aggiorna subito i componenti in ascolto senza aspettare l'evento asincrono `hashchange`
  routeListeners.forEach((fn) => fn());
}

export function useHashRoute(): Route {
  const [route, setRoute] = useState<Route>(() => parseHash(window.location.hash));
  useEffect(() => {
    const onChange = () => {
      // Ancore interne di accessibilità (es. #main) non sono cambi di pagina
      if (window.location.hash && !window.location.hash.startsWith('#/')) return;
      setRoute(parseHash(window.location.hash));
    };
    window.addEventListener('hashchange', onChange);
    routeListeners.add(onChange);
    return () => {
      window.removeEventListener('hashchange', onChange);
      routeListeners.delete(onChange);
    };
  }, []);
  return route;
}
