import { useEffect, useRef, useState } from 'react';

import type { ID } from '@/data/types';
import type { LookFor } from './whereTo';

/*
 * "Sam commented on your post: nice serve", tapped before that comment has
 * reached the phone (an alert on the lock screen, say): the tap leaves word
 * here of what it was about, and the page it opens finds that comment once its
 * comments have come in, then goes to it as if its address had named it.
 *
 * Kept in memory only, never in the address: those are somebody's words, and
 * the website's address bar is no place for them.
 */

interface Asked { key: string; look: LookFor; at: number }

/** Left for a page that is about to open: long enough for a slow start, gone before anyone could open that page for something else. */
const KEPT_MS = 15_000;
/** The comment itself gets this long to come in before the nearest one in time will do. */
const SETTLE_MS = 2_500;
/** After this the page is being read: nothing that comes in later moves it. */
const GIVE_UP_MS = 12_000;
/** Taken by its page, it is let go of this soon after: as the app opens, a page can be built twice. */
const TAKEN_MS = 1_500;

let left: Asked | null = null;
const pages = new Set<(asked: Asked) => void>();

/** For the page about to open on `key` (whereTo's pageKey). */
export function leaveWord(key: string, look: LookFor) {
  left = { key, look, at: Date.now() };
}

/** For the page already in front on `key`. */
export function tellPage(key: string, look: LookFor) {
  const asked = { key, look, at: Date.now() };
  pages.forEach((hear) => hear(asked));
}

const waitingFor = (key: string): Asked | null => (left && left.key === key && Date.now() - left.at < KEPT_MS ? left : null);

/**
 * The comment or reply a page is opened at: the one its address names
 * (`?at=`), or the one an alert was about, once `find` finds it among what has
 * loaded (`late`: everything should be in by now). Whichever was asked last.
 * `looking`: still on its way. `asked`: changes with each alert that asks, for
 * a page that should read the server again for it (0: none has). `missing`: it
 * should be here by now and is not, and `sure` says that can be told (whereTo's
 * canMiss): once the page has read the server too, it was deleted.
 */
export function useAskedAt(key: string, address: string | undefined, find: (look: LookFor, late: boolean) => ID | undefined, loaded: unknown[], sure: (look: LookFor) => boolean = () => false): { at: string | undefined; looking: boolean; asked: number; missing: boolean } {
  const [asked, setAsked] = useState<Asked | null>(() => waitingFor(key));
  const [found, setFound] = useState<{ id: ID; address: string | undefined } | null>(null);
  const [late, setLate] = useState(false);
  const [over, setOver] = useState(false);
  const [none, setNone] = useState<Asked | null>(null);
  useEffect(() => {
    // Taken: the next time this page opens, for something else, it opens as usual.
    const taken = left?.key === key ? left : null;
    if (taken) setTimeout(() => { if (left === taken) left = null; }, TAKEN_MS);
    const hear = (next: Asked) => {
      if (next.key !== key) return;
      setLate(false);
      setOver(false);
      setAsked(next);
    };
    pages.add(hear);
    return () => { pages.delete(hear); };
  }, [key]);
  useEffect(() => {
    if (!asked) return undefined;
    const settled = setTimeout(() => setLate(true), SETTLE_MS);
    const done = setTimeout(() => setOver(true), GIVE_UP_MS);
    return () => { clearTimeout(settled); clearTimeout(done); };
  }, [asked]);
  const answered = useRef<Asked | null>(null);
  const findRef = useRef(find);
  findRef.current = find;
  useEffect(() => {
    if (!asked || over || answered.current === asked) return;
    const id = findRef.current(asked.look, late);
    if (!id) { if (late) setNone(asked); return; }
    answered.current = asked;
    setFound({ id, address });
  }, [asked, late, over, address, ...loaded]); // eslint-disable-line react-hooks/exhaustive-deps
  // An address that has changed since (another alert, this one's comment known) wins.
  const at = found && found.address === address ? found.id : address;
  // (Looked for once more as this draws, so one that has just come in is never called gone for a moment.)
  const missing = !!asked && none === asked && answered.current !== asked && sure(asked.look) && !find(asked.look, true);
  return { at, looking: !!asked && !over && answered.current !== asked, asked: asked?.at ?? 0, missing };
}
