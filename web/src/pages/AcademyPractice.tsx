import { useEffect, useRef, useState } from "react";
import { ArrowLeft, CheckCircle2, XCircle, Mail, MessageSquare, Phone, MessagesSquare, FileText, Play } from "lucide-react";
import Art from "@/components/brand/Art";
import { useLanguage } from "@/lib/LanguageContext";
import { scoreAnswers, moduleOf, nextModuleAfter, type Scenario, type Channel } from "@/lib/academy";

const CHANNEL_ICON: Record<Channel, typeof Mail> = { sms: MessageSquare, email: Mail, call: Phone, chat: MessagesSquare, letter: FileText };

const OPTIONS = ["low", "high", "unknown"] as const;

/** Wraps each warning-sign phrase in <mark>. Plain text in, React nodes out (no HTML is ever parsed). */
export function highlightSigns(text: string, phrases: string[]) {
  const parts: (string | JSX.Element)[] = [];
  let rest = text, k = 0;
  while (rest) {
    let best = -1, hit = "";
    for (const p of phrases) { const i = p ? rest.indexOf(p) : -1; if (i >= 0 && (best < 0 || i < best)) { best = i; hit = p; } }
    if (best < 0) { parts.push(rest); break; }
    if (best > 0) parts.push(rest.slice(0, best));
    parts.push(<mark key={k++} className="sign">{hit}</mark>);
    rest = rest.slice(best + hit.length);
  }
  return parts;
}

interface Props {
  moduleId: string;
  onStart: (id: string) => void;
  title: string;
  scenarios: Scenario[];
  onBack: () => void;
  onFinish: (score: number) => void;
}

