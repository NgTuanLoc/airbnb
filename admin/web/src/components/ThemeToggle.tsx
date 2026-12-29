import { Moon, Sun } from "lucide-react";
import { useState } from "react";
import { cx } from "../lib/cx";

type Theme = "dark" | "light";

const KEY = "admin-theme";
const THEMES = [
  { theme: "dark", name: "Dark", Icon: Moon },
  { theme: "light", name: "Light", Icon: Sun },
] as const;

// Dark unless light was picked on this browser; index.html applies the choice before the first paint.
function storedTheme(): Theme {
  try {
    return localStorage.getItem(KEY) === "light" ? "light" : "dark";
  } catch {
    return "dark"; // storage blocked
  }
}

function apply(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  try {
    localStorage.setItem(KEY, theme);
  } catch {
    // Storage blocked: the choice lasts until the page reloads.
  }
}

// Dark or Light, in the round menu.
export function ThemeToggle() {
  const [theme, setTheme] = useState(storedTheme);
  return (
    <fieldset aria-label="Theme" className="mt-4 flex gap-0.5 rounded-full bg-soft p-1">
      {THEMES.map(({ theme: value, name, Icon }) => (
        <button
          key={value}
          type="button"
          aria-pressed={theme === value}
          onClick={() => {
            setTheme(value);
            apply(value);
          }}
          className={cx(
            "flex h-11 flex-1 cursor-pointer items-center justify-center gap-2 rounded-full font-semibold",
            theme === value ? "bg-raised" : "text-muted",
          )}
        >
          <Icon aria-hidden="true" className="size-4" />
          {name}
        </button>
      ))}
    </fieldset>
  );
}
