// Applies the SQL files in migrations/mssql in order and records them in dbo.SchemaMigrations.
// The SQLite test database runs the SAME files after a small mechanical translation (tsqlToSqlite),
// so the tests exercise the real schema: columns, NOT NULL, CHECK constraints and foreign keys.
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { SqlDriver } from "./driver.ts";

const MIGRATIONS_DIR = join(dirname(fileURLToPath(import.meta.url)), "migrations", "mssql");

export function listMigrations(): { name: string; sql: string }[] {
  return readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith(".sql"))
    .sort()
    .map((name) => ({ name, sql: readFileSync(join(MIGRATIONS_DIR, name), "utf8") }));
}

/** Mechanical T-SQL → SQLite translation for the constructs used in our migration files only. */
export function tsqlToSqlite(sql: string): string {
  return sql
    .replace(/^\s*GO\s*$/gim, "")
    .replace(/^\s*CREATE UNIQUE CLUSTERED INDEX[^\n]*\n/gim, "")
    .replace(/\bdbo\./g, "")
    .replace(/seq\s+bigint IDENTITY\(1,1\) NOT NULL/gi, "seq INTEGER PRIMARY KEY AUTOINCREMENT")
    .replace(/PRIMARY KEY NONCLUSTERED/gi, "UNIQUE")
    .replace(/\bnvarchar\((\d+|max)\)/gi, "TEXT")
    .replace(/\bdatetime2\(3\)/gi, "TEXT")
    .replace(/\bbit\b/gi, "INTEGER")
    .replace(/\bint\b/gi, "INTEGER")
    .replace(/DEFAULT SYSUTCDATETIME\(\)/gi, "DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))")
    .replace(/ISJSON\(/gi, "json_valid(")
    .replace(/\bN'/g, "'")
    .replace(/\[(\w+)\]/g, '"$1"');
}

export async function migrate(db: SqlDriver, log: (msg: string) => void = () => {}): Promise<string[]> {
  if (db.dialect === "mssql") {
    await db.execScript(`IF OBJECT_ID(N'dbo.SchemaMigrations', N'U') IS NULL
      CREATE TABLE dbo.SchemaMigrations (name nvarchar(200) NOT NULL PRIMARY KEY, applied_at datetime2(3) NOT NULL DEFAULT SYSUTCDATETIME());`);
  } else {
    await db.execScript(`CREATE TABLE IF NOT EXISTS SchemaMigrations (name TEXT PRIMARY KEY, applied_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')));`);
  }
  const done = new Set((await db.query<{ name: string }>("SELECT name FROM SchemaMigrations")).map((r) => r.name));
  const applied: string[] = [];
  for (const m of listMigrations()) {
    if (done.has(m.name)) continue;
    log(`applying ${m.name}`);
    await db.execScript(db.dialect === "mssql" ? m.sql : tsqlToSqlite(m.sql));
    await db.query(`INSERT INTO SchemaMigrations (name) VALUES (${db.dialect === "mssql" ? "@p0" : "?"})`, [{ value: m.name, type: "string" }]);
    applied.push(m.name);
  }
  return applied;
}
