// Keyboard shortcuts. All use Alt + Shift (Option + Shift on a Mac), so they never fire while typing
// and don't clash with single-key shortcuts of screen readers. People can turn them off in Settings
// (WCAG 2.1.4 asks for that for single-key shortcuts; we offer it anyway).
import { useEffect, useState } from "react";

const KEY = "scamshield.shortcuts";
const EVENT = "scamshield:shortcuts-pref";
export const OPEN_HELP_EVENT = "scamshield:shortcuts-help";

export type ShortcutAction = "read" | "pause" | "bigger" | "smaller" | "reset" | "contrast" | "check" | "home" | "main" | "help";

/** The list shown in the help window, in this order. `keys` is what people press after Alt + Shift. */
export const SHORTCUTS: { action: ShortcutAction; keys: string; codes: string[] }[] = [
  { action: "read", keys: "R", codes: ["KeyR"] },
  { action: "pause", keys: "P", codes: ["KeyP"] },
  { action: "bigger", keys: "+", codes: ["Equal", "NumpadAdd"] },
  { action: "smaller", keys: "−", codes: ["Minus", "NumpadSubtract"] },
  { action: "reset", keys: "0", codes: ["Digit0", "Numpad0"] },
  { action: "contrast", keys: "C", codes: ["KeyC"] },
  { action: "check", keys: "N", codes: ["KeyN"] },
  { action: "home", keys: "H", codes: ["KeyH"] },
  { action: "main", keys: "M", codes: ["KeyM"] },
  { action: "help", keys: "K", codes: ["KeyK"] },
];

export function shortcutsEnabled(): boolean {
  try {
    return localStorage.getItem(KEY) !== "0";
  } catch {
    return true;
  }
}

export function setShortcutsEnabled(on: boolean) {
  try {
    localStorage.setItem(KEY, on ? "1" : "0");
  } catch {
    /* storage unavailable */
  }
  window.dispatchEvent(new Event(EVENT));
}

export function useShortcutsEnabled(): [boolean, (on: boolean) => void] {
  const [on, setOn] = useState(shortcutsEnabled);
  useEffect(() => {
    const sync = () => setOn(shortcutsEnabled());
    window.addEventListener(EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);
  return [on, setShortcutsEnabled];
}

/** Which shortcut (if any) this key press is. Uses the physical key, so it works with any keyboard layout. */
export function matchShortcut(e: Pick<KeyboardEvent, "altKey" | "shiftKey" | "ctrlKey" | "metaKey" | "code">): ShortcutAction | null {
  if (!e.altKey || !e.shiftKey || e.ctrlKey || e.metaKey) return null;
  return SHORTCUTS.find((s) => s.codes.includes(e.code))?.action ?? null;
}

export const openShortcutsHelp = () => window.dispatchEvent(new Event(OPEN_HELP_EVENT));
