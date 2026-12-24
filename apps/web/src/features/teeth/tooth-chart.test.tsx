import '@/i18n';

import { PERMANENT_TEETH, PRIMARY_TEETH } from '@toothwallet/domain';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';

import { ToothChart } from './tooth-chart';
import { toothDrawing } from './tooth-shapes';

function Example({ first = [], isYoung = false }: { first?: number[]; isYoung?: boolean }) {
  const [teeth, setTeeth] = useState(first);
  return (
    <ToothChart
      mode="select"
      label="Teeth"
      selected={teeth}
      onSelectedChange={setTeeth}
      startsWithBabyTeeth={isYoung}
    />
  );
}
const shownTeeth = () =>
  Array.from(document.querySelectorAll('[data-tooth]'), (element) =>
    Number(element.getAttribute('data-tooth')),
  );
const tooth = (name: string) => screen.getByRole('button', { name });

describe('ToothChart', () => {
  it('shows the 32 permanent teeth, seen from the front', () => {
    render(<Example />);

    const numbers = shownTeeth();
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
    await user.tab();
    await user.tab();
    expect(document.activeElement).toBe(tooth('18, upper right third molar'));
    await user.keyboard('{End}{ArrowRight} ');
    expect(document.activeElement).toBe(tooth('21, upper left central incisor'));
    expect(document.activeElement?.getAttribute('aria-pressed')).toBe('true');
  });

  it('switches to the 20 baby teeth and keeps what is selected in both', async () => {
    const user = userEvent.setup();
    render(<Example first={[16]} />);
    await user.click(tooth('Baby teeth'));
    expect(shownTeeth()).toEqual(
      [
        [55, 54, 53, 52, 51],
        [61, 62, 63, 64, 65],
        [85, 84, 83, 82, 81],
        [71, 72, 73, 74, 75],
      ].flat(),
    );
    expect(shownTeeth().sort((a, b) => a - b)).toEqual([...PRIMARY_TEETH]);

    await user.click(tooth('55, upper right second baby molar'));
    // Still baby teeth, with what is hidden counted and listed.
    expect(tooth('Baby teeth (1)').getAttribute('aria-pressed')).toBe('true');
    expect(tooth('Permanent teeth (1)')).toBeTruthy();
    expect(tooth('Remove 16, upper right first molar')).toBeTruthy();

    tooth('55, upper right second baby molar').focus();
    await user.keyboard('{End}');
    expect(document.activeElement).toBe(tooth('51, upper right central baby incisor'));
  });

  it.each([
    [[], false, 18],
    [[], true, 55],
    [[74], false, 55],
    [[16, 74], true, 18],
  ])('with %j selected, and young: %s, starts at %i', (first, isYoung, expected) => {
    render(<Example first={first} isYoung={isYoung} />);
    expect(shownTeeth()[0]).toBe(expected);
  });

  it('shows only the kinds of teeth that were treated', () => {
    const { rerender } = render(<ToothChart mode="readonly" label="Treated" selected={[55]} />);
    const count = () => screen.getByRole('img').querySelectorAll('svg[viewBox="0 0 12 12"]').length;
    expect(count()).toBe(20);
    rerender(<ToothChart mode="readonly" label="Treated" selected={[16, 55]} />);
    expect(count()).toBe(52);
    expect(screen.getByRole('img').getAttribute('aria-label')).toBe(
      'Treated: 16, upper right first molar; 55, upper right second baby molar',
    );
  });

  it('draws baby molars like molars, not like the premolars that follow them', () => {
    const curves = (number: number) =>
      toothDrawing(number)
        .grooves.match(/[MLQC]/g)
        ?.join('');
    expect(curves(54)).toBe(curves(16));
    expect(curves(54)).not.toBe(curves(14));
    expect(toothDrawing(65).transform).toBe(toothDrawing(25).transform);
  });

  it('mirrors the drawings of left and right', () => {
    expect(toothDrawing(26).outline).toBe(toothDrawing(16).outline);
    expect(toothDrawing(26).transform).not.toBe(toothDrawing(16).transform);
  });
});
