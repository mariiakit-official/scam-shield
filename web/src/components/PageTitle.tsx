import { useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";
import { useLanguage } from "@/lib/LanguageContext";
import { focusMain } from "@/components/KeyboardShortcuts";

const APP = "Scam Shield AI";

/**
 * Gives every page its own browser-tab title, built from the page's main heading (WCAG 2.4.2),
 * and after moving to another page puts keyboard focus on that heading, so keyboard and screen reader
 * users start at the top of the new page instead of somewhere in the old menu.
 */
export default function PageTitle() {
  const { pathname, hash } = useLocation();
  const { t, lang } = useLanguage();
  const first = useRef(true);

  useEffect(() => {
    const update = () => {
      const h1 = document.querySelector("h1")?.textContent?.replace(/\s+/g, " ").trim() || "";
      let section = "";
      if (pathname === "/business") section = t("business.title");
      else if (pathname.startsWith("/business/")) section = document.querySelector("main h2")?.textContent?.replace(/\s+/g, " ").trim() || "";
      const parts = [...new Set([section, h1, APP].filter(Boolean))];
      const title = parts.join(" – ");
      if (document.title !== title) document.title = title;
    };
    update();
    const root = document.getElementById("root");
    if (!root) return;
    const mo = new MutationObserver(update);
    mo.observe(root, { childList: true, subtree: true, characterData: true });
    return () => mo.disconnect();
  }, [pathname, lang, t]);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (hash) return; // links to a spot on the page handle their own scrolling
    const id = window.setTimeout(() => {
      // Don't steal focus if the page already put it somewhere on purpose (e.g. a form field).
      const active = document.activeElement;
      if (active && active !== document.body && document.getElementById("main")?.contains(active)) return;
      focusMain();
    }, 60);
    return () => window.clearTimeout(id);
  }, [pathname, hash]);

  return null;
}
