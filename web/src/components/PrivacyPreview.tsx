import React, { useEffect, useMemo } from "react";
import { useLanguage } from "@/lib/LanguageContext";
import { detectPersonalData, defaultChoices, applyRedactions } from "@shared/redaction.ts";

export { applyRedactions };

/**
 * Privacy Preview: detects personal data in the text BEFORE anything is sent,
 * lets the user choose what to redact, shows the exact text that will be sent,
 * and requires explicit consent. Used by Personal and Business investigations.
 */
interface PrivacyPreviewProps {
  text: string;
  redactions: any[];
  setRedactions: React.Dispatch<React.SetStateAction<any[]>>;
  onAnalyze: () => void;
  onBack: () => void;
  consent: boolean;
  setConsent: (v: boolean) => void;
  analyzing: boolean;
  children?: React.ReactNode;
  analyzeLabel?: string;
}

export default function PrivacyPreview({ text, redactions, setRedactions, onAnalyze, onBack, consent, setConsent, analyzing, children, analyzeLabel }: PrivacyPreviewProps) {
  const { t } = useLanguage();
  const detected = useMemo(() => detectPersonalData(text), [text]);

  useEffect(() => {
    setRedactions(defaultChoices(detected));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);

  const toggle = (idx) => setRedactions((prev) => prev.map((r, i) => (i === idx ? { ...r, redact: !r.redact } : r)));
  const outgoing = applyRedactions(text, redactions);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold text-navy-900" tabIndex={-1} id="privacy-heading">
          {t("privacy.title")}
        </h2>
        <p className="mt-1 text-sm text-slate-700">{t("privacy.subtitle")}</p>
      </div>

      {redactions.length === 0 ? (
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700">{t("privacy.none")}</div>
      ) : (
        <div className="overflow-hidden rounded-lg border border-slate-200">
          <div className="border-b border-slate-200 bg-slate-50 px-4 py-2.5 text-sm font-medium text-slate-800">
            {t("privacy.detected")} ({redactions.length})
          </div>
          <ul className="divide-y divide-slate-100">
            {redactions.map((r, idx) => (
              <li key={`${r.field}-${r.value}`} className="flex items-center justify-between gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <span className="inline-block rounded bg-teal-50 px-1.5 py-0.5 text-[11px] font-medium uppercase tracking-wide text-teal-900">{t(`privacy.field.${r.field}`)}</span>
                  <code className="mt-1 block truncate font-mono text-xs text-slate-800" title={r.value}>
                    {r.value}
                  </code>
                </div>
                <button
                  type="button"
                  onClick={() => toggle(idx)}
                  aria-pressed={r.redact}
                  aria-label={`${r.redact ? t("privacy.redact") : t("privacy.keep")}: ${r.value}`}
                  className={
                    r.redact
                      ? "rounded-md bg-navy-900 px-3 py-1 text-xs font-medium text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
                      : "rounded-md border border-slate-400 bg-white px-3 py-1 text-xs font-medium text-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
                  }
                >
                  {r.redact ? t("privacy.redact") : t("privacy.keep")}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <details className="rounded-lg border border-slate-200 bg-white p-3 text-sm">
        <summary className="cursor-pointer font-medium text-slate-800">{t("privacy.preview")}</summary>
        <pre className="mt-2 max-h-48 overflow-auto whitespace-pre-wrap break-words rounded bg-slate-50 p-2 text-xs text-slate-800" data-testid="outgoing-text">{outgoing}</pre>
      </details>

      <div className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
        <p>{t("privacy.sendNote")}</p>
      </div>

      {children}

      <label className="flex items-start gap-3 rounded-lg border border-slate-200 bg-white p-4">
        <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 h-4 w-4 rounded border-slate-400 text-teal-700 focus:ring-teal-600" />
        <span className="text-sm text-slate-800">{t("privacy.consent")}</span>
      </label>

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-between">
        <button type="button" onClick={onBack} disabled={analyzing} className="inline-flex items-center justify-center rounded-md border border-slate-400 bg-white px-4 py-2.5 text-sm font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600">
          {t("privacy.btn.back")}
        </button>
        <button
          type="button"
          onClick={onAnalyze}
          disabled={analyzing || !consent}
          aria-busy={analyzing || undefined}
          className="inline-flex items-center justify-center rounded-md bg-gradient-to-r from-navy-900 to-teal-700 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
        >
          {analyzing ? t("analyzing.title") : analyzeLabel || t("privacy.btn.analyze")}
        </button>
      </div>
    </div>
  );
}
