-- CourtSide · undo for migration 281 (hit names). Every name is lost; the hits stay. Take the app version with names off
-- first: with it, a hit given a name would not post. If 276 was undone already, its part is skipped.
begin;
do $$
declare
  edits constant text[][] := array[
    ['public.share_preview(text, text)', $a$'title', h.title, 'note', left(h.note, 280),$a$, $a$'note', left(h.note, 280),$a$],
    ['public.edit_hit(uuid, jsonb)', $a$if changes ? 'title' then n.title := nullif(btrim(regexp_replace(changes->>'title', '\s+', ' ', 'g')), ''); end if;
  if changes ? 'note' then$a$, $a$if changes ? 'note' then$a$],
    ['public.edit_hit(uuid, jsonb)', $a$note = n.note, title = n.title, opens_at$a$, $a$note = n.note, opens_at$a$],
    ['public.report_hit_context(uuid)', $a$'title', h.title, 'note', left(h.note, 280),$a$, $a$'note', left(h.note, 280),$a$]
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
drop trigger if exists name_next_hit on public.hit_requests;
drop function if exists public.name_next_hit();
alter table public.hit_requests drop column if exists title;
commit;
notify pgrst, 'reload schema';
