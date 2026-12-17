import type Ionicons from '@expo/vector-icons/Ionicons';

import type { Invitee, InviteeMissing } from '@/data/types';

/**
 * The affiliate deal as the partners were given it (the one-page flyer,
 * Oct 6; gear changed Dec 17): $1 for every real player, paid every week; a
 * piece of CourtSide gear at 20, 40, 75 and 100 players, each one theirs to
 * pick (below), the Ambassador badge with the one at 75, and a shoutout on
 * @courtsidebase for the month's #1. The gear is sent by hand; the page shows
 * how close someone is and, once a step is reached, what they picked
 * (RewardPicks, migration 244).
 */

/**
 * The gear, each piece defined once: its id (what the server keeps, migration
 * 244), its names and its sizes. Which pieces a step offers is REWARDS'
 * `choices` below, nowhere else.
 */
export type RewardItemId = 'tee' | 'performance-tee' | 'cap' | 'hoodie' | 'joggers';

/** Clothes come XS to XXL; the cap is one size ('one-size', as the server keeps it). */
export const CLOTHES_SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL'] as const;
export const ONE_SIZE = 'one-size';
export type RewardSize = (typeof CLOTHES_SIZES)[number] | typeof ONE_SIZE;

export interface RewardItem {
  id: RewardItemId;
  /** On its own, as a pick: "Cap · Cream". */
  name: string;
  /** Inside "Pick one: …": "CourtSide tee, performance tee or cap". */
  inList: string;
  sizes: readonly RewardSize[];
}

// Dec 17 (owner: "20 should courtside dri fit tee"; "tier 1 they can get a regular shirt or performance tee or cap").
// "Dri-FIT" is another brand's name, so the tee is called a performance tee here.
export const REWARD_ITEMS: Record<RewardItemId, RewardItem> = {
  tee: { id: 'tee', name: 'CourtSide tee', inList: 'CourtSide tee', sizes: CLOTHES_SIZES },
  'performance-tee': { id: 'performance-tee', name: 'Performance tee', inList: 'performance tee', sizes: CLOTHES_SIZES },
  cap: { id: 'cap', name: 'Cap', inList: 'cap', sizes: [ONE_SIZE] },
  hoodie: { id: 'hoodie', name: 'Hoodie', inList: 'hoodie', sizes: CLOTHES_SIZES },
  joggers: { id: 'joggers', name: 'Joggers', inList: 'joggers', sizes: CLOTHES_SIZES },
};

/** Every piece comes in the brand's two colours (the server keeps the id). */
export const REWARD_COLOURS = [
  { id: 'cream', name: 'Cream' },
  { id: 'green', name: 'Court green' },
] as const;
export type RewardColour = (typeof REWARD_COLOURS)[number]['id'];

export interface Reward {
  /** Players counted to unlock it. */
  at: number;
  /** The pieces to pick one of, in the order shown (REWARD_ITEMS' ids). */
  choices: readonly RewardItemId[];
  /** What comes with it whatever they pick. */
  extra?: string;
  /** Its name in the list: "Pick one: hoodie or joggers". */
  name: string;
  /** Its name after "N more to your …". */
  next: string;
  icon: keyof typeof Ionicons.glyphMap;
}

/** "a, b or c". */
const orList = (words: string[]) => (words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} or ${words[words.length - 1]}`);

const step = (at: number, choices: readonly RewardItemId[], icon: Reward['icon'], extra?: string, first = false): Reward => ({
  at,
  choices,
  extra,
  name: `Pick one: ${orList(choices.map((id) => REWARD_ITEMS[id].inList))}`,
  next: `${first ? 'first' : 'next'} pick${extra ? ` and ${extra}` : ''}`,
  icon,
});

/**
 * The steps and what each offers (owner, Dec 17: "tier 1 they can get a
 * regular shirt or performance tee or cap, and tier two same and then 3 and 4
 * is joggers hoodie etc they can make an exchange"). To move a piece to
 * another step, change `choices` here only: the rows, the pick sheet and
 * Admin → Invites all read it, and the server keeps only the piece's id.
 */
export const REWARDS: readonly Reward[] = [
  step(20, ['tee', 'performance-tee', 'cap'], 'shirt-outline', undefined, true),
  step(40, ['tee', 'performance-tee', 'cap'], 'shirt-outline'),
  step(75, ['hoodie', 'joggers'], 'ribbon-outline', 'Ambassador badge'),
  step(100, ['hoodie', 'joggers'], 'walk-outline'),
];

/** A size as said: "M", or "one size". */
export const sizeWord = (size: string) => (size === ONE_SIZE ? 'one size' : size);

/**
 * A pick in words: "Cap · Cream", "Hoodie · Court green · M". With `everything`
 * the cap's "one size" too (Admin → Invites, where it is what gets packed). A
 * piece or colour this app does not know (a newer list) is shown by its id.
 */
export function pickWords(p: { item: string; colour: string; size: string }, everything = false): string {
  const item = REWARD_ITEMS[p.item as RewardItemId]?.name ?? p.item;
  const colour = REWARD_COLOURS.find((c) => c.id === p.colour)?.name ?? p.colour;
  const size = p.size === ONE_SIZE && !everything ? '' : sizeWord(p.size);
  return [item, colour, size].filter(Boolean).join(' · ');
}

/** The first reward not reached yet, or null once every one is. */
export const nextReward = (counted: number): Reward | null => REWARDS.find((r) => counted < r.at) ?? null;

/** How full the ladder's step `i` is (0 to 1): each step runs from the reward before it to its own. */
export function stepFill(counted: number, i: number): number {
  const from = i === 0 ? 0 : REWARDS[i - 1].at;
  const to = REWARDS[i].at;
  return Math.max(0, Math.min(1, (counted - from) / (to - from)));
}

/** "$12", or "$12.50" when it is not whole dollars. */
export const dollars = (cents: number) => `$${cents % 100 ? (cents / 100).toFixed(2) : Math.round(cents / 100)}`;

/**
 * The one plain reason someone has not counted yet, when it is the
 * affiliate's to know: what anyone could see or be told (finish signing up,
 * come back another day, use the app), or that their two weeks ran out.
 * Never a private step: confirming their email, or why they cannot count
 * (suspended, or the inviter's own phone, migration 85's one word "blocked"
 * on purpose). Those, and anything unknown, say only "Not counted yet".
 */
const REASON: Partial<Record<InviteeMissing, string>> = {
  setup: 'Needs to finish signing up',
  'come-back': 'Needs to come back another day',
  'do-thing': 'Needs to follow someone or post',
  expired: 'Didn’t come back within 2 weeks',
};

export function notCountedReason(p: Pick<Invitee, 'countedAt' | 'missing'>): string | null {
  if (p.countedAt) return null;
  for (const m of p.missing ?? []) if (REASON[m]) return REASON[m]!;
  return null;
}

/** A closed case: their two weeks ran out, so they will not count. */
export const wontCount = (p: Pick<Invitee, 'countedAt' | 'missing'>) => !p.countedAt && !!p.missing?.includes('expired');
