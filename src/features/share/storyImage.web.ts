import type { View } from 'react-native';

import { isDesktopBrowser } from '@/lib/browserDevice';

/*
 * The browser twin of storyImage.ts: the hidden copy (360 × 640 on the page)
 * drawn onto a canvas three times over, 1080 × 1920, then shared as a file
 * where the browser can (phones), or saved to downloads where it cannot.
 */

export const STORY_PX = { width: 1080, height: 1920 };

export function stageSize(): { width: number; height: number } {
  return { width: 360, height: 640 };
}

/** As storyImage.ts: how many times finer than the story a see-through sticker is made. */
export function stickerDensity(fillsStory: boolean): number {
  return fillsStory ? 1.5 : 2;
}

/**
 * A browser draws no second copy for the sticker: the drawing kit draws the
 * one hidden copy's art at any scale, every word and the mark as sharp as
 * the scale asks (storyBlob's `density`).
 */
export const STICKER_COPY = false;

let drawing: Promise<typeof import('html2canvas')> | null = null;
const loadDrawing = () => (drawing ??= import('html2canvas').catch((error) => { drawing = null; throw error; }));
/** The drawing kit comes down as the page opens, so the first tap is quick. */
export function warmStory() { void loadDrawing().catch(() => undefined); }

/** A browser always saves to its downloads. */
export function canSaveStory(): boolean { return true; }

/** Copy works in a browser too (a browser that cannot copy pictures saves the file instead). */
export function canCopyStory(): boolean { return true; }

export type StoryAction = 'instagram' | 'save' | 'more' | 'copy';

/**
 * Instagram's steps after a clipboard hand-over: an iPhone build's (see
 * storyImage.ts). Never said in a browser, which has no hand-over; named here
 * too so the share pages read one name on both.
 */
export const INSTAGRAM_NOTE = 'In Instagram, pick a photo or video, then tap Add sticker (or hold and tap Paste).';

/**
 * What Copy says once the picture is on the clipboard, short, the way a toast
 * says it. On a phone's browser a sticker (or the overlay) is pasted into a
 * story; a computer has no story to paste into, so there it is just "Copied."
 */
export const COPIED_NOTE = 'Copied.';
export const COPIED_STICKER_NOTE = 'Copied. Paste it into your story.';

/** Whether something exportStory said is news that it went (Copied, Saved), not a reason it could not. */
export function storyNoteOk(said: string): boolean {
  return said.startsWith('Copied') || said.startsWith('Saved');
}

/**
 * html2canvas draws a text shadow's blur at the page's size, not the
 * picture's (its offsets it does scale), so at 3x a shadow came out a third
 * as wide as on screen: the Overlay's soft shadows round the numbers and the
 * CourtSide word hugged the letters in the saved picture. Each blur in the
 * copy it draws from is scaled up to match. All read first, then all
 * written, since a written shadow would pass on, already scaled, to the
 * words inside.
 *
 * A box's shadow (the Sticker's drop shadow) the drawing kit draws at the
 * page's size, offset and blur alike. Today's pictures are drawn three times
 * over, and that is the look kept (Oct 16, owner chose it: "Keep today's"):
 * a sticker drawn finer (`density`) has its box shadows grown by the same,
 * so it is today's picture, only sharper.
 */
function scaleShadows(root: HTMLElement, scale: number, density: number) {
  const view = root.ownerDocument.defaultView;
  if (!view || scale === 1) return;
  const found: [HTMLElement, string | null, string | null][] = [];
  for (const el of [root, ...Array.from(root.querySelectorAll<HTMLElement>('*'))]) {
    const style = view.getComputedStyle(el);
    const text = style.textShadow && style.textShadow !== 'none' ? style.textShadow : null;
    const box = density !== 1 && style.boxShadow && style.boxShadow !== 'none' ? style.boxShadow : null;
    if (text || box) found.push([el, text, box]);
  }
  // "rgba(0, 0, 0, 0.35) 0px 1px 8px": the third length of each shadow is its blur.
  const lengths = /(-?[\d.]+)px\s+(-?[\d.]+)px\s+([\d.]+)px/g;
  for (const [el, text, box] of found) {
    if (text) el.style.textShadow = text.replace(lengths, (_, x: string, y: string, blur: string) => `${x}px ${y}px ${Number(blur) * scale}px`);
    if (box) el.style.boxShadow = box.replace(lengths, (_, x: string, y: string, blur: string) => `${Number(x) * density}px ${Number(y) * density}px ${Number(blur) * density}px`);
  }
}

/**
 * Three more things the drawing kit does not know, put right in the copy it draws from, so the saved picture is the one on
 * the page (sweep Dec 29: "2h 1 5m", a long name cut through a letter, a thin line right across a photo).
 */
