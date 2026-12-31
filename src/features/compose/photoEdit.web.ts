/*
 * The browser's twin of photoEdit.ts (keep the two together). The same measurements and the same edits, done on one
 * canvas with the browser's own picture: the photo manipulator's way turned the whole photo into a full-size PNG
 * (20 to 38 MB for a phone's photo) at every step, only to read its width and height, so the editor stayed black for
 * one to three seconds after a photo was picked, and Next after a turn or a cut waited as long again (sweep Dec 15,
 * round 2). The browser already gives a sideways phone photo's upright size, the numbers that canvas gave.
 */

export type Aspect = 'original' | '9:16' | '4:5' | '1:1';

export interface EditedPhoto { uri: string; width: number; height: number }

/** The photo itself, upright, the way the manipulator reads it (anonymous, so a canvas can save it). */
function load(uri: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Unable to read the photo: ${uri}`));
    img.src = uri;
  });
}

/** The photo's size as the cutter sees it: upright, from the browser, without drawing or saving anything. */
export async function measureForEdit(uri: string): Promise<{ width: number; height: number }> {
  try {
    const img = await load(uri);
    if (img.naturalWidth > 0 && img.naturalHeight > 0) return { width: img.naturalWidth, height: img.naturalHeight };
  } catch { /* fall back to the plain measurement */ }
  return measure(uri);
}

/** A photo's own size, which a crop needs to know before it can be centred. */
export async function measure(uri: string): Promise<{ width: number; height: number }> {
  const img = await load(uri);
  return { width: img.naturalWidth, height: img.naturalHeight };
}

const RATIO: Record<Exclude<Aspect, 'original'>, number> = { '9:16': 9 / 16, '4:5': 4 / 5, '1:1': 1 };

const clamp = (value: number, max: number) => Math.max(0, Math.min(max, value));

/**
 * Turns the photo a number of quarter turns (clockwise, as the manipulator does), then cuts the window out of the
 * turned picture (in its own pixels, held inside it as the manipulator's crop is), in one drawing, saved once as a JPEG.
 */
async function turnAndCut(originalUri: string, turns: number, rect: ((w: number, h: number) => { originX: number; originY: number; width: number; height: number }) | null): Promise<EditedPhoto> {
  const img = await load(originalUri);
  const w0 = img.naturalWidth;
  const h0 = img.naturalHeight;
  const quarter = ((turns % 4) + 4) % 4;
  const w = quarter % 2 ? h0 : w0;
  const h = quarter % 2 ? w0 : h0;
  let x = 0;
  let y = 0;
  let cw = w;
  let ch = h;
  if (rect) {
    const r = rect(w, h);
    cw = clamp(r.width, w);
    ch = clamp(r.height, h);
    x = clamp(r.originX, w);
    y = clamp(r.originY, h);
    cw = Math.min(x + cw, w) - x;
    ch = Math.min(y + ch, h) - y;
    if (cw <= 0 || ch <= 0) throw new Error('Crop size must be greater than 0');
  }
  const canvas = document.createElement('canvas');
  canvas.width = cw;
  canvas.height = ch;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Failed to create canvas context');
  // A JPEG has no clear parts: a see-through picture gets white behind it, not black.
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, cw, ch);
  // The window's corner to the canvas's, then the turned picture about its middle.
  ctx.translate(-x + w / 2, -y + h / 2);
  if (quarter) ctx.rotate((quarter * Math.PI) / 2);
  ctx.drawImage(img, -w0 / 2, -h0 / 2, w0, h0);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.9));
  if (!blob) throw new Error(`Unable to save the photo: ${originalUri}`);
  return { uri: URL.createObjectURL(blob), width: cw, height: ch };
}

/** Turns the photo, then cuts the given window out of it (in the turned picture's own pixels): once, when the editor is finished. */
export function editPhotoRect(originalUri: string, turns: number, rect: { originX: number; originY: number; width: number; height: number } | null): Promise<EditedPhoto> {
  return turnAndCut(originalUri, turns, rect ? () => ({
    originX: Math.max(0, Math.round(rect.originX)),
    originY: Math.max(0, Math.round(rect.originY)),
    width: Math.max(1, Math.round(rect.width)),
    height: Math.max(1, Math.round(rect.height)),
  }) : null);
}

export const ASPECT_RATIO: Record<Exclude<Aspect, 'original'>, number> = { '9:16': 9 / 16, '4:5': 4 / 5, '1:1': 1 };

export function editPhoto(originalUri: string, turns: number, aspect: Aspect): Promise<EditedPhoto> {
  return turnAndCut(originalUri, turns, aspect === 'original' ? null : (w, h) => {
    const want = RATIO[aspect];
    let cw = w;
    let ch = Math.round(w / want);
    if (ch > h) { ch = h; cw = Math.round(h * want); }
    return { originX: Math.round((w - cw) / 2), originY: Math.round((h - ch) / 2), width: cw, height: ch };
  });
}
