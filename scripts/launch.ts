// "Desktop app" launcher: builds the site if the code changed, starts the server in production mode
// (only reachable from this computer), then opens Scam Shield in its own app window.
// Used by windows/Start Scam Shield.bat and the desktop shortcut. Run it yourself with: npm run app
import "dotenv/config";
import { spawn, spawnSync } from "node:child_process";
import { existsSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { platform } from "node:os";

const ROOT = join(import.meta.dirname, "..");
process.chdir(ROOT);
const PORT = (process.env.PORT || "3000").trim();
const URL_ = `http://localhost:${PORT}`;
const isWin = platform() === "win32";

const newest = (p: string): number => {
  if (!existsSync(p)) return 0;
  const s = statSync(p);
  if (!s.isDirectory()) return s.mtimeMs;
  return Math.max(0, ...readdirSync(p).map((f) => newest(join(p, f))));
};

async function healthy(): Promise<boolean> {
  try {
    const r = await fetch(`${URL_}/api/health`, { signal: AbortSignal.timeout(1500) });
    return r.ok;
  } catch {
    return false;
  }
}

function openWindow(url: string) {
  const candidates = isWin
    ? [
        join(process.env["ProgramFiles(x86)"] || "C:\\Program Files (x86)", "Microsoft\\Edge\\Application\\msedge.exe"),
        join(process.env.ProgramFiles || "C:\\Program Files", "Microsoft\\Edge\\Application\\msedge.exe"),
        join(process.env.ProgramFiles || "C:\\Program Files", "Google\\Chrome\\Application\\chrome.exe"),
        join(process.env.LOCALAPPDATA || "", "Google\\Chrome\\Application\\chrome.exe"),
      ]
    : platform() === "darwin"
      ? ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge"]
      : ["/usr/bin/google-chrome", "/usr/bin/microsoft-edge", "/usr/bin/chromium"];
  const browser = candidates.find((p) => p && existsSync(p));
  const fallback = () => console.log(`Open ${url} in your browser.`);
  if (browser) {
    // --app opens the site in its own window (no tabs or address bar), like an installed program.
    spawn(browser, [`--app=${url}`], { detached: true, stdio: "ignore" }).on("error", fallback).unref();
    return;
  }
  const cmd = isWin ? ["cmd", ["/c", "start", "", url]] : platform() === "darwin" ? ["open", [url]] : ["xdg-open", [url]];
  spawn(cmd[0] as string, cmd[1] as string[], { detached: true, stdio: "ignore" }).on("error", fallback).unref();
}

async function main() {
  console.log("\nScam Shield AI\n──────────────");

  if (await healthy()) {
    console.log(`Already running → opening ${URL_}`);
    openWindow(URL_);
    return;
  }

  const built = newest(join(ROOT, "web", "dist", "index.html"));
  const sources = Math.max(
    newest(join(ROOT, "web", "src")),
    newest(join(ROOT, "web", "public")),
    newest(join(ROOT, "web", "index.html")),
    newest(join(ROOT, "shared")),
    newest(join(ROOT, "vite.config.ts")),
    newest(join(ROOT, "web", "tailwind.config.cjs")),
  );
  if (!built || sources > built) {
    console.log("Preparing the app (first start or the code changed)…");
    const r = spawnSync("npx", ["vite", "build"], { stdio: "inherit", shell: isWin });
    if (r.status !== 0) {
      console.error("\n✗ The build failed. See the messages above.");
      process.exit(1);
    }
  }

  console.log("Starting… keep this window open while you use Scam Shield. Close it to stop the app.\n");
  const server = spawn(process.execPath, ["--import", "tsx", "server/index.ts"], {
    stdio: "inherit",
    env: {
      ...process.env,
      NODE_ENV: "production",
      HOST: "127.0.0.1", // desktop use: only this computer can open the app
      APP_URL: URL_,
      DEV_OUTBOX: process.env.SMTP_URL ? "false" : "true", // sign-up codes visible at /dev/outbox (this computer only)
    },
  });
  server.on("exit", (code) => process.exit(code ?? 0));
  for (const sig of ["SIGINT", "SIGTERM"] as const) process.on(sig, () => server.kill(sig));

  for (let i = 0; i < 60; i++) {
    if (await healthy()) {
      console.log(`\nScam Shield is open at ${URL_}`);
      openWindow(URL_);
      return;
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  console.error(`\n✗ Scam Shield did not start within 30 seconds. See the messages above.`);
}

main();
