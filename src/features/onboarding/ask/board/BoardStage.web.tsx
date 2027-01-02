import React, { useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import { Asset } from 'expo-asset';
import { Image } from 'expo-image';

import { cutFor, PRINT_FILE, PRINT_FONT, WEAR } from './boardFiles';
import type { BoardStageProps } from './BoardStage';
import { CARD, coverBox, INK, inkAt, placeLine, printAt, printOf, MIDDLE_X, ROOM } from './print';

/** Pictures a second in the video. */
const RATE = 60;
/** The video has this long to start before its last picture stands in for it, and that is looked at this long. */
const START_MS = 900;
const HELD_MS = 1500;
/** As in the phone app's. */
const SETTLED = 22;
/** From one line of print to the next, in the card's own measure. */
const ROW = 170;

let font: Promise<unknown> | null = null;
const printFont = () => (font ??= (async () => { const face = new FontFace(PRINT_FONT, `url(${Asset.fromModule(PRINT_FILE).uri})`); await face.load(); document.fonts.add(face); })().catch(() => { font = null; }));
let wear: Promise<HTMLImageElement | null> | null = null;
const wearPicture = () => (wear ??= new Promise((done) => { const im = new window.Image(); im.onload = () => done(im); im.onerror = () => { wear = null; done(null); }; im.src = Asset.fromModule(WEAR as number).uri; }));

/** The browser's twin of BoardStage: a plain video, and a canvas over it that prints the name for the very picture on show. */
export function BoardStage({ court, name, rolling, held, width, height, onSettled, onDone }: BoardStageProps) {
  const video = useRef<HTMLVideoElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const cut = cutFor(court, width, height);
  const box = coverBox(cut.wide, width, height);
  const [stood, setStood] = React.useState(false);
  const done = useRef(onDone);
  // Played to its end: a window turned or resized after that only draws the last picture again.
  const over = useRef(false);
  done.current = onDone;
  const settled = useRef(onSettled);
  settled.current = onSettled;
  // Asked for ahead, so nothing is waited for on Continue.
  useEffect(() => { void printFont(); void wearPicture(); }, []);

  const still = held || stood;
  useEffect(() => {
    if (!rolling && !still) return;
    const el = video.current, board = canvas.current, pen = board?.getContext('2d');
    if (!board || !pen) { const t = setTimeout(() => done.current(), HELD_MS); return () => clearTimeout(t); }
    const print = printOf(name);
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    board.width = Math.round(width * dpr); board.height = Math.round(height * dpr);
    let flecks: HTMLImageElement | null = null;
    let shown = -1;
    let gone = false;
    const place = { x: box.x, y: box.y, width: box.width, height: box.height };
    const draw = (frame: number) => {
      shown = frame;
      pen.setTransform(1, 0, 0, 1, 0, 0);
      pen.clearRect(0, 0, board.width, board.height);
      if (!print) return;
      const { from, lands, edge } = cut.track;
      const pictures = printAt(cut.track);
      const hides = edge && frame >= from ? (edge[frame - from] ?? 0) / 20000 : 0;
      pen.globalAlpha = edge ? 1 : inkAt(frame, from, lands);
      print.lines.forEach((line, i) => {
        const at = placeLine(pictures, from, frame, i, place);
        if (!at) return;
        pen.save();
        // Only what the card being lifted has already uncovered.
        if (hides) { pen.beginPath(); pen.rect(0, (box.y + hides * box.height) * dpr, board.width, board.height); pen.clip(); }
        pen.setTransform(at[0] * dpr, at[1] * dpr, at[2] * dpr, at[3] * dpr, at[4] * dpr, at[5] * dpr);
        pen.fillStyle = INK;
        pen.textBaseline = 'alphabetic';
        pen.font = line.whole ? `700 ${print.size * 0.9}px Inter_700Bold, system-ui, sans-serif` : `${print.size}px ${PRINT_FONT}, Inter_700Bold, sans-serif`;
        pen.textAlign = line.whole ? 'center' : 'left';
        for (const l of line.letters) pen.fillText(l.text, l.x - MIDDLE_X, 0.35 * print.size, line.whole ? ROOM : undefined);
        // The print's wear: flecks of the card showing through it, on this line alone.
        if (flecks) { pen.beginPath(); pen.rect(-CARD.width / 2, -ROW / 2, CARD.width, ROW); pen.clip(); pen.globalAlpha = 1; pen.globalCompositeOperation = 'source-atop'; pen.drawImage(flecks, -CARD.width / 2, -line.y, CARD.width, CARD.height); }
        pen.restore();
      });
    };
    const lastFrame = cut.track.frames - 1;
    const redraw = () => { if (!gone && shown >= 0) draw(shown); };
    void printFont().then(redraw);
    void wearPicture().then((im) => { flecks = im; redraw(); });
    if (still || !el || over.current) {
      draw(lastFrame);
      if (over.current) return () => { gone = true; };
      const t = held ? undefined : setTimeout(() => done.current(), HELD_MS);
      return () => { gone = true; clearTimeout(t); };
    }

    let ticket = 0;
    let started = false;
    let calm = false;
    const follow = 'requestVideoFrameCallback' in el;
    // The picture on show says its own time; a browser that can't tell is asked for the time at each of its screens.
    const next = (_: number, meta?: { mediaTime: number }) => {
      if (gone) return;
      const at = (meta?.mediaTime ?? el.currentTime) + 0.002;
      if (at > 0.03) started = true;
      const f = Math.min(lastFrame, Math.floor(at * RATE));
      draw(f);
      if (f >= lastFrame - SETTLED && !calm) { calm = true; settled.current(); }
      ticket = follow ? el.requestVideoFrameCallback(next) : requestAnimationFrame(next as FrameRequestCallback);
    };
    ticket = follow ? el.requestVideoFrameCallback(next) : requestAnimationFrame(next as FrameRequestCallback);
    const ended = () => { if (!gone) { over.current = true; draw(lastFrame); done.current(); } };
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
