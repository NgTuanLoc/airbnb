// Class names, leaving out the ones whose condition is false.
export const cx = (...classes: (string | false | null | undefined)[]) => classes.filter(Boolean).join(" ");
