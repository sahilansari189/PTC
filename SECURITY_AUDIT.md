# Defensive control review

Local work only. Severity reflects the consequence of a control failure. No production incident, unauthorized access or overwrite was established. This is a targeted implementation review of the supplied observations. It is not a penetration test, repository-wide vulnerability assessment or certification.

## Prioritized plan and evidence

| Priority and scope | Status and severity | Design and possible impact | Change and verification |
|---|---|---|---|
| P0 Membership decisions · app/api/submissions/review.ts lines 17–48, app/api/submissions/route.ts POST | Local implementation, High | Reading the application and changing visibility in separate requests allowed a decision based on stale state. A review was not a durable event. | One SQL transaction locks the application, compares the reviewed snapshot, checks the administrator and writes the decision. Local tests cover conflicting snapshots and four successful decisions. |
| P0 Ownership · app/api/member/route.ts lines 40–73, supabase/migrations/202612170001_readiness.sql | Local implementation, High | A verified email resolves the initial link. The live link expires on Auth deletion. Reusing the address should never transfer an existing link. | Migration 202612180001 lines 6–31 reserves the linked UUID. Synthetic account replacement was refused. Historical unlinked ownership still needs review. |
| P0 Duplicate applications · app/api/apply/route.ts lines 57–65 | Partial, High | The existing hourly quota counts submissions but does not enforce one join per address. Multiple matches require manual review. | New join trigger serializes normalized addresses and reports conflicts. Existing duplicates remain intact. Case variant and historical ambiguity tests passed. Parallel load is unmeasured. |
| P1 Profile writes · app/api/member/route.ts lines 120–131 and 200–223 | Local implementation, Medium | A successful response alone says nothing about who saved the profile. Frequent writes can consume resources. | A database counter allows 12 attempts per UUID per minute. Added stored field comparisons. Thirteenth attempt denied locally. This is not full edit versioning. |
| P1 Body limits · app/bounded-body.ts lines 1–36 | Local implementation, Medium | A declared length is insufficient for streamed bodies. Excess buffering can affect availability. | Shared reader limits received bytes and checks content types. Local input tests and file submission passed. |
| P1 Hosting errors · next.config.mjs, vercel.json, app/icon.tsx, app/opengraph-image.tsx | Unconfirmed, Medium | Reported routing failures and Fontconfig warnings lack correlated deployment evidence. Cause and affected request count unknown. | No speculative rewrite or font replacement. Collect redacted runtime diagnostics in staging. |
| P2 Response headers · next.config.mjs | Partial, Low | Sensitive responses should stay out of shared caches. Form navigation should stay on site. | Added API no-store default and CSP form-action. Build passed. Confirm effective hosted headers separately. |

## Observations requiring interpretation

The profile ID uses a SHA-256-derived application UUID in review.ts lines 5–16. The publication path uses INSERT. Visibility changes preserve the existing profile. The local database test confirmed identifier parity and duplicate insert rejection. Application storage calls use upsert false. The new SQL conflict handlers reserve identifiers or maintain quota counters, never replace profile content.

HTTP 403 can represent an expected authorization decision. HTTP 429 can represent an existing submission quota. Neither status by itself establishes an incident. No production logs were collected.
