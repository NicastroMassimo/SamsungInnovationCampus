/**
 * AVVISO PER TESTI/PDF LUNGHI SU SCHEMI GRAFICI O TABELLARI
 * --------------------------------------------------------
 * Usato ovunque si crea o si integra uno schema non testuale (mappe, alberi, linee del tempo,
 * cicli, Venn, tabelle): avvisa che troppe pagine/parole insieme rischiano di produrre uno
 * schema affollato e illeggibile, consigliando di procedere un capitolo o poche pagine alla volta.
 */
import type { ReactNode } from 'react';
import { getSchemaType } from '../../domain/catalog';

/** Soglie oltre le quali uno schema visivo/grafico rischia di diventare troppo denso e illeggibile. */
export const LONG_GRAPHIC_PAGES = 5;
export const LONG_GRAPHIC_WORDS = 1200;

/** Vero per tutti i tipi non testuali (tela/mappe e tabelle). */
export function isGraphicSchemaType(schemaType: string | null | undefined): boolean {
  if (!schemaType) return false;
  return getSchemaType(schemaType).editor !== 'text';
}

export function countTextWords(text: string): number {
  const trimmed = text.trim();
  return trimmed ? trimmed.split(/\s+/).length : 0;
}

export function shouldWarnLongGraphic({
  schemaType,
  pages = 0,
  words = 0,
  forcePdf = false,
}: {
  schemaType: string | null | undefined;
  pages?: number;
  words?: number;
  forcePdf?: boolean;
}): boolean {
  if (!isGraphicSchemaType(schemaType)) return false;
  return forcePdf || pages >= LONG_GRAPHIC_PAGES || words >= LONG_GRAPHIC_WORDS;
}

export function LongGraphicWarning({
  schemaType,
  pages,
  words,
  context = 'create',
  action,
}: {
  schemaType: string;
  pages?: number;
  words?: number;
  /** 'create' = creazione nuovo schema, 'append' = integrazione in uno schema esistente. */
  context?: 'create' | 'append';
  action?: ReactNode;
}) {
  const typeName = getSchemaType(schemaType).name;
  const detailParts: string[] = [];
  if (pages && pages > 0) detailParts.push(`${pages} ${pages === 1 ? 'pagina' : 'pagine'}`);
  if (words && words > 0) detailParts.push(`~${words.toLocaleString('it-IT')} parole`);
  const detail = detailParts.length ? ` (${detailParts.join(' · ')})` : '';

  return (
    <div
      role="status"
      className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-amber-500/50 bg-target px-3.5 py-2.5 text-sm text-question"
    >
      <p className="min-w-0 flex-1 leading-snug">
        <strong>Troppo testo per «{typeName}»{detail}:</strong> troppe pagine insieme rischiano di creare uno schema affollato e illeggibile.{' '}
        {context === 'append'
          ? 'Ti consigliamo di integrare poche pagine o un paragrafo alla volta.'
          : 'Ti consigliamo di selezionare solo poche pagine o un capitolo alla volta.'}
      </p>
      {action}
    </div>
  );
}
