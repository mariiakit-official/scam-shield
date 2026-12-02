// npm run db:setup   → creates the database (if missing) and all tables
// npm run db:migrate → applies new migration files only
// npm run db:check   → connects, and compares the live tables/columns with server/db/schema.ts
import { loadConfig } from "../config.ts";
import type { SqlDriver } from "./driver.ts";
import { openDb } from "./index.ts";
import { migrate } from "./migrate.ts";
import { MssqlDriver } from "./mssql.ts";
import { AUTH_TABLES, BASE_COLUMNS, TABLES } from "./schema.ts";

const cfg = loadConfig();
const cmd = process.argv[2] ?? "check";

function describeTarget() {
  if (cfg.db.client === "sqlite") return `SQLite file ${cfg.db.file}`;
  const m = cfg.db.mssql;
  return `SQL Server "${m.server}", database "${m.database}", ${m.auth === "windows" ? `Windows Authentication via ${m.odbcDriver}` : `SQL login "${m.user}"`}`;
}

function hint(e: Error) {
  const msg = e.message || String(e);
  const tips: string[] = [];
  if (/Data source name not found|IM002|driver/i.test(msg)) tips.push(`The ODBC driver "${cfg.db.client === "mssql" ? cfg.db.mssql.odbcDriver : ""}" is not installed. Install "ODBC Driver 17 (or 18) for SQL Server" from Microsoft, or set DB_ODBC_DRIVER in .env to the one you have (Windows: search "ODBC Data Sources" → Drivers tab).`);
  if (/msnodesqlv8/i.test(msg)) tips.push("Run: npm install msnodesqlv8");
  if (/Login failed|18456/i.test(msg)) tips.push("SQL Server rejected the login. With Windows Authentication your Windows user must be allowed to connect (it is, if SSMS connects with Windows Authentication).");
  if (/Cannot open database|4060/i.test(msg)) tips.push("The database does not exist yet — run: npm run db:setup");
  if (/server was not found|not accessible|ENOTFOUND|ESOCKET|53\b|timeout/i.test(msg)) tips.push('Check DB_SERVER in .env — use exactly the "Server name" shown in the SSMS Connect dialog (e.g. localhost\\SQLEXPRESS). Make sure the SQL Server service is running.');
  return tips.length ? "\n  Tip: " + tips.join("\n  Tip: ") : "";
}

async function setupMssql() {
  if (cfg.db.client !== "mssql") return;
  const m = cfg.db.mssql;
  if (!/^[A-Za-z0-9_]+$/.test(m.database)) throw new Error("DB_NAME may only contain letters, digits and _");
  const master = await MssqlDriver.connect(m, "master");
  try {
    const rows = await master.query("SELECT DB_ID(@p0) AS id", [{ value: m.database, type: "string" }]);
    if (rows[0]?.id == null) {
      console.log(`Creating database [${m.database}] …`);
      await master.execScript(`CREATE DATABASE [${m.database}]`);
    } else {
      console.log(`Database [${m.database}] already exists.`);
    }
  } finally {
    await master.close();
  }
}

async function check(db: SqlDriver) {
  const expected: Record<string, string[]> = { ...AUTH_TABLES };
  for (const t of Object.values(TABLES)) expected[t.table] = [...Object.keys(BASE_COLUMNS), ...Object.keys(t.columns)];
  const rows =
    db.dialect === "mssql"
      ? await db.query<{ t: string; c: string }>("SELECT TABLE_NAME AS t, COLUMN_NAME AS c FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = 'dbo'")
      : (await Promise.all(Object.keys(expected).map(async (t) => (await db.query<{ name: string }>(`SELECT name FROM pragma_table_info('${t}')`)).map((r) => ({ t, c: r.name }))))).flat();
  const live = new Map<string, Set<string>>();
  for (const r of rows) (live.get(r.t) ?? live.set(r.t, new Set()).get(r.t)!).add(r.c);
  let problems = 0;
  for (const [table, cols] of Object.entries(expected)) {
    const have = live.get(table);
    if (!have) {
      console.log(`  ✗ table ${table} is missing`);
      problems++;
      continue;
    }
    const missing = cols.filter((c) => !have.has(c));
    if (missing.length) {
      console.log(`  ✗ ${table}: missing columns ${missing.join(", ")}`);
      problems++;
    } else console.log(`  ✓ ${table} (${cols.length} columns)`);
  }
  return problems;
}

async function main() {
  console.log(`Database: ${describeTarget()}`);
  if (cmd === "setup") await setupMssql();
  const db = await openDb(cfg.db);
  try {
    if (cmd === "setup" || cmd === "migrate") {
      const applied = await migrate(db, (m) => console.log(`  ${m}`));
      console.log(applied.length ? `Applied ${applied.length} migration(s).` : "Schema is up to date.");
    }
    if (cmd === "check" || cmd === "setup") {
      console.log("Checking tables:");
      const problems = await check(db);
      console.log(problems ? `\n${problems} problem(s). Run: npm run db:setup` : "\nAll tables match server/db/schema.ts ✔");
      process.exitCode = problems ? 1 : 0;
    }
  } finally {
    await db.close();
  }
}

main().catch((e) => {
  console.error(`\n✗ ${(e as Error).message}${hint(e as Error)}`);
  process.exitCode = 1;
});
