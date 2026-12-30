import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { notKnownAdult } from '@/features/players/age';
import { isSupabaseConfigured } from '@/lib/supabase';
import { troubleAt } from '@/lib/toast';
import { useApp } from '@/store/AppContext';
import { happyMoment, newAccount, rateLook, troubledLately, type RateLook } from './moments';
import { askForRating, canAskForRating } from './rateApp';

/** What arrives in the first stretch after the app has loaded is what was already there (a saved copy, then the server's). */
const SETTLE_MS = 15_000;
/** After the moment, a beat for the sheet to close and the page to settle. */
const PAUSE_MS = 2_000;
/** A moment that has not reached a calm page by now has passed. */
const STALE_MS = 2 * 60_000;

/**
 * When to ask for a rating (Oct 5, build 15; rateApp.ts asks). Mounted once,
 * in AppShell. A happy moment (moments.ts, Dec 17, owner: "Ask a good
 * moments not forced") is one that has just happened:
 *
 * - a session you just logged, once your log holds 2 or more,
 * - a new like or comment from someone else on one of your posts (the first counts),
 * - someone joining a hit you scheduled, or
 * - your streak reaching 3 days.
 *
 * Then, once a calm page is in front (`calm`: past sign-up, the tutorial,
 * the splash and the curtain, and on one of the four tabs or Your
 * sessions, never a page where someone may be typing), a two-second
 * pause, and the phone's own rating box. Never while setting up
 * (onboardingComplete), never in an account's first day, never within a
 * minute of something going wrong (an error toast), never in a browser or
 * on a build without the box, and only for players known to be adults:
 * nothing in Apple's or Google's rules forbids asking a teen, but CourtSide
 * keeps teens out of every unprompted ask. At most once per open of the
 * app, and once in 60 days on a phone (rateApp.ts); Apple adds its own
 * three-a-year limit on top.
 */
export function useRatePrompt({ calm }: { calm: boolean }) {
  const app = useApp();
  const { currentUserId, currentUser, onboardingComplete, remoteLoaded } = app;
  const [able] = useState(canAskForRating);
  // What a happy moment is found in: read only where the box can be shown (never in a browser), as the app's shell asks this.
  const posts = able ? app.yourPosts : null, sessions = able ? app.sessions : null, comments = able ? app.comments : null;
  const stories = able ? app.stories : null, hitRequests = able ? app.hitRequests : null;
  const loaded = !!currentUserId && onboardingComplete && (remoteLoaded || !isSupabaseConfigured);
  const teen = !!currentUser && notKnownAdult(currentUser);
  const joinedAt = currentUser?.joinedAt;
  const asked = useRef(false);
  // What the last look saw of your things (moments.ts), whose they were, and since when this account's looks run.
  const seen = useRef<{ user: string; since: number; look: RateLook } | null>(null);
  // When the last happy moment was (0: none waiting).
  const [moment, setMoment] = useState(0);

  useEffect(() => {
    if (!posts || !sessions || !comments || !stories || !hitRequests || !loaded || !currentUserId || asked.current) return;
    const now = Date.now();
    const look = rateLook(currentUserId, { sessions, posts, comments, stories, hitRequests }, new Date(now));
    const was = seen.current;
    seen.current = { user: currentUserId, since: was?.user === currentUserId ? was.since : now, look };
    if (!was || was.user !== currentUserId || now - was.since < SETTLE_MS) return;
    if (happyMoment(was.look, look, now)) setMoment(now);
  }, [loaded, currentUserId, sessions, posts, comments, stories, hitRequests]);

  useEffect(() => {
    if (!moment || asked.current || !calm || !loaded) return undefined;
    // Never for a teen, never in an account's first day, never a moment that has passed, never right after something went wrong.
    if (teen || newAccount(joinedAt) || Date.now() - moment > STALE_MS || troubledLately(troubleAt())) { setMoment(0); return undefined; }
    const timer = setTimeout(() => {
      // Only with the app in front: Apple's box needs a window to show in.
      if (AppState.currentState !== 'active') return;
      // Something that went wrong during the pause ends the moment too.
      if (troubledLately(troubleAt())) { setMoment(0); return; }
      asked.current = true;
      setMoment(0);
      void askForRating();
    }, PAUSE_MS);
    return () => clearTimeout(timer);
  }, [moment, calm, loaded, teen, joinedAt]);
}
