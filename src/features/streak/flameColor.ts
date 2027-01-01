import { colors, pageIsDark } from '@/theme';

/*
 * A daily streak's flame changes color as it lasts (Dec 31, owner: "Streaks longer than 10 days turn blue and 30 days turn
 * purple, 100 days turn golden"). Everywhere a player's own days in a row wear a flame, it asks here. Streaks counted in
 * weeks (a partner's, a practice group's) keep the clay.
 */
export type FlameStage = 'clay' | 'blue' | 'purple' | 'gold';
export const flameStage = (days: number): FlameStage => (days >= 100 ? 'gold' : days >= 30 ? 'purple' : days > 10 ? 'blue' : 'clay');

/** Small, beside words: dark enough on a light page (3:1), bright enough on a dark one. The clay is the page's own. */
const SMALL = { blue: ['#2F76D2', '#6BA9F5'], purple: ['#8148D1', '#B28CF5'], gold: ['#B4850A', '#F0C04A'] } as const;
export function flameInk(days: number, dark = pageIsDark(), clay: string = colors.clay): string {
  const stage = flameStage(days);
  return stage === 'clay' ? clay : SMALL[stage][dark ? 1 : 0];
}

/** The big flame (the streak's page, and the picture Share makes): its line, the same gone out, its glow with no photo, and words on that. The same in every theme. */
export const FLAMES: Record<FlameStage, { line: string; out: string; outDark: string; glow: string; words: string }> = {
  clay: { line: '#C8693A', out: '#D9B8A4', outDark: '#7A5744', glow: '#F2D2BE', words: '#8A3F1B' },
  blue: { line: '#2F7DE1', out: '#A9C4E4', outDark: '#41597A', glow: '#CFE1F7', words: '#1B4F96' },
  purple: { line: '#8A50DC', out: '#C7B3E3', outDark: '#5E4B7C', glow: '#E3D6F7', words: '#5A2B9E' },
  gold: { line: '#DDA41E', out: '#E0CB95', outDark: '#77643A', glow: '#F8E6B4', words: '#7A5600' },
};

/** The drawn flame's flat layers, back to front. */
export const DRAWN: Record<FlameStage, { back: string; body: string; mid: string; heart: string }> = {
  clay: { back: '', body: '#CF6A38', mid: '#EE9E66', heart: '#F8D3B3' },
  blue: { back: '#2564BC', body: '#2F7DE1', mid: '#74AFF3', heart: '#BBD8F8' },
  purple: { back: '#6C37BA', body: '#8A50DC', mid: '#B08AEA', heart: '#DDCBF7' },
  gold: { back: '#B8820C', body: '#DDA41E', mid: '#F0C453', heart: '#FAE5A8' },
};
