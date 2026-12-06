import { describe, expect, it } from 'vitest';
import { plural } from '../plural';

describe('plural', () => {
  it('usa il singolare solo per 1', () => {
    expect(plural(1, 'pezzo', 'pezzi')).toBe('1 pezzo');
    expect(plural(0, 'tolta', 'tolte')).toBe('0 tolte');
    expect(plural(3, 'coppia', 'coppie')).toBe('3 coppie');
  });
});
