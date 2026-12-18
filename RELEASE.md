# Release checklist

## Production deployment · 18 December 2026

Production applied 202612170001 through 202612170003 together via the
Supabase SQL editor using supabase/production-upgrade.sql. The transaction
checked the baseline, ran all five release checks and called home_boards
before commit. Do not replay these files. Reconcile the CLI migration
history against the deployed schema before using db push.

Vercel deployment dpl_58M3f84U2adkXYdtduwepDZdcXJh was published directly
from the workspace. The public site passed 11 HTTP checks. The owner
declined a backup for this release. No production restore point was created.

### Pre-deployment observations and future release requirements

Before migration the production dashboard listed only applications, community_content and
content_admins. No CLI migration history was visible. Check the baseline
against the first three SQL files before applying any changes. Do not replay
the baseline blindly. Run the read-only supabase/release-check.sql before
and after migration. Require five true results after migration and separately
verify permissions, stored data and application behavior.

Scheduled Supabase backups were unavailable on this project. Before changing
production, obtain an approved encrypted database backup and independent
private media copy, verify both in an isolated restore and record the recovery
point and duration. A sample staging recovery on 18 December at 03:01 UTC
restored one synthetic registration and decoded its matching WebP in 1.713 s
from an in-memory export. This does not measure full service recovery.

Vercel Alerts showed an upgrade prompt. After release, run the availability
workflow manually, check its result and confirm the operator receives failed
run notifications. The schedule checks the homepage and search twice per
hour once on the default branch with Actions enabled. It does not monitor
provider usage, backup failures or internal reconciliation incidents.

For new installations, apply `202612170002_blog_tags.sql` after the readiness migration and before
deploying this build. Then apply `202612170003_boards.sql` before deploying.
Verify that public blog tags, homepage previews and second pages load. The
listing queries fetch 24 cards plus one lookahead row. Check Explore filters
with device bookmarks and votes, and gallery navigation across page boundaries.

This is a migration-first release. The application reads new event columns and uses the registration resolver, alias history and media reconciliation table. Deploying the app first can interrupt public pages and member access. Pushing to main may trigger the production deployment.

## Local checks and staging

1. Use Node 24 or newer and install the locked dependencies including development tools. Run npm run verify. The database suite uses disposable PGlite data. Scripts with live in the name are excluded.
2. For browser tests, use the loopback-only environment in .github/workflows/verify.yml during both build and test. Run npm run build then npm run test:e2e with Chrome installed and ports 3227 and 3228 free. Never reuse this test build for a public deployment.
3. Use separate Supabase and OAuth projects for staging. Replay the tracked migrations in filename order on a fresh project. On an existing project, compare migration history and apply only outstanding migrations. Confirm all three earlier migrations before applying 202612170001_readiness.sql. Check for existing equivalent indexes and schedule a maintenance window for index creation on large tables.
4. Verify database and media backups independently. Restore both in isolation and confirm that a sample registration and photo still match. Record the last successful recovery point and measured restore time.
5. Confirm the ptc-media bucket is private, allows WebP files up to 4 MiB and has the intended server access. Compare deployed grants, policies and role memberships against the migrations. Confirm primary inbox administrator configuration separately from content administrators.
6. Set SITE_URL to the canonical HTTPS origin, SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY for the target project. Configure SUPABASE_SECRET_KEY and INBOX_ADMIN_ID only in the appropriate server environment. Do not copy production credentials into CI or previews. Verify the configured origin, sitemap and OAuth callbacks after rebuilding.
7. Confirm the Google web client callback matches the callback displayed by Supabase. Confirm the Supabase redirect list contains the intended dashboard, signup and recovery destinations for that environment. Check branding status in Google Cloud. Exercise login, cancellation, recovery, expiry and sign-out with approved staging accounts.
8. Test first-time linking, duplicate review, member edits, a change of email after linking, username history, revocation and reapproval. Confirm registration and article visibility, upload and rejection cleanup, scheduled events, date-only events and admin access. Check keyboard navigation, focus return, 200% zoom, screen readers, touch and reduced motion.
9. Measure server response, client payload, media requests and database usage on representative synthetic datasets. Check public visibility immediately after revocation.
10. Require the verification workflow to pass before merging. Branch protection, hosting alerts and environment settings are external controls. After staging acceptance and explicit release authorization, migrate production first, verify the migration, then deploy the matching application. Check ordinary public flows and the deployment logs.

