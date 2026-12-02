import { BusinessService, type Actor } from "../../shared/businessService.ts";
import { PersonalService } from "../../shared/personalService.ts";
import { InMemoryRepo, type Repo } from "../../shared/repo.ts";
import { SqlRepo } from "../../server/db/sqlRepo.ts";
import { SqliteDriver } from "../../server/db/sqlite.ts";
import { listMigrations, tsqlToSqlite } from "../../server/db/migrate.ts";

export const users = {
  alice: { id: "u_alice", email: "alice@acme.test", full_name: "Alice Owner" },
  bob: { id: "u_bob", email: "bob@acme.test", full_name: "Bob Analyst" },
  carol: { id: "u_carol", email: "carol@acme.test", full_name: "Carol Viewer" },
  dave: { id: "u_dave", email: "dave@acme.test", full_name: "Dave Admin" },
  mallory: { id: "u_mallory", email: "mallory@evil.test", full_name: "Mallory Other" },
} satisfies Record<string, Actor>;

/**
 * REPO=memory (default) runs the services on the in-memory repo; REPO=sqlite runs the very same tests on
 * SqlRepo + a fresh SQLite database built from the real SQL Server migration files.
 */
export const REPO_KIND = process.env.REPO === "sqlite" ? "sqlite" : "memory";

export function sqliteRepo(now: () => Date) {
  const db = new SqliteDriver();
  for (const m of listMigrations()) db.execScriptSync(tsqlToSqlite(m.sql));
  return new SqlRepo(db, now);
}

function makeRepo(now: () => Date): Repo & { snapshot?: unknown } {
  return REPO_KIND === "sqlite" ? sqliteRepo(now) : new InMemoryRepo(now);
}

export function setup() {
  let t = new Date("2026-11-02T12:00:00Z").getTime();
  const clock = { now: () => new Date(t), advance: (ms: number) => (t += ms) };
  const repo = makeRepo(clock.now);
  const mails: { to: string; subject: string; body: string }[] = [];
  let tok = 0;
  const svc = new BusinessService({
    repo,
    now: clock.now,
    randomToken: () => `tok_${++tok}_${"x".repeat(24)}`,
    mailer: { send: async (to, subject, body) => void mails.push({ to, subject, body }) },
    appUrl: "https://app.test",
  });
  const personal = new PersonalService(repo, {}, clock.now);
  return { svc, repo, clock, mails, personal };
}

/** Org "Acme" with alice=owner, dave=admin, bob=analyst, carol=viewer; plus Mallory's own org "Evil". */
export async function seeded() {
  const s = setup();
  const acme = await s.svc.createOrg(users.alice, { name: "Acme" });
  const invite = async (email: string, role: string, who: Actor) => {
    const r = await s.svc.createInvitation(users.alice, { orgId: acme.id, email, role });
    await s.svc.acceptInvitation(who, { token: new URL(r.link).searchParams.get("token")! });
  };
  await invite(users.dave.email, "admin", users.dave);
  await invite(users.bob.email, "analyst", users.bob);
  await invite(users.carol.email, "viewer", users.carol);
  const evil = await s.svc.createOrg(users.mallory, { name: "Evil" });
  return { ...s, acme, evil };
}

export const PHISH = "URGENT: Your PayPal account is suspended. Verify your password and the OTP at http://paypa1-secure.top/login now.";
