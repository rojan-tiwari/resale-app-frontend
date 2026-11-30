import { axisTicks, figure, niceMaximum } from './chart-scale';

describe('niceMaximum', () => {
  it.each([
    [0, 2],
    [1, 2],
    [2, 2],
    [3, 4],
    [7, 8],
    [13, 16],
    [34, 40],
    [120, 120],
    [340, 400],
    [1234, 1600],
  ])('gives the axis for %i a top of %i', (largest, expected) => {
    expect(niceMaximum(largest)).toBe(expected);
  });

  it('always reaches the largest value, and always has a whole-number middle', () => {
    for (let largest = 0; largest <= 5000; largest += 7) {
      const top = niceMaximum(largest);
      expect(top).toBeGreaterThanOrEqual(largest);
      expect(Number.isInteger(top / 2)).toBe(true);
    }
  });

  it('copes with values that are not numbers', () => {
    expect(niceMaximum(Number.NaN)).toBe(2);
    expect(niceMaximum(Number.POSITIVE_INFINITY)).toBe(2);
  });
});

describe('axisTicks', () => {
  it('gives the bottom, the middle and the top', () => {
    expect(axisTicks(8)).toEqual([0, 4, 8]);
  });
});

describe('figure', () => {
  it('writes small numbers in full and large ones compactly', () => {
    expect(figure(0)).toBe('0');
    expect(figure(999)).toBe('999');
    expect(figure(1234)).toBe('1,234');
    expect(figure(9999)).toBe('9,999');
    expect(figure(10_000)).toBe('10K');
    expect(figure(12_500)).toBe('12.5K');
  });
});
