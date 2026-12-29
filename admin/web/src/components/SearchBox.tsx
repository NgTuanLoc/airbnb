import { useEffect, useState } from "react";
import { cx } from "../lib/cx";

const IDLE_MS = 300;

type SearchBoxProps = Readonly<{
  // For screen readers and the placeholder: "Search rooms".
  label: string;
  value?: string;
  // The trimmed text, or undefined when it's empty.
  onSearch: (value: string | undefined) => void;
  className?: string;
}>;

// A search pill that searches on Enter, or once typing stops for 300 ms.
export function SearchBox({ label, value = "", onSearch, className }: SearchBoxProps) {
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
    <label
      className={cx(
        "flex h-11 items-center gap-2.5 rounded-full border border-line px-4 focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-teal",
        className,
      )}
    >
      <span className="sr-only">{label}</span>
      <svg
        viewBox="0 0 18 18"
        aria-hidden="true"
        className="size-[18px] shrink-0 fill-none stroke-ink"
        strokeWidth="1.8"
        strokeLinecap="round"
      >
        <circle cx="8" cy="8" r="5.5" />
        <path d="m12.2 12.2 3.6 3.6" />
      </svg>
      <input
        type="search"
        value={text}
        placeholder={label}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter") submit();
        }}
        className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-muted focus-visible:outline-none"
      />
    </label>
  );
}
