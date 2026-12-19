# PTC SEO and Terms staging checks

No credentials or deploy settings are included. Review the draft Terms and Conditions
as the site owner before making the change public. The changes add no consent
checkbox and do not change any database policy.

Run `npm ci` and `npm run verify` in the patched checkout. For a local production-mode
build, set `PTC_SCRIPT_CSP_ENFORCE=yes`, then run `npm run build` and `npm start`.
Run `node tests/seo-smoke.mjs http://localhost:3000` in another terminal, with
`SEO_CANONICAL_ORIGIN` set to the canonical origin configured for that build.
The default production canonical origin is `https://prayagraj-tech-community.vercel.app`.

Deploy only as **Preview** in the separate **ptc-staging** Vercel project, using
staging Supabase settings and keeping Preview deployment protection enabled.
Never target the live project or use `--prod`. Verify that the Preview robots.txt
disallows crawling, that Preview documents return `X-Robots-Tag: noindex, nofollow`,
and that Preview sitemap.xml has no URLs. For an accessible Preview, run
`node tests/seo-smoke.mjs <preview-origin> --preview`. For a protected Preview
use the existing signed-in browser for those checks; do not create a bypass secret
just to run the test.
