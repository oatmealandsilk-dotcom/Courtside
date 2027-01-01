import type Ionicons from '@expo/vector-icons/Ionicons';
import { router, type Href } from 'expo-router';

import { cityBoardOn } from '@/features/cityBoard/flag';
import { canReadContacts } from '@/features/contacts/phoneContacts';
import { useMerchKnown } from '@/features/merch/merch';
import { askWhoSeesYou, canChooseVisibility } from '@/features/players/mapPrivacy';
import { startsWord, plain } from '@/features/search/words';
import { useApp } from '@/store/AppContext';

/**
 * CourtSide's own pages and settings, by the words people use for them (Dec 31, owner: "if it's someone's first time on the
 * app, they should be able to find everything"). Every search box answers from this one list: Search, Community's box and
 * Settings' own, so "username", "dark mode" or "delete my account" finds the page instead of "No results".
 *
 * A new page or setting: add it here, with what someone who has never seen it would type. `where` is the way there by hand,
 * so they know it next time.
 */
export interface AppPage {
  key: string;
  label: string;
  /** The way there by hand. */
  where: string;
  icon: keyof typeof Ionicons.glyphMap;
  /** What else people call it: whole words or short phrases, matched from the start of a word. */
  words: string;
  to: Href;
  /** Opened this way instead, where the address alone isn't enough. */
  open?: () => void;
  /** Left out where it isn't there for this person or on this device. */
  when?: (can: Can) => boolean;
}

interface Can { shop: boolean; contacts: boolean; cityBoards: boolean; coach: boolean; mapChoice: boolean; freeTimes: boolean }

