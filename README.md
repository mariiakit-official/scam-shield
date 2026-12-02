<p align="center">
  <img src="docs/social-preview.png" alt="ScamShield AI — Knowledge is your strongest shield. Investigate. Protect. Educate." width="820">
</p>

<h1 align="center">ScamShield AI</h1>

<p align="center">
  <strong>Knowledge is your strongest shield.</strong><br>
  An accessible, multilingual web app that checks suspicious messages, explains the evidence,<br>
  helps people recover after a scam, and teaches them to spot the next one.
</p>

<p align="center">
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-7-3178C6?logo=typescript&logoColor=white">
  <img alt="React" src="https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=black">
  <img alt="Node.js" src="https://img.shields.io/badge/Node.js-22-339933?logo=node.js&logoColor=white">
  <img alt="SQL Server" src="https://img.shields.io/badge/SQL%20Server-%2B%20SQLite-CC2927?logo=microsoftsqlserver&logoColor=white">
  <img alt="Claude" src="https://img.shields.io/badge/AI-Claude%20%7C%20Ollama-8B5CF6">
  <img alt="Tests" src="https://img.shields.io/badge/tests-204%20unit%20%C2%B7%2032%20e2e-0D9488">
  <img alt="WCAG" src="https://img.shields.io/badge/accessibility-WCAG%202.2%20AA%20target-22D3EE">
</p>

---

## Why I built it

Scam messages target the people least able to check them: older adults, newcomers reading in a second language,
and small teams with no security staff. Most tools give a yes/no answer. ScamShield AI shows **why** a message
looks risky, quoting the exact words and links, tells people **what to do next**, and helps them **practise**
recognising scams. It's built around three pillars: **Investigate. Protect. Educate.**

## Screenshots

| | |
|---|---|
| ![Home with the interactive Living Shield](docs/screenshots/01-home.webp) | ![Evidence-based investigation report](docs/screenshots/02-report.webp) |
| **Home:** interactive "Living Shield" and the three pillars | **Report:** risk, "What to do now", quoted evidence, rating feedback |
| ![ScamShield Academy](docs/screenshots/03-academy.webp) | ![ScamShield Challenge with highlighted warning signs](docs/screenshots/04-challenge.webp) |
| **Academy:** five practice modules and the ScamShield Challenge | **Practice:** warning signs highlighted after you answer |
| ![Recovery checklist and Ask ScamShield chat](docs/screenshots/05-recovery-chat.webp) | ![Business dashboard with synthetic demo data](docs/screenshots/06-business.webp) |
| **Recovery + chat:** grouped checklist and the "Ask ScamShield" assistant | **Business:** roles, KPIs, risk distribution, cases (synthetic demo data) |
| ![Rating feedback results](docs/screenshots/07-feedback.webp) | ![Mobile view](docs/screenshots/08-mobile.webp) |
| **Rating feedback:** "Was this rating right?" results for the app owner | **Mobile:** responsive down to 375 px, text up to 200 % |

## Features

**Investigate**
- Paste a message, an email or a link, or scan a **QR code**. A **privacy step** hides emails, phone, card and bank numbers and one-time codes **before** analysis.
- Transparent **rule engine**: urgency, threats, requests for passwords, codes or payment, look-alike domains (`paypa1.com`), raw-IP links, risky domain endings and prompt-injection attempts.
- Optional **AI language analysis** (Claude or a local Ollama model). The AI may add findings **only if it quotes the message word for word**, and it never decides the risk level.
- The report puts **"What to do now"** first, labels every finding as *observed*, *tool result* or *inference*, lists what could **not** be checked, and links to the matching Academy lesson.

