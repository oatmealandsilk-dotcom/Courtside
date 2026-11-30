/*
 * headingTweaks 7 'one' (the iPhone's Community, Nov 30, owner: "it should not be too many things between photos"): at
 * most one row between two photos. The two decisions, as plain functions of the rows (no drawing), used by the gallery
 * (ActivitiesList: useGalleryFeed draws each run as one drop-down, useGalleryInPage seats the page's own rows).
 */

/**
 * A row as the spacing sees it: its key, whether it is a picture's card, and (a drop-down) the keys of the rows it holds,
 * so something kept under one of those rows stays under the drop-down it went into.
 */
export interface SpacedRow { key: string; photo: boolean; parts?: readonly string[] }

/**
 * The runs of rows without a picture, as [from, to) index pairs: the rows between two pictures, above the first and past
 * the last, below the first `head` rows (your own sessions logged since the page opened, never folded). A row in `alone`
 * (one opened as it was, say) stands on its own: it is a run by itself, and splits the run it was in.
 */
export function runsOf(rows: readonly SpacedRow[], head: number, alone: ReadonlySet<string>): [number, number][] {
  const out: [number, number][] = [];
  let from = -1;
  const close = (to: number) => {
    if (from >= 0 && to > from) out.push([from, to]);
    from = -1;
  };
  for (let i = Math.max(0, head); i < rows.length; i++) {
    const r = rows[i];
    if (r.photo) { close(i); continue; }
    if (alone.has(r.key)) { close(i); out.push([i, i + 1]); continue; }
    if (from < 0) from = i;
  }
  close(rows.length);
  return out;
}

/** One of the page's own rows to seat among the pictures (People you may know, Open hits, the courts…). */
export interface SpacedExtra {
  key: string;
  /** The place it aims for (every SPACE_EVERY pictures). */
  target: number;
  /** It may go past the last picture when no place is free (the posts are in, or it is the follow block). */
  tail: boolean;
  /**
   * A spot of its own (the follow block's, headingTweaks 4B): right under this row, whatever else sits in that place;
   * `null`: under every row (there are fewer rows than its spot). Its place is then taken, so the others keep clear of it.
   */
  under?: string | null;
  /**
   * Put away after the reader had it on screen (People you may know's Not now): never drawn, but its place stays taken,
   * and the extras after it keep clear of it as before, so none moves up into the room it left; until a pull.
   */
  ghost?: boolean;
}

export interface ExtraPlaces {
  /** Row index → the extras right under that row, in order. */
  after: Map<number, string[]>;
  /** Under every row, past the last picture, in order. */
  end: string[];
}

/**
 * Where each extra goes. A place n (from 1) is the room between the n-th picture under the head and the next one; it is
 * free when no row sits there. `pinned`: extras kept where they are (the key of the row just above each), whatever the
 * rows around them now; one whose row has gone is seated again. An extra with a spot of its own (`under`) goes there.
 * Every other extra, in the order given: the first free place at or after its `target`, at least two places after the
 * extra before it, with no extra in the place either side of it (never two places in a row); with none free, under every
 * row (in order) when it may (`tail`), else not yet. While more pages may still come (`final` false: a later page may
 * bring the pictures that give the rest a place), only ONE extra waits past the last picture: the rest wait for a place,
 * so a page of pictures landing under them never leaves a pile of them between two pictures; and only under nothing, or
 * under one drop-down (which a later page's rows join): a single row there the reader has seen stays on its own when
 * the page lands, its rows becoming a drop-down of their own under it. (With no picture at all there is nothing for them
 * to pile between: they all show, as a new player's list does today.) Once one has gone past the last picture, every
 * one after it does too (or waits), so they keep their order.
 */
export function placeExtras(rows: readonly SpacedRow[], head: number, extras: readonly SpacedExtra[], pinned: ReadonlyMap<string, string>, final = true): ExtraPlaces {
  const photos: number[] = [];
  for (let i = Math.max(0, head); i < rows.length; i++) if (rows[i].photo) photos.push(i);
  const index = new Map<string, number>();
  rows.forEach((r, i) => {
    index.set(r.key, i);
    for (const part of r.parts ?? []) if (!index.has(part)) index.set(part, i);
  });
  // The place under row i: 0 above the first picture, n between the n-th and the next, Infinity past the last.
  const placeOf = (i: number) => {
    if (!photos.length || i >= photos[photos.length - 1]) return Infinity;
    if (i < photos[0]) return 0;
    let n = 0;
    while (n < photos.length && photos[n] <= i) n += 1;
    return n;
  };
  const after = new Map<number, string[]>();
  const end: string[] = [];
  const put = (i: number, key: string) => {
    const list = after.get(i);
    if (list) list.push(key); else after.set(i, [key]);
  };
  // The kept ones (and those with a spot of their own) first, so the others keep clear of them.
  const kept = new Map<string, { row: number; place: number }>();
  const taken = new Set<number>();
  for (const e of extras) {
    const anchor = pinned.get(e.key) ?? (e.ghost ? undefined : e.under ?? undefined);
    const row = anchor === undefined ? undefined : index.get(anchor);
    if (row === undefined) continue;
    const place = placeOf(row);
    kept.set(e.key, { row, place });
    if (Number.isFinite(place) && place > 0) taken.add(place);
  }
  let prev = -Infinity;
  // How many are drawn past the last picture, and whether one more may wait there while more pages may come (nothing
  // past the last picture, or one drop-down).
  let past = 0;
  const trail = photos.length ? rows.length - 1 - photos[photos.length - 1] : 0;
  const room = trail === 0 || (trail === 1 && !!rows[rows.length - 1].parts?.length);
  for (const e of extras) {
    const k = kept.get(e.key);
    if (k) {
      prev = k.place;
      if (e.ghost) continue;
      put(k.row, e.key);
      if (k.place === Infinity) past += 1;
      continue;
    }
    // (Gone, and its row gone with it: nothing to keep clear of.)
    if (e.ghost) continue;
    let found = 0;
    if (prev !== Infinity && e.under !== null) {
      for (let n = Math.max(1, e.target, prev + 2); n < photos.length; n++) {
        if (photos[n] !== photos[n - 1] + 1) continue;
        if (taken.has(n) || taken.has(n - 1) || taken.has(n + 1)) continue;
        found = n;
        break;
      }
    }
    if (found) {
      put(photos[found - 1], e.key);
      taken.add(found);
      prev = found;
    } else if (e.under === null || (e.tail && (final || !photos.length || (past === 0 && room)))) {
      end.push(e.key);
      prev = Infinity;
      past += 1;
    } else {
      // (Not yet: the ones after it wait too, so the order holds.)
      prev = Infinity;
    }
  }
  return { after, end };
}
