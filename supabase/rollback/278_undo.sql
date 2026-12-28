-- Undo 278: no more affiliate points. The days affiliates were up to hit, kept only for this, are lost.
-- Nothing else changes: every other number was counted from what the app already keeps.
begin;
drop trigger if exists affiliate_up_noted on public.profiles;
drop trigger if exists affiliate_up_noted on public.user_state;
drop trigger if exists affiliate_up_noted_first on public.user_state;
drop trigger if exists affiliate_up_noted on public.last_seen;
drop trigger if exists affiliate_up_noted_first on public.last_seen;
drop function if exists public.admin_affiliate_points(date);
drop function if exists public.affiliate_point_values();
drop function if exists public.affiliate_up_noted();
drop function if exists public.note_affiliate_up(uuid);
drop table if exists public.affiliate_up_days;
commit;
notify pgrst, 'reload schema';
