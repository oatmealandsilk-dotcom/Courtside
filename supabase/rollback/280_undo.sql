-- Undo 280: no more hits only one group can join. Any that are still ahead are called off first: without this step
-- everyone could join them, which is not what their posters chose. (Calling one off tells the people in it.)
begin;
do $$
declare
  edits constant text[][] := array[
    ['public.guard_hit_join()', '
  if h.group_only and not private.in_hit_group(new.user_id, h.id) then raise exception ''That hit is only open to its group.''; end if;', ''],
    ['public.invite_to_hit(uuid, uuid[])', ' and not h.group_only', ''],
    ['public.invite_to_hit(uuid, uuid[])', '
    continue when h.group_only and not private.in_hit_group(who, hit);', ''],
    ['public.peek_hits(double precision, double precision, integer)', ' and not h.group_only', ''],
    ['public.tell_hit_matches_open()', ' or new.group_only', ''],
    ['public.tell_hit_matches_open()', ' and not h.group_only', ''],
    ['public.tell_map_about_hit()', ' or new.group_only', '']
  ];
  i int;
begin
  update public.hit_requests set cancelled = true where group_only and not cancelled and starts_at > now() - interval '1 hour';
  for i in 1 .. array_length(edits, 1) loop
    execute replace(pg_get_functiondef(edits[i][1]::regprocedure), edits[i][2], edits[i][3]);
  end loop;
end $$;
drop trigger if exists guard_hit_group on public.hit_requests;
drop function if exists public.guard_hit_group();
drop function if exists public.my_hit_groups(uuid[]);
drop function if exists private.hit_group_for_you(uuid);
drop function if exists private.in_hit_group(uuid, uuid);
drop table if exists public.hit_groups;
alter table public.hit_requests drop column if exists group_only;
alter table public.hit_requests drop column if exists join_group_id;
commit;
notify pgrst, 'reload schema';