**Protect**
- **Recovery** page: pick what happened (clicked a link, shared a code, sent money…) and get a checklist grouped into *Immediate actions → Protect accounts → Report → Monitor*.
- **Ask ScamShield** chat assistant: page-aware suggested questions, built-in answers that work offline, and AI answers rendered through a **safe Markdown subset** (no HTML, only links to the app's own pages).
- **Rating feedback:** users say when a rating was wrong ("it said Medium, it should be High"). The app owner sees agreement %, an our-rating-vs-user table and the latest disagreements, and can export shared samples into the AI evaluation set.

**Educate**
- **ScamShield Academy:** 5 modules × 4 fictional messages (SMS, email, call, chat, letter), each with a safe example and an unclear one, plus the mixed **ScamShield Challenge**.
- Warning signs are highlighted in the message after answering, with an explanation and a "safe action". Correctness is shown with icon and text, never colour alone.

**Business workspace**
- Companies with **Owner / Admin / Analyst / Viewer** roles, email-bound single-use invitations, single and **bulk CSV** investigations, cases with a status workflow, an audit log, and CSV/PDF reports.
- **Tenant isolation** is checked on every request, and tested in the UI, at the API and against direct API tampering.

**For everyone**
- 5 languages: **English, Українська, Español, Polski, Français**.
- Read-aloud, text size up to 200 %, keyboard shortcuts, light/dark/high-contrast themes, reduced motion, and focus management on every route change.
- "Living Shield" visual identity: 13 inline SVG illustrations, a short skippable intro, and motion that switches off with reduced-motion settings.

## Architecture

```mermaid
flowchart LR
  U[Browser<br/>React + TypeScript] -- "/api (JSON, httpOnly session cookie)" --> S[Express server<br/>Node 22]
  S --> E[Shared engine<br/>rules + grounding]
  E -. optional .-> AI[(Claude API / Ollama)]
  S --> SV[Services<br/>Personal · Business · Feedback · Assistant]
  SV --> R[Repo layer<br/>parameterised SQL]
  R --> DB[(SQL Server<br/>or SQLite)]
```

- **One engine, shared** by personal, business and bulk checks (`shared/engine.ts`).
- **Services own the rules** (permissions, workflow, privacy). The HTTP layer only authenticates and forwards.
- **The same SQL migrations** run on SQL Server and, after a mechanical translation, on SQLite, so the tests exercise the real schema.

More: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | React 18, TypeScript 7, Vite, Tailwind CSS, lucide icons |
| Backend | Node.js 22, Express 5, TypeScript (tsx) |
| Database | Microsoft SQL Server (production), SQLite via `node:sqlite` (tests, demo) |
| AI | Anthropic Claude (Messages API, forced tool output) or Ollama (local) |
| Testing | Vitest (unit, service, API, UI with Testing Library), Playwright + axe-core (end-to-end, accessibility) |

## Security and privacy (what is actually implemented)

- Passwords are hashed with **scrypt** (random salt, timing-safe compare). Session tokens and email codes are stored only as **SHA-256 hashes**.
- Cookies are **httpOnly**, **SameSite=Lax** and **Secure** when served over HTTPS. A cross-site request check runs on every state-changing API call.
- A strict **Content-Security-Policy**, `X-Frame-Options: DENY` and `nosniff` are set, and AI output is never rendered as HTML.
- **Privacy by default:** personal data is hidden before analysis, history is saved only if the user chooses, message text in feedback is stored only with explicit opt-in (and scrubbed again on the server), and users can export or delete their data.
- **Not yet:** the local SQLite demo file is not encrypted at rest, and HTTPS comes from the hosting platform. See [docs/DEPLOYMENT-PLAN.md](docs/DEPLOYMENT-PLAN.md).

## Testing

| Suite | Count | What it covers |
|---|---|---|
| `npm test` | **204 passing** (4 skipped: SQL Server-only) | engine, services, permissions on in-memory **and** SQL repos, API, UI components, translations in 5 languages |
| `npm run test:e2e` | **32 / 32 passing** | real server + database in a browser: sign-up, privacy step, business roles, tenant isolation, bulk upload, exports, keyboard, 200 % text, read-aloud, Academy, Recovery, chat, rating feedback |
| axe-core | **0 serious/critical** | automated WCAG checks on the key pages, light and dark |

Built test-first: each feature started with a failing test. Details in [docs/TESTING.md](docs/TESTING.md).

## Quick start

Requirements: **Node.js 22.13+**. The quickest way to try it uses SQLite, so no SQL Server is needed.

```bash
git clone https://github.com/mariiakit-official/scam-shield.git
cd scam-shield
npm install
cp .env.example .env          # Windows: copy .env.example .env
```

In `.env` set:
```
DB_CLIENT=sqlite
SQLITE_FILE=data/scamshield.sqlite
AI_PROVIDER=none               # or: claude + ANTHROPIC_API_KEY=...
```

```bash
npm run demo:seed   # optional: demo accounts + a synthetic demo company
npm run dev         # http://localhost:5173
```

The demo seed creates local accounts `owner@scamshield.demo` and `analyst@scamshield.demo` (password `Demo2026!`, or set `DEMO_PASSWORD`).
Sign-up codes appear in the terminal and at `/dev/outbox` (local only).
Full Windows + SQL Server + AI setup: [docs/SETUP.md](docs/SETUP.md).

| Command | Purpose |
|---|---|
| `npm run dev` | develop (hot reload) |
| `npm run build && npm start` | run the built app on http://localhost:3000 |
| `npm test` · `npm run typecheck` · `npm run test:e2e` | tests |
| `npm run db:setup` · `npm run db:check` | create / verify the SQL Server schema |

## Project structure

```
web/        React app (pages, components, translations, Living Shield illustrations)
server/     Express API, auth, SQL Server/SQLite drivers, migrations, demo seed
shared/     engine, privacy redaction, services, permissions (used by server and tests)
tests/      unit · authz (memory + SQL) · server · ui · ai evaluation · e2e
docs/       architecture, testing, setup, deployment plan, screenshots
```

## Roadmap

- Deploy online (Azure App Service + Azure SQL), see [docs/DEPLOYMENT-PLAN.md](docs/DEPLOYMENT-PLAN.md)
- Native-speaker review of the Ukrainian, Spanish, Polish and French texts
- Route-level code splitting (main bundle ≈ 265 kB gzipped)
- Use reviewed rating feedback to grow the AI evaluation set
- Organisation training paths and certificates (future)

## Author

**Mariia Kit** · built at **i.c.stars** and presented at the Tech Expo, December 2026.

> ScamShield AI gives information, not legal or financial advice. A low risk rating is not a guarantee of safety.
> All demo people, companies and messages are fictional.
