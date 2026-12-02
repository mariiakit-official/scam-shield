// /api/auth — register (email code), sign in/out, profile, password reset and change.
import { Router, type Request } from "express";
import { AppError, invalid, unauthenticated } from "../../shared/errors.ts";
import type { Mailer } from "../../shared/businessService.ts";
import { clearSessionCookie, handle, RateLimiter, readCookie, SESSION_COOKIE, setSessionCookie } from "../http.ts";
import { hashPassword, passwordProblem, verifyPassword } from "./passwords.ts";
import { AuthStore, LANGUAGES, publicUser, type User } from "./store.ts";

const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,63}$/;

export interface AuthDeps {
  store: AuthStore;
  mailer: Mailer;
  appUrl: string;
  sessionDays: number;
  secureCookies: boolean;
}

const str = (v: unknown, max = 320) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const ip = (req: Request) => req.ip ?? req.socket.remoteAddress ?? "?";

export function authRouter(d: AuthDeps) {
  const r = Router();
  const limiter = new RateLimiter(20, 10 * 60_000); // per IP + route
  const emailLimiter = new RateLimiter(5, 10 * 60_000); // emails sent per address
  const limit = (req: Request, name: string) => {
    if (!limiter.take(`${name}:${ip(req)}`)) throw new AppError("too_many_requests", 429);
  };

  const sendCode = async (u: User) => {
    if (!emailLimiter.take(u.email)) throw new AppError("too_many_requests", 429);
    const code = await d.store.issueVerifyCode(u.id);
    await d.mailer.send(u.email, "Your Scam Shield verification code", `Your verification code is ${code}\n\nIt expires in 15 minutes. If you did not create an account, ignore this email.`);
  };

  const signIn = async (res: Parameters<Parameters<typeof handle>[1]>[1], u: User) => {
    const s = await d.store.createSession(u.id, d.sessionDays);
    setSessionCookie(res, s.token, s.expiresAt, d.secureCookies);
  };

  r.post("/register", handle("auth.register", async (req, res) => {
    limit(req, "register");
    const email = str(req.body?.email).toLowerCase();
    const password = req.body?.password;
    const fullName = str(req.body?.full_name, 200) || email.split("@")[0];
    if (!EMAIL_RE.test(email)) throw invalid("email");
    const pw = passwordProblem(password);
    if (pw) throw invalid("password", pw);
    const existing = await d.store.userByEmail(email);
    if (existing?.email_verified) throw new AppError("email_taken", 409);
    const hash = await hashPassword(password);
    // An unverified account can be re-registered: only the owner of the mailbox can finish verification.
    const user = existing ? (await d.store.updateUser(existing.id, { password_hash: hash, full_name: fullName }))! : await d.store.createUser(email, hash, fullName);
    await sendCode(user);
    res.json({ ok: true, email });
  }));

  r.post("/verify", handle("auth.verify", async (req, res) => {
    limit(req, "verify");
    const email = str(req.body?.email).toLowerCase();
    const code = str(req.body?.code, 12).replace(/\s/g, "");
    const user = await d.store.userByEmail(email);
    if (!user || !/^\d{6}$/.test(code)) throw new AppError("invalid_code", 400);
    const result = await d.store.checkVerifyCode(user.id, code);
    if (result !== "ok") throw new AppError(result === "invalid" ? "invalid_code" : result === "expired" ? "code_expired" : "too_many_attempts", 400);
    const verified = (await d.store.updateUser(user.id, { email_verified: true }))!;
    await signIn(res, verified);
    res.json({ user: publicUser(verified) });
  }));

  r.post("/resend", handle("auth.resend", async (req, res) => {
    limit(req, "resend");
    const user = await d.store.userByEmail(str(req.body?.email).toLowerCase());
    if (user && !user.email_verified) await sendCode(user);
    res.json({ ok: true }); // same answer whether or not the account exists
  }));

  r.post("/login", handle("auth.login", async (req, res) => {
    limit(req, "login");
    const email = str(req.body?.email).toLowerCase();
    const password = typeof req.body?.password === "string" ? req.body.password : "";
    const user = await d.store.userByEmail(email);
    // Always run a hash comparison so response time does not reveal whether the email exists.
    const ok = await verifyPassword(password, user?.password_hash ?? "scrypt$16384$8$1$AAAAAAAAAAAAAAAAAAAAAA==$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=");
    if (!user || !ok) throw new AppError("invalid_credentials", 401);
    if (!user.email_verified) {
      await sendCode(user).catch(() => {});
      throw new AppError("email_not_verified", 403);
    }
    await signIn(res, user);
    res.json({ user: publicUser(user) });
  }));

  r.post("/logout", handle("auth.logout", async (req, res) => {
    const token = readCookie(req, SESSION_COOKIE);
    if (token) await d.store.deleteSession(token);
    clearSessionCookie(res, d.secureCookies);
    res.json({ ok: true });
  }));

  r.get("/me", handle("auth.me", async (req, res) => {
    const user = await d.store.sessionUser(readCookie(req, SESSION_COOKIE));
    if (!user) throw unauthenticated();
    res.json({ user: publicUser(user) });
  }));

  r.patch("/me", handle("auth.updateMe", async (req, res) => {
    const user = await d.store.sessionUser(readCookie(req, SESSION_COOKIE));
    if (!user) throw unauthenticated();
    const patch: { full_name?: string; preferred_language?: string } = {};
    if (req.body?.full_name !== undefined) {
      const n = str(req.body.full_name, 200);
      if (!n) throw invalid("full_name");
      patch.full_name = n;
    }
    if (req.body?.preferred_language !== undefined) {
      if (!(LANGUAGES as readonly string[]).includes(req.body.preferred_language)) throw invalid("preferred_language");
      patch.preferred_language = req.body.preferred_language;
    }
    const updated = (await d.store.updateUser(user.id, patch))!;
    res.json({ user: publicUser(updated) });
  }));

  r.post("/forgot", handle("auth.forgot", async (req, res) => {
    limit(req, "forgot");
    const user = await d.store.userByEmail(str(req.body?.email).toLowerCase());
    if (user && emailLimiter.take(user.email)) {
      const token = await d.store.issueResetToken(user.id);
      await d.mailer.send(user.email, "Reset your Scam Shield password", `Open this link within 60 minutes to choose a new password:\n${d.appUrl}/reset-password?token=${encodeURIComponent(token)}\n\nIf you did not ask for this, ignore this email.`);
    }
    res.json({ ok: true }); // same answer whether or not the account exists
  }));

  r.post("/reset", handle("auth.reset", async (req, res) => {
    limit(req, "reset");
    const pw = passwordProblem(req.body?.password);
    if (pw) throw invalid("password", pw);
    const userId = await d.store.useResetToken(str(req.body?.token, 200));
    if (!userId) throw new AppError("invalid_token", 400);
    // Following the emailed link proves the address, so the account counts as verified.
    await d.store.updateUser(userId, { password_hash: await hashPassword(req.body.password), email_verified: true });
    await d.store.deleteUserSessions(userId); // sign out everywhere
    res.json({ ok: true });
  }));

  r.post("/change-password", handle("auth.changePassword", async (req, res) => {
    const token = readCookie(req, SESSION_COOKIE);
    const user = await d.store.sessionUser(token);
    if (!user) throw unauthenticated();
    limit(req, "change-password");
    if (!(await verifyPassword(String(req.body?.current ?? ""), user.password_hash))) throw new AppError("invalid_credentials", 401);
    const pw = passwordProblem(req.body?.next);
    if (pw) throw invalid("password", pw);
    await d.store.updateUser(user.id, { password_hash: await hashPassword(req.body.next) });
    await d.store.deleteUserSessions(user.id, token); // other devices are signed out
    res.json({ ok: true });
  }));

  return r;
}
