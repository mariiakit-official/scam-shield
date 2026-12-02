// Business Workspace service layer — the single place where tenant isolation and the
// permission matrix are enforced. Every action:
//   1. receives the caller identity from the platform session (never from the request body)
//   2. resolves the caller's ACTIVE Membership for the requested organization
//   3. checks the permission matrix
//   4. verifies every referenced record belongs to that same organization
// Missing and foreign records both produce `not_found` (no cross-tenant existence oracle).

import { AppError, forbidden, invalid, notFound, unauthenticated } from "./errors.ts";
import { can, canChangeRole, canInviteWithRole, canRemoveMember, isRole, permissionsFor, type Permission, type Role } from "./permissions.ts";
import { allowedTransitions, canTransition, isCaseStatus, isPriority, isReopen, requiresResolution, TERMINAL, type CaseStatus } from "./caseWorkflow.ts";
import { BULK_LIMITS, contentHash, toCsv } from "./csv.ts";
import { analyze, type EngineDeps, LIMITS } from "./engine.ts";
import type { Rec, Repo } from "./repo.ts";

export interface Actor {
  id: string;
  email: string;
  full_name?: string;
}
export interface Mailer {
  send(to: string, subject: string, body: string): Promise<void>;
}
export interface ServiceDeps {
  repo: Repo;
  now?: () => Date;
  randomToken?: () => string;
  sha256?: (s: string) => Promise<string>;
  mailer?: Mailer | null;
  engine?: EngineDeps;
  appUrl?: string;
}

export const BUSINESS_LIMITS = {
  invitationTtlDays: 7,
  maxPendingInvitationsPerOrg: 100,
  maxOrgsCreatedPerUser: 20,
  maxMembersPerOrg: 500,
  dailyAnalysesPerUser: 300,
  dailyAnalysesPerOrg: 5000,
  exportMaxRows: 5000,
  noteMaxChars: 5000,
};

const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,255}\.[^\s@]{2,}$/;
const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const lc = (s: string) => s.trim().toLowerCase();

function defaultRandomToken() {
  const b = new Uint8Array(32);
  crypto.getRandomValues(b);
  return btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
async function defaultSha256(s: string) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map((x) => x.toString(16).padStart(2, "0")).join("");
}

export class BusinessService {
  repo: Repo;
  now: () => Date;
  randomToken: () => string;
  sha256: (s: string) => Promise<string>;
  mailer: Mailer | null;
  engine: EngineDeps;
  appUrl: string;

  constructor(d: ServiceDeps) {
    this.repo = d.repo;
    this.now = d.now ?? (() => new Date());
    this.randomToken = d.randomToken ?? defaultRandomToken;
    this.sha256 = d.sha256 ?? defaultSha256;
    this.mailer = d.mailer ?? null;
    this.engine = d.engine ?? {};
    this.appUrl = d.appUrl ?? "";
  }

  // ------------------------------------------------------------------ helpers
  private iso() {
    return this.now().toISOString();
  }

  async ctx(actor: Actor | null, orgId: unknown) {
    if (!actor?.id) throw unauthenticated();
    if (typeof orgId !== "string" || !orgId) throw invalid("orgId", "required");
    const [m] = await this.repo.find("Membership", { organization_id: orgId, user_id: actor.id, status: "active" }, { limit: 1 });
    if (!m) throw notFound();
    const org = await this.repo.get("Organization", orgId);
    if (!org || org.status === "deleted") throw notFound();
    return { org, membership: m, role: m.role as Role };
  }

  private need(role: Role, perm: Permission) {
    if (!can(role, perm)) throw forbidden(perm);
  }

  private async owned(coll: "Investigation" | "Case" | "Batch" | "Invitation" | "CaseNote", id: unknown, orgId: string) {
    if (typeof id !== "string" || !id) throw invalid("id", "required");
    const r = await this.repo.get(coll, id);
    if (!r || r.organization_id !== orgId) throw notFound();
    return r;
  }

  private async audit(orgId: string, actor: Actor, action: string, target_type = "", target_id = "", detail: Record<string, unknown> = {}) {
    await this.repo.create("AuditEvent", {
      organization_id: orgId,
      actor_user_id: actor.id,
      actor_name: actor.full_name || actor.email,
      action,
      target_type,
      target_id,
      detail,
    });
  }

  private publicInvitation(i: Rec) {
    const { token_hash: _t, ...rest } = i;
    return rest;
  }

  private async consumeQuota(actor: Actor, orgId: string | null, n = 1) {
    const day = this.iso().slice(0, 10);
    const keys: [string, number][] = [[`analyze:user:${actor.id}:${day}`, BUSINESS_LIMITS.dailyAnalysesPerUser]];
    if (orgId) keys.push([`analyze:org:${orgId}:${day}`, BUSINESS_LIMITS.dailyAnalysesPerOrg]);
    const rows: [Rec | undefined, string][] = [];
    for (const [key, limit] of keys) {
      const [row] = await this.repo.find("UsageCounter", { key }, { limit: 1 });
      if ((row?.count ?? 0) + n > limit) throw new AppError("rate_limited", 429, { key: key.split(":")[1] });
      rows.push([row, key]);
    }
    for (const [row, key] of rows) {
      if (row) await this.repo.update("UsageCounter", row.id, { count: row.count + n });
      else await this.repo.create("UsageCounter", { key, count: n });
    }
  }

  private async activeOwners(orgId: string) {
    return this.repo.count("Membership", { organization_id: orgId, role: "owner", status: "active" });
  }

