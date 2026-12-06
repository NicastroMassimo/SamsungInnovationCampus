/**
 * Numero + parola al singolare o al plurale: `plural(1, 'pezzo', 'pezzi')` → "1 pezzo".
 * Evita nei messaggi frasi come "1 pezzi" o "1 tolte".
 */
export function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}
