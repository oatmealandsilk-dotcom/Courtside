import React, {
  createContext,
  createElement,
  startTransition,
  use,
  useCallback,
  useContext,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
  type Context,
  type ReactNode,
} from 'react';
import { AppState as DeviceState, Platform } from 'react-native';
import { randomUUID } from 'expo-crypto';
import { router } from 'expo-router';
import { setPressV2Admin, tapFastOn } from '@/features/navigation/pressV2';
import { demoMatches } from '@/features/contacts/demoContacts';
import { setQuickStartAdmin } from '@/features/feed/quickStart';
import { setMoveInAdmin } from '@/features/motion/moveIn';
import { computeStats, localDay, publicStreak, streakAtRisk } from '@/features/practice/stats';
import { streakSeen } from '@/features/practice/streakFlame';
import { planStreakReminder } from '@/features/practice/reminder';
import { clearPlanReminders } from '@/features/aiCoach/planReminder';
import { isMapCourtId } from '@/features/places/courtName';
import { TERMS_VERSION } from '@/lib/legal';

import { fetchBootstrap, fetchGuestFeedPage, fetchGuestHome, fetchGuestPost, fetchGuestThread, fetchGuestThreads, searchPosts as apiSearchPosts, signIn as apiSignIn, type Bootstrap, type GuestData } from '@/data/api';
import { askedPost, openJoinSheet, type AskedPost } from '@/features/guest/joinAsk';
import { setGuestStatus } from '@/features/guest/guestStatus';
import { noteCampaignSignup } from '@/features/guest/campaign';
import * as demoApi from '@/data/api';
import { cityBoardOn } from '@/features/cityBoard/flag';
import { BLOCKED_WORDS_NOTE, CHAT_PHOTO_UNREADABLE, REVIEW_NOTE_MAX, UPLOAD_LIMIT_REACHED, auth as remoteAuth, fetchRemote, isLocalMedia, ratingGateIsLive, onWordsRefused, queueFeedSignal, SUSPENDED_WORDS, remote, uploadChatPhoto, uploadFirstFrame, uploadMedia, emptyProfile, FIRST_COACH_QUESTIONS, FIRST_NOTES, FIRST_THREADS, FIRST_TIPS, LIGHT_THREADS, isStandIn, type AccountInfo, type GroupRefusal, type AdminReport, type ModerationResult, type ReviewAskResult, type ReportedChat, type ReportedItem, type ReportedItemKind, type ReportEvidence, type FeedSignal, type SiteFeedback, type WaitlistEntry, type BetaInviteStatus, type FirstDayStats, type FirstMove, type NewPlayer, type PinnedQuestion, type HandleStatus, type InviteCodeResult, type InviteMatch, type InvitePreview, type LoadedData, type MyInviter, type RemoteData, type UserState, standInName } from '@/data/remote';
import { clearCardShots, dropPeopleShots, forgetPlaces } from '@/components/map/cardShot';
import { useToday } from '@/components/tennis/month/useDays';
import { clearSnapshot, markSnapshotOpened, markSnapshotOpening, readMapCopy, readSnapshot, saveMapCopy, saveSnapshot, snapshotFailedBefore } from '@/data/snapshot';
import { comingBack } from '@/store/comingBack';
import { Doing, SENT_AGAIN_MS, coachThreadOver, copiedDrafts, filedHere, heldNow, keepDoneHere, postsOver, settleCopied, type Held } from '@/store/sinceLoad';
import { forgetAccount, listSavedAccounts, rememberAccount, type SavedAccount } from '@/features/accounts/savedAccounts';
import { isAuthRetryableFetchError, type AuthChangeEvent, type Session as AuthSession } from '@supabase/supabase-js';
import { cameWithLogin, gaveUpWaiting, isSupabaseConfigured, loginFromElsewhere, loginNotKept, onSuspended, READ_LIMIT_MS, storedLoginId, supabase, takeLoginOff, takeLoginOver } from '@/lib/supabase';
import { readCopyOf, takeOpeningReads } from '@/lib/openingReads';
import { markMessagesOpened } from '@/features/messaging/readReceipts';
import { GROUP_CAP, MAX_PINNED_CHATS, chatLockNote, eventText, findDirectChat, groupName, isDirectChat, isGroupAdmin, isGroupChat, named } from '@/features/messages/groupRules';
import { heardMessage, heardUnsent } from '@/features/messages/incoming';
import { isChatInFront } from '@/features/messages/chatInFront';
import { nextMuteEnd, withoutPastMutes } from '@/features/messages/mute';
import { MAX_CHAT_PHOTOS, chatPhotoLinksOf, clearSendProgress, keepLocalCopy, setSendProgress } from '@/features/messages/chatPhotos';
import { readReceiptPreference, saveReceiptPreference } from '@/features/messaging/preferences';
import { connectProvider, disconnectProvider, withCatalog } from '@/lib/integrations';
import { appleHealthAvailable, connectAppleHealth, readAppleHealth, readAppleNutrition } from '@/features/health/appleHealth';
import { isTracker, tennisFlags, TRACKERS } from '@/features/activity/flags';
import { estimatedMaxHr } from '@/features/activity/appleZones';
import { checkForTennis, fillAppleZones, reportFromAlert, reportOf } from '@/features/activity/check';
import { pickSource } from '@/features/activity/recent';
import { isTennisActivity, workoutLine, workoutName } from '@/features/activity/workouts';
import { activityDay, detectedNote, sessionOnly } from '@/features/activity/format';
import { DISCOVER } from '@/features/community/communityMapLook';
import { isOwnAutoPostOf, seenByLine, shownTo } from '@/features/activity/autoLogSharing';
import { FOLD_OVER, allTennis as allTennisFound, foundBursts, foundLine, foundTitle } from '@/features/activity/found';
import { mergePast, readOneWithHeartRate, readPastHealth, type PastWorkout } from '@/features/activity/pastWorkouts';
import { loadHealthChoice, loggedNumbers, postShare, reshare, sameShare, shareWithZones } from '@/features/activity/healthShare';
import { canSetLength, statsWithLength, withLength } from '@/features/activity/sessionLength';
import { keptAvgHr, keptKcal } from '@/features/activity/manualStats';
import { OPPONENT_MAX, REFUSALS, andList, maxTagsFor, canTagKind, firstName, isActive, isTaggedIn, localRefusal, mirrorCopy, nameFor, patchWith, reconcileWith, refusalWords, roleOn, tagsOnSession, withEntry, withOnNewPost } from '@/features/activity/sessionTags';
import { duration } from '@/lib/format';
import { sayNobodyInvited } from '@/features/invite/nobodyInvited';
import { forgetReferrer, forgetTyped, handleFromText, isTrackedCode, isWaitlistCode, peekReferrer, peekTyped } from '@/features/invite/referral';
import { groupCodeIn } from '@/lib/shareLink';
import { cleanHitNote, youAreUp, type HitNoteSaved } from '@/features/players/hitNote';
import { asHitMiles, endOfToday, isOpenToHit } from '@/features/players/openToHit';
import { freeTill, lastDayFromToday } from '@/features/hits/freeTimes';
import { proofLinkKept, proofLinkOk, shownUnverified, withClaim } from '@/features/players/ratingProof';
import { pickNutritionExport } from '@/features/health/cronometer';
import { knownCityNear } from '@/data/locations';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { appleWouldAsk, getPosition, heldSpot, isRoughFix, isVeryRoughFix, preciseHow, recentPosition, type HeldSpot } from '@/lib/geo';
import { simCheckIn, simFeedPage, simLog, simThreadFetch } from '@/lib/simDriver';
import { checkInEnds, liveCheckIn } from '@/features/players/checkIn';
import { withFriendEnd } from '@/features/players/friendUp';
import { shrinkPhoto } from '@/features/compose/shrinkPhoto';
import { smallCoverOf } from '@/lib/smallCover';
import { looksEmpty } from '@/lib/looksEmpty';
import { forgetUnsentOf } from '@/features/navigation/writing';
import { mediaFields, type PostMediaChange, type PostMediaFields } from '@/features/posts/postMedia';
import { carouselFor, carouselWithVideos } from '@/features/compose/carousel';
import { canBeFeatured } from '@/features/compose/featuring';
import * as haptics from '@/lib/haptics';
import type { VoiceRecording } from '@/features/voice/useVoiceRecorder';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import * as toast from '@/lib/toast';
import { anyUploading, cancelUpload, endSaving, filesStillHere, finishUpload, holdQuietUpload, offersTrim, setUploadProgress, showFailed, simulateUpload, sinceLastPost, startSaving, startUpload, subscribeUploads, waitingToRetry } from '@/lib/uploads';
import { requestFeedRefresh } from '@/features/feed/feedBus';
import { loadFeedScores, scoresFor } from '@/features/feed/feedScores';
import { demotedPosts, markDemoted } from '@/features/feed/demoted';
import { blockDevice, groupFor, isDeviceBlocked, rememberAnswered, yearsOld, type AgeGroup } from '@/features/age/ageCheck';
import { knownOpen, notKnownAdult, type AgeSource, type Openness, type OpennessMap } from '@/features/players/age';
import type { TeenMap } from '@/features/players/mapPrivacy';
import type { DayOneAnswer } from '@/features/dayOne/dayOne';
import { placeFor, positionFor, townWithSpot } from '@/features/players/positions';
import { markFirstMoveDone } from '@/features/onboarding/firstMoveDone';
import { forgetSetupUnsaved, keepSetupUnsaved, readSetupUnsaved } from '@/features/onboarding/setupUnsaved';
import { partsToPutBack, serverHad } from '@/features/profile/unsavedParts';
import { clearUnsavedWords, keepUnsavedWords } from '@/features/profile/unsavedWords';
import { forgetSetupKept } from '@/features/onboarding/setupKept';
import { sayWhy, show as showToast } from '@/lib/toast';
import { onPageChange, pageInFront } from '@/lib/goBack';
import { keepHeld } from '@/features/notifications/held';
import { byId, byPlayer } from './byId';
import { sameList, useSame, useSteady, useSteadyRows } from './same';
import { NO_TIES, sameTies, tiesOf, type Ties } from '@/features/people/ties';
import { popUp } from '@/features/notifications/whereTo';
import { phoneZone, type MyRepeat } from '@/features/hits/repeat';
import { hitPlayed, opensAtFor, savedUntilFor } from '@/features/hits/audience';
import { canEditHit, changedWords, tellsPlayers, withChanges, type HitChanges } from '@/features/hits/editHit';
import { isFlexibleHit, isFlexiblePlace } from '@/features/hits/flexible';
import { editedSince, editInTurn, editSetsOff, editUnderWay, keepUnsavedEdit, sendingEdit } from '@/features/posts/unsavedEdit';
import { keepUnsentThread } from '@/features/community/unsentThread';
import { holdCoachQuestionWhileUploading, keepUnsentCoachQuestion, releaseCoachQuestion } from '@/features/coaching/unsentQuestion';
import { COACHES_FIRST } from '@/features/coaching/coachesFirst/switch';
import { forgetPushToken, registerForPush } from '@/features/push/push';
import { stopCourtDetect } from '@/features/places/courtDetect';
import { ALERTS_WHY, askForAlertsAt } from '@/features/push/alertsWhy';
import { stopWorkoutWatch } from '@/features/health/workoutWatch';
import { framesAt } from '@/features/compose/frames';
import { newCover } from '@/features/compose/firstFrame';
import { crashScreen, noteStep, replaceStep, reportError } from '@/lib/crashReporting';
import { noteAppOpen } from '@/features/usage/appOpens';
import { noteTimeZone } from '@/features/recap/timeZone';
import { lastWeekStart } from '@/features/recap/recap';
import { warmRecapAway } from '@/features/recap/recapAway';
import { learned as learnedTip } from '@/features/tips/tips';
import { demoHitNotes } from '@/data/mock/presence';
import { emptyCourtLife, useCourtLife, type CourtLifeActions, type CourtLifeState } from '@/store/courtLife';
import { forgetLinkPreviews } from '@/features/messages/linkPreview';
import { groupInviteText } from '@/features/groups/inviteMessage';
import { KIND_WORD } from '@/features/moderation/reasons';
import { emptyLessons, useLessons, type LessonsActions, type LessonsState } from '@/store/lessons';
import { DEMO_GROUP_CODE, emptyFeedGroups, groupChatSentence, useFeedGroups, type FeedGroupsActions, type FeedGroupsState } from '@/store/feedGroups';
import { emptyLiveSession, useLiveSession, type LiveSessionActions, type LiveSessionState } from '@/store/liveSession';
import { emptyHitPlays, useHitPlays, type HitPlaysActions, type HitPlaysState } from '@/store/hitPlays';
import type {
  DailyHealth,
  DetectedActivity,
  IntegrationProvider,
  Answer,
  Coach,
  CoachApplication,
  RatingCheckEntry,
  CoachingRequest,
  CoachQuestion,
  CoachReply,
  CoachResult,
  CoachService,
  CoachReview,
  CoachSpecialty,
  Comment,
  Conversation,
  ID,
  Integration,
  MatchResult,
  Message,
  Notification,
  NotificationTarget,
  PaymentKind,
  PaymentMethod,
  Post,
  PostKind,
  Question,
  QuestionTopic,
  SavedItems,
  SessionDetail,
  PracticeSession,
  SessionPlayer,
  SessionTag,
  SessionTagRefusal,
  LastSeen,
  MapVisibility,
  AutoLogAudience,
  HitRequest,
  ChatEvent,
  ChatPhoto,
  ShareItem,
  Story,
  User,
  PlayerProfile,
  RewardPick,
  RewardPickInput,
  MediaCrop, Tip, TaggedCourt, TrackerId, Invitee, AffiliateStats, ReferralCandidate, ReferralClaimResult, ReferralAnswerResult, AdminReferralRow, AffiliatePointsMonth, ContactMatch, HealthShareKey, HeadToHead, PartnerStreak, CourtKings, CityBoard, CityPage, CourtSurfaceAnswer, FlybyPerson, FriendStreak, MatchSet, Removed, RemovedItem, DemotedPost, DemoteResult, ReviewRequest, ReviewStatus, TakedownKind, TakedownReason, TournamentEntry, HiddenWords, HiddenWordsKind, FoundVia, FreeTimes } from '@/data/types';
import { notePlayerSurface } from '@/features/players/courts';
import type { VotedSurface } from '@/features/places/courtSurface';
import { HIDDEN_WORDS_MAX, HIDDEN_WORD_LENGTH, cleanWords, defaultHiddenWords } from '@/features/hiddenWords/hiddenWords';
import { keepAsks } from '@/features/navigation/askAhead';
import { canScore, scoreNotKept, setsWinner } from '@/features/activity/score';
import { seenWords } from '@/features/players/mapPeople';
import { hashtagsIn } from '@/features/feed/tags';
import { shownName } from '@/features/people/shownName';
import { cutWords, shorten } from '@/lib/cutWords';
import { handlesIn } from '@/lib/mentions';

/** The crash note's step once a post has landed (see addPost). */
const POST_LANDED_STEP = 'post saved, Home moving it to the top';

interface NewStoryInput {
  imageUrl?: string;
  videoUrl?: string;
  thumbnailUrl?: string;
  mediaLabel?: string;
  caption?: string;
}

interface NewPostInput {
  kind: PostKind;
  /** Shared to one group you are in, not everyone (migration 67). */
  groupId?: ID;
  /** Where it was, if they said. */
  location?: string;
  /** The court it was played on, picked from the map's courts. */
  court?: TaggedCourt;
  /** Off when the author would rather CourtSide did not feature it. */
  featureOk?: boolean;
  /** People tagged in it; each gets a notification. */
  taggedUserIds?: ID[];
  orientation?: 'portrait' | 'landscape';
  trimStart?: number;
  trimEnd?: number;
  crop?: MediaCrop;
  muted?: boolean;
  speed?: number;
  volume?: number;
  body: string;
  tags: string[];
  match?: MatchResult;
  session?: SessionDetail;
  mediaLabel?: string;
  imageUrl?: string;
  /** A carousel's photos in order, the cover (imageUrl) first: a plain post's or, since Dec 14, a session post's. Never a clip's. */
  imageUrls?: string[];
  /** A mixed carousel's videos, one per imageUrls page, '' for a photo (migration 256); never with videoUrl. */
  slideVideos?: string[];
  videoUrl?: string;
  thumbnailUrl?: string;
  /** Where the clip starts, in seconds, when its cover is another moment: its first frame goes up beside the cover (features/compose/firstFrame). */
  firstFrameAt?: number;
}

/** How a post goes up; kept with one that failed, for its second try. */
interface SendOptions { quiet?: boolean; firstFrameAt?: number }

interface NewCoachQuestionInput {
  title: string;
  body: string;
  specialty: CoachSpecialty;
  videoUrl?: string;
  mediaLabel?: string;
  /** How long the clip runs, when it is known: goes into the name of the picture sent with it (lib/clipStill). */
  clipSeconds?: number;
}


/** Said when the day's limit of new people to message is used up (migration 109). */
const LIMIT_NOTE = 'You have messaged a lot of new people today. Try again tomorrow.';
/** Why a comment, a reply or a coach's answer did not post when what it was under is gone or closed to you (remote's 'gone'). */
const NOT_OPEN_NOW = 'This isn’t open to you anymore.';
export type CoachApplicationInput = Omit<CoachApplication, 'id' | 'userId' | 'status' | 'createdAt'>;

/**
 * How putting people in a group went: in (with the group's id), or why not.
 * 'teen': someone not known to be an adult does not follow you; 'blocked':
 * a block between someone being added and someone else in it; 'full': past
 * GROUP_CAP people; 'failed': anything else (no connection, say). `who` is
 * the people it was about when the app can tell (the server never says): for
 * 'teen', the picked people who don't follow you, re-checked just now; for
 * 'blocked', the one person being added. Empty when it can't tell.
 */
export type GroupOutcome = { ok: true; id: ID } | { ok: false; why: 'teen' | 'blocked' | 'full' | 'words' | 'linked' | 'failed'; who: ID[] };

interface NewQuestionInput {
  title: string;
  body: string;
  topic: QuestionTopic;
  tags: string[];
  /** 2 to 4 poll options, when the thread asks the room to vote. */
  poll?: string[];
  /** A photo or video from this device (migration 255): uploaded before the thread is saved. */
  media?: Question['media'];
}

/**
 * Files a notification, unless you caused it yourself — nobody wants to be told
 * they liked their own post. Pure, so it composes inside a setState updater.
 */
/** Everyone written as @handle in a text is told, once each — never the writer, never someone already told (one person, or several). */
function notifyMentions(state: AppState, text: string, actorId: ID, targetId: ID, targetKind: NotificationTarget, alreadyTold?: ID | (ID | undefined)[]): AppState {
  const told = new Set(Array.isArray(alreadyTold) ? alreadyTold : [alreadyTold]);
  let next = state;
  for (const handle of handlesIn(text)) {
    const who = state.users.find((u) => u.handle.toLowerCase() === handle);
    if (!who || who.id === actorId || told.has(who.id)) continue;
    next = withNotification(next, { userId: who.id, actorId, kind: 'tag', targetId, targetKind, preview: snippet(text) });
  }
  return next;
}

function withNotification(
  state: AppState,
  entry: {
    userId: ID;
    actorId: ID;
    kind: Notification['kind'];
    targetId: ID;
    targetKind: NotificationTarget;
    preview?: string;
  },
  /** A row from yourself to yourself: a tracker's session waiting to be logged ("Tennis detected"), as the server files it. */
  opts: { toSelf?: boolean } = {},
): AppState {
  if (!entry.userId || (entry.userId === entry.actorId && !opts.toSelf)) return state;
  const notification: Notification = {
    ...entry,
    id: nextId('n'),
    createdAt: new Date().toISOString(),
    read: false,
  };
  filedHere.add(notification.id);
  return { ...state, notifications: [notification, ...state.notifications] };
}

/**
 * The moment something of yours goes live: a heavier buzz, a banner from the
 * top, and a line in your notifications so the record of it survives the
 * banner. This is the one notification that is allowed to be from yourself.
 */
function celebratePosted(
  state: AppState,
  entry: { userId: ID; targetId: ID; targetKind: NotificationTarget; preview: string; title: string; body: string; href: string; icon: string; quiet?: boolean },
): AppState {
  haptics.reward();
  // The posting strip has already said it landed; no banner on top of that.
  if (!entry.quiet) toast.show({ title: entry.title, body: entry.body, href: entry.href, icon: entry.icon });
  const notification: Notification = {
    id: nextId('n'),
    userId: entry.userId,
    actorId: entry.userId,
    kind: 'posted',
    targetId: entry.targetId,
    targetKind: entry.targetKind,
    preview: entry.preview,
    createdAt: new Date().toISOString(),
    read: false,
  };
  filedHere.add(notification.id);
  return { ...state, notifications: [notification, ...state.notifications] };
}

/** First line of a body, trimmed to something that fits one row. */
const snippet = (text: string, max = 80): string => shorten(text, max);

/** What a double tap leaves, remembered on this device. */
const DEFAULT_REACTION_KEY = 'courtside-default-reaction';
/** At start: a browser has it at once; a phone reads it a moment later (see the effect in the provider). */
function readDefaultReaction(): string {
  try {
    if (Platform.OS !== 'web') return '❤️';
    return localStorage.getItem(DEFAULT_REACTION_KEY) || '❤️';
  } catch {
    return '❤️';
  }
}

/** Demo wallet. A real build gets these from the payment provider. */
const STARTER_PAYMENTS: PaymentMethod[] = [
  { id: 'pm-visa', kind: 'card', label: 'Visa', detail: '•••• 4242 · exp 09/28' },
  { id: 'pm-apple', kind: 'apple-pay', label: 'Apple Pay' },
];

function readFlag(key: string): boolean {
  try {
    return Platform.OS === 'web' && localStorage.getItem(key) === 'on';
  } catch {
    return false;
  }
}

/**
 * Whether you have ever chosen Location on or off. The browser knows at once;
 * the phone reads it a moment after start (null until then). Storage that
 * cannot be read counts as chosen, so it never sets off an ask by itself.
 */
function readAsked(key: string): boolean | null {
  if (Platform.OS !== 'web') return null;
  try {
    return localStorage.getItem(key) !== null;
  } catch {
    return true;
  }
}

/**
 * The phone's own Location switch (courts near you, where the map opens; never
 * shared), and whose it is (Oct 28, owner: "Middle"): the account that turned it
 * on here. The same account signing back in finds it on; a different account
 * signing in on this device starts with it off. Turned on while signed out (or
 * left on by an older version, which kept no owner): the first account in takes it.
 */
const LOCATION_KEY = 'courtside-location';
const LOCATION_OWNER_KEY = 'courtside-location-owner';
function rememberLocation(on: boolean, owner: ID | null) {
  try {
    if (Platform.OS === 'web') {
      localStorage.setItem(LOCATION_KEY, on ? 'on' : 'off');
      if (on && owner) localStorage.setItem(LOCATION_OWNER_KEY, owner);
      else if (on) localStorage.removeItem(LOCATION_OWNER_KEY);
    } else if (on && owner) {
      void AsyncStorage.multiSet([[LOCATION_KEY, 'on'], [LOCATION_OWNER_KEY, owner]]).catch(() => {});
    } else {
      void AsyncStorage.setItem(LOCATION_KEY, on ? 'on' : 'off').catch(() => {});
      if (on) void AsyncStorage.removeItem(LOCATION_OWNER_KEY).catch(() => {});
    }
  } catch {}
}
/** A different account signed in: the switch goes off here, and is nobody's until it is turned on again. */
function forgetLocationOwner() {
  try {
    if (Platform.OS === 'web') { localStorage.setItem(LOCATION_KEY, 'off'); localStorage.removeItem(LOCATION_OWNER_KEY); }
    else void AsyncStorage.setItem(LOCATION_KEY, 'off').then(() => AsyncStorage.removeItem(LOCATION_OWNER_KEY)).catch(() => {});
  } catch {}
}
/** The switch as this device keeps it ('on', 'off', or null: never chosen) and its owner. Throws when storage cannot be read. */
async function readLocation(): Promise<{ flag: string | null; owner: string | null }> {
  if (Platform.OS === 'web') return { flag: localStorage.getItem(LOCATION_KEY), owner: localStorage.getItem(LOCATION_OWNER_KEY) };
  const [[, flag], [, owner]] = await AsyncStorage.multiGet([LOCATION_KEY, LOCATION_OWNER_KEY]);
  return { flag, owner };
}

/** The longest signing out waits for your check-in to end on the server (endCheckInFor); the request goes on after. */
const SIGN_OUT_CHECK_OUT_MS = 3000;
/** The longest a visitor's first lists wait for the login just logged out of to be off this device (loadGuest). */
const GUEST_WAIT_MS = 8000;
/** Website: the account this tab is opened again as, after another tab changed it (and whose things were still on their way), and how long the note about it stays (until it is tapped). */
const NOW_AS_KEY = 'courtside-now-as';
const NOW_AS_MS = 12 * 3600_000;
/** Up to hit's instant pin (checkInOnMap): where the phone last was counts as where you are for this long, until the new reading lands. */
const EARLY_PIN_MS = 2 * 60_000;

/**
 * A Location off that has not reached the server yet: the account whose spot
 * still needs forgetting, kept on this device until a forget goes through.
 */
const FORGET_KEY = 'courtside-location-forget';
/** You, out of every court on this phone: what the court pages, your courts and a live session say. */
const outOfCourts = (prev: AppState): Pick<AppState, 'courtNow' | 'followedCourts' | 'liveSession'> => ({
  courtNow: Object.fromEntries(Object.entries(prev.courtNow).map(([id, row]) => [id, { ...row, youHere: false }])),
  followedCourts: prev.followedCourts?.map((c) => ({ ...c, youHere: false })) ?? null,
  liveSession: prev.liveSession?.checkedIn ? { ...prev.liveSession, checkedIn: false } : prev.liveSession,
});
/**
 * Location off, on the server: your spots (forget_last_seen) and any "I'm playing here" (check_out_of_court; the first
 * leaves it alone since migration 209). False when either did not go through, so both are tried again (loadLastSeen).
 */
const forgetWhereYouAre = async (): Promise<boolean> => {
  const done = await Promise.all([remote.forgetLastSeen().catch(() => false), remote.checkOutOfCourt().catch(() => false)]);
  return done.every(Boolean);
};
async function readForgetPending(): Promise<string | null> {
  try {
    return Platform.OS === 'web' ? localStorage.getItem(FORGET_KEY) : await AsyncStorage.getItem(FORGET_KEY);
  } catch {
    return null;
  }
}
function writeForgetPending(who: ID | null) {
  try {
    if (Platform.OS === 'web') { if (who) localStorage.setItem(FORGET_KEY, who); else localStorage.removeItem(FORGET_KEY); }
    else void (who ? AsyncStorage.setItem(FORGET_KEY, who) : AsyncStorage.removeItem(FORGET_KEY)).catch(() => {});
  } catch {}
}

function readDefaultPayment(): ID {
  try {
    if (Platform.OS !== 'web') return 'pm-visa';
    return localStorage.getItem('courtside-default-payment') || 'pm-visa';
  } catch {
    return 'pm-visa';
  }
}

/** The demo's answer to "Who can see you on the map?", kept in the browser; null until chosen. */
const DEMO_VISIBILITY_KEY = 'courtside-demo-map-visibility';
function readDemoVisibility(): MapVisibility | null {
  try {
    if (Platform.OS !== 'web') return null;
    const v = localStorage.getItem(DEMO_VISIBILITY_KEY);
    return v === 'nearby' || v === 'mutuals' || v === 'none' ? v : null;
  } catch {
    return null;
  }
}

/** The demo's answer to "Sessions that log themselves" (migration 193), kept in the browser; null until chosen. */
const DEMO_AUTO_LOG_SHARING_KEY = 'courtside-demo-auto-log-sharing';
function readDemoAutoLogSharing(): AutoLogAudience | null {
  try {
    if (Platform.OS !== 'web') return null;
    const v = localStorage.getItem(DEMO_AUTO_LOG_SHARING_KEY);
    return v === 'mutuals' || v === 'public' || v === 'private' ? v : null;
  } catch {
    return null;
  }
}

/** The switches in Settings, kept with the account. */
/** A city board as last asked (migration 196). `key`: your own sessions when it was asked, so logging one asks again. */
export interface CityBoardEntry { board: CityBoard | null; at: number; failed: boolean; key: string }
/** A city's page as last asked (migration 196). */
export interface CityPageEntry { page: CityPage | null; at: number; failed: boolean; key: string }
/** How long a board (15 minutes, the server's refresh) and a city's page (5 minutes) are kept before asking again. */
const CITY_BOARD_KEEP_MS = 15 * 60_000;
const CITY_PAGE_KEEP_MS = 5 * 60_000;
/** Your sessions, in one short key: a new one (or one taken back) changes it. */
const mySessionsKey = (sessions: PracticeSession[], me: ID | null) => {
  let n = 0;
  let last = '';
  for (const x of sessions) if (x.userId === me) { n += 1; if (x.createdAt > last) last = x.createdAt; }
  return `${n}|${last}`;
};

export interface Prefs {
  showActivity: boolean; pushLikes: boolean; pushCoach: boolean; pushMessages: boolean; pushActivity: boolean;
  /** The four map alerts (migration 60): a friend up for a hit, new hits near you, new players near you, courts you follow. */
  pushMapFriends: boolean; pushMapHits: boolean; pushMapPlayers: boolean; pushCourts: boolean;
  /** "Let people find me from their contacts" (migration 89): off, you never come up when someone checks their contacts. */
  contactsFindable: boolean;
  /** The weekly recap's phone alert, Mondays at 8am (migration 130). Off, the row still lands in Notifications. */
  pushRecap: boolean;
  /** "Sam just joined CourtSide near you" as a phone alert (migration 146). Off, the row still lands in Notifications. */
  pushJoined: boolean;
  /** The 7pm "Keep your streak" reminder, set on the phone itself (kept with the account by migration 146). */
  pushStreak: boolean;
  /** Sweep R6 (Oct 20): when a Discussions question has waited with no answer, up to 3 people who answered that topic before (or coaches, for technique and gear) are told, at most one a day (migration 170). */
  pushQuestions: boolean;
  /** Sweep R10 (Oct 20): one reminder about 20 hours after a hit invite you have not answered, while the hit still has a spot (migration 171). */
  pushHitNudges: boolean;
  /** Sweep R12 (Oct 20): one weekend reminder when a weekly streak with a hitting partner has nothing yet this week (migration 180). */
  pushPartnerStreak: boolean;
  pushCatchUp: boolean;
  /** Dec 18 (migration 246): one alert a few hours after a session with no photo, "Nice hit. Add a photo to your session." On unless switched off. */
  pushAddPhoto: boolean;
  /** Dec 18 (migration 248): one alert when Apple Health has sent no workouts, or a tracker stopped sending sessions. On unless switched off. */
  pushTrackerHelp: boolean;
  /** Oct 24 (migration 185): a tracker's tennis of 20+ minutes logs itself, privately, so the streak always shows. On unless switched off. */
  autoLog: boolean;
}
export type PrefKey = keyof Prefs;
const DEFAULT_PREFS: Prefs = { showActivity: true, pushLikes: true, pushCoach: true, pushMessages: true, pushActivity: true, pushMapFriends: true, pushMapHits: true, pushMapPlayers: true, pushCourts: true, contactsFindable: true, pushRecap: true, pushJoined: true, pushStreak: true, pushQuestions: true, pushHitNudges: true, pushPartnerStreak: true, pushCatchUp: true, pushAddPhoto: true, pushTrackerHelp: true, autoLog: true };

interface AppState extends Bootstrap, CourtLifeState, FeedGroupsState, LessonsState, LiveSessionState, HitPlaysState {
  ready: boolean;
  /** Health came from this account's own connections, not the demo; a reload must keep it. */
  healthIsReal?: boolean;
  /** The stored session has been checked, so a redirect to sign-in is not premature. */
  authResolved: boolean;
  /** What a double tap leaves on a message. */
  defaultReaction: string;
  currentUserId: ID | null;
  onboardingComplete: boolean;
  error: string | null;
  saved: SavedItems;
  /** People you follow. */
  followingIds: ID[];
  /** True once the signed-in account's data has come down from Supabase. */
  remoteLoaded: boolean;
  /** Whose own posts are all here (loadPostsOf, asked for yourself): the opening load brings only the newest of everyone's. */
  ownPostsIn?: ID;
  /** The saved copy from last time is on screen (see data/snapshot) while the fresh load is on its way. */
  snapshotShown: boolean;
  /**
   * The newest posts, hits, threads and your own lists are the server's, this run: a load is in, or its first part is while
   * the chats and the list of every player are still coming (remote's LoadHow.first). `remoteLoaded` still means all of it.
   */
  freshShown: boolean;
  /** Only that first part is up, on a device with no saved copy: your chats and most of the players are not here yet, which is not the same as none. */
  restComing: boolean;
  /**
   * Which terms the signed-in account has agreed to: a version, null when it
   * has agreed to none, or undefined while that is not known yet (so nobody
   * is sent to agree before their account has even been read).
   */
  termsVersion: string | null | undefined;
  /** Logins remembered on this device, newest first. */
  savedAccounts: SavedAccount[];
  /** Every follow the app knows about, for followers and following lists. */
  followEdges: { followerId: ID; followingId: ID }[];
  /**
   * Where the feed has got to: the moment of the oldest post it has asked
   * for, and whether older ones may still be waiting. The feed asks for the
   * next page as it nears the end, rather than loading everything at once.
   */
  feed: { cursor: string | null; more: boolean };
  /** Pending asks to follow a private account — yours, and the ones waiting on you. */
  followRequests: { fromId: ID; toId: ID; createdAt: string }[];
  /** People whose posts you have muted — still followed, just quiet. */
  mutedIds: ID[];
  /** Posts, hits, threads, replies, comments and coach questions you have reported: gone from everything you see (Oct 3, Oct 5). */
  reportedIds: ID[];
  /** People you have blocked. Their posts and messages are hidden. */
  blockedIds: ID[];
  /**
   * People who have blocked you, as the server says (migration 118; empty
   * without it). Search, the @ list and suggestions leave them out, the way
   * they leave out people you blocked.
   */
  blockedMeIds: ID[];
  /** People whose new posts you have asked to be told about. */
  alertIds: ID[];
  /** Ways to pay a coach, and which one is used unless you say otherwise. */
  paymentMethods: PaymentMethod[];
  defaultPaymentId: ID | null;
  /** Early users' suggestions, votes and all. */
  tips: Tip[];
  /** Your own practice log: where streaks, hours and win rate come from. */
  sessions: PracticeSession[];
  /**
   * People tagged in sessions (migration 62): every tag you made and every tag
   * of you, as my_session_tags() returns them. Only the two people on a tag
   * ever see it.
   */
  sessionTags: SessionTag[];
  /**
   * Whether the server can tag players on sessions yet (migration 62 has
   * run). Until it says so, "Who you played" is a free-text box only.
   * Always on in the demo.
   */
  sessionTagsReady: boolean;
  /**
   * Whether the server keeps calories and average heart rate typed into a
   * session logged by hand (migration 154 has run). Until it says so, "+ Add
   * calories & heart rate" is not offered, so nothing typed is ever lost.
   * Always on in the demo.
   */
  manualStatsReady: boolean;
  /**
   * What the server has said about people (migration 64, open_to_you):
   * whether you may start a chat with them. Nobody's age but your own
   * reaches the app, so this is how it knows. Asked only about the people it
   * is about to show or act on, kept for this session and account.
   */
  openness: OpennessMap;
  /**
   * Of the posts with a court that the app asked about (migration 64,
   * shown_at_court), which may show on a court's page for you: the teen
   * rule, which needs ages the app no longer has.
   */
  courtShown: Record<ID, boolean>;
  /**
   * Whether the last load found everyone's age on the profiles: true before
   * migration 64, false since. Null until a load from the server says
   * (treated like true: with no ages on the profiles, nobody counts as an
   * adult, so nothing is opened or shown that should not be).
   */
  agesOnProfiles: boolean | null;
  /** Last spots for the map, by id, your own included (migration 46). */
  lastSeen: Record<ID, LastSeen>;
  /** Whether the last spots have come down once since signing in, so an empty map is known to be empty, not still loading. */
  lastSeenLoaded: boolean;
  /** The short notes people up to hit put by their face, yours included (migration 270). */
  hitNotes: Record<ID, string>;
  /** Notes can be written here: the demo, or a database that has them. */
  hitNotesReady: boolean;
  /** When you are free to hit ("When are you free?", migration 307): yours alone. Null: none saved, or not read yet. */
  freeTimes: FreeTimes | null;
  /** They can be saved here: the demo, or a database that has them. Null until it has been asked. */
  freeTimesReady: boolean | null;
  /**
   * Whether the database has the map's round 2 (migration 63: exact pins at
   * courts and for people who follow each other, "Who can see you on the
   * map?", New on CourtSide decided by the server). Null until it is known;
   * always true in the demo, which plays the server's part.
   */
  mapLive: boolean | null;
  /** Your answer to "Who can see you on the map?": null never chosen; undefined not known (or a database before 63). */
  mapVisibility: MapVisibility | null | undefined;
  /**
   * Who sees your sessions that log themselves (Settings, migration 193): null
   * never chosen (only you until you choose, from any tracker);
   * undefined not known, or a database before 193 (nothing to choose yet).
   */
  autoLogSharing: AutoLogAudience | null | undefined;
  /**
   * The map's teen rule (migration 78), for an account not known to be an
   * adult: 'off' until the database has it (on the map only adults, as
   * before), or 'on' (shared only between friends who follow each other;
   * under 16s too since migration 119).
   */
  teenMap: TeenMap;
  /** New on CourtSide as the server lists it for you (migration 63), newest first; null until asked, or before 63. */
  newOnCourtside: { userId: ID; joinedAt: string }[] | null;
  /**
   * Near me (migration 190): the players whose own profile town is yours, as
   * the server lists them for you (players_in_town: friends who follow each
   * other with you; anyone else only a known adult, to a known adult), most
   * recently active first. Only who, never where: shown by the town on their
   * profile. Null until asked, or before 190.
   */
  townPlayers: ID[] | null;
  /**
   * City boards (migration 196), as last asked, by month ('YYYY-MM-01'):
   * `board` null with `failed` false means the boards are not open to you
   * (or the database has none yet); `failed` means the last ask did not
   * come back (offline), and `board` is the one before it, if any.
   */
  cityBoards: Record<string, CityBoardEntry>;
  /** City pages, as last asked, by "month|city". */
  cityPages: Record<string, CityPageEntry>;
  /** "Show me on city boards" (Privacy center; migration 196). Null on a database without it: the switch is not shown. */
  cityBoardsVisible: boolean | null;
  /**
   * The Question of the week (Oct 20 sweep, R5; migration 169): the thread an
   * admin pinned to the top of Discussions, and when. Null when none is
   * pinned (a pin lasts 7 days). A guest's comes with guest mode's own data.
   */
  pinnedQuestion: PinnedQuestion | null;
  /** Open "Looking for a hit" posts. */
  hitRequests: HitRequest[];
  /** Small switches from Settings, kept with the account. */
  prefs: Prefs;
  /**
   * Whether the database has "Let people find me from their contacts"
   * (migration 89), from the settings row's own key (with no row yet, from a
   * question of its own at load). Until it is known the
   * switch is not shown: it would do nothing, and come back on at the next start.
   */
  contactsFindableLive: boolean;
  /** The database has the "Players joining near you" switch (migration 146); before that it would do nothing, so it is not shown. */
  joinAlertsLive: boolean;
  /** The database has the "Questions you could answer" switch (migration 170); before that it would do nothing, so it is not shown. */
  questionAlertsLive: boolean;
  /** The database has the "Hit invite reminders" switch (migration 171); before that it would do nothing, so it is not shown. */
  hitNudgeAlertsLive: boolean;
  /** The database has the "Partner streak reminders" switch (migration 180); before that it would do nothing, so it is not shown. */
  partnerStreakAlertsLive: boolean;
  /** The database has the "Catch-up alerts" switch (migration 201); before that it would do nothing, so it is not shown. */
  catchUpAlertsLive: boolean;
  /** The database sends "Nice hit. Add a photo to your session." (migration 246); before that its switch would do nothing, so it is not shown. */
  addPhotoAlertsLive: boolean;
  /** The database sends the tracker reminders (migration 248); before that their switch would do nothing, so it is not shown. */
  trackerHelpAlertsLive: boolean;
  /** The database logs tennis by itself (migration 185); before that the "Log tennis automatically" switch would do nothing, so it is not shown. */
  autoLogLive: boolean;
  /**
   * Your weekly streaks with hitting partners (sweep R12, migration 180):
   * null until asked (loadPartnerStreaks), or when the database has none yet.
   */
  partnerStreaks: PartnerStreak[] | null;
  /**
   * Your Hidden words (Settings → Hidden words, migration 117): null until
   * the page has asked for them. The demo keeps its own on this phone.
   */
  hiddenWords: HiddenWords | null;
  /**
   * Your own asks for a review of something taken down (migration
   * 20261006000139): null until something removed of yours first shows and
   * asks for them. The demo keeps its own on this phone.
   */
  reviewRequests: ReviewRequest[] | null;
  /**
   * Asking for a review is not on this database yet (no migration
   * 20261006000139): "Ask for a review" stays hidden, and "Why? See the
   * rules" shows alone. Read again on the next full refresh.
   */
  reviewsOff: boolean;
  /**
   * The last read of your asks did not come back (no signal, say). "Ask for
   * a review" still works meanwhile (the server turns a second ask away) and
   * the read is tried again in the background.
   */
  reviewsFailed: boolean;
  /** Whether the app may ask the device where you are, and the city it found. */
  locationEnabled: boolean;
  /**
   * Whether Location was ever turned on or off here: null while the phone
   * reads it, false only when never. The map asks by itself only then, so
   * an Off you chose stays off (and your pin stays gone).
   */
  locationAsked: boolean | null;
  detectedLocation: string | null;
  /** The actual fix, for the map (and whether it is only an area); the city name above is for text. */
  detectedCoords: HeldSpot | null;
}

/** Your own settings as they are saved to the account (see the settings sync in AppProvider), for telling a change apart. */
const settingsJson = (s: Pick<AppState, 'mutedIds' | 'blockedIds' | 'saved' | 'paymentMethods' | 'defaultPaymentId' | 'prefs'>) =>
  JSON.stringify({ m: s.mutedIds, b: s.blockedIds, s: s.saved.questionIds, p: s.paymentMethods, d: s.defaultPaymentId, f: s.prefs });

/**
 * Your settings as the server has them (`got`), with what was changed on
 * this phone since `base` (what it had before, as settingsJson wrote it) put
 * back on top: someone blocked, muted or saved here, or taken off here, a
 * switch flipped here, a card added here. Everything else is the server's.
 * No row on the server (null): what is here is all there is.
 */
function withServerSettings(s: AppState, base: string, got: UserState | null): Pick<AppState, 'mutedIds' | 'blockedIds' | 'saved' | 'paymentMethods' | 'defaultPaymentId' | 'prefs'> {
  const here = { mutedIds: s.mutedIds, blockedIds: s.blockedIds, saved: s.saved, paymentMethods: s.paymentMethods, defaultPaymentId: s.defaultPaymentId, prefs: s.prefs };
  if (!got) return here;
  const was = JSON.parse(base) as { m: ID[]; b: ID[]; s: ID[]; p: PaymentMethod[]; d: ID | null; f: Prefs };
  // The server's list, less what was taken off here, plus what was added here.
  const list = (theirs: ID[], mine: ID[], before: ID[]) => [...theirs.filter((id) => mine.includes(id) || !before.includes(id)), ...mine.filter((id) => !before.includes(id) && !theirs.includes(id))];
  const prefs: Prefs = {
    showActivity: got.showActivity, pushLikes: got.pushLikes, pushCoach: got.pushCoach, pushMessages: got.pushMessages ?? true, pushActivity: got.pushActivity ?? true,
    pushMapFriends: got.pushMapFriends ?? true, pushMapHits: got.pushMapHits ?? true, pushMapPlayers: got.pushMapPlayers ?? true, pushCourts: got.pushCourts ?? true,
    contactsFindable: got.contactsFindable ?? true,
    pushRecap: got.pushRecap ?? true,
    // Migration 146: a database without them keeps what this phone has.
    pushJoined: got.pushJoined ?? s.prefs.pushJoined, pushStreak: got.pushStreak ?? s.prefs.pushStreak,
    pushQuestions: got.pushQuestions ?? s.prefs.pushQuestions,
    pushHitNudges: got.pushHitNudges ?? s.prefs.pushHitNudges,
    pushPartnerStreak: got.pushPartnerStreak ?? s.prefs.pushPartnerStreak,
    pushCatchUp: got.pushCatchUp ?? s.prefs.pushCatchUp,
    pushAddPhoto: got.pushAddPhoto ?? s.prefs.pushAddPhoto,
    pushTrackerHelp: got.pushTrackerHelp ?? s.prefs.pushTrackerHelp,
    autoLog: got.autoLog ?? s.prefs.autoLog,
  };
  for (const k of Object.keys(prefs) as PrefKey[]) if (s.prefs[k] !== was.f[k]) prefs[k] = s.prefs[k];
  const cardsChanged = JSON.stringify(s.paymentMethods) !== JSON.stringify(was.p);
  return {
    mutedIds: list(got.mutedIds, s.mutedIds, was.m),
    blockedIds: list(got.blockedIds, s.blockedIds, was.b),
    saved: { ...s.saved, questionIds: list(got.savedQuestionIds, s.saved.questionIds, was.s) },
    paymentMethods: cardsChanged || !got.paymentMethods.length ? s.paymentMethods : got.paymentMethods,
    defaultPaymentId: s.defaultPaymentId !== was.d ? s.defaultPaymentId : got.defaultPaymentId ?? s.defaultPaymentId,
    prefs,
  };
}

/**
 * Your saved threads as a load shows them (dropFixtures) and as they are told apart (settingsShown): every real one, whether
 * the app holds the thread or not. A load brings only the newest 300 threads, and a saved one left out for being older was
 * taken for one you took off, and went from your account as the app opened (sweep Dec 29). Always the same rule in both.
 */
const realThreads = (ids: ID[]) => ids.filter((id) => UUID.test(id));

/**
 * Your settings as they show: the server's row (`got`), with what was changed here since `base` on top; from a whole load
 * (`load`), as dropFixtures leaves them.
 */
function settingsShown(s: AppState, base: string, got: UserState | null, load: boolean): ReturnType<typeof withServerSettings> {
  const next = withServerSettings(s, base, got);
  // (Cards are never shown from a load, dropFixtures: told apart here, they would look taken off and be wiped on the server.)
  return load ? { ...next, paymentMethods: [], defaultPaymentId: null, saved: { ...next.saved, questionIds: realThreads(next.saved.questionIds) } } : next;
}

/**
 * What the server was last known to have, out of a saved copy (`settingsBase`). A copy from before Dec 30 kept only the
 * saved threads the app held then: one missing from it, and not among the threads it holds, was never taken off by you.
 */
function copyBase(data: RemoteData): string {
  const base = JSON.parse(data.settingsBase!) as { s: ID[] };
  if (data.savesWhole) return data.settingsBase!;
  const known = new Set<ID>([...data.questions.map((q) => q.id), ...(data.userState?.savedQuestionIds ?? [])]);
  return JSON.stringify({ ...base, s: base.s.filter((id) => known.has(id)) });
}

/** Your settings as the server keeps them (remote.saveUserState). A switch an older database lacks is left out, so the rest still saves. */
function settingsRow(s: AppState): UserState {
  return {
    mutedIds: s.mutedIds, blockedIds: s.blockedIds, savedQuestionIds: s.saved.questionIds, paymentMethods: s.paymentMethods,
    defaultPaymentId: s.defaultPaymentId, showActivity: s.prefs.showActivity, pushLikes: s.prefs.pushLikes, pushCoach: s.prefs.pushCoach,
    pushMessages: s.prefs.pushMessages, pushActivity: s.prefs.pushActivity,
    pushMapFriends: s.prefs.pushMapFriends, pushMapHits: s.prefs.pushMapHits, pushMapPlayers: s.prefs.pushMapPlayers, pushCourts: s.prefs.pushCourts,
    // Sent only once the database is known to have it (migration 89).
    contactsFindable: s.contactsFindableLive ? s.prefs.contactsFindable : undefined,
    // The weekly recap's alert (migration 130): a database without it leaves it out by itself.
    pushRecap: s.prefs.pushRecap,
    // Migration 146's two switches; the same.
    pushJoined: s.joinAlertsLive ? s.prefs.pushJoined : undefined,
    pushStreak: s.prefs.pushStreak,
    pushQuestions: s.questionAlertsLive ? s.prefs.pushQuestions : undefined,
    pushHitNudges: s.hitNudgeAlertsLive ? s.prefs.pushHitNudges : undefined,
    pushPartnerStreak: s.partnerStreakAlertsLive ? s.prefs.pushPartnerStreak : undefined,
    pushCatchUp: s.catchUpAlertsLive ? s.prefs.pushCatchUp : undefined,
    pushAddPhoto: s.addPhotoAlertsLive ? s.prefs.pushAddPhoto : undefined,
    pushTrackerHelp: s.trackerHelpAlertsLive ? s.prefs.pushTrackerHelp : undefined,
    autoLog: s.autoLogLive ? s.prefs.autoLog : undefined,
  };
}

/** Your settings as they stood in one of these (`json`, as settingsJson wrote it), as the server keeps them. */
function settingsRowAt(s: AppState, json: string): UserState {
  const was = JSON.parse(json) as { m: ID[]; b: ID[]; s: ID[]; p: PaymentMethod[]; d: ID | null; f: Prefs };
  return settingsRow({ ...s, mutedIds: was.m, blockedIds: was.b, saved: { ...s.saved, questionIds: was.s }, paymentMethods: was.p, defaultPaymentId: was.d, prefs: was.f });
}

/** Settings not saved: tried again this much later, then four times as long each time, up to SETTINGS_RETRY_MAX_MS (and at once when the app comes back). */
const SETTINGS_RETRY_MS = 4000;
const SETTINGS_RETRY_MAX_MS = 5 * 60_000;
/** The last try at saving settings before an account leaves this phone: never longer in the way than this. */
const LAST_SAVE_MS = 3000;
/** How long what someone new to this phone did waits for their name before it is shown without it (meet). */
const MEET_MS = 4000;
/** When people could not be read, how soon they are asked for again (three times longer after each miss, up to the second number). */
const PEOPLE_RETRY_MS = 15_000;
const PEOPLE_RETRY_MAX_MS = 10 * 60_000;
/** A part of the opening load that did not come, with nothing of it on the phone: the load is asked once more this much later. */
const PARTS_AGAIN_MS = 2500;
/**
 * A browser says "signed in" again each time its tab is looked at again. A whole load of this account younger than this
 * is not fetched again for that (the feed and Community deal afresh by themselves after the same ten minutes away).
 */
const LOAD_KEPT_MS = 10 * 60_000;
/** How many of your newest notifications are looked over on coming back, for ones the server has let go of since. */
const NOTES_CHECKED = 200;
/** The first part of a load waits this long for the rest when a saved copy is on screen: landing together, they are drawn once. */
const FIRST_HOLD_MS = 700;
/** And with no copy, the rest waits for the page it put up to be drawn, this long at most (untilQuiet). */
const FIRST_DRAWN_MS = 1500;
/** Until the phone has caught up with what was just put on screen: two short waits in a row that were not held up, or `most`. */
async function untilQuiet(most: number): Promise<void> {
  const end = Date.now() + most;
  for (let calm = 0; calm < 2 && Date.now() < end;) {
    const at = Date.now();
    await new Promise((r) => { setTimeout(r, 40); });
    calm = Date.now() - at < 65 ? calm + 1 : 0;
  }
}
/** A refresh reads what may have changed (remote's LoadHow.light); once all of it was last read this long ago, that follows too, by itself. */
const WHOLE_AGAIN_MS = 60 * 60_000;
/** What was read this short a while ago is not read again only because the live connection has come up: what came between is asked for once, as its word starts coming. */
const JUST_READ_MS = 10_000;
/** How long after connecting that word is waited for before catching up without it. */
const LISTENING_MS = 3000;
/** The lists an opening load brings that can each be missing (LoadedData): with all of them in it, it is a whole one. */
const LOAD_LISTS = ['followRequests', 'conversations', 'messages', 'questions', 'answers', 'coachQuestions', 'coachReplies', 'coachingRequests', 'notifications', 'tips', 'coachApplications', 'coaches', 'coachReviews', 'coachResults', 'sessions', 'hitRequests'] as const;
/** The saved copy is not written again for a glance away ('inactive') this soon after the last time (keepCopy). */
const COPY_GLANCE_MS = 60_000;
/** A change to your own profile that did not save is sent once more by itself this much later, before anything is said. */
const PROFILE_AGAIN_MS = 2000;
/** The longest a change to your Tennis profile waits for the one before it to be saved (see profileTurn). */
const PROFILE_TURN_MS = 5000;

/**
 * An account's own settings as a new account starts with them: what logging
 * out, deleting the account or switching leaves on this device, so the next
 * account signed in here never starts with the last one's blocks, mutes,
 * reports, alert switches or saved threads, nor saves them to itself. The
 * demo, which has no accounts, keeps its own.
 */
function freshAccountSettings(): Partial<AppState> {
  if (!isSupabaseConfigured) return {};
  return {
    mutedIds: [], blockedIds: [], blockedMeIds: [], reportedIds: [], alertIds: [], saved: { postIds: [], questionIds: [] },
    paymentMethods: [], defaultPaymentId: null, prefs: DEFAULT_PREFS, hiddenWords: null,
    // Nor who follows whom, as this account was let see it.
    followEdges: [],
  };
}

/**
 * What an account leaving this device (logged out, logged out everywhere,
 * deleted) leaves on screen: nothing of its own for whoever signs in next.
 * Its health (its tracker sessions too), its courts (who it follows, what it
 * said, where it checked in), its groups and map settings, and its own
 * settings all go with it.
 */
/**
 * Without the messages still to send, and the chats that hold nothing else: they are only on this phone, so the next
 * account signed in here (one of those chats may be with it) never finds what the last one had not sent.
 */
function withoutUnsent(prev: AppState): Pick<AppState, 'conversations' | 'messages'> {
  const unsent = new Set(prev.messages.filter((m) => m.sending || m.failed).map((m) => m.id));
  if (!unsent.size) return { conversations: prev.conversations, messages: prev.messages };
  return {
    messages: prev.messages.filter((m) => !unsent.has(m.id)),
    conversations: prev.conversations.filter((c) => !c.messageIds.length || c.messageIds.some((id) => !unsent.has(id)))
      .map((c) => (c.messageIds.some((id) => unsent.has(id)) ? { ...c, messageIds: c.messageIds.filter((id) => !unsent.has(id)) } : c)),
  };
}

function signedOut(prev: AppState): AppState {
  return {
    ...prev, ...withoutUnsent(prev), currentUserId: null, freshShown: false, restComing: false, onboardingComplete: false, healthIsReal: false, healthHistory: [], detectedActivities: [],
    // Friends' pins on the map go too: the next account never sees the last one's friends (Oct 28 review).
    ...emptyCourtLife, ...emptyFeedGroups, ...emptyLessons, ...emptyLiveSession, ...emptyHitPlays, lastSeen: {}, lastSeenLoaded: false, hitNotes: {}, freeTimes: null, freeTimesReady: isSupabaseConfigured ? null : prev.freeTimesReady, sessionTags: [], partnerStreaks: null, newOnCourtside: null, townPlayers: null, cityBoards: {}, cityPages: {}, reviewRequests: null, reviewsOff: false, reviewsFailed: false,
    mapVisibility: isSupabaseConfigured ? undefined : prev.mapVisibility, teenMap: isSupabaseConfigured ? 'off' : prev.teenMap,
    autoLogSharing: isSupabaseConfigured ? undefined : prev.autoLogSharing,
    ...freshAccountSettings(),
  };
}

/** What is on screen as `me` comes up on it: with another account still there (switched in another tab), without anything of that one's. */
const leftBehind = (prev: AppState, me: ID): AppState => (prev.currentUserId && prev.currentUserId !== me ? signedOut(prev) : prev);

interface AppActions extends CourtLifeActions, FeedGroupsActions, LessonsActions, LiveSessionActions, HitPlaysActions {
  /* Location */
  setLocationEnabled: (enabled: boolean) => Promise<string | null>;
  /** "Can friends see your check-ins?": takes effect at once ('none' also checks you out). Resolves false when it could not be saved. */
  setMapVisibility: (v: MapVisibility) => Promise<boolean>;
  /**
   * Settings → "Sessions that log themselves" (migration 193): who sees them,
   * at once, the ones already logged too. Resolves false when it could not be saved.
   */
  setAutoLogSharing: (v: AutoLogAudience) => Promise<boolean>;
  /**
   * "Yes, these were tennis" (migration 193): every Fitbit "Was this tennis?"
   * session waiting is logged in one go. How many, and whether Fitbit's Sport
   * now logs itself; null when it could not be done.
   */
  confirmUnsureTennis: () => Promise<{ logged: number; learned: boolean } | null>;
  /**
   * Check in (migration 189): reads the phone's location once and shows your
   * pin to friends who follow each other with you until 10pm (2 hours after
   * 8pm). Never called on its own. Resolves with a message to show, or null.
   * `onFix` hears where the phone was found, once it went through (Light up
   * at a court lights the court up too, features/places/lightUp). `onAllowed`
   * hears that the phone said yes to its own location question (or had
   * before), as it starts finding you (the check-in zoom readies its pictures).
   */
  /**
   * `instant` (Up to hit for someone who has said yes before, useCheckIn): the button is already on, and its tap already
   * felt; your pin goes down at once where the phone last was when that is under 2 minutes old, then moves to the new
   * reading. A failure takes that early pin away again (the button says why).
   * `seen` (the check-in zoom, v8): `early`, where the phone already is (that same reading under 2 minutes old), the moment
   * it is known; `read`, the new reading the moment it is in, before the server is told. Neither is ever told before both
   * questions have said yes (the new reading only comes after Apple's own).
   */
  checkInOnMap: (onFix?: (at: { lat: number; lng: number; accuracy?: number; /** Only the area was kept (a rough spot): friends see about where, never which court. */ area?: boolean }) => void, onAllowed?: () => void, instant?: boolean, seen?: { early?: (at: { lat: number; lng: number }) => void; read?: (at: { lat: number; lng: number }) => void }) => Promise<string | null>;
  /** Check out: your pin goes from friends' maps at once (and any "I'm playing here"). */
  checkOutOfMap: () => Promise<void>;
  /** Asks who is new on CourtSide for you (migration 63); before it, the screen works the list out itself. */
  loadNewOnCourtside: () => Promise<void>;
  /** Asks who is in your town for Near me (migration 190); before it, nobody but friends checked in is listed. At most once a minute for the same town. */
  loadTownPlayers: () => Promise<void>;
  /** A new teen's other teens for "People you may know" (migration 202): ids only, the server's pick; empty when there are none, for anyone else, or before 202. */
  loadTeensToSuggest: () => Promise<ID[]>;
  /**
   * Asks again whose tournament plans you may see (migration 123: only
   * friends who follow each other), so a follow-back since the app opened
   * shows theirs and an unfollow hides them. Does nothing before 123.
   */
  loadTournamentPlans: () => Promise<void>;

  /* Payments */
  setDefaultPayment: (id: ID) => void;
  addPaymentMethod: (kind: PaymentKind) => void;
  removePaymentMethod: (id: ID) => void;

  /* People */
  /** `quiet`: no Undo toast. An Undo passes it, so taking a change back does not offer to take that back too. */
  toggleFollow: (userId: ID, quiet?: boolean) => void;
  /**
   * People you may know's "Follow all" (R9): each person gets the same one
   * follow (or one request) their own pill sends, with one buzz for the whole
   * tap, not one per person.
   */
  followAll: (userIds: ID[]) => void;
  /** A private account's owner saying yes or no to someone's ask. */
  acceptFollowRequest: (requesterId: ID) => void;
  declineFollowRequest: (requesterId: ID) => void;
  setPrivateAccount: (enabled: boolean) => void;
  /** Up for a hit today: a green ring around you on the map until midnight. */
  setOpenToHit: (on: boolean) => void;
  /**
   * Holding your own ring (Oct 5, owner): open until a time you picked, and
   * how far you'd like to go for a hit (5, 10 or 25 miles; null: any). The
   * distance is shown to others, never a filter.
   */
  editOpenToHit: (until: string, miles: number | null) => void;
  /** Asks again for the notes of these people who are up to hit, and yours. */
  loadHitNotes: (ids: ID[]) => Promise<void>;
  /** Saves your note while you are up to hit, or takes it off (null). It goes by itself when you are no longer up. */
  saveHitNote: (note: string | null) => Promise<HitNoteSaved>;
  /** Asks for the times you are free to hit (freeTimes), as the page that shows them opens. */
  loadFreeTimes: () => Promise<void>;
  /**
   * Saves when you are free to hit, every week or for the next 7 days; none takes them away. One going on right now turns
   * your ring on till it ends. `miles`: how far you'd go, for the alerts about hits at those times. False: it did not save.
   */
  saveFreeTimes: (slots: number[], everyWeek: boolean, miles: number) => Promise<boolean>;
  /** How far you'd go, changed on its own (Find a hit's filter): only for the alerts, and only when you have times saved. */
  saveFreeMiles: (miles: number) => void;
  /** Reports someone's note, with its words, and takes it off your screen. */
  reportHitNote: (userId: ID) => Promise<boolean>;
  /** Live check while typing a new handle: ok, yours, invalid, taken or held. Null if the check is not available. */
  checkHandle: (handle: string) => Promise<HandleStatus | null>;
  /** Changes your handle. Throws with a plain-English reason when it cannot. */
  changeHandle: (handle: string) => Promise<void>;
  setPref: (key: PrefKey, value: boolean) => void;
  /**
   * Whether some words (a caption, a place, a thread, an edit) would be
   * refused for slurs, sexual words about children, telling someone to kill
   * themselves or the gravest threats (migration 117), asked before anything
   * goes up so the draft stays. False in the demo, or when it cannot be
   * asked (the words are still checked when saved).
   */
  wordsRefused: (texts: string[]) => Promise<boolean>;
  /** Your Hidden words, asked for (migration 117). 'not_ready' on a database without them. */
  loadHiddenWords: () => Promise<'ok' | 'not_ready' | 'failed'>;
  /** Saves them at once on this phone; resolves with why it did not save on the server, or null. An under-18 account keeps both offensive filters on. */
  saveHiddenWords: (next: Omit<HiddenWords, 'locked'>) => Promise<string | null>;
  /** Takes one of your own words off, with Undo (back in its own place); resolves as saveHiddenWords does. */
  removeHiddenWord: (word: string) => Promise<string | null>;
  /** "Unhide" on a comment or reply your Hidden words hid: everyone sees it again. Nobody is told. */
  unhideByWords: (kind: HiddenWordsKind, id: ID) => void;
  /** The asker marks the answer that solved it. */
  acceptAnswer: (questionId: ID, answerId: ID) => void;
  /** The asker marks their coach question as answered. */
  resolveCoachQuestion: (questionId: ID) => void;
  toggleMute: (userId: ID, quiet?: boolean) => void;
  /** Blocking is asked first, so only unblocking offers Undo. */
  toggleBlock: (userId: ID, quiet?: boolean) => void;
  /**
   * Whether you have blocked them, as of this moment. For a Block button
   * tapped well after it was drawn (a toast's, a question's): it checks again
   * first, so a Block never runs the toggle the other way and unblocks.
   */
  isBlocked: (userId: ID) => boolean;
  toggleAlerts: (userId: ID, quiet?: boolean) => void;
  /**
   * Reports someone to CourtSide, about one thing of theirs when `target`
   * names it ("post:<id>", "hit:<id>", "question:<id>", "answer:<id>",
   * "comment:<id>", "coach-question:<id>", "coach-reply:<id>", "tip:<id>",
   * "coach-review:<id>", "court-note:<court>:<key>"), or an account
   * ("profile:<id>"), a group ("group:<id>") or a coach's page
   * ("coach:<id>"). That thing leaves your screens at once; the server works
   * out whose it is. `userId` is whose it is, when the app knows (a group
   * seen from outside, or a court note, names nobody). `note` is what the
   * admin's card says about it (a group's name, a note's words).
   *
   * Resolves whether the report reached CourtSide, so the thanks shows only
   * then. When it didn't (no connection), what was hidden comes back.
   */
  reportUser: (userId: ID | null | undefined, target: string, note?: string) => Promise<boolean>;
  /** A suggestion from an early user, on the board for everyone to vote on. */
  submitTip: (body: string) => Promise<void>;
  voteTip: (tipId: ID, direction: 1 | -1) => void;
  /** Your own tip, off the board for everyone. It comes back, with a toast, if the server says no. */
  deleteTip: (tipId: ID) => void;
  /** Try the account load again after it failed. */
  retryLoad: () => Promise<void>;
  requestPasswordReset: (email: string) => Promise<void>;

  setReadReceiptsEnabled: (enabled: boolean) => void;
  /** With Supabase: email and password. Without it: the demo handle. */
  signIn: (identity: string, password?: string) => Promise<void>;
  /**
   * Creates the account. Resolves 'confirm' when the project wants the email
   * verified first, and 'taken' when this email may already have an account:
   * nothing was made and no email is coming, so the page stays where it is and
   * offers Log in. ('taken' starts coming with plan item 1.22.)
   */
  /** With the sign-up form's birthday, which is saved as the account is made. */
  signUp: (email: string, password: string, name: string, handle: string, birthDate?: string) => Promise<'session' | 'confirm' | 'taken'>;
  /** The 6-digit code from the sign-up email: confirms the email and signs in, the same as logging in does. */
  confirmEmailCode: (email: string, code: string) => Promise<void>;
  /** Resolves once the account is loaded, or false if the person backed out. */
  signInWithGoogle: () => Promise<boolean>;
  signInWithApple: () => Promise<boolean>;
  /**
   * Logs out. In a browser this also forgets the login on this computer and
   * ends it on the server, so the next person cannot pick it up with a tap;
   * `keepLogin` (Add account) keeps it, so switching back stays a tap. A
   * phone keeps its logins in its keychain either way.
   */
  signOut: (options?: { keepLogin?: boolean }) => void;
  /**
   * Log out was tapped, and the page fades before `signOut` runs (leaveGently's `first`). In a browser the login, its saved
   * entry and the copy of what was on screen leave this computer as the fade begins. A phone leaves it all to signOut.
   */
  loginOff: () => void;
  /* Account centre */
  /**
   * The signed-in account. `onSaved` hears it first from the login saved on this phone, with no trip to the
   * server (also offline); the server's own answer follows as what this resolves with. Throws when the server
   * could not say: keep what `onSaved` gave. Null in the demo, where `onSaved` is never called.
   */
  accountInfo: (onSaved?: (saved: AccountInfo) => void) => Promise<AccountInfo | null>;
  changePassword: (password: string) => Promise<void>;
  /** Agree to the current terms, for an account that has not yet (a Google sign-up, or one made before). */
  acceptTerms: () => Promise<void>;
  changeEmail: (email: string) => Promise<void>;
  signOutEverywhere: () => Promise<void>;
  /** Signs in as an account remembered on this device, without a password. */
  switchAccount: (id: ID) => Promise<void>;
  forgetSavedAccount: (id: ID) => Promise<void>;
  linkGoogle: () => Promise<void>;
  deleteAccount: () => Promise<void>;
  /** Everything of yours, as one object, for "download your data". */
  exportData: () => Record<string, unknown>;
  /**
   * Saves setup's answers (and the rating, from Edit profile). A rating above the line (features/players/ratingProof)
   * goes with the UTR or USTA link given, for an admin to check; until then nobody else sees it.
   */
  completeOnboarding: (profile: PlayerProfile, proofLink?: string) => void;
  /** Only the fields given change: a new photo on its own leaves the name, bio and city as they are. */
  updateIdentity: (patch: Partial<Pick<User, 'name' | 'bio' | 'location'>> & { avatarUrl?: string; cityAt?: { lat: number; lng: number } | null }) => void;
  updateProfile: (patch: Partial<PlayerProfile>) => void;
  /** Log a session you played (today unless a day is given). Throws a plain sentence when it cannot be saved. */
  /**
   * Fetches the spots the map may show: round where you are (each time the
   * map opens), or, with `view`, the part of the full map in view as it
   * moves (migration 63 answers for one part of the map at a time).
   */
  /** Resolves false when the answer did not land (failed, or overtaken by a newer view), so the map can ask again. */
  loadLastSeen: (view?: { minLat: number; minLng: number; maxLat: number; maxLng: number } | null) => Promise<boolean>;
  /**
   * `activityId`: the tracker session it was logged from, which then counts as logged.
   * `sets`: the score, your side first (migration 91; any tennis session since Oct 6); on a match, when one side took more sets, the result follows it.
   */
  logSession: (input: { minutes: number; kind: PracticeSession['kind']; won?: boolean; sets?: MatchSet[]; opponent?: string; note?: string; day?: string; activityId?: ID; workout?: string; courtId?: string; lightsCourt?: boolean; kcal?: number; avgHr?: number }) => Promise<ID>;
  /**
   * King of the Court at one court (migration 130): the server's board for
   * you, or the demo's. Null when it could not be asked (or the database has
   * no board yet), so the card stays away.
   */
  courtKings: (courtId: string) => Promise<CourtKings | null>;
  /**
   * City boards (migration 196): the month's board ('YYYY-MM-01', the
   * phone's own month), kept in `cityBoards` and asked again after 15
   * minutes, after you log a session, or when `force`. Null when the boards
   * are not open to you (CITY_BOARD_FOR_EVERYONE / the server's flag) or the
   * database has none yet; throws only when it could not be asked and there
   * is no earlier board to keep.
   */
  loadCityBoard: (month: string, force?: boolean) => Promise<CityBoard | null>;
  /** One city's page, the same way (kept 5 minutes, in `cityPages`). */
  loadCityPage: (cityId: string, month: string, force?: boolean) => Promise<CityPage | null>;
  /** "Show me on city boards" (Privacy center). Resolves false when it did not go through (the switch goes back). */
  setCityBoardsVisible: (on: boolean) => Promise<boolean>;
  /**
   * "What surface?" at a court the map says nothing about (migration 186):
   * your own answer and what the court registered. Null when it could not be
   * asked (signed out, or a database without it), so the question stays away.
   */
  courtSurface: (courtId: string) => Promise<CourtSurfaceAnswer | null>;
  /**
   * Answers "What surface?" with Hard, Clay or Grass. Once five players in a
   * row say the same, it registers, and the courts on the phone take it at
   * once. Throws when it was refused (too many answers today).
   */
  voteCourtSurface: (courtId: string, surface: VotedSurface) => Promise<CourtSurfaceAnswer>;
  /**
   * Who else was at a court on one of your days (Flyby, migration 130): only
   * when you were there yourself, only people you may see. Asked again at
   * most once a minute for the same court and day. Null when it could not be asked.
   */
  flyby: (courtId: string, day: string) => Promise<FlybyPerson[] | null>;
  /**
   * "Friends on a streak" for the weekly recap (migration 20261006000137): up
   * to 5 people you follow on a streak, longest first, as the server allows
   * (a teen only when they follow you back, never anyone whose activity
   * status is off). Before the database has it, or when it cannot be asked,
   * friends who follow each other with you only, from the streaks already
   * loaded (the flames beside their names): an answer that says nothing
   * about anyone's age. Never anyone blocked either way, muted or suspended.
   */
  friendsOnStreak: () => Promise<FriendStreak[]>;
  deleteSession: (id: ID) => void;
  /**
   * "Not tennis? Remove" (migration 185): the session the server logged for
   * you from tracker session `activityId` goes, and that session is hidden for
   * good (never back in To do). Throws a plain sentence.
   */
  removeAutoLog: (activityId: ID) => Promise<void>;
  /**
   * What a session the server logged as practice for you really was (Practice,
   * Match, Drills) and a match's result, before you post it (migration 185).
   * Throws a plain sentence.
   */
  setSessionKind: (sessionId: ID, kind: PracticeSession['kind'], won?: boolean) => Promise<void>;
  /** Post a "Looking for a hit". Throws a plain sentence if it cannot be posted. */
  /**
   * Post a "Looking for a hit". Throws a plain sentence if it cannot be posted.
   * Invite first or invite only (migration 76): `invitedIds` are invited once
   * it is up (and told); the card in each chat is the caller's to send.
   */
  postHit: (input: Omit<HitRequest, 'id' | 'authorId' | 'createdAt' | 'joinedIds' | 'conversationId' | 'cancelled' | 'opensAt' | 'savedUntil' | 'savedFor'>, onTook?: (took: ID[] | null) => void, onNoRepeat?: (why: string) => void) => Promise<ID>;
  /** No more after this one: your repeating hit stays up as a one-time hit. False when it didn't go through (a note says so). */
  stopRepeating: (hitId: ID) => Promise<boolean>;
  /** Your hits that repeat now, whether or not one is up at this moment. */
  myRepeats: () => Promise<MyRepeat[]>;
  /** Stops one of them (by myRepeats' id). */
  stopRepeat: (id: ID) => Promise<boolean>;
  /** Invites more players to your own hit that is already up, and sends each its card. On a hit for everyone, a spot is saved for them. Who the server took; throws a plain sentence when it didn't go. */
  inviteToHit: (hitId: ID, people: ID[]) => Promise<ID[]>;
  /** "Open to everyone now" on your own invite-first hit. */
  openHitNow: (hitId: ID) => Promise<void>;
  /** "Set court" on your own flexible hit: it is at that court now (and its chat named after it). False when it didn't go through (a note says why). */
  setHitCourt: (hitId: ID, place: HitRequest['place']) => Promise<boolean>;
  /** Changes your own hit before it starts; the players in it hear when the time, court or game changed. '' when it went through, else a plain sentence saying why not. */
  editHit: (hitId: ID, changes: HitChanges) => Promise<string>;
  /** "I'm in": joins, and resolves the group chat to open (or a sentence saying why not). */
  joinHit: (hitId: ID) => Promise<{ conversationId?: ID; error?: string; reason?: 'age' | 'limit' }>;
  /** Open hits, fetched afresh: a hit opened from an alert, posted since this phone last had the list. False when the server did not answer. */
  refreshHits: () => Promise<boolean>;
  /**
   * "Can't make it" on a hit you joined: your spot goes back, you leave the
   * hit's chat (as leaving it from the chat does), and the poster gets a
   * note (the server's, migration 151). False when it didn't go through:
   * you are still in, and the card says so again.
   */
  leaveHit: (hitId: ID) => Promise<boolean>;
  /** Calls off your hit. Everyone who joined gets a note, and the hit's chat a line saying so (the server's, migration 151). */
  cancelHit: (hitId: ID) => Promise<void>;
  /** A hit of yours this phone just called off (gone from the lists), so its page says "You called off this hit" at once; undefined if the call-off didn't go through. */
  calledOffHit: (hitId: ID) => HitRequest | undefined;
  /** Your hits, posted or joined, from the last two days, called-off ones included: for "How was the hit?"; or all of a `year` that have begun, for Your year in tennis. The demo's are already loaded. */
  recentHits: (year?: number) => Promise<HitRequest[]>;
  /**
   * Your posts that carry a session, fresh from the server and kept with the
   * rest, so "Already posted" is right however few of your posts the app
   * holds (one session, one post). False when they could not be read. The
   * demo's are already loaded.
   */
  loadMySessionPosts: () => Promise<boolean>;
  /**
   * Recent sessions anyone posted to everyone (the last few weeks), kept
   * with the rest, so Activities can show a new player sessions from players
   * near them (features/activity/nearYou decides whose). The server only
   * sends what this account may read; the demo's are already loaded.
   */
  loadRecentSessionPosts: () => Promise<boolean>;

  /* Session tags (migration 62) */
  /**
   * Who you played, on a session of yours: tags the CourtSide players newly
   * picked (each is told once and asked to accept), takes off the ones taken
   * out, and changes anyone's side of the net. Someone who said no stays
   * off. Resolves with anyone who could not be tagged and why, in words.
   */
  setSessionPlayers: (sessionId: ID, players: SessionPlayer[]) => Promise<{ id: ID; why: string }[]>;
  /** A tag of you: Accept (with your own copy of the session unless addToMine is false) or Decline. Throws a plain sentence. */
  respondSessionTag: (tagId: ID, accept: boolean, addToMine?: boolean) => Promise<void>;
  /**
   * "Remove tag". The tagger takes it off (a no, or a tag the other person
   * took back off, leaves your log but stays on the server, so that person is
   * never asked again); the one tagged takes their name back off (final: a
   * waiting tag becomes a no, an accepted one 'removed'), and with dropMine
   * their own copy of the session goes too. Their name leaves every post at once.
   */
  removeSessionTag: (tagId: ID, dropMine?: boolean) => Promise<void>;
  /** Your session tags, fetched afresh (Your sessions, an alert opened). False when the server could not be asked or did not answer. */
  refreshSessionTags: () => Promise<boolean>;
  /** Why you may not tag someone, or null when you may: the server's answer on a real account, this phone's guess in the demo. */
  sessionTagRefusal: (userId: ID) => Promise<SessionTagRefusal | null>;
  /** The private name typed for who you played, changed on a session already in your log. */
  setSessionOpponent: (sessionId: ID, opponent: string) => Promise<void>;
  /**
   * A score on a session already in your log (migration 91; any tennis
   * session since Oct 6): set, changed, or cleared with null. On a match the
   * result follows the sets when one side took more, and anyone who accepted
   * a tag on it is asked again (the server does the same); a practice's or
   * drills' score is only the sets. Throws a plain sentence.
   */
  setSessionScore: (sessionId: ID, sets: MatchSet[] | null) => Promise<void>;
  /**
   * The day and length of a session already in your log, changed (Oct 6,
   * Log a session's edit): your streak, hours and week follow at once. Anyone
   * who accepted a tag on it is asked again, as the server does whenever a
   * session's day or length changes (migration 62), and your posts carrying
   * it say the new day and length (migration 65). Throws a plain sentence.
   */
  setSessionTime: (sessionId: ID, time: { day: string; minutes: number }) => Promise<void>;
  /**
   * Your record against one player (migration 91): only scored matches across
   * the net from each other that you are both confirmed on. Null when it could
   * not be asked, for yourself, or with someone blocked either way.
   */
  headToHead: (userId: ID) => Promise<HeadToHead | null>;
  /** Asks again for your weekly streaks with hitting partners (sweep R12, migration 180) into `partnerStreaks`. */
  loadPartnerStreaks: () => Promise<void>;
  /** A streak milestone's celebration was shown: it is not shown again for that run. */
  seenPartnerStreak: (userId: ID, milestone: number) => void;

  /** `wantOn` says which way (a double tap only ever likes); without it, the other way from the last tap. */
  toggleLike: (postId: ID, wantOn?: boolean) => void;
  /**
   * `quiet`: no "Posted" note, for a post whose next page says so itself
   * (the Share session screen that opens straight after a session's post).
   */
  addPost: (input: NewPostInput, options?: { quiet?: boolean }) => ID;
  /**
   * "Try again" on a post that failed on its way up: the same post under the same id, so it can never go up twice.
   * Only for one the strip offers it on (uploads' waitingToRetry); nothing happens for any other id.
   */
  retryPost: (postId: ID) => void;
  /**
   * One of your posts still going up from this phone (its photo or clip on
   * the way): in nobody's list until it lands, but the Share session screen
   * that opens straight after posting draws it from here meanwhile.
   */
  outgoingPost: (postId: ID) => Post | undefined;
  /** Puts one of your posts away, or brings it back. */
  toggleArchivePost: (postId: ID, quiet?: boolean) => void;
  togglePinPost: (postId: ID, quiet?: boolean) => void;
  /**
   * Change your own post's words, tags, who is in it, and where it was; and,
   * on a tracker session's post, which health numbers it shares (`share`,
   * "Share health data"). The numbers come back off if the server refuses.
   * `featureOk` is the "Let CourtSide feature this on its Instagram" switch,
   * only on a post that can be featured (canBeFeatured); changed on its own,
   * the post is not marked "Edited".
   */
  editPost: (postId: ID, patch: { body: string; taggedUserIds: ID[]; location?: string; court?: TaggedCourt | null; share?: HealthShareKey[]; featureOk?: boolean }) => void;
  /**
   * Photos or a clip put on your own post after it is up, or taken off it (features/posts/postMedia): the same post,
   * its likes, comments and date kept. Resolves whether it saved.
   */
  setPostMedia: (postId: ID, change: PostMediaChange) => Promise<boolean>;
  /** Change your own thread's question and details. */
  editQuestion: (questionId: ID, patch: { title: string; body: string }) => void;
  /** Pull-to-refresh: fetches everything again from the server. */
  /**
   * Fetches what is new. False when it could not (no connection, a failed load), so a page does not say "Updated".
   * `quiet`: asked by the app itself (For you coming back after a while), so a failure says nothing.
   */
  /** `about`: whose page was pulled, read again with it (the rest of the players are only read again by the hour). */
  refresh: (opts?: { quiet?: boolean; about?: ID[] }) => Promise<boolean>;
  deletePost: (postId: ID) => void;
  /** Deletes a comment (on a post or an Instant) and its replies: your own, or anyone's under something of yours (migration 125). */
  deleteComment: (commentId: ID) => void;
  /** Deletes your own Instant for good, with its likes and comments. */
  deleteStory: (storyId: ID) => void;
  /**
   * A comment on a post; `photo` is a picture picked on this device, shrunk and uploaded here.
   * `replyTo` makes it a reply to that comment: it goes under the thread's top comment
   * (one level, as on Instagram) and tells that comment's writer.
   * Resolves 'blocked' when its words were refused (migration 117), 'failed'
   * when it did not save at all (a toast says so): either way it comes off
   * the list again, so the box can have the words back.
   */
  addComment: (postId: ID, body: string, photo?: string, replyTo?: ID) => Promise<'blocked' | 'failed' | undefined>;
  toggleLikeStory: (storyId: ID) => void;
  toggleLikeComment: (commentId: ID) => void;
  /** A comment on an Instant; `replyTo` and what it resolves as for addComment. */
  addStoryComment: (storyId: ID, body: string, replyTo?: ID) => Promise<'blocked' | 'failed' | undefined>;
  /** New and deleted comments on one post or Instant arrive live while its comments are open. Returns the way to stop. */
  watchComments: (targetId: ID, kind: 'post' | 'hit') => () => void;
  /** A post's comments read again: new ones come in, ones deleted since go. True once all of them were read. */
  readComments: (postId: ID) => Promise<boolean>;

  /* Stories */
  addStory: (input: NewStoryInput) => ID;
  toggleArchiveStory: (storyId: ID, quiet?: boolean) => void;
  markStoryViewed: (storyId: ID) => void;

  addQuestion: (input: NewQuestionInput) => ID;
  voteQuestion: (questionId: ID, direction: 1 | -1) => void;
  /** Pick an option in a thread's poll (again to change it). */
  votePoll: (questionId: ID, option: number) => void;
  /**
   * A reply to a thread, or to a reply in it; `media` is a photo or clip picked on this device, uploaded here.
   * Resolves 'blocked' when its words were refused (migration 117), as addComment does, and 'failed' when it did not save at all (it is taken back off the thread).
   */
  addAnswer: (questionId: ID, body: string, parentAnswerId?: ID, media?: Answer['media']) => Promise<'blocked' | 'failed' | undefined>;
  voteAnswer: (answerId: ID, direction: 1 | -1) => void;

  submitCoachingRequest: (coachId: ID, serviceId: ID, question: string, videoLabel?: string) => ID;
  /**
   * Connects or disconnects a source. `tennis`: the screen has explained
   * tennis sessions and the person said Continue, so connecting may ask for
   * workouts too (only while that source's switch is on). `workouts`: what
   * it explained was every workout ("Workouts from Apple Health"), so every
   * workout is switched on too, not only tennis (migration 107).
   */
  toggleIntegration: (provider: Integration['provider'], opts?: { tennis?: boolean; workouts?: boolean }) => Promise<void>;
  /** Pull the latest from a connected source (Apple Health reads the phone; WHOOP asks the server; Cronometer asks for a fresh export). */
  syncHealth: (provider: Integration['provider']) => Promise<void>;
  /* Tennis sessions from trackers (migration 58) */
  /** Your tracker sessions fetched afresh (a log sheet opened from an alert before they had loaded). */
  refreshActivities: () => Promise<void>;
  /**
   * One of your tracker sessions by its id: the one held here, or read from
   * the server for a post older than the two weeks held (Edit post's "Share
   * health data"). Not added to your sessions list. Null once it has gone.
   */
  fetchActivity: (id: ID) => Promise<DetectedActivity | null>;
  /**
   * What your post of one of your sessions says: the post held here, or read
   * from the server for one too old to be (the session's Edit page). Not
   * added to your posts, so an old one never turns up in the feed for it.
   * Null when there is none.
   */
  sessionPostStats: (sessionId: ID) => Promise<SessionDetail | null>;
  /**
   * Looks for new tennis sessions and (Oct 5) other workouts (Apple Health
   * on this phone, WHOOP on the server) when the app opens, while it is open
   * and when it comes back, and says so when one is found. Does nothing
   * unless a source has sessions on and its switch is on. `tick`: one of
   * the looks every couple of minutes while the app stays open, which reads
   * your sessions and Notifications again only when something new came in.
   */
  checkForActivities: (force?: boolean, tick?: boolean) => Promise<void>;
  /** "Not tennis": hides a session you have not logged, and its notification. */
  dismissActivity: (id: ID) => void;
  /**
   * Past workouts (Oct 5): the last 30 days, from the server and, on an
   * iPhone, the Health app, newest first. Handed back, never stored here.
   * Null when the server could not be read.
   */
  pastWorkouts: () => Promise<PastWorkout[] | null>;
  /** Log it on a past workout: hands one the server does not have yet to it (with its heart rate), and gives the id to open. Throws a plain sentence. */
  logPastWorkout: (w: PastWorkout) => Promise<ID>;
  /**
   * A tap on this iPhone's own "Workout detected" alert (from build 15,
   * features/health/workoutWatch): the workout is read from Health and
   * handed to the server as the check hands one over, so it gets its row in
   * Notifications too; your sessions and Notifications are read again. The
   * id to open Log it on, or null when it can't be (Health no longer has
   * it, the server turned it away, or it did not get through).
   */
  reportWorkoutFromAlert: (w: { id: string; startedAt: string; endedAt: string }) => Promise<ID | null>;
  /**
   * A tap on this iPhone's one "4 workouts found" alert (more than three
   * saved to Health at once; modules/workout-watch): each is read from
   * Health and handed to the server as reportWorkoutFromAlert hands one
   * over, then your sessions and Notifications are read once. The ids to
   * list (app/workouts-found), newest first; empty when none could be.
   */
  reportWorkoutsFromAlert: (list: { id: string; startedAt: string; endedAt: string }[]) => Promise<ID[]>;
  /**
   * Asks the source for workouts (Apple Health's sheet, or WHOOP's, Fitbit's,
   * Oura's or Polar's sign-in again), then turns tennis sessions on for it.
   * `workouts` (Apple Health or WHOOP; the person said yes to "Workouts from
   * Apple Health" or "from WHOOP"): every other workout as well (migrations
   * 107 and 135). WHOOP already reading tennis needs no second sign-in: the
   * yes is saved, and its past week of workouts is picked up at once.
   */
  turnOnTennis: (provider: 'apple-health' | 'whoop' | TrackerId, opts?: { workouts?: boolean }) => Promise<void>;
  turnOffTennis: (provider: 'apple-health' | 'whoop' | TrackerId) => Promise<void>;
  /** If this person arrived through an invite link, it is claimed now: the two follow each other. */
  claimPendingReferral: () => Promise<void>;
  countReferrals: () => Promise<number>;
  fetchMyInvitees: () => Promise<Invitee[] | null>;
  /** My own earnings as an affiliate (migration 147), or null for anyone who is not one: the Invites page is then the plain one. Rejects when it could not be asked. */
  fetchMyAffiliate: () => Promise<AffiliateStats | null>;
  /**
   * My reward picks as an affiliate (migration 244): what I picked for each
   * step I reached. Rejects when it could not be asked (or before 244 runs),
   * so the Invites page keeps "Unlocked" and offers no Choose.
   */
  fetchMyRewardPicks: () => Promise<RewardPick[]>;
  /** Saves my pick for a reached step, new or changed (`existing`), until it is sent. Rejects with a plain sentence. */
  saveRewardPick: (pick: RewardPickInput, existing: boolean) => Promise<RewardPick>;
  /** Find friends from contacts (migration 88): which of these numbers and emails are players. */
  matchContacts: (phones: string[], emails: string[]) => Promise<ContactMatch[] | 'limit' | null>;
  /** Your linked phone number, confirmed by text, or null. */
  myPhone: () => Promise<string | null>;
  startPhoneLink: (phone: string) => Promise<void>;
  confirmPhoneLink: (phone: string, code: string) => Promise<void>;
  unlinkPhone: () => Promise<void>;
  /** Who invited me (after any invite link has been claimed), or null offline / in the demo. */
  myInviter: () => Promise<MyInviter | null>;
  /** "Invited by?" at setup: the inviter's @handle. Set once, never changed. `as`: for that account only, whoever is in by now. */
  claimInviteCode: (code: string, quiet?: boolean, as?: ID) => Promise<InviteCodeResult>;
  /** "Who invited you?": who a code would credit, before it is saved (migration 261). Null: no preview (an older server). */
  previewInviteCode: (code: string) => Promise<InvitePreview | null>;
  /** "Who invited you?": the players the letters could mean, to tap (migration 262). Null: no list (an older server). */
  searchInviteCodes: (q: string) => Promise<InviteMatch[] | null>;
  /** "Who did you bring?" (migration 263): the newest players an affiliate can claim. Null: not an affiliate (or no server list). */
  fetchReferralCandidates: () => Promise<ReferralCandidate[] | null>;
  /** "I brought them": asks that person whether it's true. */
  claimReferralOf: (id: ID) => Promise<ReferralClaimResult>;
  /** Yes / No to an affiliate who says they brought you. */
  answerReferralClaim: (claimId: string, yes: boolean) => Promise<ReferralAnswerResult>;
  /** The claims made on you and how each stands (for the Yes / No on Notifications). */
  fetchReferralClaimsForMe: () => Promise<{ id: string; status: string }[]>;
  /** For admins: affiliates' claims, flagged ones first. */
  fetchAdminReferralClaims: () => Promise<AdminReferralRow[]>;
  /** For admins: which affiliates helped most in a month (its first day, YYYY-MM-01), for the bonus (migration 278). */
  fetchAffiliatePoints: (month: string) => Promise<AffiliatePointsMonth>;
  /** An affiliate's own switch: their tracker proves their hits (migration 278). Null: none to show. */
  fetchTrackerProof: () => Promise<boolean | null>;
  setTrackerProof: (on: boolean) => Promise<boolean>;
  /**
   * "How did you find CourtSide?" at setup (Oct 18, migration 166): your own answer, or null to
   * take it back. Sent and forgotten: setup never waits for it, and a failure costs nothing.
   */
  setFoundVia: (choice: FoundVia | null) => void;

  /* Ask a coach */
  askCoach: (input: NewCoachQuestionInput) => ID;
  /** Resolves 'blocked' when its words were refused (migration 117), as addComment does, and 'failed' when it did not save for any other reason; either way it comes off the question. */
  replyToCoachQuestion: (questionId: ID, body: string) => Promise<'blocked' | 'failed' | undefined>;
  /** One coach question and its replies, read again as its page opens. Throws when the server could not be asked (no connection), so a question not held here is never taken for a deleted one; what is here stays either way. */
  loadCoachQuestion: (questionId: ID) => Promise<void>;
  /** The newest coach questions with their answers, as they are now: a coach's inbox and studio ask each time they come into view. Quiet: what could not be read stays as it is. */
  loadCoachQuestions: () => Promise<void>;
  toggleReplyHelpful: (replyId: ID) => void;
  /** The asker deletes their question, and the coaches' answers with it. Puts it back with a toast if the server refuses. */
  deleteCoachQuestion: (questionId: ID) => void;
  /** A coach deletes their own reply to a coach question (migration 247). Puts it back with a toast if the server refuses. */
  deleteCoachReply: (replyId: ID) => void;
  /** The author deletes their thread, and its replies with it. Puts it all back with a toast if the server refuses. */
  deleteQuestion: (questionId: ID) => void;
  deleteAnswer: (answerId: ID) => void;

  /* Become a coach */
  /** Files a coach application (and its résumé file, if any). Rejects with a readable message when it could not be sent. */
  submitCoachApplication: (input: CoachApplicationInput, resume?: { uri: string; name: string; mimeType?: string }) => Promise<ID>;

  /* A coach's page */
  /** Resolves true once it is saved (at once in the demo), false when it did not save (a toast says why). */
  addCoachResult: (input: Omit<CoachResult, 'id' | 'coachId'>) => Promise<boolean>;
  /** The coach takes a result off their own page. Puts it back with a toast if the server refuses. */
  deleteCoachResult: (resultId: ID) => void;
  /** Resolves true once it is saved (at once in the demo), false when it did not post (a toast says why). */
  addCoachReview: (coachId: ID, rating: number, body: string) => Promise<boolean>;
  /**
   * Books a coach's service. On a real account the player pays through
   * Stripe first: paid, cancelled, pending (Stripe has not said yet), closed
   * (the player shut the pay sheet and Stripe has no payment), or left (in a
   * browser the page itself went to Stripe and comes back later).
   */
  bookCoach: (serviceId: ID, question: string, video?: { uri?: string } | null) => Promise<{ outcome: 'paid' | 'cancelled' | 'pending' | 'closed' | 'left'; requestId?: ID }>;
  /** Reloads coaches, services, reviews and bookings. False when the coaches or the bookings could not be read. */
  refreshCoaching: () => Promise<boolean>;
  /** Asks Stripe directly whether a booking has been paid for. */
  confirmBooking: (requestId: ID) => Promise<boolean>;
  answerBooking: (requestId: ID, response: string) => Promise<void>;
  /** The coach has opened a booking: the player sees it is being looked at. */
  startBooking: (requestId: ID) => void;
  /** Coach declines, or player is past the deadline: the money goes back. */
  refundBooking: (requestId: ID) => Promise<void>;
  saveCoachListing: (patch: Partial<Pick<Coach, 'headline' | 'credentials' | 'specialties' | 'yearsCoaching' | 'responseTimeHours' | 'listed'>>) => Promise<void>;
  saveCoachService: (service: CoachService & { active?: boolean }) => Promise<void>;
  removeCoachService: (serviceId: ID) => Promise<void>;
  /** Opens Stripe's payout setup for a coach, and checks it on return. */
  setupPayouts: () => Promise<boolean>;
  checkPayouts: () => Promise<boolean>;
  openPayoutDashboard: () => Promise<void>;
  /** Admin: every coach application, and the two answers to one. */
  loadAllApplications: () => Promise<CoachApplication[]>;
  approveCoachApplication: (applicationId: ID, note?: string) => Promise<void>;
  rejectCoachApplication: (applicationId: ID, note?: string) => Promise<void>;
  /**
   * Your UTR or USTA link for your rating's check (migration 241), sent on its own: the check then waits for an admin.
   * False when it could not go (no open check, not such a link, or the server's rule not read this session).
   */
  sendRatingLink: (link: string) => boolean;
  /** Admin: the ratings waiting for a check (migration 241), and the two answers to one. False: no longer waiting. */
  loadRatingChecks: () => Promise<RatingCheckEntry[]>;
  approveRating: (check: RatingCheckEntry) => Promise<boolean>;
  declineRating: (check: RatingCheckEntry, note?: string) => Promise<boolean>;

  /* Saved */
  toggleSavePost: (postId: ID, quiet?: boolean) => void;
  toggleSaveQuestion: (questionId: ID, quiet?: boolean) => void;

  /* Reactions */
  reactToMessage: (messageId: ID, emoji?: string) => void;
  setDefaultReaction: (emoji: string) => void;

  /* Notifications */
  /** Fetches what came into Notifications since the newest one held (a like, a follow, "Tennis detected" filed by the server). */
  catchUpNotifications: () => Promise<void>;
  /** The next page of older notifications, within the month the list holds: whether there are more still, or null when they could not be read. */
  loadOlderNotifications: () => Promise<boolean | null>;
  markNotificationsRead: () => void;
  markNotificationRead: (notificationId: ID) => void;
  /** The "Tennis detected" and "Activity detected" rows of these workouts, read together (Workouts found opened them all). */
  markActivityNotesRead: (activityIds: ID[]) => void;

  /* Counting */
  recordView: (targetKind: 'post' | 'question', targetId: ID) => void;
  /** What you did with a post in the feed (saw it, how long, skipped, tapped its author), saved for a smarter feed later. */
  noteFeedSignal: (signal: FeedSignal) => void;
  /**
   * The next older page of a chat, for scrolling up. Resolves to how many
   * older messages came and whether there are older ones still (null: no
   * answer, which says nothing either way). A page can come short and still
   * not be the last: messages you deleted for yourself are left out of it.
   */
  loadOlderMessages: (conversationId: ID) => Promise<{ added: number; more: boolean | null }>;
  /**
   * One chat fetched fresh as it opens, so it never shows an old copy for long. Resolves 'ok' when it is here,
   * 'gone' when it is not there for you (the only answer that means "not found"), and null when it could not be
   * asked: no connection, or nobody signed in yet (ask again once currentUserId is there).
   */
  syncConversation: (conversationId: ID) => Promise<'ok' | 'gone' | null>;
  /** "Typing…" in a chat: `ping` while you type; `onTyping` hears the others. No-op in the demo. */
  watchTyping: (conversationId: ID, onTyping: (userId: ID, stopped?: boolean) => void) => { ping: () => void; stop: () => void; off: () => void };
  watchInboxTyping: (onTyping: (conversationId: ID, userId: ID, stopped?: boolean) => void) => () => void;
  /**
   * Every reply in a thread, loaded when it is opened. With `applyAfter` (the thread page, with taps that answer sooner),
   * they are asked for at once and put in once it settles (the page has landed), so the app's redraw for them never
   * lands in the page's slide. Throws when the server could not be asked (no signal), so every caller catches:
   * after it resolves, a thread the app still does not hold is really gone.
   */
  loadThread: (questionId: ID, applyAfter?: Promise<unknown>) => Promise<void>;
  /** Asks which thread is the Question of the week (and brings the thread in when the app does not have it). */
  loadPinnedQuestion: () => Promise<void>;
  /**
   * Admins: pins this thread as the Question of the week, at the top of
   * Discussions for everyone for 7 days (the last one comes off), or with
   * null takes the pin off. Resolves false when it was not done.
   */
  pinQuestionOfWeek: (questionId: ID | null) => Promise<boolean>;
  /**
   * Admins: whether this thread can be the Question of the week. Only a
   * thread by someone known to be an adult (teen rules), not taken down; the
   * thread page shows the pin only then. The server decides (it alone knows ages).
   */
  canPinQuestion: (questionId: ID) => Promise<boolean>;
  /**
   * Guest mode's Discussions (Oct 17): the newest threads in a topic when it
   * is first picked, or (`older`) the next page back. Resolves with whether
   * there are more to come. Signed in, every thread came with the app: false.
   */
  loadThreads: (topic: QuestionTopic | 'all', older: boolean) => Promise<boolean | null>;
  /**
   * The next page of older feed posts. Resolves with the ones that were added ([] when none were), or null when the
   * page could not be read (a weak signal): there may well be more, and asking again later asks for this same page.
   */
  loadMorePosts: () => Promise<Post[] | null>;
  /**
   * One player's own posts, loaded when their profile is opened: once, and a second call meanwhile waits for the
   * same ask. Resolves true when they are all here (the demo always is), false when they, or some of them, could
   * not be read or nobody is signed in yet; asking again then really asks again.
   */
  loadPostsOf: (userId: ID) => Promise<boolean>;
  /**
   * People the app may not hold yet (someone who joined since it opened), brought into `users`. 'found' when any
   * of them is here now, 'none' when the server answered and has none of them, 'failed' when it could not be asked.
   */
  loadPeople: (ids: ID[]) => Promise<'found' | 'none' | 'failed'>;
  /** Search reaching past what is loaded: posts matching the words, fetched and kept. Each term is asked once per session. */
  searchPosts: (term: string) => Promise<void>;
  /**
   * Brings one post into memory (a page opened from a link). Resolves true when it exists, false only when it is
   * really gone: it throws when the server could not be asked (no signal), so every caller catches.
   */
  loadPost: (postId: ID) => Promise<boolean>;
  /** Everything bookmarked, posts and threads, loaded when Saved is opened. Resolves true when it is all here, false when it, or some of it, could not be read (see loadPostsOf). */
  loadSavedPosts: () => Promise<boolean>;
  /** Which of the two the last loadSavedPosts could not read, or not all of: Saved says it of that one alone. */
  savedMissed: () => { posts: boolean; threads: boolean };
  /** Every post you liked, however far back, loaded when Your activity opens (as loadSavedPosts). Resolves true when they are all here. */
  loadLikedPosts: () => Promise<boolean>;
  /**
   * Every thread you upvoted, however far back (the first load brings only the newest 300), loaded when Your activity
   * opens and read back with upvotedThreads. Resolves true when they are all here.
   */
  loadUpvotedThreads: () => Promise<boolean>;
  /** The threads loadUpvotedThreads found: kept apart from the threads list, as they come without their replies. */
  upvotedThreads: () => Question[];
  /** Whether a chat is with someone you are blocked with, either way. */
  isChatBlocked: (conversationId: ID) => Promise<boolean>;
  /** Someone's followers and following, loaded when their list is opened. Resolves false when they could not be read or nobody is signed in yet. */
  loadFollowsOf: (userId: ID) => Promise<boolean>;
  /** Admins only: every report, the reported post or hit, and a decision on one. Null when they could not be loaded. */
  loadReports: () => Promise<AdminReport[] | null>;
  /** Admins only: how many reports are open, counted by the database (no rows fetched), for Settings' Reports row. Null when it could not say. */
  countOpenReports: () => Promise<number | null>;
  /** Admins only: the waitlist and the waitlist page's feedback. Null when they could not be loaded. */
  loadWaitlist: () => Promise<WaitlistEntry[] | null>;
  /** The pictures of posts the app has not loaded (older ones a notification is about). */
  loadPostThumbs: (ids: ID[]) => Promise<Record<ID, { thumb?: string; kind: PostKind; crop?: MediaCrop; /** Who posted it. */ by?: ID }> | null>;
  /** Posts tagged at a court (within a few hundred feet), newest first, for its card on the map. */
  loadCourtPosts: (at: { lat: number; lng: number }) => Promise<Post[]>;
  /** A court's page: its posts into the app a page at a time ('first' once per 5 minutes, 'fresh' on a pull, 'older' for the next page). Throws when it fails. */
  loadCourtPage: (at: { lat: number; lng: number }, how?: 'first' | 'older' | 'fresh') => Promise<{ more: boolean }>;
  /** The beta invite email: counts, or send it to everyone on the waitlist still waiting. Admins only. */
  betaInvites: (send: boolean) => Promise<BetaInviteStatus | null>;
  /** Everyone's first post from the last month, for the founder to welcome. Null when they could not be loaded. */
  loadFirstPosts: () => Promise<Post[] | null>;
  /**
   * Admin: everyone who joined in the last `days` days (7 unless asked, at
   * most 30), newest first, for Welcome new players (Oct 20 sweep, R4: most
   * new players never post, so the first-posts list missed them). Null when
   * it could not be had. The demo lists its own recent players.
   */
  loadNewPlayers: (days?: number) => Promise<NewPlayer[] | null>;
  loadFirstDayStats: () => Promise<FirstDayStats | null>;
  /**
   * Whether you have ever opened the iPhone or Android app (R3, Oct 20 sweep: "People who sign up on
   * the website get no alerts and no emails, and nothing tells them to get the app"). Null when the
   * database cannot say yet (migration 167 not run). The demo: false, so the website shows its card.
   */
  loadPhoneAppSeen: () => Promise<boolean | null>;
  /** Which first move a new player chose, for the numbers behind the setup step. Kept once, the first time. */
  noteFirstMove: (move: FirstMove) => void;
  /** What they said brings them here (features/dayOne), kept for the admins' count. */
  noteDayOne: (answer: DayOneAnswer) => void;
  /** A photo kept for you alone, on a day of yours: a post archived from the start, so nobody else is ever sent it. Null when it did not save. */
  keepPhoto: (photo: { uri: string; label: string; orientation?: Post['orientation'] }, day: Date) => Promise<ID | null>;
  loadSiteFeedback: () => Promise<SiteFeedback[] | null>;
  /** Admins only: take someone off the waitlist (they asked), or clear a feedback note. */
  removeFromWaitlistPage: (table: 'waitlist' | 'site_feedback', id: ID) => Promise<boolean>;
  loadReportedItem: (kind: ReportedItemKind, id: ID) => Promise<ReportedItem | null>;
  /**
   * Admins only: suspends someone seen in a reported chat (a group has no one
   * person behind its report). Files it as the admin's own report about them,
   * decided at once, so it shows under Done with an Unsuspend button.
   */
  suspendFromChat: (userId: ID, conversationId: ID) => Promise<boolean>;
  /** Admins only: a reported chat's name, people and last 30 messages (admins cannot otherwise read a chat they are not in). */
  loadReportedChat: (conversationId: ID) => Promise<ReportedChat | null>;
  /** Admins only: the copy of a reported chat kept for its report, unsent and edited messages included (migration 115). */
  loadReportEvidence: (reportId: ID) => Promise<ReportEvidence[]>;
  decideReport: (reportId: ID, decision: 'remove' | 'restore' | 'suspend' | 'unsuspend' | 'dismiss', userId?: ID) => Promise<boolean>;
  /** Admins only: takes one message (a photo, say) out of a reported chat, for everyone in it, and its photos off the shelf. */
  removeReportedMessage: (messageId: ID) => Promise<boolean>;
  /**
   * Admins only (the database refuses anyone else, migration 108): takes a
   * post, Instant, comment, thread, reply or coach question down. It is
   * marked removed here at once (the feeds drop it; its author and admins
   * see it marked), the author is told why, and "Taken down · Undo" shows.
   * If the server says no it comes back as it was and a toast says why.
   * `note`: the admin's own words for "Something else" (admins only see it).
   * `quiet`: no toast on success (an Undo passes it). `reportId`: taken down
   * from that report; on a database without migration 108 yet it is removed
   * the Reports screen's old way instead (moderate_report), so nothing stops
   * working in between.
   */
  takeDown: (kind: TakedownKind, id: ID, reason: TakedownReason, options?: { note?: string; quiet?: boolean; reportId?: ID }) => Promise<ModerationResult>;
  /**
   * Admins only: puts something taken down back exactly as it was. The same
   * marking, rollback and toasts as takeDown. `quiet`: no toast on success.
   * `reportId`: put back from that report; on a database without migration
   * 108 yet it goes back the Reports screen's old way (moderate_report).
   */
  restoreContent: (kind: TakedownKind, id: ID, options?: { quiet?: boolean; reportId?: ID }) => Promise<ModerationResult>;
  /** Admins only: Settings → Admin → Removed. 'not_ready' before migration 108; null when it could not load. */
  loadRemoved: () => Promise<RemovedItem[] | 'not_ready' | null>;
  /**
   * Admins only: pushes a post to the very bottom of everyone's feeds (`on`),
   * or undoes it (migration 152; the owner's "shadow ban", Oct 7). Shown on
   * this phone at once (the admins' "Pushed down" tag, the … menu); if the
   * server says no, that goes back and a toast says why. Never your own post.
   * Its author is never told, and nobody is notified. `quiet`: no toast on
   * success (an Undo passes it).
   */
  setPostDemoted: (postId: ID, on: boolean, options?: { quiet?: boolean }) => Promise<DemoteResult>;
  /** Admins only: Settings → Admin → Pushed-down posts. 'not_ready' before migration 152; null when it could not load. */
  loadDemotedPosts: () => Promise<DemotedPost[] | 'not_ready' | null>;
  /**
   * Your own asks for a review (migration 20261006000139), into
   * `reviewRequests`. Asked once, the first time something removed of yours
   * shows; a database without the migration counts as none asked.
   */
  loadReviewRequests: () => Promise<void>;
  /**
   * "Ask for a review" on something of yours taken down: once per take-down,
   * with an optional note (up to 300 characters) only admins read. The
   * admins are told; the answer comes back as a notification.
   */
  askForReview: (kind: TakedownKind, id: ID, note?: string) => Promise<ReviewAskResult>;
  /** Admins only: every ask still waiting, for Settings → Admin → Removed. 'not_ready' before the migration; null when it could not load. */
  loadOpenReviews: () => Promise<ReviewRequest[] | 'not_ready' | null>;
  /**
   * Admins only: looked again, and it stays down. Closes the ask and its
   * author is told "We looked again and your post stays removed." (Restore
   * closes an ask by itself, and tells its author it was restored.)
   */
  keepRemoved: (kind: TakedownKind, id: ID) => Promise<'done' | 'no_request' | ModerationResult>;

  /* Messaging */
  /**
   * Your one-to-one chat with someone, or a new one that lives only on this
   * phone until its first message (Instagram's way): opening a chat and
   * backing out puts nothing in their inbox.
   */
  openConversationWith: (userId: ID) => ID;
  /**
   * The id a chat goes by now. A chat started on this phone takes the
   * server's id when the server already had one with that person, so a chat
   * screen opened on the old id follows it here. Any other id comes back as it is.
   */
  resolveChatId: (conversationId: ID) => ID;
  /** True while a one-to-one chat is only on this phone (nothing sent in it yet): the server can't mute or take a report on it. */
  isDraftChat: (conversationId: ID) => boolean;
  /** Sends words in a chat; `replyToId` answers one of its messages (quoted above the new one). */
  /** Resolves 'blocked' when its words were refused (migration 117): it is taken back, so the chat can put the words back in the box. */
  sendMessage: (conversationId: ID, body: string, replyToId?: ID) => Promise<'blocked' | undefined>;
  /**
   * Your inbox settings for a chat, only ever seen by you: pin it to the top
   * (up to 3; false if that would be a fourth), mark it unread or read, or
   * delete it from your inbox until someone writes in it again.
   */
  pinChat: (conversationId: ID, pinned: boolean) => boolean;
  markChatUnread: (conversationId: ID, unread: boolean) => void;
  hideChat: (conversationId: ID) => void;
  /** A message from further back than a chat has loaded (a reply's original), fetched into the store. 'gone': there is none for you; 'failed': no answer, so it can be asked for again. */
  loadMessage: (messageId: ID) => Promise<'ok' | 'gone' | 'failed'>;
  /**
   * A group chat with the people picked (two or more others, GROUP_CAP people
   * in all) and an optional name; you are its admin. A real one shows once
   * the server has said yes, so a no leaves the picker as it was. Resolves
   * with how it went (the screen that asked says why not; nothing else does),
   * or null when the picks make no group (fewer than two others).
   */
  createGroup: (memberIds: ID[], title?: string) => Promise<GroupOutcome | null>;
  /**
   * Adds people to a group you are in; anyone in it can. Resolves once the
   * server has answered: in, or why not (the screen that asked says so).
   */
  addGroupMembers: (conversationId: ID, memberIds: ID[]) => Promise<GroupOutcome>;
  /** An admin takes someone out of a group. */
  removeGroupMember: (conversationId: ID, memberId: ID) => void;
  /** Anyone in a group can rename it; an empty name takes the name off. */
  renameGroup: (conversationId: ID, title: string) => void;
  /** A group photo picked on this device (uploaded first), or null to take it off. */
  setGroupPhoto: (conversationId: ID, uri: string | null) => void;
  /** An admin makes someone an admin (true) or takes it away (false). */
  setGroupAdmin: (conversationId: ID, memberId: ID, admin: boolean) => void;
  leaveGroup: (conversationId: ID) => void;
  /**
   * Your way into a group's own chat: its id, joining it (or starting it) first when you are not in it. Joining a group
   * puts an adult in its chat (migration 283); a teen is never put in, and joins only by tapping Join chat on the group's
   * page, which says who can message them there (`teenOk`). Throws a plain sentence when it cannot.
   */
  openGroupChat: (groupId: ID, teenOk?: boolean) => Promise<ID>;
  /**
   * A group someone took you out of, as it stood when you last had it (its
   * messages too), so a chat open on screen can stay readable with "You're
   * no longer in this group" instead of vanishing. Undefined for any other chat.
   */
  removedChat: (conversationId: ID) => { conversation: Conversation; messages: Message[] } | undefined;
  /**
   * Mutes a chat (group or one-to-one) until a moment — MUTED_FOREVER for
   * "until I turn it back on" — or unmutes it with null. No alerts unless
   * someone @mentions you, and off the unread badge. `quiet`: no Undo toast.
   */
  muteChat: (conversationId: ID, until: string | null, quiet?: boolean) => void;
  /**
   * This chat's own Read receipts switch, for you (its Details page): on
   * unless you turn it off. Your reading shows here only with both it and
   * your Privacy switch on; the server holds it back otherwise (migration 141).
   */
  setChatReadReceipts: (conversationId: ID, on: boolean) => void;
  /**
   * Reports a chat to CourtSide for a person to review: the admin can then
   * read it. `aboutUserId` is the person reported (the other person in a
   * one-to-one chat, or a message's sender); `messageId`, one message in it.
   * Resolves whether the report was filed, so the thanks shows only then.
   */
  reportChat: (conversationId: ID, reason: string, aboutUserId?: ID, messageId?: ID) => Promise<boolean>;
  /** Send a court in a chat: where to meet (with how many courts stand there, when known). */
  sendCourt: (conversationId: ID, place: { id?: string; name: string; lat: number; lng: number; count?: number }, replyToId?: ID) => void;
  /** Send a voice note recorded on this device (uploaded first). */
  sendVoice: (conversationId: ID, recording: VoiceRecording, replyToId?: ID) => void;
  /**
   * Send photos from the camera roll in a chat (up to 10), with an optional
   * caption. They show at once; each is shrunk on the phone and put on the
   * chat's private shelf, then the message is saved. One that fails offers a
   * retry, which sends only what has not gone up yet. Resolves 'blocked'
   * when the caption's words were refused (migration 117): the message comes
   * out of the chat, so the chat can put the photos and the words back.
   */
  sendPhotos: (conversationId: ID, photos: { uri: string; width: number; height: number }[], caption?: string, replyToId?: ID) => Promise<'blocked' | undefined>;
  /**
   * The age check: records a date of birth ("2009-04-17") once. Under 13 the
   * account is removed and this phone will not ask again; 13 to 17 becomes a
   * teen account, private to start with.
   */
  confirmBirthDate: (birthDate: string) => Promise<AgeGroup | 'under13'>;
  /**
   * The birthday is optional (Oct 17, Apple 5.1.1(v)): "I'm 13 or older" and
   * no birthday for now. Remembered on the server (migration 162) so it is
   * not asked again; the account gets the teen rules, private to start with.
   * Throws when it could not be saved.
   */
  skipBirthday: () => Promise<void>;
  /** "I'm under 13" on the birthday page: the account is removed, as an under-13 birthday removes it. */
  declareUnder13: () => Promise<'under13'>;
  /**
   * The birthday page on a phone that has had an under-13 answer, with an
   * account signed in that has no age on file: one made in the last half
   * hour (Apple or Google, which take no birthday first) is removed, the
   * same as an under-13 answer removes one. True when it was removed.
   */
  removeNewAccountOnBlockedPhone: () => Promise<boolean>;
  /**
   * Whether you may message someone one-to-one: always in a chat you already
   * have; otherwise someone not known to be an adult (a teen, or no birthday
   * given yet) only gets new chats from people they follow.
   */
  canMessage: (userId: ID) => boolean;
  /**
   * Whether you may put someone in a group (a new one or one you are in):
   * someone known to be an adult, or anyone who follows you. Unlike
   * canMessage, a one-to-one chat you already have with them does not count;
   * the server's rule for groups has no such exception.
   */
  canAddToGroup: (userId: ID) => boolean;
  /**
   * Asks the server again which of these people follow you, and keeps the
   * answer, so a lock lifts as soon as they do. The app's copy of who follows
   * you is from when it opened; nothing updates it live. Resolves with those
   * of them who follow you now. The demo, with no server, answers from what
   * it has.
   */
  recheckFollows: (userIds: ID[]) => Promise<ID[]>;
  /**
   * Whether you may message this person, or put them in a group, right now:
   * asks the server again (whom they follow, and what it says about them)
   * rather than trusting the app's copy. For a lock about to be shown as final.
   */
  reachNow: (userId: ID) => Promise<boolean>;
  /**
   * Of these people, the ones the app already has as locked for a group (see
   * canAddToGroup), without asking the server about anyone new: for a page
   * that re-checks its locks as it opens, so it never asks about everyone.
   */
  lockedNow: (userIds: ID[]) => ID[];
  /**
   * This phone's quick answer for the tag picker (Who you played): why this
   * person cannot be tagged, or null. Asks the server about them in the
   * background (migration 64), so a lock shows a moment later; the server's
   * own check after each pick has the last word.
   */
  tagHint: (userId: ID) => SessionTagRefusal | null;
  /**
   * Before opening a one-to-one chat from a button: null when you may
   * message them (asking the server again first if the app's copy says no);
   * otherwise why not, naming them, ready to show in a long note.
   */
  messageLock: (userId: ID) => Promise<string | null>;
  /**
   * New words for a message of yours; it then shows as edited. Resolves
   * 'blocked' when they were refused (migration 117): the message goes back
   * to what it said, so the chat can put the new words back in the box.
   * 'failed' (no answer): the same.
   */
  editMessage: (messageId: ID, body: string) => Promise<'blocked' | 'failed' | undefined>;
  /** Sends a message that did not go through, again. */
  retryMessage: (messageId: ID) => void;
  /** Takes a message of yours back, for everyone in the chat. */
  unsendMessage: (messageId: ID) => void;
  /** Hides a message from your own view only. */
  deleteMessageForMe: (messageId: ID) => void;
  /**
   * Sends a post, thread, profile, hit, court or forwarded message into
   * chats: groups and one-to-one chats by id, and people (into your
   * one-to-one with each, started if need be), with an optional note.
   * Resolves, once the server has answered for all of them, whether any
   * chat went without (a note has said which by then).
   */
  shareToChats: (targets: { conversationIds?: ID[]; userIds?: ID[] }, item: ShareItem, note?: string) => Promise<boolean>;
  markConversationRead: (conversationId: ID) => void;
  /**
   * The demo only (no database): messages "arrive" from the demo's people,
   * the way a real one comes in live, so the banner at the top can be seen
   * without a second phone. 'one' is a message in a one-to-one chat,
   * 'group' one in a group, 'pile' several chats at once. Does nothing with
   * a real database.
   */
  demoIncoming: (kind: 'one' | 'group' | 'pile') => void;
}

interface AppContextValue extends AppState {
  currentUser: User | null;
  actions: AppActions;
  /**
   * Whether the teen rule lets someone's open hits show to you (leaving
   * aside whether you follow them, which shows them anyway). Since migration
   * 64 the server sends only the hits you may see, so every hit it sent may
   * show; before it, by the author's age.
   */
  seeing: (u: Pick<User, 'id' | 'ageGroup'>) => boolean;
  /**
   * Whether this post may show on a court's page, its reel, the map's card
   * and Courts near you under the teen rule (leaving aside you and people you
   * follow, who show anyway): since migration 64 the server's answer about
   * the post (asked in the background; not answered yet is not shown yet),
   * before it the author's age.
   */
  shownAtCourt: (postId: ID, author: Pick<User, 'id' | 'ageGroup'>) => boolean;
  /**
   * Whether the age the app holds says this person is an adult. Only ever
   * true for someone else on a database from before migration 64, or in the
   * demo; for the few lists that still fall back on it (New on CourtSide,
   * if the server's list cannot be had).
   */
  ageSaysAdult: (u: Pick<User, 'id' | 'ageGroup'>) => boolean;
  /**
   * Guest mode (Oct 17): signed out on the website, the app is read-only.
   * Every list holds only what a guest may see (fetchGuestHome), and an
   * action that needs a profile asks to sign up instead (see guestActions).
   * Always false in the phone app, which opens on sign-in when signed out.
   */
  isGuest: boolean;
  /** Guest mode's first page is in (false while loading, and always when signed in). */
  guestLoaded: boolean;
  /** Guest mode's posts could not be had on the last try (always false when signed in): the Feed offers Try again. */
  guestPostsFailed: boolean;
  /**
   * The posts you wrote or are tagged in, from `posts`: the same list until one of those changes, so a page about you
   * (Profile, "Add a photo", your first week) is not drawn again for every like and every page of someone else's.
   */
  yourPosts: Post[];
  /** What ties people to you already, for the suggestions: the same until someone new does something (features/people/ties). */
  ties: Ties;
}


/** Someone else's message you have not opened, of the kind that counts: never an event line, nor one your Hidden words hid. */
const unopened = (m: Message, me: ID | null) => m.senderId !== me && m.kind !== 'system' && !m.hiddenByWords && !(me && m.openedAtBy?.[me]);

/** Who has read a message, with anyone new the server names. Someone already here keeps the time they had. */
const withReaders = (had: Record<ID, string> | undefined, got: Record<ID, string> | undefined) => (got && Object.keys(got).some((id) => !had?.[id]) ? { ...got, ...had } : had);

/**
 * Someone has read a chat up to a moment. Someone else: every message they
 * had by then is read by them (never one still on its way or not sent). You,
 * on another device: what you read there stops counting as unread here.
 */
function withRead(prev: AppState, me: ID, conversationId: ID, userId: ID, readAt: string): AppState {
  const upTo = Date.parse(readAt);
  const by = (m: Message) => Date.parse(m.createdAt) <= upTo;
  if (userId === me) {
    const chat = prev.conversations.find((c) => c.id === conversationId);
    if (!chat || !chat.unreadCount) return prev;
    const left = prev.messages.filter((m) => m.conversationId === conversationId && unopened(m, me) && !by(m)).length;
    // Only ever lower: a late or out-of-order update never puts back a count already cleared here.
    if (left >= chat.unreadCount) return prev;
    return {
      ...prev,
      messages: prev.messages.map((m) => (m.conversationId === conversationId && unopened(m, me) && by(m) ? { ...m, openedAtBy: { ...m.openedAtBy, [me]: readAt } } : m)),
      conversations: prev.conversations.map((c) => (c.id === conversationId ? { ...c, unreadCount: left } : c)),
    };
  }
  let changed = false;
  // Event lines are never "read by" anyone.
  const messages = prev.messages.map((m) => {
    if (!(m.conversationId === conversationId && m.kind !== 'system' && m.senderId !== userId && !m.sending && !m.failed && by(m) && !m.readAtBy?.[userId])) return m;
    changed = true;
    return { ...m, readAtBy: { ...(m.readAtBy ?? {}), [userId]: readAt }, openedAtBy: { ...(m.openedAtBy ?? {}), [userId]: readAt } };
  });
  // Nothing they had not read already: nothing to redraw (see sameRows).
  return changed ? { ...prev, messages } : prev;
}

/**
 * Messages fetched afresh (a catch-up after the phone slept, a chat just
 * opened) laid over what the app holds: new ones added in time order, ones
 * already here updated in place (an edit, a reaction, who has read it), each chat's list and
 * its last-active time brought up to date, and anything new from someone
 * else counted as unread unless that chat is open.
 */
function mergeFetchedMessages(prev: AppState, fetched: Message[], me: ID, openChat?: ID): AppState {
  if (!fetched.length) return prev;
  const byId = new Map(prev.messages.map((m) => [m.id, m]));
  let changed = false;
  const added: Message[] = [];
  for (const m of fetched) {
    const had = byId.get(m.id);
    if (!had) { added.push(m); byId.set(m.id, m); changed = true; continue; }
    const readAtBy = withReaders(had.readAtBy, m.readAtBy);
    const openedAtBy = withReaders(had.openedAtBy, m.openedAtBy);
    // (Edited here, and that still on its way: the words here are the newer ones.)
    const { body, editedAt } = editUnderWay(m.id) ? had : m;
    if (readAtBy !== had.readAtBy || openedAtBy !== had.openedAtBy || had.body !== body || had.editedAt !== editedAt || JSON.stringify(had.reactions ?? {}) !== JSON.stringify(m.reactions ?? {})) {
      byId.set(m.id, { ...had, body, editedAt, reactions: m.reactions, readAtBy, openedAtBy });
      changed = true;
    }
  }
  // Each chat's share of what came. One already here only for a reply's
  // quote, and in this run of messages, joins its chat now too.
  const cameIn = new Map<ID, ID[]>();
  for (const m of fetched) cameIn.set(m.conversationId, [...(cameIn.get(m.conversationId) ?? []), m.id]);
  const touched = new Set(added.map((m) => m.conversationId));
  for (const c of prev.conversations) if (cameIn.get(c.id)?.some((id) => !c.messageIds.includes(id))) touched.add(c.id);
  if (!changed && !touched.size) return prev;
  const messages = prev.messages.map((m) => byId.get(m.id)!).concat(added);
  const conversations = prev.conversations.map((c) => {
    if (!touched.has(c.id)) return c;
    // What the chat had loaded and what just came (a run with no gaps): never
    // a message that is here only for a reply's quote from further back,
    // outside that run (it would leave a gap above it).
    const inChat = inOrder([...c.messageIds, ...(cameIn.get(c.id) ?? [])], byId);
    // An event line ("Mira added Dev") is news, but never unread; nor is one your Hidden words hid (migration 117).
    const newFromOthers = added.filter((m) => m.conversationId === c.id && m.senderId !== me && m.kind !== 'system' && !m.hiddenByWords).length;
    const last = inChat[inChat.length - 1];
    return { ...c, messageIds: inChat.map((m) => m.id), updatedAt: last && last.createdAt > c.updatedAt ? last.createdAt : c.updatedAt, unreadCount: c.id === openChat ? c.unreadCount : c.unreadCount + newFromOthers };
  });
  return { ...prev, messages, conversations };
}

/** Messages gone from everywhere in the app: their chats' lists too, and one not opened yet no longer counts as unread. */
function withoutMessages(prev: AppState, gone: Set<ID>): AppState {
  if (!gone.size || !prev.messages.some((m) => gone.has(m.id))) return prev;
  const messages = prev.messages.filter((m) => !gone.has(m.id));
  const left = (c: Conversation) => messages.filter((m) => m.conversationId === c.id && unopened(m, prev.currentUserId)).length;
  return {
    ...prev,
    messages,
    conversations: prev.conversations.map((c) => (c.messageIds.some((id) => gone.has(id)) ? { ...c, messageIds: c.messageIds.filter((id) => !gone.has(id)), unreadCount: Math.min(c.unreadCount, left(c)) } : c)),
  };
}

/** People just read from the server, added to the ones held (a copy already here stays as it is). */
function addPeople(prev: AppState, got: User[]): AppState {
  const have = new Set(prev.users.map((u) => u.id));
  const fresh = got.filter((u) => !have.has(u.id));
  return fresh.length ? { ...prev, users: [...prev.users, ...fresh] } : prev;
}

/** Someone read again without the parts a refresh does not ask for (their streak; anyone's plans but yours): those stay as they were here. */
const readAgain = (now: User, was: User | undefined, me: ID): User => (!was ? now : {
  ...now, streak: now.streak ?? was.streak,
  ...(now.id === me || !was.profile.tournaments?.length ? {} : { profile: { ...now.profile, tournaments: was.profile.tournaments } }),
});
/**
 * Some of the players just read, laid into the ones here in their own places; the rest stay. `standing`: who is private,
 * suspended or up for a hit now, of everybody, so nobody who has gone private or been suspended is shown as before.
 */
function withSomePeople(here: User[], got: User[], me: ID, again: boolean, standing: LoadedData['standing']): User[] {
  const fresh = new Map(got.map((u) => [u.id, u]));
  const known = new Set(here.map((u) => u.id));
  const now = Date.now();
  const kept = here.map((u) => {
    const read = fresh.get(u.id);
    if (read) return again ? readAgain(read, u, me) : read;
    if (!standing || u.id === me || !UUID.test(u.id)) return u;
    const stands = standing.get(u.id);
    const up = stands?.openToHitUntil;
    const wasUp = u.openToHitUntil && Date.parse(u.openToHitUntil) > now ? u.openToHitUntil : undefined;
    if (!!u.isPrivate === !!stands?.isPrivate && !!u.suspended === !!stands?.suspended && wasUp === up) return u;
    return { ...u, isPrivate: stands?.isPrivate || undefined, suspended: stands?.suspended || undefined, openToHitUntil: up };
  });
  return [...kept, ...got.filter((u) => !known.has(u.id))];
}

/** Everyone something here is by, or with, whose profile this phone does not hold. Never anyone blocked, either way. */
function unknownPeople(s: AppState): ID[] {
  const known = new Set<ID>([...s.users.map((u) => u.id), ...s.blockedIds, ...s.blockedMeIds]);
  const out = new Set<ID>();
  const by = (id: ID | undefined) => { if (id && !known.has(id) && UUID.test(id)) out.add(id); };
  for (const c of s.conversations) c.participantIds.forEach(by);
  for (const m of s.messages) by(m.senderId);
  for (const n of s.notifications) by(n.actorId);
  for (const h of s.hitRequests) { by(h.authorId); h.joinedIds.forEach(by); }
  // Your groups: who is in them, and who is asking to be.
  for (const g of s.feedGroups) { g.members.forEach((m) => by(m.id)); g.requests.forEach(by); }
  if (Array.isArray(s.lessons)) for (const l of s.lessons) { by(l.coachUserId); by(l.playerId ?? undefined); }
  s.openLessons?.forEach((l) => by(l.coachUserId));
  if (s.practiceGroup && s.practiceGroup !== 'off') s.practiceGroup.rows.forEach((r) => by(r.id));
  for (const list of [s.posts, s.comments, s.stories, s.questions, s.answers]) for (const x of list) by(x.authorId);
  return [...out];
}

/** A chat's messages by these ids, once each, oldest first (ids with no message here are left out). */
function inOrder(ids: ID[], byId: Map<ID, Message>): Message[] {
  return [...new Set(ids)].map((id) => byId.get(id)).filter((m): m is Message => !!m).sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1));
}

/** The parts of a chat that change without a message of their own: who is in it, its name, photo, admins, and your mute. */
const chatDetails = (c: Conversation) => ({
  participantIds: c.participantIds, isGroup: c.isGroup, title: c.title, createdBy: c.createdBy,
  adminIds: c.adminIds, photoUrl: c.photoUrl, mutedUntil: c.mutedUntil,
  // Only when the answer has them: one that came without them says nothing about its hit.
  ...(c.hits ? { hits: c.hits } : {}),
});

/**
 * A chat fetched afresh laid over what the app holds. One already here takes
 * the server's word on its details (someone else may have added people,
 * renamed it or changed its photo) and its new messages merge in; one not
 * here yet is added whole.
 */
function applyFetchedChat(prev: AppState, got: { conversation: Conversation; messages: Message[] }, me: ID, openChat?: ID): AppState {
  const fresh = got.conversation;
  const had = prev.conversations.find((c) => c.id === fresh.id);
  if (!had) {
    const known = new Set(prev.messages.map((m) => m.id));
    return { ...prev, conversations: [fresh, ...prev.conversations], messages: [...prev.messages, ...got.messages.filter((m) => !known.has(m.id))] };
  }
  const details = chatDetails(fresh);
  const same = JSON.stringify(chatDetails(had)) === JSON.stringify(details);
  const next = same ? prev : { ...prev, conversations: prev.conversations.map((c) => (c.id === fresh.id ? { ...c, ...details } : c)) };
  return mergeFetchedMessages(next, got.messages, me, openChat);
}

/**
 * A chat made on this phone that the server keeps under another id (it
 * already had one with that person): its messages move over, and it folds
 * into the one already here, or simply takes the server's id.
 */
function foldChatInto(prev: AppState, from: ID, to: ID): AppState {
  if (from === to) return prev;
  const moving = prev.conversations.find((c) => c.id === from);
  const target = prev.conversations.find((c) => c.id === to);
  const messages = prev.messages.map((m) => (m.conversationId === from ? { ...m, conversationId: to } : m));
  if (!target) {
    return { ...prev, messages, conversations: prev.conversations.map((c) => (c.id === from ? { ...c, id: to } : c)) };
  }
  const inChat = inOrder([...target.messageIds, ...(moving?.messageIds ?? [])], new Map(messages.map((m) => [m.id, m])));
  const updatedAt = moving && moving.updatedAt > target.updatedAt ? moving.updatedAt : target.updatedAt;
  return {
    ...prev,
    messages,
    conversations: prev.conversations
      .filter((c) => c.id !== from)
      .map((c) => (c.id === to ? { ...c, messageIds: inChat.map((m) => m.id), updatedAt } : c)),
  };
}

/** A group name as the server keeps it (clean_chat_title, migration 54): one line, trimmed, at most 60 characters. Empty means no name. */
const cleanTitle = (title?: string) => (looksEmpty(title ?? '') ? undefined : cutWords(title!.replace(/\s+/g, ' ').trim(), 60).trim());

/** A group function's answer that is a refusal rather than the chat's id. */
/**
 * "Up for a hit today" as the map told it (map_players' open_until) laid
 * onto the people it is about. A teen's ring is never on their public
 * profile (migration 78): the map, which shows it only to friends who
 * follow each other with them, is the one place it comes from, so the pin,
 * the card and Who's up today all light up from here. Unchanged people keep
 * their objects (and nothing redraws when nobody changed).
 *
 * `fresh`: the rows map_players just answered with. Its open_until is the
 * whole answer (profile and settings row together, null when off), so for
 * anyone in it a ring turned off goes too. The old table never says, so
 * then a ring is only ever added. People it did not answer for keep theirs.
 */
function withMapRings(users: User[], seen: Record<ID, LastSeen>, me: ID | null, fresh: Record<ID, LastSeen> | null = null): User[] {
  let changed = false;
  const next = users.map((u) => {
    // How far they'd like to go for a hit (migration 120) comes with the ring, and goes with it.
    const now = u.id === me ? undefined : fresh?.[u.id];
    if (now) {
      if (u.openToHitUntil === now.openUntil && u.openToHitMiles === now.openMiles) return u;
      changed = true;
      return { ...u, openToHitUntil: now.openUntil, openToHitMiles: now.openMiles };
    }
    const row = u.id === me ? undefined : seen[u.id];
    const until = row?.openUntil;
    if (!until) return u;
    if (u.openToHitUntil && u.openToHitUntil > until) return u;
    if (u.openToHitUntil === until && (row?.openMiles === undefined || u.openToHitMiles === row.openMiles)) return u;
    changed = true;
    return { ...u, openToHitUntil: until, openToHitMiles: row?.openMiles ?? u.openToHitMiles };
  });
  return changed ? next : users;
}

/** How long Find Players' own copy may stand in for the map's fresh load before it is taken back off. */
const MAP_COPY_BRIDGE_MS = 8000;

/** The notes with this person's put in, or taken out (null). */
function withHitNote(notes: Record<ID, string>, who: ID, note: string | null): Record<ID, string> {
  const { [who]: _was, ...rest } = notes;
  return note ? { ...rest, [who]: note } : rest;
}

const isRefusal = (result: string): result is GroupRefusal | 'failed' => ['blocked', 'teen', 'full', 'not-admin', 'words', 'failed'].includes(result);

// In a browser, WHOOP's tennis sign-in (and Fitbit's, Oura's or Polar's) comes
// back in its own small window (?whoop=pending, ?tracker=…): that window
// hands the address to the one that opened it, which collects the sign-in
// (connectWhoop, connectTracker). A tracker's every answer goes back
// (?tracker=notlinked, unavailable, expired…), so the app says why it did not
// connect, as on a phone. Every other page load: nothing.
if (Platform.OS === 'web' && typeof window !== 'undefined' && /[?&](whoop=pending|tracker=)/.test(window.location?.search ?? '')) {
  try { WebBrowser.maybeCompleteAuthSession(); } catch { /* the opener has gone; trying again starts afresh */ }
}

/**
 * The server's rule for who you may reach (migration 54: group_fits for
 * groups, open_conversation for a new one-to-one chat): someone known to be
 * an adult, or anyone who follows you. Everyone else, a teen or an account
 * with no birthday given yet, waits until they follow you. The demo has no
 * server and its fixtures carry no ages, so there only someone marked as a
 * teen is closed; otherwise the whole demo would be locked.
 */
function openToYou(userId: ID, them: User | undefined, me: ID, edges: { followerId: ID; followingId: ID }[], source: AgeSource, told: OpennessMap, ask?: (id: ID) => void): boolean {
  if (edges.some((e) => e.followerId === userId && e.followingId === me)) return true;
  // Before migration 64 every profile carried its age; since, only the server's answer says.
  return knownOpen(them, userId, source, told, ask);
}

/** Why a new one-to-one chat was refused, naming who when the app knows them (see chatLockNote). */
function chatLockNoteFor(users: User[], userId: ID): string {
  const them = users.find((u) => u.id === userId);
  return chatLockNote(them ? named(them, users) : undefined);
}

/**
 * The same rows, in the same order, saying the same things. A list fetched
 * again (on every return to the app, and on live updates) that brought
 * nothing new keeps the list already held, so nothing redraws for it: each
 * new list redrew every screen that is open, a tap made meanwhile waiting
 * behind it (Oct 10, owner: "the buttons like the settings. msg
 * notifications, etc respond too slow").
 */
function sameRows<T>(held: readonly T[], fetched: readonly T[]): boolean {
  if (held === fetched) return true;
  if (held.length !== fetched.length) return false;
  for (let i = 0; i < held.length; i += 1) {
    if (held[i] !== fetched[i] && JSON.stringify(held[i]) !== JSON.stringify(fetched[i])) return false;
  }
  return true;
}

/** What a Follow button showed for someone when it was tapped: you follow them, you have asked to (a private account), or neither. */
type FollowSeen = 'following' | 'requested' | 'none';
/** The quick Follow being sent right now (followAsSeen), if any: for whom, and what its button showed on the tap. */
let followSeen: { id: ID; seen: FollowSeen } | null = null;

/**
 * Runs a quick Follow's own press (useQuickFollow), sent a moment after its tap, so that the follow in it only
 * goes through if the app still says what the button said on the tap. A Follow is a toggle: if anything else
 * followed them in between (first-move's Follow all, another Follow button for them, a check of whom you follow),
 * the tap's follow was already done, and sending it then undid it ("Unfollowed @x · Undo", the ask taken back for
 * a private account). toggleFollow then changes nothing for them; the rest of the press (a list keeping the row
 * on show) still runs.
 */
export function followAsSeen(userId: ID, seen: FollowSeen, press: () => void) {
  const was = followSeen;
  followSeen = { id: userId, seen };
  try { press(); } finally { followSeen = was; }
}

/**
 * The whole of what the app holds, in one: only for handing it on (AppStateLater). A part of a page reads useApp(), which
 * follows just what that part reads.
 */
const AppContext = createContext<AppContextValue | null>(null);
/**
 * Everything useApp() can give, by name, each handed down on its own (Dec 30, owner: "as smooth as instagrams"). With the
 * whole in one, every change redrew every part that read any of it: a like 2,700 parts, a message 2,900, nearly all of
 * them the same as before. Now a part is drawn again when something it reads has changed, and for nothing else, so keep
 * each of these the very same list or object while nothing in it changed. A new field of the app's state goes in here
 * too (TypeScript says so when it is missing).
 */
const PARTS = {
  currentUser: 1, actions: 1, seeing: 1, shownAtCourt: 1, ageSaysAdult: 1, isGuest: 1, guestLoaded: 1,
  guestPostsFailed: 1, ready: 1, healthIsReal: 1, authResolved: 1, defaultReaction: 1, currentUserId: 1,
  onboardingComplete: 1, error: 1, saved: 1, followingIds: 1, remoteLoaded: 1, ownPostsIn: 1, snapshotShown: 1,
  termsVersion: 1, savedAccounts: 1, followEdges: 1, feed: 1, followRequests: 1, mutedIds: 1, reportedIds: 1,
  blockedIds: 1, blockedMeIds: 1, alertIds: 1, paymentMethods: 1, defaultPaymentId: 1, tips: 1, sessions: 1,
  sessionTags: 1, sessionTagsReady: 1, manualStatsReady: 1, openness: 1, courtShown: 1, agesOnProfiles: 1,
  lastSeen: 1, lastSeenLoaded: 1, hitNotes: 1, hitNotesReady: 1, freeTimes: 1, freeTimesReady: 1, mapLive: 1, mapVisibility: 1, autoLogSharing: 1,
  teenMap: 1, newOnCourtside: 1, townPlayers: 1, cityBoards: 1, cityPages: 1, cityBoardsVisible: 1,
  pinnedQuestion: 1, hitRequests: 1, prefs: 1, contactsFindableLive: 1, joinAlertsLive: 1, questionAlertsLive: 1,
  hitNudgeAlertsLive: 1, partnerStreakAlertsLive: 1, catchUpAlertsLive: 1, addPhotoAlertsLive: 1,
  trackerHelpAlertsLive: 1, autoLogLive: 1, partnerStreaks: 1, hiddenWords: 1, reviewRequests: 1, reviewsOff: 1,
  reviewsFailed: 1, locationEnabled: 1, locationAsked: 1, detectedLocation: 1, detectedCoords: 1, users: 1, posts: 1,
  stories: 1, comments: 1, questions: 1, answers: 1, coaches: 1, coachingRequests: 1, integrations: 1,
  healthHistory: 1, achievements: 1, coachQuestions: 1, coachReplies: 1, coachApplications: 1, coachResults: 1,
  coachReviews: 1, conversations: 1, messages: 1, notifications: 1, detectedActivities: 1, courtFacts: 1,
  courtFollows: 1, courtNow: 1, courtRegulars: 1, courtRings: 1, courtToday: 1, myCourtReviews: 1, followedCourts: 1,
  courtExtras: 1, feedGroups: 1, feedGroupsAsked: 1, feedGroupsOn: 1, feedGroupsLooks: 1, feedGroupInvites: 1,
  feedGroupInvitesLive: 1, feedGroupSentInvites: 1, practiceGroup: 1, groupHours: 1, teamPractices: 1, practicePlans: 1, liveSession: 1,
  liveSessionRead: 1, hitPlays: 1, hitPlaysOn: 1, myPastHits: 1, yourPosts: 1, ties: 1, freshShown: 1, restComing: 1,
  lessons: 1, lessonSetup: 1, lessonPages: 1, openLessons: 1,
} satisfies Record<keyof AppContextValue, 1>;
const PART_KEYS = Object.keys(PARTS) as (keyof AppContextValue)[];
/** What a part says outside <AppProvider>. */
const OUTSIDE = Symbol('outside');
const partOf = {} as { [K in keyof AppContextValue]-?: Context<AppContextValue[K] | typeof OUTSIDE> };
/**
 * What useApp() gives: each name read from it while a part of a page is being drawn (`const { posts, actions } = useApp()`)
 * is one that part follows. Read later than that (in a tap, a timer, an effect), it is what the app holds at that moment,
 * and nothing is followed: appNow() says the same in plain sight.
 */
const reader = {} as AppContextValue;
for (const key of PART_KEYS) {
  const part = createContext<unknown>(OUTSIDE);
  (partOf as Record<string, Context<unknown>>)[key] = part;
  Object.defineProperty(reader, key, {
    enumerable: true,
    get: () => {
      let got: unknown;
      try { got = use(part); } catch { return newest?.[key]; }
      if (got === OUTSIDE) throw new Error('useApp must be used inside <AppProvider>');
      return got;
    },
  });
}
/** What the app holds right now, whoever asks (AppProvider keeps it up). */
let newest: AppContextValue | null = null;
/** Your saved posts' ids alone (`saved.postIds`): a saved thread does not redraw every bookmark. */
const SavedPostIdsContext = createContext<ID[] | null>(null);
const NO_USERS: User[] = [];
const NO_IDS: ID[] = [];
const NO_COMMENTS: Comment[] = [];
const NO_POSTS: Post[] = [];
const NO_ID_SET: ReadonlySet<ID> = new Set();
/** The list without the ones that are `out`: the very same list when none is. */
const without = <T,>(list: T[], out: (item: T) => boolean): T[] => (list.some(out) ? list.filter((item) => !out(item)) : list);

/** Hands one state of the app down to the pages inside, all its parts together: never one part newer than another. */
function handDown(held: AppContextValue | null, children: ReactNode) {
  let inside = children;
  for (const key of PART_KEYS) inside = createElement(partOf[key] as Context<unknown>, { value: held ? held[key] : OUTSIDE }, inside);
  return <AppContext.Provider value={held}><SavedPostIdsContext.Provider value={held ? held.saved.postIds : null}>{inside}</SavedPostIdsContext.Provider></AppContext.Provider>;
}

const emptyBootstrap: Bootstrap = {
  users: [],
  posts: [],
  stories: [],
  comments: [],
  questions: [],
  answers: [],
  coaches: [],
  coachingRequests: [],
  // Every source, none connected, from the first frame: a real account that opens
  // from its saved copy never gets the demo's list, and the Health screen needs one.
  integrations: withCatalog([]),
  healthHistory: [],
  achievements: [],
  coachQuestions: [],
  coachReplies: [],
  coachApplications: [],
  coachResults: [],
  coachReviews: [],
  conversations: [],
  messages: [],
  notifications: [],
  detectedActivities: [],
};

let idCounter = 0;
/** Real rows need real UUIDs; the fixtures keep their readable ids. */
const nextId = (prefix: string): string => {
  if (isSupabaseConfigured) return randomUUID();
  idCounter += 1;
  return `${prefix}-${Date.now().toString(36)}-${idCounter}`;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/**
 * A report about one thing: what it is and its id. The same list the server reads (stamp_report, migration 115; an open hit, 'hit-request', since 126; a tip since 128),
 * plus a coach review, a court note (its court and a key for its words) and a group (migration 145), each kept out of your sight on the screens that show them.
 */
const REPORTED_TARGET = /^(?:post|hit|hit-request|question|answer|comment|coach-question|coach-reply|tip|coach-review|court-note|group):(.+)$/;

/**
 * The made-up players, posts and threads the app ships with so a demo is
 * never empty — Dev Sharma, @junevolley and the rest.
 *
 * Once a real account is signed in they are dropped. A stranger cannot tell a
 * fixture from a person; a coaching request sent to a coach who does not exist
 * goes nowhere; and Apple rejects apps that present invented content as real.
 * Anything the database hands back carries a proper id and anything made on
 * this phone in a real session is given one, so the id is what tells them
 * apart. With no database configured nothing is dropped and the demo stands.
 */
function dropFixtures(state: AppState): AppState {
  if (!isSupabaseConfigured) return state;
  const real = <T extends { id: ID }>(rows: T[]) => rows.filter((row) => UUID.test(row.id));
  const users = state.users.filter((u) => UUID.test(u.id));
  const posts = real(state.posts);
  const questions = state.questions.filter((q) => UUID.test(q.id));
  const threads = new Set(questions.map((q) => q.id));
  const keep = new Set(posts.map((p) => p.id));
  return {
    ...state,
    users,
    posts,
    questions,
    stories: real(state.stories),
    comments: real(state.comments),
    answers: state.answers.filter((a) => UUID.test(a.id) || threads.has(a.questionId)),
    coaches: real(state.coaches),
    coachingRequests: real(state.coachingRequests),
    coachQuestions: real(state.coachQuestions),
    coachReplies: real(state.coachReplies),
    coachApplications: real(state.coachApplications),
    coachResults: real(state.coachResults),
    coachReviews: real(state.coachReviews),
    conversations: real(state.conversations),
    messages: real(state.messages),
    notifications: real(state.notifications),
    detectedActivities: real(state.detectedActivities),
    sessionTags: real(state.sessionTags),
    tips: real(state.tips),
    // The lists that only hold ids follow the things they point at.
    followingIds: state.followingIds.filter((id) => UUID.test(id)),
    followEdges: state.followEdges.filter((e) => UUID.test(e.followerId) && UUID.test(e.followingId)),
    mutedIds: state.mutedIds.filter((id) => UUID.test(id)),
    blockedIds: state.blockedIds.filter((id) => UUID.test(id)),
    alertIds: state.alertIds.filter((id) => UUID.test(id)),
    saved: {
      postIds: state.saved.postIds.filter((id) => keep.has(id)),
      // (Saved threads are kept on your settings row, and saved there as they are here: the whole list, always.)
      questionIds: realThreads(state.saved.questionIds),
    },
    // Invented sleep, recovery and calories — not this person's, and health
    // numbers read as fact. They go, and the Health screen simply shows
    // nothing until something real is connected.
    // (Once this account's own health has loaded, it stays through every reload.)
    healthHistory: state.healthIsReal ? state.healthHistory : [],
    // The list of what can be connected stays; the demo's "already connected,
    // synced two hours ago" does not.
    integrations: state.healthIsReal ? state.integrations : state.integrations.map((i) => (i.connected || i.readsWorkouts ? { ...i, connected: false, lastSyncedAt: undefined, readsWorkouts: undefined, readsAllWorkouts: undefined } : i)),
    // The demo's card on file. Nobody should open Payments and find a Visa
    // they never added.
    paymentMethods: [],
    defaultPaymentId: null,
  };
}

/** The terms version an account agreed to, from what is written on the account itself. */
const termsOf = (user: { user_metadata?: Record<string, unknown> }): string | null => {
  const version = user.user_metadata?.terms_version;
  return typeof version === 'string' ? version : null;
};

/**
 * Whether two lists of remembered logins are the same as far as anything
 * shows or uses them (when each was last saved is never shown). The list is
 * saved again at every open and every hourly token refresh; handing the app
 * an unchanged copy redrew every screen for nothing.
 */
const sameAccounts = (a: SavedAccount[], b: SavedAccount[]) => a.length === b.length && a.every((x, i) => {
  const y = b[i];
  return x.id === y.id && x.handle === y.handle && x.name === y.name && x.email === y.email && x.avatarUrl === y.avatarUrl && x.refreshToken === y.refreshToken;
});
/** The remembered logins as just saved, laid into the state only if something in them changed. */
const withAccounts = (savedAccounts: SavedAccount[]) => (prev: AppState): AppState => (sameAccounts(prev.savedAccounts, savedAccounts) ? prev : { ...prev, savedAccounts });

/** Whether an id names a row in Supabase rather than a fixture. */
const live = (...ids: (ID | null | undefined)[]) => isSupabaseConfigured && ids.every((id) => !!id && UUID.test(id));
/** The city the app knows where the phone is ("Courts near Raleigh", "Use my location · Raleigh, NC"), or none far from all of them: never the nearest however far (sweep Dec 29). */
const cityHere = (at: { lat: number; lng: number }): string | null => knownCityNear(at.lat, at.lng)?.name ?? null;

/** Where the app learns how the teen rules apply to `other` (see AgeSource). */
const ageSource = (s: Pick<AppState, 'currentUserId' | 'agesOnProfiles'>, other: ID | null | undefined): AgeSource =>
  !live(s.currentUserId, other) ? 'fixtures' : s.agesOnProfiles === false ? 'server' : 'ages';

/**
 * The people a post may tag: anyone the age rule keeps from you (sessionTags' localRefusal, the lock every picker
 * shows) is left off, except those it already tagged (`had`). The server does the same as the post is saved (migration 228).
 */
const taggable = (s: AppState, ids: ID[], had: ID[] = []): ID[] => ids.filter((id) => had.includes(id)
  || !localRefusal({ me: s.currentUserId, who: s.users.find((u) => u.id === id), follows: s.followEdges, source: ageSource(s, id), told: s.openness }));

/** How long what the server said about someone (migration 64) stands before it is asked again on their next showing: their follows change. */
const OPENNESS_KEPT = 10 * 60_000;
/** After a question that got no answer (no connection, say), how soon it may be asked again. */
const OPENNESS_RETRY = 30_000;

/** The moment of the oldest post in a batch: where the next page carries on from. */
const oldestOf = (posts: Post[]) => posts.reduce<string | null>((old, p) => (!old || p.createdAt < old ? p.createdAt : old), null);
/** The simulator proof only (simFeedPage): the demo's posts not yet paged in, newest first. Always empty elsewhere. */
const simHeldPosts: Post[] = [];

/**
 * Posts and comments that have just come down, added to the ones already
 * held. A copy already in hand is kept as it is: it may carry a like or a
 * comment made on this phone a moment ago that the database has not caught
 * up with.
 */
/** What is on screen now, in the shape the saved copy keeps (see data/snapshot). */
function snapshotOf(s: AppState, me: ID): RemoteData {
  const self = s.users.find((u) => u.id === me);
  return {
    users: s.users, posts: s.posts, comments: s.comments, stories: s.stories,
    followingIds: s.followingIds, followEdges: s.followEdges, savedPostIds: s.saved.postIds, followRequests: s.followRequests,
    // A one-to-one chat with nothing in it is left out: one opened here and never
    // written in lives only on this phone until its first message (see openConversationWith).
    conversations: s.conversations.filter((c) => !isDirectChat(c) || c.messageIds.length > 0), messages: s.messages, questions: s.questions, answers: s.answers,
    coachQuestions: s.coachQuestions, coachReplies: s.coachReplies, coachingRequests: s.coachingRequests, notifications: s.notifications,
    userState: {
      ...settingsRow(s),
      constraints: self?.profile.constraints,
    },
    tips: s.tips, coachApplications: s.coachApplications, coaches: s.coaches, coachReviews: s.coachReviews, coachResults: s.coachResults,
    sessions: s.sessions,
    hitRequests: s.hitRequests,
    // Who blocked you, so a cold start from this copy leaves them out of search before the fresh load.
    blockedMeIds: s.blockedMeIds,
    savesWhole: true,
    // Tracker sessions are left out: private health numbers stay off the saved copy on the device.
  };
}

/** Every id the saved copy put on screen. */
function idsIn(data: RemoteData): Set<string> {
  const ids = new Set<string>();
  const add = (list: { id: string }[]) => list.forEach((x) => ids.add(x.id));
  add(data.users); add(data.posts); add(data.comments); add(data.stories); add(data.questions); add(data.answers);
  add(data.notifications); add(data.tips);
  // A coach question its asker deleted on another phone comes off here too, answers and all.
  add(data.coachQuestions); add(data.coachReplies);
  return ids;
}

/**
 * The parts of a load that did not come (LoadedData) and of which this phone has nothing either: `own`, what is here is
 * this account's. `before`: the parts the load before left bare, which a stray row fetched by itself since does not fill.
 */
function bareParts(data: LoadedData, s: AppState, own: boolean, before: string[]): string[] {
  const here: [boolean, unknown[]][] = [
    [!data.sessions, s.sessions], [!data.conversations, s.conversations], [!data.notifications, s.notifications], [!data.questions, s.questions], [!data.coaches, s.coaches],
    [!data.hitRequests, s.hitRequests], [!data.activities, s.detectedActivities], [!data.coachQuestions, s.coachQuestions], [!data.coachingRequests, s.coachingRequests], [!data.followRequests, s.followRequests],
  ];
  const names = ['sessions', 'conversations', 'notifications', 'questions', 'coaches', 'hitRequests', 'activities', 'coachQuestions', 'coachingRequests', 'followRequests'];
  return names.filter((name, i) => here[i][0] && (!(own && here[i][1].length) || before.includes(name)));
}

/** What was done on this phone since a load set off, which its answer cannot know (store/sinceLoad). */
interface SinceLoad { held: Held; touched: ReadonlySet<string>; drafts: ReadonlyMap<ID, unknown> }

/**
 * The signed-in account's data laid over what is on screen. The same merge
 * serves the fresh load from the server and the saved copy shown before it
 * (fromSnapshot); `snap` is what that copy put up, so the fresh load can take
 * off anything the server no longer has. `own`: what is here is this very account's (its last load, or its copy), so it
 * may stand in for a part that did not come; the last account's never does. `part`: all of it, its first part (the chats
 * and the rest of the players still to come), or a refresh of what is here (`light`: neither of those is asked for).
 */
function mergeRemote(prev: AppState, data: LoadedData, me: ID, email: string | null | undefined, snap: Set<string> | null, fromSnapshot: boolean, settingsBase: string | null = null, since: SinceLoad | null = null, own = true, part: 'whole' | 'first' | 'light' = 'whole'): AppState {
    prev = leftBehind(prev, me);
    const remoteUsers = new Set(data.users.map((u) => u.id));
    const remotePosts = new Set(data.posts.map((p) => p.id));
    const remoteStories = new Set(data.stories.map((s) => s.id));
    const remoteComments = new Set(data.comments.map((c) => c.id));
    // Whatever the saved copy put on screen that the server no longer has (a
    // deleted post, a thread gone) comes off now rather than lingering.
    // Never your own profile: a load without it keeps the one on screen (see noProfileRow, below).
    const gone = (id: string) => id !== me && !!snap?.has(id);
    // Posts and Instants come a page at a time: one of the copy's older than
    // the fresh page is simply not in this page, not deleted, so it stays
    // (it may be the very one on screen). Only inside the page does missing mean gone.
    const floor = (list: { createdAt: string }[]) => list.reduce((min, x) => (x.createdAt < min ? x.createdAt : min), '\uffff');
    const postFloor = floor(data.posts);
    const storyFloor = floor(data.stories);
    // Threads, coach questions and tips come newest first, a page of them: past the end of a full one, the same holds. (Saved
    // threads older than the newest 300 left Saved and Profile again as a slow load landed, sweep Dec 29.) Less than a full
    // page is all there are, so then one that is missing is gone, however old. Notifications have none: a load brings the
    // month the list holds, and "Show older" goes on from the oldest one here, so a stray older one would hide a gap.
    const pageEnd = (list: { createdAt: string }[] | undefined, page: number) => (list && list.length >= page ? list[page - 1].createdAt : '');
    // (Threads: a first part and a refresh bring only the newest LIGHT_THREADS. A whole load reads its page in two goes, so
    // with one deleted in between it can come a few short of full.)
    const threadEnd = data.questions && data.questions.length >= (part === 'whole' ? FIRST_THREADS - 10 : LIGHT_THREADS) ? floor(data.questions) : '';
    const coachEnd = pageEnd(data.coachQuestions, FIRST_COACH_QUESTIONS);
    const tipEnd = pageEnd(data.tips, FIRST_TIPS);
    // The same for what was already here as the load set off: not in its answer, inside the stretch it brought, it is gone
    // from the server, and goes from here. Yours stay (`author`) in the lists that show a thing before it is saved and
    // keep no note of the save.
    const held = since?.held;
    const left = <T extends { id: ID; createdAt: string }>(here: T[], was: Set<ID> | undefined, theirs: T[] | undefined, author?: (x: T) => ID, end?: string): T[] => {
      if (!was || !theirs?.length) return here;
      const have = new Set(theirs.map((x) => x.id));
      const from = end || floor(theirs);
      return here.filter((x) => have.has(x.id) || !was.has(x.id) || x.createdAt <= from || author?.(x) === me);
    };
    /** What hangs under them: comments and replies come with their post or thread, the newest 100 of a thread's. So a load speaks only for those under one it brought, no older than that. */
    const spokenFor = <T extends { createdAt: string }>(theirs: T[] | undefined, parents: { id: ID }[], parent: (x: T) => ID) => {
      const runs = new Map(parents.map((p) => [p.id, [] as T[]]));
      for (const x of theirs ?? []) runs.get(parent(x))?.push(x);
      return (x: T) => { const run = runs.get(parent(x)); return !!run && !(run.length >= 100 && x.createdAt <= floor(run)); };
    };
    const leftUnder = <T extends { id: ID; createdAt: string }>(here: T[], was: Set<ID> | undefined, theirs: T[] | undefined, parents: { id: ID }[], parent: (x: T) => ID, author?: (x: T) => ID): T[] => {
      if (!was || !theirs) return here;
      const spoken = spokenFor(theirs, parents, parent);
      const have = new Set(theirs.map((x) => x.id));
      return here.filter((x) => !spoken(x) || have.has(x.id) || !was.has(x.id) || author?.(x) === me);
    };
    /** Whether a comment or reply of the copy's that did not come has gone: the load speaks for it, or what it was under has gone (`stay`: what is still here). */
    const wentUnder = <T extends { createdAt: string }>(theirs: T[] | undefined, parents: { id: ID }[], parent: (x: T) => ID, stay: { id: ID }[]) => {
      const spoken = spokenFor(theirs, parents, parent);
      const still = new Set(stay.map((p) => p.id));
      return (x: T) => spoken(x) || !still.has(parent(x));
    };
    let users = data.peoplePartial ? withSomePeople(prev.users, data.users, me, part === 'light', data.standing)
      : [...data.users, ...prev.users.filter((u) => !remoteUsers.has(u.id) && !gone(u.id))];
    // What the coach works around is private: it comes from your own
    // settings row and goes back into your profile here, on your phone only.
    const ownConstraints = data.userState?.constraints;
    if (ownConstraints) users = users.map((u) => (u.id === me ? { ...u, profile: { ...u.profile, constraints: ownConstraints } } : u));
    // Your age, once known, never goes back to unknown on the server. A load
    // that set off just before your birthday was saved (sign-up starts one
    // the moment the account exists) must not wipe it here, or the age
    // check would ask again.
    const ownAge = prev.users.find((u) => u.id === me)?.ageGroup;
    if (ownAge) users = users.map((u) => (u.id === me && !u.ageGroup ? { ...u, ageGroup: ownAge } : u));
    // A skipped birthday the same way (migration 162): a load from just before the skip does not ask again.
    if (prev.users.find((u) => u.id === me)?.birthdaySkipped) users = users.map((u) => (u.id === me ? { ...u, birthdaySkipped: true } : u));
    // Your numbers are worked out here, from what you logged and posted (computeStats): the ones already worked out stay until
    // they are again. The server's own, which can differ, took their place for a moment with every load, and every page that
    // shows anybody was drawn twice.
    const ownStats = prev.currentUserId === me && (prev.remoteLoaded || prev.snapshotShown) ? prev.users.find((u) => u.id === me)?.stats : undefined;
    if (ownStats) users = users.map((u) => (u.id === me ? { ...u, stats: ownStats } : u));
    // The profile row is created by a trigger; if it has not landed yet,
    // stand in for it so the screens have someone to show. Only when the
    // server has said there is no row (noProfileRow, see ownProfileRow):
    // a load that merely came back without it used to stand a blank profile
    // in for an account set up long ago, and send it to setup (owner, Oct 20:
    // "It's making me reinput everything and my account basically got reset").
    if (!remoteUsers.has(me) && !fromSnapshot && data.noProfileRow) {
      const handle = (email ?? 'player').split('@')[0].toLowerCase().replace(/[^a-z0-9_]/g, '') || 'player';
      // And create the real row, so what you do next actually saves.
      remote.ensureProfile(me, handle, handle);
      users = [{
        id: me, handle, name: handle, bio: '', location: '', joinedAt: new Date().toISOString(), avatarSeed: me,
        isCoach: false, followers: 0, following: 0, profile: emptyProfile, achievementIds: [],
        stats: { sessionsLogged: 0, matchesPlayed: 0, matchesWon: 0, hoursOnCourt: 0, currentStreakDays: 0, longestStreakDays: 0 },
      }, ...users.filter((u) => u.id !== me)];
    }
    const self = users.find((u) => u.id === me);
    // Your settings: the server's, with anything changed here that it does not have yet (a block whose save failed, say)
    // kept on top, never undone by the load (`settingsBase`: what the server was last known to have).
    const ours = data.userState && settingsBase ? withServerSettings(prev, settingsBase, data.userState) : null;
    // Someone blocked here whose block the server had not heard of: its answer may still follow them, or have them following you.
    const blockedHere = new Set(ours && data.userState ? ours.blockedIds.filter((id) => !data.userState!.blockedIds.includes(id)) : []);
    // A load asks only for the follows with you in them. The ones between others, read for somebody's followers page, stay
    // (as this account: signedOut lets go of the last one's): that page, opened before the load was in, was left with 3
    // rows under "128 followers" (sweep Dec 29).
    const othersFollows = prev.currentUserId === me ? prev.followEdges.filter((e) => e.followerId !== me && e.followingId !== me) : [];
    // A load knows your saves only among the posts it brings (the newest page). For those its word stands; older ones you
    // saved stay saved, as Saved itself found them (it is asked again in full the next time it opens, loadSavedPosts).
    const pageSaves = new Set(data.savedPostIds);
    const savedPostIds = fromSnapshot || prev.currentUserId !== me ? data.savedPostIds : [
      ...data.savedPostIds.filter((id) => !prev.saved.postIds.includes(id)),
      ...prev.saved.postIds.filter((id) => pageSaves.has(id) || !remotePosts.has(id)),
    ];
    // A part whose own read failed is missing (LoadedData), never empty: what is here stays, until a load that brings it.
    /** A load's rows first, then the ones here it does not have, less those the saved copy put up that the server no longer has (`mayGo`: of these only). */
    const over = <T extends { id: ID }>(theirs: T[] | undefined, here: T[], mayGo: (x: T) => boolean = () => true): T[] => {
      if (!theirs) return here;
      const have = new Set(theirs.map((x) => x.id));
      return [...theirs, ...here.filter((x) => !have.has(x.id) && !(gone(x.id) && mayGo(x)))];
    };
    const never = () => false;
    const myChats = prev.conversations.filter((c) => c.participantIds.includes(me));
    const chats = data.conversations && data.messages && (data.conversations.length || data.messages.length)
      // (Nothing in this run is sending a message the saved copy has as on its way: it says "Not sent", and can be tapped again.)
      ? { conversations: data.conversations, messages: fromSnapshot ? settleCopied(data.messages) : data.messages } : { conversations: myChats, messages: prev.messages };
    const pollsHere = data.pollsMissed && own ? new Map(prev.questions.flatMap((q) => (q.poll ? [[q.id, q.poll] as const] : []))) : null;
    const threads = pollsHere?.size ? data.questions?.map((q) => (pollsHere.has(q.id) ? { ...q, poll: pollsHere.get(q.id) } : q)) : data.questions;
    const posts = [...data.posts, ...left(prev.posts, held?.posts, data.posts).filter((p) => !remotePosts.has(p.id) && !(gone(p.id) && p.createdAt >= postFloor))];
    const stories = [...data.stories, ...left(prev.stories, held?.stories, data.stories).filter((st) => !remoteStories.has(st.id) && !(gone(st.id) && st.createdAt >= storyFloor))];
    const commented = data.storyCommentsMissed ? data.posts : [...data.posts, ...data.stories];
    const commentWent = wentUnder(data.comments, commented, (c) => c.postId, [...posts, ...stories]);
    const questions = over(threads, left(prev.questions, held?.questions, data.questions, (q) => q.authorId), (q) => q.createdAt > threadEnd);
    // Your notifications: one that was here as the load set off and is not in its answer has gone (the comment it told of was
    // deleted), as far back as the answer goes: the oldest of a full page, else the month it asks for (an hour short of it, for
    // the clock). Older ones ("Show older") stay, as do ones filed here or come since. One changed on the server while the
    // load ran (in for your hit, then out: one row, filed anew) stays the newer one.
    const noteEnd = data.notifications && data.notifications.length >= FIRST_NOTES ? floor(data.notifications) : new Date((held?.at ?? Date.now()) - 31 * 86_400_000 + 3_600_000).toISOString();
    const noteHere = new Map(prev.notifications.map((n) => [n.id, n]));
    const theirNotes = data.notifications?.map((n) => { const was = noteHere.get(n.id); return was && was.createdAt > n.createdAt ? was : n; });
    const noteIn = new Set(theirNotes?.map((n) => n.id));
    const notesLeft = theirNotes && held ? prev.notifications.filter((n) => noteIn.has(n.id) || !held.notifications.has(n.id) || n.createdAt <= noteEnd) : prev.notifications;
    const coachQuestions = over(data.coachQuestions, left(prev.coachQuestions, held?.coachQuestions, data.coachQuestions, (q) => q.authorId, coachEnd), (q) => q.createdAt > coachEnd);
    const merged: AppState = {
      ...prev,
      users,
      posts,
      // (A comment of yours too: whoever posted may take it off, sweep Dec 30. One still on its way is not in `held`, so it stays.)
      comments: [...data.comments, ...leftUnder(prev.comments, held?.comments, data.comments, commented, (c) => c.postId).filter((c) => !remoteComments.has(c.id) && !(gone(c.id) && commentWent(c)))],
      stories,
      followingIds: blockedHere.size ? data.followingIds.filter((id) => !blockedHere.has(id)) : data.followingIds,
      // (Those between others are not in a load, nor in a refresh: they stay as they are here.)
      followEdges: [...(blockedHere.size ? data.followEdges.filter((e) => !blockedHere.has(e.followerId) && !blockedHere.has(e.followingId)) : data.followEdges), ...othersFollows],
      followRequests: data.followRequests ?? (own ? prev.followRequests : []),
      // The feed carries on from the oldest post that came with the open. (Or from where it had got to on this load's own
      // first part: the posts are the same, and the older page it asked for meanwhile is not asked for again.)
      feed: part === 'whole' && prev.freshShown && !prev.remoteLoaded && prev.currentUserId === me ? prev.feed : { cursor: oldestOf(data.posts), more: data.posts.length > 0 },
      // Your real conversations replace the demo ones once the messages tables exist.
      ...chats,
      // Saved discussions, coaching and notifications take the place of any local copy with the same id.
      // (A first part and a refresh have only the newest of the threads: the older ones here stay, threadEnd.)
      questions,
      answers: over(data.answers, leftUnder(prev.answers, held?.answers, data.answers, data.questions ?? [], (a) => a.questionId, (a) => a.authorId), wentUnder(data.answers, data.questions ?? [], (a) => a.questionId, questions)),
      coachQuestions,
      coachReplies: over(data.coachReplies, leftUnder(prev.coachReplies, held?.coachReplies, data.coachReplies, data.coachQuestions ?? [], (r) => r.questionId, (r) => r.coachUserId), wentUnder(data.coachReplies, data.coachQuestions ?? [], (r) => r.questionId, coachQuestions)),
      coachingRequests: over(data.coachingRequests, prev.coachingRequests, never),
      // Real coaches, with their services, reviews and results.
      coaches: data.coaches ?? (own ? prev.coaches : []),
      coachReviews: data.coachReviews ?? (own ? prev.coachReviews : []),
      coachResults: data.coachResults ?? (own ? prev.coachResults : []),
      sessions: data.sessions ?? (own ? prev.sessions : []),
      hitRequests: data.hitRequests ?? (own ? prev.hitRequests : []),
      // (An older saved copy has none either.)
      detectedActivities: data.activities ?? (own ? prev.detectedActivities : []),
      // Asked with the rest of the open (migration 62): names on posts and the people search follow it.
      sessionTagsReady: data.sessionTagsReady ?? prev.sessionTagsReady,
      // Which database this is (migration 64), from what the profiles came down with; a saved copy does not say.
      agesOnProfiles: !fromSnapshot && data.agesOnProfiles !== undefined ? data.agesOnProfiles : prev.agesOnProfiles,
      notifications: over(theirNotes, notesLeft),
      // An answer to an ask for a review that came with this load (a pull to refresh, say), or reviews
      // not on the database at the last read: your asks are read again the next time one shows, so
      // "Review asked" turns to how it went (catchUpNotifications does the same for one that comes alone).
      reviewRequests: prev.reviewsOff || data.notifications?.some((n) => n.kind === 'review' && !prev.notifications.some((x) => x.id === n.id)) ? null : prev.reviewRequests,
      tips: over(data.tips, left(prev.tips, held?.tips, data.tips, (t) => t.authorId), (t) => t.createdAt > tipEnd),
      coachApplications: over(data.coachApplications, prev.coachApplications, never),
      mutedIds: ours ? ours.mutedIds : data.userState ? data.userState.mutedIds : prev.mutedIds,
      blockedIds: ours ? ours.blockedIds : data.userState ? data.userState.blockedIds : prev.blockedIds,
      blockedMeIds: data.blockedMeIds ?? prev.blockedMeIds,
      paymentMethods: ours ? ours.paymentMethods : data.userState && data.userState.paymentMethods.length ? data.userState.paymentMethods : prev.paymentMethods,
      defaultPaymentId: ours ? ours.defaultPaymentId : data.userState?.defaultPaymentId ?? prev.defaultPaymentId,
      // The settings row carries map_visibility only once migration 63 has run: its key says the map's round 2 is live.
      mapVisibility: data.userState && data.userState.mapVisibility !== undefined ? data.userState.mapVisibility : prev.mapVisibility,
      mapLive: data.userState && data.userState.mapVisibility !== undefined ? true : prev.mapLive,
      // The settings row carries auto_log_audience only once migration 193 has run.
      autoLogSharing: data.userState && data.userState.autoLogSharing !== undefined ? data.userState.autoLogSharing : prev.autoLogSharing,
      // The settings row carries map_answered_at only once migration 78 has run.
      teenMap: data.userState?.teenMap ?? (data.userState ? 'off' : prev.teenMap),
      prefs: ours ? ours.prefs : data.userState
        ? {
          showActivity: data.userState.showActivity, pushLikes: data.userState.pushLikes, pushCoach: data.userState.pushCoach, pushMessages: data.userState.pushMessages ?? true, pushActivity: data.userState.pushActivity ?? true,
          pushMapFriends: data.userState.pushMapFriends ?? true, pushMapHits: data.userState.pushMapHits ?? true, pushMapPlayers: data.userState.pushMapPlayers ?? true, pushCourts: data.userState.pushCourts ?? true,
          contactsFindable: data.userState.contactsFindable ?? true,
          pushRecap: data.userState.pushRecap ?? true,
          // Migration 146: a database without them keeps what this phone has.
          pushJoined: data.userState.pushJoined ?? prev.prefs.pushJoined,
          pushStreak: data.userState.pushStreak ?? prev.prefs.pushStreak,
          pushQuestions: data.userState.pushQuestions ?? prev.prefs.pushQuestions,
          pushHitNudges: data.userState.pushHitNudges ?? prev.prefs.pushHitNudges,
          pushPartnerStreak: data.userState.pushPartnerStreak ?? prev.prefs.pushPartnerStreak,
          pushCatchUp: data.userState.pushCatchUp ?? prev.prefs.pushCatchUp,
          pushAddPhoto: data.userState.pushAddPhoto ?? prev.prefs.pushAddPhoto,
          pushTrackerHelp: data.userState.pushTrackerHelp ?? prev.prefs.pushTrackerHelp,
          autoLog: data.userState.autoLog ?? prev.prefs.autoLog,
        }
        : prev.prefs,
      // The settings row carries contacts_findable only once migration 89 has run (with no row yet, the load asks on its own).
      contactsFindableLive: data.userState?.contactsFindable !== undefined || data.contactsFindableReady ? true : prev.contactsFindableLive,
      joinAlertsLive: data.userState?.pushJoined !== undefined || data.alertSwitchesReady ? true : prev.joinAlertsLive,
      questionAlertsLive: data.userState?.pushQuestions !== undefined ? true : prev.questionAlertsLive,
      hitNudgeAlertsLive: data.userState?.pushHitNudges !== undefined ? true : prev.hitNudgeAlertsLive,
      partnerStreakAlertsLive: data.userState?.pushPartnerStreak !== undefined ? true : prev.partnerStreakAlertsLive,
      catchUpAlertsLive: data.userState?.pushCatchUp !== undefined ? true : prev.catchUpAlertsLive,
      addPhotoAlertsLive: data.userState?.pushAddPhoto !== undefined ? true : prev.addPhotoAlertsLive,
      trackerHelpAlertsLive: data.userState?.pushTrackerHelp !== undefined ? true : prev.trackerHelpAlertsLive,
      autoLogLive: data.userState?.autoLog !== undefined ? true : prev.autoLogLive,
      // The settings row carries city_boards only once migration 196 has run.
      cityBoardsVisible: data.userState?.cityBoards ?? (data.userState ? null : prev.cityBoardsVisible),
      // The saved copy shows the app; only the server's answer counts as loaded (live updates, settings sync and retries wait for it).
      remoteLoaded: fromSnapshot || part === 'first' ? prev.remoteLoaded : true,
      // The first part of a load shows the app as the copy does: something to look at while the rest is on its way.
      snapshotShown: fromSnapshot || part === 'first' ? true : prev.snapshotShown,
      freshShown: fromSnapshot ? prev.freshShown : true,
      // (Not with a copy of this account's up: its chats are the ones on screen.)
      restComing: part === 'first' ? !own || prev.restComing : false,
      ready: true,
      saved: { ...prev.saved, postIds: savedPostIds, questionIds: ours ? ours.saved.questionIds : data.userState ? data.userState.savedQuestionIds : prev.saved.questionIds },
      currentUserId: me,
      // Finished the quiz on any device, or (older accounts) set a goal in it.
      onboardingComplete: prev.onboardingComplete || !!self?.profile.onboardedAt || (self?.profile.goals.length ?? 0) > 0,
      authResolved: true,
      error: null,
    };
    // And what was done here since the load set off stays done.
    return dropFixtures(since && prev.currentUserId === me ? keepDoneHere(merged, prev, me, since.held, since.touched, since.drafts) : merged);
}

/** The thing a take-down is about, wherever the app holds it (a comment on an Instant sits with the post comments). */
function heldItem(s: Pick<AppState, 'posts' | 'stories' | 'comments' | 'questions' | 'answers' | 'coachQuestions' | 'coachReplies'>, kind: TakedownKind, id: ID): { removed?: Removed; authorId?: ID; coachUserId?: ID } | undefined {
  switch (kind) {
    case 'post': return s.posts.find((x) => x.id === id);
    case 'hit': return s.stories.find((x) => x.id === id);
    case 'comment': case 'hit-comment': return s.comments.find((x) => x.id === id);
    case 'question': return s.questions.find((x) => x.id === id);
    case 'answer': return s.answers.find((x) => x.id === id);
    case 'coach-question': return s.coachQuestions.find((x) => x.id === id);
    default: return s.coachReplies.find((x) => x.id === id);
  }
}

/** Said as a suspended account opens the app, and again whenever something it tries is turned down for it. */
const SUSPENDED_NOTE = { title: 'Your account is suspended', body: 'You can still look around, but you can’t post, comment, reply or message.', icon: 'alert-circle-outline' };

/** Someone suspended or let back in, on the copy held here: every page then agrees, before the next load brings it. */
function markSuspended(prev: AppState, userId: ID, suspended: boolean): AppState {
  return { ...prev, users: prev.users.map((u) => (u.id === userId ? { ...u, suspended: suspended || undefined } : u)) };
}

/**
 * One thing marked taken down (or, with no `removed`, put back) where the
 * app holds it. Nothing else moves: a feed leaves it out by the mark, and
 * its author's own pages show the mark. Pure, for a setState updater.
 */
function markRemoved(prev: AppState, kind: TakedownKind, id: ID, removed: Removed | undefined): AppState {
  const mark = <T extends { id: ID; removed?: Removed }>(list: T[]): T[] =>
    list.map((x) => {
      if (x.id !== id) return x;
      const next = { ...x };
      if (removed) next.removed = removed; else delete next.removed;
      return next;
    });
  // Not held here (a report's post that never loaded, say): nothing changes, nothing redraws.
  if (!heldItem(prev, kind, id)) return prev;
  switch (kind) {
    case 'post': return { ...prev, posts: mark(prev.posts) };
    case 'hit': return { ...prev, stories: mark(prev.stories) };
    case 'comment': case 'hit-comment': return { ...prev, comments: mark(prev.comments) };
    case 'question': return { ...prev, questions: mark(prev.questions) };
    case 'answer': return { ...prev, answers: mark(prev.answers) };
    case 'coach-question': return { ...prev, coachQuestions: mark(prev.coachQuestions) };
    default: return { ...prev, coachReplies: mark(prev.coachReplies) };
  }
}

/** The ask about one item closed here as it was closed on the server (the demo, and an admin's own copy). */
function closeReview(prev: AppState, kind: TakedownKind, id: ID, status: Exclude<ReviewStatus, 'open'>): AppState {
  if (!prev.reviewRequests?.some((r) => r.kind === kind && r.targetId === id && r.status === 'open')) return prev;
  const at = new Date().toISOString();
  return { ...prev, reviewRequests: prev.reviewRequests.map((r) => (r.kind === kind && r.targetId === id && r.status === 'open' ? { ...r, status, closedAt: at } : r)) };
}

/** What a toast says when pushing a post to the bottom (or undoing it) did not go through. */
function demoteRefusal(result: DemoteResult, pushing: boolean): { title: string; body?: string } {
  if (result === 'refused') return { title: 'Only admins can do that' };
  if (result === 'not_ready') return { title: 'Push to bottom isn’t switched on yet', body: 'The server needs a quick update first. Nothing was changed.' };
  if (result === 'gone') return { title: 'This post isn’t here anymore' };
  return { title: pushing ? 'Couldn’t push it to the bottom' : 'Couldn’t undo it', body: 'Check your connection and try again.' };
}

/** Why a take-down or restore did not go through, for its toast. */
function moderationRefusal(result: ModerationResult, restoring: boolean): { title: string; body?: string } {
  if (result === 'refused') return { title: 'Only admins can do that' };
  if (result === 'not_ready') return { title: 'Taking things down isn’t switched on yet', body: 'Try again later.' };
  if (result === 'gone') return { title: 'It’s already gone', body: 'Whoever posted it has deleted it.' };
  return { title: restoring ? 'Couldn’t put it back. Try again.' : 'Couldn’t take it down. Try again.' };
}

/** The reasons a post is turned down that trying again cannot change, each already in words for the player (remote's uploadMedia and insertPost). */
const POST_REFUSED = /too big to send|^Only photos and videos|^A post can tag up to|^The caption is too long|^You are not in that group|^Groups (are not|aren’t) switched on/;
/**
 * Why something did not go up, as the player is told it, and whether trying again could work. Anything the app did not
 * write itself ("Failed to fetch", "upload 500: ...") is a bad connection as far as they can tell; the report still has it.
 */
function postFailure(error: unknown): { reason: string; retry: boolean } {
  const said = error instanceof Error ? error.message : '';
  if (POST_REFUSED.test(said) || offersTrim(said) || said === UPLOAD_LIMIT_REACHED || said === BLOCKED_WORDS_NOTE) return { reason: said, retry: false };
  // Nothing wrong with the post itself: it is kept, for when the account is let back in.
  if (said === SUSPENDED_WORDS) return { reason: said, retry: true };
  // Often only a phone short of memory for a moment, so the post is kept to try again.
  if (said === CHAT_PHOTO_UNREADABLE) return { reason: 'A photo couldn’t be prepared. Try again, or use another one.', retry: true };
  return { reason: /^Your (post|Instant) (could not|couldn’t) be saved/.test(said) ? said : 'Check your connection and try again.', retry: true };
}

/** A session that would not go, back in the log. */
const NOT_REMOVED = { title: 'That didn’t remove', body: 'Check your connection and try again.', icon: 'cloud-offline-outline' };

/** Every file a post carries from this phone. */
const postFiles = (post: Post): string[] => [...new Set([post.imageUrl, post.videoUrl, post.thumbnailUrl, ...(post.imageUrls ?? []), ...(post.slideVideos ?? [])])].filter((uri): uri is string => !!uri && isLocalMedia(uri));

/** One session tag as it was (`tag`), its name back on the tagger's posts if they had said yes: for a change to it the server did not take. */
function putBackTag(prev: AppState, tag: SessionTag): Pick<AppState, 'posts' | 'sessionTags'> {
  const who = tag.status === 'accepted' ? prev.users.find((u) => u.id === tag.taggedId) : undefined;
  return {
    posts: who ? patchWith(prev.posts, tag.taggerId, tag.sessionId, who.id, withEntry(who, tag.role)) : prev.posts,
    sessionTags: prev.sessionTags.some((t) => t.id === tag.id) ? prev.sessionTags.map((t) => (t.id === tag.id ? tag : t)) : [...prev.sessionTags, tag],
  };
}

/** Threads that turned out to be gone from the server, off the screen with their replies. */
function withoutThreads(prev: AppState, went: ReadonlySet<ID>): AppState {
  if (!went.size) return prev;
  return { ...prev, questions: prev.questions.filter((q) => !went.has(q.id)), answers: prev.answers.filter((a) => !went.has(a.questionId)) };
}

/** Threads fetched past the first load, with their replies: only the ones not here yet. */
function addThreads(prev: AppState, got: { questions: Question[]; answers: Answer[] }): AppState {
  const have = new Set([...prev.questions, ...prev.answers].map((x) => x.id));
  const questions = got.questions.filter((q) => !have.has(q.id));
  if (!questions.length) return prev;
  const added = new Set(questions.map((q) => q.id));
  return { ...prev, questions: [...prev.questions, ...questions], answers: [...prev.answers, ...got.answers.filter((a) => added.has(a.questionId) && !have.has(a.id))] };
}

/**
 * One id put back where it was in a list (`was`: the list before it was taken off): just before the next of those that
 * followed it, or after the last of those ahead of it. Undo on a mute used to put it at the very end, on a save at the top,
 * out of sight both times (sweep Dec 29).
 */
function putBackId(now: ID[], was: ID[], id: ID): ID[] {
  if (now.includes(id)) return now;
  const from = was.indexOf(id);
  const next = from < 0 ? undefined : was.slice(from + 1).find((x) => now.includes(x));
  const last = from < 0 ? undefined : was.slice(0, from).reverse().find((x) => now.includes(x));
  const at = next !== undefined ? now.indexOf(next) : last !== undefined ? now.indexOf(last) + 1 : 0;
  return [...now.slice(0, at), id, ...now.slice(at)];
}

/** Posts (or sessions) taken off here put back where they were (`was`: the list before), any that came back meanwhile left as they are. */
function putBackPosts<T extends { id: ID }>(now: T[], was: T[], off: T[]): T[] {
  const have = new Set(now.map((p) => p.id));
  const back = off.filter((p) => !have.has(p.id));
  if (!back.length) return now;
  const posts = [...now];
  for (const p of back) posts.splice(Math.min(Math.max(0, was.indexOf(p)), posts.length), 0, p);
  return posts;
}

function addPosts(prev: AppState, got: { posts: Post[]; comments: Comment[] }): AppState {
  const havePost = new Set(prev.posts.map((p) => p.id));
  const fresh = got.posts.filter((p) => !havePost.has(p.id));
  const haveComment = new Set(prev.comments.map((c) => c.id));
  const freshComments = got.comments.filter((c) => !haveComment.has(c.id));
  if (!fresh.length && !freshComments.length) return prev;
  // Each post says who saved it: one of yours shows its bookmark filled wherever it came from (the feed further down, a
  // player's page, search), and a tap takes the save off rather than saving it twice.
  const me = prev.currentUserId;
  const mine = me ? fresh.filter((p) => p.savedBy?.includes(me) && !prev.saved.postIds.includes(p.id)).map((p) => p.id) : [];
  return {
    ...prev, posts: [...prev.posts, ...fresh], comments: [...prev.comments, ...freshComments],
    ...(mine.length ? { saved: { ...prev.saved, postIds: [...prev.saved.postIds, ...mine] } } : {}),
  };
}

/**
 * A profile's posts as fetched, onto the copies already held: any player on
 * a session's list there that the held copy lacks is added (never taken
 * off). Since migration 124 a player not known to be an adult is named on
 * someone else's post only for the people allowed to see them, through the
 * profile's own fetch, so the copy from the feed may not have them.
 */
function addSessionNames(prev: AppState, fetched: Post[]): AppState {
  const byId = new Map(fetched.filter((p) => p.session?.with?.length).map((p) => [p.id, p]));
  if (!byId.size) return prev;
  let changed = false;
  const posts = prev.posts.map((p) => {
    const named = withNamesOf(p, byId.get(p.id));
    if (named !== p) changed = true;
    return named;
  });
  return changed ? { ...prev, posts } : prev;
}

/** One post with any player on its session's list that only the other copy of it (`from`) names. */
function withNamesOf(p: Post, from: Post | undefined): Post {
  if (!p.session || !from?.session?.with) return p;
  const had = p.session.with ?? [];
  const extra = from.session.with.filter((w) => !had.some((h) => h.id === w.id));
  if (!extra.length) return p;
  const list = [...had, ...extra];
  return { ...p, session: { ...p.session, with: [...list.filter((w) => w.role === 'opponent'), ...list.filter((w) => w.role !== 'opponent')] } };
}

/**
 * Where a reply goes: under the top comment of the thread it answers (one
 * level, the way Instagram keeps it), answering the comment that was tapped.
 * Nothing when there is no such comment on this post or Instant.
 */
function replyFields(comments: Comment[], replyTo: ID | undefined, targetId: ID): Pick<Comment, 'parentId' | 'replyToId'> {
  const answered = replyTo ? comments.find((c) => c.id === replyTo && c.postId === targetId) : undefined;
  return answered ? { parentId: answered.parentId ?? answered.id, replyToId: answered.id } : {};
}

/**
 * Who a new comment tells, on this screen (the database files the real ones,
 * migration 56): the writer of the comment it answers hears "replied to your
 * comment"; the owner hears "commented" unless they were the one answered;
 * an @mention never tells either of them twice. Pure, for a setState updater.
 */
function notifyComment(state: AppState, comment: Comment, ownerId: ID | undefined, targetKind: 'post' | 'hit', mentions: boolean): AppState {
  const repliedTo = comment.replyToId ? state.comments.find((c) => c.id === comment.replyToId)?.authorId : undefined;
  const preview = snippet(comment.body);
  let next = state;
  if (repliedTo) next = withNotification(next, { userId: repliedTo, actorId: comment.authorId, kind: 'comment-reply', targetId: comment.postId, targetKind, preview });
  if (ownerId && ownerId !== repliedTo) next = withNotification(next, { userId: ownerId, actorId: comment.authorId, kind: 'comment', targetId: comment.postId, targetKind, preview });
  return mentions ? notifyMentions(next, comment.body, comment.authorId, comment.postId, targetKind, [ownerId, repliedTo]) : next;
}

/** Comments heard live (or caught up on), each added once, with its post's or Instant's count. */
function addLiveComments(prev: AppState, got: Comment[], kind: 'post' | 'hit'): AppState {
  const have = new Set(prev.comments.map((c) => c.id));
  const fresh = got.filter((c) => !have.has(c.id) && !prev.blockedIds.includes(c.authorId));
  // Each one shown is counted on its post or Instant, including any held but not yet counted.
  const shown = [...got.filter((c) => have.has(c.id)), ...fresh];
  // One your Hidden words hid (migration 117), or a reply under it, is not counted for you, its owner.
  const hiddenIds = new Set([...prev.comments, ...fresh].filter((c) => c.hiddenByWords).map((c) => c.id));
  const grow = <T extends { id: ID; commentIds: ID[] }>(x: T): T => {
    const missing = shown.filter((c) => c.postId === x.id && !hiddenIds.has(c.id) && !(c.parentId && hiddenIds.has(c.parentId)) && !x.commentIds.includes(c.id));
    if (!missing.length) return x;
    // Older than the newest one here, on a very busy post (remote's wholeCounts): it was counted already, by a stand-in, so it takes that one's place.
    const newest = x.commentIds.some(isStandIn) ? prev.comments.reduce((at, c) => (c.postId === x.id && c.createdAt > at ? c.createdAt : at), '') : '';
    let older = newest ? missing.filter((c) => c.createdAt < newest).length : 0;
    const kept = older ? x.commentIds.filter((id) => !(older > 0 && isStandIn(id) && older--)) : x.commentIds;
    return { ...x, commentIds: [...kept, ...missing.map((c) => c.id)] };
  };
  const posts = kind === 'post' ? prev.posts.map(grow) : prev.posts;
  const stories = kind === 'hit' ? prev.stories.map(grow) : prev.stories;
  const same = posts.every((x, i) => x === prev.posts[i]) && stories.every((x, i) => x === prev.stories[i]);
  if (!fresh.length && same) return prev;
  return { ...prev, comments: [...prev.comments, ...fresh], posts, stories };
}

/**
 * Your posts carrying a tracker's session, kept in step with its log, as the
 * server keeps them (migration 65): once logged (`activityId`, `log`) a post
 * says what the log says, its time staying the tracker's; once the log is
 * deleted (`deletedId`) a tracker's post goes back to "Tennis", with no names. A post from
 * a session logged by hand keeps what it said.
 */
function postsFollowLog(posts: Post[], me: ID, activityId: ID | null, log: PracticeSession | null, deletedId?: ID): Post[] {
  let changed = false;
  const next = posts.map((p) => {
    const s = p.session;
    if (p.authorId !== me || !s || !s.activityId) return p;
    if (log && s.activityId === activityId) {
      changed = true;
      const won = log.kind === 'match' && log.won !== undefined ? log.won : undefined;
      // The log's score too, on any tennis session (the server puts it on, migration 91; a practice's too since Oct 6).
      const sets = canScore(log.kind) && log.sets?.length ? log.sets : undefined;
      // A fitness session logged from a workout says what it was ("Run"), as the server writes it (migration 107).
      const workout = log.kind === 'fitness' && log.workout ? log.workout : undefined;
      const { won: _w, sets: _s, workout: _wk, ...rest } = s;
      return { ...p, session: { ...rest, kind: log.kind, focus: log.kind === 'match' && won !== undefined ? `Match · ${won ? 'Won' : 'Lost'}` : workout ? workoutName(workout) : log.kind.charAt(0).toUpperCase() + log.kind.slice(1), sessionId: log.id, day: log.day, ...(won !== undefined ? { won } : {}), ...(sets ? { sets } : {}), ...(workout ? { workout } : {}) } };
    }
    if (deletedId && s.sessionId === deletedId) {
      changed = true;
      // The names go with the log too, as the server takes them off. A workout's post goes back to what the workout was.
      const { kind: _k, won: _w, sessionId: _s, with: _with, sets: _sets, ...rest } = s;
      return { ...p, session: rest.workout ? { ...rest, kind: 'fitness' as const, focus: workoutName(rest.workout) } : { ...rest, focus: 'Tennis' } };
    }
    return p;
  });
  return changed ? next : posts;
}

/** Someone in a list of ids, or not: the list as it is when it already says so. */
const withOrWithout = (ids: ID[], id: ID, on: boolean): ID[] => (on ? (ids.includes(id) ? ids : [...ids, id]) : ids.includes(id) ? ids.filter((x) => x !== id) : ids);

/** You following someone, or not, with both counts and who follows whom: the store as it is when it already says so. */
function withFollow(prev: AppState, me: ID, userId: ID, on: boolean): AppState {
  if (prev.followingIds.includes(userId) === on) return prev;
  const delta = on ? 1 : -1;
  return {
    ...prev,
    followingIds: withOrWithout(prev.followingIds, userId, on),
    followEdges: on ? [...prev.followEdges, { followerId: me, followingId: userId }] : prev.followEdges.filter((e) => !(e.followerId === me && e.followingId === userId)),
    users: prev.users.map((u) =>
      u.id === me ? { ...u, following: Math.max(0, u.following + delta) }
      : u.id === userId ? { ...u, followers: Math.max(0, u.followers + delta) }
      : u,
    ),
  };
}

/** Your ask to follow a private account, waiting or not (its row on their list goes with it). */
function withAsk(prev: AppState, me: ID, userId: ID, on: boolean): AppState {
  if (prev.followRequests.some((r) => r.fromId === me && r.toId === userId) === on) return prev;
  return {
    ...prev,
    followRequests: on ? [...prev.followRequests, { fromId: me, toId: userId, createdAt: new Date().toISOString() }] : prev.followRequests.filter((r) => !(r.fromId === me && r.toId === userId)),
    notifications: on ? prev.notifications : prev.notifications.filter((n) => !(n.kind === 'follow-request' && n.actorId === me && n.userId === userId)),
  };
}

/** Someone's ask to follow you, as your notifications list it. */
const isTheirAsk = (n: Notification, requesterId: ID, me: ID) => n.kind === 'follow-request' && n.actorId === requesterId && n.userId === me;

/** Their ask to follow you, answered here but not on the server (no signal): back on your list, with its notification (`was`: before the answer). */
function withTheirAsk(prev: AppState, was: AppState, requesterId: ID, me: ID): AppState {
  const ask = was.followRequests.find((r) => r.fromId === requesterId && r.toId === me);
  return {
    ...prev,
    followRequests: !ask || prev.followRequests.some((r) => r.fromId === requesterId && r.toId === me) ? prev.followRequests : [...prev.followRequests, ask],
    notifications: putBackPosts(prev.notifications, was.notifications, was.notifications.filter((n) => isTheirAsk(n, requesterId, me))),
  };
}

/** Comments a delete took off that did not go through, back on their post or Instant (any already back are left as they are). */
function putBackComments(prev: AppState, gone: Comment[]): AppState {
  const have = new Set(prev.comments.map((c) => c.id));
  const back = gone.filter((c) => !have.has(c.id));
  if (!back.length) return prev;
  const grow = <T extends { id: ID; commentIds: ID[] }>(x: T): T => {
    const add = back.filter((c) => c.postId === x.id && !x.commentIds.includes(c.id)).map((c) => c.id);
    return add.length ? { ...x, commentIds: [...x.commentIds, ...add] } : x;
  };
  return { ...prev, comments: [...prev.comments, ...back], posts: prev.posts.map(grow), stories: prev.stories.map(grow) };
}

/** A comment deleted elsewhere: gone here too, with its replies (the database removes them with it). */
function dropComment(prev: AppState, commentId: ID): AppState {
  if (!prev.comments.some((c) => c.id === commentId)) return prev;
  const gone = new Set(prev.comments.filter((c) => c.id === commentId || c.parentId === commentId).map((c) => c.id));
  const shrink = <T extends { commentIds: ID[] }>(x: T): T => (x.commentIds.some((i) => gone.has(i)) ? { ...x, commentIds: x.commentIds.filter((i) => !gone.has(i)) } : x);
  return { ...prev, comments: prev.comments.filter((c) => !gone.has(c.id)), posts: prev.posts.map(shrink), stories: prev.stories.map(shrink) };
}

/**
 * Demo build in a browser: `?as=handle` on any address signs that fixture in
 * and keeps it for the tab, so a screen can be opened straight from its
 * address — which is how the design checks take their pictures. Never with a
 * real database, never on a phone. The iPhone Simulator's proof build (simDriver), bundled with
 * EXPO_PUBLIC_SIM_DRIVER=1 and EXPO_PUBLIC_SIM_SIGNED_IN=1, opens signed in to the demo every time, as a
 * phone keeps its session (Nov 2: the launch look follows the theme of a signed-in player from one open to
 * the next, which the demo's sign-in, forgotten at every open, could not show).
 */
const demoHandle: string | null = (() => {
  if (isSupabaseConfigured) return null;
  if (Platform.OS !== 'web') return process.env.EXPO_PUBLIC_SIM_DRIVER === '1' && process.env.EXPO_PUBLIC_SIM_SIGNED_IN === '1' ? 'you' : null;
  try {
    const asked = new URLSearchParams(window.location.search).get('as');
    if (asked) { window.sessionStorage.setItem('courtside-demo-as', asked); return asked; }
    return window.sessionStorage.getItem('courtside-demo-as');
  } catch { return null; }
})();

/**
 * Demo build in a browser: `?toast=tennis` puts up the "Tennis detected"
 * note for your waiting session, `?toast=workout` the "Activity detected"
 * one for your waiting run, so the Log it flow can be seen.
 */
const demoActivityToast: 'tennis' | 'workout' | null = (() => {
  if (isSupabaseConfigured || Platform.OS !== 'web') return null;
  try {
    const asked = new URLSearchParams(window.location.search).get('toast');
    return asked === 'tennis' || asked === 'workout' ? asked : null;
  } catch { return null; }
})();

/**
 * The note when a check files sessions. One: "Tennis detected" with its
 * time, heart rate and source, as always, or "Activity detected" ("Run · 32
 * min · 3.1 mi"; owner, Oct 5), each with Log it, which opens the composer
 * with it on (Oct 2): post it, or just log it. Two or three at once: how
 * many, and See them, which opens Notifications, where each one waits with
 * its own row. More than three (the past week, picked up once after the Oct
 * 5 update, or a watch or strap catching up; owner, Oct 5, "grouped noti"):
 * "5 workouts found", what they were and where from, and See them, which
 * opens their list (app/workouts-found), as their one row in Notifications
 * does. Your own numbers, for you only: the lock-screen push never carries
 * them (migration 58).
 *
 * Several that the server has logged by itself already (migration 185) say
 * "logged", as one does: "ready to log" made them look like they still had to be.
 */
function activityToast(count: number, newestFirst: DetectedActivity[], holdMs?: number, seenBy?: (a: DetectedActivity) => string) {
  const allLogged = newestFirst.length === count && newestFirst.every((a) => a.status === 'logged' && isTennisActivity(a));
  if (count > FOLD_OVER) {
    const ids = newestFirst.map((a) => a.id);
    const href = popUp.workoutsFound(ids);
    showToast({
      title: allLogged ? `${count} tennis sessions logged` : foundTitle(count, newestFirst.length === count && allTennisFound(ids, [], newestFirst)),
      body: allLogged ? foundLine(ids, [], newestFirst) : ids.length ? `${foundLine(ids, [], newestFirst)}. Tap to log.` : 'Tap to log them.',
      glyph: 'session',
      href,
      action: { label: 'See them', onPress: () => router.push(href as never) },
      ...(holdMs ? { holdMs } : {}),
    });
    return;
  }
  if (count > 1) {
    const allTennis = newestFirst.length === count && newestFirst.every(isTennisActivity);
    showToast({
      title: allLogged ? `${count} tennis sessions logged` : `${count} ${allTennis ? 'tennis sessions' : 'workouts'} picked up`,
      body: allLogged ? 'Open one to add a photo or the score.' : 'Each one is in Notifications, ready to log.',
      glyph: 'session',
      href: popUp.trackerConnected(),
      action: { label: 'See them', onPress: () => router.push('/notifications') },
      ...(holdMs ? { holdMs } : {}),
    });
    return;
  }
  const a = newestFirst[0];
  if (!a) return;
  const href = popUp.workoutFound(a.id);
  // Logged for you by the server (migration 185); who sees it is the player's setting (migration 193).
  if (a.status === 'logged' && isTennisActivity(a)) {
    const seen = seenBy?.(a) ?? 'Only you can see it';
    showToast({
      title: 'Tennis logged',
      body: [duration(a.minutes), seen.charAt(0).toLowerCase() + seen.slice(1)].join(' · '),
      glyph: 'session',
      href,
      action: { label: 'Post it', onPress: () => router.push(href as never) },
      ...(holdMs ? { holdMs } : {}),
    });
    return;
  }
  showToast({
    title: a.unsure ? 'Was this tennis?' : isTennisActivity(a) ? 'Tennis detected' : 'Activity detected',
    body: isTennisActivity(a)
      ? [duration(a.minutes), a.maxHr ? `${a.maxHr} max bpm` : null, pickSource({ type: 'tracker', activity: a })].filter(Boolean).join(' · ')
      : workoutLine(a),
    glyph: 'session',
    href,
    action: { label: 'Log it', onPress: () => router.push(href as never) },
    ...(holdMs ? { holdMs } : {}),
  });
}

/** The oldest of these threads' times (guest mode's Discussions page back from it), or null for none. */
const oldestAt = (xs: { createdAt: string }[]) => xs.reduce<string | null>((o, x) => (!o || Date.parse(x.createdAt) < Date.parse(o) ? x.createdAt : o), null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AppState>({
    ...emptyBootstrap,
    ready: false,
    // A demo handle on the address is signing in: the sign-in gate waits for it.
    authResolved: !isSupabaseConfigured && !demoHandle,
    currentUserId: null,
    onboardingComplete: false,
    error: null,
    saved: { postIds: [], questionIds: [] },
    defaultReaction: readDefaultReaction(),
    followingIds: [],
    followEdges: [],
    followRequests: [],
    feed: { cursor: null, more: false },
    remoteLoaded: false,
    snapshotShown: false,
    freshShown: false,
    restComing: false,
    termsVersion: undefined,
    savedAccounts: [],
    mutedIds: [],
    reportedIds: [],
    blockedIds: [],
    blockedMeIds: [],
    alertIds: [],
    paymentMethods: STARTER_PAYMENTS,
    defaultPaymentId: readDefaultPayment(),
    prefs: DEFAULT_PREFS,
    contactsFindableLive: false,
    // The demo has no server to ask: its switches all show.
    joinAlertsLive: !isSupabaseConfigured,
    questionAlertsLive: !isSupabaseConfigured,
    hitNudgeAlertsLive: !isSupabaseConfigured,
    partnerStreakAlertsLive: !isSupabaseConfigured,
    catchUpAlertsLive: !isSupabaseConfigured,
    addPhotoAlertsLive: !isSupabaseConfigured,
    trackerHelpAlertsLive: !isSupabaseConfigured,
    autoLogLive: !isSupabaseConfigured,
    partnerStreaks: null,
    hiddenWords: null,
    reviewRequests: null,
    reviewsOff: false,
    reviewsFailed: false,
    tips: [],
    sessions: [],
    sessionTags: [],
    sessionTagsReady: !isSupabaseConfigured,
    manualStatsReady: !isSupabaseConfigured,
    openness: {},
    courtShown: {},
    agesOnProfiles: null,
    lastSeen: {},
    lastSeenLoaded: false,
    hitNotes: isSupabaseConfigured ? {} : demoHitNotes,
    hitNotesReady: !isSupabaseConfigured,
    freeTimes: null,
    freeTimesReady: isSupabaseConfigured ? null : true,
    mapLive: isSupabaseConfigured ? null : true,
    mapVisibility: isSupabaseConfigured ? undefined : readDemoVisibility(),
    autoLogSharing: isSupabaseConfigured ? undefined : readDemoAutoLogSharing(),
    teenMap: isSupabaseConfigured ? 'off' : 'on',
    newOnCourtside: null,
    townPlayers: null,
    cityBoards: {},
    cityPages: {},
    // The demo has no server to ask: its switch shows, on.
    cityBoardsVisible: isSupabaseConfigured ? null : true,
    pinnedQuestion: null,
    ...emptyCourtLife,
    ...emptyFeedGroups,
    ...emptyLessons,
    ...emptyLiveSession,
    ...emptyHitPlays,
    hitRequests: [],
    locationEnabled: readFlag(LOCATION_KEY),
    locationAsked: readAsked(LOCATION_KEY),
    detectedLocation: null,
    detectedCoords: null,
  });

  useEffect(() => {
    let cancelled = false;
    fetchBootstrap()
      .then((data) => {
        if (cancelled) return;
        // The account may already be in — Supabase answers faster than the
        // fixtures' artificial delay — so the fixtures slot in underneath
        // whatever is there rather than replacing it.
        setState((prev) => {
          // A real account's saved copy or data is already up: the demo has no place under it.
          if (prev.snapshotShown || prev.remoteLoaded) return { ...prev, ready: true };
          const fixtures = { ...data, users: data.users.map(user => ({...user, readReceiptsEnabled: readReceiptPreference(user.id)})) };
          // The simulator proof only (simFeedPage): the newest page of the demo's posts now, the rest as older pages.
          let simFeed: AppState['feed'] | null = null;
          if (simFeedPage.size > 0) {
            const byTime = [...fixtures.posts].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
            fixtures.posts = byTime.slice(0, simFeedPage.size);
            simHeldPosts.splice(0, simHeldPosts.length, ...byTime.slice(simFeedPage.size));
            simFeed = { cursor: oldestOf(fixtures.posts), more: simHeldPosts.length > 0 };
          }
          const merge = <T extends { id: string }>(existing: T[], incoming: T[]) => {
            const seen = new Set(existing.map((item) => item.id));
            return [...existing, ...incoming.filter((item) => !seen.has(item.id))];
          };
          // With a real account on its way, none of the made-up people: a page opened from a link is up before the
          // account's data, and showed Dev Sharma's posts and the demo's alert count until it came (sweep, Dec 29).
          return dropFixtures({
            ...prev,
            ...fixtures,
            users: merge(prev.users, fixtures.users),
            posts: merge(prev.posts, fixtures.posts),
            comments: merge(prev.comments, fixtures.comments),
            stories: merge(prev.stories, fixtures.stories),
            questions: merge(prev.questions, fixtures.questions),
            notifications: merge(prev.notifications, fixtures.notifications),
            ...(simFeed ? { feed: simFeed } : null),
            ready: true,
          });
        });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setState((prev) => ({
          ...prev,
          ready: true,
          error: err instanceof Error ? err.message : 'Something went wrong loading CourtSide.',
        }));
      });
    return () => {
      cancelled = true;
    };
  }, []);

  /**
   * Real data sits on top of the fixtures: profiles, posts, stories and the
   * edges between them come from Supabase once someone is signed in, and the
   * fixtures fill in everything that has no table yet.
   */
  // Messages from other people arrive as they are sent; a chat that someone
  // else just started is fetched whole the first time it is heard from.
  const remoteLoaded = state.remoteLoaded;
  const currentUserForLive = state.currentUserId;
  // Whose chat photos may open here: the links are theirs alone, and go on every way out of the account (chatPhotos).
  // (Nothing yet while the login is still being read: null then is not signed out.)
  const signedOutNow = state.authResolved && !currentUserForLive;
  useEffect(() => {
    if (isSupabaseConfigured && (currentUserForLive || signedOutNow)) chatPhotoLinksOf(currentUserForLive);
  }, [currentUserForLive, signedOutNow]);
  // Bumped to reconnect: after the connection drops, and whenever the app comes back to the front.
  const [liveEpoch, setLiveEpoch] = useState(0);
  const dropRetries = useRef(0);
  // Groups someone took you out of, as they last stood here, for a chat that
  // is open on screen when it happens (see removedChat). Kept with who you
  // were, so another account on this phone never sees them.
  const removedChats = useRef(new Map<ID, { me: ID; chat: { conversation: Conversation; messages: Message[] } }>());
  // Messages you deleted for yourself, by account: every later fetch (a chat
  // opened, a catch-up, a reply's original) leaves them out, not only the
  // first load. Filled by that load, and added to the moment you delete one,
  // before the server has it.
  const hiddenMessages = useRef(new Map<ID, Set<ID>>());
  const hiddenFor = (me: ID) => {
    let set = hiddenMessages.current.get(me);
    if (!set) { set = new Set(); hiddenMessages.current.set(me, set); }
    return set;
  };
  const isHidden = (me: ID, messageId: ID) => !!hiddenMessages.current.get(me)?.has(messageId);
  const unhidden = (me: ID, list: Message[]) => {
    const set = hiddenMessages.current.get(me);
    return set?.size ? list.filter((m) => !set.has(m.id)) : list;
  };
  const chatUnhidden = (me: ID, got: { conversation: Conversation; messages: Message[] }) => {
    const set = hiddenMessages.current.get(me);
    if (!set?.size) return got;
    return { conversation: { ...got.conversation, messageIds: got.conversation.messageIds.filter((id) => !set.has(id)) }, messages: got.messages.filter((m) => !set.has(m.id)) };
  };
  /*
   * People met after the opening load, which is the only one that brings everyone: they joined since, then wrote to you,
   * followed you, posted or said yes to a hit. Asked for together, never one by one, and added to the ones held. Someone
   * the server has no profile for (a deleted account) is asked about once per account signed in here.
   */
  const people = useRef<{ me: ID | null; none: Set<ID>; asking: Map<ID, Promise<Set<ID> | null>> }>({ me: null, none: new Set(), asking: new Map() });
  const loadPeople = useCallback(async (ids: ID[]): Promise<'found' | 'none' | 'failed'> => {
    const me = stateRef.current.currentUserId;
    const here = new Set(stateRef.current.users.map((u) => u.id));
    const missing = [...new Set(ids)].filter((id) => !here.has(id));
    const some = ids.some((id) => here.has(id));
    if (!missing.length) return some ? 'found' : 'none';
    // The demo holds everyone there is; signed out of the live app, nobody was asked.
    if (!live(me)) return some ? 'found' : isSupabaseConfigured ? 'failed' : 'none';
    if (people.current.me !== me) people.current = { me, none: new Set(), asking: new Map() };
    const book = people.current;
    const want = missing.filter((id) => UUID.test(id) && !book.none.has(id));
    const fresh = want.filter((id) => !book.asking.has(id));
    if (fresh.length) {
      const ask: Promise<Set<ID> | null> = remote.fetchPeople(me!, fresh).then((got) => {
        // Another account meanwhile: not its answer to keep.
        if (stateRef.current.currentUserId !== me) return null;
        const found = new Set(got.map((u) => u.id));
        for (const id of fresh) if (!found.has(id)) book.none.add(id);
        if (got.length) setState((prev) => (prev.currentUserId === me ? addPeople(prev, got) : prev));
        return found;
      }).catch(() => null).finally(() => { for (const id of fresh) book.asking.delete(id); });
      for (const id of fresh) book.asking.set(id, ask);
    }
    const answers = await Promise.all([...new Set(want.map((id) => book.asking.get(id)))]);
    if (some || answers.some((found) => found && want.some((id) => found.has(id)))) return 'found';
    return answers.some((found) => !found) ? 'failed' : 'none';
  }, []);
  /** The people a refresh was about, as they are now: a new name, picture or level shows without the list of every player coming down again. */
  const freshenPeople = async (ids: ID[]): Promise<void> => {
    const me = stateRef.current.currentUserId;
    if (!live(me)) return;
    const got = await remote.fetchPeople(me!, ids).catch(() => [] as User[]);
    if (!got.length) return;
    setState((prev) => {
      if (prev.currentUserId !== me) return prev;
      const read = new Map(got.map((u) => [u.id, u]));
      let changed = false;
      const users = prev.users.map((u) => {
        const now = read.get(u.id);
        if (!now) return u;
        const next = readAgain(now, u, me!);
        if (JSON.stringify(next) === JSON.stringify(u)) return u;
        changed = true;
        return next;
      });
      return changed ? { ...prev, users } : prev;
    });
  };
  /** Whoever of these is new to this phone, read before what they did is shown, so it comes with their name. Never waits long. */
  const meet = async (ids: ID[]): Promise<void> => {
    const s = stateRef.current;
    const known = new Set<ID>([...s.users.map((u) => u.id), ...s.blockedIds, ...s.blockedMeIds]);
    const strangers = ids.filter((id) => !known.has(id) && UUID.test(id));
    if (!strangers.length || !live(s.currentUserId)) return;
    let cap: ReturnType<typeof setTimeout> | undefined;
    await Promise.race([loadPeople(strangers), new Promise<void>((resolve) => { cap = setTimeout(resolve, MEET_MS); })]);
    clearTimeout(cap);
  };
  /**
   * One chat fetched as it stands now and laid over what is here: who is in
   * it, its name, photo, admins and your mute, and its newest messages. A
   * group the server no longer has for you (someone took you out, or
   * everyone left) goes, with a note saying so: that is how a removed person
   * finds out. `open`: the chat is on screen, so nothing in it counts as unread.
   */
  const refreshChat = useCallback(async (conversationId: ID, open = false): Promise<'ok' | 'gone' | null> => {
    const me = stateRef.current.currentUserId;
    if (!me) return null;
    // Nothing to ask (the demo): it is here or it is not.
    if (!live(me, conversationId)) return stateRef.current.conversations.some((c) => c.id === conversationId) ? 'ok' : 'gone';
    // What others had written here as this set off: only these can have been unsent since (yours go through this phone).
    const theirs = stateRef.current.messages.filter((m) => m.conversationId === conversationId && m.senderId !== me && m.kind !== 'system');
    const mutedThen = stateRef.current.conversations.find((c) => c.id === conversationId)?.mutedUntil;
    const got = await remote.fetchConversationState(me, conversationId).catch(() => null);
    if (!got || stateRef.current.currentUserId !== me) return null;
    if (got === 'gone') {
      const had = stateRef.current.conversations.find((c) => c.id === conversationId);
      if (!had || !isGroupChat(had)) return 'gone';
      removedChats.current.set(conversationId, { me, chat: { conversation: had, messages: stateRef.current.messages.filter((m) => m.conversationId === conversationId) } });
      setState((prev) => ({
        ...prev,
        conversations: prev.conversations.filter((c) => c.id !== conversationId),
        messages: prev.messages.filter((m) => m.conversationId !== conversationId),
      }));
      showToast({ title: `You’re no longer in ${groupName(had, stateRef.current.users, me)}`, icon: 'people-outline', href: popUp.leftChat() });
      // A group's own chat: most likely you are out of the group too, and what is only for its members goes with it.
      if (had.feedGroupId && stateRef.current.feedGroupsOn) void loadGroupsRef.current?.();
      return 'gone';
    }
    const kept = chatUnhidden(me, got);
    // A chat with one person is nothing without them: someone new to this phone comes first.
    if (!isGroupChat(got.conversation)) { await meet(got.conversation.participantIds); if (stateRef.current.currentUserId !== me) return null; }
    // Unsent while this phone slept (the live word of it was missed): not in the newest messages the server has, though it
    // is as new as they are. It went on being readable here until the next full load.
    const since = got.page.since ? Date.parse(got.page.since) : -Infinity;
    const unsent = new Set(theirs.filter((m) => !got.page.ids.has(m.id) && Date.parse(m.createdAt) > since).map((m) => m.id));
    unsent.forEach((id) => heardUnsent(id));
    const had = stateRef.current.conversations.find((c) => c.id === conversationId);
    // Muted or unmuted here while it was being asked for (its Details ask as they open): that stands, not the answer's.
    if (had && had.mutedUntil !== mutedThen) kept.conversation = { ...kept.conversation, mutedUntil: had.mutedUntil };
    setState((prev) => applyFetchedChat(withoutMessages(prev, unsent), kept, me, open ? conversationId : undefined));
    // A hitting group's own chat under a new name, or with other people in it than here: the group changed too.
    const who = (c: Conversation) => [...c.participantIds].sort().join();
    if (had?.feedGroupId && (had.title !== got.conversation.title || who(had) !== who(got.conversation))) readGroupsSoon();
    return 'ok';
  }, []);
  // Your groups, read again a moment after something in a group's own chat says the group changed (its name, its photo, who
  // is in it): the group's card on Messages, its picture and its page all go by them, and went on showing the old ones until
  // a page that reads them was opened (sweep Dec 29). A burst of changes is one read.
  const groupsSoon = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const readGroupsSoon = () => {
    if (!stateRef.current.feedGroupsOn) return;
    clearTimeout(groupsSoon.current);
    groupsSoon.current = setTimeout(() => { void loadGroupsRef.current?.(); }, 600);
  };
  useEffect(() => () => clearTimeout(groupsSoon.current), []);
  // And the other way: a group read under a new name has its chat called that too, as the server keeps the two the same
  // (rename_group_chat_too). An open chat, and every list of chats, says the new name as soon as the group's page does.
  const namedGroups = state.feedGroups;
  useEffect(() => {
    if (!namedGroups.length) return;
    setState((prev) => {
      const names = new Map(prev.feedGroups.map((g) => [g.id, cleanTitle(g.name)]));
      const old = (c: Conversation) => { const now = c.feedGroupId ? names.get(c.feedGroupId) : undefined; return !!now && c.title !== now; };
      return prev.conversations.some(old) ? { ...prev, conversations: prev.conversations.map((c) => (old(c) ? { ...c, title: names.get(c.feedGroupId!) } : c)) } : prev;
    });
  }, [namedGroups]);
  // The newest message time the server itself gave, from the first load, the
  // live updates and catch-ups (everything up to it is here), for catching up
  // from. Never a time this phone put on a message of its own ("Sending…",
  // "Not sent", or one sent while the live connection was down), which
  // would skip what others sent meanwhile.
  const serverNewest = useRef<{ me: ID; at: number } | null>(null);
  const heardUpTo = (me: ID, list: Message[]) => {
    let at = serverNewest.current?.me === me ? serverNewest.current.at : 0;
    for (const m of list) { const t = Date.parse(m.createdAt); if (t > at) at = t; }
    if (at) serverNewest.current = { me, at };
  };
  // Whatever was sent while the phone slept or the connection was down, in one small ask:
  // every message newer than the newest one the server has given. And how far each chat was read
  // meanwhile, by the others and by you on another device, which the live word of it would have said.
  const catchUpMessages = useCallback(async () => {
    const me = stateRef.current.currentUserId;
    if (!me || !UUID.test(me) || !isSupabaseConfigured) return;
    // Before any (only a saved copy shown): the newest from someone else, which the server dated.
    const newest = serverNewest.current?.me === me ? serverNewest.current.at
      : stateRef.current.messages.reduce((t, m) => (m.senderId !== me && !m.sending && !m.failed ? Math.max(t, Date.parse(m.createdAt) || 0) : t), 0);
    const since = new Date((newest || Date.now() - 86_400_000) - 5000).toISOString();
    const [got, reads] = await Promise.all([
      remote.fetchMessagesSince(since).catch(() => [] as Message[]),
      // From a little earlier: a read is dated by the reader's own phone, whose clock may run behind.
      remote.fetchReadsSince(new Date(Date.parse(since) - 3_600_000).toISOString()).catch(() => []),
    ]);
    heardUpTo(me, got);
    const takeReads = () => {
      if (reads.length) setState((prev) => (prev.currentUserId === me ? reads.reduce((acc, r) => withRead(acc, me, r.conversationId, r.userId ?? me, r.readAt), prev) : prev));
    };
    const fresh = unhidden(me, got);
    if (!fresh.length) { takeReads(); return; }
    const known = new Set(stateRef.current.conversations.map((c) => c.id));
    const strangers = [...new Set(fresh.map((m) => m.conversationId).filter((cid) => !known.has(cid)))];
    // A chat someone else started (or a group you were added to) while you were away arrives whole.
    const started = (await Promise.all(strangers.map((cid) => remote.fetchConversation(me, cid).catch(() => null)))).filter(Boolean).map((got) => chatUnhidden(me, got!));
    await meet(started.flatMap((got) => got.conversation.participantIds));
    if (stateRef.current.currentUserId !== me) return;
    setState((prev) => {
      let next = started.reduce((acc, got) => (acc.conversations.some((c) => c.id === got.conversation.id) ? acc : { ...acc, conversations: [got.conversation, ...acc.conversations], messages: [...acc.messages, ...got.messages.filter((m) => !acc.messages.some((p) => p.id === m.id))] }), prev);
      next = mergeFetchedMessages(next, fresh.filter((m) => next.conversations.some((c) => c.id === m.conversationId)), me);
      return next;
    });
    takeReads();
    // A group already here that changed meanwhile (people added or gone, a
    // new name or photo) says so with an event line: fetch it as it stands.
    const changed = new Set(fresh.filter((m) => m.kind === 'system' && known.has(m.conversationId)).map((m) => m.conversationId));
    changed.forEach((cid) => { void refreshChat(cid); });
  }, [refreshChat]);
  // Back, or connected again: what the live word would have said meanwhile of what is already here. The chat in front is
  // fetched as it stands (an edit, a reaction, something unsent). In the list, each chat's last message is brought up to
  // date, a chat whose last one was unsent is fetched, and a group you are no longer in goes (refreshChat).
  const recheckChats = useCallback(async () => {
    const me = stateRef.current.currentUserId;
    if (!live(me)) return;
    const s = stateRef.current;
    const chats = s.conversations.filter((c) => live(c.id));
    const byId = new Map(s.messages.map((m) => [m.id, m]));
    const last = chats.map((c) => byId.get(c.messageIds[c.messageIds.length - 1])).filter((m): m is Message => !!m && !m.sending && !m.failed && live(m.id));
    // What was muted here as this set off. One changed here since, or whose change is still being saved, stands: the answer may be older.
    const mutedThen = new Map(chats.filter((c) => !writes.current.has(`mute:${c.id}`)).map((c) => [c.id, c.mutedUntil]));
    const [now, mine, mutes] = await Promise.all([
      remote.fetchMessagesNow(last.map((m) => m.id)).catch(() => null),
      remote.fetchMyChatIds(me!).catch(() => null),
      // Muted, or not any more, on another phone or computer (sweep Dec 30: the bell and the number went by the old one).
      remote.fetchMutes().catch(() => null),
    ]);
    if (stateRef.current.currentUserId !== me) return;
    if (mutes) {
      const instant = (iso?: string) => (iso ? Date.parse(iso) : 0);
      const other = (c: Conversation) => mutedThen.has(c.id) && c.mutedUntil === mutedThen.get(c.id) && !writes.current.has(`mute:${c.id}`)
        && instant(c.mutedUntil) !== instant(mutes.get(c.id)) && (mutes.has(c.id) || instant(c.mutedUntil) > Date.now());
      setState((prev) => (prev.currentUserId === me && prev.conversations.some(other) ? { ...prev, conversations: prev.conversations.map((c) => (other(c) ? { ...c, mutedUntil: mutes.get(c.id) } : c)) } : prev));
    }
    // (Only the ones still here: one taken away meanwhile does not come back.)
    if (now?.length) setState((prev) => { const here = new Set(prev.messages.map((m) => m.id)); return prev.currentUserId === me ? mergeFetchedMessages(prev, now.filter((m) => here.has(m.id)), me!) : prev; });
    const there = new Set(now?.map((m) => m.id));
    const again = new Set([
      ...(now ? last.filter((m) => m.senderId !== me && m.kind !== 'system' && !there.has(m.id)).map((m) => m.conversationId) : []),
      ...(mine ? chats.filter((c) => isGroupChat(c) && !mine.has(c.id)).map((c) => c.id) : []),
      ...chats.filter((c) => isChatInFront(c.id)).map((c) => c.id),
    ]);
    again.forEach((cid) => { void refreshChat(cid, isChatInFront(cid)); });
  }, [refreshChat]);
  // Whose live messages have been connected (or dropped) since they loaded: from then on, connecting is coming back.
  const heardChats = useRef<ID | null>(null);
  useEffect(() => {
    if (!isSupabaseConfigured || !remoteLoaded || !currentUserForLive || !UUID.test(currentUserForLive)) return;
    // Back to the front (a phone woken, a browser tab looked at again): reconnect and catch up. Not for a glance at
    // Control Center or the notification shade (comingBack): the app never left, and its connections are still up.
    // (One that did die meanwhile says so itself, and is tried again: `dropped`, below.)
    const wake = () => setLiveEpoch((n) => n + 1);
    const back = comingBack(DeviceState.currentState);
    const sub = DeviceState.addEventListener('change', (st) => { if (back(st)) wake(); });
    const onVisible = () => { if (typeof document !== 'undefined' && document.visibilityState === 'visible') wake(); };
    if (Platform.OS === 'web' && typeof document !== 'undefined') document.addEventListener('visibilitychange', onVisible);
    return () => { sub.remove(); if (Platform.OS === 'web' && typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVisible); };
  }, [remoteLoaded, currentUserForLive]);
  // "Opened the app today" (migration 110): once a day, on start and on coming
  // back to the front. Fire and forget; it never holds anything up.
  useEffect(() => {
    if (!isSupabaseConfigured || !remoteLoaded || !currentUserForLive || !UUID.test(currentUserForLive)) return;
    const me = currentUserForLive;
    // And, once a day, the phone's time zone when it changed, for the Monday recap at 8am your time (migration 130).
    const opened = () => { noteAppOpen(me); noteTimeZone(me); };
    opened();
    const sub = DeviceState.addEventListener('change', (st) => { if (st === 'active') opened(); });
    const onVisible = () => { if (typeof document !== 'undefined' && document.visibilityState === 'visible') opened(); };
    if (Platform.OS === 'web' && typeof document !== 'undefined') document.addEventListener('visibilitychange', onVisible);
    return () => { sub.remove(); if (Platform.OS === 'web' && typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVisible); };
  }, [remoteLoaded, currentUserForLive]);
  useEffect(() => {
    if (!isSupabaseConfigured || !remoteLoaded || !currentUserForLive || !UUID.test(currentUserForLive)) return;
    const me = currentUserForLive;
    let off: (() => void) | undefined;
    let offReads: (() => void) | undefined;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let emptied: ReturnType<typeof setTimeout> | undefined;
    /** Chats that messages are going from just now, each with whose. */
    const emptying = new Map<ID, Set<ID>>();
    let lateCatchUp: ReturnType<typeof setTimeout> | undefined;
    // Closing it ourselves (leaving, reconnecting) also reports "closed"; that is not a drop.
    let disposed = false;
    try {
      off = remote.onMessages({
        connected: () => {
          dropRetries.current = 0;
          const back = heardChats.current === me;
          heardChats.current = me;
          // Just opened: the load read them a moment ago, and what came since is asked for once, as its word starts coming (listening).
          if (!back && Date.now() - (wholeLoad.current?.me === me ? wholeLoad.current.at : 0) < JUST_READ_MS) {
            lateCatchUp = setTimeout(() => { lateCatchUp = undefined; if (!disposed) void catchUpMessages(); }, LISTENING_MS);
            return;
          }
          void catchUpMessages().then(() => { if (back && !disposed) void recheckChats(); });
        },
        listening: () => { clearTimeout(lateCatchUp); lateCatchUp = undefined; void catchUpMessages(); },
        // Dropped: try again after a moment, waiting a little longer each time (2s, 4s, 8s… up to 30s).
        dropped: () => {
          if (disposed || retry) return;
          heardChats.current = me;
          const wait = Math.min(30_000, 2000 * 2 ** dropRetries.current);
          dropRetries.current += 1;
          retry = setTimeout(() => setLiveEpoch((n) => n + 1), wait);
        },
        added: (arrived) => {
          // From someone you don't follow: asked whether your Hidden words hid it (migration 117) before it shows.
          const ask = arrived.senderId !== me && arrived.kind !== 'system' && !!arrived.body.trim() && !stateRef.current.followingIds.includes(arrived.senderId);
          if (ask) { void remote.heldMessageIds([arrived.id]).catch(() => [] as ID[]).then((held) => take(held.includes(arrived.id) ? { ...arrived, hiddenByWords: true } : arrived)); return; }
          take(arrived);
        },
        // An edit, or a reaction, from the other phone: the words and reactions update in place.
        // (Not the words of one you have edited again since: those here are newer, and still on their way.)
        changed: (message) => {
          const was = stateRef.current.messages.find((m) => m.id === message.id);
          const words = editUnderWay(message.id) ? {} : { body: message.body, editedAt: message.editedAt };
          setState((prev) => prev.messages.some((m) => m.id === message.id)
            ? { ...prev, messages: prev.messages.map((m) => (m.id === message.id ? { ...m, ...words, reactions: message.reactions } : m)) }
            : prev);
          // New words from someone you don't follow: asked again whether your Hidden words hide them (migration 117).
          if (!was || was.body === message.body || message.senderId === me || stateRef.current.followingIds.includes(message.senderId)) return;
          void remote.heldMessageIds([message.id]).catch(() => null).then((held) => {
            if (!held) return;
            const hidden = held.includes(message.id) || undefined;
            setState((prev) => ({ ...prev, messages: prev.messages.map((m) => (m.id === message.id && m.body === message.body ? { ...m, hiddenByWords: hidden } : m)) }));
          });
        },
        // Unsent by its sender: gone from this chat too, and from the banner if it is on one.
        removed: (messageId) => {
          const was = stateRef.current.messages.find((m) => m.id === messageId);
          heardUnsent(messageId);
          setState((prev) => withoutMessages(prev, new Set([messageId])));
          // All someone else wrote in a chat is gone: taken back, or their whole account is deleted. The chat is asked for as
          // it stands once the last has gone, so nothing more is written, and marked "Sent", to nobody, and they leave a
          // group's count and list of people with their words (sweep Dec 29: they stayed in both). Every chat they were in:
          // a deleted account goes from all of them in the same moment.
          if (!was || was.senderId === me || was.kind === 'system' || !stateRef.current.conversations.some((c) => c.id === was.conversationId)) return;
          emptying.set(was.conversationId, (emptying.get(was.conversationId) ?? new Set<ID>()).add(was.senderId));
          clearTimeout(emptied);
          emptied = setTimeout(() => {
            const chats = [...emptying];
            emptying.clear();
            if (stateRef.current.currentUserId !== me) return;
            for (const [chatId, whose] of chats) {
              const left = new Set(stateRef.current.messages.filter((m) => m.conversationId === chatId && m.kind !== 'system').map((m) => m.senderId));
              if ([...whose].some((id) => !left.has(id))) void refreshChat(chatId, isChatInFront(chatId));
            }
          }, 1200);
        },
      });
      function take(message: Message) {
        heardUpTo(me, [message]);
        if (stateRef.current.messages.some((m) => m.id === message.id) || isHidden(me, message.id)) return;
        const known = stateRef.current.conversations.some((c) => c.id === message.conversationId);
        if (known) {
          // An event line ("Mira added Dev", "Dev named the group…") is never unread.
          const system = message.kind === 'system';
          const stranger = !system && message.senderId !== me && !byId(stateRef.current.users).has(message.senderId);
          const add = () => setState((prev) => prev.messages.some((m) => m.id === message.id) ? prev : {
            ...prev,
            messages: [...prev.messages, message],
            conversations: prev.conversations.map((c) => c.id === message.conversationId
              // Never one your Hidden words hid (migration 117): no alert came for it, and it raises no badge.
              // Nor does it move the chat up the inbox: nothing about it should call for you.
              ? { ...c, messageIds: [...c.messageIds, message.id], updatedAt: message.hiddenByWords ? c.updatedAt : message.createdAt, unreadCount: message.senderId === me || system || message.hiddenByWords ? c.unreadCount : c.unreadCount + 1 }
              : c),
          });
          // As background work: in one go it redrew the whole open tab, holding up whatever the finger or the keys were doing.
          // (At once from someone new to this phone: their banner looks for the message here, below.)
          if (stranger) add(); else startTransition(add);
          // It also means the group itself changed (its people, name, photo
          // or admins): fetch it as it stands, so every screen shows it now.
          // A hitting group's photo is the group's own, so that is read again too.
          if (system) {
            void refreshChat(message.conversationId);
            if (stateRef.current.conversations.some((c) => c.id === message.conversationId && c.feedGroupId)) readGroupsSoon();
          }
          // Someone else's message drops in as a banner at the top (MessageBanner decides whether it shows);
          // never one your Hidden words hid (migration 117), as no alert came for it either.
          else if (message.senderId !== me && !message.hiddenByWords) {
            if (!stranger) heardMessage(message);
            // Someone new to this phone: the banner waits for their name (unless the message was taken back meanwhile).
            else void meet([message.senderId]).then(() => { if (stateRef.current.currentUserId === me && stateRef.current.messages.some((m) => m.id === message.id)) heardMessage(message); });
          }
          return;
        }
        // Whoever wrote is asked for alongside the chat, not after it: both are waited for before it shows.
        void meet([message.senderId]);
        void remote.fetchConversation(me, message.conversationId).then(async (fetched) => {
          if (!fetched) return;
          const got = chatUnhidden(me, fetched);
          await meet(got.conversation.participantIds);
          if (stateRef.current.currentUserId !== me) return;
          // Two written one after the other each bring the chat: the second finds it here and adds only its own message.
          setState((prev) => applyFetchedChat(prev, got, me));
          // A chat someone has just started with you: its first message gets a banner too (not one your Hidden words hid).
          if (message.senderId !== me && message.kind !== 'system' && !message.hiddenByWords) heardMessage(message);
        });
      }
      // Someone read your messages: "Read" shows under them straight away.
      offReads = remote.onReads((conversationId, userId, readAt, receipts) => {
        // Their Read receipts switch for this chat, when it changed (migration 141).
        if (receipts !== undefined) {
          setState((prev) => {
            const chat = prev.conversations.find((c) => c.id === conversationId);
            if (!chat || !chat.receiptsOffIds?.includes(userId) === receipts) return prev;
            const rest = (chat.receiptsOffIds ?? []).filter((id) => id !== userId);
            const next = receipts ? rest : [...rest, userId];
            return { ...prev, conversations: prev.conversations.map((c) => (c.id === conversationId ? { ...c, receiptsOffIds: next.length ? next : undefined } : c)) };
          });
        }
        if (readAt) setState((prev) => withRead(prev, me, conversationId, userId, readAt));
      });
    } catch { /* live updates are a nicety */ }
    return () => { disposed = true; if (retry) clearTimeout(retry); clearTimeout(emptied); clearTimeout(lateCatchUp); off?.(); offReads?.(); };
  }, [remoteLoaded, currentUserForLive, liveEpoch, catchUpMessages, recheckChats, refreshChat]);

  // Open hits, live: one posted, joined or called off anywhere is on Find
  // Players within seconds, and the list catches up whenever the app comes
  // back to the front (the subscription reconnects with liveEpoch).
  useEffect(() => {
    if (!isSupabaseConfigured || !remoteLoaded || !currentUserForLive || !UUID.test(currentUserForLive)) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let on = true;
    // A burst of changes (a join adds a row and touches the hit) is one ask. And one change is heard by every phone with the
    // app open: each waits a little of its own (`spread`), so they do not all ask for the list in the same moment.
    const refetch = (wait = 400) => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        void remote.fetchHits(currentUserForLive).then((hits) => { if (on && hits) setState((prev) => (sameRows(prev.hitRequests, hits) ? prev : { ...prev, hitRequests: hits })); }).catch(() => undefined);
      }, wait);
    };
    const spread = () => refetch(400 + Math.random() * 1600);
    // Connected: what changed meanwhile, once, as the word of changes starts coming; or without it, should it not say so.
    let off: (() => void) | undefined;
    try { off = remote.onHits({ changed: spread, connected: () => refetch(LISTENING_MS), listening: () => refetch() }); } catch { /* live updates are a nicety */ }
    return () => { on = false; if (timer) clearTimeout(timer); off?.(); };
  }, [remoteLoaded, currentUserForLive, liveEpoch]);

  // Calories and heart rate typed into a session (migration 154): asked once
  // whether the server keeps them, after the first load. A database without
  // them (or no answer) leaves the boxes hidden; the server never loses them.
  const statsReady = state.manualStatsReady;
  useEffect(() => {
    if (!isSupabaseConfigured || !remoteLoaded || !currentUserForLive || !UUID.test(currentUserForLive) || statsReady) return;
    let on = true;
    void remote.manualStatsReady().then((ready) => { if (on && ready) setState((prev) => (prev.manualStatsReady ? prev : { ...prev, manualStatsReady: true })); }).catch(() => undefined);
    return () => { on = false; };
  }, [remoteLoaded, currentUserForLive, statsReady, liveEpoch]);

  // Session tags (migration 62): asked once per account whether the server
  // has them; until it does, "Who you played" stays free text. Once it does,
  // your tags load and stay live: a "Waiting" turns into the name within
  // seconds of the other player accepting, and the list catches up whenever
  // the app comes back to the front (the subscription reconnects with liveEpoch).
  const tagsReady = state.sessionTagsReady;
  useEffect(() => {
    if (!isSupabaseConfigured || !remoteLoaded || !currentUserForLive || !UUID.test(currentUserForLive) || tagsReady) return;
    let on = true;
    void remote.sessionTagsReady().then((ready) => { if (on && ready) setState((prev) => (prev.currentUserId === currentUserForLive ? { ...prev, sessionTagsReady: true } : prev)); }).catch(() => undefined);
    return () => { on = false; };
  }, [remoteLoaded, currentUserForLive, tagsReady, liveEpoch]);
  useEffect(() => {
    if (!isSupabaseConfigured || !remoteLoaded || !currentUserForLive || !UUID.test(currentUserForLive) || !tagsReady) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let on = true;
    const refetch = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        void remote.mySessionTags().then((got) => {
          if (on && got) setState((prev) => {
            if (prev.currentUserId !== currentUserForLive) return prev;
            const posts = reconcileWith(prev.posts, currentUserForLive, prev.sessions, got, prev.users);
            // The same tags, every post already in line with them: nothing to redraw (see sameRows).
            return posts === prev.posts && sameRows(prev.sessionTags, got) ? prev : { ...prev, sessionTags: got, posts };
          });
        }).catch(() => undefined);
      }, 400);
    };
    let off: (() => void) | undefined;
    try { off = remote.onSessionTags(currentUserForLive, () => new Set(stateRef.current.sessionTags.map((t) => t.id)), refetch); } catch { refetch(); }
    return () => { on = false; if (timer) clearTimeout(timer); off?.(); };
  }, [remoteLoaded, currentUserForLive, tagsReady, liveEpoch]);

  // Notifications for other people are never sent from this phone: the
  // database files them itself when the real like, comment or follow is
  // saved (migration 18), so nobody can make one up. The ones filed in state
  // here (withNotification) only keep this screen up to date, and run the
  // demo, where there is no database.
  // Your own settings (mutes, blocks, saved threads, payment methods, switches) follow the account.
  const settingsNow = settingsJson(state);
  /** Keeps the saved copy now (keepCopy, below: it needs these). */
  const keepCopyRef = useRef<((me: ID) => void) | null>(null);
  // Kept with whose they were: a different account signed in starts from what it loaded, never from the last one's.
  // `json` is what was last sent up (or came down); '' while something here is still to send.
  const settingsSeen = useRef<{ who: ID; json: string } | null>(null);
  // Your settings as the server has them for certain: read from it, or saved with its yes. What was changed here since is
  // told apart by this, so an answer without it never undoes it (a block whose save failed used to undo itself with no
  // word on the next return to the app, Dec 14). Kept with the saved copy too, so closing the app does not lose the difference.
  const settingsKept = useRef<{ who: ID; json: string } | null>(null);
  // Changes made here, and how many of them have had an answer: equal when nothing is on its way up.
  const settingsCount = useRef({ made: 0, saved: 0 });
  // Saves that failed in a row, whether that has been said, and the timer to the next try.
  const settingsMissed = useRef<{ times: number; told: boolean; timer: ReturnType<typeof setTimeout> | null }>({ times: 0, told: false, timer: null });
  // Bumped to send what is still to send again.
  const [settingsTry, setSettingsTry] = useState(0);
  // Settings sent up with no yes for them (yet): any may have got there all the same, so what is sent next is told apart from
  // these too.
  const settingsTried = useRef<{ who: ID; json: string }[]>([]);
  // One save at a time: each sends what differs from what the server has, known once the one before it is answered.
  const settingsLine = useRef<Promise<unknown>>(Promise.resolve());
  const sendSettings = (me: ID, s: AppState): Promise<boolean> => {
    const now = settingsJson(s);
    const known = () => (settingsKept.current?.who === me ? [settingsKept.current, ...settingsTried.current.filter((x) => x.who === me)] : null);
    // As it is now, for a last save whose account has left the phone by its turn.
    const atCall = known();
    const run = settingsLine.current.then(async () => {
      const was = known() ?? atCall;
      if (!was) return false;
      // (Not for an account that has left the phone by its turn: what it sent is nothing to go by at its next log in.)
      if (settingsKept.current?.who === me) settingsTried.current = [...was.slice(1).filter((x) => x.json !== now), { who: me, json: now }];
      const ok = await remote.saveUserState(me, settingsRow(s), was.map((x) => settingsRowAt(s, x.json))).catch(() => false);
      // Only now is it known to be there.
      if (ok && settingsKept.current?.who === me) settingsKept.current = { who: me, json: now };
      if (ok) settingsTried.current = settingsTried.current.filter((x) => x.who !== me);
      return ok;
    });
    // The next one waits for its answer, but not for ever: a save has no limit of its own, and one lost on a dead connection
    // would hold back every change after it (a block, say). It counts among the tried ones meanwhile.
    settingsLine.current = Promise.race([run, new Promise((r) => { setTimeout(r, READ_LIMIT_MS); })]);
    return run;
  };
  const settingsToSend = (me: ID | null) => !!me && settingsSeen.current?.who === me && settingsSeen.current.json === '';
  const restSettings = () => {
    if (settingsMissed.current.timer) clearTimeout(settingsMissed.current.timer);
    settingsMissed.current = { times: 0, told: false, timer: null };
  };
  // The account whose settings row has been read from the server since it
  // signed in here. Until it has, the lists on screen may be empty only
  // because the read failed, so they are never sent up as they are: that
  // would wipe the account's blocks, mutes and saved threads on the server.
  const settingsRead = useRef<ID | null>(null);
  /**
   * Your own age in years, from your birthday as your settings row last
   * came down (remote UserState.ageYears): kept here only, never in what the
   * screens hold or the saved copy, for the heart-rate zones of your Apple
   * Health workouts (appleZones.ts).
   */
  const zoneAge = useRef<{ who: ID; years?: number } | null>(null);
  /**
   * Your settings row came down (`got`; null: there is none). Noted as what the server has, and whatever here it does not
   * have is marked to be sent (the effect below sends it). `base` is what the server was known to have as that read set off.
   */
  const landSettings = useCallback((me: ID, got: UserState | null, base: { who: ID; json: string } | null, load: boolean) => {
    const s = stateRef.current;
    settingsRead.current = me;
    // One of yours was saved (or they were read again) since that read set off: what is known is newer than this answer.
    if (settingsKept.current?.who === me && settingsKept.current !== base) return;
    const from = base?.who === me ? base.json : settingsJson(s);
    const server = got ? settingsJson({ ...s, ...settingsShown(s, settingsJson(s), got, load) }) : from;
    const here = settingsJson({ ...s, ...settingsShown(s, from, got, load) });
    settingsKept.current = { who: me, json: server };
    if (here === server) { settingsSeen.current = { who: me, json: server }; return; }
    // On its way up already: its own answer says the rest.
    if (settingsCount.current.saved !== settingsCount.current.made) return;
    settingsSeen.current = { who: me, json: '' };
    setSettingsTry((n) => n + 1);
  }, []);
  /**
   * Your settings row as just read (`got`; null: there is none), taken as
   * what the server has, with any change made here meanwhile kept on top
   * (and then sent up by the effect below).
   */
  const takeServerSettings = useCallback((me: ID, got: UserState | null) => {
    const s = stateRef.current;
    if (s.currentUserId !== me) return;
    if (got) zoneAge.current = { who: me, years: got.ageYears };
    const kept = settingsKept.current?.who === me ? settingsKept.current
      : settingsSeen.current?.who === me && settingsSeen.current.json ? settingsSeen.current : null;
    const merged = withServerSettings(s, kept?.json ?? settingsJson(s), got);
    if (settingsKept.current?.who !== me) settingsKept.current = kept;
    landSettings(me, got, kept, false);
    setState((prev) => (prev.currentUserId === me ? { ...prev, ...merged } : prev));
  }, [landSettings]);
  useEffect(() => {
    // Signed out: whoever signs in next (the same account too) starts from what it loads, not from this.
    if (!currentUserForLive) { settingsSeen.current = null; settingsRead.current = null; settingsKept.current = null; settingsTried.current = []; restSettings(); return undefined; }
    if (!isSupabaseConfigured || !remoteLoaded || !UUID.test(currentUserForLive)) return undefined;
    if (settingsSeen.current?.who !== currentUserForLive) { settingsSeen.current = { who: currentUserForLive, json: settingsNow }; return undefined; }
    if (settingsSeen.current.json === settingsNow) return undefined;
    const me = currentUserForLive;
    // Not sent, or not read, this time: again after a wait, longer each time, and at once when the app comes back (below).
    const later = () => {
      const missed = settingsMissed.current;
      missed.times += 1;
      if (missed.timer) clearTimeout(missed.timer);
      const wait = Math.min(SETTINGS_RETRY_MAX_MS, SETTINGS_RETRY_MS * 4 ** (missed.times - 1));
      missed.timer = setTimeout(() => { missed.timer = null; if (settingsToSend(stateRef.current.currentUserId)) setSettingsTry((n) => n + 1); }, wait);
    };
    if (settingsRead.current !== currentUserForLive) {
      // A change made before your settings could be read: read them now,
      // and the change goes up on top of them (takeServerSettings).
      let on = true;
      const t = setTimeout(() => {
        void remote.fetchUserState(me).then((got) => { if (on && settingsRead.current !== me) takeServerSettings(me, got); }).catch(() => {
          if (!on || settingsRead.current === me) return;
          if (settingsKept.current?.who !== me && settingsSeen.current?.who === me && settingsSeen.current.json) settingsKept.current = settingsSeen.current;
          settingsSeen.current = { who: me, json: '' };
          later();
        });
      }, 400);
      return () => { on = false; clearTimeout(t); };
    }
    settingsSeen.current = { who: currentUserForLive, json: settingsNow };
    const made = ++settingsCount.current.made;
    const settled = () => { settingsCount.current.saved = Math.max(settingsCount.current.saved, made); };
    /** Still to send, unless something newer is already on its way. */
    const unsent = () => { if (settingsSeen.current?.who === me && settingsSeen.current.json === settingsNow) settingsSeen.current = { who: me, json: '' }; };
    let sent = false;
    const s = stateRef.current;
    const t = setTimeout(() => {
      sent = true;
      void sendSettings(me, s).then((ok) => {
        settled();
        if (stateRef.current.currentUserId !== me) return;
        if (ok) {
          if (settingsJson(stateRef.current) === settingsNow) settingsSeen.current = { who: me, json: settingsNow };
          restSettings();
          return;
        }
        unsent();
        // A newer change has gone up, or is on its way: this one no longer matters.
        if (!settingsToSend(me)) return;
        later();
        // Kept with the saved copy at once: it is still to send if the app is closed now.
        keepCopyRef.current?.(me);
        if (settingsMissed.current.times < 2 || settingsMissed.current.told) return;
        settingsMissed.current.told = true;
        const was = settingsKept.current?.who === me ? (JSON.parse(settingsKept.current.json) as { b?: ID[] }).b ?? [] : [];
        const blocks = stateRef.current.blockedIds.some((id) => !was.includes(id));
        showToast({ title: blocks ? 'Your block hasn’t saved yet' : 'Your change hasn’t saved yet', body: 'We’ll keep trying. Check your connection.', icon: 'cloud-offline-outline' });
      });
    }, 400);
    // Never sent (a newer change took its place, or the account changed): nothing of it is on its way up.
    return () => { clearTimeout(t); if (!sent) { settled(); unsent(); } };
  }, [settingsNow, settingsTry, remoteLoaded, currentUserForLive, takeServerSettings]);
  // Leaving the app's root (a hot reload): no timer outlives it.
  useEffect(() => () => { if (settingsMissed.current.timer) clearTimeout(settingsMissed.current.timer); }, []);
  /**
   * One last try at settings the server does not have, as this account leaves the phone (Log out, a switch): after that
   * nothing here can save them. Never in the way for long, and a failure is let go.
   */
  const lastSettingsSave = (me: ID | null): Promise<void> => {
    const s = stateRef.current;
    if (!live(me) || s.currentUserId !== me || settingsRead.current !== me || settingsKept.current?.who !== me || (settingsKept.current.json === settingsJson(s) && !settingsTried.current.length)) return Promise.resolve();
    return Promise.race([
      sendSettings(me!, s).then(() => undefined, () => undefined),
      new Promise<void>((resolve) => { setTimeout(resolve, LAST_SAVE_MS); }),
    ]);
  };
  // Back to the front: your mutes, blocks, saved threads and switches as the
  // server has them now, whichever of your devices changed them last. A change
  // made here and not saved yet is left to go up as it is.
  useEffect(() => {
    if (!liveEpoch || !isSupabaseConfigured || !remoteLoaded || !currentUserForLive || !UUID.test(currentUserForLive)) return undefined;
    const me = currentUserForLive;
    // Something here is still to send: it goes first, and the server's lists are left for the next time.
    if (settingsToSend(me)) { setSettingsTry((n) => n + 1); return undefined; }
    // Read only once every change made here is saved, and used only if none was made meanwhile.
    const asked = settingsCount.current.made;
    if (settingsCount.current.saved !== asked) return undefined;
    let on = true;
    void remote.fetchUserState(me).then((got) => {
      const s = stateRef.current;
      if (!on || s.currentUserId !== me || settingsCount.current.made !== asked) return;
      // Not read since signing in (that read failed): this is the first good one.
      if (settingsRead.current !== me) { takeServerSettings(me, got); return; }
      if (!got) return;
      if (settingsSeen.current?.who !== me || settingsSeen.current.json !== settingsJson(s)) return;
      const here = settingsJson(s);
      const theirs = (at: AppState) => {
        const { mutedIds, blockedIds, saved, prefs } = withServerSettings(at, here, got);
        return { mutedIds, blockedIds, saved, prefs };
      };
      // Taken as already saved, so it is not sent straight back.
      settingsSeen.current = { who: me, json: settingsJson({ ...s, ...theirs(s) }) };
      settingsKept.current = settingsSeen.current;
      setState((prev) => (prev.currentUserId === me ? { ...prev, ...theirs(prev) } : prev));
    }).catch(() => undefined);
    return () => { on = false; };
  }, [remoteLoaded, currentUserForLive, liveEpoch, takeServerSettings]);

  // What was last kept, and when: writing it out is work on the app's own thread, so the same screen is not written twice.
  const copyKept = useRef<{ me: ID; state: AppState; base: string | null; at: number } | null>(null);
  /**
   * Keeps the copy of what is on screen for the next open (data/snapshot), with anything in it the server does not have yet
   * marked as such. Only for an account whose own data is up: loaded, or its saved copy opened with no connection.
   * Leaving says so twice on an iPhone ('inactive', then 'background'), and Control Center once: nothing changed since the
   * last one is not kept again, and neither is a `glance` ('inactive') within a minute of it, unless something is only on
   * this phone (the app may be swiped away from there, and then that moment is the last one).
   */
  const keepCopy = useCallback((me: ID, glance = false) => {
    const s = stateRef.current;
    if (s.currentUserId !== me || !UUID.test(me) || !(s.remoteLoaded || copyUp.current?.currentUserId === me) || loggingOut.current?.id === me) return;
    // (Only the first part of a first load is here: kept, the next open would stand on an account with no chats in it.)
    if (s.restComing) return;
    const base = settingsKept.current?.who === me && settingsKept.current.json !== settingsJson(s) ? settingsKept.current.json : null;
    const was = copyKept.current?.me === me ? copyKept.current : null;
    if (was && was.state === s && was.base === base) return;
    if (glance && was && Date.now() - was.at < COPY_GLANCE_MS && base === null && sinceLastPost() >= COPY_GLANCE_MS && !s.messages.some((m) => m.sending || m.failed)) return;
    copyKept.current = { me, state: s, base, at: Date.now() };
    void saveSnapshot(me, { ...snapshotOf(s, me), ...(base === null ? null : { settingsBase: base }) });
  }, []);
  keepCopyRef.current = keepCopy;
  /** Counts each time an account leaves this device: a load of it still running then is let go, never put on screen. */
  const leftAccount = useRef(new Map<ID, number>());
  /** The same for the login itself ending: that lets go of whatever is loading, on screen yet or not. */
  const loginEnded = useRef(0);
  const timesLeft = (me: ID) => (leftAccount.current.get(me) ?? 0) + loginEnded.current;
  const noteLeft = (me: ID) => { leftAccount.current.set(me, (leftAccount.current.get(me) ?? 0) + 1); };
  /**
   * The account being logged out, until its login is off this device too (that takes a moment, more on a weak signal):
   * what the sign-in listener hears of it meanwhile is not someone signing in. `forget`: its saved login goes as well.
   * `off`: the login is off this device, and only the server is still being told.
   */
  const loggingOut = useRef<{ id: ID; forget: boolean; off?: boolean } | null>(null);
  /** The copy goes (logging out, the account deleted), and the next one is written whatever was kept before. */
  // (And setup's answers still waiting for the server, setupUnsaved, or kept part way for a reload, setupKept, and a friend's
  // name typed there, referral.ts: nothing of the account stays on the device. Nor words it typed and never sent, unless
  // it `stays` among the logins here: Add account.)
  const dropCopy = useCallback((me: ID, stays = false) => { noteLeft(me); copyKept.current = null; void clearSnapshot(me); void forgetSetupUnsaved(me); forgetSetupKept(); void forgetTyped(); if (!stays) forgetUnsentOf(me); }, []);
  // Asked as the app opens and each time it comes back: whether this login was ended from another device (endedElsewhere).
  // Then it is a log out here too (the listener's SIGNED_OUT), and nothing of the account stays on the device.
  useEffect(() => {
    if (!live(currentUserForLive)) return;
    const me = currentUserForLive!;
    const left = leftAccount.current.get(me);
    void remoteAuth.endedElsewhere(me).then((ended) => {
      // (Logged out here meanwhile: that has seen to it.)
      if (!ended || leftAccount.current.get(me) !== left) return;
      dropCopy(me);
      void forgetPushToken();
      void forgetAccount(me).then((savedAccounts) => setState(withAccounts(savedAccounts)));
    }).catch(() => undefined);
  }, [currentUserForLive, liveEpoch, dropCopy]);

  // The newest notification time the server itself gave (the open's load and
  // the catch-ups below), for catching up from. Never one this phone filed for
  // itself ("Your post is live", an ask to follow at the open): those carry
  // this phone's clock, which may run ahead and would skip what came meanwhile.
  const notesHeard = useRef<{ me: ID; at: string } | null>(null);
  const heardNotes = (me: ID, list: Notification[]) => {
    let at = notesHeard.current?.me === me ? notesHeard.current.at : '';
    for (const n of list) if (n.userId === me && n.createdAt > at) at = n.createdAt;
    if (at) notesHeard.current = { me, at };
  };
  // Notifications filed while the app was in the background (a like, a
  // follow, "Tennis detected" from WHOOP's own alert), in one small ask:
  // every one newer than the newest the server has given. Asked whenever the
  // app comes back to the front, and when Notifications opens.
  /** Groups' invites, read again when a new one is heard (set once the groups' actions exist, below). */
  const loadInvitesRef = useRef<(() => Promise<void>) | null>(null);
  /** Your groups, read again on coming back, and when a group's chat says you are out of it (set the same way). */
  const loadGroupsRef = useRef<(() => Promise<void>) | null>(null);
  const demoCodeJoinRef = useRef<(() => void) | null>(null);
  /** Your practice group's week and hours, read again once a session is saved or gone (set below, the same way). */
  const groupWeekRef = useRef<() => void>(() => undefined);
  /**
   * Notifications here that the server no longer has (the comment one told of was deleted, and the row went with it): off the
   * list, in an app that has been open for days too (sweep Dec 30). Only among the newest NOTES_CHECKED it gave, asked by
   * their ids alone; no answer, or one cut short, takes nothing off.
   */
  const dropGoneNotes = useCallback(async (me: ID) => {
    const theirs = stateRef.current.notifications.filter((n) => n.userId === me && !filedHere.has(n.id)).map((n) => ({ id: n.id, at: n.createdAt }))
      .sort((a, b) => (a.at < b.at ? 1 : -1)).slice(0, NOTES_CHECKED);
    const month = new Date(Date.now() - 31 * 86_400_000).toISOString();
    const asked = theirs.filter((n) => n.at > month);
    if (!asked.length) return;
    const still = await remote.fetchNotificationIds(me, asked[asked.length - 1].at).catch(() => null);
    if (!still || stateRef.current.currentUserId !== me) return;
    const went = new Set(asked.filter((n) => !still.has(n.id)).map((n) => n.id));
    if (went.size) setState((prev) => (prev.currentUserId === me ? { ...prev, notifications: prev.notifications.filter((n) => !went.has(n.id)) } : prev));
  }, []);
  const catchUpNotifications = useCallback(async () => {
    const me = stateRef.current.currentUserId;
    if (!live(me) || !stateRef.current.remoteLoaded) return;
    const newest = notesHeard.current?.me === me ? notesHeard.current.at : '';
    const since = new Date((newest ? Date.parse(newest) : Date.now() - 31 * 86_400_000) - 5000).toISOString();
    void dropGoneNotes(me!);
    const fresh = await remote.fetchNotificationsSince(me!, since).catch(() => [] as Notification[]);
    heardNotes(me!, fresh);
    await meet(fresh.map((n) => n.actorId));
    if (stateRef.current.currentUserId !== me) return;
    if (fresh.length) setState((prev) => {
      const here = new Map(prev.notifications.map((n) => [n.id, n]));
      const add = fresh.filter((n) => !here.has(n.id));
      // One the server changed where it stood and filed anew (in for your hit, then out of it) takes the old one's place.
      const anew = new Map(fresh.filter((n) => n.createdAt > (here.get(n.id)?.createdAt ?? n.createdAt)).map((n) => [n.id, n]));
      if (!add.length && !anew.size) return prev;
      // An answer to an ask for a review: your asks are read again the next time one shows, so
      // "Review asked" turns to how it went without closing the app.
      const answered = add.some((n) => n.kind === 'review');
      const was = anew.size ? prev.notifications.map((n) => anew.get(n.id) ?? n) : prev.notifications;
      return { ...prev, notifications: [...add, ...was], ...(answered ? { reviewRequests: null } : {}) };
    });
    // A new invite to a group (migration 181): read the invites, so Join on it (and in Groups) works at once.
    if (fresh.some((n) => n.kind === 'group-invite')) void loadInvitesRef.current?.();
    // An ask to follow you, or a yes to yours, is more than a line in the list: Accept and Decline, and Following in place of
    // Requested, come with it. Your own asks still waiting are read each time: a yes given a second time says nothing new.
    // As the server has it now, except where something was tapped here meanwhile.
    const about = [...new Set([
      ...fresh.filter((n) => n.kind === 'follow-request' || n.kind === 'follow-accepted').map((n) => n.actorId),
      ...stateRef.current.followRequests.filter((r) => r.fromId === me).map((r) => r.toId),
    ])].slice(0, 100);
    if (!about.length) return;
    const asOf = Date.now();
    const now = await remote.fetchFollowsWith(me!, about).catch(() => null);
    if (!now || stateRef.current.currentUserId !== me) return;
    const tapped = doing.current.touched(asOf);
    setState((prev) => {
      if (prev.currentUserId !== me) return prev;
      let next = prev;
      for (const id of about) {
        if (!tapped.has(`answer:${id}`)) {
          const ask = now.asks.find((r) => r.fromId === id && r.toId === me);
          const had = next.followRequests.some((r) => r.fromId === id && r.toId === me);
          if (ask && !had) next = { ...next, followRequests: [...next.followRequests, ask] };
          else if (!ask && had) next = { ...next, followRequests: next.followRequests.filter((r) => !(r.fromId === id && r.toId === me)) };
        }
        if (!tapped.has(`follow:${id}`) && !tapped.has(`ask:${id}`)) {
          next = withAsk(withFollow(next, me!, id, now.following.has(id)), me!, id, now.asks.some((r) => r.fromId === me && r.toId === id));
        }
      }
      return next;
    });
  }, []);
  const loadOlderNotifications = useCallback(async (): Promise<boolean | null> => {
    const me = stateRef.current.currentUserId;
    const oldest = stateRef.current.notifications.reduce((at, n) => (n.userId === me && (!at || n.createdAt < at) ? n.createdAt : at), '');
    if (!me || !live(me) || !oldest) return false;
    const got = await remote.fetchOlderNotifications(me, oldest).catch(() => null);
    if (!got) return null;
    await meet(got.rows.map((n) => n.actorId));
    if (stateRef.current.currentUserId !== me) return false;
    // Asked for by hand, so they count as seen: each takes its own day's place, below, not the New ones' at the top.
    const unread = got.rows.filter((n) => !n.read).map((n) => n.id);
    if (unread.length) void doing.current.follow('seen:notes', remote.markNotificationsRead(unread));
    setState((prev) => { const have = new Set(prev.notifications.map((n) => n.id)); return { ...prev, notifications: [...prev.notifications, ...got.rows.filter((n) => !have.has(n.id)).map((n) => ({ ...n, read: true }))] }; });
    return got.more;
  }, []);
  useEffect(() => {
    if (!liveEpoch || !isSupabaseConfigured || !remoteLoaded || !currentUserForLive || !UUID.test(currentUserForLive)) return;
    void catchUpNotifications();
    // Who asked to join your groups, was let in, left or was taken out meanwhile (once they have been read at all).
    if (stateRef.current.feedGroupsOn) void loadGroupsRef.current?.();
  }, [remoteLoaded, currentUserForLive, liveEpoch, catchUpNotifications]);

  // What the saved copy put on screen, so the fresh load can take back off anything the server no longer has.
  const snapshotIds = React.useRef<Set<string> | null>(null);
  /** Threads on screen from the saved copy alone, older than the last load reached (loadSavedPosts asks whether they still are). */
  const copyThreads = React.useRef<Set<ID>>(new Set());
  // What Find Players' own copy (readMapCopy) put on screen, so it can be taken back off: the pins it
  // added, the people it brought, the rings it drew and its New on CourtSide list (each only while it is
  // still the very one the copy put there).
  const mapCopy = React.useRef<{ me: ID; seen: Record<ID, LastSeen>; added: Set<ID>; ringed: Map<ID, { was: User; now: User }>; newList: { userId: ID; joinedAt: string }[] | null } | null>(null);
  const mapCopyTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  // The account whose map load failed this session: a copy read after that is never put up.
  const mapCopyFailed = React.useRef<ID | null>(null);
  // loaded: the fresh pins are up (they replaced the copy's), so only rings no fresh pin backs go now; the
  // copy's New on CourtSide list waits for its own load, and goes when the timer runs if that never came.
  const dropMapCopy = useCallback((me: ID, loaded: boolean) => {
    const c = mapCopy.current;
    if (!c || c.me !== me) return;
    const keepList = loaded && c.newList !== null;
    if (keepList) mapCopy.current = { ...c, seen: {}, ringed: new Map() };
    else {
      if (mapCopyTimer.current) { clearTimeout(mapCopyTimer.current); mapCopyTimer.current = null; }
      mapCopy.current = null;
    }
    setState((prev) => {
      if (prev.currentUserId !== me) return prev;
      const lastSeen = prev.lastSeenLoaded ? prev.lastSeen : Object.fromEntries(Object.entries(prev.lastSeen).filter(([id, r]) => c.seen[id] !== r));
      const newGone = !keepList && c.newList !== null && prev.newOnCourtside === c.newList;
      const listed = new Set(newGone ? [] : (prev.newOnCourtside ?? []).map((r) => r.userId));
      const users = prev.users
        .filter((u) => !c.added.has(u.id) || lastSeen[u.id] || listed.has(u.id))
        .map((u) => { const r = c.ringed.get(u.id); return r && r.now === u && !lastSeen[u.id] ? r.was : u; });
      const changed = users.length !== prev.users.length || users.some((u, i) => u !== prev.users[i]);
      if (!changed && lastSeen === prev.lastSeen && !newGone) return prev;
      return { ...prev, lastSeen, users: changed ? users : prev.users, newOnCourtside: newGone ? null : prev.newOnCourtside };
    });
  }, []);
  const showSnapshot = useCallback((me: ID, data: RemoteData) => {
    snapshotIds.current = idsIn(data);
    // What the server was known to have as that copy was kept: anything changed on it, then or now, is told apart by this.
    if (settingsRead.current !== me && data.userState) {
      const s = stateRef.current;
      settingsKept.current = { who: me, json: data.settingsBase ? copyBase(data) : settingsJson({ ...s, ...settingsShown(s, settingsJson(s), data.userState, true) }) };
    }
    if (!stateRef.current.remoteLoaded) listsOf.current = me;
    setState((prev) => (prev.remoteLoaded || prev.freshShown || (prev.currentUserId && prev.currentUserId !== me) ? prev : mergeRemote(prev, data, me, null, null, true)));
    // A chat begun here whose messages never got out is still only on this phone: its next send starts it on the server.
    for (const [chat, other] of copiedDrafts(data.conversations, data.messages, me)) if (live(me, other)) draftChats.current.set(chat, other);
    // Find Players' own copy (data/snapshot's MapCopy): the map card's pins, the Open to hit rings and
    // New on CourtSide, at once, until the map's fresh load replaces them (Oct 21). Never over a fresh one.
    // Nobody you blocked or who blocked you comes back from it (the server's map query is what kept them
    // out), and it is only a bridge: if the map's fresh load fails, or has not landed a few seconds on,
    // what came from it is taken back off (dropMapCopy) rather than left up for the session (Oct 21).
    void readMapCopy(me).then((copy) => {
      if (!copy) return;
      setState((prev) => {
        if (prev.currentUserId !== me || prev.lastSeenLoaded || mapCopyFailed.current === me) return prev;
        const out = new Set<ID>([...prev.blockedIds, ...prev.blockedMeIds]);
        const fromCopy = Object.fromEntries(Object.entries(copy.lastSeen).filter(([id]) => !out.has(id) && !prev.lastSeen[id]));
        const have = new Set(prev.users.map((u) => u.id));
        const added = copy.users.filter((u) => !have.has(u.id) && !out.has(u.id));
        const lastSeen = { ...fromCopy, ...prev.lastSeen };
        const before = [...prev.users, ...added];
        const users = withMapRings(before, lastSeen, me);
        const ringed = new Map<ID, { was: User; now: User }>();
        users.forEach((u, i) => { if (u !== before[i] && i < prev.users.length) ringed.set(u.id, { was: before[i], now: u }); });
        const newList = prev.newOnCourtside ? null : (copy.newOnCourtside ?? []).filter((r) => !out.has(r.userId));
        mapCopy.current = { me, seen: fromCopy, added: new Set(added.map((u) => u.id)), ringed, newList };
        return { ...prev, lastSeen, users, newOnCourtside: prev.newOnCourtside ?? newList, mapLive: prev.mapLive ?? copy.mapLive };
      });
      if (mapCopyTimer.current) clearTimeout(mapCopyTimer.current);
      mapCopyTimer.current = setTimeout(() => dropMapCopy(me, false), MAP_COPY_BRIDGE_MS);
    });
  }, [dropMapCopy]);

  // Whose lists are on screen: the last account to have its saved copy or its load laid on it.
  const listsOf = useRef<ID | null>(null);
  // A load some of whose parts did not come, with nothing of them here: whose, whether that was said, and the timer to the one more try.
  const partsAgain = useRef<{ me: ID | null; parts: string[]; told: boolean; timer: ReturnType<typeof setTimeout> | null }>({ me: null, parts: [], told: false, timer: null });
  const loadAgain = useRef<((me: ID, email?: string | null) => Promise<boolean>) | null>(null);
  useEffect(() => {
    const again = partsAgain.current;
    if (!again.me || again.me === state.currentUserId) return;
    if (again.timer) clearTimeout(again.timer);
    partsAgain.current = { me: null, parts: [], told: false, timer: null };
  }, [state.currentUserId]);
  useEffect(() => () => { if (partsAgain.current.timer) clearTimeout(partsAgain.current.timer); }, []);
  const sayMissing = (me: ID) => {
    const again = partsAgain.current;
    if (again.me !== me || again.told || stateRef.current.currentUserId !== me) return;
    again.told = true;
    showToast({ title: 'Not everything loaded', body: 'Pull down to try again.', icon: 'cloud-offline-outline' });
  };
  // The last load that brought everything: whose, and when.
  const wholeLoad = useRef<{ me: ID; at: number } | null>(null);
  const fetchAndMerge = useCallback(async (me: ID, email?: string | null, light = false) => {
    const leftThen = timesLeft(me);
    const left = () => timesLeft(me) !== leftThen;
    // Your settings as the server was known to have them when the load that landed set off.
    let keptThen = settingsKept.current;
    // And what this phone held then, so anything done here while it loads is told apart (store/sinceLoad).
    let began = { state: stateRef.current, held: heldNow(stateRef.current, doing.current, draftChats.current, Date.now()) };
    try {
      // The network can miss on a cold open; the load is tried a few times
      // before giving up, and giving up never means "start the quiz again".
      let data: Awaited<ReturnType<typeof fetchRemote>> | null = null;
      // How posts have been watched (and which you have seen, on any phone), for the feed's deal:
      // asked afresh alongside the load, not after it. The feed waits for it before dealing from the top.
      // (Not with a refresh: a feed that deals again asks for it itself.)
      if (!light) void loadFeedScores({ force: true, userId: me });
      // Setup's answers this device still holds because the server never took them (setupUnsaved), read alongside.
      const setupKept = light ? Promise.resolve(null) : readSetupUnsaved(me);
      /** What was done here since the load set off, for its answer (or the first part of it) to be laid under. */
      const sinceThen = (): SinceLoad | null => {
        // The same for what it held: the copy's own rows are not news, only what came or went after it was up.
        const held = !began.state.snapshotShown && copyUp.current?.currentUserId === me
          ? heldNow(copyUp.current, new Doing(), draftChats.current, began.held.at) : began.held;
        // Only for the account that was already here as the load set off: signing in or switching takes the answer as it is,
        // so nothing of the last account's can be laid over it.
        const mine = began.state.currentUserId === me || copyUp.current?.currentUserId === me;
        return mine ? { held, touched: doing.current.touched(held.at), drafts: new Map(draftChats.current) } : null;
      };
      // (The saved copy may have gone up while it loaded: then what that copy knew.)
      const settingsThen = () => (keptThen?.who === me ? keptThen : settingsKept.current?.who === me ? settingsKept.current : null);
      // The first part of an opening load, up as soon as it is in: the page shows on it as it does on the saved copy, and
      // the chats and everyone else land a moment later, once that page is drawn. Over a copy it waits that moment, so both
      // land as one.
      let landed = false;
      let partHeld: ReturnType<typeof setTimeout> | undefined;
      const showFirst = async (part: LoadedData) => {
        // (Setup's answers are still only on this device: the whole load sorts that out, below.)
        if (await setupKept) return;
        const show = () => {
          const s = stateRef.current;
          if (landed || left() || s.remoteLoaded || (s.currentUserId && s.currentUserId !== me)) return;
          const own = listsOf.current === me;
          const base = settingsThen();
          const snap = snapshotIds.current;
          const since = sinceThen();
          listsOf.current = me;
          if (part.userState && !base && settingsRead.current !== me) {
            settingsKept.current = { who: me, json: settingsJson({ ...s, ...settingsShown(s, settingsJson(s), part.userState, true) }) };
          }
          for (const p of part.posts) postReadAt.current.set(p.id, began.held.at);
          setState((prev) => (prev.remoteLoaded || (prev.currentUserId && prev.currentUserId !== me) ? prev : mergeRemote(prev, part, me, email, snap, false, base?.json ?? null, since, own, 'first')));
        };
        clearTimeout(partHeld);
        if (stateRef.current.snapshotShown && !stateRef.current.freshShown) { partHeld = setTimeout(show, FIRST_HOLD_MS); return; }
        show();
        await untilQuiet(FIRST_DRAWN_MS);
      };
      const first = light || (stateRef.current.remoteLoaded && stateRef.current.currentUserId === me) ? undefined : (part: LoadedData) => showFirst(part);
      for (let attempt = 0; ; attempt += 1) {
        keptThen = settingsKept.current;
        if (attempt) began = { state: stateRef.current, held: heldNow(stateRef.current, doing.current, draftChats.current, Date.now()) };
        try {
          const { users } = stateRef.current;
          data = await fetchRemote(me, light ? { light: { since: users.reduce((at, u) => (UUID.test(u.id) && u.joinedAt > at ? u.joinedAt : at), ''), known: new Set(users.map((u) => u.id)) } } : { first });
          landed = true;
          clearTimeout(partHeld);
          break;
        } catch (e) {
          // Your profile missed this load though it is there (see ownProfileRow): tried again, as for any
          // failed load. After the last try it is a failed load too ("Could not load your account / Try
          // again", or the saved copy stays up), never a new account, and never a half-empty load opened as
          // real: one that ran signed out would read your blocks and mutes as none and could save that back
          // (found in review, Oct 20). The reload on the next token refresh picks it up.
          // Given up for want of an answer (lib/supabase's 30 seconds): two tries of those are a minute on the bare logo,
          // so "Try again" comes then rather than after four.
          if (left() || attempt >= (gaveUpWaiting(e) ? 1 : 3)) throw e;
          await new Promise((r) => setTimeout(r, 700 * 2 ** attempt));
        }
      }
      // The server says this account is not set up, and this device holds its setup answers (a save that failed, sweep
      // Dec 15): the answers are laid over that, so setup is not run again, and are sent again (below, by themselves).
      // The server set up meanwhile (another phone, a later save that went through): it has them, and they go here.
      const heldSetup = await setupKept;
      if (left()) return false;
      const serverSelf = heldSetup ? data.users.find((u) => u.id === me) : undefined;
      if (heldSetup && serverSelf?.profile.onboardedAt) void forgetSetupUnsaved(me);
      else if (heldSetup && serverSelf) data = { ...data, users: data.users.map((u) => (u.id === me ? { ...u, profile: { ...u.profile, ...heldSetup } } : u)) };
      const snap = snapshotIds.current;
      // A list did not come: what the saved copy put of it on screen stays, still to be told apart by the next load.
      snapshotIds.current = data.questions && data.notifications && data.tips && data.coachQuestions ? null : snap;
      // Threads of the copy's this load does not reach back to: they stay (mergeRemote), and Saved asks whether they still are.
      if (data.questions && snap) {
        const brought = new Set(data.questions.map((q) => q.id));
        copyThreads.current = new Set(stateRef.current.questions.filter((q) => snap.has(q.id) && !brought.has(q.id)).map((q) => q.id));
      }
      // Whether what is on screen is this account's own: the last account's lists are there until this one's land.
      const own = listsOf.current === me;
      listsOf.current = me;
      // Chats read without your mutes and pins, or without which messages you deleted: the ones already here say more.
      // (Still to come, they are not this account's yet: after a switch the last one's may be there.)
      if (data.chatsPartial && own && !stateRef.current.restComing && stateRef.current.conversations.some((c) => c.participantIds.includes(me))) data = { ...data, conversations: undefined, messages: undefined };
      const bare = light ? [] : bareParts(data, stateRef.current, own, partsAgain.current.me === me ? partsAgain.current.parts : []);
      const hidden = hiddenFor(me);
      for (const id of data.hiddenMessageIds ?? []) hidden.add(id);
      heardUpTo(me, data.messages ?? []);
      heardNotes(me, data.notifications ?? []);
      // One deleted for yourself a moment ago, before the server had it, stays gone too.
      const shown = { ...data, messages: data.messages && unhidden(me, data.messages) };
      if (data.userState) zoneAge.current = { who: me, years: data.userState.ageYears };
      const settingsBase = settingsThen();
      const since = sinceThen();
      for (const p of data.posts) postReadAt.current.set(p.id, began.held.at);
      setState((prev) => mergeRemote(prev, shown, me, email, snap, false, settingsBase?.json ?? null, since, own, light ? 'light' : 'whole'));
      // A part that did not come, with nothing of it here: asked for once more by itself a moment later, never left looking
      // like an empty log or an empty inbox. Missing again, it is said (once).
      const again = partsAgain.current;
      if (light) { /* (A refresh says nothing of what the whole load left bare.) */ } else {
      if (again.timer) { clearTimeout(again.timer); again.timer = null; }
      if (!bare.length) partsAgain.current = { me: null, parts: [], told: false, timer: null };
      else if (again.me !== me) {
        partsAgain.current = { me, parts: bare, told: false, timer: setTimeout(() => {
          partsAgain.current.timer = null;
          if (stateRef.current.currentUserId === me) void loadAgain.current?.(me, email).then((ok) => { if (!ok) sayMissing(me); });
        }, PARTS_AGAIN_MS) };
      } else { again.parts = bare; sayMissing(me); }
      }
      if (!light) wholeLoad.current = !data.userStateFailed && !data.chatsPartial && LOAD_LISTS.every((part) => data[part]) ? { me, at: Date.now() } : null;
      // Saved asks for all of them again the next time it opens: one taken off on another phone goes then. Opened already, on
      // the saved copy (Profile and Your activity too), it asks again now if this load doesn't reach back to some of its
      // threads: only now is it known which to ask about, and ones gone since stayed on the open page (sweep Dec 30).
      const savedOpened = loadedSaved.current?.me === me;
      loadedSaved.current = null;
      if (savedOpened && stateRef.current.saved.questionIds.some((id) => copyThreads.current.has(id))) void loadSavedPosts();
      // Your activity's Likes and Upvotes too.
      loadedLiked.current = null;
      loadedUpvoted.current = null;
      // Your settings row came down (or there is none): what is on screen may be saved from now on,
      // and whatever here the server does not have yet is sent.
      if (!data.userStateFailed) landSettings(me, data.userState, settingsBase, true);
      // The next open starts from this, straight after the logo.
      setTimeout(() => { if (stateRef.current.remoteLoaded) keepCopy(me); }, 2500);
      // An ask that arrived while the app was closed gets its notification now.
      setState((prev) => (data.followRequests ?? [])
        .filter((r) => r.toId === me && !prev.notifications.some((n) => n.kind === 'follow-request' && n.actorId === r.fromId && n.userId === me))
        .reduce((acc, r) => withNotification(acc, { userId: me, actorId: r.fromId, kind: 'follow-request', targetId: r.fromId, targetKind: 'post' }), prev));
      // A post whose cover still points at a file on some phone (an upload
      // that never finished) gets a fresh cover from its hosted video.
      for (const post of data.posts) {
        if (post.authorId !== me || !isLocalMedia(post.thumbnailUrl) || !post.videoUrl || isLocalMedia(post.videoUrl)) continue;
        (async () => {
          try {
            const frame = (await framesAt(post.videoUrl!, [post.trimStart ?? 0], 1080))[0]?.uri;
            if (!frame) return;
            const hosted = await uploadMedia(me, frame, 'photo', undefined, { smallCover: true });
            // This cover is the clip's own start.
            const look = newCover(post, hosted, true);
            await remote.updatePostThumbnail(post.id, look);
            setState((prev) => ({ ...prev, posts: prev.posts.map((p) => (p.id === post.id ? { ...p, ...look } : p)) }));
          } catch (error) { console.warn('[remote] cover repair failed', error); }
        })();
      }
      if (data.users.find((u) => u.id === me)?.suspended) {
        showToast(SUSPENDED_NOTE);
      }
      // Then, without holding up the open: whom the people you follow follow,
      // so search can say "2 mutual" without the app downloading every follow.
      // (A refresh leaves those as they are here.)
      if (!light) {
        const theirs = new Set(data.followingIds.slice(0, 150));
        void remote.fetchFollowEdges([...theirs], false).then((edges) => { if (!left()) mergeFollowEdges(edges, (e) => theirs.has(e.followerId)); });
      }
      // What you have reported stays out of sight on every device.
      void remote.fetchMyReported().then((ids) => { if (ids.length && !left()) setState((prev) => (ids.every((id) => prev.reportedIds.includes(id)) ? prev : { ...prev, reportedIds: [...new Set([...prev.reportedIds, ...ids])] })); }).catch(() => undefined);
      // Now the profile is known, the saved login gets its name and picture.
      // And after a refresh: the names and pictures of whoever it is about, read again a moment later (they were here already).
      if (light && data.peopleShown?.length) void freshenPeople(data.peopleShown);
      const who = data.users.find((u) => u.id === me);
      if (who) rememberAccount({ id: me, handle: who.handle, name: who.name, avatarUrl: who.avatarUrl }).then((savedAccounts) => setState(withAccounts(savedAccounts)));
      return true;
    } catch (err) {
      if (left()) return false;
      // A later load that fails (a pull-to-refresh on a weak signal) leaves a
      // working session exactly as it was: what is on screen stays, the live
      // updates keep running, and the next pull simply tries again. Marking
      // it "not loaded" here used to turn every later pull into a no-op.
      if (stateRef.current.remoteLoaded && stateRef.current.currentUserId === me) return false;
      // The account is signed in even if its data did not come down — usually
      // a token that expired while the tab slept and had not refreshed yet.
      // Stand in for the profile so the screens render, and the auth
      // listener retries the load once the token refreshes.
      setState((was) => {
        const prev = leftBehind(was, me);
        const handle = (email ?? 'player').split('@')[0].toLowerCase().replace(/[^a-z0-9_]/g, '') || 'player';
        const users = prev.users.some((u) => u.id === me) ? prev.users : [{
          id: me, handle, name: handle, bio: '', location: '', joinedAt: new Date().toISOString(), avatarSeed: me,
          isCoach: false, followers: 0, following: 0, profile: emptyProfile, achievementIds: [],
          stats: { sessionsLogged: 0, matchesPlayed: 0, matchesWon: 0, hoursOnCourt: 0, currentStreakDays: 0, longestStreakDays: 0 },
        }, ...prev.users];
        // The demo's invented people and coaches never stand in for a real account's data, even when that data failed to load.
        return dropFixtures({ ...prev, users, currentUserId: me, authResolved: true, remoteLoaded: false, error: err instanceof Error ? err.message : 'Couldn’t load your account.' });
      });
      // Opened on the saved copy with no connection: say so, rather than an error page.
      if (stateRef.current.snapshotShown) showToast({ title: 'Can’t refresh right now', body: 'Showing what you saw last. It updates once the connection is back.', icon: 'cloud-offline-outline' });
      return false;
    }
  }, []);
  // One load at a time per account at sign-in: an ask while one is running
  // gets that one's answer. At an open, the saved login is checked
  // (getSession) while the sign-in listener hears about it too (SIGNED_IN, or
  // TOKEN_REFRESHED when the login was renewed on the way in, as on a cold
  // open an hour or more after the last), and each fetched everything: the
  // whole opening load twice over the phone's connection, every screen redrawn
  // twice, and a broken cover repaired twice. Signing in did the same (the
  // sign-in itself and the listener). Those asks all come within a moment of
  // each other; a load older than that may be stuck on a dead connection, so
  // a later ask starts its own (coming back to the app after an offline open,
  // say). Someone asking to try again (a pull, Try again) always starts a
  // fresh one (`fresh`), as before.
  const loading = useRef<{ me: ID; run: Promise<boolean>; at: number; left: number } | null>(null);
  const loadRemote = useCallback((me: ID, email?: string | null, fresh = false): Promise<boolean> => {
    const running = loading.current;
    // (Not one from before this account was logged out: signed in to again, it starts its own.)
    const left = timesLeft(me);
    if (!fresh && running?.me === me && running.left === left && Date.now() - running.at < 5000) return running.run;
    const run: Promise<boolean> = fetchAndMerge(me, email).finally(() => { if (loading.current?.run === run) loading.current = null; });
    loading.current = { me, run, at: Date.now(), left };
    return run;
  }, [fetchAndMerge]);
  loadAgain.current = (me, email) => loadRemote(me, email, true);
  /**
   * What may have changed, read again over what is here (fetchAndMerge's `light`), and what is new in the chats: a pull,
   * or coming back after a while. Only on top of a load that brought everything. Two asked for at once are one.
   */
  const refreshing = useRef<{ me: ID; run: Promise<boolean>; at: number } | null>(null);
  // The last one that came through: whose, and when.
  const refreshed = useRef<{ me: ID; at: number } | null>(null);
  const loadLight = useCallback((me: ID): Promise<boolean> => {
    const running = refreshing.current;
    if (running?.me === me && Date.now() - running.at < 5000) return running.run;
    const run: Promise<boolean> = Promise.all([fetchAndMerge(me, undefined, true), catchUpMessages().then(recheckChats).catch(() => undefined)]).then(([ok]) => {
      if (ok) refreshed.current = { me, at: Date.now() };
      // Long since all of it was read: that too now, by itself, with nothing waiting for it.
      if (ok && stateRef.current.currentUserId === me && Date.now() - (wholeLoad.current?.at ?? 0) > WHOLE_AGAIN_MS) void loadAgain.current?.(me);
      return ok;
    }).finally(() => { if (refreshing.current?.run === run) refreshing.current = null; });
    refreshing.current = { me, run, at: Date.now() };
    return run;
  }, [fetchAndMerge, catchUpMessages, recheckChats]);
  /** Whether a refresh is enough for this account: everything of it came down, this run, and is on screen. */
  const allHere = (me: ID) => stateRef.current.remoteLoaded && stateRef.current.currentUserId === me && wholeLoad.current?.me === me;

  useEffect(() => {
    if (!supabase) return;
    let cancelled = false;
    // On a phone these were asked for as the app's code began to load (src/lib/openingReads.ts), and are mostly in by now.
    const opening = takeOpeningReads();
    const remembered = opening?.accounts ?? listSavedAccounts();
    // The saved copy is read from the phone while the login is still being
    // checked, rather than only after: the two waits overlap. (The copy still
    // goes up once the check is done, which on an expired login means after
    // its renewal trip to the server.) The newest remembered login is the one
    // being checked almost every time; its copy is only used if it is.
    const earlyCopy = remembered
      .then((list) => list[0]?.id)
      .then(async (id) => {
        if (!id) return null;
        const begun = await opening?.copy;
        return begun?.id === id ? begun : readCopyOf(id);
      })
      .catch(() => null);
    // Instagram-style (Oct 6, owner: "on the loading screen too long"): when the login kept on this
    // device is the account the newest saved copy belongs to, the copy goes up at once, without
    // waiting for the login check, which after an hour away is a trip to the server to renew it.
    // The check still decides: no login after all, and the app signs out as it always would.
    // Not on the way back from a sign-in page (a ?code= or #access_token= on the address).
    let checked = false;
    let shownEarly: ID | null = null;
    const signingIn = cameWithLogin || (Platform.OS === 'web' && /[?&#](code|access_token)=/.test(`${window.location.search}${window.location.hash}`));
    if (!signingIn) {
      void Promise.all([earlyCopy, opening?.login ?? storedLoginId()]).then(([early, kept]) => {
        if (cancelled || checked || !early || early.failed || !early.copy || early.id !== kept) return;
        shownEarly = early.id;
        showSnapshot(early.id, early.copy);
        void markSnapshotOpening(early.id);
        setTimeout(() => { void markSnapshotOpened(early.id); }, 8000);
      });
    }
    /**
     * The sign-in server says the login here is over (takeLoginOver): nothing of that account stays on this device, its saved
     * login included, and you are told, unless you are logging out yourself. False when it was not that.
     */
    const letGoOfOver = (): boolean => {
      const ended = takeLoginOver();
      if (!ended) return false;
      dropCopy(ended);
      void forgetAccount(ended).then((savedAccounts) => { if (!cancelled) setState(withAccounts(savedAccounts)); });
      if (!loggingOut.current) showToast({ title: 'You’ve been logged out on this device', body: 'Log in to carry on.', icon: 'log-out-outline', long: true });
      return true;
    };
    supabase.auth.getSession().then(({ data, error }) => {
      if (cancelled) return;
      checked = true;
      // Opened on the copy, and the check could not reach the server to renew the login (no signal at the
      // courts, an hour or more after the last open): the login is still kept on the phone, so this is not
      // a sign-out. The copy stays up, saying so, and the account loads once the login renews (the
      // listener's TOKEN_REFRESHED, below) or the app comes back to the front. Signing out here used to
      // flash your feed and then drop you on the sign-in page.
      if (shownEarly && !data.session && error && isAuthRetryableFetchError(error)) {
        setState((prev) => ({ ...prev, authResolved: true, error: 'Couldn’t reach CourtSide.' }));
        showToast({ title: 'Can’t refresh right now', body: 'Showing what you saw last. It updates once the connection is back.', icon: 'cloud-offline-outline' });
        return;
      }
      // Opened on the copy, and the login turned out not to be that account's after all: signed out, as before.
      if (shownEarly && data.session?.user.id !== shownEarly) {
        snapshotIds.current = null;
        clearCardShots();
        setState((prev) => ({ ...signedOut(prev), snapshotShown: false }));
        shownEarly = null;
      }
      if (data.session && loggingOut.current?.id === data.session.user.id) {
        // Logged out while this check was still running: it stays that way.
        setState((prev) => ({ ...prev, authResolved: true }));
      } else if (data.session) {
        // Known to be signed in: let the app open now and merge the feed in
        // when it lands, instead of holding the splash for the whole fetch.
        const me = data.session.user.id;
        setState((prev) => ({ ...prev, currentUserId: prev.currentUserId ?? me, authResolved: true, termsVersion: termsOf(data.session.user) }));
        // Last time's copy goes up straight after the logo, the fresh load lands on top of it.
        void (async () => {
          // Already up, before the check (above).
          if (shownEarly === me) return;
          const early = await earlyCopy;
          // Whether the last open on it got through, and the copy itself: read together.
          const [failed, snapshot] = early?.id === me ? [early.failed, early.copy] : await Promise.all([snapshotFailedBefore(me), readSnapshot(me)]);
          // The last open on the saved copy never finished: throw it away and open the old way.
          if (failed) { await clearSnapshot(me); await markSnapshotOpened(me); return; }
          if (!snapshot || cancelled) return;
          await markSnapshotOpening(me);
          showSnapshot(me, snapshot);
          setTimeout(() => { void markSnapshotOpened(me); }, 8000);
        })();
        loadRemote(me, data.session.user.email);
      } else {
        setState((prev) => ({ ...prev, authResolved: true }));
        // Nobody is signed in here: an address a log out could not take off is let go of now.
        if (!error) void forgetPushToken();
        // Only not known (the login could not be renewed just now), and no copy to open on: it is still kept, and comes back
        // as it renews (the listener's TOKEN_REFRESHED). It opened as if logged out, with nothing said (sweep Dec 30).
        else if (isAuthRetryableFetchError(error)) showToast({ title: 'Can’t reach CourtSide right now', body: 'You’re still logged in. Your account opens once the connection is back.', icon: 'cloud-offline-outline', long: true });
        // (Refused so early that the listener was not there yet to hear it.)
        letGoOfOver();
      }
    }).catch(() => setState((prev) => ({ ...prev, authResolved: true })));
    remembered.then((savedAccounts) => { if (!cancelled) setState(withAccounts(savedAccounts)); });
    /**
     * Another tab changed accounts: this one is opened again, on the start page, as the new one. What was open or half
     * written here was the last one's, and never goes on under this name. It then says who you are, and that something was
     * still on its way (NOW_AS_KEY). True when it is being opened again.
     */
    const openedAgainAs = (session: AuthSession): boolean => {
      const s = stateRef.current;
      const last = s.currentUserId ?? doingFor.current;
      if (!last || last === session.user.id || !loginFromElsewhere(session)) return false;
      const onItsWay = outgoing.current.size + postSaves.current.size + questionSaves.current.size + answerSaves.current.size + commentSaves.size > 0 || s.messages.some((m) => m.sending);
      const them = onItsWay ? s.users.find((u) => u.id === last) : undefined;
      try { window.sessionStorage.setItem(NOW_AS_KEY, JSON.stringify({ id: session.user.id, sendingAs: them && shownName(them) })); } catch { /* opened again all the same */ }
      window.location.replace(`${(process.env.EXPO_BASE_URL ?? '').replace(/\/$/, '')}/`);
      return true;
    };
    const heard = (event: AuthChangeEvent, session: AuthSession | null, again = false) => {
      if (cancelled) return;
      // Another tab speaks of a login this device does not keep: it is being logged out there, and nobody is signing in.
      // (Its word can come a moment before what it kept, so it is looked at once more.)
      if (session && loginNotKept(session)) {
        if (!again) setTimeout(() => heard(event, session, true), 400);
        return;
      }
      if (event === 'USER_UPDATED' && session && remoteAuth.putBackAfterLogOut(session)) return;
      const goingOut = !!session && loggingOut.current?.id === session.user.id;
      // Every fresh session (and every rotated token) is kept, so this login
      // can be picked again later without a password.
      if (session?.refresh_token && !(goingOut && loggingOut.current?.forget)) {
        rememberAccount({ id: session.user.id, email: session.user.email ?? undefined, refreshToken: session.refresh_token })
          .then((savedAccounts) => { if (!cancelled) setState(withAccounts(savedAccounts)); });
      }
      // The terms travel on the account, so every new look at it (signing in,
      // switching accounts, agreeing just now) carries the current answer.
      // The same answer again (every hourly token refresh) changes nothing.
      if (session) { const terms = termsOf(session.user); setState((prev) => (prev.termsVersion === terms ? prev : { ...prev, termsVersion: terms })); }
      // (A link to a new password opened in another tab logs in there too, and only says so by this name.)
      if ((event === 'SIGNED_IN' || event === 'PASSWORD_RECOVERY') && session && !goingOut && openedAgainAs(session)) return;
      if (event === 'SIGNED_IN' && session && !goingOut) {
        // Another account than the one here: a load of that one still running is let go.
        const was = stateRef.current.currentUserId;
        if (was && was !== session.user.id) noteLeft(was);
        // Only a tab looked at again, with this account up and whole a moment ago: nothing is fetched twice (the wake
        // above already catches up the chats, hits, settings and notifications). Signing in, or switching, always loads.
        const s = stateRef.current;
        // (Or a refresh did since: that counts as much, or every glance back after the first ten minutes would set off another.)
        const readAt = Math.max(wholeLoad.current?.at ?? 0, refreshed.current?.me === session.user.id ? refreshed.current.at : 0);
        const here = s.remoteLoaded && s.currentUserId === session.user.id && wholeLoad.current?.me === session.user.id && Date.now() - readAt < LOAD_KEPT_MS;
        if (!here) { if (allHere(session.user.id)) void loadLight(session.user.id); else void loadRemote(session.user.id, session.user.email); }
      }
      // A refreshed token after a failed first load: try again with the new
      // one. A load already running shares its answer (see loadRemote); if
      // that one could not finish, one more try with the new token.
      if (event === 'TOKEN_REFRESHED' && session && !goingOut && !stateRef.current.remoteLoaded) {
        const { id, email } = session.user;
        void loadRemote(id, email).then((ok) => { if (!ok && !cancelled && !stateRef.current.remoteLoaded && stateRef.current.currentUserId === id) void loadRemote(id, email); });
      }
      if (event === 'SIGNED_OUT') {
        loginEnded.current += 1;
        if (loggingOut.current) loggingOut.current.off = true;
        // Ended from another device and heard of only now, by its renewal being refused (endedElsewhere asks while it still
        // holds): the saved copy goes here too. (A log out made here has seen to it already.)
        const was = stateRef.current.currentUserId;
        if (was) dropCopy(was);
        // Logged out in another tab: the saved logins are as that tab leaves them (it may still be writing).
        if (!letGoOfOver() && Platform.OS === 'web') setTimeout(() => { void listSavedAccounts().then((savedAccounts) => { if (!cancelled) setState(withAccounts(savedAccounts)); }); }, 300);
        // Truly signed out (the session was ended, here or from another phone): this
        // iPhone's own "Workout detected" alerts stop too (build 15, workoutWatch).
        void stopWorkoutWatch();
        // Nor are its map card's pictures, or where that card was, kept (cardShot), as on every other way out.
        clearCardShots();
        setState((prev) => ({ ...signedOut(prev), termsVersion: undefined }));
      }
    };
    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => heard(event, session));
    // Tokens only refresh while the app is in front.
    const sub = DeviceState.addEventListener('change', (status) => {
      const s = stateRef.current;
      // Leaving the app: keep a copy of what is on screen for the next open (one opened with no connection too: what was
      // done on it is only here).
      if (status !== 'active' && s.currentUserId) keepCopy(s.currentUserId, status === 'inactive');
      // Back, after opening offline on the saved copy: try the real load again.
      if (status === 'active' && s.currentUserId && s.snapshotShown && !s.remoteLoaded) void loadRemote(s.currentUserId);
      if (Platform.OS === 'web') return;
      if (status === 'active') supabase?.auth.startAutoRefresh();
      else supabase?.auth.stopAutoRefresh();
    });
    return () => {
      cancelled = true;
      listener.subscription.unsubscribe();
      sub.remove();
    };
  }, [loadRemote, loadLight, showSnapshot]);

  const currentUser = useMemo(
    () => byId(state.users).get(state.currentUserId) ?? null,
    [state.users, state.currentUserId],
  );
  // Opened again because another tab changed accounts (the sign-in listener): who you are now, until it is tapped. Another
  // note may push it off first; it comes back once that one has gone.
  const nowAs = Platform.OS === 'web' && (state.remoteLoaded || state.snapshotShown) && currentUser ? shownName(currentUser) : null;
  useEffect(() => {
    if (!nowAs) return;
    const me = stateRef.current.currentUserId;
    let sendingAs: string | undefined;
    try {
      const as = JSON.parse(window.sessionStorage.getItem(NOW_AS_KEY) ?? 'null') as { id?: string; sendingAs?: string } | null;
      window.sessionStorage.removeItem(NOW_AS_KEY);
      if (!as || as.id !== me) return;
      sendingAs = as.sendingAs;
    } catch { return; }
    const say = () => {
      if (stateRef.current.currentUserId !== me) return;
      if (toast.isShowing()) { setTimeout(say, 1000); return; }
      showToast({ title: `You’re ${nowAs} in this browser now`, body: sendingAs && `What you were sending as ${sendingAs} may not have gone through.`, icon: 'person-circle-outline', long: true, holdMs: NOW_AS_MS, onClosed: (how) => { if (how === 'replaced') setTimeout(say, 1000); } });
    };
    say();
  }, [nowAs]);
  // The quicker press feel goes to admins first (features/navigation/pressV2): it is told who is
  // signed in here, so presses and gestures outside React can read it when they act.
  const meAdmin = !!currentUser?.isAdmin;
  useEffect(() => { setPressV2Admin(meAdmin); }, [meAdmin]);
  // So do reels that start on a second rather than three (features/feed/quickStart).
  useEffect(() => { setQuickStartAdmin(meAdmin); }, [meAdmin]);
  // And "move in" (Apple's zoom from a card) and clips that play by themselves in the feeds (features/motion/moveIn).
  useEffect(() => { setMoveInAdmin(meAdmin); }, [meAdmin]);
  // Whether last week's summary was put away, read from the phone as soon as you are known (sweep Dec 15), so Your
  // sessions has the answer when it opens rather than showing the summary late, after its own read.
  useEffect(() => { warmRecapAway(state.currentUserId, lastWeekStart()); }, [state.currentUserId]);

  // Keep a ref so async actions read fresh state without re-creating callbacks.
  const stateRef = React.useRef(state);
  stateRef.current = state;
  // Which posts the feed's numbers are asked for: those held at that moment.
  scoresFor(() => stateRef.current.posts.map((p) => p.id));
  // The app as it first stood on the saved copy, while that copy's account is the one on screen: what came from the copy
  // is told apart from what was done since. Null without one, and once another account is here.
  const copyUp = useRef<AppState | null>(null);
  const copySeen = useRef(false);
  // Hearts, follows, votes, deletes and new things on their way to the server, for a load that lands meanwhile (store/sinceLoad).
  const doing = useRef(new Doing());
  const doingFor = useRef<ID | null>(null);
  // When the read each post's copy here came from set off (the app's loads, a group's pages): an older answer landing late never puts old words back.
  const postReadAt = useRef(new Map<ID, number>());
  /**
   * A read of posts setting off (a player's page, search, a court, Saved, the feed further down): called as it is asked
   * for, it gives back how to lay the answer over the posts here. One already here takes the server's words, likes and
   * comments, as on the app's own refresh and a group's page (postsOver): it kept its old ones on all of these, as only
   * posts not here yet were added, and the refresh brings the newest 40 alone (sweep Dec 29). What was done on this phone
   * since stays done, and one with nothing new in it stays the very same, so nothing redraws for it.
   */
  const readingPosts = (me: ID) => {
    const at = Date.now();
    const held = heldNow(stateRef.current, doing.current, draftChats.current, at);
    return (got: { posts: Post[]; comments: Comment[] }) => {
      // (A copy from a read that set off later is newer, so it stays.)
      const newer = got.posts.filter((p) => (postReadAt.current.get(p.id) ?? 0) <= at);
      for (const p of newer) postReadAt.current.set(p.id, at);
      return (prev: AppState): AppState => {
        if (prev.currentUserId !== me) return prev;
        const touched = doing.current.touched(at);
        const was = new Map(prev.posts.map((p) => [p.id, p]));
        // Not a post of yours still being sent; and a player only their own page names stays named (addSessionNames).
        const posts = newer.filter((p) => !touched.has(`add:${p.id}`) || !was.has(p.id)).map((p) => withNamesOf(p, was.get(p.id)));
        const ids = new Set(posts.map((p) => p.id));
        return postsOver(prev, { posts, comments: got.comments.filter((c) => ids.has(c.postId)) }, me, held, touched);
      };
    };
  };
  if (!state.snapshotShown) { copySeen.current = false; copyUp.current = null; }
  else if (!copySeen.current) { copySeen.current = true; copyUp.current = state.remoteLoaded ? null : state; }
  else if (copyUp.current && copyUp.current.currentUserId !== state.currentUserId) copyUp.current = null;
  // Counts every account arriving on screen (a sign-in, a switch, the same account again), so a
  // Log out still finishing never takes away the login of whoever signed in after it (signOut).
  const signInTurn = useRef(0);
  const lastSignedIn = useRef(state.currentUserId);
  if (state.currentUserId !== lastSignedIn.current) {
    if (state.currentUserId) signInTurn.current += 1;
    lastSignedIn.current = state.currentUserId;
  }
  /** Unpaid bookings already re-checked with Stripe this run (see refreshCoaching). */
  const askedAboutPayment = useRef<Set<ID>>(new Set());

  /*
   * What the server says about people and posts (migration 64). Nobody's age
   * but your own reaches the app any more, so two things are asked:
   * open_to_you (may you message this person) and shown_at_court (may this
   * post show on a court's page). Only about what a screen is about to show
   * or act on (never everyone at once), a few at a time, and kept for this
   * session and account. Until an answer comes the careful one stands
   * (locked, not shown), the same as an account with no birthday on file.
   * The server sends only the open hits you may see, so hits need no asking.
   */
  type Book = { me: ID | null; at: Map<ID, number> };
  const opennessAsked = useRef<Book>({ me: null, at: new Map() });
  const opennessQueue = useRef<Set<ID>>(new Set());
  const opennessTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const courtAsked = useRef<Book>({ me: null, at: new Map() });
  const courtQueue = useRef<Set<ID>>(new Set());
  const courtTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Someone else signed in: what the last one had on its way, and the chats begun here that were theirs, are not this one's.
  useEffect(() => {
    if (!state.currentUserId) return;
    if (doingFor.current && doingFor.current !== state.currentUserId) {
      doing.current.clear(); draftChats.current.clear(); startingChats.current.clear();
      // Nor were their players' posts, saves and searches asked for as this one.
      for (const key of [...loadedProfiles.current.keys()]) if (!key.startsWith(`${state.currentUserId}:`)) loadedProfiles.current.delete(key);
      if (loadedSaved.current?.me !== state.currentUserId) loadedSaved.current = null;
      if (loadedLiked.current?.me !== state.currentUserId) loadedLiked.current = null;
      if (loadedUpvoted.current?.me !== state.currentUserId) loadedUpvoted.current = null;
      searchedTerms.current.clear();
    }
    doingFor.current = state.currentUserId;
  }, [state.currentUserId]);
  // A new account: nothing said about anyone yet.
  useEffect(() => {
    opennessAsked.current = { me: state.currentUserId, at: new Map() };
    opennessQueue.current.clear();
    courtAsked.current = { me: state.currentUserId, at: new Map() };
    courtQueue.current.clear();
    setState((prev) => (!Object.keys(prev.openness).length && !Object.keys(prev.courtShown).length ? prev : { ...prev, openness: {}, courtShown: {} }));
  }, [state.currentUserId]);
  /** Of these ids, the ones not asked about lately (all with `fresh`), marked as asked now. */
  const dueFrom = (book: Book, me: ID, ids: ID[], fresh: boolean): ID[] => {
    if (book.me !== me) { book.me = me; book.at = new Map(); }
    const now = Date.now();
    const due = Array.from(new Set(ids)).filter((id) => id !== me && live(id) && (fresh || !(now - (book.at.get(id) ?? -Infinity) < OPENNESS_KEPT)));
    for (const id of due) book.at.set(id, now);
    return due;
  };
  /** After a question that got no answer (no connection): asked again a little later, not on every redraw. */
  const retrySoon = (book: Book, ids: ID[]) => { const now = Date.now(); for (const id of ids) book.at.set(id, now - OPENNESS_KEPT + OPENNESS_RETRY); };
  /**
   * Asks the server about these people (all of them with `fresh`, otherwise
   * only those not asked in the last few minutes) and keeps the answers.
   * Resolves with every answer the app now has. Nothing is asked before the
   * first load has said this is a database with migration 64.
   */
  const askOpenness = useCallback(async (userIds: ID[], fresh = false): Promise<OpennessMap> => {
    const s0 = stateRef.current;
    const me = s0.currentUserId;
    if (!me || !live(me) || s0.agesOnProfiles !== false) return s0.openness;
    const want = dueFrom(opennessAsked.current, me, userIds, fresh);
    if (!want.length) return s0.openness;
    let got: Record<ID, Openness> | null;
    try {
      got = await remote.fetchOpenness(want);
    } catch {
      retrySoon(opennessAsked.current, want);
      return stateRef.current.openness;
    }
    // Someone the server left out (blocked either way, gone, past the day's
    // limit; or no such question at all): no answer, so nothing is locked on
    // it and the server decides when you act.
    const answers: Record<ID, Openness> = Object.fromEntries(want.map((id) => [id, got?.[id] ?? { chat: null }]));
    if (stateRef.current.currentUserId !== me) return stateRef.current.openness;
    // The same answers as already held (asked again as a player's page opens): the app is left as it is.
    const same = (prev: AppState) => want.every((id) => JSON.stringify(prev.openness[id]) === JSON.stringify(answers[id]));
    setState((prev) => (prev.currentUserId === me && !same(prev) ? { ...prev, openness: { ...prev.openness, ...answers } } : prev));
    return { ...stateRef.current.openness, ...answers };
  }, []);
  /** Someone a screen is showing: asked about a moment later, with whoever else came up meanwhile. Nothing if asked lately. */
  const wantOpenness = useCallback((userId: ID) => {
    const s = stateRef.current;
    const me = s.currentUserId;
    if (!me || userId === me || ageSource(s, userId) !== 'server') return;
    const book = opennessAsked.current;
    if (book.me === me && Date.now() - (book.at.get(userId) ?? -Infinity) < OPENNESS_KEPT) return;
    opennessQueue.current.add(userId);
    if (opennessTimer.current) return;
    opennessTimer.current = setTimeout(() => {
      opennessTimer.current = null;
      const ids = Array.from(opennessQueue.current);
      opennessQueue.current.clear();
      void askOpenness(ids);
    }, 40);
  }, [askOpenness]);
  /** Asks the server which of these posts may show on a court's page for you, and keeps the answers. */
  const askCourt = useCallback(async (postIds: ID[]) => {
    const s0 = stateRef.current;
    const me = s0.currentUserId;
    if (!me || !live(me) || s0.agesOnProfiles !== false) return;
    const want = dueFrom(courtAsked.current, me, postIds, false);
    if (!want.length) return;
    let got: Set<ID> | null;
    try {
      got = await remote.fetchShownAtCourt(want);
    } catch {
      retrySoon(courtAsked.current, want);
      return;
    }
    // No such question (a database without 64): nothing is shown on it until the next load says which database this is.
    if (got === null || stateRef.current.currentUserId !== me) return;
    const answers: Record<ID, boolean> = Object.fromEntries(want.map((id) => [id, got.has(id)]));
    setState((prev) => (prev.currentUserId === me ? { ...prev, courtShown: { ...prev.courtShown, ...answers } } : prev));
  }, []);
  /** A post a court's page is showing: asked about a moment later, with the rest of the page. */
  const wantCourt = useCallback((postId: ID) => {
    const me = stateRef.current.currentUserId;
    if (!me || !live(me, postId)) return;
    const book = courtAsked.current;
    if (book.me === me && Date.now() - (book.at.get(postId) ?? -Infinity) < OPENNESS_KEPT) return;
    courtQueue.current.add(postId);
    if (courtTimer.current) return;
    courtTimer.current = setTimeout(() => {
      courtTimer.current = null;
      const ids = Array.from(courtQueue.current);
      courtQueue.current.clear();
      void askCourt(ids);
    }, 40);
  }, [askCourt]);
  useEffect(() => () => {
    if (opennessTimer.current) clearTimeout(opennessTimer.current);
    if (courtTimer.current) clearTimeout(courtTimer.current);
  }, []);
  // Anyone new to this phone in whatever just came in (a chat, a notification, a hit, a post further down) is read a
  // moment later, all together (loadPeople). Only once the opening load is in: until then most people are still to come.
  const peopleMissed = useRef({ times: 0, until: 0 });
  const [peopleTry, setPeopleTry] = useState(0);
  useEffect(() => { peopleMissed.current = { times: 0, until: 0 }; }, [liveEpoch, state.currentUserId]);
  useEffect(() => {
    const me = state.currentUserId;
    if (!live(me) || !state.remoteLoaded) return undefined;
    const t = setTimeout(() => {
      const book = people.current;
      const want = unknownPeople(stateRef.current).filter((id) => book.me !== me || (!book.none.has(id) && !book.asking.has(id)));
      const missed = peopleMissed.current;
      if (!want.length || Date.now() < missed.until) return;
      void loadPeople(want).then((answer) => {
        if (stateRef.current.currentUserId !== me || peopleMissed.current !== missed) return;
        if (answer !== 'failed') { peopleMissed.current = { times: 0, until: 0 }; return; }
        // Not read this time: again after a wait, longer each time, or as soon as the app comes back to the front.
        const wait = Math.min(PEOPLE_RETRY_MAX_MS, PEOPLE_RETRY_MS * 3 ** missed.times);
        peopleMissed.current = { times: missed.times + 1, until: Date.now() + wait };
        setPeopleTry((n) => n + 1);
      });
    }, Math.max(80, peopleMissed.current.until - Date.now()));
    return () => clearTimeout(t);
  }, [state.currentUserId, state.remoteLoaded, state.users, state.conversations, state.messages, state.notifications, state.hitRequests, state.feedGroups, state.practiceGroup, state.posts, state.comments, state.stories, state.questions, state.answers, liveEpoch, peopleTry, loadPeople]);
  const seeing = useMemo(() => {
    const me = state.currentUserId;
    const agesOnProfiles = state.agesOnProfiles;
    return (u: Pick<User, 'id' | 'ageGroup'>): boolean => {
      if (me && u.id === me) return true;
      // Since 64 the server sent only the hits you may see; before it (and in the demo) the author's age says.
      return ageSource({ currentUserId: me, agesOnProfiles }, u.id) === 'server' || !notKnownAdult(u);
    };
  }, [state.currentUserId, state.agesOnProfiles]);
  const shownAtCourt = useMemo(() => {
    const me = state.currentUserId;
    const agesOnProfiles = state.agesOnProfiles;
    const told = state.courtShown;
    return (postId: ID, author: Pick<User, 'id' | 'ageGroup'>): boolean => {
      if (me && author.id === me) return true;
      if (ageSource({ currentUserId: me, agesOnProfiles }, author.id) !== 'server') return !notKnownAdult(author);
      if (!(postId in told)) wantCourt(postId);
      return told[postId] === true;
    };
  }, [state.currentUserId, state.agesOnProfiles, state.courtShown, wantCourt]);
  const ageSaysAdult = useMemo(() => {
    const me = state.currentUserId;
    const agesOnProfiles = state.agesOnProfiles;
    return (u: Pick<User, 'id' | 'ageGroup'>): boolean => (me !== null && u.id === me ? !notKnownAdult(u) : ageSource({ currentUserId: me, agesOnProfiles }, u.id) !== 'server' && !notKnownAdult(u));
  }, [state.currentUserId, state.agesOnProfiles]);

  // Your numbers come from what you logged and posted (features/practice/stats),
  // and a streak with nothing yet today gets its 7pm reminder on the phone.
  // Again when the day changes with the app open: a missed day ends the streak, and each day has its own reminder.
  const today = useToday();
  useEffect(() => {
    const me = state.currentUserId;
    if (!isSupabaseConfigured || !me || !UUID.test(me) || !(state.remoteLoaded || state.snapshotShown)) return;
    const stats = computeStats(me, state.sessions, state.posts, state.stories);
    const self = byId(state.users).get(me);
    if (self && JSON.stringify(self.stats) !== JSON.stringify(stats)) {
      setState((prev) => ({ ...prev, users: prev.users.map((u) => (u.id === me ? { ...u, stats } : u)) }));
    }
    if (!state.remoteLoaded) return;
    // Streak reminders off (Settings → Notifications): 0 takes away one already set.
    const t = setTimeout(() => { void planStreakReminder(state.prefs.pushStreak ? streakAtRisk(me, state.sessions, state.posts, state.stories) : 0); }, 1500);
    return () => clearTimeout(t);
  }, [state.currentUserId, state.sessions, state.posts, state.stories, state.users, state.remoteLoaded, state.snapshotShown, state.prefs.pushStreak, today]);

  // The account here has gone (logged out, deleted, ended from another device) or another took its place: the reminders this
  // phone set for it go too, and the phone's alerts address if it is still on it. Never on an open with nobody here yet.
  const lastHere = useRef<ID | null>(null);
  useEffect(() => {
    const was = lastHere.current;
    lastHere.current = state.currentUserId;
    if (!was || was === state.currentUserId) return;
    void planStreakReminder(0);
    void clearPlanReminders();
    if (isSupabaseConfigured) void forgetPushToken();
  }, [state.currentUserId]);

  // Your streak's number (never what is behind it) goes up for the flame
  // others see beside your name (migration 134): once the full load is in,
  // and again whenever logging, posting or deleting changes it. It is checked
  // against what the server holds as far as this phone knows: what the last
  // full load (or pull to refresh) brought down, then whatever each send that
  // went through put there. Skipped only when others would already see the
  // same: the same number and day, or no flame either way (under 3 days).
  // One send at a time. One that fails is tried again when the app comes
  // back to the front, or with the next change once a minute has passed; a
  // different number goes straight away.
  const streakHeld = useRef<{ me: ID; loaded: string; view: string } | null>(null);
  const streakWanted = useRef<{ me: ID; days: number; through: string | null } | null>(null);
  const streakSending = useRef(false);
  const streakFailed = useRef<{ view: string; at: number } | null>(null);
  const shareStreak = useCallback(async () => {
    if (streakSending.current) return; // the send in flight looks again when it lands
    streakSending.current = true;
    try {
      for (;;) {
        const want = streakWanted.current;
        const held = streakHeld.current;
        if (!want || !held || held.me !== want.me || stateRef.current.currentUserId !== want.me) return;
        const view = streakSeen(want);
        if (view === held.view) return;
        const failed = streakFailed.current;
        if (failed && failed.view === view && Date.now() - failed.at < 60_000) return;
        // Your posts count too: never sent from only the newest few. Once all of yours are in, the effect below runs this again.
        if (stateRef.current.ownPostsIn !== want.me) {
          if (!(await loadPostsOf(want.me))) streakFailed.current = { view, at: Date.now() };
          return;
        }
        const ok = await remote.setMyStreak(want.days, want.through);
        if (!ok) {
          streakFailed.current = { view, at: Date.now() };
          // A newer number that came in meanwhile still gets its own try.
          const next = streakWanted.current;
          if (next && next.me === want.me && streakSeen(next) !== view) continue;
          return;
        }
        streakFailed.current = null;
        if (streakHeld.current?.me === want.me) streakHeld.current = { ...streakHeld.current, view };
      }
    } finally {
      streakSending.current = false;
    }
  }, []);
  useEffect(() => {
    const me = state.currentUserId;
    if (!isSupabaseConfigured || !me || !UUID.test(me) || !state.remoteLoaded) return;
    // A fresh load says what the server holds now (only a running streak of 3 or more comes down): start from that.
    const own = state.users.find((u) => u.id === me)?.streak;
    const loaded = own ? streakSeen(own) : '';
    if (streakHeld.current?.me !== me || streakHeld.current.loaded !== loaded) streakHeld.current = { me, loaded, view: loaded };
    streakWanted.current = { me, ...publicStreak(me, state.sessions, state.posts, state.stories) };
    void shareStreak();
  }, [state.currentUserId, state.sessions, state.posts, state.stories, state.users, state.remoteLoaded, state.ownPostsIn, shareStreak]);
  useEffect(() => {
    if (!isSupabaseConfigured) return;
    const sub = DeviceState.addEventListener('change', (st) => {
      if (st !== 'active') return;
      streakFailed.current = null;
      void shareStreak();
    });
    return () => sub.remove();
  }, [shareStreak]);

  // Read from the ref, not from this render: an action started just before a
  // sign-in (sign-up's birthday, say) must see the account that now exists.
  const requireUser = useCallback((): ID => {
    const me = stateRef.current.currentUserId;
    if (!me) throw new Error('Not logged in');
    return me;
  }, []);

  /**
   * "Muted @sam · Undo", after a one-tap change that is easy to make by
   * accident (a mute, an unfollow, an unsave, an archive). Undo makes the same
   * change again, quietly, but only if nothing has moved since: the same
   * account still signed in, and the thing still the way this tap left it.
   * A late tap on an old toast then never undoes something done again
   * somewhere else in the meantime. Fired from inside each action, so every
   * screen that calls it gets the toast without doing anything.
   */
  // The "Removed from saved" note up for each post or thread (by its save key), so saving it again takes the note away.
  const removedNotes = useRef(new Map<string, number>());
  const offerUndo = (title: string, stillAsLeft: () => boolean, undo: () => void, extra?: { body?: string; icon?: string }) => {
    const me = stateRef.current.currentUserId;
    return toast.showUndo(title, () => { if (stateRef.current.currentUserId === me && stillAsLeft()) undo(); }, extra);
  };
  /** " Sam Lee", for a toast's title: their real name, as everywhere (Dec 15), else " @sam"; nothing if their account is not loaded. */
  const theirName = (userId: ID) => {
    const who = stateRef.current.users.find((u) => u.id === userId);
    return who ? ` ${shownName(who)}` : '';
  };

  /** Someone signed in just now, on purpose: a Log out still finishing leaves this login alone, even before its account is on screen. */
  const arrived = (session?: { user: { id: string; email?: string }; refresh_token: string }) => {
    // Signed back in while that account's Log out was finishing: the listener left its login out of the saved ones.
    const back = !!session && loggingOut.current?.id === session.user.id;
    loggingOut.current = null;
    signInTurn.current += 1;
    if (back) void rememberAccount({ id: session.user.id, email: session.user.email, refreshToken: session.refresh_token }).then((savedAccounts) => setState(withAccounts(savedAccounts)));
  };

  const signIn = useCallback(async (identity: string, password?: string) => {
    if (isSupabaseConfigured && password !== undefined) {
      const session = await remoteAuth.signIn(identity, password);
      if (session) { arrived(session); await loadRemote(session.user.id, session.user.email); }
      return;
    }
    const user = await apiSignIn(identity);
    setState((prev) => ({
      ...prev,
      currentUserId: user.id,
      // The demo account arrives with a filled-in profile; treat that as onboarded.
      onboardingComplete: !!user.profile.onboardedAt || user.profile.goals.length > 0,
      error: null,
    }));
  }, [loadRemote]);

  useEffect(() => {
    if (!demoHandle) return;
    let live = true;
    signIn(demoHandle)
      .catch(() => { try { window.sessionStorage.removeItem('courtside-demo-as'); } catch {} })
      .finally(() => { if (live) setState((prev) => ({ ...prev, authResolved: true })); });
    return () => { live = false; };
  }, [signIn]);

  const confirmEmailCode = useCallback(async (email: string, code: string) => {
    if (!isSupabaseConfigured) {
      // The demo has no email: 123456 stands in for the code that would come, so the page can be tried.
      await new Promise((resolve) => setTimeout(resolve, 400));
      if (code !== '123456') throw new Error('That code didn’t work. Check it, or tap Resend code for a new one.');
      await signIn('you');
      return;
    }
    const session = await remoteAuth.confirmSignUpCode(email, code);
    if (session) { arrived(session); await loadRemote(session.user.id, session.user.email); }
  }, [loadRemote, signIn]);

  const signUp = useCallback(async (email: string, password: string, name: string, handle: string, birthDate?: string) => {
    const invitedBy = await peekReferrer().catch(() => null);
    const session = await remoteAuth.signUp(email, password, name, handle, birthDate, invitedBy);
    if (!session) return 'confirm' as const;
    if (session === 'taken') return 'taken' as const;
    arrived(session);
    // The birthday typed on the sign-up form is kept before the account
    // opens, so it is never asked for a second time.
    if (birthDate) {
      const answer = await remote.setBirthDate(birthDate).catch(() => null);
      if (answer === 'teen' || answer === 'adult') await rememberAnswered(session.user.id, answer);
      else if (answer === null) await rememberAnswered(session.user.id, groupFor(yearsOld(birthDate)));
    }
    await loadRemote(session.user.id, session.user.email);
    return 'session' as const;
  }, [loadRemote]);

  const signInWithGoogle = useCallback(async () => {
    const session = await remoteAuth.signInWithGoogle();
    // On the web the page has left for Google by now; the auth listener
    // finishes the job when it comes back.
    if (!session) return Platform.OS === 'web';
    arrived(session);
    await loadRemote(session.user.id, session.user.email);
    return true;
  }, [loadRemote]);

  const signInWithApple = useCallback(async () => {
    const signedIn = await remoteAuth.signInWithApple(arrived);
    if (!signedIn) return false;
    const { session, name } = signedIn;
    // The sign-in listener began loading the account (SIGNED_IN) while Apple's sign-in was still
    // finishing, so before Apple's name went on the profile: that load read the stand-in made from
    // the email ("X7k2m9qbzt"), and the setup's Name box showed it (App Review 4.0). Every load
    // that read it is waited for, then the name goes on screen, so none of them can land after it.
    const earlier = loading.current?.run;
    await loadRemote(session.user.id, session.user.email);
    if (earlier) await earlier.catch(() => false);
    if (name) {
      const me = session.user.id;
      setState((prev) => ({
        ...prev,
        users: prev.users.map((u) => (u.id === me && (u.name === standInName(u.handle) || u.name === u.handle) ? { ...u, name } : u)),
      }));
    }
    return true;
  }, [loadRemote]);

  const accountInfo = useCallback(async (onSaved?: (saved: AccountInfo) => void) => (isSupabaseConfigured ? remoteAuth.account(onSaved) : null), []);
  const changePassword = useCallback((password: string) => remoteAuth.updatePassword(password), []);
  const acceptTerms = useCallback(async () => {
    await remoteAuth.acceptTerms();
    setState((prev) => ({ ...prev, termsVersion: TERMS_VERSION }));
  }, []);
  const changeEmail = useCallback((email: string) => remoteAuth.updateEmail(email), []);
  const linkGoogle = useCallback(() => remoteAuth.linkGoogle(), []);
  /**
   * Signing out ends your Up to hit first (Oct 28; the owner was told "signing out will end your
   * check-in (no one sees you once you're signed out)"): the server takes your pin off friends' maps
   * and you out of any court, as Turn off does (checkOutOfMap), while the login can still ask it to.
   * Only when something of yours may be showing: a pin, a court, a live session checked in, or a map
   * not loaded yet (a check-in from another phone). Never in the way of signing out: it waits at most
   * a few seconds and lets a failure go. Switching accounts (Add account too) keeps it: the same
   * person is still on this phone, still signed in to that account.
   */
  const endCheckInFor = (me: ID | null): Promise<void> => {
    const s = stateRef.current;
    if (!live(me) || s.currentUserId !== me) return Promise.resolve();
    const showing = !s.lastSeenLoaded || !!s.lastSeen[me!] || !!s.liveSession?.checkedIn
      || Object.values(s.courtNow).some((row) => row.youHere) || !!s.followedCourts?.some((c) => c.youHere);
    if (!showing) return Promise.resolve();
    // (Two calls, as in checkOutOfMap: the server's check_out_of_map leaves a court's check-in alone, migration 209.)
    return Promise.race([
      Promise.all([
        remote.checkOutOfMap().then(() => undefined, () => undefined),
        remote.checkOutOfCourt().then(() => undefined, () => undefined),
      ]).then(() => undefined),
      new Promise<void>((resolve) => { setTimeout(resolve, SIGN_OUT_CHECK_OUT_MS); }),
    ]);
  };

  const signOutEverywhere = useCallback(async () => {
    const me = stateRef.current.currentUserId;
    void forgetLinkPreviews();
    if (isSupabaseConfigured) {
      // This phone stops getting the account's alerts while the session can still take its address off (as Log out does),
      // and your Up to hit ends (endCheckInFor).
      // Court detection stops too, and the court stops counting you (stopCourtDetect), while the login can say so.
      await Promise.all([endCheckInFor(me), forgetPushToken(), lastSettingsSave(me), stopCourtDetect()]);
      try { await remoteAuth.signOutEverywhere(me); } catch (err) { void registerForPush({ ask: !ALERTS_WHY }); throw err; }
    }
    // Nor this iPhone's own "Workout detected" alerts (build 15, workoutWatch).
    void stopWorkoutWatch();
    // Everywhere includes this device: the remembered login is gone too.
    const savedAccounts = me ? await forgetAccount(me) : stateRef.current.savedAccounts;
    // Nothing of the account stays on the device (see signOut), its saved copy included.
    // Nor the pictures of its map card, or where that card was (cardShot), as Log out.
    clearCardShots();
    setState((prev) => ({ ...signedOut(prev), savedAccounts }));
    if (me) dropCopy(me);
  }, []);

  const switchAccount = useCallback(async (id: ID) => {
    const saved = stateRef.current.savedAccounts.find((a) => a.id === id);
    if (!saved) throw new Error('That account is not saved on this device.');
    // Settings of this account still to send (a block that has not saved) go up while its login is the one in use.
    await lastSettingsSave(stateRef.current.currentUserId);
    // This phone stops getting the account's alerts while its login can still take the phone's address off (as Log out
    // does): kept, the alerts of the account left went on arriving for the one switched to (sweep Dec 15).
    if (isSupabaseConfigured) await forgetPushToken();
    // Court detection was this account's choice: it stops, and the court stops counting it (stopCourtDetect).
    await stopCourtDetect();
    let session;
    try {
      // The renewed login is saved the moment it exists, so a dropped connection after it can't leave a spent one in the list.
      session = await remoteAuth.resumeAccount(saved.refreshToken, (renewed) => rememberAccount({ id: renewed.userId, email: renewed.email, refreshToken: renewed.refreshToken }).then((savedAccounts) => setState((prev) => ({ ...prev, savedAccounts }))));
    } catch (err) {
      // Still the account you were: its alerts come back to this phone (as Log out everywhere's do when it fails), never
      // with the phone's alerts question.
      if (isSupabaseConfigured) void registerForPush({ ask: false });
      // Only a login that has really expired leaves the list; a dropped
      // connection leaves it there to try again (and you as you were).
      if ((err as { expired?: boolean } | null)?.expired) {
        const savedAccounts = await forgetAccount(id);
        setState((prev) => ({ ...prev, savedAccounts }));
      }
      throw err;
    }
    arrived(session);
    const was = stateRef.current.currentUserId;
    if (was && was !== session.user.id) noteLeft(was);
    // One account's chat link cards never show for the next.
    void forgetLinkPreviews();
    // The account left takes everything of its own with it, as Log out does; the next one starts clean.
    setState((prev) => ({ ...signedOut(prev), currentUserId: session.user.id, remoteLoaded: false, error: null }));
    await loadRemote(session.user.id, session.user.email);
  }, [loadRemote]);

  const forgetSavedAccount = useCallback(async (id: ID) => {
    const savedAccounts = await forgetAccount(id);
    setState((prev) => ({ ...prev, savedAccounts }));
  }, []);
  const deleteAccount = useCallback(async () => {
    const me = stateRef.current.currentUserId;
    void forgetLinkPreviews();
    // An account made with Apple: Apple's sheet confirms once more, so the server can revoke
    // the Sign in with Apple link too (best effort: closing the sheet still deletes the account).
    if (isSupabaseConfigured) await remoteAuth.deleteAccount(await remoteAuth.appleCodeForDelete());
    // Nor this iPhone's own "Workout detected" alerts for it (build 15, workoutWatch).
    void stopWorkoutWatch();
    // A deleted account has no business in the remembered-logins list.
    const savedAccounts = me ? await forgetAccount(me) : stateRef.current.savedAccounts;
    // Nor anything of it on the device (see signOut), its saved copy included.
    // Nor the pictures of its map card, or where that card was (cardShot), as Log out.
    clearCardShots();
    setState((prev) => ({ ...signedOut(prev), savedAccounts }));
    if (me) dropCopy(me);
  }, []);
  const retryLoad = useCallback(async () => {
    const me = stateRef.current.currentUserId;
    if (!me || !isSupabaseConfigured) return;
    setState((prev) => ({ ...prev, error: null }));
    // (A login that can't be read just now is no reason to stop: the load itself says whether it worked.)
    const leftThen = timesLeft(me);
    const session = await supabase!.auth.getSession().then(({ data }) => data.session, () => null);
    // The login had ended (found out just now): signed out, and nothing to load.
    if (timesLeft(me) !== leftThen) return;
    await loadRemote(me, session?.user.email, true);
  }, [loadRemote]);
  /** Emails a link that signs the person in so they can set a new password. */
  const requestPasswordReset = useCallback(async (email: string) => {
    if (!isSupabaseConfigured) return;
    await remoteAuth.requestPasswordReset(email);
  }, []);
  const exportData = useCallback(() => {
    const s = stateRef.current;
    const me = s.currentUserId;
    return {
      exportedAt: new Date().toISOString(),
      profile: s.users.find((u) => u.id === me) ?? null,
      posts: s.posts.filter((p) => p.authorId === me),
      comments: s.comments.filter((c) => c.authorId === me),
      questions: s.questions.filter((q) => q.authorId === me),
      answers: s.answers.filter((a) => a.authorId === me),
      hits: s.stories.filter((st) => st.authorId === me),
      following: s.followingIds,
      saved: s.saved,
      photoBank: 'Your photo bank is not in this file. Your photos are in Profile, Photo bank.',
      messages: s.messages.filter((m) => s.conversations.some((c) => c.id === m.conversationId && me && c.participantIds.includes(me))),
      coachingRequests: s.coachingRequests.filter((r) => r.userId === me),
      integrations: s.integrations.filter((i) => i.connected).map((i) => i.provider),
      // Courts: the ones you follow, and what you said about any (only those loaded on this device).
      followedCourts: (s.followedCourts ?? []).map((c) => ({ courtId: c.courtId, name: c.name, followedAt: c.followedAt })),
      courtReviews: Object.values(s.myCourtReviews),
      // Your log, your hits and coach questions, the players you tagged, and who you blocked, muted and the words you
      // hide: missing from the file before (sweep Dec 15). Only what this device has loaded, as the rest above: every
      // comment and message ever sent, beyond the ones loaded here, needs a server function that gathers them (later).
      sessions: s.sessions.filter((x) => x.userId === me),
      hitRequests: s.hitRequests.filter((h) => h.authorId === me),
      coachQuestions: s.coachQuestions.filter((q) => q.authorId === me),
      sessionTags: s.sessionTags.filter((t) => t.taggerId === me),
      // Not read yet: left out, never "none".
      ...(Array.isArray(s.lessons) ? { lessons: s.lessons, lessonHours: s.lessonSetup } : {}),
      blocked: s.blockedIds,
      muted: s.mutedIds,
      hiddenWords: s.hiddenWords,
    };
  }, []);

  // The login loginOff took off, for signOut: another tab may have logged somebody in by the time the page has faded (it
  // waits while this one is not looked at), and that login is not the one to end.
  const tookOff = useRef<ReturnType<typeof takeLoginOff> | null>(null);
  const loginOff = useCallback(() => {
    const me = stateRef.current.currentUserId;
    if (Platform.OS !== 'web' || !isSupabaseConfigured || !me) return;
    loggingOut.current = { id: me, forget: true };
    tookOff.current = takeLoginOff();
    void forgetAccount(me).catch(() => undefined);
    dropCopy(me);
  }, [dropCopy]);
  const signOut = useCallback((options: { keepLogin?: boolean } = {}) => {
    // Nothing of this account stays on the device for the next person. (Begun by loginOff, it is still that account's, also
    // where the log out has been heard of since.)
    const leaving = stateRef.current.currentUserId ?? (tookOff.current ? loggingOut.current?.id ?? null : null);
    // Your Up to hit ends on the server first, while the login still exists (endCheckInFor); Add account keeps it.
    const checkedOut = options.keepLogin ? Promise.resolve() : endCheckInFor(leaving);
    // And any setting still to send (a block that has not saved) has its last try.
    const settingsSent = lastSettingsSave(leaving);
    if (leaving) dropCopy(leaving, options.keepLogin);
    // Nor the pictures of its map card, or where that card was (cardShot).
    clearCardShots();
    // Nor the cards of the links in its chats.
    void forgetLinkPreviews();
    // A computer can be shared: in a browser, Log out also forgets this login
    // here and ends it on the server, so the next person at the computer
    // cannot pick it from "Welcome back" with a tap. Add account keeps it
    // (keepLogin), so switching back stays a tap; a phone keeps its logins
    // in its keychain, as before.
    const endLogin = Platform.OS === 'web' && !options.keepLogin && !!leaving;
    // This phone stops getting the account's alerts before the session ends (the removal needs it), and your check-in ends.
    // Someone signed in while those were still going (the sign-in screen is quick): the login on this
    // device is theirs by then, so it is left alone rather than ended in their place.
    const turnAt = signInTurn.current;
    // Court detection stops with it, and the court stops counting you, before the login ends (stopCourtDetect).
    const courtsStopped = stopCourtDetect().catch(() => undefined);
    const goes = leaving && isSupabaseConfigured ? { id: leaving, forget: endLogin } : null;
    if (goes) loggingOut.current = goes;
    // The login is off this device before anything else, so however soon the app is closed it opens logged out. What is
    // still on its way to the server above goes with the copy only this page holds (lib/loginStore).
    const off = isSupabaseConfigured ? tookOff.current ?? takeLoginOff() : null;
    tookOff.current = null;
    if (off) void Promise.all([checkedOut, settingsSent, forgetPushToken(), courtsStopped])
      .finally(() => (endLogin ? remoteAuth.endSession(off, () => signInTurn.current === turnAt) : remoteAuth.signOut(off)))
      .finally(() => {
        if (!goes || loggingOut.current !== goes) return;
        loggingOut.current = null;
        // Once more: another tab on this account may have saved it again meanwhile.
        // (Not when it has signed back in there: the saved one is that new login.)
        if (goes.forget) void storedLoginId().then((id) => (id === goes.id ? undefined : forgetAccount(goes.id).then((savedAccounts) => setState(withAccounts(savedAccounts))))).catch(() => undefined);
      });
    if (endLogin && leaving) void forgetAccount(leaving).catch(() => undefined);
    // Nor this iPhone's own "Workout detected" alerts (build 15, workoutWatch): only signing out
    // stops them, never an open that merely could not read the session (useWorkoutWatch).
    void stopWorkoutWatch();
    // One account's health, courts and settings never carry over to the next one signed in.
    setState((prev) => {
      const next = signedOut(prev);
      return endLogin ? { ...next, savedAccounts: prev.savedAccounts.filter((a) => a.id !== leaving) } : next;
    });
  }, []);

  const patchCurrentUser = useCallback(
    (updater: (user: User) => User) => {
      setState((prev) => ({
        ...prev,
        users: prev.users.map((u) => (u.id === prev.currentUserId ? updater(u) : u)),
      }));
    },
    [],
  );

  // Parts of your own profile that did not save, said once with one Try again: the words and the rating of one Save fail together.
  const unsavedMine = useRef<{ me: ID; again: Map<'words' | 'profile', { send: () => void; drop?: () => void }>; timer: ReturnType<typeof setTimeout> | null; said?: unknown; up?: number } | null>(null);
  useEffect(() => () => { if (unsavedMine.current?.timer) clearTimeout(unsavedMine.current.timer); }, []);
  const sayUnsaved = useCallback((me: ID, what: 'words' | 'profile', again: { send: () => void; drop?: () => void }) => {
    if (unsavedMine.current?.me !== me) unsavedMine.current = { me, again: new Map(), timer: null };
    const mine = unsavedMine.current;
    mine.again.set(what, again);
    if (mine.timer) return;
    const say = () => {
      mine.timer = null;
      if (!mine.again.size || stateRef.current.currentUserId !== me) return;
      // Never over Edit profile: its Save is in the corner this note covers, and a tap meant for it sent the older words
      // (sweep Dec 30). It waits until that page is left, and is taken back while it is open.
      const editing = () => pageInFront()?.path === '/edit-profile';
      const later = (when: () => boolean) => { const stop = onPageChange(() => { if (!when()) return; stop(); if (!mine.timer) mine.timer = setTimeout(say, 400); }); return stop; };
      if (editing()) { later(() => !editing()); return; }
      const stop = later(() => { if (editing() && mine.up !== undefined) toast.withdraw(mine.up); return editing(); });
      // What this note speaks for.
      const said = new Map(mine.again);
      mine.said = said;
      mine.up = showToast({
        title: 'Couldn’t save your profile', body: 'Check your connection.', icon: 'cloud-offline-outline',
        action: { label: 'Try again', onPress: () => { const all = [...mine.again.values()]; mine.again.clear(); if (stateRef.current.currentUserId === me) all.forEach((one) => one.send()); } },
        // Put away without it: what could not be saved is let go, not sent along with some later change. The same when some
        // other note took its place, as nobody can try again then; only its own next one carries it on.
        onClosed: (how) => {
          if (how !== 'withdrawn' || !editing()) stop();
          if (mine.said === said) mine.up = undefined;
          if (how === 'action' || how === 'withdrawn' || (how === 'replaced' && mine.said !== said)) return;
          said.forEach((one, what) => { if (mine.again.get(what) !== one) return; mine.again.delete(what); one.drop?.(); });
        },
      });
    };
    mine.timer = setTimeout(say, 400);
  }, []);
  // Saved after all, or on its way again: with nothing left unsaved, the note goes (it said what was no longer so).
  const nowSaved = useCallback((what: 'words' | 'profile') => {
    const mine = unsavedMine.current;
    if (!mine?.again.delete(what) || mine.again.size || mine.up === undefined) return;
    toast.withdraw(mine.up);
  }, []);
  // Your rating, goals, limits and gear: one piece of the account, of which only what changed here is sent (`before`: those
  // parts as they were before each change the server has not answered yet). What the server has not taken yet is kept here,
  // so the next change, or Try again, carries it too, whatever a load has laid over it meanwhile.
  // `had`: what the server was last known to have of them, for putting them back.
  const profileUnsaved = useRef<{ me: ID; patch: Partial<PlayerProfile>; before: Partial<PlayerProfile>[]; had: Partial<PlayerProfile> } | null>(null);
  // These saves go one after another: each writes the whole profile back, so one that stalled and landed last took a later
  // change off the server again (sweep Dec 30).
  const profileTurn = useRef<Promise<unknown>>(Promise.resolve());
  // The last one saved: sent once more when one before it, which it no longer waited for, gets through after it all the same.
  const profileSaved = useRef<typeof profileUnsaved.current>(null);
  // Not saved and let go of: back on your page to what the server has, as your name and bio go back (putBack, below).
  const putProfileBack = useCallback(({ patch, had }: { patch: Partial<PlayerProfile>; had: Partial<PlayerProfile> }) => {
    // (Not setup's answers: this device keeps those and sends them again by itself, see setupUnsaved.)
    if (patch.onboardedAt) return;
    patchCurrentUser((u) => ({ ...u, profile: { ...u.profile, ...partsToPutBack(u.profile, patch, had) } }));
  }, [patchCurrentUser]);
  const savePlayerProfile = useCallback((patch: Partial<PlayerProfile>, before: Partial<PlayerProfile> = {}) => {
    const me = stateRef.current.currentUserId;
    if (!live(me)) return;
    const was = profileUnsaved.current?.me === me ? profileUnsaved.current : null;
    // (Changed twice before the server answered either: as it was before each of them, as it may have the first by now. Told
    // only what there was before both, an Undo of a removal looked like no change at all, and was not saved: sweep Dec 29.)
    const parts: Partial<PlayerProfile> = Object.fromEntries((Object.keys(patch) as (keyof PlayerProfile)[]).map((k) => [k, before[k]]));
    const unsaved = { me: me!, patch: { ...was?.patch, ...patch }, before: [...(was?.before ?? []), parts], had: serverHad(patch, before, was) };
    profileUnsaved.current = unsaved;
    // The save that sets the account up is also kept on this device until the server has it (setupUnsaved): put away
    // unsaved, it is not let go like any other change, or the next open would run setup again (sweep Dec 15).
    // (Never the rating link: it goes once, with this save, or it could start a turned-down check again later.)
    if (patch.onboardedAt) { const { ratingProofLink: _link, ...held } = patch; void keepSetupUnsaved(me!, held); }
    // A later change carries this one as well: then that one is the one to send, and to speak up.
    const mine = () => profileUnsaved.current === unsaved && stateRef.current.currentUserId === me;
    // Whether what went last said the account is set up (then, once it is in, the copy kept for setup can go).
    let sentSetUp = false;
    const send = async () => {
      const self = stateRef.current.users.find((u) => u.id === me);
      // (Its turn came once a later change had taken it along: that one goes.)
      if (!self || !mine()) return 'failed' as const;
      const profile = { ...self.profile, ...unsaved.patch };
      sentSetUp = !!profile.onboardedAt;
      return remote.saveTennisProfile(me!, profile, unsaved.patch, unsaved.before, mine).catch(() => 'failed' as const);
    };
    // After the one before it, but never held up for long by one that gets no answer (that one writes nothing any more).
    const sendInTurn = () => {
      const sent = profileTurn.current.then(send);
      profileTurn.current = Promise.race([sent, new Promise((go) => setTimeout(go, PROFILE_TURN_MS))]);
      return sent;
    };
    void (async () => {
      let r = await sendInTurn();
      if (r === 'failed' && mine()) { await new Promise((go) => setTimeout(go, PROFILE_AGAIN_MS)); if (mine()) r = await sendInTurn(); }
      if (r !== 'failed' && sentSetUp) void forgetSetupUnsaved(me!);
      if (!mine()) {
        // This one is in: should the later change that carries it not save, that one goes back to this, not to before both.
        const later = profileUnsaved.current;
        if (r === 'ok' && later?.me === me) later.had = { ...later.had, ...unsaved.patch };
        const saved = profileSaved.current;
        if (r === 'ok' && !later && saved?.me === me && saved.before.includes(parts)) savePlayerProfile(saved.patch, unsaved.patch);
        return;
      }
      // Refused for its words (their own note says so): not on the server either.
      if (r === 'blocked') putProfileBack(unsaved);
      if (r === 'ok') profileSaved.current = unsaved;
      if (r !== 'failed') { profileUnsaved.current = null; nowSaved('profile'); return; }
      sayUnsaved(me!, 'profile', {
        // What is waiting now, a later change with it: this one's own parts put an older goal back on the page (sweep Dec 30).
        send: () => {
          const now = profileUnsaved.current;
          if (now?.me !== me) return;
          const { ratingProofLink: _link, ...shown } = now.patch;
          patchCurrentUser((u) => ({ ...u, profile: { ...u.profile, ...shown } }));
          savePlayerProfile({});
        },
        drop: () => { if (mine()) { profileUnsaved.current = null; putProfileBack(unsaved); } },
      });
    })();
  }, [patchCurrentUser, putProfileBack, sayUnsaved, nowSaved]);

  const completeOnboarding = useCallback(
    (input: PlayerProfile, proofLink?: string) => {
      const was = stateRef.current.users.find((u) => u.id === stateRef.current.currentUserId)?.profile;
      // Stamped and saved with the account, so no device asks again.
      const { ratingProofLink: _sent, ...stamped }: PlayerProfile = { ...input, onboardedAt: input.onboardedAt ?? new Date().toISOString() };
      // A rating above the line (migration 241): shown here as the server files it, waiting for its check. Only where
      // the server keeps the rule (the demo plays it too); before it, the rating saves as it always did.
      const gate = !isSupabaseConfigured || ratingGateIsLive();
      const link = gate && proofLink && proofLinkOk(proofLink) ? proofLinkKept(proofLink) : undefined;
      const profile: PlayerProfile = gate ? withClaim(stamped, was, link) : stamped;
      patchCurrentUser((u) => ({ ...u, profile }));
      setState((prev) => ({ ...prev, onboardingComplete: true }));
      // Only what changed is kept for another try: the rest, should it fail, may be newer from another phone by then.
      const keys = [...new Set([...Object.keys(was ?? {}), ...Object.keys(profile)])] as (keyof PlayerProfile)[];
      const changed = Object.fromEntries(keys.filter((k) => JSON.stringify(was?.[k]) !== JSON.stringify(profile[k])).map((k) => [k, profile[k]]));
      // The link goes once, with this save, when the check took it.
      savePlayerProfile(link && profile.ratingClaim?.link === link ? { ...changed, ratingProofLink: link } : changed, was);
    },
    [patchCurrentUser, savePlayerProfile],
  );
  // Setup's answers this device still holds for the account (setupUnsaved, sweep Dec 15): sent again as the app opens
  // and each time it comes back to the front, quietly (no note: the account already works here), until the server has
  // them. A profile save still on its way carries them itself, and speaks up itself. What is on screen now is newer
  // than the held answers wherever the two differ (a later change), so it goes over them.
  const setupResending = useRef(false);
  useEffect(() => {
    if (!isSupabaseConfigured || !remoteLoaded || !currentUserForLive || !UUID.test(currentUserForLive) || setupResending.current) return;
    const me = currentUserForLive;
    setupResending.current = true;
    void (async () => {
      try {
        const held = await readSetupUnsaved(me);
        if (!held || profileUnsaved.current?.me === me || stateRef.current.currentUserId !== me) return;
        // (Only for an account this device shows as set up: one going through setup again saves as it finishes.)
        const self = stateRef.current.users.find((u) => u.id === me);
        if (!self?.profile.onboardedAt) return;
        const profile: PlayerProfile = { ...held, ...self.profile };
        const r = await remote.saveProfile(me, { profile }).catch(() => 'failed' as const);
        if (r !== 'failed') void forgetSetupUnsaved(me);
      } finally {
        setupResending.current = false;
      }
    })();
  }, [remoteLoaded, currentUserForLive, liveEpoch]);

  // Your name, bio and town on their way to the server: how many changes are, and what it was last known to have. An
  // older one that failed never goes out, or back, over a newer one.
  const wordsOut = useRef<{ me: ID; turn: number; left: number; has: Pick<User, 'name' | 'bio' | 'location' | 'cityAt'> } | null>(null);
  const updateIdentity = useCallback((patch: Partial<Pick<User, 'name' | 'bio' | 'location'>> & { avatarUrl?: string; cityAt?: { lat: number; lng: number } | null }) => {
    const self = stateRef.current.users.find((u) => u.id === stateRef.current.currentUserId);
    const before = self?.avatarUrl;
    // Not saved: your name, bio and town go back to what they were (the toast says why).
    const putBack = (had: Pick<User, 'name' | 'bio' | 'location' | 'cityAt'>) => {
      const spot = patch.cityAt ?? undefined;
      patchCurrentUser((u) => ({ ...u, name: patch.name !== undefined && u.name === patch.name ? had.name : u.name, bio: patch.bio !== undefined && u.bio === patch.bio ? had.bio : u.bio, location: patch.location !== undefined && u.location === patch.location ? had.location : u.location, cityAt: patch.cityAt !== undefined && u.cityAt?.lat === spot?.lat && u.cityAt?.lng === spot?.lng ? had.cityAt : u.cityAt }));
    };
    patchCurrentUser(u => ({ ...u, ...patch, cityAt: patch.cityAt === null ? undefined : patch.cityAt ?? u.cityAt }));
    const me = stateRef.current.currentUserId;
    if (!live(me)) return;
    const saveWords = async (words: typeof patch) => {
      if (!self) return;
      if (wordsOut.current?.me !== me) wordsOut.current = { me: me!, turn: 0, left: 0, has: self };
      const out = wordsOut.current!;
      const turn = ++out.turn;
      out.left += 1;
      const latest = () => out.turn === turn && stateRef.current.currentUserId === me;
      nowSaved('words');
      let r = await remote.saveProfile(me!, words).catch(() => 'failed' as const);
      if (r === 'failed' && latest()) { await new Promise((go) => setTimeout(go, PROFILE_AGAIN_MS)); if (latest()) r = await remote.saveProfile(me!, words).catch(() => 'failed' as const); }
      if (!(out.left -= 1) && wordsOut.current === out) wordsOut.current = null;
      // Not saved, they are kept for Edit profile to open with (unsavedWords); saved, there is nothing to keep.
      const typed = latest() && [words.name, words.bio, words.location].some((w) => w !== undefined);
      if (r === 'ok' && typed) clearUnsavedWords(me);
      if (r === 'ok') { out.has = { name: words.name ?? out.has.name, bio: words.bio ?? out.has.bio, location: words.location ?? out.has.location, cityAt: words.cityAt === undefined ? out.has.cityAt : words.cityAt ?? undefined }; return; }
      if (stateRef.current.currentUserId !== me || (r === 'failed' && !latest())) return;
      putBack(out.has);
      if (typed) keepUnsavedWords(me!, words);
      // Words refused (migration 117) have their own toast; no signal has this one, whose Try again writes the same words once more.
      if (r === 'failed') sayUnsaved(me!, 'words', { send: () => updateIdentity(words) });
    };
    (async () => {
      let avatarUrl = patch.avatarUrl;
      if (isLocalMedia(patch.avatarUrl)) {
        // Any words in the same change go now, and the photo on its own once it is up: a slow
        // upload never carries older words over newer ones saved meanwhile (Save changes).
        const { avatarUrl: _photo, ...rest } = patch;
        if (Object.values(rest).some((v) => v !== undefined)) void saveWords(rest);
        // A new photo is shown at once but only exists on this phone until it uploads. If the
        // upload fails, say so and put the old photo back: before, the failure was silent, the
        // owner kept seeing the new photo and everyone else saw their initials.
        // Counted as an upload, so an update never restarts the app halfway through it.
        const release = holdQuietUpload();
        try {
          avatarUrl = await uploadMedia(me!, patch.avatarUrl!, 'photo', undefined, { smallFace: true });
        } catch (err) {
          release();
          void reportError(err, { where: 'avatar upload' });
          // (Another account since: its own photo is left alone.)
          if (stateRef.current.currentUserId !== me) return;
          patchCurrentUser(u => ({ ...u, avatarUrl: before }));
          showToast({ title: 'Couldn’t save your photo', body: err instanceof Error && err.message === CHAT_PHOTO_UNREADABLE ? 'This photo couldn’t be prepared. Try another one.' : 'Check your connection and try again.', icon: 'cloud-offline-outline' });
          return;
        }
        release();
        if (avatarUrl && avatarUrl !== patch.avatarUrl && stateRef.current.currentUserId === me) patchCurrentUser(u => ({ ...u, avatarUrl }));
        // Up, but nobody sees it until your profile says so: only then is it said.
        let saved = await remote.updateProfile(me!, { avatarUrl }).catch(() => false);
        if (!saved && stateRef.current.currentUserId === me) { await new Promise((go) => setTimeout(go, PROFILE_AGAIN_MS)); saved = await remote.updateProfile(me!, { avatarUrl }).catch(() => false); }
        if (stateRef.current.currentUserId !== me) return;
        if (saved) { showToast({ title: 'Profile photo updated', icon: 'checkmark-circle-outline' }); return; }
        patchCurrentUser((u) => (u.avatarUrl === avatarUrl ? { ...u, avatarUrl: before } : u));
        showToast({ title: 'Couldn’t save your photo', body: 'Check your connection and try again.', icon: 'cloud-offline-outline' });
        return;
      }
      await saveWords(patch);
    })();
  }, [patchCurrentUser, sayUnsaved, nowSaved]);
  const checkHandle = useCallback(async (raw: string): Promise<HandleStatus | null> => {
    const wanted = raw.trim().toLowerCase();
    if (!/^[a-z0-9_]{3,24}$/.test(wanted)) return 'invalid';
    const me = stateRef.current.currentUserId;
    if (live(me)) return remote.handleStatus(wanted);
    // The demo: free unless someone in it already has it.
    const owner = stateRef.current.users.find((u) => u.handle.toLowerCase() === wanted);
    return !owner ? 'ok' : owner.id === me ? 'yours' : 'taken';
  }, []);
  const changeHandle = useCallback(async (raw: string) => {
    const me = requireUser();
    const wanted = raw.trim().toLowerCase();
    const self = stateRef.current.users.find((u) => u.id === me);
    if (!self || self.handle === wanted) return;
    if (!live(me)) {
      // The demo keeps the same rules the database does.
      if (!/^[a-z0-9_]{3,24}$/.test(wanted)) throw new Error('Use 3 to 24 letters, numbers or underscores.');
      const since = self.handleChangedAt ? Date.now() - Date.parse(self.handleChangedAt) : Infinity;
      if (since < 30 * 86400000) throw new Error('You can change your username once every 30 days.');
      if (stateRef.current.users.some((u) => u.id !== me && u.handle.toLowerCase() === wanted)) throw new Error(`@${wanted} is taken.`);
    }
    const saved = live(me) ? await remote.changeHandle(wanted) : wanted;
    haptics.commit();
    patchCurrentUser((u) => ({ ...u, handle: saved, handleChangedAt: new Date().toISOString() }));
    rememberAccount({ id: me, handle: saved }).then((savedAccounts) => setState((prev) => ({ ...prev, savedAccounts })));
  }, [requireUser, patchCurrentUser]);
  const setReadReceiptsEnabled = useCallback((enabled: boolean) => {
    const me = requireUser();
    const was = stateRef.current.users.find((u) => u.id === me)?.readReceiptsEnabled !== false;
    saveReceiptPreference(me, enabled);
    patchCurrentUser(user => ({...user, readReceiptsEnabled: enabled}));
    // Kept with the account, so the people you chat with see the change too.
    if (live(me)) saveSwitch(`receipts:${me}`, me, was, enabled, () => remote.updateProfile(me, { readReceipts: enabled }), (has) => {
      // Not saved: the people you chat with see no change.
      haptics.untap();
      saveReceiptPreference(me, has);
      patchCurrentUser((u) => ({ ...u, readReceiptsEnabled: has }));
      showToast({ title: enabled ? 'Couldn’t turn on read receipts' : 'Couldn’t turn off read receipts', body: 'Check your connection and try again.', icon: 'cloud-offline-outline' });
    });
  }, [requireUser, patchCurrentUser]); // eslint-disable-line react-hooks/exhaustive-deps

  const updateProfile = useCallback(
    (patch: Partial<PlayerProfile>) => {
      const was = stateRef.current.users.find((u) => u.id === stateRef.current.currentUserId)?.profile;
      patchCurrentUser((u) => ({ ...u, profile: { ...u.profile, ...patch } }));
      savePlayerProfile(patch, was);
    },
    [patchCurrentUser, savePlayerProfile],
  );

  const logSession = useCallback(async (input: { minutes: number; kind: PracticeSession['kind']; won?: boolean; sets?: MatchSet[]; opponent?: string; note?: string; day?: string; activityId?: ID; workout?: string; courtId?: string; lightsCourt?: boolean; kcal?: number; avgHr?: number }) => {
    const me = requireUser();
    // A score (migration 91), on any tennis session since Oct 6: on a match the result follows the sets when one side took more, as the server makes it.
    const sets = canScore(input.kind) && input.sets?.length ? input.sets.slice(0, 5) : undefined;
    const send = sendAs('ses', input);
    const session: PracticeSession = {
      id: send.id, userId: me, day: input.day ?? localDay(new Date()), minutes: input.minutes, kind: input.kind,
      won: input.kind === 'match' ? setsWinner(sets) ?? input.won : undefined, ...(sets ? { sets } : {}),
      // Within what the database keeps (60 characters, migration 39): a longer name never saved.
      opponent: cutWords(input.opponent?.trim() ?? '', OPPONENT_MAX).trim() || undefined, note: input.note?.trim() || undefined,
      ...(input.activityId ? { activityId: input.activityId } : {}),
      // What a fitness session logged from a workout was ('run', migration 107).
      ...(input.kind === 'fitness' && input.workout ? { workout: input.workout } : {}),
      // Where it was played (migration 130): the map's id for the court, private like the rest of your log.
      ...(isMapCourtId(input.courtId) ? { courtId: input.courtId } : {}),
      // Light it up (migration 260): its court glows gold for a few days, with no name on it.
      ...(isMapCourtId(input.courtId) && input.lightsCourt ? { lightsCourt: true } : {}),
      // Calories and average heart rate typed in (Oct 8, migration 154): only by hand (a tracker's own numbers win), only within the limits.
      ...(!input.activityId && keptKcal(input.kcal) ? { kcal: keptKcal(input.kcal) } : {}),
      ...(!input.activityId && keptAvgHr(input.avgHr) ? { avgHr: keptAvgHr(input.avgHr) } : {}),
      createdAt: new Date().toISOString(),
    };
    // A tracker session logged here counts as logged straight away (the database marks it too, migration 58).
    const had = input.activityId ? stateRef.current.detectedActivities.find((a) => a.id === input.activityId) : undefined;
    const markActivity = (prev: AppState, patch: Pick<DetectedActivity, 'status' | 'sessionId'>) =>
      (had ? prev.detectedActivities.map((a) => (a.id === had.id ? { ...a, ...patch } : a)) : prev.detectedActivities);
    haptics.commit();
    // A tracker's session already on a post of yours: the post now says what the log says
    // (the server does the same, migration 65; this is the copy on this phone meanwhile).
    const before = stateRef.current.posts;
    setState((prev) => ({ ...prev, sessions: [session, ...prev.sessions.filter((x) => x.id !== session.id)], detectedActivities: markActivity(prev, { status: 'logged', sessionId: session.id }), posts: input.activityId ? postsFollowLog(prev.posts, me, input.activityId, session) : prev.posts }));
    if (!live(me)) return session.id;
    let saved: { scoreDropped: boolean };
    try { saved = await doing.current.follow(`add:${session.id}`, remote.insertSession(session)); } catch (e) {
      send.unsure();
      setState((prev) => ({ ...prev, sessions: prev.sessions.filter((x) => x.id !== session.id), detectedActivities: markActivity(prev, { status: had?.status ?? 'new', sessionId: had?.sessionId }), posts: prev.posts.map((p) => (input.activityId && p.authorId === me && p.session?.activityId === input.activityId ? before.find((b) => b.id === p.id) ?? p : p)) }));
      throw e;
    }
    groupWeekRef.current();
    if (saved.scoreDropped) {
      // Saved, but the server didn't keep the score (a practice's, before migration 136): it comes off
      // here too, so it never shows as saved, and the "Logged" note says so once (showLogged).
      const { sets: _dropped, ...plain } = session;
      setState((prev) => ({ ...prev, sessions: prev.sessions.map((x) => (x.id === session.id ? plain : x)), posts: input.activityId ? postsFollowLog(prev.posts, me, input.activityId, plain) : prev.posts }));
      scoreNotKept(session.id);
    }
    return session.id;
  }, [requireUser]);

  const deleteSession = useCallback((id: ID) => {
    const before = stateRef.current;
    const me = before.currentUserId;
    const gone = before.sessions.find((x) => x.id === id);
    const autoLogged = gone?.autoLogged && gone.activityId ? gone.activityId : null;
    setState((prev) => ({
      ...prev,
      sessions: prev.sessions.filter((x) => x.id !== id),
      // A tracker's post goes back to "Tennis"; one logged by hand keeps what it said (migration 65).
      // The server's post of one that logged itself goes with it (migration 193).
      posts: me ? postsFollowLog(gone?.autoLogged ? prev.posts.filter((p) => !isOwnAutoPostOf(p, me, gone.activityId, gone.id)) : prev.posts, me, null, null, id) : prev.posts,
      // A tracker session it was logged from is waiting to be logged again, as the database puts it back (migration 58).
      // One the server logged for you is hidden for good instead: taking it away means "not tennis" (migration 185).
      detectedActivities: prev.detectedActivities.map((a) => (a.sessionId === id && a.status === 'logged'
        ? { ...a, status: autoLogged ? 'dismissed' : 'new', sessionId: undefined } : a)),
      notifications: autoLogged ? prev.notifications.filter((n) => !(n.kind === 'activity' && n.targetId === autoLogged)) : prev.notifications,
      // Its tags go with it (the database deletes them too, migration 62); a copy of someone else's session only loses its link.
      sessionTags: prev.sessionTags
        .filter((t) => !(t.sessionId === id && t.taggerId === me))
        .map((t) => (t.mirroredSessionId === id ? { ...t, mirroredSessionId: undefined } : t)),
    }));
    if (live(me)) {
      const deleted = doing.current.follow(`gone:${id}`, remote.deleteSession(id).catch(() => false));
      // Its own post goes by the workout it came from (store/sinceLoad).
      if (autoLogged) void doing.current.follow(`gone:${autoLogged}`, deleted);
      void deleted.then((ok) => {
        if (ok) groupWeekRef.current();
        if (ok || !gone || stateRef.current.currentUserId !== me) return;
        // Still in your log on the server: back here too, piece by piece, only what this took off and nothing has changed since.
        const had = before.detectedActivities.find((a) => a.sessionId === id && a.status === 'logged');
        const tags = before.sessionTags.filter((t) => t.sessionId === id && t.taggerId === me);
        const copied = new Set(before.sessionTags.filter((t) => t.mirroredSessionId === id).map((t) => t.id));
        const off = gone.autoLogged ? before.posts.filter((p) => isOwnAutoPostOf(p, me!, gone.activityId, gone.id)) : [];
        const told = new Map(before.posts.flatMap((p) => (p.authorId === me && p.session?.sessionId === id ? [[p.id, p.session] as const] : [])));
        setState((prev) => ({
          ...prev,
          sessions: putBackPosts(prev.sessions, before.sessions, [gone]),
          posts: putBackPosts(prev.posts.map((p) => (told.has(p.id) && p.session && !p.session.sessionId ? { ...p, session: told.get(p.id) } : p)), before.posts, off),
          detectedActivities: !had ? prev.detectedActivities : prev.detectedActivities.map((a) => (a.id === had.id && !a.sessionId ? { ...a, status: had.status, sessionId: id } : a)),
          notifications: autoLogged ? putBackPosts(prev.notifications, before.notifications, before.notifications.filter((n) => n.kind === 'activity' && n.targetId === autoLogged)) : prev.notifications,
          sessionTags: [...prev.sessionTags.map((t) => (copied.has(t.id) && !t.mirroredSessionId ? { ...t, mirroredSessionId: id } : t)), ...tags.filter((t) => !prev.sessionTags.some((x) => x.id === t.id))],
        }));
        showToast(NOT_REMOVED);
      });
    }
  }, []);

  const removeAutoLog = useCallback(async (activityId: ID) => {
    const me = stateRef.current.currentUserId;
    const before = stateRef.current;
    const gone = before.sessions.find((x) => x.activityId === activityId && x.autoLogged);
    haptics.commit();
    setState((prev) => ({
      ...prev,
      sessions: gone ? prev.sessions.filter((x) => x.id !== gone.id) : prev.sessions,
      // The server's post of it goes too (migration 193).
      posts: prev.posts.some((p) => isOwnAutoPostOf(p, me, activityId, gone?.id)) ? prev.posts.filter((p) => !isOwnAutoPostOf(p, me, activityId, gone?.id)) : prev.posts,
      detectedActivities: prev.detectedActivities.map((a) => (a.id === activityId && a.status !== 'withdrawn' ? { ...a, status: 'dismissed', sessionId: undefined } : a)),
      notifications: prev.notifications.filter((n) => !(n.kind === 'activity' && n.targetId === activityId)),
    }));
    if (!live(me, activityId)) return;
    try { await doing.current.follow(`gone:${activityId}`, doing.current.follow(`gone:${gone?.id ?? activityId}`, remote.removeAutoLog(activityId))); } catch (e) {
      // (Another account on this phone by now: the session is not theirs to get back.)
      setState((prev) => (prev.currentUserId !== me ? prev : {
        ...prev,
        sessions: gone && !prev.sessions.some((x) => x.id === gone.id) ? [gone, ...prev.sessions] : prev.sessions,
        // Its card with it: the server still has that too.
        posts: putBackPosts(prev.posts, before.posts, before.posts.filter((p) => isOwnAutoPostOf(p, me, activityId, gone?.id))),
        detectedActivities: prev.detectedActivities.map((a) => (a.id === activityId ? before.detectedActivities.find((b) => b.id === a.id) ?? a : a)),
        notifications: [...before.notifications.filter((n) => n.kind === 'activity' && n.targetId === activityId && !prev.notifications.some((x) => x.id === n.id)), ...prev.notifications],
      }));
      throw e;
    }
  }, []);

  const setSessionKind = useCallback(async (sessionId: ID, kind: PracticeSession['kind'], won?: boolean) => {
    const me = requireUser();
    const had = stateRef.current.sessions.find((x) => x.id === sessionId && x.userId === me);
    if (!had) throw new Error('That session is no longer here.');
    const result = kind === 'match' ? won : undefined;
    if (had.kind === kind && had.won === result) return;
    // A score stays on any tennis kind (migration 136); a match's result follows it when one side took more sets.
    const next: PracticeSession = { ...had, kind, won: kind === 'match' ? setsWinner(had.sets) ?? result : undefined };
    setState((prev) => ({ ...prev, sessions: prev.sessions.map((x) => (x.id === sessionId ? next : x)) }));
    if (!live(me, sessionId)) return;
    try { await remote.updateSessionKind(sessionId, kind, next.won ?? null); } catch (e) {
      setState((prev) => ({ ...prev, sessions: prev.sessions.map((x) => (x.id === sessionId ? had : x)) }));
      throw e;
    }
    groupWeekRef.current();
  }, [requireUser]);

  // Sessions the server logged for you (migration 185) since your log was
  // read: a tracker session shows as logged, with a session this phone does
  // not hold yet. Read by id and added, so the streak, the hours and the
  // composer see them at once (never logged a second time). Each asked once
  // while it is there; a read that failed (a network blip) is asked again the
  // next time your activities are read.
  const askedLogs = useRef(new Set<ID>());
  /** loadMySessionPosts (further down), for what is above it and for effects. */
  const mySessionPosts = useRef<(() => Promise<boolean>) | null>(null);
  const logsFailed = useRef(false);
  const [logsRetry, setLogsRetry] = useState(0);
  useEffect(() => {
    const me = state.currentUserId;
    if (!live(me) || !state.remoteLoaded) return;
    const held = new Set(state.sessions.map((x) => x.id));
    const missing = [...new Set(state.detectedActivities
      .filter((a) => a.userId === me && a.status === 'logged' && !!a.sessionId && !held.has(a.sessionId) && !askedLogs.current.has(a.sessionId))
      .map((a) => a.sessionId!))];
    if (!missing.length) return;
    for (const id of missing) askedLogs.current.add(id);
    const askAgain = () => { for (const id of missing) askedLogs.current.delete(id); logsFailed.current = true; };
    void remote.fetchSessionsByIds(missing).then((got) => {
      if (got === null) { askAgain(); return; }
      if (!got.length || stateRef.current.currentUserId !== me) return;
      setState((prev) => {
        const have = new Set(prev.sessions.map((x) => x.id));
        const add = got.filter((x) => x.userId === me && !have.has(x.id));
        return add.length ? { ...prev, sessions: [...add, ...prev.sessions] } : prev;
      });
      // One the server logged for you has its own card there too (migration 193): read once, with it, so "Tennis logged" and
      // the session on your profile and in Activities come together. Not when a post of it is here already.
      const mine = stateRef.current.posts.filter((p) => p.authorId === me && p.session);
      if (got.some((x) => x.userId === me && x.autoLogged && !mine.some((p) => p.session!.sessionId === x.id || (!!x.activityId && p.session!.activityId === x.activityId)))) void mySessionPosts.current?.();
    }).catch(askAgain);
  }, [state.currentUserId, state.remoteLoaded, state.detectedActivities, state.sessions, logsRetry]);

  // What the map's last load brought. Each answer is the whole list, whichever
  // part of the map was asked for: you and the friends who follow each other
  // with you, while they are up (migration 189). So it replaces what was held.
  const seenAround = useRef<Record<ID, LastSeen>>({});
  const seenFor = useRef<ID | null>(null);
  // Goes up once the server has forgotten your spot (Location off): a load
  // asked for before then may still carry strangers near it, and is dropped.
  const spotGen = useRef(0);
  // Each load gets the next number: once a newer one has answered, an older answer still on its way is dropped.
  const seenSeq = useRef(0);
  const seenHeard = useRef(0);
  /**
   * The distances for the rings just loaded (migration 120), laid on in the
   * background so the pins never wait for them. Each lands only on a ring
   * still open until the same time it was asked about; a failed ask keeps
   * what was known.
   */
  const addOpenMiles = useCallback(async (loaded: Record<ID, LastSeen>, me: ID) => {
    const now = Date.now();
    const asked = new Map(Object.values(loaded).filter((r) => r.userId !== me && !!r.openUntil && Date.parse(r.openUntil) > now).map((r) => [r.userId, r.openUntil]));
    if (!asked.size) return;
    const miles = await remote.fetchOpenToHitMiles([...asked.keys()]);
    if (!miles || stateRef.current.currentUserId !== me) return;
    const withMiles = (rec: Record<ID, LastSeen>) => {
      let changed = false;
      const out = { ...rec };
      for (const [id, until] of asked) {
        const r = out[id];
        if (!r || r.openUntil !== until || r.openMiles === miles[id]) continue;
        const { openMiles: _was, ...rest } = r;
        out[id] = miles[id] ? { ...rest, openMiles: miles[id] } : rest;
        changed = true;
      }
      return changed ? out : rec;
    };
    const merged = withMiles(seenAround.current);
    if (merged === seenAround.current) return;
    seenAround.current = merged;
    const fresh = Object.fromEntries([...asked.keys()].filter((id) => merged[id]).map((id) => [id, merged[id]]));
    setState((prev) => ({ ...prev, lastSeen: merged, users: withMapRings(prev.users, merged, me, fresh) }));
  }, []);
  const loadLastSeen = useCallback(async (view?: { minLat: number; minLng: number; maxLat: number; maxLng: number } | null): Promise<boolean> => {
    const me = stateRef.current.currentUserId;
    if (!live(me)) return true;
    if (seenFor.current !== me) { seenFor.current = me; seenAround.current = {}; }
    // Location off that never reached the server: try the forget again first. Until it
    // goes through, your own row stays off your map, as the switch says.
    let stillShown = false;
    if (!stateRef.current.locationEnabled && (await readForgetPending()) === me) {
      if (await forgetWhereYouAre()) {
        writeForgetPending(null);
        spotGen.current += 1;
      } else stillShown = true;
      if (stateRef.current.currentUserId !== me) return false;
    }
    const gen = spotGen.current;
    const seq = ++seenSeq.current;
    // The map's own function first (migration 63): each pin where you may see
    // it. A database without it yet answers 'missing', and the map reads the
    // old table (everyone about a kilometre out) the way it always has.
    let rows: LastSeen[] | null = null;
    let mapLive = stateRef.current.mapLive;
    let here: { lat: number; lng: number } | null = null;
    if (mapLive !== false) {
      // Round you: about 80 km each way (the tray lists people up to 50
      // miles out), from the phone's fix or else your own last spot, or else
      // (Oct 5) the city on your profile: a new player with Location off had
      // no spot at all, so the server answered only for them and their
      // friends, and a town with a dozen players on the map read "You're
      // early here". The server's own rules decide who comes back (since
      // migration 105 any part of the map shows its adults to an adult, the
      // way panning the full map there does; a teen only ever sees friends
      // who follow each other with them). Without any of the three, it
      // answers only for you and your friends, which still says whether it is there.
      const s = stateRef.current;
      const self = s.users.find((u) => u.id === me);
      const town = self?.cityAt ?? (self?.location ? placeFor(self.location) : undefined);
      const from = s.detectedCoords ?? (s.lastSeen[me!] ? { lat: s.lastSeen[me!].lat, lng: s.lastSeen[me!].lng } : null) ?? (town ? { lat: town.lat, lng: town.lng } : null);
      here = from;
      const around = from ? { minLat: from.lat - 0.75, maxLat: from.lat + 0.75, minLng: from.lng - Math.min(1, 0.75 / Math.max(0.2, Math.cos((from.lat * Math.PI) / 180))), maxLng: from.lng + Math.min(1, 0.75 / Math.max(0.2, Math.cos((from.lat * Math.PI) / 180))) } : null;
      const got = await remote.fetchMapPlayers(view ?? around);
      if (got === 'missing') mapLive = false;
      else { if (got) mapLive = true; rows = got; }
    }
    if (mapLive === false) rows = await remote.fetchLastSeen();
    if (stateRef.current.currentUserId !== me || spotGen.current !== gen || seq < seenHeard.current) return false;
    // Live, and the settings row said nothing (an account with no settings saved yet): never chosen.
    if (mapLive !== stateRef.current.mapLive || (mapLive && stateRef.current.mapVisibility === undefined && stateRef.current.remoteLoaded)) {
      setState((prev) => ({ ...prev, mapLive, mapVisibility: mapLive && prev.mapVisibility === undefined && prev.remoteLoaded ? null : prev.mapVisibility }));
    }
    // A failed load keeps what was there and is not "loaded": an error must
    // never read as nobody near you (the "You're early" card waits on this).
    if (!rows) { if (me) { mapCopyFailed.current = me; dropMapCopy(me, false); } return false; }
    // How far each ring would like to go for a hit (migration 120) is asked after
    // the pins are up, never before; until it answers, a ring that has not
    // changed keeps the distance it had, so a card never blinks its line.
    const known = stateRef.current.lastSeen;
    seenHeard.current = seq;
    const loaded = Object.fromEntries(rows.filter((r) => !(stillShown && r.userId === me)).map((row) => {
      const r = withFriendEnd(row, here);
      const was = known[r.userId];
      return [r.userId, r.openUntil && was?.openMiles && was.openUntil === r.openUntil ? { ...r, openMiles: was.openMiles } : r];
    }));
    seenAround.current = { ...loaded };
    setState((prev) => ({ ...prev, lastSeen: loaded, lastSeenLoaded: true, users: withMapRings(prev.users, loaded, me, mapLive === true ? loaded : null) }));
    if (me) { mapCopyFailed.current = null; dropMapCopy(me, true); }
    if (mapLive === true && me) void addOpenMiles(loaded, me);
    return true;
  }, [addOpenMiles, dropMapCopy]);

  const setMapVisibility = useCallback(async (v: MapVisibility): Promise<boolean> => {
    // Who sees you changes: kept pictures of the map card with people on them go (cardShot);
    // on Only me, where your card was and every picture of it go from this device too.
    dropPeopleShots();
    const me = stateRef.current.currentUserId;
    if (v === 'none' && me) forgetPlaces(me);
    const was = stateRef.current.mapVisibility;
    haptics.tap();
    setState((prev) => ({ ...prev, mapVisibility: v }));
    // Only me checks you out of any court too (the server drops the check-in): your pin, the
    // court's card and a live session stop saying friends see you playing, as Location off does.
    const leaveCourts = () => {
      if (v !== 'none') return;
      if (me) delete seenAround.current[me];
      setState((prev) => (prev.currentUserId !== me ? prev : {
        ...prev,
        // Not now: your check-in goes too (the server drops it, migration 189).
        lastSeen: me && prev.lastSeen[me] ? Object.fromEntries(Object.entries(prev.lastSeen).filter(([id]) => id !== me)) : prev.lastSeen,
        ...outOfCourts(prev),
      }));
    };
    if (!live(me)) {
      // The demo keeps it in the browser, the way the server keeps it with the account.
      try { if (Platform.OS === 'web') localStorage.setItem(DEMO_VISIBILITY_KEY, v); } catch {}
      leaveCourts();
      return true;
    }
    const ok = await remote.setMapVisibility(v);
    if (!ok && stateRef.current.currentUserId === me) setState((prev) => ({ ...prev, mapVisibility: was }));
    if (ok) {
      leaveCourts();
      // Nothing is sent from here (migration 189): a spot goes up only with Check in.
      // 'none' took any check-in away on the server; your own row's look is fetched again.
      void loadLastSeen();
    }
    return ok;
  }, [loadLastSeen]);

  /**
   * Who sees your sessions that log themselves (migration 193). The server's
   * read rule follows it at once, for the ones already logged too. Your own
   * stay with you whatever you choose (Oct 28: a player always sees their own
   * sessions in Activities and on their profile; Only me means nobody else).
   */
  const setAutoLogSharing = useCallback(async (v: AutoLogAudience): Promise<boolean> => {
    const me = stateRef.current.currentUserId;
    const was = stateRef.current.autoLogSharing;
    haptics.tap();
    setState((prev) => ({ ...prev, autoLogSharing: v }));
    if (!live(me)) {
      // The demo keeps it in the browser, the way the server keeps it with the account.
      try { if (Platform.OS === 'web') localStorage.setItem(DEMO_AUTO_LOG_SHARING_KEY, v); } catch {}
      return true;
    }
    const kept = await remote.setAutoLogSharing(v);
    if (stateRef.current.currentUserId !== me) return kept !== null;
    if (kept === null) { setState((prev) => ({ ...prev, autoLogSharing: was })); return false; }
    // 'public' is kept as 'mutuals' for anyone not known to be an adult.
    setState((prev) => ({ ...prev, autoLogSharing: kept }));
    return true;
  }, []);

  /** "Friends who follow you back can see it": the line under "Tennis logged" for a session from `a`, by your setting. */
  const seenNow = useCallback((a: DetectedActivity) => {
    const s = stateRef.current;
    const held = s.posts.some((p) => !!p.autoHeld && isOwnAutoPostOf(p, s.currentUserId, a.id, a.sessionId));
    return seenByLine(shownTo(s.autoLogSharing, a.source, s.users.find((u) => u.id === s.currentUserId), held));
  }, []);

  /**
   * Counts every turn of the Location switch (on, off, or on with a check-in), so a sign-in's
   * look at whose the switch is (see "Location belongs to") never undoes a turn made meanwhile.
   */
  const locationTurn = useRef(0);

  /* Check in / Check out (migration 189): the only way your spot ever reaches the server. */
  // Notes while up to hit (migration 270). A turn for each change to yours, so a slow load never puts back an older one;
  // and the ones reported, which stay off this phone.
  const hitNoteTurn = useRef(0);
  const reportedHitNotes = useRef<Record<ID, string>>({});
  /** You are no longer up: your note goes with it, so it is never there the next time you are up. */
  const endHitNote = useCallback((me: ID) => {
    if (!stateRef.current.hitNotes[me]) return;
    hitNoteTurn.current += 1;
    setState((prev) => ({ ...prev, hitNotes: withHitNote(prev.hitNotes, me, null) }));
    if (live(me)) void remote.setHitNote(null).catch(() => 'failed');
  }, []);
  /** Up for longer than before: the server keeps your note until then too (migration 271), and says whether there still is one. */
  const keepHitNote = useCallback((me: ID) => {
    if (!live(me) || !stateRef.current.hitNotesReady) return;
    const turn = hitNoteTurn.current;
    void remote.keepHitNote().catch(() => 'failed' as const).then((kept) => {
      if (kept === 'failed' || turn !== hitNoteTurn.current || stateRef.current.currentUserId !== me) return;
      if ((stateRef.current.hitNotes[me] ?? null) !== kept.note) setState((prev) => ({ ...prev, hitNotes: withHitNote(prev.hitNotes, me, kept.note) }));
    });
  }, []);

  const checkInOnMap = useCallback(async (onFix?: (at: { lat: number; lng: number; accuracy?: number; area?: boolean }) => void, onAllowed?: () => void, instant = false, seen?: { early?: (at: { lat: number; lng: number }) => void; read?: (at: { lat: number; lng: number }) => void }): Promise<string | null> => {
    const me = stateRef.current.currentUserId;
    if (!me) return 'Log in first.';
    const ends = checkInEnds().toISOString();
    const placeMine = (at: { lat: number; lng: number }, until: string, place: 'exact' | 'approx' = 'exact') => setState((prev) => (prev.currentUserId !== me ? prev : {
      ...prev,
      lastSeen: { ...prev.lastSeen, [me]: { userId: me, lat: at.lat, lng: at.lng, place, city: townWithSpot(at, prev.users.find((u) => u.id === me))?.split(',')[0], seenAt: new Date().toISOString(), until } },
    }));
    // Instant: your pin at once where the phone last was, if that is fresh (under 2 minutes), until the new reading
    // lands; what was there before comes back if it does not go through. Not with the check-in zoom (`seen`): no map on
    // show draws your pin while it flies (it lands at its end), and each placing redraws the app mid-move.
    const before = stateRef.current.lastSeen[me];
    const pinEarly = instant && !seen;
    let read = false;
    let early = false;
    if (pinEarly || seen?.early) {
      void recentPosition(EARLY_PIN_MS).then((at) => {
        // (A rough one waits: your pin goes where friends see it, once the server has said which area.)
        if (!at || isRoughFix(at) || read || stateRef.current.currentUserId !== me) return;
        try { seen?.early?.(at); } catch { /* only a head start */ }
        if (!pinEarly) return;
        early = true;
        placeMine(at, ends);
      });
    }
    const undoEarly = () => {
      if (!early) return;
      setState((prev) => {
        if (prev.currentUserId !== me) return prev;
        const rest = Object.fromEntries(Object.entries(prev.lastSeen).filter(([id]) => id !== me));
        return { ...prev, lastSeen: before ? { ...rest, [me]: before } : rest };
      });
    };
    // onAllowed: the phone said yes to its location question (or had before), and is finding you now (the check-in zoom's pictures).
    let fix = await getPosition({ onAllowed });
    // The simulator's proof only (simDriver: demo builds with EXPO_PUBLIC_SIM_DRIVER): a reading as slow as a phone's, and
    // somewhere a little off the last one, so the zoom's own handling of both can be seen.
    if (simCheckIn.on) fix = await simCheckIn.reading(fix);
    read = true;
    // Miles out (a phone with its exact location off, a computer's guess): as when it couldn't find you, never saved as
    // where you are, and the words say how to share the exact spot (sweep Dec 29).
    if (fix.ok && isVeryRoughFix(fix)) {
      undoEarly();
      return preciseHow();
    }
    // Only about where you are (between 1 and 5 km off): an area, at no court, as its middle can be a court you are nowhere
    // near (sweep Dec 30). The zoom waits for where your pin will stand.
    const rough = fix.ok && isRoughFix(fix);
    if (fix.ok && !rough) { try { seen?.read?.({ lat: fix.lat, lng: fix.lng }); } catch { /* only a head start */ } }
    if (!fix.ok) {
      undoEarly();
      return fix.reason === 'denied' ? (Platform.OS === 'web' ? 'Location is blocked by your browser.' : 'Location is blocked in your phone’s Settings.')
        : fix.reason === 'unavailable' ? 'Location isn’t available on this device.' : 'Couldn’t find you. Try again.';
    }
    if (stateRef.current.currentUserId !== me) return null;
    // The phone may use where it is for courts near you from now on, as Location on does (never sent on its own).
    // Yours on this device, as Location on is (rememberLocation).
    locationTurn.current += 1;
    setState((prev) => ({ ...prev, locationEnabled: true, locationAsked: true, detectedLocation: cityHere(fix), detectedCoords: heldSpot(fix) }));
    rememberLocation(true, me);
    // Where your own pin stands from a rough spot, as friends' maps place it (positionFor).
    const area = { lat: Math.round(fix.lat * 100) / 100, lng: Math.round(fix.lng * 100) / 100 };
    const pinOf = (row: LastSeen) => { const self = stateRef.current.users.find((u) => u.id === me); return (self && positionFor(self, row)) ?? { lat: row.lat, lng: row.lng }; };
    if (!live(me)) {
      // The simulator's proof only: the server's answer as slow as a phone's, or a no.
      if (simCheckIn.on && !(await simCheckIn.server())) {
        undoEarly();
        return 'That didn’t go through. Try again.';
      }
      if (!instant) haptics.commit();
      if (rough) {
        placeMine(area, ends, 'approx');
        onFix?.({ ...pinOf({ userId: me, ...area, place: 'approx' }), accuracy: fix.accuracy, area: true });
        return null;
      }
      placeMine(fix, ends);
      onFix?.({ lat: fix.lat, lng: fix.lng, accuracy: fix.accuracy });
      return null;
    }
    // Instant: the pin moves to the new reading now, while the server is told.
    if (pinEarly && !rough) placeMine(fix, ends);
    const got = await remote.checkInOnMap(fix.lat, fix.lng, townWithSpot(fix, stateRef.current.users.find((u) => u.id === me)), ends, rough);
    if ('error' in got) {
      if (pinEarly) { early = true; undoEarly(); }
      return got.error === 'ask_first' ? seenWords('Say yes to friends seeing you on the map first.', 'Say yes to friends seeing where you play first.')
        : got.error === 'missing' ? 'Up to hit isn’t available yet. Update the app and try again.'
          : 'That didn’t go through. Try again.';
    }
    if (!instant) haptics.commit();
    if (got.area) {
      // The area the server chose is where friends see you, so it is asked first (3 s at most) and your pin goes straight there.
      await Promise.race([loadLastSeen().catch(() => false), new Promise((done) => { setTimeout(done, 3000); })]);
      if (stateRef.current.currentUserId !== me) return null;
      // (seenAround: what that answer said, there at once; the state itself only from the next drawing.)
      const said = seenAround.current[me];
      const mine: LastSeen = said && Math.abs(Date.parse(said.until ?? '') - Date.parse(got.until)) < 1000 ? said : { userId: me, ...area, place: 'approx' };
      if (mine !== said) placeMine(area, got.until, 'approx');
      keepHitNote(me);
      onFix?.({ ...pinOf(mine), accuracy: fix.accuracy, area: true });
      return null;
    }
    placeMine(fix, got.until);
    keepHitNote(me);
    void loadLastSeen();
    onFix?.({ lat: fix.lat, lng: fix.lng, accuracy: fix.accuracy });
    return null;
  }, [loadLastSeen]);

  const checkOutOfMap = useCallback(async () => {
    const me = stateRef.current.currentUserId;
    if (!me) return;
    haptics.tap();
    dropPeopleShots();
    forgetPlaces(me);
    delete seenAround.current[me];
    // Gone from this phone's map at once, and an "I'm playing here" with it (owner, Dec 25: Turn off ends everything
    // friends can see, for Apple's review; from Oct 30 it had run on till its own time, migration 209).
    const wasAt = Object.keys(stateRef.current.courtNow).filter((id) => stateRef.current.courtNow[id]?.youHere);
    setState((prev) => ({
      ...prev,
      ...outOfCourts(prev),
      lastSeen: prev.lastSeen[me] ? Object.fromEntries(Object.entries(prev.lastSeen).filter(([id]) => id !== me)) : prev.lastSeen,
    }));
    if (!isOpenToHit(stateRef.current.users.find((u) => u.id === me))) endHitNote(me);
    if (!live(me)) return;
    spotGen.current += 1;
    // Two calls: the server's own check_out_of_map leaves a court's check-in alone (migration 209).
    const [offMap, offCourt] = await Promise.all([
      remote.checkOutOfMap().catch(() => false),
      remote.checkOutOfCourt().catch(() => false),
    ]);
    if (stateRef.current.currentUserId !== me) return;
    // Still at the court on the server: the court says so again, so "I'm done" is there to try.
    if (!offCourt && wasAt.length && !Object.values(stateRef.current.courtNow).some((r) => r.youHere)) {
      setState((prev) => ({
        ...prev,
        courtNow: Object.fromEntries(Object.entries(prev.courtNow).map(([id, row]) => [id, wasAt.includes(id) ? { ...row, youHere: true } : row])),
        followedCourts: prev.followedCourts?.map((c) => (wasAt.includes(c.courtId) ? { ...c, youHere: true } : c)) ?? null,
      }));
    }
    if (!offMap || !offCourt) {
      showToast({ title: 'Couldn’t turn it off yet', body: seenWords('Friends may still see your pin. Try again.', 'Friends may still see you’re up to hit. Try again.'), icon: 'cloud-offline-outline' });
      return;
    }
    void loadLastSeen();
  }, [loadLastSeen]);

  // "I'm playing here" ends by itself at the time you chose: every "You're here" on this phone goes then, as it does on the server.
  const hereTill = Object.values(state.courtNow).find((r) => r.youHere)?.youUntil;
  useEffect(() => {
    const ends = hereTill ? Date.parse(hereTill) : NaN;
    if (!Number.isFinite(ends)) return undefined;
    const timer = setTimeout(() => setState((prev) => ({ ...prev, ...outOfCourts(prev) })), Math.max(0, ends - Date.now()));
    return () => clearTimeout(timer);
  }, [hereTill]);

  const loadTournamentPlans = useCallback(async () => {
    const me = stateRef.current.currentUserId;
    if (!live(me)) return;
    const plans = await remote.fetchTournamentPlans().catch(() => undefined);
    if (!plans || stateRef.current.currentUserId !== me) return;
    // Your own come with your settings and your own edits: left as they are.
    const same = (a: TournamentEntry[], b: TournamentEntry[]) => JSON.stringify(a) === JSON.stringify(b);
    setState((prev) => {
      let changed = false;
      const users = prev.users.map((u) => {
        if (u.id === me) return u;
        const next = plans.get(u.id) ?? [];
        if (same(u.profile.tournaments, next)) return u;
        changed = true;
        return { ...u, profile: { ...u.profile, tournaments: next } };
      });
      // Asked again on every player's page as it opens: with nothing new, the app is left as it is, so
      // the page sliding in (and every tab under it) is not drawn again for nothing (Oct 25).
      return changed ? { ...prev, users } : prev;
    });
  }, []);

  // Asked at most once a minute while you follow the same number of people: its own first answer (`mapLive`) used to set it asking again.
  const newAsked = useRef<{ key: string; at: number } | null>(null);
  const loadNewOnCourtside = useCallback(async () => {
    const s = stateRef.current;
    const me = s.currentUserId;
    if (!me) return;
    if (!live(me)) {
      setState((prev) => ({ ...prev, newOnCourtside: demoApi.newOnCourtside({ me, users: prev.users, followingIds: prev.followingIds, blockedIds: prev.blockedIds }) }));
      return;
    }
    if (s.mapLive === false) return;
    const key = `${me}|${s.followingIds.length}`;
    if (newAsked.current?.key === key && Date.now() - newAsked.current.at < 60_000) return;
    const asked = { key, at: Date.now() };
    newAsked.current = asked;
    const rows = await remote.fetchNewOnCourtside(14);
    // (Not answered: the next ask tries again.)
    if (!rows && newAsked.current === asked) newAsked.current = null;
    if (!rows || stateRef.current.currentUserId !== me) return;
    // (Every profile comes down with the app's first load, so each one listed is already on the phone.)
    setState((prev) => ({ ...prev, newOnCourtside: rows, mapLive: true }));
  }, []);

  // Near me's town list (migration 190): asked when Find Players or the map wants it, at most once a minute for the same town.
  const townAsked = useRef<{ key: string; at: number } | null>(null);
  const loadTownPlayers = useCallback(async () => {
    const s = stateRef.current;
    const me = s.currentUserId;
    if (!me) return;
    const self = s.users.find((u) => u.id === me);
    const key = `${me}|${(self?.location ?? '').trim().toLowerCase()}|${self?.cityAt ? `${self.cityAt.lat},${self.cityAt.lng}` : ''}`;
    const last = townAsked.current;
    if (last && last.key === key && Date.now() - last.at < 60_000) return;
    townAsked.current = { key, at: Date.now() };
    if (!live(me)) {
      setState((prev) => ({ ...prev, townPlayers: demoApi.playersInTown({ me, users: prev.users, posts: prev.posts, followingIds: prev.followingIds, followEdges: prev.followEdges, blockedIds: prev.blockedIds }) }));
      return;
    }
    const ids = await remote.fetchPlayersInTown();
    // Not answered (offline, or a database before 190): what was listed stays, and the next ask a minute on tries again.
    if (!ids || stateRef.current.currentUserId !== me) return;
    // (Every profile comes down with the app's first load, so each one listed is already on the phone.)
    setState((prev) => ({ ...prev, townPlayers: ids }));
  }, []);

  // A new teen's other teens (migration 202): asked once by setup's People you may know; not kept in state.
  const loadTeensToSuggest = useCallback(async (): Promise<ID[]> => {
    const s = stateRef.current;
    const me = s.currentUserId;
    if (!me) return [];
    if (!live(me)) return demoApi.teensToSuggest({ me, users: s.users, followingIds: s.followingIds, blockedIds: s.blockedIds, blockedMeIds: s.blockedMeIds, mutedIds: s.mutedIds });
    return remote.fetchTeensToSuggest();
  }, []);

  const postHit = useCallback(async (input: Omit<HitRequest, 'id' | 'authorId' | 'createdAt' | 'joinedIds' | 'conversationId' | 'cancelled' | 'opensAt' | 'savedUntil' | 'savedFor'>, onTook?: (took: ID[] | null) => void, onNoRepeat?: (why: string) => void): Promise<ID> => {
    const me = requireUser();
    const { audience: chosen, includeGroups, invitedIds, repeats, ...rest } = input;
    // "Everyone" is the same as saying nothing, so a hit for everyone posts on a database without migration 76.
    const audience = chosen && chosen !== 'everyone' ? chosen : undefined;
    // For one group alone (migration 280): its people can be asked too, with no spot kept, as nobody else could take one.
    const invite = audience || rest.forGroup ? Array.from(new Set((invitedIds ?? []).filter((x) => x !== me))).slice(0, 20) : [];
    const now = new Date();
    const send = sendAs('hitreq', input);
    const hit: HitRequest = {
      ...rest, id: send.id, authorId: me, createdAt: now.toISOString(), joinedIds: [], ...(repeats && !live(me) ? { repeats } : {}),
      // When it opens is the server's; the same rule here, so the card can say so straight away.
      ...(audience ? { audience, includeGroups: !!includeGroups, invitedIds: invite, ...(audience === 'invite_first' ? { opensAt: opensAtFor(rest.startsAt, now.getTime()) } : {}),
        ...(audience === 'save_spot' ? { savedUntil: savedUntilFor(rest.startsAt, now.getTime()), savedFor: invite.length } : {}) } : {}),
    };
    haptics.commit();
    setState((prev) => ({ ...prev, hitRequests: [...prev.hitRequests.filter((h) => h.id !== hit.id), hit].sort((a, b) => a.startsAt.localeCompare(b.startsAt)) }));
    if (live(me)) {
      try { await doing.current.follow(`add:${hit.id}`, remote.insertHit(hit)); } catch (e) {
        send.unsure();
        setState((prev) => ({ ...prev, hitRequests: prev.hitRequests.filter((h) => h.id !== hit.id) }));
        throw e;
      }
      let unsent = false;
      if (invite.length) {
        // Who the server took (never someone blocked, or a teen you don't follow both ways).
        const saving = audience === 'save_spot';
        const took = await (saving ? remote.saveSpots(hit.id, invite) : remote.inviteToHit(hit.id, invite)).catch(() => null);
        onTook?.(took);
        // For a group alone, its people see it whether or not anyone was asked: it still repeats.
        unsent = !rest.forGroup && (!took || (!took.length && !saving && !includeGroups));
        if (rest.forGroup) {
          if (took) setState((prev) => ({ ...prev, hitRequests: prev.hitRequests.map((h) => (h.id === hit.id ? { ...h, invitedIds: took } : h)) }));
          else showToast({ title: 'Your hit is up, but the invites didn’t go', body: 'Your group can still see it and join.', icon: 'alert-circle-outline', href: popUp.hitUp(hit.id) });
        } else if (took && saving && !took.length) {
          // Nobody could be asked, so nothing is saved: a plain hit for everyone, as the server has it.
          setState((prev) => ({ ...prev, hitRequests: prev.hitRequests.map((h) => (h.id === hit.id ? { ...h, audience: undefined, savedUntil: undefined, savedFor: undefined, invitedIds: undefined } : h)) }));
        } else if (took) setState((prev) => ({ ...prev, hitRequests: prev.hitRequests.map((h) => (h.id === hit.id ? { ...h, invitedIds: took, ...(saving ? { savedFor: took.length } : {}) } : h)) }));
        else if (saving) {
          // Up for everyone all the same, with nothing kept.
          setState((prev) => ({ ...prev, hitRequests: prev.hitRequests.map((h) => (h.id === hit.id ? { ...h, audience: undefined, savedUntil: undefined, savedFor: undefined, invitedIds: undefined } : h)) }));
          showToast({ title: 'Your hit is up, but the spot isn’t saved', body: `Anyone can take it.${repeats ? ' It won’t repeat.' : ''}`, icon: 'alert-circle-outline', href: popUp.hitUp(hit.id) });
        } else {
          // Nobody was asked: the hit says so too, not the list that never went.
          setState((prev) => ({ ...prev, hitRequests: prev.hitRequests.map((h) => (h.id === hit.id ? { ...h, invitedIds: undefined } : h)) }));
          showToast({ title: 'Your hit is scheduled, but the invites didn’t go', body: `Only you can see it for now${repeats ? ', and it won’t repeat' : ''}. Call it off and schedule it again.`, icon: 'alert-circle-outline', href: popUp.hitUp(hit.id) });
        }
      }
      // After the invites, which are part of what repeats: with none gone, nothing would be asked again, so it doesn't repeat.
      // Not set: the hit is up all the same, just once. The hit says it repeats only once it does.
      if (repeats && !unsent) {
        const zone = phoneZone();
        try {
          if (!zone) throw new Error('This phone didn’t say its time zone.');
          await remote.repeatHit(hit.id, repeats, zone);
          setState((prev) => ({ ...prev, hitRequests: prev.hitRequests.map((h) => (h.id === hit.id ? { ...h, repeats } : h)) }));
        } catch (e) {
          onNoRepeat?.(e instanceof Error ? e.message : 'Try again later.');
        }
      } else if (repeats) onNoRepeat?.('The people you picked weren’t invited.');
      // The hit is up: someone joining it is worth an alert (the "why turn on alerts" card, off until he picks it).
      void askForAlertsAt('hit-posted');
    } else if (invite.length) onTook?.(invite);
    return hit.id;
  }, [requireUser]);

  const inviteToHit = useCallback(async (hitId: ID, people: ID[]): Promise<ID[]> => {
    const me = requireUser();
    const had = stateRef.current.hitRequests.find((h) => h.id === hitId);
    if (!had || !canEditHit(had, me)) throw new Error('This hit has started, or it was called off.');
    const ask = people.filter((x) => x !== me && !had.joinedIds.includes(x));
    if (!ask.length) return [];
    // Out for everyone with nothing saved yet: a spot is kept for each, as Schedule a hit does. Any other hit just asks them.
    const saving = !had.forGroup && (!had.audience || had.audience === 'everyone');
    const took = !live(me, hitId) ? ask : await (saving ? remote.saveSpots(hitId, ask) : remote.inviteToHit(hitId, ask));
    if (!took.length) return took;
    haptics.commit();
    setState((prev) => ({ ...prev, hitRequests: prev.hitRequests.map((h) => {
      if (h.id !== hitId) return h;
      const invitedIds = Array.from(new Set([...(h.invitedIds ?? []), ...took]));
      // A spot for everyone asked who is not in yet, earlier invites too (count_hit_saved, migration 267).
      const savedFor = invitedIds.filter((x) => !h.joinedIds.includes(x)).length;
      return { ...h, invitedIds, ...(saving ? { audience: 'save_spot' as const, savedUntil: savedUntilFor(h.startsAt), savedFor } : h.audience === 'save_spot' ? { savedFor } : {}) };
    }) }));
    return took;
  }, [requireUser]);

  const openHitNow = useCallback(async (hitId: ID) => {
    const me = requireUser();
    const had = stateRef.current.hitRequests.find((h) => h.id === hitId);
    if (!had || had.authorId !== me || (had.audience !== 'invite_first' && had.audience !== 'save_spot')) return;
    haptics.commit();
    const opened = { audience: undefined, opensAt: undefined, savedUntil: undefined, savedFor: undefined, ...(had.audience === 'save_spot' ? { savedBefore: true } : {}) };
    setState((prev) => ({ ...prev, hitRequests: prev.hitRequests.map((h) => (h.id === hitId ? { ...h, ...opened } : h)) }));
    if (!live(me, hitId)) return;
    try { await (had.audience === 'save_spot' ? remote.freeSavedSpots(hitId) : remote.openHitNow(hitId)); } catch (e) {
      setState((prev) => ({ ...prev, hitRequests: prev.hitRequests.map((h) => (h.id === hitId ? { ...h, audience: had.audience, opensAt: had.opensAt, savedUntil: had.savedUntil, savedFor: had.savedFor, savedBefore: had.savedBefore } : h)) }));
      showToast({ title: e instanceof Error ? e.message : 'That didn’t go through. Try again.', icon: 'alert-circle-outline' });
    }
  }, [requireUser]);

  const refreshHits = useCallback(async (): Promise<boolean> => {
    const me = stateRef.current.currentUserId;
    // The demo and a guest hold all there is: nothing to ask.
    if (!live(me)) return true;
    const hits = await remote.fetchHits(me).catch(() => null);
    if (!hits || stateRef.current.currentUserId !== me) return false;
    setState((prev) => (sameRows(prev.hitRequests, hits) ? prev : { ...prev, hitRequests: hits }));
    return true;
  }, []);

  const joinHit = useCallback(async (hitId: ID) => {
    const me = requireUser();
    const asked = stateRef.current.hitRequests.find((h) => h.id === hitId);
    if (asked && hitPlayed(asked)) return { error: 'That hit has already happened.' };
    haptics.commit();
    setState((prev) => ({ ...prev, hitRequests: prev.hitRequests.map((h) => (h.id === hitId && !h.joinedIds.includes(me) ? { ...h, joinedIds: [...h.joinedIds, me] } : h)) }));
    if (!live(me, hitId)) {
      // The demo has no server to make the hit's chat, so it is made here the
      // way join_hit makes it (migrations 43 and 54): a group called
      // "Hit · <court>", started by the poster, with everyone who is in, and
      // a line saying you are in. A later "I'm in" joins the same chat.
      const s = stateRef.current;
      const hit = s.hitRequests.find((h) => h.id === hitId);
      if (!hit || hit.authorId === me) return {};
      const had = hit.conversationId ? s.conversations.find((c) => c.id === hit.conversationId) : undefined;
      const conversationId = had?.id ?? nextId('cv');
      const now = new Date().toISOString();
      const line: Message = { id: nextId('m'), conversationId, senderId: me, body: '', createdAt: now, kind: 'system', event: { type: 'joined' } };
      line.body = eventText(line, s.users, null);
      const people = Array.from(new Set([hit.authorId, ...hit.joinedIds, me]));
      setState((prev) => {
        const exists = prev.conversations.some((c) => c.id === conversationId);
        const chat: Conversation = {
          id: conversationId, participantIds: people, isGroup: true, title: `Hit · ${hit.place.name || 'Court'}`,
          createdBy: hit.authorId, adminIds: [hit.authorId], messageIds: [], updatedAt: now, unreadCount: 0,
        };
        return {
          ...prev,
          hitRequests: prev.hitRequests.map((h) => (h.id === hitId ? { ...h, conversationId } : h)),
          messages: [...prev.messages, line],
          conversations: exists
            ? prev.conversations.map((c) => (c.id === conversationId
              ? { ...c, participantIds: c.participantIds.includes(me) ? c.participantIds : [...c.participantIds, me], messageIds: [...c.messageIds, line.id], updatedAt: now }
              : c))
            : [{ ...chat, messageIds: [line.id] }, ...prev.conversations],
        };
      });
      return { conversationId };
    }
    const result = await doing.current.follow(`join:${hitId}`, inHitTurn(hitId, () => remote.joinHit(hitId)), (r) => !r.error);
    // Tapped again meanwhile ("Can't make it"): the screen is that tap's to settle.
    if (hitTurns.current.has(hitId)) return result;
    if (result.error) {
      setState((prev) => ({ ...prev, hitRequests: prev.hitRequests.map((h) => (h.id === hitId ? { ...h, joinedIds: h.joinedIds.filter((x) => x !== me) } : h)) }));
      return result;
    }
    const conversationId = result.conversationId;
    // In: the hit's chat is worth an alert (the "why turn on alerts" card, off until he picks it).
    void askForAlertsAt('hit-joined');
    if (conversationId) {
      setState((prev) => ({ ...prev, hitRequests: prev.hitRequests.map((h) => (h.id === hitId ? { ...h, conversationId } : h)) }));
      // The hit's chat was just made (or joined) on the server: brought in so it can open. Not waited for: "You're in" is
      // true already, and the button that said I'm in stood greyed for this second trip. Opened before it is here, the
      // chat's own page asks for it (syncConversation), so it is laid over what is there, never in place of it.
      void remote.fetchConversation(me, conversationId).catch(() => null).then((fetched) => {
        const got = fetched && chatUnhidden(me, fetched);
        // (Out again while it was on its way: its chat stays away.)
        const out = hitTurns.current.has(hitId) || stateRef.current.hitRequests.some((h) => h.id === hitId && !h.joinedIds.includes(me));
        if (got && !out && stateRef.current.currentUserId === me) setState((prev) => applyFetchedChat(prev, got, me));
      });
    }
    return result;
  }, [requireUser]);

  const leaveHit = useCallback(async (hitId: ID): Promise<boolean> => {
    const me = requireUser();
    const s = stateRef.current;
    const hit = s.hitRequests.find((h) => h.id === hitId);
    if (!hit || !hit.joinedIds.includes(me)) return true;
    // The hit's chat goes from this phone with the spot, as leaving the chat takes the spot (leaveGroup).
    const chat = hit.conversationId ? s.conversations.find((c) => c.id === hit.conversationId) : undefined;
    const kept = chat ? s.messages.filter((m) => m.conversationId === chat.id) : [];
    haptics.commit();
    setState((prev) => ({
      ...prev,
      hitRequests: prev.hitRequests.map((h) => (h.id === hitId ? { ...h, joinedIds: h.joinedIds.filter((x) => x !== me) } : h)),
      ...(chat ? { conversations: prev.conversations.filter((c) => c.id !== chat.id), messages: prev.messages.filter((m) => m.conversationId !== chat.id) } : {}),
    }));
    if (!live(me, hitId)) return true;
    const left = chat ? doing.current.start(`gone:${chat.id}`) : undefined;
    const ok = await doing.current.follow(`join:${hitId}`, inHitTurn(hitId, () => remote.leaveHit(hitId, hit.conversationId))).catch(() => false);
    left?.(ok);
    if (ok || stateRef.current.currentUserId !== me) return ok;
    // Still in on the server: the spot and the chat come back here too.
    setState((prev) => ({
      ...prev,
      hitRequests: prev.hitRequests.map((h) => (h.id === hitId && !h.joinedIds.includes(me) ? { ...h, joinedIds: [...h.joinedIds, me] } : h)),
      ...(chat && !prev.conversations.some((c) => c.id === chat.id) ? {
        conversations: [chat, ...prev.conversations],
        messages: [...prev.messages, ...kept.filter((m) => !prev.messages.some((p) => p.id === m.id))],
      } : {}),
    }));
    return false;
  }, [requireUser]);

  const recentHits = useCallback(async (year?: number): Promise<HitRequest[]> => {
    const me = stateRef.current.currentUserId;
    if (!live(me)) return stateRef.current.hitRequests;
    if (year) return remote.fetchMyHitsOf(me!, year).catch(() => []);
    const got = await remote.fetchMyRecentHits(me!).catch(() => []);
    // Kept for a hit's own page, which outlives its place in the open list.
    if (got.length && stateRef.current.currentUserId === me) setState((prev) => ({ ...prev, myPastHits: got }));
    return got;
  }, []);

  const loadMySessionPosts = useCallback(async (): Promise<boolean> => {
    const me = stateRef.current.currentUserId;
    if (!live(me)) return true;
    const lay = readingPosts(me!);
    const got = await remote.fetchMySessionPosts(me!).catch(() => null);
    if (!got || stateRef.current.currentUserId !== me) return false;
    setState(lay(got));
    return true;
  }, []);

  const loadRecentSessionPosts = useCallback(async (): Promise<boolean> => {
    const me = stateRef.current.currentUserId;
    if (!live(me)) return true;
    const lay = readingPosts(me!);
    const got = await remote.fetchRecentSessionPosts().catch(() => null);
    if (!got || stateRef.current.currentUserId !== me) return false;
    setState(lay(got));
    return true;
  }, []);

  /* ------------------------------------------------ session tags (migration 62) */

  /** Your tags, fetched afresh. Nothing to ask in the demo, or before the server can tag. */
  const refreshSessionTags = useCallback(async (): Promise<boolean> => {
    const me = stateRef.current.currentUserId;
    // The demo holds its tags already: nothing to ask.
    if (!live(me)) return true;
    if (!stateRef.current.sessionTagsReady) {
      // Not known yet whether this server can tag (the first look had no answer): asked once more.
      const ready = await remote.sessionTagsReady().catch(() => null);
      if (!ready) return false;
      setState((prev) => (prev.currentUserId === me ? { ...prev, sessionTagsReady: true } : prev));
    }
    const got = await remote.mySessionTags().catch(() => null);
    if (!got || stateRef.current.currentUserId !== me) return false;
    // A tag answered or taken off elsewhere changes the names on posts here too.
    setState((prev) => {
      const posts = reconcileWith(prev.posts, me!, prev.sessions, got, prev.users);
      // The same tags, every post already in line with them: nothing to redraw (see sameRows).
      return posts === prev.posts && sameRows(prev.sessionTags, got) ? prev : { ...prev, sessionTags: got, posts };
    });
    return true;
  }, []);

  /** A refusal word in plain English, naming the person when the app knows them. */
  const tagWords = useCallback((code: string, userId?: ID) => {
    const users = stateRef.current.users;
    return refusalWords(REFUSALS.has(code) ? code : 'other', nameFor(users.find((u) => u.id === userId), users));
  }, []);

  const sessionTagRefusal = useCallback(async (userId: ID): Promise<SessionTagRefusal | null> => {
    const s = stateRef.current;
    const me = s.currentUserId;
    const guess = s.blockedIds.includes(userId) ? 'blocked' : localRefusal({ me, who: s.users.find((u) => u.id === userId), follows: s.followEdges, source: ageSource(s, userId), told: s.openness });
    if (!live(me, userId) || !s.sessionTagsReady) return guess;
    // The server's answer counts; without one, this phone's guess.
    return remote.sessionTagRefusal(userId).catch(() => guess);
  }, []);

  const setSessionPlayers = useCallback(async (sessionId: ID, players: SessionPlayer[]): Promise<{ id: ID; why: string }[]> => {
    const me = requireUser();
    const s = stateRef.current;
    const session = s.sessions.find((x) => x.id === sessionId && x.userId === me);
    if (!session || !canTagKind(session.kind)) return players.map((p) => ({ id: p.id, why: tagWords('not_a_match_or_practice') }));
    // Before the server can tag (migration 62 not run), nobody is tagged: the screens offer only the free-text box then.
    if (live(me) && !s.sessionTagsReady) return players.map((p) => ({ id: p.id, why: tagWords('other') }));
    if (session.fromSessionId) return players.map((p) => ({ id: p.id, why: tagWords('copy') }));
    const mine = tagsOnSession(s.sessionTags, sessionId, me, true);
    const room = maxTagsFor(session.kind);
    const wanted = new Map(players.slice(0, room).map((p) => [p.id, roleOn(session.kind, p.role)]));
    const refused: { id: ID; why: string }[] = players.slice(room).map((p) => ({ id: p.id, why: tagWords('too_many') }));
    // Taken out first, so there is room; then sides changed; then the new people.
    const drop = mine.filter((t) => isActive(t) && !wanted.has(t.taggedId));
    // Someone switched to the other side of the net after saying yes is asked again (the server does the same).
    const turn = mine.filter((t) => isActive(t) && wanted.has(t.taggedId) && wanted.get(t.taggedId) !== t.role);
    const add: SessionPlayer[] = [];
    for (const [id, role] of wanted) {
      const had = mine.find((t) => t.taggedId === id);
      // Someone who said no to this session (or took their name off it) is not asked again: the server refuses it too.
      if (had && !isActive(had)) refused.push({ id, why: tagWords('declined', id) });
      else if (!had) add.push({ id, role });
    }
    if (!drop.length && !turn.length && !add.length) return refused;
    const now = new Date().toISOString();
    const fresh: SessionTag[] = add.map((p) => ({
      id: nextId('stag'), sessionId, taggerId: me, taggedId: p.id, role: p.role, status: 'pending', createdAt: now,
      // A tag carries a match's score only: a practice's stays the logger's own (my_session_tags, migration 91).
      kind: session.kind, day: session.day, minutes: session.minutes, won: session.won, ...(session.kind === 'match' && session.sets ? { sets: session.sets } : {}),
    }));
    const dropped = new Set(drop.map((t) => t.id));
    const turned = new Map(turn.map((t) => [t.id, wanted.get(t.taggedId)!]));
    // Shown at once: the new ones waiting, the dropped ones gone (and off your posts), the sides changed.
    setState((prev) => {
      let posts = prev.posts;
      for (const t of drop) if (t.status === 'accepted') posts = patchWith(posts, me, sessionId, t.taggedId, null);
      // A side switched after a yes: off the posts until they say yes to the new side.
      for (const t of turn) if (t.status === 'accepted') posts = patchWith(posts, me, sessionId, t.taggedId, null);
      // Each new person hears about it once (the database files the real alert, migration 62).
      const told = fresh.reduce((acc, t) => withNotification(acc, { userId: t.taggedId, actorId: me, kind: 'session-tag', targetId: sessionId, targetKind: 'session-tag', preview: session.kind === 'match' ? 'match' : 'practice' }), prev);
      return {
        ...told,
        posts,
        sessionTags: [
          ...fresh,
          ...prev.sessionTags.filter((t) => !dropped.has(t.id)).map((t) => (turned.has(t.id) ? { ...t, role: turned.get(t.id)!, status: t.status === 'accepted' ? 'pending' as const : t.status, respondedAt: t.status === 'accepted' ? undefined : t.respondedAt } : t)),
        ],
      };
    });
    const undoAdd = (tagId: ID) => setState((prev) => ({ ...prev, sessionTags: prev.sessionTags.filter((t) => t.id !== tagId) }));
    if (!live(me, sessionId)) {
      // The demo answers as the server would, refusals and all.
      for (const t of fresh) {
        try {
          const refusal = await sessionTagRefusal(t.taggedId);
          await demoApi.tagSession({ me, session, who: t.taggedId, role: t.role, tags: s.sessionTags, refusal, newId: t.id });
        } catch (e) {
          undoAdd(t.id);
          refused.push({ id: t.taggedId, why: tagWords(e instanceof Error ? e.message : '', t.taggedId) });
        }
      }
      return refused;
    }
    // Someone who could not be taken out, or moved to the other side, is back as they were, and it is said below.
    let unsaved = false;
    const notSaved = (t: SessionTag) => () => { unsaved = true; setState((prev) => ({ ...prev, ...putBackTag(prev, t) })); };
    // Those taken out all at once, then the sides changed, then the new people: the order is what makes the room, but
    // within each nobody waits for anybody (four players one after another was four trips to the server in a row).
    await Promise.all(drop.map((t) => remote.untagSession(t.id).catch(notSaved(t))));
    await Promise.all(turn.map((t) => remote.tagSession(sessionId, t.taggedId, turned.get(t.id)).catch(notSaved(t))));
    await Promise.all(fresh.map((t) => remote.tagSession(sessionId, t.taggedId, t.role).catch((e: unknown) => {
      undoAdd(t.id);
      refused.push({ id: t.taggedId, why: tagWords(e instanceof Error ? e.message : '', t.taggedId) });
    })));
    // The server's own rows (their real ids) replace the ones made here.
    await refreshSessionTags();
    if (unsaved) throw new Error('Who played didn’t save. Try again.');
    return refused;
  }, [requireUser, tagWords, sessionTagRefusal, refreshSessionTags]);

  const respondSessionTag = useCallback(async (tagId: ID, accept: boolean, addToMine = true) => {
    const me = requireUser();
    const s = stateRef.current;
    const tag = s.sessionTags.find((t) => t.id === tagId && t.taggedId === me);
    if (!tag) throw new Error('That tag is no longer here.');
    const tagger = s.users.find((u) => u.id === tag.taggerId);
    const self = s.users.find((u) => u.id === me);
    const taggerName = cutWords(firstName(tagger?.name.trim() || tagger?.handle || 'Someone'), 60);
    // A no to a tag you had said yes to is taking your name back off: final, as on the server.
    const after = accept ? 'accepted' as const : tag.status === 'accepted' ? 'removed' as const : tag.status === 'pending' ? 'declined' as const : tag.status;
    accept ? haptics.commit() : haptics.tap();
    // Answered here and now: the alert reads as seen, the post names you (or doesn't), and your copy is in your log.
    const markRead = (list: Notification[]) => list.map((n) => (n.userId === me && n.kind === 'session-tag' && n.targetId === tag.sessionId && !n.read ? { ...n, read: true } : n));
    const apply = (copy: PracticeSession | null) => setState((prev) => ({
      ...prev,
      notifications: markRead(prev.notifications),
      sessionTags: prev.sessionTags.map((t) => (t.id === tagId ? { ...t, status: after, respondedAt: new Date().toISOString(), mirroredSessionId: copy?.id ?? t.mirroredSessionId } : t)),
      sessions: copy && !prev.sessions.some((x) => x.id === copy.id) ? [copy, ...prev.sessions] : prev.sessions,
      posts: patchWith(prev.posts, tag.taggerId, tag.sessionId, me, accept && self ? withEntry(self, tag.role) : null),
    }));
    const undo = (copyId?: ID) => setState((prev) => ({
      ...prev,
      sessionTags: prev.sessionTags.map((t) => (t.id === tagId ? tag : t)),
      sessions: copyId && copyId !== tag.mirroredSessionId ? prev.sessions.filter((x) => x.id !== copyId) : prev.sessions,
      posts: patchWith(prev.posts, tag.taggerId, tag.sessionId, me, tag.status === 'accepted' && self ? withEntry(self, tag.role) : null),
    }));
    // The copy the server would make, shown straight away and swapped for the server's own.
    const hasCopy = s.sessions.some((x) => x.userId === me && (x.id === tag.mirroredSessionId || x.fromSessionId === tag.sessionId));
    const guess = accept && (addToMine || hasCopy) ? mirrorCopy({ me, tag, sessions: s.sessions, taggerName, newId: nextId('ses') }) : null;
    apply(guess);
    if (!live(me, tagId)) {
      try { await demoApi.respondSessionTag({ me, tag, accept, addToMine, sessions: s.sessions, tags: s.sessionTags, taggerName, newId: guess?.id ?? nextId('ses') }); } catch (e) {
        undo(guess?.id);
        throw new Error(tagWords(e instanceof Error ? e.message : ''));
      }
      return;
    }
    try {
      const copy = await remote.respondSessionTag(tagId, accept, addToMine);
      if (stateRef.current.currentUserId !== me) return;
      if (guess && copy && guess.id !== copy.id) {
        setState((prev) => ({
          ...prev,
          sessions: [copy, ...prev.sessions.filter((x) => x.id !== guess.id && x.id !== copy.id)],
          sessionTags: prev.sessionTags.map((t) => (t.id === tagId ? { ...t, mirroredSessionId: copy.id } : t)),
        }));
      } else if (guess && !copy) {
        setState((prev) => ({ ...prev, sessions: prev.sessions.filter((x) => x.id !== guess.id || guess.id === tag.mirroredSessionId) }));
      } else if (guess && copy && JSON.stringify(guess) !== JSON.stringify(copy)) {
        // Their session was put right since you first said yes: your copy, and your post of it, say the new length, day and result too.
        setState((prev) => ({
          ...prev,
          sessions: prev.sessions.map((x) => (x.id === copy.id ? copy : x)),
          posts: prev.posts.map((p) => (p.authorId === me && p.session?.sessionId === copy.id ? { ...p, session: { ...p.session, minutes: copy.minutes, kind: copy.kind, won: copy.won, sets: copy.sets, day: copy.day } } : p)),
        }));
      }
      if (copy) groupWeekRef.current();
    } catch (e) {
      undo(guess?.id);
      throw new Error(tagWords(e instanceof Error ? e.message : ''));
    }
  }, [requireUser, tagWords]);

  const removeSessionTag = useCallback(async (tagId: ID, dropMine = false) => {
    const me = requireUser();
    const tag = stateRef.current.sessionTags.find((t) => t.id === tagId);
    if (!tag || (tag.taggerId !== me && tag.taggedId !== me)) return;
    const before = stateRef.current;
    haptics.tap();
    setState((prev) => {
      const posts = tag.status === 'accepted' ? patchWith(prev.posts, tag.taggerId, tag.sessionId, tag.taggedId, null) : prev.posts;
      // The tagger: gone; a no (or a tag taken back off) only leaves your log, so they are not asked again.
      if (tag.taggerId === me) {
        return { ...prev, posts, sessionTags: isActive(tag) ? prev.sessionTags.filter((t) => t.id !== tagId) : prev.sessionTags.map((t) => (t.id === tagId ? { ...t, dropped: true } : t)) };
      }
      // The one tagged: a waiting tag becomes a no, an accepted one is taken back off for good; their copy goes only if they asked.
      const after = tag.status === 'pending' ? 'declined' as const : tag.status === 'accepted' ? 'removed' as const : tag.status;
      return {
        ...prev,
        posts,
        sessionTags: prev.sessionTags.map((t) => (t.id === tagId ? { ...t, status: after, respondedAt: isActive(tag) ? new Date().toISOString() : t.respondedAt, mirroredSessionId: dropMine ? undefined : t.mirroredSessionId } : t)),
        sessions: dropMine && tag.mirroredSessionId ? prev.sessions.filter((x) => x.id !== tag.mirroredSessionId) : prev.sessions,
        notifications: prev.notifications.map((n) => (n.userId === me && n.kind === 'session-tag' && n.targetId === tag.sessionId ? { ...n, read: true } : n)),
      };
    });
    try {
      if (live(me, tagId)) await remote.untagSession(tagId, dropMine);
      else await demoApi.untagSession({ me, tag });
    } catch (e) {
      // Only this tag, its name and your copy: whatever else came or changed meanwhile stays.
      const copy = dropMine ? before.sessions.filter((x) => x.id === tag.mirroredSessionId) : [];
      setState((prev) => ({ ...prev, ...putBackTag(prev, tag), sessions: putBackPosts(prev.sessions, before.sessions, copy) }));
      throw new Error(tagWords(e instanceof Error ? e.message : ''));
    }
  }, [requireUser, tagWords]);

  const setSessionOpponent = useCallback(async (sessionId: ID, opponent: string) => {
    const me = requireUser();
    const text = cutWords(opponent.trim(), OPPONENT_MAX).trim() || undefined;
    const had = stateRef.current.sessions.find((x) => x.id === sessionId && x.userId === me);
    if (!had || had.opponent === text) return;
    setState((prev) => ({ ...prev, sessions: prev.sessions.map((x) => (x.id === sessionId ? { ...x, opponent: text } : x)) }));
    if (!live(me, sessionId)) return;
    try { await remote.updateSessionOpponent(sessionId, text ?? null); } catch (e) {
      setState((prev) => ({ ...prev, sessions: prev.sessions.map((x) => (x.id === sessionId ? { ...x, opponent: had.opponent } : x)) }));
      throw e;
    }
  }, [requireUser]);

  const setSessionScore = useCallback(async (sessionId: ID, sets: MatchSet[] | null) => {
    const me = requireUser();
    const had = stateRef.current.sessions.find((x) => x.id === sessionId && x.userId === me);
    // Any tennis session can carry a score (Oct 6); a workout never does.
    if (!had || !canScore(had.kind)) return;
    const match = had.kind === 'match';
    const next = sets?.length ? sets.slice(0, 5) : undefined;
    const same = JSON.stringify(had.sets ?? null) === JSON.stringify(next ?? null);
    if (same) return;
    // An even count (a match stopped at one set all) keeps the result you chose. A practice has no result.
    const won = match ? setsWinner(next) ?? had.won : had.won;
    // Only the games and the result are what a tagged player said yes to: tiebreak points added or
    // changed on their own (Oct 10) ask nobody again, here or on the server (migration 158).
    const games = (x: MatchSet[] | undefined) => JSON.stringify((x ?? []).map(([a, b]) => [a, b]));
    const reask = match && (games(had.sets) !== games(next) || won !== had.won);
    const before = stateRef.current;
    const patch = (x: PracticeSession): PracticeSession => {
      const { sets: _old, ...rest } = x;
      return { ...rest, won, ...(next ? { sets: next } : {}) };
    };
    haptics.commit();
    setState((prev) => ({
      ...prev,
      sessions: prev.sessions.map((x) => (x.id === sessionId ? patch(x) : x)),
      // Your posts carrying it show the new score straight away (the server does the same, migration 91).
      posts: prev.posts.map((p) => {
        if (p.authorId !== me || !p.session || p.session.sessionId !== sessionId) return p;
        const { sets: _old, won: _won, ...rest } = p.session;
        return { ...p, session: { ...rest, ...(won !== undefined ? { won } : {}), ...(next ? { sets: next } : {}) } };
      }),
      // On a match, anyone who said yes is asked again, as on the server: what they accepted has changed.
      // A practice's score is the logger's own: their tags never show it, so nobody is asked again (Oct 6).
      sessionTags: match ? prev.sessionTags.map((t) => (t.sessionId === sessionId && t.taggerId === me
        ? { ...t, won, sets: next, ...(reask && t.status === 'accepted' ? { status: 'pending' as const, respondedAt: undefined } : {}) }
        : t)) : prev.sessionTags,
    }));
    if (!live(me, sessionId)) return;
    try { await remote.updateSessionScore(sessionId, next ?? null, match ? won ?? null : undefined); } catch (e) {
      // Only this session, its posts and its tags go back: anything else changed meanwhile stays.
      setState((prev) => ({
        ...prev,
        sessions: prev.sessions.map((x) => (x.id === sessionId ? had : x)),
        posts: prev.posts.map((p) => before.posts.find((b) => b.id === p.id && p.session?.sessionId === sessionId) ?? p),
        sessionTags: prev.sessionTags.map((t) => (t.sessionId === sessionId ? before.sessionTags.find((b) => b.id === t.id) ?? t : t)),
      }));
      throw e;
    }
    // The server's word on who is waiting now.
    if (match) void refreshSessionTags();
  }, [requireUser, refreshSessionTags]);

  const setSessionTime = useCallback(async (sessionId: ID, time: { day: string; minutes: number }) => {
    const me = requireUser();
    const had = stateRef.current.sessions.find((x) => x.id === sessionId && x.userId === me);
    // Within what the database keeps (5 to 600 minutes, migration 39), on a real day.
    const minutes = Math.max(5, Math.min(600, Math.round(time.minutes)));
    if (!had || !/^\d{4}-\d{2}-\d{2}$/.test(time.day)) return;
    if (had.day === time.day && had.minutes === minutes) return;
    const before = stateRef.current;
    // One that logged itself remembers how long its tracker's own recording is, and its posts leave the recording's
    // numbers out while the length is shorter (sessionLength.ts; the server does the same, migration 220).
    const loggedItself = canSetLength(had);
    const tracker = loggedItself && had.activityId ? before.detectedActivities.find((a) => a.id === had.activityId && a.userId === me) : undefined;
    const timed = (x: PracticeSession) => withLength({ ...x, day: time.day }, minutes, tracker?.minutes);
    const carries = (p: Post) => p.authorId === me && !!p.session
      && (p.session.sessionId === sessionId || (loggedItself && !!had.activityId && p.session.activityId === had.activityId));
    // Who said yes is asked again (migration 62): what they accepted has changed. Their names come off your posts meanwhile.
    const reasked = new Set(before.sessionTags.filter((t) => t.sessionId === sessionId && t.taggerId === me && t.status === 'accepted').map((t) => t.taggedId));
    haptics.commit();
    setState((prev) => ({
      ...prev,
      sessions: prev.sessions.map((x) => (x.id === sessionId ? timed(x) : x)),
      // Your posts carrying it say the new day and length straight away (the server does the same, migration 65).
      posts: prev.posts.map((p) => {
        if (!p.session || !carries(p)) return p;
        const kept = p.session.with?.filter((w) => !reasked.has(w.id));
        const { with: _with, ...rest } = p.session;
        const session: SessionDetail = { ...rest, day: time.day, minutes, ...(kept?.length ? { with: kept } : {}) };
        return { ...p, session: loggedItself ? statsWithLength(session, timed(had), tracker) : session };
      }),
      sessionTags: prev.sessionTags.map((t) => (t.sessionId === sessionId && t.taggerId === me
        ? { ...t, day: time.day, minutes, ...(t.status === 'accepted' ? { status: 'pending' as const, respondedAt: undefined } : {}) }
        : t)),
    }));
    if (!live(me, sessionId)) return;
    // (A load already on its way never puts the old length back: sinceLoad.ts.)
    try { await doing.current.follow(`time:${sessionId}`, remote.updateSessionTime(sessionId, time.day, minutes)); } catch (e) {
      // Only this session, its posts and its tags go back: anything else changed meanwhile stays.
      setState((prev) => ({
        ...prev,
        sessions: prev.sessions.map((x) => (x.id === sessionId ? had : x)),
        posts: prev.posts.map((p) => (carries(p) ? before.posts.find((b) => b.id === p.id) ?? p : p)),
        sessionTags: prev.sessionTags.map((t) => (t.sessionId === sessionId ? before.sessionTags.find((b) => b.id === t.id) ?? t : t)),
      }));
      throw e;
    }
    groupWeekRef.current();
    // The server's word on who is waiting now.
    if (reasked.size) void refreshSessionTags();
  }, [requireUser, refreshSessionTags]);

  const headToHead = useCallback(async (userId: ID): Promise<HeadToHead | null> => {
    const s = stateRef.current;
    const me = s.currentUserId;
    if (!me || userId === me || s.blockedIds.includes(userId)) return null;
    if (live(me, userId)) return remote.headToHead(userId);
    return demoApi.headToHead({ me, other: userId, sessions: s.sessions, tags: s.sessionTags });
  }, []);

  // Sweep R12 (Oct 20): weekly streaks with hitting partners. The milestones
  // the demo has celebrated, kept for this run of the app only.
  const demoStreakSeen = useRef<Record<ID, number>>({});
  const loadPartnerStreaks = useCallback(async () => {
    const s = stateRef.current;
    const me = s.currentUserId;
    if (!me) return;
    const got = live(me)
      ? await remote.partnerStreaks().catch(() => null)
      : await demoApi.partnerStreaks({
        me, tags: s.sessionTags, today: localDay(Date.now()), seen: demoStreakSeen.current,
        // The teen rule, as the server has it: following each other, or both known adults.
        visible: (other) => {
          const now = stateRef.current;
          if (now.blockedIds.includes(other) || now.blockedMeIds.includes(other)) return false;
          const them = now.users.find((u) => u.id === other);
          if (!them || them.suspended) return false;
          const mutual = now.followingIds.includes(other) && now.followEdges.some((e) => e.followerId === other && e.followingId === me);
          return mutual || knownOpen(them, other, ageSource(now, other), now.openness);
        },
      });
    if (stateRef.current.currentUserId !== me) return;
    setState((prev) => (prev.currentUserId !== me || JSON.stringify(prev.partnerStreaks) === JSON.stringify(got) ? prev : { ...prev, partnerStreaks: got }));
  }, []);

  // Asked for once signed in and loaded, not first when a streak is shown (sweep Dec 15, round 4): Your sessions'
  // Partner streaks card and a profile's streak line grew in late on their first visit and shoved the rows under them.
  // Shown, they still ask again (usePartnerStreaks), as before.
  const streaksFor = state.currentUserId;
  const streaksCanLoad = state.ready && (remoteLoaded || !isSupabaseConfigured);
  useEffect(() => {
    if (!streaksFor || !streaksCanLoad) return;
    void loadPartnerStreaks().catch(() => undefined);
  }, [streaksFor, streaksCanLoad, loadPartnerStreaks]);

  const seenPartnerStreak = useCallback((userId: ID, milestone: number) => {
    const me = stateRef.current.currentUserId;
    if (!me || userId === me) return;
    setState((prev) => ({
      ...prev,
      partnerStreaks: prev.partnerStreaks?.map((p) => (p.userId === userId && p.celebrate && p.celebrate <= milestone ? { ...p, celebrate: undefined } : p)) ?? null,
    }));
    if (live(me, userId)) void remote.seenPartnerStreak(userId, milestone).catch(() => undefined);
    else demoStreakSeen.current = { ...demoStreakSeen.current, [userId]: Math.max(demoStreakSeen.current[userId] ?? 0, milestone) };
  }, []);

  const courtSurface = useCallback(async (courtId: string): Promise<CourtSurfaceAnswer | null> => {
    const me = stateRef.current.currentUserId;
    if (!me || !isMapCourtId(courtId)) return null;
    const got = live(me) ? await remote.fetchCourtSurface(me, courtId).catch(() => null) : await demoApi.courtSurface({ courtId, me });
    // Registered since this phone kept its courts: they take it now, so the next visit shows it and does not ask.
    if (got?.registered) notePlayerSurface(courtId, got.registered);
    return got;
  }, []);

  const voteCourtSurface = useCallback(async (courtId: string, surface: VotedSurface): Promise<CourtSurfaceAnswer> => {
    const me = stateRef.current.currentUserId;
    if (!me || !isMapCourtId(courtId)) throw new Error('sign in');
    const got = live(me) ? await remote.voteCourtSurface(courtId, surface) : await demoApi.voteCourtSurface({ courtId, me, surface });
    if (got.registered) notePlayerSurface(courtId, got.registered);
    return got;
  }, []);

  const courtKings = useCallback(async (courtId: string): Promise<CourtKings | null> => {
    const s = stateRef.current;
    const me = s.currentUserId;
    if (!me || !isMapCourtId(courtId)) return null;
    if (live(me)) return remote.fetchCourtKings(courtId);
    const self = s.users.find((u) => u.id === me);
    return demoApi.courtKings({ courtId, me, sessions: s.sessions, ranked: !self?.isPrivate });
  }, []);


  // ---- City boards (migration 196) ----
  // One ask at a time for each board and page; a second caller waits for the same answer.
  const cityAsks = useRef(new Map<string, Promise<unknown>>());
  const loadCityBoard = useCallback(async (month: string, force = false): Promise<CityBoard | null> => {
    const s = stateRef.current;
    const me = s.currentUserId;
    const self = s.users.find((u) => u.id === me);
    if (!me || !cityBoardOn(self)) return null;
    const key = mySessionsKey(s.sessions, me);
    const kept = s.cityBoards[month];
    if (kept && !force && !kept.failed && kept.key === key && Date.now() - kept.at < CITY_BOARD_KEEP_MS) return kept.board;
    const askKey = `board|${month}|${key}`;
    const asking = cityAsks.current.get(askKey) as Promise<CityBoard | null> | undefined;
    if (asking) return asking;
    const ask = (async () => {
      try {
        const board = live(me)
          ? await remote.fetchCityBoard(month)
          : await demoApi.cityBoard({ month, me, users: stateRef.current.users, sessions: stateRef.current.sessions });
        setState((prev) => ({ ...prev, cityBoards: { ...prev.cityBoards, [month]: { board, at: Date.now(), failed: false, key } } }));
        return board;
      } catch (err) {
        // Offline: keep the last board there was, marked, so the page keeps it and can say so.
        const was = stateRef.current.cityBoards[month]?.board ?? null;
        setState((prev) => ({ ...prev, cityBoards: { ...prev.cityBoards, [month]: { board: was, at: Date.now(), failed: true, key } } }));
        if (was) return was;
        throw err;
      } finally {
        cityAsks.current.delete(askKey);
      }
    })();
    cityAsks.current.set(askKey, ask);
    return ask;
  }, []);
  const loadCityPage = useCallback(async (cityId: string, month: string, force = false): Promise<CityPage | null> => {
    const s = stateRef.current;
    const me = s.currentUserId;
    const self = s.users.find((u) => u.id === me);
    if (!me || !cityBoardOn(self)) return null;
    const key = mySessionsKey(s.sessions, me);
    const at = `${month}|${cityId}`;
    const kept = s.cityPages[at];
    if (kept && !force && !kept.failed && kept.key === key && Date.now() - kept.at < CITY_PAGE_KEEP_MS) return kept.page;
    const askKey = `page|${at}|${key}`;
    const asking = cityAsks.current.get(askKey) as Promise<CityPage | null> | undefined;
    if (asking) return asking;
    const ask = (async () => {
      try {
        const now = stateRef.current;
        const page = live(me)
          ? await remote.fetchCityPage(cityId, month)
          : await demoApi.cityPage({ cityId, month, me, users: now.users, posts: now.posts, sessions: now.sessions, followingIds: now.followingIds, followEdges: now.followEdges, blockedIds: now.blockedIds, mutedIds: now.mutedIds });
        // The clip's post, so the page can play it (it may be older than anything the feed holds).
        if (page?.clip && live(me)) void loadPost(page.clip.postId).catch(() => undefined);
        setState((prev) => ({ ...prev, cityPages: { ...prev.cityPages, [at]: { page, at: Date.now(), failed: false, key } } }));
        return page;
      } catch (err) {
        const was = stateRef.current.cityPages[at]?.page ?? null;
        setState((prev) => ({ ...prev, cityPages: { ...prev.cityPages, [at]: { page: was, at: Date.now(), failed: true, key } } }));
        if (was) return was;
        throw err;
      } finally {
        cityAsks.current.delete(askKey);
      }
    })();
    cityAsks.current.set(askKey, ask);
    return ask;
  }, []);
  const setCityBoardsVisible = useCallback(async (on: boolean): Promise<boolean> => {
    const me = stateRef.current.currentUserId;
    if (!me) return false;
    const was = stateRef.current.cityBoardsVisible;
    setState((prev) => ({ ...prev, cityBoardsVisible: on }));
    const ok = live(me) ? await remote.setCityBoardsVisible(me, on) : await demoApi.setCityBoardsVisible(on);
    if (!ok) setState((prev) => ({ ...prev, cityBoardsVisible: was }));
    return ok;
  }, []);

  // The same court and day asked again within a minute (the toast, the pill, the sheet) is answered from here.
  const flybyAsked = useRef(new Map<string, { at: number; ask: Promise<FlybyPerson[] | null> }>());
  const flyby = useCallback(async (courtId: string, day: string): Promise<FlybyPerson[] | null> => {
    const s = stateRef.current;
    const me = s.currentUserId;
    if (!me || !isMapCourtId(courtId) || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
    const key = `${me}|${courtId}|${day}`;
    const had = flybyAsked.current.get(key);
    if (had && Date.now() - had.at < 60_000) return had.ask;
    // Your clock's minutes ahead of UTC (-420 in Los Angeles in summer): the server says morning, afternoon or evening in your time.
    const offset = -new Date(`${day}T12:00:00`).getTimezoneOffset();
    const ask = (live(me) ? remote.fetchFlyby(courtId, day, offset) : demoApi.flyby({ courtId, day, me, sessions: s.sessions, tags: s.sessionTags }))
      .then((list) => (list ? list.filter((p) => !s.blockedIds.includes(p.userId)) : list))
      .catch(() => null);
    flybyAsked.current.set(key, { at: Date.now(), ask });
    const got = await ask;
    if (got === null) flybyAsked.current.delete(key);
    return got;
  }, []);

  const friendsOnStreak = useCallback(async (): Promise<FriendStreak[]> => {
    const s = stateRef.current;
    const me = s.currentUserId;
    if (!me) return [];
    const hiddenIds = [...s.blockedIds, ...s.blockedMeIds, ...s.mutedIds];
    const keep = (list: FriendStreak[]) => {
      const now = stateRef.current;
      const hidden = new Set([...now.blockedIds, ...now.blockedMeIds, ...now.mutedIds]);
      return list.filter((f) => f.userId !== me && now.followingIds.includes(f.userId) && !hidden.has(f.userId)
        && !now.users.find((u) => u.id === f.userId)?.suspended);
    };
    if (!live(me)) {
      return keep(await demoApi.friendsOnStreak({ me, users: s.users, followingIds: s.followingIds, followEdges: s.followEdges, hiddenIds }).catch(() => []));
    }
    const got = await remote.fetchFriendsOnStreak(localDay(new Date())).catch(() => null);
    if (got) return keep(got);
    // Friends who follow each other with you, from the streaks the open brought (migration 134).
    const now = stateRef.current;
    const back = new Set(now.followEdges.filter((e) => e.followingId === me).map((e) => e.followerId));
    return keep(now.users.flatMap((u) => (u.streak && back.has(u.id) ? [{ userId: u.id, ...u.streak }] : [])));
  }, []);

  const stopRepeating = useCallback(async (hitId: ID): Promise<boolean> => {
    const me = requireUser();
    const had = stateRef.current.hitRequests.find((h) => h.id === hitId);
    if (!had || had.authorId !== me || !had.repeats) return true;
    const set = (repeats: HitRequest['repeats']) => setState((prev) => ({ ...prev, hitRequests: prev.hitRequests.map((h) => (h.id === hitId ? { ...h, repeats } : h)) }));
    haptics.commit();
    set(undefined);
    if (!live(me, hitId)) return true;
    try { await remote.stopRepeating(hitId); void refreshHits(); return true; } catch (e) {
      set(had.repeats);
      showToast({ title: e instanceof Error ? e.message : 'That didn’t go through. It still repeats.', icon: 'alert-circle-outline' });
      return false;
    }
  }, [requireUser, refreshHits]);

  const myRepeats = useCallback(async (): Promise<MyRepeat[]> => {
    const me = stateRef.current.currentUserId;
    if (!me) return [];
    if (live(me)) return remote.myRepeats();
    return stateRef.current.hitRequests.flatMap((h) => (h.authorId === me && h.repeats ? [{ id: h.id, every: h.repeats, start: new Date(h.startsAt), place: h.place.name }] : []));
  }, []);
  const stopRepeat = useCallback(async (id: ID): Promise<boolean> => {
    if (!live(stateRef.current.currentUserId)) return stopRepeating(id);
    try { await remote.stopRepeat(id); void refreshHits(); return true; } catch (e) {
      showToast({ title: e instanceof Error ? e.message : 'That didn’t go through. It still repeats.', icon: 'alert-circle-outline' });
      return false;
    }
  }, [stopRepeating, refreshHits]);

  // The hits this phone called off (id → the hit as it was): called off, a hit leaves every list, so without
  // this its own page would say "This hit is over" to the one who just called it off (calledOffHit).
  const calledOffHere = useRef(new Map<ID, HitRequest>());
  const calledOffHit = useCallback((hitId: ID): HitRequest | undefined => {
    const hit = calledOffHere.current.get(hitId);
    return hit && hit.authorId === stateRef.current.currentUserId ? hit : undefined;
  }, []);

  const cancelHit = useCallback(async (hitId: ID) => {
    const me = requireUser();
    const had = stateRef.current.hitRequests.find((h) => h.id === hitId);
    if (had) calledOffHere.current.set(hitId, had);
    setState((prev) => ({ ...prev, hitRequests: prev.hitRequests.filter((h) => h.id !== hitId) }));
    if (!live(me, hitId)) {
      // The demo has no server to tell who's in (tell_hit_called_off, migration
      // 150), so the line it writes in the hit's chat is written here.
      const chatId = had?.conversationId;
      if (!chatId || !stateRef.current.conversations.some((c) => c.id === chatId)) return;
      const now = new Date().toISOString();
      const line: Message = { id: nextId('m'), conversationId: chatId, senderId: me, body: '', createdAt: now, kind: 'system', event: { type: 'called-off', hitId } };
      line.body = eventText(line, stateRef.current.users, null);
      setState((prev) => ({
        ...prev,
        messages: [...prev.messages, line],
        conversations: prev.conversations.map((c) => (c.id === chatId ? { ...c, messageIds: [...c.messageIds, line.id], updatedAt: now } : c)),
      }));
      return;
    }
    try {
      await doing.current.follow(`gone:${hitId}`, remote.cancelHit(hitId));
    } catch {
      // Not called off after all: its page shows the hit again.
      calledOffHere.current.delete(hitId);
      // Still on for everyone else: it comes back here too, and says so (unless a refetch already brought it back).
      if (stateRef.current.currentUserId !== me) return;
      if (had) setState((prev) => (prev.hitRequests.some((h) => h.id === hitId) ? prev : { ...prev, hitRequests: [...prev.hitRequests, had].sort((a, b) => a.startsAt.localeCompare(b.startsAt)) }));
      showToast({ title: 'That didn’t go through. Your hit is still on.', icon: 'alert-circle-outline' });
    }
  }, [requireUser]);

  // What the last tap on a heart or a bookmark asked for, until the store's
  // own redraw has it: a second tap quicker than that redraw reads this,
  // not the store a beat behind (two quick taps used to send "like" twice
  // and leave the server liked under an empty heart). Held a few seconds at
  // most, so a refresh in between is never overruled for long.
  const asked = useRef(new Map<string, { on: boolean; at: number }>());
  const intended = (key: string, stored: boolean) => {
    const a = asked.current.get(key);
    if (!a || a.on === stored || Date.now() - a.at > 4000) { asked.current.delete(key); return stored; }
    return a.on;
  };
  // The writes for one heart or bookmark go one at a time, in the order they
  // were tapped, so the last tap is what the server keeps. One that does not
  // go through, with nothing tapped after it, is put back on screen.
  const writes = useRef(new Map<string, Promise<void>>());
  const inTurn = (key: string, write: () => Promise<boolean>, failed: () => void) => {
    const over = doing.current.start(key);
    const run: Promise<void> = (writes.current.get(key) ?? Promise.resolve())
      .catch(() => undefined)
      .then(write)
      .then((ok) => { over(ok); if (!ok && writes.current.get(key) === run) failed(); }, () => { over(false); if (writes.current.get(key) === run) failed(); });
    writes.current.set(key, run);
    void run.finally(() => { if (writes.current.get(key) === run) writes.current.delete(key); });
  };

  // Something of yours the server keeps one answer to (private, read receipts, following someone, a vote, a comment's
  // heart): saved in the order it was tapped, and when the last tap did not save, back to what the server has (`back`), so
  // it never claims what nobody else sees. `was`: what it said before this tap. `save` is told what the server has.
  const serverHas = useRef(new Map<string, unknown>());
  const saveSwitch = <T,>(key: string, me: ID, was: T, want: T, save: (has: T) => Promise<boolean>, back: (has: T) => void, saved?: () => void) => {
    if (!writes.current.has(key)) serverHas.current.set(key, was);
    inTurn(key, async () => {
      const ok = await save(serverHas.current.get(key) as T);
      if (ok) serverHas.current.set(key, want);
      if (ok && stateRef.current.currentUserId === me) saved?.();
      return ok;
    }, () => {
      const has = serverHas.current.get(key) as T;
      if (has === want || stateRef.current.currentUserId !== me) return;
      back(has);
    });
  };

  // Votes, "helpful" and reactions are flips on the server, so one whose answer was lost is never guessed at: what the
  // server holds now (`read`) settles it, and when that could not be asked either, it is asked before the next flip.
  // For use inside saveSwitch, under the same key. `read` gives null when there was no answer.
  const unsureFlips = useRef(new Set<string>());
  const flipTo = async <T,>(key: string, has: T, want: T, read: () => Promise<{ mine: T } | null>, flip: (has: T) => Promise<boolean>): Promise<boolean> => {
    const look = async () => {
      const got = await read().catch(() => null);
      if (got) { unsureFlips.current.delete(key); serverHas.current.set(key, got.mine); } else unsureFlips.current.add(key);
      return got;
    };
    let now = has;
    if (unsureFlips.current.has(key)) {
      const got = await look();
      if (!got) return false;
      now = got.mine;
    }
    if (now === want || await flip(now).catch(() => false)) return true;
    const got = await look();
    return !!got && got.mine === want;
  };

  // Something new whose save had no clear answer may be on the server all the same. Sent again word for word within the
  // hour it goes under the same id, so there is only ever one of it. Once it lands, or it says something else, it is a new one.
  const unsureSends = useRef(new Map<string, { id: ID; at: number }>());
  // (`now`: what it said by the time it went, when it had been edited while its photo was going up.)
  const sendAs = (prefix: string, content: unknown): { id: ID; unsure: (now?: unknown) => void } => {
    const by = stateRef.current.currentUserId;
    const keyOf = (what: unknown) => `${prefix}:${by}:${JSON.stringify(what)}`;
    const key = keyOf(content);
    const had = unsureSends.current.get(key);
    unsureSends.current.delete(key);
    // (Not one deleted, left or called off here since: that one is over with.)
    const again = had && Date.now() - had.at < SENT_AGAIN_MS && !doing.current.touched(had.at).has(`gone:${had.id}`);
    const id = again ? had.id : nextId(prefix);
    return { id, unsure: (now = content) => { unsureSends.current.set(keyOf(now), { id, at: Date.now() }); } };
  };

  // "I'm in" and "Can't make it" on one hit reach the server one at a time, in the order they were tapped: the last one is what it keeps.
  const hitTurns = useRef(new Map<ID, Promise<unknown>>());
  const inHitTurn = <T,>(hitId: ID, ask: () => Promise<T>): Promise<T> => {
    const before = hitTurns.current.get(hitId);
    const run = before ? before.then(ask, ask) : ask();
    hitTurns.current.set(hitId, run);
    const over = () => { if (hitTurns.current.get(hitId) === run) hitTurns.current.delete(hitId); };
    run.then(over, over);
    return run;
  };

  const toggleLike = useCallback(
    (postId: ID, wantOn?: boolean) => {
      learnedTip('double-tap');
      const me = requireUser();
      const now = stateRef.current.posts.find((p) => p.id === postId);
      const key = `like:${postId}`;
      const was = intended(key, !!now && now.likedBy.includes(me));
      const liking = wantOn ?? !was;
      asked.current.set(key, { on: liking, at: Date.now() });
      // The buzz answers the tap itself. Inside the update it waited for
      // React to get round to redrawing the whole feed, which read as lag.
      if (now) liking ? haptics.reward() : haptics.untap();
      if (live(me, postId) && now) {
        saveSwitch(key, me, was, liking, async () => (await onceUp(postId, me)) && remote.setLike(postId, me, liking), (has) => {
          asked.current.delete(key);
          setState((prev) => ({ ...prev, posts: prev.posts.map((p) => (p.id === postId ? { ...p, likedBy: withOrWithout(p.likedBy, me, has) } : p)) }));
        });
      }
      setState((prev) => {
        const post = prev.posts.find((p) => p.id === postId);
        // Set to what was asked, never flipped: two taps queued before a redraw end where the last one said.
        if (!post || post.likedBy.includes(me) === liking) return prev;
        const next: AppState = {
          ...prev,
          posts: prev.posts.map((p) => (p.id === postId ? { ...p, likedBy: withOrWithout(p.likedBy, me, liking) } : p)),
        };
        // Only the like fires a notification; taking it back should not.
        return liking
          ? withNotification(next, {
              userId: post.authorId,
              actorId: me,
              kind: 'like',
              targetId: post.id,
              targetKind: 'post',
              preview: snippet(post.body),
            })
          : next;
      });
    },
    [requireUser],
  );

  // Each picked file on its way up, and the post it belongs to. A second
  // Share of the same file while the first is still going (a tap that got
  // through twice, a second Create box) is that same post, never a new one.
  const sending = useRef(new Map<string, ID>());
  // Posts going up from this phone, by id, from Share until they land or fail (outgoingPost).
  const outgoing = useRef(new Map<ID, Post>());
  const outgoingPost = useCallback((postId: ID): Post | undefined => outgoing.current.get(postId), []);
  // Posts with nothing to send first, on the screen while they are still being saved: an edit follows that save (true once
  // it reached the server). Sent at once it changed nothing there, and the save then put the first words up (sweep Dec 29).
  const postSaves = useRef(new Map<ID, Promise<boolean>>());

  mySessionPosts.current = loadMySessionPosts;
  /**
   * Posts that did not go up, as they were shared, for "Try again" on the strip (retryPost): the photos and clips stay
   * where they are on the phone, only their addresses are held. `saving`: its files did go up and only the save failed, so
   * the post here already points at them. `cleared`: the files a failed try had sent, being taken down again. Only for this
   * run of the app, and only for the account that shared them: gone once sent, closed, signed out or switched from.
   */
  const keptPosts = useRef(new Map<ID, { me: ID; post: Post; options?: SendOptions; saving: boolean; cleared: Promise<unknown> }>());
  const dropKeptPost = useCallback((postId: ID) => { if (keptPosts.current.delete(postId)) cancelUpload(postId); }, []);
  // Closed on the strip: nothing of it is kept.
  useEffect(() => subscribeUploads(() => { for (const id of [...keptPosts.current.keys()]) if (!waitingToRetry(id)) keptPosts.current.delete(id); }), []);
  useEffect(() => {
    for (const [id, kept] of [...keptPosts.current]) if (kept.me !== state.currentUserId) dropKeptPost(id);
  }, [state.currentUserId, dropKeptPost]);
  useEffect(() => () => { for (const id of [...keptPosts.current.keys()]) dropKeptPost(id); }, [dropKeptPost]); // eslint-disable-line react-hooks/exhaustive-deps

  /**
   * Puts one post up: its files, then its row, then onto the screens. `again`: one that failed, tried again from the strip.
   */
  const sendPost = useCallback((me: ID, post: Post, options?: SendOptions, again?: { after: Promise<unknown> }) => {
    const source = [post.videoUrl, post.imageUrl].find((uri) => isLocalMedia(uri));
    // A session that logged itself, posted now: your post stands for it, and the server's post of it
    // steps aside (the server hides it too, migration 193). Only once yours is there to take its place:
    // with photos to send first, the old card stays up until they have landed (it used to go at Share, and
    // stay gone when the upload failed, as if adding the photo had deleted the session).
    const isAuto = (p: Post) => !!post.session && isOwnAutoPostOf(p, me, post.session.activityId, post.session.sessionId);
    const withoutAuto = (posts: Post[]) => (posts.some(isAuto) ? posts.filter((p) => !isAuto(p)) : posts);
    const postsWere = stateRef.current.posts;
    const celebration = {
      userId: me, targetId: post.id, targetKind: 'post' as const, preview: snippet(post.body || (post.kind === 'clip' ? 'Clip' : 'Post')),
      title: post.kind === 'clip' ? 'Clip posted' : 'Posted',
      // (Discover in the Feed's place on the iPhone, DISCOVER: it is there, or, a session with no photo or clip, in
      // Community's activity. A tap on the note opens the post itself.)
      body: post.groupId ? 'It is in the group’s feed.'
        : DISCOVER ? (sessionOnly(post) ? 'It is live in Community.' : post.kind === 'clip' ? 'It is in Discover and on your profile.' : 'It is live in Discover.')
          : post.kind === 'clip' ? 'It is in the feed and on your profile.' : 'It is live in the feed.',
      href: popUp.posted(post.id), icon: post.kind === 'clip' ? 'play' : 'checkmark',
    };
    // A carousel's later photos are sent after the cover, each its own file.
    const extraPhotos = (post.imageUrls ?? []).slice(1);
    // (One tried again goes the same way, files or not: on the strip, and into the lists once it has landed.)
    // A mixed carousel's videos (Dec 22), one per page ('' for a photo), each sent after the pictures.
    const slideVideos = post.slideVideos ?? [];
    const uploading = !!again || live(me) && (isLocalMedia(post.imageUrl) || isLocalMedia(post.videoUrl) || isLocalMedia(post.thumbnailUrl) || extraPhotos.some((uri) => isLocalMedia(uri)) || slideVideos.some((uri) => !!uri && isLocalMedia(uri)));
    const label = post.body ? snippet(post.body, 60) : post.kind === 'clip' ? 'Your clip' : 'Your post';
    // Everyone tagged hears about it.
    const tell = (state: AppState) => (post.taggedUserIds ?? []).reduce(
      (acc, id) => withNotification(acc, { userId: id, actorId: me, kind: 'tag', targetId: post.id, targetKind: 'post', preview: snippet(post.body || 'a post') }),
      state,
    );
    const tellAll = (state: AppState) => notifyMentions(tell(state), post.body, me, post.id, 'post');
    if (uploading) {
      // The strip across the top counts the upload up. The post is not in
      // the store, or the feed, until it has actually landed (a like or a
      // comment before then would have nothing to attach to); then it goes
      // to the very top of Home, playing from the internet, never from the
      // file still being shrunk and sent here.
      startUpload(post.id, label, post.thumbnailUrl ?? post.imageUrl, post.tags);
      if (source) sending.current.set(source, post.id);
      outgoing.current.set(post.id, post);
    } else {
      if (post.videoUrl || post.imageUrl) simulateUpload(post.id, label, post.thumbnailUrl ?? post.imageUrl, post.tags);
      setState((prev) => tellAll(celebratePosted({ ...prev, posts: [post, ...withoutAuto(prev.posts)] }, { ...celebration, quiet: !!(post.videoUrl || post.imageUrl) || !!options?.quiet })));
      // Nothing to send first (words only, or media already online): it is at the top of Home straight away.
      requestFeedRefresh(`p:${post.id}`);
      // But "Posted" (whenLanded, the Share session screen) waits for the save.
      if (live(me)) startSaving(post.id);
    }
    if (live(me)) {
      // Every file this post has put on the shelf so far, and whether the
      // save itself has started: a post that fails before then takes its
      // files back down, so a carousel that stops at photo 6 does not leave
      // five photos using up today's upload limit (review, Oct 15).
      const sentFiles: string[] = [];
      // On its way until it lands: a refresh meanwhile does not take a post with no files off (store/sinceLoad).
      const over = doing.current.start(`add:${post.id}`);
      let saving = false;
      // The post with its files up, once they are: what a second try sends if only the save failed.
      let ready: Post | null = null;
      let landed = false;
      const send: typeof uploadMedia = async (...args) => {
        const url = await uploadMedia(...args);
        sentFiles.push(url);
        const small = args[4]?.smallCover ? smallCoverOf(url) : undefined;
        if (small) sentFiles.push(small);
        return url;
      };
      const sent = (async () => {
        try {
          // Tried again: what the last try had sent comes down first, so it does not count twice towards today's uploads.
          if (again) await again.after.catch(() => undefined);
          // Media picked on the device goes up first so the row points at the
          // bucket. The video is nearly all of the bytes, so it owns nearly
          // all of the bar; the cover picture gets the last sliver.
          const local = [isLocalMedia(post.imageUrl), isLocalMedia(post.videoUrl), isLocalMedia(post.thumbnailUrl) && post.thumbnailUrl !== post.imageUrl];
          // A carousel's other photos weigh the same as the cover, so the bar
          // moves evenly across all of them (they come after slots 0–2).
          const extraLocal = extraPhotos.map((uri) => isLocalMedia(uri));
          // Then its videos, each nearly all of its page's bytes (after the photos' slots).
          const videoLocal = slideVideos.map((uri) => !!uri && isLocalMedia(uri));
          const weights = [local[0] ? 0.85 : 0, local[1] ? 0.9 : 0, local[2] ? 0.1 : 0, ...extraLocal.map((l) => (l ? 0.85 : 0)), ...videoLocal.map((l) => (l ? 3 : 0))];
          const total = weights.reduce((a, b) => a + b, 0) || 1;
          const before = (i: number) => weights.slice(0, i).reduce((a, b) => a + b, 0) / total;
          const report = (i: number) => (f: number) => setUploadProgress(post.id, before(i) + (weights[i] / total) * f);
          // Whichever picture is the cover also gets a small copy for grid tiles (see smallCover.ts).
          const photoIsCover = !post.thumbnailUrl || post.thumbnailUrl === post.imageUrl;
          const imageUrl = local[0] ? await send(me, post.imageUrl!, 'photo', report(0), { smallCover: photoIsCover }) : post.imageUrl;
          const videoUrl = local[1] ? await send(me, post.videoUrl!, 'video', report(1)) : post.videoUrl;
          const thumbnailUrl = post.thumbnailUrl === post.imageUrl ? imageUrl
            : local[2] ? await send(me, post.thumbnailUrl!, 'photo', report(2), { smallCover: true }) : post.thumbnailUrl;
          // Then the carousel's other photos, in order, without the small grid
          // copy (only the cover is ever a tile). Any one that fails throws,
          // so the post fails whole: never half a carousel going up quietly.
          const extraHosted: string[] = [];
          for (let k = 0; k < extraPhotos.length; k += 1) {
            extraHosted.push(extraLocal[k] ? await send(me, extraPhotos[k], 'photo', report(3 + k)) : extraPhotos[k]);
          }
          // The carousel's videos, in order; any one that fails throws, so the post fails whole, as a photo does.
          const videosHosted: string[] = [];
          for (let k = 0; k < slideVideos.length; k += 1) {
            videosHosted.push(videoLocal[k] ? await send(me, slideVideos[k], 'video', report(3 + extraPhotos.length + k)) : slideVideos[k]);
          }
          // Last, so it can never take the day's last upload from the post itself; without it the post goes up all the same.
          let firstFrameUrl = post.firstFrameUrl;
          if (!firstFrameUrl && options?.firstFrameAt !== undefined && post.videoUrl) {
            await noteStep('sending the clip’s first frame');
            firstFrameUrl = await uploadFirstFrame(me, post.videoUrl, options.firstFrameAt);
            if (firstFrameUrl) sentFiles.push(firstFrameUrl);
          }
          let hosted: Post = { ...post, imageUrl, videoUrl, thumbnailUrl, firstFrameUrl, ...(post.imageUrls && imageUrl && videosHosted.some(Boolean)
            // Mixed: each page keeps its own still and video, in the order picked.
            ? carouselWithVideos([imageUrl, ...extraHosted].map((picture, k) => ({ picture, video: videosHosted[k] || undefined })))
            : { imageUrls: post.imageUrls ? carouselFor(imageUrl, extraHosted.length ? [imageUrl, ...extraHosted] : undefined) : undefined, slideVideos: undefined }) };
          // Saved under the id made on this phone when Share was tapped:
          // sent twice, it is still one post (see remote.insertPost).
          await noteStep('saving the post');
          saving = true;
          ready = hosted;
          const dropped = await remote.insertPost(hosted);
          landed = true;
          // A refresh that read the server before this does not bring the session's old card back beside it (store/sinceLoad).
          for (const p of stateRef.current.posts) if (isAuto(p)) doing.current.start(`gone:${p.id}`)(true);
          for (const p of postsWere) if (isAuto(p)) doing.current.start(`gone:${p.id}`)(true);
          // The database has no photos list yet (migration 159 not run): it
          // went up with its cover, and the poster is told rather than
          // finding the other photos missing later.
          // No place for the videos yet (migration 256 not run): the post went up as its stills, and says so.
          if (hosted.slideVideos && (dropped.includes('slide_videos') || dropped.includes('image_urls'))) {
            hosted = { ...hosted, slideVideos: undefined };
            if (!dropped.includes('image_urls')) toast.show({ title: 'Posted with stills for the videos', body: 'The videos in it couldn’t be added this time.', icon: 'alert', href: popUp.posted(post.id) });
          }
          if (hosted.imageUrls && dropped.includes('image_urls')) {
            hosted = { ...hosted, imageUrls: undefined };
            toast.show({ title: 'Posted with the first photo only', body: 'The other photos couldn’t be added this time.', icon: 'alert', href: popUp.posted(post.id) });
          }
          // No place for it on this server yet: its picture comes down again, and this phone shows what everyone else will.
          if (hosted.firstFrameUrl && dropped.includes('first_frame_url')) {
            void remote.removeMedia(me, [hosted.firstFrameUrl]);
            hosted = { ...hosted, firstFrameUrl: undefined };
          }
          // Kept in the note a few seconds more: Home rebuilds its pages around the new post now.
          void noteStep(POST_LANDED_STEP);
          if (uploading) {
            // Landed: into the store, and to the very top of Home.
            finishUpload(post.id);
            setState((prev) => tellAll(celebratePosted({ ...prev, posts: [hosted, ...withoutAuto(prev.posts).filter((p) => p.id !== post.id)] }, { ...celebration, quiet: true })));
            requestFeedRefresh(`p:${post.id}`);
          } else {
            setState((prev) => ({ ...prev, posts: prev.posts.map((p) => (p.id === post.id ? { ...p, imageUrl, videoUrl, thumbnailUrl, firstFrameUrl: hosted.firstFrameUrl, imageUrls: hosted.imageUrls, slideVideos: hosted.slideVideos } : p)) }));
          }
        } catch (error) {
          console.warn('[remote] post did not land', error);
          void reportError(error, { where: uploading ? 'post upload' : 'post save' });
          const failure = postFailure(error);
          // Its files come back down, best effort. Not once the save was sent:
          // the post may have landed even though no answer came back.
          const cleared = !saving && sentFiles.length ? remote.removeMedia(me, sentFiles) : Promise.resolve();
          // Kept as it was shared, to try again from the strip: not when trying again would fail the same way, not for
          // another account, and not when the phone has cleared its photo or clip away meanwhile.
          const tried = saving && ready ? ready : post;
          // (Edited meanwhile: as it says now, not as it was shared.)
          const now = stateRef.current.posts.find((p) => p.id === post.id);
          const resend: Post = now ? { ...tried, body: now.body, tags: now.tags, taggedUserIds: now.taggedUserIds, location: now.location, court: now.court, session: now.session, featureOk: now.featureOk } : tried;
          const here = failure.retry && await filesStillHere(postFiles(resend));
          // (Deleted while it was being saved: not kept, and nothing said.)
          const deleted = doing.current.open('gone').has(post.id);
          const keep = here && !deleted && stateRef.current.currentUserId === me;
          const reason = failure.retry && !here ? 'Its photo or clip is no longer on this phone. Share it again.' : failure.reason;
          // The post never reached the server; leaving it in the feed would
          // show something nobody else can see.
          // (The card it took the place of comes back: the server still has that one. And its own "Posted" leaves the bell.)
          setState((prev) => {
            const posts = prev.posts.filter((p) => p.id !== post.id);
            if (uploading) return { ...prev, posts };
            return {
              ...prev, posts: prev.currentUserId === me ? putBackPosts(posts, postsWere, postsWere.filter(isAuto)) : posts,
              notifications: prev.notifications.filter((n) => !(n.targetId === post.id && n.actorId === me)),
            };
          });
          if (keep) keptPosts.current.set(post.id, { me, post: resend, options, saving: tried !== post, cleared });
          if (uploading) finishUpload(post.id, false, reason, keep);
          else if (keep) showFailed(post.id, label, reason, post.tags);
          else if (!deleted) toast.show({ title: 'Couldn’t post', body: reason, icon: 'alert' });
          haptics.reject();
        } finally {
          over(landed);
          endSaving(post.id, landed);
          if (source && sending.current.get(source) === post.id) sending.current.delete(source);
          // Landed (it is in the store now) or failed: in the same moment as either, so a page never sees it in neither place.
          outgoing.current.delete(post.id);
          // Cleared a few seconds on. With something else still going up (another post, an Instant, a coach
          // question's clip: their own steps stay), this post's own label is not left as if it were what was
          // lost (Nov 3 sweep: "A post was lost ... during: post saved" with a coach clip going up).
          setTimeout(() => {
            if (!anyUploading()) void noteStep('');
            else void replaceStep(POST_LANDED_STEP, 'a post saved; another upload still going up');
          }, 5000);
        }
        return landed;
      })();
      if (!uploading) {
        const saved = sent.catch(() => false);
        postSaves.current.set(post.id, saved);
        void saved.then(() => { postSaves.current.delete(post.id); });
      }
    } else if (options?.firstFrameAt !== undefined && post.videoUrl) {
      // The demo has no shelf to send it to: the frame as cut on this device.
      void framesAt(post.videoUrl, [options.firstFrameAt], 1080).then((got) => {
        const firstFrameUrl = got[0]?.uri;
        if (firstFrameUrl) setState((prev) => ({ ...prev, posts: prev.posts.map((p) => (p.id === post.id ? { ...p, firstFrameUrl } : p)) }));
      }).catch(() => undefined);
    }
  }, []);
  const retryPost = useCallback((postId: ID) => {
    const kept = keptPosts.current.get(postId);
    if (!kept || kept.me !== stateRef.current.currentUserId) return;
    keptPosts.current.delete(postId);
    haptics.commit();
    const now = stateRef.current;
    // The same post under the same id, so it can never be there twice (remote.insertPost). One that never reached the
    // server is dated now, when it really goes up.
    const post: Post = kept.saving ? kept.post : {
      ...kept.post, createdAt: new Date().toISOString(),
      isFirst: !now.posts.some((p) => p.authorId === kept.me && !p.autoLogged && (p.isFirst || !p.archived)) || undefined,
    };
    sendPost(kept.me, post, kept.options, { after: kept.cleared });
  }, [sendPost]);
  const addPost = useCallback(
    ({ firstFrameAt, ...input }: NewPostInput, options?: { quiet?: boolean }): ID => {
      const me = requireUser();
      const source = [input.videoUrl, input.imageUrl].find((uri) => isLocalMedia(uri));
      const already = source ? sending.current.get(source) : undefined;
      if (already) return already;
      haptics.commit();
      const now = stateRef.current;
      const tagged = input.taggedUserIds?.length ? taggable(now, input.taggedUserIds) : undefined;
      const post: Post = {
        id: nextId('p'),
        authorId: me,
        createdAt: new Date().toISOString(),
        likedBy: [],
        commentIds: [],
        ...input,
        taggedUserIds: tagged?.length ? tagged : undefined,
        // Two to ten photos, cover first, or none at all (a list of one is just the cover).
        ...(input.videoUrl ? { imageUrls: undefined, slideVideos: undefined }
          : input.slideVideos?.some(Boolean) && input.imageUrls && input.imageUrls.length === input.slideVideos.length && input.imageUrls[0] === input.imageUrl
            // Photos and videos (Dec 22): pictures and videos moved together, so each video stays with its still.
            ? carouselWithVideos(input.imageUrls.map((picture, i) => ({ picture, video: input.slideVideos?.[i] || undefined })))
            : { imageUrls: carouselFor(input.imageUrl, input.imageUrls), slideVideos: undefined }),
        // Who accepted a tag on the session shows straight away; the server works it out again and keeps its own (migration 62).
        session: withOnNewPost(input.session, me, now.sessions, now.sessionTags, now.users),
        // The server marks it too; this shows the tag before the round trip. A post the server made for
        // a session that logged itself never counts (migration 193).
        isFirst: !stateRef.current.posts.some((p) => p.authorId === me && !p.autoLogged && (p.isFirst || !p.archived)) || undefined,
      };
      // Shared again by hand instead (the same photo, or the same session): the one that failed is let go, so there are never two.
      for (const [id, kept] of [...keptPosts.current]) {
        const of = kept.post.session;
        if ((source && postFiles(kept.post).includes(source)) || (!!of?.activityId && of.activityId === post.session?.activityId) || (!!of?.sessionId && of.sessionId === post.session?.sessionId)) dropKeptPost(id);
      }
      sendPost(me, post, firstFrameAt === undefined ? options : { ...options, firstFrameAt });
      return post.id;
    },
    [requireUser, sendPost, dropKeptPost],
  );

  /**
   * Gone for good: the post, its comments, likes and saves. Only the author
   * can. If the server does not take it (no connection), it comes back and
   * says so, rather than looking deleted here while everyone else still sees it.
   */
  const deletePost = useCallback((postId: ID) => {
    const me = requireUser();
    const was = stateRef.current;
    const post = was.posts.find((p) => p.id === postId);
    if (!post || post.authorId !== me) return;
    haptics.commit();
    const at = was.posts.indexOf(post);
    const itsComments = was.comments.filter((c) => c.postId === postId);
    const wasSaved = was.saved.postIds.includes(postId);
    setState((prev) => ({
      ...prev,
      posts: prev.posts.filter((p) => p.id !== postId),
      comments: prev.comments.filter((c) => c.postId !== postId),
      saved: { ...prev.saved, postIds: prev.saved.postIds.filter((id) => id !== postId) },
    }));
    if (!live(me, postId)) return;
    // Only just shared and still being saved: the delete follows that save, or it finds nothing and the post is up after it.
    const up = postSaves.current.get(postId);
    void doing.current.follow(`gone:${postId}`, up ? up.then((saved) => !saved || remote.deletePost(postId)) : remote.deletePost(postId)).then((ok) => {
      if (stateRef.current.currentUserId !== me) return;
      if (ok) {
        // Your post of a session that logged itself: the server's own card for it is back now (migration 193), so it is
        // read again rather than the session looking deleted too.
        if (post.session && !post.autoLogged && (post.session.activityId || post.session.sessionId)) void mySessionPosts.current?.();
        return;
      }
      setState((prev) => {
        if (prev.posts.some((p) => p.id === postId)) return prev;
        const posts = [...prev.posts];
        posts.splice(Math.min(at, posts.length), 0, post);
        const have = new Set(prev.comments.map((c) => c.id));
        return {
          ...prev,
          posts,
          comments: [...prev.comments, ...itsComments.filter((c) => !have.has(c.id))],
          saved: wasSaved && !prev.saved.postIds.includes(postId) ? { ...prev.saved, postIds: [postId, ...prev.saved.postIds] } : prev.saved,
        };
      });
      showToast({ title: 'Couldn’t delete your post', body: 'Check your connection and try again.', icon: 'alert-circle-outline' });
    });
  }, [requireUser]);

  const toggleArchivePost = useCallback((postId: ID, quiet?: boolean) => {
    const me = requireUser();
    haptics.commit();
    const post = stateRef.current.posts.find((p) => p.id === postId);
    const archiving = !post?.archived;
    if (live(me, postId) && post?.authorId === me) {
      // (A post still being saved for the first time is waited for, as Delete and Edit do: until then there is nothing on
      // the server to archive. One that did not go up has its own note.)
      let up = true;
      saveSwitch(`archive:${postId}`, me, !archiving, archiving, async () => { up = await onceUp(postId, me); return up && remote.setPostArchived(postId, archiving); }, (has) => {
        // It didn't go through: back to what the server has, and said.
        setState((prev) => ({ ...prev, posts: prev.posts.map((p) => (p.id === postId ? { ...p, archived: has } : p)) }));
        if (up) showToast({ title: archiving ? 'Couldn’t archive your post' : 'Couldn’t unarchive your post', body: 'Check your connection and try again.', icon: 'alert-circle-outline' });
      });
    }
    setState((prev) => ({
      ...prev,
      posts: prev.posts.map((p) => (p.id === postId && p.authorId === me ? { ...p, archived: archiving } : p)),
    }));
    if (quiet || post?.authorId !== me) return;
    // Its group, if you are in it still: once you left, it is in nobody's feed, whatever it said (sweep Dec 30).
    const inGroup = stateRef.current.feedGroups.some((g) => g.id === post.groupId);
    offerUndo(
      // (One shared to a group only was never on your profile: it is back where it was, sweep Dec 29.)
      archiving ? 'Archived' : !post.groupId ? 'Back on your profile' : inGroup ? 'Back in the group’s feed' : 'Unarchived',
      () => { const p = stateRef.current.posts.find((x) => x.id === postId); return !!p && !!p.archived === archiving; },
      () => toggleArchivePost(postId, true),
      { body: archiving ? 'Only you can see it now' : undefined, icon: 'archive-outline' },
    );
  }, [requireUser]);

  const togglePinPost = useCallback((postId: ID, quiet?: boolean) => {
    const me = requireUser();
    haptics.commit();
    const post = stateRef.current.posts.find((p) => p.id === postId);
    const pinning = !post?.pinned;
    if (live(me, postId) && post?.authorId === me) {
      // (Once it is up, as Archive.)
      let up = true;
      saveSwitch(`pin:${postId}`, me, !pinning, pinning, async () => { up = await onceUp(postId, me); return up && remote.setPostPinned(postId, pinning); }, (has) => {
        setState((prev) => ({ ...prev, posts: prev.posts.map((p) => (p.id === postId ? { ...p, pinned: has } : p)) }));
        if (up) showToast({ title: pinning ? 'Couldn’t pin your post' : 'Couldn’t unpin your post', body: 'Check your connection and try again.', icon: 'alert-circle-outline' });
      });
    }
    setState((prev) => ({
      ...prev,
      posts: prev.posts.map((p) => (p.id === postId && p.authorId === me ? { ...p, pinned: pinning } : p)),
    }));
    if (quiet || post?.authorId !== me) return;
    offerUndo(
      pinning ? 'Pinned to your profile' : 'Unpinned',
      () => { const p = stateRef.current.posts.find((x) => x.id === postId); return !!p && !!p.pinned === pinning; },
      () => togglePinPost(postId, true),
      { icon: 'pin-outline' },
    );
  }, [requireUser]);

  const editPost = useCallback((postId: ID, patch: { body: string; taggedUserIds: ID[]; location?: string; court?: TaggedCourt | null; share?: HealthShareKey[]; featureOk?: boolean }) => {
    const me = requireUser();
    const post = stateRef.current.posts.find((p) => p.id === postId);
    if (!post || post.authorId !== me) return;
    haptics.commit();
    // Someone newly tagged whom the age rule keeps from you is left off (the people it already tagged stay).
    patch = { ...patch, taggedUserIds: taggable(stateRef.current, patch.taggedUserIds, post.taggedUserIds ?? []) };
    const editedAt = new Date().toISOString();
    const tags = hashtagsIn(patch.body);
    const location = patch.location?.trim() || undefined;
    // A court belongs with its name: no location, no court.
    const court = location ? patch.court : null;
    // "Share health data" changed (Oct 4, owner): only on a tracker session's
    // post, only when the list really changed. Shown at once from your own
    // tracker while it is held here; the server then writes the numbers from
    // its private copy (migration 72) and its answer replaces these.
    // Since Oct 8 also on a post from your log with calories or heart rate typed into it, read from your log (the server does the same, migration 154).
    const healthWas = post.session;
    const tracker = healthWas?.activityId ? stateRef.current.detectedActivities.find((a) => a.id === healthWas.activityId && a.userId === me) : undefined;
    const typed = !healthWas?.activityId && healthWas?.sessionId ? loggedNumbers(stateRef.current.sessions.find((x) => x.id === healthWas.sessionId && x.userId === me)) : undefined;
    const healthNow = healthWas && (healthWas.activityId || typed) && patch.share && !sameShare(postShare(healthWas), patch.share) ? reshare(healthWas, patch.share, tracker ?? typed) : undefined;
    // Only just shared and still being saved: every change below follows that save (editInTurn).
    const up = postSaves.current.get(postId);
    // "Let CourtSide feature this on its Instagram" switched after posting
    // (Oct 5, owner): only on a post that can be featured, only when it
    // really changed. Shown at once; the server's answer then counts (it
    // keeps a tracker session's post off), and a switch that did not save
    // goes back, with a toast, so nobody thinks it is off when it is not.
    const featureNow = patch.featureOk !== undefined && canBeFeatured(post) && patch.featureOk !== (post.featureOk !== false) ? patch.featureOk : undefined;
    const saveFeature = () => {
      if (featureNow === undefined) return;
      const shown = (p: Post) => p.featureOk !== false;
      setState((prev) => ({ ...prev, posts: prev.posts.map((p) => (p.id === postId ? { ...p, featureOk: featureNow ? undefined : false } : p)) }));
      if (!live(me, postId)) return;
      const switched = editSetsOff(`feature:${postId}`, !featureNow, featureNow);
      editInTurn(`feature:${postId}`, async () => (up && !(await up) ? featureNow : remote.setPostFeatureOk(postId, featureNow).catch(() => null)), (saved) => saved !== null, (saved) => {
        if (saved !== null) switched.landed(saved);
        const had = saved ?? switched.failed();
        if (saved === featureNow) return;
        // Not if it has been switched again since: that one counts.
        setState((prev) => ({ ...prev, posts: prev.posts.map((p) => (p.id === postId && shown(p) === featureNow ? { ...p, featureOk: had ? undefined : false } : p)) }));
        if (saved === null) showToast({ title: featureNow ? 'Featuring didn’t switch on' : 'Featuring didn’t switch off', body: 'Try again in a moment.', icon: 'alert-circle-outline' });
      }, up);
    };
    // Only the switch changed: saved on its own, and the post is not marked
    // "Edited" (nothing anyone sees on it changed).
    const sameTagged = patch.taggedUserIds.length === (post.taggedUserIds ?? []).length && patch.taggedUserIds.every((id) => (post.taggedUserIds ?? []).includes(id));
    const sameCourt = court === undefined || (court?.id ?? undefined) === post.court?.id;
    // Nothing anyone sees changed (only the switch, or nothing at all): never marked "Edited".
    if (patch.body === post.body && sameTagged && location === (post.location || undefined) && sameCourt && !healthNow) {
      saveFeature();
      return;
    }
    sendingEdit(postId, patch);
    const words = live(me, postId) ? editSetsOff<Pick<Post, 'body' | 'tags' | 'taggedUserIds' | 'location' | 'court' | 'editedAt'>>(postId,
      { body: post.body, tags: post.tags, taggedUserIds: post.taggedUserIds, location: post.location, court: post.court, editedAt: post.editedAt },
      { body: patch.body, tags, taggedUserIds: patch.taggedUserIds.length ? patch.taggedUserIds : undefined, location, court: court === undefined ? post.court : court ?? undefined, editedAt }) : null;
    // (On its way until it lands: a refresh, or a group's page, that read the post before it keeps these words. store/sinceLoad.)
    const wordsOver = words && doing.current.start(`edit:${postId}`);
    if (words) editInTurn(postId, async () => (up && !(await up) ? 'not up' as const : remote.updatePost(postId, { body: patch.body, tags, taggedUserIds: patch.taggedUserIds, location, court, editedAt }).catch(() => 'failed' as const)), (r) => !r, (r) => {
      wordsOver?.(!r);
      if (!r) { words.landed(); return; }
      // (Only where the page shows this very edit; with a newer one on it, that one stays.)
      const had = words.failed();
      // The post itself did not go up: its own strip says so, and has these words for Try again (sendPost).
      if (r === 'not up') return;
      setState((prev) => ({ ...prev, posts: prev.posts.map((p) => (p.id === postId && p.editedAt === editedAt ? { ...p, ...had } : p)) }));
      // Refused for its words (migration 117; that toast says why), or not
      // saved at all: the post goes back to what it said, and Edit opens with what was typed.
      // Edited again since: the newer words are what counts, so nothing is said about these, and Try again never puts
      // them back over the newer ones (sweep Dec 29).
      if (!keepUnsavedEdit(postId, patch) || stateRef.current.currentUserId !== me) return;
      if (r === 'failed') showToast({ title: 'Your changes didn’t save', body: 'Your words are kept. Check your connection.', icon: 'alert-circle-outline', action: { label: 'Try again', onPress: () => { if (stateRef.current.currentUserId === me && !editedSince(postId, patch)) editPost(postId, patch); } } });
      if (r === 'too-many-tagged') showToast({ title: 'Your changes didn’t save', body: 'A post can tag up to 20 people. Take some off and save it again.', icon: 'alert-circle-outline' });
    }, up);
    setState((prev) => {
      const before = prev.posts.find((p) => p.id === postId);
      const newlyTagged = patch.taggedUserIds.filter((id) => !(before?.taggedUserIds ?? []).includes(id));
      const next: AppState = {
        ...prev,
        posts: prev.posts.map((p) => (p.id === postId ? { ...p, body: patch.body, tags, taggedUserIds: patch.taggedUserIds.length ? patch.taggedUserIds : undefined, location, court: court === undefined ? p.court : court ?? undefined, editedAt, ...(healthNow ? { session: healthNow } : {}) } : p)),
      };
      return newlyTagged.reduce((acc, id) => withNotification(acc, { userId: id, actorId: me, kind: 'tag', targetId: postId, targetKind: 'post', preview: snippet(patch.body || 'a post') }), next);
    });
    saveFeature();
    if (!healthNow || !live(me, postId)) return;
    // (In turn, and back to what the server has, as the words above: two changes that both failed left the first one's
    // numbers on the page, sweep Dec 30.)
    const numbers = editSetsOff<Post['session']>(`health:${postId}`, healthWas, healthNow);
    const numbersOver = doing.current.start(`edit:${postId}`);
    // These numbers as this page has them by now: the server's own copy of them, once it has answered. (Sent once more, its
    // second answer was compared with the first ones, and a "no" changed nothing here and said nothing, sweep Dec 30.)
    let onPage: Post['session'] = healthNow;
    editInTurn(`health:${postId}`, async () => (up && !(await up) ? 'not up' as const : remote.setPostHealthShare(postId, healthNow).catch(() => null)), (saved) => !!saved, (saved) => {
      numbersOver(!!saved && saved !== 'not up');
      if (saved && saved !== 'not up') numbers.landed(saved);
      const had = saved && saved !== 'not up' ? saved : numbers.failed();
      if (saved === 'not up') return;
      // The server's numbers, or back to what the post had. Not if it has
      // changed again since (another edit, a refresh): that one counts, and nothing is said of this one.
      const from = onPage;
      const showing = stateRef.current.posts.some((p) => p.id === postId && p.session === from);
      setState((prev) => ({ ...prev, posts: prev.posts.map((p) => (p.id === postId && p.session === from ? { ...p, session: had } : p)) }));
      if (showing) onPage = had;
      if (!saved && showing) showToast({ title: 'Your health numbers didn’t change', body: 'Try again in a moment.', icon: 'alert-circle-outline' });
    }, up);
  }, [requireUser]);

  /**
   * Photos or a clip on your post after it is up (Dec 18, owner: "this should be super super intuitive"): the same post,
   * so its likes, comments and date stay, and it is never posted twice. Files picked here go up first, on the strip
   * across the top ("Adding photos…"), then the post's row is changed, and only then does it change here: what everyone
   * else will see. If anything fails, the post stays as it was and the strip says so. Resolves whether it saved.
   */
  const setPostMedia = useCallback(async (postId: ID, change: PostMediaChange): Promise<boolean> => {
    const me = requireUser();
    const post = stateRef.current.posts.find((p) => p.id === postId);
    if (!post || post.authorId !== me || post.autoLogged || post.removed) return false;
    haptics.commit();
    const next = mediaFields(post, change);
    const put = (fields: PostMediaFields) => setState((prev) => ({ ...prev, posts: prev.posts.map((p) => (p.id === postId ? { ...p, ...fields } : p)) }));
    // The demo: at once, from this device.
    if (!live(me, postId)) { put(next); return true; }
    const photos = change.kind === 'photos' ? change.photos.map((p) => p.uri) : [];
    const local = [...photos, ...(change.kind === 'clip' ? [change.uri, change.cover] : [])].filter((u): u is string => isLocalMedia(u));
    const sentFiles: string[] = [];
    const send = async (uri: string, kind: 'photo' | 'video', at: number, smallCover = false) => {
      const url = await uploadMedia(me, uri, kind, (f) => setUploadProgress(postId, (at + f) / Math.max(1, local.length)), smallCover ? { smallCover: true } : undefined);
      sentFiles.push(url);
      const small = smallCover ? smallCoverOf(url) : undefined;
      if (small) sentFiles.push(small);
      return url;
    };
    if (local.length) startUpload(postId, change.kind === 'clip' ? 'Your clip' : photos.length > 1 ? `${photos.length} photos` : 'Your photo', next.thumbnailUrl ?? next.imageUrl, undefined, 'photos');
    let saving = false;
    try {
      let hosted: PostMediaFields = next;
      let n = 0;
      if (change.kind === 'photos') {
        const urls: string[] = [];
        for (let i = 0; i < photos.length; i += 1) urls.push(isLocalMedia(photos[i]) ? await send(photos[i], 'photo', n++, i === 0) : photos[i]);
        hosted = mediaFields(post, { kind: 'photos', photos: change.photos.map((p, i) => ({ ...p, uri: urls[i] })) });
      } else {
        const videoUrl = isLocalMedia(change.uri) ? await send(change.uri, 'video', n++) : change.uri;
        const cover = change.cover && isLocalMedia(change.cover) ? await send(change.cover, 'photo', n++, true) : change.cover;
        let firstFrameUrl: string | undefined;
        if (change.firstFrameAt !== undefined) {
          firstFrameUrl = await uploadFirstFrame(me, change.uri, change.firstFrameAt);
          if (firstFrameUrl) sentFiles.push(firstFrameUrl);
        }
        hosted = { ...mediaFields(post, { ...change, uri: videoUrl, cover }), firstFrameUrl };
      }
      saving = true;
      if (!(await doing.current.follow(`edit:${postId}`, remote.updatePostMedia(postId, hosted)))) throw new Error('Your post couldn’t be saved. Check your connection and try again.');
      // Saved: what everyone sees now. (Not over a post deleted meanwhile: it is simply not in the list.)
      put(hosted);
      if (local.length) finishUpload(postId);
      return true;
    } catch (error) {
      console.warn('[remote] post media did not save', error);
      void reportError(error, { where: 'post media' });
      // Its new files come back down, best effort; not once the save was sent (it may have landed after all).
      if (!saving && sentFiles.length) void remote.removeMedia(me, sentFiles);
      const { reason } = postFailure(error);
      if (local.length) finishUpload(postId, false, reason);
      else showToast({ title: 'Your post didn’t change', body: reason, icon: 'alert-circle-outline' });
      haptics.reject();
      return false;
    }
  }, [requireUser]);

  const editQuestion = useCallback((questionId: ID, patch: { title: string; body: string }) => {
    const me = requireUser();
    const was = stateRef.current.questions.find((q) => q.id === questionId && q.authorId === me);
    // Saved with nothing changed: left as it is, never marked "Edited".
    if (was && was.title === patch.title && (was.body ?? '') === patch.body) return;
    haptics.commit();
    const tags = hashtagsIn(patch.body);
    setState((prev) => ({
      ...prev,
      questions: prev.questions.map((q) => (q.id === questionId && q.authorId === me ? { ...q, title: patch.title, body: patch.body, tags, editedAt: new Date().toISOString() } : q)),
    }));
    sendingEdit(questionId, patch);
    const editedAt = new Date().toISOString();
    const words = was && live(me, questionId) ? editSetsOff<Pick<Question, 'title' | 'body' | 'tags' | 'editedAt'>>(questionId,
      { title: was.title, body: was.body, tags: was.tags, editedAt: was.editedAt }, { title: patch.title, body: patch.body, tags, editedAt }) : null;
    // Still going up, with its photo or clip: the edit follows that save. Sent at once, it was gone when the upload ended and
    // the thread was saved as it was first written, with no note of it (sweep Dec 29).
    const up = questionSaves.current.get(questionId);
    // (On its way until it lands, as a post's, above.)
    const wordsOver = words && doing.current.start(`edit:${questionId}`);
    if (words) editInTurn(questionId, async () => (up && !(await up) ? 'not up' as const : remote.updateQuestion(questionId, { title: patch.title, body: patch.body, tags, editedAt }).catch(() => 'failed' as const)), (r) => !r, (r) => {
      wordsOver?.(!r);
      if (!r) { words.landed(); return; }
      const had = words.failed();
      // The thread itself did not go up (its own note says so, and "Post again" has these words), or it has been deleted since.
      if (r === 'not up' || questionsDeleted.current.has(questionId)) return;
      setState((prev) => ({ ...prev, questions: prev.questions.map((q) => (q.id === questionId && q.title === patch.title && q.body === patch.body ? { ...q, ...had } : q)) }));
      // Refused for its words (migration 117; the toast says why) or not saved at all: the thread goes back to what it said, and Edit opens with what was typed.
      // (Edited again since: as a post's, above.)
      if (!keepUnsavedEdit(questionId, patch) || stateRef.current.currentUserId !== me) return;
      if (r === 'failed') showToast({ title: 'Your edit didn’t save', body: 'Your words are kept. Check your connection.', icon: 'alert-circle-outline', action: { label: 'Try again', onPress: () => { if (stateRef.current.currentUserId === me && !editedSince(questionId, patch)) editQuestion(questionId, patch); } } });
    }, up);
  }, [requireUser]);
  const acceptAnswer = useCallback((questionId: ID, answerId: ID) => {
    const me = requireUser();
    const question = stateRef.current.questions.find((q) => q.id === questionId);
    if (!question || question.authorId !== me) return;
    const next = question.acceptedAnswerId === answerId ? undefined : answerId;
    haptics.commit();
    setState((prev) => ({ ...prev, questions: prev.questions.map((q) => (q.id === questionId ? { ...q, acceptedAnswerId: next } : q)) }));
    if (live(me, questionId)) void remote.updateQuestion(questionId, { acceptedAnswerId: next ?? null }).catch(() => 'failed' as const).then((r) => {
      if (!r) return;
      // Not saved: back as it was (unless tapped again since), and said, as a coach question's "This answered it" is.
      setState((prev) => ({ ...prev, questions: prev.questions.map((q) => (q.id === questionId && q.acceptedAnswerId === next ? { ...q, acceptedAnswerId: question.acceptedAnswerId } : q)) }));
      if (r === 'failed') showToast({ title: 'That didn’t save. Try again.', icon: 'alert-circle-outline' });
    });
  }, [requireUser]);

  // A caller that reads the store the moment an action resolves (the feed
  // deals its pages straight after a pull) waits here until the new data has
  // actually been drawn, not just handed to React. Capped, so it never hangs.
  const drawWaiters = useRef<{ ready: () => boolean; resolve: () => void }[]>([]);
  useEffect(() => {
    if (!drawWaiters.current.length) return;
    drawWaiters.current = drawWaiters.current.filter((w) => { if (!w.ready()) return true; w.resolve(); return false; });
  }, [state]);
  const drawn = useCallback((ready: () => boolean, most = 2000) => new Promise<void>((resolve) => {
    if (ready()) { resolve(); return; }
    const timer = setTimeout(() => { drawWaiters.current = drawWaiters.current.filter((w) => w !== waiter); resolve(); }, most);
    const waiter = { ready, resolve: () => { clearTimeout(timer); resolve(); } };
    drawWaiters.current.push(waiter);
  }), []);

  const refresh = useCallback(async (opts?: { quiet?: boolean; about?: ID[] }) => {
    // Handed straight to a pull's handler, it may be given something else: only a real { quiet: true } is quiet.
    const quiet = !!opts && typeof opts === 'object' && opts.quiet === true;
    const about = !!opts && typeof opts === 'object' && Array.isArray(opts.about) ? opts.about : [];
    const me = stateRef.current.currentUserId;
    // Any signed-in account fetches, one whose last load failed included: a
    // pull is exactly how someone asks it to try again.
    if (!me || !live(me)) { await new Promise((resolve) => setTimeout(resolve, 500)); return true; }
    const before = stateRef.current.feed;
    void refreshSessionTags();
    void loadLastSeen();
    const light = allHere(me);
    const them = light && about.length ? freshenPeople(about) : undefined;
    if (await (light ? loadLight(me) : loadRemote(me, undefined, true))) {
      await Promise.all([them, drawn(() => stateRef.current.feed !== before)]);
      return true;
    }
    // An open on the saved copy that could not refresh has already said so.
    if (!quiet && (stateRef.current.remoteLoaded || !stateRef.current.snapshotShown)) showToast({ title: 'Can’t refresh right now', body: 'Check your connection, then pull down to try again.', icon: 'cloud-offline-outline' });
    return false;
  }, [loadRemote, loadLight, drawn, refreshSessionTags, loadLastSeen]);

  /** "Yes, these were tennis" (migration 193): the server logs them; the sessions and their posts come back with a fresh load. */
  const confirmUnsureTennis = useCallback(async (): Promise<{ logged: number; learned: boolean } | null> => {
    const me = stateRef.current.currentUserId;
    const waiting = stateRef.current.detectedActivities.filter((a) => a.userId === me && a.unsure && a.status === 'new');
    if (!me || !waiting.length) return null;
    haptics.commit();
    if (!live(me)) {
      // The demo: each one logged as practice here, as the server would.
      const made = waiting.map((a, i): PracticeSession => ({ id: `${nextId('s')}-${i}`, userId: me, day: activityDay(a), minutes: a.minutes, kind: 'practice', activityId: a.id, autoLogged: true, trackerMinutes: null, createdAt: new Date().toISOString() }));
      setState((prev) => ({
        ...prev,
        sessions: [...made, ...prev.sessions],
        detectedActivities: prev.detectedActivities.map((a) => { const s = made.find((x) => x.activityId === a.id); return s ? { ...a, status: 'logged', sessionId: s.id } : a; }),
      }));
      return { logged: made.length, learned: made.length >= 2 };
    }
    try {
      const r = await remote.logUnsureTennis();
      if (r === 'missing') return null;
      void refresh({ quiet: true });
      return r;
    } catch {
      return null;
    }
  }, [refresh]);

  const addStory = useCallback(
    (input: NewStoryInput): ID => {
      const me = requireUser();
      haptics.commit();
      const createdAt = new Date().toISOString();
      const story: Story = {
        id: nextId('s'),
        authorId: me,
        createdAt,
        expiresAt: new Date(Date.now() + 24 * 3_600_000).toISOString(),
        viewedBy: [],
        likedBy: [],
        commentIds: [],
        ...input,
      };
      const celebration = {
        userId: me, targetId: story.id, targetKind: 'post' as const, preview: `Instant${story.caption ? ` · ${snippet(story.caption, 60)}` : ''}`,
        title: 'Instant posted', body: 'Up for 24 hours, then kept in your archive.',
        href: popUp.instantPosted(story.id), icon: 'camera' as const,
      };
      if (!live(me)) {
        setState((prev) => celebratePosted({ ...prev, stories: [story, ...prev.stories] }, celebration));
        requestFeedRefresh(`h:${story.id}`);
        return story.id;
      }
      // The hit is not in the store, or the feed, until it has landed: the
      // strip across the top counts the upload up, and a failure says so
      // instead of leaving a hit only this phone can see. Once it lands it
      // goes to the very top of Home.
      startUpload(story.id, 'Posting Instant', story.thumbnailUrl ?? story.imageUrl, undefined, 'instant');
      (async () => {
        try {
          const local = [isLocalMedia(story.imageUrl), isLocalMedia(story.videoUrl), isLocalMedia(story.thumbnailUrl) && story.thumbnailUrl !== story.imageUrl];
          const weights = [local[0] ? 0.85 : 0, local[1] ? 0.9 : 0, local[2] ? 0.1 : 0];
          const total = weights.reduce((a, b) => a + b, 0) || 1;
          let done = 0;
          const report = (i: number) => (fraction: number) => setUploadProgress(story.id, (done + weights[i] * fraction) / total);
          // The cover gets a small copy too, for the archive's grid.
          const photoIsCover = !story.thumbnailUrl || story.thumbnailUrl === story.imageUrl;
          const imageUrl = local[0] ? await uploadMedia(me, story.imageUrl!, 'photo', report(0), { smallCover: photoIsCover }) : story.imageUrl;
          done += weights[0];
          const videoUrl = local[1] ? await uploadMedia(me, story.videoUrl!, 'video', report(1)) : story.videoUrl;
          done += weights[1];
          const thumbnailUrl = story.thumbnailUrl === story.imageUrl ? imageUrl
            : local[2] ? await uploadMedia(me, story.thumbnailUrl!, 'photo', report(2), { smallCover: true }) : story.thumbnailUrl;
          const hosted = { ...story, imageUrl, videoUrl, thumbnailUrl };
          await remote.insertStory(hosted);
          finishUpload(story.id);
          setState((prev) => celebratePosted({ ...prev, stories: [hosted, ...prev.stories.filter((st) => st.id !== story.id)] }, { ...celebration, quiet: true }));
          requestFeedRefresh(`h:${story.id}`);
        } catch (error) {
          console.warn('[remote] hit did not land', error);
          void reportError(error, { where: 'instant upload' });
          finishUpload(story.id, false, postFailure(error).reason);
          haptics.reject();
        }
      })();
      return story.id;
    },
    [requireUser],
  );

  const toggleArchiveStory = useCallback((storyId: ID, quiet?: boolean) => {
    const me = requireUser();
    haptics.commit();
    const story = stateRef.current.stories.find((st) => st.id === storyId);
    const archiving = !story?.archived;
    if (live(me, storyId) && story?.authorId === me) {
      void remote.setStoryArchived(storyId, archiving).then((ok) => {
        if (ok || stateRef.current.currentUserId !== me) return;
        // It didn't go through: back as it was (unless it has changed again since), and said, as a post's archive does.
        setState((prev) => ({ ...prev, stories: prev.stories.map((st) => (st.id === storyId && !!st.archived === archiving ? { ...st, archived: !archiving } : st)) }));
        showToast({ title: archiving ? 'Couldn’t archive your Instant' : 'Couldn’t unarchive your Instant', body: 'Check your connection and try again.', icon: 'alert-circle-outline' });
      });
    }
    setState((prev) => ({
      ...prev,
      stories: prev.stories.map((s) => (s.id === storyId && s.authorId === me ? { ...s, archived: archiving } : s)),
    }));
    if (quiet || story?.authorId !== me) return;
    offerUndo(
      archiving ? 'Archived' : 'Unarchived',
      () => { const st = stateRef.current.stories.find((x) => x.id === storyId); return !!st && !!st.archived === archiving; },
      () => toggleArchiveStory(storyId, true),
      { icon: 'archive-outline' },
    );
  }, [requireUser]);

  const markStoryViewed = useCallback((storyId: ID) => {
    const me = stateRef.current.currentUserId;
    const story = stateRef.current.stories.find((st) => st.id === storyId);
    if (live(me, storyId) && story && !story.viewedBy.includes(me!)) remote.recordStoryView(storyId, me!);
    // Background work, like a like: this lands as the feed turns a page, and
    // done at once it redrew every screen in the middle of the swipe.
    startTransition(() => setState((prev) => {
      const me = prev.currentUserId;
      const story = prev.stories.find((s) => s.id === storyId);
      if (!me || !story || story.viewedBy.includes(me)) return prev;
      return { ...prev, stories: prev.stories.map((s) => (s.id === storyId ? { ...s, viewedBy: [...s.viewedBy, me] } : s)) };
    }));
  }, []);

  const toggleLikeStory = useCallback(
    (storyId: ID) => {
      const me = requireUser();
      const now = stateRef.current.stories.find((st) => st.id === storyId);
      // Same as toggleLike: decided from the last tap, not the last redraw,
      // written in tap order, and set (never flipped) in the update.
      const key = `hit:${storyId}`;
      const was = intended(key, !!now && now.likedBy.includes(me));
      const liking = !was;
      asked.current.set(key, { on: liking, at: Date.now() });
      if (now) liking ? haptics.reward() : haptics.untap();
      if (live(me, storyId) && now) {
        saveSwitch(key, me, was, liking, () => remote.setStoryLike(storyId, me, liking), (has) => {
          asked.current.delete(key);
          setState((prev) => ({ ...prev, stories: prev.stories.map((st) => (st.id === storyId ? { ...st, likedBy: withOrWithout(st.likedBy, me, has) } : st)) }));
        });
      }
      setState((prev) => {
        const story = prev.stories.find((st) => st.id === storyId);
        if (!story || story.likedBy.includes(me) === liking) return prev;
        const next: AppState = {
          ...prev,
          stories: prev.stories.map((st) => (st.id === storyId ? { ...st, likedBy: withOrWithout(st.likedBy, me, liking) } : st)),
        };
        return liking && story.authorId !== me
          ? withNotification(next, { userId: story.authorId, actorId: me, kind: 'like', targetId: story.id, targetKind: 'hit', preview: story.caption ? snippet(story.caption) : undefined })
          : next;
      });
    },
    [requireUser],
  );

  const toggleLikeComment = useCallback(
    (commentId: ID) => {
      const me = requireUser();
      const comment = stateRef.current.comments.find((c) => c.id === commentId);
      if (!comment) return;
      // Two taps before a redraw used to both read "not liked" and add me twice (+2).
      const key = `clike:${commentId}`;
      const liking = !intended(key, comment.likedBy.includes(me));
      asked.current.set(key, { on: liking, at: Date.now() });
      liking ? haptics.reward() : haptics.untap();
      if (live(me, commentId)) {
        const onHit = stateRef.current.stories.some((st) => st.id === comment.postId);
        saveSwitch(key, me, !liking, liking, () => remote.setCommentLike(commentId, me, liking, onHit), (has) => {
          asked.current.delete(key);
          setState((prev) => ({ ...prev, comments: prev.comments.map((c) => (c.id === commentId ? { ...c, likedBy: withOrWithout(c.likedBy, me, has) } : c)) }));
        });
      }
      setState((prev) => {
        const c0 = prev.comments.find((c) => c.id === commentId);
        if (!c0 || c0.likedBy.includes(me) === liking) return prev;
        const next: AppState = {
          ...prev,
          comments: prev.comments.map((c) => (c.id === commentId ? { ...c, likedBy: withOrWithout(c.likedBy, me, liking) } : c)),
        };
        if (!liking) return next;
        const onHit = prev.stories.some((st) => st.id === comment.postId);
        return withNotification(next, { userId: comment.authorId, actorId: me, kind: 'like', targetId: comment.postId, targetKind: onHit ? 'hit' : 'post', preview: snippet(comment.body) });
      });
    },
    [requireUser],
  );

  /**
   * Photo comments still on their way up (the photo uploads first, then the
   * comment is saved), and any of those deleted meanwhile: a delete during the
   * upload is remembered, so the upload finishing never puts the comment back.
   */
  const uploadingComments = useRef(new Set<ID>()).current;
  // Every comment on a post still on its way up (true once it is there), for an answer to it.
  const commentSaves = useRef(new Map<ID, Promise<boolean>>()).current;
  const withdrawnComments = useRef(new Set<ID>()).current;

  /**
   * A comment refused for its words (migration 117), or not saved at all,
   * comes off the list again; says which, so the box can have the words back.
   * Not saved is said here (the refusal says itself). `photoOnly`: a photo
   * with no words, which the database refuses until migration 125 runs.
   */
  const takeBackComment = (commentId: ID, result: 'blocked' | 'failed' | 'gone' | undefined, photoOnly = false): 'blocked' | 'failed' | undefined => {
    if (!result) return undefined;
    setState((prev) => dropComment(prev, commentId));
    // Deleted, taken down or closed to you while you wrote: trying again would never work.
    if (result === 'gone') { showToast({ title: 'Your comment wasn’t posted', body: NOT_OPEN_NOW, icon: 'alert-circle-outline' }); return 'failed'; }
    if (result === 'failed') showToast({ title: 'Your comment wasn’t posted', body: photoOnly ? 'Add a few words with the photo, or try again in a moment.' : 'Check your connection and try again.', icon: 'alert-circle-outline' });
    return result;
  };

  const addStoryComment = useCallback(
    (storyId: ID, body: string, replyTo?: ID): Promise<'blocked' | 'failed' | undefined> => {
      const me = requireUser();
      const comment: Comment = {
        id: nextId('c'), postId: storyId, authorId: me, body, createdAt: new Date().toISOString(), likedBy: [],
        ...replyFields(stateRef.current.comments, replyTo, storyId),
      };
      haptics.commit();
      // A plain comment has no parent; only a reply needs its parent to be a saved row.
      // Refused for its words (migration 117): it comes off the list again (the toast says why), and the box gets the words back.
      const saved = live(me, storyId) && (!comment.parentId || live(comment.parentId))
        ? remote.insertStoryComment(comment).then((r) => takeBackComment(comment.id, r), () => undefined)
        : Promise.resolve<'blocked' | 'failed' | undefined>(undefined);
      setState((prev) => {
        const story = prev.stories.find((st) => st.id === storyId);
        const next: AppState = {
          ...prev,
          comments: [...prev.comments, comment],
          stories: prev.stories.map((st) => (st.id === storyId ? { ...st, commentIds: [...st.commentIds, comment.id] } : st)),
        };
        return notifyComment(next, comment, story?.authorId, 'hit', false);
      });
      void doing.current.follow(`add:${comment.id}`, saved);
      return saved;
    },
    [requireUser],
  );

  const addComment = useCallback(
    (postId: ID, body: string, photo?: string, replyTo?: ID): Promise<'blocked' | 'failed' | undefined> => {
      const me = requireUser();
      const comment: Comment = {
        id: nextId('c'),
        postId,
        authorId: me,
        body,
        createdAt: new Date().toISOString(),
        likedBy: [],
        // Shows straight away from the phone; the web address replaces it once uploaded.
        ...(photo ? { imageUrl: photo } : {}),
        // A reply sits under its thread's top comment and answers the one tapped.
        ...replyFields(stateRef.current.comments, replyTo, postId),
      };
      haptics.commit();
      let saved: Promise<'blocked' | 'failed' | undefined> = Promise.resolve(undefined);
      // A plain comment has no parent; only a reply needs its parent to be a saved row.
      if (live(me, postId) && (!comment.parentId || live(comment.parentId))) {
        // Under a post of yours that is still going up, or a comment that is (its photo, say), it follows it, as a reply in
        // a thread does (addAnswer): sent at once it was turned down as not open to you (sweep Dec 30).
        const above = [postSaves.current.get(postId), commentSaves.get(comment.parentId ?? ''), commentSaves.get(comment.replyToId ?? '')].filter((up) => up !== undefined);
        // Refused for its words (migration 117): it comes off the list again (the toast says why), and the box gets the words back.
        if (!photo && !above.length) saved = remote.insertComment(comment).then((r) => takeBackComment(comment.id, r), () => undefined);
        else {
          uploadingComments.add(comment.id);
          saved = (async (): Promise<'blocked' | 'failed' | undefined> => {
            // (That one did not go up: its own note says so, and the words come back into the box.)
            if ((await Promise.all(above)).includes(false)) { setState((prev) => dropComment(prev, comment.id)); return withdrawnComments.has(comment.id) ? undefined : 'failed'; }
            // Shrunk first (about 1080 px, a couple of hundred KB), then uploaded, then saved with its address.
            let imageUrl: string | undefined;
            // The words beyond the "@them" a reply starts with: a reply that was only a photo has none.
            const said = (comment.parentId ? body.replace(/^@[A-Za-z0-9_]+\s*/, '') : body).trim();
            if (photo) try { imageUrl = await uploadMedia(me, await shrinkPhoto(photo), 'photo'); }
            catch {
              if (!withdrawnComments.has(comment.id)) showToast({ title: 'The photo didn’t upload', body: said ? 'Your comment was posted without it.' : 'Your comment wasn’t posted. Try again in a moment.', icon: 'alert-circle-outline' });
            }
            // Deleted while its photo was uploading: never saved.
            if (withdrawnComments.has(comment.id)) return undefined;
            // A comment that was only a photo, which did not upload, is not saved
            // empty: it leaves the thread rather than staying as a blank row, and
            // its photo goes back into the box ('failed') to try again.
            if (photo && !imageUrl && !said) { setState((prev) => dropComment(prev, comment.id)); return 'failed'; }
            if (photo) setState((prev) => ({ ...prev, comments: imageUrl ? prev.comments.map((c) => (c.id === comment.id ? { ...c, imageUrl } : c)) : prev.comments.map((c) => (c.id === comment.id ? { ...c, imageUrl: undefined } : c)) }));
            const result = await remote.insertComment({ ...comment, imageUrl });
            // Deleted while it was being saved: taken off the server again once it is there.
            if (withdrawnComments.has(comment.id)) { if (!result) void remote.deleteComment(comment.id, false); return undefined; }
            return takeBackComment(comment.id, result, !!photo && !said);
          })().catch(() => undefined).finally(() => { uploadingComments.delete(comment.id); withdrawnComments.delete(comment.id); });
        }
      }
      setState((prev) => {
        const post = prev.posts.find((p) => p.id === postId);
        const next: AppState = {
          ...prev,
          comments: [...prev.comments, comment],
          posts: prev.posts.map((p) =>
            p.id === postId ? { ...p, commentIds: [...p.commentIds, comment.id] } : p,
          ),
        };
        return notifyComment(next, comment, post?.authorId, 'post', true);
      });
      void doing.current.follow(`add:${comment.id}`, saved);
      const up = saved.then((r) => !r);
      commentSaves.set(comment.id, up);
      void up.then(() => { commentSaves.delete(comment.id); });
      return saved;
    },
    [requireUser],
  );

  /**
   * Deletes a comment (on a post or an Instant) with its replies: your own,
   * or anyone's under something of yours (migration 125). Gone at once; if
   * the server does not take it, it comes back and says so.
   */
  const deleteComment = useCallback((commentId: ID) => {
    const me = requireUser();
    const s = stateRef.current;
    const comment = s.comments.find((c) => c.id === commentId);
    if (!comment) return;
    const onHit = s.stories.some((st) => st.id === comment.postId);
    const owner = onHit ? s.stories.find((st) => st.id === comment.postId)?.authorId : s.posts.find((p) => p.id === comment.postId)?.authorId;
    if (comment.authorId !== me && owner !== me) return;
    haptics.commit();
    const gone = s.comments.filter((c) => c.id === commentId || c.parentId === commentId);
    setState((prev) => dropComment(prev, commentId));
    // Still uploading its photo: there is nothing on the server yet, and the upload is told to stop short (addComment).
    if (uploadingComments.has(commentId)) { withdrawnComments.add(commentId); return; }
    if (!live(me, commentId)) return;
    void doing.current.follow(`gone:${commentId}`, remote.deleteComment(commentId, onHit)).then((ok) => {
      if (ok || stateRef.current.currentUserId !== me) return;
      setState((prev) => putBackComments(prev, gone));
      showToast({ title: 'Couldn’t delete the comment', body: 'Try again in a moment.', icon: 'alert-circle-outline' });
    });
  }, [requireUser]);

  /** Your own Instant, gone for good with its likes and comments. If the server does not take it, it comes back and says so. */
  const deleteStory = useCallback((storyId: ID) => {
    const me = requireUser();
    const s = stateRef.current;
    const story = s.stories.find((st) => st.id === storyId);
    if (!story || story.authorId !== me) return;
    haptics.commit();
    const at = s.stories.indexOf(story);
    const itsComments = s.comments.filter((c) => c.postId === storyId);
    setState((prev) => ({ ...prev, stories: prev.stories.filter((st) => st.id !== storyId), comments: prev.comments.filter((c) => c.postId !== storyId) }));
    if (!live(me, storyId)) return;
    void doing.current.follow(`gone:${storyId}`, remote.deleteStory(storyId)).then((ok) => {
      if (ok || stateRef.current.currentUserId !== me) return;
      setState((prev) => {
        if (prev.stories.some((st) => st.id === storyId)) return prev;
        const stories = [...prev.stories];
        stories.splice(Math.min(at, stories.length), 0, story);
        const have = new Set(prev.comments.map((c) => c.id));
        return { ...prev, stories, comments: [...prev.comments, ...itsComments.filter((c) => !have.has(c.id))] };
      });
      showToast({ title: 'Couldn’t delete your Instant', body: 'Check your connection and try again.', icon: 'alert-circle-outline' });
    });
  }, [requireUser]);

  // An open comment sheet (or Instant page) hears new and deleted comments on
  // what it shows, and catches up on any it missed each time it connects.
  const readComments = useCallback(async (targetId: ID): Promise<boolean> => {
    const me = stateRef.current.currentUserId;
    if (!live(me, targetId)) return !isSupabaseConfigured;
    // Held as this set off, by someone else: one of these not in the answer was deleted since it was read. (Told only
    // when the answer is all of them: the server hands back a thousand at most.)
    const theirs = stateRef.current.comments.filter((c) => c.postId === targetId && c.authorId !== me).map((c) => c.id);
    const got = await remote.fetchPost(targetId).catch(() => null);
    // (Another account may be in by now: these are not for its lists.)
    if (!got || stateRef.current.currentUserId !== me) return false;
    const there = new Set(got.comments.map((c) => c.id));
    const gone = there.size < 1000 ? theirs.filter((id) => !there.has(id)) : [];
    setState((prev) => gone.reduce(dropComment, addLiveComments(prev, got.comments, 'post')));
    return got.posts.length > 0 && there.size < 1000;
  }, []);
  const watchComments = useCallback((targetId: ID, kind: 'post' | 'hit') => {
    const me = stateRef.current.currentUserId;
    if (!live(me, targetId)) return () => undefined;
    // A very busy post holds only its newest comments: opened, all of them come.
    if (kind === 'post' && stateRef.current.posts.find((p) => p.id === targetId)?.commentIds.some(isStandIn)) {
      void remote.fetchAllComments(targetId).then((got) => { if (got && stateRef.current.currentUserId === me) setState((prev) => addLiveComments(prev, got, 'post')); }).catch(() => undefined);
    }
    try {
      const ownerId = kind === 'hit' ? stateRef.current.stories.find((st) => st.id === targetId)?.authorId : stateRef.current.posts.find((p) => p.id === targetId)?.authorId;
      return remote.onComments({ id: targetId, kind, mine: !!me && ownerId === me }, {
        added: (comment) => setState((prev) => addLiveComments(prev, [comment], kind)),
        removed: (commentId) => setState((prev) => dropComment(prev, commentId)),
        connected: () => { if (kind === 'post') void readComments(targetId); },
      });
    } catch { return () => undefined; /* live updates are a nicety */ }
  }, [readComments]);

  // A thread is saved in the background: deleting it meanwhile waits for that save (true once it reached the
  // server), and a thread deleted here is never said to have failed to post (deleteQuestion).
  const questionSaves = useRef(new Map<ID, Promise<boolean>>());
  const questionsDeleted = useRef(new Set<ID>());
  // Its poll is a save of its own, after the thread's (true once it is there).
  const pollSaves = useRef(new Map<ID, Promise<boolean>>());
  // A vote or a like on something of your own that is still going up waits for it (one on a poll, for the poll too): sent at
  // once, the server had nothing yet to put it on, and it went back by itself. False: it did not go up, or it is another account now.
  const onceUp = async (id: ID, me: ID, poll?: boolean): Promise<boolean> =>
    (await (questionSaves.current.get(id) ?? answerSaves.current.get(id) ?? postSaves.current.get(id))) !== false
    && (!poll || (await pollSaves.current.get(id)) !== false) && stateRef.current.currentUserId === me;
  const addQuestion = useCallback(
    (input: NewQuestionInput): ID => {
      haptics.commit();
      const me = requireUser();
      const { poll, ...rest } = input;
      const options = poll?.map((o) => o.trim()).filter(Boolean).slice(0, 4);
      const send = sendAs('q', [rest, options]);
      const question: Question = {
        id: send.id,
        authorId: me,
        createdAt: new Date().toISOString(),
        votes: 0,
        votedBy: {},
        answerIds: [],
        ...rest,
        poll: options && options.length >= 2 ? { options, counts: options.map(() => 0) } : undefined,
      };
      const celebration = {
        userId: me, targetId: question.id, targetKind: 'question' as const, preview: snippet(question.title),
        title: 'Question posted', body: 'The community can see it now.',
        href: popUp.threadPosted(question.id), icon: 'chatbubbles',
      };
      // Said, and filed under the bell, once the server has it, as a post is (sweep Dec 29: both came on the tap, with the
      // photo still going up and nobody able to see the thread yet). The demo has no server to wait for.
      const waits = live(me, question.id);
      setState((prev) => {
        const next = { ...prev, questions: [question, ...prev.questions.filter((q) => q.id !== question.id)] };
        return waits ? next : celebratePosted(next, celebration);
      });
      // The poll is saved once its thread is, since it hangs off the thread. Deleting it meanwhile waits for this
      // save (questionSaves, true once it reached the server); one deleted before it saved is never said to have failed.
      if (waits) {
        // Edited while its photo or clip was going up: it is saved, or kept for "Post again", with the words it has by then.
        const asItStands = (q: Question): Question => {
          const now = stateRef.current.questions.find((x) => x.id === q.id);
          return now ? { ...q, title: now.title, body: now.body, tags: now.tags, editedAt: now.editedAt } : q;
        };
        // A photo or video on this phone goes up first, on the upload strip, and the thread is saved with its web
        // address (as a reply's: addAnswer). One that does not upload: the thread still goes up without it, and says so.
        const local = question.media && isLocalMedia(question.media.url) ? question.media : null;
        // Said once the thread itself is up: one that does not post either keeps its photo or video (below).
        let withoutIt = false;
        const hosting: Promise<Question> = !local ? Promise.resolve(question) : (async () => {
          startUpload(question.id, local.kind === 'video' ? 'Uploading your video' : 'Uploading your photo', local.thumb, undefined, 'thread');
          try {
            const url = await uploadMedia(me, local.url, local.kind, (f) => setUploadProgress(question.id, f));
            const thumb = local.kind === 'photo' ? url : local.thumb && isLocalMedia(local.thumb) ? await uploadMedia(me, local.thumb, 'photo') : local.thumb;
            // (The strip goes on saying "Posting…" until the thread itself is saved, below: only then is it "Posted".)
            const hosted: Question = { ...question, media: { kind: local.kind, url, thumb } };
            if (!questionsDeleted.current.has(question.id)) setState((prev) => ({ ...prev, questions: prev.questions.map((q) => (q.id === question.id ? { ...q, media: hosted.media } : q)) }));
            return hosted;
          } catch (e) {
            finishUpload(question.id, false, postFailure(e).reason);
            if (!questionsDeleted.current.has(question.id)) {
              setState((prev) => ({ ...prev, questions: prev.questions.map((q) => (q.id === question.id ? { ...q, media: undefined } : q)) }));
              withoutIt = true;
            }
            return { ...question, media: undefined };
          }
        })();
        const saving = hosting.then((ready) => (questionsDeleted.current.has(question.id) ? 'failed' as const : remote.upsertQuestion(asItStands(ready)))).then((r) => {
          // Refused for its words (migration 117; the toast says why), or not saved for any other
          // reason (offline, say): it comes down again rather than looking posted and vanishing on the next open.
          if (r === 'blocked' || r === 'failed') {
            if (local && !withoutIt) cancelUpload(question.id);
            const typed = asItStands(question);
            setState((prev) => ({ ...prev, questions: prev.questions.filter((q) => q.id !== question.id) }));
            if (questionsDeleted.current.has(question.id) || stateRef.current.currentUserId !== me) return false;
            if (r === 'failed') send.unsure([{ ...rest, title: typed.title, body: typed.body, tags: typed.tags }, options]);
            // What was typed, and its photo or video, is kept: Ask the room opens with it filled in ("Post again" goes there).
            keepUnsentThread({ by: question.authorId, title: typed.title, body: typed.body, topic: question.topic, poll: options && options.length >= 2 ? options : undefined, media: question.media });
            if (r === 'failed') showToast({ title: 'Your thread didn’t post', body: 'Your words are kept. Check your connection, then post it again.', icon: 'alert-circle-outline', action: { label: 'Post again', onPress: () => router.push('/ask') } });
            return false;
          }
          // Up: said now. With a photo or a video the strip says it.
          if (!questionsDeleted.current.has(question.id)) {
            if (local && !withoutIt) finishUpload(question.id);
            setState((prev) => (prev.currentUserId === me ? celebratePosted(prev, { ...celebration, quiet: !!local }) : prev));
          }
          if (withoutIt && !questionsDeleted.current.has(question.id)) showToast({ title: local?.kind === 'video' ? 'Your video didn’t upload' : 'Your photo didn’t upload', body: 'Your thread was posted without it.', icon: 'alert-circle-outline' });
          if (question.poll && !questionsDeleted.current.has(question.id)) {
            // The poll is a save of its own. One that didn't take is tried once more; still not, it comes off your screen
            // too (you never see a poll nobody else has) and you are told. Refused for its words: off as well (the words
            // toast says why). (sweep Dec 15)
            const pollOptions = question.poll.options;
            const savePoll = () => remote.insertPoll(question.id, pollOptions).catch(() => 'failed' as const);
            const polling = savePoll()
              .then((p) => (p === 'failed' && !questionsDeleted.current.has(question.id) ? new Promise<void>((done) => setTimeout(done, 1500)).then(savePoll) : p));
            const pollUp = polling.then((p) => !p);
            pollSaves.current.set(question.id, pollUp);
            void pollUp.then(() => { pollSaves.current.delete(question.id); });
            void polling
              .then((p) => {
                if (!p || stateRef.current.currentUserId !== me || !stateRef.current.questions.some((q) => q.id === question.id)) return;
                setState((prev) => ({ ...prev, questions: prev.questions.map((q) => (q.id === question.id && q.poll ? { ...q, poll: undefined } : q)) }));
                if (p === 'failed') showToast({ title: 'Your poll didn’t save', body: 'Your thread is up without it. Check your connection.', icon: 'alert-circle-outline' });
              });
          }
          return true;
        }, () => false);
        questionSaves.current.set(question.id, saving);
        void saving.then(() => { questionSaves.current.delete(question.id); });
      }
      return question.id;
    },
    [requireUser],
  );

  // Tapping your own pick again takes your vote back: one fewer on that option, and the poll
  // goes back to its unvoted rows so you can pick again (owner, Oct 20: "On poll, clicking your
  // selected deselects it"). The server already lets you delete your own vote and recounts.
  // The vote each poll was last left with by a tap here, and the poll as it stood when that tap
  // was read: two taps faster than the screen redraws both see the same poll, so the second
  // goes by what the first decided, not by the poll the first is still replacing. Once the
  // first has landed (or the poll was loaded again), the poll on screen is the answer again.
  const lastPollTap = useRef(new Map<ID, { vote: number | undefined; seen: Question['poll'] }>());
  const votePoll = useCallback((questionId: ID, option: number) => {
    const me = requireUser();
    const onScreen = stateRef.current.questions.find((q) => q.id === questionId)?.poll;
    if (!onScreen) return;
    const tapped = lastPollTap.current.get(questionId);
    const before = tapped && tapped.seen === onScreen ? tapped.vote : onScreen.myVote;
    const takeBack = before === option;
    const after = takeBack ? undefined : option;
    lastPollTap.current.set(questionId, { vote: after, seen: onScreen });
    if (takeBack) haptics.untap(); else haptics.tap();
    // The screen follows the same decision the server is sent, whatever the poll held a moment before.
    const show = (vote: number | undefined) => setState((prev) => ({ ...prev, questions: prev.questions.map((q) => (q.id === questionId ? withPollVote(q, vote) : q)) }));
    show(after);
    if (live(me, questionId)) saveSwitch(`poll:${questionId}`, me, before, after, async () => (await onceUp(questionId, me, true)) && (takeBack ? remote.unvotePoll(questionId) : remote.votePoll(questionId, option)), (has) => {
      lastPollTap.current.delete(questionId);
      show(has);
    });
  }, [requireUser]); // eslint-disable-line react-hooks/exhaustive-deps

  // A vote up or down on a thread, a reply or a tip. The same arrow again takes it back, and two taps faster than the
  // screen redraws go by what the first decided, as a poll's do. One that did not save goes back to the vote the server has;
  // never sent again by itself, and never blind: the server flips by direction, so what is sent is the step from its vote to yours (flipTo).
  const lastVote = useRef(new Map<ID, { vote: Vote; seen: unknown }>());
  const castVote = (table: 'questions' | 'answers' | 'tips', id: ID, on: { votedBy: Record<ID, 1 | -1> } | undefined, direction: 1 | -1, send: (dir: 1 | -1) => Promise<boolean>, show: (me: ID, vote: Vote) => void) => {
    haptics.tap();
    const me = requireUser();
    if (!on) return;
    const tapped = lastVote.current.get(id);
    const was = tapped && tapped.seen === on ? tapped.vote : on.votedBy[me];
    const want = was === direction ? undefined : direction;
    lastVote.current.set(id, { vote: want, seen: on });
    show(me, want);
    const read = async () => { const by = await remote.marksOn(table, id); return by ? { mine: (by as Record<ID, Vote>)[me] } : null; };
    if (live(me, id)) saveSwitch<Vote>(`vote:${id}`, me, was, want, async (has) => (await onceUp(id, me)) && flipTo<Vote>(`vote:${id}`, has, want, read, (now) => send((want ?? now)!)), (has) => {
      lastVote.current.delete(id);
      show(me, has);
    });
  };

  const voteQuestion = useCallback(
    (questionId: ID, direction: 1 | -1) => castVote('questions', questionId, stateRef.current.questions.find((q) => q.id === questionId), direction, (dir) => remote.voteQuestion(questionId, dir),
      (me, vote) => setState((prev) => ({ ...prev, questions: prev.questions.map((q) => (q.id === questionId ? withVote(q, me, vote) : q)) }))),
    [requireUser], // eslint-disable-line react-hooks/exhaustive-deps
  );

  const voteAnswer = useCallback(
    (answerId: ID, direction: 1 | -1) => castVote('answers', answerId, stateRef.current.answers.find((a) => a.id === answerId), direction, (dir) => remote.voteAnswer(answerId, dir),
      (me, vote) => setState((prev) => ({ ...prev, answers: prev.answers.map((a) => (a.id === answerId ? withVote(a, me, vote) : a)) }))),
    [requireUser], // eslint-disable-line react-hooks/exhaustive-deps
  );

  // A reply is saved in the background, its picture or clip going up first.
  // These let it be deleted meanwhile: the delete waits for that save (true
  // once it reached the server), and one deleted before then is never saved.
  const answerSaves = useRef(new Map<ID, Promise<boolean>>());
  const answersDeleted = useRef(new Set<ID>());

  const addAnswer = useCallback(
    (questionId: ID, body: string, parentAnswerId?: ID, media?: Answer['media']): Promise<'blocked' | 'failed' | undefined> => {
      haptics.commit();
      const me = requireUser();
      // Made here, before anything is drawn, and this very reply is what is sent. It used to be made while the screen's
      // copy was being updated and read back straight after: with another change waiting just then (a message landing,
      // a load finishing) there was nothing to read yet, and the reply showed but was never sent (Dec 14).
      const now = stateRef.current;
      const send = sendAs('a', [questionId, body, parentAnswerId, media?.url]);
      const answer: Answer = {
        id: send.id,
        parentAnswerId: now.answers.some((a) => a.id === parentAnswerId && a.questionId === questionId) ? parentAnswerId : undefined,
        questionId,
        authorId: me,
        body,
        createdAt: new Date().toISOString(),
        votes: 0,
        votedBy: {},
        fromCoach: Boolean(now.users.find((u) => u.id === me)?.isCoach),
        media,
      };
      setState((prev) => {
        if (prev.answers.some((a) => a.id === answer.id)) return prev;
        const question = prev.questions.find((q) => q.id === questionId);
        const parent = prev.answers.find((a) => a.id === answer.parentAnswerId);
        let next: AppState = {
          ...prev,
          answers: [...prev.answers, answer],
          questions: prev.questions.map((q) =>
            q.id === questionId ? { ...q, answerIds: [...q.answerIds, answer.id] } : q,
          ),
        };
        if (question) {
          next = withNotification(next, {
            userId: question.authorId,
            actorId: me,
            kind: 'answer',
            targetId: question.id,
            targetKind: 'question',
            preview: snippet(body),
          });
        }
        // A reply under someone else's answer should reach them too.
        if (parent && parent.authorId !== question?.authorId) {
          next = withNotification(next, {
            userId: parent.authorId,
            actorId: me,
            kind: 'answer',
            targetId: questionId,
            targetKind: 'question',
            preview: snippet(body),
          });
        }
        return next;
      });
      let result: Promise<'blocked' | 'failed' | undefined> = Promise.resolve(undefined);
      if (live(me, questionId)) {
        const deleted = () => answersDeleted.current.has(answer.id);
        let refused: 'blocked' | 'failed' | undefined;
        // A reply that did not save comes off the thread again, so it never looks posted and then vanishes.
        const takeBack = () => setState((prev) => ({
          ...prev,
          answers: prev.answers.filter((a) => a.id !== answer.id),
          questions: prev.questions.map((q) => (q.id === answer.questionId ? { ...q, answerIds: q.answerIds.filter((id) => id !== answer.id) } : q)),
        }));
        const didntPost = (gone = false) => showToast({ title: 'Your reply didn’t post', body: gone ? NOT_OPEN_NOW : 'Check your connection and try again.', icon: 'alert-circle-outline' });
        // Under a thread of yours still going up (its photo, say): the reply follows it. Sent at once it was turned down,
        // with "This isn’t open to you anymore" about your own thread (sweep Dec 29).
        const thread = questionSaves.current.get(questionId);
        const saving = (async () => {
          // (The thread did not post: its own note says so, and the reply comes back into the box.)
          if (thread && !(await thread)) { if (!deleted()) { takeBack(); refused = 'failed'; } return false; }
          // A picture or clip from this device goes up first; the reply is saved with its web address.
          let hosted = answer.media;
          if (hosted && isLocalMedia(hosted.url)) {
            try {
              const url = await uploadMedia(me, hosted.url, hosted.kind);
              const thumb = hosted.thumb && isLocalMedia(hosted.thumb) ? (hosted.kind === 'photo' ? url : await uploadMedia(me, hosted.thumb, 'photo')) : hosted.thumb;
              hosted = { ...hosted, url, thumb };
            } catch {
              hosted = undefined;
              // A reply that was only a picture, which did not upload, is not saved empty, nor left on the thread empty.
              if (!answer.body.trim()) {
                if (!deleted()) { takeBack(); didntPost(); refused = 'failed'; }
                return false;
              }
              if (!deleted()) showToast({ title: 'The photo or video didn’t upload', body: 'Your reply was posted without it.', icon: 'alert-circle-outline' });
            }
            const settled = hosted;
            if (!deleted()) setState((prev) => ({ ...prev, answers: prev.answers.map((a) => (a.id === answer.id ? { ...a, media: settled } : a)) }));
          }
          // Deleted while it went up: never saved.
          if (deleted()) return false;
          if (!hosted && !answer.body.trim()) return false;
          const r = await remote.upsertAnswer({ ...answer, media: hosted });
          if (r) {
            // Refused for its words (migration 117; the toast says why), or not saved at all
            // (offline, say, or the thread is gone or closed to you): it comes off the thread again, and the box gets the words back.
            refused = r === 'gone' ? 'failed' : r;
            // (Deleted while it went up: the same words sent later are a new reply, never this one again.)
            if (r === 'failed' && !deleted()) send.unsure();
            if (!deleted()) { takeBack(); if (r !== 'blocked') didntPost(r === 'gone'); }
            return false;
          }
          return true;
        })().catch(() => false);
        answerSaves.current.set(answer.id, saving);
        void doing.current.follow(`add:${answer.id}`, saving);
        void saving.then(() => answerSaves.current.delete(answer.id));
        result = saving.then(() => refused);
      }
      setState((prev) => notifyMentions(prev, body, me, questionId, 'question', prev.questions.find((q) => q.id === questionId)?.authorId));
      return result;
    },
    [requireUser],
  );

  const submitCoachingRequest = useCallback(
    (coachId: ID, serviceId: ID, question: string, videoLabel?: string): ID => {
      const me = requireUser();
      const request: CoachingRequest = {
        id: nextId('cr'),
        coachId,
        userId: me,
        serviceId,
        question,
        videoLabel,
        status: 'submitted',
        createdAt: new Date().toISOString(),
      };
      setState((prev) => ({ ...prev, coachingRequests: [request, ...prev.coachingRequests] }));
      if (live(me, request.id)) void remote.insertCoachingRequest(request);
      return request.id;
    },
    [requireUser],
  );

  /* ------------------------------ Ask a coach ----------------------------- */

  // A question with a clip is only saved once the clip has uploaded. These
  // two let one be deleted in the meantime: nothing to delete on the server
  // yet, and the upload, when it finishes, must not save it after all.
  const coachClipsUploading = useRef(new Set<ID>());
  const coachQuestionsDeleted = useRef(new Set<ID>());
  /** A question still being saved, by id (true once it reached the server): deleting it waits for that, as a thread's does. */
  const coachQuestionSaves = useRef(new Map<ID, Promise<boolean>>());

  const askCoach = useCallback(
    ({ clipSeconds, ...input }: NewCoachQuestionInput): ID => {
      const me = requireUser();
      // (By its words alone: they are what is kept for "Ask again"; a clip is picked again.)
      const send = sendAs('cq', [input.title, input.body, input.specialty]);
      const question: CoachQuestion = {
        id: send.id,
        authorId: me,
        createdAt: new Date().toISOString(),
        replyIds: [],
        resolved: false,
        ...input,
      };
      setState((prev) => ({ ...prev, coachQuestions: [question, ...prev.coachQuestions.filter((x) => x.id !== question.id)] }));
      // Refused for its words (migration 117), or not saved at all (no
      // connection, a rule that said no): it comes down again, rather than
      // wait for an answer to a question no coach can see. The words toast
      // says why for the first; this one for the rest.
      const sendQuestion = (q: CoachQuestion) => remote.upsertCoachQuestion(q).catch(() => 'failed' as const).then((r) => {
        // (Deleted while it was being saved: nothing to say about it.)
        if (coachQuestionsDeleted.current.has(q.id)) return r;
        if (r === 'blocked' || r === 'failed') setState((prev) => ({ ...prev, coachQuestions: prev.coachQuestions.filter((x) => x.id !== q.id) }));
        // What was typed is kept: Ask a coach opens with it filled in ("Ask again", or the next time).
        if (r === 'blocked' || r === 'failed') keepUnsentCoachQuestion({ title: q.title, body: q.body, specialty: q.specialty }, q.authorId);
        if (r === 'failed') {
          send.unsure();
          // Over the question's own page, which has nothing left to show, it takes that page's place: Back goes to where you asked from.
          const ask = () => (crashScreen() === `/coach-question/${q.id}` ? router.replace('/ask-coach') : router.push('/ask-coach'));
          showToast({ title: 'Your question didn’t post', body: 'Your words are kept. Check your connection, then ask again.', icon: 'alert-circle-outline', action: { label: 'Ask again', onPress: ask } });
        }
        return r;
      });
      const saveQuestion = (q: CoachQuestion) => {
        const run = sendQuestion(q);
        const saving = run.then((r) => r !== 'blocked' && r !== 'failed', () => false);
        coachQuestionSaves.current.set(q.id, saving);
        void saving.then(() => { coachQuestionSaves.current.delete(q.id); });
        return run;
      };
      if (live(me, question.id)) {
        // A clip still on this phone goes up first; the question is saved
        // pointing at the uploaded copy, so coaches can actually watch it.
        const local = question.videoUrl && isLocalMedia(question.videoUrl) ? question.videoUrl : null;
        if (!local) void saveQuestion(question);
        else {
          startUpload(question.id, 'Uploading your clip', undefined, undefined, 'coach-question');
          coachClipsUploading.current.add(question.id);
          // The words are kept on the phone until the question is saved: an app closed mid-upload
          // opens Ask a coach with them typed next time (the clip is picked again).
          holdCoachQuestionWhileUploading(question.id, me, { title: question.title, body: question.body, specialty: question.specialty });
          void uploadMedia(me, local, 'video', (f) => setUploadProgress(question.id, f), COACHES_FIRST === 'off' ? undefined : { still: clipSeconds ?? 0 })
            .then((videoUrl) => {
              // Deleted while it went up: the strip is already gone (see
              // deleteCoachQuestion), so no "Posted" for a question that isn't there.
              if (coachQuestionsDeleted.current.has(question.id)) { coachClipsUploading.current.delete(question.id); return; }
              const saved = { ...question, videoUrl };
              setState((prev) => ({ ...prev, coachQuestions: prev.coachQuestions.map((q) => (q.id === question.id ? saved : q)) }));
              // "Posting…" until the question itself is saved, as a thread's (sweep Dec 29: "Posted" with nothing there yet).
              // One that did not save says only that (saveQuestion).
              return saveQuestion(saved).then((r) => {
                coachClipsUploading.current.delete(question.id);
                const isUp = r !== 'blocked' && r !== 'failed';
                // Deleted just then: its strip has gone already, and what did get there goes too.
                if (coachQuestionsDeleted.current.has(question.id)) { if (isUp) doing.current.follow(`gone:${question.id}`, remote.deleteCoachQuestion(question.id)).catch(() => undefined); }
                else if (isUp) finishUpload(question.id); else cancelUpload(question.id);
                return r;
              });
            })
            .catch((e: Error) => {
              // The question still goes up, without the clip, rather than not at all.
              coachClipsUploading.current.delete(question.id);
              if (coachQuestionsDeleted.current.has(question.id)) return;
              finishUpload(question.id, false, postFailure(e).reason);
              const saved = { ...question, videoUrl: undefined, mediaLabel: undefined };
              setState((prev) => ({ ...prev, coachQuestions: prev.coachQuestions.map((q) => (q.id === question.id ? saved : q)) }));
              // Said once the question is up, never before: one that didn't post says only that, with Ask again (saveQuestion).
              return saveQuestion(saved).then((r) => {
                if (r !== 'blocked' && r !== 'failed' && !coachQuestionsDeleted.current.has(question.id)) showToast({ title: 'Your clip didn’t upload', body: 'The question is up without it.', icon: 'alert-circle-outline', href: popUp.coachQuestionPosted(question.id) });
                return r;
              });
            })
            // Saved, refused, deleted meanwhile or kept for "Ask again": the phone's note of its words goes.
            .finally(() => releaseCoachQuestion(question.id));
        }
      }
      return question.id;
    },
    [requireUser],
  );

  // Answers of yours on their way to the server: a question read again meanwhile does not have them yet.
  const coachRepliesSaving = useRef(new Set<ID>());
  /** A reply still going up, by id: deleting it waits for the save, so the delete never gets there first. */
  const coachReplySaves = useRef(new Map<ID, Promise<'blocked' | 'failed' | undefined>>());
  // A coach's answer reaches the phone with the whole opening load only, so the page the alert opens asks for its own
  // question: the answer it is about is there a moment later, and so is a question older than that load brings.
  const loadCoachQuestion = useCallback(async (questionId: ID): Promise<void> => {
    const me = stateRef.current.currentUserId;
    if (!me || !live(me, questionId)) return;
    const at = Date.now();
    const saving = new Set(coachRepliesSaving.current);
    // (No answer: thrown, for the page to say it could not load. What is here stays as it is, also when it is gone.)
    const got = await remote.fetchCoachQuestion(questionId);
    if (!got) return;
    await meet([got.question.authorId, ...got.replies.map((r) => r.coachUserId)]);
    if (stateRef.current.currentUserId !== me) return;
    const touched = doing.current.touched(at);
    for (const id of coachRepliesSaving.current) saving.add(id);
    setState((prev) => (prev.currentUserId === me ? coachThreadOver(prev, got, me, at, touched, saving) : prev));
  }, []);
  // A question asked while a coach's inbox or studio stood open never showed there (sweep Dec 30): both ask for the newest
  // each time they come into view (useNewQuestions). Each is laid over the copy here as its own page lays its one, and one of
  // somebody else's that the server no longer has goes.
  const askingCoachQuestions = useRef(false);
  const loadCoachQuestions = useCallback(async (): Promise<void> => {
    const me = stateRef.current.currentUserId;
    if (!me || !live(me) || askingCoachQuestions.current) return;
    askingCoachQuestions.current = true;
    try {
      const at = Date.now();
      const here = new Set(stateRef.current.coachQuestions.map((q) => q.id));
      const saving = new Set(coachRepliesSaving.current);
      const got = await remote.fetchNewestCoachQuestions().catch(() => null);
      // (Not even one is nothing to go by: the list stays as it is.)
      if (!got?.threads.length) return;
      await meet(got.threads.flatMap((t) => [t.question.authorId, ...t.replies.map((r) => r.coachUserId)]));
      if (stateRef.current.currentUserId !== me) return;
      const touched = doing.current.touched(at);
      for (const id of coachRepliesSaving.current) saving.add(id);
      const there = new Set(got.threads.map((t) => t.question.id));
      setState((prev) => {
        if (prev.currentUserId !== me) return prev;
        const next = got.threads.reduce((s, t) => coachThreadOver(s, t, me, at, touched, saving), prev);
        const gone = new Set(next.coachQuestions.filter((q) => q.authorId !== me && here.has(q.id) && !there.has(q.id) && q.createdAt > got.since).map((q) => q.id));
        if (!gone.size) return next;
        return { ...next, coachQuestions: next.coachQuestions.filter((q) => !gone.has(q.id)), coachReplies: next.coachReplies.filter((r) => !gone.has(r.questionId)) };
      });
    } finally { askingCoachQuestions.current = false; }
  }, []);
  const replyToCoachQuestion = useCallback(
    (questionId: ID, body: string, parentAnswerId?: ID): Promise<'blocked' | 'failed' | undefined> => {
      const me = requireUser();
      const send = sendAs('cr', [questionId, body]);
      const reply: CoachReply = {
        id: send.id,
        questionId,
        coachUserId: me,
        body,
        createdAt: new Date().toISOString(),
        helpfulBy: [],
      };
      haptics.commit();
      const saved = live(me, questionId) ? remote.insertCoachReply(reply).catch(() => 'failed' as const).then((r): 'blocked' | 'failed' | undefined => {
        if (!r) return undefined;
        // Refused for its words (migration 117), not saved at all (no
        // connection), or the question is gone or not open to you any more
        // (deleted, taken down, or a block between you and the asker,
        // migration 115): it comes off the question again, a toast says why,
        // and the box gets the words back.
        setState((prev) => ({
          ...prev,
          coachReplies: prev.coachReplies.filter((x) => x.id !== reply.id),
          coachQuestions: prev.coachQuestions.map((q) => (q.id === questionId ? { ...q, replyIds: q.replyIds.filter((id) => id !== reply.id) } : q)),
        }));
        if (r === 'failed') send.unsure();
        if (r !== 'blocked') showToast({ title: 'Your reply didn’t post', body: r === 'gone' ? NOT_OPEN_NOW : 'Check your connection and try again.', icon: 'alert-circle-outline' });
        return r === 'gone' ? 'failed' : r;
      }) : Promise.resolve(undefined);
      coachRepliesSaving.current.add(reply.id);
      coachReplySaves.current.set(reply.id, saved);
      void saved.finally(() => { coachRepliesSaving.current.delete(reply.id); coachReplySaves.current.delete(reply.id); });
      setState((prev) => {
        const question = prev.coachQuestions.find((q) => q.id === questionId);
        const next: AppState = {
          ...prev,
          coachReplies: [...prev.coachReplies.filter((x) => x.id !== reply.id), reply],
          coachQuestions: prev.coachQuestions.map((q) =>
            q.id === questionId ? { ...q, replyIds: [...q.replyIds.filter((id) => id !== reply.id), reply.id] } : q,
          ),
        };
        return question
          ? withNotification(next, {
              userId: question.authorId,
              actorId: me,
              kind: 'coach-reply',
              targetId: question.id,
              targetKind: 'coach-question',
              preview: snippet(body),
            })
          : next;
      });
      return saved;
    },
    [requireUser],
  );

  const toggleReplyHelpful = useCallback(
    (replyId: ID) => {
      const me = requireUser();
      const on = stateRef.current.coachReplies.find((r) => r.id === replyId);
      // Not your own: a coach marking his own answer helpful raised his count and could make it the one the Coaching tab
      // quotes (the server refuses it too).
      if (!on || on.coachUserId === me) return;
      const key = `helpful:${replyId}`;
      const was = intended(key, on.helpfulBy.includes(me));
      const marking = !was;
      asked.current.set(key, { on: marking, at: Date.now() });
      marking ? haptics.tap() : haptics.untap();
      const mark = (prev: AppState, helpful: boolean): AppState => ({ ...prev, coachReplies: prev.coachReplies.map((r) => (r.id === replyId ? { ...r, helpfulBy: withOrWithout(r.helpfulBy, me, helpful) } : r)) });
      // (The server flips it, so it is only ever sent as the step from what it has to what was tapped.)
      const read = async () => { const by = await remote.marksOn('coach_replies', replyId); return by ? { mine: Array.isArray(by) && by.includes(me) } : null; };
      if (live(me, replyId)) saveSwitch(key, me, was, marking, (has) => flipTo(key, has, marking, read, () => remote.toggleReplyHelpful(replyId)), (has) => {
        asked.current.delete(key);
        setState((prev) => mark(prev, has));
      });
      setState((prev) => {
        const reply = prev.coachReplies.find((r) => r.id === replyId);
        const next = mark(prev, marking);
        return marking && reply && !reply.helpfulBy.includes(me)
          ? withNotification(next, {
              userId: reply.coachUserId,
              actorId: me,
              kind: 'helpful',
              targetId: reply.questionId,
              targetKind: 'coach-question',
              preview: snippet(reply.body),
            })
          : next;
      });
    },
    [requireUser],
  );

  /* --------------------------- Coach application -------------------------- */

  const submitCoachApplication = useCallback(
    async (input: CoachApplicationInput, resume?: { uri: string; name: string; mimeType?: string }): Promise<ID> => {
      const me = requireUser();
      const send = sendAs('ca', [input, resume?.name]);
      const application: CoachApplication = {
        id: send.id,
        userId: me,
        status: 'submitted',
        createdAt: new Date().toISOString(),
        ...input,
      };
      // Sent first: the form only says "received" once the application is really on file.
      if (live(me)) await remote.submitCoachApplication(me, application, resume).catch((e: unknown) => { send.unsure(); throw e; });
      haptics.commit();
      setState((prev) => ({ ...prev, coachApplications: [application, ...prev.coachApplications.filter((a) => a.id !== application.id)] }));
      return application.id;
    },
    [requireUser],
  );

  /* --------------------------------- Saved -------------------------------- */

  // The reaction each message was last left with by a tap here, and the message as that tap saw it (as lastVote).
  const lastReaction = useRef(new Map<ID, { mark: string | undefined; seen: Message }>());
  /**
   * Toggles your reaction on a message. Passing no emoji uses the double-tap
   * default; reacting again with the same emoji takes it back off.
   */
  const reactToMessage = useCallback((messageId: ID, emoji?: string) => {
    const s = stateRef.current;
    const me = s.currentUserId;
    const message = s.messages.find((m) => m.id === messageId);
    // Event lines ("Mira added Dev") take no reactions.
    if (!me || !message || message.kind === 'system') return;
    const mark = emoji ?? s.defaultReaction;
    const tapped = lastReaction.current.get(messageId);
    const before = tapped && tapped.seen === message ? tapped.mark : message.reactions?.[me];
    const after = before === mark ? undefined : mark;
    lastReaction.current.set(messageId, { mark: after, seen: message });
    const withMine = (had: Record<ID, string> | undefined, mine: string | undefined) => {
      const reactions = { ...(had ?? {}) };
      if (mine) reactions[me] = mine;
      else delete reactions[me];
      return reactions;
    };
    after ? haptics.tap() : haptics.untap();
    const put = (mine: string | undefined) => setState((prev) => ({ ...prev, messages: prev.messages.map((m) => (m.id === messageId ? { ...m, reactions: withMine(m.reactions, mine) } : m)) }));
    put(after);
    // Saved after it shows. The server changes only your own reaction, so one
    // someone else left a moment ago stays; the live update then brings
    // everyone's reactions as they stand. It flips by emoji, so what is sent is the step from yours there to yours here (flipTo).
    if (!live(me, messageId)) return;
    const key = `react:${messageId}`;
    const read = async () => { const by = await remote.marksOn('messages', messageId); return by ? { mine: (by as Record<ID, string | undefined>)[me] } : null; };
    saveSwitch<string | undefined>(key, me, before, after, (has) => flipTo<string | undefined>(key, has, after, read,
      async (now) => !!(await remote.toggleReaction(messageId, (after ?? now)!, withMine(message.reactions, after)))), (has) => {
      // Not saved: your reaction goes back to the one the server has.
      lastReaction.current.delete(messageId);
      put(has);
      showToast({ title: 'Your reaction didn’t save', body: 'Try again in a moment.', icon: 'alert-circle-outline' });
    });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const setDefaultReaction = useCallback((emoji: string) => {
    setState((prev) => ({ ...prev, defaultReaction: emoji }));
    try {
      if (Platform.OS === 'web') localStorage.setItem(DEFAULT_REACTION_KEY, emoji);
      else void AsyncStorage.setItem(DEFAULT_REACTION_KEY, emoji).catch(() => {});
    } catch {}
  }, []);
  // A phone keeps it too, read once at start (a browser's is read straight away, above).
  useEffect(() => {
    if (Platform.OS === 'web') return;
    AsyncStorage.getItem(DEFAULT_REACTION_KEY)
      .then((emoji) => { if (emoji) setState((prev) => (prev.defaultReaction === emoji ? prev : { ...prev, defaultReaction: emoji })); })
      .catch(() => {});
  }, []);

  const markNotificationsRead = useCallback(() => {
    const me = stateRef.current.currentUserId;
    const unread = stateRef.current.notifications.filter((n) => !n.read && n.userId === me && UUID.test(n.id)).map((n) => n.id);
    if (me && live(me) && unread.length) void doing.current.follow('seen:notes', remote.markNotificationsRead(unread));
    // Background work, as for a chat opened (markConversationRead): Notifications asks for this just
    // after it opens, and the badge clearing a frame later is not worth holding a tap up for (Oct 10,
    // owner: "the buttons like the settings. msg notifications, etc respond too slow").
    startTransition(() => setState((prev) =>
      prev.notifications.some((n) => !n.read)
        ? { ...prev, notifications: prev.notifications.map((n) => ({ ...n, read: true })) }
        : prev,
    ));
  }, []);

  const markNotificationRead = useCallback((notificationId: ID) => {
    const me = stateRef.current.currentUserId;
    if (me && live(me, notificationId)) void doing.current.follow('seen:notes', remote.markNotificationsRead([notificationId]));
    setState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) =>
        n.id === notificationId ? { ...n, read: true } : n,
      ),
    }));
  }, []);

  // Several workouts found at once, opened as their list: their rows read in one go, one ask of the server.
  // Every row of the go they were found in too (one about a copy, or a workout since taken back), so its one row is read.
  const markActivityNotesRead = useCallback((activityIds: ID[]) => {
    const me = stateRef.current.currentUserId;
    const theirs = stateRef.current.notifications.filter((n) => n.userId === me);
    const rows = new Set(theirs.filter((n) => n.kind === 'activity' && activityIds.includes(n.targetId)).map((n) => n.id));
    for (const b of foundBursts(theirs, stateRef.current.detectedActivities)) {
      if (b.activityIds.some((id) => activityIds.includes(id))) for (const id of b.rowIds) rows.add(id);
    }
    const ofThese = (n: Notification) => !n.read && n.userId === me && rows.has(n.id);
    const unread = stateRef.current.notifications.filter((n) => ofThese(n) && UUID.test(n.id)).map((n) => n.id);
    if (me && live(me) && unread.length) void doing.current.follow('seen:notes', remote.markNotificationsRead(unread));
    setState((prev) => (prev.notifications.some(ofThese) ? { ...prev, notifications: prev.notifications.map((n) => (ofThese(n) ? { ...n, read: true } : n)) } : prev));
  }, []);

  /**
   * Counts a view once per item per session. Without the guard, scrolling a clip
   * back into sight would inflate the number every time it passed.
   */
  const seenThisSession = useRef<Set<string>>(new Set());
  // Follows fetched on demand join the ones already here, once each. `whole`: the ones this answer is all of; of those, one
  // between others that is not in it has ended since, and goes (yours are your own taps' to say, and the load's).
  const mergeFollowEdges = useCallback((edges: { followerId: ID; followingId: ID }[] | null, whole: (e: { followerId: ID; followingId: ID }) => boolean) => {
    // (As many as one ask brings at most: there may be more.)
    if (!edges) return;
    const all = edges.length < 10_000;
    setState((prev) => {
      const me = prev.currentUserId;
      const key = (e: { followerId: ID; followingId: ID }) => `${e.followerId}>${e.followingId}`;
      const got = new Set(edges.map(key));
      const kept = all ? prev.followEdges.filter((e) => e.followerId === me || e.followingId === me || !whole(e) || got.has(key(e))) : prev.followEdges;
      const have = new Set(kept.map(key));
      const add = edges.filter((e) => !have.has(key(e)));
      return add.length || kept.length !== prev.followEdges.length ? { ...prev, followEdges: [...kept, ...add] } : prev;
    });
  }, []);
  // One page of posts at a time (the one on its way, if any), and one ask per profile per session.
  const loadingMore = useRef<Promise<Post[] | null> | null>(null);
  // Each ask is kept under the account that made it, and dropped when it fails, so the next one really asks.
  // (Plan item 1.3 also clears them on every change of account: coming back to the first one empties its saved list but not its ask.)
  const loadedProfiles = useRef(new Map<string, Promise<boolean>>());
  const searchedTerms = useRef(new Set<string>());
  const loadedSaved = useRef<{ me: ID; ask: Promise<boolean> } | null>(null);
  const missedSaved = useRef({ posts: false, threads: false });
  // The same for Your activity's Likes and Upvotes, and the upvoted threads found (never added to the threads list).
  const loadedLiked = useRef<{ me: ID; ask: Promise<boolean> } | null>(null);
  const loadedUpvoted = useRef<{ me: ID; ask: Promise<boolean> } | null>(null);
  const upvotedKept = useRef<{ me: ID; threads: Question[] } | null>(null);
  // Reports, for admins. The database decides who may read and act on them.
  const loadReports = useCallback(async (): Promise<AdminReport[] | null> => {
    if (!live(stateRef.current.currentUserId)) return [];
    const got = await remote.fetchReports().catch(() => null);
    // Whoever joined since the app opened is not held yet, and new accounts are the ones reported most: their names come
    // with the list, as with new players (it said "Unknown account", sweep Dec 29).
    if (got?.length) await meet(got.flatMap((r) => [r.userId, r.reporterId]).filter((id): id is ID => !!id));
    return got;
  }, []);
  const countOpenReports = useCallback(async (): Promise<number | null> => (live(stateRef.current.currentUserId) ? remote.countOpenReports().catch(() => null) : 0), []);
  const loadWaitlist = useCallback(async () => (live(stateRef.current.currentUserId) ? remote.fetchWaitlist() : []), []);
  const loadPostThumbs = useCallback(async (ids: ID[]) => (live(stateRef.current.currentUserId) ? remote.fetchPostThumbs(ids).catch(() => null) : {}), []);
  const loadCourtPosts = useCallback(async (at: { lat: number; lng: number }) => {
    // The feed already has the newest; a court's card adds whatever the database has on top.
    const near = (p: Post) => !!p.court && !p.archived && Math.abs(p.court.lat - at.lat) <= 0.0025 && Math.abs(p.court.lng - at.lng) <= 0.003;
    const local = stateRef.current.posts.filter(near);
    const fetched = live(stateRef.current.currentUserId) ? await remote.fetchCourtPosts(at).catch(() => []) : [];
    const seen = new Set<ID>();
    return [...local, ...fetched].filter((p) => (seen.has(p.id) ? false : (seen.add(p.id), true))).sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)).slice(0, 12);
  }, []);
  // A court's page: where its paging got to, per spot, and the asks under way,
  // so the map's card and the page asking at once share one request.
  const courtPages = useRef(new Map<string, { cursor: string | null; more: boolean; at: number }>());
  const courtAsks = useRef(new Map<string, Promise<{ more: boolean }>>());
  const loadCourtPage = useCallback(async (at: { lat: number; lng: number }, how: 'first' | 'older' | 'fresh' = 'first') => {
    // The demo has no database: the page shows the posts already here.
    const me = stateRef.current.currentUserId;
    if (!live(me)) return { more: false };
    // Per account, so a switch of account never reuses (or receives) another's answer.
    const key = `${me}|${at.lat.toFixed(4)},${at.lng.toFixed(4)}`;
    const asking = courtAsks.current.get(`${key}:${how}`);
    if (asking) return asking;
    const ask = (async () => {
      const page = courtPages.current.get(key);
      if (how === 'first' && page && Date.now() - page.at < 5 * 60_000) return { more: page.more };
      if (how === 'older' && (!page?.more || !page.cursor)) return { more: page?.more ?? false };
      const lay = readingPosts(me!);
      const got = await remote.fetchCourtPage(at, how === 'older' ? page?.cursor ?? undefined : undefined);
      if (!got) throw new Error('court posts');
      if (stateRef.current.currentUserId !== me) return { more: false };
      setState(lay(got));
      const now = courtPages.current.get(key);
      // A first page or a pull leaves a deeper "Show older" place where it was.
      const deeper = how !== 'older' && !!now?.cursor && !!got.oldest && now.cursor < got.oldest;
      const next = how === 'older'
        ? { cursor: got.oldest ?? now?.cursor ?? null, more: got.more, at: now?.at ?? Date.now() }
        : deeper && now ? { ...now, at: Date.now() } : { cursor: got.oldest, more: got.more, at: Date.now() };
      courtPages.current.set(key, next);
      return { more: next.more };
    })().finally(() => courtAsks.current.delete(`${key}:${how}`));
    courtAsks.current.set(`${key}:${how}`, ask);
    return ask;
  }, []);
  const betaInvites = useCallback(async (send: boolean) => (live(stateRef.current.currentUserId) ? remote.betaInvites(send) : null), []);
  const loadFirstDayStats = useCallback(async () => (live(stateRef.current.currentUserId) ? remote.fetchFirstDayStats() : null), []);
  const loadPhoneAppSeen = useCallback(async () => (live(stateRef.current.currentUserId) ? remote.hasPhoneApp() : stateRef.current.currentUserId && !isSupabaseConfigured ? false : null), []);
  const noteFirstMove = useCallback((move: FirstMove) => {
    const me = stateRef.current.currentUserId;
    // Kept on the phone too, so Profile stops asking for a first move once one is made (firstMoveDone).
    if (me && move !== 'later') markFirstMoveDone(me);
    if (live(me)) void remote.updateProfile(me!, { firstMove: move }).catch(() => undefined);
  }, []);
  const noteDayOne = useCallback((answer: DayOneAnswer) => {
    const me = stateRef.current.currentUserId;
    // Tapped, not done yet: 'ask' and 'post' would count as asked and posted in the admins' numbers.
    if (live(me) && answer !== 'ask' && answer !== 'post') void remote.updateProfile(me!, { firstMove: answer }).catch(() => undefined);
  }, []);
  const keepPhoto = useCallback(async ({ uri, label, orientation }: { uri: string; label: string; orientation?: Post['orientation'] }, day: Date): Promise<ID | null> => {
    const me = requireUser();
    haptics.commit();
    // Its day is when it was played: today as it is now, any other day at its noon.
    const now = new Date();
    const at = day.toDateString() === now.toDateString() ? now : new Date(day.getFullYear(), day.getMonth(), day.getDate(), 12);
    // Tried again after an answer that never came: the same photo, not a second one.
    const send = sendAs('p', ['kept', uri, day.toDateString()]);
    let post: Post = {
      id: send.id, authorId: me, kind: 'note', createdAt: at.toISOString(), body: '', tags: [], likedBy: [], commentIds: [],
      imageUrl: uri, thumbnailUrl: uri, mediaLabel: label, orientation, archived: true, featureOk: false,
    };
    if (live(me)) {
      let url: string | null = null;
      let saving = false;
      try {
        url = await uploadMedia(me, uri, 'photo', undefined, { smallCover: true });
        post = { ...post, imageUrl: url, thumbnailUrl: url };
        saving = true;
        await doing.current.follow(`add:${post.id}`, remote.insertPost(post));
      } catch (error) {
        console.warn('[remote] photo not kept', error);
        // Its file comes back down, unless the save was sent (it may have landed with no answer).
        const small = url ? smallCoverOf(url) : undefined;
        if (url && !saving) void remote.removeMedia(me, small ? [url, small] : [url]);
        if (saving) send.unsure();
        return null;
      }
      if (stateRef.current.currentUserId !== me) return null;
    }
    setState((prev) => ({ ...prev, posts: [post, ...prev.posts.filter((p) => p.id !== post.id)] }));
    markFirstMoveDone(me);
    return post.id;
  }, [requireUser]);
  const loadFirstPosts = useCallback(async () => {
    const me = stateRef.current.currentUserId;
    if (!live(me)) return stateRef.current.posts.filter((p) => p.isFirst).sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    const lay = readingPosts(me!);
    const got = await remote.fetchFirstPosts();
    if (!got) return null;
    setState(lay(got));
    return got.posts;
  }, []);
  const loadNewPlayers = useCallback(async (days = 7): Promise<NewPlayer[] | null> => {
    const s = stateRef.current;
    const me = s.currentUserId;
    if (live(me)) {
      const got = await remote.fetchNewPlayers(days).catch(() => null);
      // Whoever joined since the app opened is not held yet: their names come with the list.
      if (got?.length) await loadPeople(got.map((p) => p.id));
      return got;
    }
    // The demo, by the server's rule: not you, not suspended, newest first; adult only when the age says so.
    const since = Date.now() - Math.min(Math.max(days, 1), 30) * 86_400_000;
    return s.users
      .filter((u) => u.id !== me && !u.suspended && Date.parse(u.joinedAt) > since && !s.blockedIds.includes(u.id) && !s.blockedMeIds.includes(u.id))
      .sort((a, b) => b.joinedAt.localeCompare(a.joinedAt))
      .map((u) => ({ id: u.id, joinedAt: u.joinedAt, adult: u.ageGroup === 'adult', posted: s.posts.some((p) => p.authorId === u.id && !p.removed) }));
  }, []);
  const loadSiteFeedback = useCallback(async () => (live(stateRef.current.currentUserId) ? remote.fetchSiteFeedback() : []), []);
  const removeFromWaitlistPage = useCallback(async (table: 'waitlist' | 'site_feedback', id: ID) => (live(stateRef.current.currentUserId, id) ? remote.removeFromWaitlistPage(table, id) : false), []);
  const loadReportedItem = useCallback(async (kind: ReportedItemKind, id: ID) => (live(stateRef.current.currentUserId, id) ? remote.fetchReportedItem(kind, id) : null), []);
  const suspendFromChat = useCallback(async (userId: ID, conversationId: ID) => {
    const me = stateRef.current.currentUserId;
    if (!me || !live(me, conversationId) || !UUID.test(userId)) return false;
    const reportId = await remote.insertReport(me, userId, 'profile', `from a reported chat (${conversationId})`, true).catch(() => null);
    const ok = !!reportId && (await remote.moderateReport(reportId, 'suspend').catch(() => false)) === true;
    if (ok) { haptics.commit(); setState((prev) => markSuspended(prev, userId, true)); }
    // Said, as for every other card's Suspend (decideReport): the question closed and nothing was any different (sweep Dec 29).
    else showToast({ title: 'Couldn’t save that', body: 'Check your connection and try again.', icon: 'alert-circle-outline', long: true });
    return ok;
  }, []);
  const loadReportedChat = useCallback(async (conversationId: ID) => (live(stateRef.current.currentUserId, conversationId) ? remote.fetchReportedChat(conversationId).catch(() => null) : null), []);
  const loadReportEvidence = useCallback(async (reportId: ID) => (live(stateRef.current.currentUserId, reportId) ? remote.fetchReportEvidence(reportId).catch(() => []) : []), []);
  const decideReport = useCallback(async (reportId: ID, decision: 'remove' | 'restore' | 'suspend' | 'unsuspend' | 'dismiss', userId?: ID) => {
    if (!live(stateRef.current.currentUserId, reportId)) return false;
    const answer = await remote.moderateReport(reportId, decision).catch(() => false as const);
    // Said, not left to a card that quietly stays as it was (the page asks for the reports again either way).
    if (answer !== true) {
      showToast(answer === 'answered' ? { title: 'Another admin already dealt with this one', icon: 'people-outline' }
        : { title: 'Couldn’t save that', body: 'Check your connection and try again.', icon: 'alert-circle-outline', long: true });
      return false;
    }
    haptics.commit();
    if (userId && (decision === 'suspend' || decision === 'unsuspend')) setState((prev) => markSuspended(prev, userId, decision === 'suspend'));
    return true;
  }, []);
  const removeReportedMessage = useCallback(async (messageId: ID) => {
    if (!live(stateRef.current.currentUserId, messageId)) return false;
    const ok = await remote.removeReportedMessage(messageId).catch(() => false);
    if (ok) haptics.commit();
    else showToast({ title: 'Couldn’t save that', body: 'Check your connection and try again.', icon: 'alert-circle-outline', long: true });
    return ok;
  }, []);
  // Taking down and putting back (migration 108). Marked here first, then
  // the server; if it says no, the mark goes back to what it was, unless
  // something else has changed it meanwhile.
  const amAdmin = () => !!stateRef.current.users.find((u) => u.id === stateRef.current.currentUserId)?.isAdmin;
  const restoreRef = useRef<(kind: TakedownKind, id: ID, options?: { quiet?: boolean; reportId?: ID }) => Promise<ModerationResult>>(async () => 'failed');
  const takeDown = useCallback(async (kind: TakedownKind, id: ID, reason: TakedownReason, options: { note?: string; quiet?: boolean; reportId?: ID } = {}): Promise<ModerationResult> => {
    const { note, quiet = false, reportId } = options;
    const me = stateRef.current.currentUserId;
    if (!me || !amAdmin()) return 'refused';
    const before = heldItem(stateRef.current, kind, id)?.removed;
    const removed: Removed = { reason, at: new Date().toISOString() };
    haptics.commit();
    setState((prev) => markRemoved(prev, kind, id, removed));
    let result: ModerationResult = live(me, id) ? await remote.takeDown(kind, id, reason, note) : 'done';
    // Before migration 108, a reported post or Instant still comes down the old way (no reason kept, nobody told).
    const oldWay = result === 'not_ready' && !!reportId && (kind === 'post' || kind === 'hit') && live(reportId);
    if (oldWay) result = (await remote.moderateReport(reportId!, 'remove')) === true ? 'done' : 'failed';
    if (result !== 'done') {
      setState((prev) => (heldItem(prev, kind, id)?.removed === removed ? markRemoved(prev, kind, id, before) : prev));
      showToast({ ...moderationRefusal(result, false), icon: 'alert-circle-outline', long: true });
      return result;
    }
    const word = KIND_WORD[kind];
    const title = `${word.charAt(0).toUpperCase()}${word.slice(1)} taken down`;
    // The old way has no Restore of its own here: its report card has one.
    if (!quiet && oldWay) showToast({ title, body: 'Restore it from its report if you need to.', icon: 'eye-off-outline' });
    else if (!quiet) {
      // Its author has already been told (the notice and the phone alert go out
      // with the take-down), so the toast says so: Undo takes the notice back
      // out of their list, but an alert that reached their phone stays seen.
      const held = heldItem(stateRef.current, kind, id);
      const authorId = held?.authorId ?? held?.coachUserId;
      const author = authorId ? stateRef.current.users.find((u) => u.id === authorId) : undefined;
      const body = authorId === me ? 'Only admins can see it now.' : author ? `@${author.handle} was told why.` : 'Its author was told why.';
      offerUndo(title, () => {
        // Still down (or never here to see): Undo puts it back.
        const now = heldItem(stateRef.current, kind, id);
        return !now || !!now.removed;
      }, () => { void restoreRef.current(kind, id, { quiet: true, reportId }); }, { body, icon: 'eye-off-outline' });
    }
    return result;
  }, []);
  const restoreContent = useCallback(async (kind: TakedownKind, id: ID, options: { quiet?: boolean; reportId?: ID } = {}): Promise<ModerationResult> => {
    const { quiet = false, reportId } = options;
    const me = stateRef.current.currentUserId;
    if (!me || !amAdmin()) return 'refused';
    const before = heldItem(stateRef.current, kind, id)?.removed;
    haptics.commit();
    setState((prev) => markRemoved(prev, kind, id, undefined));
    let result: ModerationResult = live(me, id) ? await remote.restoreContent(kind, id) : 'done';
    // Before migration 108, a reported post or Instant still goes back the old way (its report opens again).
    if (result === 'not_ready' && !!reportId && (kind === 'post' || kind === 'hit') && live(reportId)) {
      result = (await remote.moderateReport(reportId, 'restore')) === true ? 'done' : 'failed';
    }
    if (result !== 'done') {
      setState((prev) => (before && !heldItem(prev, kind, id)?.removed ? markRemoved(prev, kind, id, before) : prev));
      showToast({ ...moderationRefusal(result, true), icon: 'alert-circle-outline', long: true });
      return result;
    }
    // An ask for a review about it is closed as restored (the server does the same, and tells its author).
    setState((prev) => closeReview(prev, kind, id, 'restored'));
    if (!quiet) showToast({ title: 'Put back', body: 'Everyone who could see it before can see it again.', icon: 'eye-outline' });
    return result;
  }, []);
  restoreRef.current = restoreContent;
  const loadRemoved = useCallback(async () => {
    if (!live(stateRef.current.currentUserId)) return [];
    const got = await remote.fetchRemoved();
    // As with the reports: someone who joined since is named, never called an account that's gone (sweep Dec 29).
    if (Array.isArray(got)) await meet(got.map((x) => x.authorId));
    return got;
  }, []);
  // Pushing a post to the bottom of feeds (migration 152). Shown here first
  // (features/feed/demoted), then the server; if it says no, it goes back.
  // Nothing about it reaches anyone but admins, and nobody is notified.
  const demoteRef = useRef<(postId: ID, on: boolean, options?: { quiet?: boolean }) => Promise<DemoteResult>>(async () => 'failed');
  const setPostDemoted = useCallback(async (postId: ID, on: boolean, options: { quiet?: boolean } = {}): Promise<DemoteResult> => {
    const me = stateRef.current.currentUserId;
    if (!me || !amAdmin()) return 'refused';
    // Never your own: what you read leaves your own posts out, so you could not even see it was down.
    if (stateRef.current.posts.find((p) => p.id === postId)?.authorId === me) return 'refused';
    // With a database, only one of its own posts (never a stand-in still on screen from before it loaded).
    if (isSupabaseConfigured && !live(me, postId)) {
      showToast({ ...demoteRefusal('gone', on), icon: 'alert-circle-outline', long: true });
      return 'gone';
    }
    const was = demotedPosts().has(postId);
    haptics.commit();
    markDemoted(postId, on);
    const result = await demoApi.setPostDemoted(postId, on);
    if (result !== 'done') {
      // Back as it was, unless something else has changed it meanwhile.
      if (demotedPosts().has(postId) === on) markDemoted(postId, was);
      showToast({ ...demoteRefusal(result, on), icon: 'alert-circle-outline', long: true });
      return result;
    }
    // Marked again now the server has it: a list asked for while it was on its way (a pull, a deal) was
    // read before the change and must not take the "Pushed down" tag back off on this phone.
    markDemoted(postId, on);
    if (options.quiet) return result;
    if (on) {
      offerUndo('Pushed to the bottom', () => demotedPosts().has(postId), () => { void demoteRef.current(postId, false, { quiet: true }); },
        { body: 'Its author isn’t told.', icon: 'arrow-down-circle-outline' });
    } else {
      showToast({ title: 'Back in its usual place', body: 'It ranks in feeds as it did before.', icon: 'arrow-up-circle-outline' });
    }
    return result;
  }, []);
  demoteRef.current = setPostDemoted;
  const loadDemotedPosts = useCallback(async () => {
    const me = stateRef.current.currentUserId;
    if (!me || !amAdmin()) return null;
    return demoApi.fetchDemotedList();
  }, []);
  // Asking for a review (migration 20261006000139). Your own asks are read
  // once, the first time something removed of yours shows; the demo keeps
  // its asks on this phone. A read that fails is tried again a few times,
  // further apart each time, while "Ask for a review" works meanwhile.
  const reviewsAsking = useRef<Promise<void> | null>(null);
  const reviewsRetry = useRef<{ timer: ReturnType<typeof setTimeout> | null; tries: number; who: ID | null }>({ timer: null, tries: 0, who: null });
  const loadReviewRequests = useCallback(async (): Promise<void> => {
    const me = stateRef.current.currentUserId;
    if (!me) return;
    if (!live(me)) {
      setState((prev) => (prev.reviewRequests ? prev : { ...prev, reviewRequests: [] }));
      return;
    }
    if (reviewsAsking.current) return reviewsAsking.current;
    const retry = reviewsRetry.current;
    if (retry.timer) { clearTimeout(retry.timer); retry.timer = null; }
    if (retry.who !== me) { retry.who = me; retry.tries = 0; }
    const ask = (async () => {
      const got = await remote.fetchReviewRequests({ mine: me }).catch(() => null);
      if (stateRef.current.currentUserId !== me) return;
      if (got === null) {
        // Unknown for now: the ask still works (the server refuses a second one), and the read goes again
        // in 10, 30 and 90 seconds while it is still needed.
        setState((prev) => (prev.reviewsFailed ? prev : { ...prev, reviewsFailed: true }));
        if (retry.tries < 3) {
          const wait = [10, 30, 90][retry.tries] * 1000;
          retry.tries += 1;
          retry.timer = setTimeout(() => {
            retry.timer = null;
            if (stateRef.current.currentUserId === me && stateRef.current.reviewRequests === null) void loadReviewRequests();
          }, wait);
        }
        return;
      }
      retry.tries = 0;
      // A database without the migration: none asked, and the ask stays hidden until it is there.
      setState((prev) => ({ ...prev, reviewRequests: got === 'not_ready' ? [] : got, reviewsOff: got === 'not_ready', reviewsFailed: false }));
    })().finally(() => { reviewsAsking.current = null; });
    reviewsAsking.current = ask;
    return ask;
  }, []);
  useEffect(() => () => { const t = reviewsRetry.current.timer; if (t) clearTimeout(t); }, []);
  const askForReview = useCallback(async (kind: TakedownKind, id: ID, note?: string): Promise<ReviewAskResult> => {
    const me = stateRef.current.currentUserId;
    if (!me) return 'failed';
    const held = heldItem(stateRef.current, kind, id);
    const removedAt = held?.removed?.at;
    const words = cutWords(note?.replace(/\s+/g, ' ').trim() ?? '', REVIEW_NOTE_MAX).trim() || undefined;
    // Kept here at once (the demo's only copy; for a real account, until the server's own row is read back).
    const keep = () => {
      if (!removedAt) return;
      const asked: ReviewRequest = { id: `review-${Date.now()}`, authorId: me, kind, targetId: id, note: words, status: 'open', removedAt, createdAt: new Date().toISOString() };
      setState((prev) => (prev.currentUserId !== me ? prev : { ...prev, reviewRequests: [asked, ...(prev.reviewRequests ?? []).filter((r) => !(r.kind === kind && r.targetId === id && r.status === 'open'))] }));
    };
    if (!live(me, id)) {
      if (!removedAt) return 'not_removed';
      if ((stateRef.current.reviewRequests ?? []).some((r) => r.kind === kind && r.targetId === id && (r.status === 'open' || r.removedAt === removedAt))) return 'already';
      keep();
      haptics.commit();
      return 'done';
    }
    const result = await remote.requestReview(kind, id, words);
    if (result === 'done') { haptics.commit(); keep(); }
    // Not on this database yet: the ask is hidden everywhere until a refresh finds it there.
    if (result === 'not_ready') setState((prev) => (prev.currentUserId !== me ? prev : { ...prev, reviewsOff: true, reviewRequests: prev.reviewRequests ?? [] }));
    if (result === 'done' || result === 'already') {
      // The server's own rows, so "Review asked" says what it holds.
      const got = await remote.fetchReviewRequests({ mine: me }).catch(() => null);
      if (Array.isArray(got) && stateRef.current.currentUserId === me) setState((prev) => ({ ...prev, reviewRequests: got, reviewsFailed: false }));
    }
    return result;
  }, []);
  const loadOpenReviews = useCallback(async (): Promise<ReviewRequest[] | 'not_ready' | null> => {
    const me = stateRef.current.currentUserId;
    if (!me || !amAdmin()) return [];
    if (!live(me)) return (stateRef.current.reviewRequests ?? []).filter((r) => r.status === 'open');
    return remote.fetchReviewRequests({ open: true }).catch(() => null);
  }, []);
  const keepRemoved = useCallback(async (kind: TakedownKind, id: ID): Promise<'done' | 'no_request' | ModerationResult> => {
    const me = stateRef.current.currentUserId;
    if (!me || !amAdmin()) return 'refused';
    const result = live(me, id) ? await remote.keepRemoved(kind, id).catch(() => 'failed' as const) : 'done';
    if (result === 'done') {
      haptics.commit();
      setState((prev) => closeReview(prev, kind, id, 'kept'));
      return result;
    }
    // Another admin was first, and may have put it back: never shown as this answer going through.
    if (result === 'no_request') { showToast({ title: 'Another admin already answered this one', icon: 'people-outline' }); return result; }
    showToast({
      title: result === 'refused' ? 'Only admins can do that' : result === 'not_ready' ? 'Reviews aren’t switched on yet' : result === 'gone' ? 'It’s already gone' : 'Couldn’t save that. Try again.',
      body: result === 'not_ready' ? 'It needs the database update (migration 20261006000139) first.' : undefined,
      icon: 'alert-circle-outline', long: true,
    });
    return result;
  }, []);
  // Opening someone's followers or following: their follows come in then.
  // Asked as the tap on "20 followers" sets off, and again by the list it opens: one ask while it is out.
  const followAsks = useRef(new Map<string, { at: number; done: Promise<boolean> }>());
  const loadFollowsOf = useCallback((userId: ID): Promise<boolean> => {
    const me = stateRef.current.currentUserId;
    // Nothing to ask (the demo holds them all); signed out of the live app, nobody was asked.
    if (!live(me, userId)) return Promise.resolve(!isSupabaseConfigured || !!me);
    const key = `${me}:${userId}`;
    const had = followAsks.current.get(key);
    if (had && Date.now() - had.at < 2000) return had.done;
    const mine = { at: Date.now(), done: remote.fetchFollowEdges([userId], true).catch(() => null).then((edges) => {
      if (followAsks.current.get(key) === mine) followAsks.current.delete(key);
      // Asked as another account: not this one's to see.
      if (stateRef.current.currentUserId !== me) return false;
      mergeFollowEdges(edges, (e) => e.followerId === userId || e.followingId === userId);
      return !!edges;
    }) };
    followAsks.current.set(key, mine);
    return mine.done;
  }, [mergeFollowEdges]);
  // Whether a chat is with someone you are blocked with (either way), so it cannot be written in.
  const isChatBlocked = useCallback(async (conversationId: ID) => {
    if (!live(stateRef.current.currentUserId, conversationId)) return false;
    return remote.isChatBlocked(conversationId);
  }, []);
  // A chat just opened: fetched as it stands (its people, name, photo and
  // admins as well as its messages), so it never shows an old copy for long.
  const syncConversation = useCallback((conversationId: ID) => refreshChat(conversationId, true), [refreshChat]);
  const watchTyping = useCallback((conversationId: ID, onTyping: (userId: ID, stopped?: boolean) => void) => {
    const me = stateRef.current.currentUserId;
    const none = { ping: () => undefined, stop: () => undefined, off: () => undefined };
    if (!me || !live(me, conversationId)) return none;
    const others = stateRef.current.conversations.find((c) => c.id === conversationId)?.participantIds ?? [];
    try { return remote.typing(conversationId, me, onTyping, others); } catch { return none; }
  }, []);
  // The chat list's "typing…": which of your chats someone is typing in. Returns the way to stop listening.
  const watchInboxTyping = useCallback((onTyping: (conversationId: ID, userId: ID, stopped?: boolean) => void) => {
    const me = stateRef.current.currentUserId;
    if (!me || !live(me)) return () => undefined;
    // Only a chat of yours, and only someone in it: anyone who shares any one
    // chat with you may send to this channel, and could otherwise claim to be
    // typing in a different chat, or to be someone else.
    const inChat = (conversationId: ID, userId: ID) =>
      !!stateRef.current.conversations.find((c) => c.id === conversationId)?.participantIds.includes(userId);
    try {
      return remote.inboxTyping(me, (conversationId, userId, stopped) => {
        if (inChat(conversationId, userId)) onTyping(conversationId, userId, stopped);
      });
    } catch { return () => undefined; }
  }, []);
  // Scrolling up in a chat: the page of messages before the oldest one here.
  const loadOlderMessages = useCallback(async (conversationId: ID) => {
    const me = stateRef.current.currentUserId;
    if (!me || !live(me, conversationId)) return { added: 0, more: false };
    // From the oldest the chat has loaded: a reply's original fetched from further back is not part of it.
    const byId = new Map(stateRef.current.messages.map((m) => [m.id, m]));
    const have = inOrder(stateRef.current.conversations.find((c) => c.id === conversationId)?.messageIds ?? [], byId);
    if (!have.length) return { added: 0, more: false };
    const oldest = have[0];
    const got = await remote.fetchOlderMessages(me, conversationId, oldest.createdAt).catch(() => null);
    if (!got) return { added: 0, more: null };
    const page = unhidden(me, got.messages);
    if (!page.length) return { added: 0, more: got.more };
    setState((prev) => {
      const known = new Set(prev.messages.map((m) => m.id));
      const fresh = page.filter((m) => !known.has(m.id));
      const chat = prev.conversations.find((c) => c.id === conversationId);
      // The whole page joins the chat, a reply's original already here among it too.
      if (!chat || page.every((m) => chat.messageIds.includes(m.id))) return prev;
      const messages = [...fresh, ...prev.messages];
      const inChat = inOrder([...page.map((m) => m.id), ...chat.messageIds], new Map(messages.map((m) => [m.id, m]))).map((m) => m.id);
      return { ...prev, messages, conversations: prev.conversations.map((c) => (c.id === conversationId ? { ...c, messageIds: inChat } : c)) };
    });
    return { added: page.length, more: got.more };
  }, []);
  /**
   * The feed nearing the end of what it holds: the page of posts older than
   * the last one asked for. Resolves with the posts that were added, so the
   * feed can put those pages on the end without re-ordering what you are
   * already looking at; null when the page could not be read.
   */
  const loadMorePosts = useCallback((): Promise<Post[] | null> => {
    // Asked again while a page is on its way (the feed asks on every swipe,
    // and lets go of the earlier answer), it gets that same page, not nothing,
    // so the page is never skipped.
    if (loadingMore.current) return loadingMore.current;
    const { currentUserId: me, feed } = stateRef.current;
    if (simFeedPage.size > 0 && !isSupabaseConfigured) {
      // The simulator proof only: the demo's next page of posts, as the store's would come.
      if (!feed.more) return Promise.resolve([]);
      const run = (async () => {
        await new Promise((r) => setTimeout(r, simFeedPage.ms));
        const page = simHeldPosts.splice(0, simFeedPage.size);
        simLog(`[page] ${page.length} posts, to ${oldestOf(page) ?? '-'}, ${simHeldPosts.length} left`);
        setState((prev) => ({ ...prev, posts: [...prev.posts, ...page], feed: { cursor: oldestOf(page) ?? prev.feed.cursor, more: simHeldPosts.length > 0 } }));
        return page;
      })();
      loadingMore.current = run;
      const done = () => { if (loadingMore.current === run) loadingMore.current = null; };
      run.then(done, done);
      return run;
    }
    if (!live(me) || !feed.more || !feed.cursor) return Promise.resolve([]);
    const run = (async (): Promise<Post[] | null> => {
      // The fresh posts are still on their way (the saved copy is what is listed): the page to ask for is the one after
      // them. A list that fills its page as the app opens used to ask from the copy's end, then again from theirs.
      const opening = loading.current;
      if (!stateRef.current.remoteLoaded && !stateRef.current.freshShown && opening?.me === me) {
        if (await opening.run.catch(() => false)) await drawn(() => stateRef.current.remoteLoaded);
        if (stateRef.current.currentUserId !== me) return [];
      }
      const { cursor } = stateRef.current.feed;
      if (!cursor) return [];
      const lay = readingPosts(me!);
      const got = await remote.fetchMorePosts(cursor).catch(() => null);
      // Not read (the signal went for a moment): there may well be more, so the list is not at its end, and the next ask is
      // for this same page. It used to be taken for the end: "You're all caught up", with older posts never shown.
      // Said as null, not as an empty page: a list that took it for a page with nothing new asked again and again, about
      // eight times, then offered "Show older posts" (sweep Dec 15); it now says it couldn't load them (ActivitiesList).
      if (stateRef.current.currentUserId !== me) return [];
      if (!got) return null;
      const known = new Set(stateRef.current.posts.map((p) => p.id));
      const fresh = got.posts.filter((p) => !known.has(p.id));
      const over = lay(got);
      // A page that came back empty of new posts still moves the cursor on,
      // so the next ask is for older ones and not the same page again.
      const next = { cursor: oldestOf(got.posts) ?? cursor, more: got.more };
      // Put in as background work, a slice at a time between the frames: it lands while a finger is still scrolling, and in
      // one go the page stood still under it (a fifth of a second and more on an ordinary phone). Whoever asked hears of it
      // once it is on the page, not before: a list counts its rows then, and must not take a page still being drawn for one
      // that brought nothing (Activities asked on and on, and stopped at three rows).
      const before = stateRef.current.feed;
      startTransition(() => setState((prev) => ({ ...over(prev), feed: next })));
      await drawn(() => stateRef.current.feed !== before, 10_000);
      return fresh;
    })();
    loadingMore.current = run;
    const done = () => { if (loadingMore.current === run) loadingMore.current = null; };
    run.then(done, done);
    return run;
  }, []);
  /**
   * Opening a profile: that player's posts, however old, so their grid and
   * their counts are whole and not just whatever the feed happened to hold.
   * Asked once per player per session.
   */
  const loadPost = useCallback(async (postId: ID) => {
    if (stateRef.current.posts.some((p) => p.id === postId)) return true;
    if (!live(stateRef.current.currentUserId, postId)) return false;
    const got = await remote.fetchPost(postId);
    if (!got?.posts.length) return false;
    // (While the opening load is still on its way, it is what brings everyone.)
    if (stateRef.current.remoteLoaded) await meet([...got.posts, ...got.comments].map((x) => x.authorId));
    setState((prev) => addPosts(prev, got));
    return true;
  }, []);
  const loadPostsOf = useCallback((userId: ID): Promise<boolean> => {
    const me = stateRef.current.currentUserId;
    // Nothing to ask (the demo holds them all); signed out of the live app, nobody was asked.
    if (!live(me, userId)) return Promise.resolve(!isSupabaseConfigured || !!me);
    const key = `${me}:${userId}`;
    const asked = loadedProfiles.current.get(key);
    if (asked) return asked;
    const ask = (async () => {
      const lay = readingPosts(me!);
      const got = await remote.fetchUserPosts(userId).catch(() => null);
      if (!got || stateRef.current.currentUserId !== me) return false;
      // Taps answering sooner (pressV2's TAP_FAST: admins first): written as background work. The answer lands as the
      // player's page slides in, and the whole app's redraw for it went ahead of any tap meanwhile (Nov 4, owner:
      // "Tapping on someone's profile ... takes way too long to respond").
      const over = lay(got);
      const write = () => setState((prev) => ({ ...addSessionNames(over(prev), got.posts), ...(userId === me ? { ownPostsIn: me } : {}) }));
      if (tapFastOn()) startTransition(write); else write();
      return !got.partial;
    })();
    loadedProfiles.current.set(key, ask);
    void ask.then((ok) => { if (!ok) loadedProfiles.current.delete(key); });
    return ask;
  }, []);
  /**
   * Search looking past the posts the app happens to hold (the newest page,
   * plus feed pages scrolled and profiles opened): the matching posts are
   * fetched and kept like any others, so the search page finds them in place.
   */
  const searchPosts = useCallback(async (term: string) => {
    const key = term.trim().toLowerCase().replace(/\s+/g, ' ');
    if (key.length < 2 || searchedTerms.current.has(key)) return;
    searchedTerms.current.add(key);
    const me = stateRef.current.currentUserId;
    // (The demo's own posts are all here, as they stand: only ones not here are added.)
    const lay = live(me) ? readingPosts(me!) : null;
    // Threads older than the first load's too.
    const [got, threads] = live(me) ? await Promise.all([remote.searchPosts(key).catch(() => null), remote.searchThreads(key).catch(() => null)]) : [await apiSearchPosts(key), null];
    // A failed ask may be asked again on the next keystroke.
    if (!got) searchedTerms.current.delete(key);
    // Asked as another account: not this one's to see.
    if (stateRef.current.currentUserId !== me || (!got && !threads)) return;
    const over = got && lay ? lay(got) : null;
    setState((prev) => { const next = over ? over(prev) : got ? addPosts(prev, got) : prev; return threads ? addThreads(next, threads) : next; });
  }, []);
  /** Opening Saved: everything bookmarked, however far back, posts and threads, not only what the feed and Discussions hold. */
  const loadSavedPosts = useCallback((): Promise<boolean> => {
    const me = stateRef.current.currentUserId;
    if (!me || !live(me)) return Promise.resolve(!isSupabaseConfigured);
    if (loadedSaved.current?.me === me) return loadedSaved.current.ask;
    const began = Date.now();
    const ask = (async () => {
      const s = stateRef.current;
      const lay = readingPosts(me);
      // The saved threads older than the newest 300 come whole, with their replies, and join the others as search's do
      // (only the ones among those 300 were ever listed, sweep Dec 29). The ones that only the saved copy has are asked for
      // too: one that doesn't come was deleted, or isn't yours to see anymore, and goes from here.
      const copied = s.saved.questionIds.filter((id) => copyThreads.current.has(id));
      const [got, threads] = await Promise.all([
        remote.fetchSavedPosts(me).catch(() => null),
        remote.fetchSavedThreads(me, s.saved.questionIds, new Set(s.questions.filter((q) => !copyThreads.current.has(q.id)).map((q) => q.id))).catch(() => null),
      ]);
      if (stateRef.current.currentUserId !== me) return false;
      missedSaved.current = { posts: !got || got.partial, threads: !threads || threads.partial };
      if (!got && !threads) return false;
      const came = new Set(threads?.questions.map((q) => q.id));
      const went = new Set(threads && !threads.partial ? copied.filter((id) => !came.has(id)) : []);
      if (threads && !threads.partial) for (const id of copied) copyThreads.current.delete(id);
      // Every save you have: one taken off on another phone goes here too. What you saved or took off since it was asked
      // stays as you left it, and an answer that stopped part way only adds.
      const since = doing.current.touched(began);
      const over = got ? lay(got) : null;
      // As background work where taps answer sooner, as a player's posts are (loadPostsOf): Profile asks too, for its number.
      const write = () => setState((was) => {
        const prev = threads ? addThreads(withoutThreads(was, went), threads) : was;
        if (!got || !over) return prev;
        const next = over(prev);
        const here = new Set(prev.saved.postIds);
        const theirs = new Set(got.ids);
        const ids = [
          ...prev.saved.postIds.filter((id) => !theirs.has(id) && (got.partial || since.has(`save:${id}`))),
          ...got.ids.filter((id) => here.has(id) || !since.has(`save:${id}`)),
        ];
        return { ...next, saved: { ...next.saved, postIds: ids } };
      });
      if (tapFastOn()) startTransition(write); else write();
      return !!got && !got.partial && !!threads && !threads.partial;
    })();
    const mine = { me, ask };
    loadedSaved.current = mine;
    void ask.then((ok) => { if (!ok && loadedSaved.current === mine) loadedSaved.current = null; });
    return ask;
  }, []);
  const savedMissed = useCallback(() => missedSaved.current, []);
  /**
   * Your activity → Likes: every post you liked, however far back, not only those the feed holds (the newest page and
   * what was scrolled to), which was all its count and list had (sweep Dec 15). As Saved does, above.
   */
  const loadLikedPosts = useCallback((): Promise<boolean> => {
    const me = stateRef.current.currentUserId;
    if (!me || !live(me)) return Promise.resolve(!isSupabaseConfigured);
    if (loadedLiked.current?.me === me) return loadedLiked.current.ask;
    const ask = (async () => {
      const lay = readingPosts(me);
      const got = await remote.fetchLikedPosts(me).catch(() => null);
      if (!got || stateRef.current.currentUserId !== me) return false;
      setState(lay(got));
      return !got.partial;
    })();
    const mine = { me, ask };
    loadedLiked.current = mine;
    void ask.then((ok) => { if (!ok && loadedLiked.current === mine) loadedLiked.current = null; });
    return ask;
  }, []);
  /**
   * Your activity → Upvotes: every thread you upvoted, however far back (the first load brings the newest 300). Kept
   * apart (upvotedThreads), never added to the threads list: they come without their replies, and Discussions would
   * show them as unanswered. The page lists them beside the ones the app holds.
   */
  const loadUpvotedThreads = useCallback((): Promise<boolean> => {
    const me = stateRef.current.currentUserId;
    if (!me || !live(me)) return Promise.resolve(!isSupabaseConfigured);
    if (loadedUpvoted.current?.me === me) return loadedUpvoted.current.ask;
    const ask = (async () => {
      const got = await remote.fetchUpvotedThreads(me).catch(() => null);
      if (!got || stateRef.current.currentUserId !== me) return false;
      upvotedKept.current = { me, threads: got };
      return true;
    })();
    const mine = { me, ask };
    loadedUpvoted.current = mine;
    void ask.then((ok) => { if (!ok && loadedUpvoted.current === mine) loadedUpvoted.current = null; });
    return ask;
  }, []);
  const upvotedThreads = useCallback((): Question[] => {
    const kept = upvotedKept.current;
    return kept && kept.me === stateRef.current.currentUserId ? kept.threads : [];
  }, []);
  // Signed in, the first load brought the newest threads of every topic; older ones come a page at a time, as a guest's do.
  const threadPages = useRef<{ me: ID | null; at: Partial<Record<QuestionTopic | 'all', string>>; ended: Set<QuestionTopic | 'all'> }>({ me: null, at: {}, ended: new Set() });
  const loadThreads = useCallback(async (topic: QuestionTopic | 'all', older: boolean): Promise<boolean | null> => {
    const { currentUserId: me, questions } = stateRef.current;
    if (!me || !live(me)) return false;
    if (threadPages.current.me !== me) threadPages.current = { me, at: {}, ended: new Set() };
    const pages = threadPages.current;
    // Where the first load ended, counted from the newest: one opened from a link may be older still.
    const from = pages.at[topic] ?? questions.map((q) => q.createdAt).sort().reverse()[FIRST_THREADS - 1];
    const more = !!from && !pages.ended.has(topic);
    if (!older || !more) return more;
    const got = await remote.fetchOlderThreads(from, topic === 'all' ? null : topic).catch(() => null);
    if (stateRef.current.currentUserId !== me) return false;
    if (!got) {
      showToast({ title: 'Couldn’t load more threads', body: 'Check your connection and try again.', icon: 'cloud-offline-outline' });
      return true;
    }
    pages.at[topic] = got.oldest ?? from;
    if (!got.more) pages.ended.add(topic);
    setState((prev) => addThreads(prev, got));
    return got.more;
  }, []);
  // Opening a thread: all of its replies, not only the newest that came with the app.
  // A thread's replies, on their way. Replies of yours still being saved as this goes out may not be in what comes back.
  const threadAsks = useRef(new Map<ID, { saving: Set<ID>; at: number; answers: ReturnType<typeof remote.fetchThreadAnswers> }>());
  const askThread = (questionId: ID) => ({ saving: new Set(answerSaves.current.keys()), at: Date.now(), answers: remote.fetchThreadAnswers(questionId) });
  const loadThread = useCallback(async (questionId: ID, applyAfter?: Promise<unknown>) => {
    if (!live(stateRef.current.currentUserId, questionId)) {
      // The simulator's proof only (simThreadFetch): the server's answer as the live app gets it, the same replies as new lists.
      if (simThreadFetch.ms > 0) {
        await simThreadFetch.wait(simThreadFetch.ms);
        if (applyAfter) await applyAfter;
        setState((prev) => ({ ...prev, answers: [...prev.answers], questions: prev.questions.map((q) => (q.id === questionId ? { ...q } : q)) }));
      }
      return;
    }
    // A thread older than the first load's 300 is fetched on its own first. One that only the saved copy has is asked for as
    // well: deleted or taken down since, it goes from here (it opened as a thread with no replies, sweep Dec 30).
    const copied = copyThreads.current.has(questionId);
    if (copied || !stateRef.current.questions.some((q) => q.id === questionId)) {
      const me = stateRef.current.currentUserId;
      const found = await remote.fetchQuestion(questionId);
      if (stateRef.current.currentUserId !== me) return;
      if (copied) copyThreads.current.delete(questionId);
      if (found) setState((prev) => (prev.questions.some((q) => q.id === questionId) ? prev : { ...prev, questions: [found, ...prev.questions] }));
      else if (copied) { setState((prev) => withoutThreads(prev, new Set([questionId]))); return; }
    }
    // Asked for as the tap on it set off (askAhead), or now.
    const ahead = threadAsks.current.get(questionId);
    threadAsks.current.delete(questionId);
    const { saving, at: asked, answers } = ahead && Date.now() - ahead.at < 3000 ? ahead : askThread(questionId);
    const replies = await answers;
    // (Its replies could not be read: said, never taken for a thread with none.)
    if (!replies) throw new Error('thread replies not read');
    if (applyAfter) await applyAfter;
    const touched = doing.current.touched(asked);
    setState((prev) => {
      // What the server sends is the thread now: its votes and pictures, and
      // no replies deleted since. Kept as well: replies of yours not saved
      // yet, or written after this went out, and a vote of yours given since.
      const me = prev.currentUserId;
      const voted = (r: Answer): Answer => {
        const was = me && touched.has(`vote:${r.id}`) ? prev.answers.find((a) => a.id === r.id) : undefined;
        return was ? withVote(r, me!, was.votedBy[me!]) : r;
      };
      const fresh = new Map(replies.map((r) => [r.id, voted(r)]));
      const keep = (a: Answer) => saving.has(a.id) || answerSaves.current.has(a.id) || Date.parse(a.createdAt) >= asked;
      const kept = prev.answers.flatMap((a) => (a.questionId !== questionId ? [a] : fresh.has(a.id) ? [fresh.get(a.id)!] : keep(a) ? [a] : []));
      const known = new Set(kept.map((a) => a.id));
      const answers = [...kept, ...replies.filter((r) => !known.has(r.id))];
      const here = answers.filter((a) => a.questionId === questionId);
      // One your Hidden words hid (migration 117), or a reply under it, is not counted for you, the asker.
      const hiddenIds = new Set(here.filter((a) => a.hiddenByWords).map((a) => a.id));
      const inThread = here.filter((a) => !hiddenIds.has(a.id) && !(a.parentAnswerId && hiddenIds.has(a.parentAnswerId))).sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1)).map((a) => a.id);
      // Nothing new (the app already had every reply, as it was): no change at all, so no page in the app redraws for it.
      // It used to redraw them all on every thread opened (Nov 4).
      const asWas = prev.questions.find((q) => q.id === questionId);
      const accepted = asWas?.acceptedAnswerId && !here.some((a) => a.id === asWas.acceptedAnswerId) ? undefined : asWas?.acceptedAnswerId;
      const same = (a: Answer, b: Answer) => a === b || JSON.stringify(a) === JSON.stringify(b);
      if (asWas && answers.length === prev.answers.length && answers.every((a, i) => same(a, prev.answers[i]))
        && accepted === asWas.acceptedAnswerId && inThread.length === asWas.answerIds.length && inThread.every((aid, i) => aid === asWas.answerIds[i])) return prev;
      return { ...prev, answers, questions: prev.questions.map((q) => (q.id === questionId ? { ...q, answerIds: inThread, acceptedAnswerId: q.acceptedAnswerId && !here.some((a) => a.id === q.acceptedAnswerId) ? undefined : q.acceptedAnswerId } : q)) };
    });
  }, []);
  const loadPinnedQuestion = useCallback(async () => {
    const me = stateRef.current.currentUserId;
    if (!me) return;
    if (!live(me)) {
      const pin = demoApi.demoQuestionOfWeek();
      setState((prev) => ({ ...prev, pinnedQuestion: pin }));
      return;
    }
    const pin = await remote.fetchQuestionOfWeek().catch(() => undefined);
    // Not asked (offline, or before migration 169): what was there stays.
    if (pin === undefined || stateRef.current.currentUserId !== me) return;
    // A pinned thread older than the first load's 300 is fetched on its own.
    if (pin && !stateRef.current.questions.some((q) => q.id === pin.id)) {
      const found = await remote.fetchQuestion(pin.id).catch(() => null);
      if (found) setState((prev) => (prev.questions.some((q) => q.id === pin.id) ? prev : { ...prev, questions: [found, ...prev.questions] }));
    }
    setState((prev) => ({ ...prev, pinnedQuestion: pin }));
  }, []);
  const canPinQuestion = useCallback(async (questionId: ID) => {
    const s = stateRef.current;
    const me = s.currentUserId;
    if (!me || !s.users.find((u) => u.id === me)?.isAdmin) return false;
    if (live(me)) return UUID.test(questionId) ? (await remote.questionPinnable(questionId).catch(() => null)) === true : false;
    // The demo's fixtures carry their own ages.
    const q = s.questions.find((x) => x.id === questionId);
    const author = q ? s.users.find((u) => u.id === q.authorId) : undefined;
    return !!q && !q.removed && !!author && !notKnownAdult(author);
  }, []);
  const pinQuestionOfWeek = useCallback(async (questionId: ID | null) => {
    const s = stateRef.current;
    const me = s.currentUserId;
    if (!me || !s.users.find((u) => u.id === me)?.isAdmin) return false;
    // Teen rules: only a thread by a known adult goes on top for everyone (the server checks the same).
    if (questionId && !(await canPinQuestion(questionId))) return false;
    const pin = questionId ? { id: questionId, pinnedAt: new Date().toISOString() } : null;
    if (live(me)) {
      if (questionId && !UUID.test(questionId)) return false;
      if (!(await remote.pinQuestionOfWeek(questionId).catch(() => false))) return false;
    } else {
      demoApi.setDemoQuestionOfWeek(pin);
    }
    haptics.commit();
    setState((prev) => ({ ...prev, pinnedQuestion: pin }));
    return true;
  }, [canPinQuestion]);
  // Only real accounts and real posts are recorded; the demo records nothing.
  const noteFeedSignal = useCallback((signal: FeedSignal) => {
    if (!live(stateRef.current.currentUserId, signal.id)) return;
    queueFeedSignal(signal);
  }, []);
  const recordView = useCallback((targetKind: 'post' | 'question', targetId: ID) => {
    const key = `${targetKind}:${targetId}`;
    if (seenThisSession.current.has(key)) return;
    seenThisSession.current.add(key);
    // A thread's view count is shown nowhere and sent nowhere: counting it only redrew every page in the app, about a
    // tenth of a second of the phone's time just as a thread opened (Nov 4). Posts and clips still count theirs.
    if (targetKind === 'question') return;
    if (live(stateRef.current.currentUserId, targetId)) { remote.bumpViews(targetId); return; }
    // A view count is never what you are looking at: background work, so the
    // page turn that recorded it is not held up by every screen redrawing.
    startTransition(() => setState((prev) => ({
      ...prev,
      posts: prev.posts.map((p) =>
        p.id === targetId ? { ...p, views: (p.views ?? 0) + 1 } : p,
      ),
    })));
  }, []);

  const toggleSavePost = useCallback((postId: ID, quiet?: boolean, was?: ID[]) => {
    // Which way from the last tap, not the store a beat behind (see `asked`).
    const key = `save:${postId}`;
    const saving = !intended(key, stateRef.current.saved.postIds.includes(postId));
    asked.current.set(key, { on: saving, at: Date.now() });
    {
      const me = stateRef.current.currentUserId;
      saving ? haptics.tap() : haptics.untap();
      if (live(me, postId)) {
        saveSwitch(key, me!, !saving, saving, () => remote.setSaved(postId, me!, saving), (has) => {
          asked.current.delete(key);
          setState((prev) => ({
            ...prev,
            saved: { ...prev.saved, postIds: !has ? prev.saved.postIds.filter((id) => id !== postId) : prev.saved.postIds.includes(postId) ? prev.saved.postIds : [postId, ...prev.saved.postIds] },
            // The public tally back too, as a like's is (toggleLike): a clip's save count and the feed's ranking read it.
            posts: prev.posts.map((p) => (p.id === postId ? { ...p, savedBy: withOrWithout(p.savedBy ?? [], me!, has) } : p)),
          }));
        });
      }
      // Saving says so with the filled bookmark; taking one off can be a slip.
      // Saved again: its "Removed from saved · Undo" note, if still up, has nothing left to say.
      const removedNote = removedNotes.current.get(key);
      if (saving && removedNote !== undefined) { removedNotes.current.delete(key); toast.withdraw(removedNote); }
      if (!saving && !quiet) {
        const before = stateRef.current.saved.postIds;
        removedNotes.current.set(key, offerUndo('Removed from saved', () => !stateRef.current.saved.postIds.includes(postId), () => toggleSavePost(postId, true, before), { icon: 'bookmark-outline' }));
      }
    }
    setState((prev) => {
      const me = prev.currentUserId;
      // Set to what was asked, never flipped (see toggleLike).
      if (prev.saved.postIds.includes(postId) === saving) return prev;
      return {
        ...prev,
        saved: {
          ...prev.saved,
          postIds: saving
            ? was ? putBackId(prev.saved.postIds, was, postId) : [postId, ...prev.saved.postIds]
            : prev.saved.postIds.filter((id) => id !== postId),
        },
        // savedBy is the public tally; saved.postIds is just this user's shelf.
        posts: prev.posts.map((p) => {
          if (p.id !== postId || !me) return p;
          const savedBy = p.savedBy ?? [];
          return {
            ...p,
            savedBy: saving ? [...new Set([...savedBy, me])] : savedBy.filter((id) => id !== me),
          };
        }),
      };
    });
  }, []);

  const toggleSaveQuestion = useCallback((questionId: ID, quiet?: boolean, was?: ID[]) => {
    // Which way from the last tap, and the buzz with the tap itself, as a post's bookmark: inside the update it waited for
    // React to get round to redrawing, and could come twice.
    const key = `saveq:${questionId}`;
    const saving = !intended(key, stateRef.current.saved.questionIds.includes(questionId));
    asked.current.set(key, { on: saving, at: Date.now() });
    saving ? haptics.tap() : haptics.untap();
    const removedNote = removedNotes.current.get(key);
    if (saving && removedNote !== undefined) { removedNotes.current.delete(key); toast.withdraw(removedNote); }
    if (!saving && !quiet) {
      const before = stateRef.current.saved.questionIds;
      removedNotes.current.set(key, offerUndo('Removed from saved', () => !stateRef.current.saved.questionIds.includes(questionId), () => toggleSaveQuestion(questionId, true, before), { icon: 'bookmark-outline' }));
    }
    setState((prev) => {
      const me = prev.currentUserId;
      // Set to what was asked, never flipped (see toggleLike).
      if (prev.saved.questionIds.includes(questionId) === saving) return prev;
      return {
        ...prev,
        saved: {
          ...prev.saved,
          questionIds: saving
            ? was ? putBackId(prev.saved.questionIds, was, questionId) : [questionId, ...prev.saved.questionIds]
            : prev.saved.questionIds.filter((id) => id !== questionId),
        },
        questions: prev.questions.map((q) => {
          if (q.id !== questionId || !me) return q;
          const savedBy = q.savedBy ?? [];
          return {
            ...q,
            savedBy: saving ? [...new Set([...savedBy, me])] : savedBy.filter((id) => id !== me),
          };
        }),
      };
    });
  }, []);

  /* ------------------------------- Messaging ------------------------------ */

  /*
   * A new one-to-one chat starts on this phone and reaches the server with
   * its first message (Instagram's way). Opening one and backing out leaves
   * nothing in the other person's inbox, and asks nothing of the server
   * (asking about someone who doesn't follow you counts towards the day's
   * limit, migration 109). The first message waits for the server to start
   * the chat (open_conversation) before it is saved: saved any sooner, the
   * database refused it as from someone not in the chat.
   */
  // Chats started here and not yet on the server: who each is with, by its id here.
  const draftChats = useRef(new Map<ID, ID>());
  // A chat being started right now, so two quick sends ask the server once.
  const startingChats = useRef(new Map<ID, Promise<ID | null | 'failed'>>());
  // Chats here the server keeps under another id (it already had one with
  // that person): the id each moved to, so a chat screen opened on the old one follows it.
  const foldedChats = useRef(new Map<ID, ID>());
  const resolveChatId = useCallback((conversationId: ID): ID => {
    let at = conversationId;
    for (let hops = 0; hops < 5 && foldedChats.current.has(at); hops += 1) at = foldedChats.current.get(at)!;
    return at;
  }, []);

  const isDraftChat = useCallback((conversationId: ID) => draftChats.current.has(resolveChatId(conversationId)), [resolveChatId]);

  /** Returns the existing 1:1 thread with a user, creating one if needed. A group with just the two of you is never it. */
  const openConversationWith = useCallback(
    (userId: ID): ID => {
      const me = requireUser();
      const existing = findDirectChat(stateRef.current.conversations, me, userId);
      if (existing) return existing.id;

      const conversation: Conversation = {
        id: nextId('cv'),
        participantIds: [me, userId],
        messageIds: [],
        updatedAt: new Date().toISOString(),
        unreadCount: 0,
      };
      setState((prev) => ({ ...prev, conversations: [conversation, ...prev.conversations] }));
      // On this phone only, until its first message (startChat).
      if (live(me, userId)) draftChats.current.set(conversation.id, userId);
      return conversation.id;
    },
    [requireUser],
  );

  /**
   * Makes sure a chat is on the server before something is saved in it.
   * Any chat the server already has comes straight back. One started on this
   * phone is started there now (once, however many sends are waiting): the
   * server's id comes back, which is a different one when it already had a
   * chat with that person (this one folds into it). Null when the server
   * said no (blocked, past the day's limit, or someone not known to be an
   * adult who doesn't follow you): the chat and what was waiting in it go,
   * and a note says why. 'failed' when there was no answer: it stays on this
   * phone, and the next send (or a retry) asks again.
   */
  const startChat = useCallback((conversationId: ID): Promise<ID | null | 'failed'> => {
    const chatId = resolveChatId(conversationId);
    const other = draftChats.current.get(chatId);
    if (!other) return Promise.resolve(chatId);
    const asking = startingChats.current.get(chatId);
    if (asking) return asking;
    const me = stateRef.current.currentUserId;
    const ask = remote.openConversation(other, chatId).catch(() => 'failed' as const).then((standing): ID | null | 'failed' => {
      startingChats.current.delete(chatId);
      // Signed out or into another account meanwhile: nothing more to do here.
      if (standing === 'failed' || stateRef.current.currentUserId !== me) return 'failed';
      draftChats.current.delete(chatId);
      if (standing === null || standing === 'blocked' || standing === 'limit') {
        setState((prev) => ({
          ...prev,
          conversations: prev.conversations.filter((c) => c.id !== chatId),
          messages: prev.messages.filter((m) => m.conversationId !== chatId),
        }));
        showToast({ title: standing === 'blocked' ? "You can’t message this account" : standing === 'limit' ? LIMIT_NOTE : chatLockNoteFor(stateRef.current.users, other), icon: 'lock-closed-outline', long: true });
        return null;
      }
      if (standing !== chatId) {
        // The database already had one: this one folds into it.
        foldedChats.current.set(chatId, standing);
        setState((prev) => foldChatInto(prev, chatId, standing));
      }
      return standing;
    });
    startingChats.current.set(chatId, ask);
    return ask;
  }, [resolveChatId]);

  /**
   * Saves one of your messages, starting its chat on the server first when
   * it is still only on this phone. 'gone' when the server would not start
   * the chat: the chat, this message with it, has already been taken away.
   */
  const saveMessage = useCallback(async (message: Message): Promise<'refused' | 'blocked' | 'failed' | 'gone' | void> => {
    const chatId = await startChat(message.conversationId);
    if (chatId === 'failed') return 'failed';
    if (chatId === null) return 'gone';
    return remote.insertMessage({ ...message, conversationId: chatId, sending: undefined, failed: undefined });
  }, [startChat]);

  const makeMessage = useCallback((conversationId: ID, senderId: ID, body: string, kind: Message['kind'] = 'text', sharedId?: ID): Message => ({
    id: nextId('m'), conversationId, senderId, body, createdAt: new Date().toISOString(), kind, sharedId,
  }), []);
  const appendMessage = useCallback(
    (prev: AppState, message: Message): AppState => {
      if (prev.messages.some((m) => m.id === message.id)) return prev;
      const { conversationId, senderId } = message;
      return {
        ...prev,
        messages: [...prev.messages, message],
        conversations: prev.conversations.map((c) =>
          c.id === conversationId
            // A message from the other person counts as unread until the thread is opened (an event line never does).
            ? { ...c, messageIds: [...c.messageIds, message.id], updatedAt: message.createdAt, unreadCount: senderId === prev.currentUserId || message.kind === 'system' ? c.unreadCount : (c.unreadCount ?? 0) + 1 }
            : c,
        ),
      };
    },
    [],
  );

  const demoIncoming = useCallback((kind: 'one' | 'group' | 'pile') => {
    const me = stateRef.current.currentUserId;
    if (isSupabaseConfigured || !me) return;
    const { conversations: chats, blockedIds: blocked } = stateRef.current;
    // Newest first, the way the inbox lists them; never a chat with someone you blocked.
    const open = chats
      .filter((c) => c.participantIds.includes(me) && c.participantIds.some((id) => id !== me && !blocked.includes(id)))
      .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
    const direct = open.filter((c) => !isGroupChat(c));
    const groups = open.filter((c) => isGroupChat(c));
    // In a group, the reply comes from its last-listed member (June, in the demo's Wakefield crew).
    const sender = (c: Conversation) => c.participantIds.filter((id) => id !== me).pop()!;
    type Reply = { chat?: Conversation; body: string; court?: { name: string; lat: number; lng: number } };
    const plan: Reply[] = kind === 'group'
      ? [{ chat: groups[0], body: 'Running ten minutes late, but count me in.' }]
      : kind === 'pile'
        ? [
          { chat: direct[0], body: 'Running ten minutes late.' },
          { chat: direct[0], body: 'Save me a court?' },
          { chat: direct[1], body: 'Griffith Park Riverside Courts', court: { name: 'Griffith Park Riverside Courts', lat: 34.1105, lng: -118.2721 } },
          { chat: direct[2], body: 'Same time next week?' },
          { chat: groups[0], body: 'Who’s bringing balls?' },
        ]
        : [{ chat: direct[0], body: 'Running ten minutes late.' }];
    // A beat apart, the way real ones land, so the banner's queue can be seen working.
    plan.forEach(({ chat, body, court }, i) => {
      if (!chat) return;
      setTimeout(() => {
        const message: Message = court ? { ...makeMessage(chat.id, sender(chat), body), kind: 'court', place: court } : makeMessage(chat.id, sender(chat), body);
        startTransition(() => setState((prev) => appendMessage(prev, message)));
        heardMessage(message);
      }, i * 350);
    });
  }, [makeMessage, appendMessage]);

  // Your messages deleted while still "Sending…": the save already on its way
  // can't be stopped, so each is unsent the moment the server has it (see
  // calledBack), and it never reaches anyone.
  const withdrawn = useRef(new Set<ID>());
  /**
   * Whether a message of yours is still wanted while its photos or recording go up: false once it was taken back, or left
   * the chat any other way. Not drawn yet is not gone: asked in the very moment it was sent, before the screen had it, a
   * photo sent with the Send button stopped there without a word (Dec 14).
   */
  const stillWanted = (messageId: ID) => {
    let drawn = false;
    return () => {
      if (stateRef.current.messages.some((m) => m.id === messageId)) { drawn = true; return true; }
      return !drawn && !withdrawn.current.has(messageId);
    };
  };
  /** Voice recordings this phone put up itself (deliverVoice): only these are ever taken down if their message never lands. */
  const voiceUploads = useRef(new Set<string>());
  /** After a message's save: true when it was deleted meanwhile, and it is then taken back off the server (its photos too). */
  const calledBack = (messageId: ID, result: 'refused' | 'blocked' | 'failed' | 'gone' | void, photos: ChatPhoto[] = []) => {
    if (!withdrawn.current.delete(messageId)) return false;
    // Refused (or its chat never started): it never got there. Failed: it may have got there all the same, so it is unsent anyway.
    if (result !== 'refused' && result !== 'blocked' && result !== 'gone') {
      const hosted = photos.map((p) => p.path).filter((path) => !isLocalMedia(path));
      void doing.current.follow(`gone:${messageId}`, remote.unsendMessage(messageId)).then(() => { if (hosted.length) void remote.removeChatPhotos(hosted); });
    }
    return true;
  };

  /**
   * A message refused for its words (migration 117): it would be refused on
   * every try, so it comes out of the chat rather than staying "Not sent",
   * and the toast says why. Its photos, already up, come down again.
   */
  const takeBackRefused = (message: Message, photos: ChatPhoto[] = []) => {
    // Found by the message, not its chat's id: a chat started with it may have taken the server's id meanwhile.
    setState((prev) => ({
      ...prev,
      messages: prev.messages.filter((m) => m.id !== message.id),
      conversations: prev.conversations.map((c) => (c.messageIds.includes(message.id) ? { ...c, messageIds: c.messageIds.filter((mid) => mid !== message.id) } : c)),
    }));
    const hosted = photos.map((p) => p.path).filter((path) => !isLocalMedia(path));
    if (hosted.length) void remote.removeChatPhotos(hosted);
    showToast({ title: 'Not sent', body: 'It has words that break CourtSide’s rules.', icon: 'alert-circle-outline', long: true });
  };

  const sendMessage = useCallback(
    (conversationId: ID, body: string, replyToId?: ID): Promise<'blocked' | undefined> => {
      haptics.commit();
      const me = requireUser();
      const trimmed = body.trim();
      if (!trimmed) return Promise.resolve(undefined);
      // A screen still on a new chat's first id: the id it goes by now.
      conversationId = resolveChatId(conversationId);
      const sending = live(me, conversationId);
      // "Sending…" under it until the server has it.
      const message: Message = { ...makeMessage(conversationId, me, trimmed), ...(replyToId ? { replyToId } : null), ...(sending ? { sending: true } : null) };
      setState((prev) => appendMessage(prev, message));
      if (!sending) return Promise.resolve(undefined);
      // A new chat's first message waits for the chat to start on the server (saveMessage).
      return saveMessage(message).catch(() => 'failed' as const).then((result): 'blocked' | undefined => {
        if (calledBack(message.id, result)) return undefined;
        // Its chat was refused: chat and message have gone, and the note said why.
        if (result === 'gone') return undefined;
        if (result === 'blocked') { takeBackRefused(message); return 'blocked'; }
        setState((prev) => ({ ...prev, messages: prev.messages.map((m) => (m.id === message.id ? { ...m, sending: undefined, ...(result === 'failed' ? { failed: true } : null) } : m)) }));
        if (result === 'failed') return undefined;
        if (result !== 'refused') return undefined;
        // The id the chat goes by now (a new one may have taken the server's).
        const chatId = resolveChatId(conversationId);
        setState((prev) => ({
          ...prev,
          messages: prev.messages.filter((m) => m.id !== message.id),
          conversations: prev.conversations.map((c) => (c.id === chatId ? { ...c, messageIds: c.messageIds.filter((mid) => mid !== message.id) } : c)),
        }));
        // A block only locks one-to-one chats; in a group the likely reason is no longer being in it.
        const chat = stateRef.current.conversations.find((c) => c.id === chatId);
        // Re-read the group first: if you were taken out, that says so ("You’re no longer in …") and this note would be one too many.
        if (chat && isGroupChat(chat)) {
          void refreshChat(chatId).then(() => {
            if (stateRef.current.conversations.some((c) => c.id === chatId)) showToast({ title: 'You can’t send messages in this chat', icon: 'lock-closed-outline' });
          });
          return undefined;
        }
        showToast({ title: "You can’t message this account", icon: 'lock-closed-outline' });
        return undefined;
      });
    },
    [requireUser, appendMessage, makeMessage, refreshChat, saveMessage, resolveChatId],
  );

  /** A message of yours changed in place (sent at last, failed, its recording now up), found by its id. */
  const patchMessage = useCallback((messageId: ID, patch: Partial<Message>) => {
    setState((prev) => ({ ...prev, messages: prev.messages.map((m) => (m.id === messageId ? { ...m, ...patch } : m)) }));
  }, []);

  const sendCourt = useCallback((conversationId: ID, place: { id?: string; name: string; lat: number; lng: number; count?: number }, replyToId?: ID) => {
    haptics.commit();
    const me = requireUser();
    conversationId = resolveChatId(conversationId);
    const sending = live(me, conversationId);
    // "Sending…" under it until the server has it, as a message of words.
    const message: Message = { ...makeMessage(conversationId, me, place.name), kind: 'court', place, ...(replyToId ? { replyToId } : null), ...(sending ? { sending: true } : null) };
    setState((prev) => appendMessage(prev, message));
    if (sending) void saveMessage(message).catch(() => 'failed' as const).then((result) => {
      if (calledBack(message.id, result) || result === 'gone') return;
      if (result === 'blocked') { takeBackRefused(message); return; }
      patchMessage(message.id, { sending: undefined, ...(result === 'failed' || result === 'refused' ? { failed: true } : null) });
      if (result === 'refused') void refreshChat(resolveChatId(conversationId));
    });
  }, [requireUser, appendMessage, makeMessage, refreshChat, patchMessage, saveMessage, resolveChatId]);

  /** This account is suspended, found out with the app open: said as that, and marked on the copy held here. */
  const saySuspended = useCallback(() => {
    sayWhy(SUSPENDED_NOTE);
    setState((prev) => (prev.currentUserId && !prev.users.find((u) => u.id === prev.currentUserId)?.suspended ? markSuspended(prev, prev.currentUserId, true) : prev));
  }, []);
  /** After a refusal that leaves it open: the server is asked, and only a suspended account is told so. */
  const sayIfSuspended = useCallback(async () => {
    const me = stateRef.current.currentUserId;
    if (me && live(me) && (await remote.suspendedAmong([me]).catch(() => null))?.length && stateRef.current.currentUserId === me) saySuspended();
  }, [saySuspended]);

  /**
   * Puts a voice note's recording up (when it is still only on this phone),
   * then saves the message. A retry goes through here too, so a recording
   * whose upload failed is uploaded again rather than saved with an address
   * only the sender's phone can play. "Sending…" until the server has it.
   */
  const deliverVoice = useCallback(async (message: Message) => {
    const me = stateRef.current.currentUserId;
    const audio = message.audio;
    if (!me || !audio) return;
    const stillThere = stillWanted(message.id);
    let url = audio.url;
    if (!/^https?:/i.test(url)) {
      try { url = await uploadMedia(me, url, 'audio'); } catch {
        patchMessage(message.id, { sending: undefined, failed: true });
        void sayIfSuspended();
        return;
      }
      voiceUploads.current.add(url);
      // Kept on the message as soon as it is up, so a retry after this only saves it.
      patchMessage(message.id, { audio: { ...audio, url } });
    }
    // The recording comes down again only when this phone put it up for this
    // message and nothing else here plays it. A forward (or its retry) reuses
    // another message's recording, which must keep playing there.
    const dropRecording = () => {
      if (voiceUploads.current.has(url) && !stateRef.current.messages.some((m) => m.id !== message.id && m.audio?.url === url)) void remote.removeMedia(me, [url]);
    };
    // Unsent while it went up: nothing is saved, and the recording comes down again.
    if (!stillThere()) { withdrawn.current.delete(message.id); dropRecording(); return; }
    const result = await saveMessage({ ...message, audio: { ...audio, url } }).catch(() => 'failed' as const);
    // Deleted meanwhile (unsent as it lands), or its chat refused: the recording, already up, comes down again.
    if (calledBack(message.id, result) || result === 'gone') { dropRecording(); return; }
    if (result === 'blocked') { dropRecording(); takeBackRefused(message); return; }
    patchMessage(message.id, { sending: undefined, ...(result === 'failed' || result === 'refused' ? { failed: true } : null) });
    if (result === 'refused') void refreshChat(resolveChatId(message.conversationId));
  }, [refreshChat, patchMessage, saveMessage, resolveChatId, sayIfSuspended]);

  const sendVoice = useCallback((conversationId: ID, recording: VoiceRecording, replyToId?: ID) => {
    haptics.commit();
    const me = requireUser();
    conversationId = resolveChatId(conversationId);
    const sending = live(me, conversationId);
    const message: Message = { ...makeMessage(conversationId, me, 'Voice note'), kind: 'voice', audio: { url: recording.uri, ms: recording.ms, levels: recording.levels }, ...(replyToId ? { replyToId } : null), ...(sending ? { sending: true } : null) };
    setState((prev) => appendMessage(prev, message));
    if (sending) void deliverVoice(message);
  }, [requireUser, appendMessage, makeMessage, deliverVoice, resolveChatId]);

  /**
   * Puts a photo message's photos up, one after another (the bubble's ring
   * fills as they go), then saves the message. Photos already up (a retry
   * after a failure part way) are not sent again. If the message was
   * unsent while its photos were still going up, they are taken back down
   * and nothing is saved. Resolves 'blocked' when the caption's words were
   * refused (migration 117).
   */
  const deliverPhotos = useCallback(async (message: Message): Promise<'blocked' | undefined> => {
    const me = stateRef.current.currentUserId;
    const photos = message.photos ?? [];
    if (!me || !photos.length) return undefined;
    const setFailed = () => patchMessage(message.id, { sending: undefined, failed: true });
    const stillThere = stillWanted(message.id);
    const sent: ChatPhoto[] = [];
    setSendProgress(message.id, 0);
    // A new chat starts on the server first: its photos' shelf is only open to the chat's people.
    const chatId = await startChat(message.conversationId).catch(() => 'failed' as const);
    if (chatId === 'failed' || chatId === null) {
      clearSendProgress(message.id);
      // Deleted meanwhile: nothing went up, so nothing more to do.
      const deleted = withdrawn.current.delete(message.id);
      // Refused: the chat, with this message, has gone (and the note said why).
      if (chatId === 'failed' && !deleted) setFailed();
      return undefined;
    }
    try {
      for (let i = 0; i < photos.length; i += 1) {
        const photo = photos[i];
        // Unsent part way: stop sending, and see to the ones already up below.
        if (!stillThere()) break;
        if (!isLocalMedia(photo.path)) { sent.push(photo); continue; }
        const up = await uploadChatPhoto(me, chatId, photo, (f) => setSendProgress(message.id, (i + f) / photos.length));
        keepLocalCopy(up.path, photo.path);
        sent.push(up);
        // Kept on the message as each lands, so a retry only sends the rest.
        const now = [...sent, ...photos.slice(i + 1)];
        setState((prev) => ({ ...prev, messages: prev.messages.map((m) => (m.id === message.id ? { ...m, photos: now } : m)) }));
      }
    } catch (error) {
      clearSendProgress(message.id);
      setFailed();
      // A photo the phone could not re-draw will not go on a retry either: say so.
      if (error instanceof Error && error.message === CHAT_PHOTO_UNREADABLE) showToast({ title: 'Couldn’t send that photo', body: 'This photo couldn’t be prepared. Try another one.', icon: 'image-outline' });
      // The photos' store turns a suspended account down without saying why.
      else void sayIfSuspended();
      return undefined;
    }
    if (!stillThere()) {
      withdrawn.current.delete(message.id);
      clearSendProgress(message.id);
      const hosted = sent.map((p) => p.path).filter((path) => !isLocalMedia(path));
      if (hosted.length) void remote.removeChatPhotos(hosted);
      return undefined;
    }
    const hosted: Message = { ...message, conversationId: chatId, photos: sent, failed: undefined, sending: undefined };
    const result = await remote.insertMessage(hosted).catch(() => 'failed' as const);
    clearSendProgress(message.id);
    if (calledBack(message.id, result, sent)) return undefined;
    if (result === 'blocked') { takeBackRefused(message, sent); return 'blocked'; }
    if (result === 'failed' || result === 'refused') setFailed();
    else patchMessage(message.id, { sending: undefined });
    if (result === 'refused') void refreshChat(chatId);
    return undefined;
  }, [refreshChat, patchMessage, startChat]);

  const sendPhotos = useCallback((conversationId: ID, picked: { uri: string; width: number; height: number }[], caption = '', replyToId?: ID): Promise<'blocked' | undefined> => {
    const photos: ChatPhoto[] = picked.slice(0, MAX_CHAT_PHOTOS).map((p) => ({ path: p.uri, w: Math.max(1, p.width), h: Math.max(1, p.height) }));
    if (!photos.length) return Promise.resolve(undefined);
    haptics.commit();
    const me = requireUser();
    conversationId = resolveChatId(conversationId);
    const sending = live(me, conversationId);
    const message: Message = { ...makeMessage(conversationId, me, caption.trim(), 'photo'), photos, ...(replyToId ? { replyToId } : null), ...(sending ? { sending: true } : null) };
    setState((prev) => appendMessage(prev, message));
    // The demo has nowhere to put them: they stay as they are, on this device.
    return sending ? deliverPhotos(message).catch(() => undefined) : Promise.resolve(undefined);
  }, [requireUser, appendMessage, makeMessage, deliverPhotos, resolveChatId]);

  /* Group chats. Most changes show at once and are saved afterwards; when the
     server says no, it is put back and a note says why. Starting a group and
     adding people are the exceptions: they wait for the server, so a no
     leaves the picker as it was and the picker itself says why, naming who
     when the app can tell. A real account's event lines ("You added Dev")
     come from the server; the demo, with no server, writes its own. */

  /** A demo event line, worded the way the server writes one (the chat words it from `event` for whoever reads it). */
  const eventLine = useCallback((conversationId: ID, me: ID, event: ChatEvent): Message => {
    const line: Message = { ...makeMessage(conversationId, me, '', 'system'), event };
    return { ...line, body: eventText(line, stateRef.current.users, null) };
  }, [makeMessage]);

  /**
   * Who of these people follow you, asked of the server again (see
   * recheckFollows in AppActions). Their follows of you are swapped for the
   * fresh answer, so one taken back since the app opened goes and a new one
   * arrives; the state is only touched when something changed.
   */
  const recheckFollows = useCallback(async (userIds: ID[]): Promise<ID[]> => {
    const me = stateRef.current.currentUserId;
    if (!me) return [];
    const want = Array.from(new Set(userIds.filter((id) => !!id && id !== me)));
    const followingMe = (edges: { followerId: ID; followingId: ID }[]) => want.filter((id) => edges.some((e) => e.followerId === id && e.followingId === me));
    const asked = want.filter((id) => live(me, id));
    if (!asked.length) return followingMe(stateRef.current.followEdges);
    const fresh = await remote.fetchFollowersAmong(me, asked).catch(() => null);
    // No answer (no connection): what the app already had stands.
    if (!fresh || stateRef.current.currentUserId !== me) return followingMe(stateRef.current.followEdges);
    const askedSet = new Set(asked);
    const stale = (e: { followerId: ID; followingId: ID }) => askedSet.has(e.followerId) && e.followingId === me;
    const before = stateRef.current.followEdges.filter(stale).map((e) => e.followerId).sort().join();
    const toMe = Array.from(new Set(fresh)).map((id) => ({ followerId: id, followingId: me }));
    if (before !== toMe.map((e) => e.followerId).sort().join()) {
      setState((prev) => ({ ...prev, followEdges: [...prev.followEdges.filter((e) => !stale(e)), ...toMe] }));
    }
    return followingMe([...stateRef.current.followEdges.filter((e) => !stale(e)), ...toMe]);
  }, []);

  /**
   * After the server refused to put people in a group, who it was about, when
   * the app can tell. For 'teen' it first re-reads whom those people follow:
   * the likely reason it got past the picker is that one of them unfollowed
   * you since the app loaded, and the fresh follows also put the lock back
   * on them in the pickers. For 'blocked' it can only name the one person
   * being added (who they are blocked with stays private).
   */
  const whoCantJoin = useCallback(async (why: Extract<GroupOutcome, { ok: false }>['why'], ids: ID[]): Promise<ID[]> => {
    const me = stateRef.current.currentUserId;
    if (!me) return [];
    if (why === 'blocked') return ids.length === 1 ? ids : [];
    if (why !== 'teen') return [];
    const following = await recheckFollows(ids);
    // The server's answer, asked again: the app's may be from before an unfollow.
    const told = await askOpenness(ids.filter((id) => !following.includes(id)), true);
    const users = stateRef.current.users;
    // Anyone who doesn't follow you and isn't known to be an adult.
    return ids.filter((id) => !following.includes(id) && !openToYou(id, users.find((u) => u.id === id), me, [], ageSource(stateRef.current, id), told));
  }, [recheckFollows, askOpenness]);

  /** A group with the people picked (two or more others) and an optional name. */
  const createGroup = useCallback(async (memberIds: ID[], title?: string): Promise<GroupOutcome | null> => {
    const me = requireUser();
    const others = Array.from(new Set(memberIds.filter((id) => !!id && id !== me)));
    if (others.length < 2) return null;
    if (others.length + 1 > GROUP_CAP) return { ok: false, why: 'full', who: [] };
    const groupTitle = cleanTitle(title);
    const send = sendAs('cv', [[...others].sort(), groupTitle]);
    const wanted = send.id;
    const made = (id: ID): Conversation => ({
      id, participantIds: [me, ...others], messageIds: [], updatedAt: new Date().toISOString(), unreadCount: 0,
      isGroup: true, title: groupTitle, createdBy: me, adminIds: [me],
    });
    // Once each: the server's own copy may have arrived first, live.
    const put = (id: ID) => setState((prev) => (prev.conversations.some((c) => c.id === id) ? prev : { ...prev, conversations: [made(id), ...prev.conversations] }));
    if (!live(me, wanted, ...others)) {
      haptics.commit();
      put(wanted);
      const line = eventLine(wanted, me, { type: 'created', title: groupTitle });
      setState((prev) => appendMessage(prev, line));
      return { ok: true, id: wanted };
    }
    // A real group waits for the server's yes before it shows. Opening it at
    // once and then taking it away on a no threw the picks away and left only
    // a toast that was gone before it could be read.
    const result = await remote.createGroup(others, groupTitle, wanted).catch(() => 'failed' as const);
    if (result === 'failed') send.unsure();
    if (stateRef.current.currentUserId !== me) return { ok: false, why: 'failed', who: [] };
    if (isRefusal(result)) {
      const why = result === 'not-admin' ? 'failed' : result;
      return { ok: false, why, who: await whoCantJoin(why, others) };
    }
    haptics.commit();
    put(result);
    // Its "created" line and anything else the server added.
    void refreshChat(result);
    return { ok: true, id: result };
  }, [requireUser, appendMessage, eventLine, refreshChat, whoCantJoin]);

  /** Anyone in a group can add people, up to GROUP_CAP in all. Someone not known to be an adult must follow you (as for a one-to-one chat). */
  const addGroupMembers = useCallback(async (conversationId: ID, memberIds: ID[]): Promise<GroupOutcome> => {
    const me = requireUser();
    const chat = stateRef.current.conversations.find((c) => c.id === conversationId);
    if (!chat || !isGroupChat(chat) || !chat.participantIds.includes(me)) return { ok: false, why: 'failed', who: [] };
    const newcomers = Array.from(new Set(memberIds.filter((id) => !!id && id !== me && !chat.participantIds.includes(id))));
    // Everyone picked is in already: nothing to do, and nothing went wrong.
    if (!newcomers.length) return { ok: true, id: conversationId };
    if (newcomers.length > GROUP_CAP - chat.participantIds.length) return { ok: false, why: 'full', who: [] };
    const put = (ids: ID[]) => setState((prev) => ({
      ...prev,
      conversations: prev.conversations.map((c) => (c.id === conversationId ? { ...c, participantIds: [...c.participantIds, ...ids.filter((id) => !c.participantIds.includes(id))] } : c)),
    }));
    if (!live(me, conversationId, ...newcomers)) {
      haptics.commit();
      put(newcomers);
      const line = eventLine(conversationId, me, { type: 'added', targetIds: newcomers });
      setState((prev) => appendMessage(prev, line));
      return { ok: true, id: conversationId };
    }
    // Waits for the server, so a no leaves the picker open with the picks still ticked.
    const result = await remote.addGroupMembers(conversationId, newcomers).catch(() => 'failed' as const);
    // In: only those the server actually added show here (a database before
    // migration 54 stops at its first no); its "added" line then brings the
    // group fully up to date.
    if (Array.isArray(result)) { haptics.commit(); put(result); return { ok: true, id: conversationId }; }
    // Said of whoever is suspended: usually one of those picked ("can't be added"), and of you only if it is so.
    if (result === 'suspended') void sayIfSuspended();
    const why = result === 'not-admin' ? 'failed' : result === 'suspended' ? 'blocked' : result;
    // Full by the server's count but not by this phone's: people were added
    // from somewhere else meanwhile. Re-read the group so the room left that
    // the picker shows is the real one.
    if (why === 'full') await refreshChat(conversationId);
    return { ok: false, why, who: await whoCantJoin(why, newcomers) };
  }, [requireUser, appendMessage, eventLine, refreshChat, whoCantJoin]);

  /** An admin takes someone out of a group. A hit chat's "I'm in" goes with them (the server does the same). */
  const removeGroupMember = useCallback((conversationId: ID, memberId: ID) => {
    const me = requireUser();
    const s = stateRef.current;
    const chat = s.conversations.find((c) => c.id === conversationId);
    if (!chat || !isGroupChat(chat) || memberId === me || !chat.participantIds.includes(memberId)) return;
    if (!isGroupAdmin(chat, me)) { showToast({ title: 'Only admins can remove people', icon: 'lock-closed-outline' }); return; }
    const wasAdmin = !!chat.adminIds?.includes(memberId);
    const hitsJoined = s.hitRequests.filter((h) => h.conversationId === conversationId && h.joinedIds.includes(memberId)).map((h) => h.id);
    haptics.commit();
    setState((prev) => ({
      ...prev,
      conversations: prev.conversations.map((c) => (c.id === conversationId ? { ...c, participantIds: c.participantIds.filter((p) => p !== memberId), adminIds: c.adminIds?.filter((p) => p !== memberId) } : c)),
      hitRequests: hitsJoined.length ? prev.hitRequests.map((h) => (hitsJoined.includes(h.id) ? { ...h, joinedIds: h.joinedIds.filter((x) => x !== memberId) } : h)) : prev.hitRequests,
    }));
    if (!live(me, conversationId, memberId)) {
      const line = eventLine(conversationId, me, { type: 'removed', targetIds: [memberId] });
      setState((prev) => appendMessage(prev, line));
      return;
    }
    void remote.removeGroupMember(conversationId, memberId).catch(() => 'failed' as const).then((result) => {
      if (result === 'ok') return;
      setState((prev) => ({
        ...prev,
        conversations: prev.conversations.map((c) => (c.id === conversationId && !c.participantIds.includes(memberId)
          ? { ...c, participantIds: [...c.participantIds, memberId], adminIds: wasAdmin && c.adminIds ? [...c.adminIds, memberId] : c.adminIds }
          : c)),
        hitRequests: hitsJoined.length ? prev.hitRequests.map((h) => (hitsJoined.includes(h.id) && !h.joinedIds.includes(memberId) ? { ...h, joinedIds: [...h.joinedIds, memberId] } : h)) : prev.hitRequests,
      }));
      const name = stateRef.current.users.find((u) => u.id === memberId)?.name.trim().split(/\s+/)[0];
      showToast({ title: result === 'not-admin' ? 'Only admins can remove people' : name ? `${name} wasn’t removed. Try again.` : 'They weren’t removed. Try again.', icon: 'lock-closed-outline', long: true });
    });
  }, [requireUser, appendMessage, eventLine]);

  /** Anyone in a group can rename it; an empty name takes the name off (it is then called by its people). */
  const renameGroup = useCallback((conversationId: ID, title: string) => {
    const me = requireUser();
    const chat = stateRef.current.conversations.find((c) => c.id === conversationId);
    if (!chat || !isGroupChat(chat)) return;
    const before = chat.title;
    const next = cleanTitle(title);
    if ((before ?? '') === (next ?? '')) return;
    const put = (from: string | undefined, to: string | undefined) =>
      setState((prev) => ({ ...prev, conversations: prev.conversations.map((c) => (c.id === conversationId && c.title === from ? { ...c, title: to } : c)) }));
    put(before, next);
    if (!live(me, conversationId)) {
      const line = eventLine(conversationId, me, { type: 'renamed', title: next });
      setState((prev) => appendMessage(prev, line));
      return;
    }
    void remote.renameGroup(conversationId, next ?? '').catch(() => false).then((ok) => {
      if (ok === true) return;
      // Put the old name back, unless someone has changed it again meanwhile.
      put(next, before);
      // Refused for its words (migration 117): saying so is the whole message.
      showToast(ok === 'blocked' ? { title: BLOCKED_WORDS_NOTE, icon: 'alert-circle-outline', long: true } : { title: 'The name didn’t change. Try again.', icon: 'alert-circle-outline' });
    });
  }, [requireUser, appendMessage, eventLine]);

  /*
   * "Set court" on your own flexible hit (Oct 25, the owner: "Flexible is good
   * add set court button"): the hit is at that court now, a normal hit on the
   * map and the court's page. Its chat, if it still has the name it was given
   * ("Hit · Court flexible · near Cary"), is called after the court, with the
   * usual line saying so (the server's, migration 188; the demo writes its own).
   * Shown at once; put back with a note when the server says no.
   */
  const setHitCourt = useCallback(async (hitId: ID, place: HitRequest['place']): Promise<boolean> => {
    const me = requireUser();
    const had = stateRef.current.hitRequests.find((h) => h.id === hitId);
    if (!had || had.authorId !== me || had.cancelled || !isFlexibleHit(had) || isFlexiblePlace(place) || !place.name.trim()) return false;
    haptics.commit();
    const court: HitRequest['place'] = { name: cutWords(place.name.trim(), 120), ...(place.id ? { id: place.id } : {}), ...(place.lat !== undefined && place.lng !== undefined ? { lat: place.lat, lng: place.lng } : {}) };
    const chatId = had.conversationId;
    const fromTitle = cleanTitle(`Hit · ${had.place.name || 'Court'}`);
    const toTitle = cleanTitle(`Hit · ${court.name}`);
    const chat = chatId ? stateRef.current.conversations.find((c) => c.id === chatId) : undefined;
    const renames = !!chat && isGroupChat(chat) && cleanTitle(chat.title) === fromTitle && fromTitle !== toTitle;
    const put = (from: HitRequest['place'], to: HitRequest['place'], titleFrom: string | undefined, titleTo: string | undefined) => setState((prev) => ({
      ...prev,
      hitRequests: prev.hitRequests.map((h) => (h.id === hitId && h.place === from ? { ...h, place: to } : h)),
      conversations: renames ? prev.conversations.map((c) => (c.id === chatId && cleanTitle(c.title) === titleFrom ? { ...c, title: titleTo } : c)) : prev.conversations,
    }));
    put(had.place, court, fromTitle, toTitle);
    if (!live(me, hitId)) {
      if (renames && chatId) {
        const line = eventLine(chatId, me, { type: 'renamed', title: toTitle });
        setState((prev) => appendMessage(prev, line));
      }
      return true;
    }
    try {
      await remote.setHitCourt(hitId, court);
      return true;
    } catch (e) {
      if (stateRef.current.currentUserId === me) put(court, had.place, toTitle, fromTitle);
      showToast({ title: e instanceof Error ? e.message : 'That didn’t go through. Try again.', icon: 'alert-circle-outline' });
      return false;
    }
  }, [requireUser, appendMessage, eventLine]);

  /** "Edit" on your own hit (migration 276). Shown once the server has said yes: the players in it are told then, so it is never shown changed when it isn't. */
  const editHit = useCallback(async (hitId: ID, changes: HitChanges): Promise<string> => {
    const me = requireUser();
    const had = stateRef.current.hitRequests.find((h) => h.id === hitId);
    if (!had || !canEditHit(had, me)) return 'That hit can’t be changed any more.';
    haptics.commit();
    const isLive = live(me, hitId);
    if (isLive) {
      try { await remote.editHit(hitId, changes); } catch (e) {
        return e instanceof Error ? e.message : 'That didn’t go through. Try again.';
      }
      if (stateRef.current.currentUserId !== me) return '';
    }
    const chatId = had.conversationId;
    const next = withChanges(had, changes);
    const fromTitle = cleanTitle(`Hit · ${had.place.name || 'Court'}`);
    const toTitle = cleanTitle(`Hit · ${next.place.name}`);
    setState((prev) => ({
      ...prev,
      hitRequests: prev.hitRequests.map((h) => (h.id === hitId ? withChanges(h, changes) : h)).sort((a, b) => a.startsAt.localeCompare(b.startsAt)),
      conversations: !chatId ? prev.conversations : prev.conversations.map((c) => (c.id !== chatId ? c : {
        ...c,
        ...(changes.place && cleanTitle(c.title) === fromTitle ? { title: toTitle } : {}),
        ...(c.hits ? { hits: c.hits.map((x) => (Date.parse(x.startsAt) === Date.parse(had.startsAt) ? { ...x, startsAt: next.startsAt } : x)) } : {}),
      })),
    }));
    // When it opens to everyone and how long spots are saved move with the start: the server's to say.
    if (isLive) { void refreshHits(); return ''; }
    if (chatId && tellsPlayers(changes) && stateRef.current.conversations.some((c) => c.id === chatId)) {
      const line = eventLine(chatId, me, { type: 'hit-changed', hitId, title: changedWords(next, !!changes.format) });
      setState((prev) => appendMessage(prev, line));
    }
    return '';
  }, [requireUser, appendMessage, eventLine, refreshHits]);

  /** A group photo picked on this device (uploaded here, into your own folder), or null to take it off. Anyone in the group can. */
  const setGroupPhoto = useCallback((conversationId: ID, uri: string | null) => {
    const me = requireUser();
    const chat = stateRef.current.conversations.find((c) => c.id === conversationId);
    if (!chat || !isGroupChat(chat)) return;
    const before = chat.photoUrl;
    const next = uri || undefined;
    if (before === next) return;
    haptics.commit();
    const put = (from: (string | undefined)[], to: string | undefined) =>
      setState((prev) => ({ ...prev, conversations: prev.conversations.map((c) => (c.id === conversationId && from.includes(c.photoUrl) ? { ...c, photoUrl: to } : c)) }));
    // The picked photo shows straight away, from the phone itself.
    put([before], next);
    if (!live(me, conversationId)) {
      const line = eventLine(conversationId, me, { type: 'photo', on: !!next });
      setState((prev) => appendMessage(prev, line));
      return;
    }
    void (async () => {
      let hosted: string | undefined = next;
      if (next && isLocalMedia(next)) {
        try { hosted = await uploadMedia(me, next, 'photo', undefined, { smallFace: true }); } catch (e) {
          put([next], before);
          showToast({ title: 'The photo didn’t upload', body: e instanceof Error ? e.message : 'Try again.', icon: 'alert-circle-outline' });
          return;
        }
        put([next], hosted);
      }
      const ok = await remote.setGroupPhoto(conversationId, hosted ?? null).catch(() => false);
      if (ok) return;
      put([next, hosted], before);
      showToast({ title: 'The photo didn’t change. Try again.', icon: 'alert-circle-outline' });
    })();
  }, [requireUser, appendMessage, eventLine]);

  /** An admin makes someone an admin, or takes it away. A group always keeps one: the last admin cannot step down (they can leave instead). */
  const setGroupAdmin = useCallback((conversationId: ID, memberId: ID, admin: boolean) => {
    const me = requireUser();
    const chat = stateRef.current.conversations.find((c) => c.id === conversationId);
    if (!chat || !isGroupChat(chat) || !chat.participantIds.includes(memberId)) return;
    if (!isGroupAdmin(chat, me)) { showToast({ title: 'Only admins can do that', icon: 'lock-closed-outline' }); return; }
    const before = chat.adminIds ?? (chat.createdBy ? [chat.createdBy] : []);
    if (before.includes(memberId) === admin) return;
    const after = admin ? [...before, memberId] : before.filter((id) => id !== memberId);
    if (!after.length) {
      showToast({ title: 'A group needs an admin', body: 'Make someone else an admin first, or leave the group.', icon: 'people-outline' });
      return;
    }
    haptics.commit();
    setState((prev) => ({ ...prev, conversations: prev.conversations.map((c) => (c.id === conversationId ? { ...c, adminIds: after } : c)) }));
    if (!live(me, conversationId, memberId)) {
      const line = eventLine(conversationId, me, { type: 'admin', targetIds: [memberId], on: admin });
      setState((prev) => appendMessage(prev, line));
      return;
    }
    void remote.setGroupAdmin(conversationId, memberId, admin).catch(() => 'failed' as const).then((result) => {
      if (result === 'ok') return;
      // Only this person goes back: another one made admin meanwhile stays (sweep Dec 30).
      setState((prev) => ({ ...prev, conversations: prev.conversations.map((c) => {
        if (c.id !== conversationId) return c;
        const others = (c.adminIds ?? (c.createdBy ? [c.createdBy] : [])).filter((id) => id !== memberId);
        return { ...c, adminIds: admin ? others : [...others, memberId] };
      }) }));
      showToast({ title: result === 'not-admin' ? 'Only admins can do that' : 'That didn’t go through. Try again.', icon: 'lock-closed-outline', long: true });
    });
  }, [requireUser, appendMessage, eventLine]);

  /**
   * Leaving a group: it goes from this phone at once. In a hit's chat your
   * "I'm in" goes too (the server does the same). If the server says no, it
   * all comes back, with a note.
   */
  const leaveGroup = useCallback((conversationId: ID) => {
    const me = requireUser();
    const s = stateRef.current;
    const chat = s.conversations.find((c) => c.id === conversationId);
    if (!chat) return;
    const kept = s.messages.filter((m) => m.conversationId === conversationId);
    const hitsJoined = s.hitRequests.filter((h) => h.conversationId === conversationId && h.joinedIds.includes(me)).map((h) => h.id);
    setState((prev) => ({
      ...prev,
      conversations: prev.conversations.filter((c) => c.id !== conversationId),
      messages: prev.messages.filter((m) => m.conversationId !== conversationId),
      hitRequests: hitsJoined.length ? prev.hitRequests.map((h) => (hitsJoined.includes(h.id) ? { ...h, joinedIds: h.joinedIds.filter((x) => x !== me) } : h)) : prev.hitRequests,
    }));
    if (!live(me, conversationId)) return;
    void doing.current.follow(`gone:${conversationId}`, remote.leaveGroup(conversationId)).catch(() => false).then((ok) => {
      // (Another account on this phone by now: the chat is not theirs to get back.)
      if (ok || stateRef.current.currentUserId !== me) return;
      setState((prev) => (prev.currentUserId !== me || prev.conversations.some((c) => c.id === conversationId) ? prev : {
        ...prev,
        conversations: [chat, ...prev.conversations],
        messages: [...prev.messages, ...kept.filter((m) => !prev.messages.some((p) => p.id === m.id))],
        hitRequests: hitsJoined.length ? prev.hitRequests.map((h) => (hitsJoined.includes(h.id) && !h.joinedIds.includes(me) ? { ...h, joinedIds: [...h.joinedIds, me] } : h)) : prev.hitRequests,
      }));
      showToast({ title: 'You’re still in the group', body: 'Leaving didn’t go through. Try again.', icon: 'alert-circle-outline' });
    });
  }, [requireUser]);

  /** See AppActions.openGroupChat. */
  const openGroupChat = useCallback(async (groupId: ID, teenOk = false): Promise<ID> => {
    // Handed back once the chat is really here, so what is sent to it straight after finds it.
    const here = async (id: ID) => {
      for (let i = 0; i < 40 && !stateRef.current.conversations.some((c) => c.id === id); i += 1) await new Promise((r) => setTimeout(r, 25));
      return id;
    };
    const me = requireUser();
    const had = stateRef.current.conversations.find((c) => c.feedGroupId === groupId && c.participantIds.includes(me));
    if (had) return had.id;
    const group = stateRef.current.feedGroups.find((g) => g.id === groupId);
    if (!live(me)) {
      const id = nextId('cv');
      const line: Message = { ...makeMessage(id, me, 'You started the chat', 'system'), event: { type: 'joined-chat', on: true } };
      // The demo's grown-ups are in it from the start, as on a real account.
      const others = (group?.members ?? []).map((m) => m.id).filter((x) => x !== me && !notKnownAdult(stateRef.current.users.find((u) => u.id === x) ?? {}));
      setState((prev) => appendMessage({ ...prev, conversations: [{ id, feedGroupId: groupId, participantIds: [me, ...others], isGroup: true, title: group?.name, createdBy: me, adminIds: [me], messageIds: [], updatedAt: line.createdAt, unreadCount: 0 }, ...prev.conversations] }, line));
      return here(id);
    }
    let id: ID;
    try { id = await remote.openGroupChat(groupId, teenOk); } catch (e) { throw new Error(groupChatSentence(e instanceof Error ? e.message : '')); }
    // The chat, with who is in it and what has been said, before its page opens.
    if ((await refreshChat(id)) !== 'ok') throw new Error(groupChatSentence(''));
    return here(id);
  }, [requireUser, makeMessage, appendMessage, refreshChat]);

  /** A group someone took you out of, as it last stood here (see refreshChat), for the chat screen to keep showing read-only. */
  const removedChat = useCallback((conversationId: ID) => {
    const kept = removedChats.current.get(conversationId);
    return kept && kept.me === stateRef.current.currentUserId ? kept.chat : undefined;
  }, []);

  /**
   * Mutes a chat, a group or a one-to-one, until a moment (MUTED_FOREVER for
   * "until I turn it back on"), or unmutes it with null. A muted chat sends
   * no alerts unless someone @mentions you, and stays off the unread badge.
   * Only you can see it. `quiet`: no Undo toast (an Undo passes it).
   */
  const muteChat = useCallback((conversationId: ID, until: string | null, quiet?: boolean) => {
    const me = requireUser();
    const find = () => stateRef.current.conversations.find((c) => c.id === conversationId);
    const chat = find();
    if (!chat) return;
    const before = chat.mutedUntil && Date.parse(chat.mutedUntil) > Date.now() ? chat.mutedUntil : null;
    const next = until && Date.parse(until) > Date.now() ? until : null;
    if (before === next) return;
    haptics.tap();
    const put = (value: string | null) =>
      setState((prev) => ({ ...prev, conversations: prev.conversations.map((c) => (c.id === conversationId ? { ...c, mutedUntil: value ?? undefined } : c)) }));
    put(next);
    if (!quiet) {
      offerUndo(
        next ? 'Chat muted' : 'Chat unmuted',
        () => (find()?.mutedUntil ?? null) === next,
        () => muteChat(conversationId, before, true),
        { body: next ? (isGroupChat(chat) ? 'No alerts from it, unless someone @mentions you' : 'No alerts from it') : undefined, icon: next ? 'notifications-off-outline' : 'notifications-outline' },
      );
    }
    if (!live(me, conversationId)) return;
    saveSwitch(`mute:${conversationId}`, me, before, next, () => remote.setChatMute(conversationId, next), (has) => {
      put(has);
      showToast({ title: next ? 'This chat wasn’t muted' : 'This chat wasn’t unmuted', body: 'Try again in a moment.', icon: 'alert-circle-outline' });
    });
  }, [requireUser]);

  // A mute that runs out while the app is open comes off as its time comes (sweep Dec 29: the bell and "Muted until…" stayed,
  // the number on Messages went on leaving the chat out, and its switch did nothing). One timer only, for the soonest of
  // them all; looked at again on coming back, as a sleeping phone's timers, or a hidden tab's, run late.
  const muteEnds = useMemo(() => nextMuteEnd(state.conversations), [state.conversations]);
  useEffect(() => {
    if (muteEnds === undefined) return undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const look = () => {
      clearTimeout(timer);
      const left = muteEnds - Date.now();
      // (A timer can wait about 24 days at most: one further off is looked at again then.)
      if (left > 0) { timer = setTimeout(look, Math.min(left, 2_000_000_000)); return; }
      setState((prev) => { const conversations = withoutPastMutes(prev.conversations); return conversations === prev.conversations ? prev : { ...prev, conversations }; });
    };
    look();
    const sub = DeviceState.addEventListener('change', (st) => { if (st === 'active') look(); });
    const onVisible = () => { if (typeof document !== 'undefined' && document.visibilityState === 'visible') look(); };
    if (Platform.OS === 'web' && typeof document !== 'undefined') document.addEventListener('visibilitychange', onVisible);
    return () => { clearTimeout(timer); sub.remove(); if (Platform.OS === 'web' && typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVisible); };
  }, [muteEnds]);

  const setChatReadReceipts = useCallback((conversationId: ID, on: boolean) => {
    const me = requireUser();
    const find = () => stateRef.current.conversations.find((c) => c.id === conversationId);
    const isOn = () => !find()?.receiptsOffIds?.includes(me);
    if (!find() || isOn() === on) return;
    haptics.tap();
    const put = (receipts: boolean) => setState((prev) => ({ ...prev, conversations: prev.conversations.map((c) => {
      if (c.id !== conversationId) return c;
      const rest = (c.receiptsOffIds ?? []).filter((id) => id !== me);
      const next = receipts ? rest : [...rest, me];
      return { ...c, receiptsOffIds: next.length ? next : undefined };
    }) }));
    put(on);
    if (!live(me, conversationId)) return;
    saveSwitch(`chat-receipts:${conversationId}`, me, !on, on, () => remote.setChatReadReceipts(conversationId, on), (has) => {
      put(has);
      showToast({ title: on ? 'Read receipts didn’t turn on' : 'Read receipts didn’t turn off', body: 'Try again in a moment.', icon: 'alert-circle-outline' });
    });
  }, [requireUser]);

  /**
   * Reports a chat to CourtSide; a person reviews it. Always as the chat
   * ("conversation:<id>"), so the admin can read it (report_chat_context)
   * and act on it, with the person it is about when there is one: the other
   * person in a one-to-one chat, or a reported message's sender (the server
   * keeps that name only if they are in the chat). A single message goes in
   * the reason as "message:<id>", so the admin card can point at it.
   */
  const reportChat = useCallback((conversationId: ID, reason: string, aboutUserId?: ID, messageId?: ID): Promise<boolean> => {
    haptics.commit();
    const me = stateRef.current.currentUserId;
    // The demo has nobody to send it to: it simply says thanks.
    if (!me || !live(me, conversationId)) return Promise.resolve(true);
    const about = aboutUserId && aboutUserId !== me && UUID.test(aboutUserId) ? aboutUserId : null;
    const why = messageId && UUID.test(messageId) ? `message:${messageId}` : reason;
    return remote.fileReport(me, about, `conversation:${conversationId}`, why).catch(() => false);
  }, []);

  /**
   * Sends a message that did not go through, again. It goes out now, not
   * then: last in its chat, where the others get it, and read by nobody yet.
   */
  const retryMessage = useCallback((messageId: ID) => {
    const me = requireUser();
    const message = stateRef.current.messages.find((m) => m.id === messageId);
    if (!message?.failed || message.senderId !== me) return;
    haptics.tap();
    const redate = (createdAt: string) => setState((prev) => {
      const messages = prev.messages.map((m) => (m.id === messageId ? { ...m, createdAt } : m));
      const byId = new Map(messages.map((m) => [m.id, m]));
      return {
        ...prev,
        messages,
        conversations: prev.conversations.map((c) => (c.messageIds.includes(messageId) ? { ...c, messageIds: inOrder(c.messageIds, byId).map((m) => m.id), updatedAt: createdAt > c.updatedAt ? createdAt : c.updatedAt } : c)),
      };
    });
    // The server's own date for it, once it has it: a first try that did land after all keeps its first place.
    const landed = () => { void remote.fetchMessage(me, messageId).catch(() => null).then((got) => { if (got && got !== 'gone') redate(got.createdAt); }); };
    // "Sending…" again while it goes.
    const again: Partial<Message> = { failed: undefined, sending: true, readAtBy: undefined, openedAtBy: undefined };
    patchMessage(messageId, again);
    redate(new Date().toISOString());
    // Photos go up again first (only the ones that had not yet), then the message.
    if (message.kind === 'photo') { void deliverPhotos({ ...message, ...again }).then(landed); return; }
    // A voice note's recording too, when it never got up.
    if (message.kind === 'voice') { void deliverVoice({ ...message, ...again }).then(landed); return; }
    // A new chat whose start went unanswered is started again first (saveMessage).
    void saveMessage(message).catch(() => 'failed' as const).then((result) => {
      if (calledBack(messageId, result) || result === 'gone') return;
      if (result === 'blocked') { takeBackRefused(message); return; }
      patchMessage(messageId, { sending: undefined, ...(result === 'failed' || result === 'refused' ? { failed: true } : null) });
      if (!result) landed();
    });
  }, [requireUser, deliverPhotos, deliverVoice, patchMessage, saveMessage]);

  const editMessage = useCallback((messageId: ID, body: string): Promise<'blocked' | 'failed' | undefined> => {
    const me = requireUser();
    const words = body.trim();
    const message = stateRef.current.messages.find((m) => m.id === messageId);
    if (!words || !message || message.senderId !== me || message.body === words) return Promise.resolve(undefined);
    haptics.tap();
    const editedAt = new Date().toISOString();
    setState((prev) => ({ ...prev, messages: prev.messages.map((m) => (m.id === messageId ? { ...m, body: words, editedAt } : m)) }));
    if (!live(me, messageId)) return Promise.resolve(undefined);
    const edit = { body: words };
    sendingEdit(messageId, edit);
    const said = editSetsOff<Pick<Message, 'body' | 'editedAt'>>(messageId, { body: message.body, editedAt: message.editedAt }, { body: words, editedAt });
    const answered = (saved: boolean | 'blocked'): 'blocked' | 'failed' | undefined => {
      if (saved === true) { said.landed(); return undefined; }
      // Not saved: the words go back to what they were, unless they have been changed again since.
      const had = said.failed();
      setState((prev) => ({ ...prev, messages: prev.messages.map((m) => (m.id === messageId && m.body === words && m.editedAt === editedAt ? { ...m, ...had } : m)) }));
      // Edited again since: these older words never go back in the box, to be saved over the newer ones (sweep Dec 29).
      if (editedSince(messageId, edit) || stateRef.current.currentUserId !== me) return undefined;
      // Unsent meanwhile: nothing left to edit, so nothing to say (sweep Dec 30).
      if (!stateRef.current.messages.some((m) => m.id === messageId)) return undefined;
      // Refused for its words (migration 117): the toast says why, and the chat puts the new words back in the box.
      if (saved === 'blocked') { showToast({ title: 'Not saved', body: 'It has words that break CourtSide’s rules. Change them and try again.', icon: 'alert-circle-outline', long: true }); return 'blocked'; }
      // No answer: the new words go back in the box too, to be saved again.
      showToast({ title: 'Your edit didn’t save', body: 'Try again in a moment.', icon: 'alert-circle-outline' });
      return 'failed';
    };
    return new Promise((done) => {
      editInTurn(messageId, () => remote.editMessage(messageId, words).catch(() => false), (saved) => saved === true, (saved) => done(answered(saved)));
    });
  }, [requireUser]);

  /** Out of this phone's chat either way; unsending also removes it from the database, so it leaves theirs. */
  const dropMessage = (prev: AppState, messageId: ID): AppState => ({
    ...prev,
    messages: prev.messages.filter((m) => m.id !== messageId),
    conversations: prev.conversations.map((c) => (c.messageIds.includes(messageId) ? { ...c, messageIds: c.messageIds.filter((x) => x !== messageId) } : c)),
  });
  /** A message back where it was in its chat: an unsend or delete the server did not take. */
  const restoreMessage = (prev: AppState, message: Message): AppState => {
    if (prev.messages.some((m) => m.id === message.id)) return prev;
    const messages = [...prev.messages, message];
    const byId = new Map(messages.map((m) => [m.id, m]));
    return {
      ...prev,
      messages,
      conversations: prev.conversations.map((c) => (c.id === message.conversationId ? { ...c, messageIds: inOrder([...c.messageIds, message.id], byId).map((m) => m.id) } : c)),
    };
  };
  const unsendMessage = useCallback((messageId: ID) => {
    const me = requireUser();
    const message = stateRef.current.messages.find((m) => m.id === messageId);
    if (!message || message.senderId !== me) return;
    haptics.untap();
    setState((prev) => dropMessage(prev, messageId));
    if (!live(me, messageId)) return;
    // A photo message's photos come down with it (any still on their way up are seen to by deliverPhotos).
    const hosted = (message.photos ?? []).map((p) => p.path).filter((path) => !isLocalMedia(path));
    // So does a voice note's recording, which sits on the public media shelf
    // (unless another message of yours here still plays it: one you forwarded).
    const audio = message.audio?.url;
    void doing.current.follow(`gone:${messageId}`, remote.unsendMessage(messageId)).catch(() => false).then((ok) => {
      if (!ok) {
        if (stateRef.current.currentUserId !== me) return;
        // The server still has it: it comes back here too, rather than turning up again on the next open.
        setState((prev) => (prev.currentUserId === me ? restoreMessage(prev, message) : prev));
        showToast({ title: 'Your message wasn’t unsent', body: 'Try again in a moment.', icon: 'alert-circle-outline' });
        return;
      }
      if (hosted.length) void remote.removeChatPhotos(hosted);
      if (audio && !stateRef.current.messages.some((m) => m.audio?.url === audio)) void remote.removeMedia(me, [audio]);
    });
  }, [requireUser]);

  const deleteMessageForMe = useCallback((messageId: ID) => {
    const me = requireUser();
    const message = stateRef.current.messages.find((m) => m.id === messageId);
    haptics.untap();
    // Kept out of every fetch from now on, even one that lands before the server has it.
    hiddenFor(me).add(messageId);
    setState((prev) => dropMessage(prev, messageId));
    if (!live(me, messageId)) return;
    // Your own message still "Sending…": nothing to hide yet. It is taken
    // back off the server as soon as it lands (see calledBack), so it is
    // simply removed, as the note says.
    if (message?.sending && message.senderId === me) {
      withdrawn.current.add(messageId);
      return;
    }
    // Your own photo message that never went (it shows "Not sent"): only this
    // phone has it, so its photos already up are simply taken back down.
    if (message?.failed && message.senderId === me && message.kind === 'photo') {
      const hosted = (message.photos ?? []).map((p) => p.path).filter((path) => !isLocalMedia(path));
      if (hosted.length) void remote.removeChatPhotos(hosted);
      return;
    }
    // Your own voice note that never went ("Not sent"): once it is gone, its recording, already up on the public media
    // shelf, comes down too, unless another message here still plays it (a forward): unsend's and dropRecording's check.
    const audio = message?.failed && message.senderId === me && message.kind === 'voice' ? message.audio?.url : undefined;
    const dropAudio = () => {
      if (audio && /^https?:/i.test(audio) && voiceUploads.current.has(audio) && !stateRef.current.messages.some((m) => m.id !== messageId && m.audio?.url === audio)) void remote.removeMedia(me, [audio]);
    };
    // Any other of yours that shows "Not sent": it goes from this phone whatever the answer (asked only in case it did land).
    const neverWent = !!message?.failed && message.senderId === me;
    void remote.hideMessage(me, messageId).catch(() => false).then((ok) => {
      if (ok || neverWent) { dropAudio(); return; }
      if (!message) return;
      // Not saved: it would turn up again on the next open, so it comes back now, with a note.
      hiddenFor(me).delete(messageId);
      if (stateRef.current.currentUserId !== me) return;
      setState((prev) => (prev.currentUserId === me ? restoreMessage(prev, message) : prev));
      showToast({ title: 'This message wasn’t deleted', body: 'Try again in a moment.', icon: 'alert-circle-outline' });
    });
  }, [requireUser]);

  // Nothing is kept for a child: the account goes, and this phone remembers the answer.
  const removeForAge = useCallback(async (me: ID) => {
    await blockDevice();
    try {
      if (isSupabaseConfigured) await remoteAuth.deleteAccount();
    } catch {
      // The server could not be told: the login still comes off this device.
      const goes = { id: me, forget: true };
      loggingOut.current = goes;
      const turnAt = signInTurn.current;
      void remoteAuth.endSession(takeLoginOff(), () => signInTurn.current === turnAt).finally(() => { if (loggingOut.current === goes) loggingOut.current = null; });
    }
    void stopWorkoutWatch();
    const savedAccounts = await forgetAccount(me).catch(() => stateRef.current.savedAccounts);
    clearCardShots();
    setState((prev) => ({ ...signedOut(prev), savedAccounts }));
    dropCopy(me);
  }, []);
  const confirmBirthDate = useCallback(async (birthDate: string): Promise<AgeGroup | 'under13'> => {
    const me = requireUser();
    const tooYoung = async () => {
      await removeForAge(me);
      return 'under13' as const;
    };
    const years = yearsOld(birthDate);
    let group: AgeGroup | null = null;
    if (live(me)) {
      // The database first: it keeps the first date ever given and answers
      // from that, so an account whose age is already on file (asked again
      // because the age could not be read, say) is never deleted over a
      // mistyped year here.
      const answer = await remote.setBirthDate(birthDate);
      if (answer === 'under_13') return tooYoung();
      // Not saved (no connection, say): nothing is counted as answered, here or on
      // this phone, so the page says to try again and asks again until it is saved.
      // Counting the typed date left the account with no age on the server for good.
      if (!answer) throw new Error('Couldn’t save that');
      group = answer;
    }
    // Without the database (the demo), the typed date stands.
    if (!group) {
      if (years < 13) return tooYoung();
      group = groupFor(years);
    }
    const label: AgeGroup = group;
    setState((prev) => ({
      ...prev,
      users: prev.users.map((u) => (u.id === me ? { ...u, ageGroup: label, isPrivate: label === 'teen' && !u.ageGroup ? true : u.isPrivate } : u)),
    }));
    await rememberAnswered(me, label);
    // An invite claimed before the age was on file made no follow; now it can.
    // The server follows only when both are adults or both are teens (migration 84).
    void followInviter();
    return label;
  }, [requireUser, removeForAge]);
  // No birthday for now, after "I'm 13 or older" (Oct 17: Apple turned down
  // build 17 under 5.1.1(v), "not require users to provide ... Date of
  // birth"). The server notes the skip and makes the account private to
  // start with, the same as a teen's (migration 162): with no age on file it
  // gets the teen rules everywhere until a birthday is added in Settings.
  const skipBirthday = useCallback(async (): Promise<void> => {
    const me = requireUser();
    const answer = live(me) ? await remote.skipBirthday() : 'skipped';
    // The age was on file after all (another phone): nothing was skipped.
    if (answer === 'teen' || answer === 'adult') {
      setState((prev) => ({ ...prev, users: prev.users.map((u) => (u.id === me ? { ...u, ageGroup: answer } : u)) }));
      await rememberAnswered(me, answer);
      return;
    }
    setState((prev) => ({
      ...prev,
      users: prev.users.map((u) => (u.id === me ? { ...u, birthdaySkipped: true, isPrivate: answer === 'skipped' && !u.birthdaySkipped ? true : u.isPrivate } : u)),
    }));
    await rememberAnswered(me, 'skipped');
  }, [requireUser]);
  // "I'm under 13" instead of a birthday: the same as an under-13 birthday.
  const declareUnder13 = useCallback(async (): Promise<'under13'> => {
    await removeForAge(requireUser());
    return 'under13';
  }, [requireUser, removeForAge]);
  const removeNewAccountOnBlockedPhone = useCallback(async () => {
    const me = stateRef.current.currentUserId;
    if (!me || !isSupabaseConfigured) return false;
    // Only an account with no age on file, made in the last half hour: an
    // older one may be someone else's on a shared phone, and simply signs out.
    if (stateRef.current.users.find((u) => u.id === me)?.ageGroup) return false;
    if (!(await isDeviceBlocked())) return false;
    const who = await remoteAuth.signedInUser().catch(() => null);
    const made = Date.parse(who?.createdAt ?? '');
    if (who?.id !== me || !(Date.now() - made < 30 * 60 * 1000) || stateRef.current.currentUserId !== me) return false;
    await removeForAge(me);
    return true;
  }, [removeForAge]);

  const canMessage = useCallback((userId: ID) => {
    const s = stateRef.current;
    const me = s.currentUserId;
    if (!me) return false;
    // A chat you already have carries on: the server hands it back before it checks anything (open_conversation).
    // Not one only opened on this phone: the server has not been asked about that one yet.
    const chat = findDirectChat(s.conversations, me, userId);
    if (chat && !draftChats.current.has(chat.id)) return true;
    return openToYou(userId, byId(s.users).get(userId), me, s.followEdges, ageSource(s, userId), s.openness, wantOpenness);
  }, [wantOpenness]);

  // The group rule has no "already chatting" exception: a teen you message
  // one-to-one still has to follow you before you can put them in a group.
  const canAddToGroup = useCallback((userId: ID) => {
    const s = stateRef.current;
    const me = s.currentUserId;
    if (!me || userId === me) return false;
    return openToYou(userId, byId(s.users).get(userId), me, s.followEdges, ageSource(s, userId), s.openness, wantOpenness);
  }, [wantOpenness]);

  const reachNow = useCallback(async (userId: ID): Promise<boolean> => {
    const me = stateRef.current.currentUserId;
    if (!me || userId === me) return false;
    const [following, told] = await Promise.all([recheckFollows([userId]), askOpenness([userId], true)]);
    if (following.includes(userId)) return true;
    const s = stateRef.current;
    return openToYou(userId, byId(s.users).get(userId), me, [], ageSource(s, userId), told);
  }, [recheckFollows, askOpenness]);

  const lockedNow = useCallback((userIds: ID[]): ID[] => {
    const s = stateRef.current;
    const me = s.currentUserId;
    if (!me) return [];
    // Not asked about yet is not "locked" here: only an answer already in (or, before migration 64, an age) counts.
    return userIds.filter((id) => id !== me && (ageSource(s, id) !== 'server' || !!s.openness[id])
      && !openToYou(id, byId(s.users).get(id), me, s.followEdges, ageSource(s, id), s.openness));
  }, []);

  const tagHint = useCallback((userId: ID): SessionTagRefusal | null => {
    const s = stateRef.current;
    const me = s.currentUserId;
    return localRefusal({ me, who: byId(s.users).get(userId), follows: s.followEdges, source: ageSource(s, userId), told: s.openness, ask: wantOpenness });
  }, [wantOpenness]);

  // A lock on a Message button is checked with the server before it is final.
  const messageLock = useCallback(async (userId: ID): Promise<string | null> => {
    if (canMessage(userId) || (await reachNow(userId))) return null;
    return chatLockNoteFor(stateRef.current.users, userId);
  }, [canMessage, reachNow]);

  /**
   * Sends something into chats, Instagram style: a post, thread, profile or
   * hit, a court, or a message forwarded as it is. `conversationIds` are
   * chats you are in (groups or one-to-one); each of `userIds` gets it in your
   * one-to-one chat with them, started if need be. Each chat gets the item
   * and then the note, if there is one.
   */
  const shareToChats = useCallback(
    (targets: { conversationIds?: ID[]; userIds?: ID[] }, item: ShareItem, note?: string): Promise<boolean> => {
      const me = requireUser();
      const s = stateRef.current;
      const original = item.kind === 'message' ? s.messages.find((m) => m.id === item.id) : undefined;
      if (item.kind === 'message') {
        // An event line is not a message anyone sent, and a voice note still
        // on this phone (its upload failed) cannot be heard anywhere else.
        // Photos sit on the chat's own private shelf, so they cannot be passed on to another chat (yet).
        if (!original || original.kind === 'system' || original.kind === 'photo' || (original.audio && isLocalMedia(original.audio.url))) {
          showToast({ title: 'That message can’t be forwarded', icon: 'alert-circle-outline' });
          return Promise.resolve(true);
        }
      }
      const chats: Conversation[] = [];
      const fresh: Conversation[] = [];
      for (const id of targets.conversationIds ?? []) {
        const chat = s.conversations.find((c) => c.id === id && c.participantIds.includes(me));
        if (chat && !chats.includes(chat)) chats.push(chat);
      }
      for (const userId of targets.userIds ?? []) {
        if (userId === me) continue;
        let chat = findDirectChat([...fresh, ...s.conversations], me, userId);
        if (!chat) {
          chat = { id: nextId('cv'), participantIds: [me, userId], messageIds: [], updatedAt: new Date().toISOString(), unreadCount: 0 };
          fresh.push(chat);
        }
        if (!chats.includes(chat)) chats.push(chat);
      }
      if (!chats.length) return Promise.resolve(false);

      // The item as it reads in one chat.
      const itemIn = (conversationId: ID): Message => {
        if (item.kind === 'court') return { ...makeMessage(conversationId, me, item.place.name, 'court'), place: item.place };
        if (item.kind === 'message') {
          // Forwarded as it is: the same kind, words, shared item, court or recording.
          return original
            ? { ...makeMessage(conversationId, me, original.body, original.kind, original.sharedId), place: original.place, audio: original.audio }
            : makeMessage(conversationId, me, '');
        }
        // A group invite is a plain message, its words and the group's link (see
        // features/groups/inviteMessage): an app from before invites, and the
        // phone's alert, read it as it is; this app draws it as the group's card.
        if (item.kind === 'group') return makeMessage(conversationId, me, groupInviteText(item.name, item.id));
        return makeMessage(conversationId, me, '', item.kind, item.id);
      };
      // "Sending…" under them until the server has them, as any message.
      const saving = isSupabaseConfigured && UUID.test(me);
      const pending = (m: Message): Message => (saving ? { ...m, sending: true } : m);
      const outgoing: Message[] = [];
      // The words added to it, one per chat: told apart from what is shared, should only they not get there.
      const added = new Set<ID>();
      for (const chat of chats) {
        outgoing.push(pending(itemIn(chat.id)));
        if (!note?.trim()) continue;
        const words = makeMessage(chat.id, me, note.trim());
        added.add(words.id);
        outgoing.push(pending(words));
      }

      // A post or thread counts one share per chat it went to (a forward of one too).
      const sharedKind = item.kind === 'message' ? original?.kind : item.kind;
      const sharedId = item.kind === 'message' ? original?.sharedId : 'id' in item ? item.id : undefined;
      setState((prev) => {
        let next = fresh.length ? { ...prev, conversations: [...fresh, ...prev.conversations] } : prev;
        for (const message of outgoing) next = appendMessage(next, message);
        if (sharedKind === 'post' && sharedId) {
          const post = next.posts.find((p) => p.id === sharedId);
          next = { ...next, posts: next.posts.map((p) => (p.id === sharedId ? { ...p, shares: (p.shares ?? 0) + chats.length } : p)) };
          if (post) next = withNotification(next, { userId: post.authorId, actorId: me, kind: 'share', targetId: post.id, targetKind: 'post', preview: snippet(post.body) });
        } else if (sharedKind === 'question' && sharedId) {
          const question = next.questions.find((q) => q.id === sharedId);
          next = { ...next, questions: next.questions.map((q) => (q.id === sharedId ? { ...q, shares: (q.shares ?? 0) + chats.length } : q)) };
          if (question) next = withNotification(next, { userId: question.authorId, actorId: me, kind: 'share', targetId: question.id, targetKind: 'question', preview: snippet(question.title) });
        }
        return next;
      });

      // Saved after they show: new one-to-one chats (and any opened here and
      // not yet written in) are started on the server first (it may already
      // have one with that person, or say no: see startChat), then the
      // messages go up. One that does not go through shows its retry, and a note says who it did not reach.
      if (!saving) return Promise.resolve(false);
      for (const chat of fresh) {
        const other = chat.participantIds.find((p) => p !== me);
        if (other && UUID.test(other)) draftChats.current.set(chat.id, other);
      }
      const deliver = async (list: Message[]): Promise<boolean> => {
        const movedTo = new Map<ID, ID>();
        const refused = new Set<ID>();
        const unanswered = new Set<ID>();
        for (const chatId of new Set(list.map((m) => m.conversationId))) {
          const standing = await startChat(chatId).catch(() => 'failed' as const);
          // Refused: the chat, with what was waiting in it, has gone, and the note said why.
          if (standing === null) refused.add(chatId);
          else if (standing === 'failed') unanswered.add(chatId);
          else if (standing !== chatId) movedTo.set(chatId, standing);
        }
        const lost: Message[] = [];
        let blocked = false;
        // No answer to one of them: worth trying again. The server's own no (someone you can't write to) is not.
        let unsure = false;
        for (const message of list) {
          if (refused.has(message.conversationId)) continue;
          // No answer starting its chat: "Not sent", and its retry starts the chat again.
          if (unanswered.has(message.conversationId)) {
            if (!withdrawn.current.delete(message.id)) { patchMessage(message.id, { sending: undefined, failed: true }); lost.push(message); unsure = true; }
            continue;
          }
          const conversationId = movedTo.get(message.conversationId) ?? message.conversationId;
          if (!UUID.test(conversationId)) { patchMessage(message.id, { sending: undefined }); continue; }
          // Deleted before its turn came: it is simply not sent.
          if (withdrawn.current.delete(message.id)) continue;
          const result = await remote.insertMessage({ ...message, conversationId, sending: undefined }).catch(() => 'failed' as const);
          if (calledBack(message.id, result)) continue;
          if (result === 'blocked') { takeBackRefused({ ...message, conversationId }); blocked = true; continue; }
          patchMessage(message.id, { sending: undefined, ...(result === 'failed' || result === 'refused' ? { failed: true } : null) });
          if (result === 'failed' || result === 'refused') lost.push({ ...message, conversationId });
          if (result === 'failed') unsure = true;
        }
        sayNotReached(lost, unsure);
        return lost.length > 0 || blocked || refused.size > 0;
      };
      // Who it did not reach, in one note, in the place of the sheet's "Sent to Ivy" (sweep Dec 29: that stayed the last word
      // with nothing sent). Try again sends only what is still waiting there; a tap opens the chat, which offers the same.
      const sayNotReached = (lost: Message[], unsure: boolean) => {
        if (!lost.length || stateRef.current.currentUserId !== me) return;
        const { conversations: now, users } = stateRef.current;
        const ids = [...new Set(lost.map((m) => m.conversationId))];
        const names = ids.map((id) => {
          const chat = now.find((c) => c.id === id);
          if (!chat) return 'someone';
          return isGroupChat(chat) ? groupName(chat, users, me) : (users.find((u) => u.id !== me && chat.participantIds.includes(u.id))?.name.split(' ')[0] || 'someone');
        });
        const to = andList(names.length > 3 ? [...names.slice(0, 2), `${names.length - 2} others`] : names);
        const href = popUp.sent(ids.length === 1 ? ids[0] : undefined);
        // Only the words added to it: what was shared is there, so it is not said to be missing (sweep Dec 29).
        const only = lost.every((m) => added.has(m.id));
        showToast({
          title: only ? `Your message to ${to} didn’t send` : `Not sent to ${to}`, icon: 'alert-circle-outline', href,
          ...(only ? { body: 'What you shared did.' } : {}),
          ...(!unsure ? {} : {
            body: only ? 'What you shared did. Check your connection.' : 'Check your connection.',
            action: {
              label: 'Try again',
              onPress: () => {
                if (stateRef.current.currentUserId !== me) return;
                const waiting = lost.filter((m) => stateRef.current.messages.some((x) => x.id === m.id && x.failed));
                if (!waiting.length) return;
                for (const m of waiting) patchMessage(m.id, { failed: undefined, sending: true });
                void deliver(waiting).then((missed) => { if (!missed && stateRef.current.currentUserId === me) showToast({ title: `Sent to ${to}`, icon: 'paper-plane-outline', href }); });
              },
            },
          }),
        });
      };
      return deliver(outgoing);
    },
    [requireUser, appendMessage, makeMessage, patchMessage, startChat],
  );

  const markConversationRead = useCallback((conversationId: ID) => {
    const before = stateRef.current.conversations.find((c) => c.id === conversationId);
    const me = stateRef.current.currentUserId;
    // Something from someone else not yet opened here counts too: a message fetched
    // while the chat is open (opened from its notification, say) adds no unread count.
    const theirs = me ? stateRef.current.messages.filter((m) => m.conversationId === conversationId && m.senderId !== me && m.kind !== 'system') : [];
    const unseen = theirs.some((m) => !m.openedAtBy?.[me!]);
    const hadUnread = !!before && (before.unreadCount > 0 || unseen) && !!me && before.participantIds.includes(me);
    // Read up to their newest message at least, by the server's clock (theirs are dated by it), whatever this phone's says.
    const upTo = theirs.reduce<string | undefined>((t, m) => (!t || Date.parse(m.createdAt) > Date.parse(t) ? m.createdAt : t), undefined);
    if (hadUnread && live(me, conversationId)) void doing.current.follow(`read:${conversationId}`, remote.markConversationRead(conversationId, me as ID, upTo));
    // Opening a chat you marked unread takes the mark off.
    if (before?.markedUnread) {
      setState((prev) => ({ ...prev, conversations: prev.conversations.map((c) => (c.id === conversationId ? { ...c, markedUnread: undefined } : c)) }));
      if (live(me, conversationId)) void doing.current.follow(`read:${conversationId}`, remote.setChatUnread(conversationId, false), (r) => r !== 'failed').catch(() => null);
    }
    // Background work: the chat opening is what you are waiting for; the
    // unread dots and the badge clear a frame or two after it, not before it.
    const openedAt = new Date().toISOString();
    startTransition(() => setState(prev => {
      const conversation = prev.conversations.find(c => c.id === conversationId);
      const me = prev.currentUserId;
      if (!conversation || !me || !conversation.participantIds.includes(me)) return prev;
      const user = prev.users.find(u => u.id === me);
      const messages = markMessagesOpened(prev.messages, conversation, me, user?.readReceiptsEnabled !== false && !conversation.receiptsOffIds?.includes(me), openedAt);
      if (messages === prev.messages && conversation.unreadCount === 0) return prev;
      return {...prev, messages, conversations: prev.conversations.map(c => c.id === conversationId ? {...c, unreadCount: 0} : c)};
    }));
  }, []);

  /**
   * Pins a chat to the top of your inbox, or unpins it: at most three, like
   * iMessage. Shows at once; when the server says no (a fourth from another
   * phone), it goes back with a note. False when it would be a fourth here.
   */
  const pinChat = useCallback((conversationId: ID, pinned: boolean): boolean => {
    const me = requireUser();
    const { conversations: chats, blockedIds } = stateRef.current;
    const chat = chats.find((c) => c.id === conversationId);
    if (!chat || !!chat.pinnedAt === pinned) return true;
    // Pinned chats the inbox doesn't show (a one-to-one with someone you
    // blocked, or one with nothing in it) don't count, and can't be unpinned
    // there: pinning another takes them off, here and on the server, which counts every pin.
    const unseen = (c: Conversation) => isDirectChat(c) && (!c.messageIds.length || c.participantIds.some((p) => p !== me && blockedIds.includes(p)));
    const hiddenPins = pinned ? chats.filter((c) => c.pinnedAt && c.id !== conversationId && unseen(c)) : [];
    if (pinned && chats.filter((c) => c.pinnedAt && !unseen(c)).length >= MAX_PINNED_CHATS) {
      haptics.reject();
      showToast({ title: `You can pin up to ${MAX_PINNED_CHATS} chats`, body: 'Unpin one to make room.', icon: 'pin-outline' });
      return false;
    }
    haptics.tap();
    const put = (value: string | undefined) =>
      setState((prev) => ({ ...prev, conversations: prev.conversations.map((c) => (c.id === conversationId ? { ...c, pinnedAt: value } : c)) }));
    const before = chat.pinnedAt;
    put(pinned ? new Date().toISOString() : undefined);
    if (hiddenPins.length) {
      const off = new Set(hiddenPins.map((c) => c.id));
      setState((prev) => ({ ...prev, conversations: prev.conversations.map((c) => (off.has(c.id) ? { ...c, pinnedAt: undefined } : c)) }));
    }
    const unpinHidden = Promise.all(hiddenPins.filter((c) => live(me, c.id)).map((c) => remote.setChatPin(c.id, false).catch(() => 'failed' as const)));
    if (live(me, conversationId)) void unpinHidden.then(() => remote.setChatPin(conversationId, pinned)).catch(() => 'failed' as const).then((result) => {
      if (result === 'ok' || result === 'missing') return;
      put(before);
      showToast(result === 'limit'
        ? { title: `You can pin up to ${MAX_PINNED_CHATS} chats`, body: 'Unpin one to make room.', icon: 'pin-outline' }
        : { title: pinned ? 'This chat wasn’t pinned' : 'This chat wasn’t unpinned', body: 'Try again in a moment.', icon: 'alert-circle-outline' });
    });
    return true;
  }, [requireUser]);

  /** Marks a chat unread (it shows as new until opened), or read again (which reads its messages too). */
  const markChatUnread = useCallback((conversationId: ID, unread: boolean) => {
    const me = requireUser();
    const chat = stateRef.current.conversations.find((c) => c.id === conversationId);
    if (!chat) return;
    haptics.tap();
    if (!unread) {
      // Read: the same as opening it (its messages read, the mark off).
      markConversationRead(conversationId);
      return;
    }
    const put = (value: boolean | undefined) =>
      setState((prev) => ({ ...prev, conversations: prev.conversations.map((c) => (c.id === conversationId ? { ...c, markedUnread: value } : c)) }));
    put(true);
    if (live(me, conversationId)) void doing.current.follow(`read:${conversationId}`, remote.setChatUnread(conversationId, true), (r) => r !== 'failed').catch(() => 'failed' as const).then((result) => {
      if (result !== 'failed') return;
      put(chat.markedUnread);
      showToast({ title: 'This chat wasn’t marked unread', body: 'Try again in a moment.', icon: 'alert-circle-outline' });
    });
  }, [requireUser, markConversationRead]);

  /**
   * Deletes a chat from your inbox (Instagram's Delete): it goes, read, and
   * what was said so far stays out of view, until someone writes in it again.
   * Nobody else's copy changes. The screen asks first.
   */
  const hideChat = useCallback((conversationId: ID) => {
    const me = requireUser();
    const chat = stateRef.current.conversations.find((c) => c.id === conversationId);
    if (!chat) return;
    haptics.commit();
    // One begun here that the server has never had (its first message did not go): asked about it, the server said "not in
    // this chat" and it came back every time. It goes from this phone, with what was waiting in it, and the server is not asked.
    if (draftChats.current.has(conversationId)) {
      const waiting = stateRef.current.messages.filter((m) => m.conversationId === conversationId);
      // One on its way up this moment is taken back as it lands (calledBack).
      for (const m of waiting) if (m.sending) withdrawn.current.add(m.id);
      draftChats.current.delete(conversationId);
      setState((prev) => ({
        ...prev,
        conversations: prev.conversations.filter((c) => c.id !== conversationId),
        messages: prev.messages.filter((m) => m.conversationId !== conversationId),
      }));
      return;
    }
    const now = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      conversations: prev.conversations.map((c) => (c.id === conversationId ? { ...c, hiddenAt: now, pinnedAt: undefined, markedUnread: undefined, unreadCount: 0 } : c)),
    }));
    if (live(me, conversationId)) void doing.current.follow(`hide:${conversationId}`, remote.hideChat(conversationId), (r) => r !== 'failed').catch(() => 'failed' as const).then((result) => {
      if (result !== 'failed') return;
      // Back as it was: its pin, its mark, and what was unread in it (with anything that came meanwhile).
      setState((prev) => ({ ...prev, conversations: prev.conversations.map((c) => (c.id === conversationId ? { ...c, hiddenAt: chat.hiddenAt, pinnedAt: chat.pinnedAt, markedUnread: chat.markedUnread, unreadCount: chat.unreadCount + c.unreadCount } : c)) }));
      showToast({ title: 'This chat wasn’t deleted', body: 'Try again in a moment.', icon: 'alert-circle-outline' });
    });
  }, [requireUser]);

  /** Fetches one message from further back than its chat has loaded (a reply's original) into the store. */
  const loadMessage = useCallback(async (messageId: ID): Promise<'ok' | 'gone' | 'failed'> => {
    const s = stateRef.current;
    if (s.messages.some((m) => m.id === messageId)) return 'ok';
    const me = s.currentUserId;
    // One you deleted for yourself stays gone: its quote says it is no longer available.
    if (!me || !isSupabaseConfigured || !UUID.test(messageId) || isHidden(me, messageId)) return 'gone';
    const got = await remote.fetchMessage(me, messageId).catch(() => null);
    if (!got) return 'failed';
    if (got === 'gone') return 'gone';
    setState((prev) => (prev.messages.some((m) => m.id === got.id) ? prev : { ...prev, messages: [...prev.messages, got] }));
    return 'ok';
  }, []);

  /* ---------------------------- A coach's page ---------------------------- */

  /** Only the coach who owns the page can add to it; anyone else is ignored. */
  const addCoachResult = useCallback(async (input: Omit<CoachResult, 'id' | 'coachId'>): Promise<boolean> => {
    const me = stateRef.current.currentUserId;
    const coach = stateRef.current.coaches.find((c) => c.userId === me);
    if (!coach) return false;
    haptics.commit();
    const send = sendAs('res', input);
    const result: CoachResult = { ...input, id: send.id, coachId: coach.id };
    setState((prev) => ({ ...prev, coachResults: [result, ...prev.coachResults.filter((r) => r.id !== result.id)] }));
    if (!live(me, coach.id)) return true;
    try {
      await remote.insertCoachResult(result);
      return true;
    } catch (e) {
      send.unsure();
      setState((prev) => ({ ...prev, coachResults: prev.coachResults.filter((r) => r.id !== result.id) }));
      // Why, in plain words (insertCoachResult says them).
      showToast({ title: 'That result didn’t save', body: e instanceof Error ? e.message : 'Check your connection and try again.', icon: 'alert-circle-outline' });
      return false;
    }
  }, []);

  /** Only the coach who owns the page can take a result off it (coach_results' rule, migration 35); anyone else is ignored. */
  const deleteCoachResult = useCallback((resultId: ID) => {
    const s = stateRef.current;
    const me = s.currentUserId;
    const result = s.coachResults.find((r) => r.id === resultId);
    const coach = s.coaches.find((c) => c.userId === me);
    if (!result || !coach || result.coachId !== coach.id) return;
    const at = s.coachResults.indexOf(result);
    haptics.commit();
    setState((prev) => ({ ...prev, coachResults: prev.coachResults.filter((r) => r.id !== resultId) }));
    if (!live(me, coach.id, resultId)) return;
    remote.deleteCoachResult(resultId).catch((err: unknown) => {
      void reportError(err, { where: 'coach result delete' });
      setState((prev) => (prev.coachResults.some((r) => r.id === resultId) ? prev : { ...prev, coachResults: [...prev.coachResults.slice(0, at), result, ...prev.coachResults.slice(at)] }));
      showToast({ title: 'Couldn’t delete that result. Try again.', icon: 'alert-circle-outline' });
    });
  }, []);

  /** One review per player per coach; the coach's average moves with it. */
  const addCoachReview = useCallback(async (coachId: ID, rating: number, body: string): Promise<boolean> => {
    const prev = stateRef.current;
    const me = prev.currentUserId;
    const coach = prev.coaches.find((c) => c.id === coachId);
    if (!me || !coach || coach.userId === me) return false;
    if (prev.coachReviews.some((r) => r.coachId === coachId && r.authorId === me)) return false;
    haptics.commit();
    const stars = Math.max(1, Math.min(5, Math.round(rating)));
    const review: CoachReview = { id: nextId('rev'), coachId, authorId: me, rating: stars, body: body.trim(), createdAt: new Date().toISOString() };
    const before = { avg: coach.ratingAvg, count: coach.ratingCount };
    const total = coach.ratingAvg * coach.ratingCount + stars;
    const count = coach.ratingCount + 1;
    setState((p) => ({
      ...p,
      coachReviews: [review, ...p.coachReviews],
      coaches: p.coaches.map((c) => (c.id === coachId ? { ...c, ratingCount: count, ratingAvg: Math.round((total / count) * 10) / 10 } : c)),
    }));
    if (!live(me, coachId)) return true;
    try {
      // One of yours was there already (sent before, its answer lost): that one counts, so it is what shows.
      if (!(await remote.insertCoachReview(review))) void refreshCoaching().catch(() => undefined);
      return true;
    } catch (e) {
      setState((p) => ({
        ...p,
        coachReviews: p.coachReviews.filter((r) => r.id !== review.id),
        coaches: p.coaches.map((c) => (c.id === coachId ? { ...c, ratingAvg: before.avg, ratingCount: before.count } : c)),
      }));
      // Why, in plain words (insertCoachReview says them).
      showToast({ title: 'That review didn’t post', body: e instanceof Error ? e.message : 'Check your connection and try again.', icon: 'alert-circle-outline' });
      return false;
    }
  }, []);

  /* ------------------------------------------------------ coach marketplace */

  const refreshCoaching = useCallback(async (): Promise<boolean> => {
    const me = stateRef.current.currentUserId;
    if (!live(me)) return true;
    const [coaching, bookings] = await Promise.all([remote.fetchCoaching(me!), remote.fetchCoachingRequests()]);
    if (stateRef.current.currentUserId !== me) return false;
    const read = !!coaching.coaches && !!bookings;
    // What could not be read stays as it is, never an empty list in its place.
    setState((p) => ({
      ...p, coaches: coaching.coaches ?? p.coaches, coachReviews: coaching.coachReviews ?? p.coachReviews, coachResults: coaching.coachResults ?? p.coachResults,
      coachingRequests: bookings ?? p.coachingRequests,
    }));
    const requests = bookings ?? [];
    // A safety net: a booking of mine still "not paid" from the last day may
    // have been paid after all (the tab closed before Stripe sent me back).
    // Stripe is asked about each once per app run; any that turn out paid
    // show up straight away.
    const unsure = requests.filter((r) => r.userId === me && r.status === 'awaiting-payment' && !askedAboutPayment.current.has(r.id) && Date.now() - Date.parse(r.createdAt) < 24 * 3_600_000);
    if (!unsure.length) return read;
    unsure.forEach((r) => askedAboutPayment.current.add(r.id));
    const paid = await Promise.all(unsure.map((r) => remote.confirmPayment(r.id).then((x) => x.paid).catch(() => false)));
    if (paid.some(Boolean)) {
      const fresh = await remote.fetchCoachingRequests();
      if (fresh && stateRef.current.currentUserId === me) setState((p) => ({ ...p, coachingRequests: fresh }));
    }
    return read;
  }, []);

  const confirmBooking = useCallback(async (requestId: ID) => {
    if (!live(stateRef.current.currentUserId, requestId)) return true;
    const paid = await remote.confirmPayment(requestId).then((r) => r.paid).catch(() => false);
    await refreshCoaching();
    return paid;
  }, [refreshCoaching]);

  const bookCoach = useCallback(async (serviceId: ID, question: string, video?: { uri?: string } | null) => {
    const me = requireUser();
    const coach = stateRef.current.coaches.find((c) => c.services.some((x) => x.id === serviceId));
    if (!coach) throw new Error('That coach is not taking bookings right now.');
    if (!live(me, coach.id)) {
      // The demo: no payment, the request just goes.
      const requestId = submitCoachingRequest(coach.id, serviceId, question, video?.uri ? 'Video attached' : undefined);
      return { outcome: 'paid' as const, requestId };
    }
    const videoUrl = video?.uri ? (isLocalMedia(video.uri) ? await uploadMedia(me, video.uri, 'video') : video.uri) : undefined;
    const back = Linking.createURL('booking-done');
    const { url, requestId } = await remote.checkout(serviceId, question, back, videoUrl);
    if (Platform.OS === 'web') {
      // The page goes to Stripe and comes back to /booking-done.
      window.location.assign(url);
      return { outcome: 'left' as const, requestId };
    }
    const result = await WebBrowser.openAuthSessionAsync(url, back, { preferEphemeralSession: true });
    const cameBack = result.type === 'success' ? result.url : '';
    if (/[?&]cancelled=1/.test(cameBack)) { await refreshCoaching(); return { outcome: 'cancelled' as const, requestId }; }
    // Paid on the way back, or closed early: Stripe itself is asked either way.
    let paid = /[?&]paid=1/.test(cameBack) || (await confirmBooking(requestId));
    // Closed by the player before Stripe sent them back: a payment may still
    // be settling, so Stripe is asked once more a moment later before the
    // form is kept for another go.
    if (!paid && result.type !== 'success') paid = await new Promise((r) => setTimeout(r, 3000)).then(() => confirmBooking(requestId));
    await refreshCoaching();
    if (paid) haptics.commit();
    // Not paid yet is not the same as cancelled: the sheet may have been
    // closed while Stripe was still taking the payment. Only Stripe's own
    // cancel link (handled above) means nothing was charged. The player
    // closing the sheet themselves stays on the coach's page with what they
    // wrote ("closed"); a return from Stripe without the paid mark goes to the
    // booking page, which keeps asking Stripe for a while.
    if (!paid && result.type !== 'success') return { outcome: 'closed' as const, requestId };
    return { outcome: paid ? ('paid' as const) : ('pending' as const), requestId };
  }, [requireUser, refreshCoaching, confirmBooking]);

  const answerBooking = useCallback(async (requestId: ID, response: string) => {
    const me = requireUser();
    const words = response.trim();
    if (live(me, requestId)) await remote.answerBooking(requestId, words);
    haptics.commit();
    setState((p) => ({ ...p, coachingRequests: p.coachingRequests.map((r) => (r.id === requestId ? { ...r, response: words, respondedAt: new Date().toISOString(), status: 'answered' } : r)) }));
  }, [requireUser]);

  const startBooking = useCallback((requestId: ID) => {
    const me = stateRef.current.currentUserId;
    const request = stateRef.current.coachingRequests.find((r) => r.id === requestId);
    if (!request || request.status !== 'submitted' || request.coachUserId !== me) return;
    setState((p) => ({ ...p, coachingRequests: p.coachingRequests.map((r) => (r.id === requestId ? { ...r, status: 'in-review' } : r)) }));
    if (live(me, requestId)) void remote.startBooking(requestId);
  }, []);

  const refundBooking = useCallback(async (requestId: ID) => {
    const me = requireUser();
    const request = stateRef.current.coachingRequests.find((r) => r.id === requestId);
    if (live(me, requestId)) await remote.refundBooking(requestId);
    haptics.commit();
    const byCoach = request?.coachUserId === me;
    setState((p) => ({ ...p, coachingRequests: p.coachingRequests.map((r) => (r.id === requestId ? { ...r, status: byCoach ? 'declined' : 'refunded', refundedAt: new Date().toISOString() } : r)) }));
  }, [requireUser]);

  const ownCoach = () => stateRef.current.coaches.find((c) => c.userId === stateRef.current.currentUserId);

  const saveCoachListing = useCallback(async (patch: Partial<Pick<Coach, 'headline' | 'credentials' | 'specialties' | 'yearsCoaching' | 'responseTimeHours' | 'listed'>>) => {
    const coach = ownCoach();
    if (!coach) throw new Error('Only approved coaches have a listing.');
    const before = coach;
    setState((p) => ({ ...p, coaches: p.coaches.map((c) => (c.id === coach.id ? { ...c, ...patch } : c)) }));
    if (!live(stateRef.current.currentUserId, coach.id)) return;
    try {
      await remote.updateCoach(coach.id, patch);
      if (patch.listed !== undefined) await refreshCoaching();
    } catch (e) {
      setState((p) => ({ ...p, coaches: p.coaches.map((c) => (c.id === coach.id ? before : c)) }));
      throw e;
    }
  }, [refreshCoaching]);

  const saveCoachService = useCallback(async (service: CoachService & { active?: boolean }) => {
    const coach = ownCoach();
    if (!coach) throw new Error('Only approved coaches can offer services.');
    const at = coach.services.findIndex((x) => x.id === service.id);
    const position = at >= 0 ? at : coach.services.length;
    const send = sendAs('svc', service);
    const id = live(stateRef.current.currentUserId, coach.id)
      ? await remote.saveService(coach.id, service, position, send.id).catch((e: unknown) => { send.unsure(); throw e; })
      : (at >= 0 ? service.id : send.id);
    const saved = { ...service, id };
    haptics.commit();
    setState((p) => ({
      ...p,
      coaches: p.coaches.map((c) => (c.id !== coach.id ? c : { ...c, services: at >= 0 ? c.services.map((x) => (x.id === service.id ? saved : x)) : [...c.services.filter((x) => x.id !== id), saved] })),
    }));
  }, []);

  const removeCoachService = useCallback(async (serviceId: ID) => {
    const coach = ownCoach();
    if (!coach) return;
    if (live(stateRef.current.currentUserId, coach.id)) await remote.removeService(serviceId);
    setState((p) => ({ ...p, coaches: p.coaches.map((c) => (c.id !== coach.id ? c : { ...c, services: c.services.filter((x) => x.id !== serviceId) })) }));
  }, []);

  const checkPayouts = useCallback(async () => {
    const coach = ownCoach();
    if (!coach || !live(stateRef.current.currentUserId, coach.id)) return !!coach?.payoutsReady;
    const { ready } = await remote.checkPayouts();
    await refreshCoaching();
    return ready;
  }, [refreshCoaching]);

  const setupPayouts = useCallback(async () => {
    const coach = ownCoach();
    if (!coach) throw new Error('Only approved coaches can set up payouts.');
    if (!live(stateRef.current.currentUserId, coach.id)) {
      setState((p) => ({ ...p, coaches: p.coaches.map((c) => (c.id === coach.id ? { ...c, payoutsStarted: true, payoutsReady: true } : c)) }));
      return true;
    }
    const back = Linking.createURL('coach-studio');
    const { url } = await remote.connectPayouts(back);
    if (!url) return checkPayouts();
    if (Platform.OS === 'web') { window.location.assign(url); return false; }
    await WebBrowser.openAuthSessionAsync(url, back);
    return checkPayouts();
  }, [checkPayouts]);

  const openPayoutDashboard = useCallback(async () => {
    const { url } = await remote.payoutDashboard();
    // Same tab on the web: Safari blocks a new tab opened this long after the tap.
    if (Platform.OS === 'web') window.location.assign(url);
    else await WebBrowser.openBrowserAsync(url);
  }, []);

  const loadAllApplications = useCallback(() => remote.fetchAllApplications(), []);
  const approveCoachApplication = useCallback(async (applicationId: ID, note?: string) => {
    await remote.approveCoach(applicationId, note);
    haptics.commit();
    await refreshCoaching();
  }, [refreshCoaching]);
  const rejectCoachApplication = useCallback(async (applicationId: ID, note?: string) => {
    await remote.rejectCoach(applicationId, note);
    haptics.tap();
  }, []);

  /* ---------------------------- Rating checks ---------------------------- */

  // A high rating's link on its own (the Profile card's page, migration 241): your check waits for an admin from now,
  // shown here at once. Sent with your profile, so a failed save says so and tries again like any other.
  const sendRatingLink = useCallback((raw: string) => {
    const self = stateRef.current.users.find((u) => u.id === stateRef.current.currentUserId);
    if (!self?.profile.ratingClaim || !proofLinkOk(raw)) return false;
    // Where the server's rule is not known, the link has nowhere private to go: it is never put on the profile.
    if (isSupabaseConfigured && !ratingGateIsLive()) return false;
    const link = proofLinkKept(raw);
    haptics.commit();
    const ratingClaim = { status: 'pending' as const, link };
    patchCurrentUser((u) => ({ ...u, profile: { ...u.profile, ratingClaim } }));
    // (What it shows goes with it, only so a link that did not save is not left there as waiting for its check.)
    savePlayerProfile({ ratingProofLink: link, ratingClaim }, self.profile);
    return true;
  }, [patchCurrentUser, savePlayerProfile]);
  const loadRatingChecks = useCallback(async () => {
    if (isSupabaseConfigured) return remote.fetchRatingChecks();
    const list = await demoApi.fetchRatingChecks();
    // The demo (?admin=1): your own check waits here too, so both ends can be tried on one phone.
    const self = stateRef.current.users.find((u) => u.id === stateRef.current.currentUserId);
    const claim = self?.profile.ratingClaim;
    if (!self || !claim || claim.status === 'declined' || typeof self.profile.rating !== 'number') return list;
    const approved = self.profile.ratingApproved;
    return [{ userId: self.id, name: self.name, handle: self.handle, system: self.profile.skillSystem, rating: self.profile.rating, link: claim.link, status: claim.status, submittedAt: new Date().toISOString(), ...(approved ? { approved: { system: approved.skillSystem, rating: approved.rating } } : {}) }, ...list];
  }, []);
  // An admin's answer, shown in this app at once: approved, the number is on their profile; declined, it stays off.
  const answerRating = useCallback(async (check: RatingCheckEntry, approve: boolean, note?: string) => {
    const ok = isSupabaseConfigured
      ? await (approve ? remote.approveRating(check.userId, check.system, check.rating) : remote.declineRating(check, note))
      // (The demo's own check, which loadRatingChecks adds: still yours to answer while it waits.)
      : check.userId === stateRef.current.currentUserId ? !!stateRef.current.users.find((u) => u.id === check.userId)?.profile.ratingClaim
      : await demoApi.answerRatingCheck(check.userId);
    if (!ok) return false;
    if (approve) haptics.commit(); else haptics.tap();
    const me = stateRef.current.currentUserId;
    setState((prev) => ({
      ...prev,
      users: prev.users.map((u) => {
        if (u.id !== check.userId) return u;
        const { ratingCheck: _m, ratingClaim: _c, ratingUnverified: _u, ratingVerified: _v, ...rest } = u.profile;
        // Approved, a high UTR wears its Verified mark (migration 250).
        if (approve) return { ...u, profile: { ...rest, skillSystem: check.system, rating: check.rating, ...(shownUnverified(check.system, check.rating) ? { ratingVerified: true } : {}), ...(u.id === me ? { ratingApproved: { skillSystem: check.system, rating: check.rating, ...(check.link ? { link: check.link } : {}) } } : {}) } };
        return u.id === me ? { ...u, profile: { ...u.profile, ratingClaim: { status: 'declined', ...(note?.trim() ? { note: note.trim() } : {}) } } } : u;
      }),
    }));
    return true;
  }, []);
  const approveRating = useCallback((check: RatingCheckEntry) => answerRating(check, true), [answerRating]);
  const declineRating = useCallback((check: RatingCheckEntry, note?: string) => answerRating(check, false, note), [answerRating]);

  /* ------------------------------- Location ------------------------------- */

  /**
   * Turning Location on asks the device once, through its own prompt, and
   * keeps only the nearest city name. Resolves with a message for the screen
   * to show, or null when everything went fine.
   */
  const setLocationEnabled = useCallback(async (enabled: boolean): Promise<string | null> => {
    // On, it is yours on this device: the same account finds it on next time, another starts with it off.
    const remember = (on: boolean) => rememberLocation(on, stateRef.current.currentUserId);
    locationTurn.current += 1;
    if (!enabled) {
      remember(false);
      // Location off: kept pictures of the map card with people on them go (cardShot).
      dropPeopleShots();
      // Location off means off: the spot others saw goes too, and with it any "I'm playing here" (forgetWhereYouAre).
      // Your own pin goes from this phone's map at once as well, and where your card was, with its pictures.
      const self = stateRef.current.currentUserId;
      if (self) forgetPlaces(self);
      if (self) delete seenAround.current[self];
      setState((prev) => ({
        ...prev, locationEnabled: false, locationAsked: true, detectedLocation: null, detectedCoords: null,
        lastSeen: self && prev.lastSeen[self] ? Object.fromEntries(Object.entries(prev.lastSeen).filter(([id]) => id !== self)) : prev.lastSeen,
        // An "I'm playing here" ends with it (owner, Dec 25; from Oct 30 it had run on till its time, migration 209).
        ...outOfCourts(prev),
      }));
      if (live(self)) {
        // Once the server has forgotten your spot, the map is asked again
        // (you and your friends). A load asked for before the server forgot
        // is dropped when it lands.
        // Kept on this device until the server has it, so a failed forget is tried again (loadLastSeen).
        writeForgetPending(self);
        void forgetWhereYouAre().then((ok) => {
          if (stateRef.current.currentUserId !== self || stateRef.current.locationEnabled) return;
          if (!ok) {
            showToast({ title: 'Couldn’t hide your spot yet', body: 'Others may still see it. We’ll keep trying.', icon: 'cloud-offline-outline' });
            return;
          }
          writeForgetPending(null);
          spotGen.current += 1;
          return loadLastSeen();
        }).catch(() => undefined);
      }
      return null;
    }
    const result = await getPosition();
    if (!result.ok) {
      remember(false);
      setState((prev) => ({ ...prev, locationEnabled: false, locationAsked: true, detectedLocation: null, detectedCoords: null }));
      // Short on purpose: these sit under a settings row and in small notes.
      return result.reason === 'denied'
        ? (Platform.OS === 'web' ? 'Blocked by your browser' : 'Blocked in your phone’s Settings')
        : result.reason === 'unavailable'
          ? 'Not available on this device'
          : 'Couldn’t find you. Try again';
    }
    haptics.tap();
    remember(true);
    writeForgetPending(null);
    setState((prev) => ({ ...prev, locationEnabled: true, locationAsked: true, detectedLocation: cityHere(result), detectedCoords: heldSpot(result) }));
    return null;
  }, [loadLastSeen]);

  // Nothing here sends your spot anywhere (migration 189, Apple 5.1.2(i)): not on opening the
  // app, not on a timer, not when you move. Friends see you only after you tap Check in.

  // Find Players' own copy for the next open (data/snapshot's MapCopy): a moment after the map's
  // load has settled, and again whenever it changes, so the page the app opens on has its pins at once.
  useEffect(() => {
    const me = state.currentUserId;
    if (!me || !UUID.test(me) || !state.remoteLoaded || !state.lastSeenLoaded) return undefined;
    const t = setTimeout(() => {
      const s = stateRef.current;
      if (s.currentUserId === me) void saveMapCopy(me, { lastSeen: s.lastSeen, users: s.users, newOnCourtside: s.newOnCourtside, mapLive: s.mapLive });
    }, 3000);
    return () => clearTimeout(t);
  }, [state.currentUserId, state.remoteLoaded, state.lastSeenLoaded, state.lastSeen, state.newOnCourtside]);

  // Back in the app (or signed in) with a Location off still to reach the server: try again.
  useEffect(() => {
    const me = stateRef.current.currentUserId;
    if (!state.remoteLoaded || !live(me)) return;
    void readForgetPending().then((who) => { if (who === me) void loadLastSeen(); });
  }, [state.remoteLoaded, liveEpoch, loadLastSeen]);

  // The phone keeps the Location switch too (the browser reads it at start),
  // so the map opens where you are instead of forgetting on every launch.
  // Another account's on stays off for whoever is signed in by the time it is read.
  useEffect(() => {
    if (Platform.OS === 'web') return;
    readLocation()
      .then(({ flag, owner }) => { setState((prev) => ({ ...prev, locationAsked: flag !== null, locationEnabled: prev.locationEnabled || (flag === 'on' && (!owner || !prev.currentUserId || owner === prev.currentUserId)) })); })
      // Unreadable counts as chosen: never an ask set off by a storage hiccup.
      .catch(() => { setState((prev) => ({ ...prev, locationAsked: true })); });
  }, []);

  // Location belongs to whoever turned it on here (Oct 28, owner: "Middle"; rememberLocation): the
  // same account signing back in finds it on, a different account signing in on this device (a sign-in,
  // Switch account, the demo) starts with it off, with nothing of where the phone was last found. An on
  // with no owner (turned on while signed out, or by an older version) is taken by the first account in.
  useEffect(() => {
    const me = state.currentUserId;
    if (!me) return;
    const turn = locationTurn.current;
    readLocation().then(({ flag, owner }) => {
      if (stateRef.current.currentUserId !== me || locationTurn.current !== turn || owner === me) return;
      if (!owner) { if (flag === 'on') rememberLocation(true, me); return; }
      forgetLocationOwner();
      setState((prev) => (prev.currentUserId !== me ? prev : { ...prev, locationEnabled: false, locationAsked: true, detectedLocation: null, detectedCoords: null }));
    }).catch(() => undefined);
  }, [state.currentUserId]);

  // Someone who left Location on last time gets the city refreshed quietly.
  useEffect(() => {
    // (Found already but far from any city the app knows: there is no city to refresh, so nothing is asked again.)
    if (!state.locationEnabled || state.detectedLocation || stateRef.current.detectedCoords) return;
    // On iPhone and iPad quietly (Apple 5.1.1(iv), Nov 12): an "Allow Once" that has run out is asked again on the next tap, never as the app opens.
    getPosition({ quiet: Platform.OS === 'ios' }).then(async (result) => {
      if (result.ok) {
        // Turned off meanwhile (by hand, or another account signed in): the answer is dropped.
        setState((prev) => (!prev.locationEnabled ? prev : { ...prev, detectedLocation: cityHere(result), detectedCoords: heldSpot(result) }));
      } else if (result.reason === 'denied' || (await appleWouldAsk())) {
        // Taken away in the device's settings since, or an iPhone's "Allow Once" has run out (Apple would ask again):
        // the switch says off, so every screen offers its own Turn on, which asks Apple straight from the tap,
        // rather than "Finding you…" that never ends.
        setState((prev) => ({ ...prev, locationEnabled: false }));
      }
    }).catch(() => undefined);
  }, [state.locationEnabled, state.detectedLocation]);

  // Back to the front with Location on, where you are now (Oct 5): a phone
  // opened in Cary in the morning and picked up again in Durham measures
  // every "x mi" from Durham, not from where the app was opened. At most
  // every five minutes (or until a first fix comes, if the one at launch
  // never did), never with the device's own prompt (quiet), and only a real
  // move (about 150 m) changes anything; sending your spot on is the effect
  // above's, as for any fix. Location switched off meanwhile: the answer is dropped.
  const fixAskedAt = useRef(Date.now());
  const fixAsking = useRef(false);
  useEffect(() => {
    if (!state.locationEnabled) return undefined;
    const FRESH_MS = 5 * 60_000;
    const refresh = () => {
      if (fixAsking.current || (stateRef.current.detectedCoords && Date.now() - fixAskedAt.current < FRESH_MS)) return;
      fixAsking.current = true;
      fixAskedAt.current = Date.now();
      void getPosition({ recentMs: FRESH_MS, quiet: true }).then((result) => {
        if (!result.ok) return;
        setState((prev) => {
          if (!prev.locationEnabled) return prev;
          const was = prev.detectedCoords;
          const now = heldSpot(result);
          if (was && was.rough === now.rough && Math.abs(was.lat - result.lat) < 0.0015 && Math.abs(was.lng - result.lng) < 0.0015) return prev;
          return { ...prev, detectedLocation: cityHere(result), detectedCoords: now };
        });
      }).finally(() => { fixAsking.current = false; });
    };
    const sub = DeviceState.addEventListener('change', (st) => { if (st === 'active') refresh(); });
    const onVisible = () => { if (typeof document !== 'undefined' && document.visibilityState === 'visible') refresh(); };
    if (Platform.OS === 'web' && typeof document !== 'undefined') document.addEventListener('visibilitychange', onVisible);
    return () => { sub.remove(); if (Platform.OS === 'web' && typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVisible); };
  }, [state.locationEnabled]);

  /* ------------------------------- Payments ------------------------------- */

  const setDefaultPayment = useCallback((id: ID) => {
    haptics.tap();
    setState((prev) => (prev.paymentMethods.some((m) => m.id === id) ? { ...prev, defaultPaymentId: id } : prev));
    try {
      if (Platform.OS === 'web') localStorage.setItem('courtside-default-payment', id);
    } catch {}
  }, []);

  /**
   * Adds a wallet or PayPal. Cards are deliberately not addable here: card
   * numbers go straight to the payment provider's own form, never through us.
   */
  const addPaymentMethod = useCallback((kind: PaymentKind) => {
    setState((prev) => {
      if (kind === 'card' || prev.paymentMethods.some((m) => m.kind === kind)) return prev;
      haptics.commit();
      const label = kind === 'apple-pay' ? 'Apple Pay' : kind === 'google-pay' ? 'Google Pay' : 'PayPal';
      const me = prev.users.find((u) => u.id === prev.currentUserId);
      const method: PaymentMethod = {
        id: nextId('pm'),
        kind,
        label,
        detail: kind === 'paypal' && me ? `${me.handle}@example.com` : undefined,
      };
      return { ...prev, paymentMethods: [...prev.paymentMethods, method] };
    });
  }, []);

  const removePaymentMethod = useCallback((id: ID) => {
    setState((prev) => {
      const remaining = prev.paymentMethods.filter((m) => m.id !== id);
      if (remaining.length === prev.paymentMethods.length) return prev;
      haptics.untap();
      const defaultPaymentId = prev.defaultPaymentId === id ? remaining[0]?.id ?? null : prev.defaultPaymentId;
      return { ...prev, paymentMethods: remaining, defaultPaymentId };
    });
  }, []);

  /* -------------------------------- People -------------------------------- */

  /** `was` (an Undo's): the list before it was taken off, to go back to its place in it. */
  const toggleIn = (list: ID[], id: ID, was?: ID[]) =>
    list.includes(id) ? list.filter((x) => x !== id) : was ? putBackId(list, was, id) : [...list, id];

  // The database would not take a follow or an ask (someone you are blocked
  // with): the button goes back, and a note says why. It sets where things end
  // (not following them, no ask waiting, both follow counts as they were) rather
  // than toggling back from what the app last drew: with taps answering sooner
  // (useQuickFollow, admins first) the follow itself is background work, and an
  // answer that came before it had landed toggled from the wrong side (a second
  // follow instead of none). Queued after the follow, it is applied after it
  // whenever that lands. Nothing to undo in the database: it wrote nothing. Not
  // an unfollow either, so no Undo is offered (as before).
  const followRefused = (userId: ID) => {
    showToast({ title: "You can’t follow this account", icon: 'lock-closed-outline' });
    haptics.untap();
    setState((prev) => {
      const me = prev.currentUserId;
      if (!me || userId === me) return prev;
      return withAsk(withFollow(prev, me, userId, false), me, userId, false);
    });
  };
  // A follow, an ask or an answer to one that did not go through: said once, also for many at once (Follow all).
  const followNoteAt = useRef(0);
  const sayNotFollowed = (title: string) => {
    if (Date.now() - followNoteAt.current < 3000) return;
    followNoteAt.current = Date.now();
    haptics.untap();
    showToast({ title, body: 'Check your connection and try again.', icon: 'cloud-offline-outline' });
  };
  const toggleFollow = useCallback((userId: ID, quiet?: boolean, noBuzz?: boolean) => {
    let on: boolean;
    {
      const me = stateRef.current.currentUserId;
      const target = stateRef.current.users.find((u) => u.id === userId);
      // (As the last tap left it, also when the store has not drawn that yet: two quick taps are a follow and an unfollow.)
      const following = intended(`follow:${userId}`, stateRef.current.followingIds.includes(userId));
      const waiting = intended(`ask:${userId}`, !!me && stateRef.current.followRequests.some((r) => r.fromId === me && r.toId === userId));
      // A quick Follow sent after its tap (followAsSeen): only if they are still as its button showed them.
      if (followSeen && followSeen.id === userId) {
        const now: FollowSeen = following ? 'following' : waiting ? 'requested' : 'none';
        if (now !== followSeen.seen) return;
      }
      if (me && userId !== me && target?.isPrivate && !following) {
        // A private account: this is an ask, not a follow. Asking twice takes it back.
        const key = `ask:${userId}`;
        const asking = !waiting;
        asked.current.set(key, { on: asking, at: Date.now() });
        if (!noBuzz) asking ? haptics.tap() : haptics.untap();
        if (live(me, userId)) {
          let refused = false;
          saveSwitch(key, me, waiting, asking, async () => {
            const r = asking ? await remote.sendFollowRequest(me, userId) : await remote.cancelFollowRequest(me, userId);
            refused = r === 'refused';
            // Nothing to take back: they had said yes meanwhile. You follow them, and the button says so.
            if (r === 'none') {
              const now = await remote.fetchFollowsWith(me, [userId]).catch(() => null);
              if (now?.following.has(userId) && asked.current.get(key)?.on !== true) {
                setState((prev) => (prev.currentUserId === me ? withFollow(prev, me, userId, true) : prev));
                showToast({ title: `You’re following${theirName(userId) || ' them'}`, body: 'They had already said yes.', icon: 'checkmark-circle-outline' });
              }
              return true;
            }
            return !r;
          }, (has) => {
            asked.current.delete(key);
            if (refused) { followRefused(userId); return; }
            setState((prev) => (prev.currentUserId === me ? withAsk(prev, me, userId, has) : prev));
            sayNotFollowed(quiet && noBuzz ? 'Not every follow went through' : asking ? 'Your request didn’t go through' : 'Your request wasn’t taken back');
          });
        }
        setState((prev) => {
          const next = withAsk(prev, me, userId, asking);
          return asking && next !== prev ? withNotification(next, { userId, actorId: me, kind: 'follow-request', targetId: me, targetKind: 'post' }) : next;
        });
        return;
      }
      const key = `follow:${userId}`;
      on = !following;
      if (me && userId !== me) asked.current.set(key, { on, at: Date.now() });
      if (live(me, userId) && userId !== me) {
        let refused = false;
        saveSwitch(key, me!, following, on, async () => {
          const r = await remote.setFollow(me!, userId, !following);
          refused = r === 'refused';
          return !r;
        }, (has) => {
          asked.current.delete(key);
          if (refused && !following) { followRefused(userId); return; }
          setState((prev) => (prev.currentUserId === me ? withFollow(prev, me!, userId, has) : prev));
          sayNotFollowed(quiet && noBuzz ? 'Not every follow went through' : following ? `Couldn’t unfollow${theirName(userId)}` : `Couldn’t follow${theirName(userId)}`);
        });
      }
      // A follow (not an undo's): a follow back is worth an alert (the "why turn on alerts" card, off until he picks it).
      if (live(me, userId) && userId !== me && !following && !quiet) void askForAlertsAt('follow');
      // The buzz answers the tap itself, not the redraw that follows it.
      if (me && userId !== me && !noBuzz) following ? haptics.untap() : haptics.tap();
      // Unfollowing a public account is one tap, so one tap takes it back.
      // (A private one is asked about first: following again would be a new
      // request they have to approve, so there is nothing clean to undo.)
      if (me && userId !== me && following && !target?.isPrivate && !quiet) {
        offerUndo(`Unfollowed${theirName(userId)}`, () => !stateRef.current.followingIds.includes(userId), () => toggleFollow(userId, true), { icon: 'person-remove-outline' });
      }
    }
    setState((prev) => {
      const me = prev.currentUserId;
      if (!me || userId === me) return prev;
      const next = withFollow(prev, me, userId, on);
      return on && next !== prev ? withNotification(next, { userId, actorId: me, kind: 'follow', targetId: me, targetKind: 'post' }) : next;
    });
  }, []);

  const followAll = useCallback((userIds: ID[]) => {
    const me = stateRef.current.currentUserId;
    if (!me) return;
    // Only those not followed or asked yet, so nobody is unfollowed or has a request taken back.
    const todo = [...new Set(userIds)].filter((id) => id !== me
      && !stateRef.current.followingIds.includes(id)
      && !stateRef.current.followRequests.some((r) => r.fromId === me && r.toId === id));
    if (!todo.length) return;
    haptics.commit();
    todo.forEach((id) => toggleFollow(id, true, true));
  }, [toggleFollow]);

  const acceptFollowRequest = useCallback((requesterId: ID) => {
    const me = requireUser();
    haptics.commit();
    const before = stateRef.current;
    if (live(me, requesterId)) {
      void doing.current.follow(`answer:${requesterId}`, remote.acceptFollowRequest(requesterId).catch(() => false)).then((ok) => {
        if (ok || stateRef.current.currentUserId !== me) return;
        // Nobody was let in: the ask is back on your list, both counts as they were.
        const asks = new Map(before.notifications.filter((n) => isTheirAsk(n, requesterId, me)).map((n) => [n.id, n]));
        const followed = before.followEdges.some((e) => e.followerId === requesterId && e.followingId === me);
        setState((prev) => {
          const counted = !followed && prev.followEdges.some((e) => e.followerId === requesterId && e.followingId === me);
          const next = withTheirAsk(prev, before, requesterId, me);
          return {
            ...next,
            followEdges: counted ? prev.followEdges.filter((e) => !(e.followerId === requesterId && e.followingId === me)) : prev.followEdges,
            users: !counted ? prev.users : prev.users.map((u) => (u.id === me ? { ...u, followers: Math.max(0, u.followers - 1) } : u.id === requesterId ? { ...u, following: Math.max(0, u.following - 1) } : u)),
            notifications: next.notifications.map((n) => (n.kind === 'follow' ? asks.get(n.id) ?? n : n)),
          };
        });
        sayNotFollowed('That request wasn’t accepted');
      });
    }
    setState((prev) => {
      const next: AppState = {
        ...prev,
        followRequests: prev.followRequests.filter((r) => !(r.fromId === requesterId && r.toId === me)),
        followEdges: prev.followEdges.some((e) => e.followerId === requesterId && e.followingId === me) ? prev.followEdges : [...prev.followEdges, { followerId: requesterId, followingId: me }],
        users: prev.users.map((u) => (u.id === me ? { ...u, followers: u.followers + 1 } : u.id === requesterId ? { ...u, following: u.following + 1 } : u)),
        // The ask on your list becomes "started following you".
        notifications: prev.notifications.map((n) => (n.kind === 'follow-request' && n.actorId === requesterId && n.userId === me ? { ...n, kind: 'follow' as const, read: true } : n)),
      };
      return withNotification(next, { userId: requesterId, actorId: me, kind: 'follow-accepted', targetId: me, targetKind: 'post' });
    });
  }, [requireUser]);

  const declineFollowRequest = useCallback((requesterId: ID) => {
    const me = requireUser();
    haptics.untap();
    const before = stateRef.current;
    if (live(me, requesterId)) {
      void doing.current.follow(`answer:${requesterId}`, remote.declineFollowRequest(me, requesterId).catch(() => false)).then((ok) => {
        if (ok || stateRef.current.currentUserId !== me) return;
        setState((prev) => withTheirAsk(prev, before, requesterId, me));
        sayNotFollowed('That request wasn’t declined');
      });
    }
    setState((prev) => ({
      ...prev,
      followRequests: prev.followRequests.filter((r) => !(r.fromId === requesterId && r.toId === me)),
      notifications: prev.notifications.filter((n) => !(n.kind === 'follow-request' && n.actorId === requesterId && n.userId === me)),
    }));
  }, [requireUser]);

  const setPrivateAccount = useCallback((enabled: boolean) => {
    const me = requireUser();
    const was = !!stateRef.current.users.find((u) => u.id === me)?.isPrivate;
    haptics.commit();
    patchCurrentUser((u) => ({ ...u, isPrivate: enabled || undefined }));
    // Public now: everyone still waiting on a follow request is let in, the
    // way Instagram does it, rather than left on "Requested" with nothing to wait for.
    const letIn = () => {
      if (enabled) return;
      for (const r of stateRef.current.followRequests) if (r.toId === me) acceptFollowRequest(r.fromId);
    };
    if (!live(me)) { letIn(); return; }
    // (Only once it is saved, and unless it was turned back on since.)
    saveSwitch(`private:${me}`, me, was, enabled, () => remote.updateProfile(me, { isPrivate: enabled }), (has) => {
      // Not saved: to everyone else the account is as it was.
      haptics.untap();
      patchCurrentUser((u) => ({ ...u, isPrivate: has || undefined }));
      showToast({ title: enabled ? 'Couldn’t make your account private' : 'Couldn’t make your account public', body: 'Check your connection and try again.', icon: 'cloud-offline-outline' });
    }, () => { if (!stateRef.current.users.find((u) => u.id === me)?.isPrivate) letIn(); });
  }, [requireUser, patchCurrentUser, acceptFollowRequest]); // eslint-disable-line react-hooks/exhaustive-deps

  // The same people's asked for again within a few seconds is an opening settling (who is about came in), not news.
  const notesAsked = useRef<{ key: string; at: number } | null>(null);
  const loadHitNotes = useCallback(async (ids: ID[]) => {
    const me = stateRef.current.currentUserId;
    if (!live(me)) return;
    const turn = hitNoteTurn.current;
    const key = `${me}|${turn}|${[...ids].sort().join()}`;
    if (notesAsked.current?.key === key && Date.now() - notesAsked.current.at < 10_000) return;
    const asked = { key, at: Date.now() };
    notesAsked.current = asked;
    const notes = await remote.fetchHitNotes([me!, ...ids]).catch(() => null);
    if (!notes && notesAsked.current === asked) notesAsked.current = null;
    if (!notes || stateRef.current.currentUserId !== me) return;
    if (notes === 'missing') { setState((prev) => (prev.hitNotesReady ? { ...prev, hitNotesReady: false } : prev)); return; }
    setState((prev) => {
      const next = Object.fromEntries(Object.entries(notes).filter(([id, note]) => reportedHitNotes.current[id] !== note));
      // Yours was changed here while this was on its way: what you just wrote stands.
      if (turn !== hitNoteTurn.current) { delete next[me!]; if (prev.hitNotes[me!]) next[me!] = prev.hitNotes[me!]; }
      return { ...prev, hitNotes: next, hitNotesReady: true };
    });
  }, []);

  const saveHitNote = useCallback(async (words: string | null): Promise<HitNoteSaved> => {
    const me = requireUser();
    const note = cleanHitNote(words) || null;
    if (note && !youAreUp(stateRef.current.users.find((u) => u.id === me), stateRef.current.lastSeen)) return 'not-up';
    if (live(me)) {
      const saved = await remote.setHitNote(note).catch(() => 'failed' as const);
      if (saved !== 'saved') return saved;
      if (stateRef.current.currentUserId !== me) return 'saved';
    }
    hitNoteTurn.current += 1;
    setState((prev) => ({ ...prev, hitNotes: withHitNote(prev.hitNotes, me, note) }));
    return 'saved';
  }, [requireUser]);

  // Counts each save, so an answer to an older ask never puts back what was saved since.
  const freeTimesTurn = useRef(0);
  const loadFreeTimes = useCallback(async () => {
    const me = stateRef.current.currentUserId;
    if (!live(me)) return;
    const turn = freeTimesTurn.current;
    const got = await remote.fetchFreeTimes().catch(() => null);
    if (!got || stateRef.current.currentUserId !== me || turn !== freeTimesTurn.current) return;
    setState((prev) => (got === 'missing' ? { ...prev, freeTimes: null, freeTimesReady: false } : { ...prev, freeTimes: got.times, freeTimesReady: true }));
  }, []);

  const saveFreeTimes = useCallback(async (slots: number[], everyWeek: boolean, miles: number): Promise<boolean> => {
    const me = requireUser();
    if (!live(me)) {
      // The demo plays the server's part: a time going on right now turns the ring on.
      const times = slots.length ? { slots: [...slots].sort((a, b) => a - b), everyWeek, ...(everyWeek ? {} : { untilDay: lastDayFromToday() }) } : null;
      const till = times && freeTill(times);
      setState((prev) => ({ ...prev, freeTimes: times }));
      if (till && !isOpenToHit(stateRef.current.users.find((u) => u.id === me))) patchCurrentUser((u) => ({ ...u, openToHitUntil: till }));
      return true;
    }
    freeTimesTurn.current += 1;
    const saved = await remote.saveFreeTimes(slots, everyWeek, miles).catch(() => false as const);
    if (!saved) return false;
    freeTimesTurn.current += 1;
    if (stateRef.current.currentUserId !== me) return true;
    setState((prev) => ({ ...prev, freeTimes: saved.times, freeTimesReady: true }));
    patchCurrentUser((u) => (u.openToHitUntil === saved.ring ? u : { ...u, openToHitUntil: saved.ring }));
    return true;
  }, [requireUser, patchCurrentUser]);

  const saveFreeMiles = useCallback((miles: number) => {
    const me = stateRef.current.currentUserId;
    if (live(me) && stateRef.current.freeTimesReady !== false) void remote.saveFreeMiles(miles).catch(() => undefined);
  }, []);

  const reportHitNote = useCallback((userId: ID): Promise<boolean> => {
    const note = stateRef.current.hitNotes[userId];
    if (!note) return Promise.resolve(false);
    reportedHitNotes.current[userId] = note;
    setState((prev) => ({ ...prev, hitNotes: withHitNote(prev.hitNotes, userId, null) }));
    return reportUser(userId, `profile:${userId}`, `Up to hit note: “${note}”`).then((filed) => {
      // Not sent: it comes back, so it can be reported again.
      if (!filed) {
        delete reportedHitNotes.current[userId];
        setState((prev) => ({ ...prev, hitNotes: withHitNote(prev.hitNotes, userId, prev.hitNotes[userId] ?? note) }));
      }
      return filed;
    });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const setOpenToHit = useCallback((on: boolean) => {
    const me = requireUser();
    const until = on ? endOfToday() : undefined;
    const was = stateRef.current.users.find((u) => u.id === me)?.openToHitUntil;
    // The switch that sets it gives the tap (Toggle's `haptic`), the moment it flips.
    patchCurrentUser((u) => ({ ...u, openToHitUntil: until }));
    if (!on && !liveCheckIn(stateRef.current.lastSeen, me)) endHitNote(me);
    if (!live(me)) return;
    saveSwitch(`up:${me}`, me, was, until, () => remote.updateProfile(me, { openToHitUntil: until ?? null }), (has) => {
      // Not saved: nobody else sees it, so the switch goes back to what they do see, and says so.
      patchCurrentUser((u) => ({ ...u, openToHitUntil: has }));
      haptics.untap();
      showToast({ title: on ? 'Couldn’t turn on Up to hit today' : 'Couldn’t turn off Up to hit today', body: 'Check your connection and try again.', icon: 'cloud-offline-outline' });
    });
  }, [requireUser, patchCurrentUser]); // eslint-disable-line react-hooks/exhaustive-deps

  const editOpenToHit = useCallback((until: string, miles: number | null) => {
    const me = requireUser();
    const before = stateRef.current.users.find((u) => u.id === me);
    const wasUntil = before?.openToHitUntil;
    const wasMiles = before?.openToHitMiles;
    const nextMiles = asHitMiles(miles);
    haptics.commit();
    patchCurrentUser((u) => ({ ...u, openToHitUntil: until, openToHitMiles: nextMiles }));
    if (!live(me)) return;
    const untilSaved = remote.updateProfile(me, { openToHitUntil: until }).catch(() => false);
    // The distance only when it changed. Before migration 120 ('missing') it stays on this phone, and others read any distance.
    const milesSaved: Promise<boolean | 'missing'> = nextMiles === wasMiles ? Promise.resolve(true) : remote.setOpenToHitMiles(nextMiles ?? null).catch(() => false);
    void untilSaved.then((ok) => { if (ok && stateRef.current.currentUserId === me) keepHitNote(me); });
    void Promise.all([untilSaved, milesSaved]).then(([okUntil, okMiles]) => {
      if ((okUntil && okMiles !== false) || stateRef.current.currentUserId !== me) return;
      // Not saved: put back what the server still has (unless a later change has replaced it since), and say so.
      const now = stateRef.current.users.find((u) => u.id === me);
      patchCurrentUser((u) => ({
        ...u,
        ...(!okUntil && now?.openToHitUntil === until ? { openToHitUntil: wasUntil } : {}),
        ...(okMiles === false && now?.openToHitMiles === nextMiles ? { openToHitMiles: wasMiles } : {}),
      }));
      haptics.untap();
      showToast({ title: 'Couldn’t save Up to hit', body: 'Check your connection and try again.', icon: 'cloud-offline-outline' });
    });
  }, [requireUser, patchCurrentUser]);

  const toggleMute = useCallback((userId: ID, quiet?: boolean, was?: ID[]) => {
    const before = stateRef.current.mutedIds;
    const muting = !before.includes(userId);
    // You can't mute yourself (unmuting stays open, so a self-mute saved before this can be undone).
    if (muting && userId === stateRef.current.currentUserId) return;
    setState((prev) => {
      prev.mutedIds.includes(userId) ? haptics.untap() : haptics.tap();
      return { ...prev, mutedIds: toggleIn(prev.mutedIds, userId, was) };
    });
    if (quiet) return;
    offerUndo(
      `${muting ? 'Muted' : 'Unmuted'}${theirName(userId)}`,
      () => stateRef.current.mutedIds.includes(userId) === muting,
      () => toggleMute(userId, true, before),
      { body: muting ? 'Their posts won’t show up for you' : undefined, icon: muting ? 'volume-mute-outline' : 'volume-high-outline' },
    );
  }, []);

  /**
   * Blocking also unfollows, both ways, and drops your one-to-one chat. A
   * group you are both in stays (Instagram's way): both can still write
   * there, and their messages fold away on your side.
   */
  const toggleBlock = useCallback((userId: ID, quiet?: boolean, was?: ID[]) => {
    // Who may be seen on the map changes: kept pictures of the map card with people on them go (cardShot).
    dropPeopleShots();
    // Blocking has already been asked about, so only unblocking offers Undo,
    // which blocks again (unblocking put nothing back that blocking took).
    const me = stateRef.current.currentUserId;
    const before = stateRef.current.blockedIds;
    if (!quiet && me && userId !== me && before.includes(userId)) {
      offerUndo(`Unblocked${theirName(userId)}`, () => !stateRef.current.blockedIds.includes(userId), () => toggleBlock(userId, true, before), { icon: 'checkmark-circle-outline' });
    }
    // Blocking: your one-to-one chat with them leaves the inbox, so its pin
    // comes off on the server too (it held one of your three pin places, out of sight).
    if (me && userId !== me && !stateRef.current.blockedIds.includes(userId)) {
      const pinnedWith = findDirectChat(stateRef.current.conversations, me, userId);
      if (pinnedWith?.pinnedAt && live(me, pinnedWith.id)) void remote.setChatPin(pinnedWith.id, false).catch(() => undefined);
    }
    setState((prev) => {
      const me = prev.currentUserId;
      if (!me || userId === me) return prev;
      const blocking = !prev.blockedIds.includes(userId);
      blocking ? haptics.commit() : haptics.untap();
      const wasFollowing = prev.followingIds.includes(userId);
      const followedMe = prev.followEdges.some((e) => e.followerId === userId && e.followingId === me);
      return {
        ...prev,
        blockedIds: toggleIn(prev.blockedIds, userId, was),
        followingIds: blocking ? prev.followingIds.filter((id) => id !== userId) : prev.followingIds,
        followEdges: blocking
          ? prev.followEdges.filter((e) => !((e.followerId === me && e.followingId === userId) || (e.followerId === userId && e.followingId === me)))
          : prev.followEdges,
        // An ask to follow that was waiting between you goes too, either way round.
        followRequests: blocking
          ? prev.followRequests.filter((r) => !((r.fromId === me && r.toId === userId) || (r.fromId === userId && r.toId === me)))
          : prev.followRequests,
        alertIds: blocking ? prev.alertIds.filter((id) => id !== userId) : prev.alertIds,
        // Both counts on both profiles, for whichever of you followed the other.
        users: blocking && (wasFollowing || followedMe)
          ? prev.users.map((u) =>
              u.id === me ? { ...u, following: Math.max(0, u.following - (wasFollowing ? 1 : 0)), followers: Math.max(0, u.followers - (followedMe ? 1 : 0)) }
              : u.id === userId ? { ...u, followers: Math.max(0, u.followers - (wasFollowing ? 1 : 0)), following: Math.max(0, u.following - (followedMe ? 1 : 0)) }
              : u,
            )
          : prev.users,
        conversations: blocking
          ? prev.conversations.filter((c) => !(isDirectChat(c) && c.participantIds.includes(userId) && c.participantIds.includes(me)))
          : prev.conversations,
        // Session tags between the two end, either way round, and their name leaves your posts (the database does the same, migration 62).
        ...(blocking ? {
          sessionTags: prev.sessionTags.filter((t) => !((t.taggerId === me && t.taggedId === userId) || (t.taggerId === userId && t.taggedId === me))),
          posts: prev.sessionTags
            .filter((t) => t.taggerId === me && t.taggedId === userId && t.status === 'accepted')
            .reduce((list, t) => patchWith(list, me, t.sessionId, userId, null), prev.posts),
        } : {}),
      };
    });
  }, []);

  const isBlocked = useCallback((userId: ID) => stateRef.current.blockedIds.includes(userId), []);

  const toggleAlerts = useCallback((userId: ID, quiet?: boolean) => {
    const turningOn = !stateRef.current.alertIds.includes(userId);
    setState((prev) => {
      prev.alertIds.includes(userId) ? haptics.untap() : haptics.tap();
      return { ...prev, alertIds: toggleIn(prev.alertIds, userId) };
    });
    if (quiet) return;
    const who = theirName(userId);
    offerUndo(
      turningOn ? 'Notifications on' : 'Notifications off',
      () => stateRef.current.alertIds.includes(userId) === turningOn,
      () => toggleAlerts(userId, true),
      { body: who ? `For new posts from${who}` : undefined, icon: turningOn ? 'notifications-outline' : 'notifications-off-outline' },
    );
  }, []);

  /**
   * A tip on the board at once. Refused for its words (migration 117), or not
   * saved at all, it comes off again and this throws with why, so the box
   * keeps what was written and says so under it.
   */
  const submitTip = useCallback(async (body: string) => {
    const me = requireUser();
    const send = sendAs('tip', body);
    const tip: Tip = { id: send.id, authorId: me, body, createdAt: new Date().toISOString(), votes: 0, votedBy: {} };
    setState((prev) => ({ ...prev, tips: [tip, ...prev.tips.filter((t) => t.id !== tip.id)] }));
    const result = live(me, tip.id) ? await remote.insertTip(tip).catch(() => 'failed' as const) : undefined;
    if (!result) { haptics.commit(); return; }
    if (result === 'failed') send.unsure();
    setState((prev) => ({ ...prev, tips: prev.tips.filter((t) => t.id !== tip.id) }));
    haptics.reject();
    throw new Error(result === 'blocked' ? 'It has words that break CourtSide’s rules. Change them and send it again.' : 'That didn’t send. Check your connection and try again.');
  }, [requireUser]);
  const voteTip = useCallback((tipId: ID, direction: 1 | -1) => castVote('tips', tipId, stateRef.current.tips.find((t) => t.id === tipId), direction, (dir) => remote.voteTip(tipId, dir),
    (me, vote) => setState((prev) => ({ ...prev, tips: prev.tips.map((t) => (t.id === tipId ? withVote(t, me, vote) : t)) }))), [requireUser]); // eslint-disable-line react-hooks/exhaustive-deps
  const deleteTip = useCallback((tipId: ID) => {
    const me = requireUser();
    const tip = stateRef.current.tips.find((t) => t.id === tipId);
    if (!tip || tip.authorId !== me) return;
    haptics.commit();
    setState((prev) => ({ ...prev, tips: prev.tips.filter((t) => t.id !== tipId) }));
    if (!live(me, tipId)) return;
    doing.current.follow(`gone:${tipId}`, remote.deleteTip(tipId)).catch((err: unknown) => {
      void reportError(err, { where: 'tip delete' });
      setState((prev) => (prev.tips.some((t) => t.id === tipId) ? prev : { ...prev, tips: [tip, ...prev.tips] }));
      showToast({ title: 'Couldn’t delete your tip. Try again.', icon: 'alert-circle-outline' });
    });
  }, [requireUser]);

  const reportUser = useCallback((userId: ID | null | undefined, target: string, note = ''): Promise<boolean> => {
    const me = stateRef.current.currentUserId;
    // Nobody reports themselves (toggleBlock has the same check).
    if (userId && userId === me) return Promise.resolve(false);
    haptics.commit();
    // What was reported leaves your screens at once: a post, hit, thread, reply, comment, coach question or reply, tip, review, court note or group.
    const hide = REPORTED_TARGET.exec(target)?.[1];
    const fresh = !!hide && !stateRef.current.reportedIds.includes(hide);
    if (fresh) setState((prev) => (prev.reportedIds.includes(hide!) ? prev : { ...prev, reportedIds: [...prev.reportedIds, hide!] }));
    // The demo has nobody to send it to: it simply says thanks (as reportChat does).
    if (!me || !live(me)) return Promise.resolve(true);
    const about = userId && UUID.test(userId) ? userId : null;
    return remote.fileReport(me, about, target, note).catch(() => false).then((filed) => {
      // Not sent: it comes back, so it can be reported again (the caller says it didn't send).
      if (!filed && fresh) setState((prev) => ({ ...prev, reportedIds: prev.reportedIds.filter((x) => x !== hide) }));
      return filed;
    });
  }, []);
  const resolveCoachQuestion = useCallback((questionId: ID) => {
    const me = requireUser();
    const question = stateRef.current.coachQuestions.find((q) => q.id === questionId);
    if (!question || question.authorId !== me) return;
    haptics.commit();
    const resolved = !question.resolved;
    setState((prev) => ({ ...prev, coachQuestions: prev.coachQuestions.map((q) => (q.id === questionId ? { ...q, resolved } : q)) }));
    if (!live(me, questionId)) return;
    void doing.current.follow(`resolve:${questionId}`, remote.setCoachQuestionResolved({ ...question, resolved }).catch(() => false)).then((saved) => {
      if (saved) return;
      // Not saved: back as it was (unless tapped again since), and said, as a delete that didn't go through is.
      setState((prev) => ({ ...prev, coachQuestions: prev.coachQuestions.map((q) => (q.id === questionId && q.resolved === resolved ? { ...q, resolved: !resolved } : q)) }));
      showToast({ title: 'That didn’t save. Try again.', icon: 'alert-circle-outline' });
    });
  }, [requireUser]);
  /**
   * Your own public coach question, gone for everyone along with the coaches'
   * answers to it. Only the asker can. It leaves the screen at once; if the
   * database says no (or the connection drops) it all comes back exactly as
   * it was and a toast says so, rather than vanishing here while it stays up
   * for everyone else.
   */
  // Your own thread reply. Replies under it stay and move up a level; it comes back if the server says no.
  const deleteAnswer = useCallback((answerId: ID) => {
    const me = requireUser();
    const answer = stateRef.current.answers.find((a) => a.id === answerId);
    if (!answer || answer.authorId !== me) return;
    const takeOff = (prev: AppState): AppState => ({
      ...prev,
      answers: prev.answers.filter((a) => a.id !== answerId),
      questions: prev.questions.map((q) => q.id === answer.questionId
        ? { ...q, answerIds: q.answerIds.filter((id) => id !== answerId), acceptedAnswerId: q.acceptedAnswerId === answerId ? undefined : q.acceptedAnswerId }
        : q),
    });
    haptics.commit();
    setState(takeOff);
    if (!live(me, answer.questionId)) return;
    // Still being saved (its picture or clip going up): the save stops, or,
    // if it gets there first, the delete follows it. Never saved: nothing to delete.
    const saving = answerSaves.current.get(answerId);
    if (saving) answersDeleted.current.add(answerId);
    void (saving ?? Promise.resolve(true)).then((saved) => {
      if (!saved) return;
      doing.current.follow(`gone:${answerId}`, remote.deleteAnswer(answerId)).then(
        // A thread refresh that went out before the delete may have brought it back meanwhile.
        () => setState((prev) => (prev.answers.some((a) => a.id === answerId) ? takeOff(prev) : prev)),
        (err: unknown) => {
          void reportError(err, { where: 'answer delete' });
          setState((prev) => prev.answers.some((a) => a.id === answerId) ? prev : {
            ...prev,
            answers: [...prev.answers, answer],
            questions: prev.questions.map((q) => q.id === answer.questionId && !q.answerIds.includes(answerId) ? { ...q, answerIds: [...q.answerIds, answerId] } : q),
          });
          showToast({ title: 'Couldn’t delete your reply. Try again.', icon: 'alert-circle-outline' });
        },
      );
    });
  }, [requireUser]);
  const deleteCoachQuestion = useCallback((questionId: ID) => {
    const me = requireUser();
    const s = stateRef.current;
    const question = s.coachQuestions.find((q) => q.id === questionId);
    if (!question || question.authorId !== me) return;
    const at = s.coachQuestions.indexOf(question);
    const replies = s.coachReplies.filter((r) => r.questionId === questionId);
    const takeOff = (prev: AppState): AppState => ({
      ...prev,
      coachQuestions: prev.coachQuestions.filter((q) => q.id !== questionId),
      coachReplies: prev.coachReplies.filter((r) => r.questionId !== questionId),
    });
    haptics.commit();
    setState(takeOff);
    // The demo, or a question whose clip is still uploading: not on the server
    // yet, so there is nothing more to do. The upload sees this and never
    // saves it, and its strip leaves now rather than ending on "Posted".
    if (!live(me, questionId) || coachClipsUploading.current.has(questionId)) {
      coachQuestionsDeleted.current.add(questionId);
      if (coachClipsUploading.current.has(questionId)) { cancelUpload(questionId); releaseCoachQuestion(questionId); }
      return;
    }
    // Just asked and still being saved: the delete follows the save; one that never saved has nothing to delete (as a thread's).
    const up = coachQuestionSaves.current.get(questionId);
    if (up) coachQuestionsDeleted.current.add(questionId);
    doing.current.follow(`gone:${questionId}`, up ? up.then((saved) => (saved ? remote.deleteCoachQuestion(questionId) : undefined)) : remote.deleteCoachQuestion(questionId)).then(
      // A refresh that started before the delete may have brought it back meanwhile.
      () => setState((prev) => (prev.coachQuestions.some((q) => q.id === questionId) ? takeOff(prev) : prev)),
      (err: unknown) => {
        void reportError(err, { where: 'coach question delete' });
        coachQuestionsDeleted.current.delete(questionId);
        setState((prev) => (prev.coachQuestions.some((q) => q.id === questionId) ? prev : {
          ...prev,
          // Back in its old place in the list, with every answer it had.
          coachQuestions: [...prev.coachQuestions.slice(0, at), question, ...prev.coachQuestions.slice(at)],
          coachReplies: [...prev.coachReplies, ...replies.filter((r) => !prev.coachReplies.some((x) => x.id === r.id))],
        }));
        showToast({ title: 'Couldn’t delete your question. Try again.', icon: 'alert-circle-outline' });
      },
    );
  }, [requireUser]);
  /**
   * Your own reply to a coach question, gone for everyone (migration 247; the owner, Dec 18: "Coach should be able to
   * take down their tips etc"). Only the coach who wrote it can. It leaves the screen at once; if the server says no
   * (or the connection drops) it comes back where it was and a toast says so, rather than vanishing here while it
   * stays up for everyone else. One still going up is deleted once it is saved; one that never saved has nothing more
   * to do.
   */
  const deleteCoachReply = useCallback((replyId: ID) => {
    const me = requireUser();
    const reply = stateRef.current.coachReplies.find((r) => r.id === replyId);
    if (!reply || reply.coachUserId !== me) return;
    const takeOff = (prev: AppState): AppState => ({
      ...prev,
      coachReplies: prev.coachReplies.filter((r) => r.id !== replyId),
      coachQuestions: prev.coachQuestions.map((q) => (q.id === reply.questionId ? { ...q, replyIds: q.replyIds.filter((id) => id !== replyId) } : q)),
    });
    haptics.commit();
    setState(takeOff);
    if (!live(me, replyId, reply.questionId)) return;
    void (coachReplySaves.current.get(replyId) ?? Promise.resolve(undefined)).then((refused) => {
      if (refused) return;
      doing.current.follow(`gone:${replyId}`, remote.deleteCoachReply(replyId)).then(
        // A question refresh that went out before the delete may have brought it back meanwhile.
        () => setState((prev) => (prev.coachReplies.some((r) => r.id === replyId) ? takeOff(prev) : prev)),
        (err: unknown) => {
          void reportError(err, { where: 'coach reply delete' });
          setState((prev) => (prev.coachReplies.some((r) => r.id === replyId) ? prev : {
            ...prev,
            coachReplies: [...prev.coachReplies, reply],
            coachQuestions: prev.coachQuestions.map((q) => (q.id === reply.questionId && !q.replyIds.includes(replyId) ? { ...q, replyIds: [...q.replyIds, replyId] } : q)),
          }));
          showToast({ title: 'Couldn’t delete your reply. Try again.', icon: 'alert-circle-outline' });
        },
      );
    });
  }, [requireUser]);
  /**
   * Your own thread, gone for everyone with its replies (Dec 15, fix 8). Only its author can (migration 8, "delete your
   * own thread"); its replies, poll and Question of the week pin go with it on the server (on delete cascade). It
   * leaves the screen at once; if the server says no (or the connection drops) it all comes back as it was, and a
   * toast says so, rather than vanishing here while it stays up for everyone else.
   */
  const deleteQuestion = useCallback((questionId: ID) => {
    const me = requireUser();
    const s = stateRef.current;
    const question = s.questions.find((q) => q.id === questionId);
    if (!question || question.authorId !== me) return;
    const at = s.questions.indexOf(question);
    const replies = s.answers.filter((a) => a.questionId === questionId);
    const pinned = s.pinnedQuestion?.id === questionId ? s.pinnedQuestion : null;
    // Off your Saved too, as a deleted post comes off it (deletePost): its count never counts a thread that is gone.
    const wasSaved = s.saved.questionIds.includes(questionId);
    const takeOff = (prev: AppState): AppState => ({
      ...prev,
      questions: prev.questions.filter((q) => q.id !== questionId),
      answers: prev.answers.filter((a) => a.questionId !== questionId),
      pinnedQuestion: prev.pinnedQuestion?.id === questionId ? null : prev.pinnedQuestion,
      saved: prev.saved.questionIds.includes(questionId) ? { ...prev.saved, questionIds: prev.saved.questionIds.filter((id) => id !== questionId) } : prev.saved,
    });
    haptics.commit();
    setState(takeOff);
    // The demo: nothing on a server to delete.
    if (!live(me, questionId)) return;
    questionsDeleted.current.add(questionId);
    // Its photo or video still going up: off the strip, which never ends on "Posted" for a thread that is gone.
    if (questionSaves.current.has(questionId)) cancelUpload(questionId);
    // Just posted and still being saved: the delete follows the save; one that never saved has nothing to delete.
    void (questionSaves.current.get(questionId) ?? Promise.resolve(true)).then((saved) => {
      if (!saved) return;
      doing.current.follow(`gone:${questionId}`, remote.deleteQuestion(questionId)).then(
        // A refresh that went out before the delete may have brought it back meanwhile.
        () => setState((prev) => (prev.questions.some((q) => q.id === questionId) ? takeOff(prev) : prev)),
        (err: unknown) => {
          void reportError(err, { where: 'thread delete' });
          questionsDeleted.current.delete(questionId);
          setState((prev) => {
            if (prev.currentUserId !== me || prev.questions.some((q) => q.id === questionId)) return prev;
            // Back in its old place in the list, with every reply it had (and its pin, and in your Saved if it was).
            const questions = [...prev.questions];
            questions.splice(Math.min(at, questions.length), 0, question);
            const have = new Set(prev.answers.map((a) => a.id));
            return {
              ...prev,
              questions,
              answers: [...prev.answers, ...replies.filter((a) => !have.has(a.id))],
              pinnedQuestion: pinned && !prev.pinnedQuestion ? pinned : prev.pinnedQuestion,
              saved: wasSaved && !prev.saved.questionIds.includes(questionId) ? { ...prev.saved, questionIds: [questionId, ...prev.saved.questionIds] } : prev.saved,
            };
          });
          showToast({ title: 'Couldn’t delete your thread. Try again.', icon: 'alert-circle-outline' });
        },
      );
    });
  }, [requireUser]);
  const setPref = useCallback((key: PrefKey, value: boolean) => {
    haptics.tap();
    setState((prev) => ({ ...prev, prefs: { ...prev.prefs, [key]: value } }));
  }, []);

  /* -------------------------------------------------------- hidden words */
  // Settings → Hidden words (migration 117). The server keeps them and does
  // all the hiding; the demo keeps them on this phone and hides nothing.
  // What the server last said they are, and how many saves have set off and are out: a save that does not take goes
  // back to that, and a load that a save has overtaken does not lay its older answer over it.
  const wordsKept = useRef<{ me: ID; words: HiddenWords } | null>(null);
  const wordSaves = useRef({ made: 0, out: 0 });
  const loadHiddenWords = useCallback(async (): Promise<'ok' | 'not_ready' | 'failed'> => {
    const me = stateRef.current.currentUserId;
    if (!me) return 'failed';
    if (!live(me)) {
      const self = stateRef.current.users.find((u) => u.id === me);
      setState((prev) => (prev.hiddenWords ? prev : { ...prev, hiddenWords: defaultHiddenWords(!self || notKnownAdult(self)) }));
      return 'ok';
    }
    const asked = wordSaves.current.made;
    const saving = wordSaves.current.out > 0;
    const got = await remote.fetchHiddenWords().catch(() => null);
    if (got === 'not_ready') return 'not_ready';
    if (!got) return 'failed';
    if (stateRef.current.currentUserId !== me || ((saving || wordSaves.current.made !== asked) && stateRef.current.hiddenWords)) return 'ok';
    wordsKept.current = { me, words: got };
    setState((prev) => ({ ...prev, hiddenWords: got }));
    return 'ok';
  }, []);

  const saveHiddenWords = useCallback(async (next: Omit<HiddenWords, 'locked'>): Promise<string | null> => {
    const me = stateRef.current.currentUserId;
    const before = stateRef.current.hiddenWords;
    if (!me || !before) return 'That didn’t save. Try again.';
    const customWords = cleanWords(next.customWords);
    if (customWords.length > HIDDEN_WORDS_MAX) return `You can hide up to ${HIDDEN_WORDS_MAX} words and phrases.`;
    if (customWords.some((w) => w.length > HIDDEN_WORD_LENGTH)) return `Each one can be up to ${HIDDEN_WORD_LENGTH} characters.`;
    // Under 18: both offensive filters stay on, whatever was tapped (the server holds to it too).
    const shown: HiddenWords = {
      ...next, customWords, locked: before.locked,
      hideOffensiveComments: before.locked || next.hideOffensiveComments,
      hideOffensiveRequests: before.locked || next.hideOffensiveRequests,
    };
    setState((prev) => ({ ...prev, hiddenWords: shown }));
    if (!live(me)) return null;
    wordSaves.current.made += 1;
    wordSaves.current.out += 1;
    // One after another (editInTurn): a slow one that landed last put the older words back on the server (sweep Dec 30).
    // (Its turn come, the account it was chosen in may not be the one here any more: then it is not sent.)
    const send = async () => (stateRef.current.currentUserId === me ? remote.saveHiddenWords(shown).catch(() => 'failed' as const) : 'failed' as const);
    const saved = await new Promise<Awaited<ReturnType<typeof remote.saveHiddenWords>>>((done) => {
      editInTurn(`hidden-words:${me}`, send, (r) => typeof r === 'object', done);
    });
    wordSaves.current.out -= 1;
    if (stateRef.current.currentUserId !== me) return null;
    if (typeof saved === 'object') {
      wordsKept.current = { me, words: saved };
      setState((prev) => (prev.hiddenWords === shown ? { ...prev, hiddenWords: saved } : prev));
      return null;
    }
    // Not saved: back to what the server has, unless it has been changed again since.
    const kept = wordsKept.current?.me === me ? wordsKept.current.words : before;
    setState((prev) => (prev.hiddenWords === shown ? { ...prev, hiddenWords: kept } : prev));
    return saved === 'too_many_words' ? `You can hide up to ${HIDDEN_WORDS_MAX} words and phrases.`
      : saved === 'word_too_long' ? `Each one can be up to ${HIDDEN_WORD_LENGTH} characters.`
      : saved === 'not_ready' ? 'Hidden words aren’t switched on yet.'
      : 'That didn’t save. Check your connection and try again.';
  }, []);

  // Undo goes by the words there are when it is tapped, and only for the account it was offered to (offerUndo). It was the
  // page's own, and the page may have closed by then: its copy was old (sweep Dec 30).
  const removeHiddenWord = useCallback((word: string): Promise<string | null> => {
    const words = stateRef.current.hiddenWords?.customWords ?? [];
    const at = words.indexOf(word);
    const put = (change: (now: string[]) => string[]) => {
      const now = stateRef.current.hiddenWords;
      if (!now) return Promise.resolve(null);
      const { locked: _locked, ...rest } = now;
      return saveHiddenWords({ ...rest, customWords: change(now.customWords) });
    };
    const removed = put((now) => now.filter((w) => w !== word));
    offerUndo(
      `Removed “${word}”`,
      () => !!stateRef.current.hiddenWords && !stateRef.current.hiddenWords.customWords.some((w) => w.toLowerCase() === word.toLowerCase()),
      () => {
        void put((now) => { const back = [...now]; back.splice(Math.min(Math.max(at, 0), back.length), 0, word); return back; }).then((problem) => {
          if (problem) showToast({ title: problem, icon: 'alert-circle-outline', long: true });
        });
      },
      { icon: 'eye-outline' },
    );
    return removed;
  }, [saveHiddenWords]);

  const unhideByWords = useCallback((kind: HiddenWordsKind, id: ID) => {
    const me = requireUser();
    haptics.tap();
    // Shown (or, if the server says no, hidden again): the flag, and a post's or Instant's count.
    // With it go the replies under it (they were not shown or counted while it was hidden).
    const put = (hidden: boolean) => setState((prev) => {
      const recount = (ids: ID[], those: ID[]) => (hidden ? ids.filter((x) => !those.includes(x)) : [...ids, ...those.filter((x) => !ids.includes(x))]);
      if (kind === 'answer') {
        const answer = prev.answers.find((a) => a.id === id);
        if (!answer) return prev;
        const those = prev.answers.filter((a) => a.id === id || (a.parentAnswerId === id && !a.hiddenByWords)).map((a) => a.id);
        return {
          ...prev,
          answers: prev.answers.map((a) => (a.id === id ? { ...a, hiddenByWords: hidden || undefined } : a)),
          questions: prev.questions.map((q) => (q.id === answer.questionId ? { ...q, answerIds: recount(q.answerIds, those) } : q)),
        };
      }
      if (kind === 'coach-reply') {
        const reply = prev.coachReplies.find((r) => r.id === id);
        if (!reply) return prev;
        return {
          ...prev,
          coachReplies: prev.coachReplies.map((r) => (r.id === id ? { ...r, hiddenByWords: hidden || undefined } : r)),
          coachQuestions: prev.coachQuestions.map((q) => (q.id === reply.questionId ? { ...q, replyIds: recount(q.replyIds, [id]) } : q)),
        };
      }
      const comment = prev.comments.find((c) => c.id === id);
      if (!comment) return prev;
      const those = prev.comments.filter((c) => c.id === id || (c.parentId === id && !c.hiddenByWords)).map((c) => c.id);
      const count = <T extends { id: ID; commentIds: ID[] }>(x: T): T => (x.id !== comment.postId ? x : { ...x, commentIds: recount(x.commentIds, those) });
      return {
        ...prev,
        comments: prev.comments.map((c) => (c.id === id ? { ...c, hiddenByWords: hidden || undefined } : c)),
        posts: kind === 'comment' ? prev.posts.map(count) : prev.posts,
        stories: kind === 'hit-comment' ? prev.stories.map(count) : prev.stories,
      };
    });
    put(false);
    if (!live(me, id)) return;
    void remote.unhideWords(kind, id).catch(() => false).then((ok) => {
      if (ok) return;
      put(true);
      showToast({ title: 'That didn’t unhide. Try again in a moment.', icon: 'alert-circle-outline' });
    });
  }, [requireUser]);

  const wordsRefused = useCallback(async (texts: string[]): Promise<boolean> => {
    const me = stateRef.current.currentUserId;
    if (!me || !live(me)) return false;
    // Never holds a post up for long: no answer in 4 seconds counts as no (the server still checks it on saving).
    return Promise.race([remote.wordsRefused(texts).catch(() => false), new Promise<boolean>((done) => setTimeout(() => done(false), 4000))]);
  }, []);

  // Words refused anywhere they were written (migration 117): said once, in plain words.
  // Outcome first, then why and what to do; the same words for a comment, a reply or an edit.
  useEffect(() => onWordsRefused(() => showToast({ title: 'That didn’t go through', body: 'It has words that break CourtSide’s rules. Change them and try again.', icon: 'alert-circle-outline', long: true })), []);
  // Turned down because this account was suspended with the app open: said as that, never "Check your connection and try again".
  useEffect(() => onSuspended(saySuspended), [saySuspended]);

  /* ------------------------------------------------------------- health */
  // The three real sources: Apple Health (read on the phone), WHOOP (through
  // the server, which holds the keys), Cronometer (an export file). Without
  // Supabase the demo simply flips the flag.
  const applyHealth = useCallback((got: { days: DailyHealth[]; connections: { provider: IntegrationProvider; lastSyncedAt?: string; connectedAt?: string; readsWorkouts?: boolean; readsAllWorkouts?: boolean }[] }) => {
    setState((prev) => ({
      ...prev,
      healthHistory: got.days,
      healthIsReal: true,
      integrations: withCatalog(prev.integrations).map((i) => { const c = got.connections.find((x) => x.provider === i.provider); return { ...i, connected: !!c, lastSyncedAt: c?.lastSyncedAt, connectedAt: c?.connectedAt, readsWorkouts: c?.readsWorkouts, readsAllWorkouts: c?.readsAllWorkouts }; }),
    }));
  }, []);
  /** Fetches your sources again; resolves with what came back (null when nothing did) for a step that cannot wait for the screen to redraw. */
  const reloadHealth = useCallback(async () => {
    const me = stateRef.current.currentUserId;
    if (!live(me)) return null;
    const got = await remote.fetchHealth(me!).catch(() => null);
    if (got) applyHealth(got);
    return got;
  }, [applyHealth]);
  useEffect(() => { if (live(state.currentUserId)) void reloadHealth(); }, [state.currentUserId, reloadHealth]);

  // The claim in flight, so "who invited me" waits for a link's claim to land.
  const referralClaim = useRef<Promise<void> | null>(null);
  const claimPendingReferral = useCallback(async () => {
    const me = stateRef.current.currentUserId;
    if (!live(me)) return;
    const run = (async () => {
      // A friend's name this account typed in setup, with no answer yet: its own words, so before any link's.
      const typed = await peekTyped(me!);
      if (typed) {
        const { error } = await claimInviteCode(typed, false, me!);
        if (error === 'offline') return;
        sayNobodyInvited(error, typed);
      }
      const handle = await peekReferrer();
      if (!handle) return;
      // A friend's waitlist code (r=<code>, carried by the website's web-app
      // link): the friend it belongs to, the way "Invited by?" reads it. Kept
      // only while the answer is still out; a code with no account behind it
      // is let go, and setup's "Invited by?" still asks.
      if (isWaitlistCode(handle)) {
        const r = await remote.claimInviteCode(handle).catch((): InviteCodeResult => ({ error: 'offline' }));
        if (r.error === 'offline') return;
        await forgetReferrer(me!);
        if (r.ok && r.followed) showInviterFollow(r.id, r.handle);
        return;
      }
      const answer = await remote.claimReferral(handle).catch(() => ({ ok: false as const }));
      // Not answered (offline, a server hiccup): the handle is kept, tried
      // again the next time the app opens signed in, and offered in setup's
      // "Invited by?" meanwhile.
      if (!answer.ok) return;
      await forgetReferrer(me!);
      // Null when no follow was made: a teen, or someone whose age is not on
      // file yet, is never made to follow the sharer (followInviter makes it
      // once the birthday says adult).
      if (answer.followed) { showInviterFollow(answer.followed, handle); return; }
      // Already credited as the account was made (the link rode along with
      // the sign-up): the follow the claim would have made, by the same rules.
      void followInviter();
    })();
    referralClaim.current = run;
    try { await run; } finally { if (referralClaim.current === run) referralClaim.current = null; }
  }, []);
  const myInviter = useCallback(async (): Promise<MyInviter | null> => {
    if (!live(stateRef.current.currentUserId)) return demoApi.demoMyInviter();
    await referralClaim.current?.catch(() => undefined);
    return remote.myInviter().catch(() => null);
  }, []);
  // `quiet`: the page says who you now follow itself, so no toast lands over it.
  const claimInviteCode = useCallback(async (code: string, quiet?: boolean, as?: ID): Promise<InviteCodeResult> => {
    const me = stateRef.current.currentUserId;
    if (as && as !== me) return { error: 'offline' };
    if (!live(me)) {
      if (!demoApi.demoInviteOpen()) return { error: 'offline' };
      const said = await demoApi.demoClaimInvite(code);
      // The demo's group code (migration 311) brings its player into Mira's group, as the server does.
      if ('ok' in said && handleFromText(code) === DEMO_GROUP_CODE) demoCodeJoinRef.current?.();
      return said;
    }
    const r = await remote.claimInviteCode(code).catch((): InviteCodeResult => ({ error: 'offline' }));
    // Answered, whatever it was: a name of theirs still kept for this (referral.ts) is done with.
    if (r.error !== 'offline') void forgetTyped(me!);
    // And a link's name, when it is the very one given here: it was for whoever joined next, and they have.
    if (r.error !== 'offline') void peekReferrer().then((kept) => (kept && handleFromText(kept) === handleFromText(code) ? forgetReferrer(me!) : undefined)).catch(() => undefined);
    // Somebody else is in by now: neither the follow nor the words are for them.
    if (stateRef.current.currentUserId !== me) return { error: 'offline' };
    // A code counted on its own (referral.ts), typed rather than tapped: its sign-up counted too, once per account.
    const typed = handleFromText(code);
    // A group's code can have put them in it already (migration 311): their groups are read again.
    if (r.ok && groupCodeIn(typed)) void loadGroupsRef.current?.().catch(() => undefined);
    if (r.ok && isTrackedCode(typed)) void remote.noteSignupSource(typed);
    if (r.ok && r.followed) return { ...r, asked: showInviterFollow(r.id, r.handle, quiet) };
    return r;
  }, []);
  const previewInviteCode = useCallback(async (code: string): Promise<InvitePreview | null> => {
    if (!live(stateRef.current.currentUserId)) return demoApi.demoInviteOpen() ? demoApi.demoPreviewInvite(code) : null;
    return remote.previewInviteCode(code).catch((): InvitePreview => ({ error: 'offline' }));
  }, []);
  // Referral claims (migration 263): an affiliate says who they brought, that person says yes or no.
  const fetchReferralCandidates = useCallback(async (): Promise<ReferralCandidate[] | null> => {
    const me = stateRef.current.currentUserId;
    if (live(me)) return remote.fetchReferralCandidates();
    return !isSupabaseConfigured && me ? demoApi.demoReferralCandidates() : null;
  }, []);
  const claimReferralOf = useCallback(async (id: ID): Promise<ReferralClaimResult> => {
    const me = stateRef.current.currentUserId;
    if (live(me)) return remote.claimReferralOf(id).catch((): ReferralClaimResult => 'offline');
    return !isSupabaseConfigured && me ? demoApi.demoClaimReferral(id) : 'offline';
  }, []);
  const answerReferralClaim = useCallback(async (claimId: string, yes: boolean): Promise<ReferralAnswerResult> => {
    const me = stateRef.current.currentUserId;
    if (live(me)) return remote.answerReferralClaim(claimId, yes).catch((): ReferralAnswerResult => 'offline');
    return !isSupabaseConfigured && me ? demoApi.demoAnswerReferralClaim(claimId, yes) : 'offline';
  }, []);
  const fetchReferralClaimsForMe = useCallback(async (): Promise<{ id: string; status: string }[]> => {
    const me = stateRef.current.currentUserId;
    if (live(me)) return remote.fetchReferralClaimsForMe().catch(() => []);
    return !isSupabaseConfigured && me ? demoApi.demoReferralClaimsForMe() : [];
  }, []);
  const fetchAdminReferralClaims = useCallback(async (): Promise<AdminReferralRow[]> => {
    const me = stateRef.current.currentUserId;
    if (live(me)) return remote.fetchAdminReferralClaims();
    if (!isSupabaseConfigured && me) return demoApi.demoAdminReferralClaims();
    throw new Error('Sign in first.');
  }, []);
  const fetchAffiliatePoints = useCallback(async (month: string): Promise<AffiliatePointsMonth> => {
    const me = stateRef.current.currentUserId;
    if (live(me)) return remote.fetchAffiliatePoints(month);
    if (!isSupabaseConfigured && me) return demoApi.demoAffiliatePoints(month);
    throw new Error('Sign in first.');
  }, []);
  const fetchTrackerProof = useCallback(async (): Promise<boolean | null> => {
    const me = stateRef.current.currentUserId;
    if (live(me)) return remote.fetchTrackerProof().catch(() => null);
    return !isSupabaseConfigured && me ? demoApi.demoFetchTrackerProof() : null;
  }, []);
  const setTrackerProof = useCallback(async (on: boolean): Promise<boolean> => {
    const me = stateRef.current.currentUserId;
    if (live(me)) return remote.setTrackerProof(on);
    if (!isSupabaseConfigured && me) return demoApi.demoSetTrackerProof(on);
    throw new Error('Sign in first.');
  }, []);
  const searchInviteCodes = useCallback(async (q: string): Promise<InviteMatch[] | null> => {
    if (!live(stateRef.current.currentUserId)) return demoApi.demoInviteOpen() ? demoApi.demoSearchInvites(q) : null;
    return remote.searchInviteCodes(q).catch(() => []);
  }, []);
  // "How did you find CourtSide?" (Oct 18, owner: "Add the question, as long as it's for the
  // benefit of the app and does not take away"): the server keeps it privately (migration 166);
  // the demo keeps it in memory. Nothing on screen depends on it, so nothing waits for it.
  const setFoundVia = useCallback((choice: FoundVia | null) => {
    const me = stateRef.current.currentUserId;
    if (!me) return;
    if (live(me)) void remote.setFoundVia(choice);
    else void demoApi.setFoundVia(choice);
  }, []);
  // You follow whoever invited you (or, if their account is private, ask
  // to: true, or undefined when this phone can't tell); they are never made to follow you back without saying so.
  const showInviterFollow = (who: ID, handle?: string, quiet?: boolean): boolean | undefined => {
    const me = stateRef.current.currentUserId;
    const them = stateRef.current.users.find((u) => u.id === who);
    if (them?.isPrivate) {
      setState((prev) => ({ ...prev, followRequests: prev.followRequests.some((r) => r.fromId === me && r.toId === who) ? prev.followRequests : [...prev.followRequests, { fromId: me!, toId: who, createdAt: new Date().toISOString() }] }));
      // By their real name, as everywhere (Dec 15); their @handle when that is all this phone knows.
      if (!quiet) showToast({ title: `Asked to follow ${shownName(them)}`, body: 'They invited you. Once they say yes, you will see their posts.', icon: 'people-outline', href: popUp.person(who) });
    } else {
      setState((prev) => ({ ...prev, followingIds: prev.followingIds.includes(who) ? prev.followingIds : [...prev.followingIds, who] }));
      if (!quiet) showToast({ title: them ? `You’re following ${shownName(them)}` : handle ? `You’re following @${handle}` : "You’re following who invited you", body: 'They invited you to CourtSide.', icon: 'people-outline', href: popUp.person(who) });
    }
    // (Not known yet whether they are private: neither is said.)
    return them && !!them.isPrivate;
  };
  const followInviter = async () => {
    const me = stateRef.current.currentUserId;
    if (!live(me)) return;
    const who = await remote.followMyInviter().catch(() => null);
    if (!who) return;
    // Their @handle for the toast, when they are not loaded here yet (someone
    // credited as their account was made has never claimed a link on this phone).
    const known = stateRef.current.users.some((u) => u.id === who);
    const mine = known ? null : await remote.myInviter().catch(() => null);
    showInviterFollow(who, mine?.id === who ? mine.handle : undefined);
  };
  useEffect(() => { if (live(state.currentUserId)) void claimPendingReferral(); }, [state.currentUserId, claimPendingReferral]);
  // Signed in on the website after coming through a link (courtsidebase.com/?ref=fb, Oct 18): one
  // sign-up for that link, if this account is brand new (the server decides: migration 165).
  useEffect(() => { if (live(state.currentUserId)) void noteCampaignSignup(); }, [state.currentUserId]);
  // The demo player is an affiliate with people of their own (src/data/mock/invites.ts); anyone else in the demo has none.
  // Only a build with no database plays the demo's part: a real build never shows made-up money.
  const countReferrals = useCallback(async () => { const me = stateRef.current.currentUserId; return live(me) ? remote.countReferrals(me!) : !isSupabaseConfigured && me ? demoApi.countReferrals(me) : 0; }, []);
  const matchContacts = useCallback(async (phones: string[], emails: string[]) => { const me = stateRef.current.currentUserId; return live(me) ? remote.matchContacts(phones, emails) : isSupabaseConfigured ? [] : demoMatches(phones); }, []);
  const myPhone = useCallback(async () => { const me = stateRef.current.currentUserId; return live(me) ? remote.myPhone() : null; }, []);
  const startPhoneLink = useCallback(async (phone: string) => { await remote.startPhoneLink(phone); }, []);
  const confirmPhoneLink = useCallback(async (phone: string, code: string) => { await remote.confirmPhoneLink(phone, code); }, []);
  const unlinkPhone = useCallback(async () => { await remote.unlinkPhone(); }, []);
  const fetchMyInvitees = useCallback(async () => { const me = stateRef.current.currentUserId; return live(me) ? remote.fetchMyInvitees() : !isSupabaseConfigured && me ? demoApi.fetchMyInvitees(me) : []; }, []);
  const fetchMyAffiliate = useCallback(async () => { const me = stateRef.current.currentUserId; return live(me) ? remote.fetchMyAffiliate() : !isSupabaseConfigured && me ? demoApi.fetchMyAffiliate(me) : null; }, []);
  const fetchMyRewardPicks = useCallback(async () => { const me = stateRef.current.currentUserId; return live(me) ? remote.fetchMyRewardPicks(me!) : !isSupabaseConfigured && me ? demoApi.fetchMyRewardPicks(me) : []; }, []);
  const saveRewardPick = useCallback(async (pick: RewardPickInput, existing: boolean) => {
    const me = stateRef.current.currentUserId;
    if (live(me)) return remote.saveRewardPick(me!, pick, existing);
    if (!isSupabaseConfigured && me) return demoApi.saveRewardPick(me, pick);
    throw new Error('Sign in first.');
  }, []);

  const pullFrom = useCallback(async (me: ID, provider: Integration['provider']): Promise<boolean> => {
    if (provider === 'apple-health') {
      const days = await readAppleHealth(7);
      await remote.upsertHealthDays(me, days, 'apple-health');
      await remote.setHealthConnection(me, provider, true);
      return true;
    }
    if (provider === 'cronometer' || provider === 'myfitnesspal') {
      const app = provider === 'cronometer' ? 'Cronometer' : 'MyFitnessPal';
      // Through Health when this phone has it — the app writes its meals there — otherwise its export file.
      const days = appleHealthAvailable() ? await readAppleNutrition(14) : await pickNutritionExport(app);
      if (!days) return false;
      if (!days.length) throw new Error(`Nothing from ${app} in Health yet. In ${app}, turn on sharing with Apple Health, log a meal, then sync here.`);
      await remote.upsertHealthDays(me, days, provider);
      await remote.setHealthConnection(me, provider, true);
      return true;
    }
    if (provider === 'whoop') { await remote.whoop('sync'); return true; }
    // Fitbit, Oura, Polar: "Sync now" looks back 30 days for tennis (a server from before Oct 24 looks back a week).
    if (isTracker(provider)) { await remote.trackers('sync', { provider, days: 30 }); return true; }
    return false;
  }, []);

  /**
   * Fitbit's, Oura's or Polar's sign-in, through the server's trackers
   * function (migration 69), the same way as WHOOP's tennis sign-in: the
   * server sends the browser to the tracker, the tracker sends it back, and
   * the sign-in waits until this phone, signed in as you, collects it. So a
   * sign-in link sent to someone else can never put their tracker on the
   * sender's account. Connecting one turns its tennis sessions on.
   */
  const connectTracker = useCallback(async (provider: TrackerId) => {
    const label = stateRef.current.integrations.find((i) => i.provider === provider)?.label ?? 'That tracker';
    const back = Linking.createURL('health');
    const start = await remote.trackers<{ on?: boolean; url?: string }>('start', { provider, back });
    if (!start.on || !start.url) throw new Error(`${label} is coming soon.`);
    const result = await WebBrowser.openAuthSessionAsync(start.url, back);
    if (result.type !== 'success') throw new Error(`${label} was not connected.`);
    const n = /[?&]n=([0-9a-f-]{36})/i.exec(result.url)?.[1];
    // Fitbit signs in with Google since Oct 10: a Google account with no Google Health profile yet is told what to do (Google's own advice).
    if (!n) throw new Error(/tracker=expired/.test(result.url) ? 'That login took too long. Try again.'
      : /tracker=notlinked/.test(result.url) ? 'That Google account isn’t linked to Google Health yet. Open the Google Health app, sign in with Google (or move your Fitbit account to Google there), then connect again.'
      // Google has not let CourtSide's project in yet (its private preview).
      : /tracker=unavailable/.test(result.url) ? `${label} isn’t available in CourtSide yet. Try again later.`
      : `${label} was not connected.`);
    await remote.trackers('finish', { n });
    // The sign-in itself looks back three days; this goes back a week (as Sync now does), so tennis from before connecting is there to log.
    // Waited for, so the check that follows connecting already finds those sessions.
    await remote.trackers('sync', { provider, days: 7 }).catch(() => undefined);
  }, []);

  /**
   * WHOOP's sign-in. The server sends the browser to WHOOP; WHOOP sends it
   * back to the server, which sends it back here. `tennis` also asks WHOOP
   * for workouts, and turns tennis sessions on once WHOOP says yes;
   * `workouts`, every other workout as well (migration 135). Resolves with
   * the past week's sessions the server just filed into Notifications.
   */
  const connectWhoop = useCallback(async (tennis: boolean, workouts = false): Promise<ID[]> => {
    const back = Linking.createURL('health');
    const { url } = await remote.whoop<{ url: string }>('start', tennis ? { back, tennis: true, ...(workouts ? { workouts: true } : {}) } : { back });
    const result = await WebBrowser.openAuthSessionAsync(url, back);
    if (result.type !== 'success') throw new Error('WHOOP was not connected.');
    // A sign-in waits on the server until this phone, signed in as you,
    // collects it, so a WHOOP link sent to someone else can never put their
    // WHOOP on the sender's account. Every sign-in since the security review
    // (Oct 5); before that, only a tennis one (a plain one came back done).
    const n = /[?&]n=([0-9a-f-]{36})/i.exec(result.url)?.[1];
    if (!n) {
      if (!tennis) return [];
      throw new Error('WHOOP was not connected.');
    }
    const done = await remote.whoop<{ fresh?: ID[] }>('finish', { n });
    return done?.fresh ?? [];
  }, []);

  /** The maximum heart rate your Apple Health zones are shares of: from your age, else an adult's (or a teen's) estimate (appleZones.ts). */
  const zoneMaxHr = useCallback((me: ID | null | undefined) => {
    const known = me && zoneAge.current?.who === me ? zoneAge.current.years : undefined;
    return estimatedMaxHr(known, stateRef.current.users.find((u) => u.id === me)?.ageGroup === 'teen');
  }, []);

  /**
   * Your posts of the Apple Health sessions just given zones (fillAppleZones,
   * Oct 15). Each was made when its session had none, so its list could not
   * name zones and its Share → "Heart rate" had no bars. Zones go on the ones
   * that share heart rate, unless your "Share health data" choice keeps zones
   * off (shareWithZones), as a new post would; the server then writes them
   * from the session (migration 72's posts trigger). Never marked "Edited".
   * Quiet: one that does not save stays as it was.
   */
  const addZonesToPosts = useCallback(async (me: ID, ids: ID[]) => {
    if (!ids.length || !live(me)) return;
    const [choice, got] = await Promise.all([loadHealthChoice(me).catch(() => null), remote.fetchMySessionPosts(me).catch(() => null)]);
    if (stateRef.current.currentUserId !== me) return;
    // The server's copy of each (it may hold posts this phone does not), else the one held here.
    const fetched = got?.posts ?? [];
    const candidates = [...fetched, ...stateRef.current.posts.filter((p) => !fetched.some((f) => f.id === p.id))];
    for (const post of candidates) {
      const was = post.session;
      if (post.authorId !== me || !was?.activityId || !ids.includes(was.activityId) || !live(me, post.id)) continue;
      const share = shareWithZones(was, choice);
      if (!share) continue;
      const tracker = stateRef.current.detectedActivities.find((a) => a.id === was.activityId && a.userId === me);
      const saved = await remote.setPostHealthShare(post.id, reshare(was, share, tracker)).catch(() => null);
      if (!saved || stateRef.current.currentUserId !== me) continue;
      // Not over a list changed here meanwhile (Edit post): that one counts.
      setState((prev) => ({ ...prev, posts: prev.posts.map((p) => (p.id === post.id && sameShare(postShare(p.session), postShare(was)) ? { ...p, session: saved } : p)) }));
    }
  }, []);

  /**
   * Looks for new tennis sessions and (Oct 5) other workouts, and says so
   * when one turns up. `rows` are the sources as just fetched, for a step
   * (turning sessions on) that cannot wait for the screen to catch up;
   * otherwise the ones on screen. `tick` (the look every couple of minutes
   * while the app stays open): your sessions and Notifications are read
   * again only when something new reached the server. `already`: sessions
   * filed just before (WHOOP's past week, as it was connected), said along
   * with whatever this look finds.
   */
  const checkWith = useCallback(async (force: boolean, rows: Pick<Integration, 'provider' | 'connected' | 'readsWorkouts' | 'readsAllWorkouts'>[], tick = false, already: ID[] = []) => {
    const me = stateRef.current.currentUserId;
    if (!live(me) || !stateRef.current.remoteLoaded) return;
    const on = (p: Integration['provider']) => rows.some((i) => i.provider === p && i.connected && i.readsWorkouts);
    // Nothing has tennis sessions on (always so on a database without
    // migration 58): no need to ask the server anything.
    if (!on('apple-health') && !on('whoop') && !TRACKERS.some(on)) return;
    const flags = await tennisFlags(me);
    // Every workout only on the person's own yes to it (readsAllWorkouts), never on the tennis one alone.
    const all = (p: Integration['provider']) => rows.some((i) => i.provider === p && i.connected && i.readsWorkouts && i.readsAllWorkouts);
    const whoopAll = flags.workoutsWhoop && all('whoop');
    const src = { apple: flags.apple && on('apple-health'), appleWorkouts: flags.workoutsApple && all('apple-health'),
      // WHOOP: tennis by its switch, every workout by its own (migration 135); the server keeps only what is on.
      whoop: flags.whoop && on('whoop'), whoopWorkouts: whoopAll,
      // None of WHOOP's sessions here at all: its look goes back a week (see check.ts).
      whoopEmpty: !stateRef.current.detectedActivities.some((a) => a.userId === me && a.source === 'whoop'),
      trackers: TRACKERS.filter((p) => flags[p] && on(p)),
      // The one-time look back over the past week (tennis too) only once 'flag:workouts-apple' is on for this
      // person: that switch exists only once migration 107 keeps a week-old session as news, and it is tried
      // on the owner's iPhone before everyone has it.
      weekBack: flags.workoutsApple,
      zoneMaxHr: zoneMaxHr(me),
      // Health's ids of the workouts here already, so opening the app does not read and send two days of them again; and
      // your log, so a hit that reached Health late and was logged by hand since is not logged twice (check.ts). Not a log
      // that did not load: what is in it is not known.
      appleHeld: new Set(stateRef.current.detectedActivities.flatMap((a) => (a.userId === me && a.source === 'apple-health' && a.externalId ? [a.externalId] : []))),
      log: partsAgain.current.me === me && partsAgain.current.parts.includes('sessions') ? undefined : stateRef.current.sessions };
    if (!src.apple && !src.appleWorkouts && !src.whoop && !src.whoopWorkouts && !src.trackers.length) return;
    const looked = await checkForTennis(me!, src, force);
    // Once: zones for the Apple Health workouts handed over before the server kept any (fillAppleZones),
    // after this look and without holding it up. Your sessions are read again only when any were filled in,
    // and then your posts of those sessions that share heart rate get the zones too (addZonesToPosts).
    if (src.apple || src.appleWorkouts) {
      void fillAppleZones(me!, () => remote.fetchActivitiesSince(me!, 31).catch(() => null), src.zoneMaxHr)
        .then(async (filled) => {
          if (!filled.length || stateRef.current.currentUserId !== me) return;
          await refreshActivities();
          await addZonesToPosts(me!, filled);
        })
        .catch(() => undefined);
    }
    const filed = [...new Set([...already, ...looked.filed])];
    const { news } = looked;
    if (stateRef.current.currentUserId !== me) return;
    // A look while the app stays open that found nothing new: nothing to read again (the bell has its own small ask).
    if (tick && !force && !news && !filed.length) return;
    const list = await remote.fetchActivities(me!);
    if (stateRef.current.currentUserId !== me) return;
    if (list) setState((prev) => (sameRows(prev.detectedActivities, list) ? prev : { ...prev, detectedActivities: list }));
    // The "Tennis detected" and "Workout detected" rows the server filed, into
    // Notifications: after every check, as some are filed quietly (WHOOP's own
    // alert, or while WHOOP was being connected) and never come back from the check itself.
    const notes = await remote.fetchActivityNotes(me!);
    if (stateRef.current.currentUserId !== me) return;
    if (notes.length) setState((prev) => {
      const fresh = notes.filter((n) => !prev.notifications.some((x) => x.id === n.id));
      // All held already: nothing to redraw (see sameRows).
      return fresh.length ? { ...prev, notifications: [...fresh, ...prev.notifications] } : prev;
    });
    if (!filed.length) return;
    activityToast(new Set(filed).size, (list ?? stateRef.current.detectedActivities).filter((x) => filed.includes(x.id)).sort((x, y) => (x.startedAt < y.startedAt ? 1 : -1)), undefined, seenNow);
  }, []);
  const checkForActivities = useCallback((force = false, tick = false) => checkWith(force, stateRef.current.integrations, tick), [checkWith]);
  // The demo's own "Tennis detected" or "Workout detected" (see demoActivityToast), once the app is up.
  const demoToastShown = useRef(false);
  useEffect(() => {
    if (!demoActivityToast || demoToastShown.current || !state.ready || !state.currentUserId) return undefined;
    const a = state.detectedActivities.find((x) => x.userId === state.currentUserId && x.status === 'new' && (demoActivityToast === 'tennis') === isTennisActivity(x));
    if (!a) return undefined;
    const t = setTimeout(() => {
      demoToastShown.current = true;
      activityToast(1, [a], 12000, seenNow);
    }, 2500);
    return () => clearTimeout(t);
  }, [state.ready, state.currentUserId, state.detectedActivities]);

  const refreshActivities = useCallback(async () => {
    const me = stateRef.current.currentUserId;
    if (!live(me)) return;
    const list = await remote.fetchActivities(me!);
    if (list && stateRef.current.currentUserId === me) setState((prev) => (sameRows(prev.detectedActivities, list) ? prev : { ...prev, detectedActivities: list }));
    // A session the server logged for you that could not be read last time: asked again now.
    if (logsFailed.current) { logsFailed.current = false; setLogsRetry((n) => n + 1); }
  }, []);

  // Read on its own and handed back, never added to your sessions list: an
  // older one there would show up again as waiting to be logged (Oct 4).
  const fetchActivity = useCallback(async (id: ID): Promise<DetectedActivity | null> => {
    const me = stateRef.current.currentUserId;
    const held = stateRef.current.detectedActivities.find((a) => a.id === id && a.userId === me);
    if (held || !live(me, id)) return held ?? null;
    return remote.fetchActivity(me!, id).catch(() => null);
  }, []);

  const sessionPostStats = useCallback(async (sessionId: ID): Promise<SessionDetail | null> => {
    const me = stateRef.current.currentUserId;
    const held = stateRef.current.posts.find((p) => p.authorId === me && p.session?.sessionId === sessionId)?.session;
    if (held || !live(me, sessionId)) return held ?? null;
    return remote.fetchSessionPostStats(me!, sessionId).catch(() => null);
  }, []);

  const dismissActivity = useCallback((id: ID) => {
    const before = stateRef.current;
    const me = before.currentUserId;
    haptics.tap();
    // Only one still waiting can be hidden; its "Tennis detected" row goes with it.
    setState((prev) => ({
      ...prev,
      detectedActivities: prev.detectedActivities.map((a) => (a.id === id && (a.status === 'new' || a.status === 'duplicate') ? { ...a, status: 'dismissed' } : a)),
      notifications: prev.notifications.filter((n) => !(n.kind === 'activity' && n.targetId === id)),
    }));
    if (!live(me)) return;
    void remote.dismissActivity(id).catch(() => false).then((ok) => {
      const had = before.detectedActivities.find((a) => a.id === id);
      if (ok || stateRef.current.currentUserId !== me || !had || (had.status !== 'new' && had.status !== 'duplicate')) return;
      // Still waiting on the server: back here, with its "Tennis detected" row.
      setState((prev) => ({
        ...prev,
        detectedActivities: prev.detectedActivities.map((a) => (a.id === id && a.status === 'dismissed' ? { ...a, status: had.status } : a)),
        notifications: putBackPosts(prev.notifications, before.notifications, before.notifications.filter((n) => n.kind === 'activity' && n.targetId === id)),
      }));
      showToast({ ...NOT_REMOVED, title: 'That didn’t hide' });
    });
  }, []);

  const pastWorkouts = useCallback(async (): Promise<PastWorkout[] | null> => {
    const me = stateRef.current.currentUserId;
    if (!me) return [];
    const switches = await tennisFlags(me);
    const apple = stateRef.current.integrations.find((i) => i.provider === 'apple-health');
    // Health's other workouts only on the person's own yes to every workout (migration 107).
    const whoop = stateRef.current.integrations.find((i) => i.provider === 'whoop' && i.connected && i.readsWorkouts);
    // WHOOP's the same way (migration 135).
    const flags = { ...switches, workoutsApple: switches.workoutsApple && !!apple?.readsAllWorkouts, workoutsWhoop: switches.workoutsWhoop && !!whoop?.readsAllWorkouts };
    // The demo: the sessions it holds, nothing from Health.
    if (!live(me)) return mergePast(stateRef.current.detectedActivities, [], flags, me);
    const whoopTennis = flags.whoop && !!whoop;
    const appleOn = !!apple?.connected && !!apple.readsWorkouts;
    const [rows, health] = await Promise.all([
      remote.fetchActivitiesSince(me, 31).catch(() => null),
      appleOn && appleHealthAvailable() ? readPastHealth(flags, whoopTennis, flags.workoutsWhoop).catch(() => []) : Promise.resolve([]),
    ]);
    if (!rows || stateRef.current.currentUserId !== me) return null;
    return mergePast(rows, health, flags, me);
  }, []);

  const logPastWorkout = useCallback(async (w: PastWorkout): Promise<ID> => {
    const me = stateRef.current.currentUserId;
    if (w.row) return w.row.id;
    if (!live(me) || !w.health) throw new Error('That workout can’t be logged from here.');
    // Handed to the server as the check would have, its heart rate read now.
    const full = (await readOneWithHeartRate(w.health, zoneMaxHr(me)).catch(() => null)) ?? w.health;
    // Its heart-rate zones too (reportOf), worked out from the same readings.
    const r = await remote.reportActivity(full.id, reportOf(full));
    if (r === 'error') throw new Error('That didn’t go through. Try again.');
    if (!r) throw new Error('That workout can’t be logged. It may be too old, or too short.');
    void refreshActivities();
    return r.id;
  }, [refreshActivities]);

  const reportWorkoutFromAlert = useCallback(async (w: { id: string; startedAt: string; endedAt: string }): Promise<ID | null> => {
    const me = stateRef.current.currentUserId;
    if (!live(me) || !appleHealthAvailable()) return null;
    const r = await reportFromAlert(me!, w, zoneMaxHr(me));
    if (r === 'error' || stateRef.current.currentUserId !== me) return null;
    // The workout among your sessions, and its "Workout detected" row in Notifications, as after a check.
    const [list, notes] = await Promise.all([remote.fetchActivities(me!).catch(() => null), remote.fetchActivityNotes(me!).catch(() => [])]);
    if (stateRef.current.currentUserId !== me) return null;
    if (list) setState((prev) => (sameRows(prev.detectedActivities, list) ? prev : { ...prev, detectedActivities: list }));
    if (notes.length) setState((prev) => {
      const fresh = notes.filter((n) => !prev.notifications.some((x) => x.id === n.id));
      // All held already: nothing to redraw (see sameRows).
      return fresh.length ? { ...prev, notifications: [...fresh, ...prev.notifications] } : prev;
    });
    return r;
  }, []);

  /**
   * The demo's WHOOP handing over its past week (connected again, or every
   * workout turned on), as the server does: each session not held yet joins
   * your sessions with its own row in Notifications, and a note says so. One
   * already held (logged, hidden, or picked up before) never comes back.
   */
  const demoWhoopWeek = useCallback(async (all: boolean, source: 'whoop' | 'apple-health' = 'whoop') => {
    const me = stateRef.current.currentUserId;
    if (!me) return;
    // Apple Health connected in the demo looks back over its week the same way (check.ts on a phone).
    const week = await (source === 'apple-health' ? demoApi.fetchAppleWeek(all) : demoApi.fetchWhoopWeek(all));
    if (stateRef.current.currentUserId !== me) return;
    const held = new Set(stateRef.current.detectedActivities.map((a) => a.id));
    const fresh = week.filter((a) => !held.has(a.id)).map((a) => ({ ...a, userId: me }));
    if (!fresh.length) return;
    setState((prev) => {
      const add = fresh.filter((a) => !prev.detectedActivities.some((x) => x.id === a.id));
      const next = { ...prev, detectedActivities: [...add, ...prev.detectedActivities] };
      // Oldest first, so the newest lands on top of Notifications.
      return [...add].sort((x, y) => x.startedAt.localeCompare(y.startedAt))
        .reduce((acc, a) => withNotification(acc, { userId: me, actorId: me, kind: 'activity', targetId: a.id, targetKind: 'activity', preview: detectedNote(a) }, { toSelf: true }), next);
    });
    activityToast(fresh.length, [...fresh].sort((x, y) => (x.startedAt < y.startedAt ? 1 : -1)), undefined, seenNow);
  }, []);

  const reportWorkoutsFromAlert = useCallback(async (ws: { id: string; startedAt: string; endedAt: string }[]): Promise<ID[]> => {
    const me = stateRef.current.currentUserId;
    if (!live(me) || !appleHealthAvailable()) return [];
    // Newest first, a few at a time (a catch-up can be dozens: one after another kept the list waiting).
    const sorted = [...ws].sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt));
    const got: (ID | null)[] = sorted.map(() => null);
    let next = 0;
    await Promise.all(Array.from({ length: Math.min(4, sorted.length) }, async () => {
      while (next < sorted.length && stateRef.current.currentUserId === me) {
        const i = next;
        next += 1;
        const r = await reportFromAlert(me!, sorted[i], zoneMaxHr(me));
        if (r && r !== 'error') got[i] = r;
      }
    }));
    if (stateRef.current.currentUserId !== me) return [];
    const ids = [...new Set(got.filter((id): id is ID => !!id))];
    // Your sessions and Notifications read once for them all, as after a check.
    const [list, notes] = await Promise.all([remote.fetchActivities(me!).catch(() => null), remote.fetchActivityNotes(me!).catch(() => [])]);
    if (stateRef.current.currentUserId !== me) return [];
    if (list) setState((prev) => (sameRows(prev.detectedActivities, list) ? prev : { ...prev, detectedActivities: list }));
    if (notes.length) setState((prev) => {
      const fresh = notes.filter((n) => !prev.notifications.some((x) => x.id === n.id));
      // All held already: nothing to redraw (see sameRows).
      return fresh.length ? { ...prev, notifications: [...fresh, ...prev.notifications] } : prev;
    });
    return ids;
  }, []);

  const turnOnTennis = useCallback(async (provider: 'apple-health' | 'whoop' | TrackerId, opts: { workouts?: boolean } = {}) => {
    const me = stateRef.current.currentUserId;
    // Every workout too: Apple Health and WHOOP (migrations 107 and 135), and only on the person's own yes to it.
    const all = (provider === 'apple-health' || provider === 'whoop') && opts.workouts === true;
    if (!live(me)) {
      // The demo: switched on at once.
      setState((prev) => ({ ...prev, integrations: prev.integrations.map((i) => (i.provider === provider ? { ...i, connected: true, readsWorkouts: true, ...(all ? { readsAllWorkouts: true } : {}), lastSyncedAt: i.lastSyncedAt ?? new Date().toISOString() } : i)) }));
      haptics.commit();
      // WHOOP's past week, as the server picks it up; Apple Health's, as the phone's first look reads it.
      if (provider === 'whoop') void demoWhoopWeek(all);
      else if (provider === 'apple-health') void demoWhoopWeek(all, 'apple-health');
      return;
    }
    // The past week the server filed while WHOOP was being connected.
    let filed: ID[] = [];
    if (provider === 'apple-health') {
      // The phone's own Health sheet, now asking for workouts and heart rate too.
      await connectAppleHealth({ workouts: true });
      if (!stateRef.current.integrations.find((i) => i.provider === 'apple-health')?.connected) await pullFrom(me!, 'apple-health');
      await remote.setHealthConnection(me!, 'apple-health', true, { readsWorkouts: true, ...(all ? { readsAllWorkouts: true } : {}) });
    } else if (provider === 'whoop') {
      const whoop = stateRef.current.integrations.find((i) => i.provider === 'whoop');
      // WHOOP already reads workouts for tennis (the same WHOOP permission): every workout is only the yes, saved;
      // the check below then looks back over the past week for them (check.ts).
      if (all && whoop?.connected && whoop.readsWorkouts) await remote.setHealthConnection(me!, 'whoop', true, { readsAllWorkouts: true });
      else filed = await connectWhoop(true, all);
    } else {
      await connectTracker(provider);
    }
    haptics.commit();
    const got = await reloadHealth();
    void checkWith(true, got ? got.connections.map((c) => ({ ...c, connected: true })) : stateRef.current.integrations, false, filed);
  }, [connectWhoop, connectTracker, pullFrom, reloadHealth, checkWith, demoWhoopWeek]);

  const turnOffTennis = useCallback(async (provider: 'apple-health' | 'whoop' | TrackerId) => {
    const me = stateRef.current.currentUserId;
    if (!live(me)) {
      setState((prev) => ({ ...prev, integrations: prev.integrations.map((i) => (i.provider === provider ? { ...i, readsWorkouts: false, readsAllWorkouts: false } : i)) }));
      haptics.untap();
      return;
    }
    // Off is off for both: tennis, and every other workout when that was on too.
    const all = !!stateRef.current.integrations.find((i) => i.provider === provider)?.readsAllWorkouts;
    await remote.setHealthConnection(me!, provider, true, { readsWorkouts: false, ...(all ? { readsAllWorkouts: false } : {}) });
    haptics.untap();
    await reloadHealth();
  }, [reloadHealth]);

  const toggleIntegration = useCallback(async (provider: Integration['provider'], opts: { tennis?: boolean; workouts?: boolean } = {}) => {
    const me = stateRef.current.currentUserId;
    const current = withCatalog(stateRef.current.integrations).find((i) => i.provider === provider);
    if (!current) return;
    if (!live(me)) {
      const updated = current.connected ? await disconnectProvider(current) : await connectProvider(current);
      // WHOOP connected with tennis sessions (and every workout, when the screen said so) brings in its past week, as on the server.
      const whoopOn = provider === 'whoop' && updated.connected && opts.tennis === true;
      // A tracker connects for its tennis sessions, so in the demo they are on at once.
      const shown = isTracker(provider) ? { ...updated, readsWorkouts: updated.connected }
        : whoopOn ? { ...updated, readsWorkouts: true, readsAllWorkouts: opts.workouts === true } : updated;
      setState((prev) => ({ ...prev, integrations: prev.integrations.map((i) => (i.provider === provider ? shown : i)) }));
      if (whoopOn) void demoWhoopWeek(opts.workouts === true);
      return;
    }
    if (current.connected) {
      if (provider === 'whoop') await remote.whoop('disconnect');
      else if (isTracker(provider)) await remote.trackers('disconnect', { provider });
      else await remote.setHealthConnection(me!, provider, false);
      haptics.untap();
      // On the server the posts CourtSide made of its sessions went with it, as the question said, and its numbers came off
      // your own posts: here too, at once (sweep Dec 29: they stayed in the feed and on your profile until the next load).
      if (provider === 'whoop' || isTracker(provider)) {
        const from = (p: Post) => p.authorId === me && p.session?.source === provider;
        // (A refresh that read the server before this does not bring them back: store/sinceLoad.)
        for (const p of stateRef.current.posts) if (from(p) && p.autoLogged) doing.current.start(`gone:${p.id}`)(true);
        setState((prev) => {
          if (!prev.posts.some(from)) return prev;
          const gone = new Set(prev.posts.filter((p) => from(p) && p.autoLogged).map((p) => p.id));
          return {
            ...prev,
            posts: prev.posts.filter((p) => !gone.has(p.id)).map((p) => (from(p) ? { ...p, session: undefined } : p)),
            comments: gone.size ? prev.comments.filter((c) => !gone.has(c.postId)) : prev.comments,
            saved: prev.saved.postIds.some((id) => gone.has(id)) ? { ...prev.saved, postIds: prev.saved.postIds.filter((id) => !gone.has(id)) } : prev.saved,
          };
        });
      }
      await reloadHealth();
      return;
    }
    // With its switch on, connecting Apple Health or WHOOP turns tennis sessions on too, but only when
    // the screen said so first (it may not have, if it had not heard about the switch yet).
    let tennis = false;
    // The past week WHOOP's sign-in just filed into Notifications.
    let filed: ID[] = [];
    if (provider === 'apple-health') {
      const f = await tennisFlags(me);
      // Tennis, or (migration 107) every workout: the same Workout permission either way.
      tennis = opts.tennis === true && (f.apple || f.workoutsApple);
      // Every workout only when that is what the screen explained ("Workouts from Apple Health").
      const all = tennis && opts.workouts === true && f.workoutsApple;
      await connectAppleHealth(tennis ? { workouts: true } : {});
      await pullFrom(me!, provider);
      if (tennis) await remote.setHealthConnection(me!, provider, true, { readsWorkouts: true, ...(all ? { readsAllWorkouts: true } : {}) });
    } else if (provider === 'whoop') {
      const f = await tennisFlags(me);
      // Tennis, or (migration 135) every workout: the same WHOOP permission either way, and every
      // workout only when the screen said "workouts" (WHOOP's own sign-in then lists what it shares).
      tennis = opts.tennis === true && (f.whoop || f.workoutsWhoop);
      filed = await connectWhoop(tennis, tennis && opts.workouts === true && f.workoutsWhoop);
    } else if (isTracker(provider)) {
      // Fitbit, Oura and Polar connect only for tennis sessions.
      await connectTracker(provider);
      tennis = true;
    } else if (provider === 'cronometer' || provider === 'myfitnesspal') {
      if (appleHealthAvailable()) await connectAppleHealth();
      if (!(await pullFrom(me!, provider))) return;
    }
    haptics.commit();
    const got = await reloadHealth();
    if (tennis) void checkWith(true, got ? got.connections.map((c) => ({ ...c, connected: true })) : stateRef.current.integrations, false, filed);
  }, [pullFrom, reloadHealth, connectWhoop, connectTracker, checkWith, demoWhoopWeek]);

  const syncHealth = useCallback(async (provider: Integration['provider']) => {
    const me = stateRef.current.currentUserId;
    if (!live(me)) return;
    if (await pullFrom(me!, provider)) { haptics.tap(); await reloadHealth(); }
  }, [pullFrom, reloadHealth]);

  // The courts' own state (migration 60): its actions are written in store/courtLife.
  const courtLife = useCourtLife(stateRef, setState, live, saveSwitch);
  // What a page shows is asked for as the tap that opens it sets off, not once it has been built (navigation/askAhead).
  const { loadCourtInfo } = courtLife;
  useEffect(() => keepAsks({
    player: (id) => { void loadPostsOf(id); },
    follows: (id) => { void loadFollowsOf(id); },
    thread: (id) => {
      if (!live(stateRef.current.currentUserId, id)) return;
      const ask = askThread(id);
      void ask.answers.catch(() => undefined);
      threadAsks.current.set(id, ask);
    },
    court: (id) => { void loadCourtInfo([id]).catch(() => undefined); },
  }), [loadPostsOf, loadFollowsOf, loadCourtInfo]); // eslint-disable-line react-hooks/exhaustive-deps
  // Groups with a feed of their own (migration 67): its actions are written in store/feedGroups.
  const feedGroups = useFeedGroups(stateRef, setState, live, { doing, readAt: postReadAt, meet });
  // Private lessons (migration 290): their actions are written in store/lessons.
  const lessons = useLessons(stateRef, setState, live);
  loadInvitesRef.current = feedGroups.loadFeedGroupInvites;
  // (Asked for on the server's word that they changed, or a chat of theirs went: one already on its way may be from before.)
  loadGroupsRef.current = () => feedGroups.loadFeedGroups({ fresh: true });
  demoCodeJoinRef.current = () => { void feedGroups.loadFeedGroups().then(() => setTimeout(() => { void feedGroups.joinFeedGroup('g-silverlake').catch(() => undefined); }, 60)); };
  // Your practice group's week and hours, counted by the server: read again once it has a session (or no longer has it).
  groupWeekRef.current = () => {
    const { practiceGroup } = stateRef.current;
    if (practiceGroup && practiceGroup !== 'off') { void feedGroups.loadPracticeGroup(); void feedGroups.loadGroupHours(); }
  };
  // A session played live, Start to Finish (Oct 6): its actions are written in store/liveSession.
  const liveSessionActions = useLiveSession(stateRef, setState, live, courtLife, state.currentUserId, state.liveSession);
  // Hits that log themselves (migration 309): written in store/hitPlays.
  const hitPlaysActions = useHitPlays(stateRef, setState, live, liveSessionActions, () => groupWeekRef.current());

  const actions = useMemo<AppActions>(
    () => ({
      ...courtLife,
      ...feedGroups,
      ...lessons,
      ...liveSessionActions,
      ...hitPlaysActions,
      // A hit's clock thrown away: for everyone, by whoever started it.
      discardLiveSession: () => { hitPlaysActions.dropHitClock(); liveSessionActions.discardLiveSession(); },
      addCoachResult,
      deleteCoachResult,
      addCoachReview,
      bookCoach,
      refreshCoaching,
      confirmBooking,
      answerBooking,
      startBooking,
      refundBooking,
      saveCoachListing,
      saveCoachService,
      removeCoachService,
      setupPayouts,
      checkPayouts,
      openPayoutDashboard,
      loadAllApplications,
      approveCoachApplication,
      rejectCoachApplication,
      sendRatingLink,
      loadRatingChecks,
      approveRating,
      declineRating,
      setLocationEnabled,
      setMapVisibility,
      setAutoLogSharing,
      confirmUnsureTennis,
      checkInOnMap,
      checkOutOfMap,
      loadNewOnCourtside,
      loadTownPlayers,
      loadTeensToSuggest,
      loadTournamentPlans,
      setDefaultPayment,
      addPaymentMethod,
      removePaymentMethod,
      toggleFollow,
      followAll,
      acceptFollowRequest,
      declineFollowRequest,
      setPrivateAccount,
      setOpenToHit,
      editOpenToHit,
      loadHitNotes,
      saveHitNote,
      loadFreeTimes,
      saveFreeTimes,
      saveFreeMiles,
      reportHitNote,
      checkHandle,
      changeHandle,
      wordsRefused,
      loadHiddenWords,
      saveHiddenWords,
      removeHiddenWord,
      unhideByWords,
      toggleMute,
      toggleBlock,
      isBlocked,
      toggleAlerts,
      reportUser,
      acceptAnswer,
      resolveCoachQuestion,
      setPref,
      submitTip,
      voteTip,
      deleteTip,
      retryLoad,
      requestPasswordReset,
      setReadReceiptsEnabled,
      signIn,
      signUp,
      confirmEmailCode,
      signInWithGoogle,
      signInWithApple,
      signOut,
      loginOff,
      accountInfo,
      changePassword,
      acceptTerms,
      changeEmail,
      signOutEverywhere,
      switchAccount,
      forgetSavedAccount,
      linkGoogle,
      deleteAccount,
      exportData,
      completeOnboarding,
      updateProfile,
      logSession,
      deleteSession,
      removeAutoLog,
      setSessionKind,
      loadLastSeen,
      postHit,
      stopRepeating,
      myRepeats,
      stopRepeat,
      inviteToHit,
      openHitNow,
      setHitCourt,
      editHit,
      joinHit,
      refreshHits,
      leaveHit,
      cancelHit,
      calledOffHit,
      recentHits,
      loadMySessionPosts,
      loadRecentSessionPosts,
      setSessionPlayers,
      respondSessionTag,
      removeSessionTag,
      refreshSessionTags,
      sessionTagRefusal,
      setSessionOpponent,
      setSessionScore,
      setSessionTime,
      headToHead,
      loadPartnerStreaks,
      seenPartnerStreak,
      courtKings,
      loadCityBoard,
      loadCityPage,
      setCityBoardsVisible,
      courtSurface,
      voteCourtSurface,
      flyby,
      friendsOnStreak,
      updateIdentity,
      toggleLike,
      addPost,
      retryPost,
      outgoingPost,
      toggleArchivePost,
      togglePinPost,
      editPost,
      setPostMedia,
      editQuestion,
      refresh,
      deletePost,
      deleteComment,
      deleteStory,
      addStory,
      toggleArchiveStory,
      markStoryViewed,
      addComment,
      toggleLikeStory,
      toggleLikeComment,
      addStoryComment,
      watchComments,
      readComments,
      addQuestion,
      voteQuestion,
      votePoll,
      addAnswer,
      voteAnswer,
      submitCoachingRequest,
      toggleIntegration,
      syncHealth,
      refreshActivities,
      fetchActivity,
      sessionPostStats,
      checkForActivities,
      dismissActivity,
      pastWorkouts,
      logPastWorkout,
      reportWorkoutFromAlert,
      reportWorkoutsFromAlert,
      turnOnTennis,
      turnOffTennis,
      claimPendingReferral,
      countReferrals,
      fetchMyInvitees,
      fetchMyAffiliate,
      fetchMyRewardPicks,
      saveRewardPick,
      matchContacts,
      myPhone,
      startPhoneLink,
      confirmPhoneLink,
      unlinkPhone,
      myInviter,
      claimInviteCode, previewInviteCode, searchInviteCodes, fetchReferralCandidates, claimReferralOf, answerReferralClaim, fetchReferralClaimsForMe, fetchAdminReferralClaims, fetchAffiliatePoints, fetchTrackerProof, setTrackerProof,
      setFoundVia,
      askCoach,
      replyToCoachQuestion,
      loadCoachQuestion,
      loadCoachQuestions,
      toggleReplyHelpful,
      deleteCoachQuestion,
      deleteCoachReply,
      deleteQuestion,
      deleteAnswer,
      submitCoachApplication,
      toggleSavePost,
      toggleSaveQuestion,
      reactToMessage,
      setDefaultReaction,
      catchUpNotifications,
      loadOlderNotifications,
      markNotificationsRead,
      markNotificationRead,
      markActivityNotesRead,
      recordView,
      noteFeedSignal,
      loadOlderMessages,
      syncConversation,
      watchTyping,
      watchInboxTyping,
      loadThread,
      loadThreads,
      loadPinnedQuestion,
      pinQuestionOfWeek,
      canPinQuestion,
      loadMorePosts,
      loadPostsOf,
      loadPeople,
      searchPosts,
      loadPost,
      loadSavedPosts,
      savedMissed,
      loadLikedPosts,
      loadUpvotedThreads,
      upvotedThreads,
      isChatBlocked,
      loadFollowsOf,
      loadReports,
      countOpenReports,
      loadWaitlist,
      loadCourtPosts,
      loadCourtPage,
      loadPostThumbs,
      betaInvites,
      loadFirstPosts,
      loadNewPlayers,
      loadFirstDayStats,
      loadPhoneAppSeen,
      noteFirstMove,
      noteDayOne,
      keepPhoto,
      loadSiteFeedback,
      removeFromWaitlistPage,
      loadReportedItem,
      suspendFromChat,
      loadReportedChat,
      loadReportEvidence,
      decideReport,
      removeReportedMessage,
      takeDown,
      restoreContent,
      loadRemoved,
      setPostDemoted,
      loadDemotedPosts,
      loadReviewRequests,
      askForReview,
      loadOpenReviews,
      keepRemoved,
      openConversationWith,
      resolveChatId,
      isDraftChat,
      sendMessage,
      sendCourt,
      sendVoice,
      sendPhotos,
      createGroup,
      addGroupMembers,
      removeGroupMember,
      renameGroup,
      setGroupPhoto,
      setGroupAdmin,
      leaveGroup,
      openGroupChat,
      removedChat,
      muteChat,
      setChatReadReceipts,
      pinChat,
      markChatUnread,
      hideChat,
      loadMessage,
      reportChat,
      confirmBirthDate,
      skipBirthday,
      declareUnder13,
      removeNewAccountOnBlockedPhone,
      canMessage,
      canAddToGroup,
      recheckFollows,
      reachNow,
      lockedNow,
      tagHint,
      messageLock,
      editMessage,
      retryMessage,
      unsendMessage,
      deleteMessageForMe,
      shareToChats,
      markConversationRead,
      demoIncoming,
    }),
    [
      courtLife,
      feedGroups,
      lessons,
      liveSessionActions,
      hitPlaysActions,
      addCoachResult,
      deleteCoachResult,
      addCoachReview,
      bookCoach,
      refreshCoaching,
      confirmBooking,
      answerBooking,
      startBooking,
      refundBooking,
      saveCoachListing,
      saveCoachService,
      removeCoachService,
      setupPayouts,
      checkPayouts,
      openPayoutDashboard,
      loadAllApplications,
      approveCoachApplication,
      rejectCoachApplication,
      sendRatingLink,
      loadRatingChecks,
      approveRating,
      declineRating,
      setLocationEnabled,
      setMapVisibility,
      setAutoLogSharing,
      confirmUnsureTennis,
      checkInOnMap,
      checkOutOfMap,
      loadNewOnCourtside,
      loadTownPlayers,
      loadTeensToSuggest,
      loadTournamentPlans,
      setDefaultPayment,
      addPaymentMethod,
      removePaymentMethod,
      toggleFollow,
      followAll,
      acceptFollowRequest,
      declineFollowRequest,
      setPrivateAccount,
      setOpenToHit,
      editOpenToHit,
      loadHitNotes,
      saveHitNote,
      loadFreeTimes,
      saveFreeTimes,
      saveFreeMiles,
      reportHitNote,
      checkHandle,
      changeHandle,
      wordsRefused,
      loadHiddenWords,
      saveHiddenWords,
      removeHiddenWord,
      unhideByWords,
      toggleMute,
      toggleBlock,
      isBlocked,
      toggleAlerts,
      reportUser,
      submitTip,
      deleteTip,
      setReadReceiptsEnabled,
      signIn,
      signUp,
      confirmEmailCode,
      signInWithGoogle,
      signInWithApple,
      signOut,
      loginOff,
      accountInfo,
      changePassword,
      acceptTerms,
      changeEmail,
      signOutEverywhere,
      switchAccount,
      forgetSavedAccount,
      linkGoogle,
      deleteAccount,
      exportData,
      completeOnboarding,
      updateProfile,
      logSession,
      deleteSession,
      removeAutoLog,
      setSessionKind,
      loadLastSeen,
      postHit,
      stopRepeating,
      myRepeats,
      stopRepeat,
      inviteToHit,
      openHitNow,
      setHitCourt,
      editHit,
      joinHit,
      refreshHits,
      leaveHit,
      cancelHit,
      calledOffHit,
      recentHits,
      loadMySessionPosts,
      loadRecentSessionPosts,
      setSessionPlayers,
      respondSessionTag,
      removeSessionTag,
      refreshSessionTags,
      sessionTagRefusal,
      setSessionOpponent,
      setSessionScore,
      setSessionTime,
      headToHead,
      loadPartnerStreaks,
      seenPartnerStreak,
      courtKings,
      loadCityBoard,
      loadCityPage,
      setCityBoardsVisible,
      courtSurface,
      voteCourtSurface,
      flyby,
      friendsOnStreak,
      updateIdentity,
      toggleLike,
      addPost,
      retryPost,
      outgoingPost,
      toggleArchivePost,
      togglePinPost,
      editPost,
      setPostMedia,
      editQuestion,
      refresh,
      deletePost,
      deleteComment,
      deleteStory,
      addStory,
      toggleArchiveStory,
      markStoryViewed,
      addComment,
      toggleLikeStory,
      toggleLikeComment,
      addStoryComment,
      watchComments,
      readComments,
      addQuestion,
      voteQuestion,
      votePoll,
      addAnswer,
      voteAnswer,
      submitCoachingRequest,
      toggleIntegration,
      syncHealth,
      refreshActivities,
      fetchActivity,
      sessionPostStats,
      checkForActivities,
      dismissActivity,
      pastWorkouts,
      logPastWorkout,
      reportWorkoutFromAlert,
      reportWorkoutsFromAlert,
      turnOnTennis,
      turnOffTennis,
      claimPendingReferral,
      countReferrals,
      fetchMyInvitees,
      fetchMyAffiliate,
      fetchMyRewardPicks,
      saveRewardPick,
      matchContacts,
      myPhone,
      startPhoneLink,
      confirmPhoneLink,
      unlinkPhone,
      myInviter,
      claimInviteCode, previewInviteCode, searchInviteCodes, fetchReferralCandidates, claimReferralOf, answerReferralClaim, fetchReferralClaimsForMe, fetchAdminReferralClaims, fetchAffiliatePoints, fetchTrackerProof, setTrackerProof,
      setFoundVia,
      askCoach,
      replyToCoachQuestion,
      loadCoachQuestion,
      loadCoachQuestions,
      toggleReplyHelpful,
      deleteCoachQuestion,
      deleteCoachReply,
      deleteQuestion,
      deleteAnswer,
      submitCoachApplication,
      toggleSavePost,
      toggleSaveQuestion,
      reactToMessage,
      setDefaultReaction,
      catchUpNotifications,
      loadOlderNotifications,
      markNotificationsRead,
      markNotificationRead,
      markActivityNotesRead,
      recordView,
      noteFeedSignal,
      loadOlderMessages,
      syncConversation,
      watchTyping,
      watchInboxTyping,
      loadThread,
      loadThreads,
      loadPinnedQuestion,
      pinQuestionOfWeek,
      canPinQuestion,
      loadMorePosts,
      loadPostsOf,
      loadPeople,
      searchPosts,
      loadPost,
      loadSavedPosts,
      savedMissed,
      loadLikedPosts,
      loadUpvotedThreads,
      upvotedThreads,
      isChatBlocked,
      loadFollowsOf,
      loadReports,
      countOpenReports,
      loadWaitlist,
      loadCourtPosts,
      loadCourtPage,
      loadPostThumbs,
      betaInvites,
      loadFirstPosts,
      loadNewPlayers,
      loadFirstDayStats,
      loadPhoneAppSeen,
      noteFirstMove,
      noteDayOne,
      keepPhoto,
      loadSiteFeedback,
      removeFromWaitlistPage,
      loadReportedItem,
      suspendFromChat,
      loadReportedChat,
      loadReportEvidence,
      decideReport,
      removeReportedMessage,
      takeDown,
      restoreContent,
      loadRemoved,
      setPostDemoted,
      loadDemotedPosts,
      loadReviewRequests,
      askForReview,
      loadOpenReviews,
      keepRemoved,
      openConversationWith,
      resolveChatId,
      isDraftChat,
      sendMessage,
      sendCourt,
      sendVoice,
      sendPhotos,
      createGroup,
      addGroupMembers,
      removeGroupMember,
      renameGroup,
      setGroupPhoto,
      setGroupAdmin,
      leaveGroup,
      openGroupChat,
      removedChat,
      muteChat,
      setChatReadReceipts,
      pinChat,
      markChatUnread,
      hideChat,
      loadMessage,
      reportChat,
      confirmBirthDate,
      skipBirthday,
      declareUnder13,
      removeNewAccountOnBlockedPhone,
      canMessage,
      canAddToGroup,
      recheckFollows,
      reachNow,
      lockedNow,
      tagHint,
      messageLock,
      editMessage,
      retryMessage,
      unsendMessage,
      deleteMessageForMe,
      shareToChats,
      markConversationRead,
      demoIncoming,
    ],
  );

  // What you reported is left out of everything the screens read: posts, hits,
  // threads, replies, comments and coach questions and replies. Ask a coach and
  // the tips board also leave out anyone you blocked, at once (Oct 5; the
  // database does the same from the next load, migration 115), the way posts,
  // threads and comments already do. So is anything taken down (migration 108)
  // that is neither yours nor seen by an admin: the database already keeps
  // those away, so this only catches a copy held from before (an account that
  // stopped being an admin, say).
  const held = useSteady(state);
  const you = byId(held.users).get(held.currentUserId) ?? null;
  const amAdminNow = !!you?.isAdmin;
  // Each list on its own (Dec 30), worked out again only for what goes into it: in one go, a like, a message or a page of
  // posts made every list here anew for anyone who has blocked or reported somebody, and every page that shows one of them
  // was drawn again. A filter only takes items away, so the same length means nothing went: the list itself is handed
  // back, and everything keyed on it (Tips, Ask a coach, the feed) is not worked out again for nothing either.
  const reported = useMemo(() => new Set(held.reportedIds), [held.reportedIds]);
  const blockedHere = useMemo(() => new Set(held.blockedIds), [held.blockedIds]);
  const shownCoachQuestions = useMemo(() => without(held.coachQuestions, (q) => reported.has(q.id) || blockedHere.has(q.authorId)), [held.coachQuestions, reported, blockedHere]);
  const shownCoachReplies = useMemo(() => without(held.coachReplies, (r) => reported.has(r.id) || blockedHere.has(r.coachUserId)), [held.coachReplies, reported, blockedHere]);
  const shownTips = useMemo(() => without(held.tips, (t) => reported.has(t.id) || blockedHere.has(t.authorId)), [held.tips, reported, blockedHere]);
  const shownHits = useMemo(() => without(held.hitRequests, (h) => reported.has(h.id)), [held.hitRequests, reported]);
  // Comments leave out anyone you blocked too, at once: theirs no longer stayed in a post's
  // comments (and its count) until the next full load. A reply under a comment left out here is
  // not shown (see threadsOf), so it is not counted either.
  const shownComments = useMemo(() => {
    const dropped = reported.size || blockedHere.size ? new Set(held.comments.filter((c) => reported.has(c.id) || blockedHere.has(c.authorId)).map((c) => c.id)) : NO_ID_SET;
    if (!dropped.size) return { list: held.comments, gone: NO_ID_SET };
    const list = without(held.comments, (c) => dropped.has(c.id) || (!!c.parentId && dropped.has(c.parentId)));
    const kept = new Set(list.map((c) => c.id));
    return { list, gone: new Set(held.comments.filter((c) => !kept.has(c.id)).map((c) => c.id)) as ReadonlySet<ID> };
  }, [held.comments, reported, blockedHere]);
  // ...and each post's (and Instant's) comment count drops them too, the replies under them with them, as a thread's
  // reply count does below: a card said 2 over a sheet that said "No comments yet" (sweep Dec 15). A like from someone
  // you blocked is not counted either: the list of who liked it leaves them out, so the number does too. The same item
  // is handed back for any post that held none of them.
  const goneComments = shownComments.gone;
  const tidied = useMemo(() => {
    const me = held.currentUserId;
    const shut = (x: { authorId: ID; removed?: Removed }) => !!x.removed && x.authorId !== me && !amAdminNow;
    const tidy = <T extends { id: ID; authorId: ID; removed?: Removed; commentIds: ID[]; likedBy: ID[] }>(list: T[]): T[] => {
      const left = without(list, (x) => reported.has(x.id) || shut(x));
      if (!goneComments.size && !blockedHere.size) return left;
      const next = left.map((x) => {
        const comments = goneComments.size && x.commentIds.some((id) => goneComments.has(id));
        const likes = blockedHere.size && x.likedBy.some((id) => blockedHere.has(id));
        return comments || likes ? { ...x, commentIds: comments ? x.commentIds.filter((id) => !goneComments.has(id)) : x.commentIds, likedBy: likes ? x.likedBy.filter((id) => !blockedHere.has(id)) : x.likedBy } : x;
      });
      return next.some((x, i) => x !== left[i]) ? next : left;
    };
    return { posts: tidy(held.posts), stories: tidy(held.stories) };
  }, [held.posts, held.stories, held.currentUserId, amAdminNow, reported, blockedHere, goneComments]);
  const shownPosts = useSteadyRows(tidied.posts), shownStories = useSteadyRows(tidied.stories);
  // Threads and replies leave out anyone you blocked as well, at once (Oct 5): their
  // replies no longer stay on a thread you had open, nor their threads in Search's
  // recents, until it was loaded again (the database already does the same, 108).
  // A thread's reply count drops the replies hidden here too, so the two agree.
  const shownAnswers = useMemo(() => without(held.answers, (a) => reported.has(a.id) || blockedHere.has(a.authorId)), [held.answers, reported, blockedHere]);
  const shownQuestions = useSteadyRows(useMemo(() => {
    if (!reported.size && !blockedHere.size) return held.questions;
    const gone = new Set(held.answers.filter((a) => reported.has(a.id) || blockedHere.has(a.authorId)).map((a) => a.id));
    const left = without(held.questions, (q) => reported.has(q.id) || blockedHere.has(q.authorId));
    if (!gone.size) return left;
    const next = left.map((q) => (q.answerIds.some((id) => gone.has(id)) ? { ...q, answerIds: q.answerIds.filter((id) => !gone.has(id)) } : q));
    return next.some((q, i) => q !== left[i]) ? next : left;
  }, [held.questions, held.answers, reported, blockedHere]));
  // Invites to groups as every screen shows them (the Groups sheet, the dots on Feed's + and the
  // Profile menu, a group's page, Notifications): never one from someone you blocked or muted, at
  // once, not only after the next read (the server leaves both out too, migration 181).
  const shownInvites = useMemo(() => {
    const hide = new Set([...held.blockedIds, ...held.blockedMeIds, ...held.mutedIds]);
    return without(held.feedGroupInvites, (i) => hide.has(i.inviterId));
  }, [held.feedGroupInvites, held.blockedIds, held.blockedMeIds, held.mutedIds]);
  // Your own alerts only. The state also files the ones your likes and comments make for other people (the demo shows them
  // when you switch to one of them): every page left those out already, but each one drew the bell and the tabs again.
  const me = held.currentUserId;
  const notifications = useSame(useMemo(() => without(held.notifications, (n) => n.userId !== me), [held.notifications, me]), sameList);
  const yourPosts = useSame(useMemo(() => (me ? shownPosts.filter((p) => p.authorId === me || isTaggedIn(p, me)) : NO_POSTS), [shownPosts, me]), sameList);
  const ties = useSame(useMemo(() => tiesOf(shownPosts, shownComments.list, held.conversations, me), [shownPosts, shownComments, held.conversations, me]), sameTies);
  // ------------------------------------------------------------ guest mode
  // Signed out on the website (Oct 17, owner: "we still want people to be
  // able to read discussions etc, or even view videos ... it's just when you
  // want to actually do something that requires profile it will make you
  // sign up"). The phone app is unchanged: there, signed out is sign-in.
  const isGuest = Platform.OS === 'web' && state.ready && state.authResolved && !state.currentUserId;
  // Told on its own to what only needs this yes or no (the like and save buttons: guestStatus).
  useEffect(() => { setGuestStatus(isGuest); }, [isGuest]);
  const [guest, setGuest] = useState<GuestData | null>(null);
  const [guestPostsFailed, setGuestPostsFailed] = useState(false);
  const guestAsked = useRef(false);
  /**
   * How far back a guest's Discussions reach in each topic ('all' too): the
   * oldest thread guest_threads gave for it, and whether there is more past
   * it. Kept apart from the threads themselves, since a thread opened from a
   * link can be far older than the list reaches (and must not skip the gap).
   */
  const guestThreadPages = useRef<Record<string, { at: string | null; more: boolean; busy: boolean }>>({});
  /** The same for a guest's feed: the oldest post its own pages have reached. A post opened from a link can be far older, and does not count. */
  const guestFeedAt = useRef<string | null>(null);
  const guestFeedReached = (page: Post[]) => {
    const at = oldestAt(page);
    if (at && (!guestFeedAt.current || Date.parse(at) < Date.parse(guestFeedAt.current))) guestFeedAt.current = at;
  };
  /**
   * The guest's first page, and what Refresh asks for again. It lays the
   * newest posts and threads over what is there rather than replacing it
   * all (found in review, Oct 17): a thread or post opened from a link can
   * land before this does, and used to be wiped (its replies, or the whole
   * thread when it was older than the newest 30). The newest lists are the
   * truth for their own stretch of time, so a post or thread taken down
   * since goes; anything older (older feed pages, a thread from a link)
   * stays, with its replies and comments.
   */
  const loadGuest = useCallback(async () => {
    // Just logged out, the login is still on its way off this device, and these lists are for visitors only: asked for with
    // it they were refused, and Feed said "Couldn't load posts" (sweep Dec 30). So as soon as it is off, or after a while anyway.
    for (let waited = 0; loggingOut.current && !loggingOut.current.off && waited < GUEST_WAIT_MS; waited += 100) await new Promise((next) => setTimeout(next, 100));
    const got = await fetchGuestHome().catch(() => null);
    setGuestPostsFailed(!got || !!got.postsFailed);
    // The Discussions list pages back from the oldest of these. A topic keeps its own place, so
    // "Show more threads" after a Refresh carries on further back (found in review, Oct 17).
    if (got) guestThreadPages.current = { ...guestThreadPages.current, all: { at: oldestAt(got.questions), more: got.moreThreads ?? false, busy: false } };
    if (got) guestFeedReached(got.posts);
    setGuest((prev) => {
      if (!got) return prev ?? { users: [], posts: [], comments: [], questions: [], answers: [], coaches: [] };
      if (!prev) return got;
      // The Question of the week (169) as the home page says now; kept as it was when the threads could not be had.
      const pinned = got.pinned !== undefined ? got.pinned : prev.pinned;
      const oldest = (xs: { createdAt: string }[]) => xs.reduce<number | null>((o, x) => { const t = Date.parse(x.createdAt); return o === null || t < o ? t : o; }, null);
      // Kept from before: what is older than the newest lists reach (or everything, when a list came back empty).
      const keep = <T extends { id: ID; createdAt: string }>(was: T[], now: T[]) => {
        const edge = oldest(now);
        const fresh = new Set(now.map((x) => x.id));
        return [...now, ...was.filter((x) => !fresh.has(x.id) && (edge === null || Date.parse(x.createdAt) < edge))];
      };
      const posts = keep(prev.posts, got.posts);
      const questions = keep(prev.questions, got.questions);
      const postIds = new Set(posts.map((p) => p.id));
      const freshPosts = new Set(got.posts.map((p) => p.id));
      const threadIds = new Set(questions.map((q) => q.id));
      const freshComments = new Set(got.comments.map((c) => c.id));
      const freshAnswers = new Set(got.answers.map((a) => a.id));
      const freshUsers = new Set(got.users.map((u) => u.id));
      const keptOlder = posts.length > got.posts.length;
      return {
        users: [...got.users, ...prev.users.filter((u) => !freshUsers.has(u.id))],
        posts, questions,
        // A fresh post's comments are the fresh ones; a kept post keeps its own.
        comments: [...got.comments, ...prev.comments.filter((c) => !freshComments.has(c.id) && postIds.has(c.postId) && !freshPosts.has(c.postId))],
        // The home page carries no replies: a kept thread keeps the ones it had.
        answers: [...got.answers, ...prev.answers.filter((a) => !freshAnswers.has(a.id) && threadIds.has(a.questionId))],
        coaches: got.coaches,
        more: keptOlder ? (prev.more ?? got.more) : got.more,
        pinned,
      };
    });
  }, []);
  useEffect(() => {
    if (!isGuest) { guestAsked.current = false; guestFeedAt.current = null; setGuest(null); return; }
    if (guestAsked.current) return;
    guestAsked.current = true;
    void loadGuest();
  }, [isGuest, loadGuest]);
  /** Lays more of what a guest may see over what is there (a page of older posts, one thread's replies). */
  const addGuest = useCallback((more: GuestData) => setGuest((prev) => {
    // (Whether the feed has more stays unknown until one of its own pages says.)
    const base = prev ?? { users: [], posts: [], comments: [], questions: [], answers: [], coaches: [] };
    const merged = <T extends { id: ID }>(a: T[], b: T[]) => { const fresh = new Map(b.map((x) => [x.id, x])); return [...a.map((x) => fresh.get(x.id) ?? x), ...b.filter((x) => !a.some((y) => y.id === x.id))]; };
    return {
      users: merged(base.users, more.users), posts: merged(base.posts, more.posts), comments: merged(base.comments, more.comments),
      questions: merged(base.questions, more.questions), answers: merged(base.answers, more.answers), coaches: merged(base.coaches, more.coaches),
      more: more.more ?? base.more,
      pinned: more.pinned !== undefined ? more.pinned : base.pinned,
    };
  }), []);
  const guestRef = useRef(guest);
  guestRef.current = guest;
  /**
   * The app's actions for a guest. Anything that needs a profile opens the
   * one "Join CourtSide to …" sheet and changes nothing (each gives back a
   * harmless answer of its usual shape); the few reads a guest's screens make
   * come from guest mode's own data. Everything else is the app's own action.
   */
  const guestActions = useMemo<AppActions>(() => {
    const ask = (what: string, report?: string, who?: string, post?: AskedPost) => openJoinSheet(what, report || who || post ? { report, who, post } : undefined);
    const gate = <A extends unknown[], R>(what: string, answer: R) => (..._args: A) => { ask(what); return answer; };
    // The prompt names the person it was about (Nov 28: "Join CourtSide to let Sam know you liked it"), from guest mode's own lists.
    const nameOf = (userId: ID | null | undefined) => (userId ? guestRef.current?.users.find((u) => u.id === userId)?.name : undefined);
    const postBy = (postId: ID) => nameOf(guestRef.current?.posts.find((p) => p.id === postId)?.authorId);
    // And the post itself, so the plain prompt brings them back to it once they are in (joinLook: plain).
    const postOf = (postId: ID) => askedPost(guestRef.current?.posts.find((p) => p.id === postId));
    const named = <A extends unknown[], R>(what: string, answer: R, who: (...args: A) => string | undefined, post?: (...args: A) => AskedPost | undefined) => (...args: A) => { ask(what, undefined, who(...args), post?.(...args)); return answer; };
    const later = <T,>(v: T) => Promise.resolve(v);
    const gated: Partial<AppActions> = {
      toggleLike: named('like posts', undefined, (postId: ID) => postBy(postId), (postId: ID) => postOf(postId)),
      toggleLikeComment: named('like comments', undefined, (commentId: ID) => nameOf(guestRef.current?.comments.find((c) => c.id === commentId)?.authorId)), toggleLikeStory: gate('like posts', undefined),
      addComment: ((postId: ID) => { ask('comment', undefined, postBy(postId), postOf(postId)); return later(undefined); }), addStoryComment: (() => { ask('comment'); return later(undefined); }),
      addAnswer: ((questionId: ID) => { ask('reply', undefined, nameOf(guestRef.current?.questions.find((q) => q.id === questionId)?.authorId)); return later(undefined); }),
      voteQuestion: gate('vote', undefined), voteAnswer: gate('vote', undefined), votePoll: gate('vote', undefined), voteTip: gate('vote', undefined),
      toggleFollow: named('follow players', undefined, (userId: ID) => nameOf(userId)), toggleSavePost: named('save posts', undefined, (postId: ID) => postBy(postId), (postId: ID) => postOf(postId)), toggleSaveQuestion: gate('save threads', undefined),
      shareToChats: gate('send this to friends', later(true)), openConversationWith: named('message players', '', (userId: ID) => nameOf(userId)),
      sendMessage: (() => { ask('message players'); return later(undefined); }),
      joinHit: (() => { ask('join this hit'); return later({ error: 'Make a free account to join.' }); }),
      postHit: (() => { ask('post a hit'); return later(''); }),
      addPost: gate('post', ''), addStory: gate('post', ''), addQuestion: gate('ask a question', ''),
      askCoach: gate('ask a coach', ''), submitCoachingRequest: gate('ask a coach', ''),
      bookCoach: (() => { ask('book a coach'); return later({ outcome: 'cancelled' as const }); }),
      addCoachReview: gate('review coaches', later(false)), toggleReplyHelpful: gate('vote', undefined),
      replyToCoachQuestion: (() => { ask('reply'); return later(undefined); }),
      submitTip: (() => { ask('share a tip'); return Promise.reject(new Error('Make a free account to share a tip.')); }),
      // Report: signing in, or (for someone who won't) an email to support naming only what it was about.
      reportUser: ((_who: ID | null | undefined, target: string) => { ask('report this', target); return later(false); }),
      reportChat: (() => { ask('report this'); return later(false); }),
      toggleMute: gate('mute players', undefined), toggleBlock: gate('block players', undefined), toggleAlerts: gate('turn on alerts', undefined),
      isBlocked: () => false, canMessage: () => false, canAddToGroup: () => false,
      // A guest's reads, from guest mode's own data.
      refresh: async () => { await loadGuest(); return true; },
      loadMorePosts: async () => {
        const now = guestRef.current;
        if (!now || now.more === false) return [];
        const page = await fetchGuestFeedPage(guestFeedAt.current).catch(() => null);
        // Not read: said as such (null), as a signed-in feed's page is.
        if (!page) return null;
        guestFeedReached(page.posts);
        addGuest(page);
        return page.posts;
      },
      loadThread: async (id: ID) => { const got = await fetchGuestThread(id); if (got) addGuest(got); },
      // The Question of the week comes with the guest's home page (guest_threads' first page).
      loadPinnedQuestion: async () => undefined, pinQuestionOfWeek: async () => false, canPinQuestion: async () => false,
      // Discussions (found in review, Oct 17: one page of 30, and the topics only filtered those):
      // a topic's own newest threads when it is first picked, then a page further back on each ask.
      loadThreads: async (topic: QuestionTopic | 'all', older: boolean) => {
        const pages = guestThreadPages.current;
        const was = pages[topic];
        if (was && (was.busy || !older || !was.more)) return was?.more ?? false;
        if (!was && older && topic === 'all') return false;
        const page = { at: was?.at ?? null, more: was?.more ?? true, busy: true };
        pages[topic] = page;
        const got = await fetchGuestThreads(topic === 'all' ? null : topic, was ? page.at : null).catch(() => null);
        page.busy = false;
        // A topic's first page that never came: null, so the page says so (and can try again).
        if (!got) { if (!was) { delete pages[topic]; return null; } return page.more; }
        page.more = got.moreThreads ?? false;
        page.at = oldestAt(got.questions) ?? page.at;
        addGuest({ ...got, more: undefined });
        return page.more;
      },
      // A post from a link (a clip on Reddit, say): the real post, so the clip plays (guest_post).
      loadPost: async (id: ID) => {
        if (guestRef.current?.posts.some((p) => p.id === id)) return true;
        const got = await fetchGuestPost(id);
        if (!got) return false;
        addGuest(got);
        return true;
      },
      // What came with the page is all a guest may see: nothing more to ask for, so never "couldn't load".
      loadPostsOf: async () => true, loadSavedPosts: async () => true, savedMissed: () => ({ posts: false, threads: false }), loadFollowsOf: async () => true,
      loadLikedPosts: async () => true, loadUpvotedThreads: async () => true, upvotedThreads: () => [],
      loadPeople: async (ids: ID[]) => (!guestRef.current ? 'failed' : guestRef.current.users.some((u) => ids.includes(u.id)) ? 'found' : 'none'),
      recordView: () => undefined, noteFeedSignal: () => undefined, markStoryViewed: () => undefined,
      watchComments: () => () => undefined, readComments: async () => false, catchUpNotifications: async () => undefined, loadOlderNotifications: async () => false, markNotificationsRead: () => undefined,
      loadRecentSessionPosts: async () => false, loadMySessionPosts: async () => false,
    };
    return { ...actions, ...gated } as AppActions;
  }, [actions, loadGuest, addGuest]);
  // What every screen reads while a guest: guest mode's own lists, and every
  // other list empty, so nothing of the demo's or anyone's own ever shows.
  const guestValue = useMemo(() => (!isGuest ? null : {
    ...emptyBootstrap, ...emptyCourtLife, ...emptyFeedGroups, ...emptyLessons, ...emptyLiveSession, ...emptyHitPlays,
    users: guest?.users ?? [], posts: guest?.posts ?? [], comments: guest?.comments ?? [],
    // The Question of the week rides beside the list (it can be older than the list reaches): in the threads only once.
    questions: guest?.pinned && !guest.questions.some((q) => q.id === guest.pinned!.question.id) ? [...guest.questions, guest.pinned.question] : guest?.questions ?? [],
    pinnedQuestion: guest?.pinned ? { id: guest.pinned.question.id, pinnedAt: guest.pinned.pinnedAt } : null,
    answers: guest?.answers ?? [], coaches: guest?.coaches ?? [],
    hitRequests: [], lastSeen: {}, followingIds: [], followEdges: [], followRequests: [], tips: [], sessions: [], sessionTags: [],
    saved: { postIds: [], questionIds: [] }, mutedIds: [], reportedIds: [], blockedIds: [], blockedMeIds: [], alertIds: [],
    newOnCourtside: null, townPlayers: null, cityBoards: {}, cityPages: {}, openness: {}, courtShown: {}, feed: { cursor: null, more: guest?.more ?? !!guest?.posts.length },
  } satisfies Partial<AppState>), [isGuest, guest]);
  const value = useMemo<AppContextValue>(
    () => (guestValue
      ? { ...held, ...guestValue, yourPosts: NO_POSTS, ties: NO_TIES, ready: held.ready && held.authResolved, currentUser: null, actions: guestActions, seeing, shownAtCourt, ageSaysAdult, isGuest: true, guestLoaded: !!guest, guestPostsFailed, /* A coach's free times are for visitors too (lesson_page). */ lessonPages: held.lessonPages }
      : { ...held, notifications, yourPosts, ties, posts: shownPosts, stories: shownStories, hitRequests: shownHits, questions: shownQuestions, answers: shownAnswers, comments: shownComments.list, coachQuestions: shownCoachQuestions, coachReplies: shownCoachReplies, tips: shownTips, feedGroupInvites: shownInvites, ready: held.ready && held.authResolved, currentUser: you, actions, seeing, shownAtCourt, ageSaysAdult, isGuest: false, guestLoaded: false, guestPostsFailed: false }),
    [held, notifications, yourPosts, ties, shownPosts, shownStories, shownHits, shownQuestions, shownAnswers, shownComments, shownCoachQuestions, shownCoachReplies, shownTips, shownInvites, you, actions, seeing, shownAtCourt, ageSaysAdult, guestValue, guestActions, guest, guestPostsFailed],
  );
  // For a tap that comes from outside the pages (a phone alert, a pop-up, the posting strip): what the app holds at that
  // moment, the same as every page reads, asked for only then (features/notifications/goTo).
  const valueRef = useRef(value);
  valueRef.current = value;
  newest = value;
  useEffect(() => keepHeld(() => valueRef.current), []);

  return handDown(value, children);
}

/** Your vote on something: up, down or none. */
type Vote = 1 | -1 | undefined;
/** Something voted on, with someone's vote as given and the count to match: as it is when it already says so. */
function withVote<T extends { votes: number; votedBy: Record<ID, 1 | -1> }>(item: T, userId: ID, vote: Vote): T {
  const had = item.votedBy[userId];
  if (had === vote) return item;
  const { [userId]: _had, ...others } = item.votedBy;
  return { ...item, votes: item.votes + (vote ?? 0) - (had ?? 0), votedBy: vote ? { ...others, [userId]: vote } : others };
}

/** A poll with your pick as given (none: undefined), and the counts to match. */
function withPollVote(q: Question, vote: number | undefined): Question {
  if (!q.poll || q.poll.myVote === vote) return q;
  const { myVote: had, ...rest } = q.poll;
  const counts = [...q.poll.counts];
  if (had !== undefined) counts[had] = Math.max(0, (counts[had] ?? 0) - 1);
  if (vote === undefined) return { ...q, poll: { ...rest, counts } };
  counts[vote] = (counts[vote] ?? 0) + 1;
  return { ...q, poll: { ...rest, counts, myVote: vote } };
}

/**
 * For a screen nobody is looking at (a tab slid off to the side, or under a
 * page opened on top): while `hidden`, an app-wide change reaches the screens
 * inside as background work, drawn after whatever is on screen has drawn,
 * instead of all four tabs redrawing before a sent message can show. The
 * moment it is on screen again it reads the live state, so what you see is
 * never behind. See asTabRoute.
 */
export function AppStateLater({ hidden, hold = false, children }: {
  hidden: boolean;
  /**
   * While hidden: keep what it showed as it was hidden, not even background work, until this turns false (then it
   * catches up as background work). For a tab a page has just opened over, for that page's slide (tabFocus).
   */
  hold?: boolean;
  children: ReactNode;
}) {
  const live = useContext(AppContext);
  const later = useDeferredValue(live);
  const holding = hold && hidden;
  const kept = useRef(live);
  if (!holding) kept.current = hidden ? later : live;
  const shown = holding ? kept.current : hidden ? later : live;
  return handDown(shown, children);
}

/** One part of what the app holds, or `none` outside <AppProvider>. */
function usePart<K extends keyof AppContextValue, N>(key: K, none: N): AppContextValue[K] | N {
  const got = useContext(partOf[key] as Context<AppContextValue[K] | typeof OUTSIDE>);
  return got === OUTSIDE ? none : got as AppContextValue[K];
}

/** Everyone the app knows about (the app state's `users`), for a part that needs nothing else. */
export function useUsers(): User[] {
  return usePart('users', NO_USERS);
}

/** The app's actions (the app state's `actions`), for a part that needs nothing else. */
export function useActions(): AppActions {
  const actions = usePart('actions', null);
  if (!actions) throw new Error('useActions must be used inside <AppProvider>');
  return actions;
}

/** Who you are (the app state's `currentUserId`), for a part that needs nothing else. */
export function useMyId(): ID | null {
  return usePart('currentUserId', null);
}

/** Your saved posts' ids (the app state's `saved.postIds`), for a part that needs nothing else. */
export function useSavedPostIds(): ID[] {
  return useContext(SavedPostIdsContext) ?? NO_IDS;
}

/** The people you blocked (the app state's `blockedIds`), for a part that needs nothing else. */
export function useBlockedIds(): ID[] {
  return usePart('blockedIds', NO_IDS);
}

/** Every comment the app holds (the app state's `comments`), for a part that needs nothing else. */
export function useComments(): Comment[] {
  return usePart('comments', NO_COMMENTS);
}

/**
 * What the app holds and what it can do. Take what you need from it straight away, as the part is drawn
 * (`const { posts, actions } = useApp()`): the part is then drawn again when one of those changes, and only then (PARTS).
 * For a tap, a timer or an effect that wants the newest of something the part does not show, ask appNow() there.
 */
export function useApp(): AppContextValue {
  return reader;
}

/** What the app holds at this moment, for a tap, a timer or an effect. Nothing drawn from it is drawn again when it changes: a part being drawn reads useApp(). */
export function appNow(): AppContextValue {
  if (!newest) throw new Error('appNow before <AppProvider>');
  return newest;
}

/** What says whether someone can be messaged, added to a group or tagged. */
const REACH = ['users', 'conversations', 'followEdges', 'openness', 'agesOnProfiles', 'currentUserId'] as const;
/**
 * For a part that asks, as it is drawn, whether someone can be messaged, added to a group or tagged (`actions.canMessage`,
 * `canAddToGroup`, `tagHint`, `lockedNow`): those answer from what the app holds without the part following any of it, so
 * this follows it for them. The server's answer about someone comes a moment after they are first asked about. `on`:
 * false while the part asks about nobody (a map with no one's card open).
 */
export function useReach(on = true): void {
  if (on) for (const key of REACH) use(partOf[key] as Context<unknown>);
}

export function useCurrentUser(): User {
  const { currentUser } = useApp();
  if (!currentUser) throw new Error('No signed-in user');
  return currentUser;
}

export function useUserLookup(): (id: ID) => User | undefined {
  const { users } = useApp();
  return useCallback((id: ID) => byId(users).get(id), [users]);
}

export function useCoachForUser(): (userId: ID) => Coach | undefined {
  const { coaches } = useApp();
  return useCallback((userId: ID) => byPlayer(coaches).get(userId), [coaches]);
}
