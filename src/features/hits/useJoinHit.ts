import { useRef, useState } from 'react';
import { router } from 'expo-router';

import type { HitRequest } from '@/data/types';
import { hitWhenHere } from '@/features/hits/courtClock';
import { showHitAgeRefusal } from '@/features/share/hitAgeRefusal';
import { popUp } from '@/features/notifications/whereTo';
import { learned } from '@/features/tips/tips';
import { show as showToast } from '@/lib/toast';
import { useApp } from '@/store/AppContext';

/**
 * I'm in, from a row rather than a HitCard (the map's court card, COURT_SHEET_LOOK; a chat's next hit). You stay where you
 * are and a note says "You're in", with Open chat on it (Dec 28, owner, of I'm in: "is it best to open the chat"; until
 * then the hit's chat opened by itself, almost empty for the first one in). Refused for age: why, and the one way in.
 */
export function useJoinHit(hit: HitRequest, opts?: {
  /** In: the "You're in" note is handed here instead of shown at once, for a sheet that closes first (Schedule a hit's "Join Sam's hit instead?"). */
  then?: (say: () => void) => void;
}) {
  const { users, currentUser, actions } = useApp();
  const [busy, setBusy] = useState(false);
  // A second tap before the first has re-drawn the button (a quick double tap) joins nothing more.
  const going = useRef(false);
  const join = async () => {
    if (busy || going.current) return;
    going.current = true;
    learned('join-hit');
    setBusy(true);
    const result = await actions.joinHit(hit.id).finally(() => { going.current = false; });
    setBusy(false);
    const posterFirst = users.find((u) => u.id === hit.authorId)?.name.split(' ')[0];
    if (result.error) {
      if (result.reason === 'age') showHitAgeRefusal(currentUser, posterFirst);
      else showToast({ title: result.error, icon: 'alert-circle-outline' });
      return;
    }
    const chat = result.conversationId;
    const say = () => showToast({
      title: 'You’re in', body: hitWhenHere(hit), icon: 'checkmark-circle-outline', href: popUp.inHit(hit.id),
      ...(chat ? { action: { label: 'Open chat', onPress: () => router.push(`/messages/${chat}`) } } : {}),
    });
    if (opts?.then) opts.then(say);
    else say();
  };
  return { join, busy };
}
