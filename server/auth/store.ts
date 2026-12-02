// SQL for accounts, sessions and one-time tokens (dbo.Users, dbo.Sessions, dbo.AuthTokens).
import { randomUUID } from "node:crypto";
import { Params, type SqlDriver } from "../db/driver.ts";
import { toIso } from "../db/sqlRepo.ts";
import { randomCode, randomToken, sha256 } from "./passwords.ts";

export interface User {
  id: string;
  email: string;
  full_name: string;
  password_hash: string;
  email_verified: boolean;
  preferred_language: string;
  created_date: string;
}

export type PublicUser = Omit<User, "password_hash">;
export const publicUser = ({ password_hash: _h, ...u }: User): PublicUser => u;

export const LANGUAGES = ["en", "uk", "es", "pl", "fr"] as const;
const MAX_CODE_ATTEMPTS = 5;

function mapUser(r: Record<string, unknown> | undefined): User | null {
  if (!r) return null;
  return {
    id: String(r.id),
    email: String(r.email),
    full_name: String(r.full_name ?? ""),
    password_hash: String(r.password_hash),
    email_verified: r.email_verified === true || r.email_verified === 1 || r.email_verified === "1",
    preferred_language: String(r.preferred_language ?? "en"),
    created_date: toIso(r.created_date) ?? "",
  };
}

export class AuthStore {
  constructor(private db: SqlDriver, private now: () => Date = () => new Date()) {}

  private p() {
    return new Params(this.db.dialect);
  }
  private nowIso(offsetMs = 0) {
    return new Date(this.now().getTime() + offsetMs).toISOString();
  }

  // ---------- users ----------
  async userByEmail(email: string): Promise<User | null> {
    const p = this.p();
    const rows = await this.db.query(`SELECT * FROM Users WHERE email = ${p.add(email.toLowerCase(), "string")}`, p.list);
    return mapUser(rows[0]);
  }

  async userById(id: string): Promise<User | null> {
    const p = this.p();
    const rows = await this.db.query(`SELECT * FROM Users WHERE id = ${p.add(id, "id")}`, p.list);
    return mapUser(rows[0]);
  }

  async createUser(email: string, passwordHash: string, fullName: string, language = "en"): Promise<User> {
    const id = randomUUID();
    const p = this.p();
    const now = this.nowIso();
    await this.db.query(
      `INSERT INTO Users (id, email, full_name, password_hash, email_verified, preferred_language, created_date, updated_date)
       VALUES (${p.add(id, "id")}, ${p.add(email.toLowerCase(), "string")}, ${p.add(fullName, "string")}, ${p.add(passwordHash, "string")},
               ${p.add(false, "bool")}, ${p.add(language, "string")}, ${p.add(now, "datetime")}, ${p.add(now, "datetime")})`,
      p.list,
    );
    return (await this.userById(id))!;
  }

  async updateUser(id: string, patch: Partial<Pick<User, "full_name" | "preferred_language" | "password_hash" | "email_verified">>) {
    const types = { full_name: "string", preferred_language: "string", password_hash: "string", email_verified: "bool" } as const;
    const p = this.p();
    const sets = Object.entries(patch)
      .filter(([k, v]) => v !== undefined && k in types)
      .map(([k, v]) => `${k} = ${p.add(v, types[k as keyof typeof types])}`);
    if (!sets.length) return this.userById(id);
    sets.push(`updated_date = ${p.add(this.nowIso(), "datetime")}`);
    await this.db.query(`UPDATE Users SET ${sets.join(", ")} WHERE id = ${p.add(id, "id")}`, p.list);
    return this.userById(id);
  }

  /** Sessions and tokens go with it (ON DELETE CASCADE). */
  async deleteUser(id: string) {
    const p = this.p();
    await this.db.query(`DELETE FROM Users WHERE id = ${p.add(id, "id")}`, p.list);
  }

  // ---------- sessions ----------
  async createSession(userId: string, days: number): Promise<{ token: string; expiresAt: string }> {
    const token = randomToken();
    const expiresAt = this.nowIso(days * 86_400_000);
    const p = this.p();
    const now = this.nowIso();
    await this.db.query(
      `INSERT INTO Sessions (id, user_id, created_date, last_seen, expires_at)
       VALUES (${p.add(sha256(token), "string")}, ${p.add(userId, "id")}, ${p.add(now, "datetime")}, ${p.add(now, "datetime")}, ${p.add(expiresAt, "datetime")})`,
      p.list,
    );
    return { token, expiresAt };
  }

  /** Returns the signed-in user for a cookie token, or null if missing/expired. */
  async sessionUser(token: string | undefined): Promise<User | null> {
    if (!token || token.length > 200) return null;
    const p = this.p();
    const rows = await this.db.query(
      `SELECT u.*, s.expires_at AS session_expires_at, s.last_seen AS session_last_seen
         FROM Sessions s JOIN Users u ON u.id = s.user_id
        WHERE s.id = ${p.add(sha256(token), "string")}`,
      p.list,
    );
    const r = rows[0];
    if (!r) return null;
    const expires = toIso(r.session_expires_at) ?? "";
    if (expires <= this.nowIso()) {
      await this.deleteSession(token);
      return null;
    }
    // Touch last_seen at most once a minute.
    const seen = toIso(r.session_last_seen) ?? "";
    if (seen < this.nowIso(-60_000)) {
      const q = this.p();
      await this.db.query(`UPDATE Sessions SET last_seen = ${q.add(this.nowIso(), "datetime")} WHERE id = ${q.add(sha256(token), "string")}`, q.list);
    }
    return mapUser(r);
  }

