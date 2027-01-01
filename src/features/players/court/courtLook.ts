import { Platform, type ImageSourcePropType } from 'react-native';

import type { SurfacePreference, User } from '@/data/types';
import { surfaceOf } from '@/features/players/tennisProfile';
import { isSupabaseConfigured } from '@/lib/supabase';

/**
 * The Tennis profile as your own court (Dec 30, 2026, owner: "Maybe your tennis profile could be your own court", then
 * of three drawings: "B. Days land on your court"). The court you picked when you signed up opens the page, the last
 * four weeks laid on it, a day to a column and a week to a row: each day you were on court leaves a ball, a bigger one
 * for a match. A tap shows that day.
 *
 * It takes the place of both pages there were: admins' "Your play" and everyone else's month (tennisProfileLook,
 * monthLook). Someone else's Tennis profile opens on their court too, with no days on it: those stay theirs.
 * Undo: 'off', then ship an update; both old pages are still there.
 */
export const COURT_PAGE: 'everyone' | 'off' = 'everyone';
export const courtPage = (COURT_PAGE as string) === 'everyone';

/**
 * Each court's photo (the sign-up ones, cut to what shows here: assets/courts/days) and where the court lies in it, in
 * the picture's own pixels: the half with nobody on it, from its baseline down to the net. Indoor is a hall seen from the
 * floor, so there it is a stretch of its floor. A new picture needs its numbers measured again.
 * `top`: the picture's colour where a browser's page starts, for an iPhone browser's strip behind the clock (barTint).
 */
export interface CourtPhoto { source: ImageSourcePropType; size: [w: number, h: number]; court: { x: number; y: number; w: number; h: number }; top: string; /** How much darker it is drawn by day, so white dates read on it. */ shade: number }
export const COURT_DAYS: Record<SurfacePreference, CourtPhoto> = {
  hard: { source: require('../../../../assets/courts/days/hard.webp'), size: [1013, 1515], court: { x: 145, y: 512, w: 723, h: 786 }, top: '#091F19', shade: 0.12 },
  clay: { source: require('../../../../assets/courts/days/clay.webp'), size: [612, 970], court: { x: 83, y: 353, w: 441, h: 485 }, top: '#90461A', shade: 0.2 },
  grass: { source: require('../../../../assets/courts/days/grass.webp'), size: [600, 942], court: { x: 86, y: 342, w: 428, h: 472 }, top: '#546A5A', shade: 0.32 },
  indoor: { source: require('../../../../assets/courts/days/indoor.webp'), size: [1018, 1876], court: { x: 80, y: 688, w: 860, h: 930 }, top: '#3A382C', shade: 0.24 },
};

/** Room at each side of the court, and the most it is drawn wide, unless its photo would then stop short of the page's edges. */
const SIDE = 24;
const WIDEST = 432;

/** Where everything goes on a page this wide, the court's baseline `lead` points down: the photo's place, and the court's. */
export function layCourt(photo: CourtPhoto, width: number, lead: number) {
  const { x, w: courtW } = photo.court;
  const beside = Math.min(x, photo.size[0] - x - courtW);
  const w = Math.max(Math.min(width - SIDE * 2, WIDEST), (width * courtW) / (courtW + beside * 2));
  const scale = w / photo.court.w;
  const left = (width - w) / 2;
  const h = photo.court.h * scale;
  return {
    left, top: lead, w, h,
    /** A day's own piece of it. */
    cell: { w: w / 7, h: h / 4 },
    photo: { left: left - photo.court.x * scale, top: lead - photo.court.y * scale, width: photo.size[0] * scale, height: photo.size[1] * scale },
  };
}

/** The demo website only, for pictures of each court: the one kept for the visit under this name. */
function demoCourt(): SurfacePreference | null {
  if (isSupabaseConfigured || Platform.OS !== 'web' || typeof window === 'undefined') return null;
  try {
    const kept = window.sessionStorage.getItem('courtside-tpcourt');
    return kept && kept in COURT_DAYS ? (kept as SurfacePreference) : null;
  } catch { return null; }
}

/** Whose court it is: the one they picked; hard for a player who has not (the first one sign-up shows too). */
export const courtOf = (user: Pick<User, 'profile'>): SurfacePreference => demoCourt() ?? surfaceOf(user.profile) ?? 'hard';
