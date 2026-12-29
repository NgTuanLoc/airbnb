import { cx } from "./cx";

// A filter as a pill, the current one dark: the class for the links of a filter's nav.
export const pillClass = (current: boolean) =>
  cx(
    "press inline-flex h-11 items-center gap-2 rounded-full border px-[18px] font-semibold whitespace-nowrap no-underline",
    current ? "border-ink bg-ink text-paper hover:text-paper" : "border-line bg-paper text-ink hover:text-ink",
  );