  // ------------------------------------------------------------------ organizations
  async listMyOrgs(actor: Actor | null) {
    if (!actor?.id) throw unauthenticated();
    const ms = await this.repo.find("Membership", { user_id: actor.id, status: "active" }, { sort: "created_date", limit: 200 });
    const out: { id: string; name: string; role: Role; permissions: Permission[] }[] = [];
    for (const m of ms) {
      const o = await this.repo.get("Organization", m.organization_id);
      if (o && o.status !== "deleted") out.push({ id: o.id, name: o.name, role: m.role, permissions: permissionsFor(m.role) });
    }
    return out;
  }

  async createOrg(actor: Actor | null, p: { name?: unknown; description?: unknown }) {
    if (!actor?.id) throw unauthenticated();
    const name = str(p.name, 100);
    if (name.length < 2) throw invalid("name", "too_short");
    const mine = await this.repo.count("Organization", { created_by_user_id: actor.id, status: "active" });
    if (mine >= BUSINESS_LIMITS.maxOrgsCreatedPerUser) throw new AppError("org_limit_reached", 429);
    const org = await this.repo.create("Organization", {
      name,
      description: str(p.description, 500),
      status: "active",
      created_by_user_id: actor.id,
      retention_days: 365,
      store_message_text: true,
      notifications: { case_assigned: true, high_risk_detected: false },
    });
    await this.repo.create("Membership", {
      organization_id: org.id,
      user_id: actor.id,
      email: lc(actor.email || ""),
      display_name: actor.full_name || actor.email,
      role: "owner",
      status: "active",
    });
    await this.audit(org.id, actor, "org.created", "Organization", org.id, { name });
    return { id: org.id, name: org.name, role: "owner" as Role, permissions: permissionsFor("owner") };
  }

  async getOrg(actor: Actor | null, p: { orgId?: unknown }) {
    const { org, role } = await this.ctx(actor, p.orgId);
    return { org, role, permissions: permissionsFor(role) };
  }

  async updateSettings(actor: Actor | null, p: Record<string, any>) {
    const { org, role } = await this.ctx(actor, p.orgId);
    this.need(role, "org.update_settings");
    const patch: Record<string, unknown> = {};
    if (p.name !== undefined) {
      const name = str(p.name, 100);
      if (name.length < 2) throw invalid("name", "too_short");
      patch.name = name;
    }
    if (p.description !== undefined) patch.description = str(p.description, 500);
    if (p.retention_days !== undefined) {
      const d = Number(p.retention_days);
      if (!Number.isInteger(d) || d < 30 || d > 1825) throw invalid("retention_days", "range_30_1825");
      patch.retention_days = d;
    }
    if (p.store_message_text !== undefined) patch.store_message_text = !!p.store_message_text;
    if (p.notifications !== undefined) {
      patch.notifications = { case_assigned: !!p.notifications?.case_assigned, high_risk_detected: !!p.notifications?.high_risk_detected };
    }
    const updated = await this.repo.update("Organization", org.id, patch);
    await this.audit(org.id, actor!, "org.settings_updated", "Organization", org.id, { fields: Object.keys(patch) });
    return updated;
  }

  async deleteOrg(actor: Actor | null, p: { orgId?: unknown; confirmName?: unknown }) {
    const { org, role } = await this.ctx(actor, p.orgId);
    this.need(role, "org.delete");
    if (p.confirmName !== org.name) throw invalid("confirmName", "mismatch");
    for (const coll of ["Investigation", "Case", "CaseNote", "Batch", "Invitation", "AuditEvent", "Membership"] as const) {
      for (;;) {
        const recs = await this.repo.find(coll, { organization_id: org.id }, { limit: 200 });
        if (!recs.length) break;
        for (const r of recs) await this.repo.delete(coll, r.id);
      }
    }
    await this.repo.update("Organization", org.id, { status: "deleted", name: "[deleted]", description: "", deleted_at: this.iso() });
    return { deleted: true };
  }

  async transferOwnership(actor: Actor | null, p: { orgId?: unknown; toUserId?: unknown }) {
    const { org, role, membership } = await this.ctx(actor, p.orgId);
    this.need(role, "org.transfer_ownership");
    if (p.toUserId === actor!.id) throw invalid("toUserId", "self");
    const [target] = await this.repo.find("Membership", { organization_id: org.id, user_id: p.toUserId, status: "active" }, { limit: 1 });
    if (!target) throw notFound();
    await this.repo.update("Membership", target.id, { role: "owner" });
    await this.repo.update("Membership", membership.id, { role: "admin" });
    await this.audit(org.id, actor!, "org.ownership_transferred", "Membership", target.id, { to: target.user_id });
    return { ok: true };
  }

  // ------------------------------------------------------------------ members
  async listMembers(actor: Actor | null, p: { orgId?: unknown }) {
    const { org, role } = await this.ctx(actor, p.orgId);
    this.need(role, "members.view");
    const ms = await this.repo.find("Membership", { organization_id: org.id, status: "active" }, { sort: "created_date", limit: 1000 });
    return ms.map((m) => ({ user_id: m.user_id, email: can(role, "members.invite") ? m.email : undefined, display_name: m.display_name, role: m.role, joined: m.created_date }));
  }

  async changeRole(actor: Actor | null, p: { orgId?: unknown; userId?: unknown; role?: unknown }) {
    const { org, role } = await this.ctx(actor, p.orgId);
    this.need(role, "members.change_role");
    if (!isRole(p.role)) throw invalid("role");
    const [target] = await this.repo.find("Membership", { organization_id: org.id, user_id: p.userId, status: "active" }, { limit: 1 });
    if (!target) throw notFound();
    if (!canChangeRole(role, target.role, p.role, target.user_id === actor!.id)) throw forbidden("members.change_role");
    if (target.role === "owner" && p.role !== "owner" && (await this.activeOwners(org.id)) <= 1) throw new AppError("last_owner", 409);
    await this.repo.update("Membership", target.id, { role: p.role });
    await this.audit(org.id, actor!, "member.role_changed", "Membership", target.id, { from: target.role, to: p.role, user: target.user_id });
    return { ok: true };
  }

