// Backend authorization & tenant-isolation tests for the Business Workspace service.
// These exercise the exact service code the server runs (shared/businessService.ts). The suite runs twice:
// on an in-memory repository and on SqlRepo + the real SQL schema (see vitest.config.ts).
import { describe, it, expect } from "vitest";
import { seeded, setup, users, PHISH } from "./helpers";

const code = async (p: Promise<unknown>) => {
  try {
    await p;
    return "ok";
  } catch (e: any) {
    return e.code ?? String(e);
  }
};

describe("company creation & multi-company membership", () => {
  it("creator becomes Owner; user can belong to several companies with different roles", async () => {
    const s = await seeded();
    const bobOrg = await s.svc.createOrg(users.bob, { name: "Bob Consulting" });
    const list = await s.svc.listMyOrgs(users.bob);
    expect(list.map((o) => [o.name, o.role])).toEqual([["Acme", "analyst"], ["Bob Consulting", "owner"]]);
    expect(bobOrg.role).toBe("owner");
  });
  it("requires authentication and a valid name", async () => {
    const { svc } = setup();
    expect(await code(svc.createOrg(null, { name: "X Corp" }))).toBe("unauthenticated");
    expect(await code(svc.createOrg(users.alice, { name: " " }))).toBe("validation");
  });
  it("organization id in the client request cannot grant access (changed-ID attack)", async () => {
    const s = await seeded();
    for (const action of ["org.get", "dashboard.stats", "investigations.list", "cases.list", "members.list", "bulk.list"]) {
      expect(await code(s.svc.handle(users.mallory, action, { orgId: s.acme.id })), action).toBe("not_found");
      expect(await code(s.svc.handle(users.bob, action, { orgId: s.evil.id })), action).toBe("not_found");
    }
  });
  it("unknown actions and missing orgId are rejected", async () => {
    const s = await seeded();
    expect(await code(s.svc.handle(users.alice, "org.hack", {}))).toBe("unknown_action");
    expect(await code(s.svc.handle(users.alice, "cases.list", {}))).toBe("validation");
  });
});

describe("cross-tenant isolation of records", () => {
  it("records from org A are invisible/unmodifiable from org B even with the right record ID", async () => {
    const s = await seeded();
    const inv = await s.svc.analyzeSingle(users.bob, { orgId: s.acme.id, message: PHISH, privacyConfirmed: true });
    const c = await s.svc.createCase(users.bob, { orgId: s.acme.id, title: "Phish wave", investigationId: inv.id });
    // Mallory addresses Acme's records through her own org
    expect(await code(s.svc.getInvestigation(users.mallory, { orgId: s.evil.id, id: inv.id }))).toBe("not_found");
    expect(await code(s.svc.getCase(users.mallory, { orgId: s.evil.id, caseId: c.id }))).toBe("not_found");
    expect(await code(s.svc.updateCase(users.mallory, { orgId: s.evil.id, caseId: c.id, status: "closed", resolution: "x" }))).toBe("not_found");
    expect(await code(s.svc.addNote(users.mallory, { orgId: s.evil.id, caseId: c.id, text: "pwn" }))).toBe("not_found");
    expect(await code(s.svc.deleteCase(users.mallory, { orgId: s.evil.id, caseId: c.id }))).toBe("not_found");
    // Mallory cannot link Acme's investigation to her own case
    expect(await code(s.svc.createCase(users.mallory, { orgId: s.evil.id, title: "steal", investigationId: inv.id }))).toBe("not_found");
    // ...and cannot assign an Acme member in her org
    expect(await code(s.svc.createCase(users.mallory, { orgId: s.evil.id, title: "assign", assigneeId: users.bob.id }))).toBe("validation");
    // Mallory's dashboard does not count Acme data
    const d = await s.svc.dashboard(users.mallory, { orgId: s.evil.id });
    expect(d.totals.investigations).toBe(0);
    expect(d.totals.openCases).toBe(0);
    const exp = await s.svc.exportReport(users.mallory, { orgId: s.evil.id, kind: "investigations" });
    expect(exp.rowCount).toBe(0);
  });
  it("a removed member immediately loses access to historical records (baseline D3)", async () => {
    const s = await seeded();
    const inv = await s.svc.analyzeSingle(users.bob, { orgId: s.acme.id, message: PHISH, privacyConfirmed: true });
    await s.svc.removeMember(users.alice, { orgId: s.acme.id, userId: users.bob.id });
    expect(await code(s.svc.getInvestigation(users.bob, { orgId: s.acme.id, id: inv.id }))).toBe("not_found");
    expect((await s.svc.listMyOrgs(users.bob)).length).toBe(0);
  });
  it("a new member sees records created before they joined (no stale members[] arrays)", async () => {
    const s = await seeded();
    await s.svc.analyzeSingle(users.bob, { orgId: s.acme.id, message: PHISH, privacyConfirmed: true });
    const r = await s.svc.createInvitation(users.alice, { orgId: s.acme.id, email: "erin@acme.test", role: "viewer" });
    const erin = { id: "u_erin", email: "erin@acme.test" };
    await s.svc.acceptInvitation(erin, { token: new URL(r.link).searchParams.get("token")! });
    expect((await s.svc.listInvestigations(erin, { orgId: s.acme.id })).length).toBe(1);
  });
});

