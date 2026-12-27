type RangeSelectProps<K extends string> = Readonly<{
  value: K;
  options: readonly Readonly<{ value: K; label: string }>[];
  onChange: (value: K) => void;
}>;

// The page's date range: the browser's own select, labelled for screen readers.
export function RangeSelect<K extends string>({ value, options, onChange }: RangeSelectProps<K>) {
  return (
    <label>
      <span className="sr-only">Range</span>
      <select
        value={value}
        onChange={(event) => {
          const chosen = options.find((option) => option.value === event.target.value);
          if (chosen) onChange(chosen.value);
        }}
        className="rounded-lg border border-rule bg-paper py-1.5 pr-8 pl-3 text-sm font-medium"
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}
