import { useEffect, useState } from 'react';
import { packLevels, toLevel } from '@/features/voice/levels';

/**
 * The bars of a note that came without them (sent before migration 274, or
 * from a phone not updated yet), measured from the recording itself. Only a
 * browser can: a phone has no such reader (see fileLevels.ts).
 */

/** Longer notes are left alone: the whole recording has to be fetched. */
const LONGEST_MS = 60_000;
const known = new Map<string, Promise<string | undefined>>();
/** One at a time (15 seconds each at most), so a chat full of voice notes never fetches them all at once. */
let queue: Promise<unknown> = Promise.resolve();

async function measure(url: string): Promise<string | undefined> {
  try {
    const answer = await fetch(url, { signal: AbortSignal.timeout(15_000) });
    if (!answer.ok) return undefined;
    const sound = await new OfflineAudioContext(1, 1, 22050).decodeAudioData(await answer.arrayBuffer());
    const samples = sound.getChannelData(0);
    const step = Math.floor(sound.sampleRate * 0.08);
    const levels: number[] = [];
    for (let at = 0; at < samples.length; at += step) {
      const end = Math.min(samples.length, at + step);
      let sum = 0;
      for (let i = at; i < end; i += 1) sum += samples[i] * samples[i];
      levels.push(toLevel(10 * Math.log10(sum / (end - at) || 1e-16)));
    }
    return packLevels(levels);
  } catch {
    // Gone, or a kind this browser can't read: it keeps its even dots.
    return undefined;
  }
}

export function useFileLevels(url: string, ms: number, wanted: boolean): string | undefined {
  const [found, setFound] = useState<{ url: string; levels?: string } | null>(null);
  const ask = wanted && ms <= LONGEST_MS && /^(https?|blob):/i.test(url);
  useEffect(() => {
    if (!ask) return undefined;
    let here = true;
    let job = known.get(url);
    if (!job) {
      job = queue.then(() => measure(url));
      queue = job;
      known.set(url, job);
    }
    void job.then((levels) => { if (here) setFound({ url, levels }); });
    return () => { here = false; };
  }, [ask, url]);
  return found?.url === url ? found.levels : undefined;
}