  private async detachMember(orgId: string, userId: string) {
    const open = await this.repo.find("Case", { organization_id: orgId, assigned_to_user_id: userId }, { limit: 1000 });
    for (const c of open) if (!TERMINAL.includes(c.status)) await this.repo.update("Case", c.id, { assigned_to_user_id: null, assigned_to_name: "" });
  }

  async removeMember(actor: Actor | null, p: { orgId?: unknown; userId?: unknown }) {
    const { org, role } = await this.ctx(actor, p.orgId);
    this.need(role, "members.remove");
    const [target] = await this.repo.find("Membership", { organization_id: org.id, user_id: p.userId, status: "active" }, { limit: 1 });
    if (!target) throw notFound();
    if (!canRemoveMember(role, target.role, target.user_id === actor!.id)) throw forbidden("members.remove");
    if (target.role === "owner" && (await this.activeOwners(org.id)) <= 1) throw new AppError("last_owner", 409);
    await this.repo.delete("Membership", target.id);
    await this.detachMember(org.id, target.user_id);
    await this.audit(org.id, actor!, "member.removed", "Membership", target.id, { user: target.user_id });
    return { ok: true };
  }

  async leave(actor: Actor | null, p: { orgId?: unknown }) {
    const { org, membership } = await this.ctx(actor, p.orgId);
    if (membership.role === "owner" && (await this.activeOwners(org.id)) <= 1) throw new AppError("last_owner", 409);
    await this.repo.delete("Membership", membership.id);
    await this.detachMember(org.id, actor!.id);
    await this.audit(org.id, actor!, "member.left", "Membership", membership.id);
    return { ok: true };
  }

  // ------------------------------------------------------------------ invitations
  async createInvitation(actor: Actor | null, p: { orgId?: unknown; email?: unknown; role?: unknown }) {
    const { org, role } = await this.ctx(actor, p.orgId);
    this.need(role, "members.invite");
    const email = lc(str(p.email, 320));
    if (!EMAIL_RE.test(email)) throw invalid("email");
    const inviteRole = p.role ?? "analyst";
    if (!isRole(inviteRole)) throw invalid("role");
    if (!canInviteWithRole(role, inviteRole)) throw forbidden("members.invite");
    const existing = await this.repo.find("Membership", { organization_id: org.id, email, status: "active" }, { limit: 1 });
    if (existing.length) throw new AppError("already_member", 409);
    const memberCount = await this.repo.count("Membership", { organization_id: org.id, status: "active" });
    if (memberCount >= BUSINESS_LIMITS.maxMembersPerOrg) throw new AppError("member_limit_reached", 409);
    const pending = await this.repo.find("Invitation", { organization_id: org.id, status: "pending" }, { limit: 1000 });
    const nowIso = this.iso();
    if (pending.some((i) => i.email === email && i.expires_at > nowIso)) throw new AppError("duplicate_invitation", 409);
    if (pending.length >= BUSINESS_LIMITS.maxPendingInvitationsPerOrg) throw new AppError("invitation_limit_reached", 429);
    const token = this.randomToken();
    const expires_at = new Date(this.now().getTime() + BUSINESS_LIMITS.invitationTtlDays * 86400_000).toISOString();
    const inv = await this.repo.create("Invitation", {
      organization_id: org.id,
      organization_name: org.name,
      email,
      role: inviteRole,
      token_hash: await this.sha256(token),
      status: "pending",
      expires_at,
      invited_by_user_id: actor!.id,
      invited_by_name: actor!.full_name || actor!.email,
    });
    const link = `${this.appUrl}/invite?token=${encodeURIComponent(token)}`;
    let email_sent = false;
    if (this.mailer) {
      try {
        await this.mailer.send(
          email,
          `Invitation to join ${org.name} on ScamShield AI`,
          `${actor!.full_name || actor!.email} invited you to join "${org.name}" as ${inviteRole}.\n\nSign in with this email address (${email}) and open:\n${link}\n\nThis single-use invitation expires on ${expires_at.slice(0, 10)}. If you did not expect it, ignore this email.`,
        );
        email_sent = true;
      } catch {
        email_sent = false;
      }
    }
    await this.audit(org.id, actor!, "invitation.created", "Invitation", inv.id, { email, role: inviteRole });
    // The link is returned once so the inviter can deliver it manually if email fails.
    // Only the SHA-256 hash is stored; the link only works for the invited email address.
    return { invitation: this.publicInvitation(inv), link, email_sent };
  }

  async listInvitations(actor: Actor | null, p: { orgId?: unknown }) {
    const { org, role } = await this.ctx(actor, p.orgId);
    this.need(role, "invitations.view");
    const all = await this.repo.find("Invitation", { organization_id: org.id }, { limit: 500 });
    const nowIso = this.iso();
    return all.map((i) => this.publicInvitation(i.status === "pending" && i.expires_at <= nowIso ? { ...i, status: "expired" } : i));
  }

  async revokeInvitation(actor: Actor | null, p: { orgId?: unknown; invitationId?: unknown }) {
    const { org, role } = await this.ctx(actor, p.orgId);
    this.need(role, "invitations.revoke");
    const inv = await this.owned("Invitation", p.invitationId, org.id);
    if (inv.status !== "pending") throw new AppError("invitation_not_pending", 409);
    await this.repo.update("Invitation", inv.id, { status: "revoked", revoked_at: this.iso() });
    await this.audit(org.id, actor!, "invitation.revoked", "Invitation", inv.id, { email: inv.email });
    return { ok: true };
  }

