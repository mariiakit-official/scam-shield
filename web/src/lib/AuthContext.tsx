import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { authApi, type User } from "@/api/auth";

interface AuthValue {
  user: User | null;
  isAuthenticated: boolean;
  isLoadingAuth: boolean;
  authChecked: boolean;
  /** Call after a successful login/verify so the app knows the signed-in user. */
  setSignedIn: (u: User) => void;
  logout: (redirectHome?: boolean) => Promise<void>;
  updateProfile: (patch: Partial<Pick<User, "full_name" | "preferred_language">>) => Promise<User>;
  checkUserAuth: () => Promise<void>;
  navigateToLogin: () => void;
}

const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoadingAuth, setLoading] = useState(true);
  const [authChecked, setChecked] = useState(false);

  const checkUserAuth = useCallback(async () => {
    setLoading(true);
    try {
      setUser(await authApi.me());
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
      setChecked(true);
    }
  }, []);

  useEffect(() => {
    checkUserAuth();
  }, [checkUserAuth]);

  const logout = async (redirectHome = true) => {
    await authApi.logout().catch(() => {});
    setUser(null);
    if (redirectHome) window.location.href = "/";
  };

  const updateProfile = async (patch: Partial<Pick<User, "full_name" | "preferred_language">>) => {
    const updated = await authApi.updateMe(patch);
    setUser(updated);
    return updated;
  };

  const navigateToLogin = () => {
    const here = window.location.pathname + window.location.search;
    window.location.href = `/login?returnTo=${encodeURIComponent(here)}`;
  };

  return (
    <AuthContext.Provider
      value={{ user, isAuthenticated: !!user, isLoadingAuth, authChecked, setSignedIn: setUser, logout, updateProfile, checkUserAuth, navigateToLogin }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within an AuthProvider");
  return ctx;
}

/** Like useAuth, but returns null outside an AuthProvider (for components that are also shown standalone). */
export function useAuthOptional(): AuthValue | null {
  return useContext(AuthContext);
}
