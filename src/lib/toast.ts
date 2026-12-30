import { useEffect, useState } from 'react';

/** How a question about someone is drawn (ToastMessage.look). */
export type HitNoteLook = 'hit';

export interface ToastMessage {
  id: number;
  title: string;
  body?: string;
  /** Ionicons glyph name, or 'hit' for the app's own hit mark (HitGlyph). */
  icon?: string;
  /**
   * Where a tap on the toast goes: for one that tells you something happened, the thing it is about (its address from
   * features/notifications/whereTo popUp). None for one that only confirms what is in front of you, or says to try again.
   */
  href?: string;
  /**
   * A mark drawn in a brand-coloured disc instead of the plain icon:
   * 'session' (the zone bars, "Tennis detected"), 'logged' (a tick that
   * draws itself, "Logged"), 'flyby' (two people, "3 others were at Alder
   * Park today"), or 'record' (a record's rosette in a gold disc, "New record!").
   */
  glyph?: 'session' | 'logged' | 'flyby' | 'record';
  /**
   * A number on the right, under a thin rule: "10 day streak". It rolls up
   * from `from` as the toast lands, only when it grew (without `from`, from
   * the one before); otherwise it holds still.
   */
  stat?: { value: number; label: string; from?: number };
  /**
   * A small text button on the right, such as "Undo". Tapping it runs
   * `onPress` and closes the toast. A toast with one stays up longer, so
   * there is time to reach it.
   */
  action?: { label: string; onPress: () => void };
  /**
   * A quieter second button just before `action`, for a question with two
   * answers ("Still playing? · Keep going · Finish"). Tapping it runs
   * `onPress` and closes the toast, as `action` does.
   */
  secondary?: { label: string; onPress: () => void };
  /**
   * A note that has to be read, not glanced at: why something was refused.
   * It stays up much longer, its words wrap onto more lines instead of being
   * cut off with "…", and a tap puts it away once read.
   */
  long?: boolean;
  /**
   * How long it stays up, for a question that must not slip by unseen ("How
   * was the hit?"). A flick or a tap still puts it away sooner.
   */
  holdMs?: number;
  /**
   * Drawn as a question about someone, not a quick note: a bigger card with a
   * soft tint, their picture (or the hit's own mark, with no `person`), the
   * words, a filled button, and a thin line that runs down while it waits
   * ("How was the hit with Mira?").
   */
  look?: HitNoteLook;
  /** Whose picture the `look` card shows. */
  person?: { name: string; seed: string; uri?: string };
  /**
   * The same said short, for the one-line look (theme/look TOAST_LOOK 'line'):
   * "Up to hit till 10pm · friends can see you". Without it that look shows
   * the title, then the words after it.
   */
  line?: string;
  /** Which note this is, for a look tried on one note first (theme/look TOAST_LOOK_FOR): 'up-to-hit', the one after Up to hit. */
  about?: 'up-to-hit';
  /**
   * Told once how it went, and how long it was up: it stayed its full time,
   * was tapped, its button was used, it was flicked away, another toast took
   * its place first ('replaced'), or the caller took it back ('withdrawn').
   */
  onClosed?: (how: ToastClosed, upMs: number) => void;
}

export type ToastClosed = 'timeout' | 'tap' | 'action' | 'flick' | 'replaced' | 'withdrawn';

type Listener = (toast: ToastMessage) => void;
const listeners = new Set<Listener>();
const withdrawers = new Set<(id: number) => void>();
let counter = 0;
/** The toast up now, until the shell says it has gone (`closed`). */
let upId: number | null = null;
/** When the last toast saying something went wrong was shown (0: none since the app opened). */
let troubleShownAt = 0;

/** The icons the app's toasts use when something went wrong or did not go through. */
const TROUBLE_ICONS = new Set(['alert-circle-outline', 'alert', 'alert-circle', 'cloud-offline-outline', 'warning-outline', 'warning']);
/** And the words, for one with no such icon ("That didn’t go through. Try again."). */
const TROUBLE_WORDS = /\b(couldn[’']t|could not|didn[’']t (go|send|save|post|load|work)|wasn[’']t (sent|saved|posted)|hasn[’']t saved|went wrong|failed|try again)\b/i;

/** Until then, a toast saying something went wrong is not shown: the reason was just given (`sayWhy`). */
let whyUntil = 0;
/** How long after a reason the "Check your connection and try again" that follows it is kept back. */
const WHY_MS = 2500;

