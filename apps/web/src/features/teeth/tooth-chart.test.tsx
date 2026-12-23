import '@/i18n';

import { PERMANENT_TEETH } from '@toothwallet/domain';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';

import { ToothChart } from './tooth-chart';
import { toothDrawing } from './tooth-shapes';

function Example() {
  const [teeth, setTeeth] = useState<number[]>([]);
  return <ToothChart mode="select" label="Teeth" selected={teeth} onSelectedChange={setTeeth} />;
}
const tooth = (name: string) => screen.getByRole('button', { name });

describe('ToothChart', () => {
  it('shows the 32 permanent teeth, seen from the front', () => {
    render(<Example />);

    const numbers = screen
      .getAllByRole('button')
      .map((button) => Number(button.getAttribute('data-tooth')));
    expect(numbers).toEqual(
      [
        [18, 17, 16, 15, 14, 13, 12, 11],
        [21, 22, 23, 24, 25, 26, 27, 28],
        [48, 47, 46, 45, 44, 43, 42, 41],
        [31, 32, 33, 34, 35, 36, 37, 38],
      ].flat(),
    );
    expect([...numbers].sort((a, b) => a - b)).toEqual([...PERMANENT_TEETH]);
  });

  it('selects several teeth and names them in words', async () => {
    const user = userEvent.setup();
    render(<Example />);

    await user.click(tooth('36, lower left first molar'));
    await user.click(tooth('16, upper right first molar'));
    expect(tooth('16, upper right first molar').getAttribute('aria-pressed')).toBe('true');

    await user.click(tooth('Remove 36, lower left first molar'));
    expect(tooth('36, lower left first molar').getAttribute('aria-pressed')).toBe('false');
    await user.click(tooth('Clear all'));
    expect(tooth('16, upper right first molar').getAttribute('aria-pressed')).toBe('false');
  });

  it('is one tab stop with arrow keys inside', async () => {
    const user = userEvent.setup();
    render(<Example />);

    await user.tab();
    expect(document.activeElement).toBe(tooth('18, upper right third molar'));
    await user.keyboard('{End}{ArrowRight} ');
    expect(document.activeElement).toBe(tooth('21, upper left central incisor'));
    expect(document.activeElement?.getAttribute('aria-pressed')).toBe('true');
  });

  it('mirrors the drawings of left and right', () => {
    expect(toothDrawing(26).outline).toBe(toothDrawing(16).outline);
    expect(toothDrawing(26).transform).not.toBe(toothDrawing(16).transform);
  });
});
