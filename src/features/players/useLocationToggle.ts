import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { AppState, Platform } from 'react-native';
import type { ID, MapVisibility } from '@/data/types';
import * as haptics from '@/lib/haptics';
import { useApp } from '@/store/AppContext';
import { show as showToast } from '@/lib/toast';
import { confirm } from '@/lib/confirm';
import { pageInFront, useStillInFront } from '@/lib/goBack';
import { noteDeclined } from '@/features/players/noOneReask';
import { askWhoSeesYou, dismissHideTip, onTeenMap, saidYes, showHideTip, type TipSpot } from '@/features/players/mapPrivacy';
import { liveCheckIn } from '@/features/players/checkIn';
import { lightUpCourtHere, litLine, litSpan, litTill } from '@/features/places/lightUp';
import { useOpenClock } from '@/features/players/useOpenClock';
import { learned } from '@/features/tips/tips';
import { afterLanding, swoopAsks, swoopFinding, swoopFound } from '@/features/players/checkInZoom';
import type { LatLng } from '@/features/players/positions';
import { appleLocationFirst, isRoughFix, locationAllowed, preciseHow } from '@/lib/geo';
import { seenOnMap, seenWords } from '@/features/players/mapPeople';
import { askForAlertsAt } from '@/features/push/alertsWhy';

/**
 * Location on this phone (Settings, "Use my location"): where you are, for
 * the courts near you and where the map opens. Since migration 189 it is
 * never sent anywhere on its own; only Check in (useCheckIn) shares a spot.
 * Turning it on asks the device, which can take a few seconds or be
 * refused; "Finding you…" while it asks, and a refusal is said out loud.
 * Turning it off also checks you out.
 */
export function useLocationToggle() {
  const { locationEnabled, actions } = useApp();
  const [locating, setLocating] = useState(false);

  const toggleNow = async () => {
    if (locating) return;
    if (locationEnabled) { void actions.setLocationEnabled(false); return; }
    setLocating(true);
    try {
      const problem = await actions.setLocationEnabled(true);
      if (problem) showToast({ title: 'Location is still off', body: problem, icon: 'navigate-outline' });
    } finally {
      setLocating(false);
    }
  };

  // One function for the life of the screen that always runs the latest toggle, so a row handed it
  // (UpToday, memoised) is not redrawn on every render of its page.
  const toggleRef = useRef(toggleNow);
  toggleRef.current = toggleNow;
  const toggle = useCallback(() => toggleRef.current(), []);

  return { locationOn: locationEnabled, locating, toggle };
}

/** What the Up to hit button shows and does (MapTopBar, the Find Players card). */
export interface CheckInControl {
  /** Lit up right now. */
  on: boolean;
  /** Asking the phone where it is, or the server. */
  busy: boolean;
  /** "till 10pm" (how long a light-up now would last, or how long yours still does). */
  span: string;
  /** When yours ends, while you are up to hit. */
  until: string | null;
  /** Counts the taps that could not put you up (location refused, the server said no): each one shakes the button once. */
  failed: number;
  press: () => void;
}

/**
 * How long the "Up to hit · till 10pm" toast waits after you are up, so the button's own moment
 * (UpToHit: the green sweeping in, the tick, the arrow's bounce, your pin landing, about 400 ms) is
 * seen first, before the toast slides in over the top of the map (Oct 28, owner: "be more gratifying").
 */
const TOAST_AFTER_MS = 450;
/**
 * And "Couldn't put you up to hit" waits out the button's shake (UpToHit, 280 ms): on the full map the toast
 * comes down over the round arrow, which would hide the shake (the warning tap on the hand comes at once).
 */
const FAIL_TOAST_AFTER_MS = 280;

/** What the check-in zoom (checkInZoom) hears from a tap of Up to hit, when it is on for you. */
export interface CheckInZoomHooks {
  /**
   * Told where you are the moment you are up (never before both questions, never on a refusal or a failure, never on
   * turning it off); true when it opened the full map (the tip then points at the full map's round arrow).
   */
  up: (at: LatLng) => boolean;
  /**
   * You said yes to "Who can see you on the map?" (or had before) and finding you starts: the card asks for the streets
   * of the full map's first view ahead (its own town, the one it shows: nothing of where you are), so it draws sooner.
   */
  finding?: () => void;
  /**
   * You said yes to "Who can see you on the map?" and the phone to its own question (or both had before), and it is
   * finding you now: the card readies its grow (mapGrow's pictures, taken while you wait). Never before both.
   */
  allowed?: () => void;
  /** The tap is over, however it went: anything readied and not used is let go. */
  over?: () => void;
  /**
   * The check-in zoom starts from where the phone already is (v8, the iPhone): the button goes on the moment the finger
   * lifts, as with the zoom off, for someone who has said yes to both questions before.
   */
  instant?: boolean;
  /** Where the phone already is (a reading under 2 minutes old), the moment it is known: the zoom may start from there. */
  early?: (at: LatLng) => void;
  /** The new reading, the moment it is in, before the server is told: the zoom starts there, or lands there instead. */
  read?: (at: LatLng) => void;
  /** It could not put you up after all (the server said no, or no reading came): a zoom under way stops. */
  failed?: () => void;
  /** The zoom's own arrival, for the toast and the one tip to wait for (null: none under way). */
  landed?: () => Promise<void> | null;
}

/**
 * Whose Up to hit is still being answered (the phone finding you, or the server), tapped anywhere but on the full map
 * itself: the check-in zoom opens the full map from the card, and it takes over a second or two after the tap. An answer
 * slower than that showed its round arrow empty and your pin "Hidden" until it came, as if it had switched itself off.
 */
let answering: ID | null = null;
const answeringSubs = new Set<() => void>();
const setAnswering = (who: ID | null) => { if (answering === who) return; answering = who; answeringSubs.forEach((fn) => fn()); };
const subscribeAnswering = (fn: () => void) => { answeringSubs.add(fn); return () => { answeringSubs.delete(fn); }; };

/**
 * Check in (migration 189, Apple 5.1.2(i)): the only way your spot is ever
 * shared. A tap reads the phone's location once and shows your pin to
 * friends who follow each other with you until 10pm (2 hours after 8pm);
 * then it goes by itself. Tapped again: Check out, gone at once. The first
 * time, "Who can see you on the map?" comes first (yes, or Not now: then
 * nothing happens), then the phone's own prompt. On an iPhone or iPad whose
 * Location was never asked, Apple's own prompt comes first instead, straight
 * from the tap, and the question after it (Apple 5.1.1(iv), Nov 12: no card
 * with Not now before Apple's prompt). `where` says which button the
 * one tip after the first check-in points at. In the full map ('map') the
 * button is the round arrow, which also reads as "find me": after the first
 * time a one-line question comes first (Oct 27 audit #11), so a tap meant to
 * recentre never shows you to anyone.
 *
 * `zoom`: the check-in zoom (checkInZoom), when it is on for you (CheckInZoomHooks).
 */
export function useCheckIn(where: TipSpot = 'card', zoom?: CheckInZoomHooks): CheckInControl {
  const { actions, mapVisibility, lastSeen, currentUserId, currentUser, courtFacts } = useApp();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(0);
  // Each tap's turn: a toast still waiting says nothing once a later tap (Up to hit off again) has come.
  const turn = useRef(0);
  // The latest, read when you are up (seconds after the tap, maybe).
  const inFront = useStillInFront();
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;
  const mine = currentUserId ? lastSeen[currentUserId]?.until : undefined;
  // Looks again the moment your check-in ends, so the button says Check in again by itself.
  const now = useOpenClock(mine ? [mine] : []);
  const until = liveCheckIn(lastSeen, currentUserId, now);
  // Instant (Oct 28, owner: "there is a lag when I click the up to hit button too. Should instantanious"): for someone
  // who has said yes to both questions before (who can see you, and the phone's own), the button is on the moment the
  // finger lifts, its green and tick running at once, while the phone finds you and the server is told behind it. If
  // that fails it goes back off, with the shake and the toast. The first time stays as it was: nothing is on before
  // both yeses. Whether the phone already allows it is looked up quietly ahead of the tap (never a prompt).
  const [instantOn, setInstantOn] = useState(false);
  const allowed = useRef(false);
  // While Apple's own location question is up (iPhone, never asked): a second tap starts nothing more.
  const askingApple = useRef(false);
  // The full map only: a tap on the card whose answer is still on the way (`answering`) counts as on here too.
  const waiting = useSyncExternalStore(subscribeAnswering, () => where === 'map' && !!currentUserId && answering === currentUserId, () => false);
  const yes = saidYes(mapVisibility);
  useEffect(() => {
    if (!yes) { allowed.current = false; return undefined; }
    let live = true;
    const look = () => { void locationAllowed().then((ok) => { if (live) allowed.current = ok; }); };
    look();
    // Looked at again whenever the app comes back: a permission taken away in Settings (or an "Allow Once" run out)
    // must not light the button before the phone's own prompt says yes again.
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') { allowed.current = false; look(); } });
    return () => { live = false; sub.remove(); };
  }, [yes]);

  const pressNow = async () => {
    if (busy || askingApple.current || waiting) return;
    const tap = ++turn.current;
    dismissHideTip();
    // Tapped once: Up to hit's tip (upToHitTip) has nothing left to tell them.
    learned('up-to-hit');
    if (until) { await actions.checkOutOfMap(); return; }
    // An iPhone or iPad whose Location was never asked (Apple 5.1.1(iv), Nov 12): Apple's own location question straight
    // after the tap, before "Who can see you on the map?" or "Up to hit?" (both have Not now). Allowed: on as before, that
    // card next, and nothing is shared without its yes. Refused: the shake and the toast a refusal always gets, nothing
    // else. Already allowed (looked up quietly ahead of the tap): nothing to ask, so the instant button keeps its speed.
    if (Platform.OS === 'ios' && !allowed.current) {
      askingApple.current = true;
      let apple: 'granted' | 'denied' | null = null;
      try { apple = await appleLocationFirst(); } finally { askingApple.current = false; }
      if (apple === 'denied') {
        setFailed((n) => n + 1);
        haptics.reject();
        setTimeout(() => { if (turn.current === tap) showToast({ title: 'Couldn’t put you up to hit', body: 'Location is blocked in your phone’s Settings.', icon: 'navigate-outline' }); }, FAIL_TOAST_AFTER_MS);
        return;
      }
    }
    let first = false;
    if (!saidYes(mapVisibility)) {
      // Not now, or closed: nothing is shared, and it asks again next time.
      const chose = await askWhoSeesYou('first', 'uth');
      // Said no for now: the re-ask (noOneReask) may come back to it, much later.
      if (!saidYes(chose)) { if (chose !== 'none') noteDeclined(currentUserId); return; }
      first = true;
    } else if (where === 'map') {
      // The round arrow: "Up to hit?" first, every time (the first time, the question above was it).
      const yes = await new Promise<boolean>((resolve) => confirm({
        title: 'Up to hit?',
        message: seenWords(`Friends who follow you back see where you are ${litSpan()}.`, `Friends who follow you back see you’re up to hit ${litSpan()}.`),
        confirmLabel: 'Up to hit',
        cancelLabel: 'Not now',
        onConfirm: () => resolve(true),
        onCancel: () => resolve(false),
      }));
      if (!yes) return;
    }
    // The zoom on: an open full map holds your pin, and stays where it is, while you are found.
    // Gone on to another page meanwhile (a slow yes to "who can see you"): you go up all the same, and the map doesn't open
    // over that page (sweep Dec 30). Not another page: the question's own, on its way out, and the full map, which the zoom
    // itself opens before the new reading is in.
    const here = () => inFront() || ['/map-visibility', '/map'].includes(pageInFront()?.path ?? '');
    const zooming = !!zoomRef.current && here();
    if (zooming) { swoopFinding(); zoomRef.current?.finding?.(); }
    // Said yes to both before: on at once. With a check-in zoom whose pictures wait for where you are (the website's), not.
    const instant = !first && allowed.current && (!zooming || !!zoomRef.current?.instant);
    if (instant) { setInstantOn(true); haptics.commit(); }
    const told = where !== 'map' && (instant || zooming);
    if (told) setAnswering(currentUserId);
    setBusy(true);
    try {
      let at: { lat: number; lng: number; accuracy?: number; area?: boolean } | null = null;
      // Both questions said yes and the phone finding you: the card readies its grow meanwhile (never before).
      const allowedNow = () => { if (turn.current === tap && here()) zoomRef.current?.allowed?.(); };
      // The check-in zoom (v8) hears where the phone already is, and the new reading, as soon as each is known.
      // Where the phone already is only once the phone has said yes before this tap (the first time, Apple's own question
      // comes first, and the zoom then starts from the new reading).
      const seen = zooming && (zoomRef.current?.early || zoomRef.current?.read) ? {
        early: allowed.current ? (a: LatLng) => { if (turn.current === tap && here()) zoomRef.current?.early?.(a); } : undefined,
        read: (a: LatLng) => { if (turn.current === tap && here()) zoomRef.current?.read?.(a); },
      } : undefined;
      const problem = await actions.checkInOnMap((fix) => { at = fix; }, zooming ? allowedNow : undefined, instant, seen);
      // Answered, yes or no: the full map goes by your own check-in from here.
      if (told) setAnswering(null);
      // It could not put you up: the button shakes once (UpToHit), the hand feels the same, and the toast says why.
      if (problem) {
        // A zoom already under way stops first (the page back as it was), so the shake is seen on the card.
        if (zooming && turn.current === tap) zoomRef.current?.failed?.();
        // Instant: back off again first (the green going back out), so the shake reads as "that didn't take".
        if (instant) setInstantOn(false);
        if (problem.startsWith('Location is blocked')) allowed.current = false;
        setFailed((n) => n + 1);
        haptics.reject();
        setTimeout(() => { if (turn.current === tap) showToast({ title: 'Couldn’t put you up to hit', body: problem, icon: 'navigate-outline', /* What to change in the phone's Settings is read whole. */ long: problem === preciseHow() }); }, FAIL_TOAST_AFTER_MS);
        return;
      }
      allowed.current = true;
      const upAt = Date.now();
      const spot = at as { lat: number; lng: number; accuracy?: number; area?: boolean } | null;
      // The check-in zoom: the full map swoops down to you (opening first, from the card).
      const asks = swoopAsks();
      const opened = spot && turn.current === tap && zooming && here() ? zoomRef.current?.up(spot) ?? false : false;
      // A swoop set off: the toast and the one tip wait for your pin to land, so nothing slides in over the top mid-swoop.
      // Listened for now, before the court below is looked up: a short swoop can land first. The iPhone's zoom (v8) says
      // when it has arrived itself.
      const own = opened ? zoomRef.current?.landed?.() ?? null : null;
      const landing = own ?? (swoopAsks() !== asks ? new Promise<void>((done) => afterLanding(done)) : null);
      // Standing at a court: it lights up too, from this same tap (courts lighting up, admins first). Never from a rough
      // spot, which can't tell which court you are at.
      const lit = spot && !isRoughFix(spot) ? await lightUpCourtHere(spot, { me: currentUser, accessOf: (id) => courtFacts[id]?.access, checkIn: actions.checkInAtCourt }) : null;
      // People on the map off (mapPeople): a court shows others only a count, once 2 or more are there (court-now's own words),
      // so "Rowena Courts shows you’re here too" is not true then. The note says what it says anywhere else.
      const court = seenOnMap ? lit : null;
      // The phone only knew about where you are: friends see that area, and the note says so.
      const area = seenOnMap && !!spot?.area;
      const say = () => {
        if (turn.current !== tap) return;
        const span = litSpan();
        showToast({
          title: litLine(span),
          body: court ? `${court} shows you’re here too.` : area ? 'Friends who follow you back see your rough area on the map.' : seenWords('Friends who follow you back can see you on the map.', 'Friends who follow you back see you’re up to hit.'),
          // The one-line look's words, should he pick it (theme/look TOAST_LOOK): "Up to hit till 10pm · friends can see you".
          line: court ? `Up to hit ${span} · ${court} shows you too` : area ? `Up to hit ${span} · friends see your rough area` : `Up to hit ${span} · friends can see you`,
          about: 'up-to-hit',
          icon: 'checkmark-circle-outline',
        });
        // Up to hit went through: a moment alerts plainly help (the "why turn on alerts" card). Asked for with this note, so
        // the card comes once the note has gone, never over the zoom while it is still on its way down to you.
        void askForAlertsAt('up-to-hit');
      };
      const tip = () => { if (first) void showHideTip(opened ? 'map' : where); };
      if (landing) {
        void landing.then(() => { setTimeout(say, TOAST_AFTER_MS); tip(); });
        return;
      }
      const wait = TOAST_AFTER_MS - (Date.now() - upAt);
      if (wait > 0) setTimeout(say, wait);
      else say();
      tip();
    } finally {
      if (zooming) { swoopFound(); zoomRef.current?.over?.(); }
      // Up for real by now (your own check-in says so), or back off after a failure.
      setInstantOn(false);
      if (told) setAnswering(null);
      setBusy(false);
    }
  };
  const ref = useRef(pressNow);
  ref.current = pressNow;
  const press = useCallback(() => { void ref.current(); }, []);

  return { on: !!until || instantOn || waiting, busy, span: until ? litTill(until) : litSpan(), until, failed, press };
}

