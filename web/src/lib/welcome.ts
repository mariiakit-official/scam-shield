// Living Shield welcome: shown once per browser session, only when someone opens the home page,
// and never when the in-app or system "reduce motion" setting is on.
export const INTRO_KEY = "scamshield.introSeen";

export function prefersReducedMotion(): boolean {
  if (typeof document !== "undefined" && document.documentElement.classList.contains("reduce-motion")) return true;
  try { if (localStorage.getItem("scamshield.reducedMotion") === "1") return true; } catch { /* storage unavailable */ }
  return typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
}

export function shouldShowIntro(): boolean {
  if (typeof window === "undefined") return false;
  if (window.location.pathname !== "/") return false;
  if (prefersReducedMotion()) return false;
  try { return sessionStorage.getItem(INTRO_KEY) !== "1"; } catch { return false; }
}

/** Shows the app again (index.html hides it behind the midnight background until the intro is decided). */
export function revealApp() {
  if (typeof document !== "undefined") document.documentElement.classList.remove("intro-pending");
}

export function markIntroSeen() {
  try { sessionStorage.setItem(INTRO_KEY, "1"); } catch { /* storage unavailable */ }
}
