-- CourtSide · migration 308 · the Garmin watch's model on a session
--
-- NOT APPLIED. Needs 258 (Garmin connected directly) and 220. All-or-nothing, safe to run twice.
-- Undo: supabase/rollback/308_undo.sql.
--
-- Garmin's brand guide asks for "Garmin [watch model]" beside the heading wherever numbers from a Garmin show. The model
-- is already kept, privately, with the session (detected_activities.device, from Garmin itself). This puts it on what
-- others see, for sessions from the direct Garmin connection only. In plain words, what changes:
--   1. post_session_stats: a post of a Garmin session also carries the model ("Venu 3"), always the server's own, never what
--      a phone sent. No other tracker's device goes on a post, as before.
--   2. share_preview: a shared link's page, which shows such a session's length, says it is from a Garmin, and the model.
--      Which posts a link opens does not change.
-- An app that does not know the model goes on saying "Garmin".
begin;

do $$
begin
  if to_regprocedure('public.post_session_stats()') is null or to_regprocedure('public.share_preview(text, text)') is null then
    raise exception 'Migration 308 stopped, and nothing was changed: it needs migrations 68 and 72.';
  end if;
  if not exists (select 1 from pg_constraint where conrelid = 'public.detected_activities'::regclass and contype = 'c'
                   and pg_get_constraintdef(oid) like '%garmin%') then
    raise exception 'Migration 308 stopped, and nothing was changed: run migration 258 (Garmin) first.';
  end if;
end $$;

-- The model alone, on one line, without "Garmin" in front; null when Garmin named none.
create or replace function public.garmin_model(device text) returns text
language sql immutable set search_path = public as $$
  select case when lower(m.v) in ('', 'unknown') then null else m.v end
    from (select btrim(left(btrim(regexp_replace(regexp_replace(coalesce(device, ''), '[[:cntrl:][:space:]]+', ' ', 'g'), '^ ?garmin( |$)', '', 'i')), 40)) as v) m
$$;
revoke all on function public.garmin_model(text) from public, anon, authenticated;

do $$
declare
  -- function, the text that is there, what takes its place, how many times it is there
  edits constant text[][] := array[
    ['public.post_session_stats()', $a$'activityId', v_a.id, 'source', v_src);$a$,
     $a$'activityId', v_a.id, 'source', v_src);
  -- (308) Garmin's own rule: its watch is named beside its numbers. No other tracker's is.
  if v_a.source = 'garmin' then v_s := v_s || jsonb_strip_nulls(jsonb_build_object('model', public.garmin_model(v_a.device))); end if;$a$, '1'],
    -- A post with no tracker behind it never carries one, whatever the phone sent.
    ['public.post_session_stats()', $a$ - 'startedAt' - 'device' - 'show'$a$, $a$ - 'startedAt' - 'device' - 'model' - 'show'$a$, '2'],
    ['public.share_preview(text, text)', $a$then p.session->>'kind' end)) end)$a$,
     $a$then p.session->>'kind' end,
          'source', case when p.session ? 'activityId' and p.session->>'source' = 'garmin' then 'garmin' end,
          'model', case when p.session ? 'activityId' and p.session->>'source' = 'garmin' then public.garmin_model(p.session->>'model') end)) end)$a$, '1']
  ];
  def text;
  i int;
begin
  for i in 1 .. array_length(edits, 1) loop
    def := pg_get_functiondef(edits[i][1]::regprocedure);
    continue when position(edits[i][3] in def) > 0;
    if (length(def) - length(replace(def, edits[i][2], ''))) / length(edits[i][2]) <> edits[i][4]::int then
      raise exception 'Migration 308 stopped, and nothing was changed: % reads differently from when this was written.', edits[i][1];
    end if;
    execute replace(def, edits[i][2], edits[i][3]);
  end loop;
end $$;

commit;

notify pgrst, 'reload schema';

-- Check afterwards (read-only; expect true, true, 'Venu 3', and nothing for the last):
-- select position('garmin_model(v_a.device)' in pg_get_functiondef('public.post_session_stats()'::regprocedure)) > 0 as on_posts,
--        position('garmin_model' in pg_get_functiondef('public.share_preview(text, text)'::regprocedure)) > 0 as on_links,
--        public.garmin_model('Garmin Venu 3') as model, public.garmin_model('Garmin') as no_model;
