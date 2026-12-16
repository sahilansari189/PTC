# Prayagraj Tech Community

Use Node 22+ and npm. Run `npm ci` then `npm run dev` and open http://localhost:3000.
Run `npm run check`, `npm run lint`, `npm run build` and `npm start` for production.
For Chrome smoke tests start an offline build with `npm start -- -p 3110` then run `node verify.cjs`. This writes desktop and mobile screenshots.

## Deployment

Vercel deploys pushes to the main branch of sahilansari189/PTC to https://prayagraj-tech-community.vercel.app. Check the commit and build status in the prayagraj-tech-community project before verifying production. For a new environment, set SITE_URL to the canonical HTTPS origin without a trailing slash and rebuild. Keep the server runtime for API routes. No keys are needed to browse.


## Connect Supabase

1. Open your Supabase project SQL Editor and run supabase/migrations/202612150001_ptc.sql once. It creates an empty community_content table and a private applications table. If applications already exists, confirm its columns match the migration first.
2. Copy .env.example to .env.local. Set SUPABASE_URL to the project URL, SUPABASE_PUBLISHABLE_KEY to its publishable API key and SUPABASE_SECRET_KEY to the server-only secret key. SUPABASE_KEY remains a legacy fallback for writes. Never expose the secret in client code, chat or version control.
3. Restart development or configure the same variables in Vercel and rebuild. Verify a submission in staging before inviting members. Without credentials the directories use the empty local content object in app/data.ts and submissions stay offline.
4. Run node supabase/test.mjs to test the migration and access policies in a disposable embedded PostgreSQL instance.

## Publish content

Use the Supabase Table Editor for community_content. Choose events, builders, projects, blog, gallery or opportunities for kind. Fill in name, tag, body and a unique lowercase hyphenated slug within that kind. Set date for events (currently 17:00–19:00 IST). Optional fields include author, venue, online, featured, open and links. Use a JSON object mapping link labels such as Register, GitHub or Apply to full HTTPS URLs.

Set published to true when ready. Builders also require profile_consent after explicit permission. All columns on published records are public. Keep personal contact information in applications, which is separate from public content. Refresh the page to pick up edits. Social links and statistics remain in app/data.ts.

Review applications privately. Add rate limiting and establish a retention policy before collecting real submissions. Shared interactions are not configured. Votes and bookmarks are browser-local.


## Content studio

Run supabase/migrations/202612150002_admin.sql once after the base migration. In Supabase Authentication → Users, create or select your own confirmed email/password account. Copy its user UUID. In SQL Editor replace the placeholder below with that UUID and run the statement.

    insert into public.content_admins (user_id) values ('YOUR-USER-UUID');

To revoke editing rights, delete that membership using Table Editor. An Auth account alone cannot manage content. Applications remain private even to content editors. Use HTTPS in production and keep the secret key server-only.

Open /admin and sign in. Sessions are held in memory. Refreshing requires signing in again. Use Sign out before leaving a shared device. Choose a section, create an entry and save as a draft or check Publish. Editing and unchecking Publish returns a record to draft. Deletion is permanent. Use the Image link label with a public HTTPS image URL for covers and gallery pictures. Register is the event registration link label. Refresh the public page after editing.

Run node supabase/test.mjs for isolated database permissions tests. Run node supabase/admin-browser.mjs with the preview on port 3110 for a Chrome test using intercepted Supabase responses.


## Supabase Storage

The private ptc-media bucket accepts WebP up to 4194304 bytes. For another project create the same private bucket with no client write policies. Configure SUPABASE_SECRET_KEY on the server. The media route verifies the signed-in user and content_admins membership before uploads or cleanup.

In Events, Builders, Gallery or Projects choose a JPEG, PNG or still WebP (4 MB maximum, 36 megapixels maximum). Check the preview and save. The server rotates, strips metadata and converts to WebP, fitting within 2048 pixels or 800 for profile pictures. Published media is served through /api/media. Keep private drafts unpublished. External Image links still work and are subject to the external host’s access rules.

To replace an upload, select a new file and save. To detach it, choose Remove image and save. Old files are removed after successful changes if no other entry references them. If cleanup fails, the editor reports the affected file. Changes made directly in the Supabase table bypass dashboard cleanup.
The private Submissions inbox requires INBOX_ADMIN_ID in .env.local and the deployment environment. Use the designated Supabase Auth user UUID. This account must also remain in content_admins. Other editors have no access. Registrations never automatically create public profiles.
Under Submissions → Join Community, expand an opted-in registration and review the public preview before approving. Approving publishes name, role, interests, submitted photo and supported GitHub and LinkedIn profile links. Email is included only with explicit sharing consent. WhatsApp stays private. Existing profiles are not automatically changed. Reject keeps the submission private and allows later reconsideration. Manage published profiles under Builders. Unpublish there to hide an approved profile. No new database migration is needed.


## Member authentication

The public header offers email/password sign-in, sign-up, recovery and sign-out using the publishable Supabase key. Existing Join Community registrations do not create passwords. Members can create an account using their registration email. Logging in grants no role and never publishes or modifies a profile. The admin dashboard uses a separate in-memory session.

In Supabase Authentication URL Configuration set the production Site URL and allow the exact return URLs for your deployment and local development (http://127.0.0.1:3110/ and http://localhost:3000/). Keep email confirmation enabled. Configure SMTP for public email delivery. Verify confirmation and recovery links using your own mailbox before launch.

## Member dashboard

Open /dashboard or choose Account → My dashboard. Each read and save verifies the Supabase Auth user on the server and matches the current confirmed email to Join Community registrations, ignoring case. The existing approval identifier links the registration to its builder record. No extra migration or permanent email-to-user mapping is required. Changing the login email breaks the match until an organizer reconciles the registration. Multiple matching builder records require organizer review.

Only approved, published profiles can be edited. Saves update the public profile directly and preserve the original private submission. Members can change their display name, role, bio, avatar, collaboration status, GitHub, LinkedIn and public email visibility. WhatsApp is never returned by the member endpoint. Sign in through the public header even if you have previously signed in to the separate admin studio.

## Google sign-in

In Google Auth Platform create a Web application OAuth client. Set authorized JavaScript origins to http://127.0.0.1:3110 and your production origin. Add the exact callback shown in Supabase Authentication → Providers → Google to authorized redirect URIs. Configure the Google consent screen and test users if in testing mode. Use only basic identity permissions.

Enter the client ID and secret directly in the Supabase Google provider panel and enable it. Keep the secret out of the website and repository. Allow http://127.0.0.1:3110/dashboard and your production /dashboard under Supabase redirect URLs. Keep the root redirects for email confirmation and recovery. Choose the Google account matching your application email. Existing admin sign-in is independent. The member login checks provider availability at click time so activation does not require a rebuild.
