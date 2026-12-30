import { useThemedStyles } from '@/theme/ThemeProvider';
import React, { useCallback, useRef, useState } from 'react';
import { Modal, ScrollView, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import { colors, radius, spacing, typography } from '@/theme';
import type { MediaPickerProps, PickedMedia, PostPickOptions } from './MediaPicker';
import { ClipPlayback } from './ClipPlayback';
import { ClipVideo } from './ClipVideo';
import { ZoomableMedia } from './ZoomableMedia';
import { cropCss } from '@/lib/crop';
import { show as showToast } from '@/lib/toast';
import { useStandsAside } from '@/lib/modalOpen';
import { framesAt } from '@/features/compose/frames';
import { CAROUSEL_MAX } from '@/features/compose/carousel';
import { CoverPage } from './CoverPage';
import { MediaThumb } from './MediaThumb';
import { SwipeArea } from '@/features/navigation/swipePress';
import { corner } from '@/theme/look';
import { Press } from '@/components/Press';

export type { PickedMedia, MediaPickerProps, PostPickOptions } from './MediaPicker';

/** Reads a video's duration so the caption can show "0:24" like Instagram. */
function probeDuration(url: string): Promise<number | null> {
  return new Promise((resolve) => {
    const video = document.createElement('video');
    video.preload = 'metadata';
    const done = (value: number | null) => {
      video.onloadedmetadata = null;
      video.onerror = null;
      resolve(value);
    };
    video.onloadedmetadata = () => {
      if (video.videoWidth && video.videoHeight) lastProbedShape = video.videoWidth > video.videoHeight ? 'landscape' : 'portrait';
      done(Number.isFinite(video.duration) ? video.duration : null);
    };
    video.onerror = () => done(null);
    video.src = url;
    // Never hang the picker on a file the browser cannot decode.
    setTimeout(() => done(null), 4000);
  });
}
/** Shape of the video probeDuration last read: taller or wider than it is high. Reset before every read. */
let lastProbedShape: 'portrait' | 'landscape' | null = null;

function clock(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export interface CoverFrame { time: number; dataUrl: string }

/** Shape of the last video grabFrames read, so the picker can default the stage. */
let lastShape: 'portrait' | 'landscape' = 'portrait';

/**
 * Pulls evenly spaced frames out of a video by seeking and painting each one
 * onto a canvas. The frame at t=0 comes back first and becomes the default
 * cover. Anything the browser cannot decode yields an empty list, and the
 * caller falls back to the placeholder art rather than blocking the post.
 */
async function grabFrames(url: string, count = 6): Promise<CoverFrame[]> {
  const video = document.createElement('video');
  video.preload = 'auto';
  video.muted = true;
  video.playsInline = true;
  video.src = url;

  const ready = await new Promise<boolean>((resolve) => {
    const done = (ok: boolean) => {
      video.onloadeddata = null;
      video.onerror = null;
      resolve(ok);
    };
    video.onloadeddata = () => done(true);
    video.onerror = () => done(false);
    setTimeout(() => done(false), 6000);
  });
  if (!ready || !Number.isFinite(video.duration) || video.duration <= 0) return [];

  lastShape = video.videoWidth > video.videoHeight ? 'landscape' : 'portrait';
  const canvas = document.createElement('canvas');
  const ratio = video.videoWidth ? video.videoHeight / video.videoWidth : 16 / 9;
  canvas.width = 240;
  canvas.height = Math.round(240 * ratio) || 320;
  const ctx = canvas.getContext('2d');
  if (!ctx) return [];

  const { duration } = video;
  const frames: CoverFrame[] = [];
  for (let i = 0; i < count; i += 1) {
    const time = Math.min((duration * i) / count, Math.max(0, duration - 0.05));
    const seeked = await new Promise<boolean>((resolve) => {
      const done = (ok: boolean) => {
        video.onseeked = null;
        video.onerror = null;
        resolve(ok);
      };
      video.onseeked = () => done(true);
      video.onerror = () => done(false);
      try {
        video.currentTime = time;
      } catch {
        done(false);
      }
      setTimeout(() => done(false), 3000);
    });
    if (!seeked) continue;
    try {
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      frames.push({ time, dataUrl: canvas.toDataURL('image/jpeg', 0.72) });
    } catch {
      // A frame the canvas refuses to export just gets skipped.
    }
  }
  return frames;
}

/**
 * Web media picker: opens the real file dialog, previews the selection
 * inline, and hands back a blob URL the feed can actually play.
 */

/** "beach-rally-final-v2 · 0:24" is a filename. "Video · 0:24" is information. */
function describe(media: PickedMedia): string {
  const duration = media.label.match(/\d+:\d{2}$/)?.[0];
  if (media.kind === 'video') return duration ? `Video · ${duration}` : 'Video';
  return 'Photo';
}

/**
 * A photo's size in pixels, or null when this browser cannot open it (an iPhone's HEIC in Chrome, a damaged file):
 * such a photo is never taken, as it could be neither shown here nor re-drawn as the JPEG everyone else can see.
 */
function openPhoto(url: string): Promise<{ width: number; height: number } | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img.naturalWidth && img.naturalHeight ? { width: img.naturalWidth, height: img.naturalHeight } : null);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}
const shapeOf = (size: { width: number; height: number }) => (size.width > size.height ? 'landscape' as const : 'portrait' as const);
/** Says that many photos were left out because this browser cannot open them. */
const sayUnopened = (n: number) => showToast({ title: n === 1 ? 'One photo couldn’t be opened' : `${n} photos couldn’t be opened`, body: 'This browser can’t read that kind of photo. Try a JPEG or PNG.', icon: 'image-outline' });
/** More photos picked than a post has room for: the first ones are kept, and that is said (CarouselStrip's own words), and how many of them couldn't be opened. */
const sayKeptFirst = (n: number, unopened = 0) => showToast({ title: 'Some photos left out', body: `${CAROUSEL_MAX} photos is the most a post can hold. The first ${n} ${unopened ? 'that opened ' : ''}were kept.${unopened ? ` ${unopened === 1 ? 'One' : unopened} couldn’t be opened: this browser can’t read that kind.` : ''}`, icon: 'images-outline', long: !!unopened });

