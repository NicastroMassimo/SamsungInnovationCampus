/** Elenchi puntati e numerati dentro il testo di un elemento. */
import { describe, expect, it } from 'vitest';
import { continueList, isEmptyItem, toggleList } from '../text-lists';

describe('elenchi nel testo', () => {
  it('mette e toglie l’elenco su ogni riga non vuota', () => {
    const text = 'Cause\nCrisi economica\nGuerra';
    const bullets = toggleList(text, 'bullet');
    expect(bullets).toBe('• Cause\n• Crisi economica\n• Guerra');
    expect(toggleList(bullets, 'bullet')).toBe(text);
  });

  it('da puntato a numerato, tenendo il rientro', () => {
    expect(toggleList('• uno\n  • due', 'number')).toBe('1. uno\n  2. due');
  });

  it('Invio continua l’elenco; su una voce vuota lo chiude', () => {
    expect(continueList('• Cause')).toBe('\n• ');
    expect(continueList('1. uno\n2. due')).toBe('\n3. ');
    expect(continueList('testo normale')).toBeNull();
    expect(isEmptyItem('• uno\n• ')).toBe(true);
    expect(isEmptyItem('• uno')).toBe(false);
  });
});
