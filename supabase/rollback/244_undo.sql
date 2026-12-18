-- CourtSide · undo of migration 20261217000244: affiliates' reward picks.
-- The picks table, its rules and its two functions are deleted. The app keeps
-- working: with no table its Invites page shows a reached step as "Unlocked",
-- as before (no Choose), and Admin → Invites shows no picks.
--
-- THIS DELETES EVERY PICK, sent or not. To keep a copy first, run this alone
-- and save what it shows:
--   select p.handle, r.tier, r.item, r.colour, r.size, r.picked_at, r.sent_at
--     from public.affiliate_reward_picks r join public.profiles p on p.id = r.affiliate_id
--    order by 1, 2;
--
-- Run it in the Supabase SQL editor as one piece. All-or-nothing; safe to run
-- more than once.

begin;
set local lock_timeout = '5s';

-- The table takes its rules and its trigger with it.
drop table if exists public.affiliate_reward_picks;
drop function if exists public.affiliate_reward_picks_guard();
drop function if exists public.reward_step_reached(int);

commit;
