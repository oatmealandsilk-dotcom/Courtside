import { router } from 'expo-router';

import type { User } from '@/data/types';
import { goToStart } from '@/features/navigation/startTab';
import { ageUnknown } from '@/features/players/age';
import { show as showToast } from '@/lib/toast';

/**
 * "I'm in" on an open hit refused for age (join_hit's 'teen_closed',
 * migration 124: anyone not known to be an adult only joins players they
 * both follow). The same two answers wherever I'm in is tapped: the shared
 * link's carried join (useShareLanding), the hit card and the hit's page.
 *
 * No birthday on file: adding one opens it up, with a button straight to it.
 * A known teen (review, Oct 17): told plainly that hits with players they
 * don't know are for 18 and over and pointed at hits with friends, never
 * told to get a stranger to follow them back, the one step the under-18
 * protection rests on.
 */
export function showBirthdayToJoin(host?: string) {
  showToast({
    title: 'Add your birthday to join',
    body: `Hits with players you don’t follow yet are for players 18 and over. Add your birthday, then tap I’m in on ${host || 'the host'}’s hit.`,
    icon: 'gift-outline',
    action: { label: 'Add birthday', onPress: () => router.push('/birthday?from=settings') },
  });
}

export function showHitAgeRefusal(me: Pick<User, 'ageGroup'> | null | undefined, host?: string) {
  if (ageUnknown(me)) { showBirthdayToJoin(host); return; }
  showToast({
    title: 'This hit is for players 18 and over',
    body: 'Hits with players you don’t know yet are for players 18 and over. You can join hits with friends who follow you back.',
    icon: 'alert-circle-outline',
    action: { label: 'Find hits', onPress: goToStart },
  });
}