  async myInvitations(actor: Actor | null) {
    if (!actor?.id) throw unauthenticated();
    const email = lc(actor.email || "");
    if (!email) return [];
    const list = await this.repo.find("Invitation", { email, status: "pending" }, { limit: 100 });
    const nowIso = this.iso();
    return list.filter((i) => i.expires_at > nowIso).map((i) => this.publicInvitation(i));
  }

  private async resolveInvitation(p: { token?: unknown; invitationId?: unknown }) {
    if (typeof p.token === "string" && p.token.length >= 16) {
      const [inv] = await this.repo.find("Invitation", { token_hash: await this.sha256(p.token) }, { limit: 1 });
      if (!inv) throw new AppError("invitation_invalid", 404);
      return inv;
    }
    if (typeof p.invitationId === "string") {
      const inv = await this.repo.get("Invitation", p.invitationId);
      if (!inv) throw new AppError("invitation_invalid", 404);
      return inv;
    }
    throw new AppError("invitation_invalid", 404);
  }

  async acceptInvitation(actor: Actor | null, p: { token?: unknown; invitationId?: unknown }) {
    if (!actor?.id) throw unauthenticated();
    const inv = await this.resolveInvitation(p);
    // Identity check first so that a wrong recipient learns nothing about the invitation state.
    if (lc(actor.email || "") !== inv.email) throw new AppError("invitation_wrong_recipient", 403);
    if (inv.status === "accepted") throw new AppError("invitation_used", 409);
    if (inv.status === "revoked") throw new AppError("invitation_revoked", 410);
    if (inv.status !== "pending") throw new AppError("invitation_invalid", 404);
    if (inv.expires_at <= this.iso()) {
      await this.repo.update("Invitation", inv.id, { status: "expired" });
      throw new AppError("invitation_expired", 410);
    }
    const org = await this.repo.get("Organization", inv.organization_id);
    if (!org || org.status === "deleted") throw new AppError("invitation_invalid", 404);
    // Mark used BEFORE creating membership (single use even under retries).
    await this.repo.update("Invitation", inv.id, { status: "accepted", accepted_by_user_id: actor.id, accepted_at: this.iso() });
    const existing = await this.repo.find("Membership", { organization_id: org.id, user_id: actor.id, status: "active" }, { limit: 1 });
    if (existing.length) return { orgId: org.id, role: existing[0].role, alreadyMember: true };
    await this.repo.create("Membership", {
      organization_id: org.id,
      user_id: actor.id,
      email: lc(actor.email),
      display_name: actor.full_name || actor.email,
      role: inv.role,
      status: "active",
    });
    await this.audit(org.id, actor, "invitation.accepted", "Invitation", inv.id, { role: inv.role });
    return { orgId: org.id, role: inv.role, alreadyMember: false };
  }

  async declineInvitation(actor: Actor | null, p: { invitationId?: unknown }) {
    if (!actor?.id) throw unauthenticated();
    const inv = await this.resolveInvitation(p);
    if (lc(actor.email || "") !== inv.email) throw new AppError("invitation_wrong_recipient", 403);
    if (inv.status !== "pending") throw new AppError("invitation_not_pending", 409);
    await this.repo.update("Invitation", inv.id, { status: "declined" });
    return { ok: true };
  }

  // ------------------------------------------------------------------ investigations
  private async runAnalysis(actor: Actor, org: Rec, message: string, sender: string, lang: string, source: "single" | "bulk", batchId?: string) {
    const report = await analyze({ message, sender, outputLanguage: lang }, this.engine);
    const rec = await this.repo.create("Investigation", {
      organization_id: org.id,
      source,
      batch_id: batchId ?? null,
      message: org.store_message_text === false ? "" : message,
      message_stored: org.store_message_text !== false,
      sender,
      content_hash: contentHash(message, sender),
      risk_category: report.risk_category,
      investigation_status: report.investigation_status,
      summary: report.summary,
      report,
      output_language: lang,
      created_by_user_id: actor.id,
      created_by_name: actor.full_name || actor.email,
    });
    if (report.risk_category === "High Risk" && org.notifications?.high_risk_detected && this.mailer) {
      const admins = await this.repo.find("Membership", { organization_id: org.id, status: "active", role: { $in: ["owner", "admin"] } }, { limit: 50 });
      for (const a of admins) {
        try {
          await this.mailer.send(a.email, `[${org.name}] High-risk message detected`, `A high-risk investigation was recorded in ${org.name}. Open ScamShield AI to review it. (Message content is not included in this email.)`);
        } catch { /* best effort */ }
      }
    }
    return rec;
  }

  private validateMessage(message: unknown, sender: unknown) {
    const m = typeof message === "string" ? message : "";
    const s = typeof sender === "string" ? sender : "";
    if (!m.trim()) throw invalid("message", "empty");
    if (m.length > LIMITS.maxMessageChars) throw invalid("message", "too_long");
    if (s.length > LIMITS.maxSenderChars) throw invalid("sender", "too_long");
    return { m, s: s.trim() };
  }

  async analyzeSingle(actor: Actor | null, p: Record<string, any>) {
    const { org, role } = await this.ctx(actor, p.orgId);
    this.need(role, "investigations.create");
    if (p.privacyConfirmed !== true) throw new AppError("privacy_consent_required", 422);
    const { m, s } = this.validateMessage(p.message, p.sender);
    await this.consumeQuota(actor!, org.id);
    const rec = await this.runAnalysis(actor!, org, m, s, str(p.outputLanguage, 5) || "en", "single");
    await this.audit(org.id, actor!, "investigation.created", "Investigation", rec.id, { risk: rec.risk_category });
    return rec;
  }

