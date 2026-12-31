import { useEffect, useMemo, useState } from 'react';

import type { ID, User } from '@/data/types';
import { useInviterToFollow } from '@/features/activity/nearYou';
import { useCityFill } from '@/features/cityBoard/fill';
import { useCityBoard, useCityPage } from '@/features/cityBoard/useCityBoard';
import { forced } from '@/features/noBoxes/demoForce';
import { ONBOARDING_V2 } from '@/features/onboarding/onboardingV2';
import { useFindable } from '@/features/people/findable';
import { useSuggestedPlayers } from '@/features/people/suggestions';
import { notKnownAdult } from '@/features/players/age';
import { formatSpotMiles, milesBetween } from '@/features/players/geo';
import { IN_TOWN_MILES } from '@/features/players/mapModel';
import { townLabel } from '@/features/players/nearMe';
import { isOfficial } from '@/features/players/official';
import { isRoughSpot } from '@/features/players/positions';
import { useMyCity } from '@/features/players/useMyCity';
import { levelLabel } from '@/lib/badges';
import { isSupabaseConfigured } from '@/lib/supabase';
import { useApp } from '@/store/AppContext';

/** How long the page waits to hear who plays near you before settling on its list. */
const LOOK_MS = 2500;
/** People offered to follow, at most (Instagram's "People you may know" shows about this many). */
const MOST = 8;

/**
 * A teen's verified coaches on "People you may know" (round 2). OFF (owner, Oct 29: "no coaches for teens for
 * now, if they are teens we could suggest them other teens"): a teen's list is filled with other teens instead
 * (teens_to_suggest, migration 202; see below).
 */
const TEEN_COACHES: boolean = false;

/** A teen row's line: their level, or nothing about them at all. */
export const levelLine = (u: User) => (u.profile && Number.isFinite(u.profile.rating) && u.profile.rating > 0 ? levelLabel(u.profile) || 'On CourtSide' : 'On CourtSide');

/** One person offered, with the line under their name ("Invited you", "Followed by Om", "2 mi away"); a filled row names its group. */
export interface PersonPick { user: User; meta: string; section?: 'city' | 'coaches' }

/**
 * The people a new player is offered to follow: "People you may know" (app/(auth)/first-move) and "Meet tennis people" on
 * the first day (features/dayOne). One list, so who may be put in front of whom is decided in one place. The rules are the
 * app's own, never loosened: see first-move's own note. `overApp`: opened again from the profile, with no filling up.
 */
export function usePeoplePicks({ overApp = false }: { overApp?: boolean } = {}) {
  const { currentUser, currentUserId, users, lastSeen, followingIds, blockedIds, blockedMeIds, coaches, actions } = useApp();
  const { findable } = useFindable();
  const adult = !!currentUser && !notKnownAdult(currentUser);
  const { city, pending: cityPending } = useMyCity(currentUser);
  // Round 2 (Oct 29, owner, of an empty list: "There's no reason this should be empty"): the sign-up run fills the
  // list up to MOST from what the app already shows, each under its own rules (below).
  const fills = ONBOARDING_V2 && !overApp;
  // Most active in your city: the city page's own fill (city_page().fill: by the town on their profile, never where
  // they are, only people the server says you may see), for a known adult only. Asked only on this run.
  const cityBoard = useCityBoard(fills && adult);
  const homeCityId = fills && adult ? cityBoard.board?.me.cityId ?? null : null;
  const homeCityName = cityBoard.board?.me.cityName ?? null;
  const cityPage = useCityPage(homeCityId, cityBoard.month);
  const cityFill = useCityFill(homeCityId ? cityPage.page : null, []);
  // A teen (owner, Oct 29: "if they are teens we could suggest them other teens"): other teens, as the server
  // picks them (migration 202: asked by a known teen in their first week only; public, findable teens, never
  // anyone blocked or muted either way, their town first). Only ids come back; each row shows a name, a face and
  // a level, never a town, a distance or anything about where they are. Asked once, on this run only.
  const [teens, setTeens] = useState<ID[] | null>(null);
  const teenAsk = fills && !!currentUser && !adult;
  useEffect(() => {
    if (!teenAsk) return undefined;
    let on = true;
    actions.loadTeensToSuggest().then((ids) => { if (on) setTeens(ids); }, () => { if (on) setTeens([]); });
    return () => { on = false; };
  }, [teenAsk, actions]);
  // Still hearing about the city, or a teen's teens (never past LOOK_MS): the list waits, so it is decided once.
  const fillPending = fills && (adult ? (cityBoard.status === 'loading' || (!!homeCityId && cityPage.status === 'loading')) : teenAsk && teens === null);

  // Who plays round your city: that part of the map, asked for once, the
  // same ask the full map makes when it looks there (an adult only).
  const [heard, setHeard] = useState(!isSupabaseConfigured);
  const cityLat = city?.lat;
  const cityLng = city?.lng;
  useEffect(() => {
    if (!adult || cityLat === undefined || cityLng === undefined) return undefined;
    let on = true;
    const box = { minLat: cityLat - 0.5, maxLat: cityLat + 0.5, minLng: cityLng - 0.6, maxLng: cityLng + 0.6 };
    void actions.loadLastSeen(box).catch(() => false).finally(() => { if (on) setHeard(true); });
    return () => { on = false; };
  }, [adult, cityLat, cityLng, actions]);
  const [waited, setWaited] = useState(false);
  // Whoever invited you, first (Oct 6, owner), by migration 84's rule: only when the two of you may be put in front of each other.
  const inviter = useInviterToFollow();
  useEffect(() => { const t = setTimeout(() => setWaited(true), LOOK_MS); return () => clearTimeout(t); }, []);
  // People they (and you) follow first, then your town; each only where the suggestions' own rules allow.
  const suggested = useSuggestedPlayers({ exclude: inviter ? [inviter.id] : [], friendsOf: [...(inviter ? [inviter.id] : []), ...followingIds] });

  // Everyone sharing a spot within 30 miles of your city, nearest first.
  const near = useMemo(() => {
    if (!adult || cityLat === undefined || cityLng === undefined) return [];
    const from = { lat: cityLat, lng: cityLng };
    return users
      .filter((u) => u.id !== currentUserId && !blockedIds.includes(u.id) && findable(u))
      .flatMap((user) => {
        const seen = lastSeen[user.id];
        if (!seen) return [];
        const miles = milesBetween(from, seen);
        return miles <= IN_TOWN_MILES ? [{ user, miles, rough: isRoughSpot(seen) }] : [];
      })
      .sort((a, b) => a.miles - b.miles);
  }, [adult, cityLat, cityLng, users, currentUserId, blockedIds, findable, lastSeen]);

  // Settled once, so the list never changes under the player's finger;
  // the people offered stay put as they are followed (they read "Following").
  const [picks, setPicks] = useState<PersonPick[] | null>(null);
  useEffect(() => {
    if (picks || !currentUser) return;
    // Whoever invited you is waited for too (never past LOOK_MS), so they are not left off a list that settled first.
    const settled = (inviter !== undefined || waited) && (!adult || heard || waited || (!city && !cityPending)) && (!fillPending || waited);
    if (!settled) return;
    const list: PersonPick[] = inviter ? [{ user: inviter, meta: 'Invited you' }] : [];
    const add = (user: User, meta: string) => {
      if (list.length < MOST && !list.some((p) => p.user.id === user.id) && !followingIds.includes(user.id)) list.push({ user, meta });
    };
    suggested.filter((s) => s.reason.startsWith('Followed by')).forEach((s) => add(s.user, s.reason));
    near.forEach((p) => add(p.user, formatSpotMiles(p.miles, p.rough)));
    // An adult: townmates and people who have talked to you. A teen: only ever those who follow them (the suggestions' rule).
    suggested.forEach((s) => {
      if (adult && !/^(Plays in|Interacted)/.test(s.reason)) return;
      add(s.user, adult || (s.kind !== 'other' && s.kind !== 'level' && s.kind !== 'new') ? s.reason : 'Follows you');
    });
    // The sign-up redraw (ONBOARDING_V2): an adult's list is filled up to MOST with the rest of the
    // suggestions, in their own order ("Coach on CourtSide", "Suggested for you"): the same people,
    // under the same rules, the app's own Suggested players row already shows them. A teen's list is as before.
    if (ONBOARDING_V2 && !overApp && adult) suggested.forEach((s) => add(s.user, s.reason));
    if (fills) {
      // Never anyone blocked either way, anyone who may not be found, anyone followed already or already listed.
      const fits = (u: User | undefined): u is User => !!u && u.id !== currentUserId && !blockedIds.includes(u.id) && !blockedMeIds.includes(u.id)
        && findable(u) && !followingIds.includes(u.id) && !list.some((p) => p.user.id === u.id);
      const byId = new Map(users.map((u) => [u.id, u]));
      // The coaches the Coaching tab shows (listed unless switched off), verified only.
      const verified = coaches.filter((c) => c.listed !== false && c.verified);
      // CourtSide's own account first, when the app has it (the demo has none).
      const official = users.find((u) => isOfficial(u.id));
      if (fits(official) && list.length < MOST) list.push({ user: official, meta: 'Official · tips and events' });
      if (adult) {
        cityFill.filter((f) => fits(f.user)).slice(0, 4).forEach((f) => { if (list.length < MOST) list.push({ user: f.user, meta: f.lines.join(' '), section: 'city' }); });
        const myTown = townLabel(currentUser.location);
        if (myTown) {
          verified.map((c) => byId.get(c.userId)).filter((u): u is User => fits(u) && townLabel(u.location) === myTown).slice(0, 2)
            .forEach((u) => { if (list.length < MOST) list.push({ user: u, meta: `Coach · ${myTown}`, section: 'coaches' }); });
        }
        // A quiet city (round 2 review: Austin left @courtside and one person over an empty page): the rest of the
        // verified coaches, from any town, by what they teach, never with a town or distance (the teen rows' look).
        verified.flatMap((c) => { const u = byId.get(c.userId); return fits(u) ? [{ u, c }] : []; })
          .forEach(({ u, c }) => { if (list.length < MOST) list.push({ user: u, meta: c.headline, section: 'coaches' }); });
      } else {
        // A teen: other teens (above), public accounts only, by name, face and level, never by where they are.
        (teens ?? []).map((id) => byId.get(id)).filter((u): u is User => fits(u) && !u.isPrivate)
          .forEach((u) => { if (list.length < MOST) list.push({ user: u, meta: levelLine(u) }); });
      }
      if (!adult && TEEN_COACHES) {
        // A teen: the coaches the Coaching tab already shows them, by what they teach, never by where they are.
        verified.flatMap((c) => { const u = byId.get(c.userId); return fits(u) ? [{ u, c }] : []; }).slice(0, 3)
          .forEach(({ u, c }) => { if (list.length < MOST) list.push({ user: u, meta: c.headline, section: 'coaches' }); });
      }
    }
    setPicks(forced('first-move-empty') ? [] : list);
  }, [picks, currentUser, adult, heard, waited, city, cityPending, near, suggested, followingIds, inviter, overApp, fills, fillPending, cityFill, teens, coaches, users, blockedIds, blockedMeIds, currentUserId, findable]);
  return { picks, adult, city, homeCityName };
}
