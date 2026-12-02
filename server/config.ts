// Reads settings from environment variables (.env in the project folder). See .env.example.
import "dotenv/config";
import type { MssqlConfig } from "./db/mssql.ts";
import { isLoopbackHost } from "./origins.ts";

const env = (k: string, d = "") => (process.env[k] ?? d).trim();
/** Like env(), but an empty value (KEY= in .env) also means "use the default". */
const envOr = (k: string, d: string) => env(k) || d;
const bool = (k: string, d: boolean) => {
  const v = env(k);
  return v ? ["1", "true", "yes", "on"].includes(v.toLowerCase()) : d;
};

export type AiProvider = "claude" | "ollama" | "none";

export interface AppConfig {
  port: number;
  /** Network address the server listens on. 127.0.0.1 = only this computer. */
  host: string;
  /** True when only this computer can reach the server. */
  localOnly: boolean;
  appUrl: string;
  production: boolean;
  /** Extra browser origins allowed to call the API (besides APP_URL). */
  allowedOrigins: string[];
  /** Development: also accept requests from phones/tablets on the home network. */
  allowLanOrigins: boolean;
  db: { client: "mssql"; mssql: MssqlConfig } | { client: "sqlite"; file: string };
  ai: {
    provider: AiProvider;
    anthropicKey: string;
    anthropicModel: string;
    ollamaUrl: string;
    ollamaModel: string;
  };
  safeBrowsingKey: string;
  /** SMTP connection URL for real email, e.g. smtps://user:pass@smtp.example.com:465 */
  smtpUrl: string;
  mailFrom: string;
  devOutbox: boolean;
  /** Emails allowed to see rating feedback results (FEEDBACK_ADMINS, comma-separated). */
  feedbackAdmins: string[];
  sessionDays: number;
  /** Problems found in the settings, printed when the server starts. */
  warnings: string[];
}

export { isLoopbackHost };

export function loadConfig(): AppConfig {
  const warnings: string[] = [];
  const production = env("NODE_ENV") === "production";
  const port = Number(envOr("PORT", "3000"));
  const host = envOr("HOST", "127.0.0.1");
  const localOnly = isLoopbackHost(host);
  const client = env("DB_CLIENT", "mssql") === "sqlite" ? "sqlite" : "mssql";
  const provider = env("AI_PROVIDER", "none").toLowerCase();

  // APP_URL = the address people open in the browser (used in emailed links and the request-origin check).
  // Development: the Vite dev server (5173). Production: this server itself (PORT) or your real domain.
  const ownUrl = `http://localhost:${port}`;
  let appUrl = envOr("APP_URL", production ? ownUrl : "http://localhost:5173").replace(/\/+$/, "");
  if (production) {
    try {
      const u = new URL(appUrl);
      if (isLoopbackHost(u.hostname) && u.port !== String(port)) {
        warnings.push(`APP_URL=${appUrl} is the development address. In production the app runs on ${ownUrl}, so that is used instead.`);
        appUrl = ownUrl;
      }
    } catch {
      warnings.push(`APP_URL="${appUrl}" is not a valid address; using ${ownUrl}.`);
      appUrl = ownUrl;
    }
  }

  const smtpUrl = env("SMTP_URL");
  // The dev outbox page shows everyone's sign-up codes and reset links. It is only ever turned on
  // when nobody else can reach this server (HOST is 127.0.0.1) — never on a phone-reachable or public server.
  const outboxWanted = bool("DEV_OUTBOX", !production);
  const devOutbox = outboxWanted && localOnly && !smtpUrl;
  if (outboxWanted && !localOnly && env("DEV_OUTBOX")) {
    warnings.push(`DEV_OUTBOX is ignored because HOST=${host} lets other devices reach this server. Sign-up codes are printed in this window instead.`);
  }
  if (production && !localOnly && !smtpUrl) {
    warnings.push("No SMTP_URL: emails (sign-up codes, password resets, invitations) are only printed in this window. Set SMTP_URL before letting other people sign up.");
  }
  if (production && !appUrl.startsWith("https://") && !localOnly) {
    warnings.push("APP_URL is not https://. On a public server, put the app behind HTTPS so sign-in cookies are protected.");
  }

  const allowedOrigins = env("ALLOWED_ORIGINS")
    .split(",")
    .map((s) => s.trim().replace(/\/+$/, ""))
    .filter(Boolean);
  // The app's own address always works (http://localhost:PORT and 127.0.0.1:PORT), plus the Vite dev server in development.
  allowedOrigins.push(ownUrl, `http://127.0.0.1:${port}`);
  if (!production) allowedOrigins.push("http://localhost:5173", "http://127.0.0.1:5173");

  return {
    port,
    host,
    localOnly,
    appUrl,
    production,
    allowedOrigins: [...new Set(allowedOrigins)],
    allowLanOrigins: !production && !localOnly,
    db:
      client === "sqlite"
        ? { client, file: env("SQLITE_FILE", "data/scam-shield.sqlite") }
        : {
            client,
            mssql: {
              server: env("DB_SERVER", "localhost"),
              database: env("DB_NAME", "ScamShield"),
              auth: env("DB_AUTH", "windows") === "sql" ? "sql" : "windows",
              user: env("DB_USER"),
              password: env("DB_PASSWORD"),
              odbcDriver: env("DB_ODBC_DRIVER", "ODBC Driver 17 for SQL Server"),
              trustServerCertificate: bool("DB_TRUST_SERVER_CERTIFICATE", true),
            },
          },
    ai: {
      provider: (["claude", "ollama"].includes(provider) ? provider : "none") as AiProvider,
      anthropicKey: env("ANTHROPIC_API_KEY"),
      anthropicModel: env("ANTHROPIC_MODEL", "claude-haiku-5-5"),
      ollamaUrl: env("OLLAMA_URL", "http://localhost:11434").replace(/\/+$/, ""),
      ollamaModel: env("OLLAMA_MODEL", "llama3.2"),
    },
    safeBrowsingKey: env("SAFE_BROWSING_API_KEY"),
    smtpUrl,
    mailFrom: envOr("MAIL_FROM", "Scam Shield AI <no-reply@localhost>"),
    devOutbox,
    feedbackAdmins: env("FEEDBACK_ADMINS").split(",").map((x) => x.trim().toLowerCase()).filter(Boolean),
    sessionDays: Number(env("SESSION_DAYS", "7")),
    warnings,
  };
}
