# Proposed retention and storage monitoring plan

Current production baseline is 14 media objects using 2,806,542 bytes (approximately 2.68 MiB). No legacy filenames or unknown object sizes were reported. The moderation queue contains 10 pending articles.

| Data | Proposed handling |
| --- | --- |
| Expired hourly write-budget counters | Keep for seven days for operational review, then remove expired windows during scheduled maintenance |
| Membership decision audit identifiers | Keep for 90 days initially, subject to organizer review and any incident preservation needs |
| Pending applications and articles | Preserve until the organizer reviews the submission or the member withdraws it |
| Rejected or withdrawn records and private draft media | Review after 90 days and remove only when the organizer confirms there is no active dispute or required retention |
| Published profile and article media | Keep while referenced by active community content |
| Unreferenced objects | Inventory first. Confirm absence of active application and content references and reconcile interrupted writes before removal |

These periods are proposed operating defaults. They are not an active deletion schedule. Existing user data is unchanged.

## Storage monitoring

- Run the aggregate storage check in `supabase/release-check-round2.sql` regularly to track bytes, unknown sizes and legacy names.
- Set a storage warning threshold based on the project's actual provider allowance and the community's expected photo volume. An illustrative initial warning threshold of 100 MiB was exercised in isolated staging.
- Use the staging-only monitor `node supabase/staging.mjs --usage --max-bytes=104857600` for the staging threshold check. It returns a nonzero status on an exceeded or indeterminate threshold.
- Assign the organizer to review the warning result, pending moderation and recovery records. Enable provider-level capacity alerts where available.
- Confirm retention periods and supporting privacy notices with the owner before enabling automatic expiry or deletion.
