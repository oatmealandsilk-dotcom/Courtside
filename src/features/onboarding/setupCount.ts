import { useEffect } from 'react';

import { useAutoLog } from '@/features/activity/autoLog';
import { peekShareTarget } from '@/features/invite/referral';
import { TERMS_VERSION } from '@/lib/legal';
import { useApp } from '@/store/AppContext';
import { CREW_STEP } from '@/features/crew/crew';
import { COURT_SETUP } from '@/features/onboarding/court/switch';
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
export type SetupPage = 'birthday' | 'agree' | 'court' | 'about' | 'level' | 'game' | 'photo' | 'look' | 'auto-log' | 'first-move' | 'crew' | 'three';

/** The pages shown so far in this run of setup (cleared when the app restarts). */
const passed = new Set<SetupPage>();

export interface SetupCount { index: number; total: number }

/**
 * Where this page sits in setup ("Step 3 of 6"), or null when the page was
 * opened outside the first run (the birthday from Settings, new terms for a
 * set-up account, the profile's "finish setting up"): then no count shows.
 */
export function useSetupCount(page: SetupPage, inSetup: boolean): SetupCount | null {
  const { currentUser, currentUserId, termsVersion, onboardingComplete, posts, questions, answers } = useApp();
  const auto = useAutoLog();
  useEffect(() => { if (inSetup) passed.add(page); }, [page, inSetup]);
  // About you and Your game are setup whenever they open as it; the pages around them
  // count only on the way into the app (the gates while About you is still ahead, the
  // last two once it has been passed).
  const throughSetup = page === 'court' || page === 'about' || page === 'level' || page === 'game' || !onboardingComplete || passed.has('about');
  if (!inSetup || !throughSetup) return null;
  const here = (p: SetupPage) => p === page || passed.has(p);
  const hasPosted = !!currentUserId && (posts.some((p) => p.authorId === currentUserId && !p.autoLogged) || questions.some((q) => q.authorId === currentUserId) || answers.some((a) => a.authorId === currentUserId));
  // The automatic-logging page steps past itself when there is nothing to connect, or it is already connected.
  const autoOffer = !auto.connected && !(auto.known && !auto.apple && !auto.whoop);
  // Someone who has posted, or joined from a shared link, goes straight into the app after Your game.
  const afterSetup = !hasPosted && !peekShareTarget();
  const pages: SetupPage[] = [];
  if (here('birthday') || (!onboardingComplete && !!currentUser && !currentUser.ageGroup && !currentUser.birthdaySkipped && !passed.has('agree'))) pages.push('birthday');
  // On the court (COURT_SETUP) the birthday page has the terms' tick, so the rules' own page is not met after it.
  if (here('agree') || (!(COURT_SETUP && pages.length) && !onboardingComplete && termsVersion !== undefined && termsVersion !== TERMS_VERSION)) pages.push('agree');
  // On the court, one question a page: the surface, who you are, your level, how you hit it.
  if (COURT_SETUP) pages.push('court', 'about', 'level', 'game');
  else pages.push('about', 'game');
  // The photo page (Dec 22): opens only for someone with no photo yet, on the way to the pages after it.
  if (here('photo') || (afterSetup && !currentUser?.avatarUrl && !passed.has('auto-log') && !passed.has('first-move') && page !== 'auto-log' && page !== 'first-move')) pages.push('photo');
  // Pick your look (Dec 23): after the photo, for everyone on the way to the pages after it.
  if (here('look') || (afterSetup && !passed.has('auto-log') && !passed.has('first-move') && page !== 'auto-log' && page !== 'first-move')) pages.push('look');
  if (here('auto-log') || (afterSetup && autoOffer && !passed.has('first-move') && page !== 'first-move' && page !== 'crew')) pages.push('auto-log');
  if (here('first-move') || afterSetup) pages.push('first-move');
  // Start your crew (Dec 23 experiment): the last page, after People you may know.
  if (here('crew') || (afterSetup && CREW_STEP)) pages.push('crew');
  // Three to get in (Dec 25): after the rest, so People you may know is not called the last page. It draws no count itself.
  if (afterSetup && threeAsks(currentUser)) pages.push('three');
  const index = pages.indexOf(page);
  return index < 0 ? null : { index, total: pages.length };
}
