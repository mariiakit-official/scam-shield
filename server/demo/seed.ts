// Tech Expo demo workspace: "ScamShield Demo Organization" with clearly labeled SYNTHETIC records.
// Uses the app's own services (same permission checks and engine), rules only (no AI calls, no cost).
// Safe to run again: if the demo organization already exists for the demo owner, nothing is changed.
// It only creates its own organization and demo users; it never touches other companies or personal data.
import { SqlRepo } from "../db/sqlRepo.ts";
import { AuthStore } from "../auth/store.ts";
import { hashPassword } from "../auth/passwords.ts";
import { BusinessService, type Actor } from "../../shared/businessService.ts";
import type { SqlDriver } from "../db/driver.ts";

export const DEMO_ORG = "ScamShield Demo Organization";
export const DEMO_OWNER = "owner@scamshield.demo";
export const DEMO_ANALYST = "analyst@scamshield.demo";
const LABEL = "[SYNTHETIC DEMO] ";

// Invented companies and people. Links are reserved test domains (.invalid / .example / .test).
export const DEMO_MESSAGES: { title: string; sender: string; message: string }[] = [
  { title: "CEO impersonation: urgent gift cards", sender: "Daniel Price (CEO) <ceo.dprice@gmail.com>",
    message: "Hi, I'm in a meeting and can't talk. I need you to buy 5 Apple gift cards of $200 each for a client today. Keep this confidential and send me the codes as soon as possible." },
  { title: "Fake invoice with new bank details", sender: "Accounts <billing@northwind-supplies.co.invalid>",
    message: "Please find attached invoice #INV-4471. Note: our bank details have changed. Pay the outstanding balance of $18,450 to the new account today to avoid late fees. Do not use the old account." },
  { title: "Vendor payment change request", sender: "Contoso Logistics <finance@contoso-logistics-payments.top>",
    message: "Due to an audit, all future payments must go to our new account. Please update your records immediately and confirm by replying to this email only. Do not call our office, the lines are down." },
  { title: "Credential theft: Microsoft 365 login", sender: "IT Helpdesk <it-support@m1crosoft-365.example>",
    message: "Your mailbox password expires in 2 hours. Verify your account now to keep access: https://m1crosoft-365.example/login . You will need your username and password." },
  { title: "Suspicious document-sharing request", sender: "Shared via DocSafe <noreply@docsafe-share.xyz>",
    message: "A secure document 'Q4 Salary Review.pdf' was shared with you. Sign in with your work email and password to view it within 24 hours: http://198.51.100.23/view" },
  { title: "Legitimate: team meeting update", sender: "Priya Shah <priya.shah@example.com>",
    message: "Hi team, tomorrow's planning meeting moves to Room 4B at 10:00. The agenda is the same as last week. See you there." },
  { title: "Ambiguous: new supplier introduction", sender: "Marco Silva <marco@fabrikam-tools.example>",
    message: "Hello, we met at the trade fair last month. I'd like to introduce our tool catalogue for next year. Would you have time for a short call next week?" },
  { title: "Ambiguous: payroll question", sender: "HR Team <hr@example.com>",
    message: "Can you check your payroll details in the HR portal this week? Some records were updated after the system change." },
];

export interface SeedResult { created: boolean; orgId: string; investigations: number; cases: number }

async function ensureUser(store: AuthStore, email: string, name: string, password: string) {
  const existing = await store.userByEmail(email);
  if (existing) {
    if (!existing.email_verified) await store.updateUser(existing.id, { email_verified: true });
    return existing;
  }
  const u = await store.createUser(email, await hashPassword(password), name);
  await store.updateUser(u.id, { email_verified: true });
  return u;
}

export async function seedDemo(db: SqlDriver, opts: { password: string; now?: () => Date; log?: (m: string) => void }): Promise<SeedResult> {
  const log = opts.log ?? (() => {});
  const now = opts.now ?? (() => new Date());
  const repo = new SqlRepo(db, now);
  const store = new AuthStore(db, now);
  const mailer = { send: async () => {} };
  const business = new BusinessService({ repo, engine: { llm: null }, mailer, appUrl: "http://localhost", now });

  const ownerUser = await ensureUser(store, DEMO_OWNER, "Olena (Demo Owner)", opts.password);
  const analystUser = await ensureUser(store, DEMO_ANALYST, "Alex (Demo Analyst)", opts.password);
  const owner: Actor = { id: ownerUser.id, email: ownerUser.email, full_name: ownerUser.full_name };
  const analyst: Actor = { id: analystUser.id, email: analystUser.email, full_name: analystUser.full_name };

  const mine = (await business.handle(owner, "org.list")) as any[];
  const existing = mine.find((o) => (o.name ?? o.organization?.name) === DEMO_ORG);
  if (existing) {
    const orgId = existing.id ?? existing.organization?.id;
    log(`"${DEMO_ORG}" already exists — nothing changed.`);
    return { created: false, orgId, investigations: 0, cases: 0 };
  }

  const org = (await business.handle(owner, "org.create", { name: DEMO_ORG, description: "Synthetic demo data for the Tech Expo. All people, companies and messages are invented." })) as any;
  const orgId = org.id ?? org.organization?.id;
  await business.handle(owner, "invitations.create", { orgId, email: DEMO_ANALYST, role: "analyst" });
  const inv = ((await business.handle(analyst, "invitations.mine")) as any[]).find((i) => i.organization_id === orgId || i.organization_name === DEMO_ORG) ?? ((await business.handle(analyst, "invitations.mine")) as any[])[0];
  await business.handle(analyst, "invitations.accept", { invitationId: inv.id });

  const ids: string[] = [];
  for (const m of DEMO_MESSAGES) {
    const r = (await business.handle(owner, "investigations.analyze", { orgId, message: m.message, sender: m.sender, privacyConfirmed: true, outputLanguage: "en" })) as any;
    ids.push(r.id ?? r.investigation?.id);
  }
  const caseOf = async (i: number, title: string, priority: string, assignee?: string) =>
    ((await business.handle(owner, "cases.create", { orgId, investigationId: ids[i], title: LABEL + title, priority, assigneeId: assignee })) as any);
  const c1 = await caseOf(0, "CEO gift-card request sent to 3 staff", "high", analyst.id);
  const c2 = await caseOf(1, "Invoice with changed bank details", "high", analyst.id);
  const c3 = await caseOf(3, "Fake Microsoft 365 password page", "medium");
  const c4 = await caseOf(2, "Vendor asks to change payment account", "high");
  const id = (c: any) => c.id ?? c.case?.id;
  await business.handle(analyst, "cases.addNote", { orgId, caseId: id(c1), text: "Confirmed with the CEO by phone: he did not send this. Staff warned; nobody bought cards." });
  await business.handle(analyst, "cases.update", { orgId, caseId: id(c1), status: "resolved", resolution: "Confirmed impersonation. No payment made." });
  await business.handle(analyst, "cases.update", { orgId, caseId: id(c2), status: "under_review" });
  await business.handle(owner, "cases.update", { orgId, caseId: id(c3), status: "action_required" });
  await business.handle(owner, "cases.addNote", { orgId, caseId: id(c4), text: "Calling the vendor on the number in our contract before any change." });
  log(`Created "${DEMO_ORG}" with ${ids.length} synthetic investigations and 4 cases.`);
  return { created: true, orgId, investigations: ids.length, cases: 4 };
}
