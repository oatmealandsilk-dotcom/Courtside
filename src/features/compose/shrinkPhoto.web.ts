import { shrinkPhoto as shrinkOnCanvas } from '@/lib/shrinkPhoto';

/**
 * The browser's twin of shrinkPhoto.ts (comment photos): the same size and quality, drawn once on a canvas and saved
 * as a JPEG (src/lib/shrinkPhoto.web.ts). The photo manipulator's way saved the whole photo as a full-size PNG first
 * just to read its size (sweep Dec 15, round 2). If shrinking fails for any reason, the original goes up instead.
 */
export function shrinkPhoto(uri: string, longSide = 1080, quality = 0.6): Promise<string> {
  return shrinkOnCanvas(uri, longSide, quality);
}
