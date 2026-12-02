import Art from "@/components/brand/Art";
import React from "react";
import { NavLink, Outlet, Link, useLocation } from "react-router-dom";
import { useLanguage } from "@/lib/LanguageContext";
import { useAuth } from "@/lib/AuthContext";
import { BusinessProvider, useBusiness } from "@/lib/BusinessContext";
import type { Permission } from "@shared/permissions.ts";
import { errorMessage } from "@/api/backend";
import { LayoutDashboard, Search, Upload, FolderKanban, Users, FileBarChart, LogIn, Settings2, ListChecks, Plus, Mail } from "lucide-react";
import BusinessOnboard from "@/pages/business/BusinessOnboard";
import { Btn, ErrorBox, Loading } from "@/components/kit";

function Shell() {
  const { t } = useLanguage();
  const { orgs, activeOrg, role, can, loading, error, switchOrg, invitations, reload } = useBusiness();
  const location = useLocation();

  if (loading) return <Loading label={t("common.loading")} />;
  if (error)
    return (
      <div className="mx-auto max-w-lg px-4 py-10">
        <ErrorBox>{errorMessage(t, error)}</ErrorBox>
        <Btn className="mt-3" variant="secondary" onClick={() => reload()}>{t("common.retry")}</Btn>
      </div>
    );
  if (!activeOrg || location.pathname === "/business/new") return <BusinessOnboard />;

  const tabs = [
    { to: "/business", label: t("business.tab.dashboard"), icon: LayoutDashboard, end: true, perm: "dashboard.view" },
    { to: "/business/investigations", label: t("business.tab.investigations"), icon: ListChecks, perm: "investigations.view" },
    { to: "/business/investigate", label: t("business.tab.investigate"), icon: Search, perm: "investigations.create" },
    { to: "/business/bulk", label: t("business.tab.bulk"), icon: Upload, perm: "investigations.view" },
    { to: "/business/cases", label: t("business.tab.cases"), icon: FolderKanban, perm: "cases.view" },
    { to: "/business/reports", label: t("business.tab.reports"), icon: FileBarChart, perm: "dashboard.view" },
    { to: "/business/team", label: t("business.tab.team"), icon: Users, perm: "members.view" },
    { to: "/business/settings", label: t("business.tab.settings"), icon: Settings2, perm: "org.view" },
  ].filter((x) => can(x.perm as Permission));

  return (
    <div className="mx-auto max-w-6xl px-4 py-6">
      <div className="brand-surface theme-keep mb-4 flex flex-wrap items-center justify-between gap-4 rounded-3xl px-5 py-5 sm:px-7">
        <div className="flex items-center gap-4">
          <Art name="business" className="h-16 w-16 shrink-0" />
          <div>
            <h1 className="text-2xl font-bold text-white">{activeOrg.name}</h1>
            <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-slate-300">
              <span>{t("business.yourRole")}:</span>
              <strong data-testid="my-role" className="rounded-full bg-teal-400/20 px-2.5 py-0.5 text-teal-200 ring-1 ring-teal-300/40">{t(`role.${role}`)}</strong>
              {/demo/i.test(activeOrg.name) && <span className="rounded-full bg-amber-300/20 px-2.5 py-0.5 text-xs font-semibold text-amber-200 ring-1 ring-amber-300/40">{t("business.demoBadge")}</span>}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <div>
            <label htmlFor="org-switcher" className="block text-xs font-medium text-slate-300">{t("business.switcher")}</label>
            <select id="org-switcher" value={activeOrg.id} onChange={(e) => switchOrg(e.target.value)} className="mt-1 rounded-md border border-slate-400 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600">
              {orgs.map((o) => (
                <option key={o.id} value={o.id}>{o.name} — {t(`role.${o.role}`)}</option>
              ))}
            </select>
          </div>
          <Link to="/business/new" className="inline-flex items-center gap-1 rounded-md border border-white/30 bg-white px-3 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600">
            <Plus className="h-4 w-4" aria-hidden="true" /> {t("business.newCompany")}
          </Link>
        </div>
      </div>
      {invitations.length > 0 && (
        <p className="mb-4 flex items-center gap-2 rounded-md border border-sky-200 bg-sky-50 p-2 text-sm text-sky-950">
          <Mail className="h-4 w-4" aria-hidden="true" /> {t("business.pendingInvites", { n: invitations.length })}{" "}
          <Link to="/business/new" className="font-semibold underline">{t("common.view")}</Link>
        </p>
      )}
      <nav className="mb-6 flex gap-1 overflow-x-auto border-b border-slate-200" aria-label={t("business.nav")}>
        {tabs.map((tab) => (
          <NavLink
            key={tab.to}
            to={tab.to}
            end={tab.end}
            className={({ isActive }) =>
              `inline-flex items-center gap-1.5 whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 ${isActive ? "border-teal-700 text-teal-900" : "border-transparent text-slate-700 hover:text-slate-950"}`
            }
          >
            <tab.icon className="h-4 w-4" aria-hidden="true" /> {tab.label}
          </NavLink>
        ))}
      </nav>
      {/* key: switching company remounts the page so no data from the previous company is reused */}
      <Outlet key={activeOrg.id} />
    </div>
  );
}

export default function BusinessLayout() {
  const { t } = useLanguage();
  const { isAuthenticated, isLoadingAuth, navigateToLogin } = useAuth();
  if (isLoadingAuth) return <Loading label={t("common.loading")} />;
  if (!isAuthenticated) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center">
        <LogIn className="mx-auto h-10 w-10 text-navy-700" aria-hidden="true" />
        <h1 className="mt-3 text-xl font-bold text-navy-900">{t("business.signinRequired")}</h1>
        <p className="mt-2 text-sm text-slate-700">{t("business.signinNotice")}</p>
        <Btn className="mt-4" onClick={navigateToLogin}>{t("business.signin")}</Btn>
      </div>
    );
  }
  return (
    <BusinessProvider>
      <Shell />
    </BusinessProvider>
  );
}