describe("role enforcement (backend, not UI)", () => {
  it("viewer cannot write anything", async () => {
    const s = await seeded();
    const o = { orgId: s.acme.id };
    expect(await code(s.svc.analyzeSingle(users.carol, { ...o, message: PHISH, privacyConfirmed: true }))).toBe("forbidden");
    expect(await code(s.svc.bulkCreate(users.carol, { ...o, items: [{ message: "x y z" }], privacyConfirmed: true }))).toBe("forbidden");
    expect(await code(s.svc.createCase(users.carol, { ...o, title: "case" }))).toBe("forbidden");
    expect(await code(s.svc.exportReport(users.carol, { ...o, kind: "cases" }))).toBe("forbidden");
    expect(await code(s.svc.createInvitation(users.carol, { ...o, email: "z@z.zz" }))).toBe("forbidden");
    expect(await code(s.svc.updateSettings(users.carol, { ...o, retention_days: 90 }))).toBe("forbidden");
    // but can read
    expect(await code(s.svc.dashboard(users.carol, o))).toBe("ok");
    expect(await code(s.svc.listCases(users.carol, o))).toBe("ok");
  });
  it("analyst cannot manage members, reopen, delete, view audit, or export message text", async () => {
    const s = await seeded();
    const o = { orgId: s.acme.id };
    expect(await code(s.svc.createInvitation(users.bob, { ...o, email: "x@y.zz" }))).toBe("forbidden");
    expect(await code(s.svc.changeRole(users.bob, { ...o, userId: users.carol.id, role: "admin" }))).toBe("forbidden");
    expect(await code(s.svc.removeMember(users.bob, { ...o, userId: users.carol.id }))).toBe("forbidden");
    expect(await code(s.svc.auditLog(users.bob, o))).toBe("forbidden");
    expect(await code(s.svc.exportReport(users.bob, { ...o, includeMessageText: true }))).toBe("forbidden");
    const c = await s.svc.createCase(users.bob, { ...o, title: "Case 1" });
    await s.svc.updateCase(users.bob, { ...o, caseId: c.id, status: "closed", resolution: "done" });
    expect(await code(s.svc.updateCase(users.bob, { ...o, caseId: c.id, status: "under_review" }))).toBe("forbidden");
    expect(await code(s.svc.deleteCase(users.bob, { ...o, caseId: c.id }))).toBe("forbidden");
  });
  it("privilege escalation attempts are rejected", async () => {
    const s = await seeded();
    const o = { orgId: s.acme.id };
    // admin tries to make themselves / others owner, or demote the owner
    expect(await code(s.svc.changeRole(users.dave, { ...o, userId: users.dave.id, role: "owner" }))).toBe("forbidden");
    expect(await code(s.svc.changeRole(users.dave, { ...o, userId: users.bob.id, role: "owner" }))).toBe("forbidden");
    expect(await code(s.svc.changeRole(users.dave, { ...o, userId: users.alice.id, role: "viewer" }))).toBe("forbidden");
    expect(await code(s.svc.removeMember(users.dave, { ...o, userId: users.alice.id }))).toBe("forbidden");
    expect(await code(s.svc.createInvitation(users.dave, { ...o, email: "x@y.zz", role: "owner" }))).toBe("forbidden");
    // invalid role values
    expect(await code(s.svc.changeRole(users.alice, { ...o, userId: users.bob.id, role: "superadmin" }))).toBe("validation");
    // admin can manage non-owners
    expect(await code(s.svc.changeRole(users.dave, { ...o, userId: users.bob.id, role: "viewer" }))).toBe("ok");
    expect(await code(s.svc.analyzeSingle(users.bob, { ...o, message: PHISH, privacyConfirmed: true }))).toBe("forbidden");
  });
  it("last owner cannot be removed, demoted, or leave; ownership transfer works", async () => {
    const s = await seeded();
    const o = { orgId: s.acme.id };
    expect(await code(s.svc.leave(users.alice, o))).toBe("last_owner");
    expect(await code(s.svc.transferOwnership(users.dave, { ...o, toUserId: users.dave.id }))).toBe("forbidden");
    await s.svc.transferOwnership(users.alice, { ...o, toUserId: users.dave.id });
    const roles = Object.fromEntries((await s.svc.listMembers(users.dave, o)).map((m) => [m.user_id, m.role]));
    expect(roles[users.dave.id]).toBe("owner");
    expect(roles[users.alice.id]).toBe("admin");
    expect(await code(s.svc.changeRole(users.alice, { ...o, userId: users.dave.id, role: "admin" }))).toBe("forbidden");
    expect(await code(s.svc.leave(users.dave, o))).toBe("last_owner");
    expect(await code(s.svc.leave(users.alice, o))).toBe("ok");
  });
  it("org deletion: owner only, requires typed confirmation, removes all tenant data", async () => {
    const s = await seeded();
    const o = { orgId: s.acme.id };
    await s.svc.analyzeSingle(users.bob, { ...o, message: PHISH, privacyConfirmed: true });
    expect(await code(s.svc.deleteOrg(users.dave, { ...o, confirmName: "Acme" }))).toBe("forbidden");
    expect(await code(s.svc.deleteOrg(users.alice, { ...o, confirmName: "acme" }))).toBe("validation");
    await s.svc.deleteOrg(users.alice, { ...o, confirmName: "Acme" });
    expect(await s.repo.count("Investigation", { organization_id: s.acme.id })).toBe(0);
    expect(await s.repo.count("Membership", { organization_id: s.acme.id })).toBe(0);
    expect(await code(s.svc.dashboard(users.alice, o))).toBe("not_found");
  });
});

