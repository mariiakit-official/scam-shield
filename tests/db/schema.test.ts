// The SQL Server migration is the single source of the schema. These checks run it (translated) on SQLite.
import { describe, expect, it } from "vitest";
import { SqliteDriver } from "../../server/db/sqlite.ts";
import { listMigrations, migrate, tsqlToSqlite } from "../../server/db/migrate.ts";
import { AUTH_TABLES, BASE_COLUMNS, TABLES } from "../../server/db/schema.ts";
import { SqlRepo } from "../../server/db/sqlRepo.ts";

describe("schema", () => {
  it("creates every table and column that schema.ts (and therefore SqlRepo) expects", async () => {
    const db = new SqliteDriver();
    expect(await migrate(db)).toEqual(listMigrations().map((m) => m.name));
    expect(await migrate(db)).toEqual([]); // idempotent
    const expected: Record<string, string[]> = { ...AUTH_TABLES };
    for (const t of Object.values(TABLES)) expected[t.table] = ["seq", ...Object.keys(BASE_COLUMNS), ...Object.keys(t.columns)];
    for (const [table, cols] of Object.entries(expected)) {
      const live = (await db.query<{ name: string }>(`SELECT name FROM pragma_table_info('${table}')`)).map((r) => r.name);
      expect(live.sort(), table).toEqual([...cols].sort());
    }
  });

  it("enforces CHECK constraints, NOT NULL and foreign keys from the T-SQL file", async () => {
    const db = new SqliteDriver();
    await migrate(db);
    const repo = new SqlRepo(db);
    await expect(repo.create("Organization", { name: "X", status: "bogus" })).rejects.toThrow(/CHECK/i);
    await expect(repo.create("Membership", { organization_id: "missing-org", user_id: "u", role: "owner", status: "active" })).rejects.toThrow(/FOREIGN KEY/i);
    const org = await repo.create("Organization", { name: "X", status: "active", notifications: { a: true }, store_message_text: false });
    expect(org.notifications).toEqual({ a: true });
    expect(org.store_message_text).toBe(false);
    await expect(repo.create("Case", { organization_id: org.id, status: "new" })).rejects.toThrow(/NOT NULL/i);
    // deleting a case removes its notes (ON DELETE CASCADE)
    const c = await repo.create("Case", { organization_id: org.id, title: "T", status: "new", priority: "low" });
    await repo.create("CaseNote", { organization_id: org.id, case_id: c.id, text: "n" });
    await repo.delete("Case", c.id);
    expect(await repo.count("CaseNote", {})).toBe(0);
  });

  it("SqlRepo rejects unknown columns instead of silently dropping data", async () => {
    const db = new SqliteDriver();
    await migrate(db);
    await expect(new SqlRepo(db).create("Organization", { name: "X", status: "active", colour: "red" })).rejects.toThrow(/no column "colour"/);
  });

  it("supports the query operators the services use", async () => {
    const db = new SqliteDriver();
    await migrate(db);
    let t = Date.parse("2026-01-01T00:00:00Z");
    const repo = new SqlRepo(db, () => new Date((t += 1000)));
    const org = await repo.create("Organization", { name: "X", status: "active" });
    for (const s of ["new", "closed", "resolved", "under_review"]) await repo.create("Case", { organization_id: org.id, title: s, status: s, assigned_to_user_id: s === "new" ? null : "u1" });
    const open = await repo.find("Case", { organization_id: org.id, status: { $nin: ["closed", "resolved"] } }, { sort: "created_date" });
    expect(open.map((c) => c.title)).toEqual(["new", "under_review"]);
    expect((await repo.find("Case", { assigned_to_user_id: null })).map((c) => c.title)).toEqual(["new"]);
    expect(await repo.count("Case", { status: { $in: ["closed", "resolved"] } })).toBe(2);
    const newest = await repo.find("Case", {}, { sort: "-created_date", limit: 1 });
    expect(newest[0].title).toBe("under_review");
    const mid = await repo.find("Case", { created_date: { $gte: "2026-01-01T00:00:03Z", $lte: "2026-01-01T00:00:04.000Z" } });
    expect(mid.map((c) => c.title).sort()).toEqual(["closed", "resolved"]);
  });

  it("translation leaves no SQL Server-only syntax behind", () => {
    for (const m of listMigrations()) {
      const s = tsqlToSqlite(m.sql).replace(/\/\*[\s\S]*?\*\//g, "").replace(/--[^\n]*/g, "");
      expect(s).not.toMatch(/\bGO\b|nvarchar|datetime2|SYSUTCDATETIME|CLUSTERED|dbo\.|\[\w+\]|IDENTITY/i);
    }
  });
});
