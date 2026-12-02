import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import type { AppConfig } from "../config.ts";
import type { SqlDriver } from "./driver.ts";
import { MssqlDriver } from "./mssql.ts";

/** Opens the configured database: SQL Server (default) or a local SQLite file (DB_CLIENT=sqlite). */
export async function openDb(cfg: AppConfig["db"]): Promise<SqlDriver> {
  if (cfg.client === "sqlite") {
    const { SqliteDriver } = await import("./sqlite.ts");
    if (cfg.file !== ":memory:") mkdirSync(dirname(cfg.file), { recursive: true });
    return new SqliteDriver(cfg.file);
  }
  return MssqlDriver.connect(cfg.mssql);
}
