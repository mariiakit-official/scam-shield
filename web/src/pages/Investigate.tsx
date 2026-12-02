import Art from "@/components/brand/Art";
import React, { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useLanguage } from "@/lib/LanguageContext";
import { useAuth } from "@/lib/AuthContext";
import { LANGUAGES } from "@/lib/i18n";
import { personalApi, errorMessage } from "@/api/backend";
import PrivacyPreview, { applyRedactions } from "@/components/PrivacyPreview";
import InvestigationReport from "@/components/InvestigationReport";
import { ErrorBox } from "@/components/kit";
import { Loader2, FlaskConical, QrCode, LogIn } from "lucide-react";
import { DEMO_CASES } from "@/lib/demoCases";
import { decodeQrFromFile } from "@/lib/qr";

const MAX_LEN = 10000;
const STEPS = ["input", "privacy", "analyzing", "report"];

export default function Investigate() {
  const { t, lang } = useLanguage();
  const { isAuthenticated, navigateToLogin } = useAuth();
  const [step, setStep] = useState("input");
  const [message, setMessage] = useState("");
  const [sender, setSender] = useState("");
  const [outputLanguage, setOutputLanguage] = useState(lang);
  const [redactions, setRedactions] = useState<any[]>([]);
  const [consent, setConsent] = useState(false);
  const [saveToHistory, setSaveToHistory] = useState(false);
  const [storeText, setStoreText] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState("");
  const [qrNote, setQrNote] = useState("");
  const [report, setReport] = useState<any>(null);
  const [meta, setMeta] = useState<any>(null);
  const [demoMode, setDemoMode] = useState(false);
  const [demoCaseId, setDemoCaseId] = useState<any>(null);
  const runId = useRef(0);

  // Move focus to the heading of each new step (screen-reader & keyboard users).
  useEffect(() => {
    const id = step === "privacy" ? "privacy-heading" : step === "report" ? "report-heading" : step === "analyzing" ? "analyzing-heading" : null;
    if (id) document.getElementById(id)?.focus();
  }, [step]);

  const goPrivacy = () => {
    if (!message.trim()) return setError(t("investigate.error.empty"));
    if (message.length > MAX_LEN) return setError(t("investigate.error.tooLong"));
    if (!demoMode && !isAuthenticated) return setError(t("investigate.error.signin"));
    setError("");
    setConsent(false);
    setStep("privacy");
  };

  const loadDemoCase = (c) => {
    setMessage(c.message);
    setSender(c.sender);
    setDemoMode(true);
    setDemoCaseId(c.id);
    setReport(null);
    setError("");
  };

  const onQr = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setQrNote("");
    setError("");
    try {
      const text = await decodeQrFromFile(file);
      if (!text) return setError(t("qr.none"));
      setMessage((m) => (m ? `${m}\n\n[QR] ${text}` : `[QR] ${text}`));
      setQrNote(t("qr.added"));
    } catch (err: any) {
      setError(err?.message === "too_large" ? t("qr.tooLarge") : t("qr.failed"));
    }
  };

  const runAnalysis = async () => {
    if (analyzing) return;
    if (!consent) return setError(t("privacy.error.consent"));
    const myRun = ++runId.current;
    setError("");
    setAnalyzing(true);
    setStep("analyzing");
    if (demoMode) {
      const c = DEMO_CASES.find((d) => d.id === demoCaseId);
      await new Promise((r) => setTimeout(r, 600));
      if (myRun !== runId.current) return;
      setReport(c ? c.simulatedReport : null);
      setMeta({ simulated: true, outputLanguage, timestamp: new Date().toISOString(), demoLabel: t("demo.banner") });
      setAnalyzing(false);
      setStep("report");
      return;
    }
    try {
      const data = await personalApi("personal.analyze", {
        message: applyRedactions(message, redactions),
        sender,
        outputLanguage,
        privacyConfirmed: true,
        redactionsApplied: redactions.filter((r) => r.redact).map((r) => r.field),
        saveToHistory,
        storeMessageText: saveToHistory && storeText,
      });
      if (myRun !== runId.current) return; // cancelled
      setReport(data.report);
      setMeta(data.meta);
      setStep("report");
    } catch (e: any) {
      if (myRun !== runId.current) return;
      setError(errorMessage(t, e));
      setStep("privacy");
    } finally {
      if (myRun === runId.current) setAnalyzing(false);
    }
  };

  const cancel = () => {
    runId.current++;
    setAnalyzing(false);
    setStep("privacy");
  };

  const reset = () => {
    setStep("input");
    setReport(null);
    setMeta(null);
    setError("");
    setConsent(false);
  };

  const stepIndex = STEPS.indexOf(step);

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-navy-900">{t("investigate.title")}</h1>
        <p className="mt-1 text-sm text-slate-700">{t("investigate.subtitle")}</p>
      </div>
      {demoMode && (
        <div className="mb-4 flex items-center justify-between rounded-lg border border-amber-400 bg-amber-50 px-3 py-2 text-xs text-amber-950">
          <span className="flex items-center gap-1.5 font-medium">
            <FlaskConical className="h-3.5 w-3.5" aria-hidden="true" /> {t("demo.badge")}
          </span>
          <button type="button" onClick={() => { setDemoMode(false); setDemoCaseId(null); }} className="rounded font-medium underline focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-600">
            {t("demo.exit")}
          </button>
        </div>
      )}

      <ol className="mb-8 flex flex-wrap items-center gap-2 text-xs" aria-label={t("investigate.progress")}>
        {["investigate.step.input", "investigate.step.privacy", "investigate.step.analyzing", "investigate.step.report"].map((s, i) => (
          <li key={s} className="flex items-center gap-2" aria-current={i === stepIndex ? "step" : undefined}>
            <span className={i <= stepIndex ? "flex h-6 w-6 items-center justify-center rounded-full bg-teal-700 text-white" : "flex h-6 w-6 items-center justify-center rounded-full bg-slate-200 text-slate-700"} aria-hidden="true">
              {i + 1}
            </span>
            <span className={i === stepIndex ? "font-semibold text-navy-900" : "text-slate-700"}>{t(s)}</span>
          </li>
        ))}
      </ol>

      {error && (
        <div className="mb-4">
          <ErrorBox>
            {error}
            {!isAuthenticated && !demoMode && (
              <button type="button" onClick={navigateToLogin} className="ml-2 inline-flex items-center gap-1 font-semibold underline">
                <LogIn className="h-3.5 w-3.5" aria-hidden="true" /> {t("auth.signIn")}
              </button>
            )}
          </ErrorBox>
        </div>
      )}

      {step === "input" && (
        <div className="space-y-5 rounded-xl border border-slate-200 bg-white p-5">
          {!isAuthenticated && (
            <p className="rounded-md border border-sky-200 bg-sky-50 p-3 text-sm text-sky-950">
              {t("investigate.signinNotice")}{" "}
              <button type="button" onClick={navigateToLogin} className="font-semibold underline">{t("auth.signIn")}</button>{" · "}
              <Link to="/register" className="font-semibold underline">{t("auth.createAccount")}</Link>
            </p>
          )}
          <div id="demo" className="scroll-mt-24 rounded-lg border border-dashed border-slate-300 bg-slate-50 p-3">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
              <FlaskConical className="h-3.5 w-3.5 text-amber-700" aria-hidden="true" /> {t("demo.title")}
            </p>
            <p className="mt-0.5 text-xs text-slate-700">{t("demo.subtitle")}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {DEMO_CASES.map((c) => (
                <button key={c.id} type="button" onClick={() => loadDemoCase(c)} className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-800 hover:border-teal-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600">
                  {t(`demo.case.${c.id}`)}
                </button>
              ))}
            </div>
          </div>
          <div>
            <label htmlFor="message" className="block text-sm font-medium text-slate-800">{t("investigate.label.message")}</label>
            <textarea id="message" value={message} onChange={(e) => setMessage(e.target.value)} rows={8} maxLength={MAX_LEN} aria-describedby="message-count" placeholder={t("investigate.placeholder.message")} className="mt-1.5 block w-full rounded-md border border-slate-400 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600" />
            <p id="message-count" className="mt-1 text-right text-xs text-slate-600">{message.length} / {MAX_LEN}</p>
          </div>
          <div className="rounded-md border border-slate-200 p-3">
            <label htmlFor="qr" className="flex cursor-pointer items-center gap-2 text-sm font-medium text-slate-800">
              <QrCode className="h-4 w-4 text-teal-700" aria-hidden="true" /> {t("qr.label")}
            </label>
            <input id="qr" type="file" accept="image/png,image/jpeg,image/webp" onChange={onQr} aria-describedby="qr-hint" className="mt-2 block text-sm text-slate-700" />
            <p id="qr-hint" className="mt-1 text-xs text-slate-600">{t("qr.hint")}</p>
            {qrNote && <p role="status" className="mt-1 text-xs font-medium text-emerald-800">{qrNote}</p>}
          </div>
          <div>
            <label htmlFor="sender" className="block text-sm font-medium text-slate-800">{t("investigate.label.sender")}</label>
            <input id="sender" type="text" value={sender} onChange={(e) => setSender(e.target.value)} maxLength={320} placeholder={t("investigate.placeholder.sender")} className="mt-1.5 block w-full rounded-md border border-slate-400 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600" />
          </div>
          <div>
            <label htmlFor="outlang" className="block text-sm font-medium text-slate-800">{t("investigate.label.outputLanguage")}</label>
            <select id="outlang" value={outputLanguage} onChange={(e) => setOutputLanguage(e.target.value)} aria-describedby="outlang-help" className="mt-1.5 block w-full rounded-md border border-slate-400 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600">
              {LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>{l.native} ({l.label})</option>
              ))}
            </select>
            <p id="outlang-help" className="mt-1 text-xs text-slate-600">{t("investigate.help.outputLanguage")}</p>
          </div>
          <div className="flex justify-end">
            <button type="button" onClick={goPrivacy} className="inline-flex items-center justify-center rounded-md bg-gradient-to-r from-navy-900 to-teal-700 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:opacity-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600">
              {t("investigate.btn.next")}
            </button>
          </div>
        </div>
      )}

      {step === "privacy" && (
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <PrivacyPreview text={message} redactions={redactions} setRedactions={setRedactions} onAnalyze={runAnalysis} onBack={() => setStep("input")} consent={consent} setConsent={setConsent} analyzing={analyzing}>
            {!demoMode && isAuthenticated && (
              <fieldset className="space-y-2 rounded-lg border border-slate-200 p-4">
                <legend className="px-1 text-sm font-semibold text-slate-800">{t("history.consentTitle")}</legend>
                <label className="flex items-start gap-3 text-sm text-slate-800">
                  <input type="checkbox" checked={saveToHistory} onChange={(e) => { setSaveToHistory(e.target.checked); if (!e.target.checked) setStoreText(false); }} className="mt-0.5 h-4 w-4" />
                  <span>{t("history.saveConsent")}</span>
                </label>
                <label className={`flex items-start gap-3 text-sm ${saveToHistory ? "text-slate-800" : "text-slate-500"}`}>
                  <input type="checkbox" checked={storeText} disabled={!saveToHistory} onChange={(e) => setStoreText(e.target.checked)} className="mt-0.5 h-4 w-4" />
                  <span>{t("history.storeTextConsent")}</span>
                </label>
              </fieldset>
            )}
          </PrivacyPreview>
        </div>
      )}

      {step === "analyzing" && (
        <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-white p-12 text-center" role="status" aria-live="polite">
          <div className="shield-working"><Art name="shield" className="h-24 w-24" /></div>
          <h2 id="analyzing-heading" tabIndex={-1} className="mt-4 text-lg font-semibold text-navy-900">{t("analyzing.title")}</h2>
          <p className="mt-1 max-w-md text-sm text-slate-700">{t("analyzing.body")}</p>
          <p className="mt-1 max-w-md text-xs text-slate-600">{t("investigate.working")}</p>
          <button type="button" onClick={cancel} className="mt-5 rounded text-sm font-medium text-slate-700 underline focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600">
            {t("analyzing.cancel")}
          </button>
        </div>
      )}

      {step === "report" && (
        <>
          {meta?.savedId && <p role="status" className="mb-3 rounded-md bg-emerald-50 p-2 text-sm text-emerald-900">{t("history.saved")} <Link className="font-semibold underline" to="/history">{t("nav.history")}</Link></p>}
          <InvestigationReport report={report} meta={meta} onNew={reset} feedback={{ source: "personal", investigationId: meta?.savedId || undefined, message: applyRedactions(message, redactions), sender }} />
        </>
      )}
    </div>
  );
}
