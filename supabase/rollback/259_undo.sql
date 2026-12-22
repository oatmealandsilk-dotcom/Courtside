-- Undo 259: a practice back to 8 people (migration 77's room). Sessions that already have more keep them; only new
-- tags past 8 are refused.
create or replace function public.session_tag_room(kind text)
returns int language sql immutable set search_path = public as $$
  select case when kind = 'match' then 3 else 8 end
$$;
