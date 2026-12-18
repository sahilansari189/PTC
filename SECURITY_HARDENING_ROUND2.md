# Additional backend hardening

Scope was the local application and its migration fixtures. Production data, configuration and deployment were untouched. Findings below describe implementation observations and defensive changes. They do not establish independently exploitable vulnerabilities.

| Area | Existing control or implementation observation | Implemented protection |
| --- | --- | --- |
| Storage keys and paths | Generated object names and a folder allowlist already existed | Canonical UUID filename validation, a single media key parameter and shared cleanup validation |
| Storage authorization and ownership | Media was served by the application according to publication and admin access | Restrictive Storage policy for the private media bucket, verified admin identity, pending draft reference checks before admin deletion |
| API information disclosure | Several endpoints already projected data and used private caching | Generic profile validation errors and explicit private, no-store media failure responses |
| Account and email enumeration | Public form outcomes varied by registration and per-address quota state | Uniform acknowledgement for address-specific conflicts and quota outcomes. Account-based dashboard state still requires verified authentication |
| Article quotas and moderation | Per-author daily quotas and conditional moderation already existed | Shared database request budgets, a bounded per-author inbox and verified article authorship on insert |
| Storage consumption | Per-request upload limits and image optimization already existed | Bucket-level file size and MIME limits, conservative shared hourly upload budgets before processing |
| Strict schemas | Article and moderation JSON already used strict schemas | Bounded form fields, strict contact and registration schemas, rejection of unknown and repeated multipart fields |
| Article ownership and publication | The server linked authors to validated accounts and restricted moderation to admins | Immutable submitted article data and database-checked moderation state transitions |
| Consistent error responses | The form UI could report uncertain writes as failed | Privacy-preserving acknowledgement and neutral retry guidance. Budget service errors fail closed |
| Distributed rate limiting | Database submission and member-write quotas already existed | Atomic database counters shared across application instances, with global and authenticated-member budgets |

The new migration is `supabase/migrations/202612180002_write_budgets.sql`. It was applied to isolated ptc-staging, verified, and later applied to production after explicit owner approval. Code and database migration were released together. Budget thresholds are conservative initial operational defaults, and global exhaustion can temporarily reject legitimate activity. Upload reservations account for worst-case optimized image size and are not refunded.

## Verification

- Local TypeScript, ESLint, eight Node tests and additional PGlite migration and policy checks passed.
- The storage fixture exercised a private bucket, file size and MIME settings and restricted direct user access while retaining access to an unrelated bucket.
- Synthetic article records exercised ownership immutability, moderation transitions and quota checks.
- Production-mode local build and browser regression suite passed using loopback fixtures. The gallery fixture was adjusted to use canonical UUID filenames. The suite includes responsive navigation, form submissions, storage and privacy checks.
- The rerun also checked strict contact fields, a denied shared budget and identical public acknowledgements for synthetic address-specific outcomes.

## Hosted staging results

- The staging SQL editor confirmed successful migration. Staging preflight confirmed the private WebP-only bucket and configured object size limit.
- Synthetic administrator and member sign-in, registration, approval, image upload, member profile editing, private contact details, revocation and restoration passed against the actual staging database and Storage service.
- A synthetic member submitted an article containing an image. The staging administrator approved it, the article appeared at its public URL and its WebP image was served successfully.
- The smoke test verified removal of its synthetic applications, published content, image files and temporary Auth accounts. The independent storage inventory was zero objects, zero bytes before and after. Time-window counters and pseudonymous decision history retain their designed audit and expiry behavior.
- A read-only staging storage monitor was added. Run `node supabase/staging.mjs --usage` for aggregate object counts, bytes, legacy filenames and unknown size metadata. Optional `--max-bytes=104857600` uses an illustrative 100 MiB threshold and returns exit code 2 if the budget is exceeded or bytes cannot be determined. The staged threshold check passed. It does not read production or change objects.

## Production compatibility preflight

The read-only production aggregate showed 14 media objects consuming 2,806,542 bytes, zero unknown object sizes and zero legacy object names. There were 18 registrations, 10 pending article submissions and zero publications in progress. No records, object names, personal details or credentials were exported. This confirms the filename compatibility check and establishes a current storage baseline. Existing pending articles remain for the organizers to review.

The repeatable aggregate check is in `supabase/release-check-round2.sql`.

## Remote CI

The private release branch `codex/storage-quota-release` was pushed after owner approval. GitHub Actions run 50301184450 completed successfully for commit 091fd33. The verification job includes TypeScript, ESLint, isolated database tests, production build and browser tests.

## Production release

The owner approved deployment. The production SQL editor reported a successful migration, and main was fast-forwarded to commit 091fd33. Vercel production deployment ADgFDaW4rKNs5tSrfkvbyQGXhKn7 reported Ready with this exact commit.

Nine public route checks (homepage, events, builders, gallery, blog, dashboard, privacy, search and sitemap) returned HTTP 200. All seven visible gallery thumbnails rendered. The existing registered member session opened a published profile with its Save changes control and the writing interface with the Submit for review control. These were read-only checks. No production forms were submitted, test accounts created or profile values changed.

## Remaining validation and operational decisions

- Hosted staging migration, normal workflows, production migration, deployment and read-only live checks are verified.
- Confirm hosted Auth email delivery and provider privacy settings separately. Public builder usernames remain intentionally discoverable.
- Confirm traffic volumes, tune limits and schedule retention of expired quota records. Hourly budgets and per-file constraints limit ingestion. Total retained storage also requires provider capacity monitoring and an orphan-media retention policy.
- The staging and production inventories had no legacy names. Ten production articles await review. There were no interrupted publications at preflight.
- Confirm administrative logging and privacy retention policies. Article publishing remains a recoverable multi-step operation involving the existing moderation path. A comprehensive transaction-based redesign is outside this patch.
