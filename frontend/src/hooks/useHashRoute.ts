/**
 * Navigazione minima basata sull'hash dell'URL (#/schema/123, #/materie/<id>).
 * Niente librerie di routing: poche pagine, e il tasto "Indietro" del browser funziona.
 */
import { useEffect, useState } from 'react';

export type Route =
  | { page: 'chat' }
  /** Gli schemi: tutti, quelli di una materia, o NO_SUBJECT = senza materia. */
  | { page: 'library'; subjectId?: string }
  | { page: 'editor'; schemaId: string }
  | { page: 'import'; documentId?: string }
  | { page: 'settings' }
  | { page: 'style' }
  | { page: 'onboarding' };

export function parseHash(hash: string): Route {
  const parts = hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);
  switch (parts[0]) {
    case 'schema':
      return parts[1] ? { page: 'editor', schemaId: parts[1] } : { page: 'library' };
    case 'materie':
      return parts[1] ? { page: 'library', subjectId: parts[1] } : { page: 'library' };
    case 'import':
      return { page: 'import', documentId: parts[1] };
    case 'settings':
      return { page: 'settings' };
    case 'style':
      return { page: 'style' };
    case 'benvenuto':
      return { page: 'onboarding' };
    default:
      // La pagina principale è la chat per creare un nuovo schema.
      return { page: 'chat' };
  }
}

export function routeToHash(route: Route): string {
  switch (route.page) {
    case 'library':
      return route.subjectId ? `#/materie/${encodeURIComponent(route.subjectId)}` : '#/materie';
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
    default:
      return '#/';
  }
}

export function navigate(route: Route) {
  window.location.hash = routeToHash(route);
}

export function useHashRoute(): Route {
  const [route, setRoute] = useState<Route>(() => parseHash(window.location.hash));
  useEffect(() => {
    const onChange = () => setRoute(parseHash(window.location.hash));
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return route;
}
