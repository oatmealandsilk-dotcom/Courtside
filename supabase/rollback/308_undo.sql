-- CourtSide · undo for migration 308 (the Garmin watch's model on a session). Posts stop carrying the model, and it is
-- taken off any post that has one; they say "Garmin" again. The private record of each session keeps its device.
begin;
do $$
declare
  edits constant text[][] := array[
    ['public.post_session_stats()', $a$
  -- (308) Garmin's own rule: its watch is named beside its numbers. No other tracker's is.
  if v_a.source = 'garmin' then v_s := v_s || jsonb_strip_nulls(jsonb_build_object('model', public.garmin_model(v_a.device))); end if;$a$, ''],
    ['public.post_session_stats()', $a$ - 'device' - 'model' - 'show'$a$, $a$ - 'device' - 'show'$a$],
    ['public.share_preview(text, text)', $a$,
          'source', case when p.session ? 'activityId' and p.session->>'source' = 'garmin' then 'garmin' end,
          'model', case when p.session ? 'activityId' and p.session->>'source' = 'garmin' then public.garmin_model(p.session->>'model') end$a$, '']
  ];
  i int;
begin
  for i in 1 .. array_length(edits, 1) loop
    execute replace(pg_get_functiondef(edits[i][1]::regprocedure), edits[i][2], edits[i][3]);
  end loop;
end $$;
-- Each such post is worked out again from its private record; one whose record is gone (after 30 days) would lose its
-- numbers that way, so there only the model goes, with the trigger that works them out standing aside.
alter table public.posts disable trigger fill_post_session_stats;
update public.posts set session = session - 'model' where jsonb_typeof(session) = 'object' and session ? 'model';
alter table public.posts enable trigger fill_post_session_stats;
drop function if exists public.garmin_model(text);
commit;
notify pgrst, 'reload schema';
