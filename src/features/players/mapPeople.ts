import { Platform } from 'react-native';
import Constants, { ExecutionEnvironment } from 'expo-constants';

import { iosBuild } from '@/lib/splashLook';

/**
 * People on the map.
 *
 * Off since Dec 6 (owner, after Apple's 5.1.2(i) rejection of build 29 on Dec 4: "I requested a call, we can take off
 * some stuff on the map for now then"). Back on Dec 15 (owner: "We are going to implement back every[thing] we had and
 * we are going to explain to apple exactly why it is within policy", and the same night: "Should be as much as
 * Snapchat. They can still have the map even under 18, friends can see exact spot like Snapchat, your at a court
 * should be up as well and light it up").
 *
 * 'on': as before Dec 6: friends who follow each other with you on the map at the spot they last shared, with how long
 * ago, exactly (a teen's too while the server's flag:teen-exact is on, migration 240), the Community map card with them, faces on a
 * lit court, "Light it up" at a court, open hits with who posted them, and the words that say so. On top of that, since
 * Dec 15: nobody is on any map until they turn "Show me on the map" on in this version (a yes given before, to older
 * words, does not count: migration 240, enforced by the server), and one tap turns it off again (Settings → Privacy,
 * your own card on the map, or Turn off on Up to hit).
 *
 * 'off': no other person is ever drawn on any map: courts, a court's anonymous activity, open hits at a court (time
 * only), your town, and your own pin for yourself. Friends see you in Open to hit, not on a map. Words that would
 * promise people on the map say what is true instead (mapWords). An alert about a friend opens their profile.
 *
 * Where it is on (Dec 15):
 *  - iPhone: only in an App Store build from FIRST_IOS_BUILD on, read from the installed app's own build number (its
 *    CFBundleVersion, which the phone reports and no over-the-air update can change). So build 31, the one Apple
 *    approved with nobody on the map, and every build before it stay 'off' whatever update reaches them. Expo Go (its
 *    build number is Expo Go's own) and an unknown number count as old.
 *  - Website and Android: WEB_ANDROID, one switch. 'off' until Apple approves the new iPhone build; then 'on', shipped
 *    the same day (the website deploys from main; Android takes it as an update).
 *  - The server has its own switch as well (server_settings 'flag:map-people', migration 240): who is sent other
 *    people at all. 'admins' until release (admins and the App Review demo accounts), then 'on'. With it off, a map
 *    that is 'on' here shows you, courts and open hits, and nobody else.
 */
export type MapPeople = 'on' | 'off';

/** The first iPhone build that may show people on the map. Never lower it: build 31 is Apple's approved build with nobody on the map. */
export const FIRST_IOS_BUILD = 32;

/** The website and Android: 'off' until Apple approves the new iPhone build, then 'on' (the release, all together). */
export const WEB_ANDROID = 'off' as MapPeople;

/** Expo Go runs every project inside its own app, so its build number says nothing about this one. */
function inExpoGo(): boolean {
  try { return Constants.executionEnvironment === ExecutionEnvironment.StoreClient; } catch { return false; }
}

export const MAP_PEOPLE: MapPeople =
  Platform.OS === 'ios' ? (!inExpoGo() && iosBuild() >= FIRST_IOS_BUILD ? 'on' : 'off') : WEB_ANDROID;

/** Whether other people may be drawn on a map. */
export const mapPeopleOn = MAP_PEOPLE === 'on';

/** The words for each setting: `on` as they were, `off` with no promise of people on the map. */
export const mapWords = (on: string, off: string): string => (mapPeopleOn ? on : off);

/**
 * The version of "Show me on the map" whose yes counts (migration 240's map_share_v). Only set_map_sharing, which a
 * build with people on calls, writes it; a yes saved any other way (an older build's "Who can see you on the map?")
 * clears it on the server, so here it reads as never asked and the question comes again.
 */
export const MAP_SHARE_V = 2;

/**
 * Turning "Show me on the map" off covers open hits too (Dec 15): on a map, an open hit names who posted it (face,
 * name, the Community box) only while that person is on your map right now (a friend sharing, or you). Anyone else's
 * hit on a map says when and where only, as it has since Dec 6, and its tap opens the hit's own page. Open hits stay
 * posts everywhere else (Community's Open hits, the hit's page, a profile): the poster wrote them and can call one off
 * at any time. false: every hit on a map names its poster, as before Dec 6.
 */
export const OFF_COVERS_OPEN_HITS = true;

/**
 * The same for a court card's clips (Dec 15): "Played here today" on a map names whose clip it is only while they are
 * on your map right now (or it is yours); otherwise the clip plays as it is, unnamed on the map, named in the reel.
 * false: every clip on a court card names its poster, as before Dec 6.
 */
export const OFF_COVERS_COURT_CLIPS = true;

/**
 * Whether a map may name who posted this hit or clip (OFF_COVERS_OPEN_HITS, OFF_COVERS_COURT_CLIPS): never with people
 * off the map; yours always; anyone else only while on your map right now (`onMap`: the map's rows, friends sharing).
 */
export function nameOnMap(what: 'hit' | 'clip', authorId: string, me: string | null | undefined, onMap: Record<string, unknown>): boolean {
  if (!mapPeopleOn) return false;
  if (authorId === me) return true;
  if (!(what === 'hit' ? OFF_COVERS_OPEN_HITS : OFF_COVERS_COURT_CLIPS)) return true;
  return !!onMap[authorId];
}
