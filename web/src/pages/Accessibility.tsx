import React from "react";
import { Accessibility as AccessibilityIcon, Keyboard } from "lucide-react";
import { useLanguage } from "@/lib/LanguageContext";
import { openShortcutsHelp } from "@/lib/shortcuts";
import { ACCESSIBILITY_REVIEWED, CONTACT_EMAIL } from "@/lib/site";
import ReadAloudButton from "@/components/ReadAloudButton";
import { readableText } from "@/lib/speech";

const FEATURES = ["keyboard", "text", "themes", "read", "screen", "motion", "colors", "lang", "install"];
const LIMITS = ["pdf", "voices", "qr"];

/** Accessibility statement: what the app supports, known limits, and how to report a problem. */
export default function Accessibility() {
  const { t, lang } = useLanguage();
  const reviewed = new Date(`${ACCESSIBILITY_REVIEWED}T12:00:00`).toLocaleDateString(lang, { year: "numeric", month: "long", day: "numeric" });
  return (
    <div className="mx-auto max-w-3xl px-4 py-8" id="accessibility-statement">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h1 className="flex items-center gap-2 text-2xl font-bold text-navy-900">
          <AccessibilityIcon className="h-6 w-6 text-teal-700" aria-hidden="true" />
          {t("acc.title")}
        </h1>
        <ReadAloudButton source="accessibility" getText={() => readableText(document.getElementById("accessibility-statement"))} />
      </div>
      <p className="mt-3 text-slate-700">{t("acc.intro")}</p>

      <section className="mt-6 rounded-xl border border-slate-200 bg-white p-5" aria-labelledby="acc-features">
        <h2 id="acc-features" className="font-semibold text-navy-900">{t("acc.features.title")}</h2>
        <ul className="mt-3 list-disc space-y-2 pl-5 text-slate-700">
          {FEATURES.map((k) => <li key={k}>{t(`acc.f.${k}`)}</li>)}
        </ul>
        <button type="button" onClick={openShortcutsHelp}
          className="mt-4 inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600">
          <Keyboard className="h-4 w-4" aria-hidden="true" />
          {t("a11y.shortcuts.show")}
        </button>
      </section>

      <section className="mt-4 rounded-xl border border-slate-200 bg-white p-5" aria-labelledby="acc-standard">
        <h2 id="acc-standard" className="font-semibold text-navy-900">{t("acc.standard.title")}</h2>
        <p className="mt-2 text-slate-700">{t("acc.standard.body")}</p>
      </section>

      <section className="mt-4 rounded-xl border border-slate-200 bg-white p-5" aria-labelledby="acc-limits">
        <h2 id="acc-limits" className="font-semibold text-navy-900">{t("acc.limits.title")}</h2>
        <ul className="mt-3 list-disc space-y-2 pl-5 text-slate-700">
          {LIMITS.map((k) => <li key={k}>{t(`acc.l.${k}`)}</li>)}
        </ul>
      </section>

      <section className="mt-4 rounded-xl border border-slate-200 bg-white p-5" aria-labelledby="acc-feedback">
        <h2 id="acc-feedback" className="font-semibold text-navy-900">{t("acc.feedback.title")}</h2>
        <p className="mt-2 text-slate-700">{t("acc.feedback.body")}</p>
        {CONTACT_EMAIL && (
          <p className="mt-2 text-slate-700">
            {t("acc.feedback.email")}{" "}
            <a className="font-semibold text-teal-700 underline underline-offset-2" href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
          </p>
        )}
      </section>

      <p className="mt-6 text-sm text-slate-600">{t("acc.reviewed", { date: reviewed })}</p>
    </div>
  );
}
