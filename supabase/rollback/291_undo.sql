-- Undo 291: the three functions it changed read exactly as before. No row is touched.
-- All-or-nothing, and safe to run more than once. It does not matter which of 285 to 290 are in.
begin;
set local lock_timeout = '5s';
do $$
declare
  edits constant text[][] := array[
    ['public.send_add_photo_nudges(timestamptz, boolean)', $a$      l := '/notifications?add=photo&post=' || r.pid;
      w := case when r.workout then 'Nice workout.' else 'Nice hit.' end || ' Add a photo to your session.'; -- (291)$a$, $a$      l := '/notifications?add=photo&post=' || r.pid;$a$],
    ['public.send_add_photo_nudges(timestamptz, boolean)', $a$    select distinct on (p.author_id) p.author_id as u, p.id as pid,
           -- (291) A run or a gym session, not a hit.
           (coalesce(p.session->>'kind', '') = 'fitness' or p.session ? 'workout') as workout,$a$, $a$    select distinct on (p.author_id) p.author_id as u, p.id as pid,$a$],
    ['public.send_add_photo_nudges(timestamptz, boolean)', $a$  w text;$a$, $a$  w constant text := 'Nice hit. Add a photo to your session.';$a$],
    ['public.moderate_report(uuid, text)', $a$    reviewed_at = now(), reviewed_by = auth.uid()
  where id = report
    -- (291) Dismissing answers an open one only: what another admin did about it stands.
    and (decision <> 'dismiss' or status in ('open', 'dismissed'));
  if not found then raise exception 'already answered'; end if;$a$, $a$    reviewed_at = now(), reviewed_by = auth.uid()
  where id = report;$a$],
    ['public.admin_removed()', $a$      ) m on true
      -- (291) Asked to be looked at again: always on the list, however old. At most one ask is open per thing.
      left join public.review_requests q on q.target_kind = r.kind and q.target_id = r.id and q.status = 'open'
      order by (q.id is not null) desc, r.removed_at desc$a$, $a$      ) m on true
      order by r.removed_at desc$a$]
  ];
  def text;
  i int;
begin
  for i in 1 .. array_length(edits, 1) loop
    def := pg_get_functiondef(edits[i][1]::regprocedure);
    -- Already as before: nothing to put back.
    continue when position(edits[i][2] in def) = 0 and position(edits[i][3] in def) > 0;
    if (length(def) - length(replace(def, edits[i][2], ''))) / length(edits[i][2]) <> 1 then
      raise exception 'The undo of 291 stopped, and nothing was changed: % reads differently from when this was written (%).', edits[i][1], left(edits[i][2], 60);
    end if;
    execute replace(def, edits[i][2], edits[i][3]);
  end loop;
end $$;
commit;
