# Expo update — source preview, not release approved

Added six synthetic risk-classification scenarios, score and feedback, five-language strings, report-to-lesson links based on known finding IDs, and a dedicated multi-selection recovery checklist. Existing backend and business workflows are unchanged. Lesson links open a new tab to preserve unsaved investigation state. Employee training remains out of scope.

## Install and verify
Back up your existing project. Merge the changed source files into your local project (see list below). Keep your local environment configuration and database. The archive intentionally excludes environment secrets, node_modules, and the old compiled web/dist. Use your existing installed dependencies or `npm ci` with a Node version supported by all dependencies (check npm engine warnings). Run `npm run typecheck`, `npm run build`, `npm test`, then `npm run test:e2e` using the project's documented test setup. Do not point tests at production data. Run `npm run dev` for local use. See original README for database and AI configuration.

## Verification and limitations
Standalone Node assertions for scoring, mapping, and translation coverage passed. Dependency installation could not complete in this environment; full build, typecheck, browser tests, and P0 authentication/business regression are not verified. The existing backend has not been modified or independently security-approved. This is a partial P1 implementation: six scenarios rather than the full twelve-topic curriculum, classification questions rather than multi-part red-flag/action questions, no country-specific reporting directory, no persisted learning progress. Translation wording and accessibility need human/browser review. Do not present this as a release-approved build until local verification passes.

## Changed files
- web/src/lib/academy.ts, i18n-academy.ts, i18n.ts
- web/src/pages/AcademyPractice.tsx, Recovery.tsx, Learn.tsx
- web/src/App.tsx
- web/src/components/Layout.tsx, InvestigationReport.tsx
- tests/unit/academy.test.ts

## Manual smoke test
1. Register/login and run a personal investigation; verify report and lesson links.
2. Open Academy, answer all six scenarios, verify score and retry; switch languages mid-quiz.
3. Open Recovery, select several situations, check and uncheck actions.
4. Create a test company, invite a test collaborator, verify role and cross-tenant isolation, bulk upload, case assignment, dashboard and exports.
5. Check mobile layout, keyboard navigation, focus and screen reader feedback.
