import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useLanguage } from "@/lib/LanguageContext";
import { useBusiness } from "@/lib/BusinessContext";
import { errorMessage } from "@/api/backend";
import { ShieldAlert, FolderKanban, Search, UserCheck, Inbox } from "lucide-react";
import { Btn, Card, ErrorBox, Loading, RiskBadge, fmtDate } from "@/components/kit";

const RISKS = ["High Risk", "Medium Risk", "Low Risk", "Insufficient Evidence"];
const BAR = { "High Risk": "bg-red-600", "Medium Risk": "bg-amber-500", "Low Risk": "bg-emerald-600", "Insufficient Evidence": "bg-slate-500" };

export default function BusinessDashboard() {
  const { t, lang } = useLanguage();
  const { api, can } = useBusiness();
  const [filters, setFilters] = useState({ from: "", to: "", risk: "", source: "" });
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setErr("");
    try {
      setData(await api("dashboard.stats", filters));
    } catch (e: any) {
      setErr(errorMessage(t, e));
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters]);

  useEffect(() => {
    load();
  }, [load]);

  const set = (k) => (e) => setFilters((f) => ({ ...f, [k]: e.target.value }));
  const maxTrend = Math.max(1, ...(data?.trend || []).map((d) => d.total));
  const totalRisk = data ? RISKS.reduce((a, r) => a + (data.byRisk[r] || 0), 0) : 0;

  return (
    <div className="space-y-6">
      <form className="flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 bg-white p-3" onSubmit={(e) => e.preventDefault()} aria-label={t("dash.filters")}>
        <div>
          <label htmlFor="f-from" className="block text-xs font-medium text-slate-700">{t("dash.from")}</label>
          <input id="f-from" type="date" value={filters.from} onChange={set("from")} className="mt-1 rounded-md border border-slate-400 px-2 py-1.5 text-sm" />
        </div>
        <div>
          <label htmlFor="f-to" className="block text-xs font-medium text-slate-700">{t("dash.to")}</label>
          <input id="f-to" type="date" value={filters.to} onChange={set("to")} className="mt-1 rounded-md border border-slate-400 px-2 py-1.5 text-sm" />
        </div>
        <div>
          <label htmlFor="f-risk" className="block text-xs font-medium text-slate-700">{t("report.risk")}</label>
          <select id="f-risk" value={filters.risk} onChange={set("risk")} className="mt-1 rounded-md border border-slate-400 px-2 py-1.5 text-sm">
            <option value="">{t("common.all")}</option>
            {RISKS.map((r) => <option key={r} value={r}>{t(`risk.${r}`)}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="f-src" className="block text-xs font-medium text-slate-700">{t("dash.source")}</label>
          <select id="f-src" value={filters.source} onChange={set("source")} className="mt-1 rounded-md border border-slate-400 px-2 py-1.5 text-sm">
            <option value="">{t("common.all")}</option>
            <option value="single">{t("source.single")}</option>
            <option value="bulk">{t("source.bulk")}</option>
          </select>
        </div>
        <Btn variant="ghost" onClick={() => setFilters({ from: "", to: "", risk: "", source: "" })}>{t("dash.clear")}</Btn>
      </form>

      <ErrorBox>{err}</ErrorBox>
      {loading && !data ? (
        <Loading label={t("common.loading")} />
      ) : data ? (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5" aria-live="polite">
            <Stat label={t("business.stat.total")} value={data.totals.investigations} icon={Search} tone="teal" />
            <Stat label={t("business.stat.highRisk")} value={data.byRisk["High Risk"] || 0} icon={ShieldAlert} tone="red" />
            <Stat label={t("business.stat.openCases")} value={data.totals.openCases} icon={FolderKanban} tone="blue" />
            <Stat label={t("dash.assignedToMe")} value={data.totals.assignedToMe} icon={UserCheck} tone="violet" />
            <Stat label={t("dash.unassigned")} value={data.totals.unassigned} icon={Inbox} tone="amber" />
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card title={t("business.riskDistribution")}>
              {totalRisk === 0 ? (
                <p className="text-sm text-slate-700">{t("business.noData")}</p>
              ) : (
                <>
                <div className="mb-3 flex h-4 w-full overflow-hidden rounded-full bg-slate-100" aria-hidden="true">
                  {RISKS.map((r) => (data.byRisk[r] || 0) > 0 && <div key={r} className={BAR[r]} style={{ width: `${((data.byRisk[r] || 0) / totalRisk) * 100}%` }} />)}
                </div>
                <ul className="space-y-2">
                  {RISKS.map((r) => (
                    <li key={r}>
                      <div className="flex justify-between text-sm"><span>{t(`risk.${r}`)}</span><span className="font-semibold">{data.byRisk[r] || 0}</span></div>
                      <div className="mt-1 h-2 rounded bg-slate-100" aria-hidden="true"><div className={`h-2 rounded ${BAR[r]}`} style={{ width: `${((data.byRisk[r] || 0) / totalRisk) * 100}%` }} /></div>
                    </li>
                  ))}
                </ul>
                </>
              )}
              <p className="mt-3 text-xs text-slate-600">
                {t("dash.processing")}: {t("status.Completed")} {data.byProcessing.Completed || 0} · {t("status.Partial Result")} {data.byProcessing["Partial Result"] || 0} · {t("status.Failed")} {data.byProcessing.Failed || 0}
              </p>
            </Card>
            <Card title={t("dash.caseStatus")}>
              <dl className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-3">
                {Object.entries(data.byStatus).map(([s, n]) => (
                  <div key={s} className="rounded-md bg-slate-50 p-2">
                    <dt className="text-xs text-slate-700">{t(`case.status.${s}`)}</dt>
                    <dd className="text-lg font-bold text-navy-900">{String(n)}</dd>
                  </div>
                ))}
              </dl>
            </Card>
          </div>

          <Card title={t("dash.trend")}>
            <div className="flex h-32 items-end gap-1" role="img" aria-label={t("dash.trendAlt", { n: data.trend.reduce((a, d) => a + d.total, 0) })}>
              {data.trend.map((d) => (
                <div key={d.date} className="flex flex-1 flex-col justify-end" title={`${d.date}: ${d.total} (${d.high} ${t("risk.High Risk")})`}>
                  <div className="w-full rounded-t bg-teal-600" style={{ height: `${(d.total / maxTrend) * 100}%`, minHeight: d.total ? 4 : 0 }} />
                </div>
              ))}
            </div>
            <table className="sr-only">
              <caption>{t("dash.trend")}</caption>
              <thead><tr><th>{t("dash.date")}</th><th>{t("business.stat.total")}</th><th>{t("risk.High Risk")}</th></tr></thead>
              <tbody>{data.trend.map((d) => <tr key={d.date}><td>{d.date}</td><td>{d.total}</td><td>{d.high}</td></tr>)}</tbody>
            </table>
            <p className="mt-1 flex justify-between text-xs text-slate-600"><span>{data.trend[0]?.date}</span><span>{data.trend.at(-1)?.date}</span></p>
          </Card>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card title={t("business.recent")}>
              {data.recentInvestigations.length === 0 ? (
                <p className="text-sm text-slate-700">{t("business.noData")}</p>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {data.recentInvestigations.map((inv) => (
                    <li key={inv.id} className="flex items-center justify-between gap-2 py-2">
                      <Link to={`/business/investigations/${inv.id}`} className="min-w-0 flex-1 rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600">
                        <p className="truncate text-sm text-slate-900">{inv.summary}</p>
                        <p className="text-xs text-slate-600">{inv.created_by_name} · {fmtDate(inv.created_date, lang)}</p>
                      </Link>
                      <RiskBadge risk={inv.risk_category} t={t} />
                    </li>
                  ))}
                </ul>
              )}
            </Card>
            <Card title={t("dash.activity")}>
              {data.recentActivity.length === 0 ? (
                <p className="text-sm text-slate-700">{t("business.noData")}</p>
              ) : (
                <ul className="space-y-1 text-sm">
                  {data.recentActivity.map((a) => (
                    <li key={a.id}><span className="font-medium">{a.actor_name}</span> — {t(`audit.${a.action}`)} <span className="text-xs text-slate-600">{fmtDate(a.created_date, lang)}</span></li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
          <div className="flex flex-wrap gap-2">
            {can("investigations.create") && <Link to="/business/investigate" className="rounded-md bg-gradient-to-r from-navy-900 to-teal-700 px-4 py-2 text-sm font-semibold text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600">{t("business.newInvestigation")}</Link>}
            {can("bulk.run") && <Link to="/business/bulk" className="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600">{t("business.tab.bulk")}</Link>}
          </div>
        </>
      ) : null}
    </div>
  );
}

const TONES = {
  teal: "bg-teal-50 text-teal-700", red: "bg-red-50 text-red-700", blue: "bg-sky-50 text-sky-700", violet: "bg-violet-50 text-violet-700", amber: "bg-amber-50 text-amber-700",
};

function Stat({ label, value, icon: Icon, tone = "teal" }: { label: string; value: number; icon: any; tone?: keyof typeof TONES }) {
  return (
    <div className="lift rounded-2xl border border-slate-200 bg-white p-4">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold uppercase tracking-wide text-slate-700">{label}</span>
        <span className={`flex h-8 w-8 items-center justify-center rounded-lg ${TONES[tone]}`}><Icon className="h-4 w-4" aria-hidden="true" /></span>
      </div>
      <p className="mt-2 text-3xl font-bold text-navy-900">{value}</p>
    </div>
  );
}
