// Starts Scam Shield on http://localhost:3000 (PORT in .env).
import { networkInterfaces } from "node:os";
import { buildLlm, checkOllama } from "./ai/index.ts";
import { createApp } from "./app.ts";
import { loadConfig } from "./config.ts";
import { openDb } from "./db/index.ts";
import { migrate } from "./db/migrate.ts";
import { ConsoleMailer, SmtpMailer } from "./mail/mailer.ts";
import { googleSafeBrowsing } from "../shared/reputation.ts";
import type { EngineDeps } from "../shared/engine.ts";

const cfg = loadConfig();

/** Addresses of this computer on the home network (for opening the app on a phone). */
function lanAddresses(): string[] {
  return Object.values(networkInterfaces())
    .flat()
    .filter((n) => n && n.family === "IPv4" && !n.internal)
    .map((n) => n!.address);
}

async function main() {
  const db = await openDb(cfg.db).catch((e) => {
    console.error(`\n✗ Could not connect to the database: ${(e as Error).message}\n  Run "npm run db:check" for help.\n`);
    process.exit(1);
  });
  const pending = await migrate(db, (m) => console.log(`[db] ${m}`));
  if (pending.length) console.log(`[db] applied ${pending.length} migration(s)`);

  const { llm, status } = buildLlm(cfg.ai);
  if (cfg.ai.provider === "ollama") {
    const problem = await checkOllama(cfg.ai.ollamaUrl, cfg.ai.ollamaModel);
    if (problem) {
      status.ready = false;
      status.problem = problem;
    }
  }
  const engine: EngineDeps = { llm };
  if (cfg.safeBrowsingKey) engine.reputation = googleSafeBrowsing(cfg.safeBrowsingKey);

  let mailer: ConsoleMailer | SmtpMailer = new ConsoleMailer();
  let mailInfo = "not sent — printed in this window";
  if (cfg.smtpUrl) {
    const smtp = new SmtpMailer(cfg.smtpUrl, cfg.mailFrom);
    const problem = await smtp.check();
    if (problem) cfg.warnings.push(`SMTP login failed (${problem}). Emails are printed in this window instead.`);
    else {
      mailer = smtp;
      mailInfo = "sent through SMTP";
    }
  }

  const app = createApp({
    db,
    engine,
    mailer,
    appUrl: cfg.appUrl,
    sessionDays: cfg.sessionDays,
    devOutbox: cfg.devOutbox && mailer instanceof ConsoleMailer,
    aiStatus: status,
    feedbackAdmins: cfg.feedbackAdmins,
    allowedOrigins: cfg.allowedOrigins,
    allowLanOrigins: cfg.allowLanOrigins,
  });

  const server = app.listen(cfg.port, cfg.host, () => {
    const where = cfg.db.client === "sqlite" ? `SQLite (${cfg.db.file})` : `SQL Server ${cfg.db.mssql.server} / ${cfg.db.mssql.database}`;
    console.log(`\nScam Shield API  → http://localhost:${cfg.port}/api/health`);
    console.log(`Mode             → ${cfg.production ? "production" : "development"}`);
    if (cfg.production) console.log(`Open the app     → ${cfg.appUrl}`);
    if (!cfg.localOnly) {
      const webPort = cfg.production ? cfg.port : 5173;
      for (const ip of lanAddresses()) console.log(`On your phone    → http://${ip}:${webPort}  (same Wi-Fi)`);
    }
    console.log(`Database         → ${where}`);
    console.log(`AI               → ${status.provider}${status.model ? ` (${status.model})` : ""}${status.problem ? `  ⚠ ${status.problem}` : ""}`);
    console.log(`Emails           → ${mailInfo}`);
    if (cfg.devOutbox && mailer instanceof ConsoleMailer) console.log(`Dev emails       → also at ${cfg.appUrl}/dev/outbox (this computer only)`);
    for (const w of cfg.warnings) console.log(`⚠ ${w}`);
    console.log("");
  });
  server.on("error", (e: NodeJS.ErrnoException) => {
    if (e.code === "EADDRINUSE") console.error(`\n✗ Port ${cfg.port} is already in use. Is Scam Shield already running in another window?\n`);
    else console.error(e);
    process.exit(1);
  });

  const stop = async () => {
    server.close();
    await db.close().catch(() => {});
    process.exit(0);
  };
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
}

main();
