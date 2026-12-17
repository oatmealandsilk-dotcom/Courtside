import React, { useCallback, useMemo, useRef, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { Fold } from '@/components/ui/Fold';
import type { ID } from '@/data/types';
import { useDiscoverPeople } from '@/features/people/discoverPeople';
import { PlayersStrip } from '@/features/people/PlayersStrip';
import { PYMK_MOST } from '@/features/people/PeopleYouMayKnow';
import { pymkOn, pymkRowIds, usePymkMemory } from '@/features/people/pymk';
import { useSuggestedPlayers } from '@/features/people/suggestions';
import { isSupabaseConfigured } from '@/lib/supabase';
import { useApp } from '@/store/AppContext';
import { spacing } from '@/theme';

/** Only for someone following fewer than this many: past it, the Feed's posts are theirs to read. */
const FOLLOWING_UNDER = 10;
/** At most this many cards on the strip. */
const MOST = 6;

/**
 * The demo website only: ?peoplestrip=all keeps Community's people on the strip too. The demo has 13 other adults, all
 * on Community's row already, so without it the strip has nobody to show in a picture. Never read with Supabase set.
 */
const DEMO_ALL = (() => {
  if (isSupabaseConfigured || Platform.OS !== 'web' || typeof window === 'undefined') return false;
  try {
    if (new URLSearchParams(window.location.search).get('peoplestrip') === 'all') window.sessionStorage.setItem('courtside-peoplestrip', 'all');
    return window.sessionStorage.getItem('courtside-peoplestrip') === 'all';
  } catch { return false; }
})();

/**
 * The Feed's strip of players to follow (discoverPeople's DISCOVER_STRIP): For you's own "Players you might know"
 * (PlayersStrip), now one row in Discover's posts, after the ninth (DiscoverPosts). For a signed-in player following
 * fewer than 10, never a guest. Leaves out whoever People you may know on Community is showing, so the two places never
 * show the same people, and uses that row's own memory (pymk.ts): its Not now rests both, an x hides that person in
 * both. Not now folds the strip shut where it is (Fold), everything under it gliding up.
 *
 * Who may be on it is the suggestions' rule, unchanged (blocked either way, suspended, the teen check): a teen sees only
 * people who follow them, so usually no strip at all.
 *
 * Returns the strip, or null when there is nothing to show (the Feed then puts no row there at all). `wanted` false (a
 * picture of the tab): works nothing out and asks the server about nobody.
 */
export function useDiscoverPeopleStrip(wanted = true): React.ReactNode | null {
  const { discoverStrip } = useDiscoverPeople();
  const { currentUser, currentUserId, followingIds, followEdges, followRequests, mutedIds, isGuest } = useApp();
  // Once on screen it stays for this visit, even when a follow from it takes you to 10 (never gone under the finger).
  const stayed = useRef(false);
  const on = wanted && discoverStrip && pymkOn(currentUser) && !isGuest && (followingIds.length < FOLLOWING_UNDER || stayed.current);
  const { memory, hide, notNow } = usePymkMemory(on ? currentUserId : null);
  const resting = !!memory && memory.restUntil > Date.now();
  // Followed from the strip: kept on it, saying Following.
  const [kept, setKept] = useState<ID[]>([]);
  const keep = useCallback((id: ID) => setKept((k) => (k.includes(id) ? k : [...k, id])), []);
  // Folding shut: Not now (rests the strip once shut), or the x on the last card (hides that person once shut); then gone.
  const [closing, setClosing] = useState<{ hide: ID | null } | null>(null);
  const [gone, setGone] = useState(false);
  const off = !on || !memory || gone || (resting && !closing);
  // The same suggestions Community's row is made from (PeopleYouMayKnow: muted left out, your follows' follows first).
  const suggested = useSuggestedPlayers({ keep: kept, exclude: mutedIds, friendsOf: followingIds, off });
  const fresh = useMemo(() => {
    if (off || !memory || !currentUserId) return [];
    const asked = new Set(followRequests.filter((r) => r.fromId === currentUserId).map((r) => r.toId));
    const open = suggested.filter((s) => !memory.hidden[s.user.id] && (kept.includes(s.user.id) || !asked.has(s.user.id)));
    if (DEMO_ALL) return open.slice(0, MOST);
    // Community's row, so the two places never show the same people: worked out here by the row's own rule (follow
    // backs first, its first PYMK_MOST), since the Feed is nearly always opened before Community has ever drawn it, plus
    // whoever the row noted when it did draw (pymkRowIds: one followed there, still saying Following, say).
    const followsMe = new Set(followEdges.filter((e) => e.followingId === currentUserId).map((e) => e.followerId));
    const theirs = open.filter((s) => !kept.includes(s.user.id));
    const row = [...theirs.filter((s) => followsMe.has(s.user.id)), ...theirs.filter((s) => !followsMe.has(s.user.id))].slice(0, PYMK_MOST);
    const skip = new Set([...row.map((s) => s.user.id), ...pymkRowIds()]);
    return open.filter((s) => kept.includes(s.user.id) || !skip.has(s.user.id)).slice(0, MOST);
  }, [off, memory, currentUserId, followRequests, followEdges, suggested, kept]);
  // The same people with the same reasons as last time: the very same list, so the strip (and the Feed's rows round it)
  // is not made again whenever the suggestions are worked out anew for something else (a message arriving, a like).
  const last = useRef(fresh);
  if (fresh.length !== last.current.length || fresh.some((s, i) => s.user !== last.current[i].user || s.reason !== last.current[i].reason)) last.current = fresh;
  const list = last.current;
  if (!gone && list.length) stayed.current = true;
  // The row's own element, made again only when what it shows changes, so the Feed's list of rows is not dealt anew on
  // every draw of the page.
  return useMemo(() => {
    if (gone || !list.length) return null;
    const shut = () => {
      if (closing?.hide) hide(closing.hide); else notNow();
      setGone(true);
      setClosing(null);
    };
    return (
      <Fold open={!closing} onClosed={shut}>
        <View style={styles.room}>
          <PlayersStrip list={list} onFollowed={keep} edge={spacing.lg} onNotNow={() => setClosing({ hide: null })} onHide={(id) => (list.length <= 1 ? setClosing({ hide: id }) : hide(id))} />
        </View>
      </Fold>
    );
  }, [gone, list, closing, hide, notNow, keep]);
}

const styles = StyleSheet.create({
  // Room above only: the post below brings its own, so the strip sits evenly between two posts as one of them.
  room: { paddingTop: spacing.md },
});
