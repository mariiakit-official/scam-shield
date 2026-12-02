import Art from "@/components/brand/Art";
import { Link } from "react-router-dom";
import React, { useCallback, useEffect, useState } from "react";
import { useLanguage } from "@/lib/LanguageContext";
import { useAuth } from "@/lib/AuthContext";
import { personalApi, errorMessage } from "@/api/backend";
import InvestigationReport from "@/components/InvestigationReport";
import { Btn, Card, Empty, ErrorBox, Loading, RiskBadge, SuccessBox, downloadBlob, fmtDate } from "@/components/kit";

export default function History() {
  const { t, lang } = useLanguage();
  const { isAuthenticated, navigateToLogin } = useAuth();
  const [items, setItems] = useState<any[]>([]);
  const [query, setQuery] = useState("");
  const [riskFilter, setRiskFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");
  const [open, setOpen] = useState<any>(null);
  const [busy, setBusy] = useState("");
  const [confirmAll, setConfirmAll] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setErr("");
    try {
      setItems(await personalApi("history.list"));
    } catch (e: any) {
      setErr(errorMessage(t, e));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    if (isAuthenticated) load();
    else setLoading(false);
  }, [isAuthenticated, load]);

  if (!isAuthenticated) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center">
        <h1 className="text-xl font-bold text-navy-900">{t("history.title")}</h1>
        <p className="mt-2 text-sm text-slate-700">{t("history.signin")}</p>
        <Btn className="mt-4" onClick={navigateToLogin}>{t("auth.signIn")}</Btn>
      </div>
    );
  }

  const view = async (id) => {
    setBusy(`view:${id}`);
    setErr("");
    try {
      setOpen(await personalApi("history.get", { id }));
    } catch (e: any) {
      setErr(errorMessage(t, e));
    } finally {
      setBusy("");
    }
  };
  const del = async (id) => {
    setBusy(`del:${id}`);
    setErr("");
    try {
      await personalApi("history.delete", { id });
      setMsg(t("history.deleted"));
      if (open?.id === id) setOpen(null);
      await load();
    } catch (e: any) {
      setErr(errorMessage(t, e));
    } finally {
      setBusy("");
    }
  };
  const delAll = async () => {
    setBusy("all");
    try {
      const r = await personalApi("history.deleteAll");
      setMsg(t("history.deletedAll", { n: r.deleted }));
      setOpen(null);
      setConfirmAll(false);
      await load();
    } catch (e: any) {
      setErr(errorMessage(t, e));
    } finally {
      setBusy("");
    }
  };
  const exportAll = async () => {
    setBusy("export");
    try {
      const data = await personalApi("account.export");
      downloadBlob(`scamshield-my-data-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(data, null, 2), "application/json");
    } catch (e: any) {
      setErr(errorMessage(t, e));
    } finally {
      setBusy("");
    }
  };

  const q = query.trim().toLowerCase();
  const shown = items.filter((i) => (!riskFilter || i.risk_category === riskFilter) && (!q || String(i.summary || "").toLowerCase().includes(q)));

  return (
    <div className="mx-auto max-w-4xl space-y-4 px-4 py-8">
      <h1 className="text-2xl font-bold text-navy-900">{t("history.title")}</h1>
      <p className="text-sm text-slate-700">{t("history.subtitle")}</p>
      <ErrorBox>{err}</ErrorBox>
      <SuccessBox>{msg}</SuccessBox>
      <div className="flex flex-wrap gap-2">
        <Btn variant="secondary" busy={busy === "export"} onClick={exportAll}>{t("history.export")}</Btn>
        {items.length > 0 && !confirmAll && <Btn variant="secondary" onClick={() => setConfirmAll(true)}>{t("history.deleteAll")}</Btn>}
        {confirmAll && (
          <span className="flex items-center gap-2 rounded-md border border-red-300 bg-red-50 p-2 text-sm text-red-900">
            {t("history.confirmDeleteAll")}
            <Btn variant="danger" busy={busy === "all"} onClick={delAll}>{t("common.confirm")}</Btn>
            <Btn variant="ghost" onClick={() => setConfirmAll(false)}>{t("common.cancel")}</Btn>
          </span>
        )}
      </div>
      {loading ? (
        <Loading label={t("common.loading")} />
      ) : items.length === 0 ? (
        <div className="flex flex-col items-center rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
          <Art name="investigate" className="h-20 w-20" />
          <p className="mt-3 text-sm text-slate-700">{t("history.empty")}</p>
          <Link to="/investigate" className="mt-3 rounded-md bg-navy-900 px-4 py-2 text-sm font-semibold text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500">{t("history.emptyCta")}</Link>
        </div>
      ) : (
        <Card>
          <div className="mb-3 flex flex-wrap items-end gap-3">
            <div className="min-w-[12rem] flex-1">
              <label htmlFor="h-search" className="block text-xs font-medium text-slate-700">{t("history.search")}</label>
              <input id="h-search" type="search" value={query} onChange={(e) => setQuery(e.target.value)} className="mt-1 w-full rounded-md border border-slate-400 px-3 py-1.5 text-sm" />
            </div>
            <div>
              <label htmlFor="h-risk" className="block text-xs font-medium text-slate-700">{t("history.filterRisk")}</label>
              <select id="h-risk" value={riskFilter} onChange={(e) => setRiskFilter(e.target.value)} className="mt-1 rounded-md border border-slate-400 px-2 py-1.5 text-sm">
                <option value="">{t("common.all")}</option>
                {["High Risk", "Medium Risk", "Low Risk", "Insufficient Evidence"].map((r) => <option key={r} value={r}>{t(`risk.${r}`)}</option>)}
              </select>
            </div>
          </div>
          <p className="mb-1 text-xs text-slate-600" role="status">{t("history.showing", { n: shown.length, total: items.length })}</p>
          {shown.length === 0 && <p className="py-4 text-sm text-slate-700">{t("history.noMatch")}</p>}
          <ul className="divide-y divide-slate-100">
            {shown.map((i) => (
              <li key={i.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm text-slate-900">{i.summary}</p>
                  <p className="text-xs text-slate-600">
                    {fmtDate(i.created_date, lang)} · {i.message_stored ? t("history.textStored") : t("history.textNotStored")}
                  </p>
                </div>
                <RiskBadge risk={i.risk_category} t={t} />
                <Btn variant="secondary" busy={busy === `view:${i.id}`} onClick={() => view(i.id)}>{t("common.view")}</Btn>
                <Btn variant="ghost" className="!text-red-700 hover:!bg-red-50" busy={busy === `del:${i.id}`} onClick={() => del(i.id)} aria-label={`${t("common.delete")} ${fmtDate(i.created_date, lang)}`}>{t("common.delete")}</Btn>
              </li>
            ))}
          </ul>
        </Card>
      )}
      {open && (
        <Card>
          {open.message_stored && open.message && (
            <details className="mb-3 text-sm"><summary className="cursor-pointer font-medium">{t("history.originalText")}</summary><pre className="mt-2 whitespace-pre-wrap rounded bg-slate-50 p-2 text-xs">{open.message}</pre></details>
          )}
          <InvestigationReport report={open.report} meta={{ timestamp: open.created_date }} feedback={{ source: "personal", investigationId: open.id, message: open.message_stored ? open.message : undefined, sender: open.sender }} />
        </Card>
      )}
    </div>
  );
}
