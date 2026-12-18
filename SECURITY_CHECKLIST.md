# Release checklist

- [x] Local application build, lint, types, isolated SQL and browser regression checks
- [x] Test synthetic duplicate handling, verified membership, moderation, audit count and migration reversal
- [ ] Supabase operator confirms backup, private storage, verified identity providers, grants, RLS, RPC availability and duplicate handling on staging
- [ ] Confirm inbox administrator UUID and protected server credentials separately in each Vercel environment
- [ ] Verify the production Google callback and allowlisted site redirects, cancellation, expiry and sign-out with the account owner
- [ ] Verify effective response headers, allowed image formats and normal navigation on Preview
- [ ] Review Vercel firewall, traffic limits, alert delivery, runtime errors and deployment region
- [ ] Confirm both GitHub Actions histories, branch rules and release approval
- [ ] Assign a privacy owner and retention periods for identifiers, registration data, logs and backups
- [ ] Obtain explicit authorization before any deployment or hosted migration
