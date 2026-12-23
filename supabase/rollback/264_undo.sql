-- Undo 264: link taps go; "Who invited you?" goes back to the waitlist's guess alone (as migration 116 left it).
create or replace function public.my_inviter()
returns jsonb language sql stable security definer set search_path = public as $$
  select case
    when me.id is null then null
    when me.referred_by is null then jsonb_strip_nulls(jsonb_build_object(
      'canSet', me.created_at >= now() - interval '1 day',
      'suggested', case when me.created_at >= now() - interval '1 day'
        then (select s.handle from public.profiles s where s.id = public.waitlist_suggestion(me.id)) end))
    else jsonb_strip_nulls(jsonb_build_object('id', r.id, 'handle', r.handle, 'name', r.name,
      'canSet', coalesce(me.referral_from_waitlist, false) and me.created_at >= now() - interval '1 day'))
  end
  from (select 1) one
  left join public.profiles me on me.id = auth.uid()
  left join public.profiles r on r.id = me.referred_by
$$;
revoke all on function public.my_inviter() from public, anon;
grant execute on function public.my_inviter() to authenticated;
drop function if exists public.link_tap_suggestion(uuid, timestamptz);
drop function if exists public.note_link_tap(text);
drop function if exists public.link_label_owner(text);
drop function if exists public.request_ip_hash();
drop table if exists public.link_tap_salt;
drop table if exists public.link_taps;
