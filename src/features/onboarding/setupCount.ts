import { useEffect } from 'react';

import { useAutoLog } from '@/features/activity/autoLog';
import { peekShareTarget } from '@/features/invite/referral';
import { DAY_ONE } from '@/features/dayOne/dayOne';
import { TERMS_VERSION } from '@/lib/legal';
import { useApp } from '@/store/AppContext';
import { ASK_PAGES } from '@/features/onboarding/ask/switch';
import { useAsksUsername } from '@/features/onboarding/asksUsername';
import { threeAsks } from '@/features/three/three';

/*
 * One honest step count across all of setup (Oct 20 sweep: setup said
 * "2 / 2" and Finish, then showed up to four more pages). The pages a new
 * player can meet, in order: the birthday, the guidelines, About you, Your
 * game, Log your tennis automatically, People you may know. Only the ones
 * this player will really see are counted: a page already passed is
 * remembered for the rest of this run, and a page still ahead is counted
 * only when its own rule says it will open (the same rules the pages use to
 * open or step past themselves).
 */
export type SetupPage = 'birthday' | 'agree' | 'court' | 'about' | 'town' | 'level' | 'game' | 'username' | 'photo' | 'look' | 'auto-log' | 'first-move' | 'three';

/** The pages shown so far in this run of setup (cleared when the app restarts). */
const passed = new Set<SetupPage>();

export interface SetupCount { index: number; total: number }

/**
 * Where this page sits in setup ("Step 3 of 6"), or null when the page was
 * opened outside the first run (the birthday from Settings, new terms for a
 * set-up account, the profile's "finish setting up"): then no count shows.
 * `seen` false: a page that may step straight past itself, before it has anything to show; it is not counted as passed.
 */
export function useSetupCount(page: SetupPage, inSetup: boolean, seen = true): SetupCount | null {
  const { currentUser, currentUserId, termsVersion, onboardingComplete, posts, questions, answers } = useApp();
  const auto = useAutoLog();
  const asksUsername = useAsksUsername();
  useEffect(() => { if (inSetup && seen) passed.add(page); }, [page, inSetup, seen]);
  // About you and Your game are setup whenever they open as it; the pages around them
  // count only on the way into the app (the gates while About you is still ahead, the
  // last two once it has been passed).
  const throughSetup = page === 'court' || page === 'about' || page === 'town' || page === 'level' || page === 'game' || !onboardingComplete || passed.has('about');
  if (!inSetup || !throughSetup) return null;
  const here = (p: SetupPage) => p === page || passed.has(p);
  const hasPosted = !!currentUserId && (posts.some((p) => p.authorId === currentUserId && !p.autoLogged) || questions.some((q) => q.authorId === currentUserId) || answers.some((a) => a.authorId === currentUserId));
  // The automatic-logging page steps past itself when there is nothing to connect, or it is already connected.
  const autoOffer = !auto.connected && !(auto.known && !auto.apple && !auto.whoop);
  // Someone who has posted, or joined from a shared link, goes straight into the app after Your game.
  const afterSetup = !hasPosted && !peekShareTarget();
  const pages: SetupPage[] = [];
  if (here('birthday') || (!onboardingComplete && !!currentUser && !currentUser.ageGroup && !currentUser.birthdaySkipped && !passed.has('agree'))) pages.push('birthday');
  // One question a page (ASK_PAGES) the birthday page has the terms' tick, so the rules' own page is not met after it.
  if (here('agree') || (!(ASK_PAGES && pages.length) && !onboardingComplete && termsVersion !== undefined && termsVersion !== TERMS_VERSION)) pages.push('agree');
  // One question a page: your court, your name, your town on the map, your level, how you hit it.
  if (ASK_PAGES) pages.push('court', 'about', 'town', 'level', 'game');
  else pages.push('about', 'game');
  // Your username (Dec 31): only for someone it was made up for, on the way to the photo.
  if (here('username') || (afterSetup && asksUsername && !(['photo', 'look', 'auto-log', 'first-move'] as const).some(here))) pages.push('username');
  // The photo page (Dec 22): opens only for someone with no photo yet, on the way to the pages after it.
  if (here('photo') || (afterSetup && !currentUser?.avatarUrl && !passed.has('auto-log') && !passed.has('first-move') && page !== 'auto-log' && page !== 'first-move')) pages.push('photo');
  // Pick your look (Dec 23): after the photo, for everyone on the way to the pages after it.
  if (here('look') || (afterSetup && !passed.has('auto-log') && !passed.has('first-move') && page !== 'auto-log' && page !== 'first-move')) pages.push('look');
  if (here('auto-log') || (afterSetup && autoOffer && !passed.has('first-move') && page !== 'first-move')) pages.push('auto-log');
  // (With the first day's question, DAY_ONE, it steps past itself.)
  if (!DAY_ONE && (here('first-move') || afterSetup)) pages.push('first-move');
  // Three to get in (Dec 25): after the rest, so People you may know is not called the last page. It draws no count itself.
  if (afterSetup && threeAsks(currentUser)) pages.push('three');
  const index = pages.indexOf(page);
  return index < 0 ? null : { index, total: pages.length };
}