/** A photo picked for a chat: the file in this browser and its size in pixels. */
export interface PickedPhoto { uri: string; width: number; height: number }

/**
 * The browser twin of the camera-roll picker for chats: the file dialog,
 * photos only, several at once, up to `limit` (any past that are left out).
 * Must be called from a click. Null when nothing was chosen. A photo this
 * browser cannot open (an iPhone's HEIC in Chrome, say) is left out with a
 * note: it could not be shown, nor re-drawn as the JPEG a chat sends.
 */
export function pickPhotos(limit: number, capture = false): Promise<PickedPhoto[] | null> {
  const most = Math.max(1, Math.min(10, limit));
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.multiple = most > 1 && !capture;
    // A phone's browser opens its camera straight away; a computer's shows the file dialog.
    if (capture) input.setAttribute('capture', 'environment');
    input.style.display = 'none';
    let settled = false;
    const finish = (value: PickedPhoto[] | null) => { if (!settled) { settled = true; resolve(value); input.remove(); } };
    input.onchange = async () => {
      const files = Array.from(input.files ?? []).filter((f) => f.type.startsWith('image/')).slice(0, most);
      if (!files.length) {
        // Only kinds this browser cannot even name (a HEIC in some): said, rather than nothing happening.
        const unknown = Array.from(input.files ?? []).filter((f) => !f.type).length;
        if (unknown) sayUnopened(unknown);
        return finish(null);
      }
      const opened = await Promise.all(files.map((file) => new Promise<PickedPhoto | null>((done) => {
        const uri = URL.createObjectURL(file);
        void openPhoto(uri).then((size) => {
          if (!size) URL.revokeObjectURL(uri);
          done(size ? { uri, ...size } : null);
        });
      })));
      const picked = opened.filter((p): p is PickedPhoto => !!p);
      const skipped = opened.length - picked.length;
      if (skipped) sayUnopened(skipped);
      finish(picked.length ? picked : null);
    };
    whenNothingChosen(input, () => finish(null));
    document.body.appendChild(input);
    input.click();
  });
}

/**
 * The camera button by a chat's message box: a phone's browser opens its
 * camera for one photo (a computer's, the file dialog). Must be called from a click.
 */
export async function takePhoto(): Promise<PickedPhoto | null | 'denied'> {
  const got = await pickPhotos(1, true);
  return got?.[0] ?? null;
}

/**
 * Opens the browser's file dialog straight away. Must be called from a click,
 * which is why the + menu calls it directly rather than after a hop. A
 * browser has no trimmer of its own, so `trimTo` (the phone app's) is not used.
 */
export function pickFromDevice(selection: 'video' | 'photo' | 'all', _options?: { trimTo?: number }): Promise<PickedMedia | null> {
  return chooseFile(selection === 'video' ? 'video/*' : selection === 'photo' ? 'image/*' : 'image/*,video/*', false);
}

