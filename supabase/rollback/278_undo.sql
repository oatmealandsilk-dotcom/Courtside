-- Undo 278: no more affiliate points. The days affiliates were up to hit, kept only for this, are lost, and
-- so is who said yes to their tracker as proof (they would be asked again) and what it proved.
-- Nothing else changes: every other number was counted from what the app already keeps.
begin;
drop trigger if exists affiliate_up_noted on public.profiles;
drop trigger if exists affiliate_up_noted on public.user_state;
drop trigger if exists affiliate_up_noted_first on public.user_state;
drop trigger if exists affiliate_up_noted on public.last_seen;
drop trigger if exists affiliate_up_noted_first on public.last_seen;
drop trigger if exists affiliate_tracked_noted on public.detected_activities;
drop trigger if exists affiliate_own_word on public.practice_sessions;
drop function if exists public.affiliate_own_word();
drop function if exists public.admin_affiliate_points(date);
drop function if exists public.affiliate_tracked_noted();
drop function if exists public.hit_play_window(timestamptz, jsonb);
drop function if exists public.affiliate_point_values();
drop function if exists public.my_tracker_proof();
drop function if exists public.set_tracker_proof(boolean);
drop function if exists public.affiliate_up_noted();
drop function if exists public.note_affiliate_up(uuid);
drop table if exists public.affiliate_up_days;
drop table if exists public.affiliate_tracked_days;
drop table if exists public.affiliate_tracked_hits;
drop table if exists public.affiliate_tracker_ok;
commit;
notify pgrst, 'reload schema';