  async deleteSession(token: string) {
    const p = this.p();
    await this.db.query(`DELETE FROM Sessions WHERE id = ${p.add(sha256(token), "string")}`, p.list);
  }

  /** Sign out everywhere (optionally keeping the current session). */
  async deleteUserSessions(userId: string, keepToken?: string) {
    const p = this.p();
    let sql = `DELETE FROM Sessions WHERE user_id = ${p.add(userId, "id")}`;
    if (keepToken) sql += ` AND id <> ${p.add(sha256(keepToken), "string")}`;
    await this.db.query(sql, p.list);
  }

  async deleteExpiredSessions() {
    const p = this.p();
    await this.db.query(`DELETE FROM Sessions WHERE expires_at <= ${p.add(this.nowIso(), "datetime")}`, p.list);
  }

  // ---------- one-time tokens ----------
  /** Email verification: a 6-digit code (15 min). Earlier unused codes stop working. */
  async issueVerifyCode(userId: string): Promise<string> {
    const code = randomCode();
    await this.invalidate(userId, "verify_email");
    await this.insertToken(userId, "verify_email", sha256(`${userId}:${code}`), 15 * 60_000);
    return code;
  }

  /** Password reset: a long random token sent as a link (60 min). */
  async issueResetToken(userId: string): Promise<string> {
    const token = randomToken();
    await this.invalidate(userId, "reset_password");
    await this.insertToken(userId, "reset_password", sha256(token), 60 * 60_000);
    return token;
  }

  async checkVerifyCode(userId: string, code: string): Promise<"ok" | "invalid" | "expired" | "too_many_attempts"> {
    const p = this.p();
    const rows = await this.db.query(
      `SELECT * FROM AuthTokens WHERE user_id = ${p.add(userId, "id")} AND purpose = ${p.add("verify_email", "string")} AND used_at IS NULL`,
      p.list,
    );
    const t = rows.sort((a, b) => String(toIso(b.created_date)).localeCompare(String(toIso(a.created_date))))[0];
    if (!t) return "invalid";
    if ((toIso(t.expires_at) ?? "") <= this.nowIso()) return "expired";
    if (Number(t.attempts) >= MAX_CODE_ATTEMPTS) return "too_many_attempts";
    if (t.token_hash !== sha256(`${userId}:${code}`)) {
      const q = this.p();
      await this.db.query(`UPDATE AuthTokens SET attempts = attempts + 1 WHERE id = ${q.add(String(t.id), "id")}`, q.list);
      return Number(t.attempts) + 1 >= MAX_CODE_ATTEMPTS ? "too_many_attempts" : "invalid";
    }
    await this.markUsed(String(t.id));
    return "ok";
  }

  /** Returns the user id if the reset token is valid (and consumes it). */
  async useResetToken(token: string): Promise<string | null> {
    if (!token || token.length > 200) return null;
    const p = this.p();
    const rows = await this.db.query(
      `SELECT * FROM AuthTokens WHERE token_hash = ${p.add(sha256(token), "string")} AND purpose = ${p.add("reset_password", "string")} AND used_at IS NULL`,
      p.list,
    );
    const t = rows[0];
    if (!t || (toIso(t.expires_at) ?? "") <= this.nowIso()) return null;
    await this.markUsed(String(t.id));
    return String(t.user_id);
  }

  private async insertToken(userId: string, purpose: string, hash: string, ttlMs: number) {
    const p = this.p();
    await this.db.query(
      `INSERT INTO AuthTokens (id, user_id, purpose, token_hash, expires_at, attempts, created_date)
       VALUES (${p.add(randomUUID(), "id")}, ${p.add(userId, "id")}, ${p.add(purpose, "string")}, ${p.add(hash, "string")},
               ${p.add(this.nowIso(ttlMs), "datetime")}, ${p.add(0, "int")}, ${p.add(this.nowIso(), "datetime")})`,
      p.list,
    );
  }

  private async invalidate(userId: string, purpose: string) {
    const p = this.p();
    await this.db.query(
      `UPDATE AuthTokens SET used_at = ${p.add(this.nowIso(), "datetime")} WHERE user_id = ${p.add(userId, "id")} AND purpose = ${p.add(purpose, "string")} AND used_at IS NULL`,
      p.list,
    );
  }

  private async markUsed(id: string) {
    const p = this.p();
    await this.db.query(`UPDATE AuthTokens SET used_at = ${p.add(this.nowIso(), "datetime")} WHERE id = ${p.add(id, "id")}`, p.list);
  }
}
