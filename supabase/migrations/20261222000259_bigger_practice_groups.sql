-- 259: a practice holds up to 20 people (Dec 22, owner: "Practice can have more than 8").
--
-- One small function changes: session_tag_room, the room on a session (migration 77). A match stays at 3 (a
-- doubles partner and two opponents); a practice goes from 8 to 20 (a clinic, a group of friends). Nothing else
-- changes: everyone tagged is still asked and shows only once they say yes, and the daily limit on tagging (30 a
-- day, tag_session) stays as it is. Older app builds keep their own 8 on the phone, which the server allows.
-- Undo: supabase/rollback/259_undo.sql.

do $$
begin
  if md5(pg_get_functiondef('public.session_tag_room(text)'::regprocedure)) not in ('00c6dc59a33c46e4a6a875aa5f0b886a')
     and pg_get_functiondef('public.session_tag_room(text)'::regprocedure) !~ 'then 3 else 20 end' then
    raise exception 'Migration 259 stopped before changing anything: session_tag_room changed since it was written.';
  end if;
end $$;

create or replace function public.session_tag_room(kind text)
returns int language sql immutable set search_path = public as $$
  select case when kind = 'match' then 3 else 20 end
$$;
