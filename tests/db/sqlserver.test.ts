// Runs ONLY on your PC against your real SQL Server:  npm run test:sqlserver
// It uses a separate database (DB_NAME + "_Test"), creates it if needed, and wipes its data first.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadConfig } from "../../server/config.ts";
import { MssqlDriver } from "../../server/db/mssql.ts";
import { migrate } from "../../server/db/migrate.ts";
import { SqlRepo } from "../../server/db/sqlRepo.ts";
import { AuthStore } from "../../server/auth/store.ts";
import { BusinessService } from "../../shared/businessService.ts";
import { PersonalService } from "../../shared/personalService.ts";
import { TABLES } from "../../server/db/schema.ts";

const enabled = process.env.SQLSERVER_TESTS === "1";
const cfg = loadConfig();
const run = enabled && cfg.db.client === "mssql" ? describe : describe.skip;

run("SQL Server integration", () => {
  let db: MssqlDriver;
  const mcfg = cfg.db.client === "mssql" ? cfg.db.mssql : (null as never);
  const testDb = `${mcfg?.database ?? "ScamShield"}_Test`;

  beforeAll(async () => {
    const master = await MssqlDriver.connect(mcfg, "master");
    const rows = await master.query("SELECT DB_ID(@p0) AS id", [{ value: testDb, type: "string" }]);
    if (rows[0]?.id == null) await master.execScript(`CREATE DATABASE [${testDb}]`);
    await master.close();
    db = await MssqlDriver.connect(mcfg, testDb);
    await migrate(db);
    const order = ["CaseNotes", "AuditEvents", "Cases", "Investigations", "Batches", "Invitations", "Memberships", "PersonalInvestigations", "UsageCounters", "Organizations", "AuthTokens", "Sessions", "Users"];
    for (const t of order) await db.query(`DELETE FROM dbo.${t}`);
  }, 60_000);
  afterAll(async () => db?.close());

  it("round-trips every column type", async () => {
    const repo = new SqlRepo(db);
    const org = await repo.create("Organization", { name: "Ünïcode Ltd ✓", status: "active", retention_days: 30, store_message_text: true, notifications: { case_assigned: true } });
    const got = await repo.get("Organization", org.id);
    expect(got).toMatchObject({ name: "Ünïcode Ltd ✓", retention_days: 30, store_message_text: true, notifications: { case_assigned: true } });
    expect(got!.created_date).toMatch(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/);
    expect(await repo.count("Organization", { status: "active" })).toBeGreaterThan(0);
  });

  it("runs a business + personal scenario through the services", async () => {
    const repo = new SqlRepo(db);
    let tok = 0;
    const svc = new BusinessService({ repo, randomToken: () => `tok_${++tok}_${"x".repeat(24)}` });
    const alice = { id: "u_alice", email: "alice@acme.test", full_name: "Alice" };
    const bob = { id: "u_bob", email: "bob@acme.test", full_name: "Bob" };
    const org = await svc.createOrg(alice, { name: "Acme SQL" });
    const inv = await svc.createInvitation(alice, { orgId: org.id, email: bob.email, role: "analyst" });
    await svc.acceptInvitation(bob, { token: new URL(inv.link).searchParams.get("token")! });
    const i = await svc.analyzeSingle(bob, { orgId: org.id, message: "URGENT: verify your password at http://paypa1-secure.top/login", privacyConfirmed: true });
    const c = await svc.createCase(bob, { orgId: org.id, title: "Phishing wave", investigationId: i.id, assigneeId: alice.id });
    await svc.addNote(bob, { orgId: org.id, caseId: c.id, text: "Looking into it" });
    const open = (await svc.handle(alice, "cases.list", { orgId: org.id, status: "open" })) as { title: string }[];
    expect(open.map((x: { title: string }) => x.title)).toEqual(["Phishing wave"]);
    const stats = await svc.dashboard(alice, { orgId: org.id });
    expect(stats.totals.investigations).toBe(1);
    await svc.deleteOrg(alice, { orgId: org.id, confirmName: "Acme SQL" });
    expect(await repo.count("Case", { organization_id: org.id })).toBe(0);
    const personal = new PersonalService(repo);
    const r = await personal.analyze(alice, { message: "Your parcel is waiting, pay 1.99 at http://dhl-redelivery.top", privacyConfirmed: true, saveToHistory: true });
    expect((await personal.list(alice)).map((x: { id: string }) => x.id)).toContain(r.meta.savedId);
  });

  it("stores accounts, sessions and codes", async () => {
    const store = new AuthStore(db);
    const u = await store.createUser("sql@test.example", "scrypt$x", "SQL User");
    const s = await store.createSession(u.id, 1);
    expect((await store.sessionUser(s.token))?.email).toBe("sql@test.example");
    const code = await store.issueVerifyCode(u.id);
    expect(await store.checkVerifyCode(u.id, code)).toBe("ok");
    await store.deleteUser(u.id);
    expect(await store.sessionUser(s.token)).toBeNull();
  });

  it("every Repo table exists", async () => {
    for (const t of Object.values(TABLES)) {
      const rows = await db.query("SELECT OBJECT_ID(@p0, N'U') AS id", [{ value: `dbo.${t.table}`, type: "string" }]);
      expect(rows[0].id, t.table).not.toBeNull();
    }
  });
});
