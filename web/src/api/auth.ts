// Account endpoints on our own server (/api/auth). The session is an httpOnly cookie the browser
// sends automatically; JavaScript never sees or stores a token.
import { request } from "./backend";

export interface User {
  id: string;
  email: string;
  full_name: string;
  email_verified: boolean;
  preferred_language: string;
  created_date: string;
}

export const authApi = {
  me: () => request<{ user: User }>("GET", "/api/auth/me").then((r) => r.user),
  register: (email: string, password: string, full_name?: string) => request("POST", "/api/auth/register", { email, password, full_name }),
  verify: (email: string, code: string) => request<{ user: User }>("POST", "/api/auth/verify", { email, code }).then((r) => r.user),
  resend: (email: string) => request("POST", "/api/auth/resend", { email }),
  login: (email: string, password: string) => request<{ user: User }>("POST", "/api/auth/login", { email, password }).then((r) => r.user),
  logout: () => request("POST", "/api/auth/logout", {}),
  updateMe: (patch: Partial<Pick<User, "full_name" | "preferred_language">>) => request<{ user: User }>("PATCH", "/api/auth/me", patch).then((r) => r.user),
  forgot: (email: string) => request("POST", "/api/auth/forgot", { email }),
  reset: (token: string, password: string) => request("POST", "/api/auth/reset", { token, password }),
  changePassword: (current: string, next: string) => request("POST", "/api/auth/change-password", { current, next }),
};