  async listInvestigations(actor: Actor | null, p: Record<string, any>) {
    const { org, role } = await this.ctx(actor, p.orgId);
    this.need(role, "investigations.view");
    const items = await this.filteredInvestigations(org.id, p, Math.min(Number(p.limit) || 50, 500));
    return items.map(({ message, ...rest }): Rec => ({ ...(rest as Rec), message_preview: (message || "").slice(0, 140) }));
  }

  private async filteredInvestigations(orgId: string, p: Record<string, any>, limit: number) {
    const q: Record<string, any> = { organization_id: orgId };
    if (p.risk) q.risk_category = p.risk;
    if (p.source) q.source = p.source;
    if (p.batchId) q.batch_id = p.batchId;
    if (p.createdBy) q.created_by_user_id = p.createdBy;
    if (p.from || p.to) {
      q.created_date = {};
      if (p.from) q.created_date.$gte = String(p.from);
      if (p.to) q.created_date.$lte = String(p.to).length === 10 ? `${p.to}T23:59:59.999Z` : String(p.to);
    }
    return this.repo.find("Investigation", q, { sort: "-created_date", limit });
  }

  async getInvestigation(actor: Actor | null, p: { orgId?: unknown; id?: unknown }) {
    const { org, role } = await this.ctx(actor, p.orgId);
    this.need(role, "investigations.view");
    return this.owned("Investigation", p.id, org.id);
  }

  async deleteInvestigation(actor: Actor | null, p: { orgId?: unknown; id?: unknown }) {
    const { org, role } = await this.ctx(actor, p.orgId);
    this.need(role, "investigations.delete");
    const inv = await this.owned("Investigation", p.id, org.id);
    await this.repo.delete("Investigation", inv.id);
    await this.audit(org.id, actor!, "investigation.deleted", "Investigation", inv.id);
    return { ok: true };
  }

  // ------------------------------------------------------------------ bulk
  async bulkCreate(actor: Actor | null, p: Record<string, any>) {
    const { org, role } = await this.ctx(actor, p.orgId);
    this.need(role, "bulk.run");
    if (p.privacyConfirmed !== true) throw new AppError("privacy_consent_required", 422);
    const items = Array.isArray(p.items) ? p.items : [];
    if (!items.length) throw invalid("items", "empty");
    if (items.length > BULK_LIMITS.maxRows) throw invalid("items", "too_many");
    const seen = new Set<string>();
    const rows: Record<string, unknown>[] = [];
    let skipped = 0;
    for (const [i, it] of items.entries()) {
      const message = typeof it?.message === "string" ? it.message : "";
      const sender = typeof it?.sender === "string" ? it.sender.trim() : "";
      const row = Number.isInteger(it?.row) ? it.row : i + 1;
      if (!message.trim() || message.length > LIMITS.maxMessageChars || sender.length > LIMITS.maxSenderChars) {
        rows.push({ row, status: "invalid", error: "validation" });
        skipped++;
        continue;
      }
      const h = contentHash(message, sender);
      if (seen.has(h)) {
        rows.push({ row, status: "duplicate", error: "duplicate" });
        skipped++;
        continue;
      }
      seen.add(h);
      rows.push({ row, status: "pending", message, sender, hash: h });
    }
    const batch = await this.repo.create("Batch", {
      organization_id: org.id,
      filename: str(p.filename, 200) || "upload",
      output_language: str(p.outputLanguage, 5) || "en",
      total: rows.length,
      processed: 0,
      failed: 0,
      skipped,
      status: "queued",
      items: rows,
      created_by_user_id: actor!.id,
      created_by_name: actor!.full_name || actor!.email,
    });
    await this.audit(org.id, actor!, "batch.created", "Batch", batch.id, { total: rows.length, skipped });
    return this.publicBatch(batch);
  }

  private publicBatch(b: Rec): Rec {
    return { ...b, items: (b.items || []).map(({ message: _m, sender: _s, hash: _h, ...r }: any) => r) };
  }

  async bulkProcess(actor: Actor | null, p: { orgId?: unknown; batchId?: unknown }) {
    const { org, role } = await this.ctx(actor, p.orgId);
    this.need(role, "bulk.run");
    const batch = await this.owned("Batch", p.batchId, org.id);
    const items = [...(batch.items || [])];
    const pendingIdx = items.map((it: any, i: number) => (it.status === "pending" ? i : -1)).filter((i: number) => i >= 0).slice(0, BULK_LIMITS.processChunk);
    for (const i of pendingIdx) {
      const it = items[i];
      try {
        await this.consumeQuota(actor!, org.id);
        const rec = await this.runAnalysis(actor!, org, it.message, it.sender, batch.output_language || "en", "bulk", batch.id);
        // data minimisation: drop the queued copy of the text once analysed
        items[i] = { row: it.row, status: "done", risk: rec.risk_category, investigation_id: rec.id, hash: it.hash };
      } catch (e) {
        const code = e instanceof AppError ? e.code : "analysis_failed";
        items[i] = { ...it, status: "failed", error: code };
        if (code === "rate_limited") break;
      }
    }
    const processed = items.filter((x: any) => x.status === "done").length;
    const failed = items.filter((x: any) => x.status === "failed").length;
    const remaining = items.filter((x: any) => x.status === "pending").length;
    const status = remaining > 0 ? "processing" : failed > 0 ? "completed_with_errors" : "completed";
    const updated = await this.repo.update("Batch", batch.id, { items, processed, failed, status });
    if (remaining === 0 && batch.status !== status) await this.audit(org.id, actor!, "batch.finished", "Batch", batch.id, { processed, failed });
    return this.publicBatch(updated);
  }

