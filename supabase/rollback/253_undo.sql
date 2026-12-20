-- Undo of migration 20261220000253 (the General topic). Run it in the Supabase
-- SQL editor as one piece. Threads already posted under General are moved to
-- Technique first, the topic the app showed for an unknown one before 253,
-- because the old rule would refuse them.

begin;

update public.questions set topic = 'technique' where topic = 'general';

alter table public.questions drop constraint if exists questions_topic_check;
alter table public.questions add constraint questions_topic_check
  check (topic in ('gear', 'technique', 'strategy', 'injury', 'fitness', 'rules', 'mental'));

commit;
