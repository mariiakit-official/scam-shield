import React from "react";
import { Volume2, Square } from "lucide-react";
import { useLanguage } from "@/lib/LanguageContext";
import { canSpeak, getSpeechState, pageTextToRead, speak, stopSpeaking, useSpeech } from "@/lib/speech";
import { toast } from "@/components/ui/use-toast";

/** Starts reading the selected text, or the whole page. Same action as Alt+Shift+R. */
export function readPageAloud(t: (k: string) => string, lang: string) {
  if (getSpeechState().status !== "idle") return stopSpeaking();
  if (!canSpeak()) return toast({ title: t("a11y.noSpeech") });
  if (!speak(pageTextToRead(), lang, { source: "page" })) toast({ title: t("a11y.nothingToRead") });
}

/** Header button: read this page (or the selected text) aloud. */
export function ReadPageButton({ className = "" }) {
  const { t, lang } = useLanguage();
  const speech = useSpeech();
  const active = speech.status !== "idle";
  const Icon = active ? Square : Volume2;
  const label = active ? t("a11y.stopReading") : t("a11y.readPage");
  return (
    <button
      type="button"
      onClick={() => readPageAloud(t, lang)}
      aria-label={label}
      aria-pressed={active}
      title={`${label} (Alt+Shift+R)`}
      // Keep the selection: clicking a button would otherwise clear selected text before we read it.
      onMouseDown={(e) => e.preventDefault()}
      className={`h-9 w-9 items-center justify-center rounded-md border border-slate-200 text-slate-700 hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 ${active ? "bg-teal-50 text-teal-800" : ""} ${className}`}
    >
      <Icon className="h-4 w-4" aria-hidden="true" />
    </button>
  );
}
