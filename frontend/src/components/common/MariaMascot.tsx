/**
 * LOGO E MASCOTTE marIA (illustrazioni di Rebecca)
 * ------------------------------------------------
 * - `MariaLogo`: sempre visibile (barra laterale, presentazione iniziale).
 * - `MariaMascot`: si adatta all'impostazione `settings.mascotMode`:
 *     - 'playful' (default): mascotte + frasi simpatiche ("ha fame di appunti", "sta masticando", "è sazia").
 *     - 'calm': mascotte + tono sobrio e neutro.
 *     - 'logo_only': nasconde le illustrazioni della mascotte (resta solo il logo), tono neutro.
 * - Non appare MAI dentro gli editor (zero distrazioni mentre si studia lo schema).
 * - Le micro-animazioni CSS si spengono in automatico se "Riduci le animazioni" è attivo.
 */
import type { ReactNode } from 'react';
import type { MascotMode } from '../../domain/settings';
import { useSettings } from '../../hooks/useSettings';

export type MascotMood = 'base' | 'affamata' | 'entusiasta' | 'mastica';
export type MascotSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

const BASE = () => import.meta.env.BASE_URL || '/';

const MOOD_FILE: Record<MascotMood, string> = {
  base: 'mascot/maria-base.png',
  affamata: 'mascot/maria-affamata.png',
  entusiasta: 'mascot/maria-entusiasta.png',
  mastica: 'mascot/maria-mastica.png',
};

const MOOD_ALT: Record<MascotMood, string> = {
  base: 'Mascotte marIA sorridente',
  affamata: 'Mascotte marIA in attesa di appunti',
  entusiasta: 'Mascotte marIA entusiasta che saluta',
  mastica: 'Mascotte marIA che elabora gli appunti',
};

const SIZE_CLASS: Record<MascotSize, string> = {
  xs: 'h-10 w-10',
  sm: 'h-14 w-14',
  md: 'h-20 w-20',
  lg: 'h-28 w-28',
  xl: 'h-36 w-36',
};

export function useMascotMode(): {
  mode: MascotMode;
  isPlayful: boolean;
  showMascot: boolean;
  pick: (playful: string, calm: string) => string;
} {
  const { settings } = useSettings();
  const mode: MascotMode = settings.mascotMode ?? 'playful';
  const isPlayful = mode === 'playful';
  return {
    mode,
    isPlayful,
    showMascot: mode !== 'logo_only',
    pick: (playful: string, calm: string) => (isPlayful ? playful : calm),
  };
}

/** Logo tondo marIA (sempre visibile in barra laterale e onboarding). */
export function MariaLogo({
  variant = 'icona',
  size = 44,
  className = '',
  alt = 'Logo marIA',
}: {
  variant?: 'icona' | 'favicon';
  size?: number;
  className?: string;
  alt?: string;
}) {
  const file = variant === 'favicon' ? 'mascot/maria-favicon.png' : 'mascot/maria-icona.png';
  return (
    <img
      src={`${BASE()}${file}`}
      alt={alt}
      width={size}
      height={size}
      draggable={false}
      className={`shrink-0 select-none object-contain ${className}`}
      style={{ width: size, height: size }}
    />
  );
}

/**
 * Illustrazione a figura intera della mascotte marIA.
 * In modalità `logo_only` non viene mostrata (o mostra l'eventuale `fallback`).
 */
export function MariaMascot({
  mood,
  size = 'md',
  animate,
  forceShow = false,
  decorative = true,
  fallback = null,
  className = '',
}: {
  mood: MascotMood;
  size?: MascotSize;
  animate?: 'float' | 'chew' | 'pop' | 'none';
  /** Mostra sempre la mascotte (es. nell'anteprima dentro Impostazioni). */
  forceShow?: boolean;
  decorative?: boolean;
  fallback?: ReactNode;
  className?: string;
}) {
  const { showMascot } = useMascotMode();
  if (!forceShow && !showMascot) return <>{fallback}</>;

  const anim = animate ?? (mood === 'mastica' ? 'chew' : mood === 'entusiasta' ? 'pop' : 'none');
  const animClass = anim === 'float' ? 'mascot-float' : anim === 'chew' ? 'mascot-chew' : anim === 'pop' ? 'mascot-pop' : '';

  return (
    <img
      src={`${BASE()}${MOOD_FILE[mood]}`}
      alt={decorative ? '' : MOOD_ALT[mood]}
      aria-hidden={decorative ? 'true' : undefined}
      draggable={false}
      className={`shrink-0 select-none object-contain drop-shadow-sm ${SIZE_CLASS[size]} ${animClass} ${className}`}
    />
  );
}
