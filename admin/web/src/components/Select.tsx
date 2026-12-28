import { ChevronDown } from "lucide-react";

type SelectProps<K extends string> = Readonly<{
  // Shown in the pill before the choice: "Range", "Status".
  label: string;
  value: K;
  options: readonly Readonly<{ value: K; label: string }>[];
  onChange: (value: K) => void;
}>;

// A filter as a pill: its name, then the browser's own select.
export function Select<K extends string>({ label, value, options, onChange }: SelectProps<K>) {
  return (
    <label className="relative flex h-11 items-center gap-2 rounded-full border border-line pr-10 pl-4 focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-teal">
      <span className="text-muted">{label}</span>
      <select
        value={value}
        onChange={(event) => {
          const chosen = options.find((option) => option.value === event.target.value);
          if (chosen) onChange(chosen.value);
        }}
        className="cursor-pointer appearance-none bg-transparent font-semibold outline-none focus-visible:outline-none"
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      <ChevronDown aria-hidden="true" className="pointer-events-none absolute right-4 size-4" />
    </label>
  );
}
