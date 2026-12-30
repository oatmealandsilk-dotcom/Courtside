import type { MediaCrop, Post } from '@/data/types';

/** The three shapes a clip is framed and shown in, as width over height: a post's upright one, a full screen's, and any landscape one. */
export const POST_SHAPE = 4 / 5;
const FULL_SHAPE = 9 / 16;
export const WIDE_SHAPE = 16 / 9;
/** The furthest the Crop tool zooms a clip in. */
export const VIDEO_ZOOM_MAX = 4;

// (A shape no clip has is taken as not said.)
const real = (v?: number) => (typeof v === 'number' && v > 0.1 && v < 10 ? v : 0);
/** A shift, no further than the zoom has room for: `size` is the clip's side over that of the place it is in. */
const held = (v: number, size: number, scale: number) => { const room = Math.max(0, size * scale - 1) / 2; return Math.max(-room, Math.min(room, v)); };

/**
 * The frame a clip's crop was made in, for one saved without it (before Dec 30): an upright clip of a session, a challenge
 * entry or an older one the full screen's, a post's 4:5, any landscape one 16:9.
 */
export const cropFrame = (kind: Post['kind'], orientation?: string | null) => (orientation === 'landscape' ? WIDE_SHAPE : kind === 'clip' ? FULL_SHAPE : POST_SHAPE);

/**
 * Where a cropped clip lies in a place that shows it, `box` being that place's width over its height; in fractions of the
 * place, before the zoom. The whole clip is laid out, as big as it is drawn, so whatever was slid into view in the Crop tool is
 * there. (Sweep Dec 29: only the frame's worth of it was, so a clip slid without zooming in left an empty black band.) One
 * sum for the card, the clip's own page, the picture between them and the editor, so all of them show the same part.
 *
 * In a place of the frame's own shape that is exactly what the Crop tool showed. In a narrower one (the full screen, for a
 * post framed at 4:5) the clip fills the place, as one with no crop does; in a wider one (a card, for a clip framed at 9:16) it
 * is as wide as it was in the frame, and the card is the middle of it. What was in the middle of the frame stays there, as
 * near as the clip's edges let it: never past them.
 *
 * The Landscape frame in a narrower place (a grid's tile, a chat's card) is as tall as the place, which shows the middle of
 * what it kept, as a tile of a wide clip never cut does.
 *
 * A crop saved before Dec 30 does not say the clip's shape: only the place's (or the frame's) worth of it is laid out, as then,
 * and held at its edges.
 */
export function clipIn(crop: MediaCrop, box: number) {
  const frame = real(crop.frame) || box;
  const middle = frame > 1 && frame > box;
  const narrow = Math.min(box, frame);
  const clip = real(crop.aspect) || (middle ? frame : narrow);
  const width = middle ? Math.max(1, clip / frame) * (frame / box) : Math.max(1, clip / narrow);
  const height = (width * box) / clip;
  // The shift is in fractions of the frame: as much of the clip here as it was there.
  const x = held((crop.x * width) / Math.max(1, clip / frame), width, crop.scale);
  const y = held((crop.y * height) / Math.max(1, frame / clip), height, crop.scale);
  return { left: (1 - width) / 2 + x, top: (1 - height) / 2 + y, width, height };
}

const pct = (v: number) => `${v * 100}%` as `${number}%`;
/** Percentages of the place, for a style. */
const laid = (crop: MediaCrop, box: number) => { const at = clipIn(crop, box); return { left: pct(at.left), top: pct(at.top), width: pct(at.width), height: pct(at.height) }; };

/**
 * A crop as a layer over the place that shows the clip, then scaled about its own centre: "zoom in, then slide the picture".
 * `box`: that place's width over its height (clipIn). Left out where the clip is shown whole with black around it: a layer
 * the size of the place, moved by x/y.
 */
export function cropLayer(crop?: MediaCrop, box?: number) {
  if (!crop || !cropped(crop)) return { position: 'absolute' as const, top: 0, left: 0, right: 0, bottom: 0 };
  return {
    position: 'absolute' as const,
    ...(box ? laid(crop, box) : { width: '100%' as const, height: '100%' as const, left: pct(crop.x), top: pct(crop.y) }),
    transform: [{ scale: crop.scale }],
  };
}

