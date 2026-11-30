import { File, Paths } from 'expo-file-system';
import { shrinkVideo, videoBytes } from '@/lib/shrinkVideo';
import { startPreviewCopy, type SendCopy } from '@/lib/previewCopy';
import { SIM_DRIVER, simAction, simLog } from '@/lib/simDriver';

/*
 * The simulator's proof of the small copies (lib/previewCopy; a demo build bundled with EXPO_PUBLIC_SIM_DRIVER=1 only,
 * nothing at all in a store build, an over-the-air update or the website: simCopy.web.ts). The demo has no server, so
 * "vcopy file=<a clip in Documents>" runs what uploadMedia runs for a clip, in its order (the main shrink, then the
 * small copy from the same picked file while the main file "goes up", then the copy's finish within its limits), with
 * the two sends faked as a phone link of `rate` bytes a second that writes each file into Documents (sim-main-out.mp4,
 * sim-pv-out.mp4) for the Mac to measure. fail=make (the copy cannot be made), fail=send (its send fails), fail=slow
 * (its send outlasts SEND_WAIT_MS): the "post" must go up all the same, with its main file only. Lines: "[vcopy] ...".
 */
const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

/** A send at `rate` bytes a second, in tenths of a second, stopping when `signal` fires; the file kept as `keep`. */
const fakeSend = (rate: number, keep: string, fail?: boolean): SendCopy => async (file, onProgress, signal) => {
  const bytes = await videoBytes(file);
  const steps = Math.max(1, Math.ceil(bytes / rate / 0.1));
  for (let i = 1; i <= steps; i += 1) {
    if (signal.aborted) throw new Error('upload stopped');
    await wait(100);
    onProgress(i / steps);
    if (fail && i === Math.ceil(steps / 2)) throw new Error('upload 500: the fake send failed on purpose');
  }
  const out = new File(Paths.document, keep);
  if (out.exists) out.delete();
  try {
    new File(file).copy(out);
    simLog(`[vcopy] kept ${keep}: ${out.exists ? out.size : 'missing'} bytes (from ${file.split('/').pop()})`);
  } catch (error) {
    simLog(`[vcopy] could not keep ${keep}: ${error instanceof Error ? error.message : String(error)}`);
  }
};

export function registerSimCopy(): () => void {
  if (!SIM_DRIVER) return () => undefined;
  return simAction('vcopy', (q) => {
    void (async () => {
      const docs = Paths.document.uri.replace(/\/?$/, '/');
      const picked = `${docs}${q.file || 'sim-src.mp4'}`;
      const rate = Number(q.rate) || 2_500_000;
      const fail = q.fail || 'none';
      const bar: [number, number][] = [];
      const t0 = Date.now();
      const mark = (v: number) => bar.push([Date.now() - t0, Math.round(v * 1000) / 1000]);
      try {
        simLog(`[vcopy] start ${q.file || 'sim-src.mp4'} ${await videoBytes(picked)} bytes fail=${fail} rate=${rate}`);
        // uploadMedia's bar for a clip with a copy: shrink 0-0.35, the main send 0.35-0.92, the copy 0.92-1.
        const main = await shrinkVideo(picked, (f) => mark(0.35 * f));
        const mainMs = Date.now() - t0;
        const mainBytes = await videoBytes(main);
        simLog(`[vcopy] main ${mainBytes} bytes in ${mainMs} ms ${main === picked ? '(not shrunk)' : ''}`);
        const copy = startPreviewCopy(fail === 'make' ? `${docs}no-such-file.mp4` : picked);
        const c0 = Date.now();
        await fakeSend(rate, 'sim-main-out.mp4')(main, (f) => mark(0.35 + 0.57 * f), new AbortController().signal);
        const sendMs = Date.now() - c0;
        simLog(`[vcopy] main sent in ${sendMs} ms`);
        // fail=slow: the copy's link stalls to a twentieth of the main file's speed after it starts (its limit stops it).
        const result = copy
          ? await copy.finish(fakeSend(fail === 'slow' ? rate / 20 : rate, 'sim-pv-out.mp4', fail === 'send'), { bytes: mainBytes, sendMs }, (f) => mark(0.92 + 0.08 * f))
          : { sent: false as const, why: 'no compressor' };
        mark(1);
        let jump = 0;
        for (let i = 1; i < bar.length; i += 1) jump = Math.max(jump, bar[i][1] - bar[i - 1][1]);
        const back = bar.some((b, i) => i > 0 && b[1] < bar[i - 1][1] - 0.001);
        simLog(`[vcopy] copy ${JSON.stringify(result)} finish ${Date.now() - c0} ms after the main send began`);
        simLog(`[vcopy] bar ${bar.length} steps, biggest jump ${jump.toFixed(3)}, ${back ? 'WENT BACK' : 'never back'}, last ${bar[bar.length - 1][1]}`);
        // The post goes up either way: its main file, and the copy's address only when it was sent.
        simLog(`[vcopy] post would save video_url=main${result.sent ? ' preview_url=-pv' : ' (no preview_url)'} total ${Date.now() - t0} ms`);
      } catch (error) {
        simLog(`[vcopy] THREW ${error instanceof Error ? error.message : String(error)}`);
      }
    })();
  });
}
