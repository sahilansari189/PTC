begin;
alter table public.community_content drop constraint community_content_kind_check,
add constraint community_content_kind_check check (kind in ('builders','events','projects','blog','gallery','opportunities','organisers','socials'));
commit;
