import type { Conversation, HitRequest, Message, Notification } from '../types';
import { DEMO_PARK } from './courts';
import { CURRENT_USER_ID } from './users';

const hoursFromNow = (h: number) => { const d = new Date(); d.setMinutes(0, 0, 0); d.setHours(d.getHours() + h); return d.toISOString(); };
/** A few hours from now, but never before 7am: a demo opened after midnight still shows a hit at a sensible hour. */
const laterToday = (h: number) => { const d = new Date(); d.setMinutes(0, 0, 0); d.setHours(Math.max(d.getHours() + h, 7)); return d.toISOString(); };
const tomorrowAt = (hour: number) => { const d = new Date(); d.setDate(d.getDate() + 1); d.setHours(hour, 0, 0, 0); return d.toISOString(); };
const daysFromNowAt = (days: number, hour: number) => { const d = new Date(); d.setDate(d.getDate() + days); d.setHours(hour, 0, 0, 0); return d.toISOString(); };
/** Some minutes ago, to the minute: a hit that has just been played. */
const minutesAgo = (m: number) => new Date(Date.now() - m * 60_000).toISOString();
/**
 * Mira's hit that is over, six and a half hours ago. Just after midnight that is yesterday evening, before the match logged
 * then at 8:10 PM (sessions.ts), which would stand for it, and nobody was asked how it was: from 8:15 PM then.
 */
const overHit = () => { const d = new Date(); d.setDate(d.getDate() - 1); d.setHours(20, 15, 0, 0); return new Date(Math.max(Math.floor(Date.now() / 60_000 - 390) * 60_000, d.getTime())).toISOString(); };
const at = (n: number) => { const c = DEMO_PARK(n); return { id: c.id, name: c.name ?? 'Public courts', lat: c.lat, lng: c.lng }; };

/**
 * Demo open hits, timed from when the demo loads, one for each case Find
 * Players and the map have to get right: two at demo parks near you (with
 * the court's id, so they show on its page), one at a place only typed (no
 * spot: it sits in the list without a distance), one in San Diego (under
 * "Further away"), one by Ella, a teen, which an adult who does not
 * follow her must not see anywhere, and one by Rosa with no court yet
 * ("Flexible", features/hits/flexible): near Glendale, measured to its rough
 * area, never on the map or a court's page.
 */
