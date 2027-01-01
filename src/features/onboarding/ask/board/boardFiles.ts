import type { SurfacePreference } from '@/data/types';
import { PHONE, type BoardCut } from './boardCuts';

export * from './boardCuts';
/** The phone app has the upright ones only, so it isn't made heavier by ones no phone shows; the browser's twin has both. */
export const cutFor = (court: SurfacePreference, _width: number, _height: number): BoardCut => PHONE[court];
/** Only a browser has to fetch anything. */
export function boardAhead(_court: SurfacePreference) {}
