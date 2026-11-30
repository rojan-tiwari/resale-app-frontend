/**
 * The top of a chart's value axis: the smallest "round" number at or above the largest value, chosen so that half of it (the middle gridline) is a whole
 * number too. 7 gives 8 (0 / 4 / 8), 13 gives 16, 120 gives 120, 340 gives 400; nothing at all gives 2 so an empty chart still has an axis.
 */
export function niceMaximum(largest: number): number {
  if (!Number.isFinite(largest) || largest <= 2) {
    return 2;
  }
  const half = largest / 2;
  const magnitude = 10 ** Math.floor(Math.log10(half));
  const steps = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10];
  const step = steps
    .map((s) => s * magnitude)
    .find((candidate) => candidate >= half && Number.isInteger(candidate));
  return (step ?? Math.ceil(half)) * 2;
}

/** The whole-number ticks of a value axis from 0 to `maximum`: bottom, middle, top. */
export function axisTicks(maximum: number): readonly number[] {
  return [0, maximum / 2, maximum];
}

/** A number as an axis tick or a label: in full under 10,000 and compact above (12K), the way the rest of the app writes figures. */
export function figure(value: number): string {
  if (value >= 10_000) {
    const thousands = value / 1000;
    return `${Number.isInteger(thousands) ? thousands : thousands.toFixed(1)}K`;
  }
  return new Intl.NumberFormat('en-IN').format(value);
}
