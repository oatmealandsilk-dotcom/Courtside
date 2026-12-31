-- 311: group codes, so a friend's invite reaches the iPhone app (Dec 31, owner: "We can show the invite two friends to
-- a group page"). NOT APPLIED when written.
--
-- In plain words: the App Store tells the app nothing about the link someone came from. So a group's invite link shows a
-- short code (k7q2m), and "Who invited you?" in sign-up takes it. The code stands for one group AND the member who sent it:
--   * typed there, it shows who sent it, and Continue saves them as the inviter, exactly as their @username would;
--   * the group is kept for them, and they join it as they finish setting up (by their name, never half made).
-- It works in the apps already on phones: they ask the same two questions of the server as before (invite_code_search and
-- claim_invite_code), which now know these codes too. A brand-new download signs up on the code that came with it.
--
-- Only someone who was given a code gets in: an @username or an affiliate's code credits a person and never opens a group.
-- A code stops working when its sender leaves the group, is suspended, or is blocked either way. 20 wrong guesses a day
-- and an account's codes are not looked up until tomorrow. Joining goes by the group's own rules (join_feed_group): a group
-- that asks first gets a request. A code is letters and digits, never one that is a username or an affiliate's code already;
-- a username changed to match one later doesn't take it over.
-- Safe to run more than once. Undo: supabase/rollback/311_undo.sql.

begin;

do $$
declare
  was text;
begin
  if to_regclass('public.affiliate_codes') is null or to_regprocedure('public.join_feed_group(uuid)') is null
     or to_regprocedure('public.invite_set_up(jsonb)') is null or to_regprocedure('public.is_blocked_between(uuid,uuid)') is null
     or to_regprocedure('public.invite_handle_from(text)') is null then
    raise exception 'Migration 311 stopped before changing anything: something it needs is missing.';
  end if;
  -- The two functions replaced below are copied from the ones live now (284 and 116). If either is another version, stop.
  select md5(prosrc) into was from pg_proc where oid = to_regprocedure('public.invite_code_search(text)');
  if was is null or was not in ('3a47ad90c1b5a2fa99a7f86a26881d95', '3d02e91baabb3e5868901139901ffd61') then
    raise exception 'Migration 311 stopped before changing anything: invite_code_search is not the version it was written for.';
  end if;
  select md5(prosrc) into was from pg_proc where oid = to_regprocedure('public.claim_invite_code(text)');
  if was is null or was not in ('73b84c28c2374b8b44eb5ee613746708', '8707d5d4881ec2d9a0d8f044e81ac658') then
    raise exception 'Migration 311 stopped before changing anything: claim_invite_code is not the version it was written for.';
  end if;
end $$;

-- ------------------------------------------------------------------ 1. what is kept
-- One code for each member who sends a group's link. Read and written only by the functions below.
create table if not exists public.group_codes (
  code       text primary key check (code ~ '^[a-hjkmnp-z2-9]{5}$'),
  group_id   uuid not null references public.feed_groups (id) on delete cascade,
  sender     uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (group_id, sender)
);
create index if not exists group_codes_sender_idx on public.group_codes (sender);

-- The group someone's code was for, from "Who invited you?" until they finish setting up.
create table if not exists public.group_code_waiting (
  user_id    uuid primary key references public.profiles (id) on delete cascade,
  code       text not null references public.group_codes (code) on delete cascade,
  created_at timestamptz not null default now()
);
create index if not exists group_code_waiting_code_idx on public.group_code_waiting (code);

-- Wrong guesses, by day.
create table if not exists public.group_code_misses (
  user_id uuid not null references public.profiles (id) on delete cascade,
  day     date not null,
  n       int not null default 1,
  primary key (user_id, day)
);

alter table public.group_codes enable row level security;
alter table public.group_code_waiting enable row level security;
alter table public.group_code_misses enable row level security;
revoke all on public.group_codes, public.group_code_waiting, public.group_code_misses from public, anon, authenticated;

-- ------------------------------------------------------------------ 2. your code for a group you are in
create or replace function public.group_invite_code(g uuid)
returns text language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  letters constant text := 'abcdefghjkmnpqrstuvwxyz23456789';
  bytes bytea;
  c text;
