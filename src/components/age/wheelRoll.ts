/**
 * How the birthday wheel moves once the finger lets go (Dec 29, Robert: "even more satisfying
 * like Apple's"), and where each row sits on its drum. All of it is plain sums, so the phone's
 * animation thread and the website share it.
 *
 * A flick coasts, losing speed evenly the way the iPhone's own lists do, and as it comes up to its
 * last row a soft pull draws it into place, like a notch. A small nudge is that pull alone. A flick
 * into the end of the years runs a little past the last one and comes back.
 */

/** How much of a flick's speed carries on: at 1000 points a second it goes 400 points further. */
export const COAST = 0.4;
/** The pull into the last row after a coast, and the firmer one for a nudge, a tap or the end of the years. */
const NOTCH = 7.5;
const SNAP = 12;

export interface Roll {
  from: number;
  target: number;
  /** The coast: starting speed (points a second), how fast it fades, and when the pull takes over (seconds). */
  speed: number;
  fade: number;
  coast: number;
  /** The pull: how far from the row and how fast it is moving when it starts, and how firm it is. */
  off: number;
  going: number;
  pull: number;
  /** The whole roll, in ms. */
  ms: number;
}

/** Where the wheel stands `t` seconds into a roll. */
export function rollAt(r: Roll, t: number): number {
  'worklet';
  if (t < r.coast) return r.from + r.speed * r.fade * (1 - Math.exp(-t / r.fade));
  const s = t - r.coast;
  return r.target + (r.off + (r.going + r.pull * r.off) * s) * Math.exp(-r.pull * s);
}

/** The roll from `from` to `target` (points) for a wheel let go at `speed` (points a second, down the list positive). */
export function planRoll(from: number, target: number, speed: number, row: number): Roll {
  'worklet';
  const far = target - from;
  const way = Math.sign(far);
  const onward = speed * way;
  const r: Roll = { from, target, speed, fade: COAST, coast: 0, off: -far, going: speed, pull: SNAP, ms: 0 };
  if (onward > 0 && onward * COAST > Math.abs(far) + row) {
    // More speed than there are rows left: the end of the years. It arrives still moving and gives a little.
    r.coast = -COAST * Math.log(1 - Math.abs(far) / (onward * COAST));
    r.off = 0;
    r.going = way * (onward - Math.abs(far) / COAST);
  } else if (Math.abs(far) > row * 1.5 && onward * COAST > Math.abs(far) - row) {
    // Only a flick with the speed to get there: let go gently past the end, the pull alone brings it back.
    r.fade = Math.abs(far) / onward;
    r.coast = r.fade * Math.log(Math.abs(far) / row);
    r.off = -way * row;
    r.going = (way * row) / r.fade;
    r.pull = NOTCH;
  }
  // However hard the flick, it never swings much more than a row past where it stops.
  const most = row * 1.2 * Math.E * r.pull;
  r.going = Math.max(-most, Math.min(most, r.going));
  // Done once it is within a third of a point and staying there.
  let t = r.coast + 1 / r.pull;
  while (t < 6 && Math.abs(rollAt(r, t) - target) > 0.3) t += 1 / 60;
  r.ms = t * 1000;
  return r;
}

/** Pulled `over` points past the end: how far the wheel gives, less and less, as the iPhone's lists do. */
export function give(over: number, height: number): number {
  'worklet';
  return (over * height * 0.55) / (height + 0.55 * over);
}

/** The other way round: how far the finger pulled for the wheel to have given `by`. */
export function ungive(by: number, height: number): number {
  'worklet';
  const b = Math.min(by, height * 0.9);
  return (b * height) / (0.55 * (height - b));
}

/** The drum: five rows high seen from the front, so its rows turn away and close up towards its edges. */
const RADIUS = 2.5;

/** The row `d` rows round the drum from the middle: how far down it sits (in rows), how much it is squashed, 0 once it is round the back. */
export function onDrum(d: number): { y: number; squash: number } {
  'worklet';
  const angle = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, d / RADIUS));
  return { y: RADIUS * Math.sin(angle), squash: Math.cos(angle) };
}

/** The row under a finger `y` rows down from the middle. */
export function rowUnder(y: number): number {
  'worklet';
  return Math.round(RADIUS * Math.asin(Math.max(-1, Math.min(1, y / RADIUS))));
}
