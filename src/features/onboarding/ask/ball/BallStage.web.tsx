import React, { useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import { Asset } from 'expo-asset';
import { Image } from 'expo-image';

import { cutFor, FELT, PRINT_FILE, PRINT_FONT } from './ballFiles';
import type { BallStageProps } from './BallStage';
import { CAPS, coverBox, INK, INK_STRONG, layLetter, printOf, rollingAt, SHUTTER } from './print';

/** Pictures a second in the video. */
const RATE = 50;
/** How many times a letter is drawn along its way while the ball rolls. */
const SMEAR = 9;
/** The type's size on the canvas before it is laid on the ball. */
const SIZE = 100;
/** The video has this long to start before its last picture stands in for it, and that is looked at this long. */
const START_MS = 900;
const HELD_MS = 1500;

let font: Promise<unknown> | null = null;
const printFont = () => (font ??= (async () => { const face = new FontFace(PRINT_FONT, `url(${Asset.fromModule(PRINT_FILE).uri})`); await face.load(); document.fonts.add(face); })().catch(() => { font = null; }));
let felt: Promise<HTMLImageElement | null> | null = null;
const feltPicture = () => (felt ??= new Promise((done) => { const im = new window.Image(); im.onload = () => done(im); im.onerror = () => { felt = null; done(null); }; im.src = Asset.fromModule(FELT as number).uri; }));

/** The browser's twin of BallStage: a plain video, and a canvas over it that draws the name for the very picture on show. */
export function BallStage({ name, rolling, held, width, height, onDone }: BallStageProps) {
  const video = useRef<HTMLVideoElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const cut = cutFor(width, height);
  const box = coverBox(cut.wide, width, height);
  const [stood, setStood] = React.useState(false);
  const done = useRef(onDone);
  done.current = onDone;
  // Asked for ahead, so nothing is waited for on Continue.
  useEffect(() => { void printFont(); void feltPicture(); }, []);

  const still = held || stood;
  useEffect(() => {
    if (!rolling && !still) return;
    const el = video.current, board = canvas.current, pen = board?.getContext('2d');
    if (!board || !pen) { const t = setTimeout(() => done.current(), HELD_MS); return () => clearTimeout(t); }
    const print = printOf(name);
    const dpr = Math.min(2.5, window.devicePixelRatio || 1);
    board.width = Math.round(width * dpr); board.height = Math.round(height * dpr);
    let fuzz: HTMLImageElement | null = null;
    let shown = -1;
    let gone = false;
    const place = { x: box.x, y: box.y, width: box.width, height: box.height };
    const draw = (frame: number) => {
      shown = frame;
      pen.setTransform(1, 0, 0, 1, 0, 0);
      pen.clearRect(0, 0, board.width, board.height);
      if (!print) return;
      pen.font = print.whole ? `800 ${SIZE}px Inter_700Bold, system-ui, sans-serif` : `${SIZE}px ${PRINT_FONT}, Inter_700Bold, sans-serif`;
      pen.textAlign = 'center';
      pen.textBaseline = 'alphabetic';
      pen.fillStyle = INK;
      const fast = rollingAt(cut.track, frame);
      const times = fast > 0.04 ? SMEAR : 1;
      const strong = 1 - Math.pow(1 - INK_STRONG, 1 / times);
      for (let t = 0; t < times; t += 1) {
        const nudge = times === 1 ? 0 : ((t / (times - 1)) * 2 - 1) * SHUTTER;
        for (const l of print.letters) {
          const [x, y, ax, ay, dx, dy, facing] = layLetter(cut.track, frame, nudge, l.at, place);
          if (facing < 0.06) continue;
          let k = (print.tall / (CAPS * SIZE)) * dpr;
          if (print.whole) k = Math.min(k, (print.span / Math.max(1, pen.measureText(l.text).width)) * dpr);
          pen.setTransform(ax * k, ay * k, dx * k, dy * k, x * dpr, y * dpr);
          pen.globalAlpha = strong * Math.min(1, (facing - 0.06) / 0.2);
          pen.fillText(l.text, 0, (CAPS * SIZE) / 2);
        }
      }
      // The felt standing up through the ink, once the ball is slow enough to see it.
      if (fuzz && fast < 0.6) {
        const [x, y, ax, ay, dx, dy] = layLetter(cut.track, frame, 0, 0, place);
        pen.setTransform(ax * dpr, ay * dpr, dx * dpr, dy * dpr, x * dpr, y * dpr);
        pen.globalCompositeOperation = 'source-atop';
        pen.globalAlpha = 1 - fast / 0.6;
        pen.drawImage(fuzz, -0.8, -0.4, 1.6, 0.8);
        pen.globalCompositeOperation = 'source-over';
      }
      pen.globalAlpha = 1;
    };
    const lastFrame = cut.track.where.length - 1;
    const redraw = () => { if (!gone && shown >= 0) draw(shown); };
    void printFont().then(redraw);
    void feltPicture().then((im) => { fuzz = im; redraw(); });
    if (still || !el) {
      draw(lastFrame);
      const t = held ? undefined : setTimeout(() => done.current(), HELD_MS);
      return () => { gone = true; clearTimeout(t); };
    }

    let ticket = 0;
    let started = false;
    const follow = 'requestVideoFrameCallback' in el;
    // The picture on show says its own time; a browser that can't tell is asked for the time at each of its screens.
    const next = (_: number, meta?: { mediaTime: number }) => {
      if (gone) return;
      const at = (meta?.mediaTime ?? el.currentTime) + 0.002;
      if (at > 0.03) started = true;
      draw(Math.min(lastFrame, Math.floor(at * RATE)));
      ticket = follow ? el.requestVideoFrameCallback(next) : requestAnimationFrame(next as FrameRequestCallback);
    };
    ticket = follow ? el.requestVideoFrameCallback(next) : requestAnimationFrame(next as FrameRequestCallback);
    const ended = () => { if (!gone) { draw(lastFrame); done.current(); } };
    const standIn = () => { if (!gone) { el.pause(); setStood(true); } };
    el.addEventListener('ended', ended);
    el.play().catch(standIn);
    const slow = setTimeout(() => { if (!started) standIn(); }, START_MS);
    // One that stops part way (a lost connection) is not waited for either.
    const never = setTimeout(standIn, (lastFrame / RATE) * 1000 + 2500);
    return () => {
      gone = true; clearTimeout(slow); clearTimeout(never); el.removeEventListener('ended', ended); el.pause();
      if (follow) el.cancelVideoFrameCallback(ticket); else cancelAnimationFrame(ticket);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rolling, still, held, name, width, height]);

  const at = { position: 'absolute', left: box.x, top: box.y, width: box.width, height: box.height } as const;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Image source={cut.start} style={at} contentFit="fill" priority="high" />
      <video ref={video} src={Asset.fromModule(cut.video).uri} muted playsInline preload="auto" disablePictureInPicture tabIndex={-1} style={{ ...at, opacity: rolling ? 1 : 0 }} />
      {rolling || still ? <Image source={cut.end} style={[at, { opacity: still ? 1 : 0 }]} contentFit="fill" transition={0} /> : null}
      <canvas ref={canvas} style={{ position: 'absolute', left: 0, top: 0, width, height, opacity: rolling || still ? 1 : 0 }} />
    </View>
  );
}
