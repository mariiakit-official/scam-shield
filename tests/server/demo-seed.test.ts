import { describe, it, expect } from "vitest";
import { SqliteDriver } from "../../server/db/sqlite";
import { migrate } from "../../server/db/migrate";
import { seedDemo, DEMO_ORG, DEMO_OWNER, DEMO_MESSAGES } from "../../server/demo/seed";
import { SqlRepo } from "../../server/db/sqlRepo";
import { AuthStore } from "../../server/auth/store";
import { BusinessService } from "../../shared/businessService";

async function fresh() { const db = new SqliteDriver(":memory:"); await migrate(db); return db; }

describe("Tech Expo demo workspace", () => {
  it("creates a labeled synthetic company once, and is safe to run again", async () => {
    const db = await fresh();
    const first = await seedDemo(db, { password: "Demo2026!" });
    expect(first.created).toBe(true);
    expect(first.investigations).toBe(DEMO_MESSAGES.length);
    const second = await seedDemo(db, { password: "Demo2026!" });
    expect(second.created).toBe(false);
    expect(second.orgId).toBe(first.orgId);
    const orgs = await db.query("SELECT name FROM Organizations");
    expect(orgs.filter((o: any) => o.name === DEMO_ORG)).toHaveLength(1);
  });
  it("dashboard numbers come from the synthetic records, with a mix of risks and case statuses", async () => {
    const db = await fresh();
    const { orgId } = await seedDemo(db, { password: "Demo2026!" });
    const repo = new SqlRepo(db, () => new Date());
    const store = new AuthStore(db, () => new Date());
    const owner = (await store.userByEmail(DEMO_OWNER))!;
    const svc = new BusinessService({ repo, engine: { llm: null }, mailer: { send: async () => {} }, appUrl: "http://x", now: () => new Date() });
    const stats = (await svc.handle({ id: owner.id, email: owner.email, full_name: owner.full_name }, "dashboard.stats", { orgId })) as any;
    expect(JSON.stringify(stats)).toContain(String(DEMO_MESSAGES.length));
    const risks = (await db.query("SELECT DISTINCT risk_category FROM Investigations")).map((r: any) => r.risk_category);
    expect(risks.length).toBeGreaterThan(1);
    const statuses = (await db.query("SELECT DISTINCT status FROM Cases")).map((r: any) => r.status);
    expect(statuses.length).toBeGreaterThanOrEqual(3);
    const titles = (await db.query("SELECT title FROM Cases")).map((r: any) => r.title);
    expect(titles.every((t: string) => t.startsWith("[SYNTHETIC DEMO]"))).toBe(true);
  });
  it("demo data stays inside the demo company (another company sees none of it)", async () => {
    const db = await fresh();
    await seedDemo(db, { password: "Demo2026!" });
    const repo = new SqlRepo(db, () => new Date());
    const store = new AuthStore(db, () => new Date());
    const other = await store.createUser("someone@else.test", "x", "Other");
    const svc = new BusinessService({ repo, engine: { llm: null }, mailer: { send: async () => {} }, appUrl: "http://x", now: () => new Date() });
    const actor = { id: other.id, email: other.email, full_name: other.full_name };
    const org = (await svc.handle(actor, "org.create", { name: "Other Co" })) as any;
    const list = (await svc.handle(actor, "investigations.list", { orgId: org.id ?? org.organization?.id })) as any;
    expect(JSON.stringify(list)).not.toContain("gift cards");
    const demoOrg = (await db.query("SELECT id FROM Organizations WHERE name = ?", [{ value: DEMO_ORG, type: "string" }]))[0] as any;
    await expect(svc.handle(actor, "investigations.list", { orgId: demoOrg.id })).rejects.toThrow();
  });
});
