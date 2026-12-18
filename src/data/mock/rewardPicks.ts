import { isoDaysAgo } from '@/lib/format';
import type { InviteSummaryRow } from '../remote';
import type { AffiliateStats, RewardPick } from '../types';
import { CURRENT_USER_ID, users } from './users';

/**
 * Reward picks in the demo (migration 244), so the pick sheet and Admin →
 * Invites can be looked at without a database. The demo player starts with
 * none (with ?reached=1 their first step is reached, ?reached=2 the second,
 * ?reached=3 all three, so their Invites page shows Choose); another
 * affiliate, made up, has picked at three
 * steps: the first one sent, two waiting to be sent. Never anyone's real picks.
 */
export const DEMO_PICKER = 'u-sam';

export function demoRewardPicksSeed(): RewardPick[] {
  return [
    { affiliateId: DEMO_PICKER, tier: 25, item: 'performance-tee', colour: 'green', size: 'L', pickedAt: isoDaysAgo(30), sentAt: isoDaysAgo(26) },
    { affiliateId: DEMO_PICKER, tier: 50, item: 'cash', colour: null, size: null, pickedAt: isoDaysAgo(9) },
    { affiliateId: DEMO_PICKER, tier: 75, item: 'sweatpants', colour: 'green', size: 'L', pickedAt: isoDaysAgo(1) },
  ];
}

/**
 * Admin → Invites in the demo (admin_invite_summary): the demo player as an
 * affiliate, with their own numbers, and the made-up affiliate above. Made up,
 * never anyone's real numbers.
 */
export function demoPicksInviteSummary(mine: AffiliateStats | null): InviteSummaryRow[] {
  const rows: InviteSummaryRow[] = [];
  const me = users.find((u) => u.id === CURRENT_USER_ID);
  if (me && mine) {
    rows.push({
      id: me.id, name: me.name, handle: me.handle, avatarUrl: me.avatarUrl, isAffiliate: true,
      invited: mine.invited, setUp: mine.invited, qualified: mine.qualified,
      paid: mine.paid, paidCents: mine.paidCents, owed: mine.owed, owedCents: mine.owedCents, lastPaidAt: mine.lastPaidAt, link: mine.link,
    });
  }
  const sam = users.find((u) => u.id === DEMO_PICKER);
  if (sam) {
    rows.push({
      id: sam.id, name: sam.name, handle: sam.handle, avatarUrl: sam.avatarUrl, isAffiliate: true,
      invited: 91, setUp: 86, qualified: 78, paid: 70, paidCents: 7000, owed: 8, owedCents: 800, lastPaidAt: isoDaysAgo(4),
    });
  }
  return rows;
}
