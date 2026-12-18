-- Revert application code first. Preserve audit and rate records in place.
begin;
set local lock_timeout='4s';
drop trigger guard_join on public.applications;
drop trigger reserve_registration on public.member_registrations;
drop function public.reserve_registration();
drop function public.guard_join();
drop function public.review_membership(uuid,uuid,text,jsonb,jsonb);
drop function public.member_write_allowed(uuid);
commit;
