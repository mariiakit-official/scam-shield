import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useLanguage } from "@/lib/LanguageContext";
import { useBusiness } from "@/lib/BusinessContext";
import { errorMessage } from "@/api/backend";
import { Empty, ErrorBox, Loading, RiskBadge, fmtDate } from "@/components/kit";

const RISKS = ["High Risk", "Medium Risk", "Low Risk", "Insufficient Evidence"];

export default function BusinessInvestigations() {
  const { t, lang } = useLanguage();
  const { api } = useBusiness();
  const [f, setF] = useState({ risk: "", source: "", from: "", to: "" });
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setErr("");
    try {
      setItems(await api("investigations.list", { ...f, limit: 200 }));
    } catch (e: any) {
      setErr(errorMessage(t, e));
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [f]);
  useEffect(() => {
    load();
  }, [load]);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));

  return (
    <div className="space-y-4">
      <h2 className="text-lg font-semibold text-navy-900">{t("business.tab.investigations")}</h2>
      <div className="flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 bg-white p-3">
        <div>
          <label htmlFor="i-risk" className="block text-xs font-medium text-slate-700">{t("report.risk")}</label>
          <select id="i-risk" value={f.risk} onChange={set("risk")} className="mt-1 rounded-md border border-slate-400 px-2 py-1.5 text-sm">
            <option value="">{t("common.all")}</option>
            {RISKS.map((r) => <option key={r} value={r}>{t(`risk.${r}`)}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="i-src" className="block text-xs font-medium text-slate-700">{t("dash.source")}</label>
          <select id="i-src" value={f.source} onChange={set("source")} className="mt-1 rounded-md border border-slate-400 px-2 py-1.5 text-sm">
            <option value="">{t("common.all")}</option>
            <option value="single">{t("source.single")}</option>
            <option value="bulk">{t("source.bulk")}</option>
          </select>
        </div>
        <div>
          <label htmlFor="i-from" className="block text-xs font-medium text-slate-700">{t("dash.from")}</label>
          <input id="i-from" type="date" value={f.from} onChange={set("from")} className="mt-1 rounded-md border border-slate-400 px-2 py-1.5 text-sm" />
        </div>
        <div>
          <label htmlFor="i-to" className="block text-xs font-medium text-slate-700">{t("dash.to")}</label>
          <input id="i-to" type="date" value={f.to} onChange={set("to")} className="mt-1 rounded-md border border-slate-400 px-2 py-1.5 text-sm" />
        </div>
      </div>
      <ErrorBox>{err}</ErrorBox>
      {loading ? (
        <Loading label={t("common.loading")} />
      ) : items.length === 0 ? (
        <Empty>{t("business.noData")}</Empty>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full text-left text-sm">
            <caption className="sr-only">{t("business.tab.investigations")}</caption>
            <thead className="bg-slate-50 text-xs uppercase text-slate-700">
              <tr>
                <th scope="col" className="px-3 py-2">{t("report.summary")}</th>
                <th scope="col" className="px-3 py-2">{t("report.risk")}</th>
                <th scope="col" className="px-3 py-2">{t("report.status")}</th>
                <th scope="col" className="px-3 py-2">{t("dash.source")}</th>
                <th scope="col" className="px-3 py-2">{t("business.analyst")}</th>
                <th scope="col" className="px-3 py-2">{t("dash.date")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((i) => (
                <tr key={i.id}>
                  <td className="max-w-xs px-3 py-2"><Link className="font-medium text-navy-700 underline-offset-2 hover:underline" to={`/business/investigations/${i.id}`}>{(i.summary || i.message_preview || "").slice(0, 90)}</Link></td>
                  <td className="px-3 py-2"><RiskBadge risk={i.risk_category} t={t} /></td>
                  <td className="px-3 py-2">{t(`status.${i.investigation_status}`)}</td>
                  <td className="px-3 py-2">{t(`source.${i.source}`)}</td>
                  <td className="px-3 py-2">{i.created_by_name}</td>
                  <td className="whitespace-nowrap px-3 py-2 text-slate-700">{fmtDate(i.created_date, lang)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
