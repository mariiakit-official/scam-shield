import { useState } from "react";
import { ThumbsUp, ThumbsDown, CheckCircle2 } from "lucide-react";
import { useLanguage } from "@/lib/LanguageContext";
import { useAuthOptional } from "@/lib/AuthContext";
import { request, errorMessage } from "@/api/backend";

export interface FeedbackTarget {
  source: "personal" | "business";
  orgId?: string;
  investigationId?: string;
  message?: string; // the text that was analysed (already privacy-reviewed); sent only if the user opts in
  sender?: string;
}

const CHOICES = ["Low Risk", "Medium Risk", "High Risk", "Not sure"] as const;

/** "Was this rating right?" under a report. Only for signed-in users and real (not demo) reports. */
export default function RatingFeedback({ report, target }: { report: any; target: FeedbackTarget }) {
  const { t, lang } = useLanguage();
  const isAuthenticated = !!useAuthOptional()?.isAuthenticated;
  const [mode, setMode] = useState<"ask" | "no" | "done">("ask");
  const [userRisk, setUserRisk] = useState<string>("");
  const [comment, setComment] = useState("");
  const [share, setShare] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  if (!isAuthenticated) return null;

  const send = async (agrees: boolean) => {
    setBusy(true); setErr("");
    try {
      await request("POST", "/api/feedback", { action: "submit", params: {
        source: target.source, orgId: target.orgId, investigationId: target.investigationId,
        appRisk: report.risk_category, agrees, userRisk: agrees ? report.risk_category : userRisk, comment: agrees ? "" : comment,
        findingIds: (report.findings || []).map((f: any) => f.id).filter(Boolean),
        engineVersion: report.engine_version, aiUsed: !!report.ai_summary || (report.findings || []).some((f: any) => f.source === "ai"),
        shareMessage: !agrees && share, message: !agrees && share ? target.message : undefined, sender: !agrees && share ? target.sender : undefined, language: lang,
      } });
      setMode("done");
    } catch (e: any) {
      setErr(errorMessage(t, e));
    } finally { setBusy(false); }
  };

  const btn = "inline-flex items-center gap-1.5 rounded-md border px-4 py-2 text-sm font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600";
  return (
    <section className="reveal rounded-xl border border-violet-200 bg-violet-50 p-4" aria-labelledby="fb-title">
      <h3 id="fb-title" className="font-bold text-navy-900">{t("fb.title")}</h3>
      {mode === "done" ? (
        <div role="status" className="mt-2 flex flex-wrap items-center gap-3 text-sm text-slate-800">
          <CheckCircle2 className="h-5 w-5 text-teal-700" aria-hidden="true" /> {t("fb.thanks")}
          <button type="button" onClick={() => setMode("ask")} className="rounded font-medium text-teal-800 underline focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600">{t("fb.change")}</button>
        </div>
      ) : (
        <>
          <div className="mt-2 flex flex-wrap gap-2">
            <button type="button" disabled={busy} onClick={() => send(true)} className={`${btn} border-slate-300 bg-white text-slate-800 hover:border-teal-600`}>
              <ThumbsUp className="h-4 w-4" aria-hidden="true" /> {t("fb.yes")}
            </button>
            <button type="button" aria-expanded={mode === "no"} onClick={() => setMode("no")} className={`${btn} ${mode === "no" ? "border-violet-600 bg-white text-violet-900" : "border-slate-300 bg-white text-slate-800 hover:border-violet-600"}`}>
              <ThumbsDown className="h-4 w-4" aria-hidden="true" /> {t("fb.no")}
            </button>
          </div>
          {mode === "no" && (
            <form className="mt-3 space-y-3" onSubmit={(e) => { e.preventDefault(); if (userRisk) send(false); }}>
              <fieldset>
                <legend className="text-sm font-semibold text-navy-900">{t("fb.should")}</legend>
                <div className="mt-1 flex flex-wrap gap-2">
                  {CHOICES.filter((c) => c !== report.risk_category).map((c) => (
                    <label key={c} className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm ${userRisk === c ? "border-violet-600 bg-white" : "border-slate-300 bg-white"}`}>
                      <input type="radio" name="fb-risk" checked={userRisk === c} onChange={() => setUserRisk(c)} />
                      {c === "Not sure" ? t("fb.notSure") : t(`risk.${c}`)}
                    </label>
                  ))}
                </div>
              </fieldset>
              <div>
                <label htmlFor="fb-comment" className="block text-sm font-medium text-slate-800">{t("fb.comment")}</label>
                <textarea id="fb-comment" rows={2} maxLength={1000} value={comment} onChange={(e) => setComment(e.target.value)} className="mt-1 w-full rounded-md border border-slate-400 px-3 py-2 text-sm" />
              </div>
              {target.message && (
                <label className="flex items-start gap-2 text-sm text-slate-800">
                  <input type="checkbox" className="mt-1" checked={share} onChange={(e) => setShare(e.target.checked)} />
                  {t("fb.share")}
                </label>
              )}
              <p className="text-xs text-slate-600">{t("fb.privacy")}</p>
              <button type="submit" disabled={!userRisk || busy} className="rounded-md bg-violet-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:ring-offset-2">{t("fb.submit")}</button>
            </form>
          )}
          {err && <p role="alert" className="mt-2 text-sm text-red-800">{err}</p>}
        </>
      )}
      <p className="mt-2 text-xs text-slate-600">{t("fb.reviewNote")}</p>
    </section>
  );
}
