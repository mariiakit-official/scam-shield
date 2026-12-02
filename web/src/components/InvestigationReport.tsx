import React, { useEffect, useState } from "react";
import { setReportContext } from "@/lib/assistantContext";
import Art from "@/components/brand/Art";
import RatingFeedback, { type FeedbackTarget } from "@/components/RatingFeedback";
import { Link } from "react-router-dom";
import { lessonForFinding } from "@/lib/academy";
import { useLanguage } from "@/lib/LanguageContext";
import { ShieldAlert, ShieldCheck, ShieldQuestion, AlertTriangle, CircleAlert, Download, RotateCcw, FileText, Link2, Bot } from "lucide-react";
import { downloadBlob } from "@/components/kit";
import ReadAloudButton from "@/components/ReadAloudButton";
import type { Report } from "@shared/engine.ts";

const RISK_STYLES: Record<string, { icon: any; [k: string]: any }> = {
  "Low Risk": { icon: ShieldCheck, ring: "border-emerald-300 bg-emerald-50", text: "text-emerald-800" },
  "Medium Risk": { icon: ShieldAlert, ring: "border-amber-300 bg-amber-50", text: "text-amber-900" },
  "High Risk": { icon: AlertTriangle, ring: "border-red-300 bg-red-50", text: "text-red-800" },
  "Insufficient Evidence": { icon: ShieldQuestion, ring: "border-slate-300 bg-slate-50", text: "text-slate-800" },
};

const SOURCE_STYLE = {
  message: "bg-slate-100 text-slate-800",
  sender: "bg-indigo-50 text-indigo-900",
  url_structure: "bg-sky-50 text-sky-900",
  reputation: "bg-red-50 text-red-900",
  ai: "bg-violet-50 text-violet-900",
};

function Section({ title, children, icon: Icon }: { title: React.ReactNode; children?: React.ReactNode; icon?: React.ElementType }) {
  return (
    <section className="reveal rounded-lg border border-slate-200 bg-white p-4">
      <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-slate-700">
        {Icon && <Icon className="h-4 w-4" aria-hidden="true" />}
        {title}
      </h3>
      <div className="text-sm text-slate-800">{children}</div>
    </section>
  );
}

/** Follow-up questions are answered from the report itself and the recovery guide (no extra AI call). */
function FollowUps({ report, t }) {
  const [open, setOpen] = useState<any>(null);
  const qs = [
    { k: "why", a: () => (report.findings?.length ? report.findings.map((f) => `${f.title}: ${f.explanation}`).join(" ") : t("followup.why.none")) },
    { k: "clicked", a: () => t("recovery.guidance.link") },
    { k: "shared", a: () => t("recovery.guidance.credentials") + " " + t("recovery.guidance.otp") },
    { k: "paid", a: () => t("recovery.guidance.money") },
    { k: "unknown", a: () => (report.unknowns?.length ? report.unknowns.join(" ") : t("followup.unknown.none")) },
  ];
  return (
    <Section title={t("followup.title")} icon={CircleAlert}>
      <div className="flex flex-wrap gap-2">
        {qs.map((q) => (
          <button
            key={q.k}
            type="button"
            aria-expanded={open === q.k}
            onClick={() => setOpen(open === q.k ? null : q.k)}
            className="rounded-full border border-slate-300 px-3 py-1 text-xs font-medium text-slate-800 hover:border-teal-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
          >
            {t(`followup.${q.k}`)}
          </button>
        ))}
      </div>
      <div aria-live="polite">{open && <p className="mt-3 rounded-md bg-slate-50 p-3">{qs.find((q) => q.k === open)?.a()}</p>}</div>
      <p className="mt-2 text-xs text-slate-600">{t("followup.note")}</p>
    </Section>
  );
}

