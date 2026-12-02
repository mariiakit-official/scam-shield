# ScamShield AI — Living Shield release (Tech Expo, Dec 2 2026)

**Knowledge is your strongest shield. · Investigate. Protect. Educate. · Cybersecurity for everyone.**

## Launch for the demo
1. Stop the app if it is running.
2. Fresh demo data (optional, resets practice changes): copy `data\demo-clean-copy.sqlite` over `data\demo.sqlite`.
3. `npm run build` then `npm start` → http://localhost:3000
4. Accounts (password `Demo2026!`): `demo@scamshield.demo` (personal), `owner@scamshield.demo` (owner), `analyst@scamshield.demo` (analyst).
   Business → **ScamShield Demo Organization** = synthetic records (labeled "[SYNTHETIC DEMO]").
5. To add the demo company to another database: `npm run demo:seed` (app stopped; safe to run twice).
6. The welcome intro shows once per browser session on the home page. To see it again, open a new private window.
7. AI: `.env` has `AI_PROVIDER=claude`. Without internet set `AI_PROVIDER=none`; the chat falls back to built-in answers.

## Implemented and tested
- Living Shield illustration family (inline SVG, 13 illustrations): `web/src/components/brand/Art.tsx`
- Welcome intro (≈1.5 s, once per session, skippable, Esc, never with reduced motion, never on deep links)
- Homepage: two-column hero, slogan, interactive shield (click / tap / keyboard / hover), Investigate-Protect-Educate cards,
  Ask ScamShield, Academy, Personal/Business, accessibility, privacy sections
- Sidebar navigation in three groups; 200 ms page transitions (off with reduced motion)
- Academy: hero, featured **ScamShield Challenge**, illustration per module, message shown as SMS/email/call/chat/letter
  with "Fictional practice message" label, icons + text for correct/incorrect, completion screen with takeaway and
  recommended next module
- Ask ScamShield: branded assistant, page-aware suggested questions, structured answers rendered by a safe Markdown
  subset (no HTML, only links to app pages), AI prompt asks for steps/bullets, no money-recovery promises
- Dark theme: midnight surfaces, no grey form fields, readable placeholders, autofill colours
- Heading focus box after route change hidden for mouse users (keyboard focus ring kept)
- Business demo workspace seed (repeatable, isolated, synthetic)

## Round 2 (also implemented and tested)
- Recovery page: new headline, calm intro, 8 selection cards, checklist grouped into Immediate actions / Protect /
  Report / Follow-up monitoring, real progress count, "no guarantee" note for money, button to open the chat
- History: search, risk filter, "Showing n of m", illustrated empty state, Delete shown in red
- Business: branded company header (role badge, "Synthetic demo data" badge on the demo company), coloured KPI cards,
  stacked risk bar (numbers still shown as text)
- Investigation: Living Shield glow while a real analysis runs (no fake steps or percentages); report now starts with
  "What to do now" (first 3 real recommended actions), a "Low risk is not a guarantee" note, an evidence-label legend,
  and illustrated Academy lesson cards for what was actually found
- Academy practice: warning signs highlighted in the message after answering (all 5 languages, test-checked),
  a "Safe action" line, correct/incorrect shown with icon + text
- Chatbot: greeting card with the assistant illustration; on a report it suggests "Why this rating?", "What does this
  rating mean?" and topics for what the report found
- Settings: "On this page" menu; the duplicate recovery buttons replaced by a link to the Recovery page
- Light theme: white dropdowns; dark theme: contrast fixes found by axe

## Round 3: rating feedback ("Was this rating right?")
- Under every real report (not demo reports): Yes / No → "What should the rating be?" + optional comment +
  opt-in "share the message text" (personal details removed again on the server). One answer per saved report.
- Works for Personal and Business reports (business feedback requires active membership of that company).
- Results page `/feedback` (sidebar "Rating feedback") for emails in `FEEDBACK_ADMINS`: agreement %, "we rated too
  low/high", our-rating-vs-user table, latest disagreements, download shared messages in the AI test-set format.
- Feedback never changes a rating automatically. New table `RatingFeedback` (migration 002, applied on start).
- Tests: tests/authz/feedback.authz.test.ts (memory + SQL), tests/server/api.test.ts, tests/ui/feedback.test.tsx, 1 e2e step.
- Going online: see DEPLOYMENT-PLAN.md.

## Test results (Linux copy of this project, Dec 1 2026)
- Baseline before any Living Shield change: 162 passed, 4 skipped (SQL Server only)
- Final: `npm test` 204 passed, 4 skipped · `npm run typecheck` clean · `npm run build` OK
- `npm run test:e2e`: 32 / 32 passed (25 existing + 7 new), axe serious/critical: 0, page errors: 0
- New/extended tests: tests/ui/brand.test.tsx, tests/unit/assistant.test.ts, tests/unit/academy.test.ts,
  tests/unit/recovery.test.ts, tests/server/demo-seed.test.ts, 6 new steps in tests/e2e/run-e2e.ts
- The e2e axe check now waits 300 ms for the page fade-in to finish (mid-fade text is semi-transparent).
- No lint script exists in package.json. Not tested on Windows itself.

## Performance (measured)
- Main JS bundle: 736 kB (216 kB gzipped) before → 890 kB (265 kB gzipped) after. Illustrations are inline SVG,
  no image downloads. Load time was not measured on your PC. Route-level code splitting would reduce this (not done).

## Still limited
- New Ukrainian/Spanish/Polish/French texts were written by AI and need a native speaker's review
- No manual screen-reader test (only automated axe checks and keyboard tests)

## Rollback
Full copy of the project before this release: `..\_old\before-living-shield` (no node_modules, no data).
Copy its folders back over `scam-shield` and run `npm run build`.
