# Local QA • 17 December 2026

## Hosted staging integration

The local Next.js build on port 3110 passed the staging smoke test against
ptc-staging. Temporary password sign-ins, registration, approval, image
conversion and retrieval, member edits, social links, hidden email and phone,
revocation and restoration passed through the application endpoints and
server-rendered pages. Cleanup verified removal of the two Auth users,
application, builder and uploaded image. Google OAuth, email delivery and
deployment-specific behavior were outside this run.

With loopback URLs and dummy credentials, `npm run verify`, `npm run build` and
`npm run test:e2e` passed in sequence. Verification included TypeScript,
application lint, four unit tests and local migration and access policy tests.
Node emitted a nonblocking module type warning when importing TypeScript.

The browser suite checked 21 routes with an empty catalogue for horizontal
overflow at 320, 390, 768 and 1440 CSS pixels. It also checked keyboard
navigation, search focus, selected reduced-motion styles, registration with
a photo, draft access, approval, public links and private contact visibility.
The simulated submission failure retained the record for reconciliation.

## Catalogue growth

Each cell shows mock reads / decoded response bytes for a single local request.
The fixture uses synthetic articles in memory. Response sizes can vary by run.

| Route | 100 articles | 1,000 articles | 10,000 articles |
| --- | ---: | ---: | ---: |
| /blog/local-0 | 2 / 22,749 | 2 / 22,749 | 2 / 20,996 |
| /api/search | 1 / 6,181 | 3 / 63,781 | 21 / 657,781 |
| /sitemap.xml | 1 / 7,182 | 3 / 62,082 | 21 / 620,082 |

The table records the baseline. After limiting search to 25 results,
`/api/search?q=Fixture` used one mock read and returned 1,531 decoded bytes
at all three sizes. Blank and overlong queries used zero reads. The sitemap
still included all articles. The mock enforces pagination but does not
evaluate PostgREST matching or measure database work per query.

## Sitemap caching

With 100, 1,000 and 10,000 articles, cold requests took 2, 4 and 22 mock
reads respectively. Each warm request took one builder read and returned
identical XML. A simulated builder appeared and disappeared on consecutive
requests while the catalogue stayed cached. Larger builder lists require
additional reads in batches of 500. The test uses a three-second expiry
between catalogue sizes. The default is 60 seconds per server instance.

## Incremental card rendering

With 1,000 synthetic articles, the decoded homepage response fell from
2,595,681 to 740,154 bytes and the blog from 2,567,162 to 745,197 bytes.
Chrome showed 24 blog cards initially and 48 after Show more. Searching for
Fixture 99 found the single matching article. Clearing search restored 24 cards.
At 10,000 articles each page still used 22 mock reads and roughly 6.9 MB
because filtering used the full dataset.

## Blog pagination

After server pagination, the initial blog response was 81,797 bytes with
three mock reads at both 1,000 and 10,000 articles with two tags. Chrome
loaded the second batch and found article 99 by search and by its unique
tag. PGlite verified that a draft-only tag stayed out of the public view.
The homepage still loaded the full catalogue at that stage.

## Homepage and remaining boards

The homepage now requests six previews together plus the shared social links.
With 10,000 synthetic articles the decoded response fell from 6,887,155 to
65,389 bytes and local backend requests fell from 22 to 2. The loopback
adapter ran the new SQL in PGlite. Request counts exclude internal database
scans. Tags, article length and real media can affect production costs.
Chrome exercised Explore pagination, search beyond the preview and gallery
navigation from photo 24 to 25. Local SQL checks covered event ordering,
photo deduplication, collections, bookmarks and vote ordering.

## Upgrade and recovery rehearsal

`tests/upgrade.test.mjs` runs under `npm run verify`. A disposable PGlite
database with the first three migrations and synthetic records was backed up
before applying readiness, blog tags and boards in order. Original columns
matched after each migration. The legacy event retained null times, the
verified account resolved twice to one registration, and the edited builder
bio survived revocation and restoration. Restoring the backup into another
PGlite instance reproduced the pre-upgrade records and schema marker.
This checks stored image references only. No hosted backup, actual media
files or Google authentication were involved.

These checks do not establish concurrent capacity, hosted latency, real
Google OAuth behavior, deployed Supabase policies or production readiness.
