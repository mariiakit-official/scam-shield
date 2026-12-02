import { useEffect, useState } from "react";
import { Download } from "lucide-react";
import { useLanguage } from "@/lib/LanguageContext";
import { request, errorMessage } from "@/api/backend";
import { downloadBlob, RiskBadge, fmtDate } from "@/components/kit";

const ROWS = ["Low Risk", "Medium Risk", "High Risk", "Insufficient Evidence"];
const COLS = ["Low Risk", "Medium Risk", "High Risk", "Insufficient Evidence", "Not sure"];

/** App owner's view of "Was this rating right?" answers (FEEDBACK_ADMINS only; the server checks). */
export default function FeedbackResults() {
  const { t, lang } = useLanguage();
  const [data, setData] = useState<any>(null);
  const [err, setErr] = useState("");
  const [denied, setDenied] = useState(false);

  useEffect(() => {
    request<any>("POST", "/api/feedback", { action: "stats" })
      .then((r) => setData(r.data))
      .catch((e) => (e?.status === 403 || e?.status === 401 ? setDenied(true) : setErr(errorMessage(t, e))));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const exportEval = async () => {
    const r = await request<any>("POST", "/api/feedback", { action: "export" });
    downloadBlob(`scamshield-feedback-samples-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(r.data, null, 2), "application/json");
  };
  const label = (r: string) => (r === "Not sure" ? t("fb.notSure") : t(`risk.${r}`));

  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      <h1 className="text-2xl font-bold text-navy-900">{t("fbadmin.title")}</h1>
      <p className="mt-1 text-sm text-slate-700">{t("fbadmin.intro")}</p>
      {denied && <p className="mt-6 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-slate-800">{t("fbadmin.noAccess")}</p>}
      {err && <p role="alert" className="mt-6 text-sm text-red-800">{err}</p>}
      {data && (
        <>
          <div className="mt-6 grid gap-3 sm:grid-cols-4">
            {[[t("fbadmin.total"), data.total], [t("fbadmin.agree"), data.agreeRate === null ? "—" : `${data.agreeRate}%`], [t("fbadmin.under"), data.underRated], [t("fbadmin.over"), data.overRated]].map(([l, v]) => (
              <div key={String(l)} className="rounded-2xl border border-slate-200 bg-white p-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-700">{l}</p>
                <p className="mt-1 text-3xl font-bold text-navy-900">{v}</p>
              </div>
            ))}
          </div>

          <section className="mt-6 overflow-x-auto rounded-2xl border border-slate-200 bg-white p-4">
            <table className="w-full text-sm">
              <caption className="mb-2 text-left font-bold text-navy-900">{t("fbadmin.matrix")}</caption>
              <thead>
                <tr><th scope="col" className="p-2 text-left text-xs text-slate-700">{t("fbadmin.appSaid")} ↓ / {t("fbadmin.userSaid")} →</th>{COLS.map((c) => <th key={c} scope="col" className="p-2 text-left text-xs text-slate-700">{label(c)}</th>)}</tr>
              </thead>
              <tbody>
                {ROWS.map((r) => (
                  <tr key={r} className="border-t border-slate-100">
                    <th scope="row" className="p-2 text-left font-medium text-slate-800">{label(r)}</th>
                    {COLS.map((c) => {
                      const n = data.matrix?.[r]?.[c] ?? 0;
                      return <td key={c} className={`p-2 ${r === c ? "font-bold text-teal-800" : n ? "font-bold text-amber-800" : "text-slate-400"}`}>{n}</td>;
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-bold text-navy-900">{t("fbadmin.latest")}</h2>
              <button type="button" onClick={exportEval} className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 px-3 py-1.5 text-sm font-semibold text-slate-800 hover:border-teal-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600">
                <Download className="h-4 w-4" aria-hidden="true" /> {t("fbadmin.export")}
              </button>
            </div>
            {data.latestDisagreements.length === 0 ? <p className="mt-3 text-sm text-slate-700">{t("fbadmin.none")}</p> : (
              <ul className="mt-3 divide-y divide-slate-100">
                {data.latestDisagreements.map((f: any) => (
                  <li key={f.id} className="py-3 text-sm">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-slate-700">{t("fbadmin.appSaid")}:</span> <RiskBadge risk={f.app_risk} t={t} />
                      <span className="text-slate-700">→ {t("fbadmin.userSaid")}:</span> <strong>{label(f.user_risk)}</strong>
                      <span className="text-xs text-slate-600">· {f.source} · {fmtDate(f.created_date, lang)}</span>
                    </div>
                    {f.comment && <p className="mt-1 text-slate-800"><span className="font-medium">{t("fbadmin.comment")}:</span> {f.comment}</p>}
                    {Array.isArray(f.finding_ids) && f.finding_ids.length > 0 && <p className="mt-1 text-xs text-slate-600">{t("fbadmin.signs")}: {f.finding_ids.join(", ")}</p>}
                    {f.message && <details className="mt-1"><summary className="cursor-pointer text-xs font-medium text-teal-800">{t("fbadmin.shared")}</summary><p className="mt-1 whitespace-pre-wrap rounded bg-slate-50 p-2 text-xs">{f.message}</p></details>}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  );
}
