# Testing

| Command | What it covers |
|---|---|
| `npm test` | All automated tests below except SQL Server and browser tests |
| `npm run test:sqlserver` | Same SQL code against **your** SQL Server (database `<DB_NAME>_Test`, created automatically) |
| `npm run test:e2e` | Real browser + real server + SQL database: 25 user journeys, axe accessibility scan |
| `npm run typecheck` | TypeScript for server, shared code, tests and web app |

## Suites
| Folder | Tests | What |
|---|---|---|
| `tests/unit` | engine, csv/redaction, permissions, i18n | URL analysis, grounding, prompt injection, no network, PII redaction, formula-safe CSV, role matrix, 5-language coverage |
| `tests/ai` | eval | synthetic dataset (40) + held-out set (12), rules-only: accuracy, false positives/negatives, unsupported findings = 0 |
| `tests/authz` | 26 attack scenarios × 2 | run on the in-memory store **and** on SqlRepo + the real schema (T-SQL migration translated to SQLite with CHECKs and foreign keys) |
| `tests/db` | schema | every column the code expects exists; CHECK/NOT NULL/FK/CASCADE enforced; query operators; no SQL Server-only syntax left after translation |
| `tests/server` | HTTP API, AI providers, configuration | register → code → login → logout, wrong codes lock after 5, reset link single use, change password, CSRF/origin and JSON checks, personal and business flows over HTTP; Claude/Ollama request format, grounding drops invented quotes, AI failure falls back to rules |
| `tests/ui` | React components | privacy preview consent gating and redaction, report rendering |
| `tests/e2e` | 17 browser journeys | sign-up with emailed code, privacy step, report, history, language switch, company + invitations (wrong recipient, single use), analyst workflow, bulk CSV, company switcher isolation, reports CSV/PDF, API tampering, role change, keyboard, account export/delete guard, mobile layout, unique page titles, Alt+Shift shortcuts (and turning them off), 200% text at 375px with no sideways scrolling, phone menu focus/Esc, read aloud (pause/speed/stop), accessibility statement, app manifest + icons, sign-up code timer (warning and expiry) |

## Latest results (cloud workspace, Linux, Node 22)
- `npm test`: **153 passed** (SQL Server suite skipped there: no SQL Server available)
- `npm run test:e2e`: **25 / 25 passed**, 0 serious/critical accessibility violations, 0 page errors
- `npm run typecheck`: clean
- Not run there: `npm run test:sqlserver`. Run it once on your PC to confirm the T-SQL schema and Windows Authentication.
