import type { ID, User } from '@/data/types';
import { show as showToast } from '@/lib/toast';
import type { useApp } from '@/store/AppContext';

/**
 * Invites people to a hit of yours that is already up, and sends it to your chat with each of them. Answers '' once they
 * went, or why they didn't.
 */
export async function sendHitInvites(hitId: ID, to: ID[], users: User[], actions: ReturnType<typeof useApp>['actions'], /** The page says it itself. */ quiet = false): Promise<string> {
  const names = (ids: ID[]) => { const first = ids.map((id) => users.find((u) => u.id === id)?.name.split(' ')[0] ?? 'A player'); return first.length === 1 ? first[0] : first.length === 2 ? `${first[0]} and ${first[1]}` : `${first.length} players`; };
  try {
    const took = await actions.inviteToHit(hitId, to);
    if (!took.length) return `${to.length === 1 ? names(to) : 'The people you picked'} can’t be invited to this hit.`;
    // It lands in your chat with each of them too, as when you schedule one.
    actions.shareToChats({ userIds: took }, { kind: 'hit-request', id: hitId });
    if (!quiet || took.length < to.length) showToast({ title: `${names(took)} invited`, body: took.length < to.length ? `${took.length} of ${to.length} were invited.` : undefined, icon: 'paper-plane-outline' });
    return '';
  } catch (e) {
    // They may have gone and only the answer been lost: the hit is asked for again, so the list says who is invited.
    void actions.refreshHits().catch(() => false);
    return e instanceof Error ? e.message : 'The invites didn’t go. Try again.';
  }
}
