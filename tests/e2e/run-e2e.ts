// End-to-end tests: real browser (Chromium via Playwright) + the real server + a real SQL database.
// The server runs with DB_CLIENT=sqlite (a temporary file) so this works anywhere; the same SQL schema
// and code paths are used as with SQL Server. Email codes / links are read from the dev outbox.
//
// Usage: npm run test:e2e   (needs Playwright: npm i -D playwright && npx playwright install chromium)
import { createRequire } from "node:module";
import { execSync, spawn } from "node:child_process";
import { mkdirSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const AXE = readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");
const PORT = 4179;
const BASE = `http://127.0.0.1:${PORT}`;
const results: { name: string; status: string; ms: number; error?: string }[] = [];
const a11y: { page: string; violations: any[] }[] = [];
mkdirSync("test-results/e2e-shots", { recursive: true });

if (!process.env.SKIP_BUILD) execSync("npx vite build", { stdio: "inherit" });
const dbDir = join(tmpdir(), `scam-shield-e2e-${Date.now()}`);
const server = spawn(process.execPath, ["--import", "tsx", "server/index.ts"], {
  stdio: ["ignore", "pipe", "inherit"],
  env: { ...process.env, PORT: String(PORT), APP_URL: BASE, DB_CLIENT: "sqlite", SQLITE_FILE: join(dbDir, "e2e.sqlite"), FEEDBACK_ADMINS: "alice@acme.test", AI_PROVIDER: "none", DEV_OUTBOX: "true", SAFE_BROWSING_API_KEY: "", DOTENV_CONFIG_PATH: join(dbDir, "none.env") },
});
await new Promise<void>((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error("server did not start")), 30_000);
  server.stdout!.on("data", (d: Buffer) => {
    if (String(d).includes("Scam Shield API")) {
      clearTimeout(timer);
      resolve();
    }
  });
});

const browser = await chromium.launch();
const context = await browser.newContext({ bypassCSP: true, acceptDownloads: true, viewport: { width: 1280, height: 900 } });
const page = await context.newPage();
const consoleErrors: string[] = [];
page.on("pageerror", (e: Error) => consoleErrors.push(String(e)));
page.on("dialog", (d: any) => d.dismiss());

async function step(name: string, fn: () => Promise<void>) {
  const t0 = Date.now();
  try {
    await fn();
    results.push({ name, status: "passed", ms: Date.now() - t0 });
    console.log(`  ✓ ${name}`);
  } catch (e: any) {
    results.push({ name, status: "failed", ms: Date.now() - t0, error: String(e?.message || e).slice(0, 600) });
    console.log(`  ✗ ${name}\n    ${String(e?.message || e).split("\n")[0]}`);
    await page.screenshot({ path: `test-results/e2e-shots/FAIL-${name.replace(/\W+/g, "_")}.png`, fullPage: true }).catch(() => {});
  }
}
async function axe(label: string) {
  await page.waitForTimeout(300); // let the 200 ms page fade-in finish: mid-fade text is semi-transparent
  await page.addScriptTag({ content: AXE });
  const r = await page.evaluate(async () => {
    // @ts-expect-error injected by addScriptTag
    const res = await axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] } });
    return res.violations.map((v: any) => ({ id: v.id, impact: v.impact, nodes: v.nodes.length, sample: v.nodes[0]?.target?.join(" ") }));
  });
  a11y.push({ page: label, violations: r });
  return r;
}
const goto = (p: string) => page.goto(BASE + p, { waitUntil: "networkidle" });
const text = () => page.locator("body").innerText();
const shot = (n: string) => page.screenshot({ path: `test-results/e2e-shots/${n}.png`, fullPage: true });

