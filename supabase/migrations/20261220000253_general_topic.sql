-- CourtSide · migration 20261220000253: a General topic for Discussions (Dec 20,
-- owner: "there should be a general option too like gear technique"). A
-- question that is not about gear, technique, strategy, injury, fitness, rules
-- or the mental side had nowhere to go, so it was filed under one that did not
-- fit. Now there is General.
--
-- Run it in the Supabase SQL editor as one piece, after 252. It is
-- all-or-nothing, and safe to run more than once: a second run finds the rule
-- already as it should be and changes nothing.
-- Undo: supabase/rollback/253_undo.sql.
--
-- What it changes:
--
--   * public.questions' rule questions_topic_check (added in 126) now also
--     takes 'general'. Every topic it took before it still takes, so no
--     thread already posted is touched.

begin;

do $$
begin
  if exists (select 1 from pg_constraint where conrelid = 'public.questions'::regclass and conname = 'questions_topic_check'
             and pg_get_constraintdef(oid) not like '%''general''%') then
    alter table public.questions drop constraint questions_topic_check;
  end if;
  if not exists (select 1 from pg_constraint where conrelid = 'public.questions'::regclass and conname = 'questions_topic_check') then
    alter table public.questions add constraint questions_topic_check
      check (topic in ('general', 'gear', 'technique', 'strategy', 'injury', 'fitness', 'rules', 'mental'));
  end if;
end $$;

commit;
