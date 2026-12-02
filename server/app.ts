// Builds the Express app. index.ts starts it; the tests create it with a SQLite database.
import express, { type Request } from "express";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { BusinessService, type Actor, type Mailer } from "../shared/businessService.ts";
import type { EngineDeps } from "../shared/engine.ts";
import { AppError, invalid, unauthenticated } from "../shared/errors.ts";
import { PersonalService } from "../shared/personalService.ts";
import { FeedbackService } from "../shared/feedbackService.ts";
import { askAi, matchTopic, type ChatTurn, type ReportContext } from "../shared/assistant.ts";
import type { AiStatus } from "./ai/index.ts";
import { authRouter } from "./auth/routes.ts";
import { AuthStore } from "./auth/store.ts";
import type { SqlDriver } from "./db/driver.ts";
import { SqlRepo } from "./db/sqlRepo.ts";
import { clearSessionCookie, handle, readCookie, SESSION_COOKIE } from "./http.ts";
import type { ConsoleMailer } from "./mail/mailer.ts";
import { isPrivateNetworkOrigin } from "./origins.ts";

export interface AppDeps {
  db: SqlDriver;
  engine: EngineDeps;
  mailer: Mailer & Partial<Pick<ConsoleMailer, "outbox">>;
  appUrl: string;
  sessionDays?: number;
  devOutbox?: boolean;
  aiStatus?: AiStatus;
  feedbackAdmins?: string[];
  /** Extra origins allowed to POST (the Vite dev server, the app's own localhost address). */
  allowedOrigins?: string[];
  /** Development on the home network: also accept phones/tablets on private network addresses. */
  allowLanOrigins?: boolean;
  now?: () => Date;
  webDist?: string | null;
}

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