/** Latest 6-digit code emailed to this address (from the dev outbox). */
async function codeFor(email: string) {
  const res = await page.request.get(`${BASE}/api/dev/outbox`);
  const mails = (await res.json()).data as { to: string; body: string }[];
  const m = mails.find((x) => x.to === email && /\b\d{6}\b/.test(x.body));
  assert.ok(m, `no code mailed to ${email}`);
  return m!.body.match(/\b(\d{6})\b/)![1];
}
async function register(email: string) {
  await goto("/register");
  await page.fill("#fullName", email.split("@")[0].replace(/^./, (c) => c.toUpperCase()));
  await page.fill("#email", email);
  await page.fill("#password", "Str0ng-pass!");
  await page.fill("#confirm", "Str0ng-pass!");
  await page.click("button[type=submit]");
  await page.waitForSelector("input[autocomplete=one-time-code]");
  await page.locator("input[autocomplete=one-time-code]").fill(await codeFor(email));
  await page.getByRole("button", { name: "Verify" }).click();
  await page.waitForURL(BASE + "/");
}
async function login(email: string) {
  await goto("/login");
  await page.fill("#email", email);
  await page.fill("#password", "Str0ng-pass!");
  await page.click("button[type=submit]");
  await page.waitForURL(BASE + "/");
}
async function logout() {
  await page.request.post(`${BASE}/api/auth/logout`, { data: {} });
}
async function orgIdByName(name: string) {
  const res = await page.request.post(`${BASE}/api/business`, { data: { action: "org.list" } });
  return ((await res.json()).data as { id: string; name: string }[]).find((o) => o.name === name)?.id ?? "";
}

const PHISH = "URGENT: Your PayPal account is suspended. Verify your password and the OTP we sent at http://paypa1-secure.top/login now. Contact me at victim@mail.com";
let inviteLink = "";
let acmeId = "";
let acmeCaseUrl = "";

console.log("Scam Shield E2E (real server + SQL database)");
await step("unauthenticated: business requires sign-in; demo scenario works without account and is labelled simulated", async () => {
  await goto("/business");
  assert.match(await text(), /Sign in required/);
  await goto("/investigate");
  await page.getByRole("button", { name: /phishing/i }).first().click();
  await page.getByRole("button", { name: "Review privacy" }).click();
  await page.getByRole("checkbox").last().check();
  await page.getByRole("button", { name: /Analyze/i }).click();
  await page.waitForSelector("[data-testid=risk-category]");
  assert.match(await text(), /DEMO|Demo|simulated|Simulated/);
  await axe("investigate-demo-report");
});

await step("registration with email verification (OTP) and sign-in", async () => {
  await register("alice@acme.test");
  assert.match(await text(), /Sign out/);
});

await step("personal: privacy preview redacts PII, consent required, report is evidence-backed, saved to history only with consent", async () => {
  await goto("/investigate");
  await page.fill("#message", PHISH);
  await page.getByRole("button", { name: "Review privacy" }).click();
  await page.waitForSelector("#privacy-heading");
  await axe("privacy-preview");
  const analyze = page.getByRole("button", { name: /Analyze/i });
  assert.equal(await analyze.isDisabled(), true, "analyze disabled before consent");
  await page.locator("summary", { hasText: "exactly" }).click();
  const outgoing = await page.locator("[data-testid=outgoing-text]").innerText();
  assert.ok(outgoing.includes("[REDACTED]") && !outgoing.includes("victim@mail.com"), "email redacted in outgoing text");
  assert.ok(outgoing.includes("paypa1-secure.top"), "URL kept by default");
  await page.getByLabel("Save this report to my private history").check();
  await page.getByLabel(/I consent|consent/i).last().check();
  await analyze.click();
  await page.waitForSelector("[data-testid=risk-category]");
  assert.equal(await page.locator("[data-testid=risk-category]").innerText(), "High Risk");
  const body = await text();
  assert.match(body, /Evidence/);
  assert.match(body, /Not performed: no reputation provider is configured/);
  await shot("personal-report");
  await axe("personal-report");
  await goto("/history");
  assert.match(await text(), /High Risk/);
});

await step("language switch keeps in-progress work and translates UI (Ukrainian)", async () => {
  await goto("/investigate");
  await page.fill("#message", "Draft message that must survive a language switch");
  await page.getByRole("button", { name: "Language" }).click();
  await page.getByRole("listbox").getByRole("option", { name: /Українська/ }).click();
  assert.equal(await page.inputValue("#message"), "Draft message that must survive a language switch");
  assert.match(await text(), /Розслідувати|Перевірити|повідомлення/i);
  await page.getByRole("button", { name: "Мова" }).click();
  await page.getByRole("listbox").getByRole("option", { name: /English/ }).click();
});

