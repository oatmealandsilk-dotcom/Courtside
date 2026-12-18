import { forced } from '@/features/noBoxes/demoForce';

/**
 * The top of an affiliate's Invites page, "Your earnings" (Dec 17, owner:
 * "Also the top section I'm not the biggest fan of the dark green card").
 * Four looks, the same numbers in each:
 *   today  the session box's own colours: the green card on Clean, the dark
 *          court card on Night (as it shipped).
 *   a      No card: the figure and Paid / Owed / Players counted sit on the
 *          page itself, as Profile's own words do. The one in use. A soft
 *          light of the court's tint can sit behind it (EarningsGlow), off
 *          for now: EARNINGS_GLOW.
 *   b      A light card: the page's own card (the surface, a hairline round
 *          it), dark words, the figure in the brand's green.
 *   c      How it adds up: the figure, then rows on hairlines (players,
 *          downloads from their link, paid, owed), the way the rest of the
 *          page sets its numbers. Owed, what comes next, in the brand's green.
 *
 * The pick is EARNINGS_LOOK, one line. The demo website (no Supabase) can
 * show another for the pictures with ?force=earnings-a (or -b, -c, -today);
 * never the live website or a phone (demoForce).
 */
export type EarningsLook = 'today' | 'a' | 'b' | 'c';

// His pick (Dec 17): "a no card is good, add tiny graident".
export const EARNINGS_LOOK: EarningsLook = 'a';

/**
 * The tiny gradient behind look A (EarningsGlow). Off until the wash he picks
 * for the Tennis profile card (Dec 17: "Gradient needs to look significantly
 * better give some options. They might not even have to be green") can be the
 * one here too. The demo website shows it with ?force=earnings-glow.
 */
export const EARNINGS_GLOW = false;

export function earningsGlow(): boolean {
  return EARNINGS_GLOW || forced('earnings-glow');
}

const LOOKS: readonly EarningsLook[] = ['today', 'a', 'b', 'c'];

export function earningsLook(): EarningsLook {
  for (const look of LOOKS) if (forced(`earnings-${look}`)) return look;
  return EARNINGS_LOOK;
}
