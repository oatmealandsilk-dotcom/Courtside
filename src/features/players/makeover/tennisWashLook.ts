import { forced } from '@/features/noBoxes/demoForce';

/**
 * The soft colour behind your Tennis profile on the Profile tab (and This week on the Tennis profile page, and later
 * behind the earnings on the Invites page). Dec 17, owner, circling it: "Gradient needs to look significantly better
 * give some options. They might not even have to be green". Drawn by components/tennis/makeover/SoftWash (WashBand).
 *
 *  - 'today'  the pale green band as it is (nothing changed).
 *  - 'court'  Your court: a wide soft light from the right edge, in the colour of the court you play on (blue hard,
 *             terracotta clay, green grass; the theme's court colour for indoor or none picked).
 *  - 'cream'  Cream: a warm paper tone across the part, CourtSide's cream on the white page, no colour to speak of.
 *  - 'dusk'   Late light: warm sun high on the right and cool court shade low on the left, meeting in the middle.
 *  - 'lines'  Court lines: no colour, a faint drawing of a court as the television camera sees it, top right, fading
 *             out before the words on the left.
 *  - 'accent' Theme colour: the theme's own colour as one soft light behind the rating (green on Clean).
 *  - 'plain'  Plain: no colour at all, the hairline and the words only.
 *
 * Dec 17, owner, of those: "idk i liked how our old graident was.in terms of like the positioning. give more colors".
 * So 'today-<colour>' is today's band exactly (same shape, place, spread, strength) in another colour:
 *  - 'today-court' Your court: blue for a hard-court player, clay for clay, today's green for grass or indoor.
 *  - 'today-hard' Court blue · 'today-clay' Clay · 'today-sand' Sand · 'today-sky' Sky · 'today-lilac' Lilac ·
 *    'today-sunset' Sunset (peach-pink) · 'today-mint' Mint · 'today-slate' Slate (grey-blue, barely a colour).
 * Night gets a darker version of each; the four city courts keep their own colour, as today.
 *
 * Dec 17, owner, of those: "No these gradients are some dogshit", "Like way before", "The og gradients", and of the
 * Dec 14 card's wash: "Yes more toward that theme, for the cards on the gradient I jus think the green looks like
 * slime". So 'og' is that card's wash (a diagonal from the top-left corner) edge to edge, in a pale sage instead of
 * the mint; Night a dark sage; the city courts keep today's band. On this branch TENNIS_WASH is 'og'.
 *
 * Every look is built from the theme's own colours, so it follows Light, Night and the four city courts. Nothing on it
 * moves. To ship a pick: set TENNIS_WASH. Undo: back to 'today' (the Dec 16 band). The demo website (no Supabase) shows any of them with
 * ?force=wash-today-sky (wash-today-clay, wash-court, …) for comparison pictures.
 */
export type WashColour = 'court' | 'hard' | 'clay' | 'sand' | 'sky' | 'lilac' | 'sunset' | 'mint' | 'slate';
export type TennisWash = 'today' | 'og' | `today-${WashColour}` | 'court' | 'cream' | 'dusk' | 'lines' | 'accent' | 'plain';
export const TENNIS_WASH: TennisWash = 'og';

const COLOURS: readonly WashColour[] = ['court', 'hard', 'clay', 'sand', 'sky', 'lilac', 'sunset', 'mint', 'slate'];
const LOOKS: readonly TennisWash[] = ['today', 'og', ...COLOURS.map((c) => `today-${c}` as const), 'court', 'cream', 'dusk', 'lines', 'accent', 'plain'];

/** The look to draw: the demo's ?force=wash-… pick for this page load, else TENNIS_WASH. */
export function tennisWash(): TennisWash {
  return LOOKS.find((look) => forced(`wash-${look}`)) ?? TENNIS_WASH;
}
