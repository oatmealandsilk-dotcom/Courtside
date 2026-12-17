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
 * Every look is built from the theme's own colours, so it follows Light, Night and the four city courts. Nothing on it
 * moves. To ship a pick: set TENNIS_WASH. Undo: back to 'today'. The demo website (no Supabase) shows any of them with
 * ?force=wash-court (wash-cream, wash-dusk, …) for comparison pictures.
 */
export type TennisWash = 'today' | 'court' | 'cream' | 'dusk' | 'lines' | 'accent' | 'plain';
export const TENNIS_WASH: TennisWash = 'today';

const LOOKS: readonly TennisWash[] = ['today', 'court', 'cream', 'dusk', 'lines', 'accent', 'plain'];

/** The look to draw: the demo's ?force=wash-… pick for this page load, else TENNIS_WASH. */
export function tennisWash(): TennisWash {
  return LOOKS.find((look) => forced(`wash-${look}`)) ?? TENNIS_WASH;
}
