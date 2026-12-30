import { looksEmpty } from '@/lib/looksEmpty';
import { cutWords } from '@/lib/cutWords';

/** The longest name a hit can have ("Open doubles", "Point play"): the database's own limit (migration 281). */
export const HIT_NAME_MAX = 40;
/** A name as it is kept: one line, no doubled spaces. Empty (or nothing anyone could see): the hit has none. */
export const cleanHitName = (name: string): string => (looksEmpty(name) ? '' : cutWords(name.replace(/\s+/g, ' ').trim(), HIT_NAME_MAX).trim());
