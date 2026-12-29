// Round steps for an axis: these times a power of ten.
const STEPS = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10];

// The top of an axis with four equal steps from zero (its gridlines), at or over `highest`; whole steps for counts.
export function axisTop(highest: number, whole: boolean) {
  const step = Math.max(highest, 0) / 4;
  if (step === 0) return 4;
  const power = 10 ** Math.floor(Math.log10(step));
  const round = STEPS.map((factor) => factor * power).find(
    (candidate) => candidate >= step && (!whole || Number.isInteger(candidate)),
  );
  return 4 * (round ?? 10 * power);
}