/** One practice round: shows the module's fictional messages one at a time, then the score. */
export default function AcademyPractice({ moduleId, onStart, title, scenarios, onBack, onFinish }: Props) {
  const { t } = useLanguage();
  const [index, setIndex] = useState(0);
  const [choice, setChoice] = useState<number | null>(null);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [finished, setFinished] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const feedback = useRef<HTMLDivElement>(null);

  useEffect(() => { heading.current?.focus(); }, []);

  const scenario = scenarios[index];
  const submitted = scenario ? Object.hasOwn(answers, scenario.id) : false;
  const score = scoreAnswers(answers, scenarios);

  const check = () => {
    if (choice === null) return;
    setAnswers((a) => ({ ...a, [scenario.id]: choice }));
    setTimeout(() => feedback.current?.focus(), 0);
  };
  const next = () => {
    setChoice(null);
    if (index === scenarios.length - 1) {
      setFinished(true);
      onFinish(score);
      setTimeout(() => heading.current?.focus(), 0);
    } else {
      setIndex((i) => i + 1);
      setTimeout(() => heading.current?.focus(), 0);
    }
  };
  const restart = () => {
    setIndex(0); setChoice(null); setAnswers({}); setFinished(false);
    setTimeout(() => heading.current?.focus(), 0);
  };

  const topic = (id: string) => t(`learn.method.${moduleOf(id)}`);

  return (
    <section className="mt-6 rounded-xl border border-slate-200 bg-white p-5 sm:p-6" aria-labelledby="practice-title">
      <button type="button" onClick={onBack} className="inline-flex items-center gap-1.5 rounded text-sm font-medium text-teal-700 hover:text-teal-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" /> {t("academy.modules.back")}
      </button>
      <h2 id="practice-title" ref={heading} tabIndex={-1} className="mt-3 text-xl font-bold text-navy-900 focus:outline-none">{title}</h2>

      {finished ? (
        <div className="mt-4">
          <div className="flex flex-col items-center rounded-2xl brand-surface theme-keep p-6 text-center">
            <div className="pop-in"><Art name="shield" className="h-24 w-24" /></div>
            <p className="mt-3 text-xl font-bold text-white">{t("academy.modules.done")}</p>
            <p className="mt-1 text-teal-200" role="status">{t("academy.modules.result", { score, n: scenarios.length })}</p>
            <p className="mt-3 max-w-md text-sm text-slate-300">{t("academy.takeaway")}</p>
            <p className="mt-1 max-w-md text-xs text-slate-400">{t("academy.encourage")}</p>
          </div>
          <ul className="mt-4 space-y-2">
            {scenarios.map((s) => {
              const ok = answers[s.id] === s.answer;
              return (
                <li key={s.id} className="flex items-start gap-2 text-sm text-slate-700">
                  {ok ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-teal-600" aria-label={t("academy.correct")} /> : <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-label={t("academy.review")} />}
                  <span>{t(`academy.s.${s.id}`)}</span>
                </li>
              );
            })}
          </ul>
          <div className="mt-5 flex flex-wrap gap-3">
            {(() => { const next = nextModuleAfter(moduleId); return (
              <button type="button" onClick={() => onStart(next)} className="inline-flex items-center gap-1.5 rounded-md bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500">
                <Play className="h-4 w-4" aria-hidden="true" /> {t("academy.nextModule")}: {next === "mixed" ? t("challenge.title") : t(`learn.method.${next}`)}
              </button>
            ); })()}
            <button type="button" onClick={restart} className="rounded-md bg-navy-900 px-4 py-2 text-sm font-semibold text-white hover:bg-navy-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500">{t("academy.retry")}</button>
            <button type="button" onClick={onBack} className="rounded-md border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500">{t("academy.modules.back")}</button>
          </div>
        </div>
      ) : (
        <div className="mt-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-slate-600">
            <span>{t("academy.modules.progress", { i: index + 1, n: scenarios.length })}</span>
            <span>{t("academy.score")}: {score}/{Object.keys(answers).length}</span>
          </div>
          <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100" aria-hidden="true">
            <div className="h-full rounded-full bg-teal-600 transition-all" style={{ width: `${((index + (submitted ? 1 : 0)) / scenarios.length) * 100}%` }} />
          </div>

          {(() => { const ch = scenario.channel ?? "sms"; const Icon = CHANNEL_ICON[ch]; return (
            <figure className="reveal my-5 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm" key={scenario.id}>
              <figcaption className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-2 text-xs">
                <span className="inline-flex items-center gap-1.5 font-semibold text-slate-700"><Icon className="h-4 w-4 text-teal-700" aria-hidden="true" /> {t(`academy.channel.${ch}`)}</span>
                <span className="rounded-full bg-amber-100 px-2 py-0.5 font-medium text-amber-900">{t("academy.fictional")}</span>
              </figcaption>
              <blockquote className={`p-4 text-slate-800 ${ch === "sms" || ch === "chat" ? "" : "border-l-4 border-navy-700"}`}>
                {(() => {
                  const text = t(`academy.s.${scenario.id}`);
                  const key = `academy.signs.${scenario.id}`;
                  const signs = submitted && t(key) !== key ? t(key).split("|") : [];
                  const body = signs.length ? highlightSigns(text, signs) : text;
                  return ch === "sms" || ch === "chat"
                    ? <p className="inline-block max-w-[90%] rounded-2xl rounded-bl-sm bg-slate-100 px-4 py-3">{body}</p>
                    : <p>{body}</p>;
                })()}
              </blockquote>
            </figure>
          ); })()}

          <fieldset disabled={submitted}>
            <legend className="font-semibold text-navy-900">{t("academy.modules.question")}</legend>
            <div className="mt-2 grid gap-2 sm:grid-cols-3">
              {OPTIONS.map((k, i) => {
                const picked = (submitted ? answers[scenario.id] : choice) === i;
                return (
                  <label key={k} className={`flex cursor-pointer items-center gap-3 rounded-lg border p-3 text-sm ${picked ? "border-teal-600 bg-teal-50" : "border-slate-200 hover:bg-slate-50"}`}>
                    <input type="radio" name={`academy-answer-${scenario.id}`} checked={picked} onChange={() => setChoice(i)} />
                    {t(`academy.${k}`)}
                  </label>
                );
              })}
            </div>
          </fieldset>

          {!submitted ? (
            <button type="button" className="mt-4 rounded-md bg-navy-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500" disabled={choice === null} onClick={check}>
              {t("academy.check")}
            </button>
          ) : (
            <>
              <div ref={feedback} tabIndex={-1} role="status" className={`reveal mt-4 rounded-lg p-4 focus:outline-none ${answers[scenario.id] === scenario.answer ? "bg-teal-50" : "bg-amber-50"}`}>
                <strong className="flex items-center gap-1.5 text-navy-900">{answers[scenario.id] === scenario.answer ? <CheckCircle2 className="h-5 w-5 text-teal-700" aria-hidden="true" /> : <XCircle className="h-5 w-5 text-amber-700" aria-hidden="true" />}{t(answers[scenario.id] === scenario.answer ? "academy.correct" : "academy.review")}</strong>
                <p className="mt-1 text-sm text-slate-700">{t(`academy.${OPTIONS[scenario.answer]}`)} · {topic(scenario.id)}</p>
                <p className="mt-2 text-slate-800">{t(`academy.why.${scenario.id}`)}</p>
                {t(`academy.signs.${scenario.id}`) !== `academy.signs.${scenario.id}` && <p className="mt-1 text-xs text-slate-700">{t("academy.signsTitle")}</p>}
                <p className="mt-2 text-sm font-medium text-navy-900">{t(`academy.safeAction.${scenario.answer}`)}</p>
                <p className="mt-2 text-xs text-slate-600">{t("academy.caveat")}</p>
              </div>
              <button type="button" className="mt-4 rounded-md bg-navy-900 px-4 py-2 text-sm font-semibold text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500" onClick={next}>
                {index === scenarios.length - 1 ? t("academy.modules.done") : t("academy.next")}
              </button>
            </>
          )}
        </div>
      )}
      <p className="mt-4 text-xs text-slate-600">{t("academy.local")}</p>
    </section>
  );
}