await step("business: create company → Owner; invite analyst; invitation link single-use & email-bound", async () => {
  await goto("/business");
  await page.getByLabel(/Organization name|Company name/i).fill("Acme Corp");
  await page.getByRole("button", { name: /Create/i }).click();
  await page.waitForSelector("[data-testid=my-role]");
  assert.equal(await page.locator("[data-testid=my-role]").innerText(), "Owner");
  await axe("business-dashboard-empty");
  await goto("/business/team");
  await page.getByLabel(/Email/).first().fill("bob@acme.test");
  await page.getByRole("button", { name: /Invite/i }).last().click();
  await page.waitForSelector("#invite-link");
  inviteLink = await page.inputValue("#invite-link");
  acmeId = await orgIdByName("Acme Corp");
  assert.ok(acmeId);
  assert.match(inviteLink, /\/invite\?token=/);
  await axe("business-team");
});

await step("wrong recipient cannot use the invitation", async () => {
  await logout();
  await register("mallory@evil.test");
  await page.goto(inviteLink, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Accept invitation" }).click();
  await page.waitForSelector("[role=alert]");
  assert.match(await text(), /different email address/);
});

await step("invitee accepts → Analyst; Analyst cannot manage team or settings", async () => {
  await logout();
  await register("bob@acme.test");
  await page.goto(inviteLink, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Accept invitation" }).click();
  await page.waitForSelector("[data-testid=my-role]");
  assert.equal(await page.locator("[data-testid=my-role]").innerText(), "Analyst");
  await goto("/business/team");
  assert.equal(await page.getByRole("button", { name: /Invite/i }).count(), 0, "no invite form for analyst");
  await goto("/business/settings");
  assert.match(await text(), /Only Owners and Admins can change these settings/);
  // re-using the same link fails (single use)
  await page.goto(inviteLink, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Accept invitation" }).click();
  await page.waitForSelector("[role=alert]");
  assert.match(await text(), /already been used/);
});

await step("analyst: single investigation (shared engine + privacy step) → create case → assign → workflow → notes", async () => {
  await goto("/business/investigate");
  await page.getByLabel(/Message text/).fill(PHISH);
  await page.getByRole("button", { name: "Review privacy" }).click();
  await page.getByLabel(/I consent|consent/i).last().check();
  await page.getByRole("button", { name: /Run investigation|Analyze|Investigate/i }).last().click();
  await page.waitForSelector("[data-testid=risk-category]");
  assert.equal(await page.locator("[data-testid=risk-category]").innerText(), "High Risk");
  await page.getByRole("button", { name: "Create case" }).click();
  await page.getByLabel(/Case title|Title/).first().fill("PayPal phishing wave");
  const assignSel = page.getByLabel("Assign to");
  await assignSel.locator("option", { hasText: /bob/i }).first().waitFor({ state: "attached" });
  const opts = await assignSel.locator("option").allInnerTexts();
  await assignSel.selectOption({ label: opts.find((o) => /bob/i.test(o)) });
  await page.getByRole("button", { name: /Create case/ }).last().click();
  await page.waitForSelector("[data-testid=case-status]");
  acmeCaseUrl = page.url();
  assert.equal(await page.locator("[data-testid=case-status]").innerText(), "New");
  await page.getByLabel("Change status to").selectOption("under_review");
  await page.getByRole("button", { name: "Apply" }).click();
  await page.waitForFunction(() => document.querySelector("[data-testid=case-status]")?.textContent === "Under review");
  await page.getByLabel("Change status to").selectOption("resolved");
  assert.equal(await page.getByRole("button", { name: "Apply" }).isDisabled(), true, "resolution required");
  await page.getByLabel(/Resolution/).fill("Sender blocked at gateway");
  await page.getByRole("button", { name: "Apply" }).click();
  await page.waitForFunction(() => document.querySelector("[data-testid=case-status]")?.textContent === "Resolved");
  const reopenOffered = (await page.getByLabel("Change status to").locator("option").allInnerTexts()).some((o) => /Reopen/.test(o));
  assert.equal(reopenOffered, false, "analyst cannot reopen");
  await page.getByLabel("New note").fill("Reported to IT");
  await page.getByRole("button", { name: /Add note/ }).click();
  await page.waitForSelector("text=Reported to IT");
  await shot("case-detail");
  await axe("case-detail");
});

await step("bulk upload: parse, preview, privacy review, dedupe, progress, per-row outcomes, export", async () => {
  await goto("/business/bulk");
  const csv = 'message,sender\n"Your parcel is held, pay the customs fee at http://bit.ly/x today",\n"Lunch at noon tomorrow? Call me on +1 555 010 1234",\n"Lunch at noon tomorrow? Call me on +1 555 010 1234",\n,\n"Verify your password now at http://micros0ft-login.top",it@micros0ft-login.top\n';
  await page.setInputFiles("input[type=file]", { name: "q3.csv", mimeType: "text/csv", buffer: Buffer.from(csv) });
  await page.waitForSelector("text=rows ready");
  assert.match(await text(), /3 of 5 rows ready; 2 skipped/);
  assert.ok(!(await page.locator("table").first().innerText()).includes("555 010 1234"), "phone redacted in preview");
  await page.getByLabel(/I confirm I am authorised/).check();
  await page.getByRole("button", { name: /Process/ }).click();
  await page.waitForSelector("text=Completed", { timeout: 20000 });
  assert.match(await text(), /Processed 3 of 3/);
  const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: /Export results/i }).click()]);
  assert.match(dl.suggestedFilename(), /q3-results\.csv/);
  await axe("bulk-results");
});

