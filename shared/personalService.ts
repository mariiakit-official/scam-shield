// Personal Workspace service: analysis with the shared engine, consent-based history,
// export and deletion of the caller's own data. Records are owned by user id taken from
// the platform session; there is no way to address another user's records.

import { AppError, invalid, notFound, unauthenticated } from "./errors.ts";
import { analyze, LIMITS, type EngineDeps } from "./engine.ts";
import type { Repo } from "./repo.ts";
import type { Actor } from "./businessService.ts";

export const PERSONAL_LIMITS = { dailyAnalysesPerUser: 100, dailyAnonymousGlobal: 0, historyMax: 500 };

export class PersonalService {
  constructor(public repo: Repo, public engine: EngineDeps = {}, public now: () => Date = () => new Date()) {}

  private async quota(actor: Actor) {
    const key = `personal:user:${actor.id}:${this.now().toISOString().slice(0, 10)}`;
    const [row] = await this.repo.find("UsageCounter", { key }, { limit: 1 });
    if ((row?.count ?? 0) >= PERSONAL_LIMITS.dailyAnalysesPerUser) throw new AppError("rate_limited", 429);
    if (row) await this.repo.update("UsageCounter", row.id, { count: row.count + 1 });
    else await this.repo.create("UsageCounter", { key, count: 1 });
  }

  async analyze(actor: Actor | null, p: Record<string, any>) {
    if (!actor?.id) throw unauthenticated();
    if (p.privacyConfirmed !== true) throw new AppError("privacy_consent_required", 422);
    const message = typeof p.message === "string" ? p.message : "";
    const sender = typeof p.sender === "string" ? p.sender.trim() : "";
    if (!message.trim()) throw invalid("message", "empty");
    if (message.length > LIMITS.maxMessageChars) throw invalid("message", "too_long");
    if (sender.length > LIMITS.maxSenderChars) throw invalid("sender", "too_long");
    await this.quota(actor);
    const lang = typeof p.outputLanguage === "string" ? p.outputLanguage.slice(0, 5) : "en";
    const report = await analyze({ message, sender, outputLanguage: lang }, this.engine);
    let savedId: string | null = null;
    if (p.saveToHistory === true) {
      const count = await this.repo.count("PersonalInvestigation", { owner_user_id: actor.id });
      if (count >= PERSONAL_LIMITS.historyMax) throw new AppError("history_full", 409);
      const rec = await this.repo.create("PersonalInvestigation", {
        owner_user_id: actor.id,
        message: p.storeMessageText === true ? message : "",
        message_stored: p.storeMessageText === true,
        sender: p.storeMessageText === true ? sender : "",
        risk_category: report.risk_category,
        investigation_status: report.investigation_status,
        summary: report.summary,
        report,
        output_language: lang,
        redactions_applied: Array.isArray(p.redactionsApplied) ? p.redactionsApplied.length : 0,
      });
      savedId = rec.id;
    }
    return { report, meta: { timestamp: this.now().toISOString(), outputLanguage: lang, savedId, engine: report.engine_version } };
  }

  async list(actor: Actor | null) {
    if (!actor?.id) throw unauthenticated();
    const recs = await this.repo.find("PersonalInvestigation", { owner_user_id: actor.id }, { sort: "-created_date", limit: PERSONAL_LIMITS.historyMax });
    return recs.map(({ report: _r, message, ...rest }) => ({ ...rest, message_preview: (message || "").slice(0, 120) }));
  }

  private async own(actor: Actor | null, id: unknown) {
    if (!actor?.id) throw unauthenticated();
    if (typeof id !== "string") throw invalid("id");
    const r = await this.repo.get("PersonalInvestigation", id);
    if (!r || r.owner_user_id !== actor.id) throw notFound();
    return r;
  }

  get(actor: Actor | null, p: { id?: unknown }) {
    return this.own(actor, p.id);
  }

  async remove(actor: Actor | null, p: { id?: unknown }) {
    const r = await this.own(actor, p.id);
    await this.repo.delete("PersonalInvestigation", r.id);
    return { ok: true };
  }

  async removeAll(actor: Actor | null) {
    if (!actor?.id) throw unauthenticated();
    let n = 0;
    for (;;) {
      const recs = await this.repo.find("PersonalInvestigation", { owner_user_id: actor.id }, { limit: 200 });
      if (!recs.length) break;
      for (const r of recs) {
        await this.repo.delete("PersonalInvestigation", r.id);
        n++;
      }
    }
    return { deleted: n };
  }

  async exportData(actor: Actor | null) {
    if (!actor?.id) throw unauthenticated();
    const history = await this.repo.find("PersonalInvestigation", { owner_user_id: actor.id }, { limit: PERSONAL_LIMITS.historyMax });
    const memberships = await this.repo.find("Membership", { user_id: actor.id, status: "active" }, { limit: 200 });
    const orgs: { organization_id: string; name: string; role: string; joined: string }[] = [];
    for (const m of memberships) {
      const o = await this.repo.get("Organization", m.organization_id);
      if (o && o.status !== "deleted") orgs.push({ organization_id: o.id, name: o.name, role: m.role, joined: m.created_date });
    }
    return { exported_at: this.now().toISOString(), account: { id: actor.id, email: actor.email, full_name: actor.full_name ?? "" }, personal_history: history, company_memberships: orgs };
  }

  /** Deletes personal data and memberships. Refuses while the user is the sole owner of a company. */
  async deleteAccountData(actor: Actor | null, p: { confirm?: unknown }) {
    if (!actor?.id) throw unauthenticated();
    if (p.confirm !== "DELETE") throw invalid("confirm", "mismatch");
    const memberships = await this.repo.find("Membership", { user_id: actor.id, status: "active" }, { limit: 200 });
    const blocking: string[] = [];
    for (const m of memberships) {
      if (m.role !== "owner") continue;
      const owners = await this.repo.count("Membership", { organization_id: m.organization_id, role: "owner", status: "active" });
      if (owners <= 1) {
        const o = await this.repo.get("Organization", m.organization_id);
        if (o && o.status !== "deleted") blocking.push(o.name);
      }
    }
    if (blocking.length) throw new AppError("sole_owner", 409, { organizations: blocking });
    const { deleted } = await this.removeAll(actor);
    for (const m of memberships) {
      await this.repo.delete("Membership", m.id);
      const open = await this.repo.find("Case", { organization_id: m.organization_id, assigned_to_user_id: actor.id }, { limit: 1000 });
      for (const c of open) await this.repo.update("Case", c.id, { assigned_to_user_id: null, assigned_to_name: "" });
    }
    return { personal_records_deleted: deleted, memberships_removed: memberships.length };
  }

  async handle(actor: Actor | null, action: string, p: Record<string, any> = {}) {
    switch (action) {
      case "personal.analyze": return this.analyze(actor, p);
      case "history.list": return this.list(actor);
      case "history.get": return this.get(actor, p);
      case "history.delete": return this.remove(actor, p);
      case "history.deleteAll": return this.removeAll(actor);
      case "account.export": return this.exportData(actor);
      case "account.deleteData": return this.deleteAccountData(actor, p);
      default: throw new AppError("unknown_action", 400);
    }
  }
}
