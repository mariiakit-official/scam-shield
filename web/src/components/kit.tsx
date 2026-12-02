import React, { useId, type ButtonHTMLAttributes, type ReactElement, type ReactNode } from "react";
import type { Translate } from "@/lib/LanguageContext";
import { Loader2, AlertCircle, CheckCircle2 } from "lucide-react";

// Small accessible building blocks used across both workspaces.

type BtnVariant = "primary" | "secondary" | "danger" | "ghost";

export function Btn({
  busy = false,
  variant = "primary",
  className = "",
  children,
  disabled,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { busy?: boolean; variant?: BtnVariant | string }) {
  const styles: Record<string, string> = {
    primary: "theme-keep bg-gradient-to-r from-navy-900 to-teal-700 text-white hover:opacity-95",
    secondary: "border border-slate-300 bg-white text-slate-800 hover:bg-slate-50",
    danger: "bg-red-700 text-white hover:bg-red-800",
    ghost: "text-slate-700 hover:bg-slate-100",
  };
  return (
    <button
      type="button"
      {...rest}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      className={`inline-flex items-center justify-center gap-2 rounded-md px-4 py-2 text-sm font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 ${styles[variant]} ${className}`}
    >
      {busy && <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden="true" />}
      {children}
    </button>
  );
}

export function Field({
  label,
  hint,
  error,
  children,
  required,
}: {
  label: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  children: ReactElement<any>;
  required?: boolean;
}) {
  const id = useId();
  const hintId = hint ? `${id}-hint` : undefined;
  const errId = error ? `${id}-err` : undefined;
  const child = React.Children.only(children);
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium text-slate-800">
        {label}
        {required && <span aria-hidden="true" className="text-red-700"> *</span>}
      </label>
      {React.cloneElement(child, {
        id,
        "aria-describedby": [hintId, errId].filter(Boolean).join(" ") || undefined,
        "aria-invalid": error ? true : undefined,
        "aria-required": required || undefined,
        className: `mt-1 block w-full rounded-md border px-3 py-2 text-sm text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 ${error ? "border-red-600" : "border-slate-400"} ${child.props.className || ""}`,
      })}
      {hint && (
        <p id={hintId} className="mt-1 text-xs text-slate-600">
          {hint}
        </p>
      )}
      {error && (
        <p id={errId} className="mt-1 text-xs font-medium text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}

export function ErrorBox({ children }: { children?: ReactNode }) {
  if (!children) return null;
  return (
    <div role="alert" className="flex items-start gap-2 rounded-md border border-red-300 bg-red-50 p-3 text-sm text-red-800">
      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <span>{children}</span>
    </div>
  );
}

export function SuccessBox({ children }: { children?: ReactNode }) {
  if (!children) return null;
  return (
    <div role="status" className="flex items-start gap-2 rounded-md border border-emerald-300 bg-emerald-50 p-3 text-sm text-emerald-900">
      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <span>{children}</span>
    </div>
  );
}

export function Loading({ label }: { label?: ReactNode }) {
  return (
    <div role="status" className="flex items-center justify-center gap-2 py-10 text-sm text-slate-700">
      <Loader2 className="h-5 w-5 motion-safe:animate-spin text-teal-700" aria-hidden="true" />
      <span>{label}</span>
    </div>
  );
}

export function Empty({ children }: { children?: ReactNode }) {
  return <p className="rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-600">{children}</p>;
}

export function Card({ title, children, actions, className = "" }: { title?: ReactNode; children?: ReactNode; actions?: ReactNode; className?: string }) {
  return (
    <section className={`rounded-xl border border-slate-200 bg-white p-4 ${className}`}>
      {(title || actions) && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          {title && <h2 className="text-base font-semibold text-navy-900">{title}</h2>}
          {actions}
        </div>
      )}
      {children}
    </section>
  );
}

export const RISK_TEXT: Record<string, string> = {
  "Low Risk": "text-emerald-800 bg-emerald-50 border-emerald-300",
  "Medium Risk": "text-amber-900 bg-amber-50 border-amber-300",
  "High Risk": "text-red-800 bg-red-50 border-red-300",
  "Insufficient Evidence": "text-slate-800 bg-slate-100 border-slate-300",
};

export function RiskBadge({ risk, t }: { risk: string; t: Translate }) {
  return <span className={`inline-block whitespace-nowrap rounded-full border px-2 py-0.5 text-xs font-semibold ${RISK_TEXT[risk] || RISK_TEXT["Insufficient Evidence"]}`}>{t(`risk.${risk}`)}</span>;
}

export function downloadBlob(name: string, content: BlobPart | Blob, type?: string) {
  const blob = content instanceof Blob ? content : new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const fmtDate = (iso: string, lang?: string) => {
  try {
    return new Date(iso).toLocaleString(lang);
  } catch {
    return iso;
  }
};