  async bulkRetry(actor: Actor | null, p: { orgId?: unknown; batchId?: unknown }) {
    const { org, role } = await this.ctx(actor, p.orgId);
    this.need(role, "bulk.run");
    const batch = await this.owned("Batch", p.batchId, org.id);
    const items = (batch.items || []).map((it: any) => (it.status === "failed" && it.message ? { ...it, status: "pending", error: undefined } : it));
    const updated = await this.repo.update("Batch", batch.id, { items, status: "processing", failed: items.filter((x: any) => x.status === "failed").length });
    return this.publicBatch(updated);
  }

  async bulkList(actor: Actor | null, p: { orgId?: unknown }) {
    const { org, role } = await this.ctx(actor, p.orgId);
    this.need(role, "investigations.view");
    const bs = await this.repo.find("Batch", { organization_id: org.id }, { sort: "-created_date", limit: 50 });
    return bs.map((b) => this.publicBatch(b));
  }

  async bulkGet(actor: Actor | null, p: { orgId?: unknown; batchId?: unknown }) {
    const { org, role } = await this.ctx(actor, p.orgId);
    this.need(role, "investigations.view");
    return this.publicBatch(await this.owned("Batch", p.batchId, org.id));
  }

  // ------------------------------------------------------------------ cases
  private async assignee(orgId: string, userId: unknown) {
    if (userId === null || userId === "" || userId === undefined) return null;
    const [m] = await this.repo.find("Membership", { organization_id: orgId, user_id: userId, status: "active" }, { limit: 1 });
    if (!m) throw invalid("assigneeId", "not_member");
    if (m.role === "viewer") throw invalid("assigneeId", "viewer_cannot_be_assigned");
    return m;
  }

  private async notifyAssignee(org: Rec, m: Rec | null, caseRec: Rec, actor: Actor) {
    if (!m || m.user_id === actor.id || !org.notifications?.case_assigned || !this.mailer) return;
    try {
      await this.mailer.send(m.email, `[${org.name}] Case assigned to you`, `${actor.full_name || actor.email} assigned you the case "${caseRec.title}" in ${org.name}.\n${this.appUrl}/business/cases/${caseRec.id}`);
    } catch { /* best effort */ }
  }

  async createCase(actor: Actor | null, p: Record<string, any>) {
    const { org, role } = await this.ctx(actor, p.orgId);
    this.need(role, "cases.create");
    const title = str(p.title, 200);
    if (title.length < 3) throw invalid("title", "too_short");
    const priority = p.priority ?? "medium";
    if (!isPriority(priority)) throw invalid("priority");
    let investigation_id: string | null = null;
    if (p.investigationId) investigation_id = (await this.owned("Investigation", p.investigationId, org.id)).id;
    let a: Rec | null = null;
    if (p.assigneeId) {
      this.need(role, "cases.assign");
      a = await this.assignee(org.id, p.assigneeId);
    }
    const c = await this.repo.create("Case", {
      organization_id: org.id,
      title,
      description: str(p.description, 2000),
      investigation_id,
      priority,
      status: "new",
      assigned_to_user_id: a?.user_id ?? null,
      assigned_to_name: a?.display_name ?? "",
      resolution: "",
      created_by_user_id: actor!.id,
      created_by_name: actor!.full_name || actor!.email,
    });
    await this.audit(org.id, actor!, "case.created", "Case", c.id, { title, priority, assignee: a?.user_id ?? null });
    await this.notifyAssignee(org, a, c, actor!);
    return c;
  }

  async listCases(actor: Actor | null, p: Record<string, any>) {
    const { org, role } = await this.ctx(actor, p.orgId);
    this.need(role, "cases.view");
    const q: Record<string, any> = { organization_id: org.id };
    if (p.status && isCaseStatus(p.status)) q.status = p.status;
    if (p.status === "open") q.status = { $nin: TERMINAL };
    if (p.priority && isPriority(p.priority)) q.priority = p.priority;
    if (p.assignee === "me") q.assigned_to_user_id = actor!.id;
    else if (p.assignee === "unassigned") q.assigned_to_user_id = null;
    else if (typeof p.assignee === "string" && p.assignee) q.assigned_to_user_id = p.assignee;
    let items = await this.repo.find("Case", q, { sort: "-created_date", limit: 500 });
    const term = str(p.q, 100).toLowerCase();
    if (term) items = items.filter((c) => c.title.toLowerCase().includes(term));
    return items;
  }

  async getCase(actor: Actor | null, p: { orgId?: unknown; caseId?: unknown }) {
    const { org, role } = await this.ctx(actor, p.orgId);
    this.need(role, "cases.view");
    const c = await this.owned("Case", p.caseId, org.id);
    const notes = await this.repo.find("CaseNote", { organization_id: org.id, case_id: c.id }, { sort: "created_date", limit: 500 });
    const activity = await this.repo.find("AuditEvent", { organization_id: org.id, target_type: "Case", target_id: c.id }, { sort: "created_date", limit: 500 });
    let investigation: Rec | null = null;
    if (c.investigation_id) investigation = await this.repo.get("Investigation", c.investigation_id);
    if (investigation && investigation.organization_id !== org.id) investigation = null;
    return { case: c, notes, activity, investigation, allowedTransitions: allowedTransitions(c.status) };
  }