/**
 * The browser twin of the phone's post library (Oct 15, carousels): the file
 * dialog with several allowed, up to `limit` (any past that are left out).
 * One file is read exactly as pickFromDevice reads it. Several are a
 * carousel of photos and videos, in the order picked: a photo this browser
 * cannot open (an iPhone's HEIC in Chrome, say) is left out with a note, and
 * a video gets a still to show it by, as on the phone. One with none (or with
 * `photosOnly`) comes back bare for the composer to leave out. Must be called
 * from a click. Null when nothing was chosen. `photosFirst`: past the limit,
 * videos go before photos do. `onReading`: several were chosen, and reading them has begun.
 */
export function pickPostMedia(limit: number, options?: PostPickOptions): Promise<PickedMedia[] | null> {
  const most = Math.max(1, Math.min(10, limit));
  return chooseFiles(options?.photosOnly ? 'image/*' : 'image/*,video/*', most, options);
}

/**
 * "Take photo" and "Record video" in a browser: a phone's browser opens its
 * camera straight away (the file box's capture setting), for a photo or a
 * video; a computer's has no such thing and shows the file dialog instead.
 * Must be called from a click. The browser asks for the camera itself, so
 * this never answers 'denied' (that is the phone app's).
 */
export function captureFromCamera(kind: 'photo' | 'video'): Promise<PickedMedia | null | 'denied'> {
  return chooseFile(kind === 'video' ? 'video/*' : 'image/*', true);
}

/**
 * A video among several: its length and shape, and its first frame at full size as the still it is shown by (the phone's
 * picker does the same). The still has an address of its own, so two videos that open on the same picture stay two pages.
 */
async function readAmong(file: File): Promise<PickedMedia> {
  const uri = URL.createObjectURL(file);
  lastProbedShape = null;
  const seconds = await probeDuration(uri);
  const orientation = lastProbedShape ?? 'portrait';
  const [frame] = await framesAt(uri, [0], 1080).catch(() => []);
  const still = frame && await fetch(frame.uri).then((r) => r.blob()).then((b) => URL.createObjectURL(b)).catch(() => frame.uri);
  const name = file.name.replace(/\.[^.]+$/, '');
  return { uri, label: seconds ? `${name} · ${clock(seconds)}` : name, kind: 'video', thumbnailUrl: still, coverFrom: still ? 0 : undefined, orientation };
}

/**
 * The file box closed with nothing chosen. A browser says so itself; an older one says nothing, and coming back to the page
 * is the cue. That cue waits: a phone's own picker can close seconds before a video is ready to hand over, and an answer
 * given too soon would lose it.
 */
function whenNothingChosen(input: HTMLInputElement, nothing: () => void) {
  input.addEventListener('cancel', nothing);
  window.addEventListener('focus', () => setTimeout(() => { if (!input.files?.length) nothing(); }, 'oncancel' in input ? 10_000 : 800), { once: true });
}

/** The file box with several allowed: one file is read as chooseFile reads it; several, as a carousel's pages. */
function chooseFiles(accept: string, most: number, options?: PostPickOptions): Promise<PickedMedia[] | null> {
  if (most <= 1) return chooseFile(accept, false).then((one) => (one ? [one] : null));
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.multiple = true;
    input.style.display = 'none';
    let settled = false;
    const finish = (value: PickedMedia[] | null) => { if (!settled) { settled = true; resolve(value); input.remove(); } };
    input.onchange = async () => {
      const media = Array.from(input.files ?? []).filter((f) => f.type.startsWith('image/') || f.type.startsWith('video/'));
      const inTurn = options?.photosFirst ? [...media.filter((f) => f.type.startsWith('image/')), ...media.filter((f) => !f.type.startsWith('image/'))] : media;
      if (!inTurn.length) {
        // Only kinds this browser cannot even name (a HEIC in some): said, rather than nothing happening.
        const unknown = Array.from(input.files ?? []).filter((f) => !f.type).length;
        if (unknown) sayUnopened(unknown);
        return finish(null);
      }
      // Just one: the very same reading as a single pick, a video's frames and all.
      if (inTurn.length === 1) {
        const one = await readFile(inTurn[0]);
        return finish(one ? [one] : null);
      }
      if (!settled) options?.onReading?.();
      // The videos are read one at a time, after each other: a phone's browser only opens a few at once.
      let line: Promise<unknown> = Promise.resolve();
      const open = (file: File) => new Promise<PickedMedia | null>((done) => {
        if (file.type.startsWith('video/') && accept.includes('video/')) { line = line.then(() => readAmong(file)).then(done); return; }
        const uri = URL.createObjectURL(file);
        const label = file.name.replace(/\.[^.]+$/, '');
        // Only photos are wanted here: the composer leaves it out.
        if (file.type.startsWith('video/')) { done({ uri, label, kind: 'video' }); return; }
        void openPhoto(uri).then((size) => {
          if (!size) URL.revokeObjectURL(uri);
          done(size ? { uri, label, kind: 'photo', thumbnailUrl: uri, orientation: shapeOf(size) } : null);
        });
      });
      // The first ones that open, up to the limit: one this browser can't read leaves its place to the next one picked.
      const picked: PickedMedia[] = [];
      let at = 0;
      while (picked.length < most && at < inTurn.length) {
        const next = inTurn.slice(at, at + most - picked.length);
        at += next.length;
        picked.push(...(await Promise.all(next.map(open))).filter((p): p is PickedMedia => !!p));
      }
      const skipped = at - picked.length;
      // Any past the limit are left out, and that is said.
      if (at < inTurn.length) sayKeptFirst(picked.length, skipped); else if (skipped) sayUnopened(skipped);
      finish(picked.length ? picked : null);
    };
    whenNothingChosen(input, () => finish(null));
    document.body.appendChild(input);
    input.click();
  });
}

