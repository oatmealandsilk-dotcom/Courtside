import { AppState, Platform } from 'react-native';
import { File as DeviceFile } from 'expo-file-system';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
/**
 * The Supabase side of the API seam.
 *
 * Reads return app types (src/data/types.ts) built from table rows; writes
 * take app types and store rows. src/store/AppContext.tsx updates its own
 * state first and calls these afterwards, so the UI never waits on the
 * network and a failed write only logs. Anything not covered here — the
 * discussions board, coaching, health — still comes from the fixtures.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import { isAuthRetryableFetchError, type Session as AuthSession, type User as AuthUser } from '@supabase/supabase-js';
import { ANDROID_OAUTH_KEY, READ_LIMIT_MS, androidOAuthClient, isSuspendedRefusal, loginComesBack, loginLeft, loginWasLeft, stopLogin, storedLoginId, supabase, takeLoginOff, takeLoginOver, throwawayAuthClient } from '@/lib/supabase';
import { shrinkCover, shrinkPhoto, shrinkPhotoSized } from '@/lib/shrinkPhoto';
import { COVER_MARK, FACE_MARK, SMALL_FACE_EDGE, smallName } from '@/lib/smallCover';
import { stillMark } from '@/lib/clipStill';
import { cropOf } from '@/lib/crop';
import { framesAt } from '@/features/compose/frames';
import { canShrinkVideo, shrinkVideo } from '@/lib/shrinkVideo';
import { tooBigReason } from '@/lib/uploads';
import { blankVideoLocation } from '@/lib/videoLocation';
import { noteStep } from '@/lib/crashReporting';
import { caloriesEaten } from '@/lib/integrations';
import * as AppleAuthentication from 'expo-apple-authentication';
import * as Crypto from 'expo-crypto';
import type { MyRepeat } from '@/features/hits/repeat';
import type { PracticePlanRow, TeamPractice, TeamPracticePlan, Lesson, LessonPage, LessonPeople, LessonSetup, OpenLesson, AutoLogAudience, FreeTimes, MediaCrop, LitCourt, Answer, FriendStreak, ChatEvent, ChatPhoto, Coach, CoachResult, CoachReview, CoachService, CoachSpecialty, DailyHealth, DetectedActivity, IntegrationProvider, CoachQuestion, CoachReply, CoachingRequest, Comment, Conversation, HiddenWords, HiddenWordsKind, ID, Message, Notification, PaymentMethod, PlayerProfile, PlayerStats, Post, PracticeSession, HitRequest, HitPlay, CourtNote, LastSeen, MapPlace, MapVisibility, TaggedCourt, Question, Removed, RemovedItem, ReviewRequest, ReviewStatus, Story, SurfacePreference, TakedownKind, TakedownReason, Tip, TournamentEntry, User, PublicStreak, CoachApplication, RatingCheckEntry, SkillSystem, CourtAccess, CourtAccessSource, CourtDayPart, CourtFacts, CourtFollowCount, CourtNow, CourtNowSaved, CourtKings, CityBoard, CityPage, CourtRegulars, CourtReview, CourtSurfaceAnswer, CourtRightNow, CourtRing, CourtToday, FlybyPerson, FollowedCourt, SessionTag, SessionTagRefusal, SessionTagRole, FeedGroup, FeedGroupCard, FeedGroupInvite, GroupHours, PracticeGroup, GroupInviteAnswer, DiscoverGroup, GroupLook, Invitee, AffiliateStats, LinkDownloads, ContactMatch, HeadToHead, PartnerStreak, MatchSet, SessionWith, FoundVia, BankPhoto, PhotoFocus } from './types';
import { canScore, splitTiebreaks, validSets, withTiebreaks } from '@/features/activity/score';
import { keptAvgHr, keptKcal } from '@/features/activity/manualStats';
import { TERMS_VERSION } from '@/lib/legal';
import type { ShopAdmin, ShopPayments, ShopCode, ShopDeal, ShopSales, ShopSettings } from './types';
import { CAROUSEL_MAX } from '@/features/compose/carousel';
import { hasEmail, shownName, standInName, withoutEmail } from '@/lib/shownName';
export { standInName };
import { readinessOf, sessionTagNamesLive, sessionToSend, setSessionTagNamesLive, trustedSession } from './sessionTagGate';
import { isMapCourtId } from '@/features/places/courtName';
import { flexibleName, nearWord } from '@/features/hits/flexible';
import type { HitChanges } from '@/features/hits/editHit';
import type { Openness } from '@/features/players/age';
import type { RewardPick, RewardPickInput, ReferralCandidate, ReferralClaimResult, ReferralAnswerResult, AdminReferralRow } from './types';
import type { HitNoteSaved } from '@/features/players/hitNote';
import { asFreeTimes } from '@/features/hits/freeTimes';
import { asHitMiles } from '@/features/players/openToHit';
import { lookFrom } from '@/features/groups/look';
import { asKind, asReason } from '@/features/moderation/reasons';
import { BLOCKED_WORDS_NOTE } from '@/features/hiddenWords/hiddenWords';
import { STREAK_FLAME_FROM } from '@/features/practice/streakFlame';
import { savedCampaign } from '@/features/guest/campaignLabel';
import { shareTargetParams } from '@/features/invite/referral';
import { cutWords } from '@/lib/cutWords';

/** What a new player did first, after setup. */
/** What the live handle check says about a handle. */
/** 'words': it has words CourtSide refuses in it (migration 117). */
export type HandleStatus = 'ok' | 'yours' | 'invalid' | 'taken' | 'held' | 'words';

/**
 * What a new player did first, after setup. 'invite' (shared their link),
 * 'follow' (followed a player near them) and 'find' (went to find a friend
 * by @handle) came with the first-move page's Oct 5 change; the database
 * takes them from migration 124. Before it, saving one of those is refused
 * and nothing is kept (the save is quiet either way).
 */
export type FirstMove = 'post' | 'instant' | 'answer' | 'ask' | 'later' | 'invite' | 'follow' | 'find'
  /** What brings them here (features/dayOne, migration 292). */
  | 'hits' | 'people' | 'talk' | 'memories' | 'look';
/** What a profile save can change. */
export type ProfilePatch = { name?: string; bio?: string; location?: string; cityAt?: { lat: number; lng: number } | null; avatarUrl?: string; profile?: PlayerProfile; isPrivate?: boolean; readReceipts?: boolean; openToHitUntil?: string | null; firstMove?: FirstMove };
/**
 * An affiliate's downloads from their link as the server sends them (migration 242's "link"
 * block), every number made safe; undefined when there is none (before 242, or not an affiliate).
 */
export function readLinkDownloads(raw: unknown): LinkDownloads | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.round(v) : 0);
  const downloads = n(r.downloads);
  const uncredited = n(r.uncredited);
  return {
    downloads, usedCode: Math.min(n(r.usedCode), downloads), uncredited,
    counted: Math.min(n(r.counted), uncredited), realPlayers: n(r.realPlayers), cap: n(r.cap), capPerPlayer: n(r.capPerPlayer) || 3,
    paid: n(r.paid), paidCents: n(r.paidCents), owed: n(r.owed), owedCents: n(r.owedCents), rateCents: n(r.rateCents) || 50,
    lastPaidAt: typeof r.lastPaidAt === 'string' ? r.lastPaidAt : undefined,
  };
}
/** One person who has invited anyone, as the admin Invites page shows them (migration 71). */
export interface InviteSummaryRow {
  id: ID; name: string; handle: string; avatarUrl?: string; suspended?: boolean;
  /**
   * On the server's affiliates list (migration 156, the same check as
   * my_affiliate_stats): only they are paid, so for anyone else owed is 0
   * and "Mark paid" is refused. Missing until migration 156 runs.
   */
  isAffiliate?: boolean;
  /** Worth a look (migration 80): their people share phones, >10 joined in an hour, or >20 counted in a day. Only a flag. */
  suspicious?: boolean;
  /** Signed up through their link (not deleted, not suspended, never themselves). */
  invited: number;
  /** Of those, finished setting up. */
  setUp: number;
  /** A real player (migration 80's test): what is paid for. */
  qualified: number;
  /** The players' payouts (at their rate each): what was paid and is owed for players only. */
  paid: number; paidCents: number; owed: number; owedCents: number; lastPaidAt?: string;
  /** What one of their players is worth, in cents: 100 unless they have their own rate (migration 249). Missing before it runs. */
  rateCents?: number;
  /** An affiliate's downloads from their link, 50¢ each under the cap (migration 242). Absent for anyone else, and before it runs. */
  link?: LinkDownloads;
}
/**
 * Who invited me: their id and @handle once set; canSet while a code may
 * still be typed (inside a day of joining). With nobody set yet, `suggested`
 * is the @handle the waitlist matched from a link they used (migration 116):
 * filled in at "Invited by?", and only counted once they press Continue.
 */
export interface MyInviter { id?: ID; handle?: string; name?: string; canSet: boolean; suggested?: string }
export type InviteCodeResult =
  /** `asked`: a private account, so the follow is a request they answer. */
  | { ok: true; id: ID; handle: string; followed: boolean; asked?: boolean; error?: undefined }
  | { ok?: undefined; error: 'not-found' | 'self' | 'already' | 'too-late' | 'offline'; handle?: string };
/**
 * "Who invited you?" (migration 261): who a typed code or link would credit, before it is saved. 'closed': this
 * account can no longer pick (an inviter already set, or joined over a day ago). null: the server has no preview yet.
 */
/** One player the typed letters could mean, to tap ("Who invited you?", migration 262). `code`: their short code, when that is what matched. */
export interface InviteMatch { id: ID; handle: string; name?: string; avatarUrl?: string; code?: string; /** The group a group's code (migration 311) is for. */ group?: string }
export type InvitePreview =
  | { ok: true; id: ID; handle: string; name?: string; avatarUrl?: string }
  | { ok?: undefined; error: 'not-found' | 'self' | 'closed' | 'offline' };
/**
 * Admin: one website link label (?ref=fb, ?ref=fbdm, a player's handle…) and
 * what it brought (migration 161). Visitors are browsers, not people: each
 * counted once however often they come back.
 */
export interface LinkStatRow {
  label: string;
  /** In the window asked for (7 or 30 days). */
  visitors: number; appTaps: number; webTaps: number; emails: number;
  /** New accounts made on the website after coming through the link (migration 165; 0 before it). */
  signups: number;
  /** Since counting began. */
  visitorsAll: number; appTapsAll: number; webTapsAll: number; emailsAll: number;
  signupsAll: number;
}
/** Admin: how many of the accounts made in a window picked each "How did you find CourtSide?" answer (migration 166). */
export interface FoundViaRow { choice: FoundVia | 'not_answered'; people: number }
/** Someone one person brought: only their name, @handle and dates. */
export interface InviteeRow { id: ID; name: string; handle: string; avatarUrl?: string; joinedAt: string; setUp: boolean; qualifiedAt?: string }
/** One sign-up week's comeback numbers (fetchComebackWeeks). `week` is its Sunday, YYYY-MM-DD. */
export interface ComebackWeek { week: string; joined: number; day1Of: number; day1Back: number; day7Of: number; day7Back: number }
/**
 * Admin: one player who joined lately (admin_new_players, migration 168).
 * `adult` is true only when their birthday on file says 18 or over: then
 * an admin may say hi in a message; anyone else (a teen, or no birthday)
 * gets only a follow, per the teen rules. Their age itself never comes.
 */
export interface NewPlayer { id: ID; joinedAt: string; adult: boolean; posted: boolean }
/** The thread an admin pinned as Question of the week (migration 169), and when. */
export interface PinnedQuestion { id: ID; pinnedAt: string }

export interface FirstDayStats { new30: number; moved30: number; cohort: number; movers: number; moversBack: number; othersBack: number; picked: Record<FirstMove, number>;
  /** What they did, last 30 days (migration 292); not there before it. */
  did?: Record<'hit' | 'follow' | 'vote' | 'message' | 'log' | 'post', number> }

const need = () => {
  if (!supabase) throw new Error('Supabase is not configured');
  return supabase;
};

/* ------------------------------------------------------------- mappings */

// No style, hand, backhand or court (Dec 15, owner: "Start with nothing picked"): a profile that never had them
// picked shows none, rather than an all-court, right-handed, two-handed, hard-court player nobody said they were.
// No fitness either (Dec 15, the same evening): never a Recreational nobody picked. One saved before stays.
// And no rating: 0 is "none given" everywhere (ratingHidden), never a level nobody said.
export const emptyProfile: PlayerProfile = {
  skillSystem: 'NTRP',
  rating: 0,
  goals: [],
  constraints: [],
  tournaments: [],
};

const emptyStats: PlayerStats = {
  sessionsLogged: 0,
  matchesPlayed: 0,
  matchesWon: 0,
  hoursOnCourt: 0,
  currentStreakDays: 0,
  longestStreakDays: 0,
};

interface ProfileRow {
  id: string; handle: string; name: string; bio: string; location: string;
  /** Migration 49. */
  city_lat?: number | null; city_lng?: number | null;
  avatar_url: string | null; is_coach: boolean; profile: Partial<PlayerProfile> | null; created_at: string;
  is_private?: boolean | null;
  /** Migration 31. */
  open_to_hit_until?: string | null;
  /** Never a profile column: your own, laid on from your settings row (migration 120). */
  open_to_hit_miles?: number | null;
  /** Migration 34. */
  handle_changed_at?: string | null;
  /** Kept by the database (migration 22); missing on a database without it. */
  followers_count?: number | null;
  /** Moderation (migration 23). */
  is_admin?: boolean | null;
  suspended_at?: string | null;
  following_count?: number | null;
  /**
   * Only before migration 64, when every profile carried it. Since then
   * nobody's age is on a profile; your own comes from your settings row.
   */
  age_group?: string | null;
  read_receipts?: boolean | null;
}
/**
 * Taken down by an admin (migration 108): when, and which of the eight
 * reasons. Only the author and admins ever get such a row back.
 */
interface RemovedColumns { removed_at?: string | null; removed_reason?: string | null }
/**
 * The comments, Instant comments, thread replies and coach replies your
 * Hidden words hid on what you posted (migration 117), by id. Only the owner
 * can read these (comment_word_holds); nothing on the comment itself says it
 * is hidden, so whoever wrote one sees it, and counts it, exactly as normal.
 * Read in full with each full load (refreshHeld); ones written since are
 * asked about as they arrive (learnHeld). Empty on a database without them.
 */
const held = { ids: new Set<string>(), at: 0, me: '' };
/** Hidden for you as its owner: this one, or the one it is a reply under. */
const heldHere = (id: string, parent?: string | null) => held.ids.has(id) || (!!parent && held.ids.has(parent));
/** Marked only when it is hidden for you, so everything else comes out exactly as before. */
const withHidden = <T extends object>(item: T, id: string): T => (held.ids.has(id) ? { ...item, hiddenByWords: true } : item);
/**
 * Reads which of your things' comments your Hidden words hid (on each full
 * load); a database without migration 117 simply has none.
 */
async function refreshHeld(me: ID): Promise<void> {
  if (!supabase || !me) return;
  const { data, error } = await supabase.from('comment_word_holds').select('item_id').order('held_at', { ascending: false }).limit(2000)
    .then((r) => r, () => ({ data: null, error: true }));
  // Not read: later loads ask about every comment on your things instead (see sinceHeldRead).
  if (error) { if (held.me !== me) held.ids = new Set(); held.me = me; held.at = 0; return; }
  held.ids = new Set(((data ?? []) as { item_id: string }[]).map((r) => r.item_id));
  held.me = me;
  held.at = Date.now();
}
/** Whether these comments, newer than the last full read, are hidden: asked about them alone. */
async function learnHeld(ids: ID[]): Promise<void> {
  const wanted = ids.filter((id) => UUID_RE.test(id) && !held.ids.has(id));
  for (let i = 0; i < wanted.length && supabase; i += 150) {
    const { data, error } = await supabase.from('comment_word_holds').select('item_id').in('item_id', wanted.slice(i, i + 150))
      .then((r) => r, () => ({ data: null, error: true }));
    if (error) return;
    for (const r of (data ?? []) as { item_id: string }[]) held.ids.add(r.item_id);
  }
}
/**
 * Of these rows (someone else's comments on what you posted), the ones
 * written since the last full read (with two minutes to spare for a phone
 * clock that runs ahead): those are asked about before they are shown.
 */
const sinceHeldRead = (rows: { id: string; created_at: string }[]) => rows.filter((r) => Date.parse(r.created_at) > held.at - 120_000).map((r) => r.id);
/** Your own id, for a load that does not pass it (the last one a full load was made for). */
const heldOwner = () => held.me;
/** hidden_words()'s answer as the app keeps it; null when it is not that shape. */
function asHiddenWords(data: unknown): HiddenWords | null {
  const d = data as Partial<HiddenWords> | null;
  if (!d || typeof d !== 'object' || typeof d.hideOffensiveComments !== 'boolean') return null;
  return {
    hideOffensiveComments: d.hideOffensiveComments,
    // Left out: off for an adult, on (and locked) otherwise, as the server starts them (migration 148).
    hideOffensiveRequests: d.locked === true || d.hideOffensiveRequests === true,
    customWords: Array.isArray(d.customWords) ? d.customWords.filter((w): w is string => typeof w === 'string') : [],
    customInComments: d.customInComments !== false,
    customInRequests: d.customInRequests !== false,
    locked: d.locked === true,
  };
}
const removedOf = (row: RemovedColumns): Removed | undefined =>
  row.removed_at ? { reason: asReason(row.removed_reason), at: row.removed_at } : undefined;
/** Marked only when it was taken down, so an untouched one comes out exactly as before. */
const withRemoved = <T extends object>(item: T, row: RemovedColumns): T => {
  const removed = removedOf(row);
  return removed ? { ...item, removed } : item;
};

type PostRow = {
  /** The group it is shared to, if any (migration 67). */
  group_id?: string | null;
  id: string; author_id: string; kind: Post['kind']; body: string; media_label: string | null;
  image_url: string | null; video_url: string | null; thumbnail_url: string | null;
  /** A carousel's photos in order, the cover first (migration 159). */
  image_urls?: string[] | null;
  /** A carousel's videos, one per slide, '' for a photo (migration 256). */
  slide_videos?: string[] | null;
  /** A clip's first kept frame, when its cover is another moment (migration 215). */
  first_frame_url?: string | null;
  match: Post['match'] | null; session: Post['session'] | null; tags: string[]; tagged_user_ids: string[];
  archived: boolean; views: number; shares: number; created_at: string;
  orientation?: string | null;
  trim_start?: number | string | null; trim_end?: number | string | null; muted?: boolean | null; pinned?: boolean | null;
  crop?: MediaCrop | null;
  /** Numeric columns arrive as strings, as trim_start does. */
  speed?: number | string | null; volume?: number | string | null;
  location?: string | null; edited_at?: string | null; feature_ok?: boolean | null; referred_by?: string | null; is_first?: boolean | null;
  court_id?: string | null; court_name?: string | null; court_lat?: number | null; court_lng?: number | null;
  /** Made by the server for a session that logged itself (migration 193). Absent before it. */
  auto_logged?: boolean | null;
  /** One of those held back until its player chooses who sees them (migration 193). */
  auto_held?: boolean | null;
  post_likes?: { user_id: string }[]; post_saves?: { user_id: string }[]; comments?: { id: string; parent_id?: string | null }[];
  /** On a very busy post, how many likes and comments there are past the ones that came (wholeCounts). */
  likes_more?: number; comments_more?: number;
} & RemovedColumns;
type CommentRow = {
  id: string; post_id: string; author_id: string; body: string; created_at: string; image_url?: string | null;
  /** A reply's thread and the comment it answers (migration 56); absent before it. */
  parent_id?: string | null; reply_to_id?: string | null;
  comment_likes?: { user_id: string }[];
} & RemovedColumns;
type StoryRow = {
  id: string; author_id: string; image_url: string | null; video_url: string | null; thumbnail_url: string | null;
  media_label: string | null; caption: string | null; archived: boolean; created_at: string; expires_at: string;
  story_views?: { user_id: string }[];
  story_likes?: { user_id: string }[];
  story_comments?: ({ id: string; story_id: string; author_id: string; body: string; created_at: string; parent_id?: string | null; reply_to_id?: string | null; story_comment_likes?: { user_id: string }[] } & RemovedColumns)[];
} & RemovedColumns;

/**
 * Older uploads were saved with the project's raw address (cgitvbnvchmofqkhtlml.supabase.co); newer ones with the
 * address the app talks to (auth.courtsidebase.com, the same storage). Read back, the old ones are pointed at the
 * app's own address too, so a page never opens a second, cold connection just for them (Nov 27 speed pass).
 */
/** The project's raw storage address (https://<project ref>.supabase.co/storage/v1/), however it was written. */
const RAW_STORAGE = /^https:\/\/[a-z0-9]{20}\.supabase\.co\/storage\/v1\//;
const APP_STORAGE = (() => {
  const base = (process.env.EXPO_PUBLIC_SUPABASE_URL ?? '').replace(/\/$/, '');
  return /^https:\/\//.test(base) && !base.includes('.supabase.co') ? `${base}/storage/v1/` : null;
})();
function media(url: string): string;
function media(url: string | null | undefined): string | undefined;
function media(url: string | null | undefined): string | undefined {
  if (!url) return url ?? undefined;
  return APP_STORAGE && RAW_STORAGE.test(url) ? url.replace(RAW_STORAGE, APP_STORAGE) : url;
}

/**
 * Your tennis profile as it is sent. Your own check's state (ratingClaim, ratingApproved) and the server's marker
 * (ratingCheck) are never sent: the server files them itself (migration 241). Since 241 the save says it knows the
 * rule, so the server takes the rating from it, and may carry the link a high rating needs; before it (or with your
 * check not read), neither, and a link is never put on the public profile.
 */
function profileToSend(profile: Partial<PlayerProfile>, withRating = true): Partial<PlayerProfile> & { ratingCheckLive?: true } {
  // The Verified and Not verified marks are the server's too (migration 250): never sent.
  const { ratingClaim: _c, ratingApproved: _a, ratingCheck: _m, ratingUnverified: _u, ratingVerified: _v, ratingProofLink, ...rest } = profile;
  // None given is left out, as it is on a profile that never had one.
  if (rest.rating !== undefined && !(rest.rating > 0)) delete rest.rating;
  // One that does not touch the rating (`withRating` false) says nothing about it: an open check stays as it is.
  if (!ratingGateLive || !withRating) return rest;
  return { ...rest, ...(ratingProofLink ? { ratingProofLink } : {}), ratingCheckLive: true };
}

const toUser = (row: ProfileRow, followers: number, following: number): User => ({
  id: row.id,
  handle: row.handle,
  name: shownName(row.name, row.handle),
  bio: row.bio ?? '',
  location: row.location ?? '',
  cityAt: row.city_lat != null && row.city_lng != null ? { lat: row.city_lat, lng: row.city_lng } : undefined,
  joinedAt: row.created_at,
  avatarSeed: row.id,
  avatarUrl: media(row.avatar_url),
  isPrivate: row.is_private || undefined,
  openToHitUntil: row.open_to_hit_until ?? undefined,
  openToHitMiles: asHitMiles(row.open_to_hit_miles),
  handleChangedAt: row.handle_changed_at ?? undefined,
  ageGroup: row.age_group === 'teen' || row.age_group === 'adult' ? row.age_group : undefined,
  // Off only when its owner turned it off; a database without the setting yet reads as on.
  readReceiptsEnabled: row.read_receipts !== false,
  isCoach: row.is_coach,
  isAdmin: row.is_admin || undefined,
  suspended: row.suspended_at ? true : undefined,
  // The database's own counts when it keeps them; otherwise counted from the follows loaded.
  followers: typeof row.followers_count === 'number' ? row.followers_count : followers,
  following: typeof row.following_count === 'number' ? row.following_count : following,
  profile: { ...emptyProfile, ...(row.profile ?? {}) },
  achievementIds: [],
  stats: emptyStats,
});

/**
 * What a post needs to arrive whole: who liked it, who saved it, and its
 * comments. Used by the opening load and by every later page, so a post that
 * comes in later is never a thinner version of the same thing.
 */
// Comments come whole (`*`): a database with or without the reply columns (migration 56) answers the same ask.
const POST_SELECT = '*, post_likes(user_id), post_saves(user_id), comments(*, comment_likes(user_id))';
/** How many posts come at a time: on open, and each time the feed nears its end. */
export const POST_PAGE = 40;
/** A group's feed comes a page of this many at a time (group_feed, migration 74). */
const GROUP_PAGE = 20;
type FullPostRow = PostRow & { comments?: CommentRow[] };
/** The most rows the server hands back of one list, the lists inside a post included. */
const LIST_LIMIT = 1000;
/** Ids that only count: likes, comments and replies there are but the app does not hold. No row has such an id. */
const standIns = (n: number | undefined): ID[] => Array.from({ length: Math.min(Math.max(n ?? 0, 0), 99_999) }, (_, i) => `more-${i}`);
export const isStandIn = (id: ID) => id.startsWith('more-');
/**
 * A very busy post comes with its likes and comments cut at LIST_LIMIT, in no set order. Its newest are asked for on
 * their own, with how many there are and whether you are one of them, so the counts are true and your like and the
 * newest comments always show. The older comments come when its comments are opened (fetchAllComments).
 */
async function wholeCounts(rows: FullPostRow[], me: ID | null): Promise<void> {
  const db = need();
  await Promise.all(rows.flatMap((row) => [
    ...((row.post_likes?.length ?? 0) < LIST_LIMIT ? [] : [(async () => {
      const [newest, mine] = await Promise.all([
        db.from('post_likes').select('user_id', { count: 'exact' }).eq('post_id', row.id).order('created_at', { ascending: false }).limit(LIST_LIMIT),
        me ? db.from('post_likes').select('user_id').eq('post_id', row.id).eq('user_id', me).limit(1) : null,
      ]);
      if (newest.error || !newest.data) return;
      // Oldest first, as the likes of any post are kept.
      const likes = [...newest.data].reverse() as { user_id: string }[];
      if (mine?.data?.length && !likes.some((l) => l.user_id === me)) likes.unshift({ user_id: me! });
      row.post_likes = likes;
      row.likes_more = (newest.count ?? 0) - likes.length;
    })()]),
    ...((row.comments?.length ?? 0) < LIST_LIMIT ? [] : [(async () => {
      const { data, count, error } = await db.from('comments').select('*, comment_likes(user_id)', { count: 'exact' }).eq('post_id', row.id).order('created_at', { ascending: false }).limit(LIST_LIMIT);
      if (error || !data) return;
      row.comments = data as CommentRow[];
      row.comments_more = (count ?? 0) - data.length;
    })()]),
  ]));
}
/**
 * Rows to the posts and comments the app holds. A post an admin took down
 * comes back only to its author and to admins (the database decides), and
 * arrives marked `removed`: the feeds leave it out, its author's own pages
 * show it marked.
 */
function toPosts(rows: FullPostRow[]): { posts: Post[]; comments: Comment[] } {
  return { posts: rows.map(toPost), comments: rows.flatMap((row) => (row.comments ?? []).map(toComment)) };
}
/**
 * The same, after asking whether your Hidden words hid any comment on your
 * own posts here written since the last full read.
 */
async function toPostsHeld(rows: FullPostRow[]): Promise<{ posts: Post[]; comments: Comment[] }> {
  const me = heldOwner();
  await wholeCounts(rows, me);
  if (me) await learnHeld(sinceHeldRead(rows.filter((row) => row.author_id === me).flatMap((row) => ((row.comments ?? []) as CommentRow[]).filter((c) => c.author_id !== me))));
  return toPosts(rows);
}

/** session_minor_posts' answer (migration 124): which post, and the player's entry on it. Anything malformed is left out. */
function sessionEntries(data: unknown): { postId: ID; entry: SessionWith }[] {
  if (!Array.isArray(data)) return [];
  return data.flatMap((raw) => {
    const r = raw as { post_id?: unknown; entry?: { id?: unknown; handle?: unknown; name?: unknown; role?: unknown } | null };
    const e = r?.entry;
    if (typeof r?.post_id !== 'string' || !UUID_RE.test(r.post_id) || !e || typeof e.id !== 'string' || !UUID_RE.test(e.id)) return [];
    if (e.role !== 'opponent' && e.role !== 'partner') return [];
    return [{ postId: r.post_id, entry: { id: e.id, handle: typeof e.handle === 'string' ? e.handle : '', name: typeof e.name === 'string' ? shownName(e.name, typeof e.handle === 'string' ? e.handle : '') : '', role: e.role } }];
  });
}

/** A post row with one more player on its session's list (opponents first, as the server orders it), unless they are on it already. */
function withSessionPlayer(row: FullPostRow, entry: SessionWith): FullPostRow {
  const session = row.session;
  if (!session || typeof session !== 'object') return row;
  const had = Array.isArray(session.with) ? session.with : [];
  if (had.some((w) => w.id === entry.id)) return row;
  const list = [...had, entry];
  return { ...row, session: { ...session, with: [...list.filter((w) => w.role === 'opponent'), ...list.filter((w) => w.role !== 'opponent')] } };
}

/**
 * A carousel's photos, cover first. Missing before migration 159 runs, and
 * null on every single-photo post: both read as no carousel. The cover is
 * always image_url, so a list that somehow disagrees is put right rather
 * than showing one picture as the grid tile and another as the first page.
 */
const carouselOf = (row: PostRow): string[] | undefined => {
  const list = (row.image_urls ?? []).filter((u): u is string => typeof u === 'string' && !!u).map((u) => media(u));
  const cover = media(row.image_url);
  if (list.length < 2 || !cover) return undefined;
  const photos = list[0] === cover ? list : [cover, ...list.filter((u) => u !== cover)];
  return photos.slice(0, CAROUSEL_MAX);
};

/**
 * A carousel's videos (migration 256), one per slide in carouselOf's order: kept only when they line up with the photos
 * list exactly as it came (same length, the cover first) and at least one is a video; otherwise there are none.
 */
const slideVideosOf = (row: PostRow): string[] | undefined => {
  const list = row.slide_videos;
  const photos = row.image_urls ?? [];
  if (!Array.isArray(list) || list.length < 2 || list.length !== photos.length || media(photos[0]) !== media(row.image_url)) return undefined;
  const videos = list.map((v) => (typeof v === 'string' && v ? media(v) : ''));
  return videos.some(Boolean) ? videos.slice(0, CAROUSEL_MAX) : undefined;
};

/**
 * Whether this server keeps a clip's first frame (migration 215), told by the posts it sends: undefined until one has
 * come. A guest's post says nothing either way (its empty parts are left out), so only whole rows are asked.
 */
let keepsFirstFrame: boolean | undefined;

const toPost = (row: PostRow): Post => {
  if ('archived' in row) keepsFirstFrame = 'first_frame_url' in row;
  return postOf(row);
};

const postOf = (row: PostRow): Post => withRemoved<Post>({
  id: row.id,
  authorId: row.author_id,
  kind: row.kind,
  createdAt: row.created_at,
  body: row.body,
  mediaLabel: row.media_label ?? undefined,
  imageUrl: media(row.image_url),
  imageUrls: carouselOf(row),
  slideVideos: slideVideosOf(row),
  videoUrl: media(row.video_url),
  thumbnailUrl: media(row.thumbnail_url),
  firstFrameUrl: media(row.first_frame_url),
  orientation: (row.orientation as 'portrait' | 'landscape' | null) ?? undefined,
  trimStart: row.trim_start != null ? Number(row.trim_start) : undefined,
  trimEnd: row.trim_end != null ? Number(row.trim_end) : undefined,
  muted: row.muted || (row.volume != null && Number(row.volume) === 0) || undefined,
  // A shift with no zoom is still a crop; only an untouched one is dropped.
  crop: cropOf(row),
  speed: row.speed != null && Number(row.speed) !== 1 ? Number(row.speed) : undefined,
  volume: row.volume != null && Number(row.volume) > 0 && Number(row.volume) < 1 ? Number(row.volume) : undefined,
  taggedUserIds: row.tagged_user_ids?.length ? row.tagged_user_ids : undefined,
  match: row.match ?? undefined,
  session: trustedSession(row.session),
  likedBy: [...standIns(row.likes_more), ...(row.post_likes ?? []).map((l) => l.user_id)],
  // One your Hidden words hid (migration 117), or a reply under it, is not counted for you, its owner.
  commentIds: [...standIns(row.comments_more), ...(row.comments ?? []).filter((c) => !heldHere(c.id, c.parent_id)).map((c) => c.id)],
  tags: row.tags ?? [],
  views: row.views,
  shares: row.shares,
  savedBy: (row.post_saves ?? []).map((s) => s.user_id),
  archived: row.archived || undefined,
  pinned: row.pinned || undefined,
  location: row.location ?? undefined,
  court: row.court_id && row.court_name && row.court_lat != null && row.court_lng != null
    ? { id: row.court_id, name: row.court_name, lat: Number(row.court_lat), lng: Number(row.court_lng) } : undefined,
  featureOk: row.feature_ok === false ? false : undefined,
  isFirst: row.is_first || undefined,
  editedAt: row.edited_at ?? undefined,
  groupId: row.group_id ?? undefined,
  autoLogged: row.auto_logged || undefined,
  autoHeld: (row.auto_logged && row.auto_held) || undefined,
}, row);

const toComment = (row: CommentRow): Comment => withHidden(withRemoved<Comment>({
  id: row.id,
  postId: row.post_id,
  authorId: row.author_id,
  body: row.body,
  createdAt: row.created_at,
  likedBy: (row.comment_likes ?? []).map((l) => l.user_id),
  imageUrl: media(row.image_url),
  parentId: row.parent_id ?? undefined,
  replyToId: row.reply_to_id ?? undefined,
}, row), row.id);

const toStory = (row: StoryRow): Story => withRemoved<Story>({
  id: row.id,
  authorId: row.author_id,
  createdAt: row.created_at,
  expiresAt: row.expires_at,
  imageUrl: media(row.image_url),
  videoUrl: media(row.video_url),
  thumbnailUrl: media(row.thumbnail_url),
  mediaLabel: row.media_label ?? undefined,
  caption: row.caption ?? undefined,
  viewedBy: (row.story_views ?? []).map((v) => v.user_id),
  likedBy: (row.story_likes ?? []).map((l) => l.user_id),
  commentIds: (row.story_comments ?? []).filter((c) => !heldHere(c.id, c.parent_id)).map((c) => c.id),
  archived: row.archived || undefined,
}, row);

/** A comment on a hit, shaped like any other comment with the hit as its "post". */
const toStoryComment = (row: NonNullable<StoryRow['story_comments']>[number]): Comment => withHidden(withRemoved<Comment>({
  id: row.id, postId: row.story_id, authorId: row.author_id, body: row.body, createdAt: row.created_at,
  likedBy: (row.story_comment_likes ?? []).map((l) => l.user_id),
  parentId: row.parent_id ?? undefined,
  replyToId: row.reply_to_id ?? undefined,
}, row), row.id);

/** What a search asks of the server: the words in any of these columns, or as a tag. Null when too little was typed. */
function searchFor(term: string, columns: string[]): string | null {
  const words = term.trim().replace(/^#/, '');
  const like = words.replace(/[%_*,.:()"'\\]/g, '_');
  if (like.replace(/_/g, '').length < 2) return null;
  const tag = words.toLowerCase().replace(/[^\p{L}\p{N}_-]/gu, '');
  return [...columns.map((c) => `${c}.ilike.%${like}%`), ...(tag ? [`tags.cs.{${tag}}`] : [])].join(',');
}

/** How many comment watches have opened, for unique channel names. */
let commentWatches = 0;

/**
 * Saves a comment row, as a reply when it is one: its thread (`parent_id`)
 * and the comment it answers (`reply_to_id`). The database files a reply to a
 * reply under the same top comment itself. Two things are tried again: a
 * reply sent before the comment it answers has finished saving (a moment
 * later), and a database without replies yet (before migration 56), where the
 * words still go up, as a plain comment.
 */
async function insertReplying(table: 'comments' | 'story_comments', row: Record<string, unknown>, comment: Comment) {
  const db = need();
  if (!comment.parentId) return db.from(table).insert(row);
  const reply = { ...row, parent_id: comment.parentId, reply_to_id: comment.replyToId ?? comment.parentId };
  let { error } = await db.from(table).insert(reply);
  if (error && /reply_parent_missing/.test(error.message)) {
    await new Promise((r) => setTimeout(r, 1500));
    ({ error } = await db.from(table).insert(reply));
  }
  // Only a database that has no such columns yet (the API's "unknown column"
  // or Postgres's): a refused reply (its comment deleted meanwhile) is not re-sent as a comment.
  if (error && (error.code === 'PGRST204' || error.code === '42703') && /parent_id|reply_to_id/.test(error.message)) return db.from(table).insert(row);
  return { error };
}

/* ---------------------------------------------------------------- reads */

export interface RemoteData {
  users: User[];
  posts: Post[];
  comments: Comment[];
  stories: Story[];
  followingIds: ID[];
  /** Every follow between profiles, so any player's lists can be shown. */
  followEdges: { followerId: ID; followingId: ID }[];
  savedPostIds: ID[];
  /** Pending asks to follow a private account, yours and the ones waiting on you. */
  followRequests: { fromId: ID; toId: ID; createdAt: string }[];
  /** Your direct messages; empty until the messages tables exist. */
  conversations: Conversation[];
  messages: Message[];
  /** Discussions, coaching and your own settings; empty until their tables exist. */
  questions: Question[];
  answers: Answer[];
  coachQuestions: CoachQuestion[];
  coachReplies: CoachReply[];
  coachingRequests: CoachingRequest[];
  notifications: Notification[];
  userState: UserState | null;
  tips: Tip[];
  coachApplications: CoachApplication[];
  /** Real coaches: every listed one, and your own listing if you coach. */
  coaches: Coach[];
  coachReviews: CoachReview[];
  coachResults: CoachResult[];
  /** Your own practice log (see migration 39); empty on a database without it. */
  sessions: PracticeSession[];
  /** Open "Looking for a hit" posts (migration 43). */
  hitRequests: HitRequest[];
  /** Your tracker sessions (migration 58); missing in older saved copies. */
  activities?: DetectedActivity[];
  /** Whether this server can tag players on sessions (migration 62 has run); missing when it could not be told. */
  sessionTagsReady?: boolean;
  /**
   * Whether the profiles came down with everyone's age on them: true on a
   * database from before migration 64, false since (nobody's age but your
   * own reaches the app). Missing in saved copies.
   */
  agesOnProfiles?: boolean;
  /**
   * No settings row yet, and the database has "Let people find me from
   * their contacts" (migration 89). Missing otherwise: a settings row says
   * so itself.
   */
  contactsFindableReady?: boolean;
  /** The same, for the "Players joining near you" switch (migration 146). */
  alertSwitchesReady?: boolean;
  /** Messages you deleted for yourself, so a chat fetched again later leaves them out too. Missing in saved copies. */
  hiddenMessageIds?: ID[];
  /**
   * The accounts that have blocked you (blocked_me, migration 118): search
   * leaves them out. Missing on a database without it, or when it could not
   * be asked.
   */
  blockedMeIds?: ID[];
  /** Your settings row could not be read this time (not the same as having none): `userState` is null for that reason. */
  userStateFailed?: boolean;
  /**
   * Only in a saved copy, and only when something in its settings never reached the server (a block made with no signal, say):
   * what the server was last known to have, so the next open still knows to send it.
   */
  settingsBase?: string;
  /** Only in a saved copy, since Dec 30: its saved threads are all of yours, not only those the app held as it was kept (copyBase, AppContext). */
  savesWhole?: true;
  /**
   * The server, asked by this very account, says it has no profile row yet:
   * a brand-new sign-up whose row is still being made. Only then does the
   * app stand in a blank profile (and send you to setup). Missing otherwise.
   */
  noProfileRow?: true;
}

/** What the opening load reads each on its own: one of these can fail while the rest comes down. */
export type LoadedPart = 'followRequests' | 'conversations' | 'messages' | 'questions' | 'answers' | 'coachQuestions' | 'coachReplies' | 'coachingRequests'
  | 'notifications' | 'tips' | 'coachApplications' | 'coaches' | 'coachReviews' | 'coachResults' | 'sessions' | 'hitRequests';
/**
 * What an opening load brings: RemoteData, except that a part whose own read failed is missing, never an empty list that
 * looks true (one dropped request used to show a log with no sessions, or no coaches at all, until the next refresh).
 */
export type LoadedData = Omit<RemoteData, LoadedPart> & Partial<Pick<RemoteData, LoadedPart>> & {
  /** The chats came, but not your mutes and pins, or not which messages you deleted for yourself: chats already here are the better copy. */
  chatsPartial?: true;
  /** The threads came, but not their polls (or not your votes in them). */
  pollsMissed?: true;
  /** The Instants came, but not the comments under them. */
  storyCommentsMissed?: true;
  /** Only some of the players came (the first page's, or a refresh's): whoever is not among them is here still, never gone. */
  peoplePartial?: true;
  /** Whoever a refresh is about that was here already: read again after it, never waited for. */
  peopleShown?: ID[];
  /** Who is private, suspended or up for a hit now, of everybody (a refresh); anyone not in it is none of these. */
  standing?: Map<ID, { isPrivate: boolean; suspended: boolean; openToHitUntil?: string }>;
};
/** The rows of one read: none on a database without that table yet, undefined when it could not be read. */
function partOf<T>(read: { data: unknown; error: unknown }): T[] | undefined {
  if (!read.error) return (read.data ?? []) as T[];
  const error = read.error as { code?: string; message: string };
  return missingTable(error) || missingColumn(error) || error.code === 'PGRST200' ? [] : undefined;
}

interface SessionRow { id: string; user_id: string; day: string; minutes: number; kind: PracticeSession['kind']; won: boolean | null; opponent: string | null; note: string | null; created_at: string; activity_id?: string | null; from_session_id?: string | null; sets?: unknown; set_tiebreaks?: unknown; workout?: string | null; court_id?: string | null; kcal?: number | null; avg_hr?: number | null; auto_logged?: boolean | null; tracker_minutes?: number | null; hit_id?: string | null; hit_auto?: boolean | null }
const toSession = (r: SessionRow): PracticeSession => {
  // A tennis session's score (migration 91 for a match, 136 for a practice or drills; absent before they run), kept only when it is a good one,
  // with its tiebreak points put back on (migration 158; absent before it runs).
  const sets = canScore(r.kind) ? withTiebreaks(validSets(r.sets), r.set_tiebreaks) : undefined;
  return {
    id: r.id, userId: r.user_id, day: r.day, minutes: r.minutes, kind: r.kind, won: r.won ?? undefined, opponent: r.opponent ? withoutEmail(r.opponent) : undefined,
    // A note on a copy of someone else's session was made by the server from their name; your own is left as you wrote it.
    note: r.note && r.from_session_id ? withoutEmail(r.note) : r.note ?? undefined,
    activityId: r.activity_id ?? undefined, fromSessionId: r.from_session_id ?? undefined, ...(sets ? { sets } : {}),
    // Logged for you by the server (migration 185; absent before it runs).
    ...(r.auto_logged ? { autoLogged: true } : {}),
    // Whether its length was set, and the recording's own (migration 220). Absent before it runs, and that is how the app knows not to offer it.
    ...(r.auto_logged && r.tracker_minutes !== undefined ? { trackerMinutes: r.tracker_minutes } : {}),
    // What a fitness session logged from a workout was (migration 107; absent before it runs).
    ...(r.kind === 'fitness' && r.workout ? { workout: r.workout } : {}),
    // Where it was played (migration 130; absent before it runs).
    ...(isMapCourtId(r.court_id ?? undefined) ? { courtId: r.court_id! } : {}),
    // Calories and average heart rate typed in by hand (migration 154; absent before it runs), never on a tracker's.
    ...(!r.activity_id && keptKcal(r.kcal) ? { kcal: keptKcal(r.kcal) } : {}),
    ...(!r.activity_id && keptAvgHr(r.avg_hr) ? { avgHr: keptAvgHr(r.avg_hr) } : {}),
    // The hit it was (migration 309; absent before it runs).
    ...(r.hit_id ? { hitId: r.hit_id } : {}), ...(r.hit_auto ? { hitAuto: true } : {}),
    createdAt: r.created_at,
  };
};

/** A row of my_hit_plays() (migration 309). */
interface HitPlayRow { hit: string; said?: HitPlay['said']; by?: string; session?: string; finished?: boolean; clock?: { at: string; minutes?: number; ended?: string; by?: string } }
const toHitPlay = (r: HitPlayRow): HitPlay => ({
  hitId: r.hit, finished: !!r.finished, ...(r.said ? { said: r.said } : {}), ...(r.by ? { by: r.by } : {}), ...(r.session ? { sessionId: r.session } : {}),
  ...(r.clock ? { clock: { startedAt: r.clock.at, ...(r.clock.minutes ? { minutes: r.clock.minutes } : {}), ...(r.clock.ended ? { endedAt: r.clock.ended } : {}), ...(r.clock.by ? { by: r.clock.by } : {}) } } : {}),
});
/** Why a hit's clock or its log was refused, as the server says it (migration 309); 'other' for no signal and the rest. */
export type HitPlayRefusal = 'called_off' | 'nobody_joined' | 'not_yet' | 'too_late' | 'not_in_hit' | 'finished' | 'suspended' | 'off' | 'other';
const HIT_PLAY_REFUSALS: readonly string[] = ['called_off', 'nobody_joined', 'not_yet', 'too_late', 'not_in_hit', 'finished', 'suspended'];
async function hitPlayCall(name: string, args: Record<string, unknown>): Promise<HitPlay | HitPlayRefusal> {
  const { data, error } = await need().rpc(name, args);
  if (!error && data) return toHitPlay(data as HitPlayRow);
  if (error && missingFunction(error)) return 'off';
  const word = HIT_PLAY_REFUSALS.find((w) => error?.message === w);
  if (!word && error) fail(name)(error);
  return (word as HitPlayRefusal | undefined) ?? 'other';
}

/** A row of my_session_tags() (migration 62): a tag and what the tagged person may see of the session. */
interface SessionTagRow {
  id: string; session_id: string; tagger_id: string; tagged_id: string; role: SessionTagRole; status: SessionTag['status']; dropped?: boolean | null;
  mirrored_session_id: string | null; created_at: string; responded_at: string | null;
  kind: PracticeSession['kind']; day: string; minutes: number; won: boolean | null;
  /** The score from your side (migration 91; absent before it runs). */
  sets?: unknown;
  /** Its tiebreak points, the same from either side (migration 158; absent before it runs). */
  set_tiebreaks?: unknown;
}
const toSessionTag = (r: SessionTagRow): SessionTag => ({
  id: r.id, sessionId: r.session_id, taggerId: r.tagger_id, taggedId: r.tagged_id, role: r.role, status: r.status,
  ...(r.dropped ? { dropped: true } : {}),
  mirroredSessionId: r.mirrored_session_id ?? undefined, createdAt: r.created_at, respondedAt: r.responded_at ?? undefined,
  // A date column arrives as "2026-09-29"; anything longer is cut to the day.
  kind: r.kind, day: String(r.day).slice(0, 10), minutes: r.minutes, won: r.won ?? undefined,
  ...(r.kind === 'match' && validSets(r.sets) ? { sets: withTiebreaks(validSets(r.sets), r.set_tiebreaks) } : {}),
});
/** The exact word a session-tag function raised ('teen_closed', 'too_many'…), or the message as it came. */
const tagRefusal = (error: { message?: string }) => (error.message ?? '').trim();

interface ActivityRow {
  id: string; user_id: string; source: DetectedActivity['source']; sport: string | null; started_at: string; ended_at: string; tz_offset_min: number | null; minutes: number;
  avg_hr: number | null; max_hr: number | null; kcal: number | null; strain: number | string | null; device: string | null; status: DetectedActivity['status'];
  duplicate_of: string | null; session_id: string | null; created_at: string;
  /** Minutes in heart-rate zones 1–5 (migration 65; absent before it runs). */
  hr_zones?: number[] | null;
  /** A workout's distance in metres (migration 107; absent before it runs). */
  distance_m?: number | null;
  external_id?: string | null;
  /** The tracker only said "Sport" (migration 185; absent before it runs). */
  unsure?: boolean | null;
}
const toActivity = (r: ActivityRow): DetectedActivity => ({
  id: r.id, userId: r.user_id, source: r.source, sport: r.sport || 'tennis', startedAt: r.started_at, endedAt: r.ended_at, tzOffsetMin: r.tz_offset_min ?? undefined, minutes: r.minutes,
  avgHr: r.avg_hr ?? undefined, maxHr: r.max_hr ?? undefined, kcal: r.kcal ?? undefined,
  // numeric(3,1) arrives as a string.
  strain: r.strain == null ? undefined : Number(r.strain),
  device: r.device ?? undefined, status: r.status, duplicateOf: r.duplicate_of ?? undefined, sessionId: r.session_id ?? undefined, createdAt: r.created_at,
  zones: r.hr_zones ?? undefined,
  ...(r.distance_m ? { distanceM: r.distance_m } : {}),
  ...(r.external_id ? { externalId: r.external_id } : {}),
  ...(r.unsure ? { unsure: true } : {}),
});
/**
 * Your tracker sessions that ended in the last `days` (two weeks unless
 * asked), newest first. Only your own rows come back (migration 58). Room
 * for a busy fortnight of workouts as well as tennis (migration 107).
 */
const activitiesQuery = (me: ID, days = 14, limit = 150) => need().from('detected_activities').select('*').eq('user_id', me)
  .gte('ended_at', roundly(Date.now() - days * 86_400_000)).order('started_at', { ascending: false }).limit(limit);

interface HitRow { id: string; author_id: string; starts_at: string; place: { id?: string; name?: string; lat?: number; lng?: number; flexible?: unknown; near?: unknown; area?: unknown } | null; level_min: number | null; level_max: number | null; format: HitRequest['format']; spots: number; title?: string | null; note: string | null; conversation_id: string | null; cancelled: boolean; created_at: string; hit_joins?: { user_id: string }[]; audience?: string | null; opens_at?: string | null; include_groups?: boolean | null; joined_count?: number | null ; saved_until?: string | null; saved_for?: number | null; group_only?: boolean | null; repeat_days?: number | null }
/** A flexible hit's place as saved (migration 187 rebuilds it on the server): its town and its rough area, nothing else. */
const flexibleFrom = (p: Record<string, unknown>): HitRequest['place'] => {
  const near = nearWord(p.near);
  const a = p.area as { lat?: unknown; lng?: unknown } | null | undefined;
  const area = a && typeof a.lat === 'number' && typeof a.lng === 'number' && Number.isFinite(a.lat) && Number.isFinite(a.lng) ? { lat: a.lat, lng: a.lng } : undefined;
  return { flexible: true, name: flexibleName(near), ...(near ? { near } : {}), ...(area ? { area } : {}) };
};
/**
 * A hit's place as saved. The court's map id when it was picked from the courts list (kept only if it is one), so the hit
 * lands on that court's page. "Flexible" (no court yet, migration 187): never an id or a spot, only its town and rough area
 * (features/hits/flexible).
 */
const toHitPlace = (p: HitRow['place']): HitRequest['place'] => (p?.flexible === true ? flexibleFrom(p)
  : { id: isMapCourtId(p?.id) ? p.id : undefined, name: cutWords(String(p?.name ?? 'A court'), 120), lat: typeof p?.lat === 'number' ? p.lat : undefined, lng: typeof p?.lng === 'number' ? p.lng : undefined });
const toHit = (r: HitRow): HitRequest => {
  const joinedIds = (r.hit_joins ?? []).map((j) => j.user_id);
  // How many are in that this account is not shown (migration 95's count, kept by the server); none before it.
  const hiddenJoins = typeof r.joined_count === 'number' ? Math.max(0, r.joined_count - joinedIds.length) : 0;
  return {
    id: r.id, authorId: r.author_id, startsAt: r.starts_at,
    place: toHitPlace(r.place),
    levelMin: r.level_min ?? undefined, levelMax: r.level_max ?? undefined, format: r.format, spots: r.spots, title: r.title ?? undefined, note: r.note ?? undefined,
    conversationId: r.conversation_id ?? undefined, cancelled: r.cancelled, createdAt: r.created_at, joinedIds,
    ...(hiddenJoins ? { hiddenJoins } : {}),
    // It comes round again (migration 277; none without it).
    ...(r.repeat_days === 1 || r.repeat_days === 7 || r.repeat_days === 14 ? { repeats: r.repeat_days } : {}),
    // Who sees it first (migration 76). A database without it sends none of these: every hit is for everyone.
    ...(r.audience === 'invite_first' || r.audience === 'invite_only'
      ? { audience: r.audience, opensAt: r.opens_at ?? undefined, includeGroups: !!r.include_groups, invitedIds: [] as ID[] }
      // A spot kept for the players invited (migration 267): out for everyone otherwise.
      : r.saved_until && Date.parse(r.saved_until) > Date.now()
        ? { audience: 'save_spot' as const, savedUntil: r.saved_until, savedFor: r.saved_for ?? 0, invitedIds: [] as ID[] }
        : r.saved_until ? { savedBefore: true } : {}),
    // Only one group can join it (migration 280). Which one is asked for on its own (withGroups).
    ...(r.group_only ? { forGroup: {} } : {}),
  };
};
/**
 * Which group each group's hit is for, and whether you are in it (my_hit_groups, migration 280): one ask, and only when
 * there is such a hit. It could not be read: the hits stay as they are, for a group not named.
 */
async function withGroups(hits: HitRequest[]): Promise<HitRequest[]> {
  const ids = hits.filter((h) => h.forGroup).map((h) => h.id);
  if (!ids.length) return hits;
  try {
    const { data, error } = await need().rpc('my_hit_groups', { hits: ids });
    if (error || !Array.isArray(data)) return hits;
    const by = new Map((data as ({ hit: ID; id?: ID; name?: string; member?: boolean; requested?: boolean } & LookRow)[]).map((g) => [g.hit, g]));
    return hits.map((h) => {
      const g = h.forGroup && by.get(h.id);
      return g ? { ...h, forGroup: { id: g.id, name: g.name, look: g.id ? lookFrom(g) : undefined, member: !!g.member, requested: g.requested || undefined } } : h;
    });
  } catch { return hits; }
}
/** Who was invited to which hit: the poster reads every invite to their own hit, an invited player only their own (migration 76). Nothing without it. */
const hitInvitesQuery = () => need().from('hit_invites').select('hit_id, user_id').order('created_at', { ascending: true }).limit(1000);
const withInvites = (hits: HitRequest[], rows: { hit_id: string; user_id: string }[] | null | undefined): HitRequest[] => {
  if (!rows?.length) return hits;
  const by = new Map<string, ID[]>();
  for (const r of rows) by.set(r.hit_id, [...(by.get(r.hit_id) ?? []), r.user_id]);
  return hits.map((h) => (by.has(h.id) ? { ...h, invitedIds: by.get(h.id) } : h));
};

interface TipRow { id: string; user_id: string; body: string; created_at: string; votes: number | null; voted_by: Record<string, 1 | -1> | null }
const toTip = (r: TipRow): Tip => ({ id: r.id, authorId: r.user_id, body: r.body, createdAt: r.created_at, votes: r.votes ?? 0, votedBy: r.voted_by ?? {} });

export interface UserState {
  mutedIds: ID[]; blockedIds: ID[]; savedQuestionIds: ID[]; paymentMethods: PaymentMethod[]; defaultPaymentId: ID | null;
  showActivity: boolean; pushLikes: boolean; pushCoach: boolean;
  /** The "Message alerts" switch (migration 54). Undefined on a database without it, which means on. */
  pushMessages?: boolean;
  /** The "Tennis sessions" alert switch (migration 58). Undefined on a database without it, which means on. */
  pushActivity?: boolean;
  /** The four map alert switches (migration 60). Undefined on a database without them, which means on. */
  pushMapFriends?: boolean; pushMapHits?: boolean; pushMapPlayers?: boolean; pushCourts?: boolean;
  /** "Let people find me from their contacts" (migration 89). Undefined on a database without it, which means on. */
  contactsFindable?: boolean;
  /** The weekly recap's phone alert (migration 130). Undefined on a database without it, which means on. */
  pushRecap?: boolean;
  /** "Players joining near you" and "Streak reminders" (migration 146). Undefined on a database without them: the phone's own choice stands. */
  pushJoined?: boolean; pushStreak?: boolean;
  /** "Hit invite reminders" (migration 171). Undefined on a database without it: the switch is not shown. */
  pushHitNudges?: boolean;
  /** "Partner streak reminders" (migration 180). Undefined on a database without it: the switch is not shown. */
  pushPartnerStreak?: boolean;
  /** "Catch-up alerts" (migration 201). Undefined on a database without it: the switch is not shown. */
  pushCatchUp?: boolean;
  /** "Photo reminders" (migration 246). Undefined on a database without it: the switch is not shown. */
  pushAddPhoto?: boolean;
  /** "Tracker reminders" (migration 248). Undefined on a database without it: the switch is not shown. */
  pushTrackerHelp?: boolean;
  /** "Log tennis automatically" (migration 185). Undefined on a database without it: the switch is not shown. */
  autoLog?: boolean;
  /** "Questions you could answer" (migration 170). Undefined on a database without it: the switch is not shown. */
  pushQuestions?: boolean;
  /** "Show me on city boards" (migration 196). Undefined on a database without it: the switch is not shown. */
  cityBoards?: boolean;
  /** What the coach works around (injuries, schedule, gear): kept in this private row, never on the public profile. Undefined on a database without migration 19. */
  constraints?: PlayerProfile['constraints'];
  /**
   * Who can see you on the map (migration 63). Undefined on a database
   * without it; null once it has it but you never chose (the app asks
   * "Who can see you on the map?").
   */
  mapVisibility?: MapVisibility | null;
  /**
   * Who sees your sessions that log themselves (migration 193). Undefined on
   * a database without it; null once it has it but you never chose (Friends,
   * and Apple Health's only you until you choose).
   */
  autoLogSharing?: AutoLogAudience | null;
  /**
   * The map's teen rule (migration 78): undefined on a database without it.
   * 'on': you may share with friends who follow you back (if you are not a
   * known adult). Since migration 119 that includes under 16s, the same
   * rule as 16 and 17 year olds.
   */
  teenMap?: 'on';
  /** Your own "up for a hit today" when it is kept privately (not a known adult; migration 78). */
  ownOpenUntil?: string | null;
  /**
   * Your age in whole years, from your own birthday (readable only by you,
   * migration 13): used on this phone only, for the heart-rate zones of your
   * Apple Health workouts (features/activity/appleZones.ts). Never shown,
   * never saved on the phone. Undefined when no birthday is on file.
   */
  ageYears?: number;
}

/** Whole years old today, for a date like "2009-04-17"; undefined for anything else. */
function ageFromBirthDate(v: unknown, today = new Date()): number | undefined {
  const m = typeof v === 'string' ? /^([0-9]{4})-([0-9]{2})-([0-9]{2})/.exec(v) : null;
  if (!m) return undefined;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  let years = today.getFullYear() - y;
  if (today.getMonth() + 1 < mo || (today.getMonth() + 1 === mo && today.getDate() < d)) years -= 1;
  return years >= 0 && years <= 120 ? years : undefined;
}

/* Courts, migration 60: players' facts, follows, right now, rings. */
const DAY_PARTS: CourtDayPart[] = ['weekday-morning', 'weekday-afternoon', 'weekday-evening', 'weekend-morning', 'weekend-afternoon', 'weekend-evening'];
const NOW_WORDS: CourtNow[] = ['free', 'wait', 'full', 'wet', 'locked'];
const ACCESS_WORDS: CourtAccess[] = ['public', 'members', 'pay', 'private', 'unknown'];
const asAccess = (v: unknown): CourtAccess => (ACCESS_WORDS.includes(v as CourtAccess) ? (v as CourtAccess) : 'unknown');
const asNow = (v: unknown): CourtNow | undefined => (NOW_WORDS.includes(v as CourtNow) ? (v as CourtNow) : undefined);
const num = (v: unknown) => (typeof v === 'number' ? v : Number(v) || 0);
interface CourtFactsRow {
  court_id: string; players: number; lights_yes: number; lights_no: number; nets_good: number; nets_bad: number;
  surface_good: number; surface_cracked: number; surface_wet: number; busy: Record<string, number> | null; busy_answers: number; busy_never?: number | null;
  notes: { text: string; on: string }[] | null; access: string | null; access_by: string | null; fee: boolean | null; indoor: boolean | null; book_url: string | null; updated_at: string | null;
}
const toCourtFacts = (r: CourtFactsRow): CourtFacts => ({
  courtId: r.court_id, access: asAccess(r.access),
  ...(r.access_by === 'map' || r.access_by === 'players' || r.access_by === 'admin' ? { accessBy: r.access_by as CourtAccessSource } : {}),
  ...(typeof r.fee === 'boolean' ? { fee: r.fee } : {}), ...(typeof r.indoor === 'boolean' ? { indoor: r.indoor } : {}),
  ...(r.book_url ? { bookUrl: r.book_url } : {}),
  players: num(r.players),
  lights: { yes: num(r.lights_yes), no: num(r.lights_no) },
  nets: { good: num(r.nets_good), bad: num(r.nets_bad) },
  surface: { good: num(r.surface_good), cracked: num(r.surface_cracked), wetProne: num(r.surface_wet) },
  busy: Object.fromEntries(Object.entries(r.busy ?? {}).filter(([k]) => DAY_PARTS.includes(k as CourtDayPart)).map(([k, v]) => [k, num(v)])),
  busyAnswers: num(r.busy_answers),
  busyNever: num(r.busy_never ?? 0),
  notes: (r.notes ?? []).filter((n) => typeof n?.text === 'string').map((n) => ({ text: n.text, on: String(n.on) })),
  ...(r.updated_at ? { updatedAt: r.updated_at } : {}),
});
interface CourtReviewRow { court_id: string; lights: boolean | null; nets: string | null; surface: string | null; busy: string[] | null; access: string | null; notes: string | null; from_hit: string | null; updated_at: string }
const toCourtReview = (r: CourtReviewRow): CourtReview => ({
  courtId: r.court_id,
  ...(typeof r.lights === 'boolean' ? { lights: r.lights } : {}),
  ...(r.nets === 'good' || r.nets === 'bad' ? { nets: r.nets } : {}),
  ...(r.surface === 'good' || r.surface === 'cracked' || r.surface === 'wet-prone' ? { surface: r.surface } : {}),
  ...(Array.isArray(r.busy) ? { busy: r.busy.filter((b): b is CourtDayPart => DAY_PARTS.includes(b as CourtDayPart)) } : {}),
  ...(r.access && r.access !== 'unknown' && ACCESS_WORDS.includes(r.access as CourtAccess) ? { access: r.access as Exclude<CourtAccess, 'unknown'> } : {}),
  ...(r.notes ? { notes: r.notes } : {}),
  ...(r.from_hit ? { fromHit: r.from_hit } : {}),
  updatedAt: r.updated_at,
});
interface QuestionRow extends RemovedColumns { /** How many replies it has past the ones that came (replyCounts). */ answers_more?: number; id: string; author_id: string; title: string; body: string; topic: string; tags: string[]; votes: number; voted_by: Record<string, 1 | -1>; accepted_answer_id: string | null; edited_at: string | null; created_at: string; media_url?: string | null; media_kind?: 'photo' | 'video' | null; media_thumb?: string | null }
interface AnswerRow extends RemovedColumns { id: string; question_id: string; author_id: string; parent_answer_id: string | null; body: string; votes: number; voted_by: Record<string, 1 | -1>; from_coach: boolean; created_at: string; media_url?: string | null; media_kind?: 'photo' | 'video' | null; media_thumb?: string | null }
interface CoachQuestionRow extends RemovedColumns { id: string; author_id: string; title: string; body: string; specialty: string; video_url: string | null; media_label: string | null; resolved: boolean; created_at: string }
interface CoachReplyRow extends RemovedColumns { id: string; question_id: string; coach_user_id: string; body: string; helpful_by: string[]; created_at: string }
interface CoachingRequestRow {
  id: string; coach_id: string; user_id: string; service_id: string; question: string; video_label: string | null; status: string; response: string | null; responded_at: string | null; created_at: string;
  /** Migration 35. */
  coach_user_id?: string | null; price_cents?: number | null; fee_cents?: number | null; paid_at?: string | null; due_at?: string | null; refunded_at?: string | null; video_url?: string | null;
}
/** The listing columns anyone may read (the Stripe account number is not one of them). */
const COACH_COLUMNS = 'id, user_id, headline, credentials, specialties, years_coaching, response_time_hours, verified, listed, payouts_ready, payouts_started, rating_avg, rating_count, created_at';
interface CoachRow {
  id: string; user_id: string; headline: string; credentials: string[] | null; specialties: string[] | null; years_coaching: number; response_time_hours: number;
  verified: boolean; listed: boolean; payouts_ready: boolean; payouts_started: boolean; rating_avg: number | string; rating_count: number; created_at: string;
}
interface CoachServiceRow { id: string; coach_id: string; title: string; description: string; price_cents: number; turnaround_hours: number; kind: string; active: boolean; position: number }
interface CoachReviewRow { id: string; coach_id: string; author_id: string; rating: number; body: string; created_at: string }
interface CoachResultRow { id: string; coach_id: string; client_name: string; focus: string; before: string; after: string; weeks: number; note: string | null; created_at: string }
const toService = (r: CoachServiceRow): CoachService & { active: boolean } => ({
  id: r.id, title: r.title, description: r.description ?? '', priceCents: r.price_cents, turnaroundHours: r.turnaround_hours,
  kind: (['video-review', 'written-qa', 'live-session', 'plan'].includes(r.kind) ? r.kind : 'written-qa') as CoachService['kind'], active: r.active,
});
/** A box on the coach application may not be left empty, so some type "None" or "n/a" there: that is no credential, and is never shown as one. Two lines typed there come as one. */
const realCredential = (c: string) => !!c.trim() && !/^(none|nothing|nope|no|nil|n\.?\/?a\.?|not applicable|[-–—.]+)(\s+(yet|so far|at the moment|right now|currently|at this time))?[.!]*$/i.test(c.trim());
const toCoach = (r: CoachRow, services: CoachServiceRow[], me: ID): Coach => ({
  id: r.id, userId: r.user_id, headline: r.headline, credentials: (r.credentials ?? []).flatMap((c) => c.split('\n')).map((c) => c.trim()).filter(realCredential), specialties: (r.specialties ?? []) as CoachSpecialty[],
  yearsCoaching: r.years_coaching, responseTimeHours: r.response_time_hours, verified: r.verified,
  ratingAvg: Number(r.rating_avg) || 0, ratingCount: r.rating_count,
  // A coach sees all their own services, switched off ones included; everyone else only the ones on offer.
  services: services.filter((s) => s.coach_id === r.id && (s.active || r.user_id === me)).sort((a, b) => a.position - b.position).map(toService),
  listed: r.listed, payoutsReady: r.payouts_ready, payoutsStarted: r.payouts_started,
});
/** One pin from map_players (migration 63; `mutual` since 98; `until`, your own check-in's end, since 189). */
interface MapPlayerRow { user_id: ID; lat: number; lng: number; place: MapPlace | string; court_id: string | null; court_name: string | null; city: string | null; seen_at: string | null; open_until: string | null; mutual?: boolean | null; until?: string | null; here_until?: string | null }
interface NotificationRow { id: string; user_id: string; actor_id: string; kind: string; target_id: string; target_kind: string; preview: string | null; read: boolean; created_at: string }
interface UserStateRow { muted_ids: string[]; blocked_ids: string[]; saved_question_ids: string[]; payment_methods: PaymentMethod[]; default_payment_id: string | null; show_activity: boolean; push_likes: boolean; push_coach: boolean; push_messages?: boolean | null; push_activity?: boolean | null; push_map_friends?: boolean | null; push_map_hits?: boolean | null; push_map_players?: boolean | null; push_courts?: boolean | null; contacts_findable?: boolean | null; push_recap?: boolean | null; push_joined?: boolean | null; push_streak?: boolean | null; push_hit_nudges?: boolean | null; push_partner_streak?: boolean | null; push_catch_up?: boolean | null; push_add_photo?: boolean | null; push_tracker_help?: boolean | null; auto_log?: boolean | null; auto_log_audience?: string | null; push_questions?: boolean | null; city_boards?: boolean | null; private_profile?: { constraints?: PlayerProfile['constraints']; tournaments?: unknown } | null; map_visibility?: string | null;
  /** Your own age group, readable only by you (migration 64). Absent before it. */
  age_group?: string | null;
  /** Your birthday, readable only by you (migration 13). */
  birth_date?: string | null;
  /** When you skipped the birthday ("I'm 13 or older", migration 162). Absent before it. */
  age_skipped_at?: string | null;
  /** When you (not a known adult) answered who can see you on the map, and your private ring (migration 78). Absent before it. */
  map_answered_at?: string | null; open_to_hit_until?: string | null;
  /** How far you'd like to go for a hit (migration 120): 5, 10 or 25; null for any. Absent before it. */
  open_to_hit_miles?: number | null }

interface PollRow { question_id: string; options: string[]; counts: number[] | null }
/** Each thread's poll, with the totals and your own vote, laid onto the threads. */
function withPolls(questions: Question[], polls: PollRow[], mine: { question_id: string; option: number }[]): Question[] {
  if (!polls.length) return questions;
  const byThread = new Map(polls.map((p) => [p.question_id, p]));
  const myVote = new Map(mine.map((v) => [v.question_id, v.option]));
  return questions.map((q) => {
    const p = byThread.get(q.id);
    return p ? { ...q, poll: { options: p.options, counts: (p.counts ?? []).slice(0, p.options.length), myVote: myVote.get(q.id) } } : q;
  });
}
/** How many threads come on open, the newest of every topic; older ones come a page at a time (fetchOlderThreads). */
export const FIRST_THREADS = 300;
const THREAD_PAGE = 50;
/** How many of a thread's replies come with it, the newest; all of them load when it is opened. */
const THREAD_REPLIES = 100;
type ThreadRow = QuestionRow & { answers?: AnswerRow[] };
const newestThreads = () => need().from('questions').select('*, answers(*)').order('created_at', { ascending: false })
  .order('created_at', { referencedTable: 'answers', ascending: false })
  .limit(THREAD_REPLIES, { referencedTable: 'answers' });
/** How many replies a thread has when more than came with it, so its card says the true number. */
async function replyCounts(rows: ThreadRow[]): Promise<void> {
  await Promise.all(rows.filter((r) => (r.answers?.length ?? 0) >= THREAD_REPLIES).map(async (r) => {
    const { count, error } = await need().from('answers').select('id', { count: 'exact', head: true }).eq('question_id', r.id);
    if (!error) r.answers_more = (count ?? 0) - r.answers!.length;
  }));
}
/** Threads past the first load's, whole: their newest replies, how many they have, and their polls. */
async function toThreads(rows: ThreadRow[]): Promise<{ questions: Question[]; answers: Answer[] }> {
  if (!rows.length) return { questions: [], answers: [] };
  const me = heldOwner();
  const ids = rows.map((r) => r.id);
  const answers = rows.flatMap((r) => r.answers ?? []).sort((a, b) => (a.created_at < b.created_at ? -1 : a.created_at > b.created_at ? 1 : 0));
  const byThread = under(answers, (a) => a.question_id);
  const [polls, votes] = await Promise.all([
    need().from('polls').select('question_id, options, counts').in('question_id', ids),
    me ? need().from('poll_votes').select('question_id, option').eq('user_id', me).in('question_id', ids) : null,
    replyCounts(rows),
    // Whether your Hidden words hid any written since the last full read (migration 117); only ever yours are found.
    me ? learnHeld(sinceHeldRead(answers.filter((a) => a.author_id !== me))) : null,
  ]);
  return {
    questions: withPolls(rows.map((r) => toQuestion(r, byThread.get(r.id) ?? [])), (polls.data ?? []) as PollRow[], (votes?.data ?? []) as { question_id: string; option: number }[]),
    answers: answers.map(toAnswer),
  };
}
/** The topics the app draws. A row with any other (written around the app) reads as Technique, never a crash. */
const QUESTION_TOPICS: ReadonlySet<string> = new Set<Question['topic']>(['general', 'gear', 'technique', 'strategy', 'injury', 'fitness', 'rules', 'mental']);
/** Rows by what they hang under, gathered once: looking for each thread's (or chat's) among all of them took longer the more there were of both. */
function under<T>(rows: T[], of: (row: T) => string): Map<string, T[]> {
  const by = new Map<string, T[]>();
  for (const row of rows) { const id = of(row); const list = by.get(id); if (list) list.push(row); else by.set(id, [row]); }
  return by;
}
const toQuestion = (r: QuestionRow, answers: AnswerRow[]): Question => withRemoved<Question>({
  id: r.id, authorId: r.author_id, title: r.title, body: r.body, topic: QUESTION_TOPICS.has(r.topic) ? r.topic as Question['topic'] : 'general', tags: r.tags ?? [],
  createdAt: r.created_at, votes: r.votes, votedBy: r.voted_by ?? {}, answerIds: [...standIns(r.answers_more), ...answers.filter((a) => a.question_id === r.id && !heldHere(a.id, a.parent_answer_id)).map((a) => a.id)],
  acceptedAnswerId: r.accepted_answer_id ?? undefined, editedAt: r.edited_at ?? undefined,
  // Its photo or video (migration 255); before that runs the columns are not there, and there is none.
  media: r.media_url && r.media_kind ? { kind: r.media_kind, url: media(r.media_url), thumb: media(r.media_thumb) } : undefined,
}, r);
const toAnswer = (r: AnswerRow): Answer => withHidden(withRemoved<Answer>({
  id: r.id, questionId: r.question_id, authorId: r.author_id, parentAnswerId: r.parent_answer_id ?? undefined, body: r.body,
  createdAt: r.created_at, votes: r.votes, votedBy: r.voted_by ?? {}, fromCoach: r.from_coach,
  media: r.media_url && r.media_kind ? { kind: r.media_kind, url: media(r.media_url), thumb: media(r.media_thumb) } : undefined,
}, r), r.id);
const toCoachQuestion = (r: CoachQuestionRow, replies: CoachReplyRow[]): CoachQuestion => withRemoved<CoachQuestion>({
  id: r.id, authorId: r.author_id, title: r.title, body: r.body, specialty: r.specialty as CoachQuestion['specialty'], createdAt: r.created_at,
  videoUrl: media(r.video_url), mediaLabel: r.media_label ?? undefined, resolved: r.resolved,
  // One your Hidden words hid is not counted for you, the asker (the Coaching tab says "Awaiting a coach" until you unhide it).
  replyIds: replies.filter((x) => x.question_id === r.id && !heldHere(x.id)).map((x) => x.id),
}, r);
const toCoachReply = (r: CoachReplyRow): CoachReply => withHidden(withRemoved<CoachReply>({ id: r.id, questionId: r.question_id, coachUserId: r.coach_user_id, body: r.body, createdAt: r.created_at, helpfulBy: r.helpful_by ?? [] }, r), r.id);
const toCoachingRequest = (r: CoachingRequestRow): CoachingRequest => ({
  id: r.id, coachId: r.coach_id, userId: r.user_id, serviceId: r.service_id, question: r.question, videoLabel: r.video_label ?? undefined,
  status: r.status as CoachingRequest['status'], createdAt: r.created_at, response: r.response ?? undefined, respondedAt: r.responded_at ?? undefined,
  coachUserId: r.coach_user_id ?? undefined, priceCents: r.price_cents ?? undefined, feeCents: r.fee_cents ?? undefined, paidAt: r.paid_at ?? undefined,
  dueAt: r.due_at ?? undefined, refundedAt: r.refunded_at ?? undefined, videoUrl: media(r.video_url),
});
const toNotification = (r: NotificationRow): Notification => ({
  id: r.id, userId: r.user_id, actorId: r.actor_id, kind: r.kind as Notification['kind'], targetId: r.target_id, targetKind: r.target_kind as Notification['targetKind'],
  createdAt: r.created_at, read: r.read, preview: r.preview ?? undefined,
});
const toUserState = (r: UserStateRow): UserState => ({
  mutedIds: r.muted_ids ?? [], blockedIds: r.blocked_ids ?? [], savedQuestionIds: r.saved_question_ids ?? [], paymentMethods: r.payment_methods ?? [],
  defaultPaymentId: r.default_payment_id, showActivity: r.show_activity, pushLikes: r.push_likes, pushCoach: r.push_coach,
  pushMessages: typeof r.push_messages === 'boolean' ? r.push_messages : undefined,
  pushActivity: typeof r.push_activity === 'boolean' ? r.push_activity : undefined,
  pushMapFriends: typeof r.push_map_friends === 'boolean' ? r.push_map_friends : undefined,
  pushMapHits: typeof r.push_map_hits === 'boolean' ? r.push_map_hits : undefined,
  pushMapPlayers: typeof r.push_map_players === 'boolean' ? r.push_map_players : undefined,
  pushCourts: typeof r.push_courts === 'boolean' ? r.push_courts : undefined,
  contactsFindable: typeof r.contacts_findable === 'boolean' ? r.contacts_findable : undefined,
  pushRecap: typeof r.push_recap === 'boolean' ? r.push_recap : undefined,
  pushJoined: typeof r.push_joined === 'boolean' ? r.push_joined : undefined,
  pushStreak: typeof r.push_streak === 'boolean' ? r.push_streak : undefined,
  pushHitNudges: typeof r.push_hit_nudges === 'boolean' ? r.push_hit_nudges : undefined,
  pushPartnerStreak: typeof r.push_partner_streak === 'boolean' ? r.push_partner_streak : undefined,
  pushCatchUp: typeof r.push_catch_up === 'boolean' ? r.push_catch_up : undefined,
  pushAddPhoto: typeof r.push_add_photo === 'boolean' ? r.push_add_photo : undefined,
  pushTrackerHelp: typeof r.push_tracker_help === 'boolean' ? r.push_tracker_help : undefined,
  autoLog: typeof r.auto_log === 'boolean' ? r.auto_log : undefined,
  pushQuestions: typeof r.push_questions === 'boolean' ? r.push_questions : undefined,
  cityBoards: typeof r.city_boards === 'boolean' ? r.city_boards : undefined,
  constraints: Array.isArray(r.private_profile?.constraints) ? r.private_profile!.constraints : undefined,
  // The key is there only once migration 63 has run; null means never chosen.
  mapVisibility: 'map_visibility' in r ? asVisibility(r.map_visibility) : undefined,
  // The key is there only once migration 193 has run; null means never chosen.
  autoLogSharing: 'auto_log_audience' in r ? asAudience(r.auto_log_audience) : undefined,
  // The key is there only once migration 78 has run. Under 16s too (migration 119): the same rule as 16 and 17 year olds.
  teenMap: 'map_answered_at' in r ? 'on' : undefined,
  ownOpenUntil: 'open_to_hit_until' in r ? r.open_to_hit_until ?? null : undefined,
  ...(ageFromBirthDate(r.birth_date) !== undefined ? { ageYears: ageFromBirthDate(r.birth_date) } : {}),
});
const asVisibility = (v: unknown): MapVisibility | null => (v === 'nearby' || v === 'mutuals' || v === 'none' ? v : null);
const asAudience = (v: unknown): AutoLogAudience | null => (v === 'mutuals' || v === 'public' || v === 'private' ? v : null);

interface CoachApplicationRow {
  id: string; user_id: string; full_name: string; email: string; phone: string; utr: string | null; ntrp: string | null; utr_link?: string | null; ntrp_link?: string | null;
  years_coaching: number; certifications: string; resume_name: string | null; current_clients: string; specialties: string[] | null;
  reference_contacts: string; about: string; status: string; created_at: string; resume_path?: string | null; review_note?: string | null;
}
const toCoachApplication = (r: CoachApplicationRow): CoachApplication => ({
  id: r.id, userId: r.user_id, fullName: r.full_name, email: r.email, phone: r.phone, utr: r.utr ?? undefined, ntrp: r.ntrp ?? undefined,
  utrLink: r.utr_link ?? undefined, ntrpLink: r.ntrp_link ?? undefined,
  yearsCoaching: r.years_coaching, certifications: r.certifications, resumeLabel: r.resume_name ?? undefined, currentClients: r.current_clients,
  specialties: (r.specialties ?? []) as CoachApplication['specialties'], references: r.reference_contacts, about: r.about,
  status: (['submitted', 'in-review', 'approved', 'rejected'].includes(r.status) ? r.status : 'submitted') as CoachApplication['status'], createdAt: r.created_at,
  resumePath: r.resume_path ?? undefined, reviewNote: r.review_note ?? undefined,
});

/** A chat member's row. `role` came with migration 54 (admin or member); a database without it leaves it out. */
interface MemberRow { user_id: string; last_read_at: string | null; role?: string | null; read_receipts?: boolean | null }
interface ConversationRow { id: string; updated_at: string; title?: string | null; is_group?: boolean | null; created_by?: string | null; photo_url?: string | null; feed_group_id?: string | null; conversation_members?: MemberRow[]; messages?: MessageRow[]; hit_requests?: { starts_at: string; cancelled: boolean | null; place: HitRow['place'] }[] }
interface MessageRow { id: string; conversation_id: string; sender_id: string; body: string; kind: string; shared_id: string | null; reactions: Record<string, string> | null; created_at: string; edited_at?: string | null; place?: { id?: string; name: string; lat: number; lng: number; count?: unknown } | null; audio_url?: string | null; audio_ms?: number | null; audio_levels?: string | null; event?: { type?: string; targets?: unknown; title?: string | null; on?: boolean | null; hit?: unknown } | null; photos?: unknown; reply_to_id?: string | null }

/**
 * A photo message's photos as the server keeps them ([{path, w, h}], migration
 * 61), in the app's shape. Anything malformed is left out; a message with
 * none left reads as having no photos.
 */
function toChatPhotos(raw: unknown): ChatPhoto[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const out = raw.flatMap((p): ChatPhoto[] => {
    if (!p || typeof p !== 'object') return [];
    const { path, w, h } = p as { path?: unknown; w?: unknown; h?: unknown };
    if (typeof path !== 'string' || !path || typeof w !== 'number' || typeof h !== 'number' || w <= 0 || h <= 0) return [];
    return [{ path, w, h }];
  });
  return out.length ? out.slice(0, 10) : undefined;
}

const EVENT_TYPES: ChatEvent['type'][] = ['created', 'added', 'removed', 'left', 'renamed', 'photo', 'admin', 'joined', 'joined-chat', 'called-off', 'hit-changed'];
/** An event line's `event` as the server wrote it ({type, targets, title, on}, and `hit` on a called-off hit's line), in the app's shape. Anything unexpected is left out, and the line shows its plain sentence. */
function toChatEvent(raw: MessageRow['event']): ChatEvent | undefined {
  if (!raw || typeof raw !== 'object' || !EVENT_TYPES.includes(raw.type as ChatEvent['type'])) return undefined;
  const targets = Array.isArray(raw.targets) ? raw.targets.filter((t): t is string => typeof t === 'string') : [];
  return {
    type: raw.type as ChatEvent['type'],
    targetIds: targets.length ? targets : undefined,
    title: typeof raw.title === 'string' && raw.title ? raw.title : undefined,
    on: typeof raw.on === 'boolean' ? raw.on : undefined,
    hitId: typeof raw.hit === 'string' && raw.hit ? raw.hit : undefined,
  };
}

/**
 * Conversations and messages as the app holds them: who has read what comes
 * from each member's last_read_at, and `mutedUntil` (your own chat settings,
 * by chat id) says which chats you muted. Event lines ("Mira added Dev") are
 * never unread and never "read by" anyone.
 */
export function toConversations(me: ID, convRows: ConversationRow[], messageRows: MessageRow[], prefs?: Map<ID, ChatPrefs>, heldIds?: Set<ID>): { conversations: Conversation[]; messages: Message[] } {
  const readAt = new Map<string, Map<string, string>>();
  for (const c of convRows) {
    const at = new Map((c.conversation_members ?? []).filter((m) => m.last_read_at).map((m) => [m.user_id, m.last_read_at as string]));
    // How far you really read: with read receipts off, the server keeps it in your own chat settings (migration 141).
    const own = prefs?.get(c.id)?.readAt;
    if (own && own > (at.get(me) ?? '')) at.set(me, own);
    readAt.set(c.id, at);
  }
  const messages: Message[] = messageRows.map((row) => {
    const system = row.kind === 'system';
    const readers = system ? undefined : readAt.get(row.conversation_id);
    const readAtBy: Record<string, string> = {};
    if (readers) for (const [user, at] of readers) if (user !== row.sender_id && at >= row.created_at) readAtBy[user] = at;
    return {
      id: row.id, conversationId: row.conversation_id, senderId: row.sender_id, body: row.body, createdAt: row.created_at,
      kind: (row.kind as Message['kind']) || 'text', sharedId: row.shared_id ?? undefined,
      event: system ? toChatEvent(row.event) : undefined,
      reactions: row.reactions && Object.keys(row.reactions).length ? row.reactions : undefined,
      editedAt: row.edited_at ?? undefined,
      audio: row.audio_url ? { url: media(row.audio_url), ms: row.audio_ms ?? 0, levels: row.audio_levels ?? undefined } : undefined,
      place: row.place && typeof row.place.lat === 'number' && typeof row.place.lng === 'number' ? {
        id: isMapCourtId(row.place.id) ? row.place.id : undefined, name: cutWords(String(row.place.name ?? 'Court'), 80), lat: row.place.lat, lng: row.place.lng,
        // How many courts stand there, when the sender's list knew it (newer builds send it).
        count: typeof row.place.count === 'number' && row.place.count >= 1 && row.place.count < 100 ? Math.round(row.place.count) : undefined,
      } : undefined,
      photos: row.kind === 'photo' ? toChatPhotos(row.photos) : undefined,
      replyToId: row.reply_to_id ?? undefined,
      readAtBy: Object.keys(readAtBy).length ? readAtBy : undefined,
      openedAtBy: Object.keys(readAtBy).length ? readAtBy : undefined,
    };
  });
  const byChat = under(messages, (m) => m.conversationId);
  const conversations: Conversation[] = convRows.map((c) => {
    const mine = byChat.get(c.id) ?? [];
    const myRead = readAt.get(c.id)?.get(me) ?? '';
    const members = c.conversation_members ?? [];
    const admins = members.filter((m) => m.role === 'admin').map((m) => m.user_id);
    // A database with roles (migration 54) always has an admin in a group;
    // without roles the list stays unknown rather than empty.
    const hasRoles = members.some((m) => typeof m.role === 'string');
    const pref = prefs?.get(c.id);
    const muted = pref?.mutedUntil;
    return {
      id: c.id,
      participantIds: members.map((m) => m.user_id),
      isGroup: c.is_group ?? undefined,
      title: c.title ?? undefined,
      feedGroupId: c.feed_group_id ?? undefined,
      createdBy: c.created_by ?? undefined,
      adminIds: hasRoles && c.is_group ? admins : undefined,
      receiptsOffIds: members.some((m) => m.read_receipts === false) ? members.filter((m) => m.read_receipts === false).map((m) => m.user_id) : undefined,
      photoUrl: media(c.photo_url),
      mutedUntil: muted && Date.parse(muted) > Date.now() ? muted : undefined,
      pinnedAt: pref?.pinnedAt,
      markedUnread: pref?.markedUnread || undefined,
      hiddenAt: pref?.hiddenAt,
      hits: c.hit_requests?.length ? c.hit_requests.map((h) => ({ startsAt: h.starts_at, cancelled: h.cancelled || undefined, place: toHitPlace(h.place) })) : undefined,
      messageIds: mine.map((m) => m.id),
      updatedAt: c.updated_at,
      // Never one your Hidden words hid (migration 117): like Instagram's hidden requests, it raises no badge.
      unreadCount: mine.filter((m) => m.senderId !== me && m.kind !== 'system' && m.createdAt > myRead && !heldIds?.has(m.id)).length,
    };
  });
  return { conversations, messages };
}

/**
 * The columns asked for each chat member. `role` came with migration 54; a
 * database without it refuses the whole ask, so the chats are asked for
 * again without it (and still load).
 */
const MEMBERS_NOW = 'conversation_members(user_id, last_read_at, role, read_receipts)';
/** The same, with the hit a hit's chat is for (its time and place: features/hits/pastHits, messages/hitChat). Refused for any reason, the chats load without it. */
const MEMBERS_AND_HITS = `${MEMBERS_NOW}, hit_requests(starts_at, cancelled, place)`;
const MEMBERS_BEFORE_141 = 'conversation_members(user_id, last_read_at, role)';
const MEMBERS_BEFORE_54 = 'conversation_members(user_id, last_read_at)';

/** Your own settings for one chat: mute (migration 54), and pin, mark unread and delete from the inbox (migration 75). */
export interface ChatPrefs { mutedUntil?: string; pinnedAt?: string; markedUnread?: boolean; hiddenAt?: string; readAt?: string }

/**
 * Your own chat settings, by chat id. The rows are asked for whole (`*`),
 * so a database without migration 75 simply has no pins, marks or deletes;
 * one without 54 gives no rows at all.
 */
function toMutes(rows: unknown): Map<ID, ChatPrefs> {
  const out = new Map<ID, ChatPrefs>();
  const at = (v: unknown) => (typeof v === 'string' && v ? v : undefined);
  for (const r of (Array.isArray(rows) ? rows : []) as { conversation_id?: string; muted_until?: string | null; pinned_at?: string | null; marked_unread?: boolean | null; hidden_at?: string | null; read_at?: string | null }[]) {
    if (!r.conversation_id) continue;
    const pref: ChatPrefs = { mutedUntil: at(r.muted_until), pinnedAt: at(r.pinned_at), markedUnread: r.marked_unread === true || undefined, hiddenAt: at(r.hidden_at), readAt: at(r.read_at) };
    if (pref.mutedUntil || pref.pinnedAt || pref.markedUnread || pref.hiddenAt || pref.readAt) out.set(r.conversation_id, pref);
  }
  return out;
}

type Edge = { follower_id: string; following_id: string };
interface ReportRow { id: string; reporter_id: string | null; target_user_id: string | null; target: string | null; reason: string | null; created_at: string; status?: string | null; reviewed_at?: string | null }
/** A report as the admin's Reports screen shows it. */
/** Someone who asked for early access on the waitlist page. */
export interface WaitlistEntry { id: string; email: string; name?: string; source?: string; referredBy?: string; createdAt: string }
/** A note from the waitlist page's feedback box. */
export interface SiteFeedback { id: string; message: string; email?: string; createdAt: string }
/** Where the beta invite email stands: live once Apple has approved the beta. */
export interface BetaInviteStatus { live: boolean; total: number; invited: number; waiting: number; sent: number; failed: string[] }

/** The kinds of thing a report can be about, besides an account or a chat ('hit-request': an open hit on Find Players, since migration 126; 'tip': the tips board, since 128). */
export type ReportedItemKind = 'post' | 'hit' | 'hit-request' | 'question' | 'answer' | 'comment' | 'coach-question' | 'coach-reply' | 'tip';
const ITEM_KINDS: ReportedItemKind[] = ['post', 'hit', 'hit-request', 'question', 'answer', 'comment', 'coach-question', 'coach-reply', 'tip'];

/**
 * Reports about something the admin's card can't load by itself (Oct 6): a
 * group, a coach's page, a review of a coach, and a court note, which is
 * never named. Each card shows whose it is (when known) and the words the
 * report carried (a group's name, a review's or note's words).
 */
export type ReportedOtherKind = 'group' | 'coach' | 'coach-review' | 'court-note';
const OTHER_KINDS: ReportedOtherKind[] = ['group', 'coach', 'coach-review', 'court-note'];

export interface AdminReport {
  id: ID;
  /** Who sent it; gone when they have since deleted their account (the report stays, migration 115). */
  reporterId?: ID;
  /** The account the report is about. */
  userId?: ID;
  /** What was reported: a post, a hit, a thread, a reply, a comment, a coach question or reply, an account, a chat, a group, a coach's page or review, or a court note. */
  kind: ReportedItemKind | ReportedOtherKind | 'profile' | 'conversation' | 'ai-coach';
  targetId?: ID;
  /** One message in a reported chat ("Report" on a message). */
  messageId?: ID;
  reason?: string;
  createdAt: string;
  status: 'open' | 'removed' | 'suspended' | 'dismissed';
  reviewedAt?: string;
}

/**
 * A copy of one message of a reported chat, kept for the admin (migration
 * 115): as it was when reported, or the version before it was unsent,
 * edited, removed or deleted with an account.
 */
export interface ReportEvidence {
  messageId?: ID;
  senderId?: ID;
  kind: string;
  body: string;
  photos?: ChatPhoto[];
  sentAt?: string;
  why: 'reported' | 'unsent' | 'edited' | 'removed' | 'deleted';
}

/** A reported chat as an admin sees it (report_chat_context, migration 54): its name, who is in it, and its last messages, oldest first. */
export interface ReportedChat {
  title?: string;
  isGroup: boolean;
  memberIds: ID[];
  /** `id` and `photos` came with migration 61 (a photo message's photos, which admins may open for a reported chat). */
  messages: { id?: ID; senderId: ID; body: string; kind: string; createdAt: string; photos?: ChatPhoto[] }[];
}
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** City boards (migration 196): a month ('YYYY-MM-01'), a day, a board city's own id ('raleigh-nc'), a whole number or null. */
const MONTH_RE = /^\d{4}-\d{2}-01$/;
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const boardId = (v: unknown): string | null => (typeof v === 'string' && /^[a-z0-9-]{2,60}$/.test(v) ? v : null);
const int = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : null);
/** blocked_me()'s rows: plain ids, or ({ blocked_me: id }) from an older gateway. Anything else is dropped. */
const blockedMeIdsOf = (rows: unknown[]): ID[] =>
  rows.flatMap((row) => {
    const id = typeof row === 'string' ? row : row && typeof row === 'object' ? (row as { blocked_me?: unknown }).blocked_me : undefined;
    return typeof id === 'string' && UUID_RE.test(id) ? [id] : [];
  });
/**
 * The profile columns the app reads for everyone. Named rather than "*" so
 * nobody's town position (city_lat, city_lng) comes down with the list: the
 * app only ever uses your own, which comes from my_city_at() (migration
 * 118). Migration 121 then takes those two columns away from everyone else
 * altogether; after it, a read of "*" is refused. A column added to
 * profiles later has to be granted to signed-in readers and named here.
 */
const PROFILE_COLUMNS = 'id, handle, name, bio, location, avatar_url, is_coach, profile, created_at, is_private, read_receipts, followers_count, following_count, is_admin, suspended_at, open_to_hit_until, handle_changed_at';
/** Postgres's "column … does not exist": a database older than one of the columns named above. */
const missingColumn = (error: unknown) => !!error && typeof error === 'object' && (error as { code?: string }).code === '42703';
/**
 * Set once this session finds a function missing (a database before
 * migration 118), so it is not asked again on every load: each ask of a
 * missing function shows as a failed request in a browser's console.
 */
const missingThisSession = new Set<string>();
/** Set once this session has heard that the server tags players on sessions (migration 62): it does not stop, so it is not asked again. */
let tagsKnownHere = false;
/**
 * Set once tournament_plans() (migration 123) has answered this session:
 * tournament plans live in each owner's settings row now, so a save of your
 * tennis profile says it knows (see updateProfile).
 */
let tournamentsPrivateLive = false;
const SURFACES: readonly SurfacePreference[] = ['hard', 'clay', 'grass', 'indoor'];
/** Tournament plans as stored (a profile bundle, a settings row, tournament_plans): only well-formed ones, at most 20. */
function tournamentsOf(raw: unknown): TournamentEntry[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((item): TournamentEntry[] => {
    if (!item || typeof item !== 'object') return [];
    const t = item as Record<string, unknown>;
    if (typeof t.id !== 'string' || typeof t.name !== 'string' || typeof t.startsAt !== 'string') return [];
    // A plan added before any court was picked has none: left out, never guessed.
    const surface = SURFACES.find((x) => x === t.surface);
    return [{ id: t.id, name: t.name, startsAt: t.startsAt, ...(surface ? { surface } : {}), level: typeof t.level === 'string' ? t.level : '', location: typeof t.location === 'string' ? t.location : '', registered: t.registered === true }];
  }).slice(0, 20);
}
/**
 * tournament_plans() (migration 123): the plans you may see, yours and those
 * of each person you follow who follows you back, by person. Undefined on a
 * database without it (or when it could not be asked): then the profile rows
 * still carry everyone's, and the app shows only the same people's.
 */
async function fetchPlans(): Promise<Map<ID, TournamentEntry[]> | undefined> {
  if (missingThisSession.has('tournament_plans')) return undefined;
  try {
    const { data, error } = await need().rpc('tournament_plans');
    if (error) {
      if (missingFunction(error)) missingThisSession.add('tournament_plans');
      return undefined;
    }
    tournamentsPrivateLive = true;
    const plans = new Map<ID, TournamentEntry[]>();
    for (const row of Array.isArray(data) ? data as { user_id?: unknown; tournaments?: unknown }[] : []) {
      if (typeof row?.user_id === 'string') plans.set(row.user_id, tournamentsOf(row.tournaments));
    }
    return plans;
  } catch {
    return undefined;
  }
}
/**
 * Set once your own rating check (migration 241) has been read this session, the table there or not: then a save of
 * your tennis profile says it knows the rule ("ratingCheckLive"), and may carry the UTR or USTA link a high rating
 * needs. Without it (a database before 241, or your check not read), a save carries neither, so a link never lands on
 * the public profile, and the server leaves a check it has open as it is.
 */
let ratingGateLive = false;
/** Whether this session knows the server keeps the rating rule (migration 241): see ratingGateLive. */
export const ratingGateIsLive = () => ratingGateLive;
interface RatingCheckRow { system: string; rating: number | string; link: string | null; status: string; note: string | null; approved_system: string | null; approved_rating: number | string | null }
const asSystem = (v: unknown): SkillSystem => (v === 'UTR' || v === 'ITF' ? v : 'NTRP');
/** Your own rating check (migration 241): null when there is none; undefined when it could not be read. */
async function fetchOwnRatingCheck(me: ID): Promise<RatingCheckRow | null | undefined> {
  try {
    const { data, error } = await need().from('rating_checks').select('system, rating, link, status, note, approved_system, approved_rating').eq('user_id', me).maybeSingle();
    // Not read (a database before 241, or the ask failed): this load does not know your check, so no save says it
    // does, and the server keeps whatever check it has open as it is.
    if (error) { ratingGateLive = false; return undefined; }
    ratingGateLive = true;
    return (data as RatingCheckRow | null) ?? null;
  } catch {
    ratingGateLive = false;
    return undefined;
  }
}
/**
 * Your own profile with your check laid on: the number you gave (the server keeps it off your profile until it is
 * approved) and where its check stands, which only you see. Not read: the profile as the server has it (no number
 * shown, even to you, rather than a made-up one).
 */
function withOwnCheck(user: User, row: RatingCheckRow | null | undefined): User {
  if (!row) return user;
  const rating = Number(row.rating);
  const approvedRating = row.approved_rating == null ? NaN : Number(row.approved_rating);
  // (Its link too, while no newer number is open: the server goes on with it for the next one, ratingProof's withClaim.)
  const approved = Number.isFinite(approvedRating)
    ? { skillSystem: asSystem(row.approved_system), rating: approvedRating, ...(row.status === 'approved' && row.link ? { link: row.link } : {}) } : undefined;
  const open = row.status === 'needs_link' || row.status === 'pending' || row.status === 'declined';
  const { ratingClaim: _c, ratingApproved: _a, ...profile } = user.profile;
  if (!open || !Number.isFinite(rating)) return { ...user, profile: { ...profile, ...(approved ? { ratingApproved: approved } : {}) } };
  return {
    ...user,
    profile: {
      ...profile,
      skillSystem: asSystem(row.system),
      rating,
      ratingClaim: { status: row.status as 'needs_link' | 'pending' | 'declined', ...(row.link ? { link: row.link } : {}), ...(row.note ? { note: row.note } : {}) },
      ...(approved ? { ratingApproved: approved } : {}),
    },
  };
}
/**
 * player_streaks (migration 134): each streak of 3 days or more whose last
 * day is recent enough that it may still be running somewhere, by person.
 * Only the number and that day: the sessions and posts behind it stay with
 * their owner. The database leaves out private accounts you do not follow
 * and anyone you are blocked with. Undefined on a database without it (or
 * when it could not be read): then nobody else's flame shows.
 */
async function fetchStreaks(): Promise<Map<ID, PublicStreak> | undefined> {
  if (missingThisSession.has('player_streaks')) return undefined;
  try {
    // Two days back, in UTC: wide enough for yesterday on any phone's clock; each phone then applies its own today.
    const since = new Date(Date.now() - 2 * 86_400_000).toISOString().slice(0, 10);
    const { data, error } = await allRows<{ user_id: string; days: number; through_day: string | null }>((from, to) =>
      need().from('player_streaks').select('user_id, days, through_day').gte('days', STREAK_FLAME_FROM).gte('through_day', since).range(from, to), 5000);
    if (error) {
      if (missingTable(error as { code?: string; message: string })) missingThisSession.add('player_streaks');
      return undefined;
    }
    const streaks = new Map<ID, PublicStreak>();
    for (const row of data) {
      if (typeof row?.user_id === 'string' && typeof row.days === 'number' && typeof row.through_day === 'string') {
        streaks.set(row.user_id, { days: row.days, through: row.through_day.slice(0, 10) });
      }
    }
    return streaks;
  } catch {
    return undefined;
  }
}
/** A player with the streak they put up, when there is one. */
const withStreak = (user: User, streaks: Map<ID, PublicStreak> | undefined): User => {
  const streak = streaks?.get(user.id);
  return streak ? { ...user, streak } : user;
};
/** The server's list with only what was changed here (`mine` against each of `before`) added or taken off; the rest stays as it is there. */
function withListChanges(theirs: ID[], mine: ID[], before: ID[][]): ID[] {
  const changed = (id: ID) => before.some((b) => b.includes(id) !== mine.includes(id));
  const next = [...theirs.filter((id) => !changed(id) || mine.includes(id)), ...mine.filter((id) => changed(id) && !theirs.includes(id))];
  // The very ones that are here: in the order they stand here, so one an Undo put back in its place is there at the next open too.
  const all = new Set(next);
  return all.size === mine.length && mine.every((id) => all.has(id)) ? mine : next;
}
/** The same for a list of things with their own ids (your goals, your limits): one changed here is as it is here. */
function withItemChanges<T extends { id: ID }>(theirs: T[], mine: T[], before: T[][]): T[] {
  const find = (list: T[], id: ID) => list.find((x) => x.id === id);
  const changed = (id: ID) => before.some((b) => JSON.stringify(find(mine, id)) !== JSON.stringify(find(b, id)));
  const next = [...theirs.flatMap((t) => (changed(t.id) ? find(mine, t.id) ?? [] : t)), ...mine.filter((m) => changed(m.id) && !find(theirs, m.id))];
  // (In the order they stand here when they are the very ones, as above: one an Undo put back keeps its place.)
  return next.length === mine.length && mine.every((m) => find(next, m.id)) ? mine.map((m) => find(next, m.id)!) : next;
}
/**
 * Every row of a read, fetched 1,000 at a time (the most the database hands
 * back at once) until there are no more, up to `cap` rows.
 */
async function allRows<T>(page: (from: number, to: number) => PromiseLike<{ data: unknown; error: unknown }>, cap = 20000): Promise<{ data: T[]; error: unknown }> {
  const out: T[] = [];
  for (let from = 0; from < cap; from += 1000) {
    const { data, error } = await page(from, from + 999);
    if (error) return { data: out, error };
    const rows = (data ?? []) as T[];
    out.push(...rows);
    if (rows.length < 1000) break;
  }
  return { data: out, error: null };
}
/**
 * The same for a list known to be long (`about`: how long it was last time): its pages side by side, as many as it was
 * long, or two and then more each time more are needed, so many thousands are a few waits rather than one for every thousand.
 */
async function allRowsAtOnce<T>(page: (from: number, to: number) => PromiseLike<{ data: unknown; error: unknown }>, about: number, cap = 20000): Promise<{ data: T[]; error: unknown }> {
  const out: T[] = [];
  for (let from = 0, pages = Math.max(2, Math.floor(about / 1000) + 1), next = 2; from < cap; from += pages * 1000, pages = next, next *= 2) {
    const at = from;
    const got = await Promise.all(Array.from({ length: Math.min(pages, Math.ceil((cap - at) / 1000)) }, (_, i) => page(at + i * 1000, at + i * 1000 + 999)));
    for (const { data, error } of got) {
      if (error) return { data: out, error };
      const rows = (data ?? []) as T[];
      out.push(...rows);
      if (rows.length < 1000) return { data: out, error: null };
    }
  }
  return { data: out, error: null };
}
/**
 * How long the two longest lists were at the last load on this device (every player, the open hits), so the next one asks
 * for all of them at once. Only ever a guess: whatever it leaves out is asked for after.
 */
const SIZES_KEY = 'courtside-load-sizes';
let sizes: { people: number; hits: number } | null = null;
async function lastSizes(): Promise<{ people: number; hits: number }> {
  if (sizes) return sizes;
  try {
    const kept = JSON.parse((await AsyncStorage.getItem(SIZES_KEY)) ?? '{}') as { people?: unknown; hits?: unknown };
    // (Not known yet, on a new phone: the hits are taken for many, so a first open never waits for yours after theirs.)
    sizes ??= { people: Number(kept.people) || 0, hits: kept.hits === undefined ? HITS_CAP : Number(kept.hits) || 0 };
  } catch { sizes ??= { people: 0, hits: HITS_CAP }; }
  return sizes;
}
function keepSizes(now: { people?: number; hits?: number }): void {
  const next = { people: now.people ?? sizes?.people ?? 0, hits: now.hits ?? sizes?.hits ?? 0 };
  if (sizes && sizes.people === next.people && sizes.hits === next.hits) return;
  sizes = next;
  void AsyncStorage.setItem(SIZES_KEY, JSON.stringify(next)).catch(() => undefined);
}
/**
 * A moment some way back, rounded down to the hour (or `minutes`), for a question asked at every open. In a browser each
 * new address costs a trip of its own to be allowed, and one with the moment it was asked in it is new every time.
 */
const roundly = (at: number, minutes = 60): string => new Date(Math.floor(at / (minutes * 60_000)) * minutes * 60_000).toISOString();

/**
 * Whether a channel's own word says the database's changes are coming now. SUBSCRIBED can be said a moment before they
 * are, so a list that catches up then does it once more here: what was written in between is in neither.
 */
const listeningNow = (said: unknown) => {
  const s = said as { extension?: string; status?: string } | null;
  return s?.extension === 'postgres_changes' && s.status === 'ok';
};

/** The messages you deleted for yourself, all of them. */
const myHiddenMessages = (me: ID) => allRows<{ message_id: string }>((from, to) => need().from('hidden_messages').select('message_id').eq('user_id', me).order('message_id').range(from, to));

/**
 * Something the opening load can do without, asked by calling one of the database's functions, which the limit on reads
 * leaves alone (lib/supabase): with no answer by then it counts as not read, rather than holding up everything else.
 */
function inTime<T>(ask: PromiseLike<T | undefined>): Promise<T | undefined> {
  return new Promise((resolve) => {
    const t = setTimeout(() => resolve(undefined), READ_LIMIT_MS);
    const done = (got: T | undefined) => { clearTimeout(t); resolve(got); };
    ask.then(done, () => done(undefined));
  });
}

/** Notifications on open, the newest this many of the last month; older ones a page at a time (fetchOlderNotifications). */
export const FIRST_NOTES = 600;
const OLDER_NOTES = 200;
/** Coach questions on open, the newest this many; a coach's come with every older one still waiting too. */
export const FIRST_COACH_QUESTIONS = 200;
/** Tips on open, the newest this many. */
export const FIRST_TIPS = 300;
/** How many of the newest a coach's inbox asks for again as it comes into view (fetchNewestCoachQuestions). */
const COACH_QUESTIONS_AGAIN = 60;
/** The open-hits list: the first this many by start time, anywhere. */
const HITS_CAP = 100;
/** Open hits are the ones from an hour ago on. Asked for from a round moment (roundly), and the few that are older by minutes left out here. */
const HIT_KEPT_MS = 3_600_000;
const hitsFrom = () => roundly(Date.now() - HIT_KEPT_MS, 10);
const stillOpen = (h: HitRequest) => Date.parse(h.startsAt) >= Date.now() - HIT_KEPT_MS;
const openHitsQuery = () => need().from('hit_requests').select('*, hit_joins(user_id)').eq('cancelled', false).gte('starts_at', hitsFrom()).order('starts_at', { ascending: true }).limit(HITS_CAP);
/**
 * Your own open hits, however far ahead: the ones you posted, joined, or were invited to. Three small questions side by
 * side, each found by who you are. Null when one could not be read.
 */
async function fetchOwnHits(me: ID): Promise<HitRequest[] | null> {
  const db = need();
  const from = hitsFrom();
  const under = 'hit:hit_requests!inner(*, hit_joins(user_id))';
  const [posted, joined, invited] = await Promise.all([
    db.from('hit_requests').select('*, hit_joins(user_id)').eq('author_id', me).eq('cancelled', false).gte('starts_at', from).order('starts_at', { ascending: true }).limit(100),
    db.from('hit_joins').select(under).eq('user_id', me).eq('hit.cancelled', false).gte('hit.starts_at', from).limit(100),
    db.from('hit_invites').select(under).eq('user_id', me).eq('hit.cancelled', false).gte('hit.starts_at', from).limit(100),
  ]);
  if (posted.error || joined.error) return null;
  // (No invites on a database before them: there are none to add.)
  const rows = [...(posted.data as HitRow[]), ...[...(joined.data ?? []), ...(invited.error ? [] : invited.data ?? [])].flatMap((r) => { const { hit } = r as unknown as { hit: HitRow | null }; return hit ? [hit] : []; })];
  return [...new Map(rows.map((r) => [r.id, toHit(r)])).values()];
}
/**
 * A full open-hits list can cut off your own hits further ahead (and ones you
 * joined or were invited to): those are asked for on their own and added, so
 * they never drop off Find Players, the map or Your hit. `own`: already asked
 * for alongside the list, as it was full the last time.
 */
async function withMyHits(rows: HitRow[], me: ID | null | undefined, own?: Promise<HitRequest[] | null>): Promise<HitRequest[]> {
  const hits = rows.map(toHit).filter(stillOpen);
  if (rows.length < HITS_CAP || !me || !UUID_RE.test(me)) return hits;
  try {
    const mine = await (own ?? fetchOwnHits(me));
    if (!mine?.length) return hits;
    const have = new Set(hits.map((h) => h.id));
    const extra = mine.filter((h) => !have.has(h.id) && stillOpen(h));
    return extra.length ? [...hits, ...extra].sort((a, b) => a.startsAt.localeCompare(b.startsAt)) : hits;
  } catch {
    return hits;
  }
}
/** The open-hits list asked for, and yours beside it when the last one was full (withMyHits). */
async function fetchOpenHits(me: ID | null | undefined): Promise<{ rows: HitRow[] | undefined; hits: () => Promise<HitRequest[]>; error: unknown }> {
  const own = (await lastSizes()).hits >= HITS_CAP && me && UUID_RE.test(me) ? fetchOwnHits(me).catch(() => null) : undefined;
  const read = await openHitsQuery();
  const rows = partOf<HitRow>(read);
  if (rows) keepSizes({ hits: rows.length });
  return { rows, hits: async () => withGroups(await withMyHits(rows ?? [], me, own)), error: read.error };
}

/** How many messages of a chat come at a time: on open, and each time you scroll up for more. */
export const MESSAGE_PAGE = 40;

/** How much of the account a load asks for, and what it may show on the way. */
export interface LoadHow {
  /**
   * Told once, when everything but the chats and the list of every player is in, so the first page can show on it: with
   * whoever is in it, asked for by name if the whole list is still coming. Never told when the rest is in just as soon.
   * What it returns is waited for before the rest is worked out, so that page is drawn first.
   */
  first?: (data: LoadedData) => Promise<void>;
  /**
   * A refresh of what is here already (a pull, coming back after a while), not an opening: everything that is small, the
   * newest threads, and whoever joined since `since`. Not the list of every player (only who is private, suspended or up
   * for a hit now), and not the chats, which catch up by themselves with what is new in them. `known`: the people held.
   */
  light?: { since: string; known: ReadonlySet<ID> };
}
/**
 * The threads a refresh reads again (LoadHow.light); the ones before them are here already. And the ones the first page
 * waits for on an opening: the rest of the first load's, with all their replies, come with the chats.
 */
export const LIGHT_THREADS = 40;

/** Everyone these are by, or with. */
function peopleIn(rows: { posts: FullPostRow[]; stories: StoryRow[]; hits: HitRequest[]; notes: NotificationRow[]; threads: ThreadRow[]; asks: { requester_id: string; target_id: string }[]; coaches: { userId: ID }[]; coachThreads: CoachQuestionRow[]; bookings: CoachingRequestRow[] }): ID[] {
  const out = new Set<ID>();
  for (const p of rows.posts) {
    out.add(p.author_id);
    const more = postOf(p);
    more.taggedUserIds?.forEach((id) => out.add(id));
    more.session?.with?.forEach((w) => out.add(w.id));
  }
  for (const x of rows.stories) out.add(x.author_id);
  for (const h of rows.hits) { out.add(h.authorId); h.joinedIds.forEach((id) => out.add(id)); }
  for (const n of rows.notes) out.add(n.actor_id);
  for (const q of rows.threads.slice(0, LIGHT_THREADS)) out.add(q.author_id);
  for (const r of rows.asks) { out.add(r.requester_id); out.add(r.target_id); }
  for (const c of rows.coaches) out.add(c.userId);
  for (const q of rows.coachThreads.slice(0, LIGHT_THREADS)) out.add(q.author_id);
  for (const b of rows.bookings) { out.add(b.user_id); if (b.coach_user_id) out.add(b.coach_user_id); }
  return [...out].filter((id) => UUID_RE.test(id));
}
/** These people's rows, a hundred to a question, side by side. */
async function peopleByName(ids: ID[]): Promise<ProfileRow[]> {
  const got = await Promise.all(Array.from({ length: Math.ceil(ids.length / 100) }, (_, i) => need().from('profiles').select(PROFILE_COLUMNS).in('id', ids.slice(i * 100, i * 100 + 100))));
  return got.flatMap((r) => { if (r.error) throw r.error; return (r.data ?? []) as unknown as ProfileRow[]; });
}

/** Everything the signed-in player needs on open (or, `light`, what may have changed since), asked for side by side. */
export async function fetchRemote(me: ID, how: LoadHow = {}): Promise<LoadedData> {
  const db = need();
  const { light } = how;
  // Hits are asked for with their likes and comments; on a database that has
  // not had those tables added yet the request is refused, so it falls back
  // to the plain shape rather than taking the whole load down with it — that
  // is what left people re-doing the quiz: their profile never arrived.
  const storiesFull = db.from('stories').select('*, story_views(user_id), story_likes(user_id), story_comments(*, story_comment_likes(user_id))').order('created_at', { ascending: false }).limit(40);
  const storiesPlain = () => db.from('stories').select('*, story_views(user_id)').order('created_at', { ascending: false }).limit(40);
  // Coaches load alongside everything else rather than after it: one round
  // trip to the server fewer on every open. A failure leaves the coaches already here.
  const coachingLoad = fetchCoaching(me).catch((): Awaited<ReturnType<typeof fetchCoaching>> => ({}));
  // Direct messages: every chat, each with only its newest messages (older
  // ones load as you scroll up in the chat), the way Instagram does it. A
  // database without the tables yet just gives none; one without each
  // member's role (migration 54) is asked again without it.
  const chatList = (members: string) => db.from('conversations').select(`*, ${members}, messages(*)`)
    .order('updated_at', { ascending: false })
    .order('created_at', { referencedTable: 'messages', ascending: false })
    .limit(MESSAGE_PAGE, { referencedTable: 'messages' });
  const readChats = async () => {
    const withHits = await chatList(MEMBERS_AND_HITS);
    if (!withHits.error || withHits.status === 0) return withHits;
    const now = await chatList(MEMBERS_NOW);
    // (No answer at all says nothing about what the database has: asking again in older words would only wait as long again.)
    if (!now.error || now.status === 0) return now;
    const before141 = await chatList(MEMBERS_BEFORE_141);
    return before141.error ? chatList(MEMBERS_BEFORE_54) : before141;
  };
  // Whether this server tags players on sessions (migration 62), asked alongside
  // everything else so it is known before any post is read: until it is, the
  // names on posts' session stats are not shown (see trustedSession).
  const tagsProbe: PromiseLike<boolean | null> = tagsKnownHere ? Promise.resolve(true)
    : db.from('session_tags').select('id').limit(0).then(({ error }) => { const ready = readinessOf(error); if (ready) tagsKnownHere = true; return ready; }, () => null);
  // Who has blocked you (migration 118), so search leaves them out the way it
  // leaves out people you blocked. A database without it (or a failed ask)
  // gives undefined, and search works as it always has. Only the standard
  // app does this: their profile row still reaches you (see useFindable).
  const blockedMeLoad = missingThisSession.has('blocked_me') ? Promise.resolve(undefined)
    : inTime(db.rpc('blocked_me').then(({ data, error }) => {
      if (error && missingFunction(error)) missingThisSession.add('blocked_me');
      return error || !Array.isArray(data) ? undefined : blockedMeIdsOf(data);
    }, () => undefined));
  // Your own town position, the only one the app uses (map, distances):
  // my_city_at() (migration 118); on a database without it, your own row.
  // Undefined when it could not be read: then the app goes by the town's name.
  type CityAt = { city_lat: number | null; city_lng: number | null };
  const ownRow = async (): Promise<CityAt | undefined> => {
    try {
      const { data, error } = await db.from('profiles').select('city_lat, city_lng').eq('id', me).maybeSingle();
      return error || !data ? undefined : (data as CityAt);
    } catch {
      return undefined;
    }
  };
  // Tournament plans you may see (migration 123): yours, and those of people
  // you follow who follow you back.
  const plansLoad = light ? Promise.resolve(undefined) : inTime(fetchPlans());
  const cityLoad = inTime((async (): Promise<CityAt | undefined> => {
    if (missingThisSession.has('my_city_at')) return ownRow();
    try {
      const { data, error } = await db.rpc('my_city_at');
      if (error && missingFunction(error)) { missingThisSession.add('my_city_at'); return ownRow(); }
      const row: unknown = Array.isArray(data) ? data[0] : data;
      if (error || !row || typeof row !== 'object') return undefined;
      const { lat, lng } = row as { lat?: unknown; lng?: unknown };
      return { city_lat: typeof lat === 'number' ? lat : null, city_lng: typeof lng === 'number' ? lng : null };
    } catch {
      return undefined;
    }
  })());
  // Streaks of 3 days or more that may still be running (migration 134), for
  // the flame beside names: only the number and its last day ever come.
  const streaksLoad = light ? Promise.resolve(undefined) : fetchStreaks();
  // Your own rating check (migration 241): the number you gave while it waits, which only you see.
  const ownCheckLoad = fetchOwnRatingCheck(me);
  // Comments your Hidden words hid on what you posted (migration 117), read before any comment is mapped.
  const commentHolds = refreshHeld(me);
  // Messages your Hidden words hid (migration 117), newest first: none on a database without them.
  const readHeld = () => db.from('message_word_holds').select('message_id').order('held_at', { ascending: false }).limit(1000)
    .then(({ data, error }) => (error ? [] : ((data ?? []) as { message_id: string }[]).map((r) => r.message_id)), () => [] as string[]);
  // Your own row on its own: the first page never waits for the list of everybody to know who you are.
  const ownRowLoad = db.from('profiles').select(PROFILE_COLUMNS).eq('id', me).maybeSingle();
  // The first page's own questions before the big ones, so they are answered first where the server takes them in turn.
  const smallLoad = Promise.all([
    db.from('posts').select(POST_SELECT).order('created_at', { ascending: false }).limit(POST_PAGE),
    // Hits still ahead (or just started), with who is in, and yours further on.
    fetchOpenHits(me),
    storiesFull,
    // Only the follows that involve you: who you follow, and who follows you.
    allRows<Edge>((from, to) => db.from('follows').select('follower_id, following_id').or(`follower_id.eq.${me},following_id.eq.${me}`).order('follower_id').order('following_id').range(from, to)),
    // Only the ones that involve you come back; a database without the table yet just gives none.
    db.from('follow_requests').select('requester_id, target_id, created_at'),
    // Threads and coach questions, each with its own newest replies (all of
    // them load when the thread is opened), so no app-wide cap cuts replies off.
    newestThreads().limit(light || how.first ? LIGHT_THREADS : FIRST_THREADS),
    db.from('coach_questions').select('*, coach_replies(*)').order('created_at', { ascending: false }).limit(FIRST_COACH_QUESTIONS)
      .order('created_at', { referencedTable: 'coach_replies', ascending: false })
      .limit(100, { referencedTable: 'coach_replies' }),
    db.from('coaching_requests').select('*').order('created_at', { ascending: false }),
    // The last month of notifications, so the screen can show this week and the weeks before it.
    db.from('notifications').select('*').gte('created_at', roundly(Date.now() - 31 * 86_400_000)).order('created_at', { ascending: false }).limit(FIRST_NOTES),
    db.from('user_state').select('*').eq('user_id', me).maybeSingle(),
    db.from('tips').select('*').order('created_at', { ascending: false }).limit(FIRST_TIPS),
    // Your own coach application, so the form can show where it stands.
    db.from('coach_applications').select('*').eq('user_id', me).order('created_at', { ascending: false }).limit(3),
    // Your practice log for the last year and a bit: enough for streaks and totals.
    db.from('practice_sessions').select('*').eq('user_id', me).gte('day', new Date(Date.now() - 400 * 86_400_000).toISOString().slice(0, 10)).order('day', { ascending: false }).limit(1000),
    // Polls and your own votes in them, asked for on their own so a database without them (migration 41) loses nothing else.
    db.from('polls').select('question_id, options, counts').order('created_at', { ascending: false }).limit(300),
    db.from('poll_votes').select('question_id, option').eq('user_id', me),
    // Tennis sessions your tracker picked up (migration 58; none without it).
    activitiesQuery(me),
    // Who was invited to the invite-first hits you can see (migration 76; none without it).
    hitInvitesQuery(),
    ownRowLoad,
  ]);
  // Every profile, in chunks, so nobody is left out past the first 1,000:
  // the named columns, never anyone's town position (see PROFILE_COLUMNS).
  // A database older than one of them is read whole, as before.
  const everyone = light ? null : (async () => {
    const page = (columns: string) => (from: number, to: number) => db.from('profiles').select(columns).order('created_at', { ascending: true }).order('id').range(from, to);
    const about = (await lastSizes()).people;
    const named = await allRowsAtOnce<ProfileRow>(page(PROFILE_COLUMNS), about);
    const got = missingColumn(named.error) ? await allRowsAtOnce<ProfileRow>(page('*'), about) : named;
    if (got.error) throw got.error;
    keepSizes({ people: got.data.length });
    return got.data;
  })();
  // (Waited for below, after the small ones: failing before then is not a failure nobody heard.)
  let everyoneIn = false;
  everyone?.then(() => { everyoneIn = true; }, () => undefined);
  // Who is private, suspended or up for a hit now, and whoever joined since: a refresh's part of the list of everybody.
  const standingLoad = light ? allRows<{ id: string; is_private: boolean | null; suspended_at: string | null; open_to_hit_until: string | null }>((from, to) => db.from('profiles')
    .select('id, is_private, suspended_at, open_to_hit_until')
    .or(`is_private.is.true,suspended_at.not.is.null,open_to_hit_until.gt.${roundly(Date.now())}`).order('id').range(from, to)) : null;
  const joinedLoad = light ? db.from('profiles').select(PROFILE_COLUMNS).gt('created_at', light.since).order('created_at').limit(500) : null;
  const chatsLoad = light ? null : Promise.all([
    readChats(),
    // Messages you deleted for yourself; a database without the table yet just gives none.
    myHiddenMessages(me),
    // Which chats you muted: only your own rows come back (migration 54; none without it).
    db.from('conversation_prefs').select('*'),
    readHeld(),
  ]);
  chatsLoad?.catch(() => undefined);
  const threadsLeft = how.first && !light ? newestThreads().range(LIGHT_THREADS, FIRST_THREADS - 1).then((read) => read, () => null) : null;
  const [posts, hitsRead, storiesTry, follows, requests, qs, cqs, creqs, notes, ustate, tipRows, applicationRows, sessionRows, pollRows, myPollVotes, activityRows, hitInviteRows, ownRead] = await smallLoad;
  const coaching = await coachingLoad;
  // (A part that could not be read is undefined from here on; see LoadedData.)
  const threadRows = partOf<QuestionRow & { answers?: AnswerRow[] }>(qs);
  const coachThreadRows = partOf<CoachQuestionRow & { coach_replies?: CoachReplyRow[] }>(cqs);
  const requestRows = partOf<{ requester_id: string; target_id: string; created_at: string }>(requests);
  const bookingRows = partOf<CoachingRequestRow>(creqs);
  const noteRows = partOf<NotificationRow>(notes);
  const tipList = partOf<TipRow>(tipRows);
  const applications = partOf<CoachApplicationRow>(applicationRows);
  const logRows = partOf<SessionRow>(sessionRows);
  const workouts = partOf<ActivityRow>(activityRows);
  const tagsReady = await tagsProbe;
  const blockedMeIds = await blockedMeLoad;
  const ownCity = await cityLoad;
  const plans = await plansLoad;
  const streaks = await streaksLoad;
  const ownCheck = await ownCheckLoad;
  setSessionTagNamesLive(tagsReady);
  if (qs.error) console.warn('[remote] community tables missing; run the pending migrations', qs.error.message);
  const byTime = <T extends { created_at: string }>(a: T, b: T) => (a.created_at < b.created_at ? -1 : a.created_at > b.created_at ? 1 : 0);
  const questionRows = threadRows ?? [];
  await replyCounts(questionRows);
  const answerRows = questionRows.flatMap((q) => q.answers ?? []).sort(byTime);
  let coachQuestionRows = coachThreadRows ?? [];
  // A coach answers the ones nobody has: any older than the newest page are asked for on their own, so they are seen and counted.
  if (coachQuestionRows.length === FIRST_COACH_QUESTIONS && (ownRead.data as ProfileRow | null)?.is_coach) {
    const before = coachQuestionRows[coachQuestionRows.length - 1].created_at;
    const waiting = await allRows<CoachQuestionRow & { coach_replies?: CoachReplyRow[] }>((from, to) => db.from('coach_questions').select('*, coach_replies(*)').is('coach_replies', null)
      .eq('resolved', false).lt('created_at', before).order('created_at', { ascending: false }).order('id').range(from, to), 2000);
    coachQuestionRows = [...coachQuestionRows, ...waiting.data];
  }
  const replyRows = coachQuestionRows.flatMap((q) => q.coach_replies ?? []).sort(byTime);
  if (requests.error) console.warn('[remote] follow requests table missing; run the pending migrations', requests.error.message);
  const stories = storiesTry.error && storiesTry.status !== 0 ? await storiesPlain() : storiesTry;
  if (storiesTry.error) console.warn('[remote] hit likes/comments tables missing; run the pending migrations', storiesTry.error.message);
  for (const result of [posts, stories, follows]) if (result.error) throw result.error;
  await commentHolds;

  // A post or Instant an admin took down comes only to its author and to
  // admins (the database decides), marked: the feeds leave it out, and its
  // author sees it on their own pages as removed, with the reason.
  const postRows = (posts.data ?? []) as FullPostRow[];
  await wholeCounts(postRows, me);
  const storyRows = (stories.data ?? []) as StoryRow[];
  const ownState = (ustate.data ?? null) as UserStateRow | null;
  // A new Apple or Google account has no settings row until its age check,
  // so whether the database has "Let people find me from their contacts"
  // (migration 89) is asked on its own: the switch shows from the first visit.
  // The same for the "Players joining near you" switch (migration 146), asked alongside.
  const hasColumn = (column: string) => db.from('user_state').select(column).limit(0).then(({ error }) => !error, () => false);
  const [contactsFindableReady, alertSwitchesReady] = ustate.data || ustate.error ? [false, false]
    : await Promise.all([hasColumn('contacts_findable'), hasColumn('push_joined')]);
  const hitList = hitsRead.rows && await hitsRead.hits();
  // Tournament plans (where and when someone will play) are only for
  // themselves and friends who follow each other, whoever they are. Since
  // migration 123 they live in each owner's settings row: yours comes with
  // your settings, the rest from tournament_plans(). On a database before
  // it, the profile rows still carry everyone's, so the app keeps only the
  // same people's.
  const iFollow = new Set<string>();
  const followMe = new Set<string>();
  for (const edge of (follows.data ?? []) as Edge[]) {
    if (edge.follower_id === me) iFollow.add(edge.following_id);
    if (edge.following_id === me) followMe.add(edge.follower_id);
  }
  const ownPlans = Array.isArray(ownState?.private_profile?.tournaments) ? tournamentsOf(ownState!.private_profile!.tournaments) : undefined;
  const plansFor = (row: ProfileRow): TournamentEntry[] => {
    if (row.id === me) return ownPlans ?? plans?.get(me) ?? tournamentsOf(row.profile?.tournaments);
    // (A refresh asks for nobody's plans: whoever is here keeps the ones they have, mergeRemote.)
    if (light) return [];
    if (plans) return plans.get(row.id) ?? [];
    return iFollow.has(row.id) && followMe.has(row.id) ? tournamentsOf(row.profile?.tournaments) : [];
  };
  const withPlans = (row: ProfileRow): ProfileRow => ({ ...row, profile: { ...(row.profile ?? {}), tournaments: plansFor(row) } });
  /** The follows, who they make up, and the people with them counted: from the rows of everybody, or of only the people named. */
  const withPeople = async (profileRows: ProfileRow[]): Promise<Pick<LoadedData, 'users' | 'followingIds' | 'followEdges' | 'agesOnProfiles'>> => {
    // A database without its own follow counts (migration 22) needs every
    // follow to count them, as the app used to: fetch them all in that case.
    // (A refresh with nobody in it says nothing of which database this is: only a whole load may ask for them all.)
    const keepsCounts = !!light || (profileRows.length > 0 && typeof profileRows[0].followers_count === 'number');
    const edges = keepsCounts
      ? follows.data
      : (await allRows<Edge>((from, to) => db.from('follows').select('follower_id, following_id').order('follower_id').order('following_id').range(from, to))).data;
    const followers = new Map<string, number>();
    const following = new Map<string, number>();
    for (const edge of edges) {
      followers.set(edge.following_id, (followers.get(edge.following_id) ?? 0) + 1);
      following.set(edge.follower_id, (following.get(edge.follower_id) ?? 0) + 1);
    }
    // Your own age: from your settings row, the only place it is since
    // migration 64; before that, from your profile row like everyone's.
    const ownAge = ownState?.age_group ?? profileRows.find((row) => row.id === me)?.age_group ?? null;
    return {
      // Which database this is: a profile row has an age_group column only before 64.
      agesOnProfiles: profileRows.some((row) => 'age_group' in row),
      // Your own "up for a hit" when it is kept privately (migration 78: not a known adult) comes from your settings row.
      // And how far you'd like to go for a hit (migration 120), kept only in that row too.
      // Nobody else's town position is read (PROFILE_COLUMNS); yours comes on its own (cityLoad).
      users: profileRows.map((row) => {
        const user = withStreak(toUser(withPlans(row.id === me
          ? { ...row, ...(ownCity ?? {}), age_group: ownAge, open_to_hit_until: row.open_to_hit_until ?? ownState?.open_to_hit_until ?? null, open_to_hit_miles: ownState?.open_to_hit_miles ?? null }
          : { ...row, city_lat: null, city_lng: null }), followers.get(row.id) ?? 0, following.get(row.id) ?? 0), streaks);
        if (row.id !== me) return user;
        // Skipped the birthday (migration 162): the app does not ask again, on any phone.
        // And your own rating while it waits for its check (migration 241).
        return withOwnCheck(ownState?.age_skipped_at ? { ...user, birthdaySkipped: true } : user, ownCheck);
      }),
      followingIds: edges.filter((e) => e.follower_id === me).map((e) => e.following_id),
      followEdges: edges.map((e) => ({ followerId: e.follower_id, followingId: e.following_id })),
    };
  };
  const byThread = under(answerRows, (a) => a.question_id);
  // All but the people and the chats: the same for the first page and for the whole load after it, so what is on screen
  // already is not drawn again when the rest lands.
  const small = {
    ...(contactsFindableReady ? { contactsFindableReady: true } : {}),
    ...(alertSwitchesReady ? { alertSwitchesReady: true } : {}),
    posts: postRows.map(toPost),
    comments: [
      ...postRows.flatMap((row) => (row.comments ?? []).map(toComment)),
      ...storyRows.flatMap((row) => (row.story_comments ?? []).map(toStoryComment)),
    ],
    stories: storyRows.map(toStory),
    ...(stories === storiesTry ? null : { storyCommentsMissed: true as const }),
    savedPostIds: postRows.filter((row) => (row.post_saves ?? []).some((s) => s.user_id === me)).map((row) => row.id),
    followRequests: requestRows?.map((r) => ({ fromId: r.requester_id, toId: r.target_id, createdAt: r.created_at })),
    ...(!partOf(pollRows) || !partOf(myPollVotes) ? { pollsMissed: true as const } : {}),
    questions: threadRows && withPolls(questionRows.map((r) => toQuestion(r, byThread.get(r.id) ?? [])), (pollRows.data ?? []) as PollRow[], (myPollVotes.data ?? []) as { question_id: string; option: number }[]),
    answers: threadRows && answerRows.map(toAnswer),
    coachQuestions: coachThreadRows && coachQuestionRows.map((r) => toCoachQuestion(r, replyRows)),
    coachReplies: coachThreadRows && replyRows.map(toCoachReply),
    coachingRequests: bookingRows?.map(toCoachingRequest),
    notifications: noteRows?.map(toNotification),
    userState: ustate.data ? toUserState(ustate.data as UserStateRow) : null,
    tips: tipList?.map(toTip),
    coachApplications: applications?.map(toCoachApplication),
    sessions: logRows?.map(toSession),
    hitRequests: hitList && withInvites(hitList, hitInviteRows.error ? null : (hitInviteRows.data as { hit_id: string; user_id: string }[])),
    activities: workouts?.map(toActivity),
    ...(tagsReady === null ? {} : { sessionTagsReady: tagsReady }),
    ...(blockedMeIds ? { blockedMeIds } : {}),
    ...(ustate.error ? { userStateFailed: true } : {}),
    ...coaching,
  };
  const self = (ownRead.data as unknown as ProfileRow | null) ?? null;
  const shownIn = () => peopleIn({ posts: postRows, stories: storyRows, hits: small.hitRequests ?? [], notes: noteRows ?? [], threads: questionRows, asks: requestRows ?? [], coaches: small.coaches ?? [], coachThreads: coachQuestionRows, bookings: bookingRows ?? [] });
  if (light) {
    // Whoever is new here comes before what they did shows; the rest are here already, as they were last read.
    const joined = ((joinedLoad && (await joinedLoad).data) ?? []) as unknown as ProfileRow[];
    const have = new Set([me, ...joined.map((r) => r.id)]);
    const shown = shownIn().filter((id) => !have.has(id));
    const strangers = shown.filter((id) => !light.known.has(id));
    const met = strangers.length ? await peopleByName(strangers).catch(() => [] as ProfileRow[]) : [];
    const standing = standingLoad && await standingLoad;
    return {
      ...small, ...(await withPeople([...(self ? [self] : []), ...joined, ...met])), peoplePartial: true, peopleShown: shown.filter((id) => light.known.has(id)),
      // (All of them or nothing: with some missing, who is not in it says nothing.)
      ...(standing && !standing.error ? { standing: new Map(standing.data
        .map((r) => [r.id, { isPrivate: !!r.is_private, suspended: !!r.suspended_at, openToHitUntil: r.open_to_hit_until ?? undefined }])) } : {}),
    };
  }
  // (Everybody made into players once, though the first part had them too: with a few thousand that is work to see.)
  let made: { rows: ProfileRow[]; people: ReturnType<typeof withPeople> } | null = null;
  const peopleOf = (rows: ProfileRow[]) => {
    if (made?.rows !== rows) made = { rows, people: withPeople(rows) };
    return made.people;
  };
  let whole = false;
  let shown: Promise<void> | undefined;
  if (how.first && self) {
    void (async () => {
      const never = () => new Promise<never>(() => undefined);
      const all = everyone!.then((rows) => ({ rows, some: false }), never);
      // Whichever is in first: everybody, or just the people the first page is about.
      const { rows, some } = await (everyoneIn ? all : Promise.race([
        all,
        peopleByName(shownIn().filter((id) => id !== me)).then((got) => ({ rows: [self, ...got], some: true }), never),
      ]));
      const people = await peopleOf(rows);
      if (!whole) shown = how.first!({ ...small, ...people, ...(some ? { peoplePartial: true as const } : {}) }).catch(() => undefined);
    })().catch(() => undefined);
  }
  const [profileRows, [convs, hiddenRows, prefRows, heldIds]] = await Promise.all([everyone!, chatsLoad!]);
  whole = true;
  await shown;
  const chatRows = partOf<ConversationRow>(convs);
  if (convs.error) console.warn('[remote] messages tables missing; run the pending migrations', convs.error.message);
  const hidden = new Set(hiddenRows.data.map((r) => r.message_id));
  const convRows = chatRows ?? [];
  const messageRows = convRows.flatMap((c) => c.messages ?? []).filter((m) => !hidden.has(m.id)).sort(byTime);
  const heldMessages = new Set(heldIds);
  // The rest of the threads, after the ones the first page had. Not read, they are all left out, as any part is.
  const older = threadsLeft && threadRows ? await threadsLeft : null;
  const olderRows = older ? partOf<QuestionRow & { answers?: AnswerRow[] }>(older) : undefined;
  const olderThreads = (() => {
    if (!threadsLeft || !threadRows) return null;
    if (!olderRows) return { questions: undefined, answers: undefined };
    // (One posted between the two questions moves the last of the first ones into these: once is enough.)
    const had = new Set(questionRows.map((q) => q.id));
    const rows = olderRows.filter((q) => !had.has(q.id));
    const replies = rows.flatMap((q) => q.answers ?? []).sort(byTime);
    const byOlder = under(replies, (a) => a.question_id);
    return {
      questions: [...small.questions!, ...withPolls(rows.map((r) => toQuestion(r, byOlder.get(r.id) ?? [])), (pollRows.data ?? []) as PollRow[], (myPollVotes.data ?? []) as { question_id: string; option: number }[])],
      answers: [...replies.map(toAnswer), ...small.answers!].sort((a, b) => (a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : 0)),
    };
  })();
  const listed = toConversations(me, convRows, messageRows, toMutes(prefRows.error ? [] : prefRows.data), heldMessages);
  const dm = heldMessages.size ? { ...listed, messages: listed.messages.map((m) => (heldMessages.has(m.id) && m.senderId !== me ? { ...m, hiddenByWords: true } : m)) } : listed;
  const loaded: LoadedData = {
    ...small, ...olderThreads, ...(await peopleOf(profileRows)),
    conversations: chatRows && dm.conversations,
    messages: chatRows && dm.messages,
    ...(!partOf(prefRows) || !partOf(hiddenRows) ? { chatsPartial: true } : {}),
    hiddenMessageIds: [...hidden],
  };
  // Your own profile missing from the list: asked for on its own before the
  // app ever takes you for a new account (see ownProfileRow).
  if (!loaded.users.some((u) => u.id === me)) {
    const own = await ownProfileRow(db, me);
    if (own) throw new ProfileMissedError(loaded, withOwnCheck(toUser(own, 0, 0), ownCheck));
    loaded.noProfileRow = true;
  }
  return loaded;
}

/**
 * Your own profile row, asked for on its own, as you, when the opening load
 * came back without it (owner, Oct 20: "It's making me reinput everything
 * and my account basically got reset" … "for a second it was not, I had to
 * close and reopen"). A load can miss it with nothing going wrong that it
 * can see: while the login is being renewed (an open after an hour or more
 * away) the asks can go out signed out, and signed out every profile reads
 * as none at all, yours included. That used to make an account set up long
 * ago look brand new, and the app sent it to setup.
 *
 * Null only when the server, asked by this very account, says there is no
 * row: a brand-new sign-up whose row is still being made. Throws when it
 * cannot tell (no login on the phone right now, a different one, or the ask
 * itself failing), so the load counts as failed and is tried again, never
 * as a new account.
 */
async function ownProfileRow(db: ReturnType<typeof need>, me: ID): Promise<ProfileRow | null> {
  const { data: { session }, error: sessionError } = await db.auth.getSession();
  if (sessionError || session?.user.id !== me) throw new Error('Couldn’t check your account just now.');
  const named = await db.from('profiles').select(PROFILE_COLUMNS).eq('id', me).maybeSingle();
  const { data, error } = missingColumn(named.error) ? await db.from('profiles').select('*').eq('id', me).maybeSingle() : named;
  if (error) throw error;
  return (data as ProfileRow | null) ?? null;
}

/**
 * The opening load came back without your profile, yet your row is there
 * (see ownProfileRow): the load is tried again. It carries what did come,
 * and your profile read on its own, for the last try to open on.
 */
export class ProfileMissedError extends Error {
  constructor(readonly data: LoadedData, readonly self: User) {
    super('Your profile didn’t come down with the rest of your account.');
  }
}

/**
 * Coaches, their services, reviews and results. A database without the
 * coaching tables yet (migration 35) just gives none; what could not be
 * read is missing (see LoadedData), never none.
 */
export async function fetchCoaching(me: ID): Promise<Pick<LoadedData, 'coaches' | 'coachReviews' | 'coachResults'>> {
  const db = need();
  const [coachRows, serviceRows, reviewRows, resultRows] = await Promise.all([
    db.from('coaches').select(COACH_COLUMNS),
    db.from('coach_services').select('*'),
    db.from('coach_reviews').select('*').order('created_at', { ascending: false }).limit(500),
    db.from('coach_results').select('*').order('created_at', { ascending: false }).limit(300),
  ]);
  const coaches = partOf<CoachRow>(coachRows);
  // A coach without what they offer looks like one with nothing to book: the two come together or not at all.
  const services = partOf<CoachServiceRow>(serviceRows);
  return {
    coaches: coaches && services && coaches.map((r) => toCoach(r, services, me)),
    coachReviews: partOf<CoachReviewRow>(reviewRows)?.map((r) => ({ id: r.id, coachId: r.coach_id, authorId: r.author_id, rating: r.rating, body: r.body, createdAt: r.created_at })),
    coachResults: partOf<CoachResultRow>(resultRows)?.map((r) => ({ id: r.id, coachId: r.coach_id, clientName: r.client_name, focus: r.focus, before: r.before, after: r.after, weeks: r.weeks, note: r.note ?? undefined })),
  };
}

/** What the payments function answers; `error` is a plain sentence to show. */
type PaymentsReply<T> = T & { error?: string; off?: boolean };
/** Calls the coach-payments function, and throws its plain-English error when it has one. */
async function coachPayments<T>(mode: string, body: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await need().functions.invoke<PaymentsReply<T>>('coach-payments', { body: { mode, ...body } });
  // A booking's question refused for its words (migration 117) is said in plain words, whichever way it comes back.
  const plain = (text: string) => (isBlockedWords(text) ? BLOCKED_WORDS_NOTE : text);
  if (data?.error) throw new Error(plain(data.error));
  if (error) {
    // A refused call still carries the function's own sentence in its body.
    const context = (error as { context?: Response }).context;
    const said = context && typeof context.json === 'function' ? await context.json().catch(() => null) as { error?: string; off?: boolean } | null : null;
    // `off`: payments have no key yet, which is not the same as a call that failed.
    throw Object.assign(new Error(plain(said?.error ?? 'Payments are unavailable right now. Try again in a minute.')), { off: said?.off === true });
  }
  return data as T;
}

/** Calls the shop-checkout function (an order with an affiliate's code), and throws its plain-English error when it has one. */
async function shopCheckout<T>(mode: string, body: Record<string, unknown>): Promise<T> {
  const { data, error } = await need().functions.invoke<PaymentsReply<T>>('shop-checkout', { body: { mode, ...body } });
  if (data?.error) throw new Error(data.error);
  if (error) {
    const context = (error as { context?: Response }).context;
    const said = context && typeof context.json === 'function' ? await context.json().catch(() => null) as { error?: string } | null : null;
    throw new Error(said?.error ?? 'Payments are unavailable right now. Try again in a minute.');
  }
  return data as T;
}

/* --------------------------------------------------------------- writes */

const fail = (what: string) => (error: unknown) => {
  // Words the database refuses (migration 117): said once, in plain words, wherever they were written.
  if (isBlockedWords(error)) { wordsRefused(); return; }
  console.warn(`[remote] ${what} failed`, error);
};

/* --------------------------------------------------------- not reached */

const NOT_REACHED = 'Couldn’t reach CourtSide. Check your connection and try again.';
/**
 * The error to show for a database ask that failed (sweep Dec 15): one that never reached the server (no answer at
 * all, status 0: offline, or the connection dropped) says so in words that say what to do, never as the browser's or
 * the phone's own ("TypeError: Failed to fetch", "TypeError: Load failed"). The server's own answers stay as they came.
 */
function reachedOr(error: { message: string }, status?: number): Error {
  const unreached = status === 0 || /^(TypeError|FetchError|AbortError)\b|Failed to fetch|Load failed|Network request failed/i.test(error.message);
  return new Error(unreached ? NOT_REACHED : error.message);
}

/* ----------------------------------------------------------- hidden words */

export { BLOCKED_WORDS_NOTE };
/** Whether an error is that refusal: slurs, sexual words about children, telling someone to kill themselves, the gravest threats. */
export function isBlockedWords(error: unknown): boolean {
  const message = typeof error === 'string' ? error : (error as { message?: unknown } | null | undefined)?.message;
  return typeof message === 'string' && /blocked_words/.test(message);
}
const wordsRefusedListeners = new Set<() => void>();
const wordsRefused = () => wordsRefusedListeners.forEach((fn) => fn());
/** Told each time a write is refused for its words; the app shows BLOCKED_WORDS_NOTE. */
export function onWordsRefused(fn: () => void): () => void {
  wordsRefusedListeners.add(fn);
  return () => { wordsRefusedListeners.delete(fn); };
}
/** Said where a suspended account's write is turned down (the toast says it too: onSuspended). */
export const SUSPENDED_WORDS = 'Your account is suspended, so you can’t do that right now.';
/** A save turned down for good is thrown as the one sentence that is the whole message: its words, or a suspended account. Anything else goes on. */
const throwRefusal = (error: unknown): void => {
  if (isBlockedWords(error)) throw new Error(BLOCKED_WORDS_NOTE);
  if (isSuspendedRefusal(error)) throw new Error(SUSPENDED_WORDS);
};
/** A save refused for its words, so the app takes back what it showed. */
const refusedFor = (error: unknown) => (isBlockedWords(error) ? ('blocked' as const) : undefined);
/**
 * Why something written under something else (a comment, one on an Instant, a reply in a thread, a coach's answer) was not
 * saved: 'blocked' for its words (migration 117); 'gone' when what it is under was deleted, taken down by CourtSide ("removed")
 * or is not open to you any more, so trying again would never work; 'failed' for anything else (no connection, say). One rule
 * for all four: a reply and a coach's answer used to blame the connection for the second (sweep Dec 30).
 */
const underRefused = (error: { code?: string; message?: string }): 'blocked' | 'gone' | 'failed' =>
  refusedFor(error) ?? (error.code === '23503' || error.code === '42501' || error.message === 'removed' ? 'gone' : 'failed');
/** The most #tags a post files, and people it tags (posts_tags_count). */
export const TAGS_MAX = 20;
/** Whether a row is there (read as you, so only one you may see). Errors count as there: nothing is put back wrongly. */
async function rowThere(table: 'stories' | 'comments' | 'story_comments', id: ID): Promise<boolean> {
  try {
    const { data, error } = await need().from(table).select('id').eq('id', id).maybeSingle();
    return !!error || !!data;
  } catch { return true; }
}
/** A comment whose answer was lost on the way back (no connection) may still have been saved: looked for before saying it failed. */
async function commentLanded(table: 'comments' | 'story_comments', id: ID, error: { code?: string; message: string }): Promise<boolean> {
  if (error.code || !/network|fetch|timed? ?out|abort/i.test(error.message)) return false;
  try {
    const { data } = await need().from(table).select('id').eq('id', id).maybeSingle();
    return !!data;
  } catch { return false; }
}
/** Why your Hidden words did not save, as set_hidden_words says it. */
export type HiddenWordsRefusal = 'too_many_words' | 'word_too_long' | 'not_ready' | 'failed';

/**
 * Why a group chat function said no, from the exact words it raises
 * (migration 54; 42's older wording for a full group too). Null for anything
 * else, which the app treats as "didn't go through".
 */
export type GroupRefusal = 'blocked' | 'teen' | 'full' | 'not-admin' | 'words' | 'linked';
function groupRefusal(message: string): GroupRefusal | null {
  // A group name with words CourtSide refuses (migration 117); checked first, as it says "blocked" too.
  if (/blocked_words/.test(message)) return 'words';
  if (/teen_closed/.test(message)) return 'teen';
  if (/group_full|up to 16 people/.test(message)) return 'full';
  if (/not_admin/.test(message)) return 'not-admin';
  // A group's own chat (migration 287): only for people in the group, and a teen in it joins the chat themselves.
  if (/linked_group/.test(message)) return 'linked';
  if (/blocked/.test(message)) return 'blocked';
  return null;
}

/**
 * How a take-down or restore went: 'done' (or it already was), 'refused'
 * (not an admin), 'gone' (deleted meanwhile), 'not_ready' (a database
 * without migration 108 yet) or 'failed' (anything else; logged).
 */
export type ModerationResult = 'done' | 'refused' | 'gone' | 'not_ready' | 'failed';
function moderationResult(error: { code?: string; message: string } | null, what: string): ModerationResult {
  if (!error) return 'done';
  if (missingFunction(error)) return 'not_ready';
  if (/not allowed/.test(error.message)) return 'refused';
  if (/not found/.test(error.message)) return 'gone';
  fail(what)(error);
  return 'failed';
}
/** The longest note an author can send with "Ask for a review" (the database keeps 300 characters). */
export const REVIEW_NOTE_MAX = 300;
/**
 * How "Ask for a review" went: 'done', 'already' (asked about this take-down
 * before), 'not_removed' (put back meanwhile), 'not_yours', 'gone' (deleted),
 * 'not_ready' (a database without migration 20261006000139) or 'failed'.
 */
export type ReviewAskResult = 'done' | 'already' | 'not_removed' | 'not_yours' | 'gone' | 'not_ready' | 'failed';
/** Never closed_by: the app is not told which admin answered (the database does not hand it out either). */
const REVIEW_COLUMNS = 'id, author_id, target_kind, target_id, note, removed_at, status, created_at, closed_at';
interface ReviewRow { id: string; author_id: string; target_kind: string; target_id: string; note: string | null; removed_at: string; status: string; created_at: string; closed_at: string | null }
const toReviewRequest = (r: ReviewRow): ReviewRequest[] => {
  const kind = asKind(r.target_kind);
  const status: ReviewStatus | null = r.status === 'open' || r.status === 'kept' || r.status === 'restored' ? r.status : null;
  if (!kind || !status) return [];
  return [{
    id: r.id, authorId: r.author_id, kind, targetId: r.target_id, note: r.note ?? undefined, status,
    removedAt: r.removed_at, createdAt: r.created_at, closedAt: r.closed_at ?? undefined,
  }];
};
/** A reported post or Instant as the Reports screen shows it. */
export interface ReportedItem {
  body: string; picture?: string; removed: boolean; reason?: TakedownReason;
  /** A carousel post's photos, cover first (two or more), so a moderator sees every one, not just the cover. */
  photos?: string[];
  /** Its videos' addresses, to watch from the report: the picture is only their cover. */
  videos?: string[];
  /** What it sits under, so the report opens it in place: a comment's post or Instant, a reply's thread or coach question. */
  parentId?: ID;
  /** A comment on an Instant (story_comments), not on a post: its own kind to take down. */
  onHit?: boolean;
}
/**
 * The database does not have the function asked for: it has not had the
 * migration that adds it yet. PostgREST answers "Could not find the function
 * … in the schema cache" (PGRST202); Postgres itself says "function … does not exist".
 */
const missingFunction = (error: { code?: string; message: string }) =>
  error.code === 'PGRST202' || error.code === '42883' || /could not find the function|function .* does not exist/i.test(error.message);
/** Whether the database has posts_naming (migration 295): asked once, then remembered, so a profile is not asked twice. */
let postsNamingLive = true;

/**
 * Whether a read failed for want of an answer (no signal, the server busy or down), rather than because it was turned
 * down: only then is nothing known about what was asked for. An answer of the database's own carries a code.
 */
const unanswered = (error: { code?: string }, status: number) => !error.code || status >= 500 || status === 408 || status === 429;

/** Hard, Clay or Grass as the database says it (migration 186), or null. */
const votedSurface = (v: unknown): 'hard' | 'clay' | 'grass' | null => (v === 'hard' || v === 'clay' || v === 'grass' ? v : null);

/** A reward pick as the table keeps it (migration 244). */
const REWARD_PICK_COLUMNS = 'affiliate_id, tier, item, colour, size, picked_at, sent_at';
type RewardPickRow = { affiliate_id: string; tier: number; item: string; colour: string | null; size: string | null; picked_at: string; sent_at: string | null };
const toRewardPick = (r: RewardPickRow): RewardPick => ({
  affiliateId: r.affiliate_id, tier: r.tier, item: r.item, colour: r.colour, size: r.size, pickedAt: r.picked_at, ...(r.sent_at ? { sentAt: r.sent_at } : {}),
});

/** The same for a table: PostgREST's "Could not find the table" (PGRST205), or Postgres's "relation … does not exist". */
const missingTable = (error: { code?: string; message: string }) =>
  error.code === 'PGRST205' || error.code === '42P01' || /could not find the table|relation .* does not exist/i.test(error.message);

/** Set once a settings save finds no push_messages column (a database before migration 54). */
let userStateLacksPushMessages = false;
/** Set once a settings save finds no push_activity column (a database before migration 58). */
let userStateLacksPushActivity = false;
/** Set once a settings save finds no map alert columns (a database before migration 60). */
let userStateLacksMapAlerts = false;
/** Set once a settings save finds no contacts_findable column (a database before migration 89). */
let userStateLacksContactsFindable = false;
/** A database without "Open to hit" distances (migration 120): not asked again this session. */
let lacksOpenToHitMiles = false;
/** This database has no notes while up to hit (migration 270). */
let lacksHitNotes = false;
/** This database has no "When are you free?" (migration 307). */
let lacksFreeTimes = false;
/** A database without where a session was played (migration 130): not sent again this session. */
let sessionsLackCourt = false;
/** The database has no practice_sessions.lights_court yet (before migration 260). */
let sessionsLackLight = false;
/** A database without tiebreak points beside a score (migration 158): not sent again this session. */
let sessionsLackTiebreaks = false;
/** Set once a settings save finds no push_recap column (a database before migration 130). */
let userStateLacksPushRecap = false;
/** Set once a settings save finds no push_joined / push_streak columns (a database before migration 146). */
let userStateLacksAlertSwitches = false;
/** Set once a settings save finds no push_hit_nudges column (a database before migration 171). */
let userStateLacksPushHitNudges = false;
/** Set once a settings save finds no push_partner_streak column (a database before migration 180). */
let userStateLacksPushPartnerStreak = false;
/** Set once a settings save finds no push_catch_up column (a database before migration 201). */
let userStateLacksPushCatchUp = false;
/** Set once a settings save finds no push_add_photo column (a database before migration 246). */
let userStateLacksPushAddPhoto = false;
/** Set once a settings save finds no push_tracker_help column (a database before migration 248). */
let userStateLacksPushTrackerHelp = false;
/** Set once a settings save finds no auto_log column (a database before migration 185). */
let userStateLacksAutoLog = false;
/** Set once a settings save finds no push_questions column (a database before migration 170). */
let userStateLacksPushQuestions = false;

/** A note for whoever reads the logs: this needs the group chat update in Supabase first. */
const needs75 = (what: string) => console.warn(`[remote] ${what} needs the messaging update. Open Supabase → SQL Editor → New query, paste the file supabase/migrations/20261003000075_messaging.sql and press Run. It is safe to run more than once.`);
const needs54 = (what: string) => console.warn(`[remote] ${what} needs the group chat update. Open Supabase → SQL Editor → New query, paste the file supabase/migrations/20261001000054_group_chats.sql and press Run. It is safe to run more than once.`);

/** The edits a post can carry, and the migration file that adds each one's column. */
const OPTIONAL_COLUMNS = /trim_|muted|crop|location|speed|volume|feature_ok|court_|image_urls|slide_videos|first_frame/;
const MIGRATION_FOR: Record<string, string> = {
  trim_start: '20260916000002_post_trim.sql', trim_end: '20260916000002_post_trim.sql', muted: '20260916000002_post_trim.sql',
  crop: '20260916000003_post_crop.sql', location: '20260916000004_post_edit.sql',
  speed: '20260925000026_post_speed_volume.sql', volume: '20260925000026_post_speed_volume.sql',
  feature_ok: '20260926000028_feature_ok_referrals.sql',
  court_id: '20260930000051_post_court.sql', court_name: '20260930000051_post_court.sql', court_lat: '20260930000051_post_court.sql', court_lng: '20260930000051_post_court.sql',
  image_urls: '20261015000159_post_carousel.sql',
  slide_videos: '20261222000256_carousel_videos.sql',
  first_frame_url: '20261214000215_post_first_frame.sql',
};
const missingColumnsNote = (cols: string[]) =>
  `[remote] The posts table has no "${cols.join('", "')}" column yet, so this post was saved without that edit (it still went up). To keep it next time, open Supabase → SQL Editor → New query, paste the file supabase/migrations/${MIGRATION_FOR[cols[0]] ?? '…'} and press Run. It is safe to run more than once.`;

/** A group's look as the server sends it (migration 73); all missing before it runs. */
interface LookRow { color?: string | null; emoji?: string | null; photo?: string | null }
interface GroupRow extends LookRow { id: ID; name: string; description: string | null; ask: boolean; discoverable?: boolean; createdAt: string; members?: { id: ID; admin: boolean }[]; requests?: ID[] }
const toGroup = (row: GroupRow): FeedGroup => ({
  id: row.id, name: row.name, description: row.description ?? undefined, ask: !!row.ask, discoverable: row.discoverable !== false,
  look: lookFrom(row), createdAt: row.createdAt,
  members: row.members ?? [], requests: row.requests ?? [],
});
/** The server's word for why a group action said no (migration 67), or 'failed'. */
const groupWord = (error: { code?: string; message: string }) =>
  missingFunction(error) ? 'not_ready'
    : /adults_only|their_age|group_limit|their_limit|not_admin|not_found|name_needed|slow_down|bad_photo|bad_look|blocked_words|invite_limit|not_member|suspended|bad_days|bad_week|has_practices|bad_practice|too_many|practice_over|practice_full|too_soon/.exec(error.message)?.[0] ?? 'failed';

/** The server's word for why a lesson action said no (migration 290), or 'failed'. */
const lessonWord = (error: { code?: string; message: string }) =>
  missingFunction(error) ? 'not_ready'
    : /adults_only|not_coach|bad_hours|blocked_words|time_taken|too_many|slow_down|not_found|lesson_over|suspended|own_lesson|offer_gone/.exec(error.message)?.[0] ?? 'failed';

/**
 * Of these messages, the ones your Hidden words hid for you (migration 117).
 * Empty on a database without them, or when it could not be asked (they
 * then show as normal).
 */
async function heldMessageIdsOf(ids: ID[]): Promise<ID[]> {
  const wanted = ids.filter((id) => UUID_RE.test(id));
  if (!wanted.length || !supabase) return [];
  const out: ID[] = [];
  for (let i = 0; i < wanted.length; i += 150) {
    const { data, error } = await supabase.from('message_word_holds').select('message_id').in('message_id', wanted.slice(i, i + 150));
    if (error) { if (!missingTable(error)) fail('hidden messages')(error); return out; }
    out.push(...((data ?? []) as { message_id: string }[]).map((r) => r.message_id));
  }
  return out;
}
/** The same messages, the ones hidden for you marked (only ever someone else's). */
async function markHeld(me: ID, messages: Message[]): Promise<Message[]> {
  const theirs = messages.filter((m) => m.senderId !== me && m.kind !== 'system' && !!m.body?.trim()).map((m) => m.id);
  if (!theirs.length) return messages;
  const held = new Set(await heldMessageIdsOf(theirs).catch(() => [] as ID[]));
  return held.size ? messages.map((m) => (held.has(m.id) ? { ...m, hiddenByWords: true } : m)) : messages;
}

/**
 * Where the sign-up confirmation email sends the person back to, on the website.
 * It carries the link they came through (?src=fb, Oct 18, owner: "so how will
 * we tell if courtside is coming from Facebook"): on an iPhone that email
 * usually opens in Safari or Mail, not in the Facebook or Instagram browser
 * where the label was kept, so without it the sign-up would never be counted
 * for the link. Only the label rides along, nothing about the person.
 */
/** Where the sign-up email's link lands from the app: a page on the website saying to go back to the app (public/confirmed.html). */
const CONFIRMED_PAGE = 'https://app.courtsidebase.com/confirmed.html';

function confirmLinkHome(base: string): string {
  const label = savedCampaign();
  // The shared thing they signed up for (an open hit's "I'm in", a post they liked) rides along the same way, so
  // that browser opens on it after setup, and joins the hit (referral.ts, readShareTargetFromAddress).
  const q = new URLSearchParams([...(label ? [['src', label] as [string, string]] : []), ...shareTargetParams()]).toString();
  return `${window.location.origin}${base}/${q ? `?${q}` : ''}`;
}

/**
 * A poll's vote, switch and take-back go to the server one after another, in
 * the order they were tapped: a quick vote-then-take-back must not land as a
 * take-back-then-vote and leave a vote you took back.
 */
const pollQueue = new Map<ID, Promise<boolean>>();
function inPollOrder(questionId: ID, job: () => Promise<boolean>): Promise<boolean> {
  const next = (pollQueue.get(questionId) ?? Promise.resolve()).then(job).catch(() => false);
  pollQueue.set(questionId, next);
  void next.then(() => { if (pollQueue.get(questionId) === next) pollQueue.delete(questionId); });
  return next;
}

export const remote = {
  /* --------------------------------- streak --------------------------------- */

  /**
   * Puts your streak up beside your name for others (migration 134): only
   * the number and the last day it covers (your own calendar day), never the
   * sessions or posts behind it. A database without migration 134 is asked
   * once a session and then left alone; the flame then shows only on your
   * own screens. True once the server holds it; false when it could not be
   * put up (offline, or no migration 134), so the caller can try again.
   */
  async setMyStreak(days: number, through: string | null): Promise<boolean> {
    if (!supabase || missingThisSession.has('set_my_streak')) return false;
    const streak = Math.max(0, Math.min(3650, Math.round(days)));
    const { error } = await supabase.rpc('set_my_streak', { streak, last_day: streak > 0 ? through : null })
      .then((r) => r, (e: unknown) => ({ error: { message: String(e) } as { code?: string; message: string } }));
    if (!error) return true;
    if (missingFunction(error)) { missingThisSession.add('set_my_streak'); return false; }
    console.warn('[remote] streak not shared', error.message);
    return false;
  },

  /**
   * "Friends on a streak" for the weekly recap (friends_on_streak, migration
   * 20261006000137): up to 5 people you follow on a running streak, longest
   * first, as the server allows (a teen only when they follow you back,
   * never anyone whose activity status is off). `today` is this phone's day. Null on a database without it (asked once
   * a session) or when it could not be asked: the caller then keeps to
   * friends who follow each other with you.
   */
  async fetchFriendsOnStreak(today: string): Promise<FriendStreak[] | null> {
    if (!supabase || missingThisSession.has('friends_on_streak') || !/^\d{4}-\d{2}-\d{2}$/.test(today)) return null;
    const { data, error } = await supabase.rpc('friends_on_streak', { p_today: today })
      .then((r) => r, (e: unknown) => ({ data: null, error: { message: String(e) } as { code?: string; message: string } }));
    if (error) {
      if (missingFunction(error)) missingThisSession.add('friends_on_streak');
      else console.warn('[remote] friends on a streak', error.message);
      return null;
    }
    return ((Array.isArray(data) ? data : []) as { user_id?: unknown; days?: unknown; through_day?: unknown }[])
      .filter((r) => typeof r.user_id === 'string' && UUID_RE.test(r.user_id) && typeof r.through_day === 'string' && num(r.days) > 0)
      .map((r) => ({ userId: r.user_id as string, days: num(r.days), through: (r.through_day as string).slice(0, 10) }));
  },

  /* ------------------------------ hidden words ------------------------------ */

  /** Your Hidden words as they really work (migration 117). 'not_ready' on a database without it; null when it could not be asked. */
  async fetchHiddenWords(): Promise<HiddenWords | 'not_ready' | null> {
    const { data, error } = await need().rpc('hidden_words');
    if (error) { if (missingFunction(error)) return 'not_ready'; fail('hidden words')(error); return null; }
    return asHiddenWords(data);
  },
  /** Saves them; what the server kept (an under-18 account keeps both offensive filters on), or why not. */
  async saveHiddenWords(next: Omit<HiddenWords, 'locked'>): Promise<HiddenWords | HiddenWordsRefusal> {
    const { data, error } = await need().rpc('set_hidden_words', {
      p_hide_comments: next.hideOffensiveComments, p_hide_requests: next.hideOffensiveRequests, p_words: next.customWords,
      p_in_comments: next.customInComments, p_in_requests: next.customInRequests,
    });
    if (error) {
      if (missingFunction(error)) return 'not_ready';
      const word = /too_many_words|word_too_long/.exec(error.message)?.[0] as HiddenWordsRefusal | undefined;
      if (word) return word;
      fail('hidden words save')(error);
      return 'failed';
    }
    return asHiddenWords(data) ?? 'failed';
  },
  /** Shows a comment or reply your Hidden words hid, to everyone again. Nobody is told. True when it took. */
  async unhideWords(kind: HiddenWordsKind, id: ID): Promise<boolean> {
    const { error } = await need().rpc('unhide_words', { p_kind: kind, p_id: id });
    if (error) { fail('unhide')(error); return false; }
    held.ids.delete(id);
    return true;
  },
  /**
   * Whether these words (a caption, a place) would be refused for slurs,
   * sexual words about children, telling someone to kill themselves or the
   * gravest threats (migration 117), asked before a photo or clip goes up so
   * the draft can stay. False when it cannot be asked: the post itself is
   * still checked when it is saved.
   */
  async wordsRefused(texts: string[]): Promise<boolean> {
    const asked = texts.map((t) => t.trim()).filter(Boolean).slice(0, 10);
    if (!asked.length) return false;
    const { data, error } = await need().rpc('words_refused', { p_texts: asked }).then((r) => r, () => ({ data: null, error: true }));
    return !error && data === true;
  },
  /**
   * Of these messages, the ones hidden for you by your Hidden words (from
   * someone you don't follow). Empty on a database without them, or when it
   * could not be asked (they then show as normal).
   */
  heldMessageIds: heldMessageIdsOf,
  /** The same messages, the hidden ones marked. */
  markHeld,

  /* ------------------------ discussions and coaching ------------------------ */

  /**
   * The words of a thread you wrote; the tally is the server's and is left alone. 'blocked': refused for its words
   * (migration 117); 'failed': not saved for any other reason (offline, say). Already there (a try whose answer was lost
   * on the way back, sent again): saved, since a thread has one poll (its primary key).
   */
  async insertPoll(questionId: ID, options: string[]): Promise<'blocked' | 'failed' | undefined> {
    const { error } = await need().from('polls').insert({ question_id: questionId, options });
    if (!error || error.code === '23505') return undefined;
    fail('poll')(error);
    return refusedFor(error) ?? 'failed';
  },
  /** Your pick. Resolves false when it did not go through, as the other votes do. */
  votePoll(questionId: ID, option: number) {
    return inPollOrder(questionId, async () => {
      const { error } = await need().from('poll_votes').upsert({ question_id: questionId, option }, { onConflict: 'question_id,user_id' });
      if (error) fail('poll vote')(error);
      return !error;
    });
  },
  /** Your vote taken back (tap your pick again): your row goes, and the server recounts (migration 41). */
  unvotePoll(questionId: ID) {
    return inPollOrder(questionId, async () => {
      const me = (await need().auth.getSession()).data.session?.user.id;
      if (!me) return false;
      const { error } = await need().from('poll_votes').delete().eq('question_id', questionId).eq('user_id', me);
      if (error) fail('poll vote')(error);
      return !error;
    });
  },
  async upsertQuestion(q: Question) {
    const { error } = await need().from('questions').upsert({
      id: q.id, author_id: q.authorId, title: q.title, body: q.body, topic: q.topic, tags: q.tags, accepted_answer_id: q.acceptedAnswerId ?? null,
      edited_at: q.editedAt ?? null, created_at: q.createdAt,
      // Only a web address is ever saved (a file still on this phone is uploaded first: addQuestion).
      ...(q.media && /^https:\/\//.test(q.media.url) ? { media_url: q.media.url, media_kind: q.media.kind, media_thumb: q.media.thumb && /^https:\/\//.test(q.media.thumb) ? q.media.thumb : null } : {}),
    });
    if (error) fail('thread save')(error);
    // 'blocked': refused for its words (migration 117); 'failed': not saved for any other reason
    // (offline, too long). Either way the app takes it back and says so.
    return refusedFor(error) ?? (error ? 'failed' as const : undefined);
  },
  /**
   * A change to a thread already up: only what was changed, and never its date. An edit of the words used to send which
   * reply is marked as the answer along with them, and marking one sent the words: what somebody else had changed there
   * meanwhile (a marked reply taken down, say) was put back (sweep Dec 30). One still going up is waited for first
   * (questionSaves in the store), so with no such thread there it has been deleted: 'failed', never put up again.
   */
  async updateQuestion(id: ID, change: { title: string; body: string; tags: string[]; editedAt: string } | { acceptedAnswerId: ID | null }): Promise<'blocked' | 'failed' | undefined> {
    const { data, error } = await need().from('questions').update('title' in change
      ? { title: change.title, body: change.body, tags: change.tags, edited_at: change.editedAt } : { accepted_answer_id: change.acceptedAnswerId }).eq('id', id).select('id');
    if (error) { fail('thread save')(error); return refusedFor(error) ?? 'failed'; }
    return (data ?? []).length ? undefined : 'failed';
  },
  async upsertAnswer(a: Answer) {
    const { error } = await need().from('answers').upsert({
      id: a.id, question_id: a.questionId, author_id: a.authorId, parent_answer_id: a.parentAnswerId ?? null, body: a.body, from_coach: a.fromCoach, created_at: a.createdAt,
      // Only sent with a picture or clip, so a plain reply still saves on a database without migration 40.
      ...(a.media ? { media_url: a.media.url, media_kind: a.media.kind, media_thumb: a.media.thumb ?? null } : {}),
    });
    if (error) fail('answer save')(error);
    // As for a comment: refused for its words, the thread gone or not open to you, or not saved at all.
    return error ? underRefused(error) : undefined;
  },
  /**
   * A vote: the same direction again takes it back, so the server's own vote decides what one does. Never sent twice by
   * itself: one that did land would be flipped back. Resolves false when it did not go through.
   */
  async voteQuestion(questionId: ID, dir: 1 | -1): Promise<boolean> { const { error } = await need().rpc('vote_question', { q: questionId, dir }); if (error) fail('vote')(error); return !error; },
  async voteAnswer(answerId: ID, dir: 1 | -1): Promise<boolean> { const { error } = await need().rpc('vote_answer', { a: answerId, dir }); if (error) fail('vote')(error); return !error; },
  /** The votes, "helpful" marks or reactions on one thing as the server has them now. Null when it could not be asked (one try: the screen waits on it). */
  async marksOn(table: 'questions' | 'answers' | 'tips' | 'coach_replies' | 'messages', id: ID): Promise<unknown> {
    const column = table === 'coach_replies' ? 'helpful_by' : table === 'messages' ? 'reactions' : 'voted_by';
    const { data, error } = await need().from(table).select(column).eq('id', id).maybeSingle().retry(false);
    return error || !data ? null : (data as unknown as Record<string, unknown>)[column] ?? {};
  },
  async upsertCoachQuestion(q: CoachQuestion) {
    const { error } = await need().from('coach_questions').upsert({
      id: q.id, author_id: q.authorId, title: q.title, body: q.body, specialty: q.specialty, video_url: q.videoUrl ?? null, media_label: q.mediaLabel ?? null, resolved: q.resolved, created_at: q.createdAt,
    });
    if (error) fail('coach question save')(error);
    // 'blocked' for its words; 'failed' for anything else (no connection, a rule that said no), so the app takes it back rather than show a question no coach will ever see.
    return error ? (refusedFor(error) ?? ('failed' as const)) : undefined;
  },
  /**
   * "This answered it" / "Reopen": just that, so the question keeps its date (see updateQuestion). False when it did not
   * save: an error, or no row to change (the question is gone, deleted from another phone), which is never written back in.
   */
  async setCoachQuestionResolved(q: CoachQuestion): Promise<boolean> {
    const { data, error } = await need().from('coach_questions').update({ resolved: q.resolved }).eq('id', q.id).select('id');
    if (error) { fail('coach question save')(error); return false; }
    return (data ?? []).length > 0;
  },
  /**
   * Deletes your own public coach question; the coaches' answers go with it
   * (migration 57). Throws when nothing was deleted: the database answers a
   * refused delete with zero rows, not an error, so an empty answer is the
   * only sign it did not happen.
   */
  /** Deletes your own thread reply (migration 87). Throws when nothing was deleted. */
  async deleteAnswer(id: ID) {
    const { data, error } = await need().from('answers').delete().eq('id', id).select('id');
    if (error) throw new Error(error.message);
    if (!(data ?? []).length) throw new Error('answer not deleted');
  },
  async deleteCoachQuestion(id: ID) {
    const { data, error } = await need().from('coach_questions').delete().eq('id', id).select('id');
    if (error) throw new Error(error.message);
    if (!(data ?? []).length) throw new Error('coach question not deleted');
  },
  /** Deletes your own reply to a coach question (migration 247). Throws when nothing was deleted (the server said no). */
  async deleteCoachReply(id: ID) {
    const { data, error } = await need().from('coach_replies').delete().eq('id', id).select('id');
    if (error) throw new Error(error.message);
    if (!(data ?? []).length) throw new Error('coach reply not deleted');
  },
  /**
   * Your own thread. Only its author may (migration 8, "delete your own thread"); its replies, poll, poll votes and
   * Question of the week pin go with it (on delete cascade). Throws when nothing was deleted (the server said no).
   */
  async deleteQuestion(id: ID) {
    const { data, error } = await need().from('questions').delete().eq('id', id).select('id');
    if (error) throw new Error(error.message);
    if (!(data ?? []).length) throw new Error('thread not deleted');
  },
  async insertCoachReply(r: CoachReply) {
    // (Sent again under the same id, the one already there is left alone: a coach's reply is never rewritten.)
    const { error } = await need().from('coach_replies').upsert({ id: r.id, question_id: r.questionId, coach_user_id: r.coachUserId, body: r.body, created_at: r.createdAt }, { ignoreDuplicates: true });
    if (error) fail('coach reply save')(error);
    // As for a comment: refused for its words, the question gone or not open to you, or not saved at all.
    return error ? underRefused(error) : undefined;
  },
  async toggleReplyHelpful(replyId: ID): Promise<boolean> { const { error } = await need().rpc('toggle_reply_helpful', { r: replyId }); if (error) fail('helpful')(error); return !error; },
  async insertCoachingRequest(r: CoachingRequest) {
    const { error } = await need().from('coaching_requests').upsert({
      id: r.id, coach_id: r.coachId, user_id: r.userId, service_id: r.serviceId, question: r.question, video_label: r.videoLabel ?? null, status: r.status, created_at: r.createdAt,
    });
    if (error) fail('coaching request save')(error);
    return refusedFor(error);
  },
  /** Resolves whether it saved. A hundred at a time: one long list of ids makes a web address the database refuses. */
  async markNotificationsRead(ids: ID[]): Promise<boolean> {
    let ok = true;
    for (let i = 0; i < ids.length; i += 100) {
      const { error } = await need().from('notifications').update({ read: true }).in('id', ids.slice(i, i + 100));
      if (error) { fail('notification read')(error); ok = false; }
    }
    return ok;
  },
  /**
   * Files a report. With `returnId` (an admin's own report: nobody else may
   * read reports, so only they can have it back) resolves to the new
   * report's id; otherwise to null.
   */
  async insertReport(me: ID, targetUserId: ID | null, target: string, reason: string, returnId = false): Promise<ID | null> {
    const row = { reporter_id: me, target_user_id: targetUserId, target, reason };
    if (returnId) {
      const { data, error } = await need().from('reports').insert(row).select('id').single();
      if (error) { fail('report')(error); return null; }
      return (data as { id: string }).id;
    }
    const { error } = await need().from('reports').insert(row);
    if (error) fail('report')(error);
    return null;
  },
  /** Files a report, as insertReport, resolving whether it was filed (so the thanks shows only then). */
  async fileReport(me: ID, targetUserId: ID | null, target: string, reason: string): Promise<boolean> {
    const { error } = await need().from('reports').insert({ reporter_id: me, target_user_id: targetUserId, target, reason });
    if (error) { fail('report')(error); return false; }
    return true;
  },
  /** Your settings row as the server has it now (blocks, mutes, saved threads made on another device included). Null when there is none; throws when it could not be read. */
  async fetchUserState(me: ID): Promise<UserState | null> {
    const { data, error } = await need().from('user_state').select('*').eq('user_id', me).maybeSingle();
    if (error) throw error;
    return data ? toUserState(data as UserStateRow) : null;
  },
  /**
   * Saves what was changed here, and only that: the parts of `s` that differ from `was` (what the server was known to have,
   * and anything sent since with no answer). Your lists (blocked, muted, saved threads) are read first, and only the names
   * added or taken off here change in them; a save from another device in between is told by its time, and they are read again.
   * True once the server has it; false when it did not save (no connection, say), so the caller keeps it and sends it again.
   */
  async saveUserState(me: ID, s: UserState, was: UserState[]): Promise<boolean> {
    // The "Message alerts" switch (migration 54), the "Tennis sessions" one
    // (migration 58), the four map alerts (migration 60) and "Let people find
    // me from their contacts" (migration 89) each have their
    // own columns. A database without one
    // refuses the whole save, so the rest is saved without it, and it is not
    // sent again this session.
    const columns = (s: UserState): Record<string, unknown> => ({
      muted_ids: s.mutedIds, blocked_ids: s.blockedIds, saved_question_ids: s.savedQuestionIds, payment_methods: s.paymentMethods,
      default_payment_id: s.defaultPaymentId, show_activity: s.showActivity, push_likes: s.pushLikes, push_coach: s.pushCoach,
      ...(s.pushMessages !== undefined && !userStateLacksPushMessages ? { push_messages: s.pushMessages } : {}),
      ...(s.pushActivity !== undefined && !userStateLacksPushActivity ? { push_activity: s.pushActivity } : {}),
      ...(s.pushMapFriends !== undefined && !userStateLacksMapAlerts
        ? { push_map_friends: s.pushMapFriends, push_map_hits: s.pushMapHits ?? true, push_map_players: s.pushMapPlayers ?? true, push_courts: s.pushCourts ?? true }
        : {}),
      ...(s.contactsFindable !== undefined && !userStateLacksContactsFindable ? { contacts_findable: s.contactsFindable } : {}),
      // The weekly recap's alert (migration 130).
      ...(s.pushRecap !== undefined && !userStateLacksPushRecap ? { push_recap: s.pushRecap } : {}),
      // "Players joining near you" and "Streak reminders" (migration 146).
      ...(!userStateLacksAlertSwitches ? {
        ...(s.pushJoined !== undefined ? { push_joined: s.pushJoined } : {}),
        ...(s.pushStreak !== undefined ? { push_streak: s.pushStreak } : {}),
      } : {}),
      // "Hit invite reminders" (migration 171).
      ...(s.pushHitNudges !== undefined && !userStateLacksPushHitNudges ? { push_hit_nudges: s.pushHitNudges } : {}),
      // "Partner streak reminders" (migration 180).
      ...(s.pushPartnerStreak !== undefined && !userStateLacksPushPartnerStreak ? { push_partner_streak: s.pushPartnerStreak } : {}),
      // "Catch-up alerts" (migration 201).
      ...(s.pushCatchUp !== undefined && !userStateLacksPushCatchUp ? { push_catch_up: s.pushCatchUp } : {}),
      // "Photo reminders" (migration 246).
      ...(s.pushAddPhoto !== undefined && !userStateLacksPushAddPhoto ? { push_add_photo: s.pushAddPhoto } : {}),
      // "Tracker reminders" (migration 248).
      ...(s.pushTrackerHelp !== undefined && !userStateLacksPushTrackerHelp ? { push_tracker_help: s.pushTrackerHelp } : {}),
      // "Log tennis automatically" (migration 185).
      ...(s.autoLog !== undefined && !userStateLacksAutoLog ? { auto_log: s.autoLog } : {}),
      // "Questions you could answer" (migration 170).
      ...(s.pushQuestions !== undefined && !userStateLacksPushQuestions ? { push_questions: s.pushQuestions } : {}),
    });
    const send = async (): Promise<{ error: { message: string } | null }> => {
      const all = columns(s);
      const before = was.map(columns);
      const changed = Object.fromEntries(Object.entries(all).filter(([k, v]) => before.some((b) => JSON.stringify(b[k]) !== JSON.stringify(v))));
      if (!Object.keys(changed).length) return { error: null };
      for (let tries = 0; tries < 4; tries += 1) {
        const { data, error } = await need().from('user_state').select('updated_at, muted_ids, blocked_ids, saved_question_ids').eq('user_id', me).maybeSingle();
        if (error) return { error };
        const now = data as (Record<string, unknown> & { updated_at: string }) | null;
        // No row yet: this is the whole of it.
        if (!now) return need().from('user_state').upsert({ user_id: me, ...all, updated_at: new Date().toISOString() });
        const row: Record<string, unknown> = { ...changed, updated_at: new Date().toISOString() };
        for (const k of ['muted_ids', 'blocked_ids', 'saved_question_ids']) if (k in changed) row[k] = withListChanges(now[k] as ID[], all[k] as ID[], before.map((b) => b[k] as ID[]));
        const saved = await need().from('user_state').update(row).eq('user_id', me).eq('updated_at', now.updated_at).select('user_id');
        if (saved.error || saved.data?.length) return { error: saved.error };
      }
      return { error: { message: 'settings kept changing elsewhere' } };
    };
    let { error } = await send();
    for (let tries = 0; error && tries < 13; tries += 1) {
      if (/push_partner_streak/.test(error.message) && !userStateLacksPushPartnerStreak) userStateLacksPushPartnerStreak = true;
      else if (/push_catch_up/.test(error.message) && !userStateLacksPushCatchUp) userStateLacksPushCatchUp = true;
      else if (/push_add_photo/.test(error.message) && !userStateLacksPushAddPhoto) userStateLacksPushAddPhoto = true;
      else if (/push_tracker_help/.test(error.message) && !userStateLacksPushTrackerHelp) userStateLacksPushTrackerHelp = true;
      else if (/auto_log/.test(error.message) && !userStateLacksAutoLog) userStateLacksAutoLog = true;
      else if (/push_hit_nudges/.test(error.message) && !userStateLacksPushHitNudges) userStateLacksPushHitNudges = true;
      else if (/push_questions/.test(error.message) && !userStateLacksPushQuestions) userStateLacksPushQuestions = true;
      else if (/push_joined|push_streak/.test(error.message) && !userStateLacksAlertSwitches) userStateLacksAlertSwitches = true;
      else if (/push_recap/.test(error.message) && !userStateLacksPushRecap) userStateLacksPushRecap = true;
      else if (/contacts_findable/.test(error.message) && !userStateLacksContactsFindable) userStateLacksContactsFindable = true;
      else if (/push_map_|push_courts/.test(error.message) && !userStateLacksMapAlerts) userStateLacksMapAlerts = true;
      else if (/push_activity/.test(error.message) && !userStateLacksPushActivity) userStateLacksPushActivity = true;
      else if (/push_messages/.test(error.message) && !userStateLacksPushMessages) { userStateLacksPushMessages = true; needs54('The Message alerts switch'); }
      else break;
      ({ error } = await send());
    }
    if (error) fail('settings save')(error);
    return !error;
  },

  /* ------------------------------ messages ------------------------------ */

  /**
   * The 1:1 you already have with someone, or a new one under the id the app
   * chose. Returns the id that stands; 'failed' when there was no answer (no
   * signal), so the chat is not taken to be there when it may not be.
   */
  async openConversation(other: ID, wanted: ID): Promise<ID | null | 'blocked' | 'limit' | 'failed'> {
    const { data, error } = await need().rpc('open_conversation', { other, wanted });
    // Past the day's limit of new people (migration 109): no chat, whoever it was.
    if (error && /age_rule_limit/.test(error.message)) return 'limit';
    // A teen who does not follow you cannot be sent a new chat: null says so.
    if (error && /teen_closed/.test(error.message)) return null;
    // Nor can someone you are blocked with, either way.
    if (error && /blocked/.test(error.message)) return 'blocked';
    if (error) { fail('open conversation')(error); return 'failed'; }
    return (data as string) || wanted;
  },

  /* Group chats. Migration 54 does the work on the server (who may join,
     admins, event lines, alerts); on a database that has not had it yet, the
     older functions from migration 42 stand in where there is one, and the
     newer abilities (remove, admins, photo, mute) simply say no. */

  /**
   * A new group with the people picked (two to fifteen others) and an
   * optional name, under the id the app already shows, so a retry returns
   * the same group. Refused when someone you picked is blocked with someone
   * else in it ('blocked'), when someone not known to be an adult does not
   * follow you ('teen'), or past 16 people ('full').
   */
  async createGroup(memberIds: ID[], title: string | undefined, wanted: ID): Promise<ID | GroupRefusal | 'failed'> {
    const db = need();
    let { data, error } = await db.rpc('create_group', { group_title: title ?? null, member_ids: memberIds, wanted });
    if (error && missingFunction(error)) ({ data, error } = await db.rpc('open_group', { members: memberIds, group_title: title ?? null, wanted }));
    if (error) { const why = groupRefusal(error.message); if (why) return why; fail('create group')(error); return 'failed'; }
    return (data as string) || wanted;
  },

  /**
   * Adds people to a group you are in. Resolves with who was actually added
   * (anyone already in it is skipped), or why not, as createGroup. 'suspended':
   * one of you is, them or you (suspendedAmong tells which).
   */
  async addGroupMembers(conversationId: ID, memberIds: ID[]): Promise<ID[] | GroupRefusal | 'suspended' | 'failed'> {
    const db = need();
    const { data, error } = await db.rpc('add_group_members', { conv: conversationId, member_ids: memberIds });
    if (!error) return Array.isArray(data) ? (data as string[]) : [];
    if (isSuspendedRefusal(error)) return 'suspended';
    if (!missingFunction(error)) { const why = groupRefusal(error.message); if (why) return why; fail('add to group')(error); return 'failed'; }
    // Before migration 54: one at a time, stopping at the first refusal.
    const added: ID[] = [];
    for (const member of memberIds) {
      const one = await db.rpc('add_to_group', { conv: conversationId, member });
      if (!one.error) { added.push(member); continue; }
      if (added.length) return added;
      const why = groupRefusal(one.error.message);
      if (why) return why;
      fail('add to group')(one.error);
      return 'failed';
    }
    return added;
  },

  /**
   * Which of these accounts are suspended as of now: your own, for a refusal that doesn't say why (a photo's store only says
   * "not allowed"), or the ones an admin's list is about. Null when it can't be read.
   */
  async suspendedAmong(ids: ID[]): Promise<ID[] | null> {
    const { data, error } = await need().from('profiles').select('id').in('id', ids.slice(0, 300)).not('suspended_at', 'is', null);
    return error ? null : (data as { id: string }[]).map((r) => r.id);
  },

  /** An admin takes someone out of a group. */
  async removeGroupMember(conversationId: ID, memberId: ID): Promise<'ok' | 'not-admin' | 'failed'> {
    const { error } = await need().rpc('remove_group_member', { conv: conversationId, member: memberId });
    if (!error) return 'ok';
    if (missingFunction(error)) { needs54('Removing someone from a group'); return 'failed'; }
    if (groupRefusal(error.message) === 'not-admin') return 'not-admin';
    fail('remove from group')(error);
    return 'failed';
  },

  /** An admin makes someone an admin, or takes it away. */
  async setGroupAdmin(conversationId: ID, memberId: ID, admin: boolean): Promise<'ok' | 'not-admin' | 'failed'> {
    const { error } = await need().rpc('set_group_admin', { conv: conversationId, member: memberId, make: admin });
    if (!error) return 'ok';
    if (missingFunction(error)) { needs54('Group admins'); return 'failed'; }
    if (groupRefusal(error.message) === 'not-admin') return 'not-admin';
    fail('group admin')(error);
    return 'failed';
  },

  /** A group's photo (already uploaded to the media bucket, in your own folder), or null to take it off. True when it took. */
  async setGroupPhoto(conversationId: ID, url: string | null): Promise<boolean> {
    const { error } = await need().rpc('set_group_photo', { conv: conversationId, photo: url });
    if (!error) return true;
    if (missingFunction(error)) needs54('A group photo'); else fail('group photo')(error);
    return false;
  },

  /** Leaving a group. True when it took (false: you are still in it). */
  /**
   * Your way into a group's own chat, starting it if there is none (migration 273); its id. `teenOk`: the page this was
   * tapped on said that everyone in the group can message you there, which lets a teen in with people they don't follow
   * (migration 283; before it, the older function and its rule). Throws the server's word:
   * 'not_member', 'suspended', 'teen_closed', 'blocked', 'group_full', or 'not_ready' before 273.
   */
  async openGroupChat(groupId: ID, teenOk: boolean): Promise<ID> {
    let { data, error } = await need().rpc('join_feed_group_chat', { g: groupId, teen_ok: teenOk });
    if (error && missingFunction(error)) ({ data, error } = await need().rpc('open_feed_group_chat', { g: groupId }));
    if (error) throw new Error(missingFunction(error) ? 'not_ready' : /not_member|suspended|teen_closed|blocked|group_full|age_rule_limit/.exec(error.message)?.[0] ?? 'failed');
    return data as string;
  },

  async leaveGroup(conversationId: ID): Promise<boolean> {
    const { error } = await need().rpc('leave_group', { conv: conversationId });
    if (error) { fail('leave group')(error); return false; }
    return true;
  },

  /** A group's new name ('' takes the name off). True when it took. */
  async renameGroup(conversationId: ID, title: string): Promise<boolean | 'blocked'> {
    const { error } = await need().rpc('rename_group', { conv: conversationId, new_title: title });
    // A name refused for its words (migration 117): the app says why instead of "didn't change".
    if (error && isBlockedWords(error)) return 'blocked';
    if (error) { fail('rename group')(error); return false; }
    return true;
  },

  /**
   * Mutes a chat you are in (a group or a one-to-one) until a moment, or
   * unmutes it with null. Only you can see it. True when it took.
   */
  /**
   * Your inbox settings for one chat (migration 75): pin it to the top (at
   * most three: 'limit' past that), mark it unread, or delete it from your
   * inbox. 'missing' on a database without them yet: the phone keeps the
   * change for now, and it is simply not saved.
   */
  async setChatPin(conversationId: ID, pinned: boolean): Promise<'ok' | 'limit' | 'missing' | 'failed'> {
    const { error } = await need().rpc('set_chat_pin', { conv: conversationId, pinned });
    if (!error) return 'ok';
    if (/pin_limit/.test(error.message)) return 'limit';
    if (missingFunction(error)) { needs75('Pinning a chat'); return 'missing'; }
    fail('pin chat')(error);
    return 'failed';
  },
  async setChatUnread(conversationId: ID, unread: boolean): Promise<'ok' | 'missing' | 'failed'> {
    const { error } = await need().rpc('set_chat_unread', { conv: conversationId, unread });
    if (!error) return 'ok';
    if (missingFunction(error)) { needs75('Marking a chat unread'); return 'missing'; }
    fail('mark chat unread')(error);
    return 'failed';
  },
  async hideChat(conversationId: ID): Promise<'ok' | 'missing' | 'failed'> {
    const { error } = await need().rpc('hide_chat', { conv: conversationId });
    if (!error) return 'ok';
    if (missingFunction(error)) { needs75('Deleting a chat from the inbox'); return 'missing'; }
    fail('delete chat')(error);
    return 'failed';
  },

  /** One message by its id (a reply's original, from further back than the chat has loaded), marked as the chat's own are. 'gone' when it is not there or not yours to read; null when there was no answer. */
  async fetchMessage(me: ID, messageId: ID): Promise<Message | 'gone' | null> {
    const { data, error } = await need().from('messages').select('*').eq('id', messageId).maybeSingle();
    if (error) return null;
    if (!data) return 'gone';
    const row = data as MessageRow;
    return (await markHeld(me, toConversations(me, [{ id: row.conversation_id, updated_at: row.created_at }], [row]).messages))[0] ?? null;
  },

  /** This chat's own Read receipts switch, for you (migration 141). */
  async setChatReadReceipts(conversationId: ID, on: boolean): Promise<boolean> {
    const { error } = await need().rpc('set_chat_read_receipts', { conv: conversationId, receipts: on });
    if (!error) return true;
    fail('chat read receipts')(error);
    return false;
  },

  async setChatMute(conversationId: ID, until: string | null): Promise<boolean> {
    const { error } = await need().rpc('set_chat_mute', { conv: conversationId, until });
    if (!error) return true;
    if (missingFunction(error)) needs54('Muting a chat'); else fail('mute chat')(error);
    return false;
  },

  /**
   * Your reaction on a message, or taken back by sending the same one again.
   * Only your own reaction changes, so two people reacting at once both
   * stick; resolves with everyone's reactions as they now stand. On a
   * database without migration 54, `whole` (every reaction as this phone now
   * has it) is written the old way instead, and it resolves with that.
   * Resolves null when it was not saved.
   */
  async toggleReaction(messageId: ID, emoji: string, whole: Record<ID, string>): Promise<Record<ID, string> | null> {
    const db = need();
    const { data, error } = await db.rpc('toggle_reaction', { msg: messageId, emoji });
    if (!error) return data && typeof data === 'object' ? (data as Record<ID, string>) : {};
    if (!missingFunction(error)) { fail('message reaction')(error); return null; }
    const old = await db.from('messages').update({ reactions: whole }).eq('id', messageId);
    if (old.error) { fail('message reaction')(old.error); return null; }
    return whole;
  },

  /**
   * Resolves 'refused' when the database will not take it (a one-to-one chat
   * with someone you are blocked with, or a group you are no longer in).
   * Event lines ('system') are only ever written by the server, so one is
   * never sent from here.
   */
  async insertMessage(message: Message): Promise<'refused' | 'blocked' | 'failed' | void> {
    if (message.kind === 'system') return 'refused';
    const row: Record<string, unknown> = {
      id: message.id, conversation_id: message.conversationId, sender_id: message.senderId, body: message.body,
      kind: message.kind, shared_id: message.sharedId ?? null, created_at: message.createdAt,
      ...(message.place ? { place: message.place } : {}),
      ...(message.audio ? { audio_url: message.audio.url, audio_ms: Math.round(message.audio.ms), ...(message.audio.levels ? { audio_levels: message.audio.levels } : {}) } : {}),
      // Only the shelf addresses and sizes go: never a file still on this phone.
      ...(message.photos ? { photos: message.photos.map((p) => ({ path: p.path, w: Math.round(p.w), h: Math.round(p.h) })) } : {}),
    };
    const db = need();
    let { error } = await db.from('messages').insert(message.replyToId ? { ...row, reply_to_id: message.replyToId } : row);
    // A database without the bars yet (migration 274): the voice note still goes, without them.
    if (error && row.audio_levels && (error.code === 'PGRST204' || error.code === '42703') && /audio_levels/.test(error.message)) {
      delete row.audio_levels;
      ({ error } = await db.from('messages').insert(message.replyToId ? { ...row, reply_to_id: message.replyToId } : row));
    }
    // A database without replies yet (migration 75): the answer still goes, as a plain message.
    if (error && message.replyToId && (error.code === 'PGRST204' || error.code === '42703') && /reply_to_id/.test(error.message)) {
      ({ error } = await db.from('messages').insert(row));
    }
    if (error && error.code === '42501') return 'refused';
    // Sent twice (a retry after a slow first try that did land): it is there.
    if (error && error.code === '23505') return;
    // Refused for its words (migration 117): it would be refused on every try, so the app takes it back.
    if (error && isBlockedWords(error)) return 'blocked';
    if (error) { fail('message send')(error); return 'failed'; }
  },

  /** Whether a chat is with someone you are blocked with, either way (so it cannot be written in). */
  async isChatBlocked(conversationId: ID): Promise<boolean> {
    const { data, error } = await need().rpc('chat_is_blocked', { conv: conversationId });
    return !error && data === true;
  },

  /**
   * `upTo`: the newest message read, as the server dated it. A phone whose
   * clock runs behind the server's would otherwise save a read time from
   * before that message, and it would count as unread (and never "Seen").
   * Resolves whether it saved.
   */
  async markConversationRead(conversationId: ID, me: ID, upTo?: string): Promise<boolean> {
    const now = Date.now();
    // A millisecond on: the server's dates carry finer time than the phone keeps.
    const newest = upTo ? Date.parse(upTo) + 1 : NaN;
    const readAt = new Date(newest > now ? newest : now).toISOString();
    const { error } = await need().from('conversation_members').update({ last_read_at: readAt }).eq('conversation_id', conversationId).eq('user_id', me);
    if (error) fail('mark read')(error);
    return !error;
  },

  /**
   * Records your date of birth (the first time only) and returns the account
   * type it makes: 'teen' or 'adult', 'under_13' when it is too young for an
   * account, or null when the database cannot say (its age check not added yet).
   */
  async setBirthDate(dob: string): Promise<'teen' | 'adult' | 'under_13' | null> {
    const { data, error } = await need().rpc('set_birth_date', { dob });
    if (error) {
      if (/under_13/.test(error.message)) return 'under_13';
      fail('birth date')(error);
      return null;
    }
    return data === 'teen' ? 'teen' : 'adult';
  },

  /**
   * No birthday for now, after "I'm 13 or older" (Oct 17, Apple 5.1.1(v): the
   * birthday must be optional). The server notes the skip so no phone asks
   * again, and the account gets the teen rules, private to start with
   * (migration 162). Returns 'skipped', or the age already on file; null on
   * a database without migration 162 (then only this phone remembers).
   */
  async skipBirthday(): Promise<'skipped' | 'teen' | 'adult' | null> {
    const { data, error } = await need().rpc('skip_birthday');
    if (error) {
      // Not there yet (migration 162 not run): this phone remembers instead.
      if (/skip_birthday|schema cache/i.test(error.message)) return null;
      // Anything else (no connection, say): the page says to try again.
      throw new Error(error.message);
    }
    return data === 'teen' || data === 'adult' ? data : 'skipped';
  },

  /**
   * Files a coach application. The résumé, if one is attached, goes first to
   * the private coach-applications shelf, in the applicant's own folder.
   * Throws with a readable message if either step fails.
   */
  async submitCoachApplication(me: ID, application: CoachApplication, resume?: { uri: string; name: string; mimeType?: string }) {
    const db = need();
    let resumePath: string | null = null;
    if (resume) {
      const bytes = await (await fetch(resume.uri)).arrayBuffer();
      if (bytes.byteLength > 10 * 1024 * 1024) throw new Error('That résumé is over 10 MB. Attach a smaller PDF or Word file.');
      const safeName = resume.name.replace(/[^\w.\-]+/g, '_').slice(-80) || 'resume.pdf';
      resumePath = `${me}/${Date.now().toString(36)}-${safeName}`;
      // The shelf takes PDF and Word files only (migration 100): named by the
      // file's ending when the phone's own label is something else or missing.
      const byEnding: Record<string, string> = {
        pdf: 'application/pdf',
        doc: 'application/msword',
        docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      };
      const ending = /\.([a-z]+)$/i.exec(safeName)?.[1]?.toLowerCase() ?? '';
      const told = (resume.mimeType ?? '').toLowerCase();
      const contentType = Object.values(byEnding).includes(told) ? told : byEnding[ending] ?? 'application/pdf';
      const { error } = await db.storage.from('coach-applications').upload(resumePath, bytes, { contentType, upsert: false });
      if (error) throw new Error('The résumé didn’t upload. Check your connection and try again.');
    }
    const { error } = await db.from('coach_applications').insert({
      id: application.id, user_id: me, full_name: application.fullName, email: application.email, phone: application.phone,
      utr: application.utr ?? null, ntrp: application.ntrp ?? null, years_coaching: application.yearsCoaching,
      utr_link: application.utrLink ?? null, ntrp_link: application.ntrpLink ?? null,
      certifications: application.certifications, resume_path: resumePath, resume_name: resume?.name ?? null,
      current_clients: application.currentClients, specialties: application.specialties, reference_contacts: application.references,
      about: application.about, status: 'submitted',
    });
    // Sent again under the same id after an answer that was lost: it is on file.
    if (error?.code === '23505') return;
    if (error) throw new Error(/relation|schema cache/i.test(error.message) ? 'Applications aren’t switched on yet. Try again soon.' : 'Your application didn’t send. Check your connection and try again.');
  },

  /**
   * New words for a message of yours; the database stamps it as edited.
   * Resolves whether it was saved: an update the database quietly turned
   * down changes no row, so that counts as not saved too.
   */
  async editMessage(messageId: ID, body: string): Promise<boolean | 'blocked'> {
    const { data, error } = await need().from('messages').update({ body }).eq('id', messageId).select('id');
    // Refused for its words (migration 117): the app says why instead of "didn't save".
    if (error && isBlockedWords(error)) return 'blocked';
    if (error) { fail('message edit')(error); return false; }
    return !!data?.length;
  },

  /** Unsend: gone for everyone in the chat. Resolves whether the server took it (one already gone counts). */
  async unsendMessage(messageId: ID): Promise<boolean> {
    const { error } = await need().from('messages').delete().eq('id', messageId);
    if (error) { fail('message unsend')(error); return false; }
    return true;
  },

  /** Delete for yourself: hidden from your view only. Resolves whether it was saved (one already hidden counts). */
  async hideMessage(me: ID, messageId: ID): Promise<boolean> {
    const { error } = await need().from('hidden_messages').insert({ user_id: me, message_id: messageId });
    // Already hidden, or not on the server at all (yours that never went): nothing more to hide.
    if (error && (error.code === '23505' || error.code === '23503')) return true;
    if (error) { fail('message delete')(error); return false; }
    return true;
  },

  /**
   * Whether the database can take photos in chats yet (migration 61): asked
   * by looking for the photos column, which costs nothing and reads no rows.
   * Null when there was no answer (no signal), which says nothing either way.
   */
  async chatPhotosReady(): Promise<boolean | null> {
    const { error } = await need().from('messages').select('photos').limit(0);
    if (!error) return true;
    if (error.code === '42703' || error.code === 'PGRST204' || /photos/.test(error.message)) {
      console.warn('[remote] Photos in chats need the chat photos update. Open Supabase → SQL Editor → New query, paste the file supabase/migrations/20261002000061_chat_photos.sql and press Run. It is safe to run more than once.');
      return false;
    }
    return null;
  },

  /**
   * Links that open chat photos for the next hour, by where each is kept.
   * The storage server only gives one to someone in that chat (migration 61);
   * a photo it will not open is simply missing from the answer. Null when
   * there was no answer at all (no signal).
   */
  async signChatPhotos(paths: string[]): Promise<Record<string, string> | null> {
    if (!paths.length) return {};
    const { data, error } = await need().storage.from(CHAT_PHOTOS).createSignedUrls(paths, CHAT_PHOTO_LINK_SECONDS);
    if (error) { fail('chat photo links')(error); return null; }
    const out: Record<string, string> = {};
    for (const row of data ?? []) if (row.path && row.signedUrl && !row.error) out[row.path] = row.signedUrl;
    return out;
  },

  /** Takes your own chat photos down (after an unsend). Best effort: a photo left behind is still only for that chat. */
  async removeChatPhotos(paths: string[]) {
    if (!paths.length) return;
    const { error } = await need().storage.from(CHAT_PHOTOS).remove(paths);
    if (error) fail('chat photo remove')(error);
  },

  /**
   * Takes files of yours down from the public media shelf by their links (a
   * voice note unsent, or one whose message never went). Only links into
   * your own folder (the shelf lets you delete only those): a voice note
   * forwarded from someone else points at theirs, and is left alone. Best effort.
   */
  async removeMedia(me: ID, urls: string[]) {
    const mark = '/object/public/media/';
    const paths = urls
      .map((url) => { const at = url.indexOf(mark); return at < 0 ? '' : decodeURIComponent(url.slice(at + mark.length).split(/[?#]/)[0]); })
      .filter((path) => path.startsWith(`${me}/`));
    if (!paths.length) return;
    const { error } = await need().storage.from('media').remove(paths);
    if (error) fail('media remove')(error);
  },

  /**
   * These people's profiles, for anyone met after the opening load (they joined since, then wrote, followed or posted):
   * the columns it reads, all of them in one ask. Someone with no profile any more is simply not in the answer. Throws
   * when it could not be read. Your own row is asked for along with them: an answer without it was read signed out, when
   * every profile reads as none at all (see ownProfileRow), and says nothing about who is there.
   */
  async fetchPeople(me: ID, userIds: ID[]): Promise<User[]> {
    const ids = [...new Set(userIds)].filter((id) => UUID_RE.test(id) && id !== me);
    // A hundred to a question, side by side.
    const parts = await Promise.all(Array.from({ length: Math.ceil(ids.length / 100) }, async (_, i) => {
      const some = [me, ...ids.slice(i * 100, i * 100 + 100)];
      const named = await need().from('profiles').select(PROFILE_COLUMNS).in('id', some);
      const { data, error } = missingColumn(named.error) ? await need().from('profiles').select('*').in('id', some) : named;
      if (error) throw error;
      const rows = (data ?? []) as unknown as ProfileRow[];
      if (!rows.some((row) => row.id === me)) throw new Error('Couldn’t check who that is just now.');
      // As in the opening load: nobody else's town position, and no tournament plans (only friends who follow each other see those, and the next load brings them).
      return rows.filter((row) => row.id !== me).map((row) => toUser({ ...row, city_lat: null, city_lng: null, profile: { ...(row.profile ?? {}), tournaments: [] } }, 0, 0));
    }));
    return parts.flat();
  },

  /** One conversation with its messages — for one that just started on another phone. Null when it cannot be had, for whatever reason. */
  async fetchConversation(me: ID, conversationId: ID): Promise<{ conversation: Conversation; messages: Message[] } | null> {
    const got = await remote.fetchConversationState(me, conversationId);
    return got === 'gone' ? null : got;
  },

  /**
   * One conversation as it stands now: its people, name, photo, admins, your
   * mute and its newest messages. 'gone' when the database answered and it
   * is not there for you (you were taken out of the group, or everyone left);
   * null when there was no answer (no signal), which says nothing either way.
   * `page`: which messages came, before any is left out for being deleted on
   * this phone, and how far back they reach (null: that is all the chat has).
   */
  async fetchConversationState(me: ID, conversationId: ID): Promise<{ conversation: Conversation; messages: Message[]; page: { ids: Set<ID>; since: string | null } } | 'gone' | null> {
    const db = need();
    const chat = (members: string) => db.from('conversations').select(`*, ${members}`).eq('id', conversationId).maybeSingle();
    const [withHits, msgs, pref] = await Promise.all([
      chat(MEMBERS_AND_HITS),
      db.from('messages').select('*').eq('conversation_id', conversationId).order('created_at', { ascending: false }).limit(MESSAGE_PAGE),
      db.from('conversation_prefs').select('*').eq('conversation_id', conversationId),
    ]);
    const first = withHits.error ? await chat(MEMBERS_NOW) : withHits;
    // A database without member roles (migration 54) is asked again without them.
    const second = first.error ? await chat(MEMBERS_BEFORE_141) : first;
    const conv = second.error ? await chat(MEMBERS_BEFORE_54) : second;
    if (conv.error || msgs.error) return null;
    if (!conv.data) return 'gone';
    const rows = ((msgs.data ?? []) as MessageRow[]).reverse();
    // Which of them your Hidden words hid (migration 117): marked, and not counted as unread.
    const theirs = rows.filter((m) => m.sender_id !== me && m.kind !== 'system' && !!m.body?.trim()).map((m) => m.id);
    // And which you deleted for yourself, left out: a chat opened by its address is here before the load that knows them.
    const [heldList, deleted] = await Promise.all([
      theirs.length ? heldMessageIdsOf(theirs).catch(() => [] as ID[]) : [],
      rows.length ? db.from('hidden_messages').select('message_id').eq('user_id', me).in('message_id', rows.map((m) => m.id)) : { data: [] },
    ]);
    const heldIds = new Set(heldList);
    const gone = new Set(((deleted.data ?? []) as { message_id: string }[]).map((r) => r.message_id));
    const dm = toConversations(me, [conv.data as unknown as ConversationRow], rows.filter((m) => !gone.has(m.id)), toMutes(pref.error ? [] : pref.data), heldIds);
    const messages = heldIds.size ? dm.messages.map((m) => (heldIds.has(m.id) ? { ...m, hiddenByWords: true } : m)) : dm.messages;
    const page = { ids: new Set(rows.map((m) => m.id)), since: rows.length < MESSAGE_PAGE ? null : rows[0].created_at };
    return dm.conversations[0] ? { conversation: dm.conversations[0], messages, page } : null;
  },

  /**
   * The page of messages just before `before` in one chat, oldest first, for
   * scrolling up. `more` says whether there are older ones still. Messages
   * you deleted for yourself are left out, so a page can come short; a page
   * of nothing else is passed over for the one before it.
   */
  async fetchOlderMessages(me: ID, conversationId: ID, before: string): Promise<{ messages: Message[]; more: boolean } | null> {
    const db = need();
    const page = (until: string) => db.from('messages').select('*').eq('conversation_id', conversationId).lt('created_at', until).order('created_at', { ascending: false }).limit(MESSAGE_PAGE);
    const [members, first, hiddenRows] = await Promise.all([
      db.from('conversation_members').select('user_id, last_read_at').eq('conversation_id', conversationId),
      page(before),
      myHiddenMessages(me),
    ]);
    const hidden = new Set(hiddenRows.data.map((r) => r.message_id));
    let msgs = first;
    let rows: MessageRow[] = [];
    let shown: MessageRow[] = [];
    for (let tries = 0; ; tries += 1) {
      if (msgs.error) { fail('older messages')(msgs.error); return null; }
      rows = (msgs.data ?? []) as MessageRow[];
      shown = rows.filter((m) => !hidden.has(m.id));
      if (shown.length || rows.length < MESSAGE_PAGE || tries >= 4) break;
      msgs = await page(rows[rows.length - 1].created_at);
    }
    const conv: ConversationRow = { id: conversationId, updated_at: before, conversation_members: (members.data ?? []) as ConversationRow['conversation_members'] };
    const dm = toConversations(me, [conv], shown.reverse());
    return { messages: await markHeld(me, dm.messages), more: rows.length === MESSAGE_PAGE };
  },

  /**
   * The follows around some people: whom they follow, and (with `andFollowers`)
   * who follows them. For a profile's follower list when it is opened, and for
   * "mutual" counts in search (whom the people you follow follow). Null when
   * they could not be read, never an empty list that looks like nobody.
   */
  async fetchFollowEdges(userIds: ID[], andFollowers: boolean): Promise<{ followerId: ID; followingId: ID }[] | null> {
    const ids = userIds.filter((id) => UUID_RE.test(id)).slice(0, 150);
    if (!ids.length) return [];
    const db = need();
    const list = ids.join(',');
    const { data, error } = await allRows<Edge>((from, to) => db.from('follows').select('follower_id, following_id')
      .or(andFollowers ? `follower_id.in.(${list}),following_id.in.(${list})` : `follower_id.in.(${list})`).order('follower_id').order('following_id').range(from, to), 10000);
    if (error) { fail('follow lists')(error); return null; }
    return data.map((e) => ({ followerId: e.follower_id, followingId: e.following_id }));
  },

  /**
   * What the server says about each of these people (migration 64,
   * open_to_you): whether you may start a chat with them (or add them to a
   * group, or tag them). Never their age. Someone it would not answer about
   * (blocked either way, gone, or past the day's limit of people asked
   * about) is left out. Up to 100 a question, so a longer list is asked in
   * parts. Null when the database has no such question yet (before 64);
   * throws when it could not be asked, so nobody is taken as closed for want
   * of an answer.
   */
  async fetchOpenness(userIds: ID[]): Promise<Record<ID, Openness> | null> {
    const ids = Array.from(new Set(userIds.filter((id) => UUID_RE.test(id))));
    const out: Record<ID, Openness> = {};
    for (let at = 0; at < ids.length; at += 100) {
      const { data, error } = await need().rpc('open_to_you', { ids: ids.slice(at, at + 100) });
      if (error) {
        if (missingFunction(error)) return null;
        fail('open to you')(error);
        throw error;
      }
      for (const r of (data ?? []) as { user_id: string; chat: boolean | null }[]) out[r.user_id] = { chat: r.chat === true };
    }
    return out;
  },
  /**
   * Of these posts, the ones that may show on a court's page for you
   * (migration 64, shown_at_court: the teen rule, as court_rings counts
   * posts). Up to 100 a question, so a longer list is asked in parts. Null
   * when the database has no such question (before 64); throws when it could
   * not be asked.
   */
  async fetchShownAtCourt(postIds: ID[]): Promise<Set<ID> | null> {
    const ids = Array.from(new Set(postIds.filter((id) => UUID_RE.test(id))));
    const out = new Set<ID>();
    for (let at = 0; at < ids.length; at += 100) {
      const { data, error } = await need().rpc('shown_at_court', { post_ids: ids.slice(at, at + 100) });
      if (error) {
        if (missingFunction(error)) return null;
        fail('shown at court')(error);
        throw error;
      }
      for (const r of (data ?? []) as (string | { shown_at_court?: string })[]) {
        const id = typeof r === 'string' ? r : r?.shown_at_court;
        if (id) out.add(id);
      }
    }
    return out;
  },
  /**
   * Which of these people follow you right now. Whether a teen account is
   * open to you depends on it, and the app's own copy is from when it
   * opened, so the pickers ask again before showing a lock as final.
   */
  async fetchFollowersAmong(me: ID, userIds: ID[]): Promise<ID[]> {
    const ids = userIds.filter((id) => UUID_RE.test(id)).slice(0, 150);
    if (!ids.length || !UUID_RE.test(me)) return [];
    const { data, error } = await need().from('follows').select('follower_id').eq('following_id', me).in('follower_id', ids);
    // Thrown, not passed over: an empty answer would read as "nobody follows you" and lock them.
    if (error) { fail('follows')(error); throw error; }
    return ((data ?? []) as { follower_id: string }[]).map((r) => r.follower_id);
  },

  /* ------------------------------ reports (admins) ------------------------------ */

  /** Everyone on the waitlist, newest first. Only admins can read it; for anyone else it is empty. */
  /* --------------------------------------------------------------- health */

  /** A person's days and which sources are connected. Null while the tables do not exist yet. */
  async fetchHealth(me: ID): Promise<{ days: DailyHealth[]; connections: { provider: IntegrationProvider; lastSyncedAt?: string; connectedAt?: string; readsWorkouts?: boolean; readsAllWorkouts?: boolean }[] } | null> {
    const db = need();
    const [d, c] = await Promise.all([
      db.from('health_days').select('*').eq('user_id', me).order('date', { ascending: false }).limit(60),
      db.from('health_connections').select('*').eq('user_id', me),
    ]);
    if (d.error || c.error) return null;
    const days = (d.data ?? []).map((r) => ({
      date: r.date as string, calories: r.calories ?? 0, proteinGrams: r.protein_g ?? 0, carbGrams: r.carb_g ?? 0, fatGrams: r.fat_g ?? 0,
      restingHeartRate: r.resting_hr ?? 0, hrvMs: r.hrv_ms ?? 0, sleepHours: Number(r.sleep_hours ?? 0), recovery: r.recovery ?? 0, steps: r.steps ?? 0,
      // Which source gave each number, so WHOOP's can be kept out of the AI coach.
      sources: (r.sources ?? {}) as Record<string, string>,
    }));
    return {
      days,
      connections: (c.data ?? []).map((r) => ({
        provider: r.provider as IntegrationProvider, lastSyncedAt: r.last_synced_at ?? undefined, connectedAt: r.connected_at ?? undefined,
        // Tennis sessions switched on for this source (migration 58; never without it).
        readsWorkouts: r.reads_workouts === true,
        // Every workout too, its own yes (migration 107; never without it).
        readsAllWorkouts: r.reads_all_workouts === true,
      })),
    };
  },

  /** Writes only the numbers a source gave, leaving another source's numbers on the same day alone. */
  async upsertHealthDays(me: ID, days: (Partial<DailyHealth> & { date: string })[], source: IntegrationProvider) {
    const db = need();
    if (!days.length) return;
    const dates = days.map((d) => d.date);
    const { data: have } = await db.from('health_days').select('date, sources').eq('user_id', me).in('date', dates);
    const known = new Map((have ?? []).map((r) => [r.date as string, (r.sources ?? {}) as Record<string, string>]));
    const col: Record<string, string> = { calories: 'calories', proteinGrams: 'protein_g', carbGrams: 'carb_g', fatGrams: 'fat_g', restingHeartRate: 'resting_hr', hrvMs: 'hrv_ms', sleepHours: 'sleep_hours', recovery: 'recovery', steps: 'steps' };
    const rows = days.map((d) => {
      const row: Record<string, unknown> = { user_id: me, date: d.date, updated_at: new Date().toISOString() };
      const sources = { ...(known.get(d.date) ?? {}) };
      for (const [k, c] of Object.entries(col)) {
        const v = (d as Record<string, unknown>)[k];
        // What a food app says was eaten stays: Apple Health's calories are the ones burned.
        if (k === 'calories' && source === 'apple-health' && sources.calories && caloriesEaten(sources)) continue;
        if (v !== undefined && v !== null) { row[c] = v; sources[c] = source; }
      }
      row.sources = sources;
      return row;
    });
    // Together only the days with the same numbers: in one save every row is written with every column any row has, empty where it has none.
    const alike = new Map<string, Record<string, unknown>[]>();
    for (const row of rows) { const cols = Object.keys(row).join(); alike.set(cols, [...(alike.get(cols) ?? []), row]); }
    for (const group of alike.values()) {
      const { error } = await db.from('health_days').upsert(group, { onConflict: 'user_id,date' });
      if (error) throw new Error(error.message);
    }
  },

  /**
   * `readsWorkouts` turns tennis sessions on or off for a connected source
   * (migration 58); `readsAllWorkouts`, every other workout as well
   * (migration 107), only ever on the person's own yes to it.
   */
  async setHealthConnection(me: ID, provider: IntegrationProvider, connected: boolean, extra?: { readsWorkouts?: boolean; readsAllWorkouts?: boolean }) {
    const db = need();
    if (!connected) {
      const { error, status } = await db.from('health_connections').delete().match({ user_id: me, provider });
      if (error) throw reachedOr(error, status);
      return;
    }
    const cols: Record<string, boolean> = {};
    if (extra?.readsWorkouts !== undefined) cols.reads_workouts = extra.readsWorkouts;
    if (extra?.readsAllWorkouts !== undefined) cols.reads_all_workouts = extra.readsAllWorkouts;
    const tennis = Object.keys(cols).length > 0;
    // Turning tennis sessions on or off is not a sync, so it leaves "Synced …" as it was
    // (every caller has just made or already has the row).
    const row: Record<string, unknown> = tennis ? { user_id: me, provider } : { user_id: me, provider, last_synced_at: new Date().toISOString() };
    let { error, status } = await db.from('health_connections').upsert({ ...row, ...cols });
    // A database before migration 107 (or 58) has no such column: the rest is still saved.
    if (error && 'reads_all_workouts' in cols && /reads_all_workouts/.test(error.message)) {
      delete cols.reads_all_workouts;
      ({ error, status } = await db.from('health_connections').upsert({ ...row, ...cols }));
    }
    if (error && 'reads_workouts' in cols && /reads_workouts/.test(error.message)) {
      delete cols.reads_workouts;
      ({ error, status } = await db.from('health_connections').upsert({ ...row, ...cols }));
    }
    if (error) throw reachedOr(error, status);
  },

  /**
   * The WHOOP function on the server: start, sync, disconnect, and finish (a
   * tennis sign-in collected by this phone). `fresh` (migration 58): the
   * tennis sessions a sync just filed.
   */
  async whoop<T = { url?: string; days?: number; ok?: boolean; fresh?: ID[] }>(path: 'start' | 'finish' | 'sync' | 'disconnect', body: object = {}): Promise<T> {
    const { data, error } = await need().functions.invoke<T & { error?: string }>(`whoop/${path}`, { body });
    if (error) throw new Error('WHOOP is not reachable right now.');
    if (data && (data as { error?: string }).error) throw new Error((data as { error?: string }).error);
    return data as T;
  },

  /* ------------------------------------------------------ coach marketplace */

  fetchCoaching,
  /** Your bookings (as a player) and the paid ones sent to you (as a coach). */
  /** Your bookings, as a player and as a coach. Null when they could not be read. */
  async fetchCoachingRequests(): Promise<CoachingRequest[] | null> {
    const rows = partOf<CoachingRequestRow>(await need().from('coaching_requests').select('*').order('created_at', { ascending: false }));
    return rows ? rows.map(toCoachingRequest) : null;
  },
  /**
   * Whether you agreed to the AI coach sending your details to Anthropic
   * (migration 115). False when you have not, or on a database without it.
   */
  async aiCoachConsent(me: ID): Promise<boolean> {
    const { data, error } = await need().from('ai_coach_consent').select('user_id').eq('user_id', me).maybeSingle();
    if (error) { if (!missingTable(error)) fail('ai coach consent')(error); return false; }
    return !!data;
  },
  /** Agree (or take it back). Resolves false when the database refused or does not have it yet. */
  async setAiCoachConsent(me: ID, agree: boolean): Promise<boolean> {
    const db = need();
    const { error } = agree
      ? await db.from('ai_coach_consent').upsert({ user_id: me }, { onConflict: 'user_id', ignoreDuplicates: true })
      : await db.from('ai_coach_consent').delete().eq('user_id', me);
    if (error) { fail('ai coach consent')(error); return false; }
    return true;
  },
  /** Is Stripe set up on the server? Null when the payments function is not there yet. */
  async paymentsStatus(): Promise<{ on: boolean; feePercent: number } | null> {
    const { data, error } = await need().functions.invoke<{ on: boolean; feePercent: number }>('coach-payments', { body: { mode: 'status' } });
    return error || !data ? null : data;
  },
  checkout: (serviceId: ID, question: string, back: string, videoUrl?: string) => coachPayments<{ url: string; requestId: ID }>('checkout', { serviceId, question, back, videoUrl }),
  /* Codes in the Shop (migration 282). Before it runs, there is no box for a code and no Shop sales. */
  async fetchShopDeal(): Promise<ShopDeal> {
    const { data, error } = await need().rpc('shop_code_deal');
    const d = data as { on?: boolean; discountPercent?: number; shippingCents?: number } | null;
    return !error && d?.on && d.discountPercent ? { on: true, discountPercent: d.discountPercent, shippingCents: d.shippingCents ?? 0 } : { on: false };
  },
  async checkShopCode(code: string): Promise<ShopCode | { error: string }> {
    const { data, error } = await need().rpc('shop_code_check', { p_code: code });
    if (error) return { error: 'offline' };
    const d = data as ({ ok: true } & ShopCode) | { error: string };
    return 'ok' in d ? { code: d.code, name: d.name, discountPercent: d.discountPercent } : d;
  },
  shopCheckout: (itemId: string, size: string, code: string, back: string) => shopCheckout<{ url?: string; paid?: boolean; orderId: ID }>('checkout', { itemId, size, code, back }),
  shopPayments: () => shopCheckout<ShopPayments>('admin-status', {}),
  confirmShopOrder: (orderId: ID) => shopCheckout<{ paid: boolean }>('confirm', { orderId }),
  async fetchMyShopSales(): Promise<ShopSales | null> {
    const { data, error } = await need().rpc('my_shop_sales');
    return error ? null : (data as ShopSales | null);
  },
  async fetchShopAdmin(): Promise<ShopAdmin> {
    const { data, error } = await need().rpc('admin_shop');
    if (error) throw new Error(error.code === 'PGRST202' ? 'Shop codes need their database step (282) first.' : 'Could not load the Shop.');
    return data as ShopAdmin;
  },
  async saveShopSettings(s: ShopSettings): Promise<void> {
    const { error } = await need().rpc('admin_shop_save', { p_who: s.who, p_discount: s.discountPercent, p_cut: s.cutPercent, p_fixed: s.cutFixedCents, p_shipping: s.shippingCents });
    if (error) throw new Error(/sizes yet/.test(error.message) ? 'Add the sizes of at least one piece first.' : /all three/.test(error.message) ? 'Fill in the amounts first.' : 'That didn’t save. Try again.');
  },
  /** Admin: the sizes a piece can be ordered in with a code; none, and codes don't work on it. */
  async saveMerchSizes(itemId: string, sizes: string[]): Promise<void> {
    const { data, error } = await need().from('merch_items').update({ sizes: sizes.length ? sizes : null }).eq('id', itemId).select('id');
    if (error || !data?.length) throw new Error('Those sizes didn’t save. Try again.');
  },
  async markShopOrderPlaced(orderId: ID, placed: boolean): Promise<void> {
    const { error } = await need().rpc('admin_shop_placed', { p_order: orderId, p_placed: placed });
    if (error) throw new Error('That didn’t save. Try again.');
  },
  async markShopCutPaid(affiliateId: ID, cents: number): Promise<void> {
    const { error } = await need().rpc('admin_shop_cut_paid', { p_affiliate: affiliateId, p_cents: cents });
    if (error) throw new Error(/owed/.test(error.message) ? 'What is owed has changed. Pull down to refresh.' : 'That didn’t save. Try again.');
  },
  confirmPayment: (requestId: ID) => coachPayments<{ paid: boolean }>('confirm', { requestId }),
  refundBooking: (requestId: ID) => coachPayments<{ refunded: boolean }>('refund', { requestId }),
  /** No `url` when payouts are already set up: nothing to send the coach to Stripe for. */
  connectPayouts: (back: string) => coachPayments<{ url?: string; ready: boolean }>('connect', { back }),
  checkPayouts: () => coachPayments<{ ready: boolean; started: boolean; due?: number }>('connect-check'),
  payoutDashboard: () => coachPayments<{ url: string }>('dashboard'),
  paymentsAdminStatus: () => coachPayments<{ stripe: boolean; live: boolean; webhook: boolean; feePercent: number }>('admin-status'),
  setupPaymentsWebhook: () => coachPayments<{ webhook: boolean }>('setup-webhook'),

  async answerBooking(requestId: ID, response: string) {
    const { error, status } = await need().rpc('answer_coaching_request', { p_request: requestId, p_response: response });
    if (error) { throwRefusal(error); throw reachedOr(error, status); }
  },
  async startBooking(requestId: ID) {
    await need().rpc('start_coaching_request', { p_request: requestId });
  },
  /** Your own listing: the words on it, and whether it is on the Coaching tab. */
  async updateCoach(coachId: ID, patch: Partial<Pick<Coach, 'headline' | 'credentials' | 'specialties' | 'yearsCoaching' | 'responseTimeHours' | 'listed'>>) {
    const row: Record<string, unknown> = {};
    if (patch.headline !== undefined) row.headline = patch.headline;
    if (patch.credentials !== undefined) row.credentials = patch.credentials;
    if (patch.specialties !== undefined) row.specialties = patch.specialties;
    if (patch.yearsCoaching !== undefined) row.years_coaching = patch.yearsCoaching;
    if (patch.responseTimeHours !== undefined) row.response_time_hours = patch.responseTimeHours;
    if (patch.listed !== undefined) row.listed = patch.listed;
    const { error, status } = await need().from('coaches').update(row).eq('id', coachId);
    if (error) { throwRefusal(error); throw error.code === '23514' ? new Error('Keep the headline to 140 letters.') : reachedOr(error, status); }
  },
  /** Adds a service (under `wanted`, so the same one sent again is still one), or changes one; returns its id. */
  async saveService(coachId: ID, service: CoachService & { active?: boolean }, position: number, wanted: ID): Promise<ID> {
    const row = {
      coach_id: coachId, title: service.title, description: service.description, price_cents: service.priceCents,
      turnaround_hours: service.turnaroundHours, kind: service.kind, active: service.active ?? true, position,
    };
    const isNew = !UUID_RE.test(service.id);
    const { data, error, status } = isNew
      ? await need().from('coach_services').insert({ id: wanted, ...row }).select('id').single()
      : await need().from('coach_services').update(row).eq('id', service.id).select('id').single();
    if (isNew && error?.code === '23505') return wanted;
    if (error) { throwRefusal(error); throw /price_cents/.test(error.message) ? new Error('Prices run from $5 to $1,000.') : error.code === '23514' ? new Error('Keep the title to 80 letters and what the player gets to 600.') : reachedOr(error, status); }
    return (data as { id: string }).id;
  },
  async removeService(serviceId: ID) {
    const { error, status } = await need().from('coach_services').delete().eq('id', serviceId);
    if (error) throw reachedOr(error, status);
  },
  /** One review each per coach. Resolves false when yours is there already (sent before, its answer lost): that one counts. */
  async insertCoachReview(review: CoachReview): Promise<boolean> {
    const { error } = await need().from('coach_reviews').insert({ id: review.id, coach_id: review.coachId, author_id: review.authorId, rating: review.rating, body: review.body });
    if (error?.code === '23505') return false;
    // Said in plain words, never the database's own text: too long (its 1,200-character check), or anything else.
    if (error) { throwRefusal(error); throw new Error(/row-level security/.test(error.message) ? 'You can review a coach once you have had a lesson with them, or they have answered one of your bookings.' : error.code === '23514' ? 'Keep it under 1,200 characters.' : 'Check your connection and try again.'); }
    return true;
  },
  async insertCoachResult(result: CoachResult) {
    const { error } = await need().from('coach_results').insert({ id: result.id, coach_id: result.coachId, client_name: result.clientName, focus: result.focus, before: result.before, after: result.after, weeks: result.weeks, note: result.note ?? null });
    if (error?.code === '23505') return;
    // Said in plain words, as for a review: something past its limit (the form stops at them), or anything else.
    if (error) { throwRefusal(error); throw new Error(error.code === '23514' ? 'One of those is too long. Shorten it and try again.' : 'Check your connection and try again.'); }
  },
  /** Takes a result off your own coach page (migration 35's rule: the page's coach only). Throws when nothing was deleted. */
  async deleteCoachResult(id: ID) {
    const { data, error } = await need().from('coach_results').delete().eq('id', id).select('id');
    if (error) throw new Error(error.message);
    if (!(data ?? []).length) throw new Error('coach result not deleted');
  },
  /** Every application, for the admin's review screen. */
  async fetchAllApplications(): Promise<CoachApplication[]> {
    const { data, error, status } = await need().from('coach_applications').select('*').order('created_at', { ascending: false }).limit(200);
    if (error) throw reachedOr(error, status);
    return ((data ?? []) as CoachApplicationRow[]).map(toCoachApplication);
  },
  async approveCoach(applicationId: ID, note?: string) {
    const { error, status } = await need().rpc('approve_coach', { p_application: applicationId, p_note: note ?? null });
    if (error) throw /approve_coach|does not exist|schema cache/.test(error.message) ? new Error('Run migration 35 in Supabase first.') : reachedOr(error, status);
  },
  async rejectCoach(applicationId: ID, note?: string) {
    const { error, status } = await need().rpc('reject_coach', { p_application: applicationId, p_note: note ?? null });
    if (error) throw reachedOr(error, status);
  },
  /** Admin: every rating above the line waiting for a check (migration 241), those with a link first. Throws when it could not be read. */
  async fetchRatingChecks(): Promise<RatingCheckEntry[]> {
    const { data, error, status } = await need().rpc('rating_checks_for_review');
    if (error) throw missingFunction(error) ? new Error('Run migration 241 in Supabase first.') : reachedOr(error, status);
    return (Array.isArray(data) ? data as Record<string, unknown>[] : []).flatMap((r): RatingCheckEntry[] => {
      const rating = Number(r.rating);
      if (typeof r.user_id !== 'string' || !Number.isFinite(rating)) return [];
      const was = r.approved_rating == null ? NaN : Number(r.approved_rating);
      return [{
        userId: r.user_id,
        name: typeof r.name === 'string' ? shownName(r.name, typeof r.handle === 'string' ? r.handle : '') : '',
        handle: typeof r.handle === 'string' ? r.handle : '',
        system: asSystem(r.system),
        rating,
        ...(typeof r.link === 'string' && r.link ? { link: r.link } : {}),
        status: r.status === 'pending' ? 'pending' : 'needs_link',
        ...(typeof r.submitted_at === 'string' ? { submittedAt: r.submitted_at } : {}),
        ...(Number.isFinite(was) ? { approved: { system: asSystem(r.approved_system), rating: was } } : {}),
      }];
    });
  },
  /**
   * Admin: the rating goes on their profile, only as the admin was shown it (its scale and number). False when it was
   * no longer waiting, or the player changed it meanwhile (another admin got there first, or a new number came).
   */
  async approveRating(userId: ID, system: SkillSystem, rating: number): Promise<boolean> {
    const { data, error, status } = await need().rpc('approve_rating', { p_user: userId, p_system: system, p_rating: rating });
    if (error) throw reachedOr(error, status);
    return data === true;
  },
  /**
   * Admin: the rating stays off their profile, and the app asks them, with the note, for a different link. Only as the
   * admin was shown it (its scale, number and link), as approving does: false when it changed meanwhile.
   */
  async declineRating({ userId, system, rating, link }: RatingCheckEntry, note?: string): Promise<boolean> {
    const ask = { p_user: userId, p_note: note ?? null };
    let { data, error, status } = await need().rpc('decline_rating', { ...ask, p_system: system, p_rating: rating, p_link: link ?? null });
    // A server from before migration 287 takes only who and the note.
    if (error && missingFunction(error)) ({ data, error, status } = await need().rpc('decline_rating', ask));
    if (error) throw reachedOr(error, status);
    return data === true;
  },
  /** A short-lived link to an applicant's résumé (admins only). */
  async resumeLink(path: string): Promise<string | null> {
    const { data } = await need().storage.from('coach-applications').createSignedUrl(path, 600);
    return data?.signedUrl ?? null;
  },

  /* -------------------------------------------------------------- handles */

  /**
   * Whether a handle is free, for the live check as you type: ok, yours,
   * invalid, taken, or held (let go by someone under 14 days ago). Null
   * when the database has no such check yet (migration 34 not run).
   */
  async handleStatus(handle: string): Promise<HandleStatus | null> {
    const { data, error } = await need().rpc('handle_status', { p_handle: handle });
    if (error) return null;
    return data as HandleStatus;
  },

  /** Changes this account's handle. Throws with the database's own plain-English reason when it cannot. */
  async changeHandle(handle: string): Promise<string> {
    const { data, error, status } = await need().rpc('change_handle', { p_handle: handle });
    if (error) {
      if (/change_handle|function .* does not exist|schema cache/i.test(error.message)) {
        throw new Error('Changing usernames is not open yet. Try again soon.');
      }
      throwRefusal(error);
      throw reachedOr(error, status);
    }
    return String(data);
  },

  /**
   * The tournament plans you may see now (migration 123), by person: yours
   * and those of people you follow who follow you back. Undefined on a
   * database without it, or when it could not be asked.
   */
  async fetchTournamentPlans(): Promise<Map<ID, TournamentEntry[]> | undefined> {
    return fetchPlans();
  },

  /* -------------------------------------------------------------- invites */

  /**
   * Claims the invite this person joined through. Answered: `followed` is who
   * was followed (null when no follow was made, or nothing was credited).
   * Not answered (offline, a server hiccup): `ok: false`, so the handle is
   * kept and tried again rather than lost.
   */
  async claimReferral(handle: string): Promise<{ ok: true; followed: ID | null } | { ok: false }> {
    const { data, error } = await need().rpc('claim_referral', { p_handle: handle });
    if (error) return { ok: false };
    return { ok: true, followed: (data as ID | null) ?? null };
  },

  /** Who invited me (migration 80), and whether a code may still be typed. Null when unknown. */
  async myInviter(): Promise<MyInviter | null> {
    const { data, error } = await need().rpc('my_inviter');
    if (error || !data) return null;
    const r = data as MyInviter;
    return r.name ? { ...r, name: shownName(r.name, r.handle) } : r;
  },

  /** "Who invited you?": the player a code or link would credit, matched as the claim matches it; saves nothing. */
  async previewInviteCode(code: string): Promise<InvitePreview | null> {
    const { data, error } = await need().rpc('invite_code_preview', { p_code: code });
    if (error) return missingFunction(error) ? null : { error: 'offline' };
    const r = (data ?? { error: 'not-found' }) as { ok?: boolean; id?: ID; handle?: string; name?: string; avatar_url?: string; error?: string };
    if (r.ok && r.id && r.handle) return { ok: true, id: r.id, handle: r.handle, name: r.name ? shownName(r.name, r.handle) : undefined, avatarUrl: r.avatar_url || undefined };
    return { error: r.error === 'self' || r.error === 'closed' ? r.error : 'not-found' };
  },

  /** "Who invited you?": who a whole code or @username belongs to (migrations 284, 311). Null: the server has no list yet. Rejects when it could not be asked. */
  async searchInviteCodes(q: string): Promise<InviteMatch[] | null> {
    const { data, error } = await need().rpc('invite_code_search', { p_q: q });
    if (error) { if (missingFunction(error)) return null; throw error; }
    return ((data ?? []) as { id: ID; handle: string; name?: string; avatar_url?: string; code?: string; group?: string }[])
      .map((r) => ({ id: r.id, handle: r.handle, name: r.name ? shownName(r.name, r.handle) : undefined, avatarUrl: r.avatar_url || undefined, code: r.code || undefined, group: r.group || undefined }));
  },

  /** "Who did you bring?" (migration 263): the newest players an affiliate can claim. Null: not an affiliate, or no server list yet. Rejects when it could not be asked. */
  async fetchReferralCandidates(): Promise<ReferralCandidate[] | null> {
    const { data, error } = await need().rpc('referral_candidates');
    if (error && !missingFunction(error)) throw error;
    if (error || data === null) return null;
    return ((data ?? []) as { id: ID; handle: string; name?: string; avatar_url?: string; joined_at: string; status?: ReferralCandidate['status'] }[])
      .map((r) => ({ id: r.id, handle: r.handle, name: r.name ? shownName(r.name, r.handle) : undefined, avatarUrl: r.avatar_url || undefined, joinedAt: r.joined_at, status: r.status || undefined }));
  },

  /** "I brought them": asks that person whether it's true (migration 263). */
  async claimReferralOf(id: ID): Promise<ReferralClaimResult> {
    const { data, error } = await need().rpc('claim_referral_of', { p_invitee: id });
    if (error) return 'offline';
    return (data as ReferralClaimResult) ?? 'gone';
  },

  /** The new person's Yes / No to an affiliate's claim (migration 263). */
  async answerReferralClaim(claimId: string, yes: boolean): Promise<ReferralAnswerResult> {
    const { data, error } = await need().rpc('answer_referral_claim', { p_claim: claimId, p_yes: yes });
    if (error) return 'offline';
    return (data as ReferralAnswerResult) ?? 'gone';
  },

  /** The claims made on me and how each stands, so a Yes / No shows only while it can still count. */
  async fetchReferralClaimsForMe(): Promise<{ id: string; status: string }[]> {
    const { data, error } = await need().rpc('referral_claims_for_me');
    if (error) return [];
    return (data ?? []) as { id: string; status: string }[];
  },

  /** For admins: every affiliate who has claimed someone, flagged ones first (migration 263). */
  async fetchAdminReferralClaims(): Promise<AdminReferralRow[]> {
    const { data, error } = await need().rpc('admin_referral_claims');
    if (error) throw new Error(missingFunction(error) ? 'Run migration 263 first.' : error.message);
    return ((data ?? []) as { id: ID; handle: string; name?: string; avatar_url?: string; claims: number; accepted: number; declined: number; pending: number; flagged_at?: string; said_no?: string[] }[])
      .map((r) => ({ id: r.id, handle: r.handle, name: r.name ? shownName(r.name, r.handle) : undefined, avatarUrl: r.avatar_url || undefined, claims: r.claims, accepted: r.accepted, declined: r.declined, pending: r.pending, flaggedAt: r.flagged_at || undefined, saidNo: r.said_no ?? [] }));
  },

  /** "Invited by?" at setup: the inviter's @handle, claimed as an invite link would be (once, never changed). */
  async claimInviteCode(code: string): Promise<InviteCodeResult> {
    const { data, error } = await need().rpc('claim_invite_code', { p_code: code });
    if (error) return { error: 'offline' };
    return (data ?? { error: 'not-found' }) as InviteCodeResult;
  },

  /** Once the birthday says adult: the follow an invite waited on (follow_my_inviter). Who was followed, or null when nothing was made. */
  async followMyInviter(): Promise<ID | null> {
    const { data, error } = await need().rpc('follow_my_inviter');
    if (error) return null;
    return (data as ID | null) ?? null;
  },

  /** How many joined through you: the length of your own list of them, the one the Invites page shows. */
  async countReferrals(_me: ID): Promise<number> {
    return (await remote.fetchMyInvitees())?.length ?? 0;
  },

  /**
   * Which of these phone numbers and emails (from the phone's contacts) are
   * CourtSide players (migration 88). Nothing sent is kept. 'limit' after 10
   * checks in a day; null when the server does not have it yet.
   */
  async matchContacts(phones: string[], emails: string[]): Promise<ContactMatch[] | 'limit' | null> {
    const { data, error } = await need().rpc('match_contacts', { p_phones: phones.slice(0, 3000), p_emails: emails.slice(0, 3000) });
    if (error || !data) return null;
    const result = data as { matches?: ContactMatch[]; error?: string };
    if (result.error === 'limit') return 'limit';
    return result.matches?.map((m) => (m.name ? { ...m, name: shownName(m.name, m.handle) } : m)) ?? null;
  },
  /** The phone number linked to this account and confirmed by text, in +digits form, or null. */
  async myPhone(): Promise<string | null> {
    const { data } = await need().auth.getUser();
    const phone = data.user?.phone_confirmed_at ? data.user.phone : '';
    return phone ? `+${phone.replace(/^\+/, '')}` : null;
  },
  /** Texts a 6-digit code to this number; confirmPhoneLink finishes the link. Throws a readable message. */
  async startPhoneLink(phone: string) {
    const { error } = await need().auth.updateUser({ phone });
    if (error) throw new Error(phoneError(error.message));
  },
  async confirmPhoneLink(phone: string, code: string) {
    const { error } = await need().auth.verifyOtp({ phone, token: code, type: 'phone_change' });
    if (error) throw new Error(phoneError(error.message));
  },
  async unlinkPhone() {
    const { error } = await need().rpc('unlink_my_phone');
    if (error) throw new Error('That didn’t go through. Try again.');
  },
  /** Everyone who joined through my link or code: counted, or what is still missing (migration 85). Null while the function is missing. */
  async fetchMyInvitees(): Promise<Invitee[] | null> {
    const { data, error } = await need().rpc('my_invitees');
    if (error || !Array.isArray(data)) return null;
    return (data as Invitee[]).map((r) => (r.name ? { ...r, name: shownName(r.name, r.handle) } : r));
  },
  /**
   * My own numbers as an affiliate (migration 147): earned, paid, owed, counted,
   * and my short code when I have one (migration 157).
   * Null for everyone who is not on the server's affiliates list: the Invites page is
   * then the plain one. Throws when it could not be asked (no connection, the function
   * missing), so the page can tell that from a no (an affiliate taken off the list).
   */
  async fetchMyAffiliate(): Promise<AffiliateStats | null> {
    const { data, error } = await need().rpc('my_affiliate_stats');
    if (error) throw new Error(error.message);
    if (!data || typeof data !== 'object') return null;
    const row = data as Partial<AffiliateStats> & { affiliate?: boolean };
    if (row.affiliate !== true) return null;
    const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
    const paidCents = n(row.paidCents);
    const owedCents = n(row.owedCents);
    return {
      invited: n(row.invited), qualified: n(row.qualified), paid: n(row.paid), paidCents, owed: n(row.owed), owedCents,
      earnedCents: n(row.earnedCents) || paidCents + owedCents, rateCents: n(row.rateCents) || 100,
      lastPaidAt: typeof row.lastPaidAt === 'string' ? row.lastPaidAt : undefined,
      code: typeof row.code === 'string' && /^[a-z0-9_]{3,24}$/.test(row.code) ? row.code : undefined,
      link: readLinkDownloads((row as { link?: unknown }).link),
    };
  },

  /**
   * "Opened the app today" (migration 110): one row per person per day, for
   * the owner's day-1 / day-7 return numbers. `day` is the phone's own date.
   * Never throws: 'missing' while the database does not have it yet, 'failed'
   * for anything else (offline, a hiccup), so the caller can try again later.
   */
  async noteAppOpen(platform: 'ios' | 'android' | 'web' | 'other', day: string): Promise<'ok' | 'missing' | 'failed'> {
    try {
      const { error } = await need().rpc('note_app_open', { p_platform: platform, p_day: day });
      if (!error) return 'ok';
      return missingFunction(error) ? 'missing' : 'failed';
    } catch {
      return 'failed';
    }
  },

  /**
   * Whether you have ever opened the app on an iPhone or Android phone, or
   * a phone holds your alerts (has_phone_app, migration 167; R3, Oct 20
   * sweep). Only ever about the caller. Null while the function is missing
   * or the ask fails, so the website never nags someone it cannot be sure of.
   */
  async hasPhoneApp(): Promise<boolean | null> {
    try {
      const { data, error } = await need().rpc('has_phone_app');
      if (error || typeof data !== 'boolean') return null;
      return data;
    } catch {
      return null;
    }
  },

  /** Whether the first move works: day-one movers, and week-two returns for movers vs everyone else. Null while the function is missing. */
  async fetchFirstDayStats(): Promise<FirstDayStats | null> {
    const { data, error } = await need().rpc('first_day_stats');
    if (error || !data) return null;
    return data as FirstDayStats;
  },
  /**
   * Admin: of the players who joined each week, how many opened the app
   * again the next day and a week later (retention_summary, migration 110).
   * It counts any open of the app, not only Feed views, so a player who
   * only uses the map or Discussions counts too. Newest week first; null
   * when it could not be had.
   */
  async fetchComebackWeeks(weeks = 8): Promise<ComebackWeek[] | null> {
    // The window starts on a Sunday (UTC, as retention_summary counts days), so the oldest week is a whole one:
    // this week so far, plus `weeks - 1` full weeks before it. A plain weeks × 7 days cut the oldest week short.
    const sinceSunday = new Date().getUTCDay();
    const { data, error } = await need().rpc('retention_summary', { p_days: (weeks - 1) * 7 + sinceSunday + 1 });
    if (error || !Array.isArray(data)) return null;
    const byWeek = new Map<string, ComebackWeek>();
    for (const r of data as Record<string, unknown>[]) {
      const joined = Number(r.new_users) || 0;
      if (!joined || typeof r.day !== 'string') continue;
      // Weeks start on Sunday, the way the sign-up numbers are read elsewhere.
      const day = new Date(`${r.day}T00:00:00Z`);
      day.setUTCDate(day.getUTCDate() - day.getUTCDay());
      const week = day.toISOString().slice(0, 10);
      const w = byWeek.get(week) ?? { week, joined: 0, day1Of: 0, day1Back: 0, day7Of: 0, day7Back: 0 };
      w.joined += joined;
      // A day whose next day (or seventh day) has not come yet is left out of that share.
      if (r.day1_rate !== null && r.day1_rate !== undefined) { w.day1Of += joined; w.day1Back += Number(r.day1_back) || 0; }
      if (r.day7_rate !== null && r.day7_rate !== undefined) { w.day7Of += joined; w.day7Back += Number(r.day7_back) || 0; }
      byWeek.set(week, w);
    }
    return [...byWeek.values()].sort((a, b) => (a.week < b.week ? 1 : -1));
  },

  /**
   * Admin: everyone who made an account in the last `days` days (at most
   * 30), newest first, with whether they are a known adult and have posted
   * (admin_new_players, migration 168). Null when it could not be had (or
   * the function is not on the database yet).
   */
  async fetchNewPlayers(days = 7): Promise<NewPlayer[] | null> {
    const { data, error } = await need().rpc('admin_new_players', { p_days: days });
    if (error || !Array.isArray(data)) return null;
    return (data as { id: unknown; joined_at: unknown; adult: unknown; posted: unknown }[])
      .filter((r) => typeof r.id === 'string' && typeof r.joined_at === 'string')
      .map((r) => ({ id: r.id as string, joinedAt: r.joined_at as string, adult: r.adult === true, posted: r.posted === true }));
  },

  /**
   * The Question of the week (migration 169): the pinned thread's id and
   * when it was pinned, or null when none is pinned (or the pin is older
   * than 7 days, or the thread was taken down). Undefined when it could not
   * be asked (or the function is not on the database yet).
   */
  async fetchQuestionOfWeek(): Promise<PinnedQuestion | null | undefined> {
    const { data, error } = await need().rpc('question_of_week');
    if (error || !Array.isArray(data)) return undefined;
    const row = data[0] as { question_id?: unknown; pinned_at?: unknown } | undefined;
    return row && typeof row.question_id === 'string' && typeof row.pinned_at === 'string' ? { id: row.question_id, pinnedAt: row.pinned_at } : null;
  },
  /**
   * Admin: whether this thread may be pinned (its author is known to be an
   * adult, and it is not taken down). Null when it could not be asked.
   */
  async questionPinnable(id: ID): Promise<boolean | null> {
    const { data, error } = await need().rpc('question_pinnable', { p_question: id });
    if (error || typeof data !== 'boolean') return null;
    return data;
  },
  /** Admin: pins a thread as Question of the week (the last one comes off), or with null takes the pin off. False when refused or not done. */
  async pinQuestionOfWeek(id: ID | null): Promise<boolean> {
    const { data, error } = await need().rpc('pin_question_of_week', { p_question: id });
    if (error) { fail('pin question of the week')(error); return false; }
    return data === true;
  },

  /** Admin: everyone who has invited anyone, with what is owed. Throws (so the page can say so) when refused or missing. */
  async fetchInviteSummary(): Promise<InviteSummaryRow[]> {
    const { data, error } = await need().rpc('admin_invite_summary');
    if (error) throw new Error(missingFunction(error) ? 'The Invites page needs migration 71 in Supabase.' : error.message);
    return ((data ?? []) as (InviteSummaryRow & { link?: unknown })[]).map((r) => ({ ...r, name: shownName(r.name, r.handle), link: readLinkDownloads(r.link) }));
  },
  /** Admin: what each website link brought in the last `days` days and all time (migration 161). */
  async fetchLinkStats(days: number): Promise<LinkStatRow[]> {
    const { data, error } = await need().rpc('admin_link_stats', { p_days: days });
    if (error) throw new Error(missingFunction(error) ? 'The Links page needs migration 161 in Supabase.' : error.message);
    const n = (v: unknown) => Number(v) || 0;
    return ((data ?? []) as Record<string, unknown>[]).map((r) => ({
      label: String(r.label ?? ''),
      visitors: n(r.visitors), appTaps: n(r.app_taps), webTaps: n(r.web_taps), emails: n(r.emails),
      visitorsAll: n(r.visitors_all), appTapsAll: n(r.app_taps_all), webTapsAll: n(r.web_taps_all), emailsAll: n(r.emails_all),
      signups: n(r.signups), signupsAll: n(r.signups_all),
    }));
  },
  /**
   * A tap on "Get the app" in the web app, for the link a guest came through (migration 161's
   * log_link_event: the label, the kind and the browser's own random id; never who they are).
   * The server ignores labels that are not ours, a handle or a code, and says nothing back.
   */
  async logLinkEvent(label: string, kind: 'app' | 'web' | 'visit', visitor: string): Promise<void> {
    await need().rpc('log_link_event', { p_label: label, p_kind: kind, p_visitor: visitor });
  },
  /**
   * A new account made on the website after coming through a link (migration 165): counted once
   * per account, only for accounts made in the last two days. 'ok' once the server has answered
   * (counted or not: it never says which), so the label can be let go.
   */
  async noteSignupSource(label: string): Promise<'ok' | 'missing' | 'failed'> {
    try {
      const { error } = await need().rpc('note_signup_source', { p_label: label });
      if (!error) return 'ok';
      return missingFunction(error) ? 'missing' : 'failed';
    } catch {
      return 'failed';
    }
  },
  /**
   * "How did you find CourtSide?" at setup (migration 166): saves your own answer, or takes it
   * back (null). 'ok' once saved; 'refused' when the server would not take it (an answer not on
   * the list, or more than 7 days after the account was made); 'missing' before migration 166.
   */
  async setFoundVia(choice: FoundVia | null): Promise<'ok' | 'refused' | 'missing' | 'failed'> {
    try {
      const { data, error } = await need().rpc('set_found_via', { p_choice: choice });
      if (error) return missingFunction(error) ? 'missing' : 'failed';
      return data === false ? 'refused' : 'ok';
    } catch {
      return 'failed';
    }
  },
  /** Admin: for the accounts made in the last `days` days, how many picked each answer, and how many did not (migration 166). */
  async fetchFoundVia(days: number): Promise<FoundViaRow[]> {
    const { data, error } = await need().rpc('admin_found_via', { p_days: days });
    if (error) throw new Error(missingFunction(error) ? '“How people found us” needs migration 166 in Supabase.' : error.message);
    return ((data ?? []) as { choice: string; people: unknown }[]).map((r) => ({ choice: r.choice as FoundViaRow['choice'], people: Number(r.people) || 0 }));
  },
  /** Admin: the people one person brought. */
  async fetchInvitees(referrer: ID): Promise<InviteeRow[]> {
    const { data, error } = await need().rpc('admin_invitees', { referrer });
    if (error) throw new Error(missingFunction(error) ? 'The Invites page needs migration 71 in Supabase.' : error.message);
    return ((data ?? []) as InviteeRow[]).map((r) => ({ ...r, name: shownName(r.name, r.handle) }));
  },
  /**
   * Admin: one payout for an affiliate's players (at their rate) and downloads from their link (50¢
   * each), together (migration 242). The server refuses more than is owed of either, and anyone
   * not an affiliate. Before migration 242 runs, players alone go through markInvitesPaid.
   */
  async markAffiliatePaid(referrer: ID, players: number, downloads: number, note?: string): Promise<void> {
    const { error } = await need().rpc('admin_mark_affiliate_paid', { referrer, players, downloads, note: note ?? null });
    if (!error) return;
    if (missingFunction(error) && downloads === 0) return remote.markInvitesPaid(referrer, players, note);
    throw new Error(/only \d+ (downloads )?owed/.test(error.message) ? 'Some of that was already marked paid. The numbers are refreshed.'
      : /not an affiliate/.test(error.message) ? 'They are not on the affiliates list, so nothing is owed to them.'
      : missingFunction(error) ? 'Paying for downloads needs migration 242 in Supabase.'
      : error.message);
  },
  /** Admin: records a payout covering `count` qualified players. The server refuses more than is owed, and anyone not an affiliate (migration 156). */
  async markInvitesPaid(referrer: ID, count: number, note?: string): Promise<void> {
    const { error } = await need().rpc('admin_mark_invites_paid', { referrer, count, note: note ?? null });
    if (error) {
      throw new Error(/only \d+ owed/.test(error.message) ? 'Some of that was already marked paid. The numbers are refreshed.'
        : /not an affiliate/.test(error.message) ? 'They are not on the affiliates list, so nothing is owed to them.'
        : error.message);
    }
  },

  /**
   * Reward picks (migration 244, affiliate_reward_picks): what an affiliate
   * picked for each reward step they reached. My own, oldest step first.
   * Throws when it could not be asked (before migration 244 runs too), so the
   * Invites page keeps showing "Unlocked" without a Choose it could not save.
   */
  async fetchMyRewardPicks(me: ID): Promise<RewardPick[]> {
    const { data, error } = await need().from('affiliate_reward_picks').select(REWARD_PICK_COLUMNS).eq('affiliate_id', me).order('tier');
    if (error) throw new Error(missingTable(error) ? 'Reward picks need migration 244 in Supabase.' : error.message);
    return ((data ?? []) as RewardPickRow[]).map(toRewardPick);
  },
  /**
   * Saves my pick for a step: a new one, or a change to one not sent yet. The
   * server refuses a step not reached and a pick already sent (row-level
   * security, migration 244); each comes back as a plain sentence.
   */
  async saveRewardPick(me: ID, pick: RewardPickInput, existing: boolean): Promise<RewardPick> {
    const db = need();
    const fields = { item: pick.item, colour: pick.colour, size: pick.size };
    const change = async () => {
      const { data, error } = await db.from('affiliate_reward_picks').update(fields)
        .eq('affiliate_id', me).eq('tier', pick.tier).is('sent_at', null).select(REWARD_PICK_COLUMNS).maybeSingle();
      if (error) throw error;
      // Nothing changed: it was sent in the meantime (or this step is not theirs).
      if (!data) throw new Error('This one has been sent, so it can’t be changed now.');
      return toRewardPick(data as RewardPickRow);
    };
    try {
      if (existing) return await change();
      const { data, error } = await db.from('affiliate_reward_picks').insert({ affiliate_id: me, ...fields, tier: pick.tier })
        .select(REWARD_PICK_COLUMNS).single();
      // Picked already (on another phone): change that one instead.
      if (error?.code === '23505') return await change();
      if (error) throw error;
      return toRewardPick(data as RewardPickRow);
    } catch (e) {
      const err = e as { code?: string; message?: string };
      if (err.code === '42501' || /row-level security/i.test(err.message ?? '')) throw new Error('That step isn’t unlocked yet, or it has been sent.');
      if (err.code && missingTable({ code: err.code, message: err.message ?? '' })) throw new Error('Reward picks need migration 244 in Supabase.');
      throw e instanceof Error ? e : new Error(err.message ?? 'That didn’t save.');
    }
  },
  /** Admin: every affiliate's picks, the ones not sent yet first (migration 244). */
  async fetchRewardPicks(): Promise<RewardPick[]> {
    const { data, error } = await need().from('affiliate_reward_picks').select(REWARD_PICK_COLUMNS)
      .order('sent_at', { ascending: false, nullsFirst: true }).order('tier').limit(1000);
    if (error) throw new Error(missingTable(error) ? 'Reward picks need migration 244 in Supabase.' : error.message);
    return ((data ?? []) as RewardPickRow[]).map(toRewardPick);
  },
  /** Admin: marks one pick sent (the server stamps its own time), as it was on screen: changed since, it is refused. After this the affiliate can't change it. */
  async markRewardPickSent({ affiliateId, tier, item, colour, size }: RewardPick): Promise<RewardPick> {
    let ask = need().from('affiliate_reward_picks').update({ sent_at: new Date().toISOString() })
      .eq('affiliate_id', affiliateId).eq('tier', tier).eq('item', item).is('sent_at', null);
    ask = colour === null ? ask.is('colour', null) : ask.eq('colour', colour);
    ask = size === null ? ask.is('size', null) : ask.eq('size', size);
    const { data, error } = await ask.select(REWARD_PICK_COLUMNS).maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) throw new Error('That pick was already marked sent, or was changed. The list is refreshed.');
    return toRewardPick(data as RewardPickRow);
  },

  /** Just enough of some posts to show them small: their picture and what kind they are. For notifications. Null when they could not be read. */
  async fetchPostThumbs(ids: ID[]): Promise<Record<ID, { thumb?: string; kind: Post['kind']; crop?: MediaCrop; by?: ID }> | null> {
    const wanted = ids.filter((id) => UUID_RE.test(id));
    if (!wanted.length) return {};
    // A hundred at a time, so one that doesn't come has gone (or isn't yours to see), never one that wasn't asked for.
    const asks = await Promise.all(Array.from({ length: Math.ceil(wanted.length / 100) }, (_, i) => need().from('posts').select('id, author_id, kind, image_url, thumbnail_url, orientation, crop').in('id', wanted.slice(i * 100, (i + 1) * 100))));
    if (asks.some(({ data, error }) => error || !data)) return null;
    return Object.fromEntries((asks.flatMap(({ data }) => data ?? []) as { id: string; author_id: string; kind: Post['kind']; image_url: string | null; thumbnail_url: string | null; orientation: string | null; crop: MediaCrop | null }[])
      .map((r) => [r.id, { thumb: media(r.thumbnail_url ?? r.image_url), kind: r.kind, crop: cropOf(r), by: r.author_id }]));
  },
  /** What was posted at a court: posts tagged within a few hundred feet of it, newest first. Empty before migration 51. */
  async fetchCourtPosts(at: { lat: number; lng: number }): Promise<Post[]> {
    const { data, error } = await need().from('posts').select('*')
      .gte('court_lat', at.lat - 0.0025).lte('court_lat', at.lat + 0.0025)
      .gte('court_lng', at.lng - 0.003).lte('court_lng', at.lng + 0.003)
      .eq('archived', false).order('created_at', { ascending: false }).limit(12);
    if (error || !data) return [];
    return (data as PostRow[]).map(toPost);
  },
  /**
   * A court's own page: the posts tagged there, a page at a time, newest
   * first. Whole posts (likes, saves, comments), so they join the app's and
   * open in a reel. The box is just past 0.15 mi each way, on the court-spot
   * index; the app then keeps only those within 0.15 mi. `oldest` is the
   * next page's cursor, taken before removed posts are dropped.
   */
  async fetchCourtPage(at: { lat: number; lng: number }, before?: string): Promise<{ posts: Post[]; comments: Comment[]; more: boolean; oldest: string | null } | null> {
    const dLat = 0.0022; // ≈ 245 m, just past 0.15 mi
    const dLng = dLat / Math.max(0.2, Math.cos((at.lat * Math.PI) / 180));
    let q = need().from('posts').select(POST_SELECT)
      .gte('court_lat', at.lat - dLat).lte('court_lat', at.lat + dLat)
      .gte('court_lng', at.lng - dLng).lte('court_lng', at.lng + dLng)
      .eq('archived', false);
    if (before) q = q.lt('created_at', before);
    const { data, error } = await q.order('created_at', { ascending: false }).limit(POST_PAGE);
    if (error) { fail('court posts')(error); return null; }
    const rows = (data ?? []) as FullPostRow[];
    return { ...(await toPostsHeld(rows)), more: rows.length === POST_PAGE, oldest: rows.length ? rows[rows.length - 1].created_at : null };
  },
  /** One post by id, for a page opened from a link before the feed has it. */
  async fetchPost(id: ID): Promise<{ posts: Post[]; comments: Comment[] } | null> {
    if (!UUID_RE.test(id)) return null;
    const { data, error, status } = await need().from('posts').select(POST_SELECT).eq('id', id).limit(1);
    if (error && unanswered(error, status)) throw new Error(`post not read: ${error.message}`);
    if (error || !data?.length) return null;
    return toPostsHeld(data as FullPostRow[]);
  },

  /** Every comment on one post, newest first: a very busy one comes with only its newest (wholeCounts). Null when they could not be read. */
  async fetchAllComments(postId: ID): Promise<Comment[] | null> {
    const { data, error } = await allRows<CommentRow>((from, to) => need().from('comments').select('*, comment_likes(user_id)').eq('post_id', postId).order('created_at', { ascending: false }).order('id').range(from, to), 5000);
    if (error) { fail('all comments')(error); return null; }
    // Whether your Hidden words hid any written since the last full read (migration 117); only ever yours are found.
    const me = heldOwner();
    if (me) await learnHeld(sinceHeldRead(data.filter((c) => c.author_id !== me)));
    return data.map(toComment);
  },

  /** First posts from the last month, newest first: the founder's list of people to welcome. */
  async fetchFirstPosts(): Promise<{ posts: Post[]; comments: Comment[] } | null> {
    const since = new Date(Date.now() - 30 * 86_400_000).toISOString();
    const { data, error } = await need().from('posts').select(POST_SELECT).eq('is_first', true).gte('created_at', since).order('created_at', { ascending: false }).limit(80);
    if (error) return null;
    return toPostsHeld((data ?? []) as FullPostRow[]);
  },

  /** Everyone on the waitlist, newest first. Admins only. Null when it could not be read. */
  async fetchWaitlist(): Promise<WaitlistEntry[] | null> {
    const { data, error } = await allRows<{ id: string; email: string; name: string | null; source: string | null; referred_by: string | null; created_at: string }>(
      (from, to) => need().from('waitlist').select('id, email, name, source, referred_by, created_at').order('created_at', { ascending: false }).range(from, to), 20000);
    if (error) { fail('waitlist')(error); return null; }
    return data.map((r) => ({ id: r.id, email: r.email, name: r.name ?? undefined, source: r.source ?? undefined, referredBy: r.referred_by ?? undefined, createdAt: r.created_at }));
  },
  /** The beta invite email: the counts, or (send) mail everyone still waiting, top of the list first. Admins only. */
  async betaInvites(send: boolean): Promise<BetaInviteStatus | null> {
    const { data, error } = await need().functions.invoke('waitlist-welcome', { body: { invite: true, dry: !send } });
    if (error || !data || typeof (data as BetaInviteStatus).total !== 'number') { if (error) fail('beta invites')(error); return null; }
    return data as BetaInviteStatus;
  },
  /** Notes left in the build log's feedback box, newest first. Admins only. Null when they could not be read. */
  async fetchSiteFeedback(): Promise<SiteFeedback[] | null> {
    const { data, error } = await allRows<{ id: string; message: string; email: string | null; created_at: string }>(
      (from, to) => need().from('site_feedback').select('id, message, email, created_at').order('created_at', { ascending: false }).order('id').range(from, to));
    if (error) { fail('site feedback')(error); return null; }
    return data.map((r) => ({ id: r.id, message: r.message, email: r.email ?? undefined, createdAt: r.created_at }));
  },

  /** Takes one row off the waitlist or out of the feedback box. Admins only; resolves false when refused. */
  async removeFromWaitlistPage(table: 'waitlist' | 'site_feedback', id: string): Promise<boolean> {
    const { data, error } = await need().from(table).delete().eq('id', id).select('id');
    if (error) { fail('remove from ' + table)(error); return false; }
    return (data ?? []).length > 0;
  },

  /**
   * How many reports are open, for Settings' Reports row: the database counts
   * them (no rows come back), on the status index. Only admins can read
   * reports, so anyone else gets 0. Null when it could not be counted.
   */
  async countOpenReports(): Promise<number | null> {
    const { count, error } = await need().from('reports').select('id', { count: 'exact', head: true }).eq('status', 'open');
    if (error) { fail('open reports')(error); return null; }
    return count ?? 0;
  },

  /** Every open report, then the newest 300 closed ones, each newest first. Only admins can read them; for anyone else the list is empty. Null when they could not be loaded. */
  async fetchReports(): Promise<AdminReport[] | null> {
    // Asked for apart, so an old open one is never pushed out by newer closed ones.
    const [waiting, closed] = await Promise.all([
      need().from('reports').select('*').eq('status', 'open').order('created_at', { ascending: false }).limit(1000),
      need().from('reports').select('*').neq('status', 'open').order('created_at', { ascending: false }).limit(300),
    ]);
    const error = waiting.error ?? closed.error;
    if (error) { fail('reports')(error); return null; }
    // By id: one closed between the two answers is in both.
    const rows = [...new Map([...waiting.data ?? [], ...closed.data ?? []].map((r) => [(r as ReportRow).id, r as ReportRow])).values()];
    return rows.map((r) => {
      const [kind, id] = (r.target ?? '').split(':');
      // A report about one message names it in the reason ("message:<id>"); the card points at it.
      const messageId = /^message:([0-9a-f-]{36})$/i.exec(r.reason ?? '')?.[1];
      // A reported AI coach answer or week (ai-coach.tsx) has nothing to open: the card says what it said.
      const aiWords = kind === 'ai-reply' || kind === 'ai-plan' ? (r.target ?? '').slice(kind.length + 1) : undefined;
      return {
        id: r.id, reporterId: r.reporter_id ?? undefined, userId: r.target_user_id ?? undefined,
        kind: aiWords !== undefined ? 'ai-coach' : (ITEM_KINDS as string[]).includes(kind) || (OTHER_KINDS as string[]).includes(kind) || kind === 'conversation' ? kind as AdminReport['kind'] : 'profile', targetId: aiWords === undefined ? id || undefined : undefined,
        // A message report's reason is only its id: the card marks the message itself.
        messageId, reason: messageId ? undefined : aiWords !== undefined ? `AI coach ${kind === 'ai-plan' ? 'week' : 'answer'}: “${aiWords}”` : r.reason || undefined,
        createdAt: r.created_at, status: (r.status ?? 'open') as AdminReport['status'], reviewedAt: r.reviewed_at ?? undefined,
      };
    });
  },
  /**
   * What was reported, as it stands: a post or hit (removed or not: admins
   * can see removed ones), or the words of a thread, reply, comment or coach
   * question or reply, and why it was taken down. Null when it is gone.
   * Rejects when it could not be read, so the screen never says "gone" for that.
   */
  async fetchReportedItem(kind: ReportedItemKind, id: ID): Promise<ReportedItem | null> {
    // An open hit's own read rules have no exception for admins (a teen's,
    // an invite-only one, someone blocked): the database hands over this one
    // hit, and only once it is reported (migration 126), as for a chat.
    if (kind === 'hit-request') {
      const { data, error } = await need().rpc('report_hit_context', { hit: id });
      if (!error) {
        if (!data || typeof data !== 'object') return null;
        const raw = data as { title?: unknown; note?: unknown; place?: unknown };
        const words = [typeof raw.title === 'string' ? raw.title : null, typeof raw.note === 'string' ? raw.note : null, typeof raw.place === 'string' && raw.place.trim() ? `At ${raw.place}` : null]
          .filter((x): x is string => !!x && !!x.trim()).join(' · ');
        return { body: words, removed: false };
      }
      // Before migration 126: whatever the admin's own read rules let through.
      if (!missingFunction(error)) { fail('reported hit')(error); throw new Error(error.message); }
    }
    type Row = { title?: string | null; body?: string | null; caption?: string | null; image_url?: string | null; thumbnail_url?: string | null; note?: string | null; place?: { name?: unknown } | null; post_id?: string | null; story_id?: string | null; question_id?: string | null; video_url?: string | null; slide_videos?: unknown; media_url?: string | null; media_kind?: string | null; media_thumb?: string | null } & RemovedColumns;
    const shown = (table: string, row: Row): ReportedItem => {
      // An open hit has no words but its note, so its place goes with them.
      const where = table === 'hit_requests' && typeof row.place?.name === 'string' ? `At ${row.place.name}` : null;
      const words = [row.title, row.body ?? row.caption ?? row.note, where].filter((x): x is string => !!x && !!x.trim()).join(' · ');
      const removed = removedOf(row);
      // A comment, reply or coach reply opens where it sits: its post or Instant, its thread, its question.
      const parentId = kind === 'comment' ? row.story_id ?? row.post_id ?? undefined : kind === 'answer' || kind === 'coach-reply' ? row.question_id ?? undefined : undefined;
      const photos = table === 'posts' ? carouselOf(row as PostRow) : undefined;
      const videos = [row.video_url, ...(Array.isArray(row.slide_videos) ? row.slide_videos : []), row.media_kind === 'video' ? row.media_url : null]
        .filter((v): v is string => typeof v === 'string' && !!v).map((v) => media(v)).filter((v): v is string => !!v);
      return {
        body: words, picture: media(row.thumbnail_url ?? row.image_url ?? row.media_thumb ?? (row.media_kind === 'photo' ? row.media_url : null)), ...(videos.length ? { videos } : {}), removed: !!removed, ...(removed ? { reason: removed.reason } : {}),
        ...(parentId ? { parentId } : {}), ...(table === 'story_comments' ? { onHit: true } : {}), ...(photos ? { photos } : {}),
      };
    };
    // Everything else reported comes from one place on the server, which says so when it is gone.
    if (kind !== 'hit-request') {
      const { data, error } = await need().rpc('report_item_context', { p_kind: kind, p_id: id });
      if (!error) return data && typeof data === 'object' ? shown(String((data as { source?: unknown }).source ?? ''), data as Row) : null;
      if (!missingFunction(error)) { fail('reported item')(error); throw new Error(error.message); }
    }
    // A server without that yet: straight from the tables, where an empty answer is not proof that it is gone.
    const tables: Record<ReportedItemKind, string[]> = {
      post: ['posts'], hit: ['stories'], 'hit-request': ['hit_requests'], question: ['questions'], answer: ['answers'],
      // A comment is under a post or under a hit: whichever has it.
      comment: ['comments', 'story_comments'], 'coach-question': ['coach_questions'], 'coach-reply': ['coach_replies'],
      // A tip on the tips board (account sweep, Oct 5).
      tip: ['tips'],
    };
    for (const table of tables[kind]) {
      const { data, error } = await need().from(table).select('*').eq('id', id).maybeSingle();
      if (!error && data) return shown(table, data as Row);
    }
    throw new Error('not readable');
  },
  /**
   * A reported chat, for the admin's Reports screen: admins cannot read
   * chats they are not in, so the database hands over just this much, and
   * only for a chat someone reported. Null when it is gone, or on a
   * database without it yet (migration 54).
   */
  async fetchReportedChat(conversationId: ID): Promise<ReportedChat | null> {
    const { data, error } = await need().rpc('report_chat_context', { conv: conversationId });
    if (error) { if (!missingFunction(error)) fail('reported chat')(error); return null; }
    if (!data || typeof data !== 'object') return null;
    const raw = data as { title?: unknown; is_group?: unknown; members?: unknown; messages?: unknown };
    const lines = Array.isArray(raw.messages) ? raw.messages as { id?: unknown; sender?: unknown; body?: unknown; kind?: unknown; created_at?: unknown; photos?: unknown }[] : [];
    return {
      title: typeof raw.title === 'string' && raw.title.trim() ? raw.title : undefined,
      isGroup: raw.is_group === true,
      memberIds: Array.isArray(raw.members) ? raw.members.filter((m): m is string => typeof m === 'string') : [],
      messages: lines
        .filter((m) => typeof m.sender === 'string' && typeof m.created_at === 'string')
        .map((m) => ({
          id: typeof m.id === 'string' ? m.id : undefined,
          senderId: m.sender as string, body: typeof m.body === 'string' ? m.body : '', kind: typeof m.kind === 'string' ? m.kind : 'text', createdAt: m.created_at as string,
          photos: m.kind === 'photo' ? toChatPhotos(m.photos) : undefined,
        })),
    };
  },
  /**
   * An admin takes one message out of a reported chat (an abusive photo,
   * say): gone for everyone in it at once, then its photos are taken off the
   * private shelf (migration 61 lets an admin do both, for a reported chat
   * only). False when the database refused.
   */
  async removeReportedMessage(messageId: ID): Promise<boolean> {
    const { data, error } = await need().rpc('remove_reported_message', { msg: messageId });
    if (error) { fail('remove reported message')(error); return false; }
    const paths = Array.isArray(data) ? data.filter((p): p is string => typeof p === 'string') : [];
    if (paths.length) {
      // Already closed to everyone with the message gone; this only frees the space.
      const { error: gone } = await need().storage.from(CHAT_PHOTOS).remove(paths);
      if (gone) fail('remove reported photos')(gone);
    }
    return true;
  },
  /** The copy of a reported chat kept for its report (migration 115), oldest first. Admins only; none before that migration. */
  async fetchReportEvidence(reportId: ID): Promise<ReportEvidence[]> {
    const { data, error } = await need().from('report_evidence').select('message_id, sender_id, kind, body, photos, sent_at, why')
      .eq('report_id', reportId).order('sent_at', { ascending: true }).limit(200);
    if (error) { if (!missingTable(error)) fail('report evidence')(error); return []; }
    type Row = { message_id: string | null; sender_id: string | null; kind: string | null; body: string | null; photos: unknown; sent_at: string | null; why: ReportEvidence['why'] };
    return ((data ?? []) as Row[]).map((r) => ({
      messageId: r.message_id ?? undefined, senderId: r.sender_id ?? undefined, kind: r.kind ?? 'text', body: r.body ?? '',
      photos: r.kind === 'photo' ? toChatPhotos(r.photos) : undefined, sentAt: r.sent_at ?? undefined, why: r.why,
    }));
  },
  /**
   * An admin's decision on a report. False when the database refused; 'answered' when another admin had already acted on
   * a report this one is dismissing (migration 291: their decision stands).
   */
  async moderateReport(reportId: ID, decision: 'remove' | 'restore' | 'suspend' | 'unsuspend' | 'dismiss'): Promise<boolean | 'answered'> {
    const { error } = await need().rpc('moderate_report', { report: reportId, decision });
    if (error && /already answered/i.test(error.message)) return 'answered';
    if (error) { fail('moderate')(error); return false; }
    return true;
  },
  /**
   * An admin takes something down (take_down, migration 108): hidden from
   * everyone but its author and the admins, and its author told why. See
   * ModerationResult for the answers.
   */
  async takeDown(kind: TakedownKind, id: ID, reason: TakedownReason, note?: string): Promise<ModerationResult> {
    const words = cutWords(note?.replace(/\s+/g, ' ').trim() ?? '', 200);
    const { error } = await need().rpc('take_down', { p_kind: kind, p_id: id, p_reason: reason, p_note: words || null });
    return moderationResult(error, 'take down');
  },
  /** An admin puts it back exactly as it was (restore_content, migration 108). */
  async restoreContent(kind: TakedownKind, id: ID): Promise<ModerationResult> {
    const { error } = await need().rpc('restore_content', { p_kind: kind, p_id: id });
    return moderationResult(error, 'restore');
  },
  /** Settings → Admin → Removed: everything taken down, newest first (admin_removed, migration 108). */
  async fetchRemoved(): Promise<RemovedItem[] | 'not_ready' | null> {
    const { data, error } = await need().rpc('admin_removed');
    if (error) { if (missingFunction(error)) return 'not_ready'; fail('removed list')(error); return null; }
    type Raw = { kind?: unknown; id?: unknown; parent_id?: unknown; author_id?: unknown; preview?: unknown; picture?: unknown; reason?: unknown; note?: unknown; removed_at?: unknown; removed_by?: unknown };
    const rows: Raw[] = Array.isArray(data) ? (data as Raw[]) : [];
    const text = (v: unknown) => (typeof v === 'string' && v ? v : undefined);
    return rows.flatMap((r): RemovedItem[] => {
      const kind = asKind(r.kind);
      const id = text(r.id);
      const authorId = text(r.author_id);
      const removedAt = text(r.removed_at);
      if (!kind || !id || !authorId || !removedAt) return [];
      return [{
        kind, id, authorId, removedAt, preview: text(r.preview) ?? '', reason: asReason(r.reason),
        parentId: text(r.parent_id), picture: text(r.picture), note: text(r.note), removedBy: text(r.removed_by),
      }];
    });
  },
  /**
   * Your own asks for a review (review_requests, migration 20261006000139),
   * newest first; or, for an admin with `open`, every ask still waiting.
   * 'not_ready' on a database without that migration; null when it failed.
   */
  async fetchReviewRequests(who: { mine: ID } | { open: true }): Promise<ReviewRequest[] | 'not_ready' | null> {
    let ask = need().from('review_requests').select(REVIEW_COLUMNS);
    ask = 'mine' in who ? ask.eq('author_id', who.mine) : ask.eq('status', 'open');
    const { data, error } = await ask.order('created_at', { ascending: false }).limit(300);
    if (error) { if (missingTable(error)) return 'not_ready'; fail('review requests')(error); return null; }
    return ((data ?? []) as ReviewRow[]).flatMap(toReviewRequest);
  },
  /**
   * The author asks CourtSide to look again (request_review): once per
   * take-down. See ReviewAskResult for the answers.
   */
  async requestReview(kind: TakedownKind, id: ID, note?: string): Promise<ReviewAskResult> {
    const words = cutWords(note?.replace(/\s+/g, ' ').trim() ?? '', REVIEW_NOTE_MAX).trim();
    const { error } = await need().rpc('request_review', { p_kind: kind, p_id: id, p_note: words || null });
    if (!error) return 'done';
    if (missingFunction(error)) return 'not_ready';
    if (/already asked/.test(error.message)) return 'already';
    if (/not removed/.test(error.message)) return 'not_removed';
    if (/not yours/.test(error.message)) return 'not_yours';
    if (/not found/.test(error.message)) return 'gone';
    fail('request review')(error);
    return 'failed';
  },
  /** An admin looked again and it stays down (keep_removed): its author is told. 'no_request' when nothing about it was waiting. */
  async keepRemoved(kind: TakedownKind, id: ID): Promise<'done' | 'no_request' | ModerationResult> {
    const { data, error } = await need().rpc('keep_removed', { p_kind: kind, p_id: id });
    if (error) return moderationResult(error, 'keep removed');
    return data === 'no_request' ? 'no_request' : 'done';
  },

  /* ------------------------------ more posts ------------------------------ */

  /**
   * The page of feed posts just older than `before`, newest first, for when
   * the feed nears the end of what is loaded. `more` says whether there are
   * older ones still. Posts someone put away are left out: the feed never
   * shows them, and your own come with your profile instead.
   */
  async fetchMorePosts(before: string): Promise<{ posts: Post[]; comments: Comment[]; more: boolean } | null> {
    const { data, error } = await need().from('posts').select(POST_SELECT)
      .lt('created_at', before).eq('archived', false)
      .order('created_at', { ascending: false }).limit(POST_PAGE);
    if (error) { fail('more posts')(error); return null; }
    const rows = (data ?? []) as FullPostRow[];
    return { ...(await toPostsHeld(rows)), more: rows.length === POST_PAGE };
  },

  /**
   * Search, for posts the app has not loaded yet: the 30 newest whose words
   * or place contain what was typed, or that carry it as a tag. Characters
   * the query language reserves (and the wildcards) become "any one
   * character", so "4.0" or "Pullen, Park" still find themselves.
   */
  async searchPosts(term: string): Promise<{ posts: Post[]; comments: Comment[] } | null> {
    const either = searchFor(term, ['body', 'location']);
    if (!either) return null;
    const { data, error } = await need().from('posts').select(POST_SELECT)
      .eq('archived', false).or(either)
      .order('created_at', { ascending: false }).limit(30);
    if (error) { fail('search posts')(error); return null; }
    return toPostsHeld((data ?? []) as FullPostRow[]);
  },

  /**
   * Everything one player has posted, newest first, plus the posts they were
   * tagged in — so their grid and their counts are whole however old the
   * posts are. Your own put-away posts come too (nobody else's do: the
   * database does not hand them over). `partial`: some of the tagged ones
   * could not be read.
   */
  async fetchUserPosts(userId: ID): Promise<{ posts: Post[]; comments: Comment[]; partial: boolean } | null> {
    if (!UUID_RE.test(userId)) return null;
    const db = need();
    // The posts naming them: tagged in, or played in a session they accepted
    // a tag on (migration 62), those only once the server is known to write
    // these lists itself: before 62 a phone could write any list, so it is
    // never searched. One question, which the database finds from an index
    // (migration 295).
    const naming = async () => {
      if (postsNamingLive) {
        const { data, error } = await db.rpc('posts_naming', { who: userId, with_sessions: sessionTagNamesLive() }).select(POST_SELECT).order('created_at', { ascending: false }).limit(600);
        // (In the order the two questions below come back in: tagged, then played.)
        if (!error) { const got = (data ?? []) as FullPostRow[]; const isTagged = (r: FullPostRow) => !!r.tagged_user_ids?.includes(userId); return { rows: [...got.filter(isTagged), ...got.filter((r) => !isTagged(r))], error }; }
        if (!missingFunction(error)) return { rows: [], error };
        postsNamingLive = false;
      }
      // A database without 295: two questions, each of which reads through every post there is.
      const [tagged, played] = await Promise.all([
        db.from('posts').select(POST_SELECT).contains('tagged_user_ids', [userId]).order('created_at', { ascending: false }).limit(300),
        // The value goes as JSON text: handed an array, the client would write
        // it as a Postgres array ({…}), which a jsonb column cannot compare.
        sessionTagNamesLive()
          ? db.from('posts').select(POST_SELECT).contains('session->with', JSON.stringify([{ id: userId }])).order('created_at', { ascending: false }).limit(300)
          : Promise.resolve({ data: [] as FullPostRow[], error: null }),
      ]);
      return { rows: [...((tagged.data ?? []) as FullPostRow[]), ...((played.data ?? []) as FullPostRow[])], error: tagged.error ?? played.error };
    };
    const [own, named, unlisted] = await Promise.all([
      allRows<FullPostRow>((from, to) => db.from('posts').select(POST_SELECT).eq('author_id', userId).order('created_at', { ascending: false }).range(from, to), 3000),
      naming(),
      // Since migration 124 a player not known to be an adult is no longer
      // named on other people's posts themselves: the server says which posts
      // carry a session they played, and only to them, the post's author and
      // the people they follow. Nothing (an error) on a database without it.
      sessionTagNamesLive()
        ? db.rpc('session_minor_posts', { who: userId })
        : Promise.resolve({ data: null, error: null }),
    ]);
    if (own.error) { fail('their posts')(own.error); return null; }
    if (named.error) fail('tagged posts')(named.error);
    const rows = [...own.data, ...named.rows];
    const byId = new Map(rows.map((row) => [row.id, row]));
    const entries = unlisted.error ? [] : sessionEntries(unlisted.data);
    // The posts not already here, a handful at a time (one long list of ids makes a web address the database refuses).
    const missing = [...new Set(entries.map((e) => e.postId))].filter((id) => !byId.has(id));
    let partial = !!named.error;
    for (let at = 0; at < missing.length; at += 100) {
      const { data, error } = await db.from('posts').select(POST_SELECT).in('id', missing.slice(at, at + 100));
      if (error) { fail('session-tagged posts')(error); partial = true; break; }
      for (const row of (data ?? []) as FullPostRow[]) byId.set(row.id, row);
    }
    for (const { postId, entry } of entries) {
      const row = byId.get(postId);
      if (row) byId.set(postId, withSessionPlayer(row, entry));
    }
    return { ...(await toPostsHeld([...byId.values()])), partial };
  },
  /**
   * Your own posts from the last two months that carry a session, put away
   * ones included, for "Already posted": one session goes on one post, and
   * the app may hold only the newest few of yours (the feed's first page, or
   * your profile once it has been opened). Null when they could not be read.
   */
  async fetchMySessionPosts(me: ID): Promise<{ posts: Post[]; comments: Comment[] } | null> {
    if (!UUID_RE.test(me)) return null;
    const db = need();
    const since = new Date(Date.now() - 60 * 86_400_000).toISOString();
    const { data, error } = await db.from('posts').select(POST_SELECT).eq('author_id', me).not('session', 'is', null).gte('created_at', since).order('created_at', { ascending: false }).limit(200);
    if (error) { fail('your session posts')(error); return null; }
    return toPostsHeld(data as FullPostRow[]);
  },
  /**
   * What your own post of one of your sessions says, however old (its Edit
   * page, Dec 14): the newest, as yours is later than the server's own card.
   * Null when there is none or it could not be read.
   */
  async fetchSessionPostStats(me: ID, sessionId: ID): Promise<NonNullable<Post['session']> | null> {
    const { data, error } = await need().from('posts').select('session').eq('author_id', me).eq('session->>sessionId', sessionId).order('created_at', { ascending: false }).limit(1).maybeSingle();
    if (error || !data) return null;
    return trustedSession((data as { session: Post['session'] | null }).session) ?? null;
  },

  /**
   * Sessions posted to everyone in the last three weeks, newest first (any
   * author; not archived, not shared to a group only), for Activities' "Near
   * you" (features/activity/nearYou). What comes back is only what the
   * posts table already lets this account read; the app then keeps only
   * players near you whom the teen rules let it show.
   */
  async fetchRecentSessionPosts(): Promise<{ posts: Post[]; comments: Comment[] } | null> {
    const since = new Date(Date.now() - 21 * 86_400_000).toISOString();
    const { data, error } = await need().from('posts').select(POST_SELECT).not('session', 'is', null).is('group_id', null).eq('archived', false)
      .gte('created_at', since).order('created_at', { ascending: false }).limit(80);
    if (error) { fail('recent session posts')(error); return null; }
    return toPostsHeld(data as FullPostRow[]);
  },

  /**
   * The posts this player bookmarked, however far back they go, so nothing
   * quietly drops off the Saved page once the app holds more than it opened
   * with. `partial`: some of them could not be read.
   */
  async fetchSavedPosts(me: ID): Promise<{ posts: Post[]; comments: Comment[]; ids: ID[]; partial: boolean } | null> {
    const db = need();
    const saves = await allRows<{ post_id: string }>((from, to) => db.from('post_saves').select('post_id, created_at').eq('user_id', me).order('created_at', { ascending: false }).range(from, to), 3000);
    if (saves.error) { fail('saved posts')(saves.error); return null; }
    const ids = saves.data.map((row) => row.post_id);
    const rows: FullPostRow[] = [];
    let partial = false;
    // Asked for in handfuls: one long list of ids makes a web address the
    // database refuses.
    for (let at = 0; at < ids.length; at += 100) {
      const { data, error } = await db.from('posts').select(POST_SELECT).in('id', ids.slice(at, at + 100));
      if (error) { fail('saved posts')(error); partial = true; break; }
      rows.push(...((data ?? []) as FullPostRow[]));
    }
    // Newest save first, and one an admin removed is no longer saved for anyone.
    const live = new Set(rows.filter((row) => !row.removed_at).map((row) => row.id));
    return { ...(await toPostsHeld(rows)), ids: ids.filter((id) => live.has(id)), partial };
  },

  /**
   * The threads you saved that the app does not hold (`held`), with their replies: a load brings only the newest 300.
   * Your list is read afresh (and `ids`, those this phone knows of, for one saved a moment ago): Saved can be the first
   * page opened, before any of it is here. `partial`: some could not be read. One deleted since, or not yours to see, is
   * simply not among them.
   */
  async fetchSavedThreads(me: ID, ids: ID[], held: ReadonlySet<ID>): Promise<{ questions: Question[]; answers: Answer[]; partial: boolean } | null> {
    const { data, error } = await need().from('user_state').select('saved_question_ids').eq('user_id', me).maybeSingle();
    if (error) { fail('saved threads')(error); return null; }
    const theirs = (data as { saved_question_ids: ID[] | null } | null)?.saved_question_ids ?? [];
    const ask = [...new Set([...theirs, ...ids])].filter((id) => UUID_RE.test(id) && !held.has(id));
    const all: { questions: Question[]; answers: Answer[]; partial: boolean } = { questions: [], answers: [], partial: false };
    // Asked for in handfuls, as saved posts are (their polls too, so each handful is made whole before the next).
    for (let at = 0; at < ask.length; at += 100) {
      const got = await newestThreads().in('id', ask.slice(at, at + 100));
      if (got.error) { fail('saved threads')(got.error); all.partial = true; break; }
      const { questions, answers } = await toThreads((got.data ?? []) as ThreadRow[]);
      all.questions.push(...questions);
      all.answers.push(...answers);
    }
    return all;
  },

  /**
   * Every post you liked, however far back (Your activity → Likes), as fetchSavedPosts does for saves: the app holds
   * only the newest page of posts and those scrolled to or opened, so the page counted only those (sweep Dec 15).
   */
  async fetchLikedPosts(me: ID): Promise<{ posts: Post[]; comments: Comment[]; partial: boolean } | null> {
    const db = need();
    const likes = await allRows<{ post_id: string }>((from, to) => db.from('post_likes').select('post_id, created_at').eq('user_id', me).order('created_at', { ascending: false }).range(from, to), 3000);
    if (likes.error) { fail('liked posts')(likes.error); return null; }
    const ids = likes.data.map((row) => row.post_id);
    const rows: FullPostRow[] = [];
    let partial = false;
    // Asked for in handfuls, as saved posts are.
    for (let at = 0; at < ids.length; at += 100) {
      const { data, error } = await db.from('posts').select(POST_SELECT).in('id', ids.slice(at, at + 100));
      if (error) { fail('liked posts')(error); partial = true; break; }
      rows.push(...((data ?? []) as FullPostRow[]));
    }
    return { ...(await toPostsHeld(rows)), partial };
  },

  /**
   * Every thread you upvoted, however far back (Your activity → Upvotes): the first load brings only the newest 300.
   * Newest first, without their replies (each thread's own page loads those).
   */
  async fetchUpvotedThreads(me: ID): Promise<Question[] | null> {
    const got = await allRows<QuestionRow>((from, to) => need().from('questions').select('*').contains('voted_by', { [me]: 1 }).order('created_at', { ascending: false }).range(from, to), 3000);
    if (got.error) { fail('upvoted threads')(got.error); return null; }
    return got.data.map((row) => toQuestion(row, []));
  },

  /** The page of threads just older than `before`, newest first, of one topic or all. Null when it could not be read. */
  async fetchOlderThreads(before: string, topic: Question['topic'] | null): Promise<{ questions: Question[]; answers: Answer[]; more: boolean; oldest: string | null } | null> {
    let ask = newestThreads().lt('created_at', before);
    if (topic) ask = ask.eq('topic', topic);
    const { data, error } = await ask.limit(THREAD_PAGE);
    if (error) { fail('older threads')(error); return null; }
    const rows = (data ?? []) as ThreadRow[];
    return { ...(await toThreads(rows)), more: rows.length === THREAD_PAGE, oldest: rows.length ? rows[rows.length - 1].created_at : null };
  },
  /** Search, for threads the app does not hold: the 30 newest with what was typed in their title or words, or as a tag (as searchPosts). */
  async searchThreads(term: string): Promise<{ questions: Question[]; answers: Answer[] } | null> {
    const either = searchFor(term, ['title', 'body']);
    if (!either) return null;
    const { data, error } = await newestThreads().or(either).limit(30);
    if (error) { fail('search threads')(error); return null; }
    return toThreads((data ?? []) as ThreadRow[]);
  },

  /** One thread by its id, for a link to one older than the first load brought. */
  /** One thread; null when there is none (or not for you). Throws when the server could not be asked. */
  async fetchQuestion(questionId: ID): Promise<Question | null> {
    if (!UUID_RE.test(questionId)) return null;
    const { data, error, status } = await need().from('questions').select('*').eq('id', questionId).maybeSingle();
    if (error && unanswered(error, status)) throw new Error(`thread not read: ${error.message}`);
    if (error || !data) return null;
    return toQuestion(data as QuestionRow, []);
  },

  /**
   * One coach question with its answers, as its page opens. `whole`: these are all of them. Null when there is no such
   * question (or not for you); throws when the server could not be asked.
   */
  async fetchCoachQuestion(questionId: ID): Promise<{ question: CoachQuestion; replies: CoachReply[]; whole: boolean } | null> {
    if (!UUID_RE.test(questionId)) return null;
    const limit = 500;
    const { data, error, status } = await need().from('coach_questions').select('*, coach_replies(*)').eq('id', questionId)
      .order('created_at', { referencedTable: 'coach_replies', ascending: false }).limit(limit, { referencedTable: 'coach_replies' }).maybeSingle();
    if (error && unanswered(error, status)) throw new Error(`coach question not read: ${error.message}`);
    if (error || !data) return null;
    const row = data as CoachQuestionRow & { coach_replies?: CoachReplyRow[] };
    const rows = [...(row.coach_replies ?? [])].sort((a, b) => (a.created_at < b.created_at ? -1 : a.created_at > b.created_at ? 1 : 0));
    // Whether your Hidden words hid any written since the last full read (migration 117); only ever yours are found.
    const me = heldOwner();
    if (me) await learnHeld(sinceHeldRead(rows.filter((r) => r.coach_user_id !== me)));
    return { question: toCoachQuestion(row, rows), replies: rows.map(toCoachReply), whole: rows.length < limit };
  },

  /**
   * The newest coach questions, each with its answers as fetchCoachQuestion gives one, for a coach's inbox coming back into
   * view. `since`: no question newer than this is left out ('' when these are all there are). Null when it could not be read.
   */
  async fetchNewestCoachQuestions(): Promise<{ threads: { question: CoachQuestion; replies: CoachReply[]; whole: boolean }[]; since: string } | null> {
    const limit = 100;
    const { data, error } = await need().from('coach_questions').select('*, coach_replies(*)').order('created_at', { ascending: false }).limit(COACH_QUESTIONS_AGAIN)
      .order('created_at', { referencedTable: 'coach_replies', ascending: false }).limit(limit, { referencedTable: 'coach_replies' });
    if (error || !data) { if (error) fail('coach questions')(error); return null; }
    const asked = (data as unknown as (CoachQuestionRow & { coach_replies?: CoachReplyRow[] })[]).map((row) => ({
      row, rows: [...(row.coach_replies ?? [])].sort((a, b) => (a.created_at < b.created_at ? -1 : a.created_at > b.created_at ? 1 : 0)),
    }));
    // (As in fetchCoachQuestion: whether your Hidden words hid any since the last full read.)
    const me = heldOwner();
    if (me) await learnHeld(sinceHeldRead(asked.flatMap((a) => a.rows).filter((r) => r.coach_user_id !== me)));
    return {
      threads: asked.map(({ row, rows }) => ({ question: toCoachQuestion(row, rows), replies: rows.map(toCoachReply), whole: rows.length < limit })),
      since: asked.length < COACH_QUESTIONS_AGAIN ? '' : asked[asked.length - 1].row.created_at,
    };
  },

  /** Every reply in one thread, oldest first: the whole conversation when it is opened. */
  async fetchThreadAnswers(questionId: ID): Promise<Answer[] | null> {
    const { data: rows, error } = await allRows<AnswerRow>((from, to) => need().from('answers').select('*').eq('question_id', questionId).order('created_at', { ascending: true }).order('id').range(from, to));
    if (error) { fail('thread replies')(error); return null; }
    // Whether your Hidden words hid any written since the last full read (migration 117); only ever yours are found.
    const me = heldOwner();
    if (me) await learnHeld(sinceHeldRead(rows.filter((a) => a.author_id !== me)));
    return rows.map(toAnswer);
  },

  /**
   * Live changes to messages in the conversations you are in: new ones, ones
   * edited or reacted to, and ones their sender unsent. Returns the unsubscribe.
   */
  /**
   * Live: someone in one of your chats has read up to a moment, with their
   * Read receipts switch for that chat (migration 141). Returns the unsubscribe.
   */
  onReads(handle: (conversationId: ID, userId: ID, readAt: string | null, receipts?: boolean) => void): () => void {
    const db = need();
    const channel = db.channel('reads-live')
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'conversation_members' }, (payload) => {
        const row = payload.new as { conversation_id?: string; user_id?: string; last_read_at?: string | null; read_receipts?: boolean | null };
        const receipts = typeof row.read_receipts === 'boolean' ? row.read_receipts : undefined;
        if (row.conversation_id && row.user_id && (row.last_read_at || receipts !== undefined)) handle(row.conversation_id, row.user_id, row.last_read_at ?? null, receipts);
      })
      .subscribe();
    return () => { void db.removeChannel(channel); };
  },

  /**
   * Every message in your chats sent after `since`, oldest first: what the
   * phone missed while it was asleep or the live connection was down. Cut
   * short (the signal went), what came is still a run with no gaps, and the
   * next ask goes on from there.
   */
  async fetchMessagesSince(since: string): Promise<Message[]> {
    const { data } = await allRows<MessageRow>((from, to) => need().from('messages').select('*').gt('created_at', since).order('created_at', { ascending: true }).order('id').range(from, to));
    // Only ever someone else's message is held for you, so your own are never marked.
    return markHeld('', toConversations('', [], data).messages);
  },
  /** These messages as they stand now; one that does not come back was unsent (or is no longer yours to read). Null when it could not be asked. */
  async fetchMessagesNow(ids: ID[]): Promise<Message[] | null> {
    const rows: MessageRow[] = [];
    for (let i = 0; i < ids.length; i += 100) {
      const { data, error } = await need().from('messages').select('*').in('id', ids.slice(i, i + 100));
      if (error) return null;
      rows.push(...((data ?? []) as MessageRow[]));
    }
    return toConversations('', [], rows).messages;
  },
  /** The chats you have muted now, and until when (only you can read these rows). Null when it could not be asked. */
  async fetchMutes(): Promise<Map<ID, string> | null> {
    const { data, error } = await need().from('conversation_prefs').select('conversation_id, muted_until').gt('muted_until', new Date().toISOString());
    return error ? null : new Map(((data ?? []) as { conversation_id: string; muted_until: string }[]).map((r) => [r.conversation_id, r.muted_until]));
  },
  /** The chats you are in now. Null when it could not be asked. */
  async fetchMyChatIds(me: ID): Promise<Set<ID> | null> {
    const { data, error } = await allRows<{ conversation_id: string }>((from, to) => need().from('conversation_members').select('conversation_id').eq('user_id', me).order('conversation_id').range(from, to));
    return error ? null : new Set(data.map((r) => r.conversation_id));
  },

  /**
   * How far your chats have been read since a moment: what onReads would have
   * said meanwhile. No `userId`: you, with Read receipts off, which only your
   * own chat settings know (migration 141).
   */
  async fetchReadsSince(since: string): Promise<{ conversationId: ID; userId?: ID; readAt: string }[]> {
    const db = need();
    const [members, own] = await Promise.all([
      db.from('conversation_members').select('conversation_id, user_id, last_read_at').gt('last_read_at', since),
      db.from('conversation_prefs').select('conversation_id, read_at').gt('read_at', since),
    ]);
    return [
      ...((members.data ?? []) as { conversation_id: string; user_id: string; last_read_at: string }[]).map((r) => ({ conversationId: r.conversation_id, userId: r.user_id, readAt: r.last_read_at })),
      ...((own.data ?? []) as { conversation_id: string; read_at: string }[]).map((r) => ({ conversationId: r.conversation_id, readAt: r.read_at })),
    ];
  },

  /**
   * "Typing…" in one chat: a quick signal sent straight between phones (never
   * stored). `ping` says you are typing; `onTyping` hears who else is.
   * Both channels are private (migration 96): only people in the chat may
   * listen or send, and only you may listen to your own chat list's channel.
   */
  typing(conversationId: ID, me: ID, onTyping: (userId: ID, stopped?: boolean) => void, others: ID[] = []): { ping: () => void; stop: () => void; off: () => void } {
    const db = need();
    const channel = db.channel(`typing:${conversationId}`, { config: { private: true, broadcast: { self: false } } })
      .on('broadcast', { event: 'typing' }, ({ payload }) => {
        const p = payload as { userId?: string; stop?: boolean } | null;
        if (p?.userId && p.userId !== me) onTyping(p.userId, !!p.stop);
      })
      .subscribe();
    // The others' inboxes hear it too, so their chat list says "typing…"
    // (Oct 4, owner). Sent without joining their channels; a big group is capped.
    const inboxes = others.filter((id) => id !== me).slice(0, 16).map((id) => db.channel(`inbox-typing:${id}`, { config: { private: true } }));
    return {
      ping: () => {
        void channel.send({ type: 'broadcast', event: 'typing', payload: { userId: me } });
        inboxes.forEach((inbox) => { void inbox.httpSend('typing', { conversationId, userId: me }).catch(() => undefined); });
      },
      // Sent, cleared or left: the dots go at once rather than after the lapse.
      stop: () => {
        void channel.send({ type: 'broadcast', event: 'typing', payload: { userId: me, stop: true } });
        inboxes.forEach((inbox) => { void inbox.httpSend('typing', { conversationId, userId: me, stop: true }).catch(() => undefined); });
      },
      off: () => { void db.removeChannel(channel); inboxes.forEach((inbox) => { void db.removeChannel(inbox); }); },
    };
  },

  /** "Typing…" for the chat list: hears which of your chats someone is typing in right now. */
  inboxTyping(me: ID, onTyping: (conversationId: ID, userId: ID, stopped?: boolean) => void): () => void {
    const db = need();
    const channel = db.channel(`inbox-typing:${me}`, { config: { private: true } })
      .on('broadcast', { event: 'typing' }, ({ payload }) => {
        const p = payload as { conversationId?: string; userId?: string; stop?: boolean } | null;
        if (p?.conversationId && p.userId && p.userId !== me) onTyping(p.conversationId, p.userId, !!p.stop);
      })
      .subscribe();
    return () => { void db.removeChannel(channel); };
  },

  /** Open hits from an hour ago on, with who is in: the list the app loads at the start. Null when it could not be asked. */
  /** The posts, hits, threads, replies, comments and coach questions you have reported (migrations 81 and 115); none on a database without it. */
  async fetchMyReported(): Promise<ID[]> {
    const { data, error } = await need().rpc('my_reported_targets');
    if (error || !Array.isArray(data)) return [];
    // An open hit ('hit-request') since migration 126, a tip since 128, a coach review, a court note and a group since 145;
    // before them the server never hands one back, and nothing changes.
    return (data as unknown[]).map((t) => /^(?:post|hit|hit-request|question|answer|comment|coach-question|coach-reply|tip|coach-review|court-note|group):(.+)$/.exec(String(t))?.[1]).filter((id): id is string => !!id);
  },
  async fetchHits(me?: ID | null): Promise<HitRequest[] | null> {
    const open = await fetchOpenHits(me);
    if (open.error) { fail('hits')(open.error); return null; }
    const hits = await open.hits();
    // Your own hits always say who was asked, whoever they are for.
    if (!hits.some((h) => h.audience || (!!me && h.authorId === me))) return hits;
    const invites = await hitInvitesQuery();
    return withInvites(hits, invites.error ? null : (invites.data as { hit_id: string; user_id: string }[]));
  },
  /**
   * Your own hits, posted or joined, that started in the last two days,
   * called-off ones included (so they are never asked about), for "How was
   * the hit?". The open-hits list above lets a hit go an hour after it
   * starts, before it has ended. Empty when they could not be read.
   */
  async fetchMyRecentHits(me: ID): Promise<HitRequest[]> {
    if (!UUID_RE.test(me)) return [];
    const db = need();
    const since = roundly(Date.now() - 2 * 86_400_000);
    // Yours and the ones you joined side by side, each found by who you are; the few that have not begun are left out here.
    const [posted, joined] = await Promise.all([
      db.from('hit_requests').select('*, hit_joins(user_id)').eq('author_id', me).gte('starts_at', since).order('starts_at', { ascending: true }).limit(50),
      db.from('hit_joins').select('hit:hit_requests!inner(*, hit_joins(user_id))').eq('user_id', me).gte('hit.starts_at', since).limit(100),
    ]);
    if (posted.error || joined.error) return [];
    const rows = [...(posted.data as HitRow[]), ...(joined.data ?? []).flatMap((r) => { const { hit } = r as unknown as { hit: HitRow | null }; return hit ? [hit] : []; })];
    return [...new Map(rows.map((r) => [r.id, toHit(r)])).values()]
      .filter((h) => Date.parse(h.startsAt) <= Date.now()).sort((a, b) => b.startsAt.localeCompare(a.startsAt)).slice(0, 20);
  },
  /** What became of your hits this last week, and their clocks (migration 309). 'off' before it runs; null when it could not be read. */
  async fetchMyHitPlays(): Promise<HitPlay[] | 'off' | null> {
    const { data, error } = await need().rpc('my_hit_plays');
    if (error) return missingFunction(error) ? 'off' : null;
    return ((data ?? []) as HitPlayRow[]).map(toHitPlay);
  },
  /** "Yes, we played", Finish hit and the clock's Finish: logs it for you and everyone in it but `absent`. */
  /** `alone`: End, for you only; the clock runs on for the others. */
  hitPlayed: (hit: ID, minutes: number, day: string, absent: ID[], alone = false) => hitPlayCall('hit_played', { hit, mins: minutes, on_day: day, absent, just_me: alone }),
  hitNotPlayed: (hit: ID) => hitPlayCall('hit_not_played', { hit }),
  /** Starts the hit's clock, or answers with the one already going. */
  startHitClock: (hit: ID, minutes: number | null) => hitPlayCall('start_hit_clock', { hit, mins: minutes }),
  setHitClock: (hit: ID, minutes: number | null) => hitPlayCall('set_hit_clock', { hit, mins: minutes }),
  async dropHitClock(hit: ID): Promise<void> {
    const { error } = await need().rpc('drop_hit_clock', { hit });
    if (error) fail('drop hit clock')(error);
  },
  /** The private note on a session of yours. Throws a plain sentence. */
  async updateSessionNote(id: ID, note: string) {
    const { error } = await need().from('practice_sessions').update({ note: note || null }).eq('id', id);
    if (error) { fail('session note')(error); throw new Error('That didn’t save. Try again.'); }
  },
  /** Your hits of one year that have begun, posted or joined, for Your year in tennis. Empty when they could not be read. */
  async fetchMyHitsOf(me: ID, year: number): Promise<HitRequest[]> {
    if (!UUID_RE.test(me)) return [];
    const db = need();
    const from = new Date(year, 0, 1).toISOString();
    const to = new Date(Math.min(Date.now(), new Date(year + 1, 0, 1).getTime())).toISOString();
    const [mine, joined] = await Promise.all([
      allRows<HitRow>((a, b) => db.from('hit_requests').select('*, hit_joins(user_id)').eq('author_id', me).eq('cancelled', false).gte('starts_at', from).lt('starts_at', to).order('starts_at').order('id').range(a, b), 3000),
      // Asked by who joined it (you), so no long list of ids is sent.
      allRows<HitRow>((a, b) => db.from('hit_requests').select('*, hit_joins(user_id), me:hit_joins!inner(user_id)').eq('me.user_id', me).eq('cancelled', false).gte('starts_at', from).lt('starts_at', to).order('starts_at').order('id').range(a, b), 3000),
    ]);
    if (mine.error || joined.error) fail('your hits this year')(mine.error ?? joined.error);
    return [...new Map([...mine.data, ...joined.data].map((r) => [r.id, toHit(r)])).values()];
  },
  /** A hit posted, changed, joined or left anywhere (migration 53): the caller asks for the list again. Also on connecting, to catch up (`listening`: the changes are coming now). */
  onHits(tell: { changed: () => void; connected: () => void; listening: () => void }): () => void {
    const db = need();
    const channel = db.channel('hits-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'hit_requests' }, () => tell.changed())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'hit_joins' }, () => tell.changed())
      .on('system', {}, (said) => { if (listeningNow(said)) tell.listening(); })
      .subscribe((status) => { if (status === 'SUBSCRIBED') tell.connected(); });
    return () => { void db.removeChannel(channel); };
  },

  onMessages(handle: { added: (message: Message) => void; changed: (message: Message) => void; removed: (messageId: ID) => void; connected?: () => void; listening?: () => void; dropped?: () => void }): () => void {
    const db = need();
    const one = (row: MessageRow) => toConversations('', [{ id: row.conversation_id, updated_at: row.created_at }], [row]).messages[0];
    const channel = db.channel('messages-live')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, (payload) => handle.added(one(payload.new as MessageRow)))
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'messages' }, (payload) => handle.changed(one(payload.new as MessageRow)))
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'messages' }, (payload) => {
        const id = (payload.old as { id?: string } | null)?.id;
        if (id) handle.removed(id);
      })
      .on('system', {}, (said) => { if (listeningNow(said)) handle.listening?.(); })
      // Connected (again): the caller catches up on anything sent meanwhile.
      // Dropped (a sleeping phone, a bad signal): the caller reconnects.
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') handle.connected?.();
        else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') handle.dropped?.();
      });
    return () => { void db.removeChannel(channel); };
  },

  /**
   * Saves a new log entry. Says whether a score sent with it was dropped:
   * before migration 136 the server keeps a score on a match only and
   * quietly clears a practice's or drills', so the app can say so rather
   * than show a score that is not there.
   */
  async insertSession(s: PracticeSession): Promise<{ scoreDropped: boolean }> {
    const db = need();
    const row: Record<string, unknown> = { id: s.id, user_id: s.userId, day: s.day, minutes: s.minutes, kind: s.kind, won: s.won ?? null, opponent: s.opponent ?? null, note: s.note ?? null, created_at: s.createdAt };
    // A score only when there is one (migration 91), so a session with none saves on a database without it:
    // the games as every app reads them, and any tiebreak points beside them (migration 158), only when the
    // database has them.
    if (s.sets?.length) {
      const { games, points } = splitTiebreaks(s.sets);
      row.sets = games;
      if (points && !sessionsLackTiebreaks) row.set_tiebreaks = points;
    }
    // What a workout was (migration 107), only when there is one, the same way.
    if (s.workout) row.workout = s.workout;
    // Where it was played (migration 130), only when there is one and the database has it.
    if (s.courtId && !sessionsLackCourt) row.court_id = s.courtId;
    // Light it up (migration 260), only when asked for and the database has it.
    if (s.courtId && s.lightsCourt && !sessionsLackLight) row.lights_court = true;
    // Calories and average heart rate typed in (migration 154), only on one logged by hand, only when given.
    if (!s.activityId && s.kcal) row.kcal = s.kcal;
    if (!s.activityId && s.avgHr) row.avg_hr = s.avgHr;
    // With a score, the row comes back as the server kept it.
    let keptSets: unknown = null;
    const send = async (body: Record<string, unknown>) => {
      if (!body.sets) return db.from('practice_sessions').insert(body);
      const res = await db.from('practice_sessions').insert(body).select('sets');
      if (!res.error) keptSets = (res.data as { sets?: unknown }[] | null)?.[0]?.sets ?? null;
      return res;
    };
    let { error } = await send(s.activityId ? { ...row, activity_id: s.activityId } : row);
    // A database before migration 158 has no set_tiebreaks: the score still saves, its games without the points.
    if (error && row.set_tiebreaks && /set_tiebreaks/.test(error.message)) {
      sessionsLackTiebreaks = true;
      delete row.set_tiebreaks;
      ({ error } = await send(s.activityId ? { ...row, activity_id: s.activityId } : row));
    }
    // A database before migration 260 has no lights_court: the session still counts, its court not lit.
    if (error && row.lights_court && /lights_court/.test(error.message)) {
      sessionsLackLight = true;
      delete row.lights_court;
      ({ error } = await send(s.activityId ? { ...row, activity_id: s.activityId } : row));
    }
    // A database before migration 130 has no court_id: the session still counts, without where it was.
    if (error && row.court_id && /court_id/.test(error.message)) {
      sessionsLackCourt = true;
      delete row.court_id;
      ({ error } = await send(s.activityId ? { ...row, activity_id: s.activityId } : row));
    }
    // A database before migration 154 has neither: the session still counts, without them (the app hides the boxes until it has them).
    if (error && (row.kcal !== undefined || row.avg_hr !== undefined) && /\b(kcal|avg_hr)\b/.test(error.message)) {
      delete row.kcal;
      delete row.avg_hr;
      ({ error } = await send(s.activityId ? { ...row, activity_id: s.activityId } : row));
    }
    // A database before migration 107 has no workout: the session still counts, as Fitness.
    if (error && row.workout && /\bworkout\b/.test(error.message)) {
      delete row.workout;
      ({ error } = await send(s.activityId ? { ...row, activity_id: s.activityId } : row));
    }
    // A database before migration 58 has no activity_id: the session still counts, just without the link.
    if (error && s.activityId && /activity_id/.test(error.message)) ({ error } = await send(row));
    // A database before migration 91 has no sets: the match still counts, with its result, and the score is dropped.
    if (error && row.sets && /\bsets\b/.test(error.message)) {
      delete row.sets;
      ({ error } = await send(s.activityId ? { ...row, activity_id: s.activityId } : row));
    }
    // This very session, sent again under the same id after an answer that was lost: it is in the log.
    if (error?.code === '23505' && /practice_sessions_pkey/.test(error.message)) return { scoreDropped: false };
    if (error) {
      fail('session')(error);
      // Each tracker session can be logged once (a unique index on activity_id).
      if (error.code === '23505') throw new Error('Already logged.');
      throw new Error(error.message.includes('a lot of sessions') ? error.message : 'That session didn’t save. Try again.');
    }
    return { scoreDropped: !!s.sets?.length && (!row.sets || keptSets == null) };
  },
  /** Resolves false when it did not go through: the session is still in your log. */
  async deleteSession(id: ID): Promise<boolean> {
    const { error } = await need().from('practice_sessions').delete().eq('id', id);
    if (error) fail('session delete')(error);
    return !error;
  },
  /**
   * Your own sessions by id: the ones the server logged for you (migration
   * 185) since the app last read your log. Null when the read failed (asked
   * again later), empty when none of them is there any more.
   */
  async fetchSessionsByIds(ids: ID[]): Promise<PracticeSession[] | null> {
    if (!ids.length) return [];
    const { data, error } = await need().from('practice_sessions').select('*').in('id', ids.slice(0, 100));
    if (error || !data) return null;
    return (data as SessionRow[]).map(toSession);
  },
  /**
   * "Not tennis? Remove" (migration 185): the session the server logged for
   * you from tracker session `activityId` goes, and the tracker session is
   * hidden for good. Throws a plain sentence.
   */
  async removeAutoLog(activityId: ID) {
    const { error } = await need().rpc('remove_auto_log', { a: activityId });
    if (error) { fail('remove auto log')(error); throw new Error('That didn’t remove. Try again.'); }
  },
  /**
   * What a session was (practice, match, drills) and a match's result,
   * changed on one the server logged as practice for you (migration 185).
   * Your own rows (migration 39). Throws a plain sentence.
   */
  async updateSessionKind(id: ID, kind: PracticeSession['kind'], won: boolean | null) {
    const { error } = await need().from('practice_sessions').update({ kind, won: kind === 'match' ? won : null }).eq('id', id);
    if (error) { fail('session kind')(error); throw new Error('That didn’t save. Try again.'); }
  },
  /**
   * A session's score, set, changed or cleared on a session already in your
   * log (migration 91), with the result it gives on a match. The server works
   * the result out again from the sets, so the two never disagree. A practice
   * or drills (Oct 6) has no result: `won` is left out and only the sets go.
   * Tiebreak points go beside the games (migration 158), always, so taking
   * them off clears them too; a database without them gets the games alone.
   * Throws a plain sentence.
   */
  async updateSessionScore(id: ID, sets: MatchSet[] | null, won?: boolean | null) {
    const split = sets?.length ? splitTiebreaks(sets) : null;
    const body: Record<string, unknown> = { sets: split?.games ?? null, ...(won === undefined ? {} : { won }) };
    if (!sessionsLackTiebreaks) body.set_tiebreaks = split?.points ?? null;
    const save = () => need().from('practice_sessions').update(body).eq('id', id).select('sets');
    let { data, error } = await save();
    if (error && 'set_tiebreaks' in body && /set_tiebreaks/.test(error.message)) {
      sessionsLackTiebreaks = true;
      delete body.set_tiebreaks;
      ({ data, error } = await save());
    }
    if (error) {
      fail('session score')(error);
      if (/\bsets\b/.test(error.message) && /column|schema/i.test(error.message)) throw new Error('Scores aren’t ready yet. Try again later.');
      throw new Error(/bad_score/.test(error.message) ? 'That score doesn’t look right.' : 'That didn’t save. Try again.');
    }
    // A score sent and none kept: before migration 136 the server clears a practice's or drills' (a match's
    // stays). Said plainly, so the app puts it back rather than showing a score that is not saved.
    const row = (data as { sets?: unknown }[] | null)?.[0];
    if (sets?.length && row && row.sets == null) throw new Error('Scores aren’t ready yet. Try again later.');
  },
  /**
   * Your record against one player (head_to_head, migration 91): only scored
   * matches you were both confirmed on. Null when the database has no
   * head-to-head yet; throws when it could not be asked, so it is asked again.
   */
  async headToHead(other: ID): Promise<HeadToHead | null> {
    if (!UUID_RE.test(other)) return null;
    const { data, error } = await need().rpc('head_to_head', { other });
    if (error) {
      if (missingFunction(error)) return null;
      fail('head to head')(error);
      throw new Error('Could not read your head-to-head.');
    }
    if (!data || typeof data !== 'object') return null;
    const r = data as { wins?: number; losses?: number; last?: { sessionId?: string; day?: string; won?: boolean; sets?: unknown; tiebreaks?: unknown } };
    // Its tiebreak points beside the games (migration 158; absent before it runs).
    const sets = withTiebreaks(validSets(r.last?.sets), r.last?.tiebreaks);
    return {
      userId: other, wins: Number(r.wins) || 0, losses: Number(r.losses) || 0,
      ...(r.last && sets && typeof r.last.won === 'boolean' && r.last.sessionId ? { last: { sessionId: r.last.sessionId, day: String(r.last.day ?? '').slice(0, 10), won: r.last.won, sets } } : {}),
    };
  },
  /** Your photo bank, newest first. Null before the database has one (migration 312); throws when it could not be read. */
  async photoBank(me: ID): Promise<BankPhoto[] | null> {
    const { data, error } = await need().from('photo_bank').select('id, path, w, h, focus_x, focus_y, is_match, hidden_at').eq('user_id', me).order('created_at', { ascending: false }).limit(300);
    if (error) {
      if (missingTable(error)) return null;
      fail('photo bank')(error);
      throw new Error('Couldn’t load your photo bank.');
    }
    return (data ?? []).map((r) => toBankPhoto(r as BankPhotoRow));
  },
  /** Whether others may see your bank, and whether that is only mutual friends until you turn it on again (your age group changed). Throws when it could not be read: it is never guessed. */
  async myPhotoBankOpen(): Promise<{ open: boolean; friendsOnly: boolean }> {
    const { data, error } = await need().rpc('my_photo_bank_open');
    if (error) { fail('photo bank switch')(error); throw new Error('Couldn’t load your photo bank.'); }
    const r = data as { open?: boolean; friends_only?: boolean } | null;
    return { open: r?.open === true, friendsOnly: r?.friends_only === true };
  },
  async setPhotoBankOpen(open: boolean) {
    const { error } = await need().rpc('set_photo_bank_open', { p_open: open });
    if (error) { fail('photo bank switch')(error); throw new Error('Check your connection and try again.'); }
  },
  /** Another player's bank, newest first: empty when it isn't yours to see, or before migration 312. Throws when it could not be asked. */
  async photoBankOf(userId: ID): Promise<BankPhoto[]> {
    if (!UUID_RE.test(userId)) return [];
    const { data, error } = await need().rpc('photo_bank_of', { p_user: userId });
    if (error) {
      if (missingFunction(error)) return [];
      fail('their photo bank')(error);
      throw new Error('Couldn’t load their photos.');
    }
    return ((data ?? []) as BankPhotoRow[]).map(toBankPhoto);
  },
  /** Admins: one photo out of everyone else's sight, or back. */
  async hideBankPhoto(id: ID, hide: boolean) {
    const { error } = await need().rpc('admin_hide_bank_photo', { p_id: id, p_hide: hide });
    if (error) { fail('hide bank photo')(error); throw new Error('Check your connection and try again.'); }
  },
  /** Takes a photo out of your bank for good: its files first, so a failure never leaves one behind unseen. */
  async removeBankPhoto(photo: BankPhoto) {
    const { error: kept } = await need().storage.from(PHOTO_BANK).remove([photo.path, smallBankPath(photo.path)]);
    if (kept) { fail('bank photo remove')(kept); throw new Error('Couldn’t delete that photo. Try again.'); }
    const { error } = await need().from('photo_bank').delete().eq('id', photo.id);
    if (error) { fail('bank photo remove')(error); throw new Error('Couldn’t delete that photo. Try again.'); }
  },
  /** Marks one of your photos as your match photo, in place of the last; null leaves you with none. */
  async setMatchPhoto(id: ID | null, focus?: PhotoFocus) {
    const { error } = await need().rpc('set_match_photo', { p_id: id, ...(focus ? { p_x: focus.x, p_y: focus.y } : {}) });
    if (error) { fail('match photo')(error); throw new Error('Couldn’t save that. Try again.'); }
  },
  /** Another player's match photo, when the database lets you see it (match_photo, migration 312). Null for none; throws when it could not be asked. */
  async matchPhotoOf(userId: ID): Promise<Omit<BankPhoto, 'id' | 'match'> | null> {
    if (!UUID_RE.test(userId)) return null;
    const { data, error } = await need().rpc('match_photo', { p_user: userId });
    if (error) {
      if (missingFunction(error)) return null;
      fail('their match photo')(error);
      throw new Error('Couldn’t load that photo.');
    }
    const r = data as BankPhotoRow | null;
    if (!r?.path) return null;
    const { path, width, height, focus } = toBankPhoto(r);
    return { path, width, height, focus };
  },
  /** Two doubles partners' one photo, when the database lets you see it (pair_photo, migration 314). Null for none; 'off' before the step has run. */
  async pairPhoto(one: ID, two: ID): Promise<(Omit<BankPhoto, 'match'> & { by: ID }) | null | 'off'> {
    if (!UUID_RE.test(one) || !UUID_RE.test(two)) return null;
    const { data, error } = await need().rpc('pair_photo', { p_one: one, p_two: two });
    if (error) {
      if (missingFunction(error)) return 'off';
      fail('pair photo')(error);
      throw new Error('Couldn’t load that photo.');
    }
    const r = data as (BankPhotoRow & { by: string }) | null;
    if (!r?.path) return null;
    const { id, path, width, height, focus } = toBankPhoto(r);
    return { id, path, width, height, focus, by: r.by };
  },
  /** One of your bank photos for you and a doubles partner; null takes theirs or yours off. */
  async setPairPhoto(partner: ID, id: ID | null, focus?: PhotoFocus) {
    const { error } = await need().rpc('set_pair_photo', { p_partner: partner, p_id: id, ...(focus ? { p_x: focus.x, p_y: focus.y } : {}) });
    if (error) { fail('pair photo')(error); throw new Error('Couldn’t save that. Try again.'); }
  },
  /** Links that open bank photos for the next hour, by where each is kept. One that won't open is missing. Null: no answer. */
  async signBankPhotos(paths: string[]): Promise<Record<string, string> | null> {
    if (!paths.length) return {};
    const { data, error } = await need().storage.from(PHOTO_BANK).createSignedUrls(paths, CHAT_PHOTO_LINK_SECONDS);
    if (error) { fail('bank photo links')(error); return null; }
    const out: Record<string, string> = {};
    for (const row of data ?? []) if (row.path && row.signedUrl && !row.error) out[row.path] = row.signedUrl;
    return out;
  },
  /**
   * Your weekly streaks with hitting partners (my_partner_streaks, migration
   * 180): only live ones of 2+ weeks, with people the teen rules let you see.
   * Null when it could not be asked, or the database has none yet.
   */
  async partnerStreaks(): Promise<PartnerStreak[] | null> {
    const { data, error } = await need().rpc('my_partner_streaks');
    if (error) { if (!missingFunction(error)) fail('partner streaks')(error); return null; }
    if (!Array.isArray(data)) return null;
    return (data as { user_id?: string; weeks?: number; best?: number; this_week?: boolean; celebrate?: number | null }[])
      .filter((r) => typeof r.user_id === 'string' && UUID_RE.test(r.user_id) && Number(r.weeks) >= 2)
      .map((r) => {
        const c = Number(r.celebrate);
        return {
          userId: r.user_id as ID, weeks: Number(r.weeks), best: Math.max(Number(r.best) || 0, Number(r.weeks)), thisWeek: r.this_week === true,
          ...(c === 4 || c === 10 || c === 25 ? { celebrate: c as 4 | 10 | 25 } : {}),
        };
      });
  },
  /** A streak milestone's celebration was shown: never again for that run (seen_partner_streak, migration 180). */
  async seenPartnerStreak(other: ID, milestone: number) {
    if (!UUID_RE.test(other)) return;
    const { error } = await need().rpc('seen_partner_streak', { other, milestone });
    if (error && !missingFunction(error)) fail('partner streak seen')(error);
  },
  /** The private name you typed for who you played, changed on a session already in your log. */
  async updateSessionOpponent(id: ID, opponent: string | null) {
    const { error } = await need().from('practice_sessions').update({ opponent }).eq('id', id);
    if (error) { fail('session opponent')(error); throw new Error('That didn’t save. Try again.'); }
  },
  /**
   * A session's day and length, changed on a session already in your log
   * (Oct 6). The database already takes it (your own rows, migration 39);
   * its triggers ask anyone who accepted a tag again (migration 62) and
   * rework your posts carrying it (migration 65). The same for the length of
   * one that logged itself (Dec 14): there it also keeps how long the
   * tracker's own recording is (migration 220), which is never sent from here.
   */
  async updateSessionTime(id: ID, day: string, minutes: number) {
    const { error } = await need().from('practice_sessions').update({ day, minutes }).eq('id', id);
    if (error) { fail('session time')(error); throw new Error('That didn’t save. Try again.'); }
  },

  /**
   * Whether the database keeps calories and average heart rate typed into a
   * session (migration 154): asked by looking at the two columns, which reads
   * no rows. False when they are not there; null when there was no answer
   * (no signal), which says nothing either way. Until it is true, "+ Add
   * calories & heart rate" is not offered, so nothing typed is lost.
   */
  async manualStatsReady(): Promise<boolean | null> {
    const { error } = await need().from('practice_sessions').select('kcal,avg_hr').limit(0);
    if (!error) return true;
    if (error.code === '42703' || error.code === 'PGRST204' || /\b(kcal|avg_hr)\b/.test(error.message)) return false;
    return null;
  },

  /* ---------------------------------------------- session tags (migration 62) */

  /**
   * Whether the database can tag players on sessions yet (migration 62):
   * asked by looking at the table, which reads no rows and works signed in or
   * out. False when it is not there; null when there was no answer (no
   * signal), which says nothing either way.
   */
  async sessionTagsReady(): Promise<boolean | null> {
    const { error } = await need().from('session_tags').select('id').limit(0);
    const ready = readinessOf(error);
    setSessionTagNamesLive(ready);
    if (ready === false) console.warn('[remote] Tagging players on sessions needs the session tags update. Open Supabase → SQL Editor → New query, paste the file supabase/migrations/20261002000062_session_tags.sql and press Run. It is safe to run more than once.');
    return ready;
  },
  /* ---------------------------------------------------------- groups (67) */
  /**
   * Your groups and the groups you asked to join, and whether a group's look
   * can be saved here (`looks`: migration 73 has run). Null on a database
   * without groups (before migration 67).
   */
  async myFeedGroups(): Promise<{ groups: FeedGroup[]; asked: { id: ID; name: string; look?: GroupLook }[]; looks: boolean } | null> {
    const { data, error } = await need().rpc('my_feed_groups');
    if (error) { if (!missingFunction(error)) fail('groups')(error); return null; }
    const raw = (data ?? {}) as { groups?: GroupRow[]; asked?: ({ id: ID; name: string } & LookRow)[]; looks?: boolean };
    return { groups: (raw.groups ?? []).map(toGroup), asked: (raw.asked ?? []).map((a) => ({ id: a.id, name: a.name, look: lookFrom(a) })), looks: raw.looks === true };
  },
  /**
   * Starts a group with everything the form asks in one go (migration 73,
   * start_feed_group): whether it shows in Find groups, and its colour and
   * emoji. Its id. Throws with the server's word ('group_limit',
   * 'name_needed', 'slow_down', 'bad_look', or 'not_ready' before 73).
   */
  async startFeedGroup(input: { name: string; description: string; ask: boolean; discoverable: boolean; look: GroupLook }): Promise<ID> {
    const { data, error } = await need().rpc('start_feed_group', {
      p_name: input.name, p_description: input.description || null, p_ask: input.ask,
      p_discoverable: input.discoverable, p_color: input.look.color ?? null, p_emoji: input.look.emoji ?? null,
    });
    if (error) throw new Error(groupWord(error));
    return data as string;
  },
  /** Starts a group; its id. Throws with the server's word ('group_limit', 'name_needed', 'slow_down'). */
  async createFeedGroup(name: string, description: string, ask: boolean): Promise<ID> {
    const { data, error } = await need().rpc('create_feed_group', { p_name: name, p_description: description || null, p_ask: ask });
    if (error) throw new Error(groupWord(error));
    return data as string;
  },
  /**
   * What an invite link shows. Null when there is no such group (or no
   * groups yet); throws when it could not be asked (no connection), so a
   * group is never taken as gone for want of an answer.
   */
  async feedGroupCard(id: ID): Promise<FeedGroupCard | null> {
    if (!UUID_RE.test(id)) return null;
    const { data, error } = await need().rpc('feed_group_card', { g: id });
    if (error) { if (missingFunction(error)) return null; throw new Error(groupWord(error)); }
    if (!data) return null;
    const c = data as { id: ID; name: string; description: string | null; ask: boolean; members: number; member: boolean; requested: boolean } & LookRow;
    return { id: c.id, name: c.name, description: c.description ?? undefined, ask: c.ask, look: lookFrom(c), memberCount: Number(c.members) || 0, member: c.member, requested: c.requested };
  },
  /**
   * Invites waiting for your answer, and the people you invited who have not
   * answered yet (by group), from migration 181. `live` false on a database
   * without invites yet: the app then sends the group's link in a chat, as
   * before. Null when it could not be asked.
   */
  async myFeedGroupInvites(): Promise<{ invites: FeedGroupInvite[]; sent: Record<ID, ID[]>; live: boolean } | null> {
    const { data, error } = await need().rpc('my_feed_group_invites');
    if (error) { if (missingFunction(error)) return { invites: [], sent: {}, live: false }; fail('group invites')(error); return null; }
    const raw = (data ?? {}) as { invites?: ({ groupId: ID; name: string; description: string | null; ask: boolean; members: number; invitedBy: ID; inviterName?: string | null; createdAt: string } & LookRow)[]; sent?: Record<ID, ID[]> };
    return {
      invites: (raw.invites ?? []).map((r) => ({
        groupId: r.groupId, name: r.name, description: r.description ?? undefined, ask: !!r.ask, look: lookFrom(r),
        memberCount: Number(r.members) || 0, inviterId: r.invitedBy, inviterName: r.inviterName ? shownName(r.inviterName, null) : undefined, createdAt: r.createdAt,
      })),
      sent: raw.sent ?? {},
      live: true,
    };
  },
  /** Invites these people to a group you are in; the ones invited this time. Throws with the server's word ('not_member', 'invite_limit', 'not_found'). */
  async inviteToFeedGroup(id: ID, people: ID[]): Promise<ID[]> {
    const { data, error } = await need().rpc('invite_to_feed_group', { g: id, people: people.filter((p) => UUID_RE.test(p)) });
    if (error) throw new Error(groupWord(error));
    return (data ?? []) as ID[];
  },
  /** Join or Not now on an invite. Throws with the server's word ('group_limit', 'not_found', 'slow_down'). */
  async answerFeedGroupInvite(id: ID, accept: boolean): Promise<GroupInviteAnswer> {
    const { data, error } = await need().rpc('answer_feed_group_invite', { g: id, accept });
    if (error) throw new Error(groupWord(error));
    return data as GroupInviteAnswer;
  },
  /** Your short code for a group you are in (migration 311), which "Who invited you?" takes. Null when there is none to give (an older database, no connection). */
  async groupInviteCode(id: ID): Promise<string | null> {
    if (!UUID_RE.test(id)) return null;
    const { data, error } = await need().rpc('group_invite_code', { g: id });
    return error || typeof data !== 'string' ? null : data;
  },
  /** Joins, or asks to. Throws with the server's word ('group_limit', 'not_found', 'slow_down'). */
  async joinFeedGroup(id: ID): Promise<'joined' | 'requested' | 'already'> {
    const { data, error } = await need().rpc('join_feed_group', { g: id });
    if (error) throw new Error(groupWord(error));
    return data as 'joined' | 'requested' | 'already';
  },
  /**
   * Your practice group's week (migration 268), null when you have none; 'off' on a database without practice groups.
   * Throws when it could not be asked. `monday` is this week's on this phone's calendar.
   */
  async myPracticeGroup(monday: string): Promise<PracticeGroup | null | 'off'> {
    const { data, error } = await need().rpc('my_practice_group', { monday });
    if (error) { if (missingFunction(error)) return 'off'; throw new Error(groupWord(error)); }
    return data ? { ...(data as Omit<PracticeGroup, 'week'>), week: monday } : null;
  },
  /** A coach's free lesson times (migration 290), visitors too; null when they take none, or on a database without them. Throws when it could not be asked. */
  async lessonPage(coachId: ID): Promise<LessonPage | null> {
    const { data, error } = await need().rpc('lesson_page', { p_coach: coachId });
    if (error) { if (missingFunction(error)) return null; throw new Error(lessonWord(error)); }
    return (data ?? null) as LessonPage | null;
  },
  /** Coaches with a free time, for the open hits list. */
  async openLessons(): Promise<OpenLesson[]> {
    const { data, error } = await need().rpc('open_lessons');
    if (error) { if (missingFunction(error)) return []; throw new Error(lessonWord(error)); }
    return (data ?? []) as OpenLesson[];
  },
  /** Your lessons, as a player and as a coach, and a coach's own setup; 'off' on a database without them. */
  async myLessons(): Promise<{ setup: LessonSetup | null; lessons: Lesson[] } | 'off'> {
    const { data, error } = await need().rpc('my_lessons');
    if (error) { if (missingFunction(error)) return 'off'; throw new Error(lessonWord(error)); }
    return (data ?? { setup: null, lessons: [] }) as { setup: LessonSetup | null; lessons: Lesson[] };
  },
  /** Every one of these throws with the server's word. */
  async setLessonSetup(s: LessonSetup): Promise<void> {
    const { error } = await need().rpc('set_lesson_setup', { p_open: s.open, p_place: s.place, p_hours: s.hours, p_tz: s.tz, p_offers: s.offers, p_notice: s.noticeHours, p_note: s.note });
    if (error) throw new Error(lessonWord(error));
  },
  async setLessonDayOff(day: string, off: boolean): Promise<void> {
    const { error } = await need().rpc('set_lesson_day_off', { p_day: day, p_off: off });
    if (error) throw new Error(lessonWord(error));
  },
  async bookLesson(coachId: ID, start: string, minutes: number, people: LessonPeople, price: number | null, place: string, forChild: boolean, note: string): Promise<ID> {
    const { data, error } = await need().rpc('book_lesson', { p_coach: coachId, p_start: start, p_minutes: minutes, p_people: people, p_price: price, p_place: place, p_child: forChild, p_note: note });
    if (error) throw new Error(lessonWord(error));
    return data as ID;
  },
  async holdLessonTime(start: string, minutes: number, heldFor: string): Promise<ID> {
    const { data, error } = await need().rpc('hold_lesson_time', { p_start: start, p_minutes: minutes, p_for: heldFor });
    if (error) throw new Error(lessonWord(error));
    return data as ID;
  },
  async cancelLesson(id: ID): Promise<void> {
    const { error } = await need().rpc('cancel_lesson', { p_lesson: id });
    if (error) throw new Error(lessonWord(error));
  },
  /** Practices in your groups, two weeks on (migration 289); 'off' on a database without them. Throws when it could not be asked. */
  async teamPractices(): Promise<TeamPractice[] | 'off'> {
    const { data, error } = await need().rpc('my_practices');
    if (error) { if (missingFunction(error)) return 'off'; throw new Error(groupWord(error)); }
    return (data ?? []) as TeamPractice[];
  },
  /** Sets a practice, or changes one; its id. Every one of these throws with the server's word. */
  async setTeamPractice(p: TeamPracticePlan): Promise<ID> {
    const { data, error } = await need().rpc('set_practice', {
      g: p.groupId, which: p.id ?? null, p_days: p.days, p_start: p.startMin, p_minutes: p.minutes, p_tz: p.tz, p_from: p.from, p_until: p.until,
      p_place: p.place, p_courts: p.courts, p_max: p.maxPlayers, p_ask: p.askDays, p_note: p.note,
    });
    if (error) throw new Error(groupWord(error));
    return data as ID;
  },
  async answerTeamPractice(id: ID, day: string, yes: boolean, why?: string): Promise<void> {
    const { error } = await need().rpc('answer_practice', { which: id, d: day, yes, p_why: why ?? null });
    if (error) throw new Error(groupWord(error));
  },
  async markTeamPractice(id: ID, day: string, who: ID, yes: boolean): Promise<void> {
    const { error } = await need().rpc('mark_practice', { which: id, d: day, who, yes });
    if (error) throw new Error(groupWord(error));
  },
  /** How many were reminded. */
  async remindTeamPractice(id: ID, day: string): Promise<number> {
    const { data, error } = await need().rpc('remind_practice', { which: id, d: day });
    if (error) throw new Error(groupWord(error));
    return Number(data) || 0;
  },
  async saveTeamPractice(id: ID, day: string, here: ID[]): Promise<void> {
    const { error } = await need().rpc('save_practice', { which: id, d: day, here });
    if (error) throw new Error(groupWord(error));
  },
  async callOffTeamPractice(id: ID, day: string): Promise<void> {
    const { error } = await need().rpc('call_off_practice', { which: id, d: day });
    if (error) throw new Error(groupWord(error));
  },
  async stopTeamPractice(id: ID): Promise<void> {
    const { error } = await need().rpc('stop_practice', { which: id });
    if (error) throw new Error(groupWord(error));
  },
  /** Your practice group's hours (migration 272), null when you have none; 'off' on a database without them. Throws when it could not be asked. */
  async groupHours(monday: string): Promise<GroupHours | null | 'off'> {
    const { data, error } = await need().rpc('group_hours', { monday });
    if (error) { if (missingFunction(error)) return 'off'; throw new Error(groupWord(error)); }
    return (data as GroupHours | null) ?? null;
  },
  /** Your hours in or out of that group's number, and its phone alerts on or off; undefined leaves one as it is. Throws when it didn't save. */
  async setGroupHours(id: ID, set: { on?: boolean; alerts?: boolean }): Promise<void> {
    const { data, error } = await need().rpc('set_group_hours', { g: id, share: set.on ?? null, tell: set.alerts ?? null });
    if (error) throw new Error(groupWord(error));
    if (data !== true) throw new Error('not_member');
  },
  /** Your days a week, in the group that is your practice group: from this week, or from next Monday. Throws with the server's word. */
  async setPracticeDays(id: ID, monday: string, days: number): Promise<'now' | 'next'> {
    const { data, error } = await need().rpc('set_practice_days', { g: id, monday, n: days });
    if (error) throw new Error(groupWord(error));
    return data as 'now' | 'next';
  },
  /**
   * Who in this group plays which days (migration 306), and whether you have ever picked yours; 'off' on a database
   * without them. With no group, only the second. Throws when it could not be asked.
   */
  async practicePlans(id: ID | null, monday: string): Promise<{ planned: boolean; rows: PracticePlanRow[] } | 'off'> {
    const { data, error } = await need().rpc('practice_plans', { g: id, monday });
    if (error) { if (missingFunction(error)) return 'off'; throw new Error(groupWord(error)); }
    const got = data as { planned?: boolean; rows?: PracticePlanRow[] } | null;
    return { planned: !!got?.planned, rows: got?.rows ?? [] };
  },
  /** The days you will play, 1 to 7: from this week, or from next Monday. Throws with the server's word. */
  async setPracticePlan(id: ID, monday: string, days: number[]): Promise<'now' | 'next'> {
    const { data, error } = await need().rpc('set_practice_plan', { g: id, monday, days });
    if (error) throw new Error(groupWord(error));
    return data as 'now' | 'next';
  },
  async leaveFeedGroup(id: ID) {
    const { error } = await need().rpc('leave_feed_group', { g: id });
    if (error) throw new Error(groupWord(error));
  },
  async answerFeedGroupRequest(id: ID, who: ID, accept: boolean) {
    const { error } = await need().rpc('answer_feed_group_request', { g: id, who, accept });
    if (error) throw new Error(groupWord(error));
  },
  async removeFeedGroupMember(id: ID, who: ID) {
    const { error } = await need().rpc('remove_feed_group_member', { g: id, who });
    if (error) throw new Error(groupWord(error));
  },
  async updateFeedGroup(id: ID, name: string, description: string, ask: boolean) {
    const { error } = await need().rpc('update_feed_group', { g: id, p_name: name, p_description: description || null, p_ask: ask });
    if (error) throw new Error(groupWord(error));
  },
  /**
   * Groups to find and join (migration 70): only ones shown in Find groups,
   * near you first, then the biggest. Null on a database without it yet.
   */
  async discoverGroups(q: string, limit = 30): Promise<DiscoverGroup[] | null> {
    const { data, error } = await need().rpc('discover_groups', { q: q.trim() || null, lim: limit });
    if (error) { if (!missingFunction(error)) fail('find groups')(error); return null; }
    const rows = (Array.isArray(data) ? data : []) as ({ id: ID; name: string; description: string | null; ask: boolean; members: number; member: boolean; requested: boolean; near: boolean } & LookRow)[];
    return rows.map((c) => ({ id: c.id, name: c.name, description: c.description ?? undefined, ask: !!c.ask, look: lookFrom(c), memberCount: Number(c.members) || 0, member: !!c.member, requested: !!c.requested, near: !!c.near }));
  },
  /** An admin shows or hides a group in Find groups. Throws with the server's word ('not_admin', or 'not_ready' before migration 70). */
  async setFeedGroupDiscoverable(id: ID, on: boolean) {
    const { error } = await need().rpc('set_feed_group_discoverable', { g: id, p_on: on });
    if (error) throw new Error(groupWord(error));
  },
  /**
   * An admin sets a group's look (migration 73): its colour, emoji and photo
   * (already uploaded to the media bucket, in the GROUP's folder, never
   * yours: see uploadMedia's first argument), all at once. Throws with the
   * server's word ('not_admin', 'bad_photo', 'bad_look', or 'not_ready'
   * before migration 73).
   */
  async setFeedGroupLook(id: ID, look: GroupLook) {
    const { error } = await need().rpc('set_feed_group_look', { g: id, p_color: look.color ?? null, p_emoji: look.emoji ?? null, p_photo: look.photoUrl ?? null });
    if (error) throw new Error(groupWord(error));
  },
  /**
   * A page of a group's feed, newest first, older than `before`: everything
   * its members post, plus what was shared to that group only (migration 74,
   * group_feed). `next` is where the following page starts; null at the end.
   * Before migration 74 it falls back to the group-only posts, as in 67.
   */
  async fetchFeedGroupPosts(id: ID, before?: string): Promise<{ posts: Post[]; comments: Comment[]; next: string | null } | null> {
    if (!UUID_RE.test(id)) return null;
    const db = need();
    const page = await db.rpc('group_feed', { g: id, before: before ?? null, lim: GROUP_PAGE });
    if (page.error && !missingFunction(page.error)) { fail('group feed')(page.error); return null; }
    if (!page.error) {
      const listed = (Array.isArray(page.data) ? page.data : []) as { id: ID; created_at: string }[];
      if (!listed.length) return { posts: [], comments: [], next: null };
      const { data, error } = await db.from('posts').select(POST_SELECT).in('id', listed.map((r) => r.id));
      if (error) { fail('group feed')(error); return null; }
      return { ...(await toPostsHeld((data ?? []) as FullPostRow[])), next: listed.length === GROUP_PAGE ? listed[listed.length - 1].created_at : null };
    }
    let q = db.from('posts').select(POST_SELECT).eq('group_id', id).eq('archived', false);
    if (before) q = q.lt('created_at', before);
    const { data, error } = await q.order('created_at', { ascending: false }).limit(POST_PAGE);
    if (error) { fail('group posts')(error); return null; }
    const rows = (data ?? []) as FullPostRow[];
    return { ...(await toPostsHeld(rows)), next: rows.length === POST_PAGE ? rows[rows.length - 1].created_at : null };
  },
  /** These posts as they are now, the ones you may still see: any left out are gone for you. Null when they could not be asked about. */
  async fetchPostsById(ids: ID[]): Promise<{ posts: Post[]; comments: Comment[] } | null> {
    const { data, error } = await need().from('posts').select(POST_SELECT).in('id', ids.filter((id) => UUID_RE.test(id)));
    if (error) { fail('posts by id')(error); return null; }
    return toPostsHeld((data ?? []) as FullPostRow[]);
  },

  /** Every tag you made and every tag of you, newest first. Null when they could not be read. */
  async mySessionTags(): Promise<SessionTag[] | null> {
    const { data, error } = await need().rpc('my_session_tags');
    if (error) { fail('session tags')(error); return null; }
    return ((data ?? []) as SessionTagRow[]).map(toSessionTag);
  },
  /** Tags someone on a session of yours; the tag's id. Throws with the server's word for a refusal ('teen_closed', 'too_many'…). */
  async tagSession(sessionId: ID, who: ID, role?: SessionTagRole): Promise<ID> {
    const { data, error } = await need().rpc('tag_session', { s: sessionId, who, as_role: role ?? null });
    if (error) throw new Error(tagRefusal(error));
    return data as string;
  },
  /** Takes a tag off: yours as the tagger, or "Remove tag" as the one tagged (with your own copy too when dropMine). */
  async untagSession(tagId: ID, dropMine = false): Promise<void> {
    const { error } = await need().rpc('untag_session', { t: tagId, drop_mine: dropMine });
    if (error) throw new Error(tagRefusal(error));
  },
  /** Accept or decline a tag of you. Accepting with addToMine returns your own copy of the session. */
  async respondSessionTag(tagId: ID, accept: boolean, addToMine = true): Promise<PracticeSession | null> {
    const { data, error } = await need().rpc('respond_session_tag', { t: tagId, accept, add_to_mine: addToMine });
    if (error) throw new Error(tagRefusal(error));
    return data && typeof data === 'object' ? toSession(data as SessionRow) : null;
  },
  /** Why you may not tag this person, or null when you may. Null too when the server could not say. */
  async sessionTagRefusal(who: ID): Promise<SessionTagRefusal | null> {
    const { data, error } = await need().rpc('session_tag_refusal', { who });
    if (error) return null;
    return (typeof data === 'string' ? data : null) as SessionTagRefusal | null;
  },
  /**
   * A tag of yours or of you made, answered or taken off anywhere: the caller
   * asks for the list again. Also once on connecting, to catch up. New and
   * changed rows are asked for as yours only (as the tagger or the one
   * tagged). A deleted row arrives as its id alone, to everyone listening, so
   * only one this phone holds (`known`) counts.
   */
  onSessionTags(me: ID, known: () => Set<ID>, changed: () => void): () => void {
    const db = need();
    const channel = db.channel(`session-tags-live-${me}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'session_tags', filter: `tagged_id=eq.${me}` }, () => changed())
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'session_tags', filter: `tagged_id=eq.${me}` }, () => changed())
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'session_tags', filter: `tagger_id=eq.${me}` }, () => changed())
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'session_tags', filter: `tagger_id=eq.${me}` }, () => changed())
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'session_tags' }, (payload) => {
        const gone = (payload.old as { id?: string } | null)?.id;
        if (gone && known().has(gone)) changed();
      })
      .on('system', {}, (said) => { if (listeningNow(said)) changed(); })
      .subscribe((status) => { if (status === 'SUBSCRIBED') changed(); });
    return () => { void db.removeChannel(channel); };
  },

  /**
   * The trackers function on the server (Fitbit, Oura, Polar; migration 69):
   * status (which are set up), start (their sign-in page, or {on: false}),
   * finish (this phone collects a sign-in), sync and disconnect.
   */
  async trackers<T = { url?: string; on?: boolean; ok?: boolean; fresh?: ID[] }>(path: 'status' | 'start' | 'finish' | 'sync' | 'disconnect', body: object = {}): Promise<T> {
    const { data, error } = await need().functions.invoke<T & { error?: string }>(`trackers/${path}`, { body });
    if (error) throw new Error('That tracker is not reachable right now.');
    if (data && (data as { error?: string }).error) throw new Error((data as { error?: string }).error);
    return data as T;
  },

  /* ------------------------------------------- tennis sessions (migration 58) */

  /**
   * Which server switches are on for you, by name ('tennis-apple', 'tennis-whoop'). Empty on a
   * database without them. Null when they could not be read (no signal, say): not the same as
   * all off, so a step that would switch something off for good can wait (useWorkoutWatch).
   */
  async myFlags(): Promise<Record<string, boolean> | null> {
    const { data, error } = await need().rpc('my_flags');
    // PGRST202: no such function (a database before migration 58), which is all off.
    if (error) return error.code === 'PGRST202' ? {} : null;
    if (!data || typeof data !== 'object') return {};
    return data as Record<string, boolean>;
  },
  /** Your tracker sessions from the last two weeks. Null when they could not be read (empty on a database without them). */
  async fetchActivities(me: ID): Promise<DetectedActivity[] | null> {
    const { data, error } = await activitiesQuery(me);
    if (error) return null;
    return ((data ?? []) as ActivityRow[]).map(toActivity);
  },
  /**
   * Your tracker sessions from the last `days` (at most the 30 the server
   * keeps), for Past workouts. Read on their own and handed back, never put
   * in the app's list (an older one there would show as waiting to be
   * logged). Null when they could not be read.
   */
  async fetchActivitiesSince(me: ID, days: number): Promise<DetectedActivity[] | null> {
    const { data, error } = await activitiesQuery(me, Math.min(31, Math.max(1, days)), 300);
    if (error) return null;
    return ((data ?? []) as ActivityRow[]).map(toActivity);
  },
  /**
   * One of your own tracker sessions by its id, however old, while the
   * server still keeps it (30 days): Edit post's "Share health data" on a
   * post older than the two weeks the app holds (Oct 4). Null when it has
   * gone or could not be read; only your own rows ever come back (migration 58).
   */
  async fetchActivity(me: ID, id: ID): Promise<DetectedActivity | null> {
    const { data, error } = await need().from('detected_activities').select('*').eq('user_id', me).eq('id', id).maybeSingle();
    if (error || !data) return null;
    return toActivity(data as ActivityRow);
  },
  /**
   * A workout read from Apple Health on this phone (tennis, or since
   * migration 107 any kind), handed to the server, which keeps it, checks
   * it against WHOOP's copy and files the in-app row. `notify` is true only when this very call filed it. Null on a
   * database without the function, or when the server turned it away;
   * 'error' when it did not get through.
   */
  async reportActivity(ext: string, p: object): Promise<{ id: ID; status: DetectedActivity['status']; notify: boolean } | null | 'error'> {
    const { data, error } = await need().rpc('report_activity', { ext, p });
    if (error) return missingFunction(error) ? null : 'error';
    return (data as { id: ID; status: DetectedActivity['status']; notify: boolean } | null) ?? null;
  },
  /**
   * Heart-rate zones worked out on this phone for one of your own Apple
   * Health workouts already on the server without any (migration 160's
   * report_activity_zones; the workouts handed over before it kept none).
   * True when the server took them; false when it turned them away (already
   * has zones, not yours, or they do not add up to the workout); 'missing'
   * on a database without the function; 'error' when it did not get through.
   */
  async reportActivityZones(ext: string, zones: number[]): Promise<boolean | 'missing' | 'error'> {
    const { data, error } = await need().rpc('report_activity_zones', { ext, z: zones });
    if (error) return missingFunction(error) ? 'missing' : 'error';
    return data === true;
  },
  /** "Not tennis": hides a session you have not logged, and its notification. Resolves false when it did not go through. */
  async dismissActivity(id: ID): Promise<boolean> {
    const { error } = await need().rpc('dismiss_activity', { a: id });
    if (error) fail('dismiss activity')(error);
    return !error;
  },
  /** Your notifications newer than `since`, newest first: what came in while the app was in the background. Empty when they could not be read. */
  async fetchNotificationsSince(me: ID, since: string): Promise<Notification[]> {
    const { data, error } = await need().from('notifications').select('*').eq('user_id', me).gt('created_at', since).order('created_at', { ascending: false }).limit(200);
    if (error) return [];
    return ((data ?? []) as NotificationRow[]).map(toNotification);
  },
  /** The ids of your notifications from `since` on: which of the ones held here are still there. Null when that could not be read, or not all of it. */
  async fetchNotificationIds(me: ID, since: string): Promise<Set<ID> | null> {
    const most = FIRST_NOTES;
    const { data, error } = await need().from('notifications').select('id').eq('user_id', me).gte('created_at', since).order('created_at', { ascending: false }).limit(most);
    if (error || data.length >= most) return null;
    // None at all is also what a login that has just run out is told: it counts only while this one stands.
    if (!data.length && (await need().auth.getSession()).data.session?.user.id !== me) return null;
    return new Set((data as { id: ID }[]).map((r) => r.id));
  },
  /** The page of your notifications just older than `before`, within the month the list holds, newest first. Null when it could not be read. */
  async fetchOlderNotifications(me: ID, before: string): Promise<{ rows: Notification[]; more: boolean } | null> {
    const { data, error } = await need().from('notifications').select('*').eq('user_id', me).lt('created_at', before).gte('created_at', new Date(Date.now() - 31 * 86_400_000).toISOString())
      .order('created_at', { ascending: false }).limit(OLDER_NOTES);
    if (error) { fail('older notifications')(error); return null; }
    return { rows: ((data ?? []) as NotificationRow[]).map(toNotification), more: (data ?? []).length === OLDER_NOTES };
  },
  /** The "Tennis detected" and "Workout detected" rows from the last two weeks, for a check that just filed some. */
  async fetchActivityNotes(me: ID): Promise<Notification[]> {
    const { data, error } = await need().from('notifications').select('*').eq('user_id', me).eq('kind', 'activity')
      .gte('created_at', new Date(Date.now() - 14 * 86_400_000).toISOString());
    if (error) return [];
    return ((data ?? []) as NotificationRow[]).map(toNotification);
  },
  /**
   * Everyone's last spot you are allowed to see. Empty when the table is not
   * there yet; null when the ask failed, so the map keeps what it had and
   * nothing reads a failed load as "nobody near you".
   */
  async fetchLastSeen(): Promise<LastSeen[] | null> {
    const { data, error } = await need().from('last_seen').select('user_id, lat, lng, city, seen_at, show_activity').limit(2000);
    if (error) { fail('last seen')(error); return missingTable(error) ? [] : null; }
    return (data as { user_id: ID; lat: number; lng: number; city: string | null; seen_at: string; show_activity: boolean }[])
      .map((r) => ({ userId: r.user_id, lat: r.lat, lng: r.lng, city: r.city ?? undefined, seenAt: r.show_activity ? r.seen_at : undefined }));
  },
  /**
   * Everyone the map may show you, each where you may see them (migration
   * 63's map_players): since migration 189 only you and friends who follow
   * each other with you (`mutual`), wherever they are, and only while their
   * Check in lasts; on their court or exactly (a teen: about a kilometre
   * out); with until when they are up for a hit today. Your own row carries
   * when your check-in ends (`until`). The server ignores `view` since 189.
   * 'missing' on a database without it (the app reads last_seen instead);
   * null when the ask failed.
   */
  async fetchMapPlayers(view?: { minLat: number; minLng: number; maxLat: number; maxLng: number } | null): Promise<LastSeen[] | null | 'missing'> {
    const area = view ? { min_lat: view.minLat, min_lng: view.minLng, max_lat: view.maxLat, max_lng: view.maxLng } : {};
    const { data, error } = await need().rpc('map_players', area);
    if (error) { if (missingFunction(error)) return 'missing'; fail('map players')(error); return null; }
    // (How far each person up for a hit would like to go, migration 120, is asked
    // afterwards by the app, so the pins never wait for it: fetchOpenToHitMiles.)
    return ((data ?? []) as MapPlayerRow[]).map((r) => ({
      userId: r.user_id, lat: r.lat, lng: r.lng, city: r.city ?? undefined, seenAt: r.seen_at ?? undefined,
      place: r.place === 'court' || r.place === 'exact' ? r.place : 'approx',
      courtId: r.court_id ?? undefined, courtName: r.court_name ?? undefined, openUntil: r.open_until ?? undefined,
      ...(r.mutual ? { mutual: true } : {}),
      ...(r.until ? { until: r.until } : {}),
      ...(r.here_until ? { hereUntil: r.here_until } : {}),
    }));
  },
  /**
   * How far each of these people would like to go for a hit (migration 120),
   * for those whose ring is on and whose "open until" you may already read
   * (on your map, or on their profile). Nobody else comes back, the same as
   * someone who chose any distance. Empty on a database without it (then
   * everyone reads as any distance); null when the ask failed, so what was
   * known before is kept.
   */
  async fetchOpenToHitMiles(ids: ID[]): Promise<Record<ID, number> | null> {
    const unique = [...new Set(ids)].slice(0, 200);
    if (!unique.length || lacksOpenToHitMiles) return {};
    const { data, error } = await need().rpc('open_to_hit_miles', { ids: unique });
    if (error) { if (missingFunction(error)) { lacksOpenToHitMiles = true; return {}; } fail('open to hit distance')(error); return null; }
    const out: Record<ID, number> = {};
    for (const r of (data ?? []) as { user_id: ID; miles: number | null }[]) { const m = asHitMiles(r.miles); if (m) out[r.user_id] = m; }
    return out;
  },
  /**
   * Saves how far you'd like to go for a hit (migration 120): 5, 10 or 25
   * miles, or null for any distance. 'missing' on a database without it
   * (the choice then stays on this phone, and others read any distance).
   */
  async setOpenToHitMiles(miles: number | null): Promise<boolean | 'missing'> {
    if (lacksOpenToHitMiles) return 'missing';
    const { error } = await need().rpc('set_open_to_hit_miles', { miles: asHitMiles(miles) ?? null });
    if (error) { if (missingFunction(error)) { lacksOpenToHitMiles = true; return 'missing'; } fail('open to hit distance')(error); return false; }
    return true;
  },
  /**
   * The short notes of these people while they are up to hit (migration 270), your own included: only those you may read,
   * only while they last. 'missing' on a database without them (nobody is offered a note then); null when the ask failed.
   */
  async fetchHitNotes(ids: ID[]): Promise<Record<ID, string> | 'missing' | null> {
    if (lacksHitNotes) return 'missing';
    const { data, error } = await need().rpc('hit_notes', { ids: [...new Set(ids)].slice(0, 200) });
    if (error) { if (missingFunction(error)) { lacksHitNotes = true; return 'missing'; } fail('hit notes')(error); return null; }
    return Object.fromEntries(((data ?? []) as { user_id: ID; note: string }[]).map((r) => [r.user_id, r.note]));
  },
  /**
   * When you are free to hit (migration 307): yours alone, with till when your ring is on. `times` null: none saved.
   * 'missing' on a database without it (the page is not offered then); null when the ask failed.
   */
  async fetchFreeTimes(): Promise<{ times: FreeTimes | null } | 'missing' | null> {
    if (lacksFreeTimes) return 'missing';
    const { data, error } = await need().rpc('my_free_times');
    if (error) { if (missingFunction(error)) { lacksFreeTimes = true; return 'missing'; } fail('free times')(error); return null; }
    return { times: asFreeTimes(data) };
  },
  /**
   * Saves them, on this phone's clock (none at all takes them away). `ring`: till when your ring is on now, as picking a time
   * that is going on turns it on, and taking off the one it was on for turns it off. False when it did not save.
   */
  async saveFreeTimes(slots: number[], everyWeek: boolean, miles: number): Promise<{ times: FreeTimes | null; ring: string | undefined } | false> {
    const { data, error } = await need().rpc('set_free_times', { p_slots: slots, p_every_week: everyWeek, p_tz: Intl.DateTimeFormat().resolvedOptions().timeZone, p_miles: miles });
    if (error) { fail('free times')(error); return false; }
    return { times: asFreeTimes(data), ring: (data as { ring?: string | null } | null)?.ring ?? undefined };
  },
  /** How far you'd go for a hit, for the alerts at those times: the filter's own distance. Does nothing for someone with none saved. */
  async saveFreeMiles(miles: number): Promise<void> {
    if (lacksFreeTimes) return;
    const { error } = await need().rpc('set_free_times', { p_slots: null, p_every_week: true, p_tz: null, p_miles: miles });
    if (error) { if (missingFunction(error)) lacksFreeTimes = true; else fail('free times distance')(error); }
  },
  /** Saves your note, or takes it off (null). The server keeps it only while you are up to hit. */
  async setHitNote(note: string | null): Promise<HitNoteSaved> {
    const { error } = await need().rpc('set_hit_note', { words: note });
    if (!error) return 'saved';
    if (isBlockedWords(error)) return 'blocked';
    if (/not_up/.test(error.message)) return 'not-up';
    fail('hit note')(error);
    return 'failed';
  },
  /**
   * You are up for longer now, so your note is too (migration 271). Sends no words: one that ended, or was taken off on
   * another device, stays gone. The note that is still up (null: none), or 'failed' (also a database without 271).
   */
  async keepHitNote(): Promise<{ note: string | null } | 'failed'> {
    const { data, error } = await need().rpc('keep_hit_note');
    if (!error) return { note: (data as string | null) || null };
    if (!missingFunction(error)) fail('hit note')(error);
    return 'failed';
  },
  /**
   * Settings → "Sessions that log themselves" (migration 193). Resolves with
   * what the server kept ('public' is kept as 'mutuals' for anyone not known
   * to be an adult), or null when it could not be saved.
   */
  async setAutoLogSharing(v: AutoLogAudience): Promise<AutoLogAudience | null> {
    const { data, error } = await need().rpc('set_auto_log_sharing', { v });
    if (error) { fail('auto log sharing')(error); return null; }
    return asAudience(data);
  },
  /**
   * "Yes, these were tennis" (migration 193): every Fitbit "Was this
   * tennis?" session of yours still waiting is logged. How many (and how many
   * were already logged by hand), and whether
   * Fitbit's Sport now logs itself as tennis; 'missing' on a database without it.
   */
  async logUnsureTennis(): Promise<{ logged: number; already: number; learned: boolean } | 'missing'> {
    const { data, error } = await need().rpc('log_unsure_tennis');
    if (error) { if (missingFunction(error)) return 'missing'; throw new Error(error.message); }
    const r = (data ?? {}) as { logged?: unknown; already?: unknown; learned?: unknown };
    // `already`: ones logged by hand before, filed as that rather than logged twice.
    return { logged: typeof r.logged === 'number' ? r.logged : 0, already: typeof r.already === 'number' ? r.already : 0, learned: r.learned === true };
  },
  /** "Who can see you on the map?" (migration 63). Resolves false when it could not be saved. */
  async setMapVisibility(v: MapVisibility): Promise<boolean> {
    const { error } = await need().rpc('set_map_visibility', { v });
    if (error) { fail('map visibility')(error); return false; }
    return true;
  },
  /**
   * New on CourtSide, decided by the server (migration 63): who joined in
   * the last `days` days that you may be shown, newest first. Null on a
   * database without it (the app works it out the old way) or a failed ask.
   */
  async fetchNewOnCourtside(days = 14): Promise<{ userId: ID; joinedAt: string }[] | null> {
    const { data, error } = await need().rpc('new_on_courtside', { days });
    if (error) { if (!missingFunction(error)) fail('new on courtside')(error); return null; }
    return ((data ?? []) as { user_id: ID; joined_at: string }[]).map((r) => ({ userId: r.user_id, joinedAt: r.joined_at }));
  },
  /**
   * Near me (migration 190, players_in_town): the players whose own profile
   * town is yours, as the server decides who may be listed to you (friends
   * who follow each other with you; anyone else only a known adult, to a
   * known adult), most recently active first. Only ids: never a spot, a
   * distance or an age. Null on a database without it, or a failed ask.
   */
  async fetchPlayersInTown(): Promise<ID[] | null> {
    const { data, error } = await need().rpc('players_in_town');
    if (error) { if (!missingFunction(error)) fail('players in town')(error); return null; }
    return ((data ?? []) as { user_id: ID }[]).map((r) => r.user_id);
  },
  /**
   * A new teen's "People you may know" (migration 202, teens_to_suggest):
   * other teens, as the server decides (asked by a known teen in their first
   * week only; public, findable teens, never anyone blocked or muted either
   * way), your town first, at most 6. Picked once and then frozen on the
   * server, so changing your town and asking again gives the same people.
   * Only ids: never a town, a spot or an age. Empty on a database without
   * it, or a failed ask.
   */
  async fetchTeensToSuggest(): Promise<ID[]> {
    const { data, error } = await need().rpc('teens_to_suggest');
    if (error) { if (!missingFunction(error)) fail('teens to suggest')(error); return []; }
    return ((data ?? []) as { user_id: ID }[]).map((r) => r.user_id);
  },
  /**
   * Check in (migration 189): your spot, read once when you tapped Check in,
   * for friends who follow each other with you until `until` (the server
   * holds it to 15 minutes .. 16 hours from now). Resolves when it ends, or
   * why not: 'ask_first' (no yes to friends seeing your check-ins yet),
   * 'missing' (a database before 189), 'failed'.
   *
   * `rough`: the phone only knows about where you are, so only the area is
   * kept, and no court (migration 296's check_in_near; `area` says it was).
   * A database before 296 takes it as any other spot.
   */
  async checkInOnMap(lat: number, lng: number, city: string | undefined, until: string, rough = false): Promise<{ until: string; area?: boolean } | { error: 'ask_first' | 'missing' | 'failed' }> {
    const spot = { p_lat: lat, p_lng: lng, p_city: city ?? null, p_until: until };
    let area = rough;
    let { data, error } = await need().rpc(rough ? 'check_in_near' : 'check_in_on_map', spot);
    if (rough && error && missingFunction(error)) {
      area = false;
      ({ data, error } = await need().rpc('check_in_on_map', spot));
    }
    if (!error && typeof data === 'string') return { until: data, ...(area ? { area } : {}) };
    if (error && missingFunction(error)) return { error: 'missing' };
    if (error) fail('check in on map')(error);
    return { error: /ask_first/.test(error?.message ?? '') ? 'ask_first' : 'failed' };
  },
  /** Check out (migration 189): off friends' maps at once (a court's "I'm playing here" is ended by checkOutOfCourt, which the app calls with it: migration 209). Resolves false when it could not. */
  async checkOutOfMap(): Promise<boolean> {
    const { error } = await need().rpc('check_out_of_map');
    if (error && missingFunction(error)) return remote.forgetLastSeen();
    if (error) fail('check out of map')(error);
    return !error;
  },
  /** Location off: the server drops your spots. Resolves false when it could not. */
  async forgetLastSeen(): Promise<boolean> {
    const { error } = await need().rpc('forget_last_seen');
    if (error) fail('forget last seen')(error);
    return !error;
  },
  /*
   * Courts (migration 60). Every read here answers null on a database
   * without it (the function or table is missing), so the app hides what it
   * cannot show yet rather than failing; the writes say so in a sentence.
   */
  /** Everyone's facts about up to 50 courts, added up, never naming anyone. */
  async fetchCourtFacts(ids: string[]): Promise<CourtFacts[] | null> {
    const { data, error } = await need().rpc('court_facts', { ids: ids.slice(0, 50) });
    if (error) { if (!missingFunction(error)) fail('court facts')(error); return null; }
    return ((data ?? []) as CourtFactsRow[]).map(toCourtFacts);
  },
  /** Your own facts about one court, to fill the sheet in. Null when you have none (or the table is missing). */
  async fetchMyCourtReview(me: ID, courtId: string): Promise<CourtReview | null> {
    const { data, error } = await need().from('court_reviews').select('court_id, lights, nets, surface, busy, access, notes, from_hit, updated_at').eq('user_id', me).eq('court_id', courtId).maybeSingle();
    if (error || !data) return null;
    return toCourtReview(data as CourtReviewRow);
  },
  /** Your facts about a court; saving again replaces them. Throws a plain sentence when it cannot. */
  async saveCourtReview(me: ID, r: CourtReview) {
    const { error } = await need().from('court_reviews').upsert({
      court_id: r.courtId, user_id: me, lights: r.lights ?? null, nets: r.nets ?? null, surface: r.surface ?? null,
      // A hit's id is a uuid; anything else in that slot would make the whole save fail.
      busy: r.busy ?? null, access: r.access ?? null, notes: r.notes?.trim() || null, from_hit: r.fromHit && /^[0-9a-f-]{36}$/i.test(r.fromHit) ? r.fromHit : null,
    }, { onConflict: 'court_id,user_id' });
    if (!error) return;
    throwRefusal(error);
    fail('court review')(error);
    if (missingTable(error)) throw new Error('Court reviews aren’t switched on yet. Try again soon.');
    if (/30 courts a day|slow down/i.test(error.message)) throw new Error('That’s a lot of courts for one day. Try again tomorrow.');
    throw new Error('That didn’t save. Try again.');
  },
  /** "6 players follow this court", and whether you do, for up to 50 courts. */
  async fetchCourtFollowCounts(ids: string[]): Promise<CourtFollowCount[] | null> {
    const { data, error } = await need().rpc('court_follow_counts', { ids: ids.slice(0, 50) });
    if (error) { if (!missingFunction(error)) fail('court follows')(error); return null; }
    return ((data ?? []) as { court_id: string; followers: number; following: boolean }[]).map((r) => ({ courtId: r.court_id, followers: num(r.followers), following: !!r.following }));
  },
  /** Follow a court (the heart). Null when it went through, else a sentence. */
  async followCourt(me: ID, courtId: string): Promise<string | null> {
    const { error } = await need().from('court_follows').insert({ user_id: me, court_id: courtId });
    if (!error || error.code === '23505') return null;
    fail('follow court')(error);
    if (/up to 100 courts/.test(error.message)) return 'You can follow up to 100 courts.';
    return 'That didn’t go through. Try again.';
  },
  async unfollowCourt(me: ID, courtId: string): Promise<boolean> {
    const { error } = await need().from('court_follows').delete().eq('user_id', me).eq('court_id', courtId);
    if (error) { fail('unfollow court')(error); return false; }
    return true;
  },
  /** Whether you follow a court as the server has it now, after a save with no clear answer. Null when it could not be asked (one try). */
  async followsCourt(me: ID, courtId: string): Promise<boolean | null> {
    const { data, error } = await need().from('court_follows').select('court_id').eq('user_id', me).eq('court_id', courtId).maybeSingle().retry(false);
    return error ? null : !!data;
  },
  /** The courts you follow, with what is new at each ("Your courts"). */
  async fetchMyCourts(): Promise<FollowedCourt[] | null> {
    const { data, error } = await need().rpc('my_courts');
    if (error) { if (!missingFunction(error)) fail('my courts')(error); return null; }
    return ((data ?? []) as { court_id: string; name: string | null; lat: number; lng: number; access: string | null; followed_at: string; new_posts: number; upcoming_hits: number; next_hit_at: string | null; status: string | null; status_at: string | null; last_at: string | null; you_here?: boolean | null }[])
      .map((r) => ({
        courtId: r.court_id, ...(r.name ? { name: r.name } : {}), lat: r.lat, lng: r.lng, access: asAccess(r.access), followedAt: r.followed_at,
        newPosts: num(r.new_posts), upcomingHits: num(r.upcoming_hits), ...(r.next_hit_at ? { nextHitAt: r.next_hit_at } : {}),
        ...(asNow(r.status) ? { status: asNow(r.status), statusAt: r.status_at ?? undefined } : {}), ...(r.last_at ? { lastAt: r.last_at } : {}),
        ...(r.you_here ? { youHere: true } : {}),
      }));
  },
  /** Right now at up to 50 courts: the latest answer, and who is playing (counts and names as the server allows). */
  async fetchCourtRightNow(ids: string[]): Promise<CourtRightNow[] | null> {
    const { data, error } = await need().rpc('court_right_now', { ids: ids.slice(0, 50) });
    if (error) { if (!missingFunction(error)) fail('court right now')(error); return null; }
    // you_until: when yours ends, since migration 204. lit_status, lit_at: the latest answer given at the court, since 207.
    return ((data ?? []) as { court_id: string; status: string | null; status_at: string | null; playing: number; friend_ids: string[] | null; you_here: boolean; you_until?: string | null; lit_status?: string | null; lit_at?: string | null }[])
      .map((r) => ({
        courtId: r.court_id, ...(asNow(r.status) ? { status: asNow(r.status), statusAt: r.status_at ?? undefined } : {}),
        ...(asNow(r.lit_status) && r.lit_at ? { litStatus: asNow(r.lit_status), litAt: r.lit_at } : {}),
        playing: num(r.playing), friendIds: r.friend_ids ?? [], youHere: !!r.you_here, ...(r.you_here && r.you_until ? { youUntil: r.you_until } : {}),
      }));
  },
  /** Your own answer to "How is it right now?" at a court, while it still shows (90 minutes); null when there is none, or it can't be read. */
  async fetchMyCourtStatus(me: ID, courtId: string): Promise<CourtNow | null> {
    const { data, error } = await need().from('court_status').select('status, created_at').eq('user_id', me).eq('court_id', courtId).maybeSingle();
    if (error) { if (!missingTable(error)) fail('my court status')(error); return null; }
    const row = data as { status: string | null; created_at: string } | null;
    return row && Date.now() - Date.parse(row.created_at) < 90 * 60_000 ? asNow(row.status) ?? null : null;
  },
  /**
   * "How is it right now?" No status takes yours back. `at`: where the phone is, sent only so the server can say
   * whether you are at the court (migration 207; it never keeps it). Resolves whether the server counted the answer
   * as given at the court (only those light it up), else a sentence.
   */
  async reportCourtStatus(courtId: string, status: CourtNow | null, at?: { lat: number; lng: number }): Promise<CourtNowSaved | string> {
    let { data, error } = await need().rpc('report_court_status', at ? { p_court: courtId, p_status: status, p_lat: at.lat, p_lng: at.lng } : { p_court: courtId, p_status: status });
    // Before migration 207 the server takes no spot: the answer still goes in, but it can't say whether you're at the
    // court, so the sheet says a plain thanks rather than "answer from the court".
    let unchecked = false;
    if (error && at && missingFunction(error)) {
      ({ data, error } = await need().rpc('report_court_status', { p_court: courtId, p_status: status }));
      unchecked = true;
    }
    if (!error) return unchecked ? { atCourt: false, unchecked: true } : { atCourt: data === true };
    fail('court status')(error);
    if (missingFunction(error)) return 'This isn’t switched on yet. Try again soon.';
    if (/private_court/.test(error.message)) return 'This is someone’s home court, so it doesn’t take reports.';
    if (/slow down/.test(error.message)) return 'That’s a lot of courts this hour. Try again later.';
    return 'That didn’t go through. Try again.';
  },
  /**
   * "I'm playing here": when it ends, or why not, as the server says it. `minutes`: how long you are here
   * ("How long are you here?"; the server holds it to 30 minutes ... 4 hours, migration 204). A database
   * without 204 has no such answer: asked again without it, for its 2 hours.
   */
  async checkInAtCourt(courtId: string, at: { lat: number; lng: number }, minutes?: number): Promise<{ until: string } | { error: 'adults_only' | 'location_off' | 'too_far' | 'closed_court' | 'slow_down' | 'hidden' | 'ask_first' | 'failed' }> {
    // Where the phone is now, only so the server can check you are at the court (migration 189): it is never kept; the pin is the court.
    const base = { p_court: courtId, p_lat: at.lat, p_lng: at.lng };
    let { data, error } = await need().rpc('check_in_at_court', minutes != null ? { ...base, p_minutes: Math.round(minutes) } : base);
    if (error && minutes != null && missingFunction(error)) ({ data, error } = await need().rpc('check_in_at_court', base));
    if (!error && typeof data === 'string') return { until: data };
    if (error) fail('check in')(error);
    const said = error?.message ?? '';
    // 'hidden': you chose Only me on the map (migration 63), so nobody sees you at a court either.
    return { error: /adults_only/.test(said) ? 'adults_only' : /location_off/.test(said) ? 'location_off' : /too_far/.test(said) ? 'too_far'
      : /closed_court/.test(said) ? 'closed_court' : /slow down/.test(said) ? 'slow_down' : /hidden/.test(said) ? 'hidden'
        // No yes to "Who can see you on the map?" yet (migration 191): asked first, then tried again.
        : /ask_first/.test(said) ? 'ask_first' : 'failed' };
  },
  /**
   * Court detection (migration 257): the phone arrived at a court. From 2 minutes there you add one to its count,
   * never your name; `at` only checks you are within 300 m, never kept. False: not taken (a teen, No one, a home
   * court, too far, a database without 257).
   */
  async arriveAtCourt(courtId: string, at: { lat: number; lng: number }): Promise<boolean> {
    const { data, error } = await need().rpc('arrive_at_court', { p_court: courtId, p_lat: at.lat, p_lng: at.lng });
    if (error) { if (!missingFunction(error)) fail('arrive at court')(error); return false; }
    return data === true;
  },
  /** Court detection: the phone left a court; its arrival is gone at once. */
  async leaveCourt(courtId: string): Promise<void> {
    const { error } = await need().rpc('leave_court', { p_court: courtId });
    if (error && !missingFunction(error)) fail('leave court')(error);
  },
  /** False when it did not go through (you still show as playing there). */
  async checkOutOfCourt(): Promise<boolean> {
    const { error } = await need().rpc('check_out_of_court');
    if (error) fail('check out')(error);
    return !error;
  },
  /** Court rings in a box of the map: real courts with a post or hit there this week that you may see. */
  async fetchCourtRings(box: { minLat: number; minLng: number; maxLat: number; maxLng: number }): Promise<CourtRing[] | null> {
    const { data, error } = await need().rpc('court_rings', { min_lat: box.minLat, min_lng: box.minLng, max_lat: box.maxLat, max_lng: box.maxLng });
    if (error) { if (!missingFunction(error)) fail('court rings')(error); return null; }
    return ((data ?? []) as { court_id: string; name: string | null; lat: number; lng: number; posts: number; hits: number; last_at: string }[])
      .map((r) => ({ courtId: r.court_id, ...(r.name ? { name: r.name } : {}), lat: r.lat, lng: r.lng, posts: num(r.posts), hits: num(r.hits), lastAt: r.last_at }));
  },
  /**
   * The courts lit in a box of the map (migration 269): played on since `since`, or with someone there now, as the server
   * lets you see. A database without 269: the courts with a post or an open hit there this week (court_rings), which
   * leaves out those lit only by a logged session or by people there now.
   */
  async fetchLitCourts(box: { minLat: number; minLng: number; maxLat: number; maxLng: number }, since: Date): Promise<LitCourt[] | null> {
    const { data, error } = await need().rpc('lit_courts_in', { min_lat: box.minLat, min_lng: box.minLng, max_lat: box.maxLat, max_lng: box.maxLng, since: since.toISOString() });
    if (error) {
      if (!missingFunction(error)) { fail('lit courts')(error); return null; }
      const rings = await remote.fetchCourtRings(box);
      return rings && rings.map((r) => ({ id: r.courtId, name: r.name ?? 'Tennis courts', lat: r.lat, lng: r.lng }));
    }
    return ((data ?? []) as { court_id: string; name: string | null; lat: number; lng: number; lit: boolean | null; surface: string | null; access: string | null }[])
      .map((r) => ({ id: r.court_id, name: r.name ?? 'Tennis courts', lat: r.lat, lng: r.lng, ...(r.lit ? { lit: true } : {}), ...(r.surface ? { surface: r.surface } : {}), ...(asAccess(r.access) !== 'unknown' ? { access: asAccess(r.access) } : {}) }));
  },
  /**
   * Played here today or yesterday (migration 205): for up to 50 courts, what public was there since `since` (your
   * midnight of yesterday, or 7 days back with LIT_DAYS; the server goes back 194 hours at most from migration 245, 50
   * since migration 213, 26 before it): posts tagged there
   * and open hits there everyone may see, with who, so the app can leave out people you muted, and the latest time,
   * which says which day. Null when it could not be asked (or the database has no such function yet).
   */
  async fetchCourtsToday(ids: string[], since: Date, day: string): Promise<CourtToday[] | null> {
    const { data, error } = await need().rpc('court_played_today', { ids: ids.slice(0, 50), since: since.toISOString() });
    if (error) { if (!missingFunction(error)) fail('courts today')(error); return null; }
    return ((data ?? []) as { court_id: string; posts: number; hits: number; last_at: string; author_ids: string[] | null }[])
      .map((r) => ({ courtId: r.court_id, posts: num(r.posts), hits: num(r.hits), lastAt: r.last_at, authorIds: r.author_ids ?? [], day }));
  },
  /** "Sam and Dev, who you follow, play here", for up to 50 courts. */
  async fetchCourtRegulars(ids: string[]): Promise<CourtRegulars[] | null> {
    const { data, error } = await need().rpc('court_people_you_follow', { ids: ids.slice(0, 50) });
    if (error) { if (!missingFunction(error)) fail('court regulars')(error); return null; }
    return ((data ?? []) as { court_id: string; user_ids: string[] | null }[]).map((r) => ({ courtId: r.court_id, userIds: r.user_ids ?? [] }));
  },
  /**
   * King of the Court at one court (court_kings, migration 130): the board
   * and your own line, as the server ranks them for you. Null when it could
   * not be asked (or the database has no board yet).
   */
  async fetchCourtKings(courtId: string): Promise<CourtKings | null> {
    if (!isMapCourtId(courtId)) return null;
    const { data, error } = await need().rpc('court_kings', { p_court: courtId });
    if (error) { if (!missingFunction(error)) fail('court kings')(error); return null; }
    const r = (data ?? {}) as { mode?: string; top?: { id?: string; n?: number; last?: string | null }[]; me?: { n?: number; rank?: number | null; ranked?: boolean; over?: boolean } };
    const over = r.me?.over === true && !!r.me?.ranked;
    const mode = r.mode === 'wins' || r.mode === 'regulars' ? r.mode : 'none';
    return {
      courtId, mode,
      top: (Array.isArray(r.top) ? r.top : []).filter((t) => typeof t.id === 'string' && UUID_RE.test(t.id)).slice(0, 3)
        .map((t) => ({ userId: t.id!, n: num(t.n), ...(typeof t.last === 'string' ? { last: t.last.slice(0, 10) } : {}) })),
      me: { wins: num(r.me?.n), ...(typeof r.me?.rank === 'number' ? { rank: r.me.rank } : {}), ranked: !!r.me?.ranked && (typeof r.me?.rank === 'number' || over), ...(over ? { over: true } : {}) },
    };
  },
  /**
   * The month's city board (city_board, migration 196): ranked cities and
   * counts only, no person anywhere, and your own line. `month` is this
   * phone's own ('YYYY-MM-01'). Null when the board is not open to you (the
   * server's flag, {"off": true}) or the database has no city boards yet;
   * throws when it could not be asked (offline), so the page can keep the
   * last board it had.
   */
  async fetchCityBoard(month: string): Promise<CityBoard | null> {
    if (!MONTH_RE.test(month)) return null;
    const { data, error } = await need().rpc('city_board', { p_month: month });
    if (error) { if (missingFunction(error)) return null; throw error; }
    const r = (data ?? {}) as Record<string, unknown>;
    if (r.off === true) return null;
    const me = (r.me ?? {}) as Record<string, unknown>;
    const cityId = boardId(me.city_id);
    return {
      month: MONTH_RE.test(String(r.month)) ? String(r.month) : month,
      refreshedAt: typeof r.refreshed_at === 'string' ? r.refreshed_at : null,
      openUntil: typeof r.open_until === 'string' ? r.open_until : '',
      cities: (Array.isArray(r.cities) ? r.cities as Record<string, unknown>[] : []).flatMap((c) => {
        const id = boardId(c.id);
        const rank = int(c.rank);
        if (!id || rank === null || typeof c.name !== 'string') return [];
        return [{
          id, name: c.name, region: typeof c.region === 'string' ? c.region : '', sessions: num(c.sessions), players: num(c.players), rank,
          perValue: num(c.per_value), perRank: int(c.per_rank), weekAgoRank: int(c.week_ago_rank), run: num(c.run),
        }];
      }),
      events: (Array.isArray(r.events) ? r.events as Record<string, unknown>[] : []).flatMap((e) => {
        const who = boardId(e.who);
        const passed = boardId(e.passed);
        return who && passed && typeof e.at === 'string' ? [{ who, passed, at: e.at }] : [];
      }),
      me: {
        cityId, cityName: cityId && typeof me.city_name === 'string' ? me.city_name : null, region: cityId && typeof me.region === 'string' ? me.region : null,
        countsFor: boardId(me.counts_for), ranked: me.ranked === true, sessions: num(me.sessions), inTotal: num(me.in_total),
        playersNeeded: int(me.players_needed),
      },
    };
  },
  /**
   * One city's page (city_page, migration 196): Top players, Up to hit
   * (ringed and filled), Most active courts and the clip, every person checked
   * again for you by the server. Null as fetchCityBoard (off, or no city
   * boards yet); a page whose `city` is null is a city you may not open (not
   * ranked, and not yours). Throws when it could not be asked.
   */
  async fetchCityPage(cityId: string, month: string): Promise<CityPage | null> {
    if (!boardId(cityId) || !MONTH_RE.test(month)) return null;
    const { data, error } = await need().rpc('city_page', { p_city: cityId, p_month: month });
    if (error) { if (missingFunction(error)) return null; throw error; }
    const r = (data ?? {}) as Record<string, unknown>;
    if (r.off === true) return null;
    const c = (r.city ?? null) as Record<string, unknown> | null;
    const id = c ? boardId(c.id) : null;
    const rank = c ? int(c.rank) : null;
    const city = c && id && typeof c.name === 'string' ? {
      id, name: c.name, region: typeof c.region === 'string' ? c.region : '', rank, of: num(c.of),
      ...(rank !== null
        ? { sessions: num(c.sessions), players: num(c.players), perValue: num(c.per_value), perRank: int(c.per_rank), weekAgoRank: int(c.week_ago_rank), run: num(c.run) }
        : { playersNeeded: Math.max(1, num(c.players_needed)) }),
    } : null;
    const me = (r.me ?? null) as Record<string, unknown> | null;
    const ids = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && UUID_RE.test(x)) : []);
    const habit = (v: unknown) => (v === 'weekends' || v === 'evenings' || v === 'mornings' ? v : null);
    return {
      month: MONTH_RE.test(String(r.month)) ? String(r.month) : month,
      refreshedAt: typeof r.refreshed_at === 'string' ? r.refreshed_at : null,
      city,
      top: (Array.isArray(r.top) ? r.top as Record<string, unknown>[] : []).flatMap((t) => (typeof t.id === 'string' && UUID_RE.test(t.id) && int(t.rank) !== null ? [{ userId: t.id, sessions: num(t.sessions), rank: int(t.rank)! }] : [])),
      me: city && me ? { rank: int(me.rank), sessions: num(me.sessions), inTotal: num(me.in_total) } : null,
      fill: (Array.isArray(r.fill) ? r.fill as Record<string, unknown>[] : []).flatMap((f) => (typeof f.id === 'string' && UUID_RE.test(f.id)
        ? [{ userId: f.id, habit: habit(f.habit), lastDay: typeof f.last_day === 'string' && DAY_RE.test(f.last_day) ? f.last_day : null, sessions: int(f.sessions) }]
        : [])),
      up: ids(r.up),
      // Most active courts (migration 198). Before it, the page has none: the section says how to put one there.
      activeCourts: (Array.isArray(r.active_courts) ? r.active_courts as Record<string, unknown>[] : []).flatMap((k) => (
        typeof k.court_id === 'string' && isMapCourtId(k.court_id) && typeof k.name === 'string' && k.name.trim()
          && typeof k.lat === 'number' && Number.isFinite(k.lat) && Math.abs(k.lat) <= 90
          && typeof k.lng === 'number' && Number.isFinite(k.lng) && Math.abs(k.lng) <= 180
          ? [{ courtId: k.court_id, name: k.name.trim(), lat: k.lat, lng: k.lng, visits: Math.max(0, num(k.visits)) }]
          : [])).slice(0, 5),
      clip: (() => {
        const k = (r.clip ?? null) as Record<string, unknown> | null;
        return k && typeof k.post_id === 'string' && UUID_RE.test(k.post_id) && typeof k.author_id === 'string' && UUID_RE.test(k.author_id)
          ? { postId: k.post_id, authorId: k.author_id, views: num(k.views) } : null;
      })(),
    };
  },
  /**
   * "Show me on city boards" (Privacy center; migration 196's
   * user_state.city_boards, which your own settings row lets you change).
   * Off: your sessions still count for your city, but your name and clips
   * stay off every board. False when it did not go through (or the database
   * has no city boards yet).
   */
  async setCityBoardsVisible(me: ID, on: boolean): Promise<boolean> {
    const { data, error } = await need().from('user_state').update({ city_boards: on, updated_at: new Date().toISOString() }).eq('user_id', me).select('city_boards');
    if (error) { if (!missingColumn(error)) fail('city boards switch')(error); return false; }
    if (Array.isArray(data) && data.length) return true;
    // No settings row yet: start one with just this (the rest keep their defaults).
    const made = await need().from('user_state').insert({ user_id: me, city_boards: on });
    if (made.error) { fail('city boards switch')(made.error); return false; }
    return true;
  },
  /**
   * One court's name and spot from the map's courts (public), for a link that knows only its id
   * (a "Friend is playing at <court>" row). Null when unknown or not asked.
   */
  async fetchCourtSpot(courtId: string): Promise<{ id: string; name: string | null; lat: number; lng: number } | null> {
    if (!isMapCourtId(courtId)) return null;
    const { data, error } = await need().from('courts').select('id, name, lat, lng').eq('id', courtId).maybeSingle();
    if (error || !data) return null;
    const row = data as { id: string; name: string | null; lat: number; lng: number };
    return Number.isFinite(row.lat) && Number.isFinite(row.lng) ? row : null;
  },
  /**
   * "What surface?" at one court (migration 186): your own answer (your row
   * of court_surface_votes; the table shows you only yours) and the surface
   * the court registered. Null when it could not be asked, or the database
   * has no answers yet, so the question stays away.
   */
  async fetchCourtSurface(me: ID, courtId: string): Promise<CourtSurfaceAnswer | null> {
    if (!isMapCourtId(courtId)) return null;
    const db = need();
    const [mine, court] = await Promise.all([
      db.from('court_surface_votes').select('surface').eq('court_id', courtId).eq('user_id', me).maybeSingle(),
      db.from('courts').select('player_surface').eq('id', courtId).maybeSingle(),
    ]);
    if (mine.error || court.error) return null;
    return { surface: votedSurface((mine.data as { surface?: unknown } | null)?.surface), registered: votedSurface((court.data as { player_surface?: unknown } | null)?.player_surface) };
  },
  /**
   * Answers "What surface?" (vote_court_surface, migration 186): keeps your
   * answer and says what the court now has registered, and how many of the
   * newest answers in a row agree. Throws when it was refused ("slow down").
   */
  async voteCourtSurface(courtId: string, surface: 'hard' | 'clay' | 'grass'): Promise<CourtSurfaceAnswer> {
    const { data, error } = await need().rpc('vote_court_surface', { p_court: courtId, p_surface: surface });
    if (error) throw error;
    const r = (data ?? {}) as { surface?: unknown; registered?: unknown; agree?: unknown };
    return { surface: votedSurface(r.surface), registered: votedSurface(r.registered), agree: num(r.agree) };
  },
  /**
   * Who else was at a court on a day of yours (flyby, migration 130): only
   * when you were there yourself, only people the app may show you, the part
   * of the day in your own time. Null when it could not be asked.
   */
  async fetchFlyby(courtId: string, day: string, offsetMin: number): Promise<FlybyPerson[] | null> {
    if (!isMapCourtId(courtId) || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
    const { data, error } = await need().rpc('flyby', { p_court: courtId, p_day: day, p_offset_min: Math.round(offsetMin) });
    if (error) { if (!missingFunction(error)) fail('flyby')(error); return null; }
    return ((data ?? []) as { user_id: string; part: string; via: string; post_id: string | null }[])
      .filter((r) => UUID_RE.test(r.user_id))
      .map((r) => ({
        userId: r.user_id,
        part: r.part === 'afternoon' || r.part === 'evening' ? r.part : 'morning',
        via: r.via === 'checkin' ? 'checkin' : 'post',
        ...(r.post_id ? { postId: r.post_id } : {}),
      }));
  },
  /** Your phone's time zone, for the weekly recap at 8am your time (migration 130). Null when it could not be said (or the database is older). */
  async setMyTimeZone(tz: string): Promise<boolean | null> {
    const { data, error } = await need().rpc('set_my_time_zone', { p_tz: tz });
    if (error) { if (!missingFunction(error)) fail('time zone')(error); return null; }
    return data === true;
  },
  async insertHit(h: HitRequest) {
    const { error } = await need().from('hit_requests').insert({
      id: h.id, author_id: h.authorId, starts_at: h.startsAt, place: h.place, level_min: h.levelMin ?? null, level_max: h.levelMax ?? null,
      format: h.format, spots: h.spots, note: h.note ?? null,
      // Only a hit with a name says so, so one without still posts on a database without migration 281.
      ...(h.title ? { title: h.title } : {}),
      // Only an invite-first or invite-only hit names who sees it (migration 76), so a hit for everyone still posts on a database without it.
      // When it opens is the server's to work out.
      // "Save a spot" is posted for everyone; saveSpots keeps the spots.
      ...(h.audience && h.audience !== 'save_spot' ? { audience: h.audience, include_groups: !!h.includeGroups } : {}),
      // Only this group can join (migration 280): named only then, as above.
      ...(h.forGroup?.id ? { join_group_id: h.forGroup.id } : {}),
    });
    // Sent again under the same id after an answer that was lost: it is up.
    if (error?.code === '23505') return;
    if (error) {
      // A note refused for its words (migration 117): saying so is the whole message.
      throwRefusal(error);
      fail('hit request')(error);
      if (h.title && /title/.test(error.message)) throw new Error('Names on hits aren’t ready yet. Take the name off, or try again later.');
      // Never posted for everyone instead: a database without migration 76 says no, and so does the app.
      if (h.audience && /audience|include_groups/.test(error.message)) throw new Error('Invite-first hits aren’t ready yet. Schedule it for everyone, or try again later.');
      if (/not_in_group/.test(error.message)) throw new Error('You’re not in that group anymore. Pick who can join again.');
      // Never posted for anyone instead: a database without migration 280 says no.
      if (h.forGroup && /join_group_id/.test(error.message)) throw new Error('Hits for one group aren’t ready yet. Pick who can join again, or try later.');
      throw new Error('That didn’t schedule. Try again.');
    }
  },
  /** The players invited to your invite-first or invite-only hit (migration 76): who the server took (never someone blocked, or a teen you don't follow both ways). */
  async inviteToHit(hitId: ID, userIds: ID[]): Promise<ID[]> {
    const { data, error } = await need().rpc('invite_to_hit', { hit: hitId, people: userIds.filter((x) => UUID_RE.test(x)) });
    if (error) { fail('invite to hit')(error); throw new Error('The invites didn’t go. Try again.'); }
    return (data as string[] | null) ?? [];
  },
  /** "Save a spot" on your own hit for everyone (migration 267): invites these players and keeps their spots for a while. Who the server took. */
  async saveSpots(hitId: ID, userIds: ID[]): Promise<ID[]> {
    const { data, error } = await need().rpc('save_hit_spots', { hit: hitId, people: userIds.filter((x) => UUID_RE.test(x)) });
    if (error) { fail('save hit spots')(error); throw new Error(/already_saved/.test(error.message) ? 'Spots on this hit were already saved. Close this and tap the + again.' : 'The spot wasn’t saved. Try again.'); }
    return (data as string[] | null) ?? [];
  },
  /** "Let anyone take it now": the spots saved on your own hit are free (migration 267). */
  async freeSavedSpots(hitId: ID) {
    const { error } = await need().rpc('free_hit_spots', { hit: hitId });
    if (error) { fail('free hit spots')(error); throw new Error('That didn’t go through. Try again.'); }
  },
  /** Your own hit comes round every 1, 7 or 14 days, at the same time by this zone's clock (migration 277). Asked once its invites have gone: they are what repeats. */
  async repeatHit(hitId: ID, days: 1 | 7 | 14, zone: string) {
    const { error } = await need().rpc('repeat_hit', { hit: hitId, days, zone });
    if (error) { fail('repeat hit')(error); throw new Error(/too_many_repeats/.test(error.message) ? 'You already have 5 repeating hits. Stop one first.' : 'Schedule it again next time, or try later.'); }
  },
  /** Your hits that repeat now, whether or not one is up (migration 277). None without it, or when it can't be read. */
  async myRepeats(): Promise<MyRepeat[]> {
    const { data, error } = await need().rpc('my_repeats');
    if (error) { if (!missingFunction(error)) fail('my repeats')(error); return []; }
    // Its usual time comes as a clock reading with no zone, so it is read as this phone's own clock.
    return ((data ?? []) as { id: string; every_days: number; local_start: string; place_name: string }[])
      .map((r) => ({ id: r.id, every: r.every_days === 1 || r.every_days === 14 ? r.every_days : 7, start: new Date(r.local_start), place: r.place_name }));
  },
  async stopRepeat(id: ID) {
    const { error } = await need().rpc('stop_repeat', { which: id });
    if (error) { fail('stop repeat')(error); throw new Error('That didn’t go through. It still repeats.'); }
  },
  /** No more after the one that is up (migration 277). */
  async stopRepeating(hitId: ID) {
    const { error } = await need().rpc('stop_repeating', { hit: hitId });
    if (error) { fail('stop repeating')(error); throw new Error('That didn’t go through. It still repeats.'); }
  },
  /** "Open to everyone now", on your own invite-first hit (migration 76). */
  async openHitNow(hitId: ID) {
    const { error } = await need().rpc('open_hit_now', { hit: hitId });
    if (error) { fail('open hit')(error); throw new Error('That didn’t go through. Try again.'); }
  },
  /**
   * "Set court" on your own flexible hit (migration 188): the court it is at
   * now, and its chat renamed after it. Before 188 the place is set directly
   * (the poster may, migration 43; guard_hit_place strips what made it
   * flexible), with the chat keeping its name. Throws a plain sentence.
   */
  async setHitCourt(hitId: ID, place: HitRequest['place']) {
    const court = { name: place.name, ...(place.id ? { id: place.id } : {}), ...(place.lat !== undefined && place.lng !== undefined ? { lat: place.lat, lng: place.lng } : {}) };
    const db = need();
    const { error } = await db.rpc('set_hit_court', { hit: hitId, court });
    if (!error) return;
    if (missingFunction(error)) {
      const direct = await db.from('hit_requests').update({ place: court }).eq('id', hitId).select('id');
      if (!direct.error && direct.data?.length) return;
      if (direct.error) fail('set hit court')(direct.error);
      throw new Error('That didn’t go through. Try again.');
    }
    fail('set hit court')(error);
    const plain = error.message.match(/That hit[^.]*\./);
    throw new Error(plain ? plain[0] : 'That didn’t go through. Try again.');
  },
  /** Changes your own hit (migration 276), telling the players in it when the time, court or game changed. Throws a plain sentence. */
  async editHit(hitId: ID, c: HitChanges) {
    const p = c.place;
    const { error } = await need().rpc('edit_hit', { hit: hitId, changes: {
      ...(c.startsAt ? { starts_at: c.startsAt } : {}),
      ...(p ? { place: { name: p.name, ...(p.id ? { id: p.id } : {}), ...(p.lat !== undefined && p.lng !== undefined ? { lat: p.lat, lng: p.lng } : {}) } } : {}),
      ...(c.format ? { format: c.format } : {}),
      ...(c.spots ? { spots: c.spots } : {}),
      ...(c.level !== undefined ? { level_min: c.level?.min ?? null, level_max: c.level?.max ?? null } : {}),
      ...(c.title !== undefined ? { title: c.title } : {}),
      ...(c.note !== undefined ? { note: c.note } : {}),
    } });
    if (!error) return;
    throwRefusal(error);
    if (missingFunction(error)) throw new Error('Editing a hit isn’t ready yet. Try again later.');
    fail('edit hit')(error);
    throw new Error(error.message.match(/That hit[^.]*\./)?.[0] ?? 'That didn’t go through. Try again.');
  },
  /** "I'm in": the hit's group chat comes back, or a plain sentence saying why not. */
  async joinHit(hitId: ID): Promise<{ conversationId?: ID; error?: string; reason?: 'age' | 'limit' }> {
    const { data, error } = await need().rpc('join_hit', { hit: hitId });
    if (error) {
      // `reason` lets a page say more than the sentence (the peek's landing, Oct 17: a new account with no birthday).
      if (/teen_closed/.test(error.message)) return { error: 'You can join once you follow each other.', reason: 'age' };
      // Past the day's limit of hits with new people (migration 109), said plainly rather than "Try again".
      if (/age_rule_limit/.test(error.message)) return { error: 'You’ve joined a lot of hits with new people today. Try again tomorrow.', reason: 'limit' };
      if (/blocked/.test(error.message)) return { error: 'You can’t join this one.' };
      if (/only open to its group/.test(error.message)) return { error: 'Only the group it’s for can join this hit.' };
      // An admin took you out of this hit's chat (migration 54): only someone in it can add you back. Never says who.
      if (/\bremoved\b/.test(error.message)) return { error: 'You were removed from this hit’s chat, so you can’t rejoin it.' };
      const plain = error.message.match(/That hit[^.]*\.|That is your own hit\./);
      return { error: plain ? plain[0] : 'That didn’t go through. Try again.' };
    }
    return { conversationId: (data as string) || undefined };
  },
  /**
   * "Can't make it": out of a hit you joined. Since migration 151 the server
   * also takes you out of the hit's chat and tells the poster; before it,
   * leave_hit only gave the spot back, so the chat is left here too (a
   * second ask that does nothing once the server has done it). In that order
   * on purpose: leaving the chat first would give the spot back without the
   * poster's note. False when the spot could not be given back.
   */
  async leaveHit(hitId: ID, conversationId?: ID): Promise<boolean> {
    const db = need();
    const { error } = await db.rpc('leave_hit', { hit: hitId });
    if (error) { fail('leave hit')(error); return false; }
    if (conversationId) {
      const left = await db.rpc('leave_group', { conv: conversationId });
      if (left.error) fail('leave hit chat')(left.error);
    }
    return true;
  },
  /** Throws when it does not go through, so the hit can come back on screen. */
  async cancelHit(hitId: ID) {
    const { error } = await need().from('hit_requests').update({ cancelled: true }).eq('id', hitId);
    if (!error) return;
    // Only its answer may have been lost: what the server says now settles it (one try: the screen waits on it).
    const { data } = await need().from('hit_requests').select('cancelled').eq('id', hitId).maybeSingle().retry(false);
    if (data?.cancelled) return;
    fail('cancel hit')(error);
    throw error;
  },
  /** 'blocked' when refused for its words (the box says so itself, not a toast), 'failed' for anything else. */
  async insertTip(tip: Tip) {
    const { error } = await need().from('tips').insert({ id: tip.id, user_id: tip.authorId, body: tip.body, created_at: tip.createdAt });
    if (!error || error.code === '23505') return undefined;
    if (isBlockedWords(error)) return 'blocked' as const;
    fail('tip')(error);
    return 'failed' as const;
  },
  async voteTip(tipId: ID, dir: 1 | -1): Promise<boolean> { const { error } = await need().rpc('vote_tip', { t: tipId, dir }); if (error) fail('tip vote')(error); return !error; },
  /** Your own tip, off the board. Throws when it was not deleted (before migration 128 nobody could delete one). */
  async deleteTip(id: ID) {
    const { data, error } = await need().from('tips').delete().eq('id', id).select('id');
    if (error) throw new Error(error.message);
    if (!(data ?? []).length) throw new Error('tip not deleted');
  },

  /** Resolves false when it was not saved (most callers need not ask). */
  async updateProfile(me: ID, patch: ProfilePatch): Promise<boolean> {
    return (await remote.saveProfile(me, patch)) === 'ok';
  },
  /**
   * Saves what was changed here in your tennis profile (`patch`; `before`: those parts as they were, before each change of
   * them that the server has not answered yet), laid over the profile
   * as the server has it now, so a goal added on another device stays. Of your goals and limits, only the ones changed here
   * change. One not set up yet is saved whole (`whole`): the parts left as they started were never sent.
   * `still`: asked once the server's copy is in; false (a newer change carries this one by then) and nothing is written.
   */
  async saveTennisProfile(me: ID, whole: PlayerProfile, patch: Partial<PlayerProfile>, before: Partial<PlayerProfile>[], still: () => boolean = () => true): Promise<'ok' | 'blocked' | 'failed'> {
    const { data, error } = await need().from('profiles').select('profile').eq('id', me).maybeSingle();
    if (error) { fail('profile read')(error); return 'failed'; }
    const theirs = (data as { profile?: Partial<PlayerProfile> | null } | null)?.profile;
    if (!still()) return 'failed';
    if (!theirs?.onboardedAt) return remote.saveProfile(me, { profile: whole });
    const next: Partial<PlayerProfile> = { ...theirs, ...patch };
    if (patch.goals) next.goals = withItemChanges(theirs.goals ?? [], patch.goals, before.flatMap((b) => ('goals' in b ? [b.goals ?? []] : [])));
    // Your limits are kept in your settings row (migration 19); before it, on the profile.
    if (patch.constraints) next.constraints = withItemChanges((await remote.fetchUserState(me))?.constraints ?? theirs.constraints ?? [], patch.constraints, before.flatMap((b) => ('constraints' in b ? [b.constraints ?? []] : [])));
    if (!still()) return 'failed';
    // The number, its scale and the link that proves it go together.
    const rating = 'rating' in patch || 'skillSystem' in patch || 'ratingProofLink' in patch;
    if (rating) { next.rating = whole.rating; next.skillSystem = whole.skillSystem; }
    return remote.saveProfile(me, { profile: next as PlayerProfile }, { rating, plans: 'tournaments' in patch });
  },
  /**
   * The same, saying why not: 'blocked' when its words were refused (migration 117). `says`: whether a profile sent speaks
   * for the rating and the tournament plans too (it does, unless it is only part of one: saveTennisProfile).
   */
  async saveProfile(me: ID, patch: ProfilePatch, says = { rating: true, plans: true }): Promise<'ok' | 'blocked' | 'failed'> {
    const row: Record<string, unknown> = {};
    if (patch.firstMove !== undefined) { row.first_move = patch.firstMove; row.first_move_at = new Date().toISOString(); }
    if (patch.openToHitUntil !== undefined) row.open_to_hit_until = patch.openToHitUntil;
    if (patch.readReceipts !== undefined) row.read_receipts = patch.readReceipts;
    if (patch.isPrivate !== undefined) row.is_private = patch.isPrivate;
    if (patch.name !== undefined) row.name = patch.name;
    if (patch.bio !== undefined) row.bio = patch.bio;
    if (patch.location !== undefined) row.location = patch.location;
    // A town, not a spot (security review, Oct 5; Oct 27 audit #1): one decimal, about 10 km, ever leaves the phone, and "Use my location" sends the town's centre, never the phone's own fix. The server rounds the same (migration 191), and nobody else can read it (121, carried in 191).
    const town = (n?: number) => (n == null ? null : Math.round(n * 10) / 10);
    if (patch.cityAt !== undefined) { row.city_lat = town(patch.cityAt?.lat); row.city_lng = town(patch.cityAt?.lng); }
    if (patch.avatarUrl !== undefined) row.avatar_url = patch.avatarUrl;
    // Since migration 123 the database files tournament plans privately as the
    // profile is saved; the flag says this app knows that, so the plans sent
    // are the whole list (none clears them). Without the flag (an older app)
    // the database only ever adds plans.
    if (patch.profile !== undefined) row.profile = tournamentsPrivateLive && says.plans ? { ...profileToSend(patch.profile, says.rating), tournamentsPrivate: true } : profileToSend(patch.profile, says.rating);
    let { error } = await need().from('profiles').update(row).eq('id', me);
    // A database without the town's position yet (migration 49): save the rest.
    if (error && /city_l(at|ng)/.test(error.message) && ('city_lat' in row || 'city_lng' in row)) {
      delete row.city_lat; delete row.city_lng;
      if (Object.keys(row).length) ({ error } = await need().from('profiles').update(row).eq('id', me));
      else error = null;
    }
    if (error) { fail('profile update')(error); return refusedFor(error) ?? 'failed'; }
    return 'ok';
  },

  /**
   * Makes sure the account has a profile row. The sign-up trigger normally
   * creates it; when it has not (seen with a Google sign-up), everything the
   * app saves about you would fail silently, quiz included.
   */
  async ensureProfile(me: ID, handle: string, name: string) {
    const { error } = await need().from('profiles').upsert({ id: me, handle, name }, { onConflict: 'id', ignoreDuplicates: true });
    if (error) fail('profile create')(error);
  },

  /**
   * Saves a new post under the id the phone gave it when Share was tapped.
   * That id makes it safe to send twice: a second try (a reply lost on the
   * way back, a retry) finds the post already there and counts as done, so
   * one post can never become two. Throws when it truly could not be saved,
   * so the app says "Could not post" rather than "Posted" for a post nobody
   * else will ever see.
   */
  async insertPost(post: Post): Promise<string[]> {
    const row = {
      id: post.id,
      author_id: post.authorId,
      kind: post.kind,
      body: post.body,
      media_label: post.mediaLabel ?? null,
      image_url: post.imageUrl ?? null,
      video_url: post.videoUrl ?? null,
      thumbnail_url: post.thumbnailUrl ?? null,
      orientation: post.orientation ?? null,
      match: post.match ?? null,
      // The names on a session are the server's to write (migration 62); a list shown here early is never sent.
      session: sessionToSend(post.session),
      // The database files 20 #tags at most (posts_tags_count): any more stay in the words, just not filed.
      tags: post.tags.slice(0, TAGS_MAX),
      tagged_user_ids: post.taggedUserIds ?? [],
      created_at: post.createdAt,
      // A group post must never go up without its group (it would be public),
      // so this is never dropped like the optional edits below.
      ...(post.groupId ? { group_id: post.groupId } : {}),
      // Kept for its author alone from the start (keepPhoto): never dropped either.
      ...(post.archived ? { archived: true } : {}),
    };
    // The edits a clip carries, only sent when set. Each column came with its
    // own migration; one the database does not know yet is dropped on its
    // own and the post still goes up, minus that one edit.
    const extras: Record<string, unknown> = {
      ...(post.trimStart !== undefined ? { trim_start: post.trimStart, trim_end: post.trimEnd ?? null } : {}),
      ...(post.muted ? { muted: true } : {}),
      ...(post.crop ? { crop: post.crop } : {}),
      ...(post.location ? { location: post.location } : {}),
      ...(post.speed && post.speed !== 1 ? { speed: post.speed } : {}),
      ...(post.volume !== undefined && post.volume > 0 && post.volume < 1 ? { volume: post.volume } : {}),
      ...(post.featureOk === false ? { feature_ok: false } : {}),
      ...(post.court ? { court_id: post.court.id, court_name: post.court.name, court_lat: post.court.lat, court_lng: post.court.lng } : {}),
      // A carousel's photos (migration 159). Before that runs it is dropped
      // like any other edit and the post still goes up with its cover.
      ...(post.imageUrls && post.imageUrls.length > 1 ? { image_urls: post.imageUrls.slice(0, CAROUSEL_MAX) } : {}),
      // Its videos, one per slide (migration 256). Before that runs it is dropped and the post goes up as its stills.
      ...(post.imageUrls && post.imageUrls.length > 1 && post.slideVideos?.length === post.imageUrls.length && post.slideVideos.some((v) => v && !isLocalMedia(v)) ? { slide_videos: post.slideVideos.slice(0, CAROUSEL_MAX) } : {}),
      // Where its picture starts, when the cover is another moment (migration 215). Before that runs the post goes up without it.
      ...(post.firstFrameUrl && !isLocalMedia(post.firstFrameUrl) ? { first_frame_url: post.firstFrameUrl } : {}),
    };
    const sending = { ...extras };
    const dropped: string[] = [];
    // Whether the post is already saved under its id (an answer lost on the way back still saved it).
    const landed = async () => {
      try {
        const { data } = await need().from('posts').select('id').eq('id', post.id).maybeSingle();
        return !!data;
      } catch { return false; }
    };
    let dropouts = 0;
    for (let attempt = 0; attempt < 8; attempt += 1) {
      const { error } = await need().from('posts').insert({ ...row, ...sending });
      if (!error) { if (dropped.length) console.warn(missingColumnsNote(dropped)); return dropped; }
      // Already saved under this id: the same post, sent again. Nothing more to do.
      if (error.code === '23505') return dropped;
      // The connection dropped (no answer from the database at all): the same
      // post, same id, is simply sent again, twice at most. If the first one
      // did get there, the second is told so (above) and it is still one post.
      if (!error.code && /network|fetch|timed? ?out|abort/i.test(error.message) && dropouts < 2) {
        dropouts += 1;
        await new Promise((r) => setTimeout(r, 1500 * dropouts));
        continue;
      }
      // PostgREST names the column it does not know: "Could not find the 'speed' column of 'posts' in the schema cache".
      const named = /'([a-z_]+)' column/.exec(error.message)?.[1] ?? /column "?([a-z_]+)"?/.exec(error.message)?.[1];
      if (named && named in sending) {
        delete sending[named];
        if (named === 'trim_start') delete sending.trim_end;
        // The court's four columns come and go together.
        if (named.startsWith('court_')) for (const key of Object.keys(sending)) if (key.startsWith('court_')) delete sending[key];
        dropped.push(named);
        continue;
      }
      // The photos list refused on its own (posts_image_urls_shape names no
      // column): only it goes, so the court, the trim and the rest stay.
      if ('slide_videos' in sending && /slide_videos/.test(error.message)) {
        delete sending.slide_videos;
        dropped.push('slide_videos');
        continue;
      }
      if ('image_urls' in sending && /image_urls/.test(error.message)) {
        delete sending.image_urls;
        delete sending.slide_videos;
        dropped.push('image_urls');
        continue;
      }
      // The same for its first frame (posts_first_frame_url_size).
      if ('first_frame_url' in sending && /first_frame_url/.test(error.message)) {
        delete sending.first_frame_url;
        dropped.push('first_frame_url');
        continue;
      }
      // A message about one of ours that names no column: send the post bare.
      if (Object.keys(sending).length && OPTIONAL_COLUMNS.test(error.message)) {
        dropped.push(...Object.keys(sending));
        for (const key of Object.keys(sending)) delete sending[key];
        continue;
      }
      if (post.groupId && /group_id|not_in_group/.test(error.message)) {
        fail('group post insert')(error);
        throw new Error(/not_in_group/.test(error.message) ? 'You are not in that group anymore.' : 'Groups aren’t switched on yet. Share it with everyone instead.');
      }
      // Refused for its words (migration 117): saying so is the whole message.
      throwRefusal(error);
      // Past the database's own limits (posts_tags_count, posts_body_len): said as it is, not as a connection problem.
      if (error.code === '23514' && /posts_tags_count/.test(error.message)) throw new Error(`A post can tag up to ${TAGS_MAX} people. Take some off and post it again.`);
      if (error.code === '23514' && /posts_body_len/.test(error.message)) throw new Error('The caption is too long. Shorten it and post it again.');
      // Before saying it failed (and you post it again, as a second post): is it there after all?
      if (await landed()) return dropped;
      fail('post insert')(error);
      throw new Error('Your post couldn’t be saved. Check your connection and try again.');
    }
    if (await landed()) return dropped;
    throw new Error('Your post couldn’t be saved. Try again in a moment.');
  },

  /** False when it did not go through (no connection, say): the app puts the post back. */
  async deletePost(postId: ID): Promise<boolean> {
    const { error } = await need().from('posts').delete().eq('id', postId);
    if (error) fail('delete post')(error);
    return !error;
  },
  /** False when it did not go through, or there was no such post of yours to change: the app puts the post back as it was. */
  async setPostArchived(postId: ID, archived: boolean): Promise<boolean> {
    const { data, error } = await need().from('posts').update({ archived }).eq('id', postId).select('id');
    if (error) fail('post archive')(error);
    return !error && !!data?.length;
  },
  /** The author's edit: words, tags, who is in it, where it was — and when. */
  /**
   * Resolves 'blocked' when the new words were refused (migration 117),
   * 'too-many-tagged' past the database's limit on tagged people
   * (posts_tags_count), and 'failed' when it did not save at all.
   */
  async updatePost(postId: ID, patch: { body: string; tags: string[]; taggedUserIds: ID[]; location?: string; court?: TaggedCourt | null; editedAt: string }): Promise<'blocked' | 'failed' | 'too-many-tagged' | undefined> {
    const base = { body: patch.body, tags: patch.tags.slice(0, TAGS_MAX), tagged_user_ids: patch.taggedUserIds };
    const court = patch.court === undefined ? {} : { court_id: patch.court?.id ?? null, court_name: patch.court?.name ?? null, court_lat: patch.court?.lat ?? null, court_lng: patch.court?.lng ?? null };
    let { error } = await need().from('posts').update({ ...base, location: patch.location ?? null, ...court, edited_at: patch.editedAt }).eq('id', postId);
    // Before migration 51 there is nowhere to keep the court: save the rest.
    if (error && /court_/.test(error.message)) ({ error } = await need().from('posts').update({ ...base, location: patch.location ?? null, edited_at: patch.editedAt }).eq('id', postId));
    if (!error) return undefined;
    if (error.code === '23514' && /posts_tags_count/.test(error.message)) return 'too-many-tagged';
    if (/location|edited_at/.test(error.message)) {
      console.warn('[remote] edit columns missing; run the pending migration — saving the words only');
      const retry = await need().from('posts').update(base).eq('id', postId);
      if (!retry.error) return undefined;
      fail('post edit')(retry.error);
      return refusedFor(retry.error) ?? 'failed';
    }
    fail('post edit')(error);
    return refusedFor(error) ?? 'failed';
  },
  /**
   * A post's photos or clip changed after it went up (Dec 18, owner: adding a photo to a session already posted must be
   * "super super intuitive"): the same row, so its likes, comments and date stay. Every file is online already (the
   * store sends them first). The database lets only a post's author change it ("edit your own posts"). A column this
   * database does not know yet (an edit that came with a later migration) is left out, as insertPost does. False when
   * nothing was saved (not yours, no connection).
   */
  async updatePostMedia(postId: ID, media: Pick<Post, 'kind' | 'imageUrl' | 'imageUrls' | 'slideVideos' | 'videoUrl' | 'thumbnailUrl' | 'firstFrameUrl' | 'orientation' | 'mediaLabel' | 'trimStart' | 'trimEnd' | 'crop' | 'muted' | 'speed' | 'volume'>): Promise<boolean> {
    const row: Record<string, unknown> = {
      kind: media.kind,
      image_url: media.imageUrl ?? null,
      video_url: media.videoUrl ?? null,
      thumbnail_url: media.thumbnailUrl ?? null,
      orientation: media.orientation ?? null,
      media_label: media.mediaLabel ?? null,
    };
    // The optional edits, each with its own migration: every one is set (or cleared), so nothing of the old media stays.
    const extras: Record<string, unknown> = {
      image_urls: media.imageUrls && media.imageUrls.length > 1 ? media.imageUrls.slice(0, CAROUSEL_MAX) : null,
      slide_videos: media.imageUrls && media.imageUrls.length > 1 && media.slideVideos?.length === media.imageUrls.length ? media.slideVideos.slice(0, CAROUSEL_MAX) : null,
      first_frame_url: media.firstFrameUrl && !isLocalMedia(media.firstFrameUrl) ? media.firstFrameUrl : null,
      trim_start: media.trimStart ?? null,
      trim_end: media.trimEnd ?? null,
      crop: media.crop ?? null,
      // (Never null: this column does not take it.)
      muted: !!media.muted,
      speed: media.speed && media.speed !== 1 ? media.speed : null,
      volume: media.volume !== undefined && media.volume > 0 && media.volume < 1 ? media.volume : null,
    };
    const sending = { ...extras };
    for (let attempt = 0; attempt < 8; attempt += 1) {
      const { data, error } = await need().from('posts').update({ ...row, ...sending }).eq('id', postId).select('id');
      if (!error) return (data ?? []).length > 0;
      const named = /'([a-z_]+)' column/.exec(error.message)?.[1] ?? /column "?([a-z_]+)"?/.exec(error.message)?.[1];
      if (named && named in sending) {
        delete sending[named];
        if (named === 'trim_start') delete sending.trim_end;
        continue;
      }
      fail('post media')(error);
      return false;
    }
    return false;
  },
  /**
   * "Share health data" changed on a post already up (Oct 4, owner). Only the
   * list is this phone's word: the posts trigger (migration 72) rebuilds a
   * tracker post's stats from the author's own private tracker row, keeps
   * only the chosen numbers, and works out the names again. What it wrote
   * comes back, so the post shows the server's numbers. Null when it did
   * not save (not yours, no connection).
   */
  async setPostHealthShare(postId: ID, session: NonNullable<Post['session']>): Promise<Post['session'] | null> {
    const { data, error } = await need().from('posts').update({ session: sessionToSend(session) }).eq('id', postId).select('session').maybeSingle();
    if (error) { fail('post health share')(error); return null; }
    return trustedSession((data as { session: Post['session'] | null } | null)?.session) ?? null;
  },
  /**
   * "Let CourtSide feature this on its Instagram" switched on a post already
   * up (Edit post, Oct 5, owner). What the server kept comes back: a tracker
   * session's post always stays off (the posts trigger, migration 58 on).
   * Null when it did not save (not yours, no connection, a database before
   * migration 28).
   */
  async setPostFeatureOk(postId: ID, ok: boolean): Promise<boolean | null> {
    const { data, error } = await need().from('posts').update({ feature_ok: ok }).eq('id', postId).select('feature_ok').maybeSingle();
    if (error) { fail('post feature switch')(error); return null; }
    const row = data as { feature_ok: boolean | null } | null;
    return row ? row.feature_ok !== false : null;
  },
  /** False when it did not go through, or there was no such post of yours to change: the app puts the pin back as it was. */
  async setPostPinned(postId: ID, pinned: boolean): Promise<boolean> {
    const { data, error } = await need().from('posts').update({ pinned }).eq('id', postId).select('id');
    if (error) fail('post pin')(error);
    return !error && !!data?.length;
  },

  // Likes, saves, views and follows are one row per person: a repeat (another
  // phone, a tap that raced a refresh) leaves the row already there alone
  // (ignoreDuplicates). A plain upsert tries to rewrite it, which these tables'
  // rules never allow, so a second like or follow came back refused.
  /** False when it did not go through (no connection, say). */
  async setLike(postId: ID, me: ID, liked: boolean): Promise<boolean> {
    const db = need();
    const { error } = liked
      ? await db.from('post_likes').upsert({ post_id: postId, user_id: me }, { ignoreDuplicates: true })
      : await db.from('post_likes').delete().match({ post_id: postId, user_id: me });
    if (error) fail('like')(error);
    return !error;
  },

  /** False when it did not go through (no connection, say). */
  async setSaved(postId: ID, me: ID, saved: boolean): Promise<boolean> {
    const db = need();
    const { error } = saved
      ? await db.from('post_saves').upsert({ post_id: postId, user_id: me }, { ignoreDuplicates: true })
      : await db.from('post_saves').delete().match({ post_id: postId, user_id: me });
    if (error) fail('save')(error);
    return !error;
  },

  async insertComment(comment: Comment): Promise<'blocked' | 'failed' | 'gone' | undefined> {
    const row = { id: comment.id, post_id: comment.postId, author_id: comment.authorId, body: comment.body, created_at: comment.createdAt };
    const insert = (r: Record<string, unknown>) => insertReplying('comments', r, comment);
    let { error } = await insert({ ...row, ...(comment.imageUrl ? { image_url: comment.imageUrl } : {}) });
    // Before migration 52 there is nowhere for the photo: the words still go up.
    if (error && comment.imageUrl && /image_url/.test(error.message)) ({ error } = await insert(row));
    if (!error || error.code === '23505' || await commentLanded('comments', comment.id, error)) return undefined;
    fail('comment insert')(error);
    // Refused for its words, the post gone or not open to you, or not saved at all (no connection; a photo with no words
    // before migration 125). Either way the app takes it back off the list.
    return underRefused(error);
  },

  /** The same as insertPost: saved under the phone's own id, safe to send twice, throws when it could not be saved. */
  async insertStory(story: Story) {
    const row = {
      id: story.id,
      author_id: story.authorId,
      image_url: story.imageUrl ?? null,
      video_url: story.videoUrl ?? null,
      thumbnail_url: story.thumbnailUrl ?? null,
      media_label: story.mediaLabel ?? null,
      caption: story.caption ?? null,
      created_at: story.createdAt,
      expires_at: story.expiresAt,
    };
    let { error } = await need().from('stories').insert(row);
    // The connection dropped: sent once more under the same id (a copy that got there the first time answers 23505).
    if (error && !error.code && /network|fetch|timed? ?out|abort/i.test(error.message)) {
      await new Promise((r) => setTimeout(r, 1500));
      ({ error } = await need().from('stories').insert(row));
    }
    if (!error || error.code === '23505') return;
    throwRefusal(error);
    // Before saying it failed (and it is posted again, as a second one): is it there after all?
    const { data: there } = await need().from('stories').select('id').eq('id', story.id).maybeSingle().then((r) => r, () => ({ data: null }));
    if (there) return;
    fail('story insert')(error);
    throw new Error('Your Instant couldn’t be saved. Check your connection and try again.');
  },

  /** False when it did not go through: the app puts the Instant back as it was. */
  async setStoryArchived(storyId: ID, archived: boolean): Promise<boolean> {
    const { error } = await need().from('stories').update({ archived }).eq('id', storyId);
    if (error) fail('story archive')(error);
    return !error;
  },

  /** Your own Instant, gone for good with its likes, views and comments. False when it is still there. */
  async deleteStory(storyId: ID): Promise<boolean> {
    const { data, error } = await need().from('stories').delete().eq('id', storyId).select('id');
    if (error) { fail('delete instant')(error); return false; }
    return !!data?.length || !(await rowThere('stories', storyId));
  },

  /**
   * A comment (or one on an Instant), with its replies: your own, or anyone's
   * under something of yours (migration 125). False when it is still there:
   * no connection, or a database from before 125 refusing a post's author.
   */
  async deleteComment(commentId: ID, onHit: boolean): Promise<boolean> {
    const table = onHit ? 'story_comments' : 'comments';
    const { data, error } = await need().from(table).delete().eq('id', commentId).select('id');
    if (error) { fail('delete comment')(error); return false; }
    return !!data?.length || !(await rowThere(table, commentId));
  },

  async setStoryLike(storyId: ID, me: ID, liked: boolean): Promise<boolean> {
    const db = need();
    const { error } = liked
      ? await db.from('story_likes').upsert({ story_id: storyId, user_id: me }, { ignoreDuplicates: true })
      : await db.from('story_likes').delete().match({ story_id: storyId, user_id: me });
    if (error) fail('hit like')(error);
    return !error;
  },

  /** A heart on a comment; `onHit` picks the table, since hit comments live apart. */
  async setCommentLike(commentId: ID, me: ID, liked: boolean, onHit: boolean): Promise<boolean> {
    const db = need();
    const table = onHit ? 'story_comment_likes' : 'comment_likes';
    const { error } = liked
      ? await db.from(table).upsert({ comment_id: commentId, user_id: me }, { ignoreDuplicates: true })
      : await db.from(table).delete().match({ comment_id: commentId, user_id: me });
    if (error) fail('comment like')(error);
    return !error;
  },

  async insertStoryComment(comment: Comment): Promise<'blocked' | 'failed' | 'gone' | undefined> {
    const { error } = await insertReplying('story_comments', {
      id: comment.id, story_id: comment.postId, author_id: comment.authorId, body: comment.body, created_at: comment.createdAt,
    }, comment);
    if (!error || error.code === '23505' || await commentLanded('story_comments', comment.id, error)) return undefined;
    fail('hit comment insert')(error);
    return underRefused(error);
  },

  /**
   * New and deleted comments on one post or Instant, while its comments are
   * open (migration 56 streams both tables). Each new row has already passed
   * the reading rules (blocked people, private accounts) on the server. A
   * deleted one comes as its id alone, so deletes are heard table-wide and
   * the caller drops the ids it holds.
   */
  onComments(target: { id: ID; kind: 'post' | 'hit'; mine?: boolean }, handle: { added: (comment: Comment) => void; removed: (commentId: ID) => void; connected?: () => void }): () => void {
    const db = need();
    const table = target.kind === 'hit' ? 'story_comments' : 'comments';
    const column = target.kind === 'hit' ? 'story_id' : 'post_id';
    // Its own name each time: the sheet and the Instant page may watch the same thing at once.
    commentWatches += 1;
    const channel = db.channel(`comments-live:${target.kind}:${target.id}:${commentWatches}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table, filter: `${column}=eq.${target.id}` }, (payload) => {
        const row = payload.new as CommentRow & { story_id?: string };
        const show = () => handle.added(target.kind === 'hit' ? toStoryComment({ ...row, story_id: row.story_id ?? target.id }) : toComment(row));
        // On your own post or Instant, someone else's may have been hidden by your Hidden words (migration 117): asked first.
        if (target.mine && row.author_id !== heldOwner()) void learnHeld([row.id]).catch(() => undefined).then(show);
        else show();
      })
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table }, (payload) => {
        const id = (payload.old as { id?: string } | null)?.id;
        if (id) handle.removed(id);
      })
      .on('system', {}, (said) => { if (listeningNow(said)) handle.connected?.(); })
      .subscribe((status) => { if (status === 'SUBSCRIBED') handle.connected?.(); });
    return () => { void db.removeChannel(channel); };
  },

  async recordStoryView(storyId: ID, me: ID) {
    const { error } = await need().from('story_views').upsert({ story_id: storyId, user_id: me }, { ignoreDuplicates: true });
    if (error) fail('story view')(error);
  },

  /** Asking to follow a private account, and what happens to the ask. */
  /** Resolves 'refused' as setFollow does, 'failed' when it did not go through. */
  async sendFollowRequest(me: ID, userId: ID): Promise<'refused' | 'failed' | void> {
    // An ask already waiting (from an earlier tap or another phone) simply stands: "do nothing" on a repeat.
    // A plain upsert would rewrite the row, which the rules only let the database itself do, and came back refused.
    const { error } = await need().from('follow_requests').upsert({ requester_id: me, target_id: userId }, { onConflict: 'requester_id,target_id', ignoreDuplicates: true });
    if (error && error.code === '42501') return 'refused';
    if (error) { fail('follow request')(error); return 'failed'; }
  },
  /** How it stands with these people now: which of them you follow, and every ask to follow that involves you. Throws when it could not be asked. */
  async fetchFollowsWith(me: ID, ids: ID[]): Promise<{ following: Set<ID>; asks: { fromId: ID; toId: ID; createdAt: string }[] }> {
    const db = need();
    const [follows, asks] = await Promise.all([
      db.from('follows').select('following_id').eq('follower_id', me).in('following_id', ids),
      db.from('follow_requests').select('requester_id, target_id, created_at'),
    ]);
    if (follows.error) throw follows.error;
    if (asks.error) throw asks.error;
    return {
      following: new Set((follows.data as { following_id: ID }[]).map((r) => r.following_id)),
      asks: (asks.data as { requester_id: ID; target_id: ID; created_at: string }[]).map((r) => ({ fromId: r.requester_id, toId: r.target_id, createdAt: r.created_at })),
    };
  },
  /** 'none': there was no ask to take back (they had answered it already). */
  async cancelFollowRequest(me: ID, userId: ID): Promise<'failed' | 'none' | void> {
    const { data, error } = await need().from('follow_requests').delete().match({ requester_id: me, target_id: userId }).select('target_id');
    if (error) { fail('cancel follow request')(error); return 'failed'; }
    if (!data?.length) return 'none';
  },
  /** The server adds the follow and clears the ask in one go, as the account being followed. Resolves false when it did not go through. */
  async acceptFollowRequest(requesterId: ID): Promise<boolean> {
    const { error } = await need().rpc('accept_follow_request', { requester: requesterId });
    if (error) fail('accept follow request')(error);
    return !error;
  },
  /** Resolves false when it did not go through: the ask is still waiting. */
  async declineFollowRequest(me: ID, requesterId: ID): Promise<boolean> {
    const { error } = await need().from('follow_requests').delete().match({ requester_id: requesterId, target_id: me });
    if (error) fail('decline follow request')(error);
    return !error;
  },
  /** A post's new cover, and with it what its first frame now is (see newCover). A server without that column keeps the cover. */
  async updatePostThumbnail(postId: ID, look: Pick<Post, 'thumbnailUrl' | 'firstFrameUrl'>) {
    const cover = { thumbnail_url: look.thumbnailUrl ?? null };
    let { error } = await need().from('posts').update(keepsFirstFrame === false ? cover : { ...cover, first_frame_url: look.firstFrameUrl ?? null }).eq('id', postId);
    if (error && /first_frame_url/.test(error.message)) ({ error } = await need().from('posts').update(cover).eq('id', postId));
    if (error) fail('post thumbnail')(error);
  },

  /** Resolves 'refused' when the database will not take a follow (someone you are blocked with), 'failed' when it did not go through. */
  async setFollow(me: ID, userId: ID, following: boolean): Promise<'refused' | 'failed' | void> {
    const db = need();
    const { error } = following
      ? await db.from('follows').upsert({ follower_id: me, following_id: userId }, { ignoreDuplicates: true })
      : await db.from('follows').delete().match({ follower_id: me, following_id: userId });
    if (error && error.code === '42501') return 'refused';
    if (error) { fail('follow')(error); return 'failed'; }
  },

  async bumpViews(postId: ID) {
    const { error } = await need().rpc('bump_post_views', { post: postId });
    if (error) fail('view count')(error);
  },
};

/* ------------------------------------------------------------ feed signals */

/**
 * What someone did with a post in the feed, for a smarter feed later: they
 * saw it, how long it was on screen, whether they swiped past it within a
 * second and a half, and whether they tapped through to its author.
 */
export interface FeedSignal {
  kind: 'post' | 'hit' | 'question';
  id: ID;
  seen?: boolean;
  watched?: number;
  skipped?: boolean;
  profileTap?: boolean;
}

// Signals wait here and go up together every few seconds (or as the app goes
// to the background), so a fast scroll is one small request, not dozens.
let pendingSignals: FeedSignal[] = [];
let signalTimer: ReturnType<typeof setTimeout> | null = null;
async function flushSignals() {
  if (signalTimer) { clearTimeout(signalTimer); signalTimer = null; }
  if (!pendingSignals.length || !supabase) return;
  const items = pendingSignals.splice(0, 60).map((sg) => ({ ...sg, watched: sg.watched ? Math.round(sg.watched * 10) / 10 : 0 }));
  const { error } = await supabase.rpc('record_feed_signals', { items });
  // A database without migration 20 simply refuses; nothing to retry.
  if (error && !/function|schema cache/i.test(error.message)) fail('feed signals')(error);
  if (pendingSignals.length) signalTimer = setTimeout(() => { void flushSignals(); }, 8000);
}
export function queueFeedSignal(signal: FeedSignal) {
  pendingSignals.push(signal);
  // The look that was on screen as the app went away (the feed closes it a moment after the flush below):
  // sent now, not in eight seconds a phone in the background may never give it.
  if (pendingSignals.length >= 40 || AppState.currentState !== 'active') { void flushSignals(); return; }
  if (!signalTimer) signalTimer = setTimeout(() => { void flushSignals(); }, 8000);
}
AppState.addEventListener('change', (next) => { if (next !== 'active') void flushSignals(); });

/* --------------------------------------------------------------- media */

/** A picker result still on the device, as opposed to something already hosted. */
export const isLocalMedia = (uri?: string) =>
  !!uri && /^(file:|content:|blob:|data:|ph:|assets-library:)/.test(uri);

/**
 * Copies a picked photo or video into the media bucket under the player's
 * folder and returns its public URL. Falls back to the original URI on
 * failure so the local post still shows.
 */
const ALLOWED_MEDIA = /^(image|video|audio)\/[a-z0-9.+-]+$/i;

/** The file's type from its name, for a file the phone hands over without one. */
function guessType(uri: string, kind: 'photo' | 'video' | 'audio'): string {
  const ext = (uri.split('?')[0].split('.').pop() || '').toLowerCase();
  const known: Record<string, string> = { m4a: 'audio/mp4', aac: 'audio/aac', mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg', mp4: 'video/mp4', mov: 'video/quicktime', m4v: 'video/mp4', webm: 'video/webm', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', heic: 'image/heic', heif: 'image/heif' , ...(kind === 'audio' ? { mp4: 'audio/mp4', webm: 'audio/webm' } : {}) };
  return known[ext] ?? (kind === 'video' ? 'video/mp4' : kind === 'audio' ? 'audio/mp4' : 'image/jpeg');
}

/** How long a public upload may be kept by phones, browsers and the storage server's cache: a year (names are never reused). */
const YEAR_SECONDS = 31536000;

/**
 * Sends one file to the bucket with a running report of how much has gone
 * (the posting strip's percentage). Supabase's own upload call gives no
 * progress, so this talks to the storage address directly; if that is
 * refused for any reason, the plain upload runs instead, and the bar simply
 * jumps to the end.
 */
async function uploadWithProgress(path: string, uri: string, contentType: string, onProgress?: (fraction: number) => void, bucket = 'media', cacheSeconds = YEAR_SECONDS): Promise<void> {
  const db = need();
  const base = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const apikey = process.env.EXPO_PUBLIC_SUPABASE_KEY;
  const token = (await db.auth.getSession()).data.session?.access_token;
  if (!base || !apikey || !token || typeof XMLHttpRequest === 'undefined') throw new Error('no direct upload');
  const form = new FormData();
  const name = path.split('/').pop() ?? 'upload';
  // How long phones, browsers and the storage server's cache may keep it. Must come before the file.
  form.append('cacheControl', String(cacheSeconds));
  if (Platform.OS === 'web') {
    const blob = await (await fetch(uri)).blob();
    form.append('', blob, name);
  } else {
    // The phone streams the file from disk itself — no copy into memory.
    form.append('', { uri, name, type: contentType } as unknown as Blob);
  }
  await new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${base}/storage/v1/object/${bucket}/${path}`);
    xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    xhr.setRequestHeader('apikey', apikey);
    xhr.setRequestHeader('x-upsert', 'false');
    // A public upload has its own name and is never replaced, so it can be
    // kept for a year instead of re-checked on every view. A private chat
    // photo is kept no longer than its link works (see uploadChatPhoto).
    xhr.setRequestHeader('cache-control', `max-age=${cacheSeconds}`);
    xhr.upload.onprogress = (e) => { if (e.lengthComputable && onProgress) onProgress(e.loaded / e.total); };
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(`upload ${xhr.status}: ${xhr.responseText.slice(0, 200)}`)));
    xhr.onerror = () => reject(new Error('upload failed'));
    xhr.send(form);
  });
}

/**
 * Storage already has this file: a send that seemed to fail had in fact arrived (uploads never
 * replace, x-upsert false, and each name is new), so a second send of it is turned away with a
 * 409 "Duplicate". The file is there, which is all the post needs.
 */
function alreadyStored(error: unknown): boolean {
  const e = error as { message?: unknown; statusCode?: unknown; error?: unknown } | null;
  const text = `${String(e?.message ?? '')} ${String(e?.error ?? '')} ${String(e?.statusCode ?? '')}`;
  return /\b409\b|Duplicate|already exists/i.test(text);
}

/** The bucket's limit, which is also the most Supabase's free plan accepts per file. */
export const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;
/** A size for the crash note: "24 MB", or "unknown-size". */
const megabytes = (bytes: number) => (bytes ? `${Math.max(1, Math.round(bytes / 1048576))} MB` : 'unknown-size');

/**
 * How big a picked file is, in bytes (0 when it cannot be told). A phone
 * asks the file system, which reads nothing into memory; a browser's picked
 * file is already in memory, so it is simply looked at.
 */
async function sizeOf(uri: string): Promise<number> {
  if (Platform.OS !== 'web') {
    try {
      const file = new DeviceFile(uri);
      return file.exists ? file.size ?? 0 : 0;
    } catch {
      return 0;
    }
  }
  return fetch(uri).then((r) => r.blob()).then((b) => b.size).catch(() => 0);
}

/**
 * Makes and sends a post's small cover (see smallCover.ts) next to the full
 * one just sent, unless the player is near the daily upload limit (see
 * roomForSmallCover). Never throws: a tile with no small cover quietly shows
 * the full one. It is waited for, so a tile usually finds it the moment the post
 * appears, but for two and a half seconds at most, making and sending
 * together: on a slow phone or connection the post goes ahead and the small
 * copy carries on by itself.
 */
async function sendSmallCover(me: ID, path: string, picture: string): Promise<void> {
  const work = (async () => {
    const [small, room] = await Promise.all([shrinkCover(picture), roomForSmallCover(me)]);
    if (!small || !room) return;
    const target = smallName(path);
    await uploadWithProgress(target, small, 'image/jpeg').catch(async () => {
      // A few dozen KB, so the plain upload (from memory) is fine on a phone too.
      const bytes = await (await fetch(small)).arrayBuffer();
      const { error } = await need().storage.from('media').upload(target, bytes, { contentType: 'image/jpeg', upsert: false, cacheControl: '31536000' });
      if (error) throw error;
    });
  })().catch((error) => console.warn('[remote] small cover not sent', error));
  await Promise.race([work, new Promise((resolve) => setTimeout(resolve, 2_500))]);
}

/**
 * The bucket takes at most 60 files from each player in any 24 hours (the
 * "upload into your folder" rule; 150 once migration 159 runs, for
 * carousels), and a small copy uses one of them like
 * any other file. So once a player has sent 40 in the last 24 hours, covers
 * go up without a small copy and the last 20 are kept for real posts; a tile
 * without one just shows the full cover. If the count cannot be read, no
 * small copy is sent, to be safe.
 */
const SMALL_COVERS_A_DAY_UNTIL = 40;
/** The same for a face (sendSmallFace), whose folder may be a group's: that one takes 20 files a day (migration 73). */
const SMALL_FACES_A_DAY_UNTIL = 12;
async function roomForSmallCover(me: ID, until = SMALL_COVERS_A_DAY_UNTIL): Promise<boolean> {
  const { data, error } = await need().storage.from('media')
    .list(me, { limit: until, sortBy: { column: 'created_at', order: 'desc' } })
    .catch((thrown: unknown) => ({ data: null, error: thrown }));
  if (error || !data) {
    console.warn('[remote] could not count today\'s uploads', error);
    return false;
  }
  const dayAgo = Date.now() - 86_400_000;
  return data.filter((file) => file.created_at && Date.parse(file.created_at) > dayAgo).length < until;
}

/** How long a new profile or group picture waits for its small copy to be up, making and sending together. */
const SMALL_FACE_WAIT_MS = 4_000;
/**
 * A small copy of a new profile or group picture (smallCover.ts), sent just before the picture itself: gives back what the
 * picture's name then ends in, or nothing when there is no small copy to point at (near the daily limit, one that could
 * not be made, a slow line), so a face is never asked for a copy that is not there. Never throws: the picture goes up
 * either way. One that lands after the wait is taken down again, as nothing points at it.
 */
async function sendSmallFace(base: string, ext: string, folder: ID, picture: string): Promise<string> {
  const target = smallName(`${base}${FACE_MARK}.${ext}`);
  let late = false;
  const work = (async () => {
    const [small, room] = await Promise.all([shrinkCover(picture, SMALL_FACE_EDGE, 0.86), roomForSmallCover(folder, SMALL_FACES_A_DAY_UNTIL)]);
    if (!small || !room || late) return '';
    await uploadWithProgress(target, small, 'image/jpeg').catch(async (error) => {
      if (late || alreadyStored(error)) return;
      const bytes = await (await fetch(small)).arrayBuffer();
      const { error: again } = await need().storage.from('media').upload(target, bytes, { contentType: 'image/jpeg', upsert: false, cacheControl: String(YEAR_SECONDS) });
      if (again && !alreadyStored(again)) throw again;
    });
    if (late) { await need().storage.from('media').remove([target]); return ''; }
    return FACE_MARK;
  })().catch((error) => { console.warn('[remote] small face not sent', error); return ''; });
  return Promise.race([work, new Promise<string>((resolve) => setTimeout(() => { late = true; resolve(''); }, SMALL_FACE_WAIT_MS))]);
}

/**
 * A picture out of the middle of a coach question's clip, sent just before the clip itself under the same name (see
 * clipStill.ts). Gives back what the clip's name then ends in, or nothing when there is no picture to point at: near
 * the daily limit, a clip that gives none, or a slow line (it is waited for six seconds, never longer). Never throws:
 * the clip goes up either way.
 */
async function sendClipStill(base: string, me: ID, clip: string, seconds: number): Promise<string> {
  const mark = stillMark(seconds);
  const work = (async () => {
    if (!(await roomForSmallCover(me))) return '';
    const frame = (await framesAt(clip, [seconds > 0 ? seconds / 2 : 0.5], 720))[0]?.uri;
    const small = frame ? await shrinkCover(frame) : null;
    if (!small) return '';
    const target = `${base}${mark}.jpg`;
    await uploadWithProgress(target, small, 'image/jpeg').catch(async () => {
      const bytes = await (await fetch(small)).arrayBuffer();
      const { error } = await need().storage.from('media').upload(target, bytes, { contentType: 'image/jpeg', upsert: false, cacheControl: '31536000' });
      if (error && !alreadyStored(error)) throw error;
    });
    return mark;
  })().catch((error) => { console.warn('[remote] clip still not sent', error); return ''; });
  return Promise.race([work, new Promise<string>((resolve) => setTimeout(() => resolve(''), 6_000))]);
}

/** How long a post waits for its clip's first frame, cut and sent, once everything else of it is up. */
const FIRST_FRAME_WAIT_MS = 8_000;
/**
 * A clip's first kept frame (`at`, in seconds), for a post whose cover is another moment: cut on the phone as a cover is,
 * the same size, and sent beside it. Never throws, and gives nothing when there is none to point at (a clip that gives no
 * frame, near the daily limit, a server without the column, a slow line): the post goes up without it, starting on its
 * cover as before. One that lands after the wait is taken down again, as nothing points at it.
 */
export async function uploadFirstFrame(me: ID, clip: string, at: number): Promise<string | undefined> {
  if (keepsFirstFrame === false) return undefined;
  let late = false;
  const work = (async () => {
    if (!(await roomForSmallCover(me))) return undefined;
    const frame = (await framesAt(clip, [at], 1080))[0]?.uri;
    if (!frame || late) return undefined;
    const picture = await shrinkPhoto(frame);
    if (late) return undefined;
    const path = `${me}/${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}-first.jpg`;
    await uploadWithProgress(path, picture, 'image/jpeg').catch(async () => {
      if (late) return;
      const bytes = await (await fetch(picture)).arrayBuffer();
      const { error } = await need().storage.from('media').upload(path, bytes, { contentType: 'image/jpeg', upsert: false, cacheControl: String(YEAR_SECONDS) });
      if (error && !alreadyStored(error)) throw error;
    });
    if (late) { await need().storage.from('media').remove([path]); return undefined; }
    return need().storage.from('media').getPublicUrl(path).data.publicUrl;
  })().catch((error) => { console.warn('[remote] first frame not sent', error); return undefined; });
  return Promise.race([work, new Promise<undefined>((resolve) => setTimeout(() => { late = true; resolve(undefined); }, FIRST_FRAME_WAIT_MS))]);
}

/**
 * Sends a picked file to the bucket and returns its public address. Throws
 * with a plain-words message if it cannot — a post must never be saved
 * pointing at a file that only exists on one phone. With `smallCover`, a
 * photo that will be a post's cover also gets its small copy for grid tiles.
 * `me` is the folder it goes in: your own id, or a group's id for a group's
 * photo (migration 73 lets only that group's admins put files there).
 */
/** Supabase's phone messages, in plain words. */
function phoneError(message: string): string {
  const m = message.toLowerCase();
  if (m.includes('provider') || m.includes('unsupported') || m.includes('sms')) return 'Phone numbers can’t be linked just yet. Try again soon.';
  if (m.includes('already') || m.includes('registered') || m.includes('exists')) return 'That number is already linked to another CourtSide account.';
  if (m.includes('expired') || m.includes('invalid') || m.includes('token')) return 'That code didn’t work. Check it, or send a new one.';
  if (m.includes('rate') || m.includes('too many') || m.includes('seconds')) return 'Too many tries. Wait a minute, then try again.';
  if (m.includes('phone')) return 'That number doesn’t look right. Include the area code.';
  return 'That didn’t go through. Try again.';
}

export async function uploadMedia(me: ID, original: string, kind: 'photo' | 'video' | 'audio', onProgress?: (fraction: number) => void, options?: { smallCover?: boolean; /** A profile's or a group's picture: its small copy for small circles goes up beside it. */ smallFace?: boolean; /** A coach question's clip: a picture out of it goes up beside it (how long it runs, in seconds; 0 when not known). */ still?: number }): Promise<string> {
  try {
    const db = need();
    // A photo goes up at the size a feed shows it (1440 on its long edge),
    // not the camera's full size: ten times smaller, same on screen.
    // Only the re-drawn JPEG goes up, as in a chat (uploadChatPhoto): one that cannot be re-drawn is refused.
    const drawn = kind === 'photo' ? await shrinkPhotoSized(original) : null;
    if (drawn && (!drawn.width || !drawn.height || drawn.uri === original)) throw new Error(CHAT_PHOTO_UNREADABLE);
    const uri = drawn ? drawn.uri : original;
    // A video is shrunk too, when this build can (see shrinkVideo): the first
    // part of the upload bar is the shrinking, the rest the sending.
    const shrinking = kind === 'video' && canShrinkVideo();
    const upload = shrinking ? (f: number) => onProgress?.(0.35 + 0.65 * f) : onProgress;
    // Noted before the shrinker (the phone's own code) starts: if it takes the app down, the next open says so.
    if (shrinking) await noteStep(`shrinking a ${megabytes(await sizeOf(uri))} video`);
    const sent = shrinking ? await shrinkVideo(uri, (f) => onProgress?.(0.35 * f)) : uri;
    // Too big is the usual reason an upload fails, and it is worth saying
    // before the bytes go up rather than after. On a phone the size is read
    // from the file itself: reading a long clip into memory just to measure
    // it (hundreds of MB if it could not be shrunk) is enough for the phone
    // to close the app.
    const size = await sizeOf(sent);
    if (size > MAX_UPLOAD_BYTES) {
      const mb = Math.round(size / 1024 / 1024);
      throw new Error(tooBigReason(kind, Math.round(MAX_UPLOAD_BYTES / 1024 / 1024), mb));
    }
    const contentType = Platform.OS === 'web'
      ? ((await fetch(sent, { method: 'HEAD' }).catch(() => null))?.headers.get('content-type') || guessType(sent, kind)).split(';')[0].trim()
      : guessType(sent, kind);
    // The bucket enforces the same list; checking here gives a readable message.
    if (!ALLOWED_MEDIA.test(contentType)) throw new Error('Only photos and videos can be posted.');
    const ext = contentType.split('/')[1] || (kind === 'video' ? 'mp4' : 'jpg');
    // A cover that gets a small copy says so in its name, which is how tiles know to ask for it.
    const withSmall = kind === 'photo' && !!options?.smallCover;
    const base = `${me}/${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    const mark = withSmall ? COVER_MARK : kind === 'photo' && options?.smallFace ? await sendSmallFace(base, ext, me, uri) : kind === 'video' && options?.still !== undefined ? await sendClipStill(base, me, uri, options.still) : '';
    const path = `${base}${mark}.${ext}`;
    // Where a video was filmed is blanked before any of it goes up (see
    // videoLocation.ts): phones write the spot into the file, often a
    // player's home, and every video the app uploads comes through here.
    // The compressor's new file is blanked where it is; a picked file that
    // went up unshrunk is never changed, and a blanked copy goes instead
    // (same kind of file, so the type worked out above still holds).
    const blanked = kind === 'video' ? await blankVideoLocation(sent, { inPlace: sent !== uri }) : null;
    const file = blanked?.uri ?? sent;
    await noteStep(`sending a ${megabytes(size)} ${kind}${shrinking && sent === uri ? ' that could not be shrunk' : ''}`);
    try {
      await uploadWithProgress(path, file, contentType, upload);
    } catch (direct) {
      console.warn('[remote] direct upload fell back', direct);
      // Sent after all, by a try below (or the first send had reached storage before it failed).
      let sentLater = false;
      // The phone put the app in the background mid-send (that is what broke it): sending again from
      // memory while it is still away fails too, or gets the app closed. Wait for it to come back to
      // the front (up to 10 minutes), then send the same way again; only if that fails as well does
      // the plain upload below run. A post lost this way was reported on Oct 18.
      if (Platform.OS !== 'web' && AppState.currentState !== 'active') {
        await noteStep('waiting for the app to come back');
        await new Promise<void>((res, rej) => {
          const t = setTimeout(() => { sub.remove(); rej(direct); }, 10 * 60_000);
          const sub = AppState.addEventListener('change', (st) => { if (st === 'active') { clearTimeout(t); sub.remove(); res(); } });
        });
        try {
          await uploadWithProgress(path, file, contentType, upload);
          sentLater = true;
        } catch (again) {
          if (alreadyStored(again)) sentLater = true;
        }
      }
      if (!sentLater) {
        // The plain upload needs the whole file in memory. On a phone that is
        // only done for a file known to be under the limit; one whose size
        // could not be read is never loaded blind (see sizeOf above).
        if (Platform.OS !== 'web' && !size) throw direct;
        await noteStep(`sending a ${megabytes(size)} ${kind} from memory (the direct send failed)`);
        const response = await fetch(file);
        const bytes = await response.arrayBuffer();
        const { error } = await db.storage.from('media').upload(path, bytes, { contentType, upsert: false, cacheControl: String(YEAR_SECONDS) });
        if (error && !alreadyStored(error)) throw error;
      }
    } finally {
      // The blanked copy, if one was made, is not needed once the upload is over, sent or not.
      blanked?.release();
    }
    // The bar is full once the post's own file is up; the small copy is extra.
    onProgress?.(1);
    // Made from the photo just sent (already shrunk), so it is quick.
    if (withSmall) await sendSmallCover(me, path, uri);
    return db.storage.from('media').getPublicUrl(path).data.publicUrl;
  } catch (error) {
    fail('media upload')(error);
    const message = error instanceof Error ? error.message : String(error);
    // The shelf turns a file away with the database's own words ("new row
    // violates row-level security policy") once today's upload limit is
    // used up (the "upload into your folder" rule): said plainly instead.
    throw new Error(/exceeded the maximum allowed size/i.test(message) ? tooBigReason(kind, Math.round(MAX_UPLOAD_BYTES / 1024 / 1024))
      : /row-level security/i.test(message) ? UPLOAD_LIMIT_REACHED : message);
  }
}

/** What a poster is told when the media shelf takes no more of their files today. */
export const UPLOAD_LIMIT_REACHED = 'You’ve reached today’s upload limit. Try again tomorrow.';

/** The private shelf chat photos go on (migration 61), and how long a link to one keeps working. */
const CHAT_PHOTOS = 'chat-photos';
const CHAT_PHOTO_LINK_SECONDS = 60 * 60;
/** A chat photo's long edge once shrunk on the phone, and its JPEG quality: sharp full screen, a few hundred KB. */
const CHAT_PHOTO_EDGE = 1600;
const CHAT_PHOTO_QUALITY = 0.8;
/** What a photo's sender (a chat's, or anything uploadMedia sends) is told when it could not be re-drawn (an odd format, or too big for memory). */
export const CHAT_PHOTO_UNREADABLE = 'Couldn’t prepare this photo. Try another one.';

/**
 * Puts one picked photo on the private chat shelf, shrunk on the phone first
 * (1600 px on its long edge, JPEG at 80%), at "<chat>/<you>/<name>.jpg" (the
 * shape migration 61's rules read), and says where it went and its size in
 * pixels. Throws with plain words if it cannot.
 *
 * Only the re-drawn JPEG ever goes up: re-drawing leaves behind what the
 * camera wrote into the file, above all where the photo was taken (often
 * someone's home). A photo that cannot be re-drawn is refused rather than
 * sent as it is (the shelf only takes JPEGs anyway).
 */
export async function uploadChatPhoto(me: ID, conversationId: ID, picked: ChatPhoto, onProgress?: (fraction: number) => void): Promise<ChatPhoto> {
  const original = picked.path;
  try {
    const db = need();
    const shrunk = await shrinkPhotoSized(original, CHAT_PHOTO_EDGE, CHAT_PHOTO_QUALITY);
    if (!shrunk.width || !shrunk.height || shrunk.uri === original) throw new Error(CHAT_PHOTO_UNREADABLE);
    onProgress?.(0.1);
    const contentType = 'image/jpeg';
    const path = `${conversationId.toLowerCase()}/${me.toLowerCase()}/${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}.jpg`;
    const sending = (f: number) => onProgress?.(0.1 + 0.9 * f);
    // Kept by caches no longer than a link to it works: a photo that is unsent,
    // or someone taken out of the chat, must not go on being served from a
    // copy kept along the way. The app keeps its own copy on the phone.
    const cacheSeconds = CHAT_PHOTO_LINK_SECONDS;
    try {
      await uploadWithProgress(path, shrunk.uri, contentType, sending, CHAT_PHOTOS, cacheSeconds);
    } catch (direct) {
      console.warn('[remote] direct chat photo upload fell back', direct);
      const bytes = await (await fetch(shrunk.uri)).arrayBuffer();
      const { error } = await db.storage.from(CHAT_PHOTOS).upload(path, bytes, { contentType, upsert: false, cacheControl: String(cacheSeconds) });
      if (error) throw error;
    }
    onProgress?.(1);
    return { path, w: shrunk.width, h: shrunk.height };
  } catch (error) {
    fail('chat photo upload')(error);
    throw new Error(error instanceof Error ? error.message : String(error));
  }
}

/* ---------------------------------------------------------- photo bank */

/** The private shelf of every player's photo bank (migration 312). */
const PHOTO_BANK = 'photo-bank';
/** A bank photo's long edge: it fills a whole story picture, so it is kept bigger than a post's. */
const BANK_PHOTO_EDGE = 2160;
/** Where a photo's small copy for the grid is kept, beside it. */
export const smallBankPath = (path: string) => path.replace(/\.jpg$/, '-s.jpg');

interface BankPhotoRow { id: string; path: string; w: number; h: number; focus_x: number; focus_y: number; is_match?: boolean; hidden_at?: string | null; hidden?: boolean }
const toBankPhoto = (r: BankPhotoRow): BankPhoto => ({ id: r.id, path: r.path, width: r.w, height: r.h, focus: { x: Number(r.focus_x), y: Number(r.focus_y) }, match: !!r.is_match, ...(r.hidden || r.hidden_at ? { hidden: true } : {}) });

/** A photo drawn afresh for the bank, which leaves behind what the camera wrote into it (where it was taken). Throws if it can't be. */
export async function drawBankPhoto(original: string): Promise<{ uri: string; width: number; height: number }> {
  const drawn = await shrinkPhotoSized(original, BANK_PHOTO_EDGE, 0.85);
  if (!drawn.width || !drawn.height || drawn.uri === original) throw new Error(CHAT_PHOTO_UNREADABLE);
  return drawn;
}

/** Puts one photo in your bank. Throws with plain words if it cannot; a photo that is not listed takes its files back. */
export async function uploadBankPhoto(me: ID, drawn: { uri: string; width: number; height: number }): Promise<BankPhoto> {
  const db = need();
  const path = `${me.toLowerCase()}/${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}.jpg`;
  try {
    await uploadWithProgress(path, drawn.uri, 'image/jpeg', undefined, PHOTO_BANK, CHAT_PHOTO_LINK_SECONDS);
    // Without its small copy the grid shows the photo itself.
    const small = await shrinkCover(drawn.uri);
    if (small) await uploadWithProgress(smallBankPath(path), small, 'image/jpeg', undefined, PHOTO_BANK, CHAT_PHOTO_LINK_SECONDS).catch(() => undefined);
    const { data, error } = await db.from('photo_bank').insert({ path, w: drawn.width, h: drawn.height }).select('id, path, w, h, focus_x, focus_y, is_match').single();
    if (error) throw error;
    return toBankPhoto(data as BankPhotoRow);
  } catch (error) {
    // The row too: it may have gone in with only its answer lost, and would be a blank tile without its files.
    void db.from('photo_bank').delete().eq('path', path).then(() => db.storage.from(PHOTO_BANK).remove([path, smallBankPath(path)]));
    fail('bank photo upload')(error);
    const message = error instanceof Error ? error.message : String((error as { message?: string })?.message ?? '');
    throw new Error(/row-level security|bank is full/i.test(message) ? 'Your bank is full, or you’ve added a lot today. Delete some, or try again tomorrow.' : 'Couldn’t add that photo. Check your connection and try again.');
  }
}

/* ---------------------------------------------------------------- auth */

/**
 * Where Google sends the phone back to. Supabase refuses any return address
 * whose host is an IP address other than 127.0.0.1, and Expo Go's own address
 * is the Mac's Wi-Fi IP — so on iPhone the app's scheme is used instead. The
 * sign-in sheet catches that address itself, whether or not the phone has an
 * app registered for it, which is why it works in Expo Go too.
 *
 * An Android build uses the very same address (Oct 5), the one Supabase
 * already allows for the iPhone, so nothing needs adding there; it was
 * courtside:///, which Supabase would have refused. Only Expo Go on Android
 * keeps its own exp:// address. app/+native-intent.tsx keeps the app's pages
 * from also trying to open courtside://auth when it comes back.
 */
function nativeReturnAddress() {
  if (Platform.OS === 'ios' || Constants.executionEnvironment !== ExecutionEnvironment.StoreClient) return 'courtside://auth';
  return Linking.createURL('/');
}

/** Wipes the Android Google helper's own copy of a login, and any leftover one-time secret. */
async function clearAndroidOAuth() {
  try {
    const keys = await AsyncStorage.getAllKeys();
    const ours = keys.filter((k) => k.startsWith(ANDROID_OAUTH_KEY));
    if (ours.length) await AsyncStorage.multiRemove(ours);
  } catch { /* nothing kept */ }
}

/**
 * Android: Google's one-time code (PKCE, see androidOAuthClient) turned into
 * the login, which then becomes the app's own (the main client's), so the
 * app opens signed in. Also used when Android closed the app while Google was
 * open and the return opened it afresh (app/+native-intent.tsx).
 */
export async function finishAndroidGoogle(returnUrl: string) {
  const helper = androidOAuthClient();
  const client = need();
  if (!helper) throw new Error('Google login is not available here.');
  const back = new URL(returnUrl);
  const params = new URLSearchParams(back.hash.startsWith('#') ? back.hash.slice(1) : back.search.slice(1));
  const code = back.searchParams.get('code');
  if (!code) throw new Error(params.get('error_description') ?? 'Google didn’t return a session.');
  const flowId = back.searchParams.get('sb_flow_id');
  try {
    const exchanged = await helper.auth.exchangeCodeForSession(code, flowId ? { flowId } : undefined);
    if (exchanged.error || !exchanged.data.session) throw new Error(exchanged.error?.message ?? 'Google didn’t return a session.');
    const { access_token, refresh_token } = exchanged.data.session;
    const set = await client.auth.setSession({ access_token, refresh_token });
    if (set.error) throw new Error(set.error.message);
    return set.data.session;
  } finally {
    await clearAndroidOAuth();
  }
}

/** The account as its login describes it: the email, the ways in, and when it was made. */
export interface AccountInfo { email: string; providers: string[]; createdAt: string; lastSignInAt: string | null; emailConfirmed: boolean }
const toAccountInfo = (user: AuthUser): AccountInfo => ({
  email: user.email ?? '',
  providers: (user.identities ?? []).map((i) => i.provider),
  createdAt: user.created_at,
  lastSignInAt: user.last_sign_in_at ?? null,
  emailConfirmed: Boolean(user.email_confirmed_at),
});

/** The server's answer that this email and password do not go together, told apart from a lost connection or too many tries. */
export class WrongLogin extends Error {}

/**
 * What went wrong logging in, signing up or asking for an email, in words that say what to do, for the things that
 * came out as the phone's or the server's own ("Network request failed", "Request rate limit reached", "Invalid login credentials"). Told by kind and
 * code, never by the English. Everything else stays as it came: a wrong password never says whether there is an account,
 * and "Email not confirmed" is what the log in page goes by to offer that email again.
 */
function signInTrouble(error: { message: string; code?: string }): Error {
  if (isAuthRetryableFetchError(error)) return new Error('Couldn’t reach CourtSide. Check your connection and try again.');
  if (error.code === 'over_email_send_rate_limit') return new Error('That’s a lot of emails at once. Wait a minute and try again.');
  if (error.code === 'over_request_rate_limit') return new Error('That’s a lot of tries. Wait a few minutes and try again.');
  // The same words whether or not the email has an account: it may have been made with Google or Apple, with no password.
  // (Apple's button is on the iPhone only.)
  if (error.code === 'invalid_credentials') return new WrongLogin(`That email and password don’t match. If you joined with ${Platform.OS === 'ios' ? 'Apple or Google' : 'Google'}, log in that way. If not, tap Forgot password to set a new one.`);
  return new Error(error.message);
}

export const auth = {
  async signIn(email: string, password: string) {
    const { data, error } = await need().auth.signInWithPassword({ email: email.trim(), password });
    if (error) throw signInTrouble(error);
    return data.session;
  },
  /**
   * The new account's login; null when the email has to be confirmed first;
   * 'taken' when this email already has an account. The server never says so
   * outright (it answers as if it worked, and sends no email, so people waited
   * at an inbox nothing came to): an account with no way of logging in on it
   * is that answer. The page says only that there may be one.
   */
  async signUp(email: string, password: string, name: string, handle: string, birthDate?: string, invitedBy?: string | null): Promise<AuthSession | 'taken' | null> {
    const base = (process.env.EXPO_BASE_URL ?? '').replace(/\/$/, '');
    const { data, error } = await need().auth.signUp({
      email: email.trim(),
      password,
      // The sign-up form cannot be sent without ticking the terms, so the
      // agreement is written onto the account as it is made. The birthday
      // typed on the form rides along too: the account can open before it is
      // saved, or only from the email link (on any phone or browser), and the
      // age check saves it from here instead of asking again. It still goes
      // through set_birth_date, and comes off once the age is on file. With
      // no birthday (it is optional since Oct 17), the form's "I'm 13 or
      // older" rides along instead, so the birthday page does not ask again.
      // The invite link this person came through rides along as well, and the
      // server credits it the moment the account is made (migration 116), so
      // it is not lost when the confirmation email opens in another browser.
      options: {
        data: { name: name.trim(), handle: handle.trim().toLowerCase(), terms_version: TERMS_VERSION, terms_accepted_at: new Date().toISOString(), ...(birthDate ? { birth_date: birthDate } : { age_13_plus: true }), ...(invitedBy ? { invited_by: invitedBy } : {}) },
        // The confirmation link comes back to this same site, where the invite link was kept. From the
        // app, to a page that only says to go back to the app (it carries on there by itself).
        emailRedirectTo: Platform.OS === 'web' ? confirmLinkHome(base) : CONFIRMED_PAGE,
      },
    });
    if (error?.code === 'user_already_exists' || error?.code === 'email_exists') return 'taken';
    if (error) throw signInTrouble(error);
    // (One signed up but never confirmed has its way of logging in on it: it is sent the email again, as a new one is.)
    if (!data.session && data.user?.identities?.length === 0) return 'taken';
    // With email confirmation on, there is no session yet; the screen says so.
    return data.session;
  },
  /**
   * Ends a log out whose login is off this device already (takeLoginOff in lib/supabase), leaving the login itself alive on
   * the server: Supabase's own sign-out ends it there too, which threw away the token the sign-in screen keeps for this
   * account, and tapping the account then failed with "Invalid Refresh Token".
   */
  async signOut(leaving: ReturnType<typeof takeLoginOff>) {
    const out = await leaving;
    stopLogin(out);
    loginLeft(out);
  },
  /**
   * A change to the account (its email, its agreement) writes the whole login back once the server answers, even one
   * logged out of meanwhile. True when this is such a login: it is not kept (loginStore), and nobody has signed in.
   */
  putBackAfterLogOut: (session: { refresh_token: string }): boolean => loginWasLeft(session),
  /**
   * Ends a log out as signOut does, and ends this login on the server too (only this one: the
   * account's other phones and computers stay signed in), so its saved token
   * stops working. For a browser, which may be shared (see signOut).
   */
  async endSession(leaving: ReturnType<typeof takeLoginOff>, still: () => boolean = () => true) {
    const client = need();
    // The server is told after (below), so a slow answer holds nothing up.
    const out = await leaving;
    const was = stopLogin(out);
    // The client is told, which signs out the site's other tabs. With nothing kept this asks the server nothing.
    // `still`: nobody has signed in since, here or in another tab; once someone has, the login on this device is theirs.
    await client.auth.initialize().catch(() => undefined);
    if (still() && !(await storedLoginId())) await client.auth.signOut({ scope: 'local' }).catch(() => undefined);
    loginLeft(out);
    // On a client of its own, so it can only ever end the login that was here.
    const own = was ? throwawayAuthClient() : null;
    if (!own || !was) return;
    const told = await own.auth.admin.signOut(was.access_token, 'local').then(({ error }) => !error, () => false);
    // Refused, as for a login an hour old: renewed first, then ended.
    if (!told) await own.auth.setSession(was).then(() => own.auth.signOut({ scope: 'local' })).catch(() => undefined);
  },
  /**
   * Signs in as a remembered account from its refresh token, replacing whoever
   * is signed in now. The saved login is renewed on a throwaway client that
   * keeps nothing, and only a renewed one replaces the account on screen: an
   * expired login, or no connection, leaves you signed in exactly as you
   * were. (Renewing on the app's own client wiped the current login first,
   * so a failure signed you out of both.) The account being left stays valid
   * on the server too, so switching back is a tap. An expired login's error
   * is marked `expired`, so only that one is dropped from the saved list.
   * Renewing spends the old token, so `keep` saves the new one at once,
   * before anything else can fail: the saved list never holds a spent one.
   */
  async resumeAccount(refreshToken: string, keep?: (renewed: { userId: string; email?: string; refreshToken: string }) => Promise<unknown>) {
    const client = need();
    const check = throwawayAuthClient();
    if (!check) throw new Error('Supabase is not configured');
    const { data, error } = await check.auth.refreshSession({ refresh_token: refreshToken });
    if (error || !data.session) {
      if (error && isAuthRetryableFetchError(error)) throw new Error('Couldn’t reach CourtSide. Check your connection and try again.');
      // Asked too often: the saved login was not looked at, so it is as good as it was.
      if (error?.status === 429) throw new Error('That’s a lot of tries. Wait a few minutes and try again.');
      throw Object.assign(new Error('That login has expired on this phone. Log in with your email to add it again.'), { expired: true });
    }
    if (keep) await keep({ userId: data.session.user.id, email: data.session.user.email ?? undefined, refreshToken: data.session.refresh_token }).catch(() => undefined);
    // (The very login a log out may still be finishing with.)
    loginComesBack(data.session);
    const set = await client.auth.setSession({ access_token: data.session.access_token, refresh_token: data.session.refresh_token });
    if (set.error || !set.data.session) throw new Error('Couldn’t switch accounts. Check your connection and try again.');
    return set.data.session;
  },
  /**
   * Google, through Supabase. On the web the whole page goes to Google and
   * comes back to the app, where the client picks the session out of the URL
   * on its own. On a phone the page cannot leave, so an in-app browser opens
   * instead and the session is read out of the URL it hands back.
   */
  async signInWithGoogle() {
    const client = need();
    if (Platform.OS === 'web') {
      const base = (process.env.EXPO_BASE_URL ?? '').replace(/\/$/, '');
      const { error } = await client.auth.signInWithOAuth({
        provider: 'google',
        // Always Google's account chooser, so someone with two Google accounts can pick.
        options: { redirectTo: `${window.location.origin}${base}/`, queryParams: { prompt: 'select_account' } },
      });
      if (error) throw new Error(error.message);
      return null;
    }
    const redirectTo = nativeReturnAddress();
    // Android: the PKCE way, through its helper client (see androidOAuthClient).
    const helper = androidOAuthClient();
    if (helper) {
      await clearAndroidOAuth();
      const started = await helper.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo, skipBrowserRedirect: true, queryParams: { prompt: 'select_account' } },
      });
      if (started.error || !started.data.url) throw new Error(started.error?.message ?? 'Google login couldn’t start.');
      const back = await WebBrowser.openAuthSessionAsync(started.data.url, redirectTo);
      if (back.type !== 'success') { await clearAndroidOAuth(); return null; }
      return finishAndroidGoogle(back.url);
    }
    const { data, error } = await client.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo, skipBrowserRedirect: true, queryParams: { prompt: 'select_account' } },
    });
    if (error) throw new Error(error.message);
    const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
    if (result.type !== 'success') return null;
    const url = new URL(result.url);
    const params = new URLSearchParams(url.hash.startsWith('#') ? url.hash.slice(1) : url.search.slice(1));
    const code = url.searchParams.get('code');
    if (code) {
      const exchanged = await client.auth.exchangeCodeForSession(code);
      if (exchanged.error) throw new Error(exchanged.error.message);
      return exchanged.data.session;
    }
    const access_token = params.get('access_token');
    const refresh_token = params.get('refresh_token');
    if (!access_token || !refresh_token) throw new Error(params.get('error_description') ?? 'Google didn’t return a session.');
    const set = await client.auth.setSession({ access_token, refresh_token });
    if (set.error) throw new Error(set.error.message);
    return set.data.session;
  },

  /* ------------------------------------------------------- account centre */

  /** Who is signed in, as the auth system sees them: email, sign-in methods, since when. */
  /**
   * Sign in with Apple, the way Apple wants it on iPhone: the phone's own
   * sheet hands back a signed token, Supabase checks it against the app's
   * bundle id. Apple gives the person's name once, on the first sign-in.
   */
  async signInWithApple(signedIn?: (session: AuthSession) => void) {
    const client = need();
    const rawNonce = Crypto.randomUUID();
    const hashedNonce = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, rawNonce);
    const cred = await AppleAuthentication.signInAsync({
      requestedScopes: [AppleAuthentication.AppleAuthenticationScope.FULL_NAME, AppleAuthentication.AppleAuthenticationScope.EMAIL],
      nonce: hashedNonce,
    });
    if (!cred.identityToken) throw new Error('Apple didn’t finish logging you in.');
    const { data, error } = await client.auth.signInWithIdToken({ provider: 'apple', token: cred.identityToken, nonce: rawNonce });
    if (error) throw new Error(error.message);
    // The login is on this device from here on; the name below takes a few more trips.
    if (data.session) signedIn?.(data.session);
    const name = [cred.fullName?.givenName, cred.fullName?.familyName].filter(Boolean).join(' ').trim();
    if (name && !data.user?.user_metadata?.name) await client.auth.updateUser({ data: { name } }).catch(() => undefined);
    // The profile was made by the sign-up step before Apple's name could reach it, from the
    // first part of the email: with Hide My Email a random string ("X7k2m9qbzt"), which the
    // setup's Name box then showed. Apple's name (this time's, or one saved on an earlier
    // sign-in) goes on the profile while it still holds that stand-in, before the app loads
    // it, so the reviewer and everyone else start with their real name (App Review 4.0, Oct 5).
    const metaName = typeof data.user?.user_metadata?.name === 'string' ? data.user.user_metadata.name.trim() : '';
    const appleName = cutWords([name, metaName].find((n) => n && !hasEmail(n)) ?? '', 60);
    // The name put on the profile just now, if any: the app's sign-in listener began loading the
    // account before it got there, so the app puts it on screen itself (see AppContext).
    let applied: string | null = null;
    if (data.user && appleName) {
      try {
        const { data: row } = await client.from('profiles').select('name, handle').eq('id', data.user.id).maybeSingle();
        const p = row as { name?: string; handle?: string } | null;
        if (p?.handle && p.name && (p.name === standInName(p.handle) || p.name === p.handle || hasEmail(p.name)) && p.name !== appleName) {
          const { error: nameError } = await client.from('profiles').update({ name: appleName }).eq('id', data.user.id).eq('name', p.name);
          if (!nameError) applied = appleName;
        }
      } catch { /* the setup's Name box is still there to fix it */ }
    }
    return data.session ? { session: data.session, name: applied } : null;
  },
  /**
   * For deleting an account made with Apple: Apple's own sheet asks the
   * person to confirm once more and hands back a one-time code, which the
   * server swaps for Apple's token and revokes (Apple's account-deletion
   * guidance). Null when the account has no Apple sign-in, off an iPhone, or
   * when the sheet is closed; deleting goes ahead either way.
   */
  async appleCodeForDelete(): Promise<string | null> {
    if (Platform.OS !== 'ios') return null;
    try {
      const { data } = await need().auth.getUser();
      if (!(data.user?.identities ?? []).some((i) => i.provider === 'apple')) return null;
      if (!(await AppleAuthentication.isAvailableAsync())) return null;
      const cred = await AppleAuthentication.signInAsync({ requestedScopes: [] });
      return cred.authorizationCode ?? null;
    } catch {
      return null;
    }
  },
  /**
   * The signed-in account. `onSaved` hears it first from the login saved on
   * this phone (when there is one to read), before the server is asked; what
   * this resolves with is the server's own answer, so it goes on top. Throws
   * when the server could not say: what `onSaved` was given still stands.
   */
  async account(onSaved?: (saved: AccountInfo) => void): Promise<AccountInfo> {
    if (onSaved) {
      const saved = await need().auth.getSession().then((r) => r.data.session?.user, () => undefined);
      if (saved) onSaved(toAccountInfo(saved));
    }
    const { data, error } = await need().auth.getUser();
    if (error || !data.user) throw new Error(error?.message ?? 'Not logged in');
    return toAccountInfo(data.user);
  },
  /** The username typed on the sign-up form, as this phone's login has it; null for a way in that never asks (Google, Apple). */
  async typedHandle(): Promise<string | null> {
    const typed: unknown = (await need().auth.getSession()).data.session?.user.user_metadata?.handle;
    return typeof typed === 'string' && typed ? typed.toLowerCase() : null;
  },
  /** Sends the "set a new password" email. The link signs them in on the site, where the account page takes the new password. */
  async requestPasswordReset(email: string) {
    const base = (process.env.EXPO_BASE_URL ?? '').replace(/\/$/, '');
    const redirectTo = Platform.OS === 'web' ? `${window.location.origin}${base}/account?reset=1` : 'https://app.courtsidebase.com/account?reset=1';
    const { error } = await need().auth.resetPasswordForEmail(email.trim(), { redirectTo });
    if (error) throw signInTrouble(error);
  },
  /** The sign-up confirmation email again (a new code), its link coming back to the same place the first one did. */
  async resendConfirmation(email: string) {
    const base = (process.env.EXPO_BASE_URL ?? '').replace(/\/$/, '');
    const { error } = await need().auth.resend({
      type: 'signup',
      email: email.trim(),
      options: { emailRedirectTo: Platform.OS === 'web' ? confirmLinkHome(base) : CONFIRMED_PAGE },
    });
    if (error) throw signInTrouble(error);
  },
  /**
   * The 6-digit code from the sign-up email (the first one or one sent again: both are the
   * sign-up's own code), typed into the app so nobody has to leave it. Signs in on success.
   * A wrong code and an expired one come back the same from the server, so they are said the same.
   */
  async confirmSignUpCode(email: string, code: string) {
    const { data, error } = await need().auth.verifyOtp({ email: email.trim(), token: code, type: 'signup' });
    if (error) {
      if (isAuthRetryableFetchError(error) || error.code === 'over_request_rate_limit' || error.code === 'over_email_send_rate_limit') throw signInTrouble(error);
      throw new Error('That code didn’t work. Check it, or tap Resend code for a new one.');
    }
    return data.session;
  },
  /**
   * The signed-in account as this phone's login has it, for the age check:
   * when it was made, and the birthday its sign-up form carried, if any. No
   * trip to the server.
   */
  async signedInUser(): Promise<{ id: string; createdAt: string; birthDate: string | null; said13Plus: boolean } | null> {
    const user = (await need().auth.getSession()).data.session?.user;
    if (!user) return null;
    const dob: unknown = user.user_metadata?.birth_date;
    return {
      id: user.id, createdAt: user.created_at, birthDate: typeof dob === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dob) ? dob : null,
      // The sign-up form's "I'm 13 or older", ticked instead of giving a birthday.
      said13Plus: user.user_metadata?.age_13_plus === true,
    };
  },
  /** Takes the sign-up form's birthday off the account once the age check has it (set_birth_date keeps its own private copy). */
  async forgetSignUpBirthDate() {
    const { error } = await need().auth.updateUser({ data: { birth_date: null } });
    if (error) throw new Error(error.message);
  },
  /** Records that this account agreed to the current terms, on the account itself. */
  async acceptTerms() {
    const { error } = await need().auth.updateUser({ data: { terms_version: TERMS_VERSION, terms_accepted_at: new Date().toISOString() } });
    if (error) throw new Error(error.message);
  },
  async updatePassword(password: string) {
    const { error } = await need().auth.updateUser({ password });
    if (error) throw signInTrouble(error);
  },
  /** Supabase emails both addresses; the change lands when the new one is confirmed. */
  async updateEmail(email: string) {
    const { error } = await need().auth.updateUser({ email: email.trim() });
    if (error) throw signInTrouble(error);
  },
  /**
   * Asks the sign-in server whether this login was ended somewhere else ("Log out everywhere", the account deleted). One
   * that was is taken off this device too, which the app hears as a log out. False when it still stands, there is none,
   * or the server could not be asked.
   */
  async endedElsewhere(me: ID): Promise<boolean> {
    const auth = need().auth;
    if ((await auth.getSession()).data.session?.user.id !== me) return false;
    const { error } = await auth.getUser();
    // (An account that is gone is the one the library leaves signed in.)
    if (error?.code === 'user_not_found') await auth.signOut({ scope: 'local' });
    return error?.code === 'user_not_found' || error?.name === 'AuthSessionMissingError';
  },
  /**
   * Every login of the account ends, this one too. The alert address of each of its phones comes off first, while this
   * login can still do it; a phone puts its own back once someone logs in there.
   */
  async signOutEverywhere(me: ID | null) {
    const { auth } = need();
    const off = me ? await need().from('push_tokens').delete().eq('user_id', me) : null;
    if (off?.error) { fail('alert addresses')(off.error); throw new Error('Couldn’t log out everywhere. Check your connection and try again.'); }
    // The server is asked by itself first: the library's own log out takes the login off this device even when the server
    // did not answer, and then the page said it hadn't worked to somebody already logged out here (sweep Dec 30).
    const { data, error: unread } = await auth.getSession();
    if (unread) throw signInTrouble(unread);
    const { error } = data.session ? await auth.admin.signOut(data.session.access_token, 'global') : { error: null };
    // (Refused, as for a login ended elsewhere already, which the library has a name of its own for: it is over, which is
    // what was asked.)
    if (error && error.name !== 'AuthSessionMissingError' && ![401, 403, 404].includes(error.status ?? 0)) throw signInTrouble(error);
    await auth.signOut({ scope: 'local' });
  },
  /** Adds Google as a second way into an email account. Needs "manual linking" on in Supabase. */
  async linkGoogle() {
    const client = need();
    const base = (process.env.EXPO_BASE_URL ?? '').replace(/\/$/, '');
    const redirectTo = Platform.OS === 'web' ? `${window.location.origin}${base}/account` : nativeReturnAddress();
    const { data, error } = await client.auth.linkIdentity({ provider: 'google', options: { redirectTo, skipBrowserRedirect: Platform.OS !== 'web' } });
    if (error) throw signInTrouble(error);
    if (Platform.OS !== 'web' && data.url) await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
  },
  /**
   * Deletes the account. `appleCode` is a fresh code from Apple's sheet (see
   * appleCodeForDelete): with it the server also revokes the Sign in with
   * Apple link, so CourtSide leaves the person's Apple ID settings too.
   */
  async deleteAccount(appleCode?: string | null) {
    const { data, error } = await need().functions.invoke<{ ok?: boolean; error?: string }>('delete-account', { body: appleCode ? { appleCode } : {} });
    // The helper's own error is for a programmer ("Failed to send a request to the Edge Function").
    if (error?.name === 'FunctionsFetchError') throw new Error('Couldn’t reach CourtSide. Check your connection and try again.');
    // Refused because there is no such account any more: the first tap did delete it, and only its answer got lost.
    const gone = !!error && (await need().auth.getUser().catch(() => null))?.error?.code === 'user_not_found';
    // (Deleted here, so no word that its login has ended: takeLoginOver.)
    if (gone) { takeLoginOver(); await need().auth.signOut({ scope: 'local' }); return; }
    if (error || !data?.ok) throw new Error(data?.error ?? 'Couldn’t delete the account. Try again in a moment.');
    await need().auth.signOut();
  },
};

/* ------------------------------------------------------------ guest mode */

/**
 * What the web app shows a visitor with no account (guest mode, Oct 17,
 * owner: "we still want people to be able to read discussions etc, or even
 * view videos ... it's just when you want to actually do something that
 * requires profile it will make you sign up"). Only ever what the four
 * guest functions hand back (migration 164): posts, comments, threads and
 * replies by public accounts known to be adults, and about each person only
 * their first name, handle and photo. Nothing is read from any table.
 */
export interface GuestPage {
  users: User[]; posts: Post[]; comments: Comment[]; questions: Question[]; answers: Answer[]; coaches: Coach[];
  /** The feed has older posts to page to. */
  more?: boolean;
  /** The Discussions list (in the topic asked for) has older threads to page to. */
  moreThreads?: boolean;
  /**
   * The Question of the week, when its author passes the guest rule
   * (guest_threads' "pinned", migration 169): only on the first page of the
   * whole list. Null: none a guest may see. Undefined: not part of this page.
   */
  pinned?: { question: Question; pinnedAt: string } | null;
  /** The home page's posts could not be had (the threads may have come): not the same as none. */
  postsFailed?: boolean;
}

interface GuestPersonRow { id: string; name: string; handle: string; avatar_url?: string | null; skill_system?: string | null; rating?: number | null; unverified_rating?: number | null; rating_verified?: boolean | null }
type GuestCommentRow = CommentRow & { like_count?: number };
type GuestPostRow = PostRow & { like_count?: number; comments?: GuestCommentRow[] };
type GuestThreadRow = QuestionRow & { answer_ids?: string[]; poll?: { options: string[]; counts: number[] } | null };

/**
 * Likes come as a number, never who: the count is drawn from how many ids
 * there are, so each is a stand-in no account can ever have (never a UUID),
 * and "liked by you" is never true.
 */
export const guestStandIns = (n: unknown) => Array.from({ length: Math.min(Math.max(Number(n) || 0, 0), 9999) }, (_, i) => `guest-like-${i}`);

function guestUser(row: GuestPersonRow, coachIds: Set<string>): User | null {
  if (!row || typeof row.id !== 'string' || !UUID_RE.test(row.id) || typeof row.handle !== 'string') return null;
  return toUser({
    id: row.id, handle: row.handle, name: typeof row.name === 'string' && row.name ? row.name : row.handle, bio: '', location: '',
    avatar_url: typeof row.avatar_url === 'string' && row.avatar_url.startsWith('https://') ? media(row.avatar_url) : null,
    is_coach: coachIds.has(row.id), created_at: '1970-01-01T00:00:00.000Z',
    profile: {
      ...(row.skill_system === 'NTRP' || row.skill_system === 'UTR' || row.skill_system === 'ITF' ? { skillSystem: row.skill_system } : {}),
      ...(typeof row.rating === 'number' ? { rating: row.rating, ...(row.rating_verified === true ? { ratingVerified: true } : {}) } : {}),
      // A high UTR no admin has approved yet (migration 250): shown, marked Not verified.
      ...(typeof row.rating !== 'number' && typeof row.unverified_rating === 'number' ? { rating: row.unverified_rating, ratingCheck: true, ratingUnverified: true } : {}),
      // A scale with no number: the rating is waiting for its check (migration 241), so none is shown (never 3.0).
      ...(typeof row.rating !== 'number' && typeof row.unverified_rating !== 'number' && row.skill_system ? { ratingCheck: true } : {}),
    },
  }, 0, 0);
}
const guestPeople = (raw: unknown, coachIds = new Set<string>()): User[] =>
  (Array.isArray(raw) ? raw : []).flatMap((r) => { const u = guestUser(r as GuestPersonRow, coachIds); return u ? [u] : []; });

const guestPost = (row: GuestPostRow): Post => ({ ...toPost({ ...row, tagged_user_ids: [], post_likes: [], post_saves: [], comments: row.comments ?? [] }), likedBy: guestStandIns(row.like_count) });
const guestComment = (row: GuestCommentRow): Comment => ({ ...toComment({ ...row, comment_likes: [] }), likedBy: guestStandIns(row.like_count) });
const guestThread = (row: GuestThreadRow, answers: AnswerRow[]): Question => {
  const q = toQuestion({ ...row, voted_by: {} }, answers);
  const counted = Array.isArray(row.answer_ids) ? { ...q, answerIds: row.answer_ids.filter((id) => typeof id === 'string') } : q;
  return row.poll && Array.isArray(row.poll.options)
    ? { ...counted, poll: { options: row.poll.options, counts: (row.poll.counts ?? []).slice(0, row.poll.options.length) } }
    : counted;
};
const listOf = <T,>(data: unknown, key: string): T[] => {
  const v = data && typeof data === 'object' ? (data as Record<string, unknown>)[key] : undefined;
  return Array.isArray(v) ? (v as T[]) : [];
};

/**
 * On the website, public/index.html asks for a signed-out visitor's first Feed page (guest_feed, the first 20) while
 * the script is still downloading. Taken once, here; null when it was not asked, has failed, or was taken already.
 */
function takeEarlyGuestFeed(): Promise<unknown> | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { __csGuestFeed?: Promise<unknown> };
  const early = w.__csGuestFeed;
  w.__csGuestFeed = undefined;
  return early ? early.catch(() => null) : null;
}

/** One page of the guest feed, newest first: before `before` when paging on. Null when it could not be asked. */
export async function guestFeed(before?: string | null, limit = 20): Promise<GuestPage | null> {
  const early = !before && limit === 20 ? takeEarlyGuestFeed() : null;
  const asked = early ? await early : null;
  const { data, error } = asked ? { data: asked, error: null } : await need().rpc('guest_feed', { p_before: before ?? null, p_limit: limit });
  if (error || !data || typeof data !== 'object') return null;
  const rows = listOf<GuestPostRow>(data, 'posts');
  return {
    users: guestPeople(listOf(data, 'people')), posts: rows.map(guestPost),
    comments: rows.flatMap((r) => (r.comments ?? []).map(guestComment)),
    questions: [], answers: [], coaches: [], more: rows.length >= limit,
  };
}

/** One post a shared link points to, with the comments a guest may read (guest_post). Null when it is not one they may see; throws when the server could not be asked. */
export async function guestPostPage(id: string): Promise<GuestPage | null> {
  if (!UUID_RE.test(id)) return null;
  const { data, error, status } = await need().rpc('guest_post', { p_id: id });
  if (error && unanswered(error, status)) throw new Error(`post not read: ${error.message}`);
  if (error || !data || typeof data !== 'object' || !(data as { post?: unknown }).post) return null;
  const row = (data as { post: GuestPostRow }).post;
  return { users: guestPeople(listOf(data, 'people')), posts: [guestPost(row)], comments: (row.comments ?? []).map(guestComment), questions: [], answers: [], coaches: [] };
}

/** Discussions threads for a guest, newest first, each with how many replies they may read. */
export async function guestThreads(topic?: string | null, before?: string | null, limit = 30): Promise<GuestPage | null> {
  const { data, error } = await need().rpc('guest_threads', { p_topic: topic ?? null, p_before: before ?? null, p_limit: limit });
  if (error || !data || typeof data !== 'object') return null;
  const rows = listOf<GuestThreadRow>(data, 'threads');
  // Only the first page of the whole list carries the pin; a database before 169 has no "pinned" at all.
  const pin = (data as { pinned?: { pinned_at?: unknown; thread?: GuestThreadRow } | null }).pinned;
  const pinned = pin && typeof pin.pinned_at === 'string' && pin.thread && typeof pin.thread.id === 'string' && UUID_RE.test(pin.thread.id)
    ? { question: guestThread(pin.thread, []), pinnedAt: pin.pinned_at } : null;
  return {
    users: guestPeople(listOf(data, 'people')), posts: [], comments: [], questions: rows.map((r) => guestThread(r, [])), answers: [], coaches: [], moreThreads: rows.length >= limit,
    ...(!topic && !before ? { pinned } : {}),
  };
}

/** One thread and the replies a guest may read. Null when it is not one they may see; throws when the server could not be asked. */
export async function guestThreadPage(id: string): Promise<GuestPage | null> {
  if (!UUID_RE.test(id)) return null;
  const { data, error, status } = await need().rpc('guest_thread', { p_id: id });
  if (error && unanswered(error, status)) throw new Error(`thread not read: ${error.message}`);
  if (error || !data || typeof data !== 'object' || !(data as { thread?: unknown }).thread) return null;
  const answers = listOf<AnswerRow>(data, 'answers');
  const thread = guestThread((data as { thread: GuestThreadRow }).thread, answers);
  return { users: guestPeople(listOf(data, 'people')), posts: [], comments: [], questions: [{ ...thread, answerIds: answers.map((a) => a.id) }], answers: answers.map((a) => toAnswer({ ...a, voted_by: {} })), coaches: [] };
}

/** The coaches listed on the Coaching tab whom a guest may see. */
export async function guestCoaches(): Promise<GuestPage | null> {
  const { data, error } = await need().rpc('guest_coaches');
  if (error || !data || typeof data !== 'object') return null;
  const rows = listOf<CoachRow & { services?: CoachServiceRow[] }>(data, 'coaches');
  return { users: guestPeople(listOf(data, 'people'), new Set(rows.map((r) => r.user_id))), posts: [], comments: [], questions: [], answers: [], coaches: rows.map((r) => toCoach(r, r.services ?? [], '')) };
}