const PAGES: AppPage[] = [
  /* Playing */
  { key: 'schedule', label: 'Schedule a hit', where: '+ button', icon: 'calendar-outline', words: 'plan set up book game match post hit find partner invite someone play opponent', to: '/hit-request/new' },
  { key: 'find-hit', label: 'Find a hit', where: '+ button', icon: 'search-outline', words: 'open hits near me join games play partner opponent', to: '/find-hit' },
  { key: 'free', label: 'When are you free?', where: '+ button, Find a hit', icon: 'time-outline', words: 'availability available days times hours week weekly schedule like to play', to: '/free-times', when: (c) => c.freeTimes },
  { key: 'players', label: 'Players near you', where: '+ button, Find a hit', icon: 'people-outline', words: 'find people nearby partner opponent level someone to play', to: '/players-near' },
  { key: 'map', label: 'Map of courts and hits', where: 'Community', icon: 'map-outline', words: 'find courts near me open hits nearby players location', to: '/map' },
  { key: 'up', label: 'Up to hit', where: 'Community, hold your own face', icon: 'radio-button-on-outline', words: 'free available availability today tonight status ring how far miles distance until', to: '/open-to-hit' },
  { key: 'log', label: 'Log a session', where: '+ button, Session', icon: 'stopwatch-outline', words: 'add record score result match practice played finish enter track hours', to: '/log-session' },
  { key: 'timer', label: 'Start a session timer', where: '+ button, Session', icon: 'timer-outline', words: 'clock stopwatch live play now record', to: '/start-session' },
  { key: 'streak', label: 'Your streak', where: 'Profile, the flame by your name', icon: 'flame-outline', words: 'flame fire days in a row daily hot keep going', to: '/streak' },
  { key: 'sessions', label: 'Your sessions', where: 'Profile, your streak', icon: 'list-outline', words: 'history past matches log stats record wins losses streak weekly recap activity hours', to: '/your-sessions' },
  { key: 'tennis', label: 'Your tennis profile', where: 'Profile', icon: 'person-outline', words: 'stats record level goals tournaments gear achievements badges your court calendar play style', to: '/profile-details' },
  { key: 'month', label: 'Your month in photos', where: 'Profile, Tennis profile', icon: 'images-outline', words: 'monthly pictures logo collage recap', to: '/month' },
  { key: 'year', label: 'Your year in tennis', where: 'Profile, Tennis profile', icon: 'sparkles-outline', words: 'wrapped recap yearly review', to: '/wrapped' },
  { key: 'gear', label: 'Gear bag', where: 'Profile, Tennis profile', icon: 'tennisball-outline', words: 'racket racquet strings shoes equipment', to: '/edit-gear' },
  { key: 'board', label: 'City leaderboard', where: 'Community, further down', icon: 'podium-outline', words: 'ranking rankings rank cities board top players', to: '/city-board', when: (c) => c.cityBoards },
  /* People */
  { key: 'groups', label: 'Your groups', where: 'Profile, menu', icon: 'people-outline', words: 'team club crew clinic manage', to: '/groups' },
  { key: 'find-group', label: 'Find or start a group', where: 'Messages', icon: 'people-circle-outline', words: 'join create make new team club crew', to: '/find-groups' },
  { key: 'messages', label: 'Messages', where: 'Paper plane, top right', icon: 'paper-plane-outline', words: 'chats inbox dm dms direct texts talk', to: '/messages' },
  { key: 'new-chat', label: 'New message or group chat', where: 'Messages, top right', icon: 'create-outline', words: 'start chat dm text write', to: '/messages/new' },
  { key: 'notifications', label: 'Notifications', where: 'Bell, top right', icon: 'notifications-outline', words: 'activity alerts follow requests likes', to: '/notifications' },
  { key: 'share-app', label: 'Share CourtSide', where: 'Profile', icon: 'qr-code-outline', words: 'invite friends link qr code refer referral app send', to: '/share-app' },
  { key: 'invites', label: 'Invites', where: 'Profile, menu, Settings', icon: 'link-outline', words: 'referral code affiliate earnings joined who rewards', to: '/invite' },
  { key: 'contacts', label: 'Find friends from contacts', where: 'Profile, menu, Settings', icon: 'person-add-outline', words: 'phone people address book add', to: '/find-contacts', when: (c) => c.contacts },
  /* Asking and coaching */
  { key: 'ask', label: 'Ask the community', where: '+ button, Thread or question', icon: 'chatbubbles-outline', words: 'question thread discussion post forum advice help tips', to: '/ask' },
  { key: 'coaching', label: 'Coaching', where: 'Bottom bar', icon: 'school-outline', words: 'find a coach coaches lessons book private clinic teacher near me', to: '/coaches' },
  { key: 'ask-coach', label: 'Ask a coach', where: 'Coaching', icon: 'school-outline', words: 'question lesson video review free coaching advice', to: '/ask-coach' },
  { key: 'be-coach', label: 'Apply to be a coach', where: 'Coaching, at the end', icon: 'ribbon-outline', words: 'become teach teaching lessons pro', to: '/coach-apply?from=app' as Href, when: (c) => !c.coach },
  { key: 'studio', label: 'Coach studio', where: 'Coaching', icon: 'briefcase-outline', words: 'lessons bookings clients schedule prices practice hours', to: '/coach-studio', when: (c) => c.coach },
  /* You */
  { key: 'edit', label: 'Edit profile', where: 'Profile', icon: 'create-outline', words: 'change name photo picture avatar bio town city location rating ntrp utr level', to: '/edit-profile' },
  { key: 'username', label: 'Change username', where: 'Profile, Edit profile', icon: 'at-outline', words: 'handle user name', to: '/change-handle' },
  { key: 'saved', label: 'Saved', where: 'Profile', icon: 'bookmark-outline', words: 'bookmarks favorites kept posts', to: '/saved' },
  { key: 'photo-bank', label: 'Photo bank', where: 'Profile', icon: 'images-outline', words: 'pictures add photos share picture head to head background hide my photos gallery', to: '/photo-bank' },
  { key: 'archive', label: 'Archive', where: 'Profile, menu, Settings', icon: 'archive-outline', words: 'hidden old posts archived', to: '/archive' },
  { key: 'theme', label: 'Theme', where: 'Profile, menu', icon: 'color-palette-outline', words: 'dark mode night light colors appearance look background', to: '/theme' },
  { key: 'shop', label: 'Shop', where: 'Profile, menu', icon: 'shirt-outline', words: 'merch clothes store buy tee hoodie hat cap', to: '/shop', when: (c) => c.shop },
  /* Settings */
  { key: 'settings', label: 'Settings', where: 'Profile, menu', icon: 'settings-outline', words: 'options preferences log out logout sign out turn off notifications alerts location', to: '/settings' },
  { key: 'account', label: 'Account center', where: 'Profile, menu, Settings', icon: 'person-circle-outline', words: 'change password reset email login birthday delete my account remove close deactivate download data', to: '/account' },
  { key: 'accounts', label: 'Switch account', where: 'Profile, menu, Settings', icon: 'swap-horizontal-outline', words: 'another accounts add login', to: '/accounts' },
  { key: 'privacy', label: 'Privacy center', where: 'Profile, menu, Settings', icon: 'shield-checkmark-outline', words: 'private account hide who can see read receipts', to: '/privacy-center' },
  { key: 'map-see', label: 'Who can see you on the map', where: 'Settings, Privacy center', icon: 'location-outline', words: 'location hide sharing visible ghost private', to: '/map-visibility', open: () => { void askWhoSeesYou('manage'); }, when: (c) => c.mapChoice },
  { key: 'blocked', label: 'Blocked players', where: 'Settings, Privacy center', icon: 'ban-outline', words: 'block unblock list', to: '/blocked' },
  { key: 'muted', label: 'Muted players', where: 'Settings, Privacy center', icon: 'volume-mute-outline', words: 'mute unmute list', to: '/muted' },
  { key: 'words', label: 'Hidden words', where: 'Profile, menu, Settings', icon: 'eye-off-outline', words: 'offensive comments filter swear block', to: '/hidden-words' },
  { key: 'health', label: 'Watch, health and nutrition', where: 'Profile, menu, Settings', icon: 'watch-outline', words: 'connect apple watch whoop garmin fitbit oura polar tracker strava sleep recovery injury', to: '/health' },
  { key: 'help', label: 'Help', where: 'Profile, menu', icon: 'help-circle-outline', words: 'support contact us email problem bug report block player how tutorial faq', to: '/help' },
  { key: 'guidelines', label: 'Community Guidelines', where: 'Profile, menu, Settings', icon: 'book-outline', words: 'rules safety', to: '/guidelines' },
];

