import type { ID, TaggedCourt } from '@/data/types';

/**
 * An edit of a post or a thread that didn't save (no connection, say), kept on this phone so Edit opens with it already
 * typed instead of the old words. By what was edited: only the last edit sent of it, and only until Edit has opened with it.
 */
export interface UnsavedEdit { title?: string; body: string; taggedUserIds?: ID[]; location?: string; court?: TaggedCourt | null }

const edits = new Map<ID, { edit: UnsavedEdit; failed: boolean }>();

/** While edits of something are on their way: what the server has of it, and what each edit still out makes of it. */
const out = new Map<ID, { said: unknown; line: { now: unknown }[] }>();
/**
 * An edit of `id` setting off: from what the page said just before (`was`) to what it says now. With another one still on
 * its way, `was` is that one's words, which may never be saved: two that both failed left the first one's on the screen
 * (sweep Dec 30). `landed`: it is saved (`has`: as the server put it, when that is not just what was sent). `failed`: it is
 * not, and what comes back is what the page should say instead: the edit before it while that one is still out, else what
 * the server has.
 */
export function editSetsOff<T>(id: ID, was: T, now: T): { landed: (has?: T) => void; failed: () => T } {
  const held = (out.get(id) as { said: T; line: { now: T }[] } | undefined) ?? { said: was, line: [] };
  const mine = { now };
  held.line.push(mine);
  out.set(id, held);
  const over = () => { held.line = held.line.filter((one) => one !== mine); if (!held.line.length && out.get(id) === held) out.delete(id); };
  return {
    landed: (has = now) => { held.said = has; over(); },
    failed: () => { over(); return held.line.length ? held.line[held.line.length - 1].now : held.said; },
  };
}
/** Whether an edit of it is still on its way: the page then says more than anything read from the server. */
export const editUnderWay = (id: ID): boolean => out.has(id);

/** The longest an edit waits for the one before it to be saved, counted from when that one set off. */
const TURN_MS = 5000;
/** One save of an edit: whether it has set off, whether it was saved (once it has its answer), and the one sent after it with the same words. */
interface Turn { off: boolean; saved?: boolean; again: () => void; redo?: Turn }
const turns = new Map<ID, { open: number; turn: Promise<unknown>; newest?: Turn }>();
/**
 * The edits of one thing are saved one after another, in the order they were made. Sent as they came, one that was slow got
 * through after a newer one and its old words were back, for everybody (sweep Dec 29). None waits longer than TURN_MS for
 * the one before it, which can hang for minutes: then both are on their way, nobody can tell which of them the server
 * took last, and once the slow one has its answer the newest is sent once more.
 * `answered`: whether it was saved, in what `send` gave (once more, should it be sent once more). `first`: the save of the
 * thing itself, still on its way; waited for to the end, as until then there is nothing on the server to change.
 * `send` never throws.
 */
export function editInTurn<R>(id: ID, send: () => Promise<R>, saved: (r: R) => boolean, answered: (r: R) => void, first?: Promise<unknown>): void {
  const queue = (wanted: () => boolean): Turn => {
    const held = turns.get(id) ?? { open: 0, turn: Promise.resolve() };
    turns.set(id, held);
    held.open += 1;
    const before = held.turn;
    // (Not one that turned out not to be saved: its own note offers Try again.)
    const mine: Turn = { off: false, again: () => { mine.redo = queue(() => mine.saved !== false); } };
    held.newest = mine;
    const over = () => { held.open -= 1; if (!held.open && turns.get(id) === held) turns.delete(id); };
    held.turn = (async () => {
      await first?.catch(() => undefined);
      await before.catch(() => undefined);
      if (!wanted()) { over(); return; }
      mine.off = true;
      const sent = send().then((r) => {
        mine.saved = saved(r);
        // (Not saved, but sent once more by now: that one speaks for it.)
        if (mine.saved || !mine.redo?.off) answered(r);
        if (held.newest !== mine && held.newest?.off) held.newest.again();
      }).finally(over);
      await Promise.race([sent, new Promise((go) => setTimeout(go, TURN_MS))]);
    })();
    return mine;
  };
  queue(() => true);
}

export function sendingEdit(id: ID, edit: UnsavedEdit) { edits.set(id, { edit, failed: false }); }
/** False when it was edited again since: that newer edit counts, whether it has landed yet or not, and this one is let go. */
export function keepUnsavedEdit(id: ID, edit: UnsavedEdit): boolean {
  if (edits.get(id)?.edit !== edit) return false;
  edits.set(id, { edit, failed: true });
  return true;
}
/** Whether something newer than `edit` has been sent for it (a "Try again" still up from before would put the old words back). */
export function editedSince(id: ID, edit: UnsavedEdit): boolean { const last = edits.get(id); return !!last && last.edit !== edit; }
export function peekUnsavedEdit(id: ID): UnsavedEdit | undefined { const last = edits.get(id); return last?.failed ? last.edit : undefined; }
export function clearUnsavedEdit(id: ID) { if (edits.get(id)?.failed) edits.delete(id); }
