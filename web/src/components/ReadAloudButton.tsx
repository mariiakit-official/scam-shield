import React from "react";
import { Volume2, Square } from "lucide-react";
import { useLanguage } from "@/lib/LanguageContext";
import { canSpeak, speak, stopSpeaking, useSpeech } from "@/lib/speech";
import { toast } from "@/components/ui/use-toast";

/** Reads `getText()` aloud in the current UI language. Pause, speed and stop are in the controls bar that appears. */
export default function ReadAloudButton({ getText, source = "report", className = "" }: { getText: () => string; source?: string; className?: string }) {
  const { t, lang } = useLanguage();
  const speech = useSpeech();
  const active = speech.status !== "idle" && speech.source === source;

  const toggle = () => {
    if (active) return stopSpeaking();
    if (!canSpeak()) return toast({ title: t("a11y.noSpeech") });
    if (!speak(getText(), lang, { source })) toast({ title: t("a11y.nothingToRead") });
  };

  const Icon = active ? Square : Volume2;
  return (
    <button type="button" onClick={toggle} aria-pressed={active}
      className={`inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 ${className}`}>
      <Icon className="h-4 w-4" aria-hidden="true" />
      {active ? t("a11y.stopReading") : t("a11y.readAloud")}
    </button>
  );
}
