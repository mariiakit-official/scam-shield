import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Mail, MessageSquare, Link2, GraduationCap, Lock, MessageCircle, Accessibility as A11yIcon } from "lucide-react";
import { useLanguage } from "@/lib/LanguageContext";
import Art, { type ArtName } from "@/components/brand/Art";

import { OPEN_ASSISTANT_EVENT } from "@/components/AssistantChat";

const NODES = [
  { id: "email", icon: Mail, to: "/investigate#demo", pos: "left-[4%] top-[14%]", line: [20, 22] },
  { id: "sms", icon: MessageSquare, to: "/investigate#demo", pos: "right-[4%] top-[14%]", line: [80, 22] },
  { id: "link", icon: Link2, to: "/investigate#demo", pos: "left-[4%] bottom-[12%]", line: [20, 80] },
  { id: "learn", icon: GraduationCap, to: "/learn", pos: "right-[4%] bottom-[12%]", line: [80, 80] },
] as const;

/** Interactive Living Shield: four topics around the shield. Click, tap or keyboard reveals what each one means. */
function LivingShield() {
  const { t } = useLanguage();
  const [active, setActive] = useState<(typeof NODES)[number]["id"]>("email");
  const node = NODES.find((n) => n.id === active)!;
  return (
    <div className="relative mx-auto w-full max-w-md">
      <div className="relative aspect-square w-full" role="group" aria-label={t("home.shield.label")}>
        <svg className="absolute inset-0 h-full w-full" viewBox="0 0 100 100" aria-hidden="true">
          {NODES.map((n) => (
            <line key={n.id} x1="50" y1="50" x2={n.line[0]} y2={n.line[1]} stroke={n.id === active ? "#5EEAD4" : "#38BDF8"} strokeOpacity={n.id === active ? 0.9 : 0.35} strokeWidth="0.6" className="living-link" />
          ))}
          <circle cx="50" cy="50" r="34" fill="none" stroke="#C4B5FD" strokeOpacity=".18" strokeWidth=".4" />
        </svg>
        <div className="absolute left-1/2 top-1/2 w-[46%] -translate-x-1/2 -translate-y-1/2">
          <div className="living-shield-float"><Art name="shield" className="h-auto w-full drop-shadow-[0_20px_40px_rgba(13,148,136,0.35)]" /></div>
        </div>
        {NODES.map((n) => {
          const on = n.id === active;
          return (
            <button
              key={n.id}
              type="button"
              aria-pressed={on}
              onClick={() => setActive(n.id)}
              onMouseEnter={() => setActive(n.id)}
              onFocus={() => setActive(n.id)}
              className={`absolute ${n.pos} flex w-[30%] flex-col items-center gap-1.5 rounded-2xl border p-2.5 text-center text-xs font-semibold backdrop-blur transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-300 ${
                on ? "border-teal-300/70 bg-teal-400/15 text-white" : "border-white/15 bg-white/5 text-slate-200 hover:border-teal-300/50"
              }`}
            >
              <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${on ? "bg-teal-300 text-navy-900" : "bg-white/10 text-teal-200"}`}>
                <n.icon className="h-5 w-5" aria-hidden="true" />
              </span>
              {t(`home.node.${n.id}.title`)}
            </button>
          );
        })}
      </div>
      <div className="mt-2 rounded-2xl border border-white/15 bg-white/5 p-4 backdrop-blur" aria-live="polite">
        <p className="text-sm font-semibold text-white">{t(`home.node.${node.id}.title`)}</p>
        <p className="mt-1 text-sm text-slate-300">{t(`home.node.${node.id}.body`)}</p>
        <Link to={node.to} className="mt-2 inline-flex items-center gap-1 rounded text-sm font-semibold text-teal-300 hover:text-teal-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-300">
          {t("home.node.open")}: {t(`home.node.${node.id}.title`)} <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>
      <p className="mt-2 text-center text-xs text-slate-400">{t("home.shield.hint")}</p>
    </div>
  );
}

function Pillar({ art, k, to }: { art: ArtName; k: string; to: string }) {
  const { t } = useLanguage();
  return (
    <div className="pillar lift flex flex-col rounded-2xl border border-slate-200 bg-white p-6">
      <Art name={art} className="h-20 w-20" />
      <h3 className="mt-4 text-lg font-bold text-navy-900">{t(`pillar.${k}.title`)}</h3>
      <p className="mt-1 flex-1 text-sm text-slate-600">{t(`pillar.${k}.body`)}</p>
      <Link to={to} className="mt-4 inline-flex items-center gap-1.5 self-start rounded text-sm font-semibold text-teal-700 hover:text-teal-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600">
        {t(`pillar.${k}.action`)} <ArrowRight className="h-4 w-4" aria-hidden="true" />
      </Link>
    </div>
  );
}

function Feature({ art, title, body, children }: { art: ArtName; title: string; body: string; children: React.ReactNode }) {
  return (
    <div className="lift flex gap-4 rounded-2xl border border-slate-200 bg-white p-5">
      <Art name={art} className="h-16 w-16 shrink-0" />
      <div className="min-w-0">
        <h3 className="font-bold text-navy-900">{title}</h3>
        <p className="mt-1 text-sm text-slate-600">{body}</p>
        <div className="mt-3">{children}</div>
      </div>
    </div>
  );
}

const linkCls = "inline-flex items-center gap-1.5 rounded text-sm font-semibold text-teal-700 hover:text-teal-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600";

export default function Home() {
  const { t } = useLanguage();
  return (
    <div>
      <section className="brand-surface theme-keep relative overflow-hidden">
        <div className="brand-dots absolute inset-0 opacity-40" aria-hidden="true" />
        <div className="relative mx-auto grid max-w-6xl items-center gap-10 px-4 py-14 sm:py-20 lg:grid-cols-2">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-teal-200 ring-1 ring-white/20">
              {t("home.eyebrow")}
            </span>
            <h1 className="mt-5 text-4xl font-bold leading-tight tracking-tight text-white sm:text-5xl">
              <span className="brand-gradient-text">{t("brand.slogan")}</span>
            </h1>
            <p className="mt-5 max-w-xl text-base text-slate-300 sm:text-lg">{t("home.lead")}</p>
            <p className="mt-3 text-xs font-semibold uppercase tracking-[0.2em] text-violet-300">{t("brand.pillars")}</p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link to="/investigate" className="inline-flex items-center justify-center gap-2 rounded-lg bg-teal-400 px-6 py-3 text-sm font-semibold text-navy-900 shadow-lg shadow-teal-900/30 transition-colors hover:bg-teal-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-navy-900">
                {t("home.ctaInvestigate")} <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link to="/investigate#demo" className="inline-flex items-center justify-center gap-2 rounded-lg border border-white/30 px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-white/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-white">
                {t("home.ctaDemo")}
              </Link>
            </div>
            <p className="mt-5 flex items-start gap-2 text-sm text-slate-300">
              <Lock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /> {t("home.accountNote")}
            </p>
          </div>
          <LivingShield />
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-14" aria-labelledby="pillars-title">
        <h2 id="pillars-title" className="text-center text-2xl font-bold text-navy-900">{t("brand.pillars")}</h2>
        <p className="mt-2 text-center text-sm text-slate-600">{t("brand.everyone")}</p>
        <div className="mt-8 grid gap-5 md:grid-cols-3">
          <Pillar art="investigate" k="investigate" to="/investigate" />
          <Pillar art="protect" k="protect" to="/recovery" />
          <Pillar art="educate" k="educate" to="/learn" />
        </div>
      </section>

      <section className="mx-auto grid max-w-6xl gap-5 px-4 pb-6 md:grid-cols-2">
        <Feature art="assistant" title={t("assistant.title")} body={t("home.ask.body")}>
          <button type="button" onClick={() => window.dispatchEvent(new Event(OPEN_ASSISTANT_EVENT))} className={linkCls}>
            <MessageCircle className="h-4 w-4" aria-hidden="true" /> {t("home.ask.action")}
          </button>
        </Feature>
        <Feature art="challenge" title={t("academy.title")} body={t("home.academy.body")}>
          <Link to="/learn#challenge" className={linkCls}>{t("challenge.start")} <ArrowRight className="h-4 w-4" aria-hidden="true" /></Link>
        </Feature>
        <Feature art="personal" title={t("business.mode.personal")} body={t("home.personal.body")}>
          <Link to="/history" className={linkCls}>{t("nav.history")} <ArrowRight className="h-4 w-4" aria-hidden="true" /></Link>
        </Feature>
        <Feature art="business" title={t("business.mode.business")} body={t("home.business.body")}>
          <Link to="/business" className={linkCls}>{t("nav.business")} <ArrowRight className="h-4 w-4" aria-hidden="true" /></Link>
        </Feature>
      </section>

      <section className="mx-auto grid max-w-6xl gap-5 px-4 pb-16 pt-1 md:grid-cols-2">
        <div className="rounded-2xl border border-violet-200 bg-violet-50 p-6">
          <h2 className="flex items-center gap-2 text-lg font-bold text-navy-900"><A11yIcon className="h-5 w-5 text-violet-700" aria-hidden="true" /> {t("home.a11y.title")}</h2>
          <p className="mt-2 text-sm text-slate-700">{t("home.a11y.body")}</p>
          <Link to="/accessibility" className={`mt-3 ${linkCls}`}>{t("home.a11y.action")} <ArrowRight className="h-4 w-4" aria-hidden="true" /></Link>
        </div>
        <div className="rounded-2xl border border-teal-200 bg-teal-50 p-6">
          <h2 className="flex items-center gap-2 text-lg font-bold text-navy-900"><Lock className="h-5 w-5 text-teal-700" aria-hidden="true" /> {t("home.privacy.title")}</h2>
          <p className="mt-2 text-sm text-slate-700">{t("home.privacy.body")}</p>
          <Link to="/about" className={`mt-3 ${linkCls}`}>{t("nav.about")} <ArrowRight className="h-4 w-4" aria-hidden="true" /></Link>
        </div>
      </section>
    </div>
  );
}
