import React, { useEffect } from "react";
import { Pause, Play, Square, Minus, Plus } from "lucide-react";
import { useLanguage } from "@/lib/LanguageContext";
import { RATE, setSpeechRate, stopSpeaking, togglePause, useSpeech } from "@/lib/speech";

const btn =
  "inline-flex h-10 min-w-10 items-center justify-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 text-sm font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-40 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600";

/** Floating controls while something is being read aloud: shows the sentence being read, pause/resume, speed, stop. */
export default function ReaderBar() {
  const { t } = useLanguage();
  const s = useSpeech();
  const visible = s.status !== "idle";

  // Leave room at the bottom of the page so the bar never covers the last lines.
  useEffect(() => {
    document.body.classList.toggle("reader-open", visible);
    return () => document.body.classList.remove("reader-open");
  }, [visible]);

  if (!visible) return null;
  const paused = s.status === "paused";
  return (
    <div
      role="region"
      aria-label={t("a11y.reader.region")}
      className="no-print fixed inset-x-2 bottom-2 z-50 mx-auto max-w-3xl rounded-xl border border-slate-300 bg-white p-3 text-slate-800 shadow-lg sm:inset-x-4 sm:bottom-4"
      data-no-read
    >
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={btn} onClick={togglePause} aria-keyshortcuts="Alt+Shift+P">
          {paused ? <Play className="h-4 w-4" aria-hidden="true" /> : <Pause className="h-4 w-4" aria-hidden="true" />}
          {paused ? t("a11y.reader.resume") : t("a11y.reader.pause")}
        </button>
        <button type="button" className={btn} onClick={stopSpeaking} aria-keyshortcuts="Alt+Shift+R">
          <Square className="h-4 w-4" aria-hidden="true" />
          {t("a11y.stopReading")}
        </button>
        <div className="flex items-center gap-1" role="group" aria-label={t("a11y.reader.speed")}>
          <button type="button" className={btn} onClick={() => setSpeechRate(s.rate - RATE.step)} disabled={s.rate <= RATE.min + 0.001} aria-label={t("a11y.reader.slower")} title={t("a11y.reader.slower")}>
            <Minus className="h-4 w-4" aria-hidden="true" />
          </button>
          <output className="w-12 text-center text-sm font-semibold" aria-live="polite" aria-label={t("a11y.reader.speed")}>
            {s.rate.toFixed(1)}×
          </output>
          <button type="button" className={btn} onClick={() => setSpeechRate(s.rate + RATE.step)} disabled={s.rate >= RATE.max - 0.001} aria-label={t("a11y.reader.faster")} title={t("a11y.reader.faster")}>
            <Plus className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
        <span className="ml-auto text-xs font-medium text-slate-600">{t("a11y.reader.progress", { n: s.index, total: s.total })}</span>
      </div>
      {s.sentence && (
        // Visual follow-along only; screen reader users already hear the speech.
        <p className="mt-2 max-h-24 overflow-y-auto rounded-md bg-teal-50 px-3 py-2 text-base leading-relaxed text-slate-900" aria-hidden="true">
          {s.sentence}
        </p>
      )}
    </div>
  );
}
