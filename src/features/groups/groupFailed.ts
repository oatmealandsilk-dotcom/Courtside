import { show as showToast } from '@/lib/toast';
import { groupSentence } from '@/store/feedGroups';

/**
 * Asking to join, leaving or cancelling a request that didn't go through, said in a toast. The connection's sentence is
 * two ("That didn't go through. Check your connection and try again."), too long for the toast's one-line title: the
 * second goes under it. Every other answer ("This group doesn't exist any more.") is the title as it is.
 */
export function groupFailed(e: unknown) {
  const said = e instanceof Error ? e.message : '';
  showToast(!said || said === groupSentence('')
    ? { title: 'That didn’t go through', body: 'Check your connection and try again.', icon: 'alert-circle-outline' }
    : { title: said, icon: 'alert-circle-outline' });
}
