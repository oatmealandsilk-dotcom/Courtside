-- CourtSide · migration 275: your group's week (Dec 28, owner: "maybe weekly recap with group").
--
-- NOT APPLIED: needs the owner's OK, and the phone update that knows the 'group-recap' row first (an older app would
-- read it as "<your name> updated"). The Phone alerts switch (GroupHoursRows) should then say it covers this one too. Run it in the Supabase SQL editor as one piece: if the check fails, nothing
-- changes. Safe to run more than once. Undo: supabase/rollback/275_undo.sql. Needs 130, 208, 268 and 272.
--
-- In plain words: on Tuesday from 8am their own time, everyone who counted in a practice group's last week gets one row
-- in Notifications. Tuesday, because Sunday's tennis can still be logged on Monday (268 settles a week then).
--   * Everyone played the days they said: "5 weeks in a row" (or "Everyone kept their promise", the first week), and a
--     phone alert for those with the group's alerts on (practice_group_members.alerts).
--   * Someone missed: "9 times on court. A new streak starts now." No alert, and never who. Nobody played: nothing.
--   * Counts of days only, which people in a practice group already see of each other. Someone you are blocked with is
--     left out of your count.
--   * Once per person, group and week (practice_group_alerts).
begin;

do $$
begin
  if to_regclass('public.practice_group_alerts') is null
     or to_regprocedure('public.settle_practice_group(uuid)') is null
     or to_regprocedure('public.is_blocked_between(uuid, uuid)') is null
     or to_regprocedure('public.is_suspended(uuid)') is null
     or to_regprocedure('public.send_push_grouped(uuid, text, text, text, text)') is null
     or not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'user_state' and column_name = 'tz') then
    raise exception 'Migration 275 stopped before changing anything: migrations 130, 208, 268 and 272 have to run first.';
  end if;
end $$;

alter table public.practice_group_alerts drop constraint if exists practice_group_alerts_kind_check;
alter table public.practice_group_alerts add constraint practice_group_alerts_kind_check check (kind in ('last', 'passed', 'recap'));

-- Files the rows. One failure never stops the rest. Returns how many were filed.
create or replace function public.send_group_recaps(p_now timestamptz default now())
returns int language plpgsql volatile security definer set search_path = public as $$
declare
  r record;
  last_miss date;
  streak int;
  before boolean;
  times int;
  words text;
  sent int := 0;
begin
  for r in
    -- Only time zones Postgres knows (the list is read first, so a bad name can never stop the job).
    with zones as materialized (select z.name from pg_catalog.pg_timezone_names z),
    people as materialized (
      select m.user_id, m.group_id, m.alerts, m.counts_from, us.tz from public.practice_group_members m
        join public.user_state us on us.user_id = m.user_id
       where us.tz in (select name from zones)
    )
    select pe.user_id, pe.group_id, pe.alerts, f.name as group_name, (p_now at time zone pe.tz)::date - 8 as wk
      from people pe
      join public.feed_groups f on f.id = pe.group_id
     where extract(isodow from (p_now at time zone pe.tz)) = 2
       and extract(hour from (p_now at time zone pe.tz)) between 8 and 19
       -- Tuesday in UTC too: until then the week is not settled.
       and (p_now at time zone pe.tz)::date <= (p_now at time zone 'utc')::date
       and pe.counts_from <= (p_now at time zone pe.tz)::date - 8
       and not public.is_suspended(pe.user_id)
       and not exists (select 1 from public.practice_group_alerts a where a.user_id = pe.user_id and a.group_id = pe.group_id
                         and a.kind = 'recap' and a.starts = (p_now at time zone pe.tz)::date - 8)
     order by pe.group_id, pe.user_id
     limit 2000
  loop
    begin
      perform public.settle_practice_group(r.group_id);
      -- Fewer than two people counted that week: it is no week for a group.
      if not exists (select 1 from public.practice_group_weeks w where w.group_id = r.group_id and w.week = r.wk) then continue; end if;
      select max(w.week) into last_miss from public.practice_group_weeks w where w.group_id = r.group_id and not w.made and w.week <= r.wk;
      if last_miss = r.wk then
        streak := 0;
        select coalesce((select w.made from public.practice_group_weeks w where w.group_id = r.group_id and w.week < r.wk order by w.week desc limit 1), false) into before;
        select coalesce(sum(public.practice_days_done(m.user_id, r.wk)), 0)::int into times
          from public.practice_group_members m
         where m.group_id = r.group_id and m.counts_from <= r.wk and not public.is_blocked_between(r.user_id, m.user_id);
        if times = 0 then continue; end if;
        words := case when times = 1 then 'Once on court' else times || ' times on court' end
          || case when before then '. A new streak starts now.' else ' last week.' end;
      else
        select count(*)::int into streak from public.practice_group_weeks w
         where w.group_id = r.group_id and w.made and w.week <= r.wk and (last_miss is null or w.week > last_miss);
        words := case when streak = 1 then 'Everyone kept their promise' else streak || ' weeks in a row' end;
      end if;

      insert into public.practice_group_alerts (user_id, group_id, kind, starts) values (r.user_id, r.group_id, 'recap', r.wk)
        on conflict do nothing;
      if not found then continue; end if;
      -- Actor is you, so push_for_notification (201) sends nothing of its own for it.
      insert into public.notifications (user_id, actor_id, kind, target_id, target_kind, preview)
        values (r.user_id, r.user_id, 'group-recap', r.group_id::text, 'group', words);
      sent := sent + 1;
      if streak > 0 and r.alerts then
        perform public.send_push_grouped(r.user_id, r.group_name,
          case when streak = 1 then 'Everyone kept their promise last week.' else 'Everyone kept their promise. That’s ' || streak || ' weeks in a row.' end,
          '/practice-group', 'practice-recap-' || r.group_id::text);
      end if;
    exception when others then
      raise warning 'group recap for %: %', r.user_id, sqlerrm;
    end;
  end loop;
  return sent;
end $$;
revoke all on function public.send_group_recaps(timestamptz) from public, anon, authenticated;

-- At 15 past every hour. Scheduling the same name again replaces it. Where pg_cron is off this says so and carries on.
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('courtside-group-recaps', '15 * * * *', 'select public.send_group_recaps()');
  else
    raise notice 'pg_cron not turned on: no group recaps until it is';
  end if;
exception when others then
  raise notice 'pg_cron not set up (%): no group recaps until it is', sqlerrm;
end $$;

commit;
