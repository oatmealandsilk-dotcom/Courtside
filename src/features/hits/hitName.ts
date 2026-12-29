/** The longest name a hit can have ("Open doubles", "Point play"): the database's own limit (migration 281). */
export const HIT_NAME_MAX = 40;
/** A name as it is kept: one line, no doubled spaces. Empty: the hit has none. */
export const cleanHitName = (name: string): string => name.replace(/\s+/g, ' ').trim().slice(0, HIT_NAME_MAX).trim();