/** One chosen file, read into a playable PickedMedia: a video's length, shape and first frame; a photo's shape. Null, with a note, for a photo this browser cannot open. */
async function readFile(file: File): Promise<PickedMedia | null> {
  const url = URL.createObjectURL(file);
  const isVideo = file.type.startsWith('video');
  let label = file.name.replace(/\.[^.]+$/, '');
  let cover: string | undefined;
  let coverFrom: number | undefined;
  let shape: 'portrait' | 'landscape' = 'portrait';
  if (isVideo) {
    lastProbedShape = null;
    const seconds = await probeDuration(url);
    if (seconds) label = `${label} · ${clock(seconds)}`;
    const shots = await grabFrames(url);
    cover = shots[0]?.dataUrl;
    coverFrom = shots[0]?.time;
    // The file's own shape, read as its details loaded; the frame grab is a second opinion.
    shape = lastProbedShape ?? (shots.length ? lastShape : 'portrait');
  } else {
    const size = await openPhoto(url);
    if (!size) { URL.revokeObjectURL(url); sayUnopened(1); return null; }
    cover = url;
    shape = shapeOf(size);
  }
  return { uri: url, label, kind: isVideo ? 'video' : 'photo', thumbnailUrl: cover, coverFrom, orientation: shape };
}

/** The one file box behind both: reads the chosen file into a playable PickedMedia, or null if closed. */
function chooseFile(accept: string, capture: boolean): Promise<PickedMedia | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    // The phone's back camera, the one for filming a rally.
    if (capture) input.setAttribute('capture', 'environment');
    input.style.display = 'none';
    let settled = false;
    const finish = (value: PickedMedia | null) => { if (!settled) { settled = true; resolve(value); input.remove(); } };
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) return finish(null);
      finish(await readFile(file));
    };
    whenNothingChosen(input, () => finish(null));
    document.body.appendChild(input);
    input.click();
  });
}

