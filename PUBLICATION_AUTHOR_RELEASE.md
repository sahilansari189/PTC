# Builders and publication attribution release

The public Builders listing, home preview and detail view share BuilderCard. The avatar has a fixed 120px circular frame with a cropped photo or up to two initials, including when a photo fails to load. Author attribution uses the same avatar component at a smaller size.

The member editor obtains its publishing identity from the authenticated backend. New member publications require a verified, approved public builder profile. The client cannot supply a byline or author identifier. Existing legacy published bylines are retained when no established registration relationship can be proved. Where that relationship exists, the publication links to the current public builder profile. Hidden or deleted profiles do not expose private profile data through the author projection.

Members can revise or withdraw their own submissions. Revision unpublishes the existing entry until it is approved again and preserves its URL and associated images. Withdrawal removes public visibility and retains the private submission history for the existing retention process. Explicit administrative moderation remains available. Existing direct authenticated table writes are still restricted by the application's RLS policies.

## Migration order

Apply the following together with the matching application version.

1. 202612180003_publication_authors.sql
2. 202612180004_author_boards.sql
3. 202612180005_owned_publications.sql
4. 202612180006_verified_publication_review.sql

The first migration adds a nullable public-profile relationship and backfills only established verified ownership. No relationship is inferred from a display name. The second updates public board projections, the third adds owner-scoped revisions and withdrawals, and the final migration verifies a public author at publication and reapproval. Existing legacy publications without a proven relationship remain intact.

## Verification

- TypeScript, ESLint, nine Node tests and additional isolated database and policy checks passed.
- Production-mode local build and browser regression passed. Synthetic cards covered valid images, missing images, image failure, long text, optional description and social links, and 1440, 768, 390 and 320 pixel viewports.
- The database fixtures checked legacy migration, author relationship, public author projection, owner revisions and withdrawal, and existing RLS boundaries. The tests use synthetic accounts and records.
- All four migrations were applied to the isolated hosted staging project. The final migration was applied separately after the Supabase session recovered.
- The local production-mode application connected to staging and passed real synthetic registration, builder editing, publication author display, all three writing forms, linked detail and listing authors, moderation, revision/reapproval and withdrawal with the complete migration set.
- Temporary accounts, publications and image objects were removed. An independent staging storage inventory confirmed zero objects and zero bytes after the final run.

Production migration and deployment have not been performed.
