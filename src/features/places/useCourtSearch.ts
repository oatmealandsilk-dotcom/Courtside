import { useEffect, useMemo, useState } from 'react';

import { labelOf, score } from '@/features/places/courtName';
import { courtRows, searchCourtsByName, type Court, type CourtRow } from '@/features/players/courts';
import type { LatLng } from '@/features/players/positions';
import { askStarts, fuzzyMatch } from '@/features/search/fuzzy';
import { plain } from '@/features/search/words';

const NONE: Court[] = [];

/**
 * Courts whose names answer what was typed, for every box that finds a court
 * by name (the map's search, Find Players, the chat's court picker, Search):
 * the courts already loaded around you at once, then, a beat after the
 * second letter, matching courts further away from our own database. One
 * row per place, named courts before unnamed ones, best match, then nearest.
 * Fewer than two letters finds nothing: one letter matches every park.
 *
 * `typos` (the full map's search, Dec 17): names matched the forgiving way
 * (fuzzy.ts: any order, a slip, "Raleigh Racquet" finding The Raleigh Raquet
 * Club), and the database asked for the first letters of the telling words
 * typed rather than the whole first word. Exact and start-of-name matches
 * still come first, then the slips, nearest first within each.
 */
export function useCourtSearch(text: string, near: LatLng | null, loaded: Court[] = NONE, max = 6, { typos = false }: { typos?: boolean } = {}): CourtRow[] {
  const key = plain(text);
  const words = useMemo(() => key.split(' ').filter(Boolean), [key]);
  const enough = key.replace(/\s/g, '').length >= 2;
  // What the database is asked for: the first word typed, or (typos) a start of each telling word.
  const asks = typos ? askStarts(key).join(' ') : words[0] ?? '';
  // The forgiving reading needs to know whether the last word is finished (a space after it).
  const raw = typos ? text.replace(/^\s+/, '') : '';
  const nearLat = near?.lat;
  const nearLng = near?.lng;

  // Kept for the word asked about; every letter after it narrows them like the rest,
  // so a late answer only ever adds rows that still match.
  const [far, setFar] = useState<Court[]>(NONE);
  useEffect(() => {
    const starts = asks.split(' ').filter((w) => w.length >= 2);
    if (nearLat === undefined || nearLng === undefined || !starts.length) return undefined;
    const control = new AbortController();
    const wait = setTimeout(() => {
      // An ask that fails leaves what was found before (as one did before there were two).
      Promise.all(starts.map((w) => searchCourtsByName(w, { lat: nearLat, lng: nearLng }, control.signal).catch(() => null)))
        .then((lists) => {
          const got = lists.filter((l): l is Court[] => !!l);
          if (!control.signal.aborted && got.length) setFar(got.length === 1 ? got[0] : got.flat());
        })
        .catch(() => undefined);
    }, 200);
    return () => { clearTimeout(wait); control.abort(); };
  }, [asks, nearLat, nearLng]);

  return useMemo(() => {
    if (!enough) return [];
    const from = nearLat !== undefined && nearLng !== undefined ? { lat: nearLat, lng: nearLng } : null;
    const ranked = courtRows([...loaded, ...far], from).flatMap((row) => {
      if (typos) {
        const hit = fuzzyMatch(raw, labelOf(row.c));
        return hit === null ? [] : [{ row, rank: hit.tier, cost: hit.tier === 2 ? hit.cost : 0, unnamed: row.c.name === 'Tennis courts' ? 1 : 0 }];
      }
      const rank = score(labelOf(row.c), words);
      return rank === null ? [] : [{ row, rank, cost: 0, unnamed: row.c.name === 'Tennis courts' ? 1 : 0 }];
    });
    ranked.sort((a, b) => a.unnamed - b.unnamed || a.rank - b.rank || a.cost - b.cost || a.row.miles - b.row.miles);
    return ranked.slice(0, max).map((x) => x.row);
  }, [enough, words, raw, typos, loaded, far, nearLat, nearLng, max]);
}
