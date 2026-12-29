import { router } from 'expo-router';

import { goToStart, goToTab } from '@/features/navigation/startTab';
import { requestSection } from '@/features/navigation/swipeOrder';

/**
 * The way on from a page whose subject is gone (a deleted post, a group you left, a court link with no place in it),
 * for EmptyState's `action`: one word and one place for each kind, so no such page is a dead end with only Back.
 * Pages that are not a tab take this one's place, so Back does not return to what is gone.
 */
export const wayOn = {
  browseFeed: { label: 'Browse the feed', onPress: () => goToTab('/') },
  findPlayers: { label: 'Find players', onPress: () => { requestSection('/discuss', 'players'); goToTab('/discuss'); } },
  seeHits: { label: 'See open hits', onPress: () => { requestSection('/discuss', 'players'); goToTab('/discuss'); } },
  openMap: { label: 'Open the map', onPress: () => router.replace('/map') },
  toCoaching: { label: 'Go to Coaching', onPress: () => goToTab('/coaches') },
  seeQuestions: { label: 'See all questions', onPress: () => router.replace('/coach-questions') },
  findGroups: { label: 'See your groups', onPress: () => router.replace('/groups') },
  toMessages: { label: 'Go to Messages', onPress: () => router.replace('/messages') },
  community: { label: 'Go to Community', onPress: goToStart },
  seeShop: { label: 'See the Shop', onPress: () => router.replace('/shop') },
  seeSessions: { label: 'Your sessions', onPress: () => router.replace('/your-sessions') },
};
