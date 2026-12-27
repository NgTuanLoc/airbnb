type SelectProps<K extends string> = Readonly<{
  // For screen readers: "Range", "Status".
  label: string;
  value: K;
  options: readonly Readonly<{ value: K; label: string }>[];
  onChange: (value: K) => void;
}>;

// A filter: the browser's own select.
export function Select<K extends string>({ label, value, options, onChange }: SelectProps<K>) {
  return (
    <label>
      <span className="sr-only">{label}</span>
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