export const demoHits: HitRequest[] = [
  { id: 'hit-demo-1', title: 'Point play', authorId: 'u-sam', startsAt: laterToday(3), place: at(1), levelMin: 3.5, levelMax: 4.5, format: 'singles', spots: 1, note: 'Lefty, steady rally pace. Bring balls if you have a fresh can.', createdAt: hoursFromNow(-2), joinedIds: [] },
  { id: 'hit-demo-2', title: 'Open doubles', authorId: 'u-marcus', startsAt: tomorrowAt(9), place: at(3), format: 'doubles', spots: 3, note: 'Easygoing doubles, all levels welcome.', createdAt: hoursFromNow(-5), joinedIds: ['u-sam'] },
  { id: 'hit-demo-3', authorId: 'u-priya', startsAt: daysFromNowAt(2, 18), place: { name: 'Oak Knoll school courts' }, levelMin: 4.0, levelMax: 5.0, format: 'hit', spots: 1, createdAt: hoursFromNow(-20), joinedIds: [] },
  { id: 'hit-demo-4', authorId: 'u-tomas', startsAt: daysFromNowAt(3, 8), place: { name: 'Harbor View Park', lat: 32.72, lng: -117.16 }, format: 'singles', spots: 1, note: 'In San Diego for the weekend.', createdAt: hoursFromNow(-30), joinedIds: [] },
  { id: 'hit-demo-5', authorId: 'u-ella', startsAt: laterToday(5), place: at(2), format: 'singles', spots: 1, createdAt: hoursFromNow(-1), joinedIds: [] },
  // Mira's hit that you joined, played and over (it started six and a half
  // hours ago), so "How was the hit?" shows in the demo. No list shows it:
  // a hit leaves them an hour after it starts. Well clear of the demo's
  // WHOOP session (act-demo-1, three hours ago): one that overlapped would
  // be logged as that session instead, so it shows the hit filled in by hand.
  { id: 'hit-demo-6', authorId: 'u-mira', startsAt: overHit(), place: at(1), format: 'hit', spots: 1, createdAt: hoursFromNow(-26), joinedIds: [CURRENT_USER_ID] },
  // Sam's hit that you were in, which Sam has just called off (migration
  // 150): no list shows it, and its alert and the line in its chat say so.
  { id: 'hit-demo-7', authorId: 'u-sam', startsAt: laterToday(2), place: at(1), format: 'singles', spots: 1, createdAt: hoursFromNow(-6), joinedIds: [CURRENT_USER_ID], conversationId: 'cv-hit-demo-7', cancelled: true },
  // Your own hit tomorrow evening, which Priya was in until she tapped
  // "Can't make it": its spot is open again, and her note is in your alerts.
  { id: 'hit-demo-8', title: 'Pro league', authorId: CURRENT_USER_ID, startsAt: tomorrowAt(18), place: at(2), levelMin: 3.5, levelMax: 4.5, format: 'singles', spots: 1, note: 'Match play, best of three tiebreak sets.', createdAt: hoursFromNow(-8), joinedIds: [], repeats: 7 },
  // Two more at Cypress Hollow, so one court on the demo map carries three open hits and its "+3" badge
  // (Oct 29, owner: "+however many for hits scheduled there"); Alder Park keeps one (Sam's), and Marigold
  // Park, a court nobody is at, gets one, so a quiet court's "+1" shows too.
  { id: 'hit-demo-10', authorId: 'u-priya', startsAt: tomorrowAt(18), place: at(3), levelMin: 3.5, levelMax: 4.5, format: 'singles', spots: 1, note: 'After work, an hour of rallies then points.', createdAt: hoursFromNow(-4), joinedIds: [] },
  { id: 'hit-demo-11', authorId: 'u-marcus', startsAt: daysFromNowAt(2, 10), place: at(3), format: 'hit', spots: 1, createdAt: hoursFromNow(-7), joinedIds: [] },
  { id: 'hit-demo-12', authorId: 'u-priya', startsAt: daysFromNowAt(3, 9), place: at(4), format: 'doubles', spots: 2, note: 'Weekend doubles, one more pair wanted.', createdAt: hoursFromNow(-9), joinedIds: [] },
  // Gold for a week (playedToday LIT_DAYS, admins first): open hits played days ago, so the demo map has a court last
  // played on 4 days back (Marigold Park), one 6 days back (Bellwood), and one 8 days back (Juniper Community Park), which
  // is past the week and so stays as it was. With Kai's clip today at Larkspur, the posts 2 days back at Cypress Hollow
  // and Sam and Marcus playing at Alder Park now, the map shows every step. Over long ago, so no list shows them.
  { id: 'hit-demo-13', authorId: 'u-priya', startsAt: daysFromNowAt(-4, 17), place: at(4), format: 'singles', spots: 1, createdAt: hoursFromNow(-120), joinedIds: [] },
  { id: 'hit-demo-14', authorId: 'u-marcus', startsAt: daysFromNowAt(-6, 9), place: at(2), format: 'hit', spots: 1, createdAt: hoursFromNow(-170), joinedIds: [] },
  { id: 'hit-demo-15', authorId: 'u-priya', startsAt: daysFromNowAt(-8, 18), place: at(5), format: 'singles', spots: 1, createdAt: hoursFromNow(-220), joinedIds: [] },
  // Mira's hit for the Wakefield crew only, sent in their chat: it is pinned there, on the group's card and on its page.
  { id: 'hit-demo-16', authorId: 'u-mira', startsAt: daysFromNowAt(5, 9), place: { name: 'Wakefield Courts' }, format: 'doubles', spots: 3, note: 'Doubles, then coffee.', createdAt: minutesAgo(74), joinedIds: ['u-dev'], audience: 'invite_only', invitedIds: [CURRENT_USER_ID, 'u-dev', 'u-june'] },
  // Nadia's morning for the Silver Lake group, which you are not in: you see it and who's going, and join the group to play.
  { id: 'hit-demo-17', authorId: 'u-nadia', startsAt: daysFromNowAt(4, 9), place: { name: 'Silver Lake Courts' }, format: 'hit', spots: 3, note: 'Club practice, 9 to 11. All levels.', createdAt: hoursFromNow(-10), joinedIds: ['u-tomas', 'u-leo'], forGroup: { id: 'g-silverlake', name: 'Silver Lake sunrise', look: { color: 'gold', emoji: '☀️' }, member: false } },
  // Rosa's hit with no court yet: its town and a town-sized area (0.05°), the way the server keeps one (migration 187).
  { id: 'hit-demo-9', authorId: 'u-rosa', startsAt: tomorrowAt(17), place: { flexible: true, name: 'Court flexible · near Glendale', near: 'Glendale', area: { lat: 34.15, lng: -118.25 } }, levelMin: 3.0, levelMax: 4.0, format: 'hit', spots: 1, note: 'New to LA and still finding courts. Happy to play wherever suits you.', createdAt: hoursFromNow(-3), joinedIds: [] },
];

/** The demo hits only a player who has been here a while has: one they joined, and one of their own (see api's `?new=1`). */
export const DEMO_HITS_OF_YOURS = ['hit-demo-7', 'hit-demo-8'];

/**
 * When a hit is, the way the server says it in a note (hit_when, migration
 * 53): "today at 8:00 AM", "tomorrow at 6:00 PM", "Saturday at 9:00 AM".
 */
