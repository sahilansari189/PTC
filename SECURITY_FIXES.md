# Local changes for review

## Membership

A guest may still submit the join form. Signing in with a confirmed email and opening the dashboard establishes the first unambiguous link through resolve_registration. A submitted email alone cannot publish a profile. The form explains this extra step. Preserve the existing contact visibility settings and application-derived profile IDs.

The inbox checks a confirmed Supabase user, the configured inbox UUID and content administrator membership. The server supplies the actor, validates the public fields, strips unapproved contact links and calls review_membership. The database rechecks administrator membership and consent, records only decision, timestamp and identifiers, and returns the saved profile. Notifications follow commit. Revoke remains available without an active member login. Restore needs a verified linked member. The private UUID reservation survives deletion of an Auth account until the application is erased.

## Route coverage

| Route | Control or change |
|---|---|
| apply | Schema-parsed forms, bounded multipart or JSON, duplicate conflict response, existing draft cleanup |
| articles | Confirmed UUID, owner-filtered listing, administrator review, bounded multipart/JSON and small decisions |
| blog | Existing bounded term, tag and integer pagination checks. No changes to content rendering |
| boards | Bounded JSON before schema parsing. Existing allowlisted sections and path limits |
| media | Administrator writes, MIME restrictions, existing image decoding and WebP conversion. Private draft rules retained |
| member | Confirmed UUID, publication state checks, bounded form, shared write counter and conditional updates |
| search | Existing query limit and public projection. Signed-out query validation tested |
| submissions | Confirmed inbox administrator, bounded decisions, strict allowed fields and atomic review |

No new client secrets, middleware trust, CORS exceptions, deployment changes or new packages. Existing Google redirect originates on the current site and returns to /dashboard. Authorization remains in server handlers. The shared request reader restricts JSON-only decisions to 4096 bytes and boards to 512 KiB. Other writes retain their route-specific upload budgets.
