// SQLite driver on Node's built-in node:sqlite (no native install). Used by the test suite so the
// real SqlRepo + SQL code paths run in CI; SQL Server stays the database the app is meant to use.
import { DatabaseSync } from "node:sqlite";
import type { Row, SqlDriver, SqlParam } from "./driver.ts";

function toSqlite(p: SqlParam): string | number | bigint | null | Uint8Array {
  const v = p.value;
  if (v === undefined || v === null) return null;
  if (typeof v === "boolean") return v ? 1 : 0;
  if (v instanceof Date) return v.toISOString();
  if (typeof v === "number" || typeof v === "string" || typeof v === "bigint" || v instanceof Uint8Array) return v;
  return JSON.stringify(v);
}

export class SqliteDriver implements SqlDriver {
  readonly dialect = "sqlite" as const;
  private db: DatabaseSync;
  constructor(file = ":memory:") {
    this.db = new DatabaseSync(file);
    this.db.exec("PRAGMA foreign_keys = ON;");
  }
  async query<T extends Row = Row>(sql: string, params: SqlParam[] = []): Promise<T[]> {
    const stmt = this.db.prepare(sql);
    const args = params.map(toSqlite);
    if (/^\s*(select|with)\b/i.test(sql) || /\breturning\b/i.test(sql)) return stmt.all(...args) as T[];
    stmt.run(...args);
    return [];
  }
  async execScript(sql: string) {
    this.db.exec(sql);
  }
  execScriptSync(sql: string) {
    this.db.exec(sql);
  }
  async close() {
    this.db.close();
  }
}
