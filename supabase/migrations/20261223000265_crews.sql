-- Crews (Dec 23 experiment, owner: "start a group with them … keep group streaks by posting and playing";
-- app: src/features/crew). NOT RUN YET: needs the owner's OK before it goes on the live database.
--
-- A crew is a feed group (migration 67) with a promise on top: each member's number of sessions for the week.
-- The app keeps the crew and your number on the phone until this runs; after it, both are kept here and
-- everyone in the crew can see everyone's count for the week. Only the count, never the sessions
-- themselves (practice_sessions stay private to their owner).
--
-- Additive only: a new column with a default, a new table and two functions. Safe for older app versions.

alter table public.feed_groups add column if not exists is_crew boolean not null default false;

create table if not exists public.crew_goals (
  group_id uuid not null references public.feed_groups (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  goal int not null check (goal between 1 and 6),
  updated_at timestamptz not null default now(),
  primary key (group_id, user_id)
);

alter table public.crew_goals enable row level security;

-- Read: anyone in the same group. Writes go through set_crew_goal only.
drop policy if exists crew_goals_read on public.crew_goals;
create policy crew_goals_read on public.crew_goals for select to authenticated
  using (exists (select 1 from public.feed_group_members m where m.group_id = crew_goals.group_id and m.user_id = auth.uid()));

-- Your number for a crew you are in (1 to 6). The group becomes a crew the first time anyone sets one.
create or replace function public.set_crew_goal(g uuid, n int)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  if n is null or n < 1 or n > 6 then raise exception 'bad_goal'; end if;
  if not exists (select 1 from feed_group_members where group_id = g and user_id = auth.uid()) then
    raise exception 'not_member';
  end if;
  insert into crew_goals (group_id, user_id, goal) values (g, auth.uid(), n)
    on conflict (group_id, user_id) do update set goal = excluded.goal, updated_at = now();
  update feed_groups set is_crew = true where id = g and not is_crew;
end;
$$;

-- Everyone's week in a crew you are in: sessions logged Monday to Sunday of the week starting `monday`, and
-- their number (3 for anyone who hasn't set one). Counts only. Blocked pairs are left out, as everywhere else.
create or replace function public.crew_week(g uuid, monday date)
returns table (user_id uuid, done int, goal int)
language sql
stable
security definer
set search_path = public
as $$
  select m.user_id,
         (select count(*)::int from practice_sessions s
            where s.user_id = m.user_id and s.day >= monday and s.day < monday + 7) as done,
         coalesce(cg.goal, 3) as goal
    from feed_group_members m
    left join crew_goals cg on cg.group_id = m.group_id and cg.user_id = m.user_id
   where m.group_id = g
     and exists (select 1 from feed_group_members me where me.group_id = g and me.user_id = auth.uid())
     and not exists (
       select 1 from blocks b
        where (b.blocker_id = auth.uid() and b.blocked_id = m.user_id)
           or (b.blocker_id = m.user_id and b.blocked_id = auth.uid())
     );
$$;

revoke all on function public.set_crew_goal(uuid, int) from public;
revoke all on function public.crew_week(uuid, date) from public;
grant execute on function public.set_crew_goal(uuid, int) to authenticated;
grant execute on function public.crew_week(uuid, date) to authenticated;
