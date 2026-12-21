import { forced } from '@/features/noBoxes/demoForce';
import { isoDaysAgo } from '@/lib/format';
import type { InviteSummaryRow, InviteeRow } from '../remote';
import type { AffiliateStats, Invitee, InviteeMissing, LinkDownloads } from '../types';
import { CURRENT_USER_ID, users } from './users';

/**
 * The demo player is an affiliate (Oct 6), so the affiliate dashboard on the
 * Invites page can be looked at without a database: eleven players who
 * counted and five who have not yet, each for a different reason (one whose
 * only step left is private, so it shows no reason at all). Signing in to
 * the demo as anyone else ("miraplays") shows the plain Invite friends page.
 */
export const DEMO_AFFILIATES: ReadonlySet<string> = new Set([CURRENT_USER_ID]);

/** [who, joined days ago, counted days ago, or what is still missing]. */
const PEOPLE: [id: string, joined: number, counted: number | InviteeMissing[]][] = [
  ['u-diego', 4, 2],
  ['u-bea', 6, 3],
  ['u-lena', 8, 6],
  ['u-noor', 9, 7],
  ['u-kai', 11, 8],
  ['u-rosa', 12, 10],
  ['u-marcus', 14, 12],
  ['u-sam', 15, 13],
  ['u-june', 17, 15],
  ['u-dev', 19, 16],
  ['u-mira', 21, 18],
  ['u-jonah', 1, ['come-back', 'do-thing']],
  ['u-ivy', 2, ['verify']],
  ['u-nadia', 3, ['do-thing']],
  ['u-theo', 5, ['setup', 'verify', 'come-back', 'do-thing']],
  ['u-omar', 20, ['expired']],
];

/** Who joined through the demo player's link, as my_invitees (migration 85) answers. */
export function demoInvitees(): Invitee[] {
  return PEOPLE.flatMap(([id, joined, counted]) => {
    const u = users.find((x) => x.id === id);
    if (!u) return [];
    return [{
      id: u.id,
      handle: u.handle,
      name: u.name,
      avatarUrl: u.avatarUrl,
      joinedAt: isoDaysAgo(joined, 3),
      ...(typeof counted === 'number' ? { countedAt: isoDaysAgo(counted, 1) } : { missing: counted }),
    }];
  });
}

/**
 * Downloads from a link as link_download_counts (migration 242) answers:
 * Apple's count, sign-ups credited since, the real players among them (3
 * downloads may count for each), and how many downloads were paid already.
 */
function demoLink(downloads: number, credited: number, realPlayers: number, paid: number): LinkDownloads {
  const capPerPlayer = 3;
  const rateCents = 50;
  const uncredited = Math.max(downloads - credited, 0);
  const cap = realPlayers * capPerPlayer;
  const counted = Math.min(uncredited, cap);
  const owed = Math.max(counted - paid, 0);
  return {
    downloads, usedCode: Math.min(credited, downloads), uncredited, counted, realPlayers, cap, capPerPlayer,
    paid, paidCents: paid * rateCents, owed, owedCents: owed * rateCents, rateCents,
  };
}

/**
 * The demo player's own numbers, as my_affiliate_stats (migrations 147 and
 * 242) answers: eight players paid for, the rest owed; 14 downloads from
 * their link since it went straight to the App Store, 9 of them used the
 * code, so 5 are 50¢ each and half a player (well under the cap: 6 real
 * players since, so up to 18). The ladder reads 13.5 of 20.
 */
export function demoAffiliateStats(): AffiliateStats {
  const list = demoInvitees();
  const qualified = list.filter((p) => p.countedAt).length;
  const paid = Math.min(8, qualified);
  const rateCents = 100;
  return {
    invited: list.length,
    qualified,
    paid,
    paidCents: paid * rateCents,
    owed: qualified - paid,
    owedCents: (qualified - paid) * rateCents,
    earnedCents: qualified * rateCents,
    rateCents,
    lastPaidAt: isoDaysAgo(3),
    // ?force=downloads-waiting (demo pictures only): before Apple's numbers arrive.
    link: forced('downloads-waiting') ? demoLink(0, 0, 6, 0) : demoLink(14, 9, 6, 0),
  };
}

/**
 * Admin → Invites in the demo (admin_invite_summary, migrations 156 and 242),
 * so the page can be looked at without a database: the demo player as an
 * affiliate (their numbers above), an affiliate whose link brought many
 * downloads but few real players (the cap holds most back: 27 didn't use the
 * code, 2 real players, so 6 count), and someone who is not an affiliate
 * (counts only, never money). Made up, never anyone's real numbers.
 */
export function demoInviteSummary(): InviteSummaryRow[] {
  const who = (id: string) => users.find((u) => u.id === id);
  const me = who(CURRENT_USER_ID);
  const mine = demoAffiliateStats();
  const list = demoInvitees();
  const rows: InviteSummaryRow[] = [];
  if (me) {
    rows.push({
      id: me.id, name: me.name, handle: me.handle, avatarUrl: me.avatarUrl, isAffiliate: true,
      invited: mine.invited, setUp: list.filter((p) => p.countedAt || !p.missing?.includes('setup')).length, qualified: mine.qualified,
      paid: mine.paid, paidCents: mine.paidCents, owed: mine.owed, owedCents: mine.owedCents, lastPaidAt: mine.lastPaidAt, link: mine.link,
    });
  }
  const marcus = who('u-marcus');
  if (marcus) {
    rows.push({
      id: marcus.id, name: marcus.name, handle: marcus.handle, avatarUrl: marcus.avatarUrl, isAffiliate: true,
      invited: 3, setUp: 3, qualified: 2, paid: 0, paidCents: 0, owed: 2, owedCents: 200, link: demoLink(30, 3, 2, 0),
    });
  }
  // Affiliates nobody has joined through yet (migration 254 lists them; Dec 21, owner: "Why isn't big e
  // showing up on my invites page").
  for (const id of ['u-theo', 'u-noor']) {
    const u = who(id);
    if (u) rows.push({ id: u.id, name: u.name, handle: u.handle, avatarUrl: u.avatarUrl, isAffiliate: true, invited: 0, setUp: 0, qualified: 0, paid: 0, paidCents: 0, owed: 0, owedCents: 0 });
  }
  const lena = who('u-lena');
  if (lena) {
    rows.push({
      id: lena.id, name: lena.name, handle: lena.handle, avatarUrl: lena.avatarUrl, isAffiliate: false,
      invited: 2, setUp: 2, qualified: 1, paid: 0, paidCents: 0, owed: 0, owedCents: 0,
    });
  }
  return rows;
}

/** One demo row's people for Admin → Invites (admin_invitees): the demo player's, nobody for the others. */
export function demoInviteeRows(id: string): InviteeRow[] {
  if (!DEMO_AFFILIATES.has(id)) return [];
  return demoInvitees().map((p) => ({
    id: p.id, name: p.name ?? p.handle, handle: p.handle, avatarUrl: p.avatarUrl, joinedAt: p.joinedAt,
    setUp: !!p.countedAt || !p.missing?.includes('setup'), qualifiedAt: p.countedAt,
  }));
}
