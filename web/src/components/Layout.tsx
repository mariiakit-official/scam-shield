import { useEffect, useRef, useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { ShieldCheck, Menu, X, Home, Search, BookOpen, Info, Building2, Settings as SettingsIcon, History as HistoryIcon, LifeBuoy, LogIn, LogOut, ThumbsUp } from "lucide-react";
import { useAuth } from "@/lib/AuthContext";
import { useLanguage } from "@/lib/LanguageContext";
import LanguageSelector from "@/components/LanguageSelector";
import { DisplayQuickControls } from "@/components/DisplayControls";
import { ReadPageButton } from "@/components/ReadPageButton";
import { stopSpeaking } from "@/lib/speech";
import { openShortcutsHelp } from "@/lib/shortcuts";
import AssistantChat from "@/components/AssistantChat";
import { request } from "@/api/backend";

const SIDEBAR_KEY = "scamshield.sidebarOpen";
const DESKTOP = "(min-width: 1024px)";
const isDesktop = () => typeof window !== "undefined" && !!window.matchMedia && window.matchMedia(DESKTOP).matches;
const savedOpen = () => {
  try { return localStorage.getItem(SIDEBAR_KEY) !== "false"; } catch { return true; }
};

export default function Layout() {
  const { t } = useLanguage();
  const { user, isAuthenticated, logout, navigateToLogin } = useAuth();
  // Big screens: the side menu starts open (and remembers if you closed it). Phones: it starts closed.
  const [desktop, setDesktop] = useState(isDesktop);
  const [open, setOpen] = useState(() => isDesktop() && savedOpen());
  const location = useLocation();
  const menuButton = useRef<HTMLButtonElement>(null);
  const sideNav = useRef<HTMLElement>(null);
  const returnFocus = useRef(false);

  // Switching between phone and computer size (or zooming): use that size's default.
  useEffect(() => {
    if (!window.matchMedia) return;
    const mq = window.matchMedia(DESKTOP);
    const onChange = () => { setDesktop(mq.matches); setOpen(mq.matches && savedOpen()); };
    mq.addEventListener?.("change", onChange);
    return () => mq.removeEventListener?.("change", onChange);
  }, []);

  // Leaving a page: close the phone menu and stop reading the old page aloud.
  useEffect(() => {
    if (!isDesktop()) setOpen(false);
    stopSpeaking();
  }, [location.pathname]);

  const openMenu = () => {
    setOpen(true);
    if (isDesktop()) { try { localStorage.setItem(SIDEBAR_KEY, "true"); } catch { /* storage unavailable */ } }
  };
  const closeMenu = (focusMenuButton = true) => {
    setOpen(false);
    returnFocus.current = focusMenuButton;
    if (isDesktop()) { try { localStorage.setItem(SIDEBAR_KEY, "false"); } catch { /* storage unavailable */ } }
  };

  // After closing, put focus back on the Menu button so keyboard users are not lost.
  useEffect(() => {
    if (!open && returnFocus.current) {
      returnFocus.current = false;
      menuButton.current?.focus();
    }
  }, [open]);

  // Phone menu: focus moves into it when it opens; Esc closes it and returns focus to the Menu button.
  useEffect(() => {
    if (!open || desktop) return;
    sideNav.current?.querySelector<HTMLElement>("a, button")?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") closeMenu(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, desktop]);

  // App owner (FEEDBACK_ADMINS) also gets the rating-feedback results page.
  const [feedbackAdmin, setFeedbackAdmin] = useState(false);
  useEffect(() => {
    if (!isAuthenticated) { setFeedbackAdmin(false); return; }
    request<{ data: { admin: boolean } }>("POST", "/api/feedback", { action: "whoami" }).then((r) => setFeedbackAdmin(!!r.data?.admin)).catch(() => setFeedbackAdmin(false));
  }, [isAuthenticated, user?.id]);

  const navGroups = [
    { label: t("nav.group.main"), items: [
      { to: "/", label: t("nav.home"), icon: Home, end: true },
      { to: "/investigate", label: t("nav.investigate"), icon: Search },
      { to: "/history", label: t("nav.history"), icon: HistoryIcon },
    ] },
    { label: t("nav.group.learn"), items: [
      { to: "/learn", label: t("nav.learn"), icon: BookOpen },
      { to: "/recovery", label: t("academy.recoveryNav"), icon: LifeBuoy },
    ] },
    { label: t("nav.group.workspace"), items: [
      { to: "/business", label: t("nav.business"), icon: Building2 },
      { to: "/about", label: t("nav.about"), icon: Info },
      { to: "/settings", label: t("nav.settings"), icon: SettingsIcon },
      ...(feedbackAdmin ? [{ to: "/feedback", label: t("fbadmin.title"), icon: ThumbsUp }] : []),
    ] },
  ];


  const logo = (
    <Link to="/" className="flex shrink-0 items-center gap-2 rounded-md focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500">
      <span className="theme-keep flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-navy-900 to-teal-600">
        <ShieldCheck className="h-5 w-5 text-white" aria-hidden="true" />
      </span>
      <span className="flex flex-col leading-none">
        <span className="text-base font-semibold tracking-tight text-navy-900">{t("app.name")}</span>
        <span className="text-[11px] text-slate-600">{location.pathname.startsWith("/business") ? t("mode.business") : t("mode.personal")}</span>
      </span>
    </Link>
  );

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-800">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-20 focus:z-[60] focus:rounded-md focus:bg-navy-900 focus:px-4 focus:py-2 focus:text-white"
      >
        {t("nav.skip")}
      </a>

      {open && !desktop && (
        <div className="fixed inset-0 z-40 bg-slate-900/40" aria-hidden="true" onClick={() => closeMenu()} />
      )}

      {open && (
        <nav
          ref={sideNav}
          id="mobile-menu"
          aria-label={t("nav.primary")}
          className="fixed inset-y-0 left-0 z-50 flex w-72 max-w-[85vw] flex-col overflow-y-auto border-r border-slate-200 bg-white shadow-xl lg:sticky lg:top-0 lg:z-30 lg:h-screen lg:w-64 lg:shrink-0 lg:shadow-none"
        >
          <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-3 py-3">
            {logo}
            <button
              type="button"
              onClick={() => closeMenu()}
              aria-label={t("nav.closeMenu")}
              title={t("nav.closeMenu")}
              className="inline-flex items-center justify-center rounded-md p-2 text-slate-600 hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
          <div className="flex-1 px-2 py-2">
          {navGroups.map((group) => (
          <div key={group.label} className="py-2">
          <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-600">{group.label}</p>
          <ul className="space-y-0.5">
            {group.items.map((item) => (
              <li key={item.to}>
                <NavLink
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    `flex items-center gap-3 rounded-md px-3 py-2.5 text-sm font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 ${
                      isActive ? "bg-teal-50 text-teal-700" : "text-slate-700 hover:bg-slate-100 hover:text-slate-900"
                    }`
                  }
                >
                  <item.icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  {item.label}
                </NavLink>
              </li>
            ))}
          </ul>
          </div>
          ))}
          </div>
          <div className="border-t border-slate-200 px-2 py-3 sm:hidden">
            {isAuthenticated ? (
              <button type="button" onClick={() => logout(true)} className="flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500">
                <LogOut className="h-4 w-4" aria-hidden="true" /> {t("auth.signOut")}
              </button>
            ) : (
              <button type="button" onClick={navigateToLogin} className="flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500">
                <LogIn className="h-4 w-4" aria-hidden="true" /> {t("auth.signIn")}
              </button>
            )}
          </div>
        </nav>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
      <header className="site-header sticky top-0 z-30 border-b border-slate-200 bg-white/90 backdrop-blur">
        <div className="flex min-h-16 flex-wrap items-center gap-x-2 gap-y-1 px-3 py-2 sm:px-4">
          {!open && (
            <button
              ref={menuButton}
              type="button"
              aria-controls="mobile-menu"
              aria-expanded={false}
              aria-label={t("nav.menu")}
              title={t("nav.menu")}
              onClick={openMenu}
              className="inline-flex items-center justify-center rounded-md p-2 text-slate-600 hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>
          )}
          {(!open || !desktop) && logo}

          <div className="ml-auto flex flex-wrap items-center justify-end gap-1 sm:gap-2">
            <div className="hidden items-center rounded-md border border-slate-200 p-0.5 sm:flex" role="group" aria-label={t("nav.workspace")}>
              <Link to="/" aria-current={!location.pathname.startsWith("/business") ? "page" : undefined} className={`rounded px-2.5 py-1 text-xs font-medium ${location.pathname.startsWith("/business") ? "text-slate-700" : "bg-navy-900 text-white"}`}>{t("business.mode.personal")}</Link>
              <Link to="/business" aria-current={location.pathname.startsWith("/business") ? "page" : undefined} className={`rounded px-2.5 py-1 text-xs font-medium ${location.pathname.startsWith("/business") ? "bg-navy-900 text-white" : "text-slate-700"}`}>{t("business.mode.business")}</Link>
            </div>
            <ReadPageButton className="inline-flex" />
            <DisplayQuickControls className="inline-flex" />
            <LanguageSelector compact />
            {isAuthenticated ? (
              <button type="button" onClick={() => logout(true)} className="hidden items-center gap-1.5 rounded-md px-2.5 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 sm:inline-flex" title={user?.email}>
                <LogOut className="h-4 w-4" aria-hidden="true" /> {t("auth.signOut")}
              </button>
            ) : (
              <button type="button" onClick={navigateToLogin} className="hidden items-center gap-1.5 rounded-md px-2.5 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 sm:inline-flex">
                <LogIn className="h-4 w-4" aria-hidden="true" /> {t("auth.signIn")}
              </button>
            )}
          </div>
        </div>
      </header>

      <main id="main" className="flex-1">
        <div key={"/" + location.pathname.split("/")[1]} className="page-enter">
          <Outlet />
        </div>
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto max-w-6xl px-4 pb-20 pt-6 text-center text-xs text-slate-600">
          <p>{t("footer.disclaimer")}</p>
          <p className="mt-3 flex flex-wrap items-center justify-center gap-x-4 gap-y-1">
            <Link to="/accessibility" className="font-medium text-teal-700 underline underline-offset-2 hover:text-teal-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 rounded">
              {t("footer.accessibility")}
            </Link>
            <button type="button" onClick={openShortcutsHelp} className="font-medium text-teal-700 underline underline-offset-2 hover:text-teal-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 rounded">
              {t("a11y.shortcuts.show")}
            </button>
          </p>
          <p className="mt-1 text-slate-600">© {new Date().getFullYear()} {t("app.name")}</p>
        </div>
      </footer>
      </div>
      <AssistantChat />
    </div>
  );
}