/**
 * Where open hits show (Dec 13, owner: "there should be a tab on the top of the map that has open hits, where people can
 * see the cards. open hits should also show up under most active in raliegh befroe the frist photo. if no open hits then
 * photo shows"). Set either back to false and ship to undo it.
 */

/** The full map's "Open hits" chip, which opens the hits near you as cards along the bottom (MapChrome's HitsSheet). */
export const MAP_HITS_TAB: boolean = true;

/**
 * The iPhone's Community: Open hits as the first thing under Open to hit, above the first photo. With none near you (and
 * none of your own), the photo is first, as before, and any further away wait among the activity, after about the fifth
 * item (HOME_SLOT_AFTER.hits). false: always there.
 */
export const OPEN_HITS_FIRST: boolean = true;
