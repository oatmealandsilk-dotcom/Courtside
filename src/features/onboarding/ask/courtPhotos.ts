import type { ImageSourcePropType } from 'react-native';

import type { SurfacePreference } from '@/data/types';

/**
 * The four courts on "Pick your court", photographs of real courts: hard, clay and grass from above, and a hall seen from
 * its net, as no one can look into it from above. All are free for commercial use (Unsplash License); who took them is in
 * assets/courts/CREDITS.md. Each is a little darker at the foot, where the words stand.
 * 1440 wide, cut from the full-size originals: a phone draws them about 1300 to 1600 wide as the camera moves in, and at 1080
 * they went soft (owner, Dec 28: "the quality of the sign-up picture needs to be better").
 * The hall's floor was yellow-green; it is recolored to Melbourne's two blues (owner, Dec 28), its light and wear kept.
 */
export const COURT_PHOTOS: Record<SurfacePreference, ImageSourcePropType> = {
  hard: require('../../../../assets/courts/hard.webp'),
  clay: require('../../../../assets/courts/clay.webp'),
  grass: require('../../../../assets/courts/grass.webp'),
  indoor: require('../../../../assets/courts/indoor.webp'),
};

/**
 * Each picture's colour along the screen's top and foot, its shades counted in (measured at a phone's size): what an
 * iPhone's browser carries on with behind its clock and address bar (src/lib/barTint.web.ts). A new picture needs its own.
 */
export const COURT_EDGES: Record<SurfacePreference, [top: string, foot: string]> = {
  hard: ['#1C3626', '#192919'], clay: ['#444834', '#16271D'], grass: ['#2F4E39', '#12271E'], indoor: ['#343329', '#122825'],
};

/** How far down each picture a shorter or wider screen looks, so the court itself is always in view. */
export const COURT_FOCUS: Record<SurfacePreference, `${number}%`> = { hard: '48%', clay: '36%', grass: '28%', indoor: '41%' };
