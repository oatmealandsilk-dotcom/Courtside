import { useSyncExternalStore } from 'react';

import { isSupabaseConfigured } from '@/lib/supabase';
import { useApp } from '@/store/AppContext';

/**
 * The buttons at the foot of the map's court card, three ways to make Schedule a hit the main one (Dec 17, owner,
 * circling Directions, Find someone to play and Post on Wakefield Middle School: "This part does not highlight schedule
 * a hit enough. Let's walk through what is most important and most beneficial to or app and the button sizes and
 * layout can be adjusted"). Pictures: ~/Desktop/CourtSide-Court-Actions-Dec17/options.png.
 *
 * What matters most, in order: Schedule a hit here (an open hit others can join, the app's growth loop; today's "Find
 * someone to play", which already opens the Ready to go sheet with this court), I'm playing here (lights the court,
 * friends' alerts), Post, then Directions (the phone's own maps app does that one).
 *
 * - 'today': Directions filled, Find someone to play and Post outlined, I'm playing here a wide tinted row above them.
 * - 'A' One main button: "Schedule a hit here" filled across the card; under it I'm playing here and Post, the same
 *   width each, and Directions as a round car button at that row's end. (Up by the heart and Send it pushed a long
 *   court name to "Juniper Community…" at a bigger Text Size, so it stays down here and the name row is today's.)
 * - 'B' Two big: Schedule a hit here (filled) and I'm playing here (tinted) side by side; Directions and Post small
 *   round buttons with their word, on a quiet line under them.
 * - 'C' Main button and a row of three: Schedule a hit here filled across the card; under it I'm playing here, Post and
 *   Directions as three round buttons with their word underneath.
 *
 * The name row (heart, Send, Close) and everything above the buttons stay as they are in every look.
 *
 * In every look, "You're here · till 6:30pm · Leave" (and the line saying why it is not on offer) stays the wide row it
 * is today, above the buttons: once you're here, I'm playing here is said, not a button.
 */
export type CourtActionsLook = 'today' | 'A' | 'B' | 'C';

/** Which look ships. Dec 17, owner: "B two main buttons is good". Undo: 'today'. */
export const COURT_ACTIONS_LOOK = 'B' as CourtActionsLook;

/** Who gets COURT_ACTIONS_LOOK: admin accounts first (the owner's phone), or everyone. */
export const COURT_ACTIONS_FOR = 'everyone' as 'admins' | 'everyone';

/*
 * The simulator's pictures (simDriver, demo builds only): "courtactions look=A" shows that look until the app closes.
 * Nothing sets it anywhere else.
 */
let forced: CourtActionsLook | null = null;
const listeners = new Set<() => void>();
const readForced = () => forced;
const subscribeForced = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };
export function forceCourtActionsLook(look: CourtActionsLook | null) {
  if (isSupabaseConfigured || forced === look) return;
  forced = look;
  listeners.forEach((fn) => fn());
}

/** The court card's buttons for this person. */
export function useCourtActionsLook(): CourtActionsLook {
  const { currentUser } = useApp();
  const asked = useSyncExternalStore(subscribeForced, readForced, readForced);
  if (asked) return asked;
  if (COURT_ACTIONS_LOOK === 'today') return 'today';
  return COURT_ACTIONS_FOR === 'everyone' || currentUser?.isAdmin ? COURT_ACTIONS_LOOK : 'today';
}
