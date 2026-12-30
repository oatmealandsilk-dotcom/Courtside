-- CourtSide · migration 280: a hit everyone can see and only one group can join (Dec 28, owner: "I also don't wanna open up
-- to other people but I want other people to see it ... only people in this group can join").
--
-- NOT APPLIED: needs the owner's OK. Run it in the Supabase SQL editor as one piece. All-or-nothing, and safe to run more
-- than once. Undo: supabase/rollback/280_undo.sql. Needs 67 to 73 and 149 (groups), 76, 95, 124, 187, 191 and 267.
--
-- In plain words: whoever schedules a hit can pick one of the groups they are in. The hit is then out for everyone to see,
-- with who is going, but "I'm in" works only for people in that group. Someone else is shown the group, to join it first.
-- A group kept out of Find groups is never named to people outside it: they read only that the hit is for a group.
--
-- What changes, by name:
--   hit_groups (new): which group a hit is for. Nobody can read or write it from the app.
--   hit_requests: + group_only (the server's alone), + join_group_id (how the app says which group as it posts; it is moved
--     to hit_groups at once and never kept on the hit, since a group's id is also its invite link).
--   guard_hit_group: new. The group has to be one the poster is in, the poster a known adult, the hit one for everyone.
--     A repeating hit's next one (277) is for the same group as the one before it.
--   my_hit_groups(hits): new, what the app asks to say which group, and whether you are in it.
--   guard_hit_join: refuses someone not in the group.
--   invite_to_hit: also works on a group's hit, and leaves out anyone not in the group.
--   peek_hits: leaves these out (a visitor with no account could not join one).
--   tell_hit_matches_open, tell_map_about_hit, send_catch_up_alerts: no "hit near you" alert for a hit most of them could not join.
--   share_preview: a shared link says it is for a group, so its page offers no spot in it.
-- The last seven are changed where they stand, and this stops before changing anything if one no longer reads as expected.

begin;

do $$
begin
  if to_regclass('public.feed_groups') is null or to_regclass('public.feed_group_members') is null or to_regclass('public.feed_group_requests') is null
     or to_regprocedure('public.guard_hit_join()') is null or to_regprocedure('public.invite_to_hit(uuid, uuid[])') is null
     or to_regprocedure('public.peek_hits(double precision, double precision, integer)') is null
     or to_regprocedure('public.tell_hit_matches_open()') is null or to_regprocedure('public.tell_map_about_hit()') is null
     or to_regprocedure('public.send_catch_up_alerts(timestamptz, boolean)') is null or to_regprocedure('public.share_preview(text, text)') is null
     or to_regprocedure('public.known_adult(uuid)') is null or to_regprocedure('public.is_blocked_between(uuid, uuid)') is null
     or to_regnamespace('private') is null
     or (select count(*) from information_schema.columns where table_schema = 'public' and
           ((table_name = 'hit_requests' and column_name in ('audience', 'saved_until', 'joined_count'))
            or (table_name = 'feed_groups' and column_name in ('discoverable', 'look_color', 'look_emoji', 'photo_url')))) <> 7 then
    raise exception 'Migration 280 stopped before changing anything: something it needs is missing.';
  end if;
end $$;

-- ------------------------------------------------------------- 1. which group a hit is for
alter table public.hit_requests add column if not exists group_only boolean not null default false;
alter table public.hit_requests add column if not exists join_group_id uuid;

-- The hit's own key is checked at the end, as this row is written just before the hit's.
create table if not exists public.hit_groups (
  hit_id   uuid primary key references public.hit_requests (id) on delete cascade deferrable initially deferred,
  group_id uuid not null references public.feed_groups (id) on delete cascade
);
create index if not exists hit_groups_group_idx on public.hit_groups (group_id);
alter table public.hit_groups enable row level security;
revoke all on public.hit_groups from public, anon, authenticated;

-- Whether someone is in the group a hit is for. A group that is gone has nobody in it, so its hits stay closed.
create or replace function private.in_hit_group(who uuid, hit uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.hit_groups g join public.feed_group_members m on m.group_id = g.group_id
     where g.hit_id = hit and m.user_id = who)
$$;
revoke all on function private.in_hit_group(uuid, uuid) from public, anon, authenticated;

create or replace function public.guard_hit_group() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  want uuid;
  series uuid;
  earlier record;
begin
  if tg_op = 'UPDATE' then
    -- Settled as it is posted: never opened up, or closed, afterwards.
    new.group_only := old.group_only;
    new.join_group_id := null;
    return new;
  end if;
  want := new.join_group_id;
  new.join_group_id := null;
  new.group_only := false;
  -- The next one of a repeating hit: for the same group as the last. (A database without 277 has no repeat_id.)
  if want is null then
    series := nullif(to_jsonb(new)->>'repeat_id', '')::uuid;
    if series is not null then
      execute 'select h.group_only as closed, g.group_id as id from public.hit_requests h left join public.hit_groups g on g.hit_id = h.id
                where h.repeat_id = $1 order by h.starts_at desc limit 1' into earlier using series;
      -- Nothing left to learn the group from: nothing goes up either.
      if earlier.closed is null then raise exception 'not_in_group'; end if;
      if earlier.closed then
        -- The group is gone: nothing goes up, rather than a hit open to everyone.
        if earlier.id is null then raise exception 'not_in_group'; end if;
        want := earlier.id;
      end if;
    end if;
  end if;
  if want is null then return new; end if;
  if new.audience is distinct from 'everyone' then raise exception 'group_hit_is_for_everyone'; end if;
  -- One answer for a group you are not in and one that does not exist.
  if not public.known_adult(new.author_id)
     or not exists (select 1 from public.feed_group_members m where m.group_id = want and m.user_id = new.author_id) then
    raise exception 'not_in_group';
  end if;
  -- A hit already there keeps the group it has.
  if exists (select 1 from public.hit_requests h where h.id = new.id) then raise exception 'not_in_group'; end if;
  insert into public.hit_groups (hit_id, group_id) values (new.id, want);
  new.group_only := true;
  return new;
end $$;
revoke all on function public.guard_hit_group() from public, anon, authenticated;
-- After guard_hit_audience by name, so the audience is settled by then.
drop trigger if exists guard_hit_group on public.hit_requests;
create trigger guard_hit_group before insert or update on public.hit_requests
  for each row execute function public.guard_hit_group();

-- ------------------------------------------------------------- 2. what the app asks
-- About one hit, for the person asking. A group is named to the people in it, the hit's poster, and, for a group shown in
-- Find groups, whoever Find groups would show it to (nobody blocked with one of its admins).
create or replace function private.hit_group_for_you(hit uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select case
    when g.id is null then jsonb_build_object('hit', hit, 'member', false)
    when x.mine or h.author_id = auth.uid() or (g.discoverable and not exists (
           select 1 from public.feed_group_members a where a.group_id = g.id and a.role = 'admin' and public.is_blocked_between(auth.uid(), a.user_id)))
      then jsonb_build_object('hit', hit, 'member', x.mine, 'id', g.id, 'name', g.name, 'color', g.look_color, 'emoji', g.look_emoji, 'photo', g.photo_url,
             'requested', exists (select 1 from public.feed_group_requests r where r.group_id = g.id and r.user_id = auth.uid()))
    else jsonb_build_object('hit', hit, 'member', false) end
  from public.hit_requests h
  left join public.hit_groups hg on hg.hit_id = h.id
  left join public.feed_groups g on g.id = hg.group_id
  cross join lateral (select exists (select 1 from public.feed_group_members m where m.group_id = g.id and m.user_id = auth.uid()) as mine) x
  where h.id = hit and h.group_only and auth.uid() is not null
$$;
revoke all on function private.hit_group_for_you(uuid) from public, anon;
grant execute on function private.hit_group_for_you(uuid) to authenticated;

-- Runs as the person asking, so only hits they may see are answered for.
create or replace function public.my_hit_groups(hits uuid[]) returns jsonb
language sql stable security invoker set search_path = public as $$
  select coalesce(jsonb_agg(private.hit_group_for_you(h.id)), '[]'::jsonb)
    from public.hit_requests h
   where h.id = any (hits[1:500]) and h.group_only
$$;
revoke all on function public.my_hit_groups(uuid[]) from public, anon;
grant execute on function public.my_hit_groups(uuid[]) to authenticated;

-- ------------------------------------------------------------- 3. the ones changed where they stand
do $$
declare
  edits constant text[][] := array[
    -- The words an app from before this shows as they are ("That hit ... .").
    ['public.guard_hit_join()', 'select * into h from public.hit_requests where id = new.hit_id;',
       'select * into h from public.hit_requests where id = new.hit_id;
  if h.group_only and not private.in_hit_group(new.user_id, h.id) then raise exception ''That hit is only open to its group.''; end if;'],
    ['public.invite_to_hit(uuid, uuid[])', 'if h.audience = ''everyone'' and (h.saved_until is null or h.saved_until <= now()) then return added; end if;',
       'if h.audience = ''everyone'' and not h.group_only and (h.saved_until is null or h.saved_until <= now()) then return added; end if;'],
    ['public.invite_to_hit(uuid, uuid[])', 'continue when who = me;',
       'continue when who = me;
    continue when h.group_only and not private.in_hit_group(who, hit);'],
    ['public.peek_hits(double precision, double precision, integer)', 'where not h.cancelled',
       'where not h.cancelled and not h.group_only'],
    ['public.tell_hit_matches_open()', 'if new.cancelled or new.starts_at < now() then return new; end if;',
       'if new.cancelled or new.group_only or new.starts_at < now() then return new; end if;'],
    ['public.tell_hit_matches_open()', 'and public.hit_is_open(h.id)',
       'and public.hit_is_open(h.id) and not h.group_only'],
    ['public.tell_map_about_hit()', 'if new.cancelled or new.starts_at < now() then return new; end if;',
       'if new.cancelled or new.group_only or new.starts_at < now() then return new; end if;'],
    ['public.send_catch_up_alerts(timestamptz, boolean)', 'and coalesce(h.audience, ''everyone'') = ''everyone''',
       'and coalesce(h.audience, ''everyone'') = ''everyone'' and not h.group_only'],
    ['public.share_preview(text, text)', '''id'', h.id, ''startsAt'', h.starts_at,',
       '''id'', h.id, ''groupOnly'', case when h.group_only then true end, ''startsAt'', h.starts_at,']
  ];
  i int;
  def text;
begin
  for i in 1 .. array_length(edits, 1) loop
    def := pg_get_functiondef(edits[i][1]::regprocedure);
    continue when position(edits[i][3] in def) > 0;
    if (length(def) - length(replace(def, edits[i][2], ''))) / length(edits[i][2]) <> 1 then
      raise exception 'Migration 280 stopped before changing anything: % changed since it was written.', edits[i][1];
    end if;
    execute replace(def, edits[i][2], edits[i][3]);
  end loop;
end $$;

-- ------------------------------------------------------------- 4. last check
do $$
begin
  if not (select relrowsecurity from pg_class where oid = 'public.hit_groups'::regclass)
     or has_table_privilege('anon', 'public.hit_groups', 'select') or has_table_privilege('authenticated', 'public.hit_groups', 'select')
     or has_table_privilege('authenticated', 'public.hit_groups', 'insert')
     or has_function_privilege('anon', 'public.my_hit_groups(uuid[])', 'execute')
     or has_function_privilege('authenticated', 'private.in_hit_group(uuid, uuid)', 'execute')
     or position('group_only' in pg_get_functiondef('public.guard_hit_join()'::regprocedure)) = 0 then
    raise exception 'Migration 280 stopped: the result was not as planned; nothing was changed.';
  end if;
end $$;

commit;

notify pgrst, 'reload schema';
