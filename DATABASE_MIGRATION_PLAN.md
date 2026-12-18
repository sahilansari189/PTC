# Membership migration plan

1. Keep this change off the deployment branch until approved. Verify a restorable backup and independent private media copy. The prior production release had no new backup. Verify the six baseline migrations against the deployed schema, including member_registrations, content_admins and the registration resolver. SQL editor history may differ from CLI history.
2. On isolated staging, review duplicate groups and existing member links privately. Do not automatically merge, delete, or select a winning application. Verify historical consent. Identify pending members who need to open their dashboards. Check the configured inbox actor and test with synthetic users.
3. Run only supabase/migrations/202612180001_membership.sql in a maintenance window. It takes a short write lock, seeds reservations for existing links, creates two triggers, private tables and service-role RPCs. Existing profiles and applications are preserved. Do not run the historical production-upgrade.sql again.
4. Deploy matching server and UI code to staging immediately after migration. Avoid mixed versions during moderation. Check service role RPC access, inbox decisions, member quota reset, real storage, dashboard refresh, audit counts and cleanup. The old release-check.sql verifies only the baseline.
5. After owner approval repeat the tested sequence in production. Monitor conflicts, quota responses and transaction errors without recording form bodies.

## Reversal

Pause reviews and registration writes. Restore the previous application first, then run supabase/rollback-membership.sql. It removes new routines and triggers but intentionally preserves protected ownership, decision and counter records. Previous code does not enforce the reservation, so keep account reassignment paused. Reapplication refuses conflicting reservations. Rollback does not undo business decisions or replace a data restore. The isolated rollback and reapply test retained an edited profile.
