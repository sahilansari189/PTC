begin;
create function public.board_page(section text, search_text text default '', category text default '',
  skip_rows integer default 0, preview boolean default false, device_paths text[] default '{}')
returns jsonb language sql stable security invoker set search_path = public, pg_temp as $$
with source as not materialized (
  select c.*, '/'||kind||'/'||slug as path,
    coalesce(ends_at,(date+1)::timestamp at time zone 'Asia/Kolkata') as finish,
    coalesce(starts_at,date::timestamp at time zone 'Asia/Kolkata') as beginning
  from public.community_content c
  where published and (kind <> 'builders' or profile_consent) and
    case section
      when 'explore' then kind in ('blog','projects','opportunities')
      when 'recaps' then kind='blog' and trim(tag) ~* '^(event[ -])?recaps?$'
      when 'ship-log' then kind='blog' and trim(tag) ~* '^ship[ -]?logs?$'
      when 'challenges' then kind='opportunities' and trim(tag) ~* '^challenges?$'
      when 'gallery' then kind in ('events','gallery')
      else kind=section and section in ('events','projects','builders','opportunities')
    end
), photos as (
  select distinct on (v.url) s.id, v.url, v.position
  from source s cross join lateral jsonb_each_text(s.links) with ordinality v(label,url,position)
  where section='gallery' and (
    (s.kind='gallery' and v.label='Image' and v.url <> '') or
    (s.kind='events' and v.url ~ '^/api/media[?]key=events/[0-9a-f-]{36}[.]webp$'
      and v.label='photo_'||replace(split_part(split_part(v.url,'events/',2),'.',1),'-','')))
  order by v.url,s.created_at desc,s.id
), cards as not materialized (
  select s.id,s.created_at,s.name,s.author,s.date,s.starts_at,s.ends_at,s.online,s.featured,s.open,s.venue,
    s.beginning,s.finish,p.position,
    case when section='gallery' then 'gallery' else s.kind end as kind,
    case when section='gallery' and s.kind='events' then 'Events' else s.tag end as tag,
    case when section='gallery' and s.kind='events' then '' else s.body end as body,
    case when section='gallery' then jsonb_build_object('Image',p.url) else s.links end as links,
    case when section='gallery' and s.kind='events' then s.path||'#'||split_part(p.url,'events/',2) else s.path end as path,
    case when s.kind='builders' then ' @'||s.slug else '' end as handle
  from source s left join photos p on p.id=s.id
  where section <> 'gallery' or p.url is not null
), batch as (
  select kind,path,name,tag,body,date,starts_at,ends_at,author,venue,online,featured,open,links
  from cards where
    (search_text='' or strpos(lower(name||body||tag||author||handle),lower(search_text))>0)
    and case
      when category='' then true
      when section='explore' and category in ('Latest','Trending (this device)') then true
      when section='explore' and category='Bookmarks' then path=any(device_paths)
      when section='explore' and category in ('Blog','Projects','Opportunities') then kind=lower(category)
      when section='events' and category='Online' then online
      when section='events' and category='Upcoming' then finish>now()
      when section='events' and category='Past Events' then finish<=now()
      else tag=category end
  order by
    case when section='events' and finish>now() then beginning end asc nulls last,
    case when section='events' then finish end desc,
    case when section='explore' and category in ('','Latest') then date end desc nulls last,
    case when section='explore' and category='Trending (this device)' then path=any(device_paths) end desc,
    created_at desc,id,position
  limit case when preview then case section when 'events' then 4 when 'gallery' then 5 else 7 end else 25 end
  offset greatest(skip_rows,0)
)
select jsonb_build_object('items',coalesce((select jsonb_agg(batch) from batch),'[]'::jsonb),
  'tags',case when skip_rows=0 and category='' and search_text='' then
  coalesce((select jsonb_agg(t.tag order by t.latest desc,t.tag) from
    (select tag,max(created_at) latest from cards group by tag) t),'[]'::jsonb) else '[]'::jsonb end)
$$;

create function public.home_boards() returns jsonb language sql stable security invoker
set search_path = public, pg_temp as $$
  select jsonb_object_agg(k,public.board_page(k,preview=>true))
  from unnest(array['events','explore','builders','projects','gallery','opportunities']) k
$$;
revoke execute on function public.board_page,public.home_boards from public;
grant execute on function public.board_page,public.home_boards to anon,authenticated;
commit;
