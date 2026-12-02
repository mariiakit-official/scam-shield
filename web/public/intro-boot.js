// Living Shield intro: decided before the first paint, so the home page never flashes before the logo.
// Loaded as a file (not inline) because the Content-Security-Policy allows only scripts from this site.
(function () {
  try {
    var reduce = (window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches) ||
      localStorage.getItem("scamshield.reducedMotion") === "1";
    if (location.pathname === "/" && sessionStorage.getItem("scamshield.introSeen") !== "1" && !reduce) {
      document.documentElement.classList.add("intro-pending");
      setTimeout(function () { document.documentElement.classList.remove("intro-pending"); }, 8000); // safety net
    }
  } catch (e) { /* storage blocked: just show the page */ }
})();
