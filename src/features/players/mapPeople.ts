/**
 * People on the map: one switch (Dec 6, owner, after Apple's 5.1.2(i) rejection of build 29 on Dec 4: "I requested a
 * call, we can take off some stuff on the map for now then").
 *
 * 'off' (Dec 6 to Dec 22): no other person is ever drawn on any map, on the iPhone or the website: no friend's pin, face, name or
 * "+N" of people, no faces on a lit court's corner, nobody in the Community card, the full map, the check-in zoom or the
 * full map's tray of people by distance. What stays: courts, a court's anonymous activity ("7 here", "Busy", its glow),
 * open hits at a court (time only), your town and its counts, and your own pin for yourself. Up to hit keeps working:
 * friends see you in Open to hit, not on the map. Words that promised people on the map say what is true instead
 * (mapWords). An alert about a friend opens their profile rather than the map on them.
 *
 * 'on' (now, from Dec 22): exactly as before Dec 6, except on iPhone builds Apple has not reviewed it in (below).
 */
import { Platform } from 'react-native';

import { iosBuild } from '@/lib/splashLook';

export type MapPeople = 'on' | 'off';

// Back on (Dec 22, owner: "This new build will have the map correct, where mutuals can see each other's locations"):
// every pin is still one tap each time (Up to hit, I'm playing here), only to people you both follow, till 10pm.
export const MAP_PEOPLE = 'on' as MapPeople;

/**
 * The last iPhone build that never draws other people on a map (Dec 25, owner's yes to hiding them "until Apple approves
 * it"). Build 33 (1.0.1) is the one sent to Apple with the friends map on, so it draws them, and so does the website.
 * The build number is the installed app's own (iosBuild), which an instant update cannot change.
 */
export const LAST_IOS_BUILD_WITHOUT_PEOPLE = 32;

/** Whether this app draws other people on a map. */
export const mapPeopleOn = MAP_PEOPLE === 'on' && !(Platform.OS === 'ios' && iosBuild() <= LAST_IOS_BUILD_WITHOUT_PEOPLE);

/** Whether friends can see you on a map anywhere: on the website or a newer build, even when this app draws nobody. */
export const seenOnMap = MAP_PEOPLE === 'on';

/** The words about who you see on the map here: `off` promises no people on it. */
export const mapWords = (on: string, off: string): string => (mapPeopleOn ? on : off);

/**
 * The words about who sees you. Never by mapPeopleOn: an iPhone that draws nobody still puts your pin on friends' maps
 * elsewhere when you tap Up to hit, so it must say so.
 */
export const seenWords = (on: string, off: string): string => (seenOnMap ? on : off);
