/**
 * Whether the app coming to the front is a real return, or only the end of a
 * glance (Dec 14 sweep). An iPhone says 'inactive' and then 'active' for
 * Control Center, the notification shade, a permission question or a peek at
 * the other open apps: the app never left, its live connections are up, and
 * reconnecting them and asking for everything again landed on the very moment
 * of the next touch. Leaving for real says 'background' on every phone, and in
 * a browser. Held 'inactive' this long (a call across the whole screen, say),
 * it counts as having left.
 */
const GLANCE_MS = 30_000;

/** Told every app state as it changes; true when that change is a real return. `now`: the state as the watching starts. */
export function comingBack(now: string | null | undefined, clock: () => number = Date.now): (state: string) => boolean {
  let left = now === 'background';
  let quietSince = now === 'inactive' ? clock() : 0;
  return (state) => {
    if (state === 'active') {
      const back = left || (quietSince > 0 && clock() - quietSince >= GLANCE_MS);
      left = false;
      quietSince = 0;
      return back;
    }
    if (state === 'background') left = true;
    else if (!quietSince) quietSince = clock();
    return false;
  };
}
