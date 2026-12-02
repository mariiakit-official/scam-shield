import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { DEFAULT_LANGUAGE, LANGUAGES, translate } from "@/lib/i18n";

export type Translate = (key: string, params?: Record<string, string | number>) => string;

interface LanguageValue {
  lang: string;
  changeLang: (code: string) => void;
  t: Translate;
  languages: typeof LANGUAGES;
}

const LanguageContext = createContext<LanguageValue | null>(null);
const STORAGE_KEY = "scamshield.lang";

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [lang, setLang] = useState<string>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved && LANGUAGES.some((l) => l.code === saved)) return saved;
    } catch {
      /* storage unavailable */
    }
    return DEFAULT_LANGUAGE;
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, lang);
      document.documentElement.lang = lang;
    } catch {
      /* ignore */
    }
  }, [lang]);

  const changeLang = useCallback((code: string) => setLang(code), []);
  const t = useCallback<Translate>((key, params) => translate(lang, key, params), [lang]);

  return <LanguageContext.Provider value={{ lang, changeLang, t, languages: LANGUAGES }}>{children}</LanguageContext.Provider>;
}

export function useLanguage(): LanguageValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) throw new Error("useLanguage must be used within LanguageProvider");
  return ctx;
}
