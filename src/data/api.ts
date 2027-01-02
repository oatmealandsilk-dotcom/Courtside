/**
 * Fake API layer.
 *
 * Every read the app performs goes through here, with a small artificial
 * latency so loading states are real. Replace each function body with a fetch
 * or a Supabase query and the UI does not change.
 */

import { shownName } from '@/lib/shownName';
import { achievements } from './mock/achievements';
import { SIM_NO_ONE_OPEN } from './mock/simTown';
import { coaches, coachingRequests, coachResults, coachReviews } from './mock/coaching';
import { coachingDemo } from './mock/coachingDemo';
import { answers, questions } from './mock/discussions';
import { simClips, simLongThread } from '@/lib/simSeed';
import { coachQuestions, coachReplies } from './mock/coachQuestions';
import { demoClips } from './mock/demoClips';
import { comments, demoLikeNotifications, posts } from './mock/feed';
import { demoGroupPosts } from './mock/groups';
import { stories } from './mock/stories';
import { conversations, messages } from './mock/messages';
import { healthHistory, integrations } from './mock/health';
import { activityNotifications, demoFoundWorkouts, detectedActivities, foundWeek, whoopWeek } from './mock/activities';
import { CURRENT_USER_ID, users } from './mock/users';
import { DEMO_AFFILIATES, demoAffiliateStats, demoInviteSummary, demoInvitees } from './mock/invites';
import { ladderCount } from '@/features/invite/affiliate';
import { demoPicksInviteSummary, demoRewardPicksSeed } from './mock/rewardPicks';
import { DEMO_HITS_OF_YOURS, demoHitChat, demoHitNotifications, demoHits, demoPastHitChat } from './mock/hits';
import { demoGroupInviteNotifications } from './mock/groupInvites';
import { isMapCourtId } from '@/features/places/courtName';
import { milesBetween } from '@/features/players/geo';
import { surfaceRun, type VotedSurface } from '@/features/places/courtSurface';
import { DEMO_PARK } from './mock/courts';
import { demoLastSeen } from './mock/presence';
import { DEMO_FOLLOWERS, DEMO_FOLLOWING, DEMO_MAP_ALERTS } from './mock/courtLife';
import { demoHitsToo } from './mock/hitPlays';
import { demoYear, demoYearOn } from './mock/fullYear';
import { demoSessionTagNotifications, demoSessionTags, demoSessions } from './mock/sessions';
import { DEMO_COURT_REGULARS, DEMO_COURT_WINS, DEMO_FLYBY } from './mock/strava';
import { demoRatingChecks } from './mock/ratingChecks';
import { DEMO_MERCH } from './mock/merch';
import { parseMerch } from '@/features/merch/parse';
import { DEMO_BOARD_CITIES, DEMO_BOARD_EVENTS, DEMO_BOARD_PLACES, DEMO_ACTIVE_COURTS, DEMO_CITY_CLIPS, DEMO_PLAYER_SESSIONS, DEMO_PLAY_LOG, type DemoBoardCity } from './mock/cityBoard';
import { FILL_TO, MIN_PLAYERS, boardEnd, monthAfter, rankRows } from '@/features/cityBoard/board';
import { isAllTime } from '@/features/cityBoard/flag';
import { isOpenToHit } from '@/features/players/openToHit';
import { localDay } from '@/features/practice/stats';
import { STREAK_FLAME_FROM } from '@/features/practice/streakFlame';
import { notKnownAdult } from '@/features/players/age';
import { lastWeekStart, weekRecap } from '@/features/recap/recap';
import { cropOf } from '@/lib/crop';
import { supabase } from '@/lib/supabase';
import type { InviteSummaryRow } from './remote';
import { emptyProfile, guestCoaches, guestFeed, guestPostPage, guestStandIns, guestThreadPage, guestThreads, type GuestPage } from './remote';
import { canTagKind, isActive, isClosed, maxTagsFor, mirrorCopy } from '@/features/activity/sessionTags';
import type {
  Achievement,
  RatingCheckEntry,
  AffiliateStats,
  RewardPick,
  RewardPickInput,
  Answer,
  Coach,
  CoachApplication,
  CoachingRequest,
  CoachQuestion,
  CoachReply,
  CoachResult,
  CoachReview,
  Comment,
  Conversation,
  CityBoard,
  CityBoardCity,
  CityPage,
  CityPageFill,
  CourtKings,
  CourtSurfaceAnswer,
  DailyHealth,
  FeedScore,
  FlybyPerson,
  FriendStreak,
  DetectedActivity,
  Integration,
  Message,
  Notification,
  ReferralCandidate,
  ReferralClaimResult,
  ReferralAnswerResult,
  AdminReferralRow,
  Post,
  PostKind,
  DemotedPost,
  DemoteResult,
  PracticeSession,
  HeadToHead,
  PartnerStreak,
  Invitee,
  MatchSet,
  SessionTag,
  SessionTagRefusal,
  SessionTagRole,
  ShareKind,
  PeekHit,
  SharePerson,
  SharePreview,
  ShareTile,
  Question,
  Story,
  HitRequest,
  LastSeen,
  TrainingBlockKind,
  TrainingPlan,
  User,
  ID,
  FoundVia,
  MerchItem,
  ShopAdmin,
  ShopCode,
  ShopDeal,
  ShopSales,
  ShopSettings,
} from './types';
import { cutWords } from '@/lib/cutWords';

// The stand-in delay that makes loading states real in the demo. With a real
// backend there is real latency already, so it drops to nothing.
const LATENCY_MS = supabase ? 0 : 320;

function delay<T>(value: T, ms = LATENCY_MS): Promise<T> {
  return new Promise((resolve) => setTimeout(() => resolve(value), ms));
}

/** Deep-ish clone so screens never mutate the seed data by accident. */
function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

export interface Bootstrap {
  users: User[];
  posts: Post[];
  stories: Story[];
  comments: Comment[];
  questions: Question[];
  answers: Answer[];
  coaches: Coach[];
  coachingRequests: CoachingRequest[];
  integrations: Integration[];
  healthHistory: DailyHealth[];
  achievements: Achievement[];
  coachQuestions: CoachQuestion[];
  coachReplies: CoachReply[];
  coachApplications: CoachApplication[];
  coachResults: CoachResult[];
  coachReviews: CoachReview[];
  conversations: Conversation[];
  messages: Message[];
  notifications: Notification[];
  /** Demo only: open hits and players' last spots, so Find Players and the map have something on them. */
  hitRequests?: HitRequest[];
  lastSeen?: Record<ID, LastSeen>;
  /** Demo only: the people the demo player follows, for the map's Following chip and court cards. */
  followingIds?: ID[];
  /** Demo only: some of the people who follow the demo player, for their Followers list. */
  followEdges?: { followerId: ID; followingId: ID }[];
  /** Tennis sessions a tracker picked up, waiting to be logged (migration 58). */
  detectedActivities: DetectedActivity[];
  /** Demo only: your own log, so Your sessions and Add session stats have something on them. */
  sessions?: PracticeSession[];
  /** Demo only: people tagged in sessions, yours and you in others' (migration 62). A real account's come from my_session_tags(). */
  sessionTags?: SessionTag[];
}

/**
 * The demo's Monday recap row (migration 130 files it at 8am your time):
 * last week from the demo log, by the same rules as the server, filed this
 * Monday at 8. Nothing when there is nothing to say.
 */
function demoRecapNotification(): Notification[] {
  const week = lastWeekStart();
  const line = weekRecap(CURRENT_USER_ID, demoSessions, posts, stories, week).line;
  if (!line) return [];
  const monday = new Date(`${week}T08:00:00`);
  monday.setDate(monday.getDate() + 7);
  return [{ id: 'n-recap-demo', userId: CURRENT_USER_ID, actorId: CURRENT_USER_ID, kind: 'weekly-recap', targetId: week, targetKind: 'recap', createdAt: monday.toISOString(), read: false, preview: line }];
}

/** The demo practice group's last week (migration 275): three good weeks, as features/practiceGroup/demo has them. */
function demoGroupRecapNotification(): Notification[] {
  return [{ id: 'n-group-recap-demo', userId: CURRENT_USER_ID, actorId: CURRENT_USER_ID, kind: 'group-recap', targetId: 'g-wakefield', targetKind: 'group', createdAt: new Date(Date.now() - 3 * 3_600_000).toISOString(), read: false, preview: '3 weeks in a row' }];
}

/** The demo's ratings an admin has answered this visit (approved or declined): off the list from then on. */
const ratingChecksDone = new Set<ID>();
/** Admin (demo): the ratings waiting for a check, as rating_checks_for_review gives them (migration 241). */
export async function fetchRatingChecks(): Promise<RatingCheckEntry[]> {
  return delay(clone(demoRatingChecks.filter((c) => !ratingChecksDone.has(c.userId))));
}
/** Admin (demo): an answer to one. False when it was no longer waiting, as approve_rating and decline_rating say. */
export async function answerRatingCheck(userId: ID): Promise<boolean> {
  const waiting = demoRatingChecks.some((c) => c.userId === userId && c.status === 'pending') && !ratingChecksDone.has(userId);
  ratingChecksDone.add(userId);
  return delay(waiting);
}

/**
 * Demo build in a browser: `?new=1` (kept for the tab) plays a player who
 * has just joined: following nobody, no tracker connected, nothing waiting
 * to be logged. So Activities' first page, its "Near you" sessions and the
 * Connect Apple Health row can be seen, and connecting brings in the week.
 */
/**
 * Demo build in a browser: `?invite=1` (kept for the tab) plays an account that has just joined and can still say who
 * invited it, so "Who invited you?" (InvitedBy) shows. The demo's @handles are the codes ("samhits").
 */
export function demoInviteOpen(): boolean {
  try {
    if (typeof window === 'undefined' || !window.location || !window.sessionStorage) return false;
    if (new URLSearchParams(window.location.search).get('invite') === '1') window.sessionStorage.setItem('courtside-demo-invite', '1');
    return window.sessionStorage.getItem('courtside-demo-invite') === '1';
  } catch {
    return false;
  }
}
/** Who the demo account said invited it (only while ?invite=1 plays). */
let demoInviter: { id: string; handle: string } | null = null;
/** The demo's "who invited you": open while ?invite=1 plays and nobody is picked yet. */
export async function demoMyInviter(): Promise<{ id?: string; handle?: string; canSet: boolean } | null> {
  if (!demoInviteOpen()) return null;
  // ?invite-wait=2500: the answer that late, as on a slow phone (the auto-tester's check that no court shows before the question).
  const wait = Number(new URLSearchParams(window.location.search).get('invite-wait')) || 0;
  if (wait) await new Promise((r) => setTimeout(r, wait));
  return demoInviter ? { ...demoInviter, canSet: false } : { canSet: true };
}
const demoHandleOf = (code: string) => code.trim().toLowerCase().replace(/^.*ref=/, '').replace(/[@\s]/g, '');
const DEMO_CODE = 'k7q2m';
/** The demo's preview: a demo player by @handle. */
export async function demoPreviewInvite(code: string): Promise<{ ok: true; id: string; handle: string; name?: string; avatarUrl?: string } | { error: 'not-found' | 'self' | 'closed' }> {
  await new Promise((r) => setTimeout(r, 260));
  if (demoInviter) return { error: 'closed' };
  const want = demoHandleOf(code);
  const u = users.find((x) => (want === DEMO_CODE ? x.id === 'u-mira' : x.handle.toLowerCase() === want));
  if (!u) return { error: 'not-found' };
  if (u.handle === 'you') return { error: 'self' };
  return { ok: true, id: u.id, handle: u.handle, name: u.name, avatarUrl: u.avatarUrl || undefined };
}
/** The demo's answer: the demo player whose whole @handle was typed (migration 284). */
export async function demoSearchInvites(q: string): Promise<{ id: string; handle: string; name?: string; avatarUrl?: string; code?: string; group?: string }[]> {
  await new Promise((r) => setTimeout(r, 220));
  if (demoInviter) return [];
  const want = demoHandleOf(q);
  if (!/^[a-z0-9_]{2,24}$/.test(want)) return [];
  // The demo's one group code (migration 311): Mira's.
  if (want === DEMO_CODE) return users.filter((u) => u.id === 'u-mira').map((u) => ({ id: u.id, handle: u.handle, name: u.name, avatarUrl: u.avatarUrl || undefined, code: DEMO_CODE, group: 'Silver Lake sunrise' }));
  return users
    .filter((u) => u.handle !== 'you' && u.handle.toLowerCase() === want)
    .map((u) => ({ id: u.id, handle: u.handle, name: u.name, avatarUrl: u.avatarUrl || undefined }));
}
/* ---- Referral claims (migration 263), the demo's: kept in memory for the tab. ---- */
const demoClaims = new Map<string, NonNullable<ReferralCandidate['status']>>();
/** A claim on you, so the demo's Notifications shows its Yes / No: Theo says he brought you. */
let demoClaimOnMe: 'pending' | 'accepted' | 'declined' = 'pending';
export const DEMO_CLAIM_ID = 'demo-referral-claim';
export function demoReferralNotifications(): Notification[] {
  const theo = users.find((u) => u.id !== CURRENT_USER_ID && u.handle !== 'you');
  return theo ? [{ id: 'n-referral-claim', userId: CURRENT_USER_ID, actorId: theo.id, kind: 'referral-claim', targetId: DEMO_CLAIM_ID, targetKind: 'referral', createdAt: new Date(Date.now() - 40 * 60000).toISOString(), read: false }] : [];
}
/** The demo's "Who did you bring?": demo players as if they joined over the last 3 days. */
export async function demoReferralCandidates(): Promise<ReferralCandidate[]> {
  await new Promise((r) => setTimeout(r, 240));
  const hours = [1, 3, 7, 13, 22, 30, 41, 55, 66];
  return users.filter((u) => u.id !== CURRENT_USER_ID && u.handle !== 'you').slice(0, hours.length)
    .map((u, i) => ({ id: u.id, handle: u.handle, name: u.name, avatarUrl: u.avatarUrl || undefined, joinedAt: new Date(Date.now() - hours[i] * 3600000).toISOString(), status: demoClaims.get(u.id) ?? (i === 4 ? 'declined' : i === 6 ? 'accepted' : undefined) }));
}
export async function demoClaimReferral(id: string): Promise<ReferralClaimResult> {
  await new Promise((r) => setTimeout(r, 380));
  if (demoClaims.has(id)) return 'already';
  demoClaims.set(id, 'pending');
  return 'ok';
}
export async function demoAnswerReferralClaim(claimId: string, yes: boolean): Promise<ReferralAnswerResult> {
  await new Promise((r) => setTimeout(r, 380));
  if (claimId !== DEMO_CLAIM_ID) return 'gone';
  if (demoClaimOnMe !== 'pending') return demoClaimOnMe;
  demoClaimOnMe = yes ? 'accepted' : 'declined';
  return demoClaimOnMe;
}
export async function demoReferralClaimsForMe(): Promise<{ id: string; status: string }[]> {
  return [{ id: DEMO_CLAIM_ID, status: demoClaimOnMe }];
}
export async function demoAdminReferralClaims(): Promise<AdminReferralRow[]> {
  await new Promise((r) => setTimeout(r, 300));
  const others = users.filter((u) => u.id !== CURRENT_USER_ID && u.handle !== 'you');
  const [a, b, c] = others;
  const handles = (from: number, n: number) => others.slice(from, from + n).map((u) => u.handle);
  const hrs = (n: number) => new Date(Date.now() - n * 3600000).toISOString();
  return [
    { id: a.id, handle: a.handle, name: a.name, avatarUrl: a.avatarUrl || undefined, claims: 14, accepted: 6, declined: 5, pending: 3, flaggedAt: hrs(2), saidNo: handles(3, 5) },
    { id: b.id, handle: b.handle, name: b.name, avatarUrl: b.avatarUrl || undefined, claims: 9, accepted: 7, declined: 1, pending: 1, saidNo: handles(8, 1) },
    { id: c.id, handle: c.handle, name: c.name, avatarUrl: c.avatarUrl || undefined, claims: 3, accepted: 3, declined: 0, pending: 0, saidNo: [] },
  ];
}