export function MediaPicker({ value, onChange, compact, selection = 'all', label, bare = false, orientation = 'portrait', thumb, portraitRatio = 9 / 16, trim, noCover = false, onCoverAt }: MediaPickerProps) {
  const styles = useThemedStyles(styleDefinitions);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const coverInputRef = useRef<HTMLInputElement | null>(null);
  const createdUrl = useRef<string | null>(null);
  const coverUrl = useRef<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [frames, setFrames] = useState<CoverFrame[]>([]);
  // The Cover page, opened from the Edit cover pill on the preview. It keeps
  // the moment the cover came from, and whether the cover is a photo of
  // your own rather than a frame; ✕ there puts all of it back as it was.
  const [coverOpen, setCoverOpen] = useState(false);
  const [coverAt, setCoverAt] = useState<number | null>(null);
  const [uploaded, setUploaded] = useState(false);
  const remembered = useRef<{ thumb?: string; from?: number; at: number | null; uploaded: boolean } | null>(null);
  // Each frame cut (or photo chosen) takes a number; a cut that comes back
  // after a later choice, or after ✕, is dropped rather than landing late.
  const captureSeq = useRef(0);
  // The frame being cut right now, if any. Done waits for it (a moment at
  // most), so a Share tapped straight after carries the frame you chose.
  const capture = useRef<Promise<void> | null>(null);
  const [expanded, setExpanded] = useState(false);
  useStandsAside(expanded, () => setExpanded(false));

  // Release the blob URL when the picker unmounts or the choice changes.
  const revoke = useCallback(() => {
    if (createdUrl.current) {
      URL.revokeObjectURL(createdUrl.current);
      createdUrl.current = null;
    }
    if (coverUrl.current) {
      URL.revokeObjectURL(coverUrl.current);
      coverUrl.current = null;
    }
  }, []);
  // Selected object URLs remain usable by posts after the composer closes.

  const onFiles = useCallback(
    async (files: FileList | null) => {
      const file = files?.[0];
      if (!file) return;
      if (!file.type) { sayUnopened(1); return; }
      if (selection === 'video' && !file.type.startsWith('video/')) return;
      if (selection === 'photo' && !file.type.startsWith('image/')) return;
      if (!file.type.startsWith('video/') && !file.type.startsWith('image/')) return;
      setBusy(true);

      const url = URL.createObjectURL(file);
      const isVideo = file.type.startsWith('video');
      // A photo this browser cannot open changes nothing: what was picked before stays.
      const size = isVideo ? null : await openPhoto(url);
      if (!isVideo && !size) {
        URL.revokeObjectURL(url);
        setBusy(false);
        sayUnopened(1);
        return;
      }
      revoke();
      createdUrl.current = url;

      let label = file.name.replace(/\.[^.]+$/, '');
      let cover: string | undefined;
      let shots: CoverFrame[] = [];

      let shape: 'portrait' | 'landscape' = 'portrait';
      if (isVideo) {
        const seconds = await probeDuration(url);
        if (seconds) label = `${label} · ${clock(seconds)}`;
        // Offer a choice of frames, defaulting to the first one.
        shots = await grabFrames(url);
        cover = shots[0]?.dataUrl;
        shape = lastShape;
      } else {
        // A photo is its own cover.
        cover = url;
        if (size) shape = shapeOf(size);
      }

      setFrames(shots);
      const picked: PickedMedia = {
        uri: url,
        label,
        kind: isVideo ? 'video' : 'photo',
        thumbnailUrl: cover,
        coverFrom: shots[0]?.time,
        orientation: shape,
      };
      setBusy(false);
      onChange(picked);
    },
    [onChange, revoke, selection],
  );

  // The kept part of the clip, for the cover strip. Without a trim end, the
  // Cover page reads the clip's own length.
  const keepFrom = Math.max(0, trim?.trimStart ?? 0);
  const keepTo = trim?.trimEnd && trim.trimEnd > keepFrom ? trim.trimEnd : undefined;
  // The cover page opens where the cover came from: its last choice here,
  // else the moment picked in the editor's Cover tool, else the clip's start.
  const coverStart = Math.max(keepFrom, coverAt ?? trim?.coverAt ?? keepFrom);
  const openCover = () => {
    remembered.current = { thumb: value?.thumbnailUrl, from: value?.coverFrom, at: coverAt, uploaded };
    setCoverOpen(true);
  };
  const settleCover = (seconds: number) => {
    if (!value?.uri) return;
    setCoverAt(seconds);
    setUploaded(false);
    const picked = value;
    const mine = ++captureSeq.current;
    const job: Promise<void> = framesAt(picked.uri!, [seconds], 1080)
      .then((got) => { if (got[0] && mine === captureSeq.current) onChange({ ...picked, thumbnailUrl: got[0].uri, coverFrom: seconds }); })
      .catch(() => undefined)
      .finally(() => { if (capture.current === job) capture.current = null; });
    capture.current = job;
  };
  const cancelCover = () => {
    if (!coverOpen) return;
    captureSeq.current += 1;
    const was = remembered.current;
    if (was && value && value.thumbnailUrl !== was.thumb) onChange({ ...value, thumbnailUrl: was.thumb, coverFrom: was.from });
    if (was) { setCoverAt(was.at); setUploaded(was.uploaded); }
    setCoverOpen(false);
  };
  const doneCover = () => {
    const seq = captureSeq.current;
    let finished = false;
    const finish = () => {
      // ✕, or a newer choice, since Done was tapped: that one decides instead.
      if (finished || seq !== captureSeq.current) return;
      finished = true;
      setCoverOpen(false);
      const at = uploaded ? undefined : coverAt ?? trim?.coverAt;
      if (at !== trim?.coverAt) onCoverAt?.(at);
    };
    const pending = capture.current;
    if (!pending) { finish(); return; }
    // The chosen frame is still being cut: close once it lands, or after a
    // second and a half regardless, so Done never feels stuck.
    void pending.finally(finish);
    setTimeout(finish, 1500);
  };

  const onCoverFile = useCallback(
    (files: FileList | null) => {
      const file = files?.[0];
      if (!file || !file.type.startsWith('image/') || !value) return;
      // Earlier photos are kept, not freed: ✕ on the Cover page can put one back.
      const url = URL.createObjectURL(file);
      const seq = captureSeq.current;
      void openPhoto(url).then((size) => {
        if (!size) { URL.revokeObjectURL(url); sayUnopened(1); return; }
        // A newer choice, or ✕, in the moment it took to open: that one stands.
        if (seq !== captureSeq.current) { URL.revokeObjectURL(url); return; }
        coverUrl.current = url;
        captureSeq.current += 1;
        setUploaded(true);
        onChange({ ...value, thumbnailUrl: url, coverFrom: undefined });
      });
    },
    [onChange, value],
  );

  const hiddenCoverInput = (
    <input
      ref={coverInputRef}
      type="file"
      accept="image/*"
      style={{ display: 'none' }}
      onChange={(event) => {
        onCoverFile(event.target.value ? (event.target as HTMLInputElement).files : null);
        event.target.value = '';
      }}
    />
  );

  const hiddenInput = (
    <input
      ref={inputRef}
      type="file"
      accept={selection === 'video' ? 'video/*' : selection === 'photo' ? 'image/*' : 'image/*,video/*'}
      style={{ display: 'none' }}
      onChange={(event) => {
        void onFiles(event.target.value ? (event.target as HTMLInputElement).files : null);
        event.target.value = '';
      }}
    />
  );

  if (value) {
    return (
      <View style={bare ? styles.bare : styles.preview}>
        {hiddenInput}
        {bare && thumb ? (
          // Small, beside the caption: the same larger preview and Cover page.
          <MediaThumb kind={value.kind} poster={value.kind === 'photo' ? value.uri : value.thumbnailUrl} width={thumb.width} height={thumb.height} crop={trim?.crop} onOpen={() => setExpanded(true)} onEditCover={value.kind === 'video' && !noCover && value.uri ? openCover : undefined} />
        ) : bare ? (
          // The media is the whole box: the clip playing edge to edge, the
          // way it will sit in the feed, with the Edit cover pill. Tap to watch it.
          <div
            // The box keeps the post's own shape even when the screen is short:
            // it gets narrower instead of cutting off the top and bottom, so the
            // whole picture shows, exactly as it will in the feed. About half
            // the screen tall at most, so the caption shows under it.
            style={{ position: 'relative', width: orientation === 'landscape' ? 'min(100%, calc(55vh * 16 / 9))' : `min(100%, calc(55vh * ${portraitRatio}))`, aspectRatio: orientation === 'landscape' ? '16 / 9' : String(portraitRatio), margin: '0 auto', borderRadius: corner(16), overflow: 'hidden', background: '#000', cursor: 'zoom-in' }}
            onClick={() => setExpanded(true)}
            role="button"
            tabIndex={0}
            aria-label="Open a larger preview"
            onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') setExpanded(true); }}
          >
            {value.kind === 'video' && value.uri ? (
              // Plays the way it will in the feed: looped, muted, edge to edge.
              // Holds still while the Cover page is up over it.
              <div style={cropCss(trim?.crop, orientation === 'landscape' ? 16 / 9 : portraitRatio)}><ClipVideo uri={value.uri} poster={value.thumbnailUrl} active={!coverOpen} muted fit={orientation === 'landscape' ? 'contain' : 'cover'} trimStart={trim?.trimStart} trimEnd={trim?.trimEnd} speed={trim?.speed} volume={trim?.volume} /></div>
            ) : value.uri ? (
              <img src={value.uri} alt={describe(value)} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
            ) : null}

            {value.kind === 'video' && !noCover ? (
              <button
                type="button"
                aria-label="Edit cover"
                onClick={(event) => { event.stopPropagation(); openCover(); }}
                onKeyDown={(event) => event.stopPropagation()}
                // A small frosted-glass pill, centred low on the picture,
                // carrying the cover itself. It opens the Cover page and never
                // changes on the picture. The words are an app Text, so they
                // wear the app's font, not the browser's serif.
                style={{
                  position: 'absolute', left: '50%', bottom: 12, transform: 'translateX(-50%)', display: 'flex', alignItems: 'center', gap: 7,
                  minHeight: 36, width: 'max-content', boxSizing: 'border-box', whiteSpace: 'nowrap',
                  padding: value.thumbnailUrl ? '4px 13px 4px 5px' : '8px 13px 8px 11px', borderRadius: 999, cursor: 'pointer', margin: 0,
                  border: '1px solid rgba(255,255,255,0.28)',
                  background: 'rgba(10,14,20,0.52)',
                  backdropFilter: 'blur(12px) saturate(140%)', WebkitBackdropFilter: 'blur(12px) saturate(140%)',
                  boxShadow: '0 4px 14px rgba(0,0,0,0.28)',
                }}
              >
                {/* The cover itself, small, so you can see which frame people will see first. */}
                {value.thumbnailUrl
                  ? <img src={value.thumbnailUrl} alt="" style={{ width: 20, height: 26, borderRadius: 4, objectFit: 'cover', border: '1.5px solid rgba(255,255,255,0.9)', display: 'block', boxSizing: 'border-box' }} />
                  : <Ionicons name="image-outline" size={15} color="white" />}
                <Text numberOfLines={1} style={styles.coverPillText}>Edit cover</Text>
              </button>
            ) : null}
          </div>
        ) : (
          // Portrait stage, the shape a clip actually posts in, so what you see
          // here is what people will see in the feed.
          <div
            style={{ display: 'flex', justifyContent: 'center', cursor: 'zoom-in' }}
            onClick={() => setExpanded(true)}
            role="button"
            tabIndex={0}
            aria-label="Open a larger preview"
            onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') setExpanded(true); }}
          >
            {value.kind === 'video' && value.uri ? (
              <video
                src={value.uri}
                autoPlay
                loop
                muted
                playsInline
                style={{
                  width: '100%', maxWidth: 320, aspectRatio: '9 / 16', maxHeight: 460,
                  borderRadius: corner(14), background: '#000', objectFit: 'contain',
                }}
              />
            ) : value.uri ? (
              <img
                src={value.uri}
                alt={describe(value)}
                style={{
                  width: '100%', maxWidth: 320, maxHeight: 460,
                  objectFit: 'contain', borderRadius: corner(14), background: '#000',
                }}
              />
            ) : null}
          </div>
        )}

        {bare ? null : <View style={styles.previewFooter}>
          <Ionicons
            name={value.kind === 'video' ? 'videocam' : 'image'}
            size={16}
            color={colors.textMuted}
          />
          <Text style={styles.previewLabel} numberOfLines={1}>
            {describe(value)}
          </Text>
          <Press
            onPress={() => inputRef.current?.click()}
            accessibilityRole="button"
            style={styles.textButton}
          >
            <Text style={styles.textButtonLabel}>Replace</Text>
          </Press>
          <Press
            onPress={() => {
              revoke();
              setFrames([]);
              onChange(null);
            }}
            accessibilityRole="button"
            accessibilityLabel="Remove media"
            style={styles.textButton}
          >
            <Text style={[styles.textButtonLabel, { color: colors.danger }]}>Remove</Text>
          </Press>
        </View>}

        {expanded ? (
          // Tap-through to a full-size look. A Modal draws it at the top of the
          // page, so nothing on the form (the caption, Tag players) can sit on it.
          <Modal visible transparent animationType="none" onRequestClose={() => setExpanded(false)}><SwipeArea on={false}>
          <div
            role="dialog"
            aria-label="Media preview"
            onClick={() => setExpanded(false)}
            style={{
              position: 'fixed', inset: 0, zIndex: 1000, background: 'rgba(6,12,10,0.92)',
              display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24,
              cursor: 'zoom-out',
            }}
          >
            {value.kind === 'video' && value.uri ? (
              // The same player the feed uses: a tap pauses, a pinch zooms and
              // springs back; no browser controls.
              <div onClick={(event) => event.stopPropagation()} style={{ position: 'relative', width: orientation === 'landscape' ? '100%' : `min(100%, calc(88vh * ${portraitRatio}))`, aspectRatio: orientation === 'landscape' ? '16 / 9' : String(portraitRatio), maxHeight: '100%', borderRadius: 12, overflow: 'hidden', background: '#000', cursor: 'default' }}>
                <ZoomableMedia onDismiss={() => setExpanded(false)}>
                  <ClipPlayback uri={value.uri} poster={value.thumbnailUrl} active fit={orientation === 'landscape' ? 'contain' : 'cover'} trimStart={trim?.trimStart} trimEnd={trim?.trimEnd} speed={trim?.speed} volume={trim?.volume} crop={trim?.crop} silent={trim?.muted} />
                </ZoomableMedia>
              </div>
            ) : value.uri ? (
              <img
                src={value.uri}
                alt={describe(value)}
                onClick={(event) => event.stopPropagation()}
                style={{ maxWidth: '100%', maxHeight: '100%', borderRadius: 12, cursor: 'default' }}
              />
            ) : null}
          </div>
          </SwipeArea></Modal>
        ) : null}

        {value.kind === 'video' && !noCover && bare && value.uri ? (
          <>
            {hiddenCoverInput}
            <CoverPage
              visible={coverOpen}
              uri={value.uri}
              from={keepFrom}
              to={keepTo}
              start={coverStart}
              photo={uploaded ? value.thumbnailUrl : undefined}
              ratio={orientation === 'landscape' ? 16 / 9 : portraitRatio}
              fit={orientation === 'landscape' ? 'contain' : 'cover'}
              crop={trim?.crop}
              onSettle={settleCover}
              // Straight from the tap: a browser opens its file box only then.
              onUpload={() => coverInputRef.current?.click()}
              onDone={doneCover}
              onCancel={cancelCover}
            />
          </>
        ) : null}

        {value.kind === 'video' && !noCover && !bare ? (
          <View style={styles.coverBlock}>
            {hiddenCoverInput}
            <Text style={styles.coverTitle}>Cover</Text>
            <Text style={styles.coverHint}>
              {frames.length ? 'Pick the frame people see before it plays, or upload your own.' : 'Upload a picture to use as the cover.'}
            </Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.coverRow}>
              {frames.map((frame) => {
                const active = value.thumbnailUrl === frame.dataUrl;
                return (
                  <Press
                    key={frame.time}
                    onPress={() => onChange({ ...value, thumbnailUrl: frame.dataUrl, coverFrom: frame.time })}
                    accessibilityRole="button"
                    accessibilityLabel={`Use the frame at ${clock(frame.time)} as the cover`}
                    style={[styles.coverTile, active && styles.coverTileActive]}
                  >
                    <img
                      src={frame.dataUrl}
                      alt=""
                      style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                    />
                  </Press>
                );
              })}
              <Press
                onPress={() => coverInputRef.current?.click()}
                accessibilityRole="button"
                accessibilityLabel="Upload your own cover image"
                style={[styles.coverTile, styles.coverUpload]}
              >
                <Ionicons name="image-outline" size={18} color={colors.textMuted} />
                <Text style={styles.coverUploadLabel}>Upload</Text>
              </Press>
            </ScrollView>
          </View>
        ) : null}
      </View>
    );
  }

  return (
    <Press
      onPress={() => inputRef.current?.click()}
      accessibilityRole="button"
      accessibilityLabel={label ?? 'Choose a photo or video'}
      style={compact ? styles.choice : styles.dropzone}
    >
      {hiddenInput}
      <View style={styles.dropIcon}>
        <Ionicons name={selection === 'video' ? 'videocam-outline' : 'images-outline'} size={30} color={colors.textMuted} />
      </View>
      <Text style={styles.dropTitle}>{busy ? 'Reading file…' : label ?? (compact ? 'Photo or video' : 'Select a photo or video')}</Text>
    </Press>
  );
}

