/** Le tendine compatte (colori, dimensione) usate dalle barre di tutti gli editor. */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AlignMenu, ColorMenu, SizeMenu } from '../controls';

afterEach(cleanup);

describe('tendine compatte', () => {
  it('i colori stanno chiusi in una tendina: si apre, si sceglie, si chiude', () => {
    const pick = vi.fn();
    render(<ColorMenu label="Colore del riquadro" icon="◼" colors={['#fde68a', '#bfdbfe']} value={undefined} onPick={pick} />);
    expect(screen.queryByRole('button', { name: 'Colore del riquadro: #bfdbfe' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Colore del riquadro' }));
    fireEvent.click(screen.getByRole('button', { name: 'Colore del riquadro: #bfdbfe' }));
    expect(pick).toHaveBeenCalledWith('#bfdbfe');
    expect(screen.queryByRole('button', { name: 'Colore del riquadro: #bfdbfe' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Colore del riquadro' }));
    fireEvent.click(screen.getByRole('button', { name: /Normale/ }));
    expect(pick).toHaveBeenLastCalledWith(undefined);
  });

  it('Esc chiude la tendina senza scegliere niente', () => {
    const pick = vi.fn();
    render(<ColorMenu label="Colore del testo" icon="A" colors={['#1f2937']} onPick={pick} />);
    fireEvent.click(screen.getByRole('button', { name: 'Colore del testo' }));
    expect(screen.getByRole('group', { name: 'Colore del testo' })).toBeTruthy();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('group', { name: 'Colore del testo' })).toBeNull();
    expect(pick).not.toHaveBeenCalled();
  });

  it('la dimensione si sceglie dalla tendina o a passi con A− / A+', () => {
    const step = vi.fn();
    const set = vi.fn();
    render(<SizeMenu size={16} onStep={step} onSet={set} />);
    fireEvent.click(screen.getByRole('button', { name: 'Dimensione del testo: 16 px' }));
    fireEvent.click(screen.getByRole('button', { name: 'Testo più grande' }));
    expect(step).toHaveBeenCalledWith(1);
    fireEvent.click(screen.getByRole('button', { name: '24 px' }));
    expect(set).toHaveBeenCalledWith(24);
  });

  it('AlignMenu mostra allineamento verticale solo quando richiesto (tela)', () => {
    const onAlign = vi.fn();
    const onValign = vi.fn();
    const { rerender } = render(<AlignMenu value="left" onPick={onAlign} />);
    fireEvent.click(screen.getByRole('button', { name: 'Allineamento' }));
    expect(screen.queryByRole('button', { name: /Allineamento verticale/ })).toBeNull();

    rerender(<AlignMenu value="left" onPick={onAlign} valign="middle" onPickValign={onValign} />);
    fireEvent.click(screen.getByRole('button', { name: 'Allineamento verticale: In alto' }));
    expect(onValign).toHaveBeenCalledWith('top');
  });
});
