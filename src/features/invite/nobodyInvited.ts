import type { InviteCodeResult } from '@/data/remote';
import { isWaitlistCode } from '@/features/invite/referral';
import { show as showToast } from '@/lib/toast';

/**
 * A friend's name typed in setup, answered once setup had gone on (late, or as the app next opened): when it credited
 * nobody a note says so, as its box may be behind you by then. Nothing for one that did, or for somebody saved already.
 */
export function sayNobodyInvited(error: InviteCodeResult['error'], code: string): void {
  const title = error === 'self' ? 'That username is your own'
    : error === 'too-late' ? 'Too late to add who invited you'
      : error !== 'not-found' ? null
        : isWaitlistCode(code) ? 'That invite link didn’t match a player' : `No player goes by @${code}`;
  if (!title) return;
  showToast({ title, body: error === 'too-late' ? 'That can only be done on the day you join.' : 'Nobody was saved as who invited you.', icon: 'alert-circle-outline', long: true });
}