/** The demo's claim: kept in memory for the tab. */
export async function demoClaimInvite(code: string): Promise<{ ok: true; id: string; handle: string; followed: boolean } | { error: 'not-found' | 'self' | 'already' }> {
  const r = await demoPreviewInvite(code);
  if (!('ok' in r)) return { error: r.error === 'closed' ? 'already' : r.error };
  demoInviter = { id: r.id, handle: r.handle };
  return { ok: true, id: r.id, handle: r.handle, followed: false };
}

export function demoNewPlayer(): boolean {
  try {
    if (typeof window === 'undefined' || !window.location || !window.sessionStorage) return false;
    if (new URLSearchParams(window.location.search).get('new') === '1') window.sessionStorage.setItem('courtside-demo-new', '1');
    return window.sessionStorage.getItem('courtside-demo-new') === '1';
  } catch {
    return false;
  }
}

/**
 * Demo build in a browser: `?watch=1` (or `?watch=fitbit`, kept for the tab) plays a player who connected Apple
 * Health (or Fitbit) but has never had a tennis session come in from it: WHOOP not connected, no tennis waiting or
 * logged from a tracker. So the watch tip can be seen (features/activity/watchTip): at the top of Activities and on
 * the Health page.
 */
export function demoWatchOnly(): 'apple-health' | 'fitbit' | null {
  try {
    if (typeof window === 'undefined' || !window.location || !window.sessionStorage) return null;
    const asked = new URLSearchParams(window.location.search).get('watch');
    if (asked) window.sessionStorage.setItem('courtside-demo-watch', asked === 'fitbit' ? 'fitbit' : 'apple-health');
    const kept = window.sessionStorage.getItem('courtside-demo-watch');
    return kept === 'fitbit' || kept === 'apple-health' ? kept : null;
  } catch {
    return null;
  }
}

export async function fetchBootstrap(): Promise<Bootstrap> {
  // The demo's catch-up, only with ?found=1 (mock/activities): five workouts found in one go.
  const found = supabase ? null : demoFoundWorkouts();
  const watchOnly = supabase ? null : demoWatchOnly();
  const fresh = !supabase && demoNewPlayer();
  // No tracker's sessions in: a new player, or one with only a watch that has sent none (?watch=1).
  const noTracker = fresh || !!watchOnly;
  const sources = noTracker
    ? integrations.map((i) => (i.provider === watchOnly ? { ...i, connected: true, readsWorkouts: true, readsAllWorkouts: false, lastSyncedAt: new Date(Date.now() - 20 * 60_000).toISOString() }
      : i.provider === 'apple-health' || i.provider === 'whoop' ? { ...i, connected: false, readsWorkouts: false, readsAllWorkouts: false, lastSyncedAt: undefined } : i))
    : integrations;
  // A watch with nothing in from it yet: its sessions are logged by hand only.
  const ownSessions = watchOnly ? demoSessions.map(({ activityId: _a, autoLogged: _l, ...x }) => x) : demoSessions;
  // ?fullyear=…: the demo's player with a whole year behind them, for Your year in tennis.
  const yours = demoYear({ sessions: ownSessions, sessionTags: demoSessionTags, posts: [...simClips(), ...demoClips(), ...posts.filter((p) => p.kind !== 'clip' || !!p.court), ...(supabase ? [] : demoGroupPosts)] });
  return delay(
    // coachingDemo (?coaching=…): the states the Coaching tab can be in, for the auto-tester and its pictures. Nothing with a server.
    clone(coachingDemo({
      // ?admin=1: the demo's own player is an admin (demoAdmin), to try the admin pages without a database.
      users: demoAdmin() ? users.map((u) => (u.id === CURRENT_USER_ID ? { ...u, isAdmin: true } : u)) : users,
      // The demo reels are gone: real clips and hits come from people now.
      // The demo written posts and threads stay, so the app is never empty,
      // and so does the one clip tagged at a demo court, for its page and reel.
      // (The simulator's proof only, simSeed: a few clips with real video from the Mac; nothing anywhere else.)
      // (And the auto-tester's own, ?clips=1: demoClips.)
      posts: yours.posts,
      // Nobody's live Instants either; only your own old ones, past their day
      // or put away, so the Archive has something to show.
      stories: demoYearOn() ? [] : stories.filter((s) => s.authorId === CURRENT_USER_ID && (s.archived || Date.parse(s.expiresAt) <= Date.now())),
      comments,
      // The simulator's proof only (simSeed): one long thread with photos; nothing anywhere else.
      questions: [...simLongThread().questions, ...questions],
      answers: [...answers, ...simLongThread().answers],
      coaches,
      coachQuestions,
      coachReplies,
      coachApplications: [],
      coachResults,
      coachReviews,
      // The demo's hit chat (Sam's hit, called off) only without a database, and not for a player who has just joined.
      conversations: supabase || fresh ? conversations : [demoHitChat.conversation, demoPastHitChat.conversation, ...conversations],
      messages: supabase || fresh ? messages : [...messages, ...demoHitChat.messages, ...demoPastHitChat.messages],
      // The demo's tracker session and its "Tennis detected" row, two of the
      // map's alerts, a tag of you and a like. Only without a database: a real
      // account's come from the server.
      notifications: supabase ? [] : [...demoRecapNotification(), ...(fresh ? [] : demoGroupRecapNotification()), ...(noTracker ? [] : activityNotifications), ...(found?.notifications ?? []), ...DEMO_MAP_ALERTS, ...demoSessionTagNotifications, ...(fresh ? [] : demoLikeNotifications), ...(fresh ? [] : demoHitNotifications), ...(fresh ? [] : demoGroupInviteNotifications()), ...(fresh ? [] : demoReferralNotifications())],
      detectedActivities: supabase ? [] : [...(noTracker ? [] : detectedActivities), ...(found?.activities ?? [])],
      coachingRequests,
      integrations: sources,
      healthHistory,
      achievements,
      // Only without a database: with one, these come from the server, and an
      // account's real hits must never be covered by the demo's.
      ...(supabase ? {} : { hitRequests: fresh || demoYearOn() ? demoHits.filter((h) => !DEMO_HITS_OF_YOURS.includes(h.id)) : demoHitsToo(demoHits), lastSeen: fresh ? {} : demoLastSeen, followingIds: fresh ? [] : DEMO_FOLLOWING, followEdges: fresh ? [] : DEMO_FOLLOWERS.map((id) => ({ followerId: id, followingId: CURRENT_USER_ID })), sessions: yours.sessions, sessionTags: yours.sessionTags }),
    })),
  );
}

/**
 * The demo's stand-in for WHOOP's look back over the past week (the whoop
 * function's sync with {days: 7}): its workouts of the last seven days,
 * tennis only, or every workout once `all` is on (migration 135).
 */
export async function fetchWhoopWeek(all: boolean): Promise<DetectedActivity[]> {
  return delay(clone(whoopWeek().filter((a) => all || a.sport === 'tennis')));
}

/** Apple Health connected in the demo: the past week its first look finds (tennis only, unless every workout is on). */
export async function fetchAppleWeek(all: boolean): Promise<DetectedActivity[]> {
  return delay(clone(foundWeek().activities.filter((a) => all || a.sport === 'tennis')));
}

/* ---------------------------------------------------------------- Invites */

/** Who joined through `me`'s link or code (my_invitees, migration 85): the demo player's people (an affiliate), nobody for anyone else. */
export async function fetchMyInvitees(me: ID): Promise<Invitee[]> {
  return delay(DEMO_AFFILIATES.has(me) ? demoInvitees() : []);
}

/** How many joined through `me`'s link, for Settings → Invites. */
export async function countReferrals(me: ID): Promise<number> {
  return delay(DEMO_AFFILIATES.has(me) ? demoInvitees().length : 0);
}

/** `me`'s own numbers as an affiliate (my_affiliate_stats, migration 147), or null for anyone who is not one. */
export async function fetchMyAffiliate(me: ID): Promise<AffiliateStats | null> {
  return delay(DEMO_AFFILIATES.has(me) && !demoNotAffiliate() ? demoReach(demoAffiliateStats()) : null);
}

/**
 * Demo build in a browser: `?reached=1` (kept for the tab) makes the demo
 * player's count 27, past the first reward step, so the Invites page offers
 * Choose (migration 244's pick); `?reached=2` makes it 52, past the hoodie
 * step too, and `?reached=3` 77, every step. The numbers move together (paid
 * stays, the rest is owed).
 * `?reached=0` turns it back.
 */
function demoReached(): number {
  // The simulator's demo build has no address: EXPO_PUBLIC_SIM_REACHED=1|2|3 bundled in does the same (never set in a real build).
  const sim = Number(process.env.EXPO_PUBLIC_SIM_REACHED ?? '');
  if (sim >= 1 && sim <= 3) return sim;
  try {
    if (typeof window === 'undefined' || !window.location || !window.sessionStorage) return 0;
    const asked = new URLSearchParams(window.location.search).get('reached');
    if (asked === '1' || asked === '2' || asked === '3') window.sessionStorage.setItem('courtside-demo-reached', asked);
    if (asked === '0') window.sessionStorage.removeItem('courtside-demo-reached');
    return Number(window.sessionStorage.getItem('courtside-demo-reached')) || 0;
  } catch {
    return 0;
  }
}
// Noted as the app loads, while the address still has it.
if (!supabase) demoReached();

function demoReach(stats: AffiliateStats): AffiliateStats {
  const level = demoReached();
  if (!level) return stats;
  const qualified = Math.max(stats.qualified, [0, 27, 52, 77][level] ?? 27);
  const owed = qualified - stats.paid;
  return { ...stats, qualified, owed, owedCents: owed * stats.rateCents, earnedCents: qualified * stats.rateCents };
}

/* ---------------------------------------------- Reward picks (migration 244) */

/**
 * Every demo affiliate's picks: the demo player's own, as they make them, and
 * a made-up affiliate's. Kept for the tab in a browser (so Admin → Invites,
 * opened with ?admin=1, shows what was just picked), else while the app is open.
 */
const PICKS_KEY = 'courtside-demo-reward-picks';
let demoPicks: RewardPick[] | null = null;
const picksNow = (): RewardPick[] => {
  if (demoPicks) return demoPicks;
  try {
    const kept = typeof window !== 'undefined' ? window.sessionStorage?.getItem(PICKS_KEY) : null;
    if (kept) demoPicks = JSON.parse(kept) as RewardPick[];
  } catch { /* none kept */ }
  return (demoPicks ??= demoRewardPicksSeed());
};
const keepPicks = (list: RewardPick[]) => {
  demoPicks = list;
  try { if (typeof window !== 'undefined') window.sessionStorage?.setItem(PICKS_KEY, JSON.stringify(list)); } catch { /* kept in memory only */ }
};

/** My picks, oldest step first. */
export async function fetchMyRewardPicks(me: ID): Promise<RewardPick[]> {
  return delay(picksNow().filter((p) => p.affiliateId === me).sort((a, b) => a.tier - b.tier).map((p) => ({ ...p })));
}

/** Saves my pick, as the server's rules do: only an affiliate, only a step reached, never one sent. */
export async function saveRewardPick(me: ID, pick: RewardPickInput): Promise<RewardPick> {
  const stats = DEMO_AFFILIATES.has(me) && !demoNotAffiliate() ? demoReach(demoAffiliateStats()) : null;
  // Reached on the ladder's count, as migration 244 does: real players plus half a player per counted download.
  if (!stats || ladderCount(stats) < pick.tier) throw new Error('That step isn’t unlocked yet, or it has been sent.');
  const list = picksNow();
  const was = list.find((p) => p.affiliateId === me && p.tier === pick.tier);
  if (was?.sentAt) throw new Error('This one has been sent, so it can’t be changed now.');
  const saved: RewardPick = { affiliateId: me, tier: pick.tier, item: pick.item, colour: pick.colour, size: pick.size, pickedAt: new Date().toISOString() };
  keepPicks([...list.filter((p) => p !== was), saved]);
  return delay({ ...saved });
}

/** Admin: everyone's picks, the ones not sent yet first. */
export async function fetchAllRewardPicks(): Promise<RewardPick[]> {
  return delay([...picksNow()].sort((a, b) => Number(!!a.sentAt) - Number(!!b.sentAt) || a.tier - b.tier).map((p) => ({ ...p })));
}

/** Admin: one pick sent. */
export async function markRewardPickSent({ affiliateId, tier, item, colour, size }: RewardPick): Promise<RewardPick> {
  const list = picksNow();
  const was = list.find((p) => p.affiliateId === affiliateId && p.tier === tier && p.item === item && p.colour === colour && p.size === size && !p.sentAt);
  if (!was) throw new Error('That pick was already marked sent, or was changed. The list is refreshed.');
  const sent = { ...was, sentAt: new Date().toISOString() };
  keepPicks(list.map((p) => (p === was ? sent : p)));
  return delay({ ...sent });
}

/**
 * Admin → Invites in the demo: the demo player (with ?reached= applied) and a
 * made-up affiliate with picks, then the made-up rows with link downloads.
 */