await step("company switcher: second company shows no data from the first (tenant isolation in UI)", async () => {
  await goto("/business/new");
  await page.getByLabel(/Organization name|Company name/i).fill("Bob Consulting");
  await page.getByRole("button", { name: /Create/i }).click();
  await page.waitForSelector("[data-testid=my-role]");
  assert.equal(await page.locator("[data-testid=my-role]").innerText(), "Owner");
  assert.match(await page.locator("#org-switcher").innerText(), /Acme Corp/);
  await goto("/business/investigations");
  assert.match(await text(), /No data yet|No data/i);
  await page.goto(acmeCaseUrl, { waitUntil: "networkidle" });
  await page.waitForSelector("[role=alert]");
  assert.match(await text(), /Not found, or you don't have access/);
  await page.locator("#org-switcher").selectOption({ label: (await page.locator("#org-switcher option").allInnerTexts()).find((o) => o.startsWith("Acme Corp")) });
  await goto("/business/investigations");
  assert.match(await text(), /High Risk/);
});

await step("reports: org-scoped CSV (formula-safe) and Unicode PDF export", async () => {
  await goto("/business/reports");
  const [csvDl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Export CSV" }).click()]);
  const csvText = readFileSync(await csvDl.path(), "utf8");
  assert.match(csvText, /investigation_id/);
  assert.ok(!csvText.includes("message_text"), "analyst export excludes message text");
  const [pdfDl] = await Promise.all([page.waitForEvent("download", { timeout: 30000 }), page.getByRole("button", { name: "Export PDF" }).click()]);
  assert.match(pdfDl.suggestedFilename(), /\.pdf$/);
  const head = readFileSync(await pdfDl.path()).subarray(0, 5).toString();
  assert.equal(head, "%PDF-");
  await axe("reports");
});

await step("direct API tampering: Mallory cannot read Acme data with Acme's company id", async () => {
  await logout();
  await login("mallory@evil.test");
  // straight to the API with Acme's id
  const res = await page.request.post(`${BASE}/api/business`, { data: { action: "investigations.list", params: { orgId: acmeId } } });
  assert.equal(res.status(), 404);
  assert.equal((await res.json()).error, "not_found");
  // and forcing the "active company" selector in the browser does not show Acme either
  await goto("/");
  await page.evaluate((id: string) => {
    for (const k of Object.keys(localStorage)) if (k.startsWith("scamshield.activeOrg.")) localStorage.setItem(k, id);
  }, acmeId);
  await goto("/business");
  assert.ok(!(await text()).includes("Acme Corp"), "Acme not shown to Mallory");
  // and a request from another website is refused
  const csrf = await page.request.post(`${BASE}/api/personal`, { data: { action: "history.list" }, headers: { origin: "https://evil.example" } });
  assert.equal(csrf.status(), 403);
});

await step("owner: role change, reopen permitted for owner, audit log; analyst downgraded to viewer loses write access", async () => {
  await logout();
  await login("alice@acme.test");
  await goto("/business/team");
  const sel = page.locator("select[id^=role-]").first();
  await sel.selectOption("viewer");
  await page.waitForSelector("text=Role updated.");
  await page.goto(acmeCaseUrl, { waitUntil: "networkidle" });
  const opts = await page.getByLabel("Change status to").locator("option").allInnerTexts();
  assert.ok(opts.some((o) => /Reopen/.test(o)), "owner may reopen");
  await goto("/business/settings");
  assert.match(await text(), /Audit log/);
  await logout();
  await login("bob@acme.test");
  await goto("/business");
  await page.locator("#org-switcher").selectOption({ label: (await page.locator("#org-switcher option").allInnerTexts()).find((o) => o.startsWith("Acme Corp")) });
  assert.equal(await page.locator("[data-testid=my-role]").innerText(), "Viewer");
  await page.goto(acmeCaseUrl, { waitUntil: "networkidle" });
  assert.equal(await page.getByLabel("Change status to").count(), 0, "viewer sees no workflow controls");
  assert.equal(await page.getByRole("link", { name: "New investigation" }).count(), 0);
});

await step("keyboard: skip link is first focusable and moves focus to main", async () => {
  await goto("/");
  await page.keyboard.press("Tab");
  const first = await page.evaluate(() => document.activeElement?.textContent?.trim());
  assert.equal(first, "Skip to content");
  await axe("home");
});

await step("account: export my data and delete-account guard for sole owner", async () => {
  await logout();
  await login("alice@acme.test");
  await goto("/settings");
  const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Export my data (JSON)" }).click()]);
  const data = JSON.parse(readFileSync(await dl.path(), "utf8"));
  assert.equal(data.account.email, "alice@acme.test");
  await page.getByLabel("Type DELETE to confirm").fill("DELETE");
  await page.getByRole("button", { name: "Delete permanently" }).click();
  await page.waitForSelector("[role=alert]");
  assert.match(await text(), /only owner of: Acme Corp/);
  await axe("settings");
});

await step("mobile viewport: navigation menu and investigate page usable at 375px", async () => {
  await page.setViewportSize({ width: 375, height: 800 });
  await goto("/investigate");
  await page.getByRole("button", { name: "Menu" }).click();
  assert.ok(await page.getByRole("link", { name: "History" }).last().isVisible());
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  assert.equal(overflow, false, "no horizontal scroll");
  await page.setViewportSize({ width: 1280, height: 900 });
});

await step("sign out and back in; wrong password is rejected", async () => {
  await logout();
  await goto("/login");
  await page.fill("#email", "alice@acme.test");
  await page.fill("#password", "wrong-password-1");
  await page.click("button[type=submit]");
  await page.waitForSelector("[role=alert]");
  assert.match(await text(), /Invalid email or password/);
  await login("alice@acme.test");
});

// ── Accessibility release: page titles, shortcuts, 200% text, read aloud, phone menu, sign-up code timer ──
const fontSize = () => page.evaluate(() => document.documentElement.style.fontSize || "100%");

await step("every page has its own title (WCAG 2.4.2)", async () => {
  const titles: string[] = [];
  for (const p of ["/", "/investigate", "/learn", "/about", "/settings", "/accessibility", "/history"]) {
    await goto(p);
    await page.waitForTimeout(100);
    titles.push(await page.title());
  }
  for (const t of titles) assert.match(t, /Scam Shield AI$/);
  assert.equal(new Set(titles).size, titles.length, `titles must differ: ${titles.join(" | ")}`);
  assert.match(titles[5], /^Accessibility – /);
});

await step("keyboard shortcuts: help window, text size, navigation, can be turned off", async () => {
  await goto("/");
  await page.keyboard.press("Alt+Shift+KeyK");
  const dlg = page.getByRole("dialog", { name: "Keyboard shortcuts" });
  await dlg.waitFor({ state: "visible" });
  assert.ok(await dlg.getByText("Make text bigger").isVisible());
  await axe("shortcuts dialog");
  await page.keyboard.press("Escape");
  await dlg.waitFor({ state: "hidden" });

  await page.keyboard.press("Alt+Shift+Equal");
  assert.equal(await fontSize(), "110%");
  await page.keyboard.press("Alt+Shift+Digit0");
  assert.equal(await fontSize(), "100%");

  await page.keyboard.press("Alt+Shift+KeyN");
  await page.waitForURL(BASE + "/investigate");
  await page.waitForTimeout(200);
  const focused = await page.evaluate(() => document.activeElement?.tagName);
  assert.equal(focused, "H1", "after moving to a page, focus is on its heading");

  await page.keyboard.press("Alt+Shift+KeyC");
  assert.ok(await page.evaluate(() => document.documentElement.classList.contains("contrast")));
  await page.keyboard.press("Alt+Shift+KeyC");
  assert.ok(!(await page.evaluate(() => document.documentElement.classList.contains("contrast"))));

  await goto("/settings");
  await page.getByLabel("Use keyboard shortcuts").uncheck();
  await page.keyboard.press("Alt+Shift+Equal");
  assert.equal(await fontSize(), "100%", "shortcuts are off");
  await page.getByLabel("Use keyboard shortcuts").check();
});

await step("text size goes to 200% and pages still fit a 375px phone screen", async () => {
  await goto("/settings");
  const bigger = page.getByRole("button", { name: "Make text bigger" }).last();
  while (await bigger.isEnabled()) await bigger.click();
  assert.equal(await fontSize(), "200%");
  await page.setViewportSize({ width: 375, height: 800 });
  for (const p of ["/", "/investigate", "/accessibility", "/settings", "/learn"]) {
    await goto(p);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    assert.ok(overflow <= 1, `${p}: page scrolls sideways by ${overflow}px at 200% text`);
    const menuBtn = await page.getByRole("button", { name: "Menu" }).boundingBox();
    assert.ok(menuBtn && menuBtn.x + menuBtn.width <= 375, `${p}: menu button is off screen`);
  }
  await shot("mobile-200-percent-home");
  await page.getByRole("button", { name: "Reset text size" }).first().click().catch(async () => {
    await page.evaluate(() => localStorage.removeItem("scamshield.textSize"));
  });
  await page.evaluate(() => localStorage.removeItem("scamshield.textSize"));
  await page.setViewportSize({ width: 1280, height: 900 });
  await goto("/");
  assert.equal(await fontSize(), "100%");
});

await step("phone menu: focus moves in, Esc closes it and returns focus to the Menu button", async () => {
  await page.setViewportSize({ width: 375, height: 800 });
  await goto("/");
  await page.getByRole("button", { name: "Menu" }).click();
  await page.waitForTimeout(50);
  const inMenu = await page.evaluate(() => !!document.activeElement?.closest("#mobile-menu"));
  assert.ok(inMenu, "focus moved into the menu");
  await page.keyboard.press("Escape");
  assert.equal(await page.locator("#mobile-menu").count(), 0, "menu closed");
  assert.equal(await page.evaluate(() => document.activeElement?.getAttribute("aria-label")), "Menu");
  await page.setViewportSize({ width: 1280, height: 900 });
});

await step("read aloud: whole page from the header, pause/resume, speed, stop", async () => {
  // Headless browsers have no voices, so record what would be spoken instead.
  // (A plain string, so the test compiler can't add helpers the browser doesn't have.)
  await page.addInitScript(`
    window.__spoken = [];
    Object.defineProperty(window, "speechSynthesis", { configurable: true, value: {
      speak(u) { window.__spoken.push(u.text); setTimeout(() => u.onend && u.onend(), 400); },
      cancel() {}, pause() {}, resume() {}, getVoices: () => [],
    }});
  `);
  await goto("/accessibility");
  await page.getByRole("button", { name: "Read this page aloud" }).click();
  const bar = page.getByRole("region", { name: "Read-aloud controls" });
  await bar.waitFor({ state: "visible" });
  assert.match(await bar.innerText(), /Part \d+ of \d+/);
  await axe("read-aloud bar");
  await bar.getByRole("button", { name: "Pause" }).click();
  await bar.getByRole("button", { name: "Resume" }).waitFor();
  await bar.getByRole("button", { name: "Resume" }).click();
  await bar.getByRole("button", { name: "Read faster" }).click();
  assert.match(await bar.innerText(), /1\.0×/);
  const spoken = await page.evaluate(() => (window as any).__spoken.join(" "));
  assert.match(spoken, /^Accessibility\./, "starts with the page heading");
  assert.doesNotMatch(spoken, /Skip to content|Sign in/, "does not read the menu");
  await bar.getByRole("button", { name: "Stop reading" }).click();
  await bar.waitFor({ state: "hidden" });
  // Speed is remembered for next time (Settings shows it too).
  await goto("/settings");
  assert.equal(await page.locator("#speech-rate").inputValue(), "1");
});

await step("accessibility statement: linked from every page footer, passes axe", async () => {
  await goto("/");
  await page.getByRole("contentinfo").getByRole("link", { name: "Accessibility" }).click();
  await page.waitForURL(BASE + "/accessibility");
  assert.match(await text(), /WCAG\) 2\.1 at level AA/);
  await axe("accessibility statement");
});

await step("web app manifest and icons are served (install / desktop shortcut)", async () => {
  const m = await (await page.request.get(`${BASE}/manifest.webmanifest`)).json();
  assert.equal(m.name, "Scam Shield AI");
  for (const icon of m.icons) assert.equal((await page.request.get(BASE + icon.src)).status(), 200);
  assert.ok(await page.locator('link[rel="manifest"]').count());
});

await step("sign-up code: time left is shown, warning near the end, expired code must be resent", async () => {
  const p2 = await context.newPage();
  await p2.clock.install();
  await p2.goto(BASE + "/register", { waitUntil: "networkidle" });
  await p2.fill("#fullName", "Tim");
  await p2.fill("#email", "timer@acme.test");
  await p2.fill("#password", "Str0ng-pass!");
  await p2.fill("#confirm", "Str0ng-pass!");
  await p2.click("button[type=submit]");
  await p2.waitForSelector("input[autocomplete=one-time-code]");
  assert.match(await p2.getByTestId("code-timer").innerText(), /Time left: 1[45]:\d\d/);
  await p2.clock.fastForward("13:30");
  await p2.getByText("Less than 2 minutes left").waitFor();
  await p2.clock.fastForward("02:00");
  await p2.getByText("This code has expired").waitFor();
  assert.ok(await p2.getByRole("button", { name: "Verify" }).isDisabled());
  await p2.getByRole("button", { name: "Resend" }).click();
  await p2.getByText("This code has expired").waitFor({ state: "hidden" });
  assert.match(await p2.getByTestId("code-timer").innerText(), /Time left: 1[45]:\d\d/);
  await p2.close();
});

await step("Living Shield intro: once per session on the home page, skippable, then never again", async () => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const p2 = await ctx.newPage();
  await p2.goto(BASE + "/");
  await p2.getByRole("button", { name: "Skip intro" }).click();
  await p2.getByRole("button", { name: "Skip intro" }).waitFor({ state: "detached" });
  await p2.getByRole("link", { name: /Investigate a message/ }).first().click();
  await p2.goto(BASE + "/");
  assert.equal(await p2.getByRole("button", { name: "Skip intro" }).count(), 0, "intro does not replay in the same session");
  const p3 = await (await browser.newContext({ reducedMotion: "reduce" })).newPage();
  await p3.goto(BASE + "/");
  assert.equal(await p3.getByRole("button", { name: "Skip intro" }).count(), 0, "no intro with reduced motion");
  await p3.context().close();
  await ctx.close();
});