describe("invitations", () => {
  const tokenOf = (link: string) => new URL(link).searchParams.get("token")!;

  it("are emailed, stored only as a hash, single-use, and bound to the recipient email", async () => {
    const s = await seeded();
    const r = await s.svc.createInvitation(users.alice, { orgId: s.acme.id, email: "New.User@Acme.test", role: "analyst" });
    expect(r.email_sent).toBe(true);
    expect(s.mails.at(-1)!.to).toBe("new.user@acme.test");
    const stored = (await s.repo.find("Invitation", { email: "new.user@acme.test" }))[0];
    expect(stored.token_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.stringify(stored)).not.toContain(tokenOf(r.link));
    expect(JSON.stringify(await s.svc.listInvitations(users.alice, { orgId: s.acme.id }))).not.toContain("token_hash");
    // wrong recipient
    expect(await code(s.svc.acceptInvitation(users.mallory, { token: tokenOf(r.link) }))).toBe("invitation_wrong_recipient");
    const nu = { id: "u_new", email: "new.user@acme.test" };
    expect((await s.svc.acceptInvitation(nu, { token: tokenOf(r.link) })).role).toBe("analyst");
    // single use
    expect(await code(s.svc.acceptInvitation(nu, { token: tokenOf(r.link) }))).toBe("invitation_used");
  });
  it("expire after 7 days", async () => {
    const s = await seeded();
    const r = await s.svc.createInvitation(users.alice, { orgId: s.acme.id, email: "late@acme.test" });
    s.clock.advance(7 * 86400_000 + 1);
    expect(await code(s.svc.acceptInvitation({ id: "u_late", email: "late@acme.test" }, { token: tokenOf(r.link) }))).toBe("invitation_expired");
  });
  it("can be revoked (and revoked invites cannot be accepted)", async () => {
    const s = await seeded();
    const r = await s.svc.createInvitation(users.alice, { orgId: s.acme.id, email: "rev@acme.test" });
    await s.svc.revokeInvitation(users.dave, { orgId: s.acme.id, invitationId: r.invitation.id });
    expect(await code(s.svc.acceptInvitation({ id: "u_rev", email: "rev@acme.test" }, { token: tokenOf(r.link) }))).toBe("invitation_revoked");
    // cannot revoke another org's invitation
    const r2 = await s.svc.createInvitation(users.mallory, { orgId: s.evil.id, email: "x@evil.test" });
    expect(await code(s.svc.revokeInvitation(users.alice, { orgId: s.acme.id, invitationId: r2.invitation.id }))).toBe("not_found");
  });
  it("prevents duplicates and inviting existing members; bogus tokens rejected", async () => {
    const s = await seeded();
    await s.svc.createInvitation(users.alice, { orgId: s.acme.id, email: "dup@acme.test" });
    expect(await code(s.svc.createInvitation(users.alice, { orgId: s.acme.id, email: "DUP@acme.test" }))).toBe("duplicate_invitation");
    expect(await code(s.svc.createInvitation(users.alice, { orgId: s.acme.id, email: users.bob.email }))).toBe("already_member");
    expect(await code(s.svc.createInvitation(users.alice, { orgId: s.acme.id, email: "not-an-email" }))).toBe("validation");
    expect(await code(s.svc.acceptInvitation(users.bob, { token: "nope_nope_nope_nope_nope" }))).toBe("invitation_invalid");
  });
  it("recipient sees pending invites in-app and can accept by id; duplicate membership prevented", async () => {
    const s = await seeded();
    await s.svc.createInvitation(users.mallory, { orgId: s.evil.id, email: users.bob.email, role: "viewer" });
    const mine = await s.svc.myInvitations(users.bob);
    expect(mine.map((i) => i.organization_name)).toEqual(["Evil"]);
    expect(JSON.stringify(mine)).not.toContain("token_hash");
    await s.svc.acceptInvitation(users.bob, { invitationId: mine[0].id });
    expect((await s.svc.listMyOrgs(users.bob)).map((o) => o.role).sort()).toEqual(["analyst", "viewer"]);
    expect(await s.repo.count("Membership", { organization_id: s.evil.id, user_id: users.bob.id })).toBe(1);
  });
});

