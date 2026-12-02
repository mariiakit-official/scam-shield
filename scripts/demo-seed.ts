// npm run demo:seed — creates the Tech Expo demo company (synthetic data) in the database from .env.
// Run it while the app is stopped. Safe to run again: an existing demo company is left as it is.
import { loadConfig } from "../server/config.ts";
import { openDb } from "../server/db/index.ts";
import { migrate } from "../server/db/migrate.ts";
import { seedDemo, DEMO_ORG, DEMO_OWNER, DEMO_ANALYST } from "../server/demo/seed.ts";

const cfg = loadConfig();
if (cfg.db.client === "sqlite" && cfg.db.file === ":memory:") {
  console.error("SQLITE_FILE is :memory: — demo data would vanish. Set SQLITE_FILE=data/demo.sqlite in .env first.");
  process.exit(1);
}
const password = process.env.DEMO_PASSWORD || "Demo2026!";
const db = await openDb(cfg.db);
await migrate(db);
const r = await seedDemo(db, { password, log: (m) => console.log(m) });
console.log(r.created ? `Sign in as ${DEMO_OWNER} (owner) or ${DEMO_ANALYST} (analyst) and open Business → ${DEMO_ORG}.` : "Nothing to do.");
process.exit(0);
