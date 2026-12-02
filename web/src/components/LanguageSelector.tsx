import React, { useState, useRef, useEffect } from "react";
import { Globe, Check, ChevronDown } from "lucide-react";
import { useLanguage } from "@/lib/LanguageContext";

export default function LanguageSelector({ compact = false }) {
  const { lang, changeLang, languages, t } = useLanguage();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function onClick(e) {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    }
    function onKey(e) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  const current = languages.find((l) => l.code === lang) || languages[0];

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`${current.native} (${current.code.toUpperCase()}) · ${t("nav.language")}`}
        className={
          compact
            ? "inline-flex items-center gap-1 rounded-md px-2 py-1.5 text-sm sm:gap-1.5 sm:px-2.5 font-medium text-slate-700 hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
            : "inline-flex items-center gap-2 rounded-md border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:border-teal-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
        }
      >
        <Globe className="h-4 w-4 text-teal-600" aria-hidden="true" />
        {compact ? (
          <>
            {/* Phones: short code so the header fits; the full name is in the label. */}
            <span className="hidden sm:inline">{current.native}</span>
            <span className="sm:hidden">{current.code.toUpperCase()}</span>
          </>
        ) : (
          <span>{current.native}</span>
        )}
        <ChevronDown className={`h-3.5 w-3.5 text-slate-400 ${compact ? "hidden min-[400px]:block" : ""}`} aria-hidden="true" />
      </button>
      {open && (
        <ul
          role="listbox"
          aria-label={t("nav.language")}
          className="absolute right-0 z-50 mt-2 w-48 overflow-hidden rounded-lg border border-slate-200 bg-white py-1 shadow-lg"
        >
          {languages.map((l) => (
            <li key={l.code}>
              <button
                type="button"
                role="option"
                aria-selected={l.code === lang}
                onClick={() => {
                  changeLang(l.code);
                  setOpen(false);
                }}
                className="flex w-full items-center justify-between px-3 py-2 text-left text-sm hover:bg-slate-50 focus:outline-none focus-visible:bg-slate-50"
              >
                <span>
                  <span className="font-medium text-slate-800">{l.native}</span>
                  <span className="ml-2 text-xs text-slate-400">{l.label}</span>
                </span>
                {l.code === lang && <Check className="h-4 w-4 text-teal-600" aria-hidden="true" />}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}