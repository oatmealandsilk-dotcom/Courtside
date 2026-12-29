import { router, type Href } from 'expo-router';

import type { ID } from '@/data/types';
import { remote } from '@/data/remote';
import { isChatInFront } from '@/features/messages/chatInFront';
import { openPost } from '@/features/navigation/openPost';
import { isPostInFront } from '@/features/navigation/postInFront';
import { goToStart } from '@/features/navigation/startTab';
import { holdsWords } from '@/features/navigation/writing';
import { showCourtOnMap } from '@/features/players/courtLink';
import { confirm } from '@/lib/confirm';
import { backToPage, goHome, isChatOf, nothingHalfWritten, openedFromSetup, pageInFront, pagesOpen } from '@/lib/goBack';
import { putWindowsAway } from '@/lib/modalOpen';
import { noteOpened } from '@/lib/oneTap';
import { isSupabaseConfigured } from '@/lib/supabase';
import { held } from './held';
import { leaveWord, tellPage } from './lookFor';
import { FIND_PLAYERS, MAP, onSamePage, pageKey, readHref, toCourt, underIt, type Place } from './whereTo';

/*
 * Going where a notification says (whereTo.ts), for every one of them: a row
 * on the Notifications page, a small pop-up, the posting strip, the message
 * card, a phone alert.
 *
 *   - It opens on top of the page you are on, so Back comes back to it, and
 *     nothing half-written underneath is lost.
 *   - Two quick taps open it once, and the second one never lands on what the
 *     first one opened (lib/oneTap).
 *   - The page it is about already in front: nothing new opens; it only moves
 *     to the comment, the reply or the session it is about.
 *   - A photo or a video full screen, or a "⋯" menu, is put away first: the page would come in behind it.
 *   - A tab (the Feed, Community) is moved to, never opened a second time.
 *     That closes what is open over it, so with something half-written open it
 *     asks first, with the app's own "Discard changes?".
 */

/** Taps this close together are one: the page the first one asked for takes a moment to come. */
const ONE_TAP_MS = 600;
/** A court whose place never comes back stops holding up its next tap after this. */
const ASK_MS = 8_000;
/** What stood over the pages has gone by then (a full-screen photo back in its place, a menu down). */
const AWAY_MS = 340;
/** The page under a sheet slides in before the sheet comes up over it (the tap that opened the app). */
const UNDER_MS = 500;

let lastTap = 0;
/** Which tap is the newest: a court still being asked for never opens over where a later one went. */
let tap = 0;
let asking: { id: ID; since: number } | null = null;

/** `launch`: the tap that opened the app. Its page finds everything out for itself, as what the app holds is last time's. */
export function goTo(to: Place | string, { launch = false }: { launch?: boolean } = {}) {
  const place: Place = typeof to === 'string' ? { href: to } : to;
  const now = Date.now();
  // Either way round, so a phone whose clock is put back never goes deaf.
  if (Math.abs(now - lastTap) < ONE_TAP_MS) return;
  if (place.court && asking?.id === place.court.id && Math.abs(now - asking.since) < ASK_MS) return;
  lastTap = now;
  tap += 1;
  const go = () => { if (place.court) void openCourt(place.court, place.href); else open(place, launch); };
  if (putWindowsAway()) setTimeout(go, AWAY_MS); else go();
}

function open({ href, look }: Place, launch = false) {
  const { path, params } = readHref(href);
  if (path === '/' || path === FIND_PLAYERS) { toTab(path); return; }
  const front = pageInFront();
  const same = onSamePage(front, href);
  const [, page, id = ''] = path.split('/');
  if (page === 'messages' && id && isChatInFront(decodeURIComponent(id))) return;
  // That chat open further down (a profile or a sheet opened from it): back to it, never a second copy on top that
  // Back then leaves for the page over the first (Dec 15 sweep). Not past anything half-written: that stays, as before.
  if (page === 'messages' && id && front && !holdsWords(front.path) && backToPage(isChatOf(decodeURIComponent(id)), nothingHalfWritten)) {
    noteOpened();
    return;
  }
  if (page === 'post' && id) {
    const postId = decodeURIComponent(id);
    // On it already, in a reel or on somebody's posts; or its own page, still loading or saying it has gone.
    if (isPostInFront(postId) ?? !!same) return;
    noteOpened();
    if (launch) router.push(href as Href);
    else openPost(held().posts?.find((p) => p.id === postId), postId);
    return;
  }
  if (same) {
    if (look) tellPage(pageKey(href), look);
    else if (Object.keys(same).length) router.setParams(same);
    return;
  }
  noteOpened();
  // A court on the map: back to that map when it is open just beneath (courtLink).
  if (path === MAP && params.court && !params.hit && params.lat && params.lng && Number.isFinite(Number(params.lat)) && Number.isFinite(Number(params.lng))) {
    showCourtOnMap({ ...(params.court === 'near' ? {} : { id: params.court }), name: params.name || COURT, lat: Number(params.lat), lng: Number(params.lng) });
    return;
  }
  const show = () => {
    if (look) leaveWord(pageKey(href), look);
    router.push(href as Href);
  };
  // The tap that opened the app: what it is about first, its comments over it (Back: the post, then the app).
  const first = launch ? underIt(href) : null;
  if (!first) { show(); return; }
  router.push(first as Href);
  // Only over that page: never once you have gone back, nor over the sign-in or the terms the app had to show first.
  setTimeout(() => { if (pageInFront()?.path === readHref(first).path) show(); }, UNDER_MS);
}

/** What a court is called when nobody has its name. */
const COURT = 'Tennis courts';

/** To a tab of the app, closing what is open over it. */
function toTab(path: string) {
  // From setup there is no app to go to yet: it opens by itself once setup is done.
  if (openedFromSetup()) return;
  noteOpened();
  if (!pagesOpen().some((p) => holdsWords(p.path))) { if (path === '/') goHome(); else goToStart(); return; }
  // Something half-written is open over the tabs. Community's players and open hits are on the map too, which opens on top.
  if (path !== '/') { open({ href: MAP }); return; }
  confirm({ title: 'Discard changes?', confirmLabel: 'Discard', cancelLabel: 'Keep editing', destructive: true, onConfirm: goHome });
}

/** The map on a court known by its id: where it is comes from the courts already here (the ones you follow, the ones lit up), else from the server. Not found: `otherwise`. */
async function openCourt(court: { id: ID; name?: string }, otherwise: string) {
  const { followedCourts, courtRings } = held();
  const show = (at: { name?: string | null; lat: number; lng: number }) => open({ href: toCourt({ id: court.id, name: at.name || court.name || COURT, lat: at.lat, lng: at.lng }) });
  const here = followedCourts?.find((c) => c.courtId === court.id) ?? courtRings?.find((c) => c.courtId === court.id);
  if (here) { show(here); return; }
  const mine = { id: court.id, since: Date.now() };
  asking = mine;
  const [tapped, from] = [tap, pageInFront()?.path];
  const spot = isSupabaseConfigured ? await remote.fetchCourtSpot(court.id).catch(() => null) : null;
  if (asking === mine) asking = null;
  // Something else was tapped since, or you are on another page by now: the map never opens on top of that.
  if (tap !== tapped || pageInFront()?.path !== from) return;
  if (spot) show(spot);
  else open({ href: otherwise });
}