export async function fetchDemoInviteSummary(): Promise<InviteSummaryRow[]> {
  const first = demoPicksInviteSummary(demoNotAffiliate() ? null : demoReach(demoAffiliateStats()));
  const mine = demoInviteSummary().find((r) => r.id === CURRENT_USER_ID);
  const rest = demoInviteSummary().filter((r) => !first.some((f) => f.id === r.id));
  return delay([...first.map((r) => (r.id === mine?.id ? { ...r, setUp: mine.setUp } : r)), ...rest]);
}

/**
 * Demo build in a browser: `?affiliate=0` (kept for the tab) plays the demo
 * player as someone who is not an affiliate, with the same people, so the
 * plain Invite friends page everyone else gets can be seen beside the
 * dashboard. `?affiliate=1` turns it back.
 */
function demoNotAffiliate(): boolean {
  try {
    if (typeof window === 'undefined' || !window.location || !window.sessionStorage) return false;
    const asked = new URLSearchParams(window.location.search).get('affiliate');
    if (asked === '0') window.sessionStorage.setItem('courtside-demo-not-affiliate', '1');
    if (asked === '1') window.sessionStorage.removeItem('courtside-demo-not-affiliate');
    return window.sessionStorage.getItem('courtside-demo-not-affiliate') === '1';
  } catch {
    return false;
  }
}
// Noted as the app loads, while the address still has it.
if (!supabase) demoNotAffiliate();

/* ------------------------------------------- New on CourtSide (migration 63) */

/**
 * The demo's stand-in for new_on_courtside(): who joined in the last two
 * weeks that `me` may be shown, newest first, by the same rule. Only ever
 * known adults and 16 and 17 year olds; the demo keeps no birthdays, so
 * that is known adults only (every teen counts as under 16, and no age on
 * file is never listed). A known adult sees them all; anyone else only
 * those they follow. Never yourself, never anyone blocked.
 */
export function newOnCourtside({ me, users: everyone, followingIds, blockedIds, days = 14 }: { me: ID; users: User[]; followingIds: ID[]; blockedIds: ID[]; days?: number }): { userId: ID; joinedAt: string }[] {
  const viewer = everyone.find((u) => u.id === me);
  const adult = !!viewer && viewer.ageGroup !== 'teen';
  const since = Date.now() - Math.min(60, Math.max(1, days)) * 86_400_000;
  return everyone
    .filter((u) => u.id !== me && !blockedIds.includes(u.id) && Date.parse(u.joinedAt) >= since)
    // Known adults only: a teen with no birthday to say otherwise counts as under 16, and no age on file is never listed.
    .filter((u) => u.ageGroup === 'adult')
    .filter((u) => followingIds.includes(u.id) || adult)
    .sort((a, b) => b.joinedAt.localeCompare(a.joinedAt))
    .slice(0, 100)
    .map((u) => ({ userId: u.id, joinedAt: u.joinedAt }));
}

/* ------------------------------------------- Near me (migration 190) */

/** "Raleigh, NC" → "raleigh": two profiles in the same town share this. */
const townKey = (location: string | undefined) => (location ?? '').split(',')[0].trim().toLowerCase();

/**
 * The demo's stand-in for players_in_town(): the players whose own profile
 * town is yours, by the same rule. In your town: within 30 miles when both
 * towns were picked from the search (by their centres, never a live spot),
 * else the same town by name. Who: friends who follow each other with you,
 * any age; anyone else only a known adult, and only to a known adult (the
 * demo's fixtures by their own age), so a teen is never listed to a
 * stranger. Never you, anyone blocked, or a suspended account. Most
 * recently active first (their newest post, else when they joined), at most 60.
 */
export function playersInTown({ me, users: everyone, posts: all, followingIds, followEdges, blockedIds }: { me: ID; users: User[]; posts: Post[]; followingIds: ID[]; followEdges: { followerId: ID; followingId: ID }[]; blockedIds: ID[] }): ID[] {
  const viewer = everyone.find((u) => u.id === me);
  const mine = townKey(viewer?.location);
  if (!viewer || (!mine && !viewer.cityAt)) return [];
  const adult = viewer.ageGroup !== 'teen';
  const following = new Set(followingIds);
  const followsMe = new Set(followEdges.filter((e) => e.followingId === me).map((e) => e.followerId));
  const lastPost = new Map<ID, string>();
  for (const p of all) if ((lastPost.get(p.authorId) ?? '') < p.createdAt) lastPost.set(p.authorId, p.createdAt);
  const active = (u: User) => lastPost.get(u.id) ?? u.joinedAt;
  const inTown = (u: User) => (viewer.cityAt && u.cityAt ? milesBetween(viewer.cityAt, u.cityAt) <= 30 : !!mine && townKey(u.location) === mine);
  return everyone
    .filter((u) => u.id !== me && !blockedIds.includes(u.id) && !u.suspended && inTown(u))
    .filter((u) => (following.has(u.id) && followsMe.has(u.id)) || (adult && u.ageGroup === 'adult'))
    .sort((a, b) => active(b).localeCompare(active(a)) || b.joinedAt.localeCompare(a.joinedAt))
    .slice(0, 60)
    .map((u) => u.id);
}

/**
 * The demo's stand-in for teens_to_suggest() (migration 202): a new teen's
 * "People you may know" suggests other teens. Asked by a teen only (the
 * server also wants their first week; the demo's teens all joined long ago, so
 * here that is left out); lists teens only (fixtures by their own age), public accounts
 * only, never you, anyone you follow, anyone blocked or muted either way, or a
 * suspended account. Your town first (the town on both profiles), then the
 * rest, newest to the app first; at most 6. Only ids: never a town or an age.
 */
export function teensToSuggest({ me, users: everyone, followingIds, blockedIds, blockedMeIds, mutedIds }: { me: ID; users: User[]; followingIds: ID[]; blockedIds: ID[]; blockedMeIds: ID[]; mutedIds: ID[] }): ID[] {
  const viewer = everyone.find((u) => u.id === me);
  if (!viewer || viewer.ageGroup !== 'teen' || viewer.suspended) return [];
  const mine = townKey(viewer.location);
  const inTown = (u: User) => (viewer.cityAt && u.cityAt ? milesBetween(viewer.cityAt, u.cityAt) <= 30 : !!mine && townKey(u.location) === mine);
  const left = new Set([...followingIds, ...blockedIds, ...blockedMeIds, ...mutedIds]);
  return everyone
    .filter((u) => u.id !== me && u.ageGroup === 'teen' && !u.isPrivate && !u.suspended && !left.has(u.id))
    .sort((a, b) => Number(inTown(b)) - Number(inTown(a)) || b.joinedAt.localeCompare(a.joinedAt) || a.id.localeCompare(b.id))
    .slice(0, 6)
    .map((u) => u.id);
}

/* ------------------------------------------- Session tags (migration 62) */

/*
 * The demo's stand-ins for the session-tag functions in remote.ts: the same
 * answers, the same refusals (thrown as the server's own word), worked out
 * from what the demo holds, since there is no database to ask. The store
 * shows each change straight away either way; these say whether it stands.
 */

/** Whether tagging players is open: always in the demo. */
export async function sessionTagsReady(): Promise<boolean> {
  return true;
}

/** Tags someone on a session of yours: tag_session's checks, in order. Resolves with the new tag's id (or the one already there). */
export async function tagSession({ me, session, who, role, tags, refusal, newId }: {
  me: ID; session: PracticeSession | undefined; who: ID; role?: SessionTagRole; tags: SessionTag[]; refusal: SessionTagRefusal | null; newId: ID;
}): Promise<ID> {
  await delay(null, 160);
  if (!session || session.userId !== me) throw new Error('not_your_session');
  if (session.fromSessionId) throw new Error('copy');
  if (!canTagKind(session.kind)) throw new Error('not_a_match_or_practice');
  if (role && role !== 'opponent' && role !== 'partner') throw new Error('bad_role');
  if (refusal) throw new Error(refusal);
  const on = tags.filter((t) => t.sessionId === session.id);
  const there = on.find((t) => t.taggedId === who);
  if (there) {
    if (!isActive(there)) throw new Error('declined');
    return there.id;
  }
  if (on.filter(isActive).length >= maxTagsFor(session.kind)) throw new Error('too_many');
  if (tags.filter((t) => t.taggerId === me && Date.now() - Date.parse(t.createdAt) < 86_400_000).length >= 30) throw new Error('rate_limited');
  return newId;
}

/** Takes a tag off: untag_session's rules. Anyone but the two on it is refused. */
export async function untagSession({ me, tag }: { me: ID; tag: SessionTag | undefined }): Promise<void> {
  await delay(null, 160);
  if (tag && tag.taggerId !== me && tag.taggedId !== me) throw new Error('not_yours');
}

/**
 * Accept or decline a tag of you: respond_session_tag's answer. Accepting
 * with addToMine gives your own copy of the session (an existing one is used
 * again): its day, length and kind, your side of the result, and who it was
 * with as private words. A tag taken back off can no longer be accepted; a
 * late yes to a no needs one of the three places to be free.
 */
export async function respondSessionTag({ me, tag, accept, addToMine, sessions, tags, taggerName, newId }: {
  me: ID; tag: SessionTag | undefined; accept: boolean; addToMine: boolean; sessions: PracticeSession[]; tags: SessionTag[]; taggerName: string; newId: ID;
}): Promise<PracticeSession | null> {
  await delay(null, 200);
  if (!tag || tag.taggedId !== me) throw new Error('not_yours');
  if (!accept) return null;
  if (isClosed(tag)) throw new Error('removed');
  if (!canTagKind(tag.kind)) throw new Error('not_a_match_or_practice');
  if (tag.status === 'declined' && tags.filter((t) => t.sessionId === tag.sessionId && t.id !== tag.id && isActive(t)).length >= maxTagsFor(tag.kind)) throw new Error('too_many');
  const have = sessions.some((s) => s.userId === me && (s.id === tag.mirroredSessionId || s.fromSessionId === tag.sessionId));
  if (!have && !addToMine) return null;
  return clone(mirrorCopy({ me, tag, sessions, taggerName, newId }));
}


/**
 * The demo's head_to_head (migration 91): your record against one player,
 * from your own log and the tags the demo holds, by the server's rule. Only
 * scored matches with them across the net who accepted (or, on theirs, you
 * did), never a copy, and the same match logged by both counted once.
 */
export async function headToHead({ me, other, sessions, tags }: { me: ID; other: ID; sessions: PracticeSession[]; tags: SessionTag[] }): Promise<HeadToHead | null> {
  await delay(null, 120);
  if (other === me) return null;
  const played: { sessionId: ID; day: string; createdAt: string; won: boolean; sets: MatchSet[]; byMe: boolean }[] = [];
  for (const t of tags) {
    if (t.role !== 'opponent' || t.status !== 'accepted' || t.dropped || t.kind !== 'match' || !t.sets?.length || t.won === undefined) continue;
    // Mine with them confirmed, or theirs with me confirmed; the tag already says it from my side.
    const mine = t.taggerId === me && t.taggedId === other;
    const theirs = t.taggerId === other && t.taggedId === me;
    if (!mine && !theirs) continue;
    const own = mine ? sessions.find((x) => x.id === t.sessionId && x.userId === me && !x.fromSessionId) : undefined;
    if (mine && !own) continue;
    played.push({ sessionId: t.sessionId, day: t.day, createdAt: own?.createdAt ?? t.createdAt, won: t.won, sets: t.sets, byMe: mine });
  }
  // One day and score: as many matches as the side that logged more of them (mine kept first), like the server.
  const key = (g: { day: string; sets: MatchSet[] }) => `${g.day}|${JSON.stringify(g.sets)}`;
  const mineOf = (k: string) => played.filter((x) => x.byMe && key(x) === k).length;
  const once = [
    ...played.filter((g) => g.byMe),
    ...played.filter((g) => !g.byMe).sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .filter((g, i, theirs) => theirs.slice(0, i).filter((x) => key(x) === key(g)).length >= mineOf(key(g))),
  ];
  const last = [...once].sort((a, b) => b.day.localeCompare(a.day) || b.createdAt.localeCompare(a.createdAt))[0];
  return {
    userId: other,
    wins: once.filter((g) => g.won).length,
    losses: once.filter((g) => !g.won).length,
    ...(last ? { last: { sessionId: last.sessionId, day: last.day, won: last.won, sets: clone(last.sets) } } : {}),
  };
}

/** The Monday of a calendar day ("2026-10-21" is in the week of "2026-10-19"). */
export function mondayOf(day: string): string {
  const d = new Date(`${day.slice(0, 10)}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}

/** The calendar day a number of days before one ("2026-10-19", 7 → "2026-10-12"). */
function daysBefore(day: string, n: number): string {
  const d = new Date(`${day.slice(0, 10)}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - n);
  return d.toISOString().slice(0, 10);
}

/**
 * The demo's my_partner_streaks (migration 180), by the server's rule, from
 * the tags the demo holds: a week counts for you and one player when one of
 * you logged a session with the other tagged and accepted (never a copy,
 * never a tag the tagger dropped). The latest run of weeks in a row, shown
 * from 2 while it is alive (this week played, or last week with this week
 * open); `visible` is the teen rule, `seen` the milestones already shown.
 */
export async function partnerStreaks({ me, tags, today, visible, seen }: {
  me: ID; tags: SessionTag[]; today: string; visible: (other: ID) => boolean; seen: Record<ID, number>;
}): Promise<PartnerStreak[]> {
  await delay(null, 120);
  const weeks = new Map<ID, Set<string>>();
  for (const t of tags) {
    if (t.status !== 'accepted' || t.dropped) continue;
    const other = t.taggerId === me ? t.taggedId : t.taggedId === me ? t.taggerId : null;
    if (!other || other === me) continue;
    if (!weeks.has(other)) weeks.set(other, new Set());
    weeks.get(other)!.add(mondayOf(t.day));
  }
  const monday = mondayOf(today);
  const out: PartnerStreak[] = [];
  for (const [other, set] of weeks) {
    const sorted = [...set].sort();
    let run = 0;
    let best = 0;
    let prev = '';
    for (const w of sorted) {
      run = prev && daysBefore(w, 7) === prev ? run + 1 : 1;
      best = Math.max(best, run);
      prev = w;
    }
    const last = sorted[sorted.length - 1];
    if (run < 2 || (last !== monday && last !== daysBefore(monday, 7)) || !visible(other)) continue;
    const reached = ([25, 10, 4] as const).find((m) => m <= run && m > (seen[other] ?? 0));
    out.push({ userId: other, weeks: run, best, thisWeek: last === monday, ...(reached ? { celebrate: reached } : {}) });
  }
  return out.sort((a, b) => b.weeks - a.weeks || Number(b.thisWeek) - Number(a.thisWeek) || a.userId.localeCompare(b.userId));
}

