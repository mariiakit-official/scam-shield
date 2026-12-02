import React, { useState } from "react";
import { Download, FileText } from "lucide-react";
import { useLanguage } from "@/lib/LanguageContext";
import { useBusiness } from "@/lib/BusinessContext";
import { errorMessage } from "@/api/backend";
import { CASE_STATUSES, PRIORITIES } from "@shared/caseWorkflow.ts";
import { Btn, Card, Empty, ErrorBox, Field, SuccessBox, downloadBlob } from "@/components/kit";

const RISKS = ["High Risk", "Medium Risk", "Low Risk", "Insufficient Evidence"];

export default function BusinessReports() {
  const { t } = useLanguage();
  const { api, can, activeOrg } = useBusiness();
  const [kind, setKind] = useState("investigations");
  const [f, setF] = useState({ from: "", to: "", risk: "", source: "", status: "", priority: "" });
  const [includeText, setIncludeText] = useState(false);
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");

  if (!can("reports.export")) return <Empty>{t("reports.noPermission")}</Empty>;
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  const stamp = new Date().toISOString().slice(0, 10);
  const base = `${(activeOrg?.name ?? "company").replace(/[^\p{L}\p{N}_-]+/gu, "_")}-${kind}-${stamp}`;

  const fetchReport = () => api("reports.export", { kind, ...f, includeMessageText: includeText });

  const exportCsv = async () => {
    setBusy("csv");
    setErr("");
    setMsg("");
    try {
      const r = await fetchReport();
      downloadBlob(`${base}.csv`, "﻿" + r.csv, "text/csv;charset=utf-8");
      setMsg(t("reports.done", { n: r.rowCount }) + (r.truncated ? ` ${t("reports.truncated")}` : ""));
    } catch (e: any) {
      setErr(errorMessage(t, e));
    } finally {
      setBusy("");
    }
  };

  const exportPdf = async () => {
    setBusy("pdf");
    setErr("");
    setMsg("");
    try {
      const r = await fetchReport();
      const { tableToPdf } = await import("@/lib/pdf");
      const filters = Object.entries(f).filter(([, v]) => v).map(([k, v]) => `${k}=${v}`).join(", ") || t("common.all");
      await tableToPdf({ title: `${r.organization} — ${t(`reports.kind.${kind}`)}`, subtitle: `${t("reports.generated")}: ${new Date(r.generated_at).toLocaleString()} · ${t("reports.filters")}: ${filters} · ${t("reports.rows")}: ${r.rowCount}`, headers: r.headers, rows: r.rows }, `${base}.pdf`);
      setMsg(t("reports.done", { n: r.rowCount }) + (r.truncated ? ` ${t("reports.truncated")}` : ""));
    } catch (e: any) {
      setErr(e?.code ? errorMessage(t, e) : t("errors.pdf"));
    } finally {
      setBusy("");
    }
  };

  return (
    <div className="space-y-4">
      <h2 className="text-lg font-semibold text-navy-900">{t("business.reports.title")}</h2>
      <p className="text-sm text-slate-700">{t("reports.notice")}</p>
      <ErrorBox>{err}</ErrorBox>
      <SuccessBox>{msg}</SuccessBox>
      <Card>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label={t("reports.kind")}>
            <select value={kind} onChange={(e) => setKind(e.target.value)}>
              <option value="investigations">{t("reports.kind.investigations")}</option>
              <option value="cases">{t("reports.kind.cases")}</option>
            </select>
          </Field>
          <Field label={t("dash.from")}><input type="date" value={f.from} onChange={set("from")} /></Field>
          <Field label={t("dash.to")}><input type="date" value={f.to} onChange={set("to")} /></Field>
          {kind === "investigations" ? (
            <>
              <Field label={t("report.risk")}>
                <select value={f.risk} onChange={set("risk")}><option value="">{t("common.all")}</option>{RISKS.map((r) => <option key={r} value={r}>{t(`risk.${r}`)}</option>)}</select>
              </Field>
              <Field label={t("dash.source")}>
                <select value={f.source} onChange={set("source")}><option value="">{t("common.all")}</option><option value="single">{t("source.single")}</option><option value="bulk">{t("source.bulk")}</option></select>
              </Field>
            </>
          ) : (
            <>
              <Field label={t("business.cases.status")}>
                <select value={f.status} onChange={set("status")}><option value="">{t("common.all")}</option><option value="open">{t("case.openAll")}</option>{CASE_STATUSES.map((s) => <option key={s} value={s}>{t(`case.status.${s}`)}</option>)}</select>
              </Field>
              <Field label={t("business.cases.priority")}>
                <select value={f.priority} onChange={set("priority")}><option value="">{t("common.all")}</option>{PRIORITIES.map((p) => <option key={p} value={p}>{t(`priority.${p}`)}</option>)}</select>
              </Field>
            </>
          )}
        </div>
        {kind === "investigations" && can("org.update_settings") && (
          <label className="mt-3 flex items-start gap-2 text-sm"><input type="checkbox" className="mt-0.5" checked={includeText} onChange={(e) => setIncludeText(e.target.checked)} />{t("reports.includeText")}</label>
        )}
        <div className="mt-4 flex flex-wrap gap-2">
          <Btn busy={busy === "csv"} disabled={!!busy} onClick={exportCsv}><Download className="h-4 w-4" aria-hidden="true" /> {t("reports.csv")}</Btn>
          <Btn variant="secondary" busy={busy === "pdf"} disabled={!!busy} onClick={exportPdf}><FileText className="h-4 w-4" aria-hidden="true" /> {t("reports.pdf")}</Btn>
        </div>
      </Card>
    </div>
  );
}
