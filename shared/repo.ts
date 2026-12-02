// Storage abstraction used by the services. Production: server/db/sqlRepo.ts (SQL Server), reached ONLY
// after the service layer has authorised the caller. Tests: InMemoryRepo and SqlRepo on SQLite.

export type Collection =
  | "Organization"
  | "Membership"
  | "Invitation"
  | "Investigation"
  | "Batch"
  | "Case"
  | "CaseNote"
  | "AuditEvent"
  | "PersonalInvestigation"
  | "UsageCounter"
  | "RatingFeedback";

export interface Rec {
  [k: string]: any;
  id: string;
  created_date: string;
  updated_date: string;
}
export type Query = Record<string, any>;
export interface FindOpts {
  sort?: string; // "-created_date" style
  limit?: number;
}

export interface Repo {
  create(c: Collection, data: Record<string, any>): Promise<Rec>;
  get(c: Collection, id: string): Promise<Rec | null>;
  update(c: Collection, id: string, patch: Record<string, any>): Promise<Rec>;
  delete(c: Collection, id: string): Promise<void>;
  find(c: Collection, q: Query, opts?: FindOpts): Promise<Rec[]>;
  count(c: Collection, q: Query): Promise<number>;
}

export function matches(rec: Record<string, any>, q: Query): boolean {
  for (const [k, cond] of Object.entries(q)) {
    const v = rec[k];
    if (cond && typeof cond === "object" && !Array.isArray(cond)) {
      if ("$in" in cond && !(cond.$in as unknown[]).includes(v)) return false;
      if ("$nin" in cond && (cond.$nin as unknown[]).includes(v)) return false;
      if ("$gte" in cond && !(v >= cond.$gte)) return false;
      if ("$lte" in cond && !(v <= cond.$lte)) return false;
      if ("$ne" in cond && v === cond.$ne) return false;
    } else if (v !== cond) return false;
  }
  return true;
}

let seq = 0;
export class InMemoryRepo implements Repo {
  data: Record<string, Map<string, Rec>> = {};
  now: () => Date;
  constructor(now: () => Date = () => new Date()) {
    this.now = now;
  }
  private col(c: Collection) {
    return (this.data[c] ??= new Map());
  }
  async create(c: Collection, data: Record<string, any>) {
    const ts = this.now().toISOString();
    const id = `${c.slice(0, 3).toLowerCase()}_${(++seq).toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    const rec = structuredClone({ ...data, id, created_date: ts, updated_date: ts }) as Rec;
    this.col(c).set(id, rec);
    return structuredClone(rec);
  }
  async get(c: Collection, id: string) {
    const r = this.col(c).get(id);
    return r ? structuredClone(r) : null;
  }
  async update(c: Collection, id: string, patch: Record<string, any>) {
    const r = this.col(c).get(id);
    if (!r) throw new Error("not found");
    const next = { ...r, ...structuredClone(patch), id: r.id, created_date: r.created_date, updated_date: this.now().toISOString() };
    this.col(c).set(id, next);
    return structuredClone(next);
  }
  async delete(c: Collection, id: string) {
    this.col(c).delete(id);
  }
  async find(c: Collection, q: Query, opts: FindOpts = {}) {
    let out = [...this.col(c).values()].filter((r) => matches(r, q));
    const sort = opts.sort ?? "-created_date";
    const desc = sort.startsWith("-");
    const key = sort.replace(/^-/, "");
    out.sort((a, b) => (a[key] < b[key] ? -1 : a[key] > b[key] ? 1 : 0) * (desc ? -1 : 1));
    if (opts.limit) out = out.slice(0, opts.limit);
    return structuredClone(out);
  }
  async count(c: Collection, q: Query) {
    return [...this.col(c).values()].filter((r) => matches(r, q)).length;
  }
  snapshot() {
    const o: Record<string, Rec[]> = {};
    for (const [k, m] of Object.entries(this.data)) o[k] = [...m.values()];
    return o;
  }
  restore(snap: Record<string, Rec[]>) {
    this.data = {};
    for (const [k, arr] of Object.entries(snap)) this.data[k] = new Map(arr.map((r) => [r.id, r]));
  }
}