/**
 * The demo's court_kings (migration 130): the board at a demo court from
 * the fixtures (mock/strava.ts), with your own wins there from your demo log
 * (a match won, logged at that court). Ties go to the latest win; only the
 * top three come back, and your place when you are on the board.
 */
export async function courtKings({ courtId, me, sessions, ranked = true }: { courtId: string; me: ID; sessions: PracticeSession[]; ranked?: boolean }): Promise<CourtKings> {
  await delay(null, 160);
  const since = localDay(Date.now() - 90 * 86_400_000);
  const mine = sessions.filter((s) => s.userId === me && s.courtId === courtId && s.kind === 'match' && s.won === true && s.day >= since);
  const myLast = mine.map((s) => s.day).sort().pop() ?? '';
  const wins = DEMO_COURT_WINS[courtId] ?? [];
  if (wins.length || mine.length) {
    const board = [...wins.filter((w) => w.userId !== me), ...(ranked && mine.length ? [{ userId: me, n: mine.length, last: myLast }] : [])]
      .sort((a, b) => b.n - a.n || b.last.localeCompare(a.last));
    const rank = board.findIndex((w) => w.userId === me);
    // More than ten placed above you: ranked, with no number ("10+"), as the server says it.
    const over = rank > 10;
    return { courtId, mode: board.length ? 'wins' : 'none', top: clone(board.slice(0, 3)), me: { wins: mine.length, ...(rank >= 0 && !over ? { rank: rank + 1 } : {}), ranked: rank >= 0, ...(over ? { over: true } : {}) } };
  }
  const regulars = DEMO_COURT_REGULARS[courtId] ?? [];
  if (regulars.length) return { courtId, mode: 'regulars', top: clone(regulars.slice(0, 3)), me: { wins: 0, ranked: false } };
  return { courtId, mode: 'none', top: [], me: { wins: 0, ranked: false } };
}

/* ------------------------------------------- City boards (migration 196) */

export type DemoBoardScenario = 'full' | 'one' | 'unranked' | 'none' | 'nocity' | 'slow' | 'error';
const BOARD_SCENARIOS: readonly DemoBoardScenario[] = ['full', 'one', 'unranked', 'none', 'nocity', 'slow', 'error'];

/**
 * Which made-up month the demo's city boards show. Only in the demo (never
 * with a database), and only when the address asks, kept for the visit like
 * ?admin=1: ?board=one (only your city is ranked), unranked (your city needs
 * more players), none (no city ranked yet), nocity (no town the boards
 * know), slow (still loading), error (could not be loaded). It changes the
 * demo's data only; the screens draw whatever comes, as from the server.
 */
export function demoBoardScenario(): DemoBoardScenario {
  if (supabase) return 'full';
  try {
    if (typeof window === 'undefined' || !window.location || !window.sessionStorage) return 'full';
    const asked = new URLSearchParams(window.location.search).get('board');
    if (asked && (BOARD_SCENARIOS as readonly string[]).includes(asked)) window.sessionStorage.setItem('courtside-demo-board', asked);
    const kept = window.sessionStorage.getItem('courtside-demo-board');
    return kept && (BOARD_SCENARIOS as readonly string[]).includes(kept) ? kept as DemoBoardScenario : 'full';
  } catch {
    return 'full';
  }
}
// Read as the app opens, while the address still says ?board=… (signing in moves to another page).
demoBoardScenario();

/** "Pasadena, CA" → 'los-angeles-ca': the board city a demo profile's town counts for (the server's board_city_places), or null. */
export function demoBoardCityOf(location: string | null | undefined): string | null {
  const [town, state] = (location ?? '').split(',').map((x) => x.trim().toLowerCase());
  return town && state ? DEMO_BOARD_PLACES[`${town}|${state.slice(0, 2)}`] ?? null : null;
}

const BOARD_TENNIS = new Set<PracticeSession['kind']>(['practice', 'match', 'drills']);

/**
 * Your own counted sessions in a month, by the server's rules (tennis, at
 * most 2 a day, logged within 7 days and not for a later day): `now` with
 * today's, `inTotal` up to yesterday and logged before today (what your
 * city's total holds of yours).
 */
function demoMySessions(sessions: PracticeSession[], me: ID, month: string): { now: number; inTotal: number } {
  // The all-time board (migration 211): every session ever.
  const end = boardEnd(month);
  const today = localDay(Date.now());
  const dayStart = new Date(); dayStart.setHours(0, 0, 0, 0);
  const byDay = new Map<string, PracticeSession[]>();
  for (const s of sessions) {
    if (s.userId !== me || !BOARD_TENNIS.has(s.kind) || s.day < month || s.day >= end || s.day > today) continue;
    byDay.set(s.day, [...(byDay.get(s.day) ?? []), s]);
  }
  let now = 0;
  let inTotal = 0;
  for (const list of byDay.values()) {
    for (const s of [...list].sort((a, b) => a.createdAt.localeCompare(b.createdAt)).slice(0, 2)) {
      now += 1;
      if (s.day < today && Date.parse(s.createdAt) < dayStart.getTime()) inTotal += 1;
    }
  }
  return { now, inTotal };
}

/** "Needs N more players" without saying whether exactly one other is there (city_board_needs). */
const demoPlayersNeeded = (players: number, countedMe: boolean) => {
  const me = countedMe ? 1 : 0;
  const others = Math.max(0, players - me);
  return Math.max(1, MIN_PLAYERS - me - (others >= 2 ? others : 0));
};

/** The demo month's cities (as of yesterday), shaped by the picture asked for, with you in your city's totals. */
function demoBoardRows(scenario: DemoBoardScenario, myCity: string | null, myIn: number): DemoBoardCity[] {
  let rows = DEMO_BOARD_CITIES.map((c) => ({ ...c }));
  if (scenario === 'one') rows = rows.map((c) => (c.id === myCity ? { ...c, weekAgoRank: 0, run: 0 } : { ...c, players: Math.min(c.players, 3) }));
  if (scenario === 'unranked') rows = rows.map((c) => (c.id === myCity ? { ...c, sessions: 9, players: 2, weekAgoRank: 0, run: 0 } : c));
  if (scenario === 'none') rows = rows.map((c) => ({ ...c, players: Math.min(c.players, c.id === myCity ? 2 : 3), weekAgoRank: 0, run: 0 }));
  if (myCity && myIn > 0) {
    const mine = rows.find((c) => c.id === myCity);
    if (mine) { mine.sessions += myIn; mine.players += 1; }
  }
  return rows;
}

/** The ranked ones, as refresh_city_board ranks them: 5+ players, by sessions (ties share), and by sessions per player. */
function demoRanked(rows: DemoBoardCity[]): CityBoardCity[] {
  const per = (c: DemoBoardCity) => Math.round((c.sessions / c.players) * 10) / 10;
  const on = rows.filter((c) => c.players >= MIN_PLAYERS);
  const bySessions = rankRows(on.map((c) => ({ id: c.id, sessions: c.sessions })));
  const byPer = rankRows(on.map((c) => ({ id: c.id, sessions: per(c) })));
  return on
    .map((c) => ({
      id: c.id, name: c.name, region: c.region, sessions: c.sessions, players: c.players,
      rank: bySessions.find((x) => x.id === c.id)!.rank, perValue: per(c), perRank: byPer.find((x) => x.id === c.id)!.rank,
      weekAgoRank: c.weekAgoRank || null, run: c.run ?? 0,
    }))
    .sort((a, b) => a.rank - b.rank || b.players - a.players || a.name.localeCompare(b.name));
}

/**
 * The demo's city_board(): the made-up month (mock/cityBoard.ts) with your
 * own sessions from your demo log, in the server's shape. Your city is the
 * town on your profile (never where you are).
 */
export async function cityBoard({ month, me, users: everyone, sessions }: { month: string; me: ID; users: User[]; sessions: PracticeSession[] }): Promise<CityBoard> {
  const scenario = demoBoardScenario();
  await delay(null, scenario === 'slow' ? 600_000 : 260);
  if (scenario === 'error') throw new Error('The demo board could not be loaded (?board=error).');
  const viewer = everyone.find((u) => u.id === me);
  const myCity = scenario === 'nocity' ? null : demoBoardCityOf(viewer?.location);
  const mine = demoMySessions(sessions, me, month);
  const rows = demoBoardRows(scenario, myCity, mine.inTotal);
  const cities = demoRanked(rows);
  const ranked = new Set(cities.map((c) => c.id));
  const city = myCity ? DEMO_BOARD_CITIES.find((c) => c.id === myCity) ?? null : null;
  const row = myCity ? rows.find((c) => c.id === myCity) ?? null : null;
  return clone({
    month,
    refreshedAt: new Date().toISOString(),
    // The all-time board is never closed (city_board() sends no open_until for it).
    openUntil: isAllTime(month) ? '' : `${monthAfter(month).slice(0, 8)}03`,
    cities,
    events: DEMO_BOARD_EVENTS.filter((e) => ranked.has(e.who) && ranked.has(e.passed)).map((e) => ({ who: e.who, passed: e.passed, at: new Date(Date.now() - e.daysAgo * 86_400_000).toISOString() })),
    me: {
      cityId: myCity, cityName: city?.name ?? null, region: city?.region ?? null,
      countsFor: mine.now > 0 ? myCity : null,
      ranked: !!myCity && ranked.has(myCity),
      sessions: mine.now, inTotal: myCity ? mine.inTotal : 0,
      playersNeeded: myCity && !ranked.has(myCity) ? demoPlayersNeeded(row?.players ?? 0, mine.inTotal > 0) : null,
    },
  });
}

/** "Usually …" from a demo player's log, by the server's rule (6 of the last 10, at least 4), and the last day they played (never today). */
function demoPlayWords(id: ID): Pick<CityPageFill, 'habit' | 'lastDay'> {
  const log = DEMO_PLAY_LOG[id];
  if (!log) return { habit: null, lastDay: null };
  const ten = log.sessions.slice(0, 10);
  const share = (test: (s: [number, number]) => boolean) => ten.filter(test).length / ten.length;
  const habits: [CityPageFill['habit'], number][] = ten.length >= 4
    ? [['weekends', share(([d]) => d === 0 || d === 6)], ['evenings', share(([, h]) => h >= 17)], ['mornings', share(([, h]) => h < 11)]]
    : [];
  const best = habits.filter(([, v]) => v >= 0.6).sort((a, b) => b[1] - a[1])[0];
  const lastDay = log.lastDaysAgo >= 1 && log.lastDaysAgo <= 6 ? localDay(Date.now() - log.lastDaysAgo * 86_400_000) : null;
  return { habit: best ? best[0] : null, lastDay };
}

/**
 * The demo's city_page(): one city's Top players, Up to hit (ringed, then
 * filled), Most active courts and clip, by the server's rules, for you:
 *   - named: adults only (never a teen, to anyone), not suspended; never you,
 *     anyone blocked either way or muted; a private account only once you
 *     follow it; a teen viewer sees friends who follow each other only;
 *   - Top players at most players - 2 (- 1 when you are counted there), and
 *     fewer when the rest's total would say each of them played once;
 *   - your place among the rows shown and you, never among people not shown;
 *   - the fill carries a number only for someone also on Top players;
 *   - Up to hit, ringed: your city, the Find Players rule; another city,
 *     friends who follow each other with you only (decision 4);
 *   - a city not ranked opens only for its own players.
 */
export async function cityPage({ cityId, month, me, users: everyone, posts: all, sessions, followingIds, followEdges, blockedIds, mutedIds }: {
  cityId: string; month: string; me: ID; users: User[]; posts: Post[]; sessions: PracticeSession[];
  followingIds: ID[]; followEdges: { followerId: ID; followingId: ID }[]; blockedIds: ID[]; mutedIds: ID[];
}): Promise<CityPage> {
  const scenario = demoBoardScenario();
  await delay(null, scenario === 'slow' ? 600_000 : 280);
  if (scenario === 'error') throw new Error('The demo city page could not be loaded (?board=error).');
  const viewer = everyone.find((u) => u.id === me);
  const myCity = scenario === 'nocity' ? null : demoBoardCityOf(viewer?.location);
  const mine = demoMySessions(sessions, me, month);
  const rows = demoBoardRows(scenario, myCity, mine.inTotal);
  const ranked = demoRanked(rows);
  const row = rows.find((c) => c.id === cityId) ?? null;
  const r = ranked.find((c) => c.id === cityId) ?? null;
  const isMine = cityId === myCity;
  const empty: CityPage = { month, refreshedAt: new Date().toISOString(), city: null, top: [], me: null, fill: [], up: [], activeCourts: [], clip: null };
  const known = DEMO_BOARD_CITIES.find((c) => c.id === cityId);
  if (!known || (!r && !isMine)) return clone(empty);

  const byId = new Map(everyone.map((u) => [u.id, u]));
  const following = new Set(followingIds);
  const followsMe = new Set(followEdges.filter((e) => e.followingId === me).map((e) => e.followerId));
  const mutual = (id: ID) => following.has(id) && followsMe.has(id);
  const off = new Set([...blockedIds, ...mutedIds]);
  // Named: a known adult (the demo's fixtures by their own age, as everywhere in the demo), not suspended.
  const named = (u: User) => !notKnownAdult(u) && !u.suspended;
  const viewerAdult = !!viewer && !notKnownAdult(viewer);
  const count = (id: ID) => DEMO_PLAYER_SESSIONS[id] ?? 0;
  const cands = everyone
    .filter((u) => u.id !== me && count(u.id) > 0 && demoBoardCityOf(u.location) === cityId && named(u) && !off.has(u.id))
    .filter((u) => (!u.isPrivate || following.has(u.id)) && (viewerAdult || mutual(u.id)))
    .sort((a, b) => count(b.id) - count(a.id) || a.id.localeCompare(b.id));

  const up = isMine
    ? playersInTown({ me, users: everyone, posts: all, followingIds, followEdges, blockedIds }).filter((id) => { const u = byId.get(id); return !!u && isOpenToHit(u) && !mutedIds.includes(id); })
    : everyone.filter((u) => u.id !== me && isOpenToHit(u) && mutual(u.id) && !off.has(u.id) && named(u) && demoBoardCityOf(u.location) === cityId)
      .sort((a, b) => (b.openToHitUntil ?? '').localeCompare(a.openToHitUntil ?? '')).map((u) => u.id);

  // You are one of its players (its totals hold you) from yesterday's count.
  const member = isMine && mine.inTotal > 0;
  const cap = r ? Math.min(5, Math.max(0, r.players - 2 - (member ? 1 : 0))) : 0;
  let top = cands.slice(0, cap);
  while (top.length && row) {
    const restN = row.players - top.length - (member ? 1 : 0);
    const restS = row.sessions - (member ? mine.inTotal : 0) - top.reduce((n, u) => n + count(u.id), 0);
    if (restS > restN) break;
    top = top.slice(0, -1);
  }
  const placed = rankRows([
    ...top.map((u) => ({ userId: u.id, sessions: count(u.id) })),
    ...(r && isMine && mine.now > 0 ? [{ userId: me, sessions: mine.now }] : []),
  ]);
  const onTop = new Set(top.map((u) => u.id));
  const ringed = new Set(up);
  // (The simulator's pictures only, SIM_NO_ONE_OPEN: no regulars either, as in a town with no board yet.)
  const fill = SIM_NO_ONE_OPEN ? [] : cands.filter((u) => !ringed.has(u.id)).slice(0, Math.max(0, FILL_TO - up.length))
    .map((u) => ({ userId: u.id, ...demoPlayWords(u.id), sessions: onTop.has(u.id) ? count(u.id) : null }));
  const clip = (DEMO_CITY_CLIPS[cityId] ?? []).find((k) => {
    const a = byId.get(k.authorId);
    return !!a && named(a) && !a.isPrivate && !off.has(a.id) && all.some((p) => p.id === k.postId);
  }) ?? null;

  return clone({
    ...empty,
    city: r
      ? { id: r.id, name: r.name, region: r.region, rank: r.rank, of: ranked.length, sessions: r.sessions, players: r.players, perValue: r.perValue, perRank: r.perRank, weekAgoRank: r.weekAgoRank, run: r.run }
      : { id: known.id, name: known.name, region: known.region, rank: null, of: ranked.length, playersNeeded: demoPlayersNeeded(row?.players ?? 0, member) },
    top: placed.filter((p) => p.userId !== me),
    me: isMine ? { rank: placed.find((p) => p.userId === me)?.rank ?? null, sessions: mine.now, inTotal: mine.inTotal } : null,
    fill,
    up,
    activeCourts: (DEMO_ACTIVE_COURTS[cityId] ?? []).slice(0, 5).map((k, i) => ({ courtId: `demo-${cityId}-${i}`, name: k.name, lat: k.lat, lng: k.lng, visits: k.visits })),
    clip,
  });
}

