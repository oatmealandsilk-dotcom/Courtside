import type { HitRequest } from '@/data/types';
import { confirm } from '@/lib/confirm';
import { dropPagesUnder, isChatPageOf, isHitPageOf } from '@/lib/goBack';
import { show as showToast } from '@/lib/toast';
import { useApp } from '@/store/AppContext';

/** You joined this hit and can still free your spot: until an hour after its start, while the server still tells the poster. */
export const canLeaveHit = (hit: HitRequest, me: string | null | undefined): boolean =>
  !!me && hit.authorId !== me && hit.joinedIds.includes(me) && !hit.cancelled && Date.parse(hit.startsAt) > Date.now() - 3_600_000;

/**
 * "Can't make it", asked first: your spot back, out of the hit's chat, and a note to the poster (leaveHit).
 * From the hit's card, its page and its chat alike.
 */
export function useLeaveHit(hit: HitRequest | undefined, opts?: {
  /** From the chat itself: leaves the page at once, as the chat goes with the spot. */
  close?: () => void;
}): () => void {
  const { users, actions } = useApp();
  return () => {
    if (!hit) return;
    const posterFirst = users.find((u) => u.id === hit.authorId)?.name.split(' ')[0] ?? 'The poster';
    confirm({
      title: 'Free your spot?',
      message: `${posterFirst} gets a note, and you leave the hit’s chat.`,
      confirmLabel: 'Can’t make it',
      destructive: true,
      onConfirm: async () => {
        const chat = hit.conversationId;
        const leaving = actions.leaveHit(hit.id);
        opts?.close?.();
        const ok = await leaving;
        // Its chat (and Details) under this page are gone for you now: off the stack, so Back comes here, not to two empty pages.
        // So is an earlier copy of this same hit's page (the one you joined from): Back goes to where you were before it.
        if (ok && !opts?.close) dropPagesUnder((r) => (!!chat && isChatPageOf(chat)(r)) || isHitPageOf(hit.id)(r));
        showToast(ok
          ? { title: 'Your spot is free', body: `${posterFirst} knows you can’t make it.`, icon: 'checkmark-circle-outline' }
          : { title: 'That didn’t go through. You’re still in.', icon: 'alert-circle-outline' });
      },
    });
  };
}