begin
  if me is null then raise exception 'not signed in'; end if;
  if not exists (select 1 from public.feed_group_members where group_id = g and user_id = me) then raise exception 'not_member'; end if;
  select code into c from public.group_codes where group_id = g and sender = me;
  if c is not null then return c; end if;
  for i in 1..60 loop
    -- (The first five bytes of a random uuid are all random.)
    bytes := decode(replace(gen_random_uuid()::text, '-', ''), 'hex');
    c := '';
    for b in 0..4 loop c := c || substr(letters, 1 + get_byte(bytes, b) % length(letters), 1); end loop;
    -- Always a letter and a digit, so a plain word is never taken for one.
    continue when c !~ '[a-z]' or c !~ '[2-9]'
      or exists (select 1 from public.profiles where handle = c)
      or exists (select 1 from public.handle_history where handle = c)
      or exists (select 1 from public.affiliate_codes where code = c);
    insert into public.group_codes (code, group_id, sender) values (c, g, me) on conflict do nothing;
    select code into c from public.group_codes where group_id = g and sender = me;
    if c is not null then return c; end if;
  end loop;
  raise exception 'no_code';
end $$;
revoke all on function public.group_invite_code(uuid) from public, anon;
grant execute on function public.group_invite_code(uuid) to authenticated;

-- ------------------------------------------------------------------ 3. what a typed code is (server only)
-- The code's group and sender, while it still works for this person; nothing otherwise, and the miss is counted.
create or replace function public.group_code_for(p_code text, who uuid)
returns table (code text, group_id uuid, sender uuid)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare
  c text := lower(regexp_replace(coalesce(p_code, ''), '[\s@]', '', 'g'));
  today date := (now() at time zone 'utc')::date;
begin
  if who is null or c !~ '^[a-hjkmnp-z2-9]{5}$' or c !~ '[a-z]' or c !~ '[2-9]' then return; end if;
  if coalesce((select m.n from public.group_code_misses m where m.user_id = who and m.day = today), 0) >= 20 then return; end if;
  return query
    select k.code, k.group_id, k.sender
    from public.group_codes k
    join public.feed_group_members m on m.group_id = k.group_id and m.user_id = k.sender
    join public.profiles p on p.id = k.sender
    where k.code = c and k.sender <> who and p.suspended_at is null and not public.is_blocked_between(who, k.sender);
  -- (Someone's username or an affiliate's code is no guess.)
  if not found and not exists (select 1 from public.profiles p where p.handle = c) and not exists (select 1 from public.affiliate_codes a where a.code = c) then
    insert into public.group_code_misses (user_id, day) values (who, today)
      on conflict (user_id, day) do update set n = group_code_misses.n + 1;
  end if;
end $$;
revoke all on function public.group_code_for(text, uuid) from public, anon, authenticated;

