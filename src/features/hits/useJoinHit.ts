import { useState } from 'react';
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
export function useJoinHit(hit: HitRequest) {
  const { users, currentUser, actions } = useApp();
  const [busy, setBusy] = useState(false);
  const join = async () => {
    if (busy) return;
    learned('join-hit');
    setBusy(true);
    const result = await actions.joinHit(hit.id);
    setBusy(false);
    const posterFirst = users.find((u) => u.id === hit.authorId)?.name.split(' ')[0];
    if (result.error) {
      if (result.reason === 'age') showHitAgeRefusal(currentUser, posterFirst);
      else showToast({ title: result.error, icon: 'alert-circle-outline' });
      return;
    }
    if (result.conversationId) router.push(`/messages/${result.conversationId}`);
    else showToast({ title: 'You’re in', body: `${posterFirst ?? 'They'} will see it.`, icon: 'checkmark-circle-outline', href: popUp.inHit(hit.id) });
  };
  return { join, busy };
}
