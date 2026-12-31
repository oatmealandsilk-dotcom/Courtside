-- CourtSide · migration 291: two small fixes to the admin pages, and the words of one alert (Dec 29).
--
-- NOT APPLIED: needs the owner's OK. Run it in the Supabase SQL editor as one piece. All-or-nothing, and safe to run more
-- than once. Undo: supabase/rollback/291_undo.sql. Needs the steps up to 246. It does not matter which of 285 to 290 are in.
-- If 108 or 246, which made the functions named below, is ever run again after this, run this again too.
--
-- In plain words:
--   1. Admin, Removed: the page lists the newest 300 things taken down. One whose author asked for a review is now always
--      on it, however long ago it came down. Before, an ask about an older one had no card anywhere.
--   2. Admin, Reports: Dismiss answers a report only while it is open. When another admin has removed the post or suspended
--      the person meanwhile, their decision stays on the report, and the one who was second hears "already answered".
--   3. The alert a few hours after a session without a photo says "Nice workout." after a run or a gym session. After
--      tennis it still says "Nice hit."
--
-- What changes, by name: admin_removed, moderate_report and send_add_photo_nudges, each by the few words below. Who may call
-- them stays as it is. No saved row is touched.

begin;
set local lock_timeout = '5s';

do $$
begin
  if to_regprocedure('public.admin_removed()') is null or to_regprocedure('public.moderate_report(uuid, text)') is null
     or to_regclass('public.review_requests') is null
     or to_regprocedure('public.send_add_photo_nudges(timestamptz, boolean)') is null then
    raise exception 'Migration 291 stopped before changing anything: something it needs is missing. Run the steps up to 246 first.';
  end if;
end $$;

-- Each row: the function, the words in it now, the words it has after. 291_undo.sql has the same list, the other way round.
do $$
declare
  edits constant text[][] := array[
    ['public.admin_removed()', $a$      ) m on true
      order by r.removed_at desc$a$, $a$      ) m on true
      -- (291) Asked to be looked at again: always on the list, however old. At most one ask is open per thing.
      left join public.review_requests q on q.target_kind = r.kind and q.target_id = r.id and q.status = 'open'
      order by (q.id is not null) desc, r.removed_at desc$a$],
    ['public.moderate_report(uuid, text)', $a$    reviewed_at = now(), reviewed_by = auth.uid()
  where id = report;$a$, $a$    reviewed_at = now(), reviewed_by = auth.uid()
  where id = report
    -- (291) Dismissing answers an open one only: what another admin did about it stands.
    and (decision <> 'dismiss' or status in ('open', 'dismissed'));
  if not found then raise exception 'already answered'; end if;$a$],
    ['public.send_add_photo_nudges(timestamptz, boolean)', $a$  w constant text := 'Nice hit. Add a photo to your session.';$a$, $a$  w text;$a$],
    ['public.send_add_photo_nudges(timestamptz, boolean)', $a$    select distinct on (p.author_id) p.author_id as u, p.id as pid,$a$, $a$    select distinct on (p.author_id) p.author_id as u, p.id as pid,
           -- (291) A run or a gym session, not a hit.
           (coalesce(p.session->>'kind', '') = 'fitness' or p.session ? 'workout') as workout,$a$],
    ['public.send_add_photo_nudges(timestamptz, boolean)', $a$      l := '/notifications?add=photo&post=' || r.pid;$a$, $a$      l := '/notifications?add=photo&post=' || r.pid;
      w := case when r.workout then 'Nice workout.' else 'Nice hit.' end || ' Add a photo to your session.'; -- (291)$a$]
  ];
  def text;
  i int;
begin
  for i in 1 .. array_length(edits, 1) loop
    def := pg_get_functiondef(edits[i][1]::regprocedure);
    continue when position(edits[i][3] in def) > 0;
    if (length(def) - length(replace(def, edits[i][2], ''))) / length(edits[i][2]) <> 1 then
      raise exception 'Migration 291 stopped, and nothing was changed: % reads differently from when this was written (%).', edits[i][1], left(edits[i][2], 60);
    end if;
    execute replace(def, edits[i][2], edits[i][3]);
  end loop;
end $$;

commit;

-- Afterwards, a read-only check: expect true, true, true, then true, false, false.
-- select position('(291)' in pg_get_functiondef('public.admin_removed()'::regprocedure)) > 0,
--        position('(291)' in pg_get_functiondef('public.moderate_report(uuid, text)'::regprocedure)) > 0,
--        position('Nice workout.' in pg_get_functiondef('public.send_add_photo_nudges(timestamptz, boolean)'::regprocedure)) > 0,
--        has_function_privilege('authenticated', 'public.admin_removed()', 'execute'),
--        has_function_privilege('anon', 'public.admin_removed()', 'execute'),
--        has_function_privilege('authenticated', 'public.send_add_photo_nudges(timestamptz, boolean)', 'execute');
