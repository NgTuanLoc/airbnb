import type { PriceBreakdown } from "@/lib/types";

// A discount is a negative line: "-$70".
const money = (amount: number) => (amount < 0 ? `-$${-amount}` : `$${amount}`);

export function PriceBreakdownList({ breakdown }: Readonly<{ breakdown: PriceBreakdown }>) {
  return (
    <dl className="flex flex-col gap-2">
      {breakdown.lineItems.map((item) => (
        <div key={item.label} className="flex items-center justify-between text-body-sm text-body">
          <dt>{item.label}</dt>
          <dd>{money(item.amount)}</dd>
        </div>
      ))}
      <div className="mt-2 flex items-center justify-between border-t border-hairline pt-2 text-title-sm text-ink">
        <dt>Total</dt>
        <dd>{money(breakdown.total)}</dd>
      </div>
    </dl>
  );
}
