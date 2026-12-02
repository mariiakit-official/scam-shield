import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useLanguage } from "@/lib/LanguageContext";
import { useBusiness } from "@/lib/BusinessContext";
import { LANGUAGES } from "@/lib/i18n";
import { errorMessage } from "@/api/backend";
import { parseBulkFile, BULK_LIMITS, toCsv } from "@shared/csv.ts";
import { detectPersonalData, applyRedactions } from "@shared/redaction.ts";
import { Btn, Card, Empty, ErrorBox, Field, RiskBadge, downloadBlob, fmtDate } from "@/components/kit";

const FIELDS = ["emails", "phones", "cards", "ibans", "accounts", "otps", "urls"];

export default function BulkPage() {
  const { t, lang } = useLanguage();
  const { api, can } = useBusiness();
  const [parsed, setParsed] = useState<any>(null);
  const [filename, setFilename] = useState("");
  const [fileErr, setFileErr] = useState("");
  const [redactFields, setRedactFields] = useState({ emails: true, phones: true, cards: true, ibans: true, accounts: true, otps: true, urls: false });
  const [consent, setConsent] = useState(false);
  const [outLang, setOutLang] = useState(lang);
  const [batch, setBatch] = useState<any>(null);
  const [running, setRunning] = useState(false);
  const [err, setErr] = useState("");
  const [history, setHistory] = useState<any[]>([]);
  const stopRef = useRef(false);

  const loadHistory = () => api("bulk.list").then(setHistory, () => {});
  useEffect(() => {
    loadHistory();
    return () => {
      stopRef.current = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const detections = useMemo(() => {
    if (!parsed) return {};
    const counts = {};
    for (const r of parsed.rows) for (const d of detectPersonalData(r.message)) counts[d.field] = (counts[d.field] || 0) + 1;
    return counts;
  }, [parsed]);

  const onFile = async (e) => {
    const file = e.target.files?.[0];
    setFileErr("");
    setParsed(null);
    setBatch(null);
    setConsent(false);
    if (!file) return;
    setFilename(file.name);
    if (file.size > BULK_LIMITS.maxFileBytes) return setFileErr(t("bulk.err.file_too_large", { mb: 1 }));
    const res = parseBulkFile(file.name, await file.text(), file.size);
    if (res.error) return setFileErr(t(`bulk.err.${res.error}`, { max: BULK_LIMITS.maxRows, n: res.totalRecords }));
    setParsed(res);
  };

  const redactRow = (m) => {
    const choices = detectPersonalData(m).map((d) => ({ ...d, redact: !!redactFields[d.field] }));
    return applyRedactions(m, choices);
  };

  const processLoop = async (b) => {
    setRunning(true);
    stopRef.current = false;
    let cur = b;
    try {
      while (cur.status === "processing" || cur.status === "queued") {
        if (stopRef.current) break;
        cur = await api("bulk.process", { batchId: cur.id });
        setBatch(cur);
        if (cur.items.some((i) => i.error === "rate_limited")) break;
      }
    } catch (e: any) {
      setErr(errorMessage(t, e));
    } finally {
      setRunning(false);
      loadHistory();
    }
  };

  const start = async () => {
    setErr("");
    try {
      const items = parsed.rows.map((r) => ({ row: r.row, message: redactRow(r.message), sender: redactFields.emails ? applyRedactions(r.sender, detectPersonalData(r.sender).map((d) => ({ ...d, redact: !!redactFields[d.field] }))) : r.sender }));
      const b = await api("bulk.create", { filename, items, outputLanguage: outLang, privacyConfirmed: true });
      setBatch(b);
      await processLoop(b);
    } catch (e: any) {
      setErr(errorMessage(t, e));
    }
  };

  const retry = async () => {
    setErr("");
    try {
      const b = await api("bulk.retry", { batchId: batch.id });
      setBatch(b);
      await processLoop(b);
    } catch (e: any) {
      setErr(errorMessage(t, e));
    }
  };

  const openBatch = async (id) => {
    setErr("");
    try {
      setBatch(await api("bulk.get", { batchId: id }));
      setParsed(null);
    } catch (e: any) {
      setErr(errorMessage(t, e));
    }
  };

  const exportResults = () => {
    const rows = batch.items.map((i) => [i.row, t(`bulk.item.${i.status}`), i.risk ? t(`risk.${i.risk}`) : "", i.error ? t(`errors.${i.error}`) : "", i.investigation_id || ""]);
    downloadBlob(`${(batch.filename || "batch").replace(/\.(csv|txt)$/i, "")}-results.csv`, toCsv(["row", "outcome", "risk", "error", "investigation_id"], rows), "text/csv;charset=utf-8");
  };

  const done = batch ? batch.items.filter((i) => i.status === "done").length : 0;
  const finished = batch ? batch.items.filter((i) => i.status !== "pending").length : 0;
  const failed = batch ? batch.items.filter((i) => i.status === "failed").length : 0;

  return (
    <div className="space-y-4">
      <h2 className="text-lg font-semibold text-navy-900">{t("business.tab.bulk")}</h2>
      <p className="text-sm text-slate-700">{t("bulk.hint", { max: BULK_LIMITS.maxRows, chars: BULK_LIMITS.maxMessageChars })}</p>
      <ErrorBox>{err}</ErrorBox>

      {can("bulk.run") && !batch && (
        <Card>
          <Field label={t("bulk.file")} hint={t("bulk.fileHint")} error={fileErr}>
            <input type="file" accept=".csv,.txt,text/csv,text/plain" onChange={onFile} />
          </Field>
          {parsed && (
            <div className="mt-4 space-y-4">
              <p className="text-sm text-slate-800" role="status">{t("bulk.parsed", { ok: parsed.rows.length, total: parsed.totalRecords, skipped: parsed.issues.length })}</p>
              {parsed.issues.length > 0 && (
                <details className="text-sm"><summary className="cursor-pointer font-medium">{t("bulk.issues")}</summary>
                  <ul className="mt-1 list-disc pl-5 text-xs text-slate-700">{parsed.issues.map((i) => <li key={i.row}>{t("bulk.row")} {i.row}: {t(`bulk.issue.${i.reason}`)}</li>)}</ul>
                </details>
              )}
              <div className="max-h-56 overflow-auto rounded-md border border-slate-200">
                <table className="w-full text-left text-xs">
                  <caption className="sr-only">{t("business.bulk.preview")}</caption>
                  <thead className="bg-slate-50 text-slate-700"><tr><th scope="col" className="px-2 py-1">{t("bulk.row")}</th><th scope="col" className="px-2 py-1">{t("investigate.label.sender")}</th><th scope="col" className="px-2 py-1">{t("bulk.afterRedaction")}</th></tr></thead>
                  <tbody className="divide-y divide-slate-100">
                    {parsed.rows.slice(0, 50).map((r) => (
                      <tr key={r.row}><td className="px-2 py-1">{r.row}</td><td className="px-2 py-1">{r.sender || "—"}</td><td className="px-2 py-1">{redactRow(r.message).slice(0, 120)}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <fieldset className="rounded-md border border-slate-200 p-3">
                <legend className="px-1 text-sm font-semibold">{t("bulk.privacyTitle")}</legend>
                <p className="mb-2 text-xs text-slate-700">{t("bulk.privacyHint")}</p>
                <div className="flex flex-wrap gap-3">
                  {FIELDS.map((f) => (
                    <label key={f} className="flex items-center gap-1.5 text-sm">
                      <input type="checkbox" checked={!!redactFields[f]} onChange={(e) => setRedactFields((x) => ({ ...x, [f]: e.target.checked }))} />
                      {t("bulk.redactField", { field: t(`privacy.field.${f}`), n: detections[f] || 0 })}
                    </label>
                  ))}
                </div>
              </fieldset>
              <Field label={t("investigate.label.outputLanguage")}>
                <select value={outLang} onChange={(e) => setOutLang(e.target.value)}>{LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.native}</option>)}</select>
              </Field>
              <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-0.5" checked={consent} onChange={(e) => setConsent(e.target.checked)} />{t("bulk.consent")}</label>
              <Btn disabled={!consent || parsed.rows.length === 0} onClick={start}>{t("business.bulk.process")} ({parsed.rows.length})</Btn>
            </div>
          )}
        </Card>
      )}

      {batch && (
        <Card title={`${batch.filename} · ${t(`bulk.status.${batch.status}`)}`}>
          <div aria-live="polite" className="text-sm text-slate-800">{t("bulk.progress", { done: finished, total: batch.items.length, ok: done, failed })}</div>
          <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-valuemin={0} aria-valuemax={batch.items.length} aria-valuenow={finished} aria-label={t("business.bulk.progress")}>
            <div className="h-full bg-teal-600" style={{ width: `${(finished / Math.max(1, batch.items.length)) * 100}%` }} />
          </div>
          <div className="mt-3 max-h-72 overflow-auto rounded-md border border-slate-200">
            <table className="w-full text-left text-xs">
              <caption className="sr-only">{t("business.bulk.results")}</caption>
              <thead className="bg-slate-50 text-slate-700"><tr><th scope="col" className="px-2 py-1">{t("bulk.row")}</th><th scope="col" className="px-2 py-1">{t("bulk.outcome")}</th><th scope="col" className="px-2 py-1">{t("report.risk")}</th><th scope="col" className="px-2 py-1"><span className="sr-only">{t("common.view")}</span></th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {batch.items.map((i) => (
                  <tr key={i.row}>
                    <td className="px-2 py-1">{i.row}</td>
                    <td className="px-2 py-1">{t(`bulk.item.${i.status}`)}{i.error && i.status !== "duplicate" ? ` — ${t(`errors.${i.error}`)}` : ""}</td>
                    <td className="px-2 py-1">{i.risk ? <RiskBadge risk={i.risk} t={t} /> : "—"}</td>
                    <td className="px-2 py-1">{i.investigation_id && <Link className="underline" to={`/business/investigations/${i.investigation_id}`}>{t("common.view")}</Link>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {running && <Btn variant="secondary" onClick={() => (stopRef.current = true)}>{t("bulk.pause")}</Btn>}
            {!running && (batch.status === "processing" || batch.status === "queued") && can("bulk.run") && <Btn onClick={() => processLoop(batch)}>{t("bulk.resume")}</Btn>}
            {!running && failed > 0 && can("bulk.run") && <Btn variant="secondary" onClick={retry}>{t("business.bulk.retry")}</Btn>}
            {can("reports.export") && <Btn variant="secondary" disabled={running} onClick={exportResults}>{t("business.bulk.export")}</Btn>}
            <Btn variant="ghost" disabled={running} onClick={() => { setBatch(null); setParsed(null); }}>{t("bulk.newUpload")}</Btn>
          </div>
        </Card>
      )}

      <Card title={t("bulk.previous")}>
        {history.length === 0 ? (
          <Empty>{t("business.noData")}</Empty>
        ) : (
          <ul className="divide-y divide-slate-100 text-sm">
            {history.map((b) => (
              <li key={b.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span>{b.filename} · {fmtDate(b.created_date, lang)} · {b.created_by_name}</span>
                <span className="text-xs text-slate-700">{t(`bulk.status.${b.status}`)} · {b.processed}/{b.total}</span>
                <Btn variant="ghost" onClick={() => openBatch(b.id)}>{t("common.view")}</Btn>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
