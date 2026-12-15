/**
 * The profile cards, by name (owner, Oct 6: collectible Tennis profile cards, earned by playing; held until about 12
 * weeks after launch, so nothing here is shown to players yet). Only what the cards' pictures need: which cards there
 * are, in the picker's order, and their names and how each is earned, as words. How they are earned and given (the
 * server's cards_earn, migration 142, never applied) is on branch feat/card-earning and is not brought here.
 *
 * The court's ladder first (Base, Pastel, Full colour, Foil: Foil is each court's own metal), then the specials,
 * the same on every court (Welcome to CourtSide, Streak, Platinum). Holo was taken out (owner, Oct 6).
 */
export type CardTier = 'base' | 'pastel' | 'full' | 'foil' | 'welcome' | 'streak' | 'platinum';

export const CARD_TIERS: readonly CardTier[] = ['base', 'pastel', 'full', 'foil', 'welcome', 'streak', 'platinum'];

export const isCardTier = (v: unknown): v is CardTier => typeof v === 'string' && (CARD_TIERS as readonly string[]).includes(v);

/** Each card's name, as the reveal, the notification and the picker say it. */
export const CARD_NAMES: Record<CardTier, string> = {
  base: 'Base',
  pastel: 'Pastel',
  full: 'Full colour',
  foil: 'Foil',
  welcome: 'Welcome to CourtSide',
  streak: 'Streak',
  platinum: 'Platinum',
};

/** Days played in one calendar month for each card earned that way (owner, Oct 6), and the Streak card's streak. */
export const DAYS_FOR = { pastel: 4, full: 8, foil: 16, platinum: 20 } as const;
export const STREAK_FOR = 30;

/** How a card is earned, in a few words. */
export const HOW_TO_EARN: Record<CardTier, string> = {
  base: 'Everyone starts here',
  pastel: `Play ${DAYS_FOR.pastel} days in a month`,
  full: `Play ${DAYS_FOR.full} days in a month`,
  foil: `Play ${DAYS_FOR.foil} days in a month`,
  welcome: 'Finish the tutorial',
  streak: `Keep a ${STREAK_FOR}-day streak`,
  platinum: `Play ${DAYS_FOR.platinum} days in a month`,
};
