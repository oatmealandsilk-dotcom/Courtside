import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';

import { useToday } from '@/components/tennis/month/useDays';
import type { GroupHours, PracticeGroup } from '@/data/types';
import { weekKey } from '@/features/commit/week';
import { useDemoFriends } from '@/features/three/three';
import { isSupabaseConfigured } from '@/lib/supabase';
import { useApp } from '@/store/AppContext';
import { GROUP_MIN, countable, needGroupOn, needGroupSoon } from './practiceGroup';

/**
 * Your practice group's week, read as the page that shows it opens, again when you log or take back tennis, as a new day
 * begins (left open past Sunday midnight it showed last week's, sweep Dec 30), and as the app comes back to the front
 * (someone else may have played). Undefined until read, null when you have none.
 */
export function usePracticeGroup(on = true): PracticeGroup | null | 'off' | undefined {
  const { currentUserId, practiceGroup, sessions, feedGroups, actions } = useApp();
  const mine = sessions.filter((s) => s.userId === currentUserId && s.day >= weekKey()).map((s) => `${s.id}${s.day}${s.kind}`).join();
  const groups = feedGroups.map((g) => `${g.id}:${g.members.length}`).join();
  const today = useToday();
  useEffect(() => { if (on && currentUserId) void actions.loadPracticeGroup(); }, [on, currentUserId, mine, groups, today]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!on || !currentUserId) return undefined;
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') void actions.loadPracticeGroup(); });
    return () => sub.remove();
  }, [on, currentUserId]); // eslint-disable-line react-hooks/exhaustive-deps
  return practiceGroup;
}

/** Its hours, read at the same moments. */
export function useGroupHours(): GroupHours | null | 'off' | undefined {
  const { currentUserId, practiceGroup, groupHours, sessions, actions } = useApp();
  const mine = sessions.filter((s) => s.userId === currentUserId && s.kind !== 'fitness').map((s) => `${s.id}${s.day}${s.minutes}`).join();
  const group = practiceGroup && practiceGroup !== 'off' ? practiceGroup.groupId : null;
  const today = useToday();
  useEffect(() => { if (currentUserId && group) void actions.loadGroupHours(); }, [currentUserId, group, mine, today]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!currentUserId || !group) return undefined;
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') void actions.loadGroupHours(); });
    return () => sub.remove();
  }, [currentUserId, group]); // eslint-disable-line react-hooks/exhaustive-deps
  return groupHours;
}

/**
 * Whether you are in no group of two or more while the lock is on, or in the week's notice before it. Undefined while it is not known (no connection,
 * groups not read), which never locks. The groups are only read for this at those times.
 */
export function useNeedsGroup(): boolean | undefined {
  const { currentUserId, onboardingComplete, remoteLoaded, feedGroups, feedGroupsOn, actions } = useApp();
  const on = (needGroupOn() || !!needGroupSoon()) && !!currentUserId && onboardingComplete;
  const asked = useRef<string | null>(null);
  useEffect(() => {
    if (!on || feedGroupsOn !== null || asked.current === currentUserId) return;
    asked.current = currentUserId;
    void actions.loadFeedGroups();
  }, [on, feedGroupsOn, currentUserId]); // eslint-disable-line react-hooks/exhaustive-deps
  const demo = useDemoFriends();
  if (!on) return false;
  if (feedGroupsOn !== true || (isSupabaseConfigured && !remoteLoaded)) return undefined;
  return !countable(feedGroups).some((g) => new Set([...g.members.map((m) => m.id), ...demo(g.id)]).size >= GROUP_MIN);
}
