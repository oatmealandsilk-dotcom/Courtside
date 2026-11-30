import { blankVideoLocation } from '@/lib/videoLocation';
import { dropCopy, makePreviewCopy, videoBytes } from '@/lib/shrinkVideo';

/**
 * Small copies of clips (Nov 30, owner: "do whatever Instagram kind would do"). Instagram keeps each video in several
 * sizes: a feed plays a small one by itself, full screen plays a sharp one. Here, when a clip is posted, the phone (or
 * the website) also makes a small copy of it (540p, about a quarter of the bytes: shrinkVideo's makePreviewCopy) and
 * sends it next to the main file, named the same with "-pv" added:
 *
 *   …/media/<player>/mux1abc2-k3j9qz.mp4      the clip itself (the full-screen reel, the post's page)
 *   …/media/<player>/mux1abc2-k3j9qz-pv.mp4   its small copy (feed cards playing by themselves)
 *
 * Its address is also saved on the post (posts.preview_url, migration 212), so a card knows there is one; clips posted
 * before this get theirs from scripts/backfill-previews.mjs. A post with none plays its main file, as before.
 *
 * The copy never holds a post back or makes it fail: it is made while the main file goes up, and once that is up it
 * gets COPY_WAIT_MS more to be made and SEND_WAIT_MS to be sent; past either, or on any error, it is dropped and the
 * post goes up with its main file only.
 */

/** What a small copy has at the end of its name, before ".mp4". */
export const PREVIEW_MARK = '-pv';
/** The small copy's name (or address) for a clip's: "-pv.mp4" in place of its extension (the database checks the same). */
export const previewName = (path: string) => `${path.replace(/\.[a-z0-9]+$/i, '')}${PREVIEW_MARK}.mp4`;

/**
 * Once the main file is up: how long the copy may still take to be made, and then to be sent. The send's own limit is
 * shorter on a slow link: from how fast the main file just went, a copy that would take longer than SEND_WAIT_MS is
 * not even started (the post goes up at once), and one that is started gets two and a half times what it should take.
 */
export const COPY_WAIT_MS = 8_000;
export const SEND_WAIT_MS = 15_000;
const SEND_WAIT_MIN_MS = 4_000;
/** A copy not clearly smaller than the main file (a short, already small clip) is not worth a file: not sent. */
const WORTH = 0.8;

/** Sends the made copy (a file on the phone, or in the browser's memory), reporting 0–1, stopping when `signal` fires. */
export type SendCopy = (file: string, onProgress: (fraction: number) => void, signal: AbortSignal) => Promise<void>;
/** How it went: sent (its size in bytes, how long making it took), or why not. */
export type CopyResult = { sent: true; bytes: number; makeMs: number } | { sent: false; why: string };

export interface PreviewCopyJob {
  /**
   * Called once the main file is up: waits for the copy (within the limits above), sends it with `send`, and says how
   * it went. Never throws. `onProgress` runs 0–1 across the wait and the send.
   */
  finish(send: SendCopy, main: { bytes: number; sendMs: number }, onProgress?: (fraction: number) => void): Promise<CopyResult>;
  /** The main file did not go up (the post failed): the copy stops and is never sent. */
  cancel(): void;
}

/**
 * Starts the small copy of `picked` (the file the poster picked, the same one the main file was made from), right after
 * the main file's shrink. Null where it cannot be made (Expo Go, a browser without video tools): the post goes up as
 * before.
 */
export function startPreviewCopy(picked: string): PreviewCopyJob | null {
  const startedAt = Date.now();
  let making = 0;
  let listen: ((fraction: number) => void) | null = null;
  const job = makePreviewCopy(picked, (f) => { making = f; listen?.(f); });
  if (!job) return null;
  let madeMs = 0;
  const done = job.done.then((file) => { madeMs = Date.now() - startedAt; return file; });
  let over = false;
  return {
    cancel: () => {
      if (over) return;
      over = true;
      job.cancel();
      void done.then((file) => { if (file) dropCopy(file); });
    },
    finish: async (send, main, onProgress) => {
      if (over) return { sent: false, why: 'cancelled' };
      over = true;
      // The wait for it to be made is the first 40% of this part of the bar, the send the rest.
      listen = (f) => onProgress?.(0.4 * f);
      listen(making);
      let timer: ReturnType<typeof setTimeout> | undefined;
      const late = new Promise<'late'>((resolve) => { timer = setTimeout(() => resolve('late'), COPY_WAIT_MS); });
      const file = await Promise.race([done, late]);
      clearTimeout(timer);
      listen = null;
      if (file === 'late') {
        job.cancel();
        void done.then((made) => { if (made) dropCopy(made); });
        return { sent: false, why: 'too slow to make' };
      }
      if (!file) return { sent: false, why: 'could not be made' };
      const stop = new AbortController();
      try {
        const bytes = await videoBytes(file);
        if (!(bytes > 0)) return { sent: false, why: 'empty' };
        if (main.bytes > 0 && bytes >= main.bytes * WORTH) return { sent: false, why: 'no smaller than the clip' };
        // How long it should take, at the speed the main file just went up at (unknown: the full limit).
        const expected = main.bytes > 0 && main.sendMs > 0 ? (bytes * main.sendMs) / main.bytes : 0;
        if (expected > SEND_WAIT_MS) return { sent: false, why: `link too slow (about ${Math.round(expected / 1000)} s to send)` };
        const limit = expected > 0 ? Math.min(SEND_WAIT_MS, Math.max(SEND_WAIT_MIN_MS, expected * 2.5)) : SEND_WAIT_MS;
        onProgress?.(0.4);
        // Where it was filmed comes out of it too (the compressor keeps a file's own notes), as for every video sent.
        const blanked = await blankVideoLocation(file, { inPlace: true });
        const cap = setTimeout(() => stop.abort(), limit);
        try {
          await send(blanked.uri, (f) => onProgress?.(0.4 + 0.6 * Math.min(1, Math.max(0, f))), stop.signal);
        } finally {
          clearTimeout(cap);
          blanked.release();
        }
        if (stop.signal.aborted) return { sent: false, why: 'too slow to send' };
        onProgress?.(1);
        return { sent: true, bytes, makeMs: madeMs };
      } catch (error) {
        if (stop.signal.aborted) return { sent: false, why: 'too slow to send' };
        return { sent: false, why: error instanceof Error ? error.message.slice(0, 120) : 'send failed' };
      } finally {
        dropCopy(file);
      }
    },
  };
}