/** The demo's "Show me on city boards": kept on this phone by the store (there is no server); always goes through. */
export async function setCityBoardsVisible(_on: boolean): Promise<boolean> {
  return delay(true, 120);
}

/* ------------------------------------------- What surface? (migration 186) */

/**
 * The demo's court_surface_votes: one answer per player per court, newest
 * first. Marigold Park, a demo court the map says nothing about, already
 * has four players' "Hard", so a fifth Hard registers it, the way five in a
 * row do on the server (vote_court_surface). Bellwood has two, so a Hard
 * there reads "3 of 5 agree". Kept for the session only.
 */
const demoSurfaceVotes = new Map<string, { userId: ID; surface: VotedSurface }[]>([
  [DEMO_PARK(4).id, ['u-mira', 'u-dev', 'u-june', 'u-tomas'].map((userId) => ({ userId, surface: 'hard' as const }))],
  [DEMO_PARK(2).id, ['u-june', 'u-tomas'].map((userId) => ({ userId, surface: 'hard' as const }))],
]);
const demoPlayerSurface = new Map<string, VotedSurface>();

/** Your answer at a demo court, and what it registered. */
export async function courtSurface({ courtId, me }: { courtId: string; me: ID }): Promise<CourtSurfaceAnswer> {
  await delay(null, 160);
  const mine = demoSurfaceVotes.get(courtId)?.find((v) => v.userId === me)?.surface ?? null;
  return { surface: mine, registered: demoPlayerSurface.get(courtId) ?? null };
}

/** The demo's vote_court_surface: a change is your newest answer; the same answer again stays where it was. */
export async function voteCourtSurface({ courtId, me, surface }: { courtId: string; me: ID; surface: VotedSurface }): Promise<CourtSurfaceAnswer> {
  await delay(null, 200);
  const votes = demoSurfaceVotes.get(courtId) ?? [];
  const had = votes.find((v) => v.userId === me);
  const next = had?.surface === surface ? votes : [{ userId: me, surface }, ...votes.filter((v) => v.userId !== me)];
  demoSurfaceVotes.set(courtId, next);
  const { agree, registers } = surfaceRun(next.map((v) => v.surface));
  if (registers) demoPlayerSurface.set(courtId, registers);
  return { surface, registered: demoPlayerSurface.get(courtId) ?? null, agree };
}

/**
 * The demo's flyby (migration 130): who else was at a demo court on a day,
 * from the fixtures, only when your own log has a session there that day,
 * and never anyone tagged on your sessions that day (the server's rules).
 */
export async function flyby({ courtId, day, me, sessions, tags }: { courtId: string; day: string; me: ID; sessions: PracticeSession[]; tags: SessionTag[] }): Promise<FlybyPerson[]> {
  await delay(null, 160);
  if (!sessions.some((s) => s.userId === me && s.courtId === courtId && s.day === day)) return [];
  const ago = Math.round((Date.parse(localDay(Date.now()) + 'T12:00:00') - Date.parse(day + 'T12:00:00')) / 86_400_000);
  const mySessions = new Set(sessions.filter((s) => s.userId === me && s.day === day).map((s) => s.id));
  const played = new Set(tags
    .filter((t) => t.status !== 'declined' && t.status !== 'removed' && (mySessions.has(t.sessionId) || (t.taggedId === me && t.day === day)))
    .flatMap((t) => [t.taggerId, t.taggedId]));
  return clone((DEMO_FLYBY[courtId]?.[ago] ?? []).filter((p) => p.userId !== me && !played.has(p.userId)));
}

/**
 * The demo's friends_on_streak (migration 20261006000137): the people the
 * demo player follows on a streak of 3 days or more (each fixture's own
 * count, through today), longest first, at most 5. By the server's rules:
 * never anyone hidden (blocked, muted) or suspended, and someone who does
 * not follow you back only when not a teen (the demo's own ages, as
 * features/players/age reads them).
 */
export async function friendsOnStreak({ me, users: everyone, followingIds, followEdges, hiddenIds }: { me: ID; users: User[]; followingIds: ID[]; followEdges: { followerId: ID; followingId: ID }[]; hiddenIds: ID[] }): Promise<FriendStreak[]> {
  await delay(null, 160);
  const today = localDay(new Date());
  const back = new Set(followEdges.filter((e) => e.followingId === me).map((e) => e.followerId));
  return clone(everyone
    .filter((u) => u.id !== me && followingIds.includes(u.id) && !hiddenIds.includes(u.id) && !u.suspended
      && u.stats.currentStreakDays >= STREAK_FLAME_FROM && (back.has(u.id) || !notKnownAdult(u)))
    .map((u) => ({ userId: u.id, days: u.stats.currentStreakDays, through: today }))
    .sort((a, b) => b.days - a.days || a.userId.localeCompare(b.userId))
    .slice(0, 5));
}

/**
 * Posts matching a search that the app has not loaded yet. In the demo every
 * post is already in memory, so there is never anything more to fetch.
 */
export async function searchPosts(_term: string): Promise<{ posts: Post[]; comments: Comment[] } | null> {
  return null;
}

/** Whether the server can be told which posts the feed's numbers are wanted for (migration 295): asked once, then remembered. */
let scoresByPost = true;
/** A post's id as the server knows it: one still being sent has the phone's own, which the server would refuse. */
const SERVER_ID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/**
 * How posts have done in feeds, by post id, for the ranking (migration 143),
 * and when you last saw each (migration 150): the posts this phone holds
 * (`held`), and the newest ones the feed could be handed next, five pages
 * past what it has. A server without migration 295 says it of the newest
 * thousand, as it always did. Null when it could not be asked (offline, or
 * the server is a version behind): the last answer is kept
 * (features/feed/feedScores), and without one the feed ranks from what this
 * phone has seen (features/feed/seenPosts). The demo has no looks.
 */
export async function fetchFeedScores(held: ID[] = []): Promise<Record<ID, FeedScore> | null> {
  if (!supabase) return {};
  const ids = held.filter((id) => SERVER_ID.test(id)).slice(0, 700);
  let answer = scoresByPost ? await supabase.rpc('feed_post_scores', { p_ids: ids, p_newest: Math.min(1000, held.length + 200) }) : null;
  if (answer?.error && noSuchFunction(answer.error)) { scoresByPost = false; answer = null; }
  const { data, error } = answer ?? await supabase.rpc('feed_post_scores');
  if (error || !Array.isArray(data)) return null;
  const out: Record<ID, FeedScore> = {};
  // my_last_seen (migration 150) is read only when the server sends it: before that runs, "seen" has no time.
  for (const r of data as { post_id: string; viewers: number; looks: number; watch_seconds: number; skips: number; profile_taps: number; seen_by_me: boolean; my_last_seen?: string | null }[]) {
    const seenAt = r.my_last_seen ? Date.parse(r.my_last_seen) : NaN;
    out[r.post_id] = { viewers: r.viewers ?? 0, looks: r.looks ?? 0, watchSeconds: r.watch_seconds ?? 0, skips: r.skips ?? 0, profileTaps: r.profile_taps ?? 0, seenByMe: !!r.seen_by_me || Number.isFinite(seenAt), ...(Number.isFinite(seenAt) ? { mySeenAt: seenAt } : {}) };
  }
  return out;
}

/* ------------------------- Pushed to the bottom (152) ------------------------- */

/** PostgREST's "Could not find the function" (PGRST202), or Postgres's "function … does not exist": a database a migration behind. */
const noSuchFunction = (error: { code?: string; message?: string }) =>
  error.code === 'PGRST202' || error.code === '42883' || /could not find the function|function .* does not exist/i.test(error.message ?? '');

/**
 * The demo's pushed-down posts, by id, with when, by whom and the note: on
 * this phone only, for this visit (the demo has no server). Empty at first,
 * so the demo's feed is as it always was until an admin pushes something.
 */
const demoDemoted = new Map<ID, { at: string; by: ID; note?: string }>();

/**
 * Whether the demo's own player is an admin: only with ?admin=1 (kept for
 * the visit), so the admin pages and the … menu's admin rows can be tried
 * without a database. Never with one: there, the server says who is.
 */
export function demoAdmin(): boolean {
  if (supabase) return false;
  // The iPhone Simulator's demo build for the check-in zoom's videos (simDriver): bundled with EXPO_PUBLIC_SIM_ADMIN=1.
  if (process.env.EXPO_PUBLIC_SIM_ADMIN === '1') return true;
  try {
    if (typeof window === 'undefined' || !window.location || !window.sessionStorage) return false;
    if (new URLSearchParams(window.location.search).get('admin') === '1') window.sessionStorage.setItem('courtside-demo-admin', '1');
    return window.sessionStorage.getItem('courtside-demo-admin') === '1';
  } catch {
    return false;
  }
}
// Read as the app opens, while the address still says ?admin=1 (signing in moves to another page).
demoAdmin();

/** A pin lasts 7 days (migration 169): an older one is no longer this week's. */
export const QUESTION_OF_WEEK_MS = 7 * 86_400_000;
/**
 * The demo's Question of the week (Oct 20 sweep, R5), kept for the tab so a
 * pin made signed in still shows signed out (guest mode). Nothing is pinned
 * unless an admin pins one (?admin=1), or the address says ?qotw=q4 (a thread
 * id) to start with one pinned. Never with a database: there, the server
 * keeps the pin.
 */
export function demoQuestionOfWeek(): { id: ID; pinnedAt: string } | null {
  if (supabase) return null;
  try {
    if (typeof window === 'undefined' || !window.location || !window.sessionStorage) return null;
    const asked = new URLSearchParams(window.location.search).get('qotw');
    if (asked && questions.some((q) => q.id === asked)) window.sessionStorage.setItem('courtside-demo-qotw', JSON.stringify({ id: asked, pinnedAt: new Date().toISOString() }));
    const kept = JSON.parse(window.sessionStorage.getItem('courtside-demo-qotw') ?? 'null') as { id?: unknown; pinnedAt?: unknown } | null;
    if (!kept || typeof kept.id !== 'string' || typeof kept.pinnedAt !== 'string' || Date.now() - Date.parse(kept.pinnedAt) >= QUESTION_OF_WEEK_MS) return null;
    return { id: kept.id, pinnedAt: kept.pinnedAt };
  } catch {
    return null;
  }
}
/** The demo admin pins a thread (or, with null, takes the pin off), for the tab. */
export function setDemoQuestionOfWeek(pin: { id: ID; pinnedAt: string } | null) {
  try {
    if (pin) window.sessionStorage.setItem('courtside-demo-qotw', JSON.stringify(pin));
    else window.sessionStorage.removeItem('courtside-demo-qotw');
  } catch { /* private window: it lasts until the page reloads */ }
}
// Read as the app opens, while the address may still say ?qotw=.
demoQuestionOfWeek();

const demoPost = (id: ID) => posts.find((p) => p.id === id) ?? demoGroupPosts.find((p) => p.id === id);

/**
 * Every post an admin pushed to the bottom of feeds (feed_demoted_posts,
 * migration 152), except your own: an author never sees theirs marked.
 * Asked with the feed's numbers (features/feed/feedScores). [] on a database
 * without the migration (nothing is pushed down there); null when it could
 * not be asked (offline): the last answer is kept.
 */
export async function fetchDemotedPosts(): Promise<ID[] | null> {
  if (!supabase) return [...demoDemoted.keys()].filter((id) => demoPost(id)?.authorId !== CURRENT_USER_ID);
  const { data, error } = await supabase.rpc('feed_demoted_posts');
  if (error) return noSuchFunction(error) ? [] : null;
  if (!Array.isArray(data)) return null;
  return (data as unknown[]).flatMap((r) => {
    const id = typeof r === 'string' ? r : (r as { post_id?: unknown } | null)?.post_id;
    return typeof id === 'string' && id ? [id] : [];
  });
}

/**
 * An admin pushes a post to the bottom of feeds (`on`), or undoes it
 * (set_post_demoted, migration 152). Its author is never told. See
 * DemoteResult for the answers.
 */
