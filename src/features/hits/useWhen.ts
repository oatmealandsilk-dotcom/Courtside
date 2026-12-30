import { useEffect, useRef, useState } from 'react';

/** The longest a timer can wait (about 24 days); a time further off is looked at again then. */
const LONGEST_MS = 2_000_000_000;

/**
 * Calls `then` as that time comes, while this is on screen. A hit ends by the clock, with nothing else changing: a chat
 * left open went on offering "I'm in" on one from yesterday.
 */
export function useWhen(at: number | undefined, then: () => void): void {
  const latest = useRef(then);
  latest.current = then;
  useEffect(() => {
    if (at === undefined || at <= Date.now()) return undefined;
    let timer: ReturnType<typeof setTimeout>;
    const wait = () => {
      const left = at - Date.now();
      if (left <= 0) latest.current(); else timer = setTimeout(wait, Math.min(left, LONGEST_MS));
    };
    wait();
    return () => clearTimeout(timer);
  }, [at]);
}

/** Whether that time has come, drawn again as it does. */
export function usePassed(at: number | undefined): boolean {
  const [, again] = useState(0);
  useWhen(at, () => again((n) => n + 1));
  return at !== undefined && at <= Date.now();
}
