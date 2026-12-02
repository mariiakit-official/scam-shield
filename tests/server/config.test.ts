// Settings that decide what is safe in development vs production (server/config.ts, server/origins.ts).
import { afterEach, describe, expect, it } from "vitest";
import type { AddressInfo } from "node:net";
import { loadConfig } from "../../server/config.ts";
import { isPrivateNetworkOrigin } from "../../server/origins.ts";
import { createApp } from "../../server/app.ts";
import { SqliteDriver } from "../../server/db/sqlite.ts";
import { ConsoleMailer } from "../../server/mail/mailer.ts";

const KEYS = ["NODE_ENV", "PORT", "HOST", "APP_URL", "DEV_OUTBOX", "SMTP_URL", "ALLOWED_ORIGINS"];
const saved = Object.fromEntries(KEYS.map((k) => [k, process.env[k]]));
function withEnv(vars: Record<string, string>) {
  for (const k of KEYS) delete process.env[k];
  Object.assign(process.env, vars);
  return loadConfig();
}
afterEach(() => {
  for (const k of KEYS) {
    if (saved[k] === undefined) delete process.env[k];
    else process.env[k] = saved[k];
  }
});

describe("configuration: development vs production", () => {
  it("development defaults: this computer only, Vite address, dev outbox on", () => {
    const c = withEnv({});
    expect(c.production).toBe(false);
    expect(c.host).toBe("127.0.0.1");
    expect(c.localOnly).toBe(true);
    expect(c.appUrl).toBe("http://localhost:5173");
    expect(c.devOutbox).toBe(true);
    expect(c.allowedOrigins).toContain("http://localhost:5173");
  });

  it("production defaults: app on its own port, dev outbox off, no Vite origin", () => {
    const c = withEnv({ NODE_ENV: "production" });
    expect(c.appUrl).toBe("http://localhost:3000");
    expect(c.devOutbox).toBe(false);
    expect(c.allowedOrigins).toContain("http://localhost:3000");
    expect(c.allowedOrigins).not.toContain("http://localhost:5173");
  });

  it("production with the old development APP_URL (5173) is corrected instead of breaking sign-in", () => {
    const c = withEnv({ NODE_ENV: "production", APP_URL: "http://localhost:5173" });
    expect(c.appUrl).toBe("http://localhost:3000");
    expect(c.warnings.join(" ")).toMatch(/development address/);
  });

  it("an empty APP_URL= in .env means the default", () => {
    expect(withEnv({ APP_URL: "" }).appUrl).toBe("http://localhost:5173");
    expect(withEnv({ NODE_ENV: "production", APP_URL: "", PORT: "4000" }).appUrl).toBe("http://localhost:4000");
  });

  it("a real domain is kept in production", () => {
    expect(withEnv({ NODE_ENV: "production", HOST: "0.0.0.0", APP_URL: "https://scamshield.example.com/" }).appUrl).toBe("https://scamshield.example.com");
  });

  it("the dev outbox (everyone's codes) is never on when other devices can reach the server", () => {
    expect(withEnv({ HOST: "0.0.0.0", DEV_OUTBOX: "true" }).devOutbox).toBe(false);
    expect(withEnv({ NODE_ENV: "production", HOST: "0.0.0.0", DEV_OUTBOX: "true" }).devOutbox).toBe(false);
    // desktop-app mode: production, this computer only, explicitly asked for
    expect(withEnv({ NODE_ENV: "production", HOST: "127.0.0.1", DEV_OUTBOX: "true" }).devOutbox).toBe(true);
    // real email configured → no outbox
    expect(withEnv({ DEV_OUTBOX: "true", SMTP_URL: "smtp://x:y@mail.example.com:587" }).devOutbox).toBe(false);
  });

  it("warns about missing email and HTTPS on a public production server", () => {
    const w = withEnv({ NODE_ENV: "production", HOST: "0.0.0.0", APP_URL: "http://203.0.113.5:3000" }).warnings.join(" ");
    expect(w).toMatch(/SMTP_URL/);
    expect(w).toMatch(/https/);
  });

  it("phones on the home Wi-Fi are accepted only in development with HOST=0.0.0.0", () => {
    expect(withEnv({ HOST: "0.0.0.0" }).allowLanOrigins).toBe(true);
    expect(withEnv({}).allowLanOrigins).toBe(false);
    expect(withEnv({ NODE_ENV: "production", HOST: "0.0.0.0" }).allowLanOrigins).toBe(false);
  });
});

describe("private network origins", () => {
  it.each([
    ["http://192.168.1.20:5173", true],
    ["http://10.0.0.4:5173", true],
    ["http://172.20.1.1:5173", true],
    ["http://localhost:5173", true],
    ["http://172.32.0.1:5173", false],
    ["https://evil.example.com", false],
    ["http://8.8.8.8", false],
    ["null", false],
  ])("%s → %s", (origin, ok) => expect(isPrivateNetworkOrigin(origin)).toBe(ok));
});

describe("request-origin check uses the settings", () => {
  async function post(opts: { allowedOrigins?: string[]; allowLanOrigins?: boolean }, origin: string) {
    const db = new SqliteDriver();
    const app = createApp({ db, engine: {}, mailer: new ConsoleMailer(false), appUrl: "http://localhost:5173", webDist: null, ...opts });
    const server = app.listen(0);
    try {
      const res = await fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}/api/auth/logout`, {
        method: "POST",
        headers: { "content-type": "application/json", origin },
        body: "{}",
      });
      return res.status;
    } finally {
      server.close();
      await db.close();
    }
  }
  it("rejects a phone address unless home-network mode is on", async () => {
    expect(await post({}, "http://192.168.1.20:5173")).toBe(403);
    expect(await post({ allowLanOrigins: true }, "http://192.168.1.20:5173")).not.toBe(403);
  });
  it("accepts the app's own production address when listed", async () => {
    expect(await post({ allowedOrigins: ["http://localhost:3000"] }, "http://localhost:3000")).not.toBe(403);
    expect(await post({}, "https://evil.example.com")).toBe(403);
  });
});