-- ------------------------------------------------------------------ 4. "Who invited you?": who a code is from
-- Migration 284's, word for word, plus the part marked 311: a group code answers with its sender, and the group's name.
create or replace function public.invite_code_search(p_q text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  q text := lower(regexp_replace(coalesce(p_q, ''), '[\s@]', '', 'g'));
  mine public.profiles;
  found_one jsonb;
begin
  if me is null then return '[]'::jsonb; end if;
  select * into mine from public.profiles where id = me;
  if mine.id is null
     or (mine.referred_by is not null and not coalesce(mine.referral_from_waitlist, false))
     or mine.created_at < now() - interval '1 day' then
    return '[]'::jsonb;
  end if;
  if q !~ '^[a-z0-9_]{2,24}$' then return '[]'::jsonb; end if;
  -- (311) A group's code: first, so a username changed to match one later never takes its place.
  select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', p.id, 'handle', p.handle, 'name', p.name, 'avatar_url', p.avatar_url, 'code', k.code, 'group', g.name)))
    into found_one
    from public.group_code_for(q, me) k
    join public.profiles p on p.id = k.sender
    join public.feed_groups g on g.id = k.group_id;
  if found_one is not null then return found_one; end if;
  select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', p.id, 'handle', p.handle, 'name', p.name, 'avatar_url', p.avatar_url, 'code', c.code)))
    into found_one
    from (
      select h.id, null::text as code from public.profiles h where h.handle = q
      union all
      select a.user_id, a.code from public.affiliate_codes a
      where a.code = q and not exists (select 1 from public.profiles h where h.handle = q)
    ) c
    join public.profiles p on p.id = c.id
    where p.id <> me
      and p.suspended_at is null
      and not public.is_blocked_between(me, p.id);
  return coalesce(found_one, '[]'::jsonb);
end $$;
revoke all on function public.invite_code_search(text) from public, anon;
grant execute on function public.invite_code_search(text) to authenticated;

-- ------------------------------------------------------------------ 5. into the group
-- The group a code was kept for, joined as the person themselves, by the group's own rules. Never stops what called it.
create or replace function public.join_waiting_group()
returns void language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  kept public.group_code_waiting;
  g uuid;
begin
  if me is null then return; end if;
  select * into kept from public.group_code_waiting where user_id = me for update;
  if kept.user_id is null then return; end if;
  -- The same questions again: the sender may have left, or been blocked, since.
  select k.group_id into g from public.group_code_for(kept.code, me) k;
  if g is not null then
    begin
      perform public.join_feed_group(g);
    exception
      -- Only busy: kept, for the next time they save their profile.
      when deadlock_detected or lock_not_available or serialization_failure or query_canceled then return;
      when others then null; -- in too many groups, or asked too often: they are in CourtSide all the same
    end;
  end if;
  delete from public.group_code_waiting where user_id = me;
end $$;
revoke all on function public.join_waiting_group() from public, anon, authenticated;

create or replace function public.join_waiting_group_on_setup()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  -- (Asked here and not in the trigger's own condition: that runs as the player, who may not call invite_set_up.)
  if auth.uid() = new.id and public.invite_set_up(new.profile) and exists (select 1 from public.group_code_waiting where user_id = new.id) then
    begin
      perform public.join_waiting_group();
    exception when others then null; -- finishing setup never fails for this
    end;
  end if;
  return null;
end $$;
revoke all on function public.join_waiting_group_on_setup() from public, anon, authenticated;

drop trigger if exists join_waiting_group_on_setup on public.profiles;
create trigger join_waiting_group_on_setup after update of profile on public.profiles
  for each row when (new.profile is distinct from old.profile)
  execute function public.join_waiting_group_on_setup();

-- ------------------------------------------------------------------ 6. "Who invited you?": Continue
-- Migration 116's, word for word, plus the lines marked 311.
create or replace function public.claim_invite_code(p_code text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  wanted text := public.invite_handle_from(p_code);
  mine public.profiles;
  who uuid;
  followed uuid;
  them public.profiles;
  team record; -- (311)
begin
  if me is null then raise exception 'sign in first'; end if;
  select * into mine from public.profiles where id = me;
  if mine.id is null then return jsonb_build_object('error', 'not-found'); end if;
  if mine.referred_by is not null and not coalesce(mine.referral_from_waitlist, false) then
    select * into them from public.profiles where id = mine.referred_by;
    return jsonb_strip_nulls(jsonb_build_object('error', 'already', 'handle', them.handle));
  end if;
  if mine.created_at < now() - interval '1 day' then return jsonb_build_object('error', 'too-late'); end if;
  -- A friend's waitlist link: the friend it belongs to, once they have an account.
  if wanted ~ '^r=[0-9a-f]{8}$' then
    who := public.waitlist_code_owner(substr(wanted, 3));
    if who is null then return jsonb_build_object('error', 'not-found'); end if;
    select handle into wanted from public.profiles where id = who;
  end if;
  if wanted !~ '^[a-z0-9_]{2,24}$' then return jsonb_build_object('error', 'not-found'); end if;
  -- (311) A group's code: its sender is the inviter, and the group is kept for them.
  select * into team from public.group_code_for(wanted, me);
  if team.code is not null then select handle into wanted from public.profiles where id = team.sender; end if;
  select id into who from public.profiles where handle = wanted;
  if who is null and to_regclass('public.handle_history') is not null then
    execute 'select user_id from public.handle_history where handle = $1 order by released_at desc limit 1' into who using wanted;
  end if;
  if who = me then return jsonb_build_object('error', 'self'); end if;
  -- Someone blocked either way looks the same as no such person.
  if who is null or public.is_blocked_between(me, who) then return jsonb_build_object('error', 'not-found'); end if;
  followed := public.claim_referral(wanted);
  select * into mine from public.profiles where id = me;
  if mine.referred_by is distinct from who then return jsonb_build_object('error', 'not-found'); end if;
  select * into them from public.profiles where id = who;
  -- (311) Joined as setup finishes, or now for someone who has finished it.
  if team.code is not null then
    insert into public.group_code_waiting (user_id, code) values (me, team.code)
      on conflict (user_id) do update set code = excluded.code, created_at = now();
    if public.invite_set_up(mine.profile) then perform public.join_waiting_group(); end if;
  end if;
  return jsonb_build_object('ok', true, 'id', who, 'handle', them.handle, 'followed', followed is not null);
end $$;
revoke all on function public.claim_invite_code(text) from public, anon;
grant execute on function public.claim_invite_code(text) to authenticated;

commit;

-- Check afterwards (it should say: 3 tables, 3 locked, t):
-- select (select count(*) from pg_class where relname in ('group_codes','group_code_waiting','group_code_misses') and relnamespace = 'public'::regnamespace) as tables,
--        (select count(*) from pg_class where relname in ('group_codes','group_code_waiting','group_code_misses') and relrowsecurity) as locked,
--        exists (select 1 from pg_trigger where tgname = 'join_waiting_group_on_setup' and tgenabled = 'O') as joins_on_setup;
