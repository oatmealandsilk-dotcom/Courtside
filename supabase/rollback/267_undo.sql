-- Undo 267: spots are no longer saved. Hits stay up for everyone; the players invited keep their invites.
begin;

do $$
declare
  edits constant text[][] := array[
    ['public.invite_to_hit(uuid, uuid[])', 'if h.audience = ''everyone'' then return added; end if;',
       'if h.audience = ''everyone'' and (h.saved_until is null or h.saved_until <= now()) then return added; end if;'],
    ['public.invite_to_hit(uuid, uuid[])', ''' invited you to hit''',
       'case when h.saved_until > now() then '' saved you a spot'' else '' invited you to hit'' end'],
    ['public.peek_hits(double precision, double precision, integer)', 'greatest(h.spots - h.joined_count, 0) as spots_left',
       'greatest(h.spots - h.joined_count - public.hit_saved_spots(h.id), 0) as spots_left'],
    ['public.peek_hits(double precision, double precision, integer)', 'and h.spots - h.joined_count > 0',
       'and h.spots - h.joined_count - public.hit_saved_spots(h.id) > 0'],
    ['public.share_preview(text, text)', 'greatest(h.spots - joined, 0)',
       'greatest(h.spots - joined - public.hit_saved_spots(h.id), 0)']
  ];
  i int;
  def text;
begin
  for i in 1 .. array_length(edits, 1) loop
    def := pg_get_functiondef(edits[i][1]::regprocedure);
    if (length(def) - length(replace(def, edits[i][3], ''))) / length(edits[i][3]) <> 1 then
      raise exception 'Undo 267 stopped before changing anything: % changed since it was written.', edits[i][1];
    end if;
    execute replace(def, edits[i][3], edits[i][2]);
  end loop;
end $$;

create or replace function public.guard_hit_join() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not public.hit_reaches(new.user_id, new.hit_id) then raise exception 'not_invited'; end if;
  return new;
end $$;

drop trigger if exists count_hit_saved on public.hit_joins;
drop trigger if exists count_hit_saved on public.hit_invites;
drop trigger if exists guard_hit_saving on public.hit_requests;
drop function if exists public.save_hit_spots(uuid, uuid[]);
drop function if exists public.free_hit_spots(uuid);
drop function if exists public.count_hit_saved();
drop function if exists public.guard_hit_saving();
drop function if exists public.hit_saved_spots(uuid);
alter table public.hit_requests drop column if exists saved_until;
alter table public.hit_requests drop column if exists saved_for;

commit;
