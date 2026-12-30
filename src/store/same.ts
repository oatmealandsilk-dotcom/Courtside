import { useRef } from 'react';

/*
 * What is handed down to the pages stays the very same list or object while it says the same (Dec 30): a page is drawn
 * again only when something it reads has changed, and a new copy of the same thing counts as a change.
 */

/** The very same rows in the same order. */
export const sameList = <T>(a: readonly T[], b: readonly T[]): boolean => a === b || (a.length === b.length && a.every((x, i) => x === b[i]));

/** The same members, whatever their order. */
export const sameSet = <T>(a: ReadonlySet<T>, b: ReadonlySet<T>): boolean => a === b || (a.size === b.size && [...a].every((x) => b.has(x)));

/** `next`, or the one given last time while that says the same. */
export function useSame<T>(next: T, same: (a: T, b: T) => boolean): T {
  const kept = useRef(next);
  if (kept.current !== next && !same(kept.current, next)) kept.current = next;
  return kept.current;
}

/** Whether two pieces of plain data say the same, all the way down. A field left out and one that is undefined are the same. */
export function sameData(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || !a || !b) return false;
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    for (let i = 0; i < a.length; i += 1) if (!sameData(a[i], b[i])) return false;
    return true;
  }
  const x = a as Record<string, unknown>, y = b as Record<string, unknown>;
  for (const k in x) if (!sameData(x[k], y[k])) return false;
  for (const k in y) if (y[k] !== undefined && !(k in x)) return false;
  return true;
}

const idOf = (row: unknown) => (row && typeof row === 'object' ? (row as { id?: unknown }).id : undefined);

/** `next` with every row that says the same as it did being the very row it was, and the very list it was when all do. */
function steadyRows(was: readonly unknown[], next: readonly unknown[]): readonly unknown[] {
  let byId: Map<unknown, unknown> | undefined;
  let all = was.length === next.length, some = false;
  const rows = next.map((row, i) => {
    let had = was[i];
    if (had === row) return row;
    const id = idOf(row);
    // Moved (a new one came in above it, say): found by its id.
    if (id !== undefined && idOf(had) !== id) {
      all = false;
      byId ??= new Map(was.map((x) => [idOf(x), x]));
      had = byId.get(id);
      if (had === row) return row;
    }
    if (had !== undefined && sameData(had, row)) { some = true; return had; }
    all = false;
    return row;
  });
  return all ? was : some ? rows : next;
}

/** A list made anew from another, each row that says the same being the very one given last time (steadyRows). */
export function useSteadyRows<T>(next: T[]): T[] {
  const kept = useRef(next);
  if (kept.current !== next) kept.current = steadyRows(kept.current, next) as T[];
  return kept.current;
}

/**
 * The state with whatever came back the same kept as it was: reading everything again (a pull, coming back to the app, the
 * fresh load over the saved copy) makes a new copy of every list, and with nothing new in them every page of the app was
 * drawn again, thousands of parts. Only what really changed is new here.
 */
export function useSteady<T extends object>(state: T): T {
  const kept = useRef({ from: state, gives: state });
  if (kept.current.from !== state) {
    const was = kept.current.gives as Record<string, unknown>;
    const gives = { ...state } as Record<string, unknown>;
    let all = true;
    for (const key in gives) {
      const a = was[key], b = gives[key];
      if (a === b) continue;
      if (Array.isArray(a) && Array.isArray(b)) gives[key] = steadyRows(a, b);
      else if (sameData(a, b)) gives[key] = a;
      if (gives[key] !== a) all = false;
    }
    kept.current = { from: state, gives: (all ? was : gives) as T };
  }
  return kept.current.gives;
}
