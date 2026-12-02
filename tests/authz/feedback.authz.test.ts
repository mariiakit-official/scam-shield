import { describe, it, expect } from "vitest";
import { REPO_KIND, sqliteRepo } from "./helpers";
import { InMemoryRepo } from "../../shared/repo";
import { FeedbackService } from "../../shared/feedbackService";

const alice = { id: "u-alice", email: "alice@test.example", full_name: "Alice" };
const bob = { id: "u-bob", email: "bob@test.example", full_name: "Bob" };
const admin = { id: "u-admin", email: "owner@scamshield.demo", full_name: "Owner" };

async function setup() {
  let t = Date.parse("2026-12-01T12:00:00Z");
  const now = () => new Date((t += 1000));
  const repo = REPO_KIND === "sqlite" ? sqliteRepo(now) : new InMemoryRepo(now);
  const svc = new FeedbackService(repo, ["OWNER@scamshield.demo"]);
  return { repo, svc };
}

describe("Rating feedback", () => {
  it("records agreement and disagreement; needs sign-in; validates the ratings", async () => {
    const { svc } = await setup();
    await expect(svc.submit(null, { appRisk: "Low Risk", agrees: true })).rejects.toMatchObject({ code: "unauthenticated" });
    await expect(svc.submit(alice, { appRisk: "Huge", agrees: true })).rejects.toMatchObject({ code: "validation" });
    await expect(svc.submit(alice, { appRisk: "Low Risk", userRisk: "Very bad" })).rejects.toMatchObject({ code: "validation" });
    await svc.submit(alice, { appRisk: "Medium Risk", agrees: true });
    await svc.submit(alice, { appRisk: "Medium Risk", userRisk: "High Risk", comment: "It asked for my bank PIN" });
    await svc.submit(bob, { appRisk: "High Risk", userRisk: "Low Risk" });
    await svc.submit(bob, { appRisk: "Low Risk", userRisk: "Not sure" });
    const s = await svc.stats(admin);
    expect(s.total).toBe(4);
    expect(s.agreed).toBe(1);
    expect(s.agreeRate).toBe(25);
    expect(s.matrix["Medium Risk"]["High Risk"]).toBe(1);
    expect(s.underRated).toBe(1);
    expect(s.overRated).toBe(1);
    expect(s.latestDisagreements).toHaveLength(3);
    expect(s.latestDisagreements[0]).not.toHaveProperty("user_id");
  });

  it("stores the message only with consent, and removes personal data even then", async () => {
    const { repo, svc } = await setup();
    await svc.submit(alice, { appRisk: "Low Risk", userRisk: "High Risk", message: "secret text", shareMessage: false });
    await svc.submit(alice, { appRisk: "Low Risk", userRisk: "High Risk", message: "Call me at +1 555 010 0199 or anna@example.com, pay at http://bad.example/x", sender: "anna@example.com", shareMessage: true, comment: "my email is anna@example.com" });
    const rows = await repo.find("RatingFeedback", {}, { sort: "created_date" });
    expect(rows[0].message).toBe("");
    expect(rows[1].message).not.toContain("anna@example.com");
    expect(rows[1].message).toContain("bad.example");
    expect(rows[1].sender).not.toContain("anna@example.com");
    expect(rows[1].comment).not.toContain("anna@example.com");
    const ex = await svc.exportForEval(admin);
    expect(ex.samples).toHaveLength(1);
    expect(ex.samples[0].expected).toEqual(["High Risk"]);
  });

  it("only the app owner (FEEDBACK_ADMINS) can see results", async () => {
    const { svc } = await setup();
    await expect(svc.stats(alice)).rejects.toMatchObject({ code: "forbidden" });
    await expect(svc.exportForEval(bob)).rejects.toMatchObject({ code: "forbidden" });
    expect(await svc.handle(alice, "whoami")).toEqual({ admin: false });
    expect(await svc.handle(admin, "whoami")).toEqual({ admin: true });
  });

  it("business feedback needs active membership of that company and its own investigation", async () => {
    const { repo, svc } = await setup();
    const org = await repo.create("Organization", { name: "Acme", status: "active" });
    const other = await repo.create("Organization", { name: "Other", status: "active" });
    await repo.create("Membership", { organization_id: org.id, user_id: alice.id, role: "analyst", status: "active" });
    const inv = await repo.create("Investigation", { organization_id: org.id, risk_category: "Medium Risk" });
    const otherInv = await repo.create("Investigation", { organization_id: other.id, risk_category: "Low Risk" });
    await expect(svc.submit(bob, { source: "business", orgId: org.id, appRisk: "Medium Risk", agrees: true })).rejects.toMatchObject({ code: "forbidden" });
    await expect(svc.submit(alice, { source: "business", orgId: org.id, investigationId: otherInv.id, appRisk: "Low Risk", agrees: true })).rejects.toMatchObject({ code: "not_found" });
    const first = await svc.submit(alice, { source: "business", orgId: org.id, investigationId: inv.id, appRisk: "Medium Risk", agrees: true });
    const again = await svc.submit(alice, { source: "business", orgId: org.id, investigationId: inv.id, appRisk: "Medium Risk", userRisk: "High Risk" });
    expect(again).toEqual({ id: first.id, updated: true });
    expect(await repo.count("RatingFeedback", {})).toBe(1);
  });

  it("personal feedback on a saved report must be the user's own report", async () => {
    const { repo, svc } = await setup();
    const mine = await repo.create("PersonalInvestigation", { owner_user_id: alice.id, risk_category: "Low Risk", report: {} });
    await expect(svc.submit(bob, { investigationId: mine.id, appRisk: "Low Risk", agrees: true })).rejects.toMatchObject({ code: "not_found" });
    await expect(svc.submit(alice, { investigationId: mine.id, appRisk: "Low Risk", agrees: true })).resolves.toMatchObject({ updated: false });
  });
});
