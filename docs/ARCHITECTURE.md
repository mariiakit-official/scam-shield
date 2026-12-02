# Architecture

```
Browser (React + TypeScript, Vite)                Node.js server (Express + TypeScript)                Microsoft SQL Server
──────────────────────────────────                ───────────────────────────────────────              ────────────────────
/api/auth/*   register, verify code, login ────▶  server/auth  (scrypt, sessions, one-time codes) ───▶ Users, Sessions, AuthTokens
/api/personal {action, params}  ───────────────▶  PersonalService ─┐                                   PersonalInvestigations, UsageCounters
/api/business {action, params}  ───────────────▶  BusinessService ─┤ authorise FIRST, then ─▶ SqlRepo ▶ Organizations, Memberships, Invitations,
   (session cookie, JSON only, same origin)                        │                                   Investigations, Batches, Cases, CaseNotes,
                                                                   └─▶ engine.ts ─▶ Claude / Ollama     AuditEvents
                                                                        (rules + optional AI, grounded)
```

## Request path
1. The browser sends JSON with its httpOnly session cookie. The server rejects other origins and non-JSON bodies.
2. `server/app.ts` resolves the cookie to a user (`Sessions` → `Users`). No session means `401 unauthenticated`.
3. The request goes to a **service** in `shared/`. For company data, `BusinessService`:
   - takes the user's identity from the session, never from the request body;
   - loads the caller's active `Membership` for `orgId` (missing → `not_found`);
   - checks the role permission matrix (`shared/permissions.ts`; denied → `forbidden`);
   - checks that every referenced record belongs to the same `organization_id` (otherwise `not_found`);
   - only then reads or writes through `SqlRepo`.
4. `SqlRepo` (`server/db/sqlRepo.ts`) turns the service's simple queries (`=`, `IN`, `NOT IN`, `>=`, `<=`, `IS NULL`) into
   **parameterised SQL**. Column names come only from `server/db/schema.ts`; an unknown column is an error, not silently dropped.

## Database
- Schema: `server/db/migrations/mssql/001_init.sql` (T-SQL), applied by `npm run db:setup` / `db:migrate`, tracked in `dbo.SchemaMigrations`.
- `id nvarchar(36)` UUIDs as non-clustered primary keys; a `seq bigint IDENTITY` clustered index keeps insert order and stable sorting.
- Enumerations are enforced with `CHECK` constraints. JSON columns (`report`, `items`, `notifications`, `detail`) have `ISJSON` checks.
- Company tables reference `Organizations(id)`. Deleting a case deletes its notes (`ON DELETE CASCADE`). Deleting a user deletes their sessions and tokens.
- Business records keep the historical user id and name (e.g. "created by") instead of a foreign key to `Users`, so deleting an account doesn't erase a company's audit trail.

## Investigation engine (`shared/engine.ts`)
| Stage | What runs | Network |
|---|---|---|
| Clean up | remove zero-width / direction-override characters, length limits | none |
| Language rules | urgency, threats, credential/OTP/payment requests, prizes, secrecy, authority, remote access, "new number", prompt injection (5 languages) | none |
| Links | de-fang `hxxp`/`[.]`, parse, look-alike brands, IP hosts, punycode, `user@host` tricks, shorteners, risky endings | **none: links are never opened** |
| Sender | look-alike / brand mismatch / free-mail pretending to be a brand | none |
| Reputation (optional) | Google Safe Browsing v4 if a key is set | allow-listed HTTPS host only, no redirects |
| AI (optional) | one call to Claude or Ollama, untrusted text inside a random boundary, JSON schema | Anthropic API or localhost |
| Grounding | keep AI indicators only if their quote is found verbatim in the input | none |
| Risk | deterministic score → Low / Medium / High / Insufficient Evidence (the AI cannot set it) | none |

## Accounts
- Registration stores a scrypt hash and emails a 6-digit code (15 min, 5 tries). Verifying the code signs you in.
- Sessions: 32 random bytes in an httpOnly, SameSite=Lax cookie. The database keeps only its SHA-256. Expired sessions are refused.
- Password reset: a single-use link valid for 60 minutes. Using it signs out every session.
- Locally, "email" goes to the server console and `/dev/outbox` (`DEV_OUTBOX=true`).