function plainForDrawing(root: HTMLElement) {
  const view = root.ownerDocument.defaultView;
  if (!view) return;
  const all = [root, ...Array.from(root.querySelectorAll<HTMLElement>('*'))];
  // Equal-width figures: it keeps their spacing and draws the ordinary, narrower 1. Ordinary figures, spaced as such.
  for (const el of all) if (view.getComputedStyle(el).fontVariantNumeric.includes('tabular')) el.style.fontVariantNumeric = 'normal';
  for (const el of all) {
    const style = view.getComputedStyle(el);
    // Words too long for their line (or lines): it knows no "…", and stops wherever the room does. They are cut as the page cuts them.
    const lines = style.webkitLineClamp && style.webkitLineClamp !== 'none';
    if (!el.childElementCount && (lines || style.textOverflow === 'ellipsis')) {
      const over = () => (lines ? el.scrollHeight - el.clientHeight > (parseFloat(style.lineHeight) || 16) / 2 : el.scrollWidth > el.clientWidth);
      if (el.clientWidth && over()) {
        const letters = Array.from(el.textContent ?? '');
        let fits = 0;
        let much = letters.length;
        const show = (n: number) => { el.textContent = `${letters.slice(0, n).join('').trimEnd()}…`; };
        while (much - fits > 1) { const n = (fits + much) >> 1; show(n); if (over()) much = n; else fits = n; }
        show(fits);
      }
    }
    // A shade is painted as a tile that repeats, so its last, darkest row showed again as a line along its top edge. The tile
    // is made a point larger all round: the seams fall outside it.
    if (style.backgroundImage.includes('linear-gradient(') && el.offsetWidth && el.offsetHeight) {
      el.style.backgroundSize = `${el.offsetWidth + 2}px ${el.offsetHeight + 2}px`;
      el.style.backgroundPosition = '-1px -1px';
    }
  }
}

/**
 * The picture as a PNG file, ready to share or save. Exported for the demo's
 * own check. The whole hidden copy comes out at 1080 × 1920 (three times its
 * 360 on the page, whatever the screen's own pixels). A see-through
 * design's sticker (`density` above 1, Oct 16) is the same whole story that
 * many times finer again, framed as ever: what Copy hands a story (see
 * storyImage.ts).
 */
export async function storyBlob(view: View | null, density = 1): Promise<Blob | string> {
  const node = view as unknown as HTMLElement | null;
  if (!node || !node.offsetWidth) return 'The picture is not ready yet. Try again in a moment.';
  if (document.fonts?.ready) await document.fonts.ready;
  let html2canvas: (typeof import('html2canvas'))['default'];
  try { ({ default: html2canvas } = await loadDrawing()); } catch { return 'The picture couldn’t be made. Refresh the page, then try again.'; }
  const scale = density === 1 ? STORY_PX.width / node.offsetWidth : (STORY_PX.width / stageSize().width) * density;
  const canvas = await html2canvas(node, {
    useCORS: true,
    backgroundColor: null,
    logging: false,
    scale,
    width: node.offsetWidth,
    height: node.offsetHeight,
    onclone: (_doc, copy) => { plainForDrawing(copy); scaleShadows(copy, scale, density); },
  });
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  return blob ?? 'The picture couldn’t be made. Try again.';
}

/** Once the browser has drawn the next frame (or a tenth of a second at most, should it be drawing none). */
function afterPaint(): Promise<void> {
  return new Promise((resolve) => {
    let done = false;
    const go = () => { if (!done) { done = true; resolve(); } };
    requestAnimationFrame(() => setTimeout(go, 0));
    setTimeout(go, 100);
  });
}

function download(blob: Blob, name: string) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 4000);
}

/** How the picture goes into a story (phones only; the browser shares a file). */
export interface StoryLook { sticker: boolean; top: string; bottom: string }

/** A see-through design's whole story, made `density` times finer: what Copy hands a story. */
export interface StorySticker { view: View | null; density: number }

/**
 * `link` is the sharer's invite link, as words beside the picture and never
 * on it (Oct 5, Strava's way). Copy puts the picture and the link on the
 * clipboard together where the browser takes both (pasted into a story it is
 * the picture, into a message the link), else the picture alone. More sends
 * the link as the share's text with the file, where the browser shares both.
 * Stories and Save are the picture alone.
 *
 * Copy of a see-through design is its whole story, finer (`sticker`, Oct 16):
 * what a story pastes as its sticker, sharp when pinched bigger (and the
 * file Copy falls back to where a browser cannot copy pictures). Save, More
 * and Stories are the whole story as ever.
 */
export async function exportStory(view: View | null, action: StoryAction, title: string, look?: StoryLook, link?: string, sticker?: StorySticker, _preview?: View | null): Promise<string | null> {
  // The drawing holds the page for a moment: first the tapped button's busy look (its press, its spinner) is let on
  // screen, so the tap shows it was taken.
  await afterPaint();
  const asSticker = action === 'copy' && look?.sticker && sticker?.view ? sticker : null;
  const made = await storyBlob(asSticker ? asSticker.view : view, asSticker ? asSticker.density : 1);
  if (typeof made === 'string') return made;
  if (action === 'copy') {
    const picture = { 'image/png': made };
    const tries: Record<string, Blob>[] = link ? [{ ...picture, 'text/plain': new Blob([link], { type: 'text/plain' }) }, picture] : [picture];
    for (const items of tries) {
      try {
        await navigator.clipboard.write([new ClipboardItem(items)]);
        return look?.sticker && !isDesktopBrowser() ? COPIED_STICKER_NOTE : COPIED_NOTE;
      } catch {
        // Not both at once in this browser: the picture alone, then the file.
      }
    }
  }
  const name = 'courtside-story.png';
  const file = new File([made], name, { type: 'image/png' });
  const nav = navigator as Navigator & { canShare?: (data: ShareData) => boolean };
  // The link rides along when Copy fell through to here, or More was tapped; only where the browser shares both.
  const withLink: ShareData | null = link && (action === 'more' || action === 'copy') ? { files: [file], title, text: link } : null;
  if (action !== 'save' && nav.canShare?.({ files: [file] })) {
    try {
      await nav.share(withLink && nav.canShare(withLink) ? withLink : { files: [file], title });
      return null;
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return null;
    }
  }
  download(made, name);
  return action === 'instagram'
    ? `Saved to your downloads as ${name}. Add it to your story from Instagram.`
    : `Saved to your downloads as ${name}.`;
}