## Operating decisions

- Initial registration matching uses the confirmed email, then a unique Auth ID association. This occurs on the first authenticated profile lookup. Review duplicate registrations manually. Resolve genuine duplicates using verified account ownership and retain the existing approved builder ID. Do not automatically merge registrations. Deleting an Auth user removes its mapping. Include the registration in account deletion processing so it cannot be relinked accidentally.
- Previous usernames remain reserved for the same builder until the underlying profile is deleted. Old links redirect only while that profile is published and consented. History begins with the migration.
- Registration and other public forms accept five submissions per form and email in a rolling hour. Writing accepts ten submissions per account in 24 hours. These limits apply to stored submissions. Review provider traffic limits and spam controls separately. Monitor 429 responses and give members an alternative support channel if legitimate requests are affected.
- Calendar times are entered in India Standard Time. Both date and time are required for the end of a timed event. Leave both time fields empty for date-only entries. Confirm historical schedules with organizers before adding times.
- Votes and bookmarks remain local to the browser. The inactive discussion action is hidden.

## Monitoring and recovery

Configure provider alerts for sustained server errors, backend timeouts, increased 429 responses and media.reconciliation events. Track database size, backup success, storage, function duration and bandwidth. Set alert thresholds from actual staging and production traffic. Logs should exclude request bodies, contact details, URLs with parameters, authentication headers and session values.

For a reconciliation incident, an authorized operator should locate the private media_reconciliation record by incident ID, check the application ID and all application and content references, and allow any pending writes to settle. Preserve referenced media. Review any unreferenced objects and confirm recovery options before removal. An incident with recorded=false requires separate investigation. The queue is for review and does not delete files automatically.

For a failed release, pause affected writes and retain the new tables. Prefer a forward correction. Before any application rollback, reconcile changed emails and aliases because earlier code uses email matching and does not understand username history. Do not drop new tables or restore over newer data without a reviewed recovery plan.

## Privacy operations

Accept requests through Contact without communication consent. Verify ownership through the registered channel. Track only a case ID, dates, requested scope, operator and completion status in a restricted register. Check registration, public profile, username history, authored submissions, storage references and Auth records. Separate requests to unpublish from requests to erase. Preserve shared files and review any retention obligations. Confirm outcomes to the requester and record completion without copying sensitive details into logs.

Before launch, assign a privacy owner and approve retention periods for contact messages, declined or inactive applications, published content, reconciliation records, logs and backups. Review pending cases and retained records monthly. No automatic erasure or legal retention interval is enabled by this release.

## Verified Join and anonymous form limits

Test migration `202612180007_verified_join_and_form_sources.sql` on an isolated
Supabase staging project before applying it elsewhere. Pair it with the app
patch during release: the old Join UI cannot register after the migration,
and the new UI intentionally fails closed if the database function is missing.
Existing public or previously published profiles stay linked. Legacy
applications without an established profile are retained for review but
cannot reserve an email or provide consent for a new public profile. Ask
those applicants to sign in and apply again; do not copy consent from old rows.

On Vercel the form limit uses the platform's client IP header, groups IPv6
clients by /64, and stores only an hourly keyed digest. Keep the existing
global cap and monitor form 429s. If a proxy hides the visitor IP, verify
what Vercel sees before rollout; requests without a trusted address share a
conservative bucket. `PTC_FORM_RATE_SECRET` is optional; otherwise the server
credential is used with a separate digest domain. Do not expose either
credential to the client. Include expired `form-source` counters in the
existing data-retention review. Contact does not require an account.