export function createApp(d: AppDeps) {
  const now = d.now ?? (() => new Date());
  const repo = new SqlRepo(d.db, now);
  const store = new AuthStore(d.db, now);
  const business = new BusinessService({ repo, engine: d.engine, mailer: d.mailer, appUrl: d.appUrl, now });
  const personal = new PersonalService(repo, d.engine, now);
  const feedback = new FeedbackService(repo, d.feedbackAdmins ?? []);
  const secureCookies = d.appUrl.startsWith("https://");
  const origins = new Set([new URL(d.appUrl).origin, ...(d.allowedOrigins ?? [])]);

  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", "loopback");

  app.use((_req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
    );
    next();
  });

  // Cross-site request protection for cookie-authenticated API calls: state-changing requests must be
  // JSON and, when the browser sends an Origin, it must be this app (or the Vite dev server).
  app.use("/api", (req, res, next) => {
    if (req.method === "GET" || req.method === "HEAD") return next();
    const origin = req.headers.origin;
    if (origin && !origins.has(origin) && !(d.allowLanOrigins && isPrivateNetworkOrigin(origin))) return res.status(403).json({ error: "bad_origin", details: null });
    if (!req.is("application/json")) return res.status(415).json({ error: "json_required", details: null });
    next();
  });
  app.use("/api", express.json({ limit: "1.5mb" }));

  app.get("/api/health", handle("health", async (_req, res) => {
    let db = "ok";
    try {
      await d.db.query("SELECT 1 AS ok");
    } catch {
      db = "unreachable";
    }
    res.json({ ok: db === "ok", database: { dialect: d.db.dialect, status: db }, ai: d.aiStatus ?? { provider: d.engine.llm ? "custom" : "none" } });
  }));

  app.use("/api/auth", authRouter({ store, mailer: d.mailer, appUrl: d.appUrl, sessionDays: d.sessionDays ?? 7, secureCookies }));

  const actorOf = async (req: Request): Promise<Actor> => {
    const u = await store.sessionUser(readCookie(req, SESSION_COOKIE));
    if (!u) throw unauthenticated();
    return { id: u.id, email: u.email, full_name: u.full_name };
  };
  const body = (req: Request) => {
    const action = typeof req.body?.action === "string" ? req.body.action : "";
    const params = req.body?.params && typeof req.body.params === "object" ? (req.body.params as Record<string, unknown>) : {};
    if (!action) throw new AppError("invalid_body", 400);
    return { action, params };
  };

  // Personal workspace: { action, params } → PersonalService (history, export, delete my data)
  app.post("/api/personal", handle("personalApi", async (req, res) => {
    const actor = await actorOf(req);
    const { action, params } = body(req);
    const data = await personal.handle(actor, action, params);
    if (action === "account.deleteData") {
      await store.deleteUser(actor.id); // also removes sessions (ON DELETE CASCADE)
      clearSessionCookie(res, secureCookies);
      (data as Record<string, unknown>).account_record_deleted = true;
    }
    res.json({ data });
  }));

  // Business workspace: { action, params } → BusinessService (membership + role checked on every action)
  app.post("/api/business", handle("businessApi", async (req, res) => {
    const actor = await actorOf(req);
    const { action, params } = body(req);
    res.json({ data: await business.handle(actor, action, params) });
  }));

  // "Was this rating right?" feedback: { action: submit | stats | export | whoami, params }
  const fbLog = new Map<string, number[]>();
  app.post("/api/feedback", handle("feedbackApi", async (req, res) => {
    const actor = await actorOf(req);
    const { action, params } = body(req);
    if (action === "submit") {
      const nowMs = Date.now();
      const recent = (fbLog.get(actor.id) ?? []).filter((t) => nowMs - t < 3_600_000);
      if (recent.length >= 60) throw new AppError("rate_limited", 429);
      fbLog.set(actor.id, [...recent, nowMs]);
    }
    res.json({ data: await feedback.handle(actor, action, params) });
  }));

  // "Ask ScamShield" chat: AI answer when an AI is configured, otherwise the built-in guide topic.
  const askLog = new Map<string, number[]>();
  app.post("/api/assistant", handle("assistant", async (req, res) => {
    const actor = await actorOf(req);
    if (!actor?.id) throw new AppError("unauthenticated", 401);
    const nowMs = Date.now();
    const recent = (askLog.get(actor.id) ?? []).filter((t) => nowMs - t < 60_000);
    if (recent.length >= 15) throw new AppError("rate_limited", 429);
    askLog.set(actor.id, [...recent, nowMs]);
    const b = (req.body ?? {}) as Record<string, unknown>;
    const question = typeof b.question === "string" ? b.question.trim().slice(0, 1500) : "";
    if (!question) throw invalid("question", "empty");
    const lang = typeof b.lang === "string" ? b.lang : "en";
    const history = (Array.isArray(b.history) ? b.history : [])
      .filter((h: any) => h && (h.role === "user" || h.role === "assistant") && typeof h.text === "string")
      .slice(-6) as ChatTurn[];
    const report = b.report && typeof b.report === "object" ? (b.report as ReportContext) : null;
    const answer = await askAi(d.engine.llm, question, lang, history, report);
    res.json({ data: answer ? { source: "ai", answer } : { source: "guide", topic: matchTopic(question) } });
  }));

  if (d.devOutbox && d.mailer.outbox) {
    // Local development only: lets you read verification codes / invitation links in the browser.
    app.get("/api/dev/outbox", (_req, res) => res.json({ data: d.mailer.outbox }));
  }

  app.use("/api", (_req, res) => res.status(404).json({ error: "not_found", details: null }));

  const dist = d.webDist === undefined ? join(ROOT, "web", "dist") : d.webDist;
  if (dist && existsSync(join(dist, "index.html"))) {
    app.use(
      express.static(dist, {
        index: false,
        maxAge: "1h",
        setHeaders: (res, file) => {
          // Built JS/CSS have content hashes in their names, so they can be cached for a long time.
          if (/[\\/]assets[\\/]/.test(file)) res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
          if (file.endsWith(".webmanifest")) res.setHeader("Content-Type", "application/manifest+json");
        },
      }),
    );
    app.get(/.*/, (_req, res) => res.sendFile(join(dist, "index.html")));
  }

  return app;
}
