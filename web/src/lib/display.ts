// Display preferences: color theme and text size.
// Saved in localStorage (same pattern as the reduced-motion setting) and applied
// to <html> before React renders, so there is no flash of the wrong theme.
import { useEffect, useState } from "react";

export const THEMES = ["system", "light", "dark", "contrast"];
// WCAG 2.1 AA (1.4.4 Resize text): text must still work at 200%.
export const TEXT_SIZE = { min: 90, max: 200, step: 10, default: 100 };

const THEME_KEY = "scamshield.theme";
const SIZE_KEY = "scamshield.textSize";
const EVENT = "scamshield:display";

function read(key, fallback) {
  try { return localStorage.getItem(key) ?? fallback; } catch { return fallback; }
}
function write(key, value) {
  try { localStorage.setItem(key, String(value)); } catch { /* storage unavailable */ }
}

export function getPrefs() {
  const theme = read(THEME_KEY, "system");
  const size = Number(read(SIZE_KEY, TEXT_SIZE.default));
  return {
    theme: THEMES.includes(theme) ? theme : "system",
    textSize: Number.isFinite(size) ? clampSize(size) : TEXT_SIZE.default,
  };
}

function clampSize(n) {
  return Math.min(TEXT_SIZE.max, Math.max(TEXT_SIZE.min, Math.round(n)));
}

/** The theme actually shown: "system" follows the device setting. */
export function resolveTheme(theme) {
  if (theme !== "system") return theme;
  const mq = (q) => typeof window !== "undefined" && window.matchMedia?.(q).matches;
  if (mq("(prefers-contrast: more)")) return "contrast";
  return mq("(prefers-color-scheme: dark)") ? "dark" : "light";
}

export function applyPrefs(prefs = getPrefs()) {
  const root = document.documentElement;
  const shown = resolveTheme(prefs.theme);
  // High contrast builds on the dark tokens used by the shadcn/ui components.
  root.classList.toggle("dark", shown === "dark" || shown === "contrast");
  root.classList.toggle("contrast", shown === "contrast");
  root.style.colorScheme = shown === "light" ? "light" : "dark";
  // Tailwind sizes are in rem, so changing the root size scales the whole app.
  root.style.fontSize = prefs.textSize === TEXT_SIZE.default ? "" : `${prefs.textSize}%`;
  // Large text: the header gets taller, so on small screens it stops sticking to the top (see index.css).
  root.classList.toggle("text-large", prefs.textSize >= 150);
}

export function setTheme(theme) {
  write(THEME_KEY, theme);
  applyPrefs();
  window.dispatchEvent(new Event(EVENT));
}

export function setTextSize(size) {
  write(SIZE_KEY, clampSize(size));
  applyPrefs();
  window.dispatchEvent(new Event(EVENT));
}

/** Call once at startup: applies saved prefs and follows device changes when theme = system. */
export function initDisplay() {
  applyPrefs();
  const onChange = () => { if (getPrefs().theme === "system") applyPrefs(); };
  window.matchMedia?.("(prefers-color-scheme: dark)").addEventListener?.("change", onChange);
  window.matchMedia?.("(prefers-contrast: more)").addEventListener?.("change", onChange);
}

/** React hook: current prefs, kept in sync between the header and the Settings page. */
export function useDisplayPrefs() {
  const [prefs, setPrefs] = useState(getPrefs);
  useEffect(() => {
    const sync = () => setPrefs(getPrefs());
    window.addEventListener(EVENT, sync);
    window.addEventListener("storage", sync);
    return () => { window.removeEventListener(EVENT, sync); window.removeEventListener("storage", sync); };
  }, []);
  return {
    ...prefs,
    shownTheme: resolveTheme(prefs.theme),
    setTheme,
    setTextSize,
    biggerText: () => setTextSize(prefs.textSize + TEXT_SIZE.step),
    smallerText: () => setTextSize(prefs.textSize - TEXT_SIZE.step),
    resetText: () => setTextSize(TEXT_SIZE.default),
  };
}
