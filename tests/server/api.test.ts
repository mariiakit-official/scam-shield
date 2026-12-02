// End-to-end HTTP tests of the Express server: real routes, real SQL (SQLite built from the SQL Server migrations).
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { createApp } from "../../server/app.ts";
import { SqliteDriver } from "../../server/db/sqlite.ts";
import { migrate } from "../../server/db/migrate.ts";
import { ConsoleMailer } from "../../server/mail/mailer.ts";

let server: Server;
let base = "";
const mailer = new ConsoleMailer(false);
const db = new SqliteDriver();

beforeAll(async () => {
  await migrate(db);
  const app = createApp({ db, engine: {}, mailer, appUrl: "http://localhost:3000", devOutbox: true, webDist: null, feedbackAdmins: ["boss@example.test"] });
  server = app.listen(0);
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(async () => {
  server.close();
  await db.close();
});

/** Tiny browser: keeps the session cookie between calls. */
function client() {
  let cookie = "";
  return async (method: string, path: string, body?: unknown, headers: Record<string, string> = {}) => {
    const res = await fetch(base + path, {
      method,
      headers: { ...(body !== undefined ? { "content-type": "application/json" } : {}), ...(cookie ? { cookie } : {}), ...headers },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const set = res.headers.get("set-cookie");
    if (set) cookie = set.split(";")[0].endsWith("=") ? "" : set.split(";")[0];
    const json = await res.json().catch(() => null);
    return { status: res.status, json };
  };
}

const lastCode = (email: string) => mailer.outbox.find((m) => m.to === email)?.body.match(/\b(\d{6})\b/)?.[1] ?? "";
const lastLink = (email: string) => mailer.outbox.find((m) => m.to === email)?.body.match(/https?:\/\/\S+/)?.[0] ?? "";

async function signUp(email: string, password = "correct horse 1") {
  const c = client();
  expect((await c("POST", "/api/auth/register", { email, password, full_name: email.split("@")[0] })).status).toBe(200);
  const v = await c("POST", "/api/auth/verify", { email, code: lastCode(email) });
  expect(v.status).toBe(200);
  return c;
}

const PHISH = "URGENT: Your PayPal account is suspended. Verify your password and the OTP at http://paypa1-secure.top/login now.";

describe("health", () => {
  it("reports the database", async () => {
    const r = await client()("GET", "/api/health");
    expect(r.json).toMatchObject({ ok: true, database: { dialect: "sqlite", status: "ok" } });
  });
});

describe("registration, verification and sign-in", () => {
  it("registers with an emailed code, then signs in and out", async () => {
    const c = client();
    expect((await c("POST", "/api/auth/register", { email: "Ana@Example.test", password: "short" })).json.error).toBe("validation");
    expect((await c("POST", "/api/auth/register", { email: "ana@example.test", password: "a good password 1" })).status).toBe(200);
    expect((await c("GET", "/api/auth/me")).status).toBe(401);
    // unverified accounts cannot sign in
    expect((await c("POST", "/api/auth/login", { email: "ana@example.test", password: "a good password 1" })).json.error).toBe("email_not_verified");
    expect((await c("POST", "/api/auth/verify", { email: "ana@example.test", code: "000000" })).json.error).toBe("invalid_code");
    const ok = await c("POST", "/api/auth/verify", { email: "ana@example.test", code: lastCode("ana@example.test") });
    expect(ok.status).toBe(200);
    expect(ok.json.user).toMatchObject({ email: "ana@example.test", email_verified: true });
    expect(ok.json.user.password_hash).toBeUndefined();
    expect((await c("GET", "/api/auth/me")).json.user.email).toBe("ana@example.test");
    // email is taken once verified
    expect((await client()("POST", "/api/auth/register", { email: "ana@example.test", password: "another pass 2" })).json.error).toBe("email_taken");
    await c("POST", "/api/auth/logout", {});
    expect((await c("GET", "/api/auth/me")).status).toBe(401);
    expect((await c("POST", "/api/auth/login", { email: "ana@example.test", password: "wrong password" })).json.error).toBe("invalid_credentials");
    expect((await c("POST", "/api/auth/login", { email: "nobody@example.test", password: "wrong password" })).json.error).toBe("invalid_credentials");
    expect((await c("POST", "/api/auth/login", { email: "ANA@example.test", password: "a good password 1" })).status).toBe(200);
  });

  it("locks a code after 5 wrong attempts", async () => {
    const c = client();
    await c("POST", "/api/auth/register", { email: "lock@example.test", password: "a good password 1" });
    const errors: string[] = [];
    for (let i = 0; i < 6; i++) errors.push((await c("POST", "/api/auth/verify", { email: "lock@example.test", code: "999999" })).json.error);
    expect(errors.at(-1)).toBe("too_many_attempts");
    expect((await c("POST", "/api/auth/verify", { email: "lock@example.test", code: lastCode("lock@example.test") })).json.error).toBe("too_many_attempts");
  });

  it("resets a forgotten password with the emailed link and signs out other sessions", async () => {
    const old = await signUp("reset@example.test");
    const anon = client();
    expect((await anon("POST", "/api/auth/forgot", { email: "reset@example.test" })).status).toBe(200);
    expect((await anon("POST", "/api/auth/forgot", { email: "missing@example.test" })).status).toBe(200); // no account oracle
    const token = new URL(lastLink("reset@example.test")).searchParams.get("token")!;
    expect((await anon("POST", "/api/auth/reset", { token, password: "brand new pass 3" })).status).toBe(200);
    expect((await anon("POST", "/api/auth/reset", { token, password: "brand new pass 4" })).json.error).toBe("invalid_token"); // single use
    expect((await old("GET", "/api/auth/me")).status).toBe(401);
    expect((await anon("POST", "/api/auth/login", { email: "reset@example.test", password: "brand new pass 3" })).status).toBe(200);
  });

  it("changes the password (needs the current one) and updates the profile", async () => {
    const c = await signUp("change@example.test");
    expect((await c("POST", "/api/auth/change-password", { current: "nope", next: "new password 55" })).json.error).toBe("invalid_credentials");
    expect((await c("POST", "/api/auth/change-password", { current: "correct horse 1", next: "new password 55" })).status).toBe(200);
    expect((await c("GET", "/api/auth/me")).status).toBe(200); // current session kept
    const p = await c("PATCH", "/api/auth/me", { full_name: "Changed Name", preferred_language: "uk" });
    expect(p.json.user).toMatchObject({ full_name: "Changed Name", preferred_language: "uk" });
    expect((await c("PATCH", "/api/auth/me", { preferred_language: "xx" })).json.error).toBe("validation");
  });
});

describe("request protection", () => {
  it("requires sign-in for workspace APIs", async () => {
    const r = await client()("POST", "/api/personal", { action: "history.list" });
    expect(r.status).toBe(401);
    expect(r.json.error).toBe("unauthenticated");
  });
  it("rejects other origins and non-JSON posts", async () => {
    const c = await signUp("csrf@example.test");
    expect((await c("POST", "/api/personal", { action: "history.list" }, { origin: "https://evil.example" })).status).toBe(403);
    const res = await fetch(base + "/api/auth/logout", { method: "POST", headers: { "content-type": "text/plain" }, body: "x" });
    expect(res.status).toBe(415);
  });
});

describe("personal workspace over HTTP", () => {
  it("analyses, saves with consent, lists, exports and deletes the account", async () => {
    const c = await signUp("pat@example.test");
    expect((await c("POST", "/api/personal", { action: "personal.analyze", params: { message: PHISH } })).json.error).toBe("privacy_consent_required");
    const r = await c("POST", "/api/personal", { action: "personal.analyze", params: { message: PHISH, privacyConfirmed: true, saveToHistory: true } });
    expect(r.status).toBe(200);
    expect(r.json.data.report.risk_category).toBe("High Risk");
    const list = await c("POST", "/api/personal", { action: "history.list" });
    expect(list.json.data).toHaveLength(1);
    expect(list.json.data[0].message_preview).toBe(""); // text not stored without explicit choice
    const other = await signUp("other@example.test");
    expect((await other("POST", "/api/personal", { action: "history.get", params: { id: list.json.data[0].id } })).json.error).toBe("not_found");
    const exp = await c("POST", "/api/personal", { action: "account.export" });
    expect(exp.json.data.account.email).toBe("pat@example.test");
    const del = await c("POST", "/api/personal", { action: "account.deleteData", params: { confirm: "DELETE" } });
    expect(del.json.data).toMatchObject({ personal_records_deleted: 1, account_record_deleted: true });
    expect((await c("GET", "/api/auth/me")).status).toBe(401);
    expect((await client()("POST", "/api/auth/login", { email: "pat@example.test", password: "correct horse 1" })).status).toBe(401);
  });
});

describe("business workspace over HTTP", () => {
  it("company, invitation by email link, roles and tenant isolation", async () => {
    const owner = await signUp("owner@acme.test");
    const org = (await owner("POST", "/api/business", { action: "org.create", params: { name: "Acme" } })).json.data;
    expect(org.role).toBe("owner");
    const inv = await owner("POST", "/api/business", { action: "invitations.create", params: { orgId: org.id, email: "viewer@acme.test", role: "viewer" } });
    expect(inv.status).toBe(200);
    const token = new URL(lastLink("viewer@acme.test")).searchParams.get("token")!;
    const viewer = await signUp("viewer@acme.test");
    expect((await viewer("POST", "/api/business", { action: "invitations.accept", params: { token } })).status).toBe(200);
    const orgs = (await viewer("POST", "/api/business", { action: "org.list" })).json.data;
    expect(orgs.map((o: { name: string; role: string }) => [o.name, o.role])).toEqual([["Acme", "viewer"]]);
    // viewer may read but not create investigations
    const denied = await viewer("POST", "/api/business", { action: "investigations.analyze", params: { orgId: org.id, message: PHISH, privacyConfirmed: true } });
    expect(denied.status).toBe(403);
    const created = await owner("POST", "/api/business", { action: "investigations.analyze", params: { orgId: org.id, message: PHISH, privacyConfirmed: true } });
    expect(created.status).toBe(200);
    expect((await viewer("POST", "/api/business", { action: "investigations.list", params: { orgId: org.id } })).json.data).toHaveLength(1);
    // a stranger gets not_found, never the data
    const stranger = await signUp("stranger@evil.test");
    expect((await stranger("POST", "/api/business", { action: "investigations.list", params: { orgId: org.id } })).json.error).toBe("not_found");
  });
});

describe("rating feedback API", () => {
  it("needs sign-in, blocks other sites, saves feedback, and shows results only to FEEDBACK_ADMINS", async () => {
    const anon = client();
    expect((await anon("POST", "/api/feedback", { action: "submit", params: { appRisk: "Low Risk", agrees: true } })).status).toBe(401);
    const user = await signUp("rater@example.test");
    expect((await user("POST", "/api/feedback", { action: "submit", params: { appRisk: "Low Risk", agrees: true } }, { origin: "https://evil.example" })).status).toBe(403);
    const ok = await user("POST", "/api/feedback", { action: "submit", params: { appRisk: "Medium Risk", userRisk: "High Risk", comment: "urgent bank message" } });
    expect(ok.status).toBe(200);
    expect((await user("POST", "/api/feedback", { action: "stats" })).status).toBe(403);
    const boss = await signUp("boss@example.test");
    expect((await boss("POST", "/api/feedback", { action: "whoami" })).json.data).toEqual({ admin: true });
    const stats = await boss("POST", "/api/feedback", { action: "stats" });
    expect(stats.json.data).toMatchObject({ total: 1, agreed: 0, underRated: 1 });
  });
});