/** Whether a crop moves or zooms anything. */
export const cropped = (crop?: MediaCrop) => !!crop && (crop.scale > 1.001 || !!crop.x || !!crop.y);

/**
 * A saved crop as the app draws it: none when it moves and zooms nothing, and with the frame it was made in said (cropFrame),
 * for one from before Dec 30. Everything read from the server goes through it, so its numbers are held to what the Crop tool
 * can make: a zoom from 1 to VIDEO_ZOOM_MAX, and no shift past the clip's edge.
 */
export const cropOf = (post: { kind: Post['kind']; orientation?: string | null; crop?: MediaCrop | null }): MediaCrop | undefined => {
  if (!post.crop) return undefined;
  const number = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
  const frame = real(post.crop.frame) || cropFrame(post.kind, post.orientation);
  const aspect = real(post.crop.aspect);
  // How big the clip is beside its frame; with its shape not said, as far apart as an upright and a wide one are.
  const side = (one: number, other: number) => (aspect ? Math.max(1, one / other) : WIDE_SHAPE / FULL_SHAPE);
  const scale = Math.max(1, Math.min(VIDEO_ZOOM_MAX, number(post.crop.scale)));
  const crop: MediaCrop = { scale, x: held(number(post.crop.x), side(aspect, frame), scale), y: held(number(post.crop.y), side(frame, aspect), scale), frame, ...(aspect ? { aspect } : null) };
  return cropped(crop) ? crop : undefined;
};

/**
 * The wide (16:9) box in the middle of a page: what the editor's Landscape frame kept of a picture taller than that. `shape`:
 * another frame's box, its width over its height.
 */
export function wideBoxIn(page: { w: number; h: number }, shape = WIDE_SHAPE) {
  const width = Math.min(page.w, page.h * shape);
  const height = width / shape;
  return { position: 'absolute' as const, left: (page.w - width) / 2, top: (page.h - height) / 2, width, height, overflow: 'hidden' as const };
}

/**
 * Whether a landscape clip is drawn filling that box rather than whole with black around: an upright video given the wide
 * frame in the editor (else what it cut off would show), or any zoomed there. `aspect`: the cover's width over its height, 0 unknown.
 */
export const inWideBox = (aspect: number, crop?: MediaCrop) => (aspect > 0 && aspect < 1) || cropped(crop);

/** The same layer for a browser element. */
export function cropCss(crop?: MediaCrop, box?: number): React.CSSProperties {
  if (!crop || !cropped(crop)) return { position: 'absolute', inset: 0 };
  return { position: 'absolute', ...(box ? laid(crop, box) : { width: '100%', height: '100%', left: pct(crop.x), top: pct(crop.y) }), transform: `scale(${crop.scale})` };
}

/** The shape of a clip's card in a list: 4:5, or 16:9 for a landscape one. */
export const cardShape = (orientation?: string) => (orientation === 'landscape' ? WIDE_SHAPE : POST_SHAPE);

/**
 * The crop's layer on a card in a list, so the card shows what the clip's own page shows and never what its author cut away
 * (sweep Dec 29: cards showed all of it).
 */
export const cardCropLayer = (post: Pick<Post, 'crop' | 'orientation'>) => cropLayer(post.crop, cardShape(post.orientation));

/** The same, on a browser's own video or picture (which needs its size said, cropped or not). */
export const cardCropCss = (post: Pick<Post, 'crop' | 'orientation'>): React.CSSProperties => (cropped(post.crop) ? cropCss(post.crop, cardShape(post.orientation)) : { position: 'absolute', inset: 0, width: '100%', height: '100%' });

/** The same on a small picture of a post (a grid's tile, 3:4 unless said), so its cover shows the part its author kept there too. */
export const tileCropLayer = (post: Pick<Post, 'crop'>, shape = 3 / 4) => cropLayer(post.crop, shape);

/** Keeps a shift inside what the zoom allows, so the frame never shows past the picture's edge. */
export function clampCrop(crop: MediaCrop): MediaCrop {
  const room = Math.max(0, (crop.scale - 1) / 2);
  return { scale: crop.scale, x: Math.max(-room, Math.min(room, crop.x)), y: Math.max(-room, Math.min(room, crop.y)) };
}
