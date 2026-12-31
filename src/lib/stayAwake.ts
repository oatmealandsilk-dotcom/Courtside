/**
 * Keeps the screen on while something needs it (a voice note recording hands-free: many phones lock themselves after 30
 * seconds, and that stops the microphone), and lets it sleep again. `tag` says who is asking, so two never undo each
 * other. Where it can't be done, nothing happens.
 */
export function stayAwake(tag: string, on: boolean): void {
  try {
    // (Asked for only now: a build or a browser without it simply goes on as it is.)
    const { activateKeepAwakeAsync, deactivateKeepAwake } = require('expo-keep-awake') as typeof import('expo-keep-awake');
    void (on ? activateKeepAwakeAsync(tag) : deactivateKeepAwake(tag)).catch(() => undefined);
  } catch { /* not in this build */ }
}