describe("investigations, bulk, cases, reports", () => {
  it("requires privacy confirmation and records evidence-backed report in the right org", async () => {
    const s = await seeded();
    expect(await code(s.svc.analyzeSingle(users.bob, { orgId: s.acme.id, message: PHISH }))).toBe("privacy_consent_required");
    const inv = await s.svc.analyzeSingle(users.bob, { orgId: s.acme.id, message: PHISH, privacyConfirmed: true, outputLanguage: "es" });
    expect(inv.organization_id).toBe(s.acme.id);
    expect(inv.risk_category).toBe("High Risk");
    expect(inv.report.summary).toMatch(/Riesgo alto/);
    expect(inv.created_by_user_id).toBe(users.bob.id);
  });
  it("respects store_message_text=false (data minimisation)", async () => {
    const s = await seeded();
    await s.svc.updateSettings(users.alice, { orgId: s.acme.id, store_message_text: false });
    const inv = await s.svc.analyzeSingle(users.bob, { orgId: s.acme.id, message: PHISH, privacyConfirmed: true });
    expect(inv.message).toBe("");
  });
  it("bulk: dedupes, processes in chunks with progress, records per-row outcome, retries failures", async () => {
    const s = await seeded();
    const items = [
      { row: 1, message: PHISH },
      { row: 2, message: PHISH.toUpperCase() }, // duplicate (case-insensitive)
      { row: 3, message: "Lunch at noon tomorrow? Let me know which place you prefer." },
      { row: 4, message: "" },
      { row: 5, message: "Your parcel is held. Pay the customs fee at http://bit.ly/x today." },
    ];
    let b = await s.svc.bulkCreate(users.bob, { orgId: s.acme.id, filename: "q3.csv", items, privacyConfirmed: true });
    expect(b.total).toBe(5);
    expect(b.skipped).toBe(2);
    expect(JSON.stringify(b)).not.toContain("customs fee"); // queued text not returned to client
    b = await s.svc.bulkProcess(users.bob, { orgId: s.acme.id, batchId: b.id });
    expect(b.status).toBe("completed");
    expect(b.items.map((i: any) => i.status)).toEqual(["done", "duplicate", "done", "invalid", "done"]);
    const stored = await s.repo.get("Batch", b.id);
    expect(stored!.items.every((i: any) => !("message" in i) || i.status !== "done")).toBe(true);
    const invs = await s.svc.listInvestigations(users.alice, { orgId: s.acme.id, batchId: b.id });
    expect(invs).toHaveLength(3);
    expect(invs.every((i) => i.source === "bulk")).toBe(true);
    // failure + retry
    const failing = new (s.svc.constructor as any)({ repo: s.repo, now: s.clock.now, engine: { llm: async () => { throw new Error("x"); } } });
    const b2 = await failing.bulkCreate(users.bob, { orgId: s.acme.id, items: [{ message: "one two three four five six" }], privacyConfirmed: true });
    const r2 = await failing.bulkProcess(users.bob, { orgId: s.acme.id, batchId: b2.id });
    expect(r2.items[0].status).toBe("done"); // LLM failure degrades to Partial Result, not a failed row
    expect((await s.repo.get("Investigation", r2.items[0].investigation_id))!.investigation_status).toBe("Partial Result");
    expect(await code(s.svc.bulkProcess(users.mallory, { orgId: s.evil.id, batchId: b.id }))).toBe("not_found");
    expect(await code(s.svc.bulkCreate(users.bob, { orgId: s.acme.id, items: Array.from({ length: 201 }, () => ({ message: "x" })), privacyConfirmed: true }))).toBe("validation");
  });
  it("case lifecycle: assignment rules, transitions, resolution, append-only notes, activity", async () => {
    const s = await seeded();
    const o = { orgId: s.acme.id };
    const c = await s.svc.createCase(users.bob, { ...o, title: "Invoice fraud", priority: "high", assigneeId: users.bob.id });
    expect(c.status).toBe("new");
    expect(await code(s.svc.createCase(users.bob, { ...o, title: "x", assigneeId: users.carol.id }))).toBe("validation"); // viewer
    expect(await code(s.svc.updateCase(users.bob, { ...o, caseId: c.id, status: "bogus" }))).toBe("validation");
    await s.svc.updateCase(users.bob, { ...o, caseId: c.id, status: "under_review" });
    await s.svc.updateCase(users.bob, { ...o, caseId: c.id, status: "action_required", assigneeId: users.dave.id });
    expect(s.mails.at(-1)!.to).toBe(users.dave.email);
    expect(await code(s.svc.updateCase(users.bob, { ...o, caseId: c.id, status: "resolved" }))).toBe("validation");
    await s.svc.updateCase(users.bob, { ...o, caseId: c.id, status: "resolved", resolution: "Blocked sender" });
    expect(await code(s.svc.updateCase(users.bob, { ...o, caseId: c.id, status: "new" }))).toBe("invalid_transition");
    await s.svc.updateCase(users.dave, { ...o, caseId: c.id, status: "under_review" }); // reopen by admin
    await s.svc.addNote(users.bob, { ...o, caseId: c.id, text: "Called the vendor" });
    const full = await s.svc.getCase(users.carol, { ...o, caseId: c.id });
    expect(full.notes.map((n) => n.text)).toEqual(["Called the vendor"]);
    expect(full.activity.map((a) => a.action)).toEqual(["case.created", "case.updated", "case.updated", "case.updated", "case.updated", "case.note_added"]);
    expect(full.case.status).toBe("under_review");
  });
  it("dashboard & exports are accurate and org-scoped; filters apply", async () => {
    const s = await seeded();
    const o = { orgId: s.acme.id };
    await s.svc.analyzeSingle(users.bob, { ...o, message: PHISH, privacyConfirmed: true });
    await s.svc.analyzeSingle(users.bob, { ...o, message: "See you at the team lunch on Friday at noon near the office.", privacyConfirmed: true });
    await s.svc.analyzeSingle(users.mallory, { orgId: s.evil.id, message: PHISH, privacyConfirmed: true });
    await s.svc.createCase(users.bob, { ...o, title: "Case A", assigneeId: users.bob.id });
    const d = await s.svc.dashboard(users.bob, o);
    expect(d.totals).toMatchObject({ investigations: 2, openCases: 1, assignedToMe: 1, unassigned: 0 });
    expect(d.byRisk["High Risk"]).toBe(1);
    expect(d.byRisk["Low Risk"]).toBe(1);
    expect(d.trend.at(-1)).toMatchObject({ date: "2026-11-02", total: 2, high: 1 });
    const hi = await s.svc.dashboard(users.bob, { ...o, risk: "High Risk" });
    expect(hi.totals.investigations).toBe(1);
    const exp = await s.svc.exportReport(users.bob, { ...o, kind: "investigations", risk: "High Risk" });
    expect(exp.rowCount).toBe(1);
    expect(exp.headers).not.toContain("message_text");
    const withText = await s.svc.exportReport(users.alice, { ...o, includeMessageText: true });
    expect(withText.headers).toContain("message_text");
    expect(withText.csv).toContain("PayPal");
    const audit = await s.svc.auditLog(users.alice, o);
    expect(audit.some((a) => a.action === "report.exported")).toBe(true);
  });
  it("retention deletes expired investigations not linked to open cases", async () => {
    const s = await seeded();
    const o = { orgId: s.acme.id };
    await s.svc.updateSettings(users.alice, { ...o, retention_days: 30 });
    const keep = await s.svc.analyzeSingle(users.bob, { ...o, message: PHISH, privacyConfirmed: true });
    await s.svc.analyzeSingle(users.bob, { ...o, message: "Old newsletter about our summer picnic and team photos.", privacyConfirmed: true });
    await s.svc.createCase(users.bob, { ...o, title: "Keep me", investigationId: keep.id });
    s.clock.advance(31 * 86400_000);
    const d = await s.svc.dashboard(users.bob, o);
    expect(d.totals.investigations).toBe(1);
    expect(await code(s.svc.updateSettings(users.alice, { ...o, retention_days: 5 }))).toBe("validation");
  });
  it("daily analysis quota is enforced", async () => {
    const s = await seeded();
    const { BUSINESS_LIMITS } = await import("../../shared/businessService.ts");
    await s.repo.create("UsageCounter", { key: `analyze:user:${users.bob.id}:2026-11-02`, count: BUSINESS_LIMITS.dailyAnalysesPerUser });
    expect(await code(s.svc.analyzeSingle(users.bob, { orgId: s.acme.id, message: PHISH, privacyConfirmed: true }))).toBe("rate_limited");
  });
});