export async function setPostDemoted(postId: ID, on: boolean, note?: string): Promise<DemoteResult> {
  const words = cutWords(note?.replace(/\s+/g, ' ').trim() ?? '', 200) || undefined;
  if (!supabase) {
    if (!demoAdmin()) return 'refused';
    if (!on) { demoDemoted.delete(postId); return delay('done' as const, 120); }
    const had = demoDemoted.get(postId);
    demoDemoted.set(postId, { at: had?.at ?? new Date().toISOString(), by: had?.by ?? CURRENT_USER_ID, note: words ?? had?.note });
    return delay('done' as const, 120);
  }
  const { error } = await supabase.rpc('set_post_demoted', { p_post: postId, p_on: on, p_note: words ?? null });
  if (!error) return 'done';
  if (noSuchFunction(error)) return 'not_ready';
  if (/not allowed/.test(error.message)) return 'refused';
  if (/not found/.test(error.message)) return 'gone';
  console.warn('[api] push to bottom failed', error);
  return 'failed';
}

/**
 * Settings → Admin → Pushed-down posts: every one, newest first
 * (admin_demoted_posts, migration 152). Admins only. 'not_ready' on a
 * database without the migration; null when it could not load.
 */
export async function fetchDemotedList(): Promise<DemotedPost[] | 'not_ready' | null> {
  if (!supabase) {
    if (!demoAdmin()) return null;
    const list = [...demoDemoted.entries()].flatMap(([postId, d]): DemotedPost[] => {
      const p = demoPost(postId);
      const author = p ? users.find((u) => u.id === p.authorId) : undefined;
      return [{
        postId, authorId: p?.authorId, authorHandle: author?.handle, kind: p?.kind, preview: cutWords(p?.body ?? '', 160),
        picture: p?.thumbnailUrl ?? p?.imageUrl, demotedAt: d.at, demotedBy: d.by, note: d.note,
      }];
    }).sort((a, b) => Date.parse(b.demotedAt) - Date.parse(a.demotedAt));
    return delay(clone(list));
  }
  const { data, error } = await supabase.rpc('admin_demoted_posts');
  if (error) {
    if (noSuchFunction(error)) return 'not_ready';
    console.warn('[api] pushed-down list failed', error);
    return null;
  }
  type Raw = { post_id?: unknown; author_id?: unknown; author_handle?: unknown; kind?: unknown; preview?: unknown; picture?: unknown; demoted_at?: unknown; demoted_by?: unknown; note?: unknown };
  const text = (v: unknown) => (typeof v === 'string' && v ? v : undefined);
  const kinds: PostKind[] = ['clip', 'match', 'session', 'note', 'gear', 'milestone'];
  return (Array.isArray(data) ? (data as Raw[]) : []).flatMap((r): DemotedPost[] => {
    const postId = text(r.post_id);
    const demotedAt = text(r.demoted_at);
    if (!postId || !demotedAt) return [];
    const kind = kinds.find((k) => k === r.kind);
    return [{
      postId, authorId: text(r.author_id), authorHandle: text(r.author_handle), kind, preview: text(r.preview) ?? '',
      picture: text(r.picture), demotedAt, demotedBy: text(r.demoted_by), note: text(r.note),
    }];
  });
}

/* ------------------------------ Shared links ------------------------------ */

/** Someone on a shared link's page, named as everywhere on the signed-out website: by first name (guestPerson). */
const byFirstName = (p: SharePerson): SharePerson => ({ ...p, name: p.name ? shownName(p.name, p.handle).trim().split(/\s+/)[0] || p.handle : p.handle });

/**
 * The read-only look a link shared outside the app gives someone with no
 * account (share_preview, migration 68). Null when it could not be asked
 * (offline, or the server is a version behind): the page then shows its
 * "Join CourtSide" card, which is never wrong. The demo answers from its
 * fixtures with the server's rules: only a public account known to be an
 * adult shows to a stranger.
 */
export async function fetchSharePreview(kind: ShareKind, id: string): Promise<SharePreview | null> {
  // A group never shows anything to someone signed out (feed_group_card is for signed-in players only).
  if (kind === 'group') return { kind, open: false };
  if (supabase) {
    const { data, error } = await supabase.rpc('share_preview', { p_kind: kind, p_id: id });
    if (error || !data || typeof data !== 'object') return null;
    const got = data as SharePreview;
    // A cut clip's picture is drawn with its crop here too, once the server says it (an older one doesn't: then as before).
    const cut = <T extends ShareTile | NonNullable<SharePreview['post']>>(p: T): T => (p.crop ? { ...p, crop: cropOf(p) } : p);
    return {
      ...got,
      ...(got.author ? { author: byFirstName(got.author) } : {}),
      ...(got.post ? { post: cut(got.post) } : {}),
      ...(got.profile ? { profile: { ...got.profile, recent: (got.profile.recent ?? []).map(cut) } } : {}),
      ...(got.court ? { court: { ...got.court, recent: (got.court.recent ?? []).map(cut) } } : {}),
    };
  }
  const locked: SharePreview = { kind, open: false };
  const shareable = (userId: ID) => { const u = users.find((x) => x.id === userId); return !!u && !u.isPrivate && !u.suspended && u.ageGroup === 'adult'; };
  const person = (userId: ID): SharePerson => {
    const u = users.find((x) => x.id === userId)!;
    return byFirstName({ id: u.id, name: u.name, handle: u.handle, avatarUrl: u.avatarUrl, location: u.location || undefined, isCoach: u.isCoach || undefined });
  };
  const live = (p: Post) => !p.archived;
  const tile = (p: Post): ShareTile => ({ id: p.id, kind: p.kind, body: cutWords(p.body, 80), imageUrl: p.imageUrl, thumbnailUrl: p.thumbnailUrl, orientation: p.orientation, crop: p.crop });
  const answer = (value: SharePreview) => delay(clone(value));
  if (kind === 'post') {
    const p = posts.find((x) => x.id === id);
    if (!p || !live(p) || !shareable(p.authorId)) return answer(locked);
    return answer({ kind, open: true, author: person(p.authorId), post: {
      id: p.id, kind: p.kind, body: cutWords(p.body, 500), createdAt: p.createdAt, imageUrl: p.imageUrl, videoUrl: p.videoUrl,
      thumbnailUrl: p.thumbnailUrl, orientation: p.orientation, crop: p.crop, mediaLabel: p.mediaLabel, likes: p.likedBy.length, comments: p.commentIds.length,
      courtName: p.court?.name, courtId: p.court?.id, location: p.location,
      session: p.session ? { minutes: p.session.minutes, focus: p.session.focus, kind: p.session.kind } : undefined,
    } });
  }
  if (kind === 'profile') {
    const u = users.find((x) => x.id === id);
    if (!u || !shareable(u.id)) return answer(locked);
    const theirs = posts.filter((p) => p.authorId === u.id && live(p));
    return answer({ kind, open: true, author: person(u.id), profile: {
      bio: u.bio || undefined, followers: u.followers, posts: theirs.length,
      // A rating waiting for its check (migration 241) is left out, as the server leaves it out; a high UTR comes as
      // unverifiedRating, and an approved one says so (250).
      skillSystem: u.profile?.skillSystem, rating: u.profile?.ratingCheck ? undefined : u.profile?.rating || undefined,
      ...(u.profile?.ratingUnverified ? { unverifiedRating: u.profile.rating } : u.profile?.ratingVerified && !u.profile.ratingCheck ? { ratingVerified: true } : {}),
      openHits: demoHits.filter((h) => h.authorId === u.id && !h.cancelled && Date.parse(h.startsAt) > Date.now()).length,
      recent: theirs.slice(0, 6).map(tile),
    } });
  }
  if (kind === 'hit-request') {
    const h = demoHits.find((x) => x.id === id);
    if (!h || !shareable(h.authorId)) return answer(locked);
    return answer({ kind, open: true, gone: !!h.cancelled || Date.parse(h.startsAt) < Date.now() - 3_600_000, author: person(h.authorId), hit: {
      id: h.id, startsAt: h.startsAt, format: h.format, spots: h.spots, spotsLeft: Math.max(0, h.spots - h.joinedIds.length), ...(h.forGroup ? { groupOnly: true } : {}),
      // As the server's (share_preview): the court's id, name and spot only. A hit with no court yet sends just its name, never its area.
      levelMin: h.levelMin, levelMax: h.levelMax, title: h.title, note: h.note, place: { id: h.place.id, name: h.place.name, lat: h.place.lat, lng: h.place.lng },
    } });
  }
  if (kind === 'question') {
    const q = questions.find((x) => x.id === id);
    if (!q || !shareable(q.authorId)) return answer(locked);
    return answer({ kind, open: true, author: person(q.authorId), question: {
      id: q.id, title: q.title, body: q.body.slice(0, 400), createdAt: q.createdAt, answers: answers.filter((a) => a.questionId === q.id).length,
    } });
  }
  if (kind === 'court') {
    if (!isMapCourtId(id)) return answer(locked);
    const here = posts.filter((p) => p.court?.id === id && live(p) && shareable(p.authorId));
    return answer({ kind, open: true, court: {
      name: here[0]?.court?.name,
      openHits: demoHits.filter((h) => h.place.id === id && !h.cancelled && Date.parse(h.startsAt) > Date.now() && shareable(h.authorId)).length,
      posts: here.length, players: new Set(here.map((p) => p.authorId)).size, recent: here.slice(0, 6).map(tile),
    } });
  }
  return answer(locked);
}

/**
 * The open hits someone with no account may see, for the peek (owner, Oct
 * 17: "Build the peek"; peek_hits, migration 163): soonest first, or nearest
 * first when `near` is given (the visitor tapped "Use my location"; the spot
 * goes only into this one question, and the server keeps nothing). Null
 * when it could not be asked (offline, or the server is a version behind):
 * the page then says so and still offers an account.
 *
 * The demo answers from its fixtures with the server's rules (a public host
 * known to be an adult, nobody but adults in it, in the next 7 days, a spot
 * left, not the demo's own player's). The demo's `?peek=empty` shows the
 * page with nothing near, for the smoke test's picture. Never on the live site.
 */
export async function fetchPeekHits(near?: { lat: number; lng: number } | null, limit = 20): Promise<PeekHit[] | null> {
  const point = near && Number.isFinite(near.lat) && Number.isFinite(near.lng) ? near : null;
  const text = (v: unknown) => (typeof v === 'string' && v ? v : undefined);
  if (supabase) {
    const { data, error } = await supabase.rpc('peek_hits', { p_lat: point?.lat ?? null, p_lng: point?.lng ?? null, p_limit: limit });
    if (error || !Array.isArray(data)) return null;
    const num = (v: unknown) => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? undefined : Number(v));
    return (data as Record<string, unknown>[]).flatMap((r): PeekHit[] => {
      const id = text(r.id);
      const startsAt = text(r.starts_at);
      const format = (['singles', 'doubles', 'hit'] as const).find((f) => f === r.format);
      if (!id || !startsAt || !format) return [];
      const system = (['NTRP', 'UTR', 'ITF'] as const).find((s) => s === r.skill_system);
      return [{
        id, startsAt, format, spotsLeft: num(r.spots_left) ?? 0, levelMin: num(r.level_min), levelMax: num(r.level_max), skillSystem: system,
        court: { id: text(r.court_id), name: text(r.court_name) || 'A court', area: text(r.area) },
        km: num(r.km), hostFirst: shownName(text(r.host_first) || '', null),
      }];
    });
  }
  try {
    if (typeof window !== 'undefined' && window.location && new URLSearchParams(window.location.search).get('peek') === 'empty') return delay([]);
  } catch { /* not a browser */ }
  const now = Date.now();
  const known = (userId: ID) => users.find((x) => x.id === userId)?.ageGroup === 'adult';
  const shareable = (userId: ID) => { const u = users.find((x) => x.id === userId); return !!u && !u.isPrivate && !u.suspended && u.ageGroup === 'adult'; };
  const found = demoHits
    // Never a hit with no court yet (Flexible): signed out, the server's peek shows only hits at a real court.
    .filter((h) => !h.cancelled && !h.forGroup && !h.place.flexible && h.authorId !== CURRENT_USER_ID && shareable(h.authorId)
      && Date.parse(h.startsAt) > now && Date.parse(h.startsAt) < now + 7 * 86_400_000
      && h.spots - h.joinedIds.length > 0 && h.joinedIds.every(known))
    .map((h): PeekHit => {
      const host = users.find((x) => x.id === h.authorId)!;
      const spot = h.place.lat !== undefined && h.place.lng !== undefined ? { lat: h.place.lat, lng: h.place.lng } : null;
      return {
        id: h.id, startsAt: h.startsAt, format: h.format, spotsLeft: h.spots - h.joinedIds.length,
        levelMin: h.levelMin, levelMax: h.levelMax, skillSystem: host.profile?.skillSystem,
        court: { id: isMapCourtId(h.place.id ?? '') ? h.place.id : undefined, name: h.place.name, area: spot ? host.location.split(',')[0]?.trim() || undefined : undefined },
        km: point && spot ? Math.round(milesBetween(point, spot) * 1.609 * 10) / 10 : undefined,
        hostFirst: host.name.trim().split(/\s+/)[0] || 'A player',
      };
    })
    .sort((a, b) => (point ? (a.km ?? Infinity) - (b.km ?? Infinity) : 0) || Date.parse(a.startsAt) - Date.parse(b.startsAt));
  return delay(clone(found.slice(0, Math.min(Math.max(limit, 1), 30))));
}

/**
 * The person a link's ?ref= names, only when they are someone a stranger may
 * see (a public adult account). Null otherwise, so a made-up link cannot say
 * it came from anyone.
 */
export async function fetchShareReferrer(handle: string): Promise<SharePerson | null> {
  // Capitals, spaces and a leading @ ("?ref=@Blick") read as the handle, the way rememberReferrer reads it.
  const clean = handle.trim().toLowerCase().replace(/^@+/, '');
  if (!/^[a-z0-9_]{2,24}$/.test(clean)) return null;
  if (supabase) {
    const { data, error } = await supabase.rpc('share_preview', { p_kind: 'referrer', p_id: clean });
    if (error || !data || typeof data !== 'object') return null;
    const got = data as { open?: boolean; author?: SharePerson };
    return got.open && got.author ? byFirstName(got.author) : null;
  }
  const u = users.find((x) => x.handle.toLowerCase() === clean);
  if (!u || u.isPrivate || u.suspended || u.ageGroup !== 'adult') return null;
  return delay(byFirstName({ id: u.id, name: u.name, handle: u.handle, avatarUrl: u.avatarUrl, location: u.location || undefined, isCoach: u.isCoach || undefined }));
}

/* -------------------------------- Guest mode ------------------------------- */

