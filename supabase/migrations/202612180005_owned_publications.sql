begin;

-- Only this application RPC may request the owner revision transition.
-- The existing applications RLS remains private and clients receive no table writes.
create or replace function public.guard_article_queue() returns trigger
language plpgsql security definer set search_path='' as $$
declare writer uuid;
begin
  if tg_op='UPDATE' then
    if current_setting('ptc.article_revision',true)=old.id::text
       and old.payload->>'type'='article'
       and (new.payload-array['title','body','live','review']) is not distinct from
           (old.payload-array['title','body','live','review'])
       and new.payload->>'review' in ('pending','withdrawn') then
      return new;
    end if;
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

create function public.change_owned_article(actor uuid, submission uuid, operation text,
  title text default null, body text default null, live text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare p jsonb; updated jsonb;
begin
  if not exists(select from auth.users where id=actor and email_confirmed_at is not null) then
    raise insufficient_privilege;
  end if;
  select payload into p from public.applications
    where id=submission and payload->>'type'='article' and payload->>'owner'=actor::text for update;
  if not found then raise sqlstate 'PT404' using message='Submission unavailable'; end if;
  if p->>'review' not in ('pending','approved','rejected') then
    raise sqlstate 'PT409' using message='Refresh submission';
  end if;
  if operation='withdraw' then
    updated := p||jsonb_build_object('review','withdrawn');
  elsif operation='revise' then
    if not exists(select from public.community_content where id=public.publication_builder(actor)
      and published and profile_consent and kind='builders') then
      raise insufficient_privilege;
    end if;
    if title is null or char_length(btrim(title)) not between 2 and 160
       or body is null or char_length(btrim(body)) not between 10 and 30000
       or (live is not null and (p->>'tag'<>'Ship log' or char_length(live)>2048 or live !~ '^https://')) then
      raise check_violation using message='Invalid revision';
    end if;
    perform pg_advisory_xact_lock(hashtextextended('article-queue:'||actor::text,2));
    if p->>'review' <> 'pending' and (select count(*) from public.applications
      where payload->>'type'='article' and payload->>'owner'=actor::text
        and payload->>'review' in ('pending','publishing')) >= 10 then
      raise sqlstate 'PT429' using message='Submission limit';
    end if;
    updated := (p-'live')||jsonb_build_object('title',btrim(title),'body',btrim(body),'review','pending');
    if live is not null then updated := updated||jsonb_build_object('live',live); end if;
  else raise check_violation using message='Invalid operation';
  end if;
  perform set_config('ptc.article_revision',submission::text,true);
  update public.applications set payload=updated where id=submission;
  perform set_config('ptc.article_revision','',true);
  update public.community_content set published=false where id=submission and kind='blog';
  return jsonb_build_object('review',updated->>'review');
end $$;
revoke all on function public.change_owned_article(uuid,uuid,text,text,text,text) from public,anon,authenticated;
grant execute on function public.change_owned_article(uuid,uuid,text,text,text,text) to service_role;

commit;
