import React from "react";
import { Keyboard, Volume2 } from "lucide-react";
import { useLanguage } from "@/lib/LanguageContext";
import { canSpeak, RATE, setSpeechRate, speak, useSpeech } from "@/lib/speech";
import { openShortcutsHelp, useShortcutsEnabled } from "@/lib/shortcuts";

const focusRing = "focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600";

/** Settings page section: read-aloud speed and keyboard shortcuts on/off. */
export default function AccessibilitySettings() {
  const { t, lang } = useLanguage();
  const speech = useSpeech();
  const [shortcutsOn, setShortcutsOn] = useShortcutsEnabled();
  return (
    <section className="mt-4 rounded-xl border border-slate-200 bg-white p-5" aria-labelledby="a11y-settings-title">
      <div className="flex items-start gap-3">
        <Volume2 className="mt-0.5 h-5 w-5 text-teal-600" aria-hidden="true" />
        <div className="flex-1">
          <h2 id="a11y-settings-title" className="font-semibold text-navy-900">{t("a11y.settings.title")}</h2>
          <p className="mt-0.5 text-sm text-slate-700">{t("a11y.settings.desc")}</p>

          <div className="mt-4">
            <label htmlFor="speech-rate" className="text-sm font-medium text-slate-800">{t("a11y.settings.speed")}</label>
            <div className="mt-2 flex flex-wrap items-center gap-3">
              <span className="text-xs text-slate-600" aria-hidden="true">{t("a11y.settings.speedSlow")}</span>
              <input
                id="speech-rate"
                type="range"
                min={RATE.min}
                max={RATE.max}
                step={RATE.step}
                value={speech.rate}
                onChange={(e) => setSpeechRate(Number(e.target.value))}
                aria-valuetext={`${speech.rate.toFixed(1)}×`}
                className="w-full max-w-[12rem] accent-teal-700"
              />
              <span className="text-xs text-slate-600" aria-hidden="true">{t("a11y.settings.speedFast")}</span>
              <output htmlFor="speech-rate" className="min-w-[3rem] text-sm font-semibold text-slate-900">{speech.rate.toFixed(1)}×</output>
              {canSpeak() && (
                <button type="button" onClick={() => speak(t("a11y.settings.sample"), lang, { source: "settings" })}
                  className={`rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-800 hover:bg-slate-50 ${focusRing}`}>
                  {t("a11y.settings.try")}
                </button>
              )}
            </div>
            {!canSpeak() && <p className="mt-2 text-sm text-amber-900">{t("a11y.noSpeech")}</p>}
          </div>

          <div className="mt-5 border-t border-slate-200 pt-4">
            <label className="flex items-start gap-2">
              <input type="checkbox" checked={shortcutsOn} onChange={(e) => setShortcutsOn(e.target.checked)} className="mt-1 h-4 w-4 accent-teal-700" />
              <span>
                <span className="text-sm font-medium text-slate-800">{t("a11y.settings.shortcuts")}</span>
                <span className="block text-sm text-slate-700">{t("a11y.settings.shortcutsHint")}</span>
              </span>
            </label>
            <button type="button" onClick={openShortcutsHelp}
              className={`mt-3 inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-800 hover:bg-slate-50 ${focusRing}`}>
              <Keyboard className="h-4 w-4" aria-hidden="true" />
              {t("a11y.shortcuts.show")}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
