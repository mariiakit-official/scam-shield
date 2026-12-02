import { useEffect, useRef, useState } from "react";
import { useLanguage } from "@/lib/LanguageContext";
import { shouldShowIntro, markIntroSeen, revealApp } from "@/lib/welcome";
import Art from "@/components/brand/Art";

const SHOW_MS = 3000; // change this number (milliseconds) to make the intro longer or shorter
const FADE_MS = 300;

/** Short branded intro (~3 s). The page is already loaded underneath, so nothing is blocked. */
export default function WelcomeIntro() {
  const { t } = useLanguage();
  // Decided once, when the app first loads: switching language or theme does not replay it.
  const [phase, setPhase] = useState<"show" | "leaving" | "gone">(() => (shouldShowIntro() ? "show" : "gone"));
  const timers = useRef<number[]>([]);

  const leave = () => {
    markIntroSeen();
    setPhase((p) => (p === "gone" ? p : "leaving"));
    timers.current.push(window.setTimeout(() => setPhase("gone"), FADE_MS));
  };

  useEffect(() => {
    if (phase !== "show") return;
    markIntroSeen();
    timers.current.push(window.setTimeout(leave, SHOW_MS));
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") leave(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  // The page underneath becomes visible as the intro starts fading out (or at once if there is no intro).
  useEffect(() => { if (phase !== "show") revealApp(); }, [phase]);

  if (phase === "gone") return null;
  return (
    <div className={`welcome-intro theme-keep ${phase === "leaving" ? "welcome-leave" : ""}`} onClick={leave}>
      <div className="welcome-net" aria-hidden="true" />
      <div className="welcome-content" aria-hidden="true">
        <div className="welcome-shield"><Art name="shield" className="h-32 w-32 sm:h-40 sm:w-40" /></div>
        <p className="welcome-name">ScamShield AI</p>
        <p className="welcome-slogan">{t("brand.slogan")}</p>
        <p className="welcome-pillars">{t("brand.pillars")}</p>
      </div>
      <button type="button" className="welcome-skip" onClick={(e) => { e.stopPropagation(); leave(); }}>
        {t("intro.skip")}
      </button>
    </div>
  );
}
