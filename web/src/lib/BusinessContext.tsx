import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useAuth } from "@/lib/AuthContext";
import { businessApi } from "@/api/backend";
import { can as canPerm, type Permission, type Role } from "@shared/permissions.ts";
import type { User } from "@/api/auth";

// Multi-company workspace state. The active company id is only a *selector*:
// every request is re-authorised server-side against the caller's Membership,
// so tampering with it (or with localStorage) cannot grant access.

export interface OrgSummary {
  id: string;
  name: string;
  role: Role;
  permissions: Permission[];
}

export interface BusinessValue {
  user: User | null;
  orgs: OrgSummary[];
  invitations: any[];
  activeOrg: OrgSummary | null;
  orgId: string | null;
  role: Role | null;
  can: (perm: Permission) => boolean;
  loading: boolean;
  error: unknown;
  reload: (preferId?: string) => Promise<void>;
  switchOrg: (id: string) => void;
  /** Calls a business action for the active company. */
  api: <T = any>(action: string, params?: Record<string, unknown>) => Promise<T>;
}

const BusinessContext = createContext<BusinessValue | null>(null);
const keyFor = (uid: string) => `scamshield.activeOrg.${uid}`;

export function BusinessProvider({ children }: { children: ReactNode }) {
  const { user, isAuthenticated } = useAuth();
  const [orgs, setOrgs] = useState<OrgSummary[]>([]);
  const [invitations, setInvitations] = useState<any[]>([]);
  const [activeOrgId, setActiveOrgId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);

  const reload = useCallback(
    async (preferId?: string) => {
      if (!isAuthenticated || !user) {
        setLoading(false);
        return;
      }
      setLoading(true);
      setError(null);
      try {
        const [list, inv] = await Promise.all([businessApi<OrgSummary[]>("org.list"), businessApi<any[]>("invitations.mine")]);
        setOrgs(list || []);
        setInvitations(inv || []);
        let saved: string | null | undefined = preferId;
        if (!saved) {
          try {
            saved = localStorage.getItem(keyFor(user.id));
          } catch {
            /* storage unavailable */
          }
        }
        const pick = (list || []).find((o) => o.id === saved) || (list || [])[0] || null;
        setActiveOrgId(pick ? pick.id : null);
        try {
          if (pick) localStorage.setItem(keyFor(user.id), pick.id);
        } catch {
          /* ignore */
        }
      } catch (e: any) {
        setError(e);
      } finally {
        setLoading(false);
      }
    },
    [isAuthenticated, user],
  );

  useEffect(() => {
    reload();
  }, [reload]);

  const switchOrg = useCallback(
    (id: string) => {
      if (!user || !orgs.some((o) => o.id === id)) return;
      setActiveOrgId(id);
      try {
        localStorage.setItem(keyFor(user.id), id);
      } catch {
        /* ignore */
      }
    },
    [orgs, user],
  );

  const activeOrg = orgs.find((o) => o.id === activeOrgId) || null;
  const value = useMemo<BusinessValue>(
    () => ({
      user,
      orgs,
      invitations,
      activeOrg,
      orgId: activeOrg?.id ?? null,
      role: activeOrg?.role ?? null,
      can: (perm: Permission) => canPerm(activeOrg?.role ?? null, perm),
      loading,
      error,
      reload,
      switchOrg,
      api: <T = any,>(action: string, params: Record<string, unknown> = {}) => businessApi<T>(action, { ...params, orgId: activeOrg?.id }),
    }),
    [user, orgs, invitations, activeOrg, loading, error, reload, switchOrg],
  );
  return <BusinessContext.Provider value={value}>{children}</BusinessContext.Provider>;
}

export function useBusiness(): BusinessValue {
  const ctx = useContext(BusinessContext);
  if (!ctx) throw new Error("useBusiness must be used inside BusinessProvider");
  return ctx;
}
