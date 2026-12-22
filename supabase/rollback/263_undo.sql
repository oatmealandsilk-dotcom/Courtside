-- Undo 263: referral claims go. Anyone a claim already saved as invited keeps their inviter (that is on profiles).
drop function if exists public.admin_referral_claims();
drop function if exists public.referral_claims_for_me();
drop function if exists public.answer_referral_claim(uuid, boolean);
drop function if exists public.claim_referral_of(uuid);
drop function if exists public.referral_candidates();
drop table if exists public.referral_flags;
drop table if exists public.referral_claims;
delete from public.server_settings where key = 'referral-flag-declines';
-- The phone-alert trigger as migration 208 left it.
drop trigger if exists push_for_notification on public.notifications;
create trigger push_for_notification after insert on public.notifications
  for each row when (new.kind not in ('map-friend-hit', 'map-new-hit', 'map-new-player', 'court-activity', 'hit-invite', 'group-invite', 'friend-court'))
  execute function public.push_for_notification();
