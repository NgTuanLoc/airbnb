import { Search } from "lucide-react";
import { useEffect, useState } from "react";

const IDLE_MS = 300;

type SearchBoxProps = Readonly<{
  // For screen readers and the placeholder: "Search rooms".
  label: string;
  value?: string;
  // The trimmed text, or undefined when it's empty.
  onSearch: (value: string | undefined) => void;
}>;

// A search field that searches on Enter, or once typing stops for 300 ms.
export function SearchBox({ label, value = "", onSearch }: SearchBoxProps) {
  const [text, setText] = useState(value);
  // The address changed (back, a link): show what it searches for.
  const [searched, setSearched] = useState(value);
  if (searched !== value) {
    setSearched(value);
    setText(value);
  }
  const submit = () => {
    if (text.trim() !== value) onSearch(text.trim() || undefined);
  };
  useEffect(() => {
    if (text.trim() === value) return;
    const timer = setTimeout(() => onSearch(text.trim() || undefined), IDLE_MS);
    return () => clearTimeout(timer);
  }, [text, value, onSearch]);

  return (
    <label className="relative block">
      <span className="sr-only">{label}</span>
      <Search
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate"
      />
      <input
        type="search"
        value={text}
        placeholder={`${label}…`}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter") submit();
        }}
        className="w-64 max-w-full rounded-lg border border-rule bg-paper py-1.5 pr-3 pl-9 text-sm placeholder:text-slate"
      />
    </label>
  );
}
