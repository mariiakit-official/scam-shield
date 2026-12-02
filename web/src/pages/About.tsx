import React from "react";
import { useLanguage } from "@/lib/LanguageContext";
import { Info, GitBranch, Lock, AlertTriangle, ShieldCheck } from "lucide-react";

export default function About() {
  const { t } = useLanguage();
  const sections = [
    { icon: Info, title: t("about.what"), body: t("about.what.body") },
    { icon: ShieldCheck, title: t("about.method"), body: t("about.method.body") },
    { icon: Lock, title: t("about.privacy"), body: t("about.privacy.body") },
    { icon: AlertTriangle, title: t("about.limits"), body: t("about.limits.body") },
    { icon: GitBranch, title: t("about.portability"), body: t("about.portability.body") },
  ];

  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <h1 className="text-2xl font-bold text-navy-900">{t("about.title")}</h1>
      <div className="mt-8 space-y-4">
        {sections.map((s, i) => (
          <section key={i} className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex items-start gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-teal-50">
                <s.icon className="h-5 w-5 text-teal-600" aria-hidden="true" />
              </span>
              <div>
                <h2 className="font-semibold text-navy-900">{s.title}</h2>
                <p className="mt-1 text-sm text-slate-600">{s.body}</p>
              </div>
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}