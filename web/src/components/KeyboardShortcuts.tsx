import React, { useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { Keyboard, X } from "lucide-react";
import { useLanguage } from "@/lib/LanguageContext";
import { getPrefs, resolveTheme, setTheme, setTextSize, TEXT_SIZE } from "@/lib/display";
import { getSpeechState, togglePause } from "@/lib/speech";
import { matchShortcut, OPEN_HELP_EVENT, SHORTCUTS, shortcutsEnabled, type ShortcutAction } from "@/lib/shortcuts";
import { readPageAloud } from "@/components/ReadPageButton";
import { toast } from "@/components/ui/use-toast";

const BEFORE_CONTRAST = "scamshield.themeBeforeContrast";

/** Moves keyboard focus to the main heading of the page (or the main area). */
export function focusMain() {
  const main = document.getElementById("main") || document.querySelector("main");
  const target = (main?.querySelector("h1") as HTMLElement | null) || (main as HTMLElement | null);
  if (!target) return;
  if (!target.hasAttribute("tabindex")) target.setAttribute("tabindex", "-1");
  target.focus();
}

/** Listens for the Alt+Shift shortcuts everywhere in the app and shows the shortcuts help window. */
export default function KeyboardShortcuts() {
  const { t, lang } = useLanguage();
  const navigate = useNavigate();
  const dialog = useRef<HTMLDialogElement>(null);
  const returnFocus = useRef<HTMLElement | null>(null);

  const openHelp = () => {
    const d = dialog.current;
    if (!d || d.open) return;
    returnFocus.current = document.activeElement as HTMLElement | null;
    d.showModal();
  };

  useEffect(() => {
    const run = (action: ShortcutAction) => {
      const prefs = getPrefs();
      switch (action) {
        case "read":
          return readPageAloud(t, lang);
        case "pause":
          return getSpeechState().status !== "idle" && togglePause();
        case "bigger":
        case "smaller":
        case "reset": {
          const next = action === "reset" ? TEXT_SIZE.default : prefs.textSize + (action === "bigger" ? TEXT_SIZE.step : -TEXT_SIZE.step);
          setTextSize(next);
          return toast({ title: t("a11y.textSizeNow", { size: getPrefs().textSize }) });
        }
        case "contrast": {
          const on = resolveTheme(prefs.theme) === "contrast";
          if (on) {
            let back = "light";
            try {
              back = localStorage.getItem(BEFORE_CONTRAST) || "light";
            } catch {
              /* ignore */
            }
            setTheme(back === "contrast" || (back === "system" && resolveTheme("system") === "contrast") ? "light" : back);
          } else {
            try {
              localStorage.setItem(BEFORE_CONTRAST, prefs.theme);
            } catch {
              /* ignore */
            }
            setTheme("contrast");
          }
          return toast({ title: on ? t("a11y.contrastOff") : t("a11y.contrastOn") });
        }
        case "check":
          return navigate("/investigate");
        case "home":
          return navigate("/");
        case "main":
          return focusMain();
        case "help":
          return openHelp();
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || !shortcutsEnabled()) return;
      const action = matchShortcut(e);
      if (!action) return;
      e.preventDefault();
      run(action);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener(OPEN_HELP_EVENT, openHelp);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener(OPEN_HELP_EVENT, openHelp);
    };
  }, [t, lang, navigate]);

  return (
    <dialog
      ref={dialog}
      aria-labelledby="shortcuts-title"
      onClose={() => returnFocus.current?.focus?.()}
      onClick={(e) => e.target === dialog.current && dialog.current?.close()}
      className="shortcuts-dialog w-[min(32rem,calc(100vw-1.5rem))] max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-xl border border-slate-300 bg-white p-0 text-slate-800 shadow-xl"
    >
      <div className="p-5">
        <div className="flex items-start justify-between gap-3">
          <h2 id="shortcuts-title" className="flex items-center gap-2 text-lg font-semibold text-navy-900">
            <Keyboard className="h-5 w-5 text-teal-700" aria-hidden="true" />
            {t("a11y.shortcuts.title")}
          </h2>
          <button type="button" autoFocus onClick={() => dialog.current?.close()} aria-label={t("a11y.shortcuts.close")} className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600">
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
        {!shortcutsEnabled() && <p className="mt-3 rounded-md border border-amber-300 bg-amber-50 p-2 text-sm text-amber-950">{t("a11y.shortcuts.off")}</p>}
        <p className="mt-2 text-sm text-slate-700">{t("a11y.shortcuts.intro")}</p>
        <table className="mt-3 w-full text-left text-sm">
          <caption className="sr-only">{t("a11y.shortcuts.title")}</caption>
          <thead className="sr-only">
            <tr>
              <th scope="col">{t("a11y.shortcuts.keys")}</th>
              <th scope="col">{t("a11y.shortcuts.action")}</th>
            </tr>
          </thead>
          <tbody>
            {SHORTCUTS.map((s) => (
              <tr key={s.action} className="border-t border-slate-200">
                <td className="whitespace-nowrap py-2 pr-3">
                  <kbd className="kbd">Alt</kbd> + <kbd className="kbd">Shift</kbd> + <kbd className="kbd">{s.keys}</kbd>
                </td>
                <td className="py-2">{t(`a11y.sc.${s.action}`)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <h3 className="mt-5 text-sm font-semibold text-navy-900">{t("a11y.shortcuts.basicTitle")}</h3>
        <ul className="mt-2 space-y-1.5 text-sm text-slate-700">
          <li><kbd className="kbd">Tab</kbd> / <kbd className="kbd">Shift</kbd> + <kbd className="kbd">Tab</kbd> — {t("a11y.basic.tab")}</li>
          <li><kbd className="kbd">Enter</kbd> / <kbd className="kbd">Space</kbd> — {t("a11y.basic.enter")}</li>
          <li><kbd className="kbd">Esc</kbd> — {t("a11y.basic.esc")}</li>
          <li><kbd className="kbd">Ctrl</kbd> + <kbd className="kbd">+</kbd> / <kbd className="kbd">−</kbd> — {t("a11y.basic.zoom")}</li>
        </ul>
      </div>
    </dialog>
  );
}
