import { Moon, Sun } from "lucide-react";
import { useState } from "react";

type Theme = "light" | "dark";

export function ThemeControl() {
  const [theme, setTheme] = useState<Theme>(() =>
    document.documentElement.dataset.theme === "dark" ? "dark" : "light",
  );
  const isDark = theme === "dark";

  function changeTheme(value: Theme) {
    setTheme(value);
    document.documentElement.dataset.theme = value;
    try {
      localStorage.setItem("queueless-theme", value);
    } catch {
      // The preference still applies when browser storage is unavailable.
    }
  }

  return (
    <button
      type="button"
      className="theme-control"
      role="switch"
      aria-label="Dark mode"
      aria-checked={isDark}
      title={isDark ? "Switch to light mode" : "Switch to dark mode"}
      onClick={() => changeTheme(isDark ? "light" : "dark")}
      onKeyDown={(event) => {
        if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
          event.preventDefault();
          changeTheme(event.key === "ArrowRight" ? "dark" : "light");
        }
      }}
    >
      <span className="theme-track" aria-hidden="true">
        <span className="theme-thumb" />
        <Sun className="theme-sun" size={16} />
        <Moon className="theme-moon" size={15} />
      </span>
    </button>
  );
}
