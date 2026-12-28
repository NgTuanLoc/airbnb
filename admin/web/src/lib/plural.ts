import { formatCount } from "./format";

// "1 night", "3 nights", "1,148 rooms", "2 children".
export const plural = (count: number, one: string, many = `${one}s`) =>
  `${formatCount(count)} ${count === 1 ? one : many}`;
