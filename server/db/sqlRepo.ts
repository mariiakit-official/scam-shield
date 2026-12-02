// Repo implementation on SQL (SQL Server in the app, SQLite in tests).
// The services (shared/businessService.ts, shared/personalService.ts) authorise every request first,
// then call this class; it translates their simple queries into parameterised SQL.
import { randomUUID } from "node:crypto";
import type { Collection, FindOpts, Query, Rec, Repo } from "../../shared/repo.ts";
import { Params, qi, type Row, type SqlDriver } from "./driver.ts";
import { BASE_COLUMNS, TABLES, type ColType } from "./schema.ts";

export function toIso(v: unknown): string | null {
  if (v === null || v === undefined || v === "") return null;
  if (v instanceof Date) return v.toISOString();
  const s = String(v);
  // Date-only values (e.g. a "from" filter) mean midnight UTC; "YYYY-MM-DD HH:MM:SS" (SQLite defaults) is UTC too.
  const normal = /^\d{4}-\d{2}-\d{2}$/.test(s) ? `${s}T00:00:00Z` : /^\d{4}-\d{2}-\d{2} \d/.test(s) ? s.replace(" ", "T") + "Z" : s;
  const d = new Date(normal);
  return Number.isNaN(d.getTime()) ? s : d.toISOString();
}

export class SqlRepo implements Repo {
  constructor(private db: SqlDriver, private now: () => Date = () => new Date()) {}

  private def(c: Collection) {
    const t = TABLES[c];
    if (!t) throw new Error(`unknown collection ${c}`);
    return { table: t.table, cols: { ...BASE_COLUMNS, ...t.columns } as Record<string, ColType> };
  }

  private q(name: string) {
    return qi(this.db.dialect, name);
  }

  private toDb(type: ColType, v: unknown): unknown {
    if (v === undefined || v === null) return null;
    switch (type) {
      case "bool": return v ? 1 : 0;
      case "int": return Math.trunc(Number(v));
      case "json": return JSON.stringify(v);
      case "datetime": return toIso(v);
      default: return typeof v === "string" ? v : String(v);
    }
  }

  private fromDb(c: Collection, row: Row): Rec {
    const { cols } = this.def(c);
    const out: Record<string, unknown> = {};
    for (const [k, type] of Object.entries(cols)) {
      const v = row[k];
      if (v === null || v === undefined) {
        out[k] = null;
        continue;
      }
      switch (type) {
        case "bool": out[k] = v === true || v === 1 || v === "1"; break;
        case "int": out[k] = Number(v); break; // msnodesqlv8 returns numbers as strings
        case "json": out[k] = typeof v === "string" ? JSON.parse(v) : v; break;
        case "datetime": out[k] = toIso(v); break;
        default: out[k] = String(v);
      }
    }
    return out as Rec;
  }

  private checkFields(c: Collection, data: Record<string, unknown>) {
    const { cols } = this.def(c);
    for (const k of Object.keys(data)) {
      if (!(k in cols)) throw new Error(`SqlRepo: ${c} has no column "${k}" (add it to schema.ts and a migration)`);
    }
  }

  private where(c: Collection, q: Query, p: Params): string {
    const { cols } = this.def(c);
    const parts: string[] = [];
    for (const [k, cond] of Object.entries(q)) {
      const type = cols[k];
      if (!type) throw new Error(`SqlRepo: cannot filter ${c} by unknown column "${k}"`);
      const col = this.q(k);
      if (cond === null) {
        parts.push(`${col} IS NULL`);
      } else if (typeof cond === "object" && !Array.isArray(cond)) {
        const c2 = cond as Record<string, unknown>;
        for (const [op, val] of Object.entries(c2)) {
          if (op === "$in" || op === "$nin") {
            const arr = (val as unknown[]) ?? [];
            if (!arr.length) {
              parts.push(op === "$in" ? "1 = 0" : "1 = 1");
              continue;
            }
            const list = arr.map((x) => p.add(this.toDb(type, x), type)).join(", ");
            // NULL is "not in" any list, matching the in-memory semantics.
            parts.push(op === "$in" ? `${col} IN (${list})` : `(${col} IS NULL OR ${col} NOT IN (${list}))`);
          } else if (op === "$gte" || op === "$lte") {
            parts.push(`${col} ${op === "$gte" ? ">=" : "<="} ${p.add(this.toDb(type, val), type)}`);
          } else if (op === "$ne") {
            parts.push(val === null ? `${col} IS NOT NULL` : `(${col} IS NULL OR ${col} <> ${p.add(this.toDb(type, val), type)})`);
          } else {
            throw new Error(`SqlRepo: unsupported operator ${op}`);
          }
        }
      } else {
        parts.push(`${col} = ${p.add(this.toDb(type, cond), type)}`);
      }
    }
    return parts.length ? ` WHERE ${parts.join(" AND ")}` : "";
  }

