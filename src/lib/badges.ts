import { colors } from '@/theme';
import type { Achievement, AchievementTier, FitnessLevel, PlayStyle, PlayerProfile, PlayerStats, SurfacePreference, User } from '@/data/types';
import { achievements, retiredAchievements } from '@/data/mock/achievements';
import { ratingHidden, verifyWord } from '@/features/players/ratingProof';
import { lostOf } from '@/features/practice/stats';

export interface LevelBadge {
  label: string;
  tint: string;
  ink: string;
  /** 0-1, how far up the ladder this player sits. Drives the profile meter. */
  progress: number;
}

const NTRP_MIN = 1.0;
const NTRP_MAX = 7.0;
const UTR_MAX = 16;

export function levelBadge(profile: PlayerProfile): LevelBadge {
  const { skillSystem, rating } = profile;

  // Someone's rating waiting for its check (migration 241): no words, and no place on the ladder (so My level never
  // matches it either). Never the number an empty profile reads as.
  if (ratingHidden(profile)) return { label: '', tint: colors.borderStrong, ink: colors.text, progress: NaN };

  if (skillSystem === 'UTR') {
    const progress = clamp01(rating / UTR_MAX);
    return { label: `UTR ${rating.toFixed(1)}`, ...tintFor(progress), progress };
  }

  if (skillSystem === 'ITF') {
    const progress = clamp01((4 - rating) / 3);
    return { label: `ITF ${Math.round(rating)}`, ...tintFor(progress), progress };
  }

  const progress = clamp01((rating - NTRP_MIN) / (NTRP_MAX - NTRP_MIN));
  return { label: `NTRP ${rating.toFixed(1)}`, ...tintFor(progress), progress };
}

/**
 * A player's level in words with a high UTR's mark (migration 250), for a line of text or a spoken label: "UTR 12.5 ·
 * Not verified", "UTR 11.2 · 11 verified", "NTRP 3.5". `between` joins the two (", " when it is said aloud). '' when no
 * number is shown for them.
 */
export function levelLabel(profile: PlayerProfile, between = ' · '): string {
  const { label } = levelBadge(profile);
  const mark = label ? verifyWord(profile) : '';
  return mark ? `${label}${between}${between === ', ' ? mark.toLowerCase() : mark}` : label;
}

/**
 * Two players at about the same level: within `ntrp` NTRP of each other (half a level, the map's My level), measured
 * on the one ladder levelBadge puts every scale on (UTR and ITF too), so players on different scales still compare.
 */
export function levelsClose(a: PlayerProfile, b: PlayerProfile, ntrp = 0.5): boolean {
  return Math.abs(levelBadge(a).progress - levelBadge(b).progress) <= ntrp / (NTRP_MAX - NTRP_MIN) + 1e-9;
}

/**
 * Picks black or white text for a given background by its perceived
 * brightness. Fixed inks were the reason UTR and NTRP pills disappeared in
 * some themes — a dark ink baked in for a dark blue is invisible the moment
 * another palette makes that same slot pale.
 */
export function readableInk(hex: string): string {
  const value = parseInt(hex.replace('#', '').slice(0, 6), 16);
  if (Number.isNaN(value)) return colors.text;
  const channel = (raw: number) => {
    const unit = raw / 255;
    return unit <= 0.03928 ? unit / 12.92 : Math.pow((unit + 0.055) / 1.055, 2.4);
  };
  const luminance =
    0.2126 * channel((value >> 16) & 255) +
    0.7152 * channel((value >> 8) & 255) +
    0.0722 * channel(value & 255);
  return luminance > 0.42 ? '#0B1410' : '#FFFFFF';
}

function tintFor(progress: number): { tint: string; ink: string } {
  if (progress >= 0.78) return { tint: colors.brand, ink: readableInk(colors.brand) };
  if (progress >= 0.58) return { tint: colors.hard, ink: readableInk(colors.hard) };
  if (progress >= 0.38) return { tint: colors.court, ink: readableInk(colors.court) };
  return { tint: colors.borderStrong, ink: colors.text };
}

