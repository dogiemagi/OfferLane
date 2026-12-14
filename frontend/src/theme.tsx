import { useEffect, useState } from "react";
import Icon from "./Icon";

export type ThemeMode = "light" | "dark" | "system";
const KEY = "offerlane:theme";

export function readTheme(): ThemeMode {
  try {
    const v = localStorage.getItem(KEY);
    return v === "light" || v === "dark" ? v : "system";
  } catch {
    return "system";
  }
}

/** Light/dark is driven by CSS light-dark(); we only pin color-scheme when the user picks one. */
export function applyTheme(mode: ThemeMode) {
  const root = document.documentElement;
  if (mode === "system") delete root.dataset.theme;
  else root.dataset.theme = mode;
}

const NEXT: Record<ThemeMode, ThemeMode> = { system: "light", light: "dark", dark: "system" };
const LABEL: Record<ThemeMode, string> = { light: "Light", dark: "Night", system: "System" };
const ICON: Record<ThemeMode, string> = { light: "sun", dark: "moon", system: "monitor" };

/** One button that cycles System -> Light -> Night. */
export function ThemeToggle({ compact = false }: { compact?: boolean }) {
  const [mode, setMode] = useState<ThemeMode>(readTheme);
  useEffect(() => {
    applyTheme(mode);
    try { localStorage.setItem(KEY, mode); } catch { /* ignore */ }
  }, [mode]);
  const next = NEXT[mode];
  return (
    <button type="button" className={"theme-btn" + (compact ? " compact" : "")} onClick={() => setMode(next)}
      title={`Theme: ${LABEL[mode]}. Switch to ${LABEL[next]}`} aria-label={`Theme: ${LABEL[mode]}. Switch to ${LABEL[next]}`}>
      <Icon name={ICON[mode]} size={16} />
      {!compact && <span>{LABEL[mode]}</span>}
    </button>
  );
}
