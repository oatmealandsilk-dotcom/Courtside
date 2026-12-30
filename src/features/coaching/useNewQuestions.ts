import { useCallback } from 'react';
import { AppState } from 'react-native';
import { useFocusEffect } from 'expo-router';

import { useApp } from '@/store/AppContext';

/**
 * A coach's inbox and studio ask for players' newest questions each time they come into view: as the page opens, on the way
 * back from a question, and when the app (or the browser's tab) is in front again. They only had what the app opened with, so
 * a question asked meanwhile never showed, and on a computer there is no pull to refresh (sweep Dec 30). Quiet: with no
 * connection the list stays as it is. `on`: false for someone who is not a coach.
 */
export function useNewQuestions(on = true) {
  const { ready, remoteLoaded, currentUserId, actions } = useApp();
  const load = actions.loadCoachQuestions;
  // (Once the account and its data are in, for a page opened cold.)
  const asks = on && ready && remoteLoaded && !!currentUserId;
  useFocusEffect(useCallback(() => {
    if (!asks) return undefined;
    void load();
    const sub = AppState.addEventListener('change', (state) => { if (state === 'active') void load(); });
    return () => sub.remove();
  }, [asks, load]));
}
