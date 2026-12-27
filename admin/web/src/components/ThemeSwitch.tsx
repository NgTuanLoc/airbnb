import { useId, useState } from "react";

type Theme = "system" | "light" | "dark";

const storageKey = "admin-theme";

function storedTheme(): Theme {
  const theme = localStorage.getItem(storageKey);
  return theme === "light" || theme === "dark" ? theme : "system";
}

// System, Light or Dark: kept in localStorage and set on <html> as data-theme, which picks the colour scheme
// (index.html applies it before the first paint).
export function ThemeSwitch() {
  const id = useId();
  const [theme, setTheme] = useState<Theme>(storedTheme);

  function choose(next: Theme) {
    setTheme(next);
    localStorage.setItem(storageKey, next);
    document.documentElement.dataset.theme = next;
  }

  return (
    <div className="flex items-center justify-between gap-2 px-2 text-sm">
      <label htmlFor={id} className="text-slate">
        Theme
      </label>
      <select
        id={id}
        value={theme}
        onChange={(event) => choose(event.target.value as Theme)}
        className="rounded-md border border-rule bg-paper px-2 py-1 text-ink"
      >
        <option value="system">System</option>
        <option value="light">Light</option>
        <option value="dark">Dark</option>
      </select>
    </div>
  );
}
