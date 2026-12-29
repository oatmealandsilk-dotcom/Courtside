-- CourtSide · migration 281: a name on a hit, "Open doubles", "Point play" (Dec 28, owner: "should we be able to set a
-- caption like header").
--
-- NOT APPLIED: needs the owner's OK. Run it in the Supabase SQL editor as one piece. All-or-nothing, and safe to run more
-- than once. Undo: supabase/rollback/281_undo.sql. Needs 117 (blocked words), 276 (edit a hit) and 277 (hits that repeat):
-- run those first. If either (or 126) is ever run again after this, run this again too.
--
-- In plain words: a hit can have a name of up to 40 letters. It is seen by exactly the people who can see the hit's note,
-- and its words are checked as a group's name is. The poster can change it or take it off, and a hit that repeats carries
-- its name to the next ones.
--
-- What changes, by name:
--   hit_requests, hit_repeats: + title.
--   words_block on hit_requests: checks the name as well as the note.
--   share_preview, report_hit_context, edit_hit, repeat_hit, post_repeat_hits: each also reads or writes the name. Changed where they stand,
--     and this stops before changing anything if one no longer reads as expected.

begin;

do $$
begin
  if to_regprocedure('public.words_block()') is null or to_regprocedure('public.share_preview(text, text)') is null
     or to_regprocedure('public.edit_hit(uuid, jsonb)') is null or to_regprocedure('public.repeat_hit(uuid, integer, text)') is null
     or to_regprocedure('public.post_repeat_hits(timestamptz)') is null or to_regclass('public.hit_repeats') is null
     or to_regprocedure('public.report_hit_context(uuid)') is null then
    raise exception 'Migration 281 stopped before changing anything: something it needs is missing. Run 276 and 277 first.';
  end if;
end $$;

-- ------------------------------------------------------------- 1. the name
alter table public.hit_requests add column if not exists title text;
alter table public.hit_requests drop constraint if exists hit_requests_title_check;
-- One line, 1 to 40 letters, nothing hanging off either end.
alter table public.hit_requests add constraint hit_requests_title_check
  check (title is null or (char_length(title) between 1 and 40 and title = btrim(title) and title !~ '[[:cntrl:]]'));
alter table public.hit_repeats add column if not exists title text;

drop trigger if exists words_block on public.hit_requests;
create trigger words_block before insert or update of title, note on public.hit_requests
  for each row execute function public.words_block('name:title', 'note');

-- ------------------------------------------------------------- 2. what reads and writes it
do $$
declare
  edits constant text[][] := array[
    -- A shared link's page, beside the note it already shows.
    ['public.share_preview(text, text)', $a$'note', left(h.note, 280),$a$, $a$'title', h.title, 'note', left(h.note, 280),$a$],
    ['public.edit_hit(uuid, jsonb)', $a$if changes ? 'note' then$a$,
     $a$if changes ? 'title' then n.title := nullif(btrim(regexp_replace(changes->>'title', '\s+', ' ', 'g')), ''); end if;
  if changes ? 'note' then$a$],
    ['public.edit_hit(uuid, jsonb)', $a$note = n.note, opens_at$a$, $a$note = n.note, title = n.title, opens_at$a$],
    -- A hit that repeats: the next ones take the new name, or none.
    ['public.edit_hit(uuid, jsonb)', $a$if words is null then return; end if;$a$,
     $a$if changes ? 'title' then update public.hit_repeats set title = n.title where id = h.repeat_id and ended_at is null; end if;
  if words is null then return; end if;$a$],
    -- What an admin reads of a reported hit.
    ['public.report_hit_context(uuid)', $a$'note', left(h.note, 280),$a$, $a$'title', h.title, 'note', left(h.note, 280),$a$],
    ['public.repeat_hit(uuid, integer, text)', $a$include_groups, invited)$a$, $a$include_groups, title, invited)$a$],
    ['public.repeat_hit(uuid, integer, text)', $a$h.include_groups,$a$, $a$h.include_groups, h.title,$a$],
    ['public.post_repeat_hits(timestamptz)', $a$include_groups, repeat_id, repeat_weeks)$a$, $a$include_groups, title, repeat_id, repeat_weeks)$a$],
    ['public.post_repeat_hits(timestamptz)', $a$r.include_groups, r.id, r.every_weeks)$a$, $a$r.include_groups, r.title, r.id, r.every_weeks)$a$]
  ];
  def text;
  i int;
begin
  for i in 1 .. array_length(edits, 1) loop
    def := pg_get_functiondef(edits[i][1]::regprocedure);
    continue when position(edits[i][3] in def) > 0;
    if (length(def) - length(replace(def, edits[i][2], ''))) / length(edits[i][2]) <> 1 then
      raise exception 'Migration 281 stopped, and nothing was changed: % reads differently from when this was written.', edits[i][1];
    end if;
    execute replace(def, edits[i][2], edits[i][3]);
  end loop;
end $$;

commit;

notify pgrst, 'reload schema';

-- Afterwards, read-only check: expect true five times:
-- select position('h.title' in pg_get_functiondef('public.share_preview(text, text)'::regprocedure)) > 0 as shared,
--        position('n.title' in pg_get_functiondef('public.edit_hit(uuid, jsonb)'::regprocedure)) > 0 as edited,
--        position('r.title' in pg_get_functiondef('public.post_repeat_hits(timestamptz)'::regprocedure)) > 0 as repeated,
--        position('h.title' in pg_get_functiondef('public.report_hit_context(uuid)'::regprocedure)) > 0 as reported,
--        exists (select 1 from pg_trigger where tgrelid = 'public.hit_requests'::regclass and tgname = 'words_block' and tgnargs = 2) as checked;
