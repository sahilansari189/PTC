begin;
create table public.write_budgets (
  scope text not null,
  subject text not null,
  window_start timestamptz not null,
  used bigint not null check (used >= 0),
  primary key (scope, subject, window_start)
);
alter table public.write_budgets enable row level security;
revoke all on public.write_budgets from public, anon, authenticated, service_role;

create function public.reserve_write_budget(category text, actor uuid, units integer)
returns boolean language plpgsql security definer set search_path='' as $$
declare
  bucket timestamptz := date_trunc('hour', now());
  ceiling bigint;
  personal bigint;
  accepted boolean;
begin
  if units is null or units < 1 then return false; end if;
  case category
    when 'form' then ceiling := 200; personal := 20;
    when 'article' then ceiling := 200; personal := 10;
    when 'media' then ceiling := 268435456; personal := 41943040;
    when 'review' then ceiling := 600; personal := 120;
    else return false;
  end case;
  if category in ('article','review') and actor is null then return false; end if;
  if actor is not null and not exists (
    select from auth.users where id=actor and email_confirmed_at is not null
  ) then return false; end if;
  if category='review' and not exists (
    select from public.content_admins where user_id=actor
  ) then return false; end if;
  if units > ceiling or (actor is not null and units > personal) then return false; end if;
  if actor is not null then
    insert into public.write_budgets as b values(category,actor::text,bucket,units)
    on conflict (scope,subject,window_start) do update set used=b.used+excluded.used
    where b.used+excluded.used<=personal returning true into accepted;
    if not coalesce(accepted,false) then return false; end if;
  end if;
  insert into public.write_budgets as b values(category,'global',bucket,units)
  on conflict (scope,subject,window_start) do update set used=b.used+excluded.used
  where b.used+excluded.used<=ceiling returning true into accepted;
  return coalesce(accepted,false);
end $$;
revoke all on function public.reserve_write_budget(text,uuid,integer) from public,anon,authenticated;
grant execute on function public.reserve_write_budget(text,uuid,integer) to service_role;

-- Keep the waiting queue bounded separately from time-based submission limits.
create function public.guard_article_queue() returns trigger
language plpgsql security definer set search_path='' as $$
declare writer uuid;
begin
  if tg_op='UPDATE' then
    if (old.payload->>'type'='article' or new.payload->>'type'='article')
       and (new.payload-'review') is distinct from (old.payload-'review') then
      raise check_violation using message='Article submission is immutable';
    end if;
    if old.payload->>'type'='article' and new.payload->>'review' is distinct from old.payload->>'review'
       and not coalesce((old.payload->>'review'='pending' and new.payload->>'review' in ('publishing','rejected'))
             or (old.payload->>'review'='publishing' and new.payload->>'review'='approved'),false) then
      raise check_violation using message='Invalid article review state';
    end if;
    return new;
  end if;
  if new.payload->>'type' is distinct from 'article' then return new; end if;
  if jsonb_typeof(new.payload->'owner') is distinct from 'string'
     or new.payload->>'review' is distinct from 'pending'
     or jsonb_typeof(new.payload->'title') is distinct from 'string'
     or jsonb_typeof(new.payload->'author') is distinct from 'string'
     or jsonb_typeof(new.payload->'body') is distinct from 'string'
     or jsonb_typeof(new.payload->'tag') is distinct from 'string'
     or jsonb_typeof(new.payload->'images') is distinct from 'array' then
    raise check_violation using message='Invalid article submission';
  end if;
  writer := (new.payload->>'owner')::uuid;
  if new.payload->>'owner' <> writer::text
     or char_length(btrim(new.payload->>'title')) not between 2 and 160
     or char_length(btrim(new.payload->>'author')) not between 1 and 80
     or char_length(btrim(new.payload->>'body')) not between 10 and 30000
     or new.payload->>'tag' not in ('Article','Recap','Ship log')
     or jsonb_array_length(new.payload->'images') > 6 then
    raise check_violation using message='Invalid article submission';
  end if;
  if not exists(select from auth.users where id=writer and email_confirmed_at is not null) then
    raise check_violation using message='Invalid article submission';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('article-queue:'||writer::text,2));
  if (select count(*) from public.applications where payload->>'type'='article'
      and payload->>'owner'=writer::text and payload->>'review' in ('pending','publishing')) >= 10 then
    raise sqlstate 'PT429' using message='Submission limit';
  end if;
  return new;
end $$;
revoke all on function public.guard_article_queue() from public,anon,authenticated;
create trigger guard_article_queue before insert or update on public.applications
for each row execute function public.guard_article_queue();

-- The hosted Storage schema is absent in the standalone local SQL fixture.
-- All application media access goes through the backend using the service role.
do $$
begin
  if to_regclass('storage.buckets') is not null and to_regclass('storage.objects') is not null then
    update storage.buckets set public=false, file_size_limit=4194304,
      allowed_mime_types=array['image/webp'] where id='ptc-media';
    create policy ptc_backend_only_media on storage.objects as restrictive
      for all to anon, authenticated
      using (bucket_id <> 'ptc-media') with check (bucket_id <> 'ptc-media');
  end if;
end $$;
commit;
