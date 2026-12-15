import { useId, useState } from 'react';
import { Platform, type LayoutChangeEvent } from 'react-native';

/*
 * Small helpers every direction's art may use. Shared by all of them: change nothing here while directions are being
 * drawn (copy a helper into your own art file and change the copy instead).
 */

/** A face's own size, known once it is laid out (its drawings are made to it). */
export function useBox(): [{ w: number; h: number }, (e: LayoutChangeEvent) => void] {
  const [size, setSize] = useState({ w: 0, h: 0 });
  return [size, (e) => {
    const { width, height } = e.nativeEvent.layout;
    setSize((s) => (s.w === width && s.h === height ? s : { w: width, h: height }));
  }];
}

/** The same scatter every time for the same seed, so a texture never jumps between draws. */
export function seeded(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** An id for an SVG gradient, unique to this drawing (two cards on one page never share one). */
export function useSvgId(prefix: string) {
  return `${prefix}${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
}

/**
 * An oval glow, the same on a phone and in a browser: phones draw an SVG radial gradient's rx/ry as an oval, browsers
 * ignore rx/ry and draw a circle, so on the web the same oval is drawn with a gradientTransform (as BrandWash does).
 * Spread it into a RadialGradient with gradientUnits="userSpaceOnUse".
 */
export const ellipse = (cx: number, cy: number, rx: number, ry: number) => (Platform.OS === 'web'
  ? { cx: 0, cy: 0, r: 1, gradientTransform: `translate(${cx} ${cy}) scale(${rx} ${ry})` }
  : { cx, cy, rx, ry });
