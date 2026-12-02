// Minimal SQL driver interface. Two implementations:
//   - mssql.ts  : Microsoft SQL Server (the real database, Windows or SQL login)
//   - sqlite.ts : node:sqlite, used by the automated tests (and as an optional no-install fallback)
// All SQL in the app goes through `query()` with positional parameters, never string concatenation of values.
import type { ColType } from "./schema.ts";

export type Dialect = "mssql" | "sqlite";
export type Row = Record<string, unknown>;

export interface SqlParam {
  value: unknown;
  type?: ColType;
}

export interface SqlDriver {
  readonly dialect: Dialect;
  /** Run one statement. Placeholders: `@p0, @p1…` for mssql, `?` for sqlite — use `ph()` to write portable SQL. */
  query<T extends Row = Row>(sql: string, params?: SqlParam[]): Promise<T[]>;
  /** Run a whole migration script (may contain several statements / `GO` batches). */
  execScript(sql: string): Promise<void>;
  close(): Promise<void>;
}

/** Quote an identifier for the dialect ([Name] or "Name"). Only ever called with names from schema.ts. */
export function qi(d: Dialect, name: string): string {
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(name)) throw new Error(`unsafe identifier: ${name}`);
  return d === "mssql" ? `[${name}]` : `"${name}"`;
}

/** Collects parameters and returns the right placeholder text for each one. */
export class Params {
  readonly list: SqlParam[] = [];
  constructor(private dialect: Dialect) {}
  add(value: unknown, type?: ColType): string {
    this.list.push({ value, type });
    return this.dialect === "mssql" ? `@p${this.list.length - 1}` : "?";
  }
}
