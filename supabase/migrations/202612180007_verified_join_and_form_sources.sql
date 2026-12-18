begin;
set local lock_timeout='4s';

-- Separate anonymous clients before they draw from the existing global budget.
-- The subject is a rotating server-side digest, not an IP address.
create function public.reserve_form_source(source text) returns boolean
language plpgsql security definer set search_path='' as $$
declare accepted boolean;
begin
  if source is null or source !~ '^[a-f0-9]{64}$' then return false; end if;
  insert into public.write_budgets as b
    values('form-source',source,date_trunc('hour',now()),1)
  on conflict (scope,subject,window_start) do update set used=b.used+1
    where b.used<20 returning true into accepted;
  return coalesce(accepted,false);
end $$;
revoke all on function public.reserve_form_source(text) from public,anon,authenticated;
grant execute on function public.reserve_form_source(text) to service_role;

create unique index applications_verified_join_member
  on public.applications ((payload->>'verified_member'))
  where payload->>'type'='join' and payload ? 'verified_member';

create or replace function public.guard_join() returns trigger
language plpgsql security definer set search_path='' as $$
declare member uuid; verified_email text;
begin
  if new.payload->>'type' is distinct from 'join' then return new; end if;
  if (new.payload->>'verified_member') is null
    or (new.payload->>'verified_member') !~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then
    raise check_violation using message='Verified join account required';
  end if;
  member := (new.payload->>'verified_member')::uuid;
  select lower(btrim(email)) into verified_email from auth.users
    where id=member and email_confirmed_at is not null for share;
  if verified_email is null or verified_email is distinct from lower(btrim(new.payload->>'email')) then
    raise check_violation using message='Verified join email required';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('verified-join:'||member::text,0));
  if public.publication_builder(member) is not null or exists (
    select from public.applications where payload->>'type'='join'
      and payload->>'verified_member'=member::text
  ) then raise sqlstate 'PT409' using message='Registration conflict'; end if;
  new.payload := new.payload || jsonb_build_object('email',verified_email,'verified_member',member::text);
  return new;
end $$;

-- An old unverified application must not block a verified member from applying.
-- Keep established published or previously published profiles and all old records.
create function public.link_verified_join() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if new.payload->>'type'='join' then
    insert into public.member_registrations(member_id,registration_id)
    values ((new.payload->>'verified_member')::uuid,new.id)
    on conflict(member_id) do update set registration_id=excluded.registration_id;
  end if;
  return new;
end $$;
revoke all on function public.link_verified_join() from public,anon,authenticated;
create trigger link_verified_join after insert on public.applications
for each row execute function public.link_verified_join();

-- Never infer consent or ownership from the email text of an old submission.
create or replace function public.resolve_registration(member uuid) returns uuid
language plpgsql security definer set search_path='' as $$
declare found_id uuid; owned_profile uuid;
begin
  if not exists (select from auth.users where id=member and email_confirmed_at is not null)
    then return null; end if;
  select a.id into found_id from public.member_registrations m
    join public.applications a on a.id=m.registration_id
    where m.member_id=member and a.payload->>'type'='join' and a.payload->>'verified_member'=member::text;
  if found_id is not null then return found_id; end if;
  owned_profile := public.publication_builder(member);
  if owned_profile is null then return null; end if;
  select registration_id into found_id from public.member_registrations where member_id=member;
  return found_id;
end $$;

create or replace function public.submission_quota() returns trigger
language plpgsql set search_path='' as $$
declare category text := new.payload->>'type'; identity_key text; used integer;
begin
  -- Verified joins have their own atomic ownership and uniqueness check.
  if category='join' then return new; end if;
  identity_key := case when category='article' then new.payload->>'owner' else lower(new.payload->>'email') end;
  if identity_key is null then return new; end if;
  perform pg_advisory_xact_lock(hashtextextended(category||':'||identity_key,1));
  if category='article' then
    select count(*) into used from public.applications where payload->>'owner'=identity_key
      and payload->>'type'='article' and created_at >= now()-interval '24 hours';
    if used >= 10 then raise sqlstate 'PT429' using message='Daily writing limit'; end if;
  else
    select count(*) into used from public.applications where lower(payload->>'email')=identity_key
      and payload->>'type'=category and created_at >= now()-interval '1 hour';
    if used >= 5 then raise sqlstate 'PT429' using message='Hourly submission limit'; end if;
  end if;
  return new;
end $$;

create or replace function public.review_membership(actor uuid, registration uuid, decision text,
  expected jsonb, candidate jsonb) returns jsonb language plpgsql security definer
set search_path='' as $$
declare p jsonb; h text; target uuid; saved public.community_content%rowtype;
begin
  perform 1 from public.content_admins where user_id=actor for share;
  if not found then raise insufficient_privilege; end if;
  select payload into p from public.applications where id=registration and payload->>'type'='join' for update;
  if not found or p is distinct from expected then raise exception 'Refresh registration'; end if;
  h := encode(sha256(convert_to('ptc:builder:'||registration::text,'UTF8')),'hex');
  target := (substr(h,1,12)||'5'||substr(h,14,3)||'a'||substr(h,18,15))::uuid;
  if decision in ('approve','restore') then
    if p->'public' is distinct from 'true'::jsonb or p->'consent' is distinct from 'true'::jsonb then
      raise exception 'Consent required';
    end if;
    perform 1 from public.member_registrations m join auth.users u on u.id=m.member_id
      where m.registration_id=registration and u.email_confirmed_at is not null
      and (decision='restore' or (lower(u.email)=lower(p->>'email')
        and p->>'verified_member'=u.id::text)) for share of m,u;
    if not found then raise sqlstate 'PT409' using message='Member verification required'; end if;
  end if;
  if decision='approve' then
    insert into public.community_content(id,kind,slug,name,tag,body,links,published,profile_consent)
      values(target,'builders',candidate->>'slug',btrim(p->>'name'),btrim(p->>'role'),
        btrim(p->>'interests'),candidate->'links',true,true) returning * into saved;
  elsif decision='reject' then
    if exists(select from public.community_content where id=target) then raise exception 'Profile exists'; end if;
    update public.applications set payload=p||'{"review":"rejected"}'::jsonb where id=registration;
  elsif decision in ('restore','revoke') then
    update public.community_content set published=(decision='restore')
      where id=target and kind='builders' and published=(decision='revoke')
      and (decision='revoke' or profile_consent) returning * into saved;
    if not found then raise exception 'Refresh profile'; end if;
  else raise exception 'Unknown decision';
  end if;
  insert into public.membership_decisions(actor_id,application_id,action) values(actor,registration,decision);
  return case when decision='reject' then null else to_jsonb(saved) end;
end $$;

commit;