/**
 * What a visitor with no account reads on the website (guest mode, Oct 17,
 * owner: "we still want people to be able to read discussions etc, or even
 * view videos, like if someone clicked a Reddit link"). With the database,
 * only what migration 164's guest functions hand back; the demo answers
 * from its fixtures by the very same rules, so the demo shows what the live
 * site would: posts, comments, threads and replies by public accounts known
 * to be adults (never a teen, never someone with no birthday, never a
 * private or suspended account), nothing taken down, hidden, in a group or
 * pushed to the bottom, and about each person only a first name, handle and
 * photo. Never where anyone is, who liked or voted, or anyone's age.
 */
export type GuestData = GuestPage;
const GUEST_DAYS = 90;
const GUEST_PAGE = 20;
/** Threads a page of a guest's Discussions brings (guest_threads' most). */
const GUEST_THREADS = 30;

/** Whether a fixture person passes the guest rule (share_open, migration 68). */
const guestShown = (id: ID) => { const u = users.find((x) => x.id === id); return !!u && u.ageGroup === 'adult' && !u.isPrivate && !u.suspended; };
const knownAdult = (id: ID) => users.find((x) => x.id === id)?.ageGroup === 'adult';
/** The few things a guest sees about a person, as the server's guest_people. */
const guestPerson = (u: User): User => ({
  ...u, stats: { ...u.stats, currentStreakDays: 0 }, streak: undefined, name: u.name.trim().split(/\s+/)[0] || u.handle, bio: '', location: '', cityAt: undefined, ageGroup: undefined, isPrivate: undefined,
  openToHitUntil: undefined, openToHitMiles: undefined, followers: 0, following: 0, profile: { ...emptyProfile, skillSystem: u.profile.skillSystem, rating: u.profile.rating, ...(u.profile.ratingCheck ? { ratingCheck: true } : {}), ...(u.profile.ratingUnverified ? { ratingUnverified: true } : {}), ...(u.profile.ratingVerified ? { ratingVerified: true } : {}) }, joinedAt: '1970-01-01T00:00:00.000Z',
  avatarUrl: u.avatarUrl?.startsWith('https://') ? u.avatarUrl : undefined,
});
/**
 * Someone's words as a guest reads them, as the server's guest_words: an
 * @handle that is not a shown person's (a teen's, say) reads "@someone"
 * (found in review, Oct 17: "Reply" starts a reply with their handle).
 */
const guestWords = (t: string) => t.replace(/@[A-Za-z0-9_.]+/g, (tok) => {
  const handle = tok.slice(1).replace(/\.+$/, '').toLowerCase();
  const u = users.find((x) => x.handle === handle);
  return u && guestShown(u.id) ? tok : `@someone${tok.match(/\.*$/)?.[0] ?? ''}`;
});
const guestPeopleOf = (ids: Iterable<ID>) => [...new Set(ids)].flatMap((id) => { const u = users.find((x) => x.id === id); return u && guestShown(id) ? [guestPerson(u)] : []; });

/** A post a guest may see, as the server's guest_post_ok (never one pushed to the bottom either). */
const demoGuestOk = (p: Post) => guestShown(p.authorId) && !p.archived && !p.removed && !p.groupId && p.featureOk !== false
  && (p.taggedUserIds ?? []).every(knownAdult) && (p.session?.with ?? []).every((w) => knownAdult(w.id)) && !demoDemoted.has(p.id)
  && guestMediaLoads(p);
/**
 * Whether every picture and clip on a post will load for a guest, as the
 * server's guest_post_ok (found in review, Oct 17): a post whose upload never
 * finished (an address that is not a public https one, a phone's own file
 * say) is left out whole, never shown as "This clip didn't finish
 * uploading". The server also leaves out a clip with no picture or clip at
 * all; the demo's clips carry no file by design (no binary assets ship with
 * the app), so here they stay, and its built-in pictures (data: addresses)
 * count as loading.
 */
const loads = (url: string | undefined) => !url || url.startsWith('https://') || url.startsWith('data:image/');
const guestMediaLoads = (p: Post) => loads(p.videoUrl) && loads(p.imageUrl) && (p.imageUrls ?? []).every(loads);
/** Within the 90 days a guest's lists reach back (guest_feed, guest_threads). */
const recent = (iso: string) => Date.now() - Date.parse(iso) < GUEST_DAYS * 86_400_000;
/** One for the guest feed: the list stops at 90 days. */
function demoGuestPost(p: Post): boolean {
  return demoGuestOk(p) && recent(p.createdAt);
}
/** A post with only what guest_feed returns: no place, no tags, no tracker numbers, no opponent's name. */
const guestPostShape = (p: Post, commentIds: ID[]): Post => ({
  id: p.id, authorId: p.authorId, kind: p.kind, createdAt: p.createdAt, body: cutWords(guestWords(p.body), 2000), mediaLabel: p.mediaLabel && guestWords(p.mediaLabel),
  imageUrl: p.imageUrl, imageUrls: p.imageUrls, videoUrl: p.videoUrl, thumbnailUrl: p.thumbnailUrl, firstFrameUrl: p.firstFrameUrl, orientation: p.orientation,
  trimStart: p.trimStart, trimEnd: p.trimEnd, crop: p.crop, muted: p.muted, speed: p.speed, volume: p.volume,
  match: p.match ? { ...p.match, opponentName: '' } : undefined,
  session: p.session ? { minutes: p.session.minutes, focus: p.session.focus, drills: p.session.drills ?? [], intensity: p.session.intensity, kind: p.session.kind, won: p.session.won, sets: p.session.sets } : undefined,
  likedBy: guestStandIns(p.likedBy.length), commentIds, tags: p.tags.slice(0, 10), views: p.views, editedAt: p.editedAt, isFirst: p.isFirst,
});

/** The first page of the Feed, the Discussions and the Coaching tab, for a guest. Null when it could not be had. */
export async function fetchGuestHome(): Promise<GuestData | null> {
  if (supabase) {
    const [feed, threads, coaching] = await Promise.all([guestFeed(null, GUEST_PAGE), guestThreads(null, null, GUEST_THREADS), guestCoaches()]);
    if (!feed && !threads) return null;
    const pages = [feed, threads, coaching].filter((x): x is GuestData => !!x);
    const seen = new Set<ID>();
    return {
      users: pages.flatMap((x) => x.users).filter((u) => (seen.has(u.id) ? false : (seen.add(u.id), true))),
      posts: feed?.posts ?? [], comments: feed?.comments ?? [], questions: threads?.questions ?? [], answers: [], coaches: coaching?.coaches ?? [],
      // (Undefined when its posts never came: whether there are more is not known.)
      more: feed?.more, moreThreads: threads?.moreThreads ?? false,
      // Its posts never came (the threads did): the Feed says so, with Try again, not 'No posts yet'.
      ...(feed ? {} : { postsFailed: true }),
      // The Question of the week (169), when its author passes the guest rule; left as it was when the threads could not be had.
      ...(threads ? { pinned: threads.pinned ?? null } : {}),
    };
  }
  const page = (await fetchGuestFeedPage(null))!;
  const all = demoGuestThreads(null, null);
  const threads = all.slice(0, GUEST_THREADS);
  const shownAnswers = guestAnswers(threads.map((q) => q.id));
  const coaching = coaches.filter((c) => c.listed !== false && guestShown(c.userId)).slice(0, 50)
    .map((c) => ({ ...c, headline: guestWords(c.headline), services: c.services.map((v) => ({ ...v, title: guestWords(v.title), description: guestWords(v.description) })) }));
  // The Question of the week, by guest_threads' rule (169): by someone a guest may see, not taken down. No 90-day limit.
  const pin = demoQuestionOfWeek();
  const pinThread = pin ? questions.find((q) => q.id === pin.id && !q.removed && guestShown(q.authorId)) : undefined;
  const pinAnswers = pinThread ? guestAnswers([pinThread.id]) : [];
  return delay(clone({
    users: [...page.users, ...guestPeopleOf([...threads.map((q) => q.authorId), ...coaching.map((c) => c.userId), ...(pinThread ? [pinThread.authorId] : [])])].filter((u, i, all) => all.findIndex((x) => x.id === u.id) === i),
    posts: page.posts, comments: page.comments,
    questions: threads.map((q) => guestThreadShape(q, shownAnswers.filter((a) => a.questionId === q.id))),
    answers: [], coaches: coaching, more: page.more, moreThreads: all.length > GUEST_THREADS,
    pinned: pin && pinThread ? { question: guestThreadShape(pinThread, pinAnswers), pinnedAt: pin.pinnedAt } : null,
  }));
}

/** The Discussions list a guest sees: the threads guest_threads lists (by public adults, from the last 90 days), newest first. */
function demoGuestThreads(topic: string | null, before: string | null): Question[] {
  return questions.filter((q) => !q.removed && guestShown(q.authorId) && recent(q.createdAt)
    && (!topic || q.topic === topic) && (!before || Date.parse(q.createdAt) < Date.parse(before)))
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
}

/**
 * Discussions for a guest (guest_threads): the newest threads in a topic
 * (all of them when `topic` is null), from `before` on when paging back,
 * each with the replies they may read counted (the replies themselves come
 * when the thread is opened).
 */
export async function fetchGuestThreads(topic: string | null, before: string | null): Promise<GuestData | null> {
  if (supabase) return guestThreads(topic, before, GUEST_THREADS);
  const all = demoGuestThreads(topic, before);
  const threads = all.slice(0, GUEST_THREADS);
  const shown = guestAnswers(threads.map((q) => q.id));
  return delay(clone({
    users: guestPeopleOf(threads.map((q) => q.authorId)), posts: [], comments: [],
    questions: threads.map((q) => guestThreadShape(q, shown.filter((a) => a.questionId === q.id))),
    answers: [], coaches: [], moreThreads: all.length > GUEST_THREADS,
  }));
}

/** A thread as a guest sees it (guest_threads / guest_thread): no voters, only the replies they may read, a teen's @handle as @someone. */
const guestThreadShape = (q: Question, shown: Answer[]): Question => ({
  ...q, title: guestWords(q.title), body: guestWords(q.body), votedBy: {}, answerIds: shown.map((a) => a.id),
  acceptedAnswerId: shown.some((a) => a.id === q.acceptedAnswerId) ? q.acceptedAnswerId : undefined,
  poll: q.poll ? { options: q.poll.options.map(guestWords), counts: q.poll.counts } : undefined,
});

/** The replies a guest may read on these threads: each by someone shown, and every reply above it too. */
function guestAnswers(threadIds: ID[]): Answer[] {
  const ok = (a: Answer) => !a.removed && !a.hiddenByWords && guestShown(a.authorId);
  const kept = new Map<ID, Answer>();
  let grew = true;
  while (grew) {
    grew = false;
    for (const a of answers) {
      if (kept.has(a.id) || !threadIds.includes(a.questionId) || !ok(a)) continue;
      if (!a.parentAnswerId || kept.has(a.parentAnswerId)) { kept.set(a.id, a); grew = true; }
    }
  }
  return [...kept.values()].sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt)).slice(0, 200).map((a) => ({ ...a, body: guestWords(a.body), votedBy: {} }));
}

/** The guest feed from `before` on (older posts), newest first. Null when it could not be read, which is not the end of it. */
export async function fetchGuestFeedPage(before: string | null): Promise<GuestData | null> {
  if (supabase) return guestFeed(before, GUEST_PAGE);
  // (The auto-tester's clips too, ?clips=1: their files are its own server's, not https.)
  const all = [...demoClips().filter((p) => guestShown(p.authorId)), ...posts.filter(demoGuestPost)].filter((p) => !before || Date.parse(p.createdAt) < Date.parse(before))
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  const page = all.slice(0, GUEST_PAGE);
  return delay(clone({ ...guestPostsPage(page), more: all.length > GUEST_PAGE }));
}

/**
 * These posts as a guest sees them, each with up to 20 comments, by the
 * server's rule (guest_comment_ok): by someone shown, not taken down or
 * hidden, under a comment that passes (and is among those shown), and
 * answering one that passes.
 */
function guestPostsPage(page: Post[]): GuestData {
  const ids = new Set(page.map((p) => p.id));
  const fine = (c: Comment | undefined) => !!c && !c.removed && guestShown(c.authorId);
  const byId = new Map(comments.map((c) => [c.id, c]));
  const okComment = (c: Comment) => ids.has(c.postId) && fine(c) && !c.hiddenByWords
    && (!c.parentId || (fine(byId.get(c.parentId)) && !byId.get(c.parentId)?.hiddenByWords))
    && (!c.replyToId || fine(byId.get(c.replyToId)));
  const shown = page.flatMap((p) => {
    const newest = comments.filter((c) => c.postId === p.id && okComment(c))
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)).slice(0, 20).reverse();
    // A reply shows only with the comment it sits under (as guest_post_json): never under nothing.
    const tops = new Set(newest.filter((c) => !c.parentId).map((c) => c.id));
    return newest.filter((c) => !c.parentId || tops.has(c.parentId));
  });
  const shownIds = new Set(shown.map((c) => c.id));
  return {
    users: guestPeopleOf([...page.map((p) => p.authorId), ...shown.map((c) => c.authorId)]),
    posts: page.map((p) => guestPostShape(p, shown.filter((c) => c.postId === p.id).map((c) => c.id))),
    comments: shown.map((c) => ({ ...c, body: guestWords(c.body), likedBy: guestStandIns(c.likedBy.length), replyToId: c.replyToId && shownIds.has(c.replyToId) ? c.replyToId : undefined })),
    questions: [], answers: [], coaches: [],
  };
}

/** One post a shared link points to, as a guest sees it (guest_post); null when a guest may not see it. */
export async function fetchGuestPost(id: ID): Promise<GuestData | null> {
  if (supabase) return guestPostPage(id);
  const p = posts.find((x) => x.id === id);
  // The 90 days only limit the list: a post opened from its own link may be older.
  return delay(p && demoGuestOk(p) ? clone(guestPostsPage([p])) : null);
}

/** One thread and the replies a guest may read; null when a guest may not see it. */
export async function fetchGuestThread(id: ID): Promise<GuestData | null> {
  if (supabase) return guestThreadPage(id);
  const q = questions.find((x) => x.id === id);
  if (!q || q.removed || !guestShown(q.authorId)) return delay(null);
  const shown = guestAnswers([q.id]);
  return delay(clone({
    users: guestPeopleOf([q.authorId, ...shown.map((a) => a.authorId)]), posts: [], comments: [],
    questions: [guestThreadShape(q, shown)],
    answers: shown, coaches: [],
  }));
}

/* ------------------------------- Coach memory ------------------------------ */

