import { startTransition, useCallback, useEffect, useRef, useState } from 'react';
// The navigation library's own focus hook, as Settings reads it: the router's draws the page twice as it opens.
import { useFocusEffect } from 'expo-router/build/react-navigation/core/useFocusEffect';

import type { ID } from '@/data/types';
import { isSupabaseConfigured } from '@/lib/supabase';
import { useApp } from '@/store/AppContext';

/**
 * Whether a page's posts have come, so it never says "none" of something still on its way or that could not be read:
 * 'loading' until the answer, 'done' once it is whole, 'failed' when it, or some of it, could not be read.
 * What already shows is never taken away for any of them: they only decide what an empty page says.
 */
export type Loads = {
  state: 'loading' | 'done' | 'failed';
  /** Try again: the loading look, then the new answer. */
  retry: () => void;
  /** After a pull to refresh: asked again only if it had failed. */
  again: () => void;
};

/** Whole answers this run, by what was asked: the store hands back the same promise while its answer still stands, so a page opened again starts settled (no flash of tiles). */
const whole = new Map<string, Promise<boolean>>();

/** Asks once per `key` (null: nobody to ask for yet), and again on `retry`, on `again`, and on coming back to the page after a failure. `kept`: the store keeps a whole answer for the session. */
function useLoads(key: string | null, ask: () => Promise<boolean>, kept = true): Loads {
  const [answer, setAnswer] = useState<{ key: string; state: Loads['state'] } | null>(null);
  const state: Loads['state'] = !isSupabaseConfigured ? 'done' : answer && answer.key === key ? answer.state : key && whole.has(key) ? 'done' : 'loading';
  const now = useRef({ key, ask, state });
  now.current = { key, ask, state };
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const run = useCallback((show: boolean) => {
    const { key: asked, ask: load, state: was } = now.current;
    if (!asked) return;
    const asking = load();
    if (!isSupabaseConfigured || whole.get(asked) === asking) return;
    // The store let its answer go (signed out and in again, say): not settled after all.
    whole.delete(asked);
    if (was !== 'loading' && (show || was === 'done')) setAnswer({ key: asked, state: 'loading' });
    void asking.catch(() => false).then((ok) => {
      if (ok && kept) whole.set(asked, asking);
      // As background work, after the posts themselves are in (the store may write those as background work too): never "none" a moment before they show.
      if (mounted.current && now.current.key === asked) startTransition(() => setAnswer({ key: asked, state: ok ? 'done' : 'failed' }));
    });
  }, []);
  // Nobody signed in: what was whole for the last login is asked for afresh.
  useEffect(() => { if (key) run(false); else whole.clear(); }, [key, run]);
  useFocusEffect(useCallback(() => { if (now.current.state === 'failed') run(false); }, [run]));
  return {
    state,
    retry: useCallback(() => run(true), [run]),
    again: useCallback(() => { if (now.current.state === 'failed') run(false); }, [run]),
  };
}

/** Someone's own posts (your own too), asked for as their page opens: the store's loadPostsOf. */
export function usePostsOf(userId: ID | null | undefined): Loads {
  const { currentUserId, actions } = useApp();
  return useLoads(userId && currentUserId ? `${currentUserId}:${userId}` : null, () => actions.loadPostsOf(userId!));
}

/** Every post you saved, however far back: the store's loadSavedPosts. */
export function useSavedPosts(): Loads {
  const { currentUserId, actions } = useApp();
  return useLoads(currentUserId ? `${currentUserId}:saved` : null, () => actions.loadSavedPosts());
}

/** Every post you liked, however far back (Your activity → Likes): the store's loadLikedPosts. */
export function useLikedPosts(): Loads {
  const { currentUserId, actions } = useApp();
  return useLoads(currentUserId ? `${currentUserId}:liked` : null, () => actions.loadLikedPosts());
}

/** Every thread you upvoted, however far back (Your activity → Upvotes): the store's loadUpvotedThreads, read back with upvotedThreads. */
export function useUpvotedThreads(): Loads {
  const { currentUserId, actions } = useApp();
  return useLoads(currentUserId ? `${currentUserId}:upvoted` : null, () => actions.loadUpvotedThreads());
}

/** Who someone follows and who follows them: the store's loadFollowsOf, which asks afresh each time. */
export function useFollowsOf(userId: ID | null | undefined): Loads {
  const { currentUserId, actions } = useApp();
  return useLoads(userId && currentUserId ? `${currentUserId}:${userId}:follows` : null, () => actions.loadFollowsOf(userId!), false);
}
