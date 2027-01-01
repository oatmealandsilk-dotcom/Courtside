-- Step 318. RAN LIVE Jan 1, 2027, check right. Don't run it again. Undo: supabase/rollback/318_undo.sql
-- The 'affiliates' list in server_settings holds usernames or account ids. When somebody on it changes username, their
-- entry becomes their account id, so they stay an affiliate and the old username means nobody. When their account is
-- deleted, their entry goes too. Nothing else on the list is touched. After step 317 or without it, either way.
-- Run the whole file at once. The last line should answer: 2

begin;

create or replace function public.affiliate_follows_account()
returns trigger
language plpgsql
security definer
set search_path to ''
as $$
declare
  listed text;
  kept text[];
begin
  if tg_op = 'UPDATE' and new.handle is not distinct from old.handle then return null; end if;
  -- Looked at first without holding it, so nobody else's username change or deletion waits here; held only for
  -- somebody on the list, and read again once it is.
  for turn in 1..2 loop
    if turn = 1 then select s.value into listed from public.server_settings s where s.key = 'affiliates';
    else select s.value into listed from public.server_settings s where s.key = 'affiliates' for update; end if;
    -- The same reading of an entry as is_affiliate and affiliate_ids have.
    if listed is null or not exists (
      select 1 from pg_catalog.unnest(pg_catalog.string_to_array(listed, ',')) x
      where pg_catalog.lower(pg_catalog.btrim(x, E' \t\r\n@')) = pg_catalog.lower(old.handle)
         or (tg_op = 'DELETE' and pg_catalog.lower(pg_catalog.btrim(x, E' \t\r\n@')) = old.id::text)
    ) then return null; end if;
  end loop;
  select pg_catalog.array_agg(y.entry order by y.at) into kept
  from (
    select case when pg_catalog.lower(pg_catalog.btrim(x, E' \t\r\n@')) = pg_catalog.lower(old.handle) and tg_op = 'UPDATE'
                then old.id::text else x end as entry, n as at
    from pg_catalog.unnest(pg_catalog.string_to_array(listed, ',')) with ordinality as t(x, n)
    where tg_op = 'UPDATE'
       or pg_catalog.lower(pg_catalog.btrim(x, E' \t\r\n@')) not in (pg_catalog.lower(old.handle), old.id::text)
  ) y;
  update public.server_settings set value = coalesce(pg_catalog.array_to_string(kept, ','), ''), updated_at = pg_catalog.now() where key = 'affiliates';
  return null;
end
$$;
revoke execute on function public.affiliate_follows_account() from public, anon, authenticated;

drop trigger if exists affiliate_follows_account on public.profiles;
create trigger affiliate_follows_account after update of handle on public.profiles
  for each row execute function public.affiliate_follows_account();
drop trigger if exists affiliate_leaves_list on public.profiles;
create trigger affiliate_leaves_list after delete on public.profiles
  for each row execute function public.affiliate_follows_account();

commit;

select count(*) from pg_trigger where tgname in ('affiliate_follows_account', 'affiliate_leaves_list') and tgenabled = 'O';
