# Local verification

- npm run verify passed. TypeScript, ESLint, seven Node tests and the separate PGlite migration, policy and board suite succeeded.
- tests/membership.test.mjs uses synthetic UUIDs and local PostgreSQL. It covers verified linking, another UUID receiving no link, blocked unverified publication, administrator checks, restricted audit reads, stale review rejection, duplicate submission and publication, saved edits through revoke and restore, rate window boundary, account replacement, rollback and reapplication.
- The same test file covers unsupported media type and a UTF-8 body whose byte count exceeds the limit.
- Production-mode local build and npm run test:e2e passed with the loopback environment from .github/workflows/verify.yml. The browser suite checked 21 routes at four widths, keyboard navigation, reduced motion, gallery pagination, image submission, private draft access, public links, hidden email and private phone. The mock service simulates the RPC. SQL behavior is tested separately.
- The loopback suite checks signed-out status contracts for member, article, submission and media endpoints, plus input contracts for blog, search, boards and apply.
- Node reported a module type detection warning. It did not fail the suite.

## Isolated staging verification

- The membership migration completed successfully in the ptc-staging Supabase SQL editor.
- The local production-mode application connected to hosted staging. The synthetic admin and member workflow passed registration, approval, storage upload, profile editing, privacy and social links, revocation and restoration.
- The smoke test reported successful cleanup of temporary accounts and records. The membership audit history intentionally retains decision identifiers.
- Both production-only and full npm advisory checks reported zero known vulnerabilities.
- GitHub Actions run 50216033435 for commit 02526ec failed during TypeScript checking because a fresh checkout lacked the generated Next.js image type declarations. The local check script now generates Next.js types before invoking TypeScript. The complete local verification passed again. The fix is awaiting a remote CI run.

No production rows or real member accounts were used. No concurrency benchmark, full CSP compatibility test, production provider configuration validation or real Google authentication retest was performed for this patch.

## Final local release recheck

- `npm run verify` passed again after the CI type generation correction.
- The production-mode build and loopback browser suite passed on the current working tree.
- The public production homepage and search endpoint returned HTTP 200. The homepage contained the community name and search returned a JSON array.
- GitHub Actions run 50259051956 completed successfully for release-verification commit 1c280bb, including the verification job, production build and browser suite.
- The production baseline SQL returned true for all five requirements. The production membership migration then completed successfully. The verified revision was fast-forwarded to main and Vercel reported the production deployment ready for commit 1c280bb.
- After deployment, the homepage, events, builders, gallery, blog, member dashboard, privacy page, search and sitemap all returned HTTP 200. The signed-out member dashboard displayed the login prompt correctly.
- Authenticated production dashboard verification passed with the account owner's registered Google identity. The existing approved builder profile displayed Published status, username, social link and photo editing controls, a Save changes button and a link to the live public profile.
- The public profile displayed the opted-in email, GitHub and LinkedIn links. No WhatsApp field or link was displayed. No production profile values were changed or synthetic production records created.
