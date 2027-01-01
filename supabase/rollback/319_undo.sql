-- Takes step 319 back out. No data is touched.
begin;
drop policy if exists "follows of people you may see" on public.follows;
drop policy if exists "follows are public" on public.follows;
create policy "follows are public" on public.follows for select using (true);
drop function if exists private.follows_hidden_from_me();
commit;
select count(*) from pg_policies where schemaname = 'public' and tablename = 'follows' and policyname = 'follows are public';