await step("home: slogan, interactive shield works by keyboard, demo link opens the demo examples", async () => {
  await goto("/");
  assert.match(await text(), /Knowledge is your strongest shield\./);
  const sms = page.getByRole("button", { name: "Text messages" });
  await sms.focus();
  assert.equal(await sms.getAttribute("aria-pressed"), "true");
  assert.match(await text(), /new number/);
  await page.keyboard.press("Tab");
  await page.getByRole("link", { name: "Explore a demo" }).click();
  await page.waitForURL(/investigate#demo/);
  await page.locator("#demo").waitFor();
  await goto("/");
  await axe("home (Living Shield)");
});

await step("academy: challenge highlights warning signs, gives a safe action, and finishes with a score", async () => {
  await goto("/learn");
  await page.getByRole("button", { name: "Start the challenge" }).click();
  await page.getByLabel("Strong warning signs").check();
  await page.getByRole("button", { name: "Check answer" }).click();
  assert.ok((await page.locator("mark.sign").count()) >= 1, "warning signs highlighted");
  assert.match(await text(), /Safe action:/);
  await axe("academy practice");
  for (let i = 1; i < 10; i++) {
    await page.getByRole("button", { name: "Next scenario" }).click();
    await page.getByLabel("Need more evidence").check();
    await page.getByRole("button", { name: "Check answer" }).click();
  }
  await page.getByRole("button", { name: "Module complete" }).click();
  assert.match(await text(), /You got \d+ of 10 right\./);
  assert.match(await text(), /Recommended next/);
});

await step("recovery: choose situations, grouped checklist appears, progress counts real steps", async () => {
  await goto("/recovery");
  await page.getByRole("button", { name: "I sent money" }).click();
  await page.getByRole("button", { name: "I clicked a link" }).click();
  for (const h of ["Immediate actions", "Protect your accounts and devices", "Report it", "Follow-up monitoring"]) assert.match(await text(), new RegExp(h));
  const status = page.getByRole("status").filter({ hasText: "steps done" });
  assert.match(await status.innerText(), /^0 of \d+ steps done/);
  await page.getByRole("checkbox").first().check();
  assert.match(await status.innerText(), /^1 of/);
  await axe("recovery");
});

await step("chat: opens from the page, page-aware suggestions, structured safe answer, Esc returns focus", async () => {
  await goto("/business");
  await page.getByRole("button", { name: "Ask ScamShield" }).click();
  const dlg = page.getByRole("dialog", { name: /Ask ScamShield/ });
  await dlg.getByRole("button", { name: /invoice fraud/ }).click();
  assert.ok((await dlg.locator("ol li").count()) >= 2, "numbered steps rendered as a list");
  assert.equal(await dlg.locator("script, img[onerror]").count(), 0);
  await page.keyboard.press("Escape");
  assert.equal(await page.evaluate(() => document.activeElement?.textContent?.includes("Ask ScamShield")), true);
});

await step("dark theme: Living Shield pages pass axe", async () => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.evaluate(() => localStorage.setItem("scamshield.theme", "dark"));
  for (const p of ["/", "/learn", "/recovery"]) { await goto(p); await axe(`dark ${p}`); }
  await page.evaluate(() => localStorage.removeItem("scamshield.theme"));
  await page.emulateMedia({ colorScheme: "light" });
});