describe("personal workspace", () => {
  it("history is consent-based, private to its owner, exportable and deletable", async () => {
    const s = await seeded();
    const unsaved = await s.personal.analyze(users.bob, { message: PHISH, privacyConfirmed: true });
    expect(unsaved.meta.savedId).toBeNull();
    expect(await s.repo.count("PersonalInvestigation", {})).toBe(0);
    const saved = await s.personal.analyze(users.bob, { message: PHISH, privacyConfirmed: true, saveToHistory: true });
    const rec = await s.repo.get("PersonalInvestigation", saved.meta.savedId!);
    expect(rec!.message).toBe(""); // message text not stored unless explicitly chosen
    expect(await code(s.personal.get(users.mallory, { id: saved.meta.savedId }))).toBe("not_found");
    expect(await code(s.personal.remove(users.mallory, { id: saved.meta.savedId }))).toBe("not_found");
    expect((await s.personal.list(users.mallory)).length).toBe(0);
    const exp = await s.personal.exportData(users.bob);
    expect(exp.personal_history).toHaveLength(1);
    expect(exp.company_memberships.map((m) => m.name)).toEqual(["Acme"]);
    expect((await s.personal.removeAll(users.bob)).deleted).toBe(1);
    expect(await code(s.personal.analyze(null, { message: PHISH, privacyConfirmed: true }))).toBe("unauthenticated");
    expect(await code(s.personal.analyze(users.bob, { message: PHISH }))).toBe("privacy_consent_required");
  });
  it("account data deletion is blocked while sole owner, then removes memberships", async () => {
    const s = await seeded();
    expect(await code(s.personal.deleteAccountData(users.alice, { confirm: "DELETE" }))).toBe("sole_owner");
    expect(await code(s.personal.deleteAccountData(users.bob, { confirm: "yes" }))).toBe("validation");
    const r = await s.personal.deleteAccountData(users.bob, { confirm: "DELETE" });
    expect(r.memberships_removed).toBe(1);
    expect((await s.svc.listMyOrgs(users.bob)).length).toBe(0);
  });
});
