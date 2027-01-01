-- CourtSide · migration 313: saying yes to a match tag fills in the session the hit had already logged for you.
--
-- NOT APPLIED: needs the owner's OK.
--
-- HOW TO RUN IT: Supabase, SQL Editor, paste the whole file, Run, as one piece. All-or-nothing, and safe to run more than
-- once. Needs 309 and 285. No app change goes with it. Undo: supabase/rollback/313_undo.sql.
--
-- In plain words:
--   Since 309 a hit logs itself for everyone in it, and saying yes to a tag on that match uses the session you already have
--   of it, never a second one. But that session kept saying nothing about who won. Now, when yours has no result of its
--   own, it takes the result you said yes to, seen from your side (their win is your loss), and from then on it is a copy
--   like any other: if they put the score right and you say yes again, yours follows. Your own length, day and note stay.
--   A session with a score, a result or people you put on it yourself is left as it is.
--
-- What changes, by name: respond_session_tag only. No saved row is touched.

begin;
set local lock_timeout = '5s';

do $$
declare
  fn constant regprocedure := to_regprocedure('public.respond_session_tag(uuid, boolean, boolean)');
  def text;
  spot constant text := '  -- The length of a session that logged itself was set since (220)';
  add constant text := $add$  -- (313) The session a hit logged for you, with no result of its own: it takes the one you are saying yes to, and is a
  -- copy of theirs from here on. Never one you gave a score, a result or people yourself.
  if v_m.id is not null and v_s.hit_id is not null and v_m.hit_id = v_s.hit_id and v_m.from_session_id is null and v_s.kind = 'match'
     and v_s.from_session_id is null and v_m.kind in ('match', 'practice') and v_m.won is null and v_m.sets is null
     and not exists (select 1 from public.session_tags x where x.session_id = v_m.id) then
    select left(coalesce(nullif(split_part(btrim(name), ' ', 1), ''), handle), 60) into v_name from public.profiles where id = v_t.tagger_id;
    -- (The server's own change: it may say the session is theirs now.)
    perform set_config('courtside.hit_play', 'on', true);
    update public.practice_sessions set
        hit_auto = false,
        from_session_id = v_t.session_id,
        kind = 'match',
        sets = case when v_s.sets is null then null when v_t.role = 'partner' then v_s.sets else public.flip_sets(v_s.sets) end,
        set_tiebreaks = case when v_s.sets is null then null else v_s.set_tiebreaks end,
        won = case when v_t.role = 'partner' then v_s.won else not v_s.won end,
        opponent = case when v_t.role = 'partner' then opponent else coalesce(opponent, v_name) end
      where id = v_m.id and user_id = me returning * into v_m;
    perform set_config('courtside.hit_play', '', true);
    update public.hit_plays set said = 'yes', said_by = null, at = now() where hit_id = v_s.hit_id and user_id = me and said = 'logged';
  end if;
$add$;
begin
  if fn is null or to_regclass('public.hit_plays') is null or to_regprocedure('public.flip_sets(jsonb)') is null then
    raise exception 'Migration 313 stopped before changing anything: run 309 first.';
  end if;
  def := pg_get_functiondef(fn);
  if position('(313)' in def) > 0 then return; end if;
  if position('hit_id = v_s.hit_id' in def) = 0 or (length(def) - length(replace(def, spot, ''))) / length(spot) <> 1 then
    raise exception 'Migration 313 stopped, and nothing was changed: respond_session_tag reads differently from when this was written.';
  end if;
  execute replace(def, spot, add || spot);
end $$;

commit;

-- Afterwards, read-only. Expect true:
-- select position('(313)' in pg_get_functiondef('public.respond_session_tag(uuid, boolean, boolean)'::regprocedure)) > 0;
