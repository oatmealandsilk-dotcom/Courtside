-- CourtSide · undo for migration 281 (hit names). Every name is lost; the hits stay. Take the app version with names off
-- first: with it, a hit given a name would not post. If 276 or 277 was undone already, its part is skipped.
begin;
do $$
declare
  edits constant text[][] := array[
    ['public.share_preview(text, text)', $a$'title', h.title, 'note', left(h.note, 280),$a$, $a$'note', left(h.note, 280),$a$],
    ['public.edit_hit(uuid, jsonb)', $a$if changes ? 'title' then n.title := nullif(btrim(regexp_replace(changes->>'title', '\s+', ' ', 'g')), ''); end if;
  if changes ? 'note' then$a$, $a$if changes ? 'note' then$a$],
    ['public.edit_hit(uuid, jsonb)', $a$note = n.note, title = n.title, opens_at$a$, $a$note = n.note, opens_at$a$],
    ['public.edit_hit(uuid, jsonb)', $a$if changes ? 'title' then update public.hit_repeats set title = n.title where id = h.repeat_id and ended_at is null; end if;
  if words is null then return; end if;$a$, $a$if words is null then return; end if;$a$],
    ['public.report_hit_context(uuid)', $a$'title', h.title, 'note', left(h.note, 280),$a$, $a$'note', left(h.note, 280),$a$],
    ['public.repeat_hit(uuid, integer, text)', $a$include_groups, title, invited)$a$, $a$include_groups, invited)$a$],
    ['public.repeat_hit(uuid, integer, text)', $a$h.include_groups, h.title,$a$, $a$h.include_groups,$a$],
    ['public.post_repeat_hits(timestamptz)', $a$include_groups, title, repeat_id, repeat_weeks)$a$, $a$include_groups, repeat_id, repeat_weeks)$a$],
    ['public.post_repeat_hits(timestamptz)', $a$r.include_groups, r.title, r.id, r.every_weeks)$a$, $a$r.include_groups, r.id, r.every_weeks)$a$]
  ];
  i int;
begin
  for i in 1 .. array_length(edits, 1) loop
    continue when to_regprocedure(edits[i][1]) is null;
    execute replace(pg_get_functiondef(edits[i][1]::regprocedure), edits[i][2], edits[i][3]);
  end loop;
end $$;
drop trigger if exists words_block on public.hit_requests;
create trigger words_block before insert or update of note on public.hit_requests
  for each row execute function public.words_block('note');
alter table public.hit_requests drop column if exists title;
alter table if exists public.hit_repeats drop column if exists title;
commit;
notify pgrst, 'reload schema';
