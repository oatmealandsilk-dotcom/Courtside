-- DO NOT RUN (Dec 26, Apple review of 1.0.1). Never run on the live database (checked Dec 26), and the website no longer
-- calls it. Matching a link's visitor to a new account by their internet address is what Apple calls fingerprinting:
-- "you may not derive data from a device for the purpose of uniquely identifying it … or the user's network connection"
-- (developer.apple.com/app-store/user-privacy-and-data-use). Typing the code and an affiliate's own claim still work.
--
-- 264: an affiliate's or a player's link, credited on an iPhone without typing the code (Dec 22, owner:
-- "the link does not track in general right … on phone", then "Yes" to the fix).
--
-- An iPhone that opens courtsidebase.com/?ref=lite goes straight to the App Store (waitlist.html, Dec 17),
-- and the App Store hands nothing on to the app, so the credit only came from someone typing "lite" at
-- "Who invited you?". Now:
--
--   1. note_link_tap(label): the website calls it as the link opens. It keeps the label and a hash of the
--      connection's internet address (salted with a secret only the server holds, so the address itself is
--      never stored and the hash means nothing outside this database). Kept 2 days, then deleted.
--   2. my_inviter() (the app's "Who invited you?" asks it already): for a new account with no inviter and no
--      waitlist guess, a tap from the same internet address in the 2 days before the account was made puts
--      that link's owner in "suggested". The screen then opens on them ("That's @…"), still the person's own
--      choice: nothing is credited until they say yes, exactly as the waitlist's guess. No app update needed.
--
-- An IPv6 address is matched on its first four groups (the home or phone network), since a phone changes
-- the rest every few hours. Not every tap matches (wifi on the website, cellular in the app; Safari's iCloud
-- Private Relay); typing the code still works for those.

create table if not exists public.link_taps (
  id bigint generated always as identity primary key,
  label text not null,
  ip_hash text not null,
  created_at timestamptz not null default now()
);
create index if not exists link_taps_ip on public.link_taps (ip_hash, created_at desc);
create index if not exists link_taps_at on public.link_taps (created_at);
alter table public.link_taps enable row level security;
-- No policies: only the functions below read or write it.
revoke all on public.link_taps from public, anon, authenticated;

-- The secret the hashes are salted with: made here, once, never readable from outside.
create table if not exists public.link_tap_salt (
  id integer primary key default 1 check (id = 1),
  salt bytea not null default extensions.gen_random_bytes(32)
);
insert into public.link_tap_salt (id) values (1) on conflict (id) do nothing;
alter table public.link_tap_salt enable row level security;
revoke all on public.link_tap_salt from public, anon, authenticated;

-- The hash of the internet address this request came from, or null when there is none to read.
create or replace function public.request_ip_hash()
returns text language plpgsql stable security definer set search_path = public as $$
declare
  -- link_tap_match_264
  h jsonb;
  ip text;
begin
  begin
    h := nullif(current_setting('request.headers', true), '')::jsonb;
  exception when others then
    return null;
  end;
  if h is null then return null; end if;
  ip := lower(coalesce(nullif(btrim(h->>'cf-connecting-ip'), ''),
                       nullif(btrim(split_part(coalesce(h->>'x-forwarded-for', ''), ',', 1)), ''),
                       nullif(btrim(h->>'x-real-ip'), '')));
  if ip is null or length(ip) > 64 then return null; end if;
  -- IPv6: the network's part only (first four groups).
  if position(':' in ip) > 0 then
    ip := split_part(ip, ':', 1) || ':' || split_part(ip, ':', 2) || ':' || split_part(ip, ':', 3) || ':' || split_part(ip, ':', 4);
  end if;
  return encode(extensions.digest(convert_to(ip, 'UTF8') || (select s.salt from public.link_tap_salt s where s.id = 1), 'sha256'), 'hex');
end $$;
revoke all on function public.request_ip_hash() from public, anon, authenticated;

-- Whose link a label is: an affiliate's short code, or a real account's @username. Never our own campaign
-- labels (fb, ig…), never a suspended account.
create or replace function public.link_label_owner(p_label text)
returns uuid language sql stable security definer set search_path = public as $$
  -- link_tap_match_264
  select coalesce(
    (select p.id from public.profiles p where p.id = public.affiliate_code_owner(l.v) and not public.is_suspended(p.id)),
    (select p.id from public.profiles p where p.handle = l.v and not public.is_suspended(p.id)))
  from (select ltrim(lower(btrim(coalesce(p_label, ''))), '@') as v) l
  where l.v ~ '^[a-z0-9_]{2,24}$' and not public.campaign_label(l.v)
$$;
revoke all on function public.link_label_owner(text) from public, anon, authenticated;

-- 1. The website, as a person's link opens.
create or replace function public.note_link_tap(p_label text)
returns void language plpgsql volatile security definer set search_path = public as $$
declare
  -- link_tap_match_264
  l text := ltrim(lower(btrim(coalesce(p_label, ''))), '@');
  hsh text := public.request_ip_hash();
begin
  if hsh is null or public.link_label_owner(l) is null then return; end if;
  -- Two days, then gone.
  delete from public.link_taps where created_at < now() - interval '2 days';
  -- One address at a time; the same label from it once an hour; at most 20 a day from it, 20,000 a day in all.
  perform pg_advisory_xact_lock(hashtext('link_taps_264:' || hsh));
  if exists (select 1 from public.link_taps t where t.ip_hash = hsh and t.label = l and t.created_at > now() - interval '1 hour') then return; end if;
  if (select count(*) from public.link_taps t where t.ip_hash = hsh and t.created_at > now() - interval '1 day') >= 20 then return; end if;
  if (select count(*) from public.link_taps t where t.created_at > now() - interval '1 day') >= 20000 then return; end if;
  insert into public.link_taps (label, ip_hash) values (l, hsh);
end $$;
revoke all on function public.note_link_tap(text) from public;
grant execute on function public.note_link_tap(text) to anon, authenticated;

-- The link tapped from this connection in the 2 days before the account was made: its owner, never the
-- account itself. Newest tap first.
create or replace function public.link_tap_suggestion(p_user uuid, p_joined timestamptz)
returns uuid language sql stable security definer set search_path = public as $$
  -- link_tap_match_264
  select o.owner
    from public.link_taps t
    cross join lateral (select public.link_label_owner(t.label) as owner) o
   where t.ip_hash = public.request_ip_hash()
     and t.created_at >= p_joined - interval '2 days'
     and t.created_at <= p_joined + interval '1 day'
     and o.owner is not null and o.owner <> p_user
   order by t.created_at desc
   limit 1
$$;
revoke all on function public.link_tap_suggestion(uuid, timestamptz) from public, anon, authenticated;

-- 2. "Who invited you?": as migration 116 left it, with the link tap after the waitlist's guess.
create or replace function public.my_inviter()
returns jsonb language sql stable security definer set search_path = public as $$
  select case
    when me.id is null then null
    when me.referred_by is null then jsonb_strip_nulls(jsonb_build_object(
      'canSet', me.created_at >= now() - interval '1 day',
      'suggested', case when me.created_at >= now() - interval '1 day'
        then (select s.handle from public.profiles s
               where s.id = coalesce(public.waitlist_suggestion(me.id), public.link_tap_suggestion(me.id, me.created_at))) end))
    else jsonb_strip_nulls(jsonb_build_object('id', r.id, 'handle', r.handle, 'name', r.name,
      'canSet', coalesce(me.referral_from_waitlist, false) and me.created_at >= now() - interval '1 day'))
  end
  from (select 1) one
  left join public.profiles me on me.id = auth.uid()
  left join public.profiles r on r.id = me.referred_by
$$;
revoke all on function public.my_inviter() from public, anon;
grant execute on function public.my_inviter() to authenticated;
