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
  /** The place it aims for (1: right under the first picture; then every SPACE_EVERY pictures). */
  target: number;
  /** It may go past the last picture when no place is free (the posts are in, or it is the follow block). */
  tail: boolean;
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
 * rows around them now; one whose row has gone is seated again. Every other extra, in the order given: the first free
 * place at or after its `target`, at least two places after the extra before it, with no extra in the place either side
 * of it (never two places in a row); with none free, under every row (in order) when it may (`tail`), else not yet. Once
 * one has gone past the last picture, every one after it does too, so they keep their order.
 */
export function placeExtras(rows: readonly SpacedRow[], head: number, extras: readonly SpacedExtra[], pinned: ReadonlyMap<string, string>): ExtraPlaces {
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
  // The kept ones first, so the others keep clear of them.
  const kept = new Map<string, { row: number; place: number }>();
  const taken = new Set<number>();
  for (const e of extras) {
    const anchor = pinned.get(e.key);
    const row = anchor === undefined ? undefined : index.get(anchor);
    if (row === undefined) continue;
    const place = placeOf(row);
    kept.set(e.key, { row, place });
    if (Number.isFinite(place) && place > 0) taken.add(place);
  }
  let prev = -Infinity;
  for (const e of extras) {
    const k = kept.get(e.key);
    if (k) { put(k.row, e.key); prev = k.place; continue; }
    let found = 0;
    if (prev !== Infinity) {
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
    } else if (e.tail) {
      end.push(e.key);
      prev = Infinity;
    }
  }
  return { after, end };
}
