import { useState } from "react";
import { Link } from "react-router-dom";
import { ShieldCheck, LifeBuoy, ArrowRight, Play, CheckCircle2 } from "lucide-react";
import AcademyPractice from "./AcademyPractice";
import { modules, mixed } from "@/lib/academy";
import { useLanguage } from "@/lib/LanguageContext";
import Art, { type ArtName } from "@/components/brand/Art";

export default function Learn() {
  const { t } = useLanguage();
  const methods: { key: string; art: ArtName }[] = [
    { key: "urgency", art: "urgency" },
    { key: "impersonation", art: "impersonation" },
    { key: "credentials", art: "credentials" },
    { key: "payment", art: "payment" },
    { key: "authority", art: "authority" },
  ];
  // Which module is being practised (null = show the module list), and best scores this visit.
  const [active, setActive] = useState<string | null>(null);
  const [best, setBest] = useState<Record<string, number>>({});
  const scenariosFor = (id: string) => (id === "mixed" ? mixed : modules.find((m) => m.id === id)?.scenarios ?? []);
  const titleFor = (id: string) => (id === "mixed" ? t("challenge.title") : t(`learn.method.${id}`));
  const back = () => {
    const id = active;
    setActive(null);
    setTimeout(() => document.getElementById(`practice-${id}`)?.focus(), 0);
  };
  const start = (id: string) => { setActive(id); window.scrollTo({ top: 0 }); };

  const bestBadge = (id: string) => best[id] !== undefined && (
    <span className="inline-flex items-center gap-1 text-xs font-medium text-teal-700">
      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" /> {t("academy.modules.best", { score: best[id], n: scenariosFor(id).length })}
    </span>
  );

  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      <section className="brand-surface theme-keep relative overflow-hidden rounded-3xl px-6 py-8 sm:px-10">
        <div className="brand-dots absolute inset-0 opacity-30" aria-hidden="true" />
        <div className="relative flex flex-col items-start gap-6 sm:flex-row sm:items-center">
          <Art name="educate" className="h-24 w-24 shrink-0 sm:h-28 sm:w-28" />
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-violet-300">{t("academy.title")}</p>
            <h1 className="mt-1 text-3xl font-bold text-white sm:text-4xl">{t("academy.hero.title")}</h1>
            <p className="mt-2 max-w-xl text-slate-300">{t("academy.hero.body")}</p>
          </div>
        </div>
      </section>

      {active ? (
        <AcademyPractice
          key={active}
          moduleId={active}
          title={titleFor(active)}
          scenarios={scenariosFor(active)}
          onBack={back}
          onStart={start}
          onFinish={(score) => setBest((b) => ({ ...b, [active]: Math.max(score, b[active] ?? 0) }))}
        />
      ) : (
        <>
          <section id="challenge" className="lift mt-6 scroll-mt-24 overflow-hidden rounded-3xl border border-violet-300 bg-gradient-to-br from-violet-50 via-white to-cyan-50 p-6 sm:p-8">
            <div className="flex flex-col gap-6 sm:flex-row sm:items-center">
              <Art name="challenge" className="h-24 w-24 shrink-0" />
              <div className="flex-1">
                <h2 className="text-2xl font-bold text-navy-900">{t("challenge.title")}</h2>
                <p className="mt-1 text-slate-700">{t("challenge.body")}</p>
                <div className="mt-4 flex flex-wrap items-center gap-3">
                  <button id="practice-mixed" type="button" onClick={() => start("mixed")} className="inline-flex items-center gap-2 rounded-lg bg-violet-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-violet-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:ring-offset-2">
                    <Play className="h-4 w-4" aria-hidden="true" /> {t("challenge.start")}
                  </button>
                  <span className="text-xs text-slate-600">{t("academy.modules.count", { n: mixed.length })}</span>
                  {bestBadge("mixed")}
                </div>
              </div>
            </div>
          </section>

          <h2 className="mt-10 text-xl font-bold text-navy-900">{t("academy.modules.title")}</h2>
          <p className="mt-1 text-sm text-slate-600">{t("academy.modules.intro")}</p>
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {methods.map((m) => (
              <div id={m.key} key={m.key} className="lift flex scroll-mt-24 flex-col rounded-2xl border border-slate-200 bg-white p-5">
                <Art name={m.art} className="h-16 w-16" />
                <h3 className="mt-3 font-semibold text-navy-900">{t(`learn.method.${m.key}`)}</h3>
                <p className="mt-1 flex-1 text-sm text-slate-600">{t(`learn.method.${m.key}.desc`)}</p>
                <div className="mt-4 flex flex-wrap items-center gap-3">
                  <button
                    id={`practice-${m.key}`}
                    type="button"
                    onClick={() => start(m.key)}
                    aria-label={`${t("academy.modules.practice")}: ${t(`learn.method.${m.key}`)}`}
                    className="inline-flex items-center gap-1.5 rounded-md bg-navy-900 px-3.5 py-2 text-sm font-semibold text-white hover:bg-navy-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
                  >
                    <Play className="h-4 w-4" aria-hidden="true" /> {t("academy.modules.practice")}
                  </button>
                  <span className="text-xs text-slate-600">{t("academy.modules.count", { n: scenariosFor(m.key).length })}</span>
                  {bestBadge(m.key)}
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      <div className="mt-8 grid gap-4 md:grid-cols-2">
        <div className="rounded-2xl border border-teal-100 bg-teal-50 p-5">
          <div className="flex items-start gap-3">
            <ShieldCheck className="h-6 w-6 shrink-0 text-teal-600" aria-hidden="true" />
            <div>
              <h2 className="font-semibold text-navy-900">{t("learn.verify.title")}</h2>
              <p className="mt-1 text-sm text-slate-700">{t("learn.verify.body")}</p>
            </div>
          </div>
        </div>
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5">
          <div className="flex items-start gap-3">
            <LifeBuoy className="h-6 w-6 shrink-0 text-amber-600" aria-hidden="true" />
            <div>
              <h2 className="font-semibold text-navy-900">{t("learn.recovery.title")}</h2>
              <p className="mt-1 text-sm text-slate-700">{t("recovery.subtitle")}</p>
              <Link to="/recovery" className="mt-3 inline-flex items-center gap-1.5 rounded text-sm font-semibold text-amber-700 hover:text-amber-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500">
                {t("academy.recoveryNav")} <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