/** That same question, for whatever turns someone's ring on (useOpenToHitToggle; "When are you free?" too). False: closed with no answer, so it stays off. */
export function useMayRing(): () => Promise<boolean> {
  const { mapLive, mapVisibility, currentUser, teenMap } = useApp();
  return async () => !(mapLive === true && mapVisibility === null && onTeenMap(currentUser, teenMap)) || !!(await askWhoSeesYou('first', 'teenOpen'));
}

/**
 * The "Open to hit today" switch (the Open to hit row, your card on the map).
 * Someone not known to be an adult who has never said who can see them on
 * the map (migration 78) gets the same question first, with its short
 * notice, so their ring is never shared before they choose; closed without
 * an answer, the switch stays off. Everyone else: straight through.
 * `edit`: Save in the hold-to-edit sheet, which turns the ring on until the
 * time picked, with the distance picked (the same question first). Resolves
 * false when the ring did not go on.
 */
export function useOpenToHitToggle() {
  const { actions } = useApp();
  const mayRing = useMayRing();
  const now = async (on: boolean, edit?: { until: string; miles: number | null }): Promise<boolean> => {
    if (on && !(await mayRing())) return false;
    if (on && edit) actions.editOpenToHit(edit.until, edit.miles);
    else actions.setOpenToHit(on);
    return true;
  };
  // The same function every render, always running the latest closure (see toggle above).
  const ref = useRef(now);
  ref.current = now;
  return useCallback((on: boolean, edit?: { until: string; miles: number | null }) => ref.current(on, edit), []);
}
