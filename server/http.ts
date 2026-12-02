// Small HTTP helpers: cookies, rate limiting, error responses.
import type { NextFunction, Request, Response } from "express";
import { toErrorResponse } from "../shared/errors.ts";

export const SESSION_COOKIE = "ss_session";

export function readCookie(req: Request, name: string): string | undefined {
  const header = req.headers.cookie;
  if (!header) return undefined;
  for (const part of header.split(";")) {
    const i = part.indexOf("=");
    if (i > 0 && part.slice(0, i).trim() === name) {
      try {
        return decodeURIComponent(part.slice(i + 1).trim());
      } catch {
        return undefined;
      }
    }
  }
  return undefined;
}

export function setSessionCookie(res: Response, token: string, expiresAt: string, secure: boolean) {
  res.cookie(SESSION_COOKIE, token, { httpOnly: true, sameSite: "lax", secure, path: "/", expires: new Date(expiresAt) });
}

export function clearSessionCookie(res: Response, secure: boolean) {
  res.clearCookie(SESSION_COOKIE, { httpOnly: true, sameSite: "lax", secure, path: "/" });
}

/** Fixed-window limiter kept in memory (fine for one local server process). */
export class RateLimiter {
  private hits = new Map<string, { n: number; reset: number }>();
  constructor(private max: number, private windowMs: number, private now: () => number = Date.now) {}
  /** true = allowed */
  take(key: string): boolean {
    const t = this.now();
    const h = this.hits.get(key);
    if (!h || h.reset <= t) {
      this.hits.set(key, { n: 1, reset: t + this.windowMs });
      if (this.hits.size > 10_000) for (const [k, v] of this.hits) if (v.reset <= t) this.hits.delete(k);
      return true;
    }
    h.n++;
    return h.n <= this.max;
  }
}

export function sendError(res: Response, e: unknown, where: string) {
  const { status, body } = toErrorResponse(e);
  if (status === 500) console.error(`[${where}] internal error:`, (e as Error)?.message ?? e); // never log request payloads
  res.status(status).json(body);
}

/** Wrap async route handlers so rejected promises become JSON errors. */
export const handle =
  (where: string, fn: (req: Request, res: Response) => Promise<unknown>) => (req: Request, res: Response, _next: NextFunction) =>
    fn(req, res).catch((e) => sendError(res, e, where));
