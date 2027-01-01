import React, { useEffect, useRef, useState } from 'react';
import type { ViewStyle } from 'react-native';

import type { OwnPhoto } from '@/features/posts/ownPhoto';
import { cardShape, clipIn, cropped } from '@/lib/crop';

export const CUTS = true;

/** Drawn this big, whatever it is shown at: a place in the 1080 picture is about 360 by 390. */
const TALL = 780;

/** The photo cut to its leaning place, on nothing: a canvas's own drawing, so the drawing kit has a plain picture to lay down. */
async function cutTo(photo: OwnPhoto, shape: number, lean: number): Promise<string> {
  const img = await new Promise<HTMLImageElement>((done, no) => {
    const el = document.createElement('img');
    el.crossOrigin = 'anonymous';
    el.onload = () => done(el);
    el.onerror = no;
    el.src = photo.uri;
  });
  const canvas = document.createElement('canvas');
  const h = TALL;
  const w = Math.round(h * shape);
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext('2d');
  if (!g) throw new Error('no canvas');
  const slide = h * lean;
  g.beginPath();
  g.moveTo(slide, 0); g.lineTo(w, 0); g.lineTo(w - slide, h); g.lineTo(0, h);
  g.closePath();
  g.clip();
  // As cardCropLayer lays it: where the crop's layer is, zoomed about its own middle.
  let box = { x: 0, y: 0, w, h };
  const crop = photo.post.crop;
  if (crop && cropped(crop)) {
    const at = clipIn(crop, cardShape(photo.post.orientation));
    const lw = at.width * w * crop.scale;
    const lh = at.height * h * crop.scale;
    box = { x: (at.left + at.width / 2) * w - lw / 2, y: (at.top + at.height / 2) * h - lh / 2, w: lw, h: lh };
  }
  const s = Math.max(box.w / img.naturalWidth, box.h / img.naturalHeight);
  g.drawImage(img, box.x + (box.w - img.naturalWidth * s) / 2, box.y + (box.h - img.naturalHeight * s) / 2, img.naturalWidth * s, img.naturalHeight * s);
  return canvas.toDataURL('image/png');
}

export function CutPhoto({ photo, lean, style, onDone }: { photo: OwnPhoto; lean: number; style: ViewStyle; onDone: () => void }) {
  const [uri, setUri] = useState('');
  const done = useRef(onDone);
  done.current = onDone;
  const shape = Number(style.width) / Number(style.height);
  useEffect(() => {
    let on = true;
    cutTo(photo, shape, lean).then((cut) => { if (on) setUri(cut); }, () => { if (on) done.current(); });
    return () => { on = false; };
  }, [photo.uri, shape, lean]); // eslint-disable-line react-hooks/exhaustive-deps
  // A plain picture, not the app's Image: the kit draws that one from its size on the page, three times too small.
  return uri ? <img alt="" src={uri} onLoad={() => done.current()} onError={() => done.current()} style={style as React.CSSProperties} /> : null;
}