  async updateCase(actor: Actor | null, p: Record<string, any>) {
    const { org, role } = await this.ctx(actor, p.orgId);
    const c = await this.owned("Case", p.caseId, org.id);
    const patch: Record<string, any> = {};
    const changes: Record<string, unknown> = {};
    let newAssignee: Rec | null = null;
    if (p.status !== undefined && p.status !== c.status) {
      this.need(role, "cases.update");
      if (!isCaseStatus(p.status)) throw invalid("status");
      const to = p.status as CaseStatus;
      if (!canTransition(c.status, to)) throw new AppError("invalid_transition", 409, { from: c.status, to });
      if (isReopen(c.status, to)) this.need(role, "cases.reopen");
      if (requiresResolution(to)) {
        const resolution = str(p.resolution, 2000) || c.resolution;
        if (!resolution) throw invalid("resolution", "required");
        patch.resolution = resolution;
      }
      patch.status = to;
      if (TERMINAL.includes(to)) patch.closed_at = this.iso();
      changes.status = { from: c.status, to };
    }
    if (p.priority !== undefined && p.priority !== c.priority) {
      this.need(role, "cases.update");
      if (!isPriority(p.priority)) throw invalid("priority");
      patch.priority = p.priority;
      changes.priority = { from: c.priority, to: p.priority };
    }
    if (p.title !== undefined) {
      this.need(role, "cases.update");
      const t = str(p.title, 200);
      if (t.length < 3) throw invalid("title", "too_short");
      patch.title = t;
    }
    if (p.assigneeId !== undefined && (p.assigneeId || null) !== (c.assigned_to_user_id || null)) {
      this.need(role, "cases.assign");
      newAssignee = await this.assignee(org.id, p.assigneeId);
      patch.assigned_to_user_id = newAssignee?.user_id ?? null;
      patch.assigned_to_name = newAssignee?.display_name ?? "";
      changes.assignee = { from: c.assigned_to_user_id ?? null, to: newAssignee?.user_id ?? null };
    }
    if (!Object.keys(patch).length) return c;
    const updated = await this.repo.update("Case", c.id, patch);
    await this.audit(org.id, actor!, "case.updated", "Case", c.id, changes);
    if (newAssignee) await this.notifyAssignee(org, newAssignee, updated, actor!);
    return updated;
  }

  async addNote(actor: Actor | null, p: { orgId?: unknown; caseId?: unknown; text?: unknown }) {
    const { org, role } = await this.ctx(actor, p.orgId);
    this.need(role, "cases.note");
    const c = await this.owned("Case", p.caseId, org.id);
    const text = str(p.text, BUSINESS_LIMITS.noteMaxChars);
    if (!text) throw invalid("text", "empty");
    const n = await this.repo.create("CaseNote", { organization_id: org.id, case_id: c.id, text, author_user_id: actor!.id, author_name: actor!.full_name || actor!.email });
    await this.audit(org.id, actor!, "case.note_added", "Case", c.id, { note: n.id });
    return n;
  }

  async deleteCase(actor: Actor | null, p: { orgId?: unknown; caseId?: unknown }) {
    const { org, role } = await this.ctx(actor, p.orgId);
    this.need(role, "cases.delete");
    const c = await this.owned("Case", p.caseId, org.id);
    for (const n of await this.repo.find("CaseNote", { organization_id: org.id, case_id: c.id }, { limit: 1000 })) await this.repo.delete("CaseNote", n.id);
    await this.repo.delete("Case", c.id);
    await this.audit(org.id, actor!, "case.deleted", "Case", c.id, { title: c.title });
    return { ok: true };
  }

  // ------------------------------------------------------------------ dashboard & reports
  async dashboard(actor: Actor | null, p: Record<string, any>) {
    const { org, role } = await this.ctx(actor, p.orgId);
    this.need(role, "dashboard.view");
    await this.applyRetention(org);
    const invs = await this.filteredInvestigations(org.id, p, 10_000);
    const cases = await this.repo.find("Case", { organization_id: org.id }, { limit: 10_000 });
    const byRisk: Record<string, number> = { "High Risk": 0, "Medium Risk": 0, "Low Risk": 0, "Insufficient Evidence": 0 };
    const byProcessing: Record<string, number> = { Completed: 0, "Partial Result": 0, Failed: 0 };
    const bySource: Record<string, number> = { single: 0, bulk: 0 };
    const days = Math.min(Math.max(Number(p.trendDays) || 14, 7), 90);
    const start = new Date(this.now().getTime() - (days - 1) * 86400_000).toISOString().slice(0, 10);
    const trend: Record<string, Record<string, number>> = {};
    for (let i = 0; i < days; i++) {
      const d = new Date(new Date(start).getTime() + i * 86400_000).toISOString().slice(0, 10);
      trend[d] = { total: 0, high: 0 };
    }
    for (const i of invs) {
      byRisk[i.risk_category] = (byRisk[i.risk_category] ?? 0) + 1;
      byProcessing[i.investigation_status] = (byProcessing[i.investigation_status] ?? 0) + 1;
      bySource[i.source] = (bySource[i.source] ?? 0) + 1;
      const d = String(i.created_date).slice(0, 10);
      if (trend[d]) {
        trend[d].total++;
        if (i.risk_category === "High Risk") trend[d].high++;
      }
    }
    const byStatus: Record<string, number> = { new: 0, under_review: 0, action_required: 0, resolved: 0, closed: 0 };
    for (const c of cases) byStatus[c.status] = (byStatus[c.status] ?? 0) + 1;
    const open = cases.filter((c) => !TERMINAL.includes(c.status));
    const activity = await this.repo.find("AuditEvent", { organization_id: org.id }, { sort: "-created_date", limit: 10 });
    return {
      totals: {
        investigations: invs.length,
        openCases: open.length,
        closedCases: cases.length - open.length,
        assignedToMe: open.filter((c) => c.assigned_to_user_id === actor!.id).length,
        unassigned: open.filter((c) => !c.assigned_to_user_id).length,
      },
      byRisk,
      byProcessing,
      bySource,
      byStatus,
      trend: Object.entries(trend).map(([date, v]) => ({ date, ...v })),
      recentInvestigations: invs.slice(0, 5).map(({ message: _m, report: _r, ...x }) => x),
      recentActivity: can(role, "audit.view") ? activity : activity.map((a) => ({ ...a, detail: {} })),
    };
  }

