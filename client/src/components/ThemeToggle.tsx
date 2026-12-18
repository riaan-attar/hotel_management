"use client";

import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";

type Theme = "dark" | "light";

export function ThemeToggle() {
  const [theme, setTheme] = useState<Theme | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setTheme(document.documentElement.dataset.theme === "light" ? "light" : "dark"), 0);
    return () => clearTimeout(t);
  }, []);

  function toggle() {
    const next: Theme = theme === "light" ? "dark" : "light";
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem("theme", next); } catch { /* private mode: still works for this visit */ }
    setTheme(next);
  }

  const light = theme === "light";
  return (
    <button type="button" onClick={toggle} disabled={!theme}
      aria-label={light ? "Switch to dark mode" : "Switch to light mode"}
      className="flex h-11 w-11 items-center justify-center rounded-full transition-colors hover:bg-sand">
      {theme ? (light ? <Moon size={20} aria-hidden /> : <Sun size={20} aria-hidden />) : <span className="h-5 w-5" />}
    </button>
  );
}