const styleDefinitions = StyleSheet.create({
  choice: { padding: 20, borderRadius: corner(18), backgroundColor: colors.surface, gap: 6 },
  dropzone: {
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.borderStrong,
    borderRadius: radius.lg,
    paddingVertical: spacing.xxl,
    paddingHorizontal: spacing.lg,
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface,
  },
  dropIcon: { marginBottom: spacing.xs },
  dropTitle: { ...typography.bodyStrong, color: colors.text },
  preview: {
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  bare: { gap: spacing.md },
  previewFooter: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  previewLabel: { ...typography.small, color: colors.textMuted, flex: 1 },
  coverBlock: {
    gap: spacing.xs,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: spacing.md,
  },
  coverTitle: { ...typography.smallStrong, color: colors.text },
  coverPillText: { ...typography.smallStrong, color: 'white' },
  coverHint: { ...typography.small, color: colors.textFaint },
  coverRow: { gap: spacing.sm, paddingTop: spacing.sm, paddingRight: spacing.sm },
  coverTile: {
    width: 54,
    height: 74,
    borderRadius: radius.sm,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: 'transparent',
    backgroundColor: colors.surfaceAlt,
  },
  coverTileActive: { borderColor: colors.brand },
  coverUpload: { alignItems: 'center', justifyContent: 'center', gap: 3, borderColor: colors.border },
  coverUploadLabel: { ...typography.caption, color: colors.textMuted },
  textButton: { paddingVertical: 2 },
  // The hard slot. This file loads at startup with the layouts, so its sheet is written against the CourtSide
  // palette, where info and hard share a value: a city court has always shown hard here.
  textButtonLabel: { ...typography.smallStrong, color: colors.hard },
});