  async exportReport(actor: Actor | null, p: Record<string, any>) {
    const { org, role } = await this.ctx(actor, p.orgId);
    this.need(role, "reports.export");
    const includeText = p.includeMessageText === true;
    if (includeText) this.need(role, "org.update_settings"); // message text: Owner/Admin only
    const max = BUSINESS_LIMITS.exportMaxRows;
    let headers: string[];
    let rows: unknown[][];
    let total: number;
    if (p.kind === "cases") {
      const cs = await this.listCases(actor, { ...p, orgId: org.id });
      const filtered = cs.filter((c) => (!p.from || c.created_date >= p.from) && (!p.to || c.created_date.slice(0, 10) <= p.to));
      total = filtered.length;
      headers = ["case_id", "created", "title", "status", "priority", "assignee", "investigation_id", "resolution", "closed_at"];
      rows = filtered.slice(0, max).map((c) => [c.id, c.created_date, c.title, c.status, c.priority, c.assigned_to_name, c.investigation_id ?? "", c.resolution, c.closed_at ?? ""]);
    } else if (p.kind === "investigations" || p.kind === undefined) {
      const invs = await this.filteredInvestigations(org.id, p, max + 1);
      total = invs.length;
      headers = ["investigation_id", "created", "analyst", "source", "risk_category", "processing_status", "sender", "summary", "indicators", ...(includeText ? ["message_text"] : [])];
      rows = invs.slice(0, max).map((i) => [
        i.id, i.created_date, i.created_by_name, i.source, i.risk_category, i.investigation_status, i.sender, i.summary,
        (i.report?.findings || []).map((f: any) => f.title).join("; "),
        ...(includeText ? [i.message] : []),
      ]);
    } else throw invalid("kind");
    await this.audit(org.id, actor!, "report.exported", "Organization", org.id, { kind: p.kind ?? "investigations", rows: rows.length, includeText });
    return { headers, rows, csv: toCsv(headers, rows), rowCount: rows.length, truncated: total > max, organization: org.name, generated_at: this.iso() };
  }

  async auditLog(actor: Actor | null, p: { orgId?: unknown }) {
    const { org, role } = await this.ctx(actor, p.orgId);
    this.need(role, "audit.view");
    return this.repo.find("AuditEvent", { organization_id: org.id }, { sort: "-created_date", limit: 200 });
  }

  async applyRetention(org: Rec) {
    const today = this.iso().slice(0, 10);
    if (org.last_retention_run === today) return 0;
    const cutoff = new Date(this.now().getTime() - (org.retention_days || 365) * 86400_000).toISOString();
    const old = await this.repo.find("Investigation", { organization_id: org.id, created_date: { $lte: cutoff } }, { limit: 1000 });
    const linked = new Set((await this.repo.find("Case", { organization_id: org.id }, { limit: 10_000 })).filter((c) => !TERMINAL.includes(c.status)).map((c) => c.investigation_id));
    let n = 0;
    for (const i of old) if (!linked.has(i.id)) { await this.repo.delete("Investigation", i.id); n++; }
    await this.repo.update("Organization", org.id, { last_retention_run: today });
    return n;
  }

  // ------------------------------------------------------------------ dispatcher
  async handle(actor: Actor | null, action: string, params: Record<string, any> = {}) {
    const map: Record<string, (a: Actor | null, p: any) => Promise<unknown>> = {
      "org.list": (a) => this.listMyOrgs(a),
      "org.create": (a, p) => this.createOrg(a, p),
      "org.get": (a, p) => this.getOrg(a, p),
      "org.updateSettings": (a, p) => this.updateSettings(a, p),
      "org.delete": (a, p) => this.deleteOrg(a, p),
      "org.transferOwnership": (a, p) => this.transferOwnership(a, p),
      "members.list": (a, p) => this.listMembers(a, p),
      "members.changeRole": (a, p) => this.changeRole(a, p),
      "members.remove": (a, p) => this.removeMember(a, p),
      "members.leave": (a, p) => this.leave(a, p),
      "invitations.create": (a, p) => this.createInvitation(a, p),
      "invitations.list": (a, p) => this.listInvitations(a, p),
      "invitations.revoke": (a, p) => this.revokeInvitation(a, p),
      "invitations.mine": (a) => this.myInvitations(a),
      "invitations.accept": (a, p) => this.acceptInvitation(a, p),
      "invitations.decline": (a, p) => this.declineInvitation(a, p),
      "investigations.analyze": (a, p) => this.analyzeSingle(a, p),
      "investigations.list": (a, p) => this.listInvestigations(a, p),
      "investigations.get": (a, p) => this.getInvestigation(a, p),
      "investigations.delete": (a, p) => this.deleteInvestigation(a, p),
      "bulk.create": (a, p) => this.bulkCreate(a, p),
      "bulk.process": (a, p) => this.bulkProcess(a, p),
      "bulk.retry": (a, p) => this.bulkRetry(a, p),
      "bulk.list": (a, p) => this.bulkList(a, p),
      "bulk.get": (a, p) => this.bulkGet(a, p),
      "cases.create": (a, p) => this.createCase(a, p),
      "cases.list": (a, p) => this.listCases(a, p),
      "cases.get": (a, p) => this.getCase(a, p),
      "cases.update": (a, p) => this.updateCase(a, p),
      "cases.addNote": (a, p) => this.addNote(a, p),
      "cases.delete": (a, p) => this.deleteCase(a, p),
      "dashboard.stats": (a, p) => this.dashboard(a, p),
      "reports.export": (a, p) => this.exportReport(a, p),
      "audit.list": (a, p) => this.auditLog(a, p),
    };
    const fn = map[action];
    if (!fn) throw new AppError("unknown_action", 400);
    return fn(actor, params && typeof params === "object" ? params : {});
  }
}
