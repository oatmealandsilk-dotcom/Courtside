import { useEffect, useRef, useState } from 'react';

import { catchSecondTap } from '@/components/ConfirmHost';
import type { HitRequest } from '@/data/types';
import { holdInPlace, letGoOfPlace } from '@/features/hits/order';
import { showHitAgeRefusal } from '@/features/share/hitAgeRefusal';
import { learned } from '@/features/tips/tips';
import { useIsFocused } from '@/lib/useIsFocused';
import { show as showToast } from '@/lib/toast';
import { useApp } from '@/store/AppContext';

/**
 * "I'm in" on a hit's card, in a list or on the hit's own page (a row elsewhere: useJoinHit, which says so in a note): you join and stay where you are (Dec 28, owner: "is it
 * best to open the chat"). Joined here, the card keeps its place in the list until the page is left (features/hits/order).
 */
export function useJoinHere(hit: HitRequest): { busy: boolean; join: () => Promise<void> } {
  const { users, currentUser, actions } = useApp();
  const [busy, setBusy] = useState(false);
  // A second tap before the first has re-drawn the button joins nothing more.
  const going = useRef(false);
  const joinedHere = useRef(false);
  const focused = useIsFocused();
  useEffect(() => { if (!focused && joinedHere.current) { joinedHere.current = false; letGoOfPlace(hit.id); } }, [focused, hit.id]);
  useEffect(() => () => { if (joinedHere.current) letGoOfPlace(hit.id); }, [hit.id]);
  const join = async () => {
    if (going.current) return;
    going.current = true;
    joinedHere.current = true;
    holdInPlace(hit.id);
    // Tapping it is knowing it: the tip about it never shows now.
    learned('join-hit');
    setBusy(true);
    // Chat and Can't make it take this button's place at once: a double tap's second is let go.
    catchSecondTap();
    const result = await actions.joinHit(hit.id).finally(() => { going.current = false; });
    setBusy(false);
    if (!result.error) return;
    joinedHere.current = false;
    letGoOfPlace(hit.id);
    // Refused for age: why, and the one way in (a birthday, or friends for a teen), never 'follow each other'.
    if (result.reason === 'age') showHitAgeRefusal(currentUser, users.find((u) => u.id === hit.authorId)?.name.split(' ')[0]);
    else showToast({ title: result.error, icon: 'alert-circle-outline' });
  };
  return { busy, join };
}