function serverWhen(iso: string): string {
  const d = new Date(iso);
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const days = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() - today.getTime()) / 86_400_000);
  const day = days === 0 ? 'today' : days === 1 ? 'tomorrow' : d.toLocaleDateString('en-US', { weekday: 'long' });
  return `${day} at ${d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}`;
}

const calledOff = demoHits.find((h) => h.id === 'hit-demo-7')!;
const freedUp = demoHits.find((h) => h.id === 'hit-demo-8')!;

/**
 * The notes those two hits left, worded as the server words them
 * (migration 151): Sam called off the hit you were in, and Priya can't make
 * yours. Each opens its hit (Sam's, its chat).
 */
export const demoHitNotifications: Notification[] = [
  { id: 'n-hit-called-off', userId: CURRENT_USER_ID, actorId: 'u-sam', kind: 'hit-called-off', targetId: calledOff.id, targetKind: 'hit-request', createdAt: minutesAgo(12), read: false, preview: `${serverWhen(calledOff.startsAt)} · ${calledOff.place.name}` },
  { id: 'n-hit-left', userId: CURRENT_USER_ID, actorId: 'u-priya', kind: 'hit-left', targetId: freedUp.id, targetKind: 'hit-request', createdAt: minutesAgo(48), read: false, preview: `${serverWhen(freedUp.startsAt)} · 1 spot open again` },
];

/**
 * The chat of a hit you played with Priya four days ago: a hit's chat leaves the main Messages list a day after the hit,
 * so it is under Past hits (features/hits/pastHits).
 */
export const demoPastHitChat: { conversation: Conversation; messages: Message[] } = {
  conversation: {
    id: 'cv-hit-past', participantIds: ['u-priya', CURRENT_USER_ID], isGroup: true, title: `Hit · ${at(4).name}`,
    createdBy: 'u-priya', adminIds: ['u-priya'], hits: [{ startsAt: daysFromNowAt(-4, 17) }],
    messageIds: ['m-past-1', 'm-past-2', 'm-past-3'],
    updatedAt: daysFromNowAt(-4, 19), unreadCount: 0,
  },
  messages: [
    { id: 'm-past-1', conversationId: 'cv-hit-past', senderId: CURRENT_USER_ID, body: 'You’re in for the hit', createdAt: daysFromNowAt(-5, 12), kind: 'system', event: { type: 'joined' } },
    { id: 'm-past-2', conversationId: 'cv-hit-past', senderId: CURRENT_USER_ID, body: 'On court 2, by the gate.', createdAt: daysFromNowAt(-4, 16), kind: 'text' },
    { id: 'm-past-3', conversationId: 'cv-hit-past', senderId: 'u-priya', body: 'Good hit today. Your backhand is getting mean.', createdAt: daysFromNowAt(-4, 19), kind: 'text' },
  ],
};

/**
 * The chat Sam's hit made when you joined it ("Hit · <court>", migration
 * 54): your join, a few words to sort it out, then Sam calling it off, and
 * the line the server writes when a hit is called off.
 */
export const demoHitChat: { conversation: Conversation; messages: Message[] } = {
  conversation: {
    id: 'cv-hit-demo-7', participantIds: ['u-sam', CURRENT_USER_ID], isGroup: true, title: `Hit · ${calledOff.place.name}`,
    createdBy: 'u-sam', adminIds: ['u-sam'],
    messageIds: ['m-hit7-1', 'm-hit7-2', 'm-hit7-3', 'm-hit7-4', 'm-hit7-5'],
    updatedAt: minutesAgo(12), unreadCount: 1,
  },
  messages: [
    { id: 'm-hit7-1', conversationId: 'cv-hit-demo-7', senderId: CURRENT_USER_ID, body: 'You’re in for the hit', createdAt: minutesAgo(5 * 60), kind: 'system', event: { type: 'joined' } },
    { id: 'm-hit7-2', conversationId: 'cv-hit-demo-7', senderId: 'u-sam', body: 'Nice, see you there. I’ll grab a court by the fence.', createdAt: minutesAgo(5 * 60 - 4), kind: 'text' },
    { id: 'm-hit7-3', conversationId: 'cv-hit-demo-7', senderId: CURRENT_USER_ID, body: 'Perfect. I’ll bring a fresh can.', createdAt: minutesAgo(5 * 60 - 6), kind: 'text' },
    { id: 'm-hit7-4', conversationId: 'cv-hit-demo-7', senderId: 'u-sam', body: 'Sorry, got pulled into work. Same time next week?', createdAt: minutesAgo(13), kind: 'text' },
    { id: 'm-hit7-5', conversationId: 'cv-hit-demo-7', senderId: 'u-sam', body: 'Sam called off this hit', createdAt: minutesAgo(12), kind: 'system', event: { type: 'called-off', hitId: 'hit-demo-7' } },
  ],
};
