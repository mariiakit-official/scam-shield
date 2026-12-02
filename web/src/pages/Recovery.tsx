import { useState } from "react";
import { Link2, KeyRound, Hash, Banknote, FileDown, UserRound, Building2, HelpCircle, CheckCircle2, Circle, MessageCircle, Zap, ShieldCheck, Flag, Eye } from "lucide-react";
import { useLanguage } from "@/lib/LanguageContext";
import Art from "@/components/brand/Art";
import { OPEN_ASSISTANT_EVENT } from "@/components/AssistantChat";
import { recoveryPlan, RECOVERY_OPTIONS, type RecoveryOption } from "@/lib/recovery";

const ICONS: Record<RecoveryOption, typeof Link2> = { link: Link2, credentials: KeyRound, otp: Hash, money: Banknote, download: FileDown, personal: UserRound, business: Building2, unsure: HelpCircle };
const SECTION_ICONS = { immediate: Zap, protect: ShieldCheck, report: Flag, monitor: Eye } as const;

const optionLabel = (k: RecoveryOption) => (["personal", "business", "unsure"].includes(k) ? `academy.${k}` : `recovery.option.${k}`);

export default function Recovery() {
  const { t } = useLanguage();
  const [selected, setSelected] = useState<RecoveryOption[]>([]);
  const [done, setDone] = useState<string[]>([]);
  const toggle = <T,>(xs: T[], x: T) => (xs.includes(x) ? xs.filter((v) => v !== x) : [...xs, x]);
  const plan = recoveryPlan(selected);
  const all = plan.flatMap((s) => s.items);
  const doneCount = all.filter((i) => done.includes(i)).length;

  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      <section className="brand-surface theme-keep relative overflow-hidden rounded-3xl px-6 py-8 sm:px-10">
        <div className="relative flex flex-col items-start gap-5 sm:flex-row sm:items-center">
          <Art name="protect" className="h-20 w-20 shrink-0 sm:h-24 sm:w-24" />
          <div>
            <h1 className="text-2xl font-bold text-white sm:text-3xl">{t("recovery.headline")}</h1>
            <p className="mt-2 max-w-2xl text-slate-300">{t("recovery.calm")}</p>
          </div>
        </div>
      </section>

      <fieldset className="mt-6">
        <legend className="text-lg font-bold text-navy-900">{t("recovery.choose")}</legend>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {RECOVERY_OPTIONS.map((k) => {
            const Icon = ICONS[k];
            const on = selected.includes(k);
            return (
              <button
                key={k}
                type="button"
                aria-pressed={on}
                onClick={() => setSelected((s) => toggle(s, k))}
                className={`lift flex min-h-[5.5rem] flex-col items-start gap-2 rounded-2xl border p-4 text-left text-sm font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 ${
                  on ? "border-teal-600 bg-teal-50 text-navy-900" : "border-slate-200 bg-white text-slate-800"
                }`}
              >
                <span className="flex w-full items-center justify-between">
                  <Icon className={`h-5 w-5 ${on ? "text-teal-700" : "text-slate-500"}`} aria-hidden="true" />
                  {on ? <CheckCircle2 className="h-5 w-5 text-teal-700" aria-hidden="true" /> : <Circle className="h-5 w-5 text-slate-300" aria-hidden="true" />}
                </span>
                {t(optionLabel(k))}
              </button>
            );
          })}
        </div>
      </fieldset>

      {plan.length === 0 ? (
        <p className="mt-6 rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-slate-600">{t("recovery.empty")}</p>
      ) : (
        <section className="mt-6" aria-labelledby="checklist-title">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="checklist-title" className="text-lg font-bold text-navy-900">{t("academy.checklist")}</h2>
            <p role="status" className="text-sm font-medium text-slate-700">{t("recovery.progress", { done: doneCount, n: all.length })}</p>
          </div>
          <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100" aria-hidden="true">
            <div className="h-full rounded-full bg-teal-600 transition-all" style={{ width: `${all.length ? (doneCount / all.length) * 100 : 0}%` }} />
          </div>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            {plan.map((section) => {
              const Icon = SECTION_ICONS[section.id];
              return (
                <div key={section.id} className={`reveal rounded-2xl border p-5 ${section.id === "immediate" ? "border-amber-300 bg-amber-50 md:col-span-2" : "border-slate-200 bg-white"}`}>
                  <h3 className="flex items-center gap-2 font-bold text-navy-900"><Icon className="h-5 w-5 text-teal-700" aria-hidden="true" /> {t(`recovery.section.${section.id}`)}</h3>
                  <ul className="mt-3 space-y-2">
                    {section.items.map((key) => (
                      <li key={key}>
                        <label className="flex cursor-pointer items-start gap-3 rounded-lg p-2 hover:bg-white/60">
                          <input type="checkbox" className="mt-1 h-4 w-4 shrink-0" checked={done.includes(key)} onChange={() => setDone((d) => toggle(d, key))} />
                          <span className={`text-sm ${done.includes(key) ? "text-slate-500 line-through" : "text-slate-800"}`}>{t(key)}</span>
                        </label>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
          {selected.includes("money") && <p className="mt-3 text-sm text-slate-700">{t("recovery.noGuarantee")}</p>}
        </section>
      )}

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-violet-200 bg-violet-50 p-4">
        <p className="text-sm text-slate-700">{t("academy.local")}</p>
        <button type="button" onClick={() => window.dispatchEvent(new Event(OPEN_ASSISTANT_EVENT))} className="inline-flex items-center gap-1.5 rounded-md bg-violet-700 px-4 py-2 text-sm font-semibold text-white hover:bg-violet-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:ring-offset-2">
          <MessageCircle className="h-4 w-4" aria-hidden="true" /> {t("recovery.askChat")}
        </button>
      </div>
    </div>
  );
}
