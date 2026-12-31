-- CourtSide · undo for migration 290 (private lessons). Every coach's hours and every lesson booked go with it, for good, and
-- nobody is told: cancel lessons still to come first, or tell people. The app then simply shows nothing about lessons.
-- The phone alert's words for a lesson are left in: with nothing filing that note, they are never used.
begin;
do $$ begin
  if exists (select 1 from cron.job where jobname = 'courtside-remind-lessons') then perform cron.unschedule('courtside-remind-lessons'); end if;
end $$;
drop trigger if exists lessons_on_block on public.blocks;
drop trigger if exists lessons_on_suspend on public.profiles;
drop policy if exists "review a coach who taught you" on public.coach_reviews;
drop policy if exists "review a coach who answered you" on public.coach_reviews;
create policy "review a coach who answered you" on public.coach_reviews for insert with check (
  auth.uid() = author_id and exists (
    select 1 from public.coaching_requests r
    where r.user_id = auth.uid() and r.coach_id = coach_reviews.coach_id::text and r.status = 'answered'));
drop function if exists public.had_lesson_with(uuid), public.lesson_page(uuid), public.open_lessons(), public.my_lessons(),
  public.set_lesson_setup(boolean, jsonb, jsonb, text, jsonb, int, text), public.set_lesson_day_off(date, boolean),
  public.book_lesson(uuid, timestamptz, int, int, int, text, boolean, text), public.hold_lesson_time(timestamptz, int, text), public.cancel_lesson(uuid),
  public.remind_lessons(timestamptz), public.lessons_on_block(), public.lessons_on_suspend(), public.lessons_off(uuid, uuid), public.lesson_is_off(uuid, public.lessons, text, text);
drop table if exists public.lessons, public.lesson_setups cascade;
drop function if exists public.lesson_deleted(), public.lesson_alert(uuid, text, text, text);
delete from public.notifications where target_kind = 'lesson';
commit;
notify pgrst, 'reload schema';
