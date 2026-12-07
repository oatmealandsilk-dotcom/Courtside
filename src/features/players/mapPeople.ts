/**
 * People on the map: one switch (Dec 6, owner, after Apple's 5.1.2(i) rejection of build 29 on Dec 4: "I requested a
 * call, we can take off some stuff on the map for now then").
 *
 * 'off' (now): no other person is ever drawn on any map, on the iPhone or the website: no friend's pin, face, name or
 * "+N" of people, no faces on a lit court's corner, nobody in the Community card, the full map, the check-in zoom or the
 * full map's tray of people by distance. What stays: courts, a court's anonymous activity ("7 here", "Busy", its glow),
 * open hits at a court (time only), your town and its counts, and your own pin for yourself. Up to hit keeps working:
 * friends see you in Open to hit, not on the map. Words that promised people on the map say what is true instead
 * (mapWords). An alert about a friend opens their profile rather than the map on them.
 *
 * 'on': exactly as before Dec 6 (the rollback: set it back to 'on' and ship).
 */
export type MapPeople = 'on' | 'off';

export const MAP_PEOPLE = 'off' as MapPeople;

/** Whether other people may be drawn on a map. */
export const mapPeopleOn = MAP_PEOPLE === 'on';

/** The words for each setting: `on` as they were, `off` with no promise of people on the map. */
export const mapWords = (on: string, off: string): string => (mapPeopleOn ? on : off);
