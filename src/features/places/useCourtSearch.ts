import { useEffect, useMemo, useRef, useState } from 'react';

import { EXACT, labelOf, nameWords, score } from '@/features/places/courtName';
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
 * typed rather than the words themselves (those too, when a start brings back
 * more courts than fit). Exact and start-of-name matches still come first,
 * then the slips, nearest first within each.
 *
 * `anywhere`: `near` only stands in for a town that isn't known (positions
 * homeIsStandIn), so courts of that name are looked for everywhere, not round it.
 */
export function useCourtSearch(text: string, near: LatLng | null, loaded: Court[] = NONE, max = 6, { typos = false, anywhere = false, tries = 0, onFailed }: { typos?: boolean; anywhere?: boolean; /** Counted up: asks again (Try again). */ tries?: number; /** Whether the last ask got no answer at all (offline), so a page never says there is no such court then. */ onFailed?: (failed: boolean) => void } = {}): CourtRow[] {
  const key = plain(text);
  const words = useMemo(() => nameWords(key), [key]);
  const enough = words.join('').length >= 2;
  // What the database is asked for: every word typed, or (typos) a start of each telling word.
  const all = words.join(' ');
  const starts = typos ? askStarts(key).join(' ') : '';
  // The forgiving reading needs to know whether the last word is finished (a space after it).
  const raw = typos ? text.replace(/^\s+/, '') : '';
  const nearLat = near?.lat;
  const nearLng = near?.lng;

  // Kept for the words asked about; every letter after them narrows them like the rest,
  // so a late answer only ever adds rows that still match (never an older one over a newer).
  const [far, setFar] = useState<Court[]>(NONE);
  const asked = useRef(0);
  const heard = useRef(0);
  const failed = useRef(onFailed);
  failed.current = onFailed;
  useEffect(() => {
    if (nearLat === undefined || nearLng === undefined || !enough) return undefined;
    const ask = (what: string, once = false) => searchCourtsByName(what, { lat: nearLat, lng: nearLng }, anywhere, once).catch(() => null);
    const wait = setTimeout(() => {
      const mine = ++asked.current;
      void (async () => {
        const got = await Promise.all(starts ? starts.split(' ').map((w) => ask(w, true)) : [ask(all)]);
        if (starts && got.some((x) => x?.cut)) got.push(await ask(all));
        // An ask that fails leaves what was found before (as one did before there were two).
        const lists = got.flatMap((x) => (x ? [x.courts] : []));
        if (mine === asked.current) failed.current?.(!lists.length);
        if (!lists.length || mine < heard.current) return;
        heard.current = mine;
        setFar(lists.length === 1 ? lists[0] : lists.flat());
      })();
    }, 200);
    return () => clearTimeout(wait);
  }, [all, starts, enough, nearLat, nearLng, anywhere, tries]);

  return useMemo(() => {
    if (!enough) return [];
    const from = nearLat !== undefined && nearLng !== undefined ? { lat: nearLat, lng: nearLng } : null;
    const ranked = courtRows([...loaded, ...far], from).flatMap((row) => {
      if (typos) {
        const hit = fuzzyMatch(raw, labelOf(row.c));
        // (One called just what was typed comes first here too.)
        return hit === null ? [] : [{ row, rank: score(labelOf(row.c), words) === EXACT ? EXACT : hit.tier, cost: hit.tier === 2 ? hit.cost : 0, unnamed: row.c.name === 'Tennis courts' ? 1 : 0 }];
      }
      const rank = score(labelOf(row.c), words);
      return rank === null ? [] : [{ row, rank, cost: 0, unnamed: row.c.name === 'Tennis courts' ? 1 : 0 }];
    });
    ranked.sort((a, b) => a.unnamed - b.unnamed || a.rank - b.rank || a.cost - b.cost || a.row.miles - b.row.miles);
    return ranked.slice(0, max).map((x) => x.row);
  }, [enough, words, raw, typos, loaded, far, nearLat, nearLng, max]);
}