export default function InvestigationReport({
  report,
  meta,
  onNew,
  extraActions,
  feedback,
}: {
  feedback?: FeedbackTarget;
  report: Report;
  meta?: Record<string, any>;
  onNew?: () => void;
  extraActions?: React.ReactNode;
}) {
  const { t } = useLanguage();
  const [pdfBusy, setPdfBusy] = useState(false);
  const [pdfErr, setPdfErr] = useState("");
  // Lets the "Ask ScamShield" chat answer "Why this rating?" about this report.
  useEffect(() => {
    if (!report) return;
    setReportContext({ risk: report.risk_category, summary: report.summary, findings: (report.findings || []).map((f) => `${f.title}: ${f.explanation}`), lessons: [...new Set((report.findings || []).map((f) => lessonForFinding(f.id)).filter(Boolean))] as string[] });
    return () => setReportContext(null);
  }, [report]);
  if (!report) return null;

  const riskKey = report.risk_category in RISK_STYLES ? report.risk_category : "Insufficient Evidence";
  const style = RISK_STYLES[riskKey];
  const RiskIcon = style.icon;
  const statusKey = ["Completed", "Partial Result", "Failed"].includes(report.investigation_status) ? report.investigation_status : "Failed";
  const findings = report.findings || (report.suspicious_indicators || []).map((s) => ({ title: s.indicator, explanation: s.explanation, evidence: s.evidence || [], source: s.source || "message" }));

  // Plain-text version of the key parts of the report, for the read-aloud button.
  const spokenReport = () => [
    `${t("report.risk")}: ${t(`risk.${riskKey}`)}.`,
    report.summary,
    findings.length ? `${t("report.findings")}: ${findings.map((f) => `${f.title}. ${f.explanation}`).join(" ")}` : "",
    report.recommended_actions?.length ? `${t("report.actions")}: ${report.recommended_actions.map((a, i) => `${i + 1}. ${a}`).join(" ")}` : "",
  ].filter(Boolean).join(" ");

  const exportJson = () => downloadBlob(`scamshield-report-${Date.now()}.json`, JSON.stringify({ report, meta }, null, 2), "application/json");
  const exportPdf = async () => {
    setPdfBusy(true);
    setPdfErr("");
    try {
      const { reportToPdf } = await import("@/lib/pdf");
      await reportToPdf(report, meta, t, `scamshield-report-${Date.now()}.pdf`);
    } catch {
      setPdfErr(t("errors.pdf"));
    } finally {
      setPdfBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="text-xl font-semibold text-navy-900" tabIndex={-1} id="report-heading">
          {t("report.title")}
        </h2>
        <div className="no-print flex flex-wrap gap-2">
          <ReadAloudButton getText={spokenReport} />
          {extraActions}
          <button type="button" onClick={exportJson} className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600">
            <Download className="h-4 w-4" aria-hidden="true" />
            {t("report.export")}
          </button>
          <button type="button" onClick={exportPdf} disabled={pdfBusy} aria-busy={pdfBusy || undefined} className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-60 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600">
            <FileText className="h-4 w-4" aria-hidden="true" />
            {pdfBusy ? t("common.working") : t("report.exportPdf")}
          </button>
          {onNew && (
            <button type="button" onClick={onNew} className="inline-flex items-center gap-1.5 rounded-md bg-gradient-to-r from-navy-900 to-teal-700 px-3 py-2 text-sm font-semibold text-white hover:opacity-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600">
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              {t("report.newInvestigation")}
            </button>
          )}
        </div>
      </div>
      {pdfErr && <p role="alert" className="text-sm text-red-700">{pdfErr}</p>}

      {meta?.simulated && (
        <div role="status" className="flex items-start gap-2 rounded-lg border border-amber-500 bg-amber-100 p-3 text-sm font-semibold text-amber-950">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{meta.demoLabel || t("demo.banner")}</span>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className={`flex items-center gap-3 rounded-lg border p-4 ${style.ring}`}>
          <RiskIcon className={`h-8 w-8 ${style.text}`} aria-hidden="true" />
          <div>
            <div className="text-xs font-medium uppercase tracking-wide text-slate-700">{t("report.risk")}</div>
            <div className={`text-lg font-bold ${style.text}`} data-testid="risk-category">{t(`risk.${riskKey}`)}</div>
          </div>
        </div>
        <div className="flex items-center gap-3 rounded-lg border border-slate-200 bg-white p-4">
          <CircleAlert className="h-8 w-8 text-slate-600" aria-hidden="true" />
          <div>
            <div className="text-xs font-medium uppercase tracking-wide text-slate-700">{t("report.status")}</div>
            <div className="text-lg font-bold text-slate-800">{t(`status.${statusKey}`)}</div>
          </div>
        </div>
      </div>

      {Array.isArray(report.recommended_actions) && report.recommended_actions.length > 0 && (
        <div className={`reveal rounded-xl border-2 p-4 ${riskKey === "High Risk" ? "border-red-300 bg-red-50" : riskKey === "Medium Risk" ? "border-amber-300 bg-amber-50" : "border-teal-200 bg-teal-50"}`}>
          <h3 className="text-sm font-bold uppercase tracking-wide text-navy-900">{t("report.nowTitle")}</h3>
          <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-slate-800">
            {report.recommended_actions.slice(0, 3).map((a, i) => <li key={i}>{a}</li>)}
          </ol>
        </div>
      )}
      {riskKey === "Low Risk" && (
        <p className="rounded-lg border border-slate-200 bg-white p-3 text-sm text-slate-700">{t("report.lowCaveat")}</p>
      )}

      {meta?.timestamp && (
        <p className="text-xs text-slate-600">
          {t("report.timestamp")}: {new Date(meta.timestamp).toLocaleString()}
          {report.engine_version ? ` · ${t("report.engine")} ${report.engine_version}` : ""}
        </p>
      )}

      <Section title={t("report.summary")}>
        <p>{report.summary}</p>
        {report.ai_summary && (
          <p className="mt-2 rounded-md bg-violet-50 p-2 text-violet-950">
            <Bot className="mr-1 inline h-4 w-4" aria-hidden="true" />
            <span className="font-medium">{t("report.aiSummary")}:</span> {report.ai_summary}
          </p>
        )}
      </Section>

      {findings.length > 0 && (
        <Section title={t("report.findings")} icon={ShieldAlert}>
          <ul className="space-y-3">
            {findings.map((f, i) => (
              <li key={i} className="border-l-2 border-amber-500 pl-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-slate-900">{f.title}</span>
                  <span className={`rounded px-1.5 py-0.5 text-[11px] font-medium ${SOURCE_STYLE[f.source] || SOURCE_STYLE.message}`}>{t(`report.source.${f.source}`)}</span>
                  {f.basis && <span className="rounded bg-white px-1.5 py-0.5 text-[11px] font-medium text-slate-700 ring-1 ring-slate-300">{t(`report.basis.${f.basis}`)}</span>}
                </div>
                <p className="mt-0.5 text-slate-700">{f.explanation}</p>
                {f.evidence?.length > 0 && (
                  <p className="mt-1 text-xs text-slate-700">
                    <span className="font-medium">{t("report.evidenceQuote")}:</span>{" "}
                    {f.evidence.map((e, j) => (
                      <q key={j} className="mr-1 break-all rounded bg-yellow-50 px-1 font-mono">{e}</q>
                    ))}
                  </p>
                )}
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-slate-600">{t("report.evidenceKey")}</p>
        </Section>
      )}

      {report.urls?.length > 0 && (
        <Section title={t("report.urls")} icon={Link2}>
          <p className="mb-2 text-xs text-slate-600">{t("report.urlsNote")}</p>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <caption className="sr-only">{t("report.urls")}</caption>
              <thead className="text-slate-700">
                <tr>
                  <th scope="col" className="py-1 pr-2">URL</th>
                  <th scope="col" className="py-1 pr-2">{t("report.domain")}</th>
                  <th scope="col" className="py-1 pr-2">{t("report.reputation")}</th>
                  <th scope="col" className="py-1">{t("report.warnings")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {report.urls.map((u, i) => (
                  <tr key={i}>
                    <td className="break-all py-1 pr-2 font-mono">{u.url}</td>
                    <td className="py-1 pr-2">{u.registrable}</td>
                    <td className="py-1 pr-2">{t(`report.rep.${u.reputation}`)}</td>
                    <td className="py-1">{u.warnings.filter((w) => w !== "url_defanged").length}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Section>
      )}

      {Array.isArray(report.tool_evidence) && report.tool_evidence.length > 0 && (
        <Section title={t("report.checks")} icon={ShieldCheck}>
          <ul className="space-y-2">
            {report.tool_evidence.map((e, i) => (
              <li key={i} className="flex flex-col gap-0.5 border-l-2 border-slate-300 pl-3">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="font-medium text-slate-900">{e.check}</span>
                  <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium uppercase text-slate-800">{t(`report.provenance.${e.status}`)}</span>
                </span>
                {e.detail && <span className="text-slate-700">{e.detail}</span>}
              </li>
            ))}
          </ul>
          {report.grounding && (report.grounding.ai_findings_removed > 0) && (
            <p className="mt-2 text-xs text-slate-700">{t("report.groundingRemoved", { n: report.grounding.ai_findings_removed })}</p>
          )}
        </Section>
      )}

      {Array.isArray(report.unknowns) && report.unknowns.length > 0 && (
        <Section title={t("report.unknowns")} icon={ShieldQuestion}>
          <ul className="list-disc space-y-1 pl-5 text-slate-700">
            {report.unknowns.map((u, i) => (
              <li key={i}>{u}</li>
            ))}
          </ul>
        </Section>
      )}

      {Array.isArray(report.recommended_actions) && report.recommended_actions.length > 0 && (
        <Section title={t("report.actions")} icon={CircleAlert}>
          <ol className="space-y-2">
            {report.recommended_actions.map((a, i) => (
              <li key={i} className="flex gap-2">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-teal-100 text-xs font-bold text-teal-900" aria-hidden="true">
                  {i + 1}
                </span>
                <span className="text-slate-800">{a}</span>
              </li>
            ))}
          </ol>
        </Section>
      )}

      {report.educational_guidance && (
        <Section title={t("report.education")} icon={ShieldCheck}>
          <p>{report.educational_guidance}</p>
        </Section>
      )}

      <Section title={t("report.academyTitle")}>
        <div className="grid gap-3 sm:grid-cols-2">
          {([...new Set((report.findings || []).filter((f) => f.evidence?.length).map((f) => lessonForFinding(f.id)).filter(Boolean))] as string[]).map((id) => (
            <Link key={id} to={`/learn#${id}`} target="_blank" rel="noopener noreferrer" className="lift flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-3 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600">
              <Art name={id as any} className="h-12 w-12 shrink-0" />
              <span className="text-sm font-semibold text-teal-800 underline underline-offset-2">{t(`learn.method.${id}`)}</span>
            </Link>
          ))}
        </div>
        <div className="mt-3 flex flex-wrap gap-4 text-sm">
          <Link to="/learn" target="_blank" rel="noopener noreferrer" className="underline text-teal-800">{t("academy.title")}</Link>
          <Link to="/recovery" target="_blank" rel="noopener noreferrer" className="underline text-teal-800">{t("academy.recovery")}</Link>
        </div>
      </Section>
      {!meta?.simulated && <RatingFeedback key={`${feedback?.investigationId ?? ""}${meta?.timestamp ?? ""}`} report={report} target={feedback ?? { source: "personal" }} />}
      <FollowUps report={report} t={t} />

      <p className="rounded-lg bg-slate-100 p-3 text-xs text-slate-700">{t("report.disclaimer")}</p>
    </div>
  );
}
