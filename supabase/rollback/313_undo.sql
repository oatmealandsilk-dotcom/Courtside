-- Undo of migration 313: saying yes to a match tag no longer fills in the session the hit logged. Paste whole, Run.
-- Results already filled in stay as they are.
begin;
do $$
declare
  fn constant regprocedure := 'public.respond_session_tag(uuid, boolean, boolean)'::regprocedure;
  def text := pg_get_functiondef(fn);
  a int := position('  -- (313) The session a hit logged for you' in def);
  b int := position('  -- The length of a session that logged itself was set since (220)' in def);
begin
  if a = 0 then return; end if;
  if b <= a then raise exception 'Undo 313 stopped: respond_session_tag reads differently from when this was written.'; end if;
  execute replace(left(def, a - 1) || substr(def, b), ' and v_m.hit_id is null and v_m.minutes <> v_s.minutes', ' and v_m.minutes <> v_s.minutes');
end $$;
commit;
