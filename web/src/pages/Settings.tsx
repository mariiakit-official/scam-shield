import { Link } from "react-router-dom";
import React, { useState } from "react";
import { useLanguage } from "@/lib/LanguageContext";
import { Languages, Sparkles, Database, Info, LifeBuoy, MousePointerClick, KeyRound, Hash, Banknote, FileDown } from "lucide-react";
import AccountSettings from "@/components/AccountSettings";
import { DisplaySettingsSection } from "@/components/DisplayControls";
import AccessibilitySettings from "@/components/AccessibilitySettings";

export default function Settings() {
  const { t, lang, changeLang, languages } = useLanguage();
  const [reducedMotion, setReducedMotion] = useState(() => {
    try {
      return localStorage.getItem("scamshield.reducedMotion") === "1";
    } catch {
      return false;
    }
  });

  const toggleMotion = (v) => {
    setReducedMotion(v);
    try {
      localStorage.setItem("scamshield.reducedMotion", v ? "1" : "0");
    } catch { /* storage unavailable */ }
    document.documentElement.classList.toggle("reduce-motion", v);
  };


  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <h1 className="text-2xl font-bold text-navy-900">{t("settings.title")}</h1>

      <nav aria-label={t("settings.onThisPage")} className="mt-4 rounded-2xl border border-slate-200 bg-white p-3">
        <p className="px-1 text-xs font-semibold uppercase tracking-wider text-slate-600">{t("settings.onThisPage")}</p>
        <ul className="mt-1 flex flex-wrap gap-2 text-sm">
          {[["account", t("settings.nav.account")], ["language", t("settings.language")], ["display", t("settings.nav.display")], ["privacy", t("settings.nav.privacy")], ["about", t("settings.about")]].map(([id, label]) => (
            <li key={id}><a href={`#${id}`} className="inline-block rounded-full border border-slate-300 px-3 py-1 font-medium text-slate-800 hover:border-teal-600 hover:text-teal-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600">{label}</a></li>
          ))}
        </ul>
      </nav>

      <div id="account" className="scroll-mt-24"><AccountSettings /></div>

      <section id="language" className="mt-8 scroll-mt-24 rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex items-start gap-3">
          <Languages className="h-5 w-5 mt-0.5 text-teal-600" aria-hidden="true" />
          <div className="flex-1">
            <h2 className="font-semibold text-navy-900">{t("settings.language")}</h2>
            <p className="mt-0.5 text-sm text-slate-700">{t("settings.language.desc")}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {languages.map((l) => (
                <button
                  key={l.code}
                  type="button"
                  onClick={() => changeLang(l.code)}
                  aria-pressed={l.code === lang}
                  className={
                    l.code === lang
                      ? "rounded-md bg-navy-900 px-3 py-1.5 text-sm font-medium text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
                      : "rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
                  }
                >
                  {l.native}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      <div id="display" className="scroll-mt-24"><DisplaySettingsSection /></div>
      <AccessibilitySettings />

      <section className="mt-4 rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex items-start gap-3">
          <Sparkles className="h-5 w-5 mt-0.5 text-teal-600" aria-hidden="true" />
          <div className="flex-1">
            <h2 className="font-semibold text-navy-900">{t("settings.reducedMotion")}</h2>
            <p className="mt-0.5 text-sm text-slate-700">{t("settings.reducedMotion.desc")}</p>
            <label className="mt-3 inline-flex items-center gap-2">
              <input
                type="checkbox"
                checked={reducedMotion}
                onChange={(e) => toggleMotion(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
              />
              <span className="text-sm text-slate-700">{t("settings.reducedMotion")}</span>
            </label>
          </div>
        </div>
      </section>

      <section id="privacy" className="scroll-mt-24 mt-4 rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex items-start gap-3">
          <Database className="h-5 w-5 mt-0.5 text-teal-600" aria-hidden="true" />
          <div>
            <h2 className="font-semibold text-navy-900">{t("settings.retention")}</h2>
            <p className="mt-0.5 text-sm text-slate-700">{t("settings.retention.desc")}</p>
            <p className="mt-2 inline-block rounded-md bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">
              {t("settings.retention.value")}
            </p>
          </div>
        </div>
      </section>

      <section className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-5">
        <div className="flex items-start gap-3">
          <LifeBuoy className="h-5 w-5 mt-0.5 text-amber-600" aria-hidden="true" />
          <div className="flex-1">
            <h2 className="font-semibold text-navy-900">{t("recovery.title")}</h2>
            <p className="mt-0.5 text-sm text-slate-700">{t("recovery.subtitle")}</p>
            <Link to="/recovery" className="mt-3 inline-flex items-center gap-1.5 rounded-md bg-amber-700 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:ring-offset-2">{t("settings.recoveryLink")}</Link>
          </div>
        </div>
      </section>

      <section id="about" className="scroll-mt-24 mt-4 rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex items-start gap-3">
          <Info className="h-5 w-5 mt-0.5 text-slate-600" aria-hidden="true" />
          <div>
            <h2 className="font-semibold text-navy-900">{t("settings.about")}</h2>
            <p className="mt-0.5 text-sm text-slate-700">{t("settings.about.body")}</p>
          </div>
        </div>
      </section>
    </div>
  );
}