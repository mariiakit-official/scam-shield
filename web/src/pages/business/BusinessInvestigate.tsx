import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useLanguage } from "@/lib/LanguageContext";
import { useBusiness } from "@/lib/BusinessContext";
import { LANGUAGES } from "@/lib/i18n";
import { errorMessage } from "@/api/backend";
import PrivacyPreview, { applyRedactions } from "@/components/PrivacyPreview";
import InvestigationReport from "@/components/InvestigationReport";
import { Btn, Empty, ErrorBox, Field, Loading, SuccessBox } from "@/components/kit";

// Same shared engine as Personal mode (server-side), same Privacy Preview step.
export default function BusinessInvestigate() {
  const { t, lang } = useLanguage();
  const { api, can, activeOrg } = useBusiness();
  const nav = useNavigate();
  const [step, setStep] = useState("input");
  const [message, setMessage] = useState("");
  const [sender, setSender] = useState("");
  const [outLang, setOutLang] = useState(lang);
  const [redactions, setRedactions] = useState<any[]>([]);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [rec, setRec] = useState<any>(null);
  const [err, setErr] = useState("");
  const [fieldErr, setFieldErr] = useState("");

  useEffect(() => {
    if (step === "privacy") document.getElementById("privacy-heading")?.focus();
    if (step === "report") document.getElementById("report-heading")?.focus();
  }, [step]);

  if (!can("investigations.create")) return <Empty>{t("errors.forbidden")}</Empty>;

  const next = () => {
    if (!message.trim()) return setFieldErr(t("investigate.error.empty"));
    if (message.length > 10000) return setFieldErr(t("investigate.error.tooLong"));
    setFieldErr("");
    setConsent(false);
    setStep("privacy");
  };

  const run = async () => {
    if (busy) return;
    setBusy(true);
    setErr("");
    setStep("analyzing");
    try {
      const r = await api("investigations.analyze", { message: applyRedactions(message, redactions), sender, outputLanguage: outLang, privacyConfirmed: true });
      setRec(r);
      setStep("report");
    } catch (e: any) {
      setErr(errorMessage(t, e));
      setStep("privacy");
    } finally {
      setBusy(false);
    }
  };

  const reset = () => {
    setRec(null);
    setMessage("");
    setSender("");
    setStep("input");
  };

  return (
    <div className="space-y-4">
      <h2 className="text-lg font-semibold text-navy-900">{t("business.newInvestigation")}</h2>
      <ErrorBox>{err}</ErrorBox>
      {step === "input" && (
        <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-5">
          <Field label={t("investigate.label.message")} required error={fieldErr} hint={`${message.length}/10000`}>
            <textarea value={message} onChange={(e) => setMessage(e.target.value)} rows={6} maxLength={10000} />
          </Field>
          <Field label={t("investigate.label.sender")}>
            <input value={sender} onChange={(e) => setSender(e.target.value)} maxLength={320} />
          </Field>
          <Field label={t("investigate.label.outputLanguage")}>
            <select value={outLang} onChange={(e) => setOutLang(e.target.value)}>
              {LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.native}</option>)}
            </select>
          </Field>
          <Btn onClick={next}>{t("investigate.btn.next")}</Btn>
        </div>
      )}
      {step === "privacy" && (
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="mb-4 rounded-md bg-slate-50 p-2 text-xs text-slate-700">{t("business.privacyOrgNote")}</p>
          <PrivacyPreview text={message} redactions={redactions} setRedactions={setRedactions} consent={consent} setConsent={setConsent} onBack={() => setStep("input")} onAnalyze={run} analyzing={busy} analyzeLabel={t("business.run")} />
        </div>
      )}
      {step === "analyzing" && <Loading label={t("analyzing.title")} />}
      {step === "report" && rec && (
        <>
          <SuccessBox>{t("business.saved")}</SuccessBox>
          <InvestigationReport
            report={rec.report}
            feedback={{ source: "business", orgId: activeOrg?.id, investigationId: rec.id, message: rec.message_stored ? rec.message : undefined, sender: rec.sender }}
            meta={{ timestamp: rec.created_date }}
            onNew={reset}
            extraActions={
              can("cases.create") && (
                <Btn variant="secondary" onClick={() => nav(`/business/cases?new=1&investigationId=${rec.id}`)}>{t("business.case.createFrom")}</Btn>
              )
            }
          />
        </>
      )}
    </div>
  );
}
