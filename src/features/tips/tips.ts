import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState, useSyncExternalStore } from 'react';

import { isDesktopBrowser } from '@/lib/browserDevice';
import { DISCOVER } from '@/features/community/communityMapLook';
import { DISCOVER_FEED } from '@/features/feed/webNewFeed';
import { seenWords } from '@/features/players/mapPeople';

/*
 * Just-in-time tips (Oct 4, owner): a small bubble the first time someone
 * reaches a thing they would not find on their own. Each tip shows once;
 * doing the thing first counts as knowing it, and that tip never shows. At
 * most one tip per visit to the app, never stacked.
 */
export type TipKey = 'map-who-sees' | 'activities' | 'double-tap' | 'see-stats' | 'share-session' | 'hold-to-record' | 'who-liked' | 'chat-times' | 'hold-to-edit' | 'ask-coach' | 'messages' | 'join-hit' | 'hit-posted' | 'theme' | 'feed-windows' | 'up-to-hit' | 'no-one-reask';

export const TIP_WORDS: Record<TipKey, string> = {
  'map-who-sees': 'Tap Up to hit to show friends where you are, till 10:00pm.',
  activities: 'Your friends’ matches and practices show up here.',
  'double-tap': 'Double-tap a clip to like it.',
  'see-stats': 'Tap for the full stats.',
  'share-session': 'Share it like Strava: your stats as a story.',
  'hold-to-record': 'Hold the mic to record a voice note.',
  'who-liked': 'Tap the number to see who liked it.',
  'chat-times': 'Swipe left to see when each message was sent.',
  // The first tap on your own ring in Community's Open to hit row (Oct 5, owner).
  'hold-to-edit': 'Hold to edit your time and distance.',
  // Were tips 5 and 6 of the first-run tutorial; now each shows the first time
  // a new player opens that place (Oct 5, owner: "Do all"). See forNewPlayer.
  // Never "free": the heading beside the box already says it. Public, because
  // asking is (the note under the box says so too).
  'ask-coach': 'Ask a coach anything. Questions here are public.',
  // The paper plane is on every tab's header, so not "live here".
  messages: 'Tap the paper plane for your chats. The bell shows your alerts.',
  // Hits (Oct 7, audit item 3): the first open hit card someone else posted
  // that comes into view, pointing at its I'm in; and on your own hit, right
  // after you post your first one, pointing at "No one in yet".
  'join-hit': 'Tap I’m in to join. You get a chat to sort the details.',
  'hit-posted': 'We’ll tell you when someone’s in.',
  // Never shown as a bubble: Profile's ☰ wears a dot for it until the Theme page is opened (Oct 24, owner).
  theme: 'Pick a court theme.',
  // The Feed's windows (features/feed/feedWindows), pointing up at the top row; the Feed tab's hold
  // opens them too (Oct 26, owner: "Tip both").
  'feed-windows': 'Hold here or the Feed tab to see all your feeds.',
  // The Up to hit pill on the Find Players card, once, for someone who has never tapped it (upToHitTip; Oct 28, owner:
  // "give them a tip at some point to click the button"). The card says how long ("till 10:00pm", late on "for 2 hours").
  'up-to-hit': seenWords('Tap Up to hit · friends see you on the map till 10:00pm.', 'Tap Up to hit · friends see you’re up till 10:00pm.'),
  // For someone on No one (or who tapped Not now), later, with Turn on and Not now (noOneReask; Oct 28, owner:
  // "as I use it more and trust it I will want to share if prompted"). It may come again, so it is never "done".
  'no-one-reask': 'Friends can see you when you tap Up to hit · only people you both follow, till 10:00pm.',
};

/** A tip's words on this device: in a computer's browser a clip is liked with a double-click, not a double-tap. */
export function tipWords(tip: TipKey): string {
  if (tip === 'double-tap' && isDesktopBrowser()) return 'Double-click a clip to like it.';
  return TIP_WORDS[tip];
}

/** How long an account counts as new for the tips that took over from the tutorial. */
const NEW_PLAYER_DAYS = 14;

/**
 * The tips that took over from the tutorial (Ask a coach, where messages
 * live) are for new players only: someone who has been here a while has
 * already found both, and an update should not start pointing at them.
 */
export function forNewPlayer(joinedAt: string | undefined): boolean {
  const at = joinedAt ? Date.parse(joinedAt) : NaN;
  return Number.isFinite(at) && Date.now() - at < NEW_PLAYER_DAYS * 86_400_000;
}

/**
 * Kept beside the done tips (v2): Settings → Tips is Off, so a tip added
 * later never shows either.
 *
 * A save from before Oct 5 (v1) only listed the tips done, so it cannot tell
 * "turned Tips off" from "learned all eight by using the app". Chosen on
 * purpose: a v1 save reads as On, its done tips kept. Turning tips off had
 * existed for less than a day, while the players who learned every tip are
 * the most active ones, and the owner wants everyone shown "Hold to edit
 * your time and distance" the first time they tap their ring. So someone who
 * had turned tips off may see that one new tip once (closing it makes
 * Settings read Off again; turning Tips off there keeps later ones away too).
 */
const OFF_MARK = '*off';

const KEY = 'courtside.tips.done.v2';
const KEY_V1 = 'courtside.tips.done.v1';
let done = new Set<TipKey>();
let off = false;
let loaded = false;
let showing: TipKey | null = null;
let shownThisVisit = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

void AsyncStorage.getItem(KEY)
  .then(async (raw) => {
    if (raw) {
      const saved = JSON.parse(raw) as string[];
      done = new Set(saved.filter((k): k is TipKey => k in TIP_WORDS));
      off = saved.includes(OFF_MARK);
      return;
    }
    const before = await AsyncStorage.getItem(KEY_V1);
    if (!before) return;
    // On, with the tips it had done (see OFF_MARK for why).
    done = new Set((JSON.parse(before) as string[]).filter((k): k is TipKey => k in TIP_WORDS));
    save();
  })
  .catch(() => undefined)
  .finally(() => { loaded = true; emit(); });

const save = () => { void AsyncStorage.setItem(KEY, JSON.stringify([...done, ...(off ? [OFF_MARK] : [])])).catch(() => undefined); };

/** They did the thing (or closed its tip): that tip is done for good. */
export function learned(key: TipKey) {
  if (done.has(key)) return;
  done.add(key);
  if (showing === key) showing = null;
  save();
  emit();
}

const ALL_TIPS = Object.keys(TIP_WORDS) as TipKey[];

/**
 * Tips kept from anyone who had already learned every other tip (a hint for admins only, say).
 * Someone who has learned all the others reads as Tips Off in Settings, so these never show for
 * them and never turn Settings → Tips back On by being new. Empty since Oct 26: the Feed's windows
 * are for everyone, and the players who learned every tip are the most active ones, the ones the
 * owner most wants to find them ("This feature is kind of hidden"). Turning Tips off in Settings
 * still keeps every tip away, this one included (turnOffTips). Up to hit's tip (Oct 28) is late: someone
 * who has learned every other tip has found the pill too, and Settings → Tips should not turn On for it.
 */
const LATE_TIPS: ReadonlySet<TipKey> = new Set<TipKey>(['up-to-hit']);
/**
 * Tips that may come again (the No one re-ask, noOneReask, keeps its own count of when): never "done" by being
 * shown or closed (releaseTip lets go of them), never counted for Settings → Tips, and quiet only when Tips are off.
 */
const REPEAT_TIPS: ReadonlySet<TipKey> = new Set<TipKey>(['no-one-reask']);
/**
 * Tips for a place this phone no longer has (communityMapLook's DISCOVER: Discover in the Feed's place, so neither the
 * Feed's windows nor its Activities): never counted for Settings → Tips, which would otherwise never read as Off.
 */
const GONE_TIPS: ReadonlySet<TipKey> = new Set<TipKey>(DISCOVER_FEED ? ['feed-windows', 'activities'] : []);
const BASE_TIPS = ALL_TIPS.filter((k) => !LATE_TIPS.has(k) && !REPEAT_TIPS.has(k) && !GONE_TIPS.has(k));
const baseAllDone = () => BASE_TIPS.every((k) => done.has(k));
/** This tip will not show: Tips are off, it is done, or it came later than everything they had learned. */
const quiet = (key: TipKey) => off || done.has(key) || (LATE_TIPS.has(key) && baseAllDone());

/** A tip that may come again has gone (answered, or out of view): another may have the screen, it is not done. */
export function releaseTip(key: TipKey) {
  if (showing !== key) return;
  showing = null;
  emit();
}

/** Settings → Tips, when they are on: every tip counts as known, so none shows (Oct 5, owner). */
export function turnOffTips() {
  ALL_TIPS.forEach((k) => done.add(k));
  off = true;
  showing = null;
  save();
  emit();
}

/** Whether any tip can still show: Settings says On or Off from this. */
export function useTipsOn(): boolean {
  return useSyncExternalStore(subscribe, () => !off && BASE_TIPS.some((k) => !done.has(k)));
}

/** Settings → Reset tips. */
export function resetTips() {
  done = new Set();
  off = false;
  shownThisVisit = false;
  showing = null;
  save();
  emit();
}

function subscribe(l: () => void) { listeners.add(l); return () => { listeners.delete(l); }; }

/**
 * Whether this one is still waiting to be learned, once the saved state has been read (never true
 * before then, so nothing flashes up and away). For a hint that is not a bubble: the ☰'s dot for
 * Theme (Oct 24, owner: "just have a dot on the 3 lines … once they change it or go into the tab
 * the noti goes away").
 */
export function useTipWaiting(key: TipKey): boolean {
  return useSyncExternalStore(subscribe, () => loaded && !quiet(key));
}

/** Whether this tip could still show (tips are on, and it is not done): a caller with work to do before asking (watching for its card to come into view) can skip it. */
export function tipWaiting(key: TipKey): boolean {
  return !quiet(key);
}

/**
 * Whether this tip is on screen now. `ready` is the caller's own moment (the
 * thing is in view, after a short wait); the first tip to ask in a visit gets
 * it, and no other tip shows until the app is next opened.
 *
 * `answers`: the tip answers something the player has just done ("We'll tell
 * you when someone's in", the moment their first hit is up), so it may show
 * even after another tip this visit, though still never over one.
 */
export function useTip(key: TipKey, ready: boolean, answers = false): { shown: boolean; close: () => void } {
  const snapshot = useSyncExternalStore(subscribe, () => `${loaded}:${showing}:${quiet(key)}`);
  const [settled, setSettled] = useState(false);
  // A beat after the moment arrives, so the tip never jumps in mid-gesture.
  useEffect(() => {
    if (!ready) { setSettled(false); return undefined; }
    const t = setTimeout(() => setSettled(true), 900);
    return () => clearTimeout(t);
  }, [ready]);
  useEffect(() => {
    if (!settled || !loaded || quiet(key) || showing || (shownThisVisit && !answers)) return;
    showing = key;
    shownThisVisit = true;
    emit();
  }, [settled, key, snapshot, answers]);
  useEffect(() => () => { if (showing === key) { showing = null; emit(); } }, [key]);
  return { shown: showing === key && !quiet(key), close: () => learned(key) };
}

/** Whether this tip is on screen now, for something beside it (the Up to hit pill's one pulse as its tip shows); never claims it. */
export function useTipShowing(key: TipKey): boolean {
  return useSyncExternalStore(subscribe, () => showing === key && !quiet(key));
}
