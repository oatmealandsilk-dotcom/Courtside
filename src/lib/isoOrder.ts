/**
 * Which of two ISO dates ("2026-12-30T09:00:00Z", "2026-12-30") or ids comes first, for a sort. By their characters: that
 * is their order in time, where localeCompare sorts them as words, by the rules of the phone's language, at many times
 * the cost (Dec 30). Names stay with localeCompare.
 */
export const isoOrder = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);
