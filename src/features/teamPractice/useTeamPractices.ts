import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { useIsFocused } from 'expo-router';

import type { TeamPractice } from '@/data/types';
import { useApp } from '@/store/AppContext';

/**
 * Practices in your groups, read each time the page comes to the front and as the app does (someone may have answered
 * meanwhile), and once a minute while a page of them is open. `failed`: asked, and never read yet.
 */
export function useTeamPractices(watch = false): { practices: TeamPractice[] | 'off' | undefined; failed: boolean; read: () => void } {
  const { currentUserId, teamPractices, feedGroups, feedGroupsOn, actions } = useApp();
  const [failed, setFailed] = useState(false);
  const focused = useIsFocused();
  const load = actions.loadTeamPractices;
  const read = () => { setFailed(false); void load().then((ok) => setFailed(!ok)); };
  // Opened from a link: the group's own name comes with your groups.
  useEffect(() => { if (currentUserId && feedGroupsOn === null) void actions.loadFeedGroups(); }, [currentUserId, feedGroupsOn]); // eslint-disable-line react-hooks/exhaustive-deps
  const groups = feedGroups.map((g) => `${g.id}:${g.members.length}`).join();
  useEffect(() => { if (currentUserId && focused) read(); }, [currentUserId, focused, groups]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!currentUserId || !focused) return undefined;
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') void load(); });
    const timer = watch ? setInterval(() => { if (AppState.currentState === 'active') void load(); }, 60_000) : undefined;
    return () => { sub.remove(); if (timer) clearInterval(timer); };
  }, [currentUserId, focused, watch, load]);
  return { practices: teamPractices, failed: failed && teamPractices === undefined, read };
}