/**
 * A tier's colour, from the theme on screen rather than fixed metals: fixed
 * silver and gold were near-white on the light courts and a loud yellow on
 * all of them. Bronze is the court's clay, silver its muted ink, gold its
 * ochre, platinum its hard-court blue — each readable on its own ground.
 */
export function tierColor(tier: AchievementTier): string {
  switch (tier) {
    case 'platinum':
      return colors.hard;
    case 'gold':
      return colors.warning;
    case 'silver':
      return colors.textMuted;
    default:
      return colors.clay;
  }
}

export interface AchievementProgress {
  achievement: Achievement;
  unlocked: boolean;
  /** 0-1 toward the threshold, for locked achievements. */
  progress: number;
  /** Where the player is against the threshold, in `unit`s ("21 of 30 days"); `current` never passes `target`. */
  current: number;
  target: number;
  unit: string;
}

/**
 * Evaluates every achievement against a player's stats.
 * The `rule` string on each achievement is documentation; the thresholds
 * live here so the check stays typed.
 */
export function evaluateAchievements(user: User): AchievementProgress[] {
  const s: PlayerStats = user.stats;
  const tournamentsRegistered = user.profile.tournaments.filter((t) => t.registered).length;
  const unlockedIds = new Set(user.achievementIds);

  const thresholds: Record<string, { current: number; target: number; unit: string }> = {
    'ach-first-serve': { current: s.sessionsLogged, target: 1, unit: 'sessions' },
    'ach-ten-sessions': { current: s.sessionsLogged, target: 10, unit: 'sessions' },
    'ach-fifty-sessions': { current: s.sessionsLogged, target: 50, unit: 'sessions' },
    // Won once, won for good: judged on the longest streak, as the thirty-day one is. Until it is won, its progress is today's streak.
    'ach-streak-7': { current: s.longestStreakDays >= 7 ? s.longestStreakDays : s.currentStreakDays, target: 7, unit: 'days' },
    'ach-streak-30': { current: s.longestStreakDays, target: 30, unit: 'days' },
    'ach-first-win': { current: s.matchesWon, target: 1, unit: 'wins' },
    'ach-ten-wins': { current: s.matchesWon, target: 10, unit: 'wins' },
    'ach-hundred-hours': { current: s.hoursOnCourt, target: 100, unit: 'hours' },
    'ach-helper': { current: unlockedIds.has('ach-helper') ? 1 : 0, target: 1, unit: 'answers' },
    'ach-tournament': { current: tournamentsRegistered, target: 1, unit: 'tournaments' },
  };

  // A retired medal is gone from everyone's list and count; someone who already has it keeps it, won.
  const listed = [...achievements, ...retiredAchievements.filter((a) => unlockedIds.has(a.id))];

  return listed.map((achievement) => {
    const t = thresholds[achievement.id] ?? { current: 0, target: 1, unit: '' };
    const progress = clamp01(t.current / t.target);
    return {
      achievement,
      unlocked: unlockedIds.has(achievement.id) || progress >= 1,
      progress,
      current: Math.min(Math.max(0, Math.floor(t.current)), t.target),
      target: t.target,
      unit: t.unit,
    };
  });
}

export function winRate(stats: PlayerStats): number {
  const decided = stats.matchesWon + lostOf(stats);
  return decided ? Math.round((stats.matchesWon / decided) * 100) : 0;
}

function clamp01(n: number): number {
  if (Number.isNaN(n)) return 0;
  return Math.min(1, Math.max(0, n));
}

export const playStyleLabel: Record<PlayStyle, string> = {
  'aggressive-baseliner': 'Aggressive baseliner',
  counterpuncher: 'Counterpuncher',
  'all-court': 'All-court player',
  'serve-and-volley': 'Serve and volley',
  pusher: 'Retriever',
};

export const fitnessLabel: Record<FitnessLevel, string> = {
  beginner: 'Beginner',
  recreational: 'Recreational',
  competitive: 'Competitive',
  elite: 'Elite',
};

export const surfaceLabel: Record<SurfacePreference, string> = {
  hard: 'Hard',
  clay: 'Clay',
  grass: 'Grass',
  indoor: 'Indoor',
};