const signOutApi = () => page.evaluate(() => fetch("/api/auth/logout", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" }));
await step("rating feedback: user says the rating was wrong; only the app owner sees the results", async () => {
  await goto("/");
  await signOutApi();
  await login("alice@acme.test");
  await goto("/history");
  await page.getByRole("button", { name: "View" }).first().click();
  await page.getByRole("button", { name: "No", exact: true }).click();
  const choice = page.locator("input[name=fb-risk]").first();
  await choice.check();
  await page.getByLabel(/What did we miss/).fill("It pushed me to pay today");
  await page.getByRole("button", { name: "Send feedback" }).click();
  await page.getByText(/Thank you — your feedback/).waitFor();
  await axe("report with feedback");
  await goto("/feedback");
  await page.getByRole("table").waitFor();
  assert.match(await text(), /It pushed me to pay today/);
  assert.ok(await page.getByRole("link", { name: "Rating feedback" }).count(), "owner sees the sidebar link");
  await axe("feedback results");
  await signOutApi();
  await login("mallory@evil.test");
  await goto("/feedback");
  await page.getByText(/Only the app owner can see this page/).waitFor();
  assert.equal(await page.getByRole("link", { name: "Rating feedback" }).count(), 0);
});

await browser.close();
server.kill();
rmSync(dbDir, { recursive: true, force: true });

const failed = results.filter((r) => r.status === "failed").length;
const serious = a11y.flatMap((p) => p.violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => ({ page: p.page, ...v })));
writeFileSync("test-results/e2e.json", JSON.stringify({ results, a11y, consoleErrors }, null, 2));
console.log(`\n${results.length - failed} passed, ${failed} failed · axe serious/critical: ${serious.length} · page errors: ${consoleErrors.length}`);
for (const s of serious) console.log(`  a11y [${s.impact}] ${s.page}: ${s.id} (${s.nodes}) ${s.sample}`);
for (const e of consoleErrors.slice(0, 5)) console.log("  pageerror:", e.slice(0, 200));
process.exit(failed || serious.length ? 1 : 0);