export interface CoachMemory {
  summary: string;
  exchanges: { role: 'user' | 'coach'; body: string; topic?: string; created_at?: string }[];
  updatedAt: string | null;
  /** Messages left today under the daily cap. */
  remaining: number;
}

const DAILY_CAP = 20;

/** What the coach has kept about the signed-in player. Empty when not signed in or not configured. */
export async function fetchCoachMemory(): Promise<CoachMemory> {
  const blank: CoachMemory = { summary: '', exchanges: [], updatedAt: null, remaining: DAILY_CAP };
  if (!supabase) return blank;
  const { data: auth } = await supabase.auth.getUser();
  const me = auth.user?.id;
  if (!me) return blank;
  const today = new Date().toISOString().slice(0, 10);
  const [memory, usage] = await Promise.all([
    supabase.from('coach_memory').select('summary, exchanges, updated_at').eq('user_id', me).maybeSingle(),
    supabase.from('coach_usage').select('messages').eq('user_id', me).eq('day', today).maybeSingle(),
  ]);
  return {
    summary: memory.data?.summary ?? '',
    exchanges: (memory.data?.exchanges as CoachMemory['exchanges']) ?? [],
    updatedAt: memory.data?.updated_at ?? null,
    remaining: Math.max(0, DAILY_CAP - (usage.data?.messages ?? 0)),
  };
}

export async function clearCoachMemory(): Promise<void> {
  if (!supabase) return;
  const { data: auth } = await supabase.auth.getUser();
  const me = auth.user?.id;
  if (!me) return;
  const { error } = await supabase.from('coach_memory').delete().eq('user_id', me);
  if (error) throw new Error(error.message);
}

export async function signIn(handle: string): Promise<User> {
  const match = users.find((u) => u.handle.toLowerCase() === handle.trim().toLowerCase());
  if (!match) {
    await delay(null, 400);
    throw new Error(`No account for "${handle}". Try "you" for the demo account.`);
  }
  return delay(clone(match), 500);
}

/** A human coach the AI coach may suggest, when one would help more than another message. */
export interface CoachOption { id: ID; name: string; specialties: string[]; fromCents: number }
export interface AiCoachReply {
  reply: string;
  /** Questions left today; the coach answers 20 a day. */
  remaining?: number;
  /** A suggestion to take this to a human coach. */
  handoff?: { id: string | null; coachId: ID; reason: string; line: string } | null;
}

/**
 * The AI coach. On a real account this goes through the `ai-coach` Edge
 * Function, which holds the model key, remembers earlier conversations, and
 * calls Claude with the player's profile as context. The demo build answers
 * with a short stand-in instead. Throws with a plain line when it cannot answer.
 */
export async function askAiCoach(prompt: string, context: string, coaches: CoachOption[] = [], live = true): Promise<AiCoachReply> {
  const trimmed = prompt.trim();
  if (!trimmed) return { reply: 'Ask me anything about your game and I will work from your profile and this week’s plan.' };
  if (supabase && live) {
    const { data, error } = await supabase.functions.invoke<AiCoachReply & { error?: string; capped?: boolean }>('ai-coach', {
      body: { mode: 'chat', prompt: trimmed, context, coaches },
    });
    if (data?.capped) throw new Error('That is all 20 questions for today. The coach is back tomorrow.');
    if (error || !data?.reply) throw new Error(data?.error ?? 'The coach is unavailable right now. Try again in a minute.');
    return data;
  }
  await delay(null, 700);
  return {
    reply: [
      'Start from what your last two weeks actually show, not how you feel today.',
      'Change one thing at a time, so you can tell what worked.',
      'If it touches an injury note on your profile, cap the volume before you change the technique.',
      '',
      '(This is the demo, so this is a sample answer. On a real account the coach answers from your profile.)',
    ].join('\n'),
    remaining: DAILY_CAP,
  };
}

/** What the coach sends back for a week, before the app gives it ids. */
interface RawPlan {
  headline: string; summary: string; focusAreas: string[]; cautions: string[];
  days: { label: string; restDay: boolean; blocks: { title: string; kind: TrainingBlockKind; minutes: number; detail: string[]; rationale: string }[] }[];
}

/**
 * This week's plan, written by the coach and kept for the week. A new one is
 * written when the profile changes (up to three times a week); otherwise the
 * same week comes back instantly. Null when it cannot be written.
 */
export async function fetchAiPlan(context: string, profileHash: string): Promise<TrainingPlan | null> {
  if (!supabase) return null;
  const monday = new Date();
  monday.setHours(0, 0, 0, 0);
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  const { data, error } = await supabase.functions.invoke<{ plan?: RawPlan; weekOf?: string; error?: string }>('ai-coach', {
    // This phone's own Monday: by the server's clock (UTC) the week turns on Sunday evening in the US.
    body: { mode: 'plan', context, profileHash, week: localDay(monday) },
  });
  if (error || !data?.plan?.days?.length) return null;
  const raw = data.plan;
  // The week it was written for, when the server says; this phone's week otherwise.
  const week = data.weekOf && /^\d{4}-\d{2}-\d{2}$/.test(data.weekOf) ? new Date(`${data.weekOf}T00:00:00`) : monday;
  return {
    id: `ai-${profileHash}`,
    generatedAt: new Date().toISOString(),
    weekOf: week.toISOString(),
    headline: raw.headline,
    summary: raw.summary,
    focusAreas: raw.focusAreas ?? [],
    cautions: raw.cautions ?? [],
    days: raw.days.map((day, dayIndex) => ({
      id: `ai-d${dayIndex}`,
      dayIndex,
      label: day.label,
      restDay: day.restDay,
      blocks: (day.blocks ?? []).map((b, i) => ({ ...b, id: `ai-d${dayIndex}-b${i}` })),
    })),
  };
}

/* ------------------------------- How you found us (migration 166, Oct 18) */

/**
 * The demo's stand-in for set_found_via: the answer is kept in memory for
 * this visit only (nothing is sent anywhere), with the server's own rule
 * that only the six answers are taken.
 */
let demoFoundVia: FoundVia | null = null;
const FOUND_VIA_IDS: FoundVia[] = ['instagram', 'tiktok', 'facebook', 'friend', 'app_store', 'other'];
export async function setFoundVia(choice: FoundVia | null): Promise<boolean> {
  await delay(null, 120);
  if (choice !== null && !FOUND_VIA_IDS.includes(choice)) return false;
  demoFoundVia = choice;
  return true;
}
/** What the demo account answered this visit, if anything (the demo Links page adds it to its sample). */
export const demoFoundViaAnswer = () => demoFoundVia;

/* ------------- "Nice hit. Add a photo to your session." (246) -------------- */

/**
 * Tells the server this phone runs a version that has a post's photos page (app/post-photos), so the one alert a
 * session with no photo gets may go to this account (migration 246 sends it only to accounts marked this way: an older
 * version, as the App Store's build 31, could not open the page). Once is enough; asking again changes nothing. Best
 * effort: a database a migration behind, offline, or the demo, and nothing happens.
 */
export async function markAddPhotoReady(): Promise<void> {
  if (!supabase) return;
  try {
    await supabase.rpc('add_photo_ready');
  } catch {
    /* best effort */
  }
}

/* ------------------- "Show your tennis to friends?" (200) ------------------- */

/**
 * Tells the server this phone runs a version that has "Show your tennis to
 * friends?" (app/auto-log-ask), so its one phone alert may go to this
 * account (migration 200 sends it only to accounts marked this way: an older
 * version, as the store's build 22, could not show the card the alert opens).
 * Once is enough; asking again changes nothing. Best effort: a database a
 * migration behind, offline, or the demo, and nothing happens.
 */
export async function markAutoLogAskReady(): Promise<void> {
  if (!supabase) return;
  try {
    await supabase.rpc('auto_log_ask_ready');
  } catch {
    /* best effort */
  }
}

/* ------------------------------------------------------- Shop (243) -------------------------------------------------------- */

/**
 * The demo's own asks for the Shop, read as the app opens (signing in moves to another page) and kept for the
 * visit: ?merch=none (no pieces: the ☰ row and the page gone) and ?merchimg=<a folder on this machine> (the mockups
 * drawn from there, for pictures of the page). Never with a database.
 */
function demoMerchAsk(): { none: boolean; pictures: string | null } {
  const plain = { none: false, pictures: null };
  if (supabase) return plain;
  try {
    if (typeof window === 'undefined' || !window.location || !window.sessionStorage) return plain;
    const asked = new URLSearchParams(window.location.search);
    if (asked.get('merch') === 'none') window.sessionStorage.setItem('courtside-demo-merch', 'none');
    const img = asked.get('merchimg');
    if (img && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//.test(img)) window.sessionStorage.setItem('courtside-demo-merchimg', img);
    return { none: window.sessionStorage.getItem('courtside-demo-merch') === 'none', pictures: window.sessionStorage.getItem('courtside-demo-merchimg') };
  } catch {
    return plain;
  }
}
demoMerchAsk();

/**
 * The Shop's pieces (Dec 17, owner: "Can we make a merch section in our store" … "Do A for now"; Dec 18: "Put the shop
 * in the app"): the rows of merch_items (migration 243; anyone signed in reads them, only admins change them), in
 * their own order. [] when there are none, or on a database a migration behind: the page and its ☰ row then stay
 * away. Null when it could not be asked (offline): the last answer is kept.
 *
 * The demo answers with the live store's nine pieces (mock/merch), or none with ?merch=none (demoMerchAsk).
 */
export async function fetchMerch(): Promise<MerchItem[] | null> {
  if (supabase) {
    const { data, error } = await supabase
      .from('merch_items')
      // Every column, so a database before migration 252 (no image_urls yet) answers as well as one after it.
      .select('*')
      .order('sort', { ascending: true })
      .order('id', { ascending: true })
      .limit(60);
    // No such table yet (PostgREST's PGRST205, Postgres's 42P01): a database a migration behind, so no Shop.
    if (error) return error.code === 'PGRST205' || error.code === '42P01' || /could not find the table|relation .* does not exist/i.test(error.message ?? '') ? [] : null;
    return parseMerch(data);
  }
  const { none, pictures } = demoMerchAsk();
  if (none) return delay([]);
  return delay(DEMO_MERCH.map(({ picture, ...item }) => ({ ...item, sizes: demoSizes[item.id] ?? (item.name === 'Cap' ? ['One size'] : ['S', 'M', 'L', 'XL']), imageUrl: pictures ? `${pictures.replace(/\/$/, '')}/${picture}.jpg` : undefined })));
}

/* ------------------------------------------- Codes in the Shop (282), demo only ------------------------------------------- */

/**
 * The demo's codes: off unless the address said ?shopcodes=1 (kept for the visit), as the real ones start. The amounts
 * are made up so the pages can be looked at; the real ones are the owner's to set.
 */
function demoShopCodes(): boolean {
  try {
    if (supabase || typeof window === 'undefined' || !window.sessionStorage) return false;
    const asked = new URLSearchParams(window.location.search).get('shopcodes');
    if (asked) window.sessionStorage.setItem('courtside-demo-shopcodes', asked);
    return window.sessionStorage.getItem('courtside-demo-shopcodes') === '1';
  } catch { return false; }
}
const demoSizes: Record<string, string[]> = {};
const demoHoursAgo = (h: number) => new Date(Date.now() - h * 3_600_000).toISOString();
let demoShop: ShopAdmin = {
  settings: demoShopCodes() ? { who: 'everyone', discountPercent: 10, cutPercent: 10, cutFixedCents: 200, shippingCents: 500 } : { who: 'off', discountPercent: 10, cutPercent: 10, cutFixedCents: 200, shippingCents: null },
  orders: demoShopCodes() ? [
    { id: 'demo-shop-1', item: 'Hoodie', colour: 'Cream', size: 'M', code: 'sample', listCents: 6900, priceCents: 6210, shippingCents: 500, totalCents: 6710, cutCents: 821, live: true, paidAt: demoHoursAgo(3), buyer: 'sample_buyer', affiliate: 'sample_partner' },
    { id: 'demo-shop-2', item: 'Cap', colour: 'Green', size: 'One size', code: 'sample', listCents: 3100, priceCents: 2790, shippingCents: 500, totalCents: 3290, cutCents: 479, live: true, paidAt: demoHoursAgo(50), placedAt: demoHoursAgo(44), buyer: 'sample_buyer_2', affiliate: 'sample_partner' },
  ] : [],
  affiliates: demoShopCodes() ? [{ id: 'demo-partner', handle: 'sample_partner', name: 'Sample Partner', sold: 2, earnedCents: 1300, paidCents: 0, owedCents: 1300 }] : [],
};

export async function fetchShopDeal(): Promise<ShopDeal> {
  const s = demoShop.settings;
  return delay(s.who !== 'off' && s.discountPercent ? { on: true, discountPercent: s.discountPercent, shippingCents: s.shippingCents ?? 0 } : { on: false });
}
export async function checkShopCode(code: string): Promise<ShopCode | { error: string }> {
  const typed = code.trim().toLowerCase().replace(/^@/, '');
  return delay(typed === 'sample' ? { code: 'sample', name: 'Sample Partner', discountPercent: demoShop.settings.discountPercent ?? 0 } : { error: 'not-found' });
}
export async function fetchMyShopSales(me: ID): Promise<ShopSales | null> {
  const s = demoShop.settings;
  if (!DEMO_AFFILIATES.has(me) || demoNotAffiliate() || s.who === 'off') return delay(null);
  return delay({ on: true, sold: 2, earnedCents: 1300, paidCents: 0, owedCents: 1300, discountPercent: s.discountPercent ?? undefined, cutPercent: s.cutPercent ?? undefined, cutFixedCents: s.cutFixedCents });
}
export async function fetchShopAdmin(): Promise<ShopAdmin> { return delay(demoShop); }
export async function saveShopSettings(settings: ShopSettings): Promise<void> { demoShop = { ...demoShop, settings }; }
export async function saveMerchSizes(itemId: string, sizes: string[]): Promise<void> { demoSizes[itemId] = sizes; }
export async function markShopOrderPlaced(id: ID, placed: boolean): Promise<void> {
  demoShop = { ...demoShop, orders: demoShop.orders.map((o) => (o.id === id ? { ...o, placedAt: placed ? new Date().toISOString() : undefined } : o)) };
}
export async function markShopCutPaid(id: ID, cents: number): Promise<void> {
  demoShop = { ...demoShop, affiliates: demoShop.affiliates.map((a) => (a.id === id ? { ...a, paidCents: a.paidCents + cents, owedCents: a.owedCents - cents } : a)) };
}
