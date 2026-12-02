import React from "react";
import { Sun, Moon, Contrast, Monitor, Type, AArrowDown, AArrowUp } from "lucide-react";
import { Popover, PopoverTrigger, PopoverContent } from "@/components/ui/popover";
import { useLanguage } from "@/lib/LanguageContext";
import { useDisplayPrefs, THEMES, TEXT_SIZE } from "@/lib/display";

const THEME_ICONS = { system: Monitor, light: Sun, dark: Moon, contrast: Contrast };
const focusRing = "focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600";

/** Header button that opens a small panel: text size and color theme. */
export function DisplayQuickControls({ className = "" }) {
  const { t } = useLanguage();
  const { theme, setTheme, textSize, biggerText, smallerText, resetText } = useDisplayPrefs();
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button type="button" aria-label={t("display.title")} title={t("display.title")}
          className={`h-9 w-9 items-center justify-center rounded-md border border-slate-200 text-slate-700 hover:bg-slate-100 ${focusRing} ${className}`}>
          <Type className="h-4 w-4" aria-hidden="true" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-64 border-slate-200 bg-white text-slate-800">
        <p className="text-sm font-semibold text-navy-900" id="quick-text-size">{t("display.textSize")}</p>
        <div className="mt-2 flex items-center gap-2" role="group" aria-labelledby="quick-text-size">
          <button type="button" onClick={smallerText} disabled={textSize <= TEXT_SIZE.min} aria-label={t("display.textSmaller")}
            className={`inline-flex h-9 w-9 items-center justify-center rounded-md border border-slate-300 hover:bg-slate-50 disabled:opacity-40 ${focusRing}`}>
            <AArrowDown className="h-4 w-4" aria-hidden="true" />
          </button>
          <output className="w-12 text-center text-sm font-semibold" aria-live="polite">{textSize}%</output>
          <button type="button" onClick={biggerText} disabled={textSize >= TEXT_SIZE.max} aria-label={t("display.textBigger")}
            className={`inline-flex h-9 w-9 items-center justify-center rounded-md border border-slate-300 hover:bg-slate-50 disabled:opacity-40 ${focusRing}`}>
            <AArrowUp className="h-4 w-4" aria-hidden="true" />
          </button>
          <button type="button" onClick={resetText} disabled={textSize === TEXT_SIZE.default} aria-label={t("display.textReset")} title={t("display.textReset")}
            className={`ml-auto rounded-md px-2 py-1 text-xs font-medium text-teal-700 hover:underline disabled:opacity-40 ${focusRing}`}>100%</button>
        </div>
        <fieldset className="mt-4">
          <legend className="text-sm font-semibold text-navy-900">{t("display.theme")}</legend>
          <div className="mt-2 grid grid-cols-2 gap-1.5">
            {THEMES.map((key) => {
              const Icon = THEME_ICONS[key];
              const checked = theme === key;
              return (
                <label key={key} className={`flex cursor-pointer items-center gap-1.5 rounded-md border px-2 py-1.5 text-xs font-medium focus-within:ring-2 focus-within:ring-teal-600 ${
                  checked ? "border-navy-900 bg-navy-900 text-white" : "border-slate-300 hover:bg-slate-50"}`}>
                  <input type="radio" name="quick-theme" value={key} checked={checked} onChange={() => setTheme(key)} className="sr-only" />
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  {t(`display.theme.${key}`)}
                </label>
              );
            })}
          </div>
        </fieldset>
      </PopoverContent>
    </Popover>
  );
}

/** Full "Display" section for the Settings page. */
export function DisplaySettingsSection() {
  const { t } = useLanguage();
  const { theme, setTheme, textSize, biggerText, smallerText, resetText } = useDisplayPrefs();
  return (
    <section className="mt-4 rounded-xl border border-slate-200 bg-white p-5">
      <div className="flex items-start gap-3">
        <Type className="h-5 w-5 mt-0.5 text-teal-600" aria-hidden="true" />
        <div className="flex-1">
          <h2 className="font-semibold text-navy-900">{t("display.title")}</h2>
          <p className="mt-0.5 text-sm text-slate-700">{t("display.desc")}</p>

          <fieldset className="mt-4">
            <legend className="text-sm font-medium text-slate-800">{t("display.theme")}</legend>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              {THEMES.map((key) => {
                const Icon = THEME_ICONS[key];
                const checked = theme === key;
                return (
                  <label key={key}
                    className={`flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm font-medium focus-within:ring-2 focus-within:ring-teal-600 ${
                      checked ? "border-navy-900 bg-navy-900 text-white" : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"}`}>
                    <input type="radio" name="theme" value={key} checked={checked} onChange={() => setTheme(key)} className="sr-only" />
                    <Icon className="h-4 w-4" aria-hidden="true" />
                    {t(`display.theme.${key}`)}
                  </label>
                );
              })}
            </div>
          </fieldset>

          <div className="mt-5">
            <p className="text-sm font-medium text-slate-800" id="text-size-label">{t("display.textSize")}</p>
            <div className="mt-2 flex flex-wrap items-center gap-2" role="group" aria-labelledby="text-size-label">
              <button type="button" onClick={smallerText} disabled={textSize <= TEXT_SIZE.min} 
                className={`rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-40 ${focusRing}`}><span aria-hidden="true">A−</span><span className="sr-only">{t("display.textSmaller")}</span></button>
              <output className="min-w-[4rem] text-center text-sm font-semibold text-slate-900" aria-live="polite">{textSize}%</output>
              <button type="button" onClick={biggerText} disabled={textSize >= TEXT_SIZE.max} 
                className={`rounded-md border border-slate-300 bg-white px-3 py-1.5 text-base font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-40 ${focusRing}`}><span aria-hidden="true">A+</span><span className="sr-only">{t("display.textBigger")}</span></button>
              <button type="button" onClick={resetText} disabled={textSize === TEXT_SIZE.default}
                className={`rounded-md px-3 py-1.5 text-sm font-medium text-teal-700 underline-offset-2 hover:underline disabled:opacity-40 ${focusRing}`}>{t("display.textReset")}</button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
