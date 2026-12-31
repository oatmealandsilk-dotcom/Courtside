import { useRef, useState } from 'react';
import { router } from 'expo-router';

import type { HitRequest } from '@/data/types';
import { showHitAgeRefusal } from '@/features/share/hitAgeRefusal';
import { popUp } from '@/features/notifications/whereTo';
import { learned } from '@/features/tips/tips';
import { show as showToast } from '@/lib/toast';
import { useApp } from '@/store/AppContext';

/**
 * I'm in, from a row rather than a HitCard (the map's court card, COURT_SHEET_LOOK): exactly HitCard's join. The
 * hit's chat opens once you're in; without one, "You're in". Refused for age: why, and the one way in.
 */
export function useJoinHit(hit: HitRequest, opts?: {
  /**
   * In: where to go next (the hit's chat, or the "You're in" note) is handed here instead of done at once, for a sheet
   * that closes first (the hit form's look E: "I'm in" on a hit already up at that court and time).
   */
  then?: (open: () => void) => void;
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
    const open = () => {
      if (chat) router.push(`/messages/${chat}`);
      else showToast({ title: 'You’re in', body: `${posterFirst ?? 'They'} will see it.`, icon: 'checkmark-circle-outline', href: popUp.inHit(hit.id) });
    };
    if (opts?.then) opts.then(open);
    else open();
  };
  return { join, busy };
}
