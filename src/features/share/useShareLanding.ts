import { useEffect, useRef } from 'react';
import { router } from 'expo-router';

import { isStartTab } from '@/features/navigation/startTab';
import { showBirthdayToJoin, showHitAgeRefusal } from '@/features/share/hitAgeRefusal';
import { goHome } from '@/lib/goBack';
import { DISCUSSIONS_IN_FEED } from '@/features/feed/webNewFeed';
import { openDiscussions } from '@/features/navigation/discussionsTab';
import { popUp } from '@/features/notifications/whereTo';
import { CLOCK_SKEW, peekShareTarget, takeShareTarget } from '@/features/invite/referral';
import { ageUnknown } from '@/features/players/age';
import { threeAsks } from '@/features/three/three';
import { isSupabaseConfigured } from '@/lib/supabase';
import { show as showToast } from '@/lib/toast';
import { useApp } from '@/store/AppContext';

/**
 * Someone who opened a shared link before they had an account lands back on
 * that same thing once they are in: the first time the app reaches its start
 * page after sign-up and setup (or after signing in), the page they were
 * looking at opens over it. "I'm in" tapped on an open hit before signing up
 * (on a shared hit, or on the peek) joins the hit here too, so they arrive
 * already in it.
 *
 * When the join can't go through, it says why, honestly (owner, Oct 17:
 * "Build the peek"): the hit's page is open underneath either way, so they
 * see it and what they can do. A new account with no birthday has the
 * under-18 protections, which only play with people who follow each other
 * (join_hit, migration 124), so it is not asked for and fails: the words say
 * that adding a birthday opens it up, with a button straight to it. A
 * known teen is told plainly that hits with players they don't know are for
 * 18 and over, and pointed at hits with friends, never at asking the host.
 */
export function useShareLanding({ pathname, held }: { pathname: string; held: boolean }) {
  const { currentUserId, currentUser, onboardingComplete, remoteLoaded, actions } = useApp();
  const busy = useRef(false);
  const ready = !!currentUserId && onboardingComplete && (remoteLoaded || !isSupabaseConfigured) && !held && isStartTab(pathname);
  const noBirthday = ageUnknown(currentUser);
  useEffect(() => {
    if (!ready || busy.current || !peekShareTarget()) return;
    busy.current = true;
    void (async () => {
      try {
        const target = await takeShareTarget();
        if (!target) return;
        // A guest who signed up from one of the tabs (guest mode, Oct 17) goes back to that tab;
        // anything else opens over the start page.
        const tab = target.href.split('?')[0];
        // (Discussions is Discover's on the iPhone with DISCOVER, the Feed's on the website: a tab's address naming it lands there.)
        if (DISCUSSIONS_IN_FEED && /[?&]section=discussions\b/.test(target.href) && (tab === '/discuss' || tab === '/' || tab === '/index')) openDiscussions();
        else if (tab === '/' || tab === '/index') goHome();
        else if (['/discuss', '/coaches', '/profile'].includes(tab)) router.navigate(tab as never);
        else router.push(target.href as never);
        // "Take my spot" on a friend's group link (Dec 25, features/three): a new account made from it joins that group, so
        // the friend waiting on them is counted without another tap. Only an account made after the tap, as for a hit below.
        const group = /^\/g\/([^/?#]+)/.exec(target.href)?.[1];
        if (group && !target.opened && threeAsks(currentUser) && (!isSupabaseConfigured || Date.parse(currentUser?.joinedAt ?? '') >= target.at - CLOCK_SKEW)) {
          // It didn't go through: the group's page is open, with Join on it.
          const out = await actions.joinFeedGroup(decodeURIComponent(group)).catch(() => null);
          if (out === 'joined') showToast({ title: 'You’re in', body: 'This is your hitting group.', icon: 'people-outline' });
          return;
        }
        if (!target.joinHit) return;
        // Carried in an address (the sign-up email's link, a sign-up page moved to another browser), the join is only
        // for the account made after that "I'm in": anyone can write such a link, and one opened by a player who already
        // had an account must never sign them up for a stranger's hit. They see the hit, with I'm in to tap.
        if (target.fromAddress) {
          const joined = Date.parse(currentUser?.joinedAt ?? '');
          if (!Number.isFinite(joined) || joined < target.at - CLOCK_SKEW) return;
        }
        if (noBirthday) { showBirthdayToJoin(target.host); return; }
        const result = await actions.joinHit(target.joinHit);
        if (!result.error) { showToast({ title: "You’re in", body: 'Say hi in the hit’s chat.', icon: 'hit', href: popUp.inHit(target.joinHit, result.conversationId) }); return; }
        if (result.reason === 'age') { showHitAgeRefusal(currentUser, target.host); return; }
        showToast({ title: "Couldn’t join the hit", body: `${result.error} Find another one nearby.`, icon: 'alert-circle-outline' });
      } finally {
        busy.current = false;
      }
    })();
  }, [ready, actions, noBirthday, currentUser]);
}
