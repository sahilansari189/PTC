-- Read-only release compatibility and capacity summary.
-- No individual object names, account identifiers or application bodies are returned.
select
  count(*) as media_objects,
  coalesce(sum(case when metadata->>'size' ~ '^[0-9]+$'
    then (metadata->>'size')::numeric else 0 end),0) as media_bytes,
  count(*) filter (where coalesce(metadata->>'size','') !~ '^[0-9]+$') as unknown_sizes,
  count(*) filter (where name !~ '^(events|organisers|builders|projects|gallery|blog)/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.webp$') as legacy_names
from storage.objects where bucket_id='ptc-media';

select
  count(*) filter (where payload->>'type'='join') as registrations,
  count(*) filter (where payload->>'type'='article'
    and payload->>'review' in ('pending','publishing')) as awaiting_review,
  count(*) filter (where payload->>'type'='article'
    and payload->>'review'='publishing') as publications_in_progress
from public.applications;