/** Words of a question that say nothing about which page is meant ("how do I change my username"). */
const FILLER = new Set(['how', 'do', 'i', 'my', 'the', 'a', 'an', 'to', 'can', 'you', 'is', 'are', 'where', 'whats', 'what', 'of', 'in', 'on', 'for', 'me', 'it', 'and',
  'when', 'want', 'with', 'someone', 'somebody', 'would', 'like', 'need', 'get', 'see', 'go', 'im', 'turn', 'off', 'does', 'this', 'at', 'up',
  // (What everything here is about: on their own they mean a court or a club, not a page.)
  'tennis', 'court', 'courts', 'club', 'courtside']);
/** Fewer letters than this find people and courts, never a page. */
const LETTERS = 3;

/** The words typed that say what is wanted, or none when there is too little to go by (or it is a @name or a #tag). */
function wanted(typed: string): string[] {
  const text = plain(typed).replace(/[-_/]/g, ' ').replace(/[?!.,']/g, '');
  if (text.length < LETTERS || text.startsWith('@') || text.startsWith('#')) return [];
  const asked = text.split(' ').filter((w) => w && !FILLER.has(w));
  return asked.join('').length < LETTERS ? [] : asked;
}

/** Whether something called `all` (its name and what else it is called) answers what was typed. */
export function answers(typed: string, all: string): boolean {
  const asked = wanted(typed);
  const hay = plain(all);
  return asked.length > 0 && asked.every((w) => startsWord(hay, w));
}

/** The pages that answer what was typed: those named so first, then those also called so. Every word typed has to be found. */
function matching(typed: string, can: Can, most: number): AppPage[] {
  const asked = wanted(typed);
  if (!asked.length) return [];
  const phrase = asked.join(' ');
  const found: { page: AppPage; rank: number; at: number }[] = [];
  PAGES.forEach((page, at) => {
    if (page.when && !page.when(can)) return;
    const label = plain(page.label);
    const all = `${label} ${page.words}`;
    if (!asked.every((w) => startsWord(all, w))) return;
    found.push({ page, at, rank: label.startsWith(phrase) ? 0 : asked.every((w) => startsWord(label, w)) ? 1 : startsWord(page.words, phrase) ? 2 : 3 });
  });
  return found.sort((a, b) => a.rank - b.rank || a.at - b.at).slice(0, most).map((f) => f.page);
}

/** The app's own pages that answer `typed`, for this person on this device. None for a guest: they are an account's. */
export function useAppPages(typed: string, most = 3): AppPage[] {
  const { currentUser, mapLive, teenMap, freeTimesReady } = useApp();
  const shop = useMerchKnown();
  if (!currentUser || !typed.trim()) return [];
  return matching(typed, { shop, contacts: canReadContacts(), cityBoards: cityBoardOn(currentUser), coach: !!currentUser.isCoach, mapChoice: canChooseVisibility(mapLive, currentUser, teenMap), freeTimes: freeTimesReady !== false }, most);
}

export const openAppPage = (page: AppPage) => (page.open ? page.open() : router.push(page.to));
