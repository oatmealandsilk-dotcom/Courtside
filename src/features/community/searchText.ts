import { useMemo, useSyncExternalStore } from 'react';

/**
 * What is typed in Community's search box, kept outside the page (Jan 1, owner: "And smoother"): each letter draws the
 * box and the list of results again, never the whole of Community behind them (the map, the players row, the activity),
 * which it used to and which is what made typing catch. The page itself only knows whether the search is open.
 */
export interface SearchText {
  get: () => string;
  set: (text: string) => void;
  on: (heard: () => void) => () => void;
}

export function useSearchText(): SearchText {
  return useMemo(() => {
    let text = '';
    const all = new Set<() => void>();
    return {
      get: () => text,
      set: (next) => { if (next !== text) { text = next; all.forEach((heard) => heard()); } },
      on: (heard) => { all.add(heard); return () => { all.delete(heard); }; },
    };
  }, []);
}

/** The words typed, for what shows them. */
export const useTyped = (text: SearchText) => useSyncExternalStore(text.on, text.get, text.get);
