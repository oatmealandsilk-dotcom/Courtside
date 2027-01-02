-- Takes step 318 back out. Entries already turned into account ids stay: the list has always accepted them.
begin;
drop trigger if exists affiliate_follows_account on public.profiles;
drop trigger if exists affiliate_leaves_list on public.profiles;
drop function if exists public.affiliate_follows_account();
commit;
select count(*) as left_over from pg_trigger where tgname in ('affiliate_follows_account', 'affiliate_leaves_list');