  async create(c: Collection, data: Record<string, unknown>): Promise<Rec> {
    const { table, cols } = this.def(c);
    const clean = Object.fromEntries(Object.entries(data).filter(([, v]) => v !== undefined));
    delete clean.id;
    delete clean.created_date;
    delete clean.updated_date;
    this.checkFields(c, clean);
    const ts = this.now().toISOString();
    const row: Record<string, unknown> = { ...clean, id: randomUUID(), created_date: ts, updated_date: ts };
    const p = new Params(this.db.dialect);
    const names = Object.keys(row);
    const values = names.map((k) => p.add(this.toDb(cols[k], row[k]), cols[k]));
    await this.db.query(`INSERT INTO ${this.q(table)} (${names.map((n) => this.q(n)).join(", ")}) VALUES (${values.join(", ")})`, p.list);
    return (await this.get(c, row.id as string))!;
  }

  async get(c: Collection, id: string): Promise<Rec | null> {
    if (typeof id !== "string" || !id) return null;
    const { table } = this.def(c);
    const p = new Params(this.db.dialect);
    const rows = await this.db.query(`SELECT * FROM ${this.q(table)} WHERE ${this.q("id")} = ${p.add(id, "id")}`, p.list);
    return rows[0] ? this.fromDb(c, rows[0]) : null;
  }

  async update(c: Collection, id: string, patch: Record<string, unknown>): Promise<Rec> {
    const { table, cols } = this.def(c);
    const clean = Object.fromEntries(Object.entries(patch).filter(([k, v]) => v !== undefined && !["id", "created_date", "updated_date"].includes(k)));
    this.checkFields(c, clean);
    const p = new Params(this.db.dialect);
    const sets = Object.entries({ ...clean, updated_date: this.now().toISOString() }).map(
      ([k, v]) => `${this.q(k)} = ${p.add(this.toDb(cols[k], v), cols[k])}`,
    );
    await this.db.query(`UPDATE ${this.q(table)} SET ${sets.join(", ")} WHERE ${this.q("id")} = ${p.add(id, "id")}`, p.list);
    const rec = await this.get(c, id);
    if (!rec) throw new Error("not found");
    return rec;
  }

  async delete(c: Collection, id: string): Promise<void> {
    const { table } = this.def(c);
    const p = new Params(this.db.dialect);
    await this.db.query(`DELETE FROM ${this.q(table)} WHERE ${this.q("id")} = ${p.add(id, "id")}`, p.list);
  }

  async find(c: Collection, q: Query, opts: FindOpts = {}): Promise<Rec[]> {
    const { table, cols } = this.def(c);
    const sort = opts.sort ?? "-created_date";
    const desc = sort.startsWith("-");
    const key = sort.replace(/^-/, "");
    if (!(key in cols)) throw new Error(`SqlRepo: cannot sort ${c} by "${key}"`);
    const limit = Math.max(1, Math.min(Math.trunc(opts.limit ?? 50), 10_000));
    const p = new Params(this.db.dialect);
    const where = this.where(c, q, p);
    const dir = desc ? "DESC" : "ASC";
    const order = ` ORDER BY ${this.q(key)} ${dir}, ${this.q("seq")} ${dir}`;
    const sql =
      this.db.dialect === "mssql"
        ? `SELECT TOP (${limit}) * FROM ${this.q(table)}${where}${order}`
        : `SELECT * FROM ${this.q(table)}${where}${order} LIMIT ${limit}`;
    const rows = await this.db.query(sql, p.list);
    return rows.map((r) => this.fromDb(c, r));
  }

  async count(c: Collection, q: Query): Promise<number> {
    const { table } = this.def(c);
    const p = new Params(this.db.dialect);
    const rows = await this.db.query<{ n: unknown }>(`SELECT COUNT(*) AS n FROM ${this.q(table)}${this.where(c, q, p)}`, p.list);
    return Number(rows[0]?.n ?? 0);
  }
}