/** Whether a toast says something went wrong (its icon, or its words). */
export function isTrouble(toast: Pick<ToastMessage, 'title' | 'body' | 'icon'>): boolean {
  return (!!toast.icon && TROUBLE_ICONS.has(toast.icon)) || TROUBLE_WORDS.test(`${toast.title} ${toast.body ?? ''}`);
}

/**
 * When a toast last said something went wrong (Date.now() time; 0 for never since the app opened). The rating ask
 * (features/rating) never comes right after one.
 */
export function troubleAt(): number {
  return troubleShownAt;
}

/**
 * A tiny announcement bus. Anything can `show()` a toast — the shell renders
 * it over whatever screen is up. Kept outside React so a modal that closes
 * in the same breath as it posts (the composer) can still announce itself.
 * Returns the toast's id, for `withdraw`.
 */
export function show(toast: Omit<ToastMessage, 'id'>): number {
  counter += 1;
  if (Date.now() < whyUntil && isTrouble(toast)) return counter;
  const message = { ...toast, id: counter };
  if (isTrouble(toast)) troubleShownAt = Date.now();
  if (listeners.size) upId = message.id;
  listeners.forEach((fn) => fn(message));
  return message.id;
}

/**
 * Why something was refused, in the place of whatever the tap itself says next: it only knows it did not go through, and
 * says to check the connection. Still up from the last time, it simply stays.
 */
let whyUp = false;
export function sayWhy(toast: Omit<ToastMessage, 'id' | 'onClosed'>): void {
  whyUntil = 0;
  if (!whyUp || !isShowing()) {
    whyUp = true;
    show({ ...toast, long: true, onClosed: () => { whyUp = false; } });
  }
  whyUntil = Date.now() + WHY_MS;
}

/** How often `showNext` looks whether the note before it has gone, how long it waits for that one to come, and how long counts as read. */
const LOOK_MS = 300;
const COMING_MS = 2500;
const READ_MS = 2500;
/**
 * A note that has to be read, said after the one the same tap brings ("Logged", then why someone wasn't tagged): there is
 * only ever one at a time, so shown together the first was never seen. It waits for that one to come and to go, and,
 * pushed off again before it could be read, comes back once more.
 */
export function showNext(toast: Omit<ToastMessage, 'id' | 'onClosed'>): void {
  const since = Date.now();
  let seen = false;
  let again = true;
  const look = () => {
    if (isShowing()) seen = true;
    else if (seen || Date.now() - since >= COMING_MS) {
      show({ ...toast, onClosed: (how, upMs) => { if (how !== 'replaced' || upMs >= READ_MS || !again) return; again = false; setTimeout(look, LOOK_MS); } });
      return;
    }
    setTimeout(look, LOOK_MS);
  };
  setTimeout(look, LOOK_MS);
}

/**
 * Whether a toast is up right now. A note that can wait (How was the hit?)
 * checks first, so it never pushes away one that has to be read, such as
 * "You're open to hit · Off the map until Location is on".
 */
export function isShowing(): boolean {
  return upId !== null;
}

/** For the shell's toast: told when one has gone, however it went. */
export function closed(id: number) {
  if (upId === id) upId = null;
}

/** Puts a toast away early if it is still up (a question that should not sit over a page where someone is busy). */
export function withdraw(id: number) {
  withdrawers.forEach((fn) => fn(id));
}

/** For the shell's toast: told when one is taken back. */
export function onWithdraw(fn: (id: number) => void): () => void {
  withdrawers.add(fn);
  return () => { withdrawers.delete(fn); };
}

/**
 * "Muted @sam · Undo": the note after a one-tap change that is easy to make
 * by accident (a mute, an unfollow, an unsave). `undo` puts it back; the
 * caller decides whether there is still anything to put back by then.
 */
export function showUndo(title: string, undo: () => void, extra?: { body?: string; icon?: string }): number {
  return show({ title, ...extra, action: { label: 'Undo', onPress: undo } });
}

export function useToast(): ToastMessage | null {
  const [current, setCurrent] = useState<ToastMessage | null>(null);
  useEffect(() => {
    listeners.add(setCurrent);
    return () => { listeners.delete(setCurrent); };
  }, []);
  return current;
}
