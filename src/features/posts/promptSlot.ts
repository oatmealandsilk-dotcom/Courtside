import { useSyncExternalStore } from 'react';

/**
 * One prompt under Community's map at a time (Dec 18, the lead: "never stack prompts"). "You're at <court>?" says it is
 * showing while it is; "Add a photo to <session>" waits until it has gone (you are at a court now: the photo can wait).
 */
let held = 0;
const watchers = new Set<() => void>();
const tell = () => watchers.forEach((w) => w());

/** "You're at <court>?" is on show: hold the place until the returned function is called. */
export function holdPromptSlot(): () => void {
  held += 1;
  tell();
  let let_go = false;
  return () => {
    if (let_go) return;
    let_go = true;
    held -= 1;
    tell();
  };
}

/** Whether another prompt has the place under the map. */
export function usePromptSlotHeld(): boolean {
  return useSyncExternalStore(
    (w) => { watchers.add(w); return () => { watchers.delete(w); }; },
    () => held > 0,
    () => false,
  );
}
