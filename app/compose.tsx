import { PRESS_DIM } from '@/theme/press';
import { useThemedStyles } from '@/theme/ThemeProvider';
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Image, Keyboard, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { Press } from '@/components/Press';
import { TextBox } from '@/components/ui/TextBox';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { show as showToast, withdraw as takeBackToast } from '@/lib/toast';
import { holdLightStatusBar } from '@/lib/statusBarStyle';
import { livePage } from '@/features/hits/plays';
import { BLOCKED_WORDS_NOTE } from '@/features/hiddenWords/hiddenWords';
import { refusedAsTyped } from '@/features/hiddenWords/refusedAsTyped';
import { setUploadAside, whenLanded } from '@/lib/uploads';
import { headToHeadAfter } from '@/features/headToHead/record';
import { openShareAfterPost, opensAfterPost, warmShareAfterPost } from '@/features/share/afterPost';
import { router, useIsFocused, useLocalSearchParams, useNavigation, type Href } from 'expo-router';
import Reanimated, { Easing, FadeIn, FadeInDown, FadeOut, LinearTransition, SlideInLeft, SlideInRight, runOnJS, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';

import { MediaPicker, pickPostMedia, type PickedMedia } from '@/components/MediaPicker';
import { askMediaSource, fromSource, fromSourceMany, type MediaSource } from '@/features/compose/mediaSource';
import { CAROUSEL_MAX, SEVERAL_PHOTOS_EVERYWHERE } from '@/features/compose/carousel';
import { catchSecondTap } from '@/components/ConfirmHost';
import { CarouselStrip } from '@/components/CarouselStrip';
import { MediaEditor, type EditedMedia } from '@/components/MediaEditor';
import { firstFrameAt } from '@/features/compose/firstFrame';
import { takePendingShot } from '@/features/compose/pendingShot';
import { markCreateLeaving, registerCreateClose } from '@/features/compose/createMenu';
import { SheetBackdrop } from '@/components/SheetBackdrop';
import { HAND_IN_FROM, arrivingHeight, handOverDim, takeHandOver } from '@/components/sheetHandOver';
import { isDesktopBrowser } from '@/lib/browserDevice';
import { usePopUpFocus } from '@/lib/popUpFocus';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { Button, Chip, Field, Screen, Toggle } from '@/components/ui';
import { alsoShowsIn } from '@/features/groups/groupFeed';
import { openGroupFeed } from '@/features/groups/openGroupFeed';
import { keepsUnsent } from '@/features/navigation/writing';
import { FormRow } from '@/components/FormRow';
import { CourtGlyph } from '@/components/map/CourtGlyph';
import { openPlacePicker } from '@/features/places/picker';
import { PreparingRing } from '@/components/PreparingRing';
import { TagPlayers } from '@/components/TagPlayers';
import { hashtagsIn } from '@/features/feed/tags';
import { AttachSessionStats } from '@/components/AttachSessionStats';
import { numbersOf, pickCaption, statsOf, type SessionPick } from '@/features/activity/recent';
import { openSessionPicker } from '@/features/activity/sessionPicker';
import { firstName, isActive, nextRole, rolesForMatch, tagsOnSession } from '@/features/activity/sessionTags';
import { addToBank, getBank } from '@/features/compose/mediaBank';
import { Avatar } from '@/components/ui';
import { Chips } from '@/components/sheet/SheetForm';
import { trackerName } from '@/features/activity/lengths';
import { TrackedLength } from '@/components/session/TrackedLength';
import { LogComposerTop, LogDock, DOCK_ROOM } from '@/components/session/LogComposer';
import { AddScore, ScoreField } from '@/components/session/ScoreField';
import { canScore, readScore, scoreText, setsWinner, tookScoreNotKept } from '@/features/activity/score';
import { ZoneGlyph } from '@/components/session/ZoneGlyph';
import { HealthShareRow } from '@/components/session/HealthShareRow';
import { availableShare, chosenShare, type HealthNumbers } from '@/features/activity/healthShare';
import { keptAvgHr, keptKcal, readManualStats, wholeNumber, type ManualRead } from '@/features/activity/manualStats';
import { ManualStats } from '@/components/session/ManualStats';
import { useHealthChoice } from '@/features/activity/useHealthChoice';
import type { CardPerson } from '@/components/session/SessionCard';
import { TITLE_MAX, titledBody } from '@/features/activity/postTitle';
import { KIND_LABEL, activityDay, activityHour, fromWho, loggedLabel, sessionOnly, sessionTitle } from '@/features/activity/format';
import { isTennisActivity, workoutName } from '@/features/activity/workouts';
import { canTagKind } from '@/features/activity/sessionTags';
import { shareAction, showLogged, useTrackerSession } from '@/features/activity/useTrackerSession';
import { openWhoPlayed } from '@/features/activity/whoPlayedPicker';
import { hitPrefill, namesLeft, prefillFor } from '@/features/hits/followUp';
import { useHitReady } from '@/features/hits/useHitReady';
import { loadLastHit } from '@/features/hits/lastHit';
import { useHitPlayers, usePickedPlayers } from '@/features/hits/useHitPlayers';
import { beatenBy, recordToast } from '@/features/records/records';
import { flybyAfter } from '@/features/flyby/flyby';
import { isMapCourtId } from '@/features/places/courtName';
import { confirm } from '@/lib/confirm';
import * as haptics from '@/lib/haptics';
import type { ID, Post, PracticeSession, SessionDetail, SessionPlayer, SessionTagStatus } from '@/data/types';
import { useApp } from '@/store/AppContext';
import { courtRows, fetchCourts, peekCourts, type Court } from '@/features/players/courts';
import { labelOf } from '@/features/places/courtName';
import { notKnownAdult } from '@/features/players/age';
import { INSTANT_MAX, POST_MAX } from '@/features/feed/limits';
import { homeFor, homeIsStandIn, type LatLng } from '@/features/players/positions';
import { getPosition, isRoughFix } from '@/lib/geo';
import type { TaggedCourt } from '@/data/types';
import { buttonShape, colors, radius, spacing, typography, font, TextScale } from '@/theme';
import { challengeFor } from '@/features/challenge/weekly';
import { goHome, useBrowserBack, useDropFromUnder, useEscapeStep, useOnceInFront, useStillInFront, useTabLeave } from '@/lib/goBack';
import { askDiscoverPosts } from '@/features/navigation/discussionsTab';
import { DISCOVER } from '@/features/community/communityMapLook';
import { WEB_DISCOVER } from '@/features/feed/webNewFeed';
import { requestSection } from '@/features/navigation/swipeOrder';
import { askActivity } from '@/features/community/activityAsk';
import { goToTab } from '@/features/navigation/startTab';
import { liveDay, liveHour, liveMinutes, livePlace, liveState, liveTracker, startWords } from '@/features/activity/liveSession';
import { CourtAhead } from '@/components/hits/HitCourt';
import { LengthPicker } from '@/components/session/LengthPicker';
import { DayPicker } from '@/components/session/DayPicker';
import { localDay } from '@/features/practice/stats';
import { flameInk } from '@/features/streak/flameColor';
import { finishLive, openLiveLog } from '@/features/activity/finishLive';
import { popUp } from '@/features/notifications/whereTo';
import { useTennisFlags } from '@/features/activity/useTennisFlags';
import { isOwnAutoPostOf, seenByLine, shownTo } from '@/features/activity/autoLogSharing';
import { sessionPostGoes } from '@/features/activity/autoPostsGo';
import { sayNotTagged } from '@/features/activity/notTagged';
import { knownTennisFlags, tennisFlags } from '@/features/activity/flags';
import { useRevealOnFocus } from '@/lib/keyboardScroll';
import { useAndroidBack } from '@/lib/androidBack';
import { useKeysUp } from '@/lib/useKeysUp';
import { EASE_OUT, SHEET_CLOSE_MS, SHEET_DIM_IN_MS, SHEET_SPRING } from '@/theme/motion';
import { corner } from '@/theme/look';
import { useNewPostPage } from '@/features/compose/newPostPage';
import { usePostSteps } from '@/features/compose/postFlow';
import { useSessionPhotoLook } from '@/features/compose/sessionPhotoLook';
import { PhotoPlace, PhotoRows, SessionCover, SessionPhotoTop, TOP_FRAME_MAX } from '@/features/compose/SessionPhotoTop';
import { PhotosStep } from '@/features/compose/PhotosStep';
import { GALLERY, GalleryStepPreview, StepNumbers, pictureSize, type StepWriting } from '@/features/activity/feedLooks/ActivitiesList';
import { PostWriting, type PostWritingHandle } from '@/components/session/PostWriting';
import { SegmentedControl } from '@/components/ui/SegmentedControl';

/** The + menu's icons, in their round tiles. */
const CHOICE_ICON = 22;

type Mode = 'clip' | 'post' | 'story' | 'hit';
/** What a session was, the log sheet's three. */
const KINDS: { value: PracticeSession['kind']; label: string }[] = [
  { value: 'practice', label: 'Practice' },
  { value: 'match', label: 'Match' },
  { value: 'fitness', label: 'Fitness' },
];
/**
 * Drills is folded into Practice (Oct 7, owner: "drills and practice are the
 * same thing"). A session that is already Drills (started live before, or
 * one being finished now) keeps its chip, so its choice is never blank.
 */
const WITH_DRILLS: typeof KINDS = [...KINDS.slice(0, 2), { value: 'drills', label: 'Drills' }, KINDS[2]];

/**
 * Posting lands you on the feed, whichever tab (or challenge page) the Create
 * box was opened over, the way Instagram does. The strip across the top
 * counts the upload up; once your post has landed it goes to the very top of
 * the feed. Every page over the tabs closes on the way (goHome), from any
 * depth; never by '/', the splash screen's address too, which opened a second
 * copy of the whole app on top.
 */
// A Create box opened as the very first page (a browser refreshed on it) has
// nothing to close down to: it is swapped for the tabs rather than left under them.
// (Discover in the Feed's place, DISCOVER: its Posts, where your post goes first once it lands.)
const landOnFeed = () => { askDiscoverPosts(); if (router.canDismiss()) goHome(); else router.replace('/(tabs)'); };
/**
 * After a post (not to a group): where it shows. On the iPhone with Discover (DISCOVER), a session with no photo or clip
 * is never in Discover's Posts: it lands on Community's activity instead, the page scrolled to it, where it is (as the posting
 * strip's "tap to see it" takes it). Everything else, and everywhere else, as landOnFeed.
 */
const landAfterPost = (post: Parameters<typeof sessionOnly>[0]) => {
  if (DISCOVER && sessionOnly(post)) { askActivity(); goToTab('/discuss'); return; }
  // (The website's Feed as Discover, WEB_DISCOVER: such a session is in the Feed's own Activities.)
  if (WEB_DISCOVER && sessionOnly(post)) { requestSection('/', 'activities'); if (router.canDismiss()) goHome(); else router.replace('/(tabs)'); return; }
  landOnFeed();
};
/**
 * Closing without posting: back to the page underneath, or, when this is the
 * first page open (a lock-screen alert, a link, a reload), to the tabs; a
 * plain back has nowhere to go then and leaves a blank screen.
 */
/** The "Log it" page's rise: every sheet's spring (Oct 20 sweep), never past the top (its foot would lift off the screen's edge). */
const RISE_SPRING = { ...SHEET_SPRING, overshootClamping: true } as const;
/** How long it takes to slide back down when closed with nothing added (a sheet's own close). */
const AWAY_MS = SHEET_CLOSE_MS;
/** How long Back waits for a session being saved (leaveLog). */
const SAVE_HOLDS_MS = 8000;
const goBackNow = () => { if (router.canGoBack()) router.back(); else landOnFeed(); };
/**
 * The post and clip form's room at its foot, over the Screen's own (48 and the home strip): the Share dock as it is
 * drawn there (LogDock: its fade 26, the button 54 and 8 under it, no streak line), so scrolled to the end the last row
 * sits just above the fade. The dock keeps the home strip under it too, so that part is already the Screen's.
 */
const SHARE_DOCK_ROOM = 26 + 54 + 8 - spacing.xxxl;
const BOX_OUT_MS = 130;
/** The Create box on its way out as a sheet opens from it: played by the phone or the browser itself, so building the sheet never holds it up. */
const BoxOut = React.forwardRef<{ go: () => void }, { children: React.ReactNode }>(function BoxOut({ children }, ref) {
  const [out, setOut] = useState(false);
  React.useImperativeHandle(ref, () => ({ go: () => setOut(true) }), []);
  return (
    <Reanimated.View pointerEvents={out ? 'none' : 'box-none'} style={{ width: '100%', alignItems: 'center', opacity: out ? 0 : 1, transform: [{ scale: out ? 0.97 : 1 }], transitionProperty: ['opacity', 'transform'], transitionDuration: BOX_OUT_MS, transitionTimingFunction: 'ease-out' }}>
      {children}
    </Reanimated.View>
  );
});
/** choose → library → form, with back always stepping one page left. */
type Stage = 'choose' | 'library' | 'edit' | 'form';
/**
 * How long a session's "Log it" page stays once saved, so the moment is
 * seen (Oct 7, owner: logging "has to feel more rewarding"): the tick on the
 * button, the streak rolling up. Posting goes on to the feed a little sooner.
 */
const CELEBRATE_MS = 1150;
/** The sheet's widest (a computer's); a phone's is the screen's width. */
const SHEET_MAX = 700;
/** A plain post's step 2 has no title to change. */
const noTitle = () => undefined;
const CELEBRATE_SHARE_MS = 900;
/**
 * The title and words of a session that failed to save once its page was gone (logNotSaved), and what that page was for:
 * New post opened for the same again starts with them, once. Nothing kept them (sweep Dec 30).
 */
let lostWords: { of: string[]; body: string; titleText: string | null } | null = null;
keepsUnsent(() => !!lostWords, (me) => { if (lostWords?.of.some((one) => one.startsWith(`${me}:`))) lostWords = null; });

/**
 * Instagram-shaped composer: pick media, write a caption, post.
 * A post carries a caption and how long you were on court — nothing else.
 * Questions are asked from their own sheet (app/ask.tsx), not from here.
 *
 * Opened from a logged session (?activity= for a tracker's, ?session= for
 * one logged by hand: "Save and post", "Post it"), it starts on the form
 * with the session's stats at the top; a photo or video is optional then.
 * That path lives in its own `opened` branches below. A normal Post or Clip
 * can carry a session too, picked from "Add session stats" (`statsPick`):
 * the post stays a Post or a Clip, with the stats on it. A challenge entry
 * is untouched by either.
 *
 * Opened from Finish on a live session (?live=1, Oct 7), it is the same
 * "Log it" page, filled in from the clock: see `fromLive` below.
 */
export default function ComposeRoute() {
  const { live, hit } = useLocalSearchParams<{ live?: string; hit?: string }>();
  // Opened for a hit ("How was the hit?") after a reload, the hit is read again first.
  const hitReady = useHitReady(hit);
  const { liveSessionRead, liveSession, currentUserId } = useApp();
  // Which trackers' sessions count are known first (kept from the app's start, as a rule), so your
  // tracker's copy of the same game is found and logged as it, never logged twice (liveTracker).
  const [flagsIn, setFlagsIn] = useState(() => live !== '1' || !!knownTennisFlags(currentUserId));
  useEffect(() => {
    if (flagsIn) return undefined;
    let on = true;
    void tennisFlags(currentUserId).finally(() => { if (on) setFlagsIn(true); });
    return () => { on = false; };
  }, [flagsIn]); // eslint-disable-line react-hooks/exhaustive-deps
  // From Finish: decided once, as the page opens (saving ends the live session, and the page must stay put meanwhile).
  const decided = useRef<null | 'log' | 'gone'>(null);
  if (live === '1' && !decided.current) {
    // Opened cold (a reload on the page): the live session is read from the phone first.
    if (!liveSessionRead || !flagsIn) return null;
    decided.current = liveSession && liveSession.userId === currentUserId && liveState(liveSession) === 'finished' ? 'log' : 'gone';
  }
  // Logged or thrown away since (a reload after Save): the plain log sheet instead.
  if (decided.current === 'gone') return <ToLogSheet />;
  if (!hitReady) return null;
  return desktop ? <KeysStayIn><Compose /></KeysStayIn> : <Compose />;
}

const desktop = isDesktopBrowser();
/** On a computer, a pop-up as a keyboard knows one: Tab stays in it, never on the page behind, and the focus goes back to what opened it. */
function KeysStayIn({ children }: { children: React.ReactNode }) {
  const box = useRef<View>(null);
  usePopUpFocus(box, { into: true, keep: true, active: useIsFocused() });
  return <View ref={box} role="dialog" aria-modal aria-label="Create" style={{ flex: 1 }}>{children}</View>;
}

function ToLogSheet() {
  // A reload on a live session's Finish once it was saved or thrown away: never "Let your watch log it" first there (nudged=1, features/activity/sessionNudge).
  useEffect(() => { router.replace({ pathname: '/log-session', params: { nudged: '1' } }); }, []);
  return null;
}

/** Whether A's place for the photo is drawn shorter on a short screen so the line under it clears the Post foot (fitPlace). */
const PLACE_SHRINKS = false;

function Compose() {
  const styles = useThemedStyles(styleDefinitions);
  const { actions, posts, stories, currentUserId, currentUser, detectedCoords, lastSeen, locationEnabled, detectedActivities, sessions, sessionTags, users, hitRequests, blockedIds, feedGroups, feedGroupsOn, liveSession, manualStatsReady, autoLogSharing } = useApp();

  // The story rail opens this straight at the library with ?mode=story.
  const params = useLocalSearchParams<{ mode?: string; shot?: string; challenge?: string; courtId?: string; courtName?: string; lat?: string; lng?: string; activity?: string; session?: string; hit?: string; group?: string; trim?: string; live?: string; photo?: string; hand?: string; day?: string }>();
  /*
   * From Finish on a live session (?live=1, Oct 7, owner: "This should
   * function exactly like how our current sessions are logged once you click
   * finish"): this same "Log it" page, filled in from the session, held from
   * the moment the page opened: what it was, the clock's time (pauses left
   * out), the day it started and, for someone known to be an adult, its
   * court as the post's place (the court goes in your private log for
   * anyone, as from a hit). A photo or a clip goes on as for a tracker's
   * session; Post session posts it, Save privately puts it in your log and
   * your streak only. Saved either way, the live session is done with (its
   * bar goes); closed without saving, it waits ("Finished · Log it").
   *
   * One game, logged once (Oct 6, owner): when your tracker timed the same
   * game and nobody has logged it yet (liveTracker), the page is that
   * session's own "Log it", with the clock's time, the kind and the court
   * filled in, so the workout counts as logged and is never offered again.
   * One already in your log is said, since saving again would count it twice.
   */
  // Schedule a hit is a tap from here, and opens filled in from the last one: read now, so it is there by then.
  useEffect(() => { if (currentUserId) void loadLastHit(currentUserId); }, [currentUserId]);
  const [fromLive] = useState(() => (params.live === '1' && !params.activity && liveSession && liveSession.userId === currentUserId && liveState(liveSession) === 'finished' ? liveSession : null));
  const flagsOn = useTennisFlags();
  const [liveTwins] = useState(() => (fromLive && currentUserId ? liveTracker(fromLive, detectedActivities, {
    me: currentUserId, flags: flagsOn,
    // Logged for you by the server and not posted (migration 185): still this live session's to post.
    autoIds: new Set(sessions.filter((x) => x.autoLogged && x.activityId && !posts.some((p) => p.authorId === currentUserId && !p.autoLogged && p.session?.sessionId === x.id)).map((x) => x.activityId!)),
  }) : {}));
  /*
   * Logged by hand, here (?hand=1, Dec 19, owner: "If someone doesn't have a watch ... you should be able to do
   * everything in one step ... instead of logging [a session] and then having to go into your Tennis profile to find it
   * ... it should just be in one place"): this same page as a tracker's or the timer's session, with the photo or clip,
   * the words, what it was, the score and who was there, and its day and length picked here. Save privately logs it;
   * Post session logs it and posts it. It goes the timer's way through the page (`liveOnly`), minus the timer.
   */
  const handLog = params.hand === '1' && !fromLive && !params.activity && !params.session && !params.live;
  // A day asked for (?day=, the Tennis page's month: "Log one" on a day gone by), else today.
  const [handDay, setHandDay] = useState(() => {
    const today = localDay(new Date());
    const asked = params.day && /^\d{4}-\d\d-\d\d$/.test(params.day) ? params.day : undefined;
    return asked && asked < today ? asked : today;
  });
  const [handMins, setHandMins] = useState(60);
  // The live session with no tracker copy waiting: logged from here by hand, with the clock's time. Or one logged by hand.
  const liveOnly = (!!fromLive && !liveTwins.waiting) || handLog;
  const liveMins = fromLive ? liveMinutes(fromLive) : handLog ? handMins : 0;
  // Its day and the hour it started: the timer's, or (by hand) the day picked, and on today about when it began.
  const byHandDay = fromLive ? liveDay(fromLive) : handDay;
  const byHandHour = fromLive ? liveHour(fromLive) : handDay === localDay(new Date()) ? Math.max(0, new Date().getHours() - Math.max(1, Math.round(handMins / 60))) : null;
  // A tracker's session (?activity=, from "Log it", or the tracker's copy of a
  // live session): found among yours, or waited for when the app was opened
  // cold from an alert (useTrackerSession).
  const trackerId = params.activity ?? liveTwins.waiting?.id;
  const tracker = useTrackerSession(trackerId);
  // Share to: everyone (the default, which also shows in each of your groups'
  // feeds, migration 74) or one group only (migration 67). Opened with
  // ?group=<id>, that group only is picked to start with.
  const [shareTo, setShareTo] = useState<string | null>(params.group ?? null);
  // Never falls back to Everyone on its own: a group that is not (or no
  // longer) yours stops Share instead, so nothing goes public by accident.
  // The groups are read here when no page before this one has: opened from a link or reloaded, the choice was missing, and
  // nothing said the post goes to everyone.
  const [groupsAsked, setGroupsAsked] = useState(false);
  // Read by anyone counts (Home, say, a moment after a quick tap on +), not only by this page.
  const groupsRead = groupsAsked || feedGroupsOn !== null;
  useEffect(() => {
    // (Waits for the account: opened from a link or reloaded, the page is up before it.)
    if (groupsRead || !currentUserId) return;
    let on = true;
    void actions.loadFeedGroups().catch(() => undefined).finally(() => { if (on) setGroupsAsked(true); });
    return () => { on = false; };
  }, [params.group, currentUserId]); // eslint-disable-line react-hooks/exhaustive-deps
  const groupWaiting = !!shareTo && !groupsRead;
  const groupGone = !!shareTo && groupsRead && !feedGroups.some((g) => g.id === shareTo);
  // A group post stays out of everything public: no map court, never offered for CourtSide's Instagram.
  const groupPost = !!shareTo;
  // Opened by a group's Post (g/[id]): the Create box offers only what goes to that group, a clip or a post (Dec 15
  // sweep loop, #8). Session and Thread open pages of their own that post to everyone, so they stay on the + button.
  const fromGroup = !!params.group;
  // The session being posted, held from the moment it is known so a
  // refresh of your sessions in the meantime cannot change what is posted.
  const [opened, setOpened] = useState<SessionPick | undefined>(() => {
    const activity = tracker.activity;
    if (activity) return { type: 'tracker', activity, session: sessions.find((x) => x.activityId === activity.id) };
    const logged = params.session ? sessions.find((x) => x.id === params.session) : undefined;
    return logged ? { type: 'logged', session: logged } : undefined;
  });
  // Arriving late (opened cold): taken the moment it lands, then held.
  useEffect(() => {
    const activity = tracker.activity;
    if (opened || !activity) return;
    setOpened({ type: 'tracker', activity, session: sessions.find((x) => x.activityId === activity.id) });
    setAttached(true);
  }, [tracker.activity?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  // Logged for you by the server (migration 185) while its session was still
  // on its way to this phone: taken the moment it lands, so this is "Post it".
  const lateLog = opened?.type === 'tracker' && !opened.session ? tracker.logged : undefined;
  useEffect(() => {
    if (!lateLog) return;
    setOpened((o) => (o?.type === 'tracker' && !o.session ? { ...o, session: lateLog } : o));
  }, [lateLog?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  // The log entry being posted, as your log has it now: a score added from here ("Add score", Oct 6)
  // goes on the card straight away. Only its score and result follow, and the length of one that logged
  // itself, set on that same page (Dec 14, sessionLength.ts); which session it is stays held.
  const heldLog = opened?.session;
  const liveLog = heldLog ? sessions.find((x) => x.id === heldLog.id) : undefined;
  useEffect(() => {
    if (!liveLog) return;
    setOpened((o) => {
      if (!o?.session || o.session.id !== liveLog.id) return o;
      const length = liveLog.trackerMinutes === undefined ? null : { minutes: liveLog.minutes, trackerMinutes: liveLog.trackerMinutes };
      const sameLength = !length || (o.session.minutes === length.minutes && o.session.trackerMinutes === length.trackerMinutes);
      if (scoreText(o.session.sets) === scoreText(liveLog.sets) && o.session.won === liveLog.won && o.session.kind === liveLog.kind && sameLength) return o;
      const { sets: _s, won: _w, ...rest } = o.session;
      // What it was too, changed from here on a session the server logged for you (migration 185).
      const session: PracticeSession = { ...rest, kind: liveLog.kind, ...length, ...(liveLog.won !== undefined ? { won: liveLog.won } : {}), ...(liveLog.sets?.length ? { sets: liveLog.sets } : {}) };
      return o.type === 'tracker' ? { ...o, session } : { type: 'logged', session };
    });
  }, [liveLog?.id, scoreText(liveLog?.sets), liveLog?.won, liveLog?.kind, liveLog?.minutes, liveLog?.trackerMinutes]); // eslint-disable-line react-hooks/exhaustive-deps
  // A tennis session of yours with no score yet: a quiet "Add score" by its card (Oct 6), as on Share.
  const addScoreTo = liveLog && liveLog.userId === currentUserId && canScore(liveLog.kind) && !liveLog.fromSessionId && !liveLog.sets?.length ? liveLog.id : undefined;
  // Known to be an adult: a place on a post (below). "Share health data" starts on for
  // every age (owner, Oct 29: "Even under 18 should show heart rate for everyone").
  const adult = !!currentUser && !notKnownAdult(currentUser);
  const [attached, setAttached] = useState(!!opened);
  // One session, one post: whether this one is on a post of yours already.
  // The app may hold only the newest few of your posts, so they are asked
  // for fresh first; Share waits for that answer (or for it to fail).
  const [postsChecked, setPostsChecked] = useState(!opened && !trackerId);
  useEffect(() => {
    if (!opened) return undefined;
    let on = true;
    const done = () => { if (on) setPostsChecked(true); };
    // Five seconds at most: on a dead connection the answer can be a minute away, and Share would stay grey all of it.
    const cap = setTimeout(done, 5000);
    void actions.loadMySessionPosts().finally(done);
    return () => { on = false; clearTimeout(cap); };
  }, [!!opened]); // eslint-disable-line react-hooks/exhaustive-deps
  // The server's own post of a session that logged itself (migration 193) is not this session posted.
  const openedPosted = !!opened && posts.some((p) => p.authorId === currentUserId && !p.autoLogged && (opened.type === 'tracker' ? p.session?.activityId === opened.activity.id : p.session?.sessionId === opened.session.id));
  // Already posted: the stats come off, and this can only be a plain post.
  useEffect(() => { if (openedPosted) setAttached(false); }, [openedPosted]);
  // Opened on a session that is already posted (an old notification, a second tap): show that post
  // rather than a blank composer (Oct 3, owner). Not after Share here, which posts it on purpose.
  const postedId = openedPosted && opened ? posts.find((p) => p.authorId === currentUserId && !p.autoLogged && (opened.type === 'tracker' ? p.session?.activityId === opened.activity.id : p.session?.sessionId === opened.session.id))?.id : undefined;
  useEffect(() => {
    if (!params.activity || !postedId || sent.current) return;
    showToast({ title: 'You already posted this session', icon: 'checkmark-circle-outline' });
    router.replace(`/post/${postedId}`);
  }, [postedId]); // eslint-disable-line react-hooks/exhaustive-deps
  const withStats = attached && !openedPosted;
  // A session attached to a normal Post or Clip from "Add session stats".
  const [statsPick, setStatsPick] = useState<SessionPick | null>(null);
  // Attaching it logged it on the way (a tracker's session nobody had logged).
  const [justLogged, setJustLogged] = useState(false);
  // "Share health data": remembered on this phone for the next post, one choice per account.
  const [health, setHealth] = useHealthChoice(currentUserId);
  // The numbers a session's post shares: only those chosen that it has, a tracker's or (Oct 8) the ones typed into your log.
  const shareFor = (pick: SessionPick) => chosenShare(health, availableShare(numbersOf(pick)));
  // Opened from the weekly challenge: its tag starts the caption, which is what makes the clip an entry.
  // A challenge takes a clip and nothing else: no Post, Instant or Thread here,
  // the phone's videos open straight away, and a photo is never taken.
  const challenge = useMemo(() => challengeFor(), []);
  const entering = params.challenge === challenge.tag;
  // Whether a session's post opens the Share session screen once posted (sharesAfter, below): known before Share is tapped.
  useEffect(() => { warmShareAfterPost(currentUserId); }, [currentUserId]);
  // From "Trim to under a minute" on the posting strip (a clip too big to send): straight into Apple's trimmer.
  const trimming = params.trim === '1' && Platform.OS === 'ios';
  useEffect(() => { if (params.mode === 'story') router.replace('/hit'); }, [params.mode]);
  // A hit arrives here with its photo already taken: straight to the form.
  // The camera's photo travels in memory; the address only says one is waiting.
  const shotUri = params.shot === 'pending' ? takePendingShot() : params.shot;
  // Only while Instants are on (features/stories/instantsSwitch): otherwise an old or made-up
  // /compose?mode=hit link opens the Create menu rather than an Instant's form.
  const isHit = params.mode === 'hit' && !!shotUri && knownTennisFlags(currentUserId)?.instants === true;
  // A session being posted goes straight to the form too: the photo is optional.
  const [stage, setStage] = useState<Stage>(isHit ? 'form' : opened || trackerId || params.session || fromLive || handLog ? 'form' : 'choose');
  // The courts around you start loading while you pick and edit, so Add
  // location opens on a full list (it asks for the same spot, from the same cache).
  useEffect(() => {
    if (!currentUser) return;
    const mine = lastSeen[currentUser.id];
    const fix = detectedCoords ?? (mine ? { lat: mine.lat, lng: mine.lng } : null);
    // Not round a stand-in for a town that isn't known: Add location lists no court from there.
    if (homeIsStandIn(currentUser, fix)) return;
    const near = homeFor(currentUser, fix);
    void fetchCourts(near).catch(() => undefined);
    void fetchCourts(near, 25000).catch(() => undefined);
  }, [currentUser?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  // The Create box rises and grows into place with a small spring when it
  // opens, and plays that backwards when it closes, instead of only fading.
  const pop = useSharedValue(0);
  useEffect(() => { pop.value = withSpring(1, { damping: 25, stiffness: 190, mass: 0.8 }); }, [pop]);
  // Closing is its own motion, not the opening played backwards: from the
  // first frame the box starts fading, sinks a little and shrinks slightly,
  // and the dimmed page behind it fades with it, so everything leaves as one.
  const leave = useSharedValue(0);
  const popStyle = useAnimatedStyle(() => ({
    // (Solid almost at once: half see-through, the page's own words showed between the box's.)
    opacity: Math.min(1, pop.value * 4) * (1 - leave.value),
    transform: [
      { translateY: (1 - pop.value) * 28 + leave.value * 16 },
      { scale: (0.94 + 0.06 * pop.value) * (1 - 0.05 * leave.value) },
    ],
  }));
  // The dim alone, as the sheet a choice opened brings its own (openSheet).
  const undim = useSharedValue(0);
  const dimStyle = useAnimatedStyle(() => ({ opacity: (1 - leave.value) * (1 - undim.value) }));
  // The Create box never runs off a short screen: it is held to the screen's
  // height (inside the notch and home bar), its title and × stay put, and
  // the choices under them scroll if they still don't fit. Each choice is one
  // compact card (its icon beside its words), so they all show on a small
  // phone without a tighter set of sizes.
  const { height: windowH, width: windowW } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const menuMaxH = Math.max(320, windowH - insets.top - insets.bottom - 40);
  const navigation = useNavigation();
  const closing = useRef(false);
  // The step back once it has faded or slid away is this page's own: with another page opened over it meanwhile, once it is in front again.
  const leaveOnce = useOnceInFront(goBackNow);
  const closeMenu = () => {
    if (closing.current) return;
    closing.current = true;
    // The tab bar stays under the box (Oct 17); its veil fades with the box's own.
    markCreateLeaving();
    // The page's own fade would run after the box has already gone, leaving
    // an invisible layer that swallows taps for a moment; it is switched off
    // now, well before the page leaves.
    navigation.setOptions({ animation: 'none' });
    leave.value = withTiming(1, { duration: 210, easing: Easing.out(Easing.cubic) }, (done) => { if (done) runOnJS(leaveOnce)(); });
  };
  /*
   * A choice that opens a sheet (Schedule a hit, Session, a thread): one movement (Jan 1, owner: "The animations from
   * clicking + to open to clicking a hit ... have to be optimized way more"). The box goes as it is tapped and the page
   * behind stays dim until the sheet has its own; before, the box and the dim were cut in one frame, the page flashed
   * bright, and the sheet dimmed it again. On a phone this page stays under Schedule a hit, clear, and leaves with it: an
   * iPhone cannot swap one see-through page for another without a moment of neither. (Not under the others: they go on to
   * ordinary pages, and a page opened over this one would come up as a sheet.)
   */
  const boxOut = useRef<{ go: () => void }>(null);
  const openSheet = (href: Href) => {
    if (closing.current) return;
    closing.current = true;
    if (Platform.OS !== 'web' && href !== '/hit-request/new') { router.replace(href); return; }
    markCreateLeaving();
    boxOut.current?.go();
    if (Platform.OS === 'web') {
      // Two frames, so the box is on its way (by the browser itself) before the sheet is built.
      requestAnimationFrame(() => requestAnimationFrame(() => { handOverDim(); router.replace(href); }));
      return;
    }
    navigation.setOptions({ animation: 'none' });
    requestAnimationFrame(() => router.push(href));
    // Should the sheet never come, this page still goes.
    sheetLate.current = setTimeout(leaveOnce, 1500);
  };
  const sheetLate = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(sheetLate.current), []);
  // The sheet is up: its dim takes over from this one, and this page leaves as soon as it is in front again.
  useEffect(() => navigation.addListener('blur' as never, (() => {
    if (Platform.OS === 'web' || !closing.current) return;
    undim.value = withTiming(1, { duration: SHEET_DIM_IN_MS });
    leaveOnce();
  }) as never), [navigation, undim, leaveOnce]);
  // The box comes at once (app/_layout), and what opens from it, a post's own pages, leaves with the page's fade as ever.
  useEffect(() => { if (Platform.OS !== 'web' && stage !== 'choose' && !closing.current) navigation.setOptions({ animation: 'fade' }); }, [stage, navigation]);
  // While the box is up, the + in the tab bar can close it the same way.
  const closeRef = useRef(closeMenu);
  closeRef.current = closeMenu;
  // Before the first paint, so the bar never starts to leave when the box is opened from somewhere other than the +.
  useLayoutEffect(() => (stage === 'choose' ? registerCreateClose(() => closeRef.current()) : undefined), [stage]);
  // Android's Back does what each stage's own back does (set just before each
  // stage draws, below): the Create box closes the way its ✕ does, the editor
  // goes back to your photos, the caption back to the editor, a session's post
  // asks "Discard post?". Without it Back threw the whole post away at once.
  const stageBack = useRef<() => boolean>(() => false);
  useAndroidBack(() => stageBack.current());
  // Escape on a computer too.
  useEscapeStep(() => stageBack.current());
  // The website: the browser's Back (Android's back gesture there, Safari's edge swipe) takes the same step back once a
  // photo is picked (the photos, the post) or the caption written before one, so one habit-swipe never throws the photos and
  // words away. A session's post
  // with words, a title or a photo added and not saved asks "Discard post?" first, as its ×. Nothing picked or added,
  // and a hit, leave as before.
  useBrowserBack(() => {
    // (Share still asking: called off here too, as the page's own back does.)
    if (checking) callOffShare();
    if (mode === 'hit') return false;
    // (Saving: it waits, as the page's own back does.)
    if (logMode) return (added || busy) && !ticked ? stageBack.current() : false;
    const caption = mode === 'post' && !params.activity && !!body.trim();
    return (!!media || caption) && (stage === 'edit' || stage === 'form') ? stageBack.current() : false;
  });
  // A click on a tab in the side menu (a computer) closes the whole page, not one step of it, so the same photos and words
  // are asked about first; Discard goes on to that tab. Never once Post or Save is on its way.
  useTabLeave((go) => {
    if (mode === 'hit' || busy || ticked || (sent.current && !checking)) return false;
    const caption = mode === 'post' && !params.activity && !!body.trim();
    if (!(logMode ? added : (!!media || caption) && (stage === 'edit' || stage === 'form'))) return false;
    // Share is still asking about the words and your group: nothing has gone up yet, so it is asked about too, and that Share
    // is called off. Discard then never posts it (the app jumped to the group's feed from the tab just picked, or the photo
    // and words were lost, sweep Dec 30), and Keep editing finds the page as it was before Share.
    if (checking) callOffShare();
    confirm({ title: 'Discard post?', message: logMode || media ? undefined : 'Your caption won’t be kept.', confirmLabel: 'Discard', cancelLabel: 'Keep editing', destructive: true, onConfirm: go });
    return true;
  });
  const [mode, setMode] = useState<Mode>(isHit ? 'hit' : params.mode === 'story' ? 'story' : entering || trimming ? 'clip' : 'post');
  const [media, setMedia] = useState<PickedMedia | null>(isHit ? { uri: shotUri as string, label: 'Instant', kind: 'photo', thumbnailUrl: shotUri as string, orientation: 'portrait' } : null);
  // A session's post goes where its picture goes (owner, Oct 2): with a video
  // it is a Clip (under Clips, in the reel), otherwise a Post.
  const openedClip = (!!opened || liveOnly) && media?.kind === 'video';
  // A post is 4:5 upright, the way the feed shows it; a clip and a story fill a phone screen (9:16).
  const portraitRatio = mode === 'post' && !openedClip ? 4 / 5 : 9 / 16;
  // The pick as it came off the device. The editor always opens on this, so
  // a cut photo is never cut twice and a clip's edits can be revisited.
  const [picked, setPicked] = useState<PickedMedia | null>(null);
  // A carousel (Oct 15, owner: "select multiple photos, just posts though"):
  // the photos after the cover, in order. `media` and `picked` stay the cover,
  // so with one photo nothing here is any different from before. A plain post
  // fills it and, since Dec 14 (SEVERAL_PHOTOS_EVERYWHERE), a session's post
  // too; never a clip, a challenge entry, a story or an Instant.
  const [album, setAlbum] = useState<PickedMedia[]>([]);
  // What goes up with the post: every photo in order, the cover first (it is still imageUrl and the thumbnail). Left out with one.
  const photoList = mode === 'post' && media?.kind === 'photo' && media.uri && album.length
    ? [media.uri, ...album.map((a) => a.uri).filter((u): u is string => !!u)] : undefined;
  // Photos and videos together (Dec 22, owner: "For posts u can select multiple videos too in a carousel it can be photos
  // and videos"): every page in order, cover first. A video page goes up as its still in imageUrls and its clip in
  // slideVideos (migration 256); the post is a Post (not a Clip) with no single video, trim or crop of its own. Spread
  // last into every post made here, so it wins over the single-clip fields before it.
  const mixedCarousel = mode === 'post' && !!media?.uri && album.length > 0 && [media, ...album].some((s) => s.kind === 'video');
  const mixedFields = media && mixedCarousel ? {
    kind: 'note' as const, orientation: 'portrait' as const,
    imageUrl: pagePicture(media), thumbnailUrl: pagePicture(media),
    imageUrls: [media, ...album].map((s) => pagePicture(s) ?? ''),
    slideVideos: [media, ...album].map((s) => (s.kind === 'video' ? s.uri ?? '' : '')),
    videoUrl: undefined, trimStart: undefined, trimEnd: undefined, crop: undefined, speed: undefined, volume: undefined, muted: undefined, firstFrameAt: undefined,
  } : {};
  const [orientation, setOrientation] = useState<'portrait' | 'landscape'>('portrait');
  // What the edit step decided: where a clip starts and stops, how fast and how loud it plays, and its crop.
  const [edit, setEdit] = useState<Pick<EditedMedia, 'trimStart' | 'trimEnd' | 'muted' | 'volume' | 'speed' | 'crop' | 'coverAt'>>({});
  // (By account, and by the tracker's session, the timer's, or "by hand".)
  const wordsOf = (activityId?: string) => `${currentUserId}:${activityId ?? (fromLive ? fromLive.id : 'hand')}`;
  const [wordsBack] = useState(() => ((params.activity || fromLive || handLog) && lostWords?.of.includes(wordsOf(params.activity)) ? lostWords : null));
  useEffect(() => { if (wordsBack && lostWords === wordsBack) lostWords = null; }, [wordsBack]);
  const [body, setBody] = useState(wordsBack?.body ?? (entering ? `#${challenge.tag} ` : ''));
  // A session post's title (Dec 9, owner: "Let's do a title and then an optional decoration"): null until it is
  // changed, so it follows what the session was ("Morning practice", "Morning match"); `body` is then its description.
  const [titleText, setTitleText] = useState<string | null>(wordsBack?.titleText ?? null);
  const wordsNow = useRef({ body, titleText });
  wordsNow.current = { body, titleText };
  // When the preview says it was posted ("now"), fixed so the card does not change under you.
  const [previewAt] = useState(() => new Date().toISOString());
  const inChallenge = mode === 'clip' && new RegExp(`#${challenge.tag}\\b`, 'i').test(body);
  const [minutes, setMinutes] = useState('');
  // The minutes box shows "90 min" at rest and just the number while typing.
  const [minutesFocused, setMinutesFocused] = useState(false);
  const minutesInput = useRef<TextInput>(null);
  const minutesRow = useRef<View>(null);
  const reveal = useRevealOnFocus();
  // People tagged in the post: chips under the caption, added from a short search.
  const [tagged, setTagged] = useState<string[]>([]);
  // Opened from a court's page ("Post from here"): that court is already the place.
  // From Finish, where the session was started, for someone known to be an
  // adult only (a place on a post says where a minor plays: owner decision 7).
  // Since Oct 27 (audit #5) no place at all for someone not known to be an adult, typed or picked:
  // the server clears it too (migration 191).
  const [location, setLocation] = useState(adult ? params.courtName?.trim() || (fromLive ? livePlace(fromLive) : '') : '');
  // The court it was played on, when the location was picked from the courts list.
  // Only ever put on the post for someone known to be an adult (owner decision
  // 7, below): for anyone else the place goes on as words, without the court.
  const [court, setCourt] = useState<TaggedCourt | null>(() => {
    const lat = Number(params.lat); const lng = Number(params.lng); const name = params.courtName?.trim();
    if (params.courtId && name && params.lat && params.lng && Number.isFinite(lat) && Number.isFinite(lng)) return { id: params.courtId, name, lat, lng };
    return fromLive?.court && adult ? fromLive.court : null;
  });
  const [featureOk, setFeatureOk] = useState(true);
  // "Played at …?": the named court you are standing at right now (within
  // about 500 feet of where the phone says you are, with Location on), offered
  // once above Add location so a post lands on that court's page. Only the
  // phone's position at this moment: never your last shared spot, your
  // profile's city or a guess. Never for someone not known to be an adult: a
  // court tag says where a minor regularly plays (owner decision 7).
  const [nearCourt, setNearCourt] = useState<TaggedCourt | null>(null);
  const [nearWaved, setNearWaved] = useState(false);
  const canSuggest = !!currentUser && !notKnownAdult(currentUser) && locationEnabled;
  // Asked fresh as compose opens, not the spot the app noted when it started:
  // an app left open for days would otherwise offer Monday's court on
  // Wednesday. No answer within a few minutes' age, no suggestion.
  const [here, setHere] = useState<LatLng | null>(null);
  useEffect(() => {
    if (!canSuggest) { setHere(null); return undefined; }
    let on = true;
    // On iPhone and iPad quietly: compose opening never brings Apple's question (an "Allow Once" that ran out waits for a tap).
    getPosition({ quiet: Platform.OS === 'ios', recentMs: 3 * 60_000 }).then((r) => {
      // A spot that may be miles off can't tell which court you are at (sweep Dec 30).
      if (on) setHere(r.ok && !isRoughFix(r) ? { lat: r.lat, lng: r.lng } : null);
    }).catch(() => undefined);
    return () => { on = false; };
  }, [canSuggest]);
  const hereLat = here?.lat;
  const hereLng = here?.lng;
  useEffect(() => {
    if (!canSuggest || hereLat === undefined || hereLng === undefined) { setNearCourt(null); return undefined; }
    const at = { lat: hereLat, lng: hereLng };
    let on = true;
    const pick = (list: Court[]) => {
      if (!on) return;
      const nearest = courtRows(list, at).find((r) => r.c.name !== 'Tennis courts');
      setNearCourt(nearest && nearest.miles <= 0.1 ? { id: nearest.c.id, name: labelOf(nearest.c), lat: nearest.c.lat, lng: nearest.c.lng } : null);
    };
    const kept = peekCourts(at);
    if (kept) pick(kept);
    else fetchCourts(at).then(pick).catch(() => undefined);
    return () => { on = false; };
  }, [canSuggest, hereLat, hereLng]);

  // A session's post needs its stats or a picture; anything else needs a picture. With the stats on it waits for
  // the check of your posts even with a photo picked: sent before that, it would go up without its stats (sweep, Dec 14).
  const canSubmit = liveOnly || (opened ? (withStats ? postsChecked : !!media?.uri) : !!media?.uri && (mode !== 'clip' || media.kind === 'video'));
  // "Add session stats" is for a Post or a Clip, never a challenge entry (the
  // weekly clip stays exactly as it was) and never a story or an instant.
  const statsRow = !opened && !entering && !inChallenge && (mode === 'post' || mode === 'clip');
  const pickStats = () => openSessionPicker((pick, logged) => { setStatsPick(pick); setJustLogged(logged); });

  /*
   * "Log it" (Oct 2): a tracker's session opens here, the normal composer,
   * with the session's card at the top. What is added decides what it is: a
   * photo makes it a Post, a clip a Clip, nothing at all a Post that is the
   * session's card. "Save privately" (Oct 7; was "Just log it") puts it in
   * your log and your streak and posts nothing; "Post session" (was Share)
   * logs it and posts it. A session logged already ("Post it", "Try again")
   * has nothing left to choose: Post session alone. A live session's Finish
   * opens this same page (`fromLive`, above).
   */
  const fromHit = useState(() => {
    if (!params.hit) return null;
    const known = hitPrefill(params.hit);
    if (known) return known;
    const h = hitRequests.find((x) => x.id === params.hit);
    return h && currentUserId ? prefillFor(h, currentUserId, users) : null;
  })[0];
  /*
   * A session of yours already in your log, not posted yet (?session=, "Post it" from your log or after logging one by
   * hand): the same "Post it" page as a session your tracker logged for you, with Done and Post session along the foot
   * (Dec 20, owner, of the old form with "Session stats" over it: "This is not what the posting screen look like ...
   * It should look like this all of them should look like this").
   */
  const loggedOpen = opened?.type === 'logged' && opened.session.userId === currentUserId;
  const logNow = liveOnly || (!openedPosted && ((!!trackerId && (opened?.type === 'tracker' || (!opened && tracker.waiting))) || loggedOpen));
  // Once the session has opened here, this stays the "Log it" page: Share
  // posts it, which would otherwise turn it into the plain composer (stats
  // taken off) for the moment it takes to close.
  const wasLog = useRef(false);
  if (logNow && opened) wasLog.current = true;
  const logMode = logNow || wasLog.current;
  /*
   * A session's "Log it" page arrives as a sheet, never all at once (Oct 16,
   * owner: "The animation when you click log a session, it should be better
   * than a flash to new screen that pops up"). From the Session sheet (+ →
   * Session) or the Log a session list it is that same sheet growing: it
   * opens where that one stood, the dim already there, and glides up to the
   * top as its contents fade in (sheetHandOver). From anywhere else (Your
   * sessions, a notification's Log it) it rises from the bottom on the
   * sheets' spring. × with nothing added slides it back down before the page
   * goes, rather than it vanishing in one frame. With Reduce Motion honoured
   * (useReducedMotion) it only cross-fades.
   */
  const [handed] = useState(arrivingHeight);
  useEffect(() => { takeHandOver(); }, []);
  const calm = useReducedMotion();
  const riseY = useSharedValue(calm ? 0 : handed ? Math.max(0, windowH - handed) : windowH);
  const sheetIn = useSharedValue(calm ? 0 : 1);
  // Its contents start half there, never an empty card (review, Oct 16: the
  // arriving surface showed blank for a moment), and finish fading in the
  // same frame it first draws (useLayoutEffect, before the screen paints).
  const contentIn = useSharedValue(handed && !calm ? HAND_IN_FROM : 1);
  // The rows' own glide (LinearTransition, as a row opens or closes) starts once the page is up: before that, the
  // post's preview drawing in slid every row under it down while the page was still rising.
  const [rowsMove, setRowsMove] = useState(false);
  const rowsGlide = rowsMove ? LinearTransition.duration(220) : undefined;
  const risen = useRef(false);
  useLayoutEffect(() => {
    if (!logMode || risen.current) return;
    risen.current = true;
    if (calm) { sheetIn.value = withTiming(1, { duration: 200, easing: Easing.out(Easing.cubic) }, (ok) => { if (ok) runOnJS(setRowsMove)(true); }); return; }
    riseY.value = withSpring(0, RISE_SPRING, (ok) => { if (ok) runOnJS(setRowsMove)(true); });
    if (handed) contentIn.value = withTiming(1, { duration: 160, easing: Easing.out(Easing.cubic) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [logMode]);
  // It leaves the way the Create box does once saved (Save privately): fading, sinking a little, a touch smaller.
  const riseStyle = useAnimatedStyle(() => ({ opacity: sheetIn.value * (1 - leave.value), transform: [{ translateY: riseY.value + leave.value * 16 }, { scale: 1 - 0.05 * leave.value }] }));
  const riseBody = useAnimatedStyle(() => ({ opacity: contentIn.value }));
  const [away, setAway] = useState(false);
  const slidAway = useRef(false);
  const slideAway = () => {
    if (slidAway.current) return;
    slidAway.current = true;
    // Its own slide is the whole exit: the page's fade would only follow it.
    navigation.setOptions({ animation: 'none' });
    setAway(true);
    let left = false;
    const done = () => { if (left) return; left = true; leaveOnce(); };
    // Whatever happens to the animation, the page is not left open behind it.
    setTimeout(done, AWAY_MS + 200);
    if (calm) sheetIn.value = withTiming(0, { duration: 180 }, (ok) => { if (ok) runOnJS(done)(); });
    else riseY.value = withTiming(windowH, { duration: AWAY_MS, easing: Easing.bezier(0.4, 0, 1, 1) }, (ok) => { if (ok) runOnJS(done)(); });
  };
  // Logged before this page opened: what it was is already said.
  const openedLog = opened?.type === 'tracker' ? opened.session : loggedOpen && opened?.type === 'logged' ? opened.session : undefined;
  // Logged for you by the server, privately, and not posted yet (migration
  // 185, owner Oct 24): what it was (it starts as Practice), a match's result
  // and the score can still change here; Keep private just closes; Not
  // tennis? Remove takes it away for good.
  const autoOpen = !!openedLog?.autoLogged && opened?.type === 'tracker' && isTennisActivity(opened.activity) && !openedPosted;
  // Who sees it (migration 193): friends who follow you back unless you chose otherwise; Apple Health's (and
  // one the server holds back, Post.autoHeld) only you until you choose.
  const autoHeld = opened?.type === 'tracker' && posts.some((p) => !!p.autoHeld && isOwnAutoPostOf(p, currentUserId, opened.activity.id, openedLog?.id));
  const autoSeen = shownTo(autoLogSharing, opened?.type === 'tracker' ? opened.activity.source : null, currentUser, autoHeld);
  const autoKind = liveLog?.kind ?? openedLog?.kind ?? 'practice';
  const [autoError, setAutoError] = useState('');
  const changeAutoKind = (k: PracticeSession['kind'], result?: boolean) => {
    if (!liveLog) return;
    setAutoError('');
    void actions.setSessionKind(liveLog.id, k, result).catch((e: unknown) => setAutoError(e instanceof Error ? e.message : 'That didn’t save. Try again.'));
  };
  const inFront = useStillInFront();
  const dropFromUnder = useDropFromUnder();
  const gone = useRef(false);
  useEffect(() => { gone.current = false; return () => { gone.current = true; }; }, []);
  // Where a post or a log leaves you (the feed, the group's, the page before), for this page in front only. Left while Share
  // was asking, by an alert tapped or a link opened: it goes up all the same, the page you went to stays, and this one is
  // taken from under it (sweep Dec 30: the app jumped to the feed, and closed what had just been opened).
  const land = (go: () => void) => { if (inFront()) go(); else dropFromUnder(); };
  const removeIt = () => {
    if (opened?.type !== 'tracker') return;
    const id = opened.activity.id;
    confirm({
      title: 'Remove this session?',
      message: `It comes off your log and your streak, and won’t come back.${openedLog ? sessionPostGoes(openedLog) : ''}`,
      confirmLabel: 'Remove',
      destructive: true,
      onConfirm: () => {
        // (Left meanwhile: the page you went to stays.)
        void actions.removeAutoLog(id).then(() => { if (inFront()) goBackNow(); }).catch((e: unknown) => setAutoError(e instanceof Error ? e.message : 'That didn’t remove. Try again.'));
      },
    });
  };
  // A workout other than tennis (a run, a lift: Oct 5) logs as fitness, with
  // what it was kept on the log; it has no Practice/Match/Drills choice, no
  // result and nobody to tag. Tennis is exactly as it was.
  const workoutLog = opened?.type === 'tracker' && !isTennisActivity(opened.activity);
  const workoutSport = opened?.type === 'tracker' && !isTennisActivity(opened.activity) ? opened.activity.sport : undefined;
  const [kind, setKind] = useState<PracticeSession['kind']>(() => (workoutLog ? 'fitness' : fromHit?.kind ?? fromLive?.kind ?? 'practice'));
  const [kinds] = useState(() => (kind === 'drills' ? WITH_DRILLS : KINDS));
  // Opened cold, the workout can arrive after the page: fitness from then on.
  useEffect(() => { if (workoutLog) setKind('fitness'); }, [workoutLog]);
  const [won, setWon] = useState<'won' | 'lost' | null>(null);
  // The score (Oct 4, migration 91), your games first, on any tennis session (Oct 6): on a match, when one side took more sets it decides the result.
  const [score, setScore] = useState('');
  const scored = readScore(score);
  const scoreSets = canScore(kind) ? scored.sets : undefined;
  const decided = kind === 'match' ? setsWinner(scoreSets) : undefined;
  const pickedWon = decided !== undefined ? decided : kind === 'match' && won ? won === 'won' : undefined;
  // How long, in your log (Oct 3): simply the tracker's time, shown as one
  // line; a small Edit opens hours and minutes steppers, for a break taken off.
  // The post keeps the tracker's own time (the server writes it, migration 65).
  // From Finish: the clock's time (as the log sheet had it, Oct 6), on the
  // tracker's copy too; with no copy, the time the log and the post both take.
  const [logMinutes, setLogMinutes] = useState<number | null>(() => (liveTwins.waiting && liveMins !== liveTwins.waiting.minutes ? liveMins : null));
  const [editLength, setEditLength] = useState(false);
  // From a hit, its people are tagged already (Dec 29); one logged for you has its own kind, so its sides follow that.
  const hitPlayers = useHitPlayers(fromHit, openedLog?.kind ?? kind);
  const { players, setPlayers, touched: pickedWho } = usePickedPlayers(hitPlayers);
  const [opponentText, setOpponentText] = useState('');
  const [busy, setBusy] = useState<null | 'log' | 'share'>(null);
  // Share was tapped and the words are being checked (up to four seconds on a slow connection): the button shows
  // it from the tap. Its own state, not `busy`: shareFromLog has ways out that never clear that one.
  const [checking, setChecking] = useState(false);
  // Saved, and by which button: the moment plays on that button (a tick, the streak rolling up) before the page goes.
  const [ticked, setTicked] = useState<false | 'log' | 'share'>(false);
  const [logError, setLogError] = useState('');
  // Save privately (or Keep private) stays on the foot for the whole save: the session turns "logged" partway
  // through, which took that button away under the tick and stretched Post across.
  const justLogShown = useRef(!openedLog || autoOpen || loggedOpen);
  if (!busy && !checking && !ticked) justLogShown.current = !openedLog || autoOpen || loggedOpen;
  /*
   * "+ Add calories & heart rate" (Oct 8, owner: "yes add it"): on a timed
   * session with no tracker only (a tracker's own numbers win), folded away
   * until asked for, and only once the server keeps them (migration 154).
   * They go in your private log; the post shows them as "Share health data"
   * says, the same switch and rules as a tracker's. Not when your tracker's
   * copy of this same game is in your log already (liveTwins.logged): its
   * numbers are the ones that count.
   */
  const canType = manualStatsReady && liveOnly && !liveTwins.logged;
  const [statsOpen, setStatsOpen] = useState(false);
  const [kcalText, setKcalText] = useState('');
  const [hrText, setHrText] = useState('');
  // How many times Save met a number out of range since the boxes last changed: says why, and puts the caret there.
  const [statsAsked, setStatsAsked] = useState(0);
  const typedRead: ManualRead = canType && statsOpen ? readManualStats(kcalText, hrText) : {};
  // Each number on the card as soon as it is a good one (a heart rate half typed never takes the calories off with it).
  const typedNumbers: HealthNumbers | undefined = (() => {
    if (!canType || !statsOpen) return undefined;
    const k = keptKcal(wholeNumber(kcalText));
    const h = keptAvgHr(wholeNumber(hrText));
    return k || h ? { ...(k ? { kcal: k } : {}), ...(h ? { avgHr: h } : {}) } : undefined;
  })();
  const typedShare = chosenShare(health, availableShare(typedNumbers));
  const keysUp = useKeysUp();
  // The improved New post page (features/compose/newPostPage): admins first. Writing in place, Done while writing,
  // the @ names under the words, and Save privately as "Who can see it: Only me".
  // Posting as steps (features/compose/postFlow): step 1 your photos, step 2 the words and the choices. It is built on
  // the improved page's writing, so it has that page too.
  const steps = usePostSteps();
  const newPage = useNewPostPage() || steps;
  // Where a session's post gets its photo (features/compose/sessionPhotoLook): 'today', or the new A, B or C.
  const photoLook = useSessionPhotoLook();
  // A's empty place for the photo is as tall as the photo will be, unless the page is too short for it and the line
  // under it that has to show (fitPlace): then this shorter height (null: the photo's own).
  const [placeH, setPlaceH] = useState<number | null>(null);
  const placeFit = useRef({ shown: null as number | null, held: false });
  const fitPage = useRef<View>(null);
  const fitTop = useRef<View>(null);
  const fitLine = useRef<View | Text | null>(null);
  // Which way the next step slides in: from the right going on (Next, a fresh pick), from the left going back. From the +
  // menu's Post the page fades in over the menu's own dim, instead of taking the menu's place in one cut.
  const slideNext = useRef<null | 'on' | 'back' | 'menu'>(null);
  // Step 1 opened from step 2's photos: its back arrow returns to step 2 with everything kept, not to picking again.
  const fromTiles = useRef(false);
  // Step 1 with several photos (round 2): which one it opens on, the one being cropped (null: the carousel), and each
  // cropped photo's own first pick, so cropping it again starts from the whole photo.
  const [stepAt, setStepAt] = useState(0);
  const [cropAt, setCropAt] = useState<number | null>(null);
  const originals = useRef(new Map<string, PickedMedia>());
  // Step 2's post preview: the page's full width. Known from the window before the first frame (a phone's sheet has no
  // side lines), so the preview is there as the page rises; measuring it (stepBleed's onLayout) only corrects it.
  const [stepW, setStepW] = useState(() => (windowW <= SHEET_MAX ? windowW : SHEET_MAX - 2));
  const stepIn = () => (!steps || !slideNext.current ? undefined : slideNext.current === 'menu' ? FadeIn.duration(180).easing(EASE_OUT) : (slideNext.current === 'on' ? SlideInRight : SlideInLeft).duration(320).easing(Easing.bezier(0.32, 0.72, 0, 1)));
  // While a step slides in over the whole phone screen, the step it leaves keeps its ground under it (black from step 1,
  // the page from step 2), so the page behind the post (Community, the Feed) never shows between the two. Only for
  // the slide's length; a computer's centred sheet keeps the page and its dim around it as before.
  const [stepGround, setStepGround] = useState<null | 'black' | 'page'>(null);
  const stageWas = useRef(stage);
  useLayoutEffect(() => {
    const was = stageWas.current;
    stageWas.current = stage;
    const sliding = steps && windowW <= SHEET_MAX && !!slideNext.current && ((was === 'edit' && stage === 'form') || (was === 'form' && stage === 'edit'));
    if (!sliding) { setStepGround(null); return undefined; }
    setStepGround(was === 'edit' ? 'black' : 'page');
    const done = setTimeout(() => setStepGround(null), 360);
    return () => clearTimeout(done);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage]);
  const groundUnder = stepGround ? <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: stepGround === 'black' ? '#000' : colors.bg }]} /> : null;
  // Step 1 and the photo editor are black up under the iPhone's clock: its icons turn light while they are up, as on
  // every other black page (lib/statusBarStyle), and the theme's own come back on step 2.
  const blackUp = stage === 'edit' && !!media;
  useEffect(() => (blackUp ? holdLightStatusBar() : undefined), [blackUp]);
  const [writingNow, setWritingNow] = useState(false);
  const [onlyMe, setOnlyMe] = useState(false);
  const writer = useRef<PostWritingHandle>(null);
  const shownKind = openedLog?.kind ?? kind;
  const shownWon = openedLog ? (openedLog.kind === 'match' ? openedLog.won : undefined) : pickedWon;
  const shownSets = openedLog ? (canScore(openedLog.kind) ? openedLog.sets : undefined) : scoreSets;
  // What the workout was, while it is logged (or about to be) as fitness: "Run".
  const shownWorkout = shownKind === 'fitness' ? openedLog?.workout ?? workoutSport : undefined;
  const sessionFor = (logId?: string): SessionDetail | null => (opened && (opened.type === 'tracker' || loggedOpen) ? {
    ...(({ workout: _w, ...rest }) => rest)(statsOf(opened, shareFor(opened))),
    kind: shownKind,
    focus: loggedLabel({ kind: shownKind, won: shownWon, workout: shownWorkout }),
    ...(shownWorkout ? { workout: shownWorkout } : {}),
    ...(shownWon !== undefined ? { won: shownWon } : {}),
    ...(shownSets?.length ? { sets: shownSets } : {}),
    ...(logId ? { sessionId: logId } : {}),
  } : liveOnly ? {
    // A live session with no tracker, or one by hand: what a session logged by hand carries (sessionFromLogged), its time the log's.
    focus: loggedLabel({ kind: shownKind, won: shownWon }),
    minutes: logMinutes ?? liveMins,
    drills: [],
    kind: shownKind,
    day: byHandDay,
    ...(shownWon !== undefined ? { won: shownWon } : {}),
    ...(shownSets?.length ? { sets: shownSets } : {}),
    ...(logId ? { sessionId: logId } : {}),
    // Typed in (Oct 8): only the chosen ones, with the list, as sessionFromLogged puts them; the server reads them from the log.
    ...(typedNumbers ? { share: typedShare } : {}),
    ...(typedShare.includes('hr') && typedNumbers?.avgHr ? { avgHr: typedNumbers.avgHr } : {}),
    ...(typedShare.includes('kcal') && typedNumbers?.kcal ? { kcal: typedNumbers.kcal } : {}),
  } : null);
  // The day the session counts for (streak, hours, the week): the tracker's, or the live session's start.
  const logDay = opened?.type === 'tracker' ? activityDay(opened.activity) : loggedOpen && opened?.type === 'logged' ? opened.session.day : liveOnly ? byHandDay : null;
  // The time it goes in your log when it isn't edited: the tracker's, or the clock's.
  const baseMinutes = opened?.type === 'tracker' ? opened.activity.minutes : liveMins;
  const cardSession = logMode ? sessionFor() : null;
  // When it started, on the same clock as its day: the tracker's, or the live session's.
  const logHour = opened?.type === 'tracker' ? activityHour(opened.activity) : liveOnly ? byHandHour : null;
  // "Practice — how did it go?": the hint follows what it was, never a time
  // of day. Left empty, the post says when it started instead (Oct 25,
  // owner): "Morning match", "Evening practice"; a workout, "Morning run".
  const shownWhat = shownWorkout ? workoutName(shownWorkout) : KIND_LABEL[shownKind];
  const logHint = logDay ? shownWhat : '';
  const logCaption = logDay ? sessionTitle(shownWhat, { day: logDay, startHour: logHour }) : '';
  const logTitle = titleText ?? logCaption;
  // What the post goes up with: the title on the first line, the description (if any) under it (postTitle).
  const logBody = titledBody(logTitle, body, logCaption);
  // The post as it will go up, for the preview: Community's card draws exactly this.
  // (Posting as steps draws a plain post's preview too: step 2 is the post as the feed will show it.)
  const previewPost: Post | null = (logMode || steps) && media && currentUserId ? {
    // (A plain post's video is a post too, as it will be saved: its crop is made at 4:5, not in a clip's 9:16: cropIsTall.)
    id: 'compose-preview', authorId: currentUserId, kind: media.kind === 'video' && portraitRatio === 9 / 16 ? 'clip' : 'note', createdAt: previewAt, body: logMode ? logBody : body,
    orientation, trimStart: edit.trimStart, trimEnd: edit.trimEnd, muted: edit.muted, volume: edit.volume, speed: edit.speed, crop: edit.crop,
    imageUrl: media.kind === 'photo' ? media.uri : undefined,
    imageUrls: photoList,
    videoUrl: media.kind === 'video' ? media.uri : undefined,
    thumbnailUrl: media.thumbnailUrl ?? (media.kind === 'photo' ? media.uri : undefined),
    mediaLabel: media.label,
    ...mixedFields,
    location: (adult && location.trim()) || undefined,
    court: adult && location.trim() && court ? court : undefined,
    session: logMode ? cardSession ?? undefined : undefined,
    likedBy: [], commentIds: [], tags: [],
  } : null;
  // Posting as steps, a session with no picture yet: step 2 is still the post, as its card shows it without one. So is
  // a plain post before its picture (Dec 19, owner: "once you get to the point where you're gonna post something and
  // you're gonna write the caption choose a photo ... location. It should be the screen"): the + menu's Post opens here.
  const stepPost: Post | null = previewPost ?? (steps && currentUserId && (logMode || (mode === 'post' && !opened)) ? {
    id: 'compose-preview', authorId: currentUserId, kind: 'note', createdAt: previewAt, body: logMode ? logBody : body,
    location: (adult && location.trim()) || undefined, court: adult && location.trim() && court ? court : undefined,
    session: logMode ? cardSession ?? undefined : undefined, likedBy: [], commentIds: [], tags: [],
  } : null);
  const logInput = () => ({
    kind,
    won: pickedWon,
    ...(scoreSets ? { sets: scoreSets } : {}),
    players: canTagKind(kind) ? players : [],
    // From a hit, with nothing typed, anyone who couldn't be tagged for you is kept as private words, as before. Taken off by hand, they weren't there.
    opponent: canTagKind(kind) ? (opponentText.trim() || (fromHit && !pickedWho ? namesLeft(fromHit, players, users) : '')) : '',
    // Where it was, as the note ("At Alder Park"): the hit's place, else the court tagged here, so Your sessions names it.
    // From Finish, the place typed at Start when there was no court.
    note: fromHit?.place ? `At ${fromHit.place}` : loggedCourt() ? `At ${loggedCourt()!.name}` : fromLive?.place ? `At ${fromLive.place}` : undefined,
    ...(opened?.type === 'tracker' && logMinutes && logMinutes !== opened.activity.minutes ? { minutes: logMinutes } : {}),
    // A live session with no tracker: the clock's time, or the one picked under Edit.
    ...(liveOnly ? { minutes: logMinutes ?? liveMins } : {}),
    // Where it was played, kept in your log (migration 130): the court on the post, else the hit's.
    ...(loggedCourt() ? { courtId: loggedCourt()!.id } : {}),
    // Typed in by hand (Oct 8), a timed session with no tracker only.
    ...(typedRead.kcal ? { kcal: typedRead.kcal } : {}),
    ...(typedRead.avgHr ? { avgHr: typedRead.avgHr } : {}),
  });
  /** The court a session logged here was played at: the one tagged on the post, or the hit (or live session) it came from. */
  const loggedCourt = (): { id: string; name: string } | null => {
    if (location.trim() && court && isMapCourtId(court.id)) return { id: court.id, name: court.name };
    if (fromHit?.placeId && isMapCourtId(fromHit.placeId)) return { id: fromHit.placeId, name: fromHit.place };
    // Kept in your private log for anyone, as from a hit, even with no place on the post.
    if (fromLive?.court && isMapCourtId(fromLive.court.id)) return { id: fromLive.court.id, name: fromLive.court.name };
    return null;
  };
  /**
   * What a session logged here does next (Oct 5, owner: personal records and
   * Flyby): the "New record!" words when it beat one of your records, and,
   * a few seconds after, who else was at that court that day.
   */
  const afterLog = (logId: string | undefined, input: ReturnType<typeof logInput>, day: string, minutes: number) => {
    const me = currentUserId;
    if (!me) return { record: null as { title: string; body: string } | null, flyby: () => undefined };
    const sets = canScore(input.kind) ? input.sets : undefined;
    const added: PracticeSession = {
      id: logId ?? '__new', userId: me, day, minutes, kind: input.kind,
      won: input.kind === 'match' ? setsWinner(sets) ?? input.won : undefined, ...(sets ? { sets } : {}), createdAt: new Date().toISOString(),
    };
    const before = sessions.filter((x) => x.id !== logId);
    const record = recordToast(beatenBy(me, before, added, posts, stories), [added, ...before]);
    const at = loggedCourt();
    const people = users;
    return {
      record,
      flyby: (delayMs?: number) => flybyAfter({ courtId: at?.id, courtName: at?.name, day, ask: actions.flyby, users: () => people, skip: input.players?.map((x) => x.id), delayMs }),
    };
  };
  /*
   * Who was there (owner, Oct 3: "on a session the tag functions more like a
   * group thing"). A Post or a Clip with no session has one people row, Tag
   * people: Instagram's tags, nobody asked. Once the post carries a match or
   * a practice of yours (Log it, Post it, Add session stats) that row becomes
   * "Who was there", one list with one search: everyone in it is tagged on
   * the session (migration 62), asked to accept, and named on the post once
   * they do (the post updates itself; until then they read "Asked"). The
   * people are kept on the session, so they stay when a post fails. Anyone
   * tagged before the session went on moves into the list, and back out if
   * it comes off. A session someone else logged and tagged you in (your copy)
   * is theirs to tag: its list shows who logged it, and the server names the
   * whole group on your post (migration 77).
   */
  const peoplePick = logMode || withStats ? opened : statsRow ? statsPick ?? undefined : undefined;
  const logOf = (pick: SessionPick | undefined) => !pick ? undefined
    : pick.type === 'tracker' ? sessions.find((x) => x.userId === currentUserId && x.activityId === pick.activity.id) ?? pick.session
    : sessions.find((x) => x.id === pick.session.id) ?? pick.session;
  // "Log it" holds the log entry it opened with (none until Share logs it).
  const peopleLog = logMode ? openedLog : logOf(peoplePick);
  const peopleKind = logMode ? shownKind : peopleLog?.kind;
  const copyLog = peopleLog?.fromSessionId ? peopleLog : undefined;
  const groupMode = (!!peoplePick || liveOnly) && !copyLog && canTagKind(peopleKind) && (logMode || !!peopleLog);
  const peopleTags = groupMode && peopleLog && currentUserId ? tagsOnSession(sessionTags, peopleLog.id, currentUserId) : [];
  const standing = peopleTags.filter(isActive);
  const tagStatus: Record<ID, SessionTagStatus> = Object.fromEntries(peopleTags.map((t) => [t.taggedId, t.status]));
  // On a session already logged, what is changed here waits for Share; untouched, the list is the session's own.
  const [draft, setDraft] = useState<{ logId: ID; players: SessionPlayer[]; text: string } | null>(null);
  const drafted = !!peopleLog && draft?.logId === peopleLog.id ? draft : null;
  // From "How was the hit?" on a session already logged (one logged for you), its people are on the list already, unless
  // anyone was ever tagged on it or the list was changed here: then it is the session's own.
  const hitOnLog = !!peopleLog && peopleLog.id === openedLog?.id && !drafted && !pickedWho && hitPlayers.length > 0
    && !tagsOnSession(sessionTags, peopleLog.id, currentUserId, true).length;
  const whoPlayers: SessionPlayer[] = !groupMode ? [] : peopleLog ? drafted?.players ?? (hitOnLog ? hitPlayers : standing.map((t) => ({ id: t.taggedId, role: t.role }))) : players;
  const whoText = !groupMode ? '' : peopleLog ? drafted?.text ?? peopleLog.opponent ?? '' : opponentText;
  const setWho = (next: SessionPlayer[], text: string) => {
    if (peopleLog) setDraft({ logId: peopleLog.id, players: next, text });
    else { setPlayers(next); setOpponentText(text); }
  };
  // Post tags move into the list as the session goes on, and the people added here move back out if it comes off.
  const addedHere = whoPlayers.filter((p) => !standing.some((t) => t.taggedId === p.id)).map((p) => p.id);
  const addedRef = useRef<ID[]>(addedHere);
  addedRef.current = addedHere;
  const groupKey = groupMode ? peopleLog?.id ?? 'new' : '';
  const lastGroup = useRef(groupKey);
  useEffect(() => {
    const was = lastGroup.current;
    lastGroup.current = groupKey;
    if (groupKey && tagged.length) {
      const have = new Set(whoPlayers.map((p) => p.id));
      const next = [...whoPlayers];
      for (const id of tagged) if (!have.has(id) && id !== currentUserId) next.push({ id, role: nextRole(peopleKind ?? 'practice', next) });
      setWho(next, whoText);
      setTagged([]);
    } else if (!groupKey && was) {
      const back = addedRef.current;
      if (back.length) setTagged((now) => Array.from(new Set([...now, ...back])));
      setDraft(null);
      // The hit's own people come back with a match or a practice; a list changed by hand doesn't.
      if (pickedWho) setPlayers([]);
    }
  }, [groupKey]); // eslint-disable-line react-hooks/exhaustive-deps
  // A practice changed to a match: everyone picked was "with" you, so the sides are worked out again, as the log sheet does
  // (the hit's own people follow by themselves). Someone who accepted keeps theirs, and so does anyone whose side was
  // already set while it was a match.
  const lastPeopleKind = useRef(peopleKind);
  const sided = useRef<ID[]>([]);
  useEffect(() => {
    const was = lastPeopleKind.current;
    lastPeopleKind.current = peopleKind;
    if (was === 'match') sided.current = (peopleLog ? drafted?.players : pickedWho ? players : undefined)?.map((p) => p.id) ?? [];
    if (was !== 'practice' || peopleKind !== 'match' || !groupMode || !(peopleLog ? drafted : pickedWho)) return;
    setWho(rolesForMatch(whoPlayers, new Set([...sided.current, ...standing.filter((t) => t.status === 'accepted').map((t) => t.taggedId)])), whoText);
  }, [peopleKind]); // eslint-disable-line react-hooks/exhaustive-deps
  // The card in "Log it" shows them as the post will: anyone not accepted yet, faded.
  const cardPeople: CardPerson[] | undefined = !logMode ? undefined : whoPlayers.flatMap((p) => {
    const u = users.find((x) => x.id === p.id);
    return u ? [{ id: u.id, handle: u.handle, name: u.name, role: p.role, pending: tagStatus[p.id] !== 'accepted' }] : [];
  });
  // "Mira +1" with Mira's face, and "Asked" while anyone has still to answer.
  const whoFirst = whoPlayers.length ? users.find((u) => u.id === whoPlayers[0].id) : undefined;
  const whoValue = (() => {
    if (!whoPlayers.length) return whoText.trim() || undefined;
    const name = whoFirst ? firstName(whoFirst.name) || `@${whoFirst.handle}` : 'Someone';
    return whoPlayers.length > 1 ? `${name} +${whoPlayers.length - 1}` : name;
  })();
  const whoAsked = whoPlayers.some((p) => tagStatus[p.id] === 'pending');
  // Anyone on the list not asked yet is asked by saving, Keep private included: the row says so before it happens.
  const whoToAsk = whoPlayers.filter((p) => !tagStatus[p.id]);
  const whoAccessory = whoPlayers.length && whoValue ? (
    <View pointerEvents="none" style={styles.who} aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {whoFirst ? <Avatar name={whoFirst.name} seed={whoFirst.avatarSeed} uri={whoFirst.avatarUrl} size={24} /> : null}
      <Text style={styles.whoName} numberOfLines={1}>{whoValue}</Text>
      {whoToAsk.length || whoAsked ? <Text style={styles.whoAsked}>{whoToAsk.length ? 'Will be asked' : 'Asked'}</Text> : null}
    </View>
  ) : null;
  const pickWho = () => openWhoPlayed({
    kind: peopleKind ?? 'practice',
    players: whoPlayers,
    text: whoText,
    suggested: fromHit?.playerIds ?? [],
    status: tagStatus,
    declined: peopleTags.filter((t) => !isActive(t)).map((t) => ({ id: t.taggedId, status: t.status })),
    closed: peopleLog && currentUserId ? tagsOnSession(sessionTags, peopleLog.id, currentUserId, true).filter((t) => !isActive(t)).map((t) => t.taggedId) : [],
    onDone: setWho,
  });
  const whoRow = groupMode ? (
    <FormRow
      icon="people-outline"
      label="Who was there"
      value={whoAccessory ? undefined : whoValue}
      accessory={whoAccessory}
      accessibilityLabel={whoValue ? `Who was there, ${whoValue}${whoToAsk.length ? ', will be asked to accept when you save' : whoAsked ? ', asked to accept' : ''}` : 'Who was there'}
      chevron
      onPress={pickWho}
    />
  ) : null;
  // Your copy of someone's session: who logged it (the server names everyone who accepted).
  const copyTag = copyLog ? sessionTags.find((t) => t.taggedId === currentUserId && (t.mirroredSessionId === copyLog.id || t.sessionId === copyLog.fromSessionId)) : undefined;
  const copyBy = copyTag ? users.find((u) => u.id === copyTag.taggerId) : undefined;
  const copyRow = copyLog && peoplePick ? (
    <FormRow
      icon="people-outline"
      label="Who was there"
      value={copyBy ? `with ${firstName(copyBy.name)}` : undefined}
      accessibilityLabel={`Who was there: ${copyBy ? `${copyBy.name}, who logged it, ` : ''}and everyone who accepted. ${copyBy ? firstName(copyBy.name) : 'They'} can add people.`}
    />
  ) : null;
  // A session's people are tagged on the session, never as post tags; a post without one keeps its Instagram tags.
  const postTags = groupMode || copyRow ? undefined : tagged.length ? tagged : undefined;
  // "Only <group>" with someone tagged from outside it: said where they are picked, as they are never told and can't open it.
  const onlyFor = shareTo ? feedGroups.find((g) => g.id === shareTo) : undefined;
  const outsiders = onlyFor ? (postTags ?? []).filter((id) => !onlyFor.members.some((m) => m.id === id)).map((id) => firstName(users.find((u) => u.id === id)?.name ?? '') || 'Someone') : [];
  const firstOf = (id: ID) => firstName(users.find((u) => u.id === id)?.name ?? '') || 'They';
  // On Share, or Done: what was changed in the list goes on the session (asking anyone new); a name typed goes in your log.
  const applyWho = () => {
    if (!groupMode || !peopleLog || !(drafted || hitOnLog)) return;
    if (drafted && drafted.text.trim() !== (peopleLog.opponent ?? '').trim()) void actions.setSessionOpponent(peopleLog.id, drafted.text.trim()).catch(() => undefined);
    const same = whoPlayers.length === standing.length && whoPlayers.every((p) => standing.some((t) => t.taggedId === p.id && t.role === p.role));
    if (same) return;
    void actions.setSessionPlayers(peopleLog.id, whoPlayers).then((refused) => sayNotTagged(refused, firstOf)).catch(() => showToast({ title: 'Who played didn’t save', body: 'Check your connection and try again.', icon: 'alert-circle-outline' }));
  };
  const added = !!body.trim() || titleText !== null || !!media;
  // One of Save privately and Post session at a time, held from the first tap
  // (the `busy` state is a frame behind a quick second tap).
  const acting = useRef(false);
  /*
   * The streak this session makes, over the two buttons ("Day 6 streak", with
   * the flame): your log's own count (computeStats) with this session's day
   * in it. Held at the moment it saves, so the number can roll up from what
   * it was (the log, refreshed, would otherwise already have it).
   */
  const streakPreview = useMemo(() => (logMode && logDay ? tracker.streakWith(logDay) : null), [logMode, logDay, sessions, posts, stories]); // eslint-disable-line react-hooks/exhaustive-deps
  const [savedStreak, setSavedStreak] = useState<{ now: number; before: number } | null>(null);
  /** Saved: the tick on the button that did it, a reward tap, the streak rolling up. The page leaves a moment later. */
  const celebrate = (by: 'log' | 'share') => {
    setSavedStreak(streakPreview);
    setTicked(by);
    haptics.reward();
  };
  // The way out once saved, held while that moment plays. × (or Android's back) meanwhile takes it
  // straight away, and it runs once only: never the page's own way out and then a second back after it.
  const exitHeld = useRef<{ timer: ReturnType<typeof setTimeout>; run: () => void } | null>(null);
  const leaveAfter = (run: () => void, ms: number) => {
    const timer = setTimeout(() => { exitHeld.current = null; run(); }, ms);
    exitHeld.current = { timer, run };
  };
  const leaveNow = () => {
    const held = exitHeld.current;
    if (!held) return;
    exitHeld.current = null;
    clearTimeout(held.timer);
    held.run();
  };
  // A live session with no tracker, once logged here: a second try (Post session after a post that
  // didn't go up) uses that log, never a second one.
  const liveLogId = useRef<ID | null>(null);
  /** Logs the session this page is for: the tracker's (tracker.save), or a live session's by hand. Returns the log's id; throws if it did not save. */
  const saveLog = async (input: ReturnType<typeof logInput>): Promise<ID> => {
    if (!liveOnly) return tracker.save(input);
    if (liveLogId.current) return liveLogId.current;
    const id = await actions.logSession({
      minutes: input.minutes ?? liveMins,
      kind: input.kind,
      won: input.kind === 'match' ? input.won : undefined,
      ...(canScore(input.kind) && input.sets?.length ? { sets: input.sets } : {}),
      opponent: canTagKind(input.kind) ? input.opponent : '',
      day: byHandDay,
      ...(input.note ? { note: input.note } : {}),
      ...(input.courtId ? { courtId: input.courtId } : {}),
      ...(input.kcal ? { kcal: input.kcal } : {}),
      ...(input.avgHr ? { avgHr: input.avgHr } : {}),
    });
    liveLogId.current = id;
    // Each person tagged is asked to accept; anyone the server turns away is said after.
    const tagging = canTagKind(input.kind) ? input.players : [];
    // (Not waited for: they show as asked at once, and the page was held for a trip for each of them.)
    if (tagging.length) {
      void actions.setSessionPlayers(id, tagging).catch(() => []).then((refused) => sayNotTagged(refused, firstOf));
    }
    return id;
  };
  // When the save under way began (see leaveLog).
  const savingFrom = useRef(0);
  // It didn't save: said over the button, and in a note once this page isn't the one in front (it was said nowhere else, sweep Dec 30).
  const logNotSaved = () => {
    setLogError('That session didn’t save. Try again.');
    if (inFront()) return;
    const id = opened?.type === 'tracker' ? opened.activity.id : undefined;
    if (gone.current && (id || liveOnly) && (wordsNow.current.body.trim() || wordsNow.current.titleText !== null)) {
      lostWords = { of: [...(id ? [wordsOf(id)] : []), ...(fromLive || handLog ? [wordsOf()] : [])], ...wordsNow.current };
    }
    showToast({
      title: 'Your session didn’t save', icon: 'cloud-offline-outline', long: true,
      // (Still open under another page: it is all there to go back to.)
      body: !gone.current ? 'It’s still in New post. Go back to it to try again.' : 'Check your connection and log it again.',
      ...(gone.current && id ? { action: { label: 'Try again', onPress: () => router.push({ pathname: '/compose', params: { activity: id } }) } } : {}),
    });
  };
  /** Logged (here or elsewhere): a live session it came from is done with, and its bar goes. */
  const liveLogged = () => { if (fromLive) actions.endLiveSession(); };
  // Save privately: into your log and your streak, nothing posted. A tick, a reward tap, the streak rolling up, and the page sinks away.
  const runJustLog = async () => {
    if (acting.current || ticked || !logDay) return;
    // A score that isn't one yet says why, and nothing is logged.
    if (!openedLog && canScore(kind) && scored.problem) { setLogError(scored.problem); return; }
    // A typed number out of range says why, by its box, and nothing is logged.
    if (typedRead.problem && !liveLogId.current) { setStatsAsked((n) => n + 1); return; }
    acting.current = true;
    const day = logDay;
    savingFrom.current = Date.now();
    setBusy('log');
    setLogError('');
    const input = logInput();
    let logId: string | undefined;
    try {
      try { logId = await saveLog(input); } catch (e) {
        // Logged already (on another phone, say): that is what was asked for.
        if (!(e instanceof Error && e.message === 'Already logged.')) throw e;
      }
      liveLogged();
      setBusy(null);
      celebrate('log');
      const streak = streakPreview ?? tracker.streakWith(day);
      const minutes = input.minutes ?? baseMinutes;
      const next = afterLog(logId, input, day, minutes);
      // A match against someone: your head to head with them takes this page's place, and says it instead of the note.
      const head = inFront() ? headToHeadAfter({ sessionId: logId, kind: input.kind, players: input.players, text: input.opponent, after: { to: 'back' } }) : null;
      leaveAfter(() => {
        if (head && inFront()) { router.replace(head); next.flyby(5500); return; }
        land(closeMenu);
        // With an Instagram button on it: the session as a story picture. A beaten record is the moment instead.
        showLogged(minutes, { kind: input.kind, won: input.won, sets: input.sets, workout: input.kind === 'fitness' ? workoutSport : undefined }, streak, logId, next.record);
        // Then who else was at that court today, once the first note has been read.
        next.flyby(next.record ? 5500 : undefined);
      }, CELEBRATE_MS);
    } catch {
      acting.current = false;
      setBusy(null);
      logNotSaved();
    }
  };
  const justLog = () => {
    if (!added) { void runJustLog(); return; }
    confirm({
      title: 'Save privately?',
      message: media?.kind === 'video' ? 'Your caption and clip won’t be posted.' : media ? `Your caption and ${photoList ? 'photos' : 'photo'} won’t be posted.` : 'Your caption won’t be posted.',
      confirmLabel: 'Save',
      onConfirm: () => { void runJustLog(); },
    });
  };
  // × logs nothing: the session stays "Not logged yet" (a live one, "Finished · Log it" on its bar). Anything written or added is asked about first.
  const leaveLog = () => {
    // Saved, and on its way out: now rather than in a moment (and only once).
    if (ticked) { leaveNow(); return; }
    // Saving: nothing can be called back any more, so nothing is asked, and it waits, as Edit post does. "Discard" was
    // answered here and the session and its post went up all the same (sweep Dec 30). A save that takes very long holds
    // nobody: the page goes then, and what was sent still goes up.
    if (busy) { if (Date.now() - savingFrom.current > SAVE_HOLDS_MS) slideAway(); return; }
    // (Post still asking about the words: called off, so Discard never posts it.)
    if (checking) callOffShare();
    if (!added) { slideAway(); return; }
    confirm({ title: 'Discard post?', confirmLabel: 'Discard', cancelLabel: 'Keep editing', destructive: true, onConfirm: slideAway });
  };
  // Keep private, or Done when others see it (logged for you already): closes, and a live session it came from is done with.
  const keepPrivate = () => {
    // Who was there goes on the session either way: it is in your log already, and Done keeps what the row says.
    const go = () => { applyWho(); liveLogged(); slideAway(); };
    if (!added) { go(); return; }
    // What is lost is said first: "Keep private" reads as keeping the photo too, privately (sweep, Dec 14).
    const lost = media ? (media.kind === 'video' ? 'Your clip won’t be kept.' : photoList ? 'Your photos won’t be kept.' : 'Your photo won’t be kept.') : 'Your words won’t be kept.';
    confirm({ title: 'Discard post?', message: `${lost} ${whoToAsk.length ? `${whoValue} will still be asked to accept. ` : ''}${loggedOpen || autoSeen === 'private' ? 'The session stays in your log, private.' : `The session stays in your log. ${seenByLine(autoSeen)}.`}`, confirmLabel: 'Discard', cancelLabel: 'Keep editing', destructive: true, onConfirm: go });
  };
  const hideIt = () => {
    // From Finish: the live session thrown away, asked first (a tracker's copy of it stays waiting, as it was).
    if (fromLive) {
      confirm({ title: 'Discard this session?', message: 'The time won’t be logged.', confirmLabel: 'Discard', cancelLabel: 'Keep it', destructive: true, onConfirm: () => { actions.discardLiveSession(); goBackNow(); } });
      return;
    }
    if (opened?.type !== 'tracker') return;
    const id = opened.activity.id;
    confirm({ title: workoutLog ? 'Hide this workout?' : 'Hide this session?', message: 'It won’t count toward your streak.', confirmLabel: 'Hide', destructive: true, onConfirm: () => { actions.dismissActivity(id); goBackNow(); } });
  };

  /*
   * Strava's share after saving (Oct 15, owner: "Like strava"): a post that
   * carries a session opens the Share session screen by itself once it is
   * posted, over the feed it lands on (features/share/afterPost.ts). Never
   * for a challenge entry (any clip or video with this week's tag is one:
   * features/challenge/weekly), nor for a post to one group only, which stays
   * out of everything public; and no longer once you have closed that screen
   * three times running without sharing.
   */
  const sharesAfter = (session: SessionDetail | null | undefined, groupId?: string | null) => {
    if (!session || groupId || !currentUserId) return false;
    if ((mode === 'clip' || media?.kind === 'video') && new RegExp(`#${challenge.tag}\\b`, 'i').test(body)) return false;
    return opensAfterPost(currentUserId);
  };

  // A quick second tap on Share would post it twice.
  const sent = useRef(false);
  // What is in the boxes once the words have been looked at, not as they were at the tap (refusedAsTyped).
  const going = useRef({ words: [] as string[], can: false, go: () => {} });
  // Which Share is asking: one called off meanwhile (useTabLeave) does nothing when its answer lands.
  const shareTurn = useRef(0);
  const callOffShare = () => { shareTurn.current += 1; sent.current = false; setChecking(false); };
  // Why the last Share was turned down, while that note is up: it goes once a group is picked or Share is tapped again. It
  // stays 9 seconds, and stood over "Posted" (sweep Dec 30).
  const whyNot = useRef<number | null>(null);
  const clearWhyNot = () => { if (whyNot.current !== null) takeBackToast(whyNot.current); whyNot.current = null; };
  const pickShareTo = (to: string | null) => { clearWhyNot(); setShareTo(to); };
  const submit = () => {
    if (!canSubmit || groupWaiting || groupGone || photosComing || sent.current) return;
    sent.current = true;
    clearWhyNot();
    const turn = (shareTurn.current += 1);
    // Words CourtSide refuses (migration 117) are said here, before a photo or
    // clip starts going up, and the draft stays as it is.
    if (shareTo || going.current.words.some((t) => t.trim())) setChecking(true);
    // Taken out of the group while writing (sweep Dec 29): the page closed, the server said no, and the photo and words were
    // gone with it. Your groups are asked for again first; no answer in 3 seconds goes on, and the server has the last word.
    const inIt = shareTo ? Promise.race([actions.stillInFeedGroup(shareTo).catch(() => null), new Promise<null>((done) => setTimeout(() => done(null), 3000))]) : null;
    void Promise.all([refusedAsTyped(actions.wordsRefused, () => going.current.words), inIt]).then(([refused, still]) => {
      if (turn !== shareTurn.current) return;
      setChecking(false);
      if (still === false) {
        sent.current = false;
        haptics.reject();
        whyNot.current = showToast({ title: 'You’re not in that group anymore', body: 'Pick Everyone or one of your groups to share.', icon: 'people-outline', long: true });
        return;
      }
      // Changed meanwhile to something that can't be shared (the words taken out): it stays, with Share greyed.
      if (!refused && !going.current.can) { sent.current = false; return; }
      if (!refused) { going.current.go(); return; }
      sent.current = false;
      haptics.reject();
      whyNot.current = showToast({ title: BLOCKED_WORDS_NOTE, body: 'Change them and share again.', icon: 'alert-circle-outline', long: true });
    });
  };
  const submitNow = () => {
    // The page goes at once, and the bar's + stands where Share did: a double tap's second is let go.
    catchSecondTap();
    if (mode === 'story' || mode === 'hit') {
      actions.addStory({
        caption: body.trim() || undefined,
        imageUrl: media?.kind === 'photo' ? media.uri : undefined,
        videoUrl: media?.kind === 'video' ? media.uri : undefined,
        mediaLabel: mode === 'hit' ? 'Instant' : media?.label,
        thumbnailUrl: media?.thumbnailUrl ?? (media?.kind === 'photo' ? media.uri : undefined),
      });
      land(landOnFeed);
      return;
    }

    if ((opened || liveOnly) && logMode) { void shareFromLog(); return; }

    if (opened) {
      // The stats go on only while attached (and never twice: once your posts
      // were checked, one already carrying it takes them off), and such a
      // post is never offered for CourtSide's Instagram (the server holds
      // that rule too). Not a post type of its own: a Clip with a video, a
      // Post otherwise, as from "Add session stats".
      const stats = withStats && postsChecked;
      const session = stats ? statsOf(opened, shareFor(opened)) : undefined;
      const shareAfter = inFront() && sharesAfter(session, shareTo);
      applyWho();
      const postId = actions.addPost({
        kind: openedClip ? 'clip' : 'note',
        orientation,
        trimStart: edit.trimStart, trimEnd: edit.trimEnd, muted: edit.muted, volume: edit.volume, speed: edit.speed, crop: edit.crop,
        // With the session's stats on it, the post's title is the session's and the caption its description (postTitle).
        body: stats ? titledBody(pickCaption(opened), body, pickCaption(opened)) : body.trim(),
        tags: hashtagsIn(body),
        taggedUserIds: postTags,
        location: (adult && location.trim()) || undefined,
        court: adult && location.trim() && court && !groupPost ? court : undefined,
        featureOk: stats || groupPost ? false : featureOk ? undefined : false,
        groupId: shareTo ?? undefined,
        imageUrl: media?.kind === 'photo' ? media.uri : undefined,
        imageUrls: photoList,
        videoUrl: media?.kind === 'video' ? media.uri : undefined,
        mediaLabel: media?.label,
        thumbnailUrl: media?.thumbnailUrl ?? (media?.kind === 'photo' ? media.uri : undefined),
        firstFrameAt: firstFrameAt(media, edit.trimStart),
        ...mixedFields,
        session,
      }, { quiet: shareAfter });
      const firstPost = !posts.some((p) => p.authorId === currentUserId && !p.autoLogged && (p.isFirst || !p.archived));
      land(() => { if (shareTo) openGroupFeed(shareTo); else landAfterPost({ kind: openedClip ? 'clip' : 'note', session, imageUrl: media?.kind === 'photo' ? media.uri : undefined, videoUrl: media?.kind === 'video' ? media.uri : undefined, mediaLabel: media?.label }); });
      // Then the Share session screen over the feed, Strava's way (sharesAfter). It says "Posted" itself, so no note does (quiet).
      if (shareAfter) openShareAfterPost(postId);
      // Said once the post has actually landed, never while it is still going up (or if it fails).
      if (firstPost) whenLanded(postId, () => setTimeout(() => showToast({ title: 'Your first post is up', body: 'Tap to invite the people you hit with.', icon: 'people-outline', href: '/invite?first=1' }), 1800));
      // A session posted at a court: who else was there that day, once it has landed (Flyby, migration 130).
      if (stats) flybyForPost(postId, opened, firstPost);
      return;
    }

    const onCourt = Number(minutes);
    // A session from "Add session stats" rides on the Post or Clip, which stays
    // a Post or a Clip (and lands under Posts or Clips on the profile). Like a
    // post made from a session, it is never offered for CourtSide's Instagram.
    const stats = statsRow && statsPick ? statsOf(statsPick, shareFor(statsPick)) : undefined;
    const session: SessionDetail | undefined = stats ?? (onCourt > 0 ? { focus: 'On court', minutes: onCourt, drills: [] } : undefined);
    const shareAfter = inFront() && sharesAfter(session, shareTo);
    applyWho();
    const postId = actions.addPost({
      kind: mode === 'clip' ? 'clip' : 'note',
      orientation,
      // The cover's moment is the editor's own bookmark, not part of the post.
      trimStart: edit.trimStart, trimEnd: edit.trimEnd, muted: edit.muted, volume: edit.volume, speed: edit.speed, crop: edit.crop,
      body: body.trim(),
      tags: hashtagsIn(body),
      taggedUserIds: postTags,
      location: (adult && location.trim()) || undefined,
      court: adult && location.trim() && court && !groupPost ? court : undefined,
      featureOk: stats || groupPost ? false : featureOk ? undefined : false,
      groupId: shareTo ?? undefined,
      imageUrl: media?.kind === 'photo' ? media.uri : undefined,
      imageUrls: photoList,
      videoUrl: media?.kind === 'video' ? media.uri : undefined,
      mediaLabel: media?.label,
      thumbnailUrl: media?.thumbnailUrl ?? (media?.kind === 'photo' ? media.uri : undefined),
      firstFrameAt: firstFrameAt(media, edit.trimStart),
      ...mixedFields,
      session,
    }, { quiet: shareAfter });
    // The first post is the moment to ask who they hit with, but only after
    // they have seen it go up: a light nudge on the feed, not a whole screen.
    const firstPost = !posts.some((p) => p.authorId === currentUserId && !p.autoLogged && (p.isFirst || !p.archived));
    land(() => { if (shareTo) openGroupFeed(shareTo); else landAfterPost({ kind: mode === 'clip' ? 'clip' : 'note', session, imageUrl: media?.kind === 'photo' ? media.uri : undefined, videoUrl: media?.kind === 'video' ? media.uri : undefined, mediaLabel: media?.label }); });
    // With a session on it, the Share session screen over the feed (sharesAfter), as above.
    if (shareAfter) openShareAfterPost(postId);
    if (firstPost) whenLanded(postId, () => setTimeout(() => showToast({ title: 'Your first post is up', body: 'Tap to invite the people you hit with.', icon: 'people-outline', href: '/invite?first=1' }), 1800));
    if (stats && statsPick) flybyForPost(postId, statsPick, firstPost);
  };

  /** A post carrying a session, at a court (not a group's): Flyby for that session's day, once the post has landed. */
  const flybyForPost = (postId: string | undefined, pick: SessionPick, firstPost: boolean) => {
    if (!location.trim() || !court || groupPost || !isMapCourtId(court.id)) return;
    const day = pick.type === 'tracker' ? activityDay(pick.activity) : pick.session.day;
    const at = court;
    const people = users;
    whenLanded(postId, () => flybyAfter({ courtId: at.id, courtName: at.name, day, ask: actions.flyby, users: () => people, delayMs: firstPost ? 5400 : 1500 }));
  };

  // Share from "Log it": log it first (unless it already is), then post it (postFromLog).
  const shareFromLog = async () => {
    if ((opened?.type !== 'tracker' && !liveOnly && !loggedOpen) || !logDay || acting.current) { sent.current = false; return; }
    if (!openedLog && !tracker.logged && canScore(kind) && scored.problem) { setLogError(scored.problem); sent.current = false; return; }
    if (typedRead.problem && !liveLogId.current) { setStatsAsked((n) => n + 1); sent.current = false; return; }
    acting.current = true;
    const day = logDay;
    savingFrom.current = Date.now();
    setBusy('share');
    setLogError('');
    let logId = openedLog?.id ?? tracker.logged?.id ?? liveLogId.current ?? undefined;
    // Logged here and now (not before this page opened): it can beat a record.
    const freshLog = !logId;
    const shareInput = logInput();
    if (openedLog) applyWho();
    // Logged already from here (a Save privately that came back, say): the people picked go on it now.
    else if (logId && canTagKind(kind) && players.length) {
      const id = logId;
      void actions.setSessionPlayers(id, players).then((refused) => sayNotTagged(refused, firstOf)).catch(() => undefined);
    }
    if (!logId) {
      try { logId = await saveLog(shareInput); } catch (e) {
        // Logged already on another phone: post it all the same; the server
        // finds that log and puts what it says on the post (migration 65).
        if (!(e instanceof Error && e.message === 'Already logged.')) {
          setBusy(null);
          logNotSaved();
          sent.current = false;
          acting.current = false;
          return;
        }
      }
    }
    postNow.current(logId, freshLog, day, shareInput);
  };
  // The post for a session just saved, with the log's kind and result for the first draw; the server writes them again
  // from the log (migration 65). Made from the boxes as they are by then, not as they were at the tap: a word put right
  // while the session was being saved was dropped (sweep Dec 30).
  const postFromLog = (logId: string | undefined, freshLog: boolean, day: string, shareInput: ReturnType<typeof logInput>) => {
    const trackerActivity = opened?.type === 'tracker' ? opened.activity : null;
    liveLogged();
    const firstPost = !posts.some((p) => p.authorId === currentUserId && !p.autoLogged && (p.isFirst || !p.archived));
    // Logged, but the server didn't keep the score (a practice's, before migration 136): the post goes
    // up without it, as the server will show it, and the note after says so.
    const scoreGone = freshLog && tookScoreNotKept(logId);
    const postSession = sessionFor(logId);
    if (postSession && scoreGone) delete postSession.sets;
    const shareAfter = inFront() && sharesAfter(postSession);
    let postId: string | undefined;
    try {
      postId = actions.addPost({
        kind: openedClip ? 'clip' : 'note',
        orientation,
        trimStart: edit.trimStart, trimEnd: edit.trimEnd, muted: edit.muted, volume: edit.volume, speed: edit.speed, crop: edit.crop,
        body: logBody,
        tags: hashtagsIn(logBody),
        taggedUserIds: postTags,
        location: (adult && location.trim()) || undefined,
        court: adult && location.trim() && court ? court : undefined,
        featureOk: false,
        imageUrl: media?.kind === 'photo' ? media.uri : undefined,
        imageUrls: photoList,
        videoUrl: media?.kind === 'video' ? media.uri : undefined,
        mediaLabel: media?.label,
        thumbnailUrl: media?.thumbnailUrl ?? (media?.kind === 'photo' ? media.uri : undefined),
        firstFrameAt: firstFrameAt(media, edit.trimStart),
        ...mixedFields,
        session: postSession ?? undefined,
      }, { quiet: shareAfter });
    } catch {
      // Logged, but the post did not go: the session waits in Your sessions, ready to post.
      land(landOnFeed);
      const again = trackerActivity ? { activity: trackerActivity.id } : logId ? { session: logId } : null;
      showToast({ title: 'Logged. The post didn’t go up.', icon: 'alert-circle-outline', ...(again ? { action: { label: 'Try again', onPress: () => router.push({ pathname: '/compose', params: again }) } } : {}) });
      return;
    }
    // Posted: the tick on Post session and the streak rolling up, then on to the feed, where it goes up,
    // and (Strava's way, sharesAfter) the Share session screen over it. That says "Posted" itself, so no
    // note does (quiet), and how the upload is going is told there, not on the strip over this moment.
    celebrate('share');
    const shareId = shareAfter ? postId : undefined;
    if (shareId) setUploadAside(shareId, true);
    // A match against someone, logged here or given its other player here: your head to head with them, over the page it
    // lands on; Continue goes on to the Share session screen when that was next.
    const nowAcross = !freshLog && !!peopleLog && !standing.some((t) => t.role === 'opponent') && !(peopleLog.opponent ?? '').trim();
    const head = (freshLog || nowAcross) && inFront()
      ? headToHeadAfter({ sessionId: logId, kind: freshLog ? shareInput.kind : openedLog?.kind, players: freshLog ? shareInput.players : whoPlayers, text: freshLog ? shareInput.opponent : whoText, after: shareId ? { to: 'share', post: shareId } : { to: 'back' } })
      : null;
    const posted = { kind: openedClip ? 'clip' : 'note', session: postSession ?? undefined, imageUrl: media?.kind === 'photo' ? media.uri : undefined, videoUrl: media?.kind === 'video' ? media.uri : undefined, mediaLabel: media?.label };
    leaveAfter(() => {
      // (Not opened over another page: how the upload is going is then on the strip again.)
      if (shareId && !inFront()) setUploadAside(shareId, false);
      land(() => { landAfterPost(posted); if (head) router.push(head); else if (shareId) openShareAfterPost(shareId); });
    }, CELEBRATE_SHARE_MS);
    const next = afterLog(freshLog ? logId : undefined, shareInput, day, shareInput.minutes ?? baseMinutes);
    const record = freshLog ? next.record : null;
    // Said once the post has actually landed, never while it is still going up (or if it fails).
    if (firstPost) whenLanded(postId, () => setTimeout(() => showToast({ title: 'Your first post is up', body: 'Tap to invite the people you hit with.', icon: 'people-outline', href: '/invite?first=1' }), 1800));
    else if (scoreGone) whenLanded(postId, () => setTimeout(() => showToast({ title: 'Posted without the score', body: 'Scores aren’t ready yet. Add it later from Your sessions.', icon: 'alert-circle-outline', long: true, href: popUp.posted(postId) }), 600));
    // A beaten record is the moment: "New record!" on gold, with the same Instagram button (none over the Share session screen: it is up).
    else if (record) whenLanded(postId, () => setTimeout(() => { haptics.reward(); showToast({ title: record.title, body: record.body, glyph: 'record', href: popUp.posted(postId), ...(shareId ? {} : { action: shareAction({ post: postId, session: logId }) }) }); }, 600));
    // Otherwise "Posted" with an Instagram button: the session as a story
    // picture, from the post once it has landed, from your log until then.
    // Not with the Share session screen up: it is that, already open.
    else if (!shareId) whenLanded(postId, () => setTimeout(() => showToast({ title: 'Posted', body: 'Share it to your story too.', icon: 'checkmark', href: popUp.posted(postId), action: shareAction({ post: postId, session: logId }) }), 600));
    // Then who else was at that court today (the post, landed, is how the server knows you were there too).
    whenLanded(postId, () => next.flyby(600 + (firstPost ? 4800 : record ? 5500 : 3000)));
  };

  const postNow = useRef(postFromLog);
  postNow.current = postFromLog;

  // Each pick's number, so photos still on their way for one pick never land on the next (addPhotos).
  const pickNo = useRef(0);
  const pick = (next: PickedMedia | null, rest: PickedMedia[] = []) => {
    if (!next) return;
    // A challenge entry is a clip. The phone's library shows only videos for
    // it; a browser's file box can still offer a photo, which is turned away.
    if (entering && next.kind !== 'video') { setPickError(`The ${challenge.title.toLowerCase()} challenge takes a clip. Pick a video.`); return; }
    pickNo.current += 1;
    addToBank(next);
    rest.forEach(addToBank);
    // A fresh pick starts a fresh carousel (or none: a single pick clears it).
    setAlbum(rest);
    setPicked(next);
    setMedia(next);
    setOrientation(next.orientation ?? 'portrait');
    setEdit({});
    setStepAt(0);
    setCropAt(null);
    // Back from the editor, "Log it" shows the length as its one line again.
    setEditLength(false);
    // A clip or photo goes through the edit step first; a hit already has its shot.
    slideNext.current = 'on';
    setStage(mode === 'hit' ? 'form' : 'edit');
  };

  // Straight to the phone's library from the + menu; a cancel leaves the menu up.
  const [pickError, setPickError] = useState('');
  // While a video is being picked and converted (a few seconds on iPhone), the box says so.
  const [preparing, setPreparing] = useState<null | 'video' | 'photo' | 'all'>(null);
  // The ring closes fully before the note goes, so it is seen to finish.
  const [prepDone, setPrepDone] = useState(false);
  // One library at a time: a tap on the clip button in the moment before the
  // challenge opens the library by itself would otherwise ask for a second.
  const picking = useRef(false);
  /**
   * Several picked at once for a post (a plain one or a session's): one is
   * today's post, photo or video. Several are a carousel, the first the cover: photos and videos together since Dec 22
   * (owner: "For posts u can select multiple videos too in a carousel it can be photos and videos"). A video with no
   * still to show it by (a browser that could not read a frame) is left out, and said so.
   */
  const pickMany = (list: PickedMedia[]) => {
    if (list.length === 1) { pick(list[0]); return; }
    const pages = list.filter((m) => !!m.uri && (m.kind === 'photo' || !!m.thumbnailUrl));
    if (!pages.length) { setPickError('Those couldn’t be opened. Try picking them again.'); return; }
    if (pages.length < list.length) showToast({ title: 'A video was left out', body: 'Its picture couldn’t be read here. Try adding it again.', icon: 'images-outline' });
    pick(pages[0], pages.slice(1, CAROUSEL_MAX));
  };
  /**
   * The carousel in a new order (Dec 22, owner: "And you should be able to reorder them too"): the first is the cover.
   * A cover that changes keeps the old one's first pick, so cropping it again starts from the photo as picked.
   */
  const arrange = (list: PickedMedia[]) => {
    const [first, ...rest] = list;
    if (!first) return;
    if (first !== media) {
      if (picked && picked !== media && media?.uri) originals.current.set(media.uri, picked);
      setMedia(first);
      setPicked((first.uri && originals.current.get(first.uri)) || first);
      setOrientation(first.orientation ?? 'portrait');
      setEdit({});
    }
    setAlbum(rest);
  };
  // These photos, the first of them the cover, uncut, as it was picked.
  const leadWith = ([first, ...rest]: PickedMedia[]) => {
    if (!first) return;
    // Its own copy, so the editor knows it as one already chosen: Back there keeps it (a fresh pick's Back drops it).
    setMedia({ ...first });
    setPicked(first);
    setOrientation(first.orientation ?? 'portrait');
    setEdit({});
    setAlbum(rest);
  };
  // The carousel's own ✕: the cover out makes the next photo the cover.
  const removePhoto = (index: number) => {
    if (index === 0) { leadWith(album); return; }
    setAlbum((was) => was.filter((_, k) => k !== index - 1));
  };
  // Its +: straight to your photos and videos (a post's) for as many as are left of the ten. On a phone, one library at a
  // time and the app's ring in the + while what was picked is got ready, as a first pick has (fetchMedia); in a
  // browser the ring is there while several files are read (videos take a moment each).
  const [adding, setAdding] = useState(false);
  const mediaNow = useRef(media);
  mediaNow.current = media;
  const addPhotos = () => {
    const room = CAROUSEL_MAX - 1 - album.length;
    const phone = Platform.OS !== 'web';
    if (room <= 0 || (phone && picking.current)) return;
    if (phone) picking.current = true;
    const hold = phone ? setTimeout(() => setAdding(true), 600) : null;
    const forPick = pickNo.current;
    pickPostMedia(room, { photosOnly: mode !== 'post', onReading: phone ? undefined : () => setAdding(true) })
      .then((list) => {
        // Videos too on a post (Dec 22), each with the still it is shown by.
        const photos = (list ?? []).filter((m) => !!m.uri && (m.kind === 'photo' || (mode === 'post' && !!m.thumbnailUrl)));
        // Said here too, as a first pick says it (pickMany).
        if (list && photos.length < list.length && pickNo.current === forPick) showToast({ title: 'A video was left out', body: mode === 'post' ? 'Its picture could not be read here. Try adding it again.' : 'Only photos can be added here.', icon: 'images-outline' });
        // Something else picked while these were being got ready: they were for the photo before it.
        if (!photos.length || pickNo.current !== forPick) return;
        photos.forEach(addToBank);
        // The one photo there was taken out meanwhile (✕): these are the post's photos now, the first its cover.
        if (!mediaNow.current) { leadWith(photos); return; }
        setAlbum((was) => [...was, ...photos].slice(0, CAROUSEL_MAX - 1));
      })
      .catch((err) => showToast({ title: 'Couldn’t add those', body: err instanceof Error ? err.message : String(err), icon: 'alert' }))
      .finally(() => {
        setAdding(false);
        if (!hold) return;
        clearTimeout(hold);
        picking.current = false;
      });
  };
  // Photos picked and not on the page yet: getting several ready takes the phone seconds, and a Post tapped meanwhile
  // would go up without them, so Post waits (its button is off while the ring turns). Not for a clip, which posts as it
  // always did; a browser's photos are there at once.
  const photosComing = SEVERAL_PHOTOS_EVERYWHERE && (adding || ((preparing === 'photo' || preparing === 'all') && !prepDone));
  going.current = { words: [body, logMode ? logTitle : '', location], can: canSubmit && !groupWaiting && !groupGone && !photosComing, go: submitNow };
  // Where from first: "Take photo", "Record video" or "Choose from library" (see askMediaSource).
  // `many` is only ever set by "Create a post" (and its own way back to the
  // library) and, since Dec 14, by a session's post; never read from `mode`,
  // which is set in the same tap and so not yet changed when this runs.
  const openDevice = (selection: 'video' | 'photo' | 'all', many = false) => askMediaSource(selection, (source) => { void fetchMedia(selection, source, many); });
  const fetchMedia = async (selection: 'video' | 'photo' | 'all', source: MediaSource = 'library', many = false) => {
    if (picking.current) return;
    picking.current = true;
    setPickError('');
    // The phone never says when the library closes and the converting starts,
    // so the note waits out the library's own slide-up rather than flashing
    // under it. A browser converts nothing, so it says nothing there.
    const hold = Platform.OS === 'web' ? null : setTimeout(() => setPreparing(selection), 600);
    let chosen: PickedMedia | null = null;
    let failed = false;
    try {
      if (many && source !== 'trim' && selection !== 'video') {
        const list = await fromSourceMany(source, selection, CAROUSEL_MAX);
        chosen = list?.[0] ?? null;
        if (list?.length) pickMany(list);
      } else {
        chosen = await fromSource(source, selection);
        if (chosen) pick(chosen);
      }
    } catch (err) {
      failed = true;
      setPickError(err instanceof Error ? err.message : String(err));
    } finally {
      picking.current = false;
      if (hold) clearTimeout(hold);
      setPrepDone(true);
      setTimeout(() => { setPreparing(null); setPrepDone(false); }, 300);
    }
    // Entering the challenge, this box is only the way to your videos:
    // closing them without a pick closes it too, back to the challenge.
    // (A pick that failed stays, with the reason and a way to try again.)
    if (entering && !chosen && !failed) closeMenu();
  };

  // Entering the challenge on a phone (or trimming a clip that was too big):
  // no menu, straight into your videos, once the box has finished arriving (the phone will not open its library
  // over a page still on its way in). A browser opens its file box only from
  // a tap, so there the one clip button waits for that tap.
  useEffect(() => {
    if ((!entering && !trimming) || isHit || Platform.OS === 'web') return undefined;
    let opened = false;
    const open = () => { if (opened) return; opened = true; void fetchMedia('video', trimming ? 'trim' : 'library'); };
    const events = navigation as unknown as { addListener: (name: string, fn: (e?: { data?: { closing?: boolean } }) => void) => () => void };
    const stop = events.addListener('transitionEnd', (e) => { if (!e?.data?.closing) open(); });
    // In case the page never says it has arrived.
    const fallback = setTimeout(open, 700);
    return () => { opened = true; clearTimeout(fallback); stop(); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // "Add photos" on a session that logged itself, or "Add a photo to…" for one (features/posts/addPhotos; Dec 18, owner:
  // "it should never be hard to find"): posting it is how its photo goes on, so on a phone the photo picker opens by
  // itself once the page is up, as the page's own "Add a photo" would. A browser opens its file box only from a tap, so
  // there the page's "Add a photo" is the way, right at its top.
  useEffect(() => {
    if (params.photo !== '1' || Platform.OS === 'web' || isHit || entering || trimming) return undefined;
    let opened = false;
    const open = () => { if (opened) return; opened = true; openDevice('all', SEVERAL_PHOTOS_EVERYWHERE); };
    const events = navigation as unknown as { addListener: (name: string, fn: (e?: { data?: { closing?: boolean } }) => void) => () => void };
    const stop = events.addListener('transitionEnd', (e) => { if (!e?.data?.closing) open(); });
    const fallback = setTimeout(open, 700);
    return () => { opened = true; clearTimeout(fallback); stop(); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Where it was: "Played at …?" when you are standing at a court, or Add location. Never for
  // someone not known to be an adult (owner decision 7; Oct 27 audit #5): a place says where a minor plays.
  const placeRows = !adult ? null : (
    <>
                  {/* Never for a workout away from a court (a run, a lift): "Played at" is for tennis. */}
                  {!location && nearCourt && !nearWaved && !workoutLog && (mode === 'post' || mode === 'clip' || logMode) ? (
                    <FormRow
                      line
                      lead={<CourtGlyph size={16} color={colors.brand} />}
                      label={`Played at ${nearCourt.name}?`}
                      accessibilityLabel={`Played at ${nearCourt.name}? Tap to tag it`}
                      onPress={() => { setLocation(nearCourt.name); setCourt(nearCourt); }}
                      control={
                        <Pressable accessibilityRole="button" accessibilityLabel="Not this court" hitSlop={12} onPress={() => setNearWaved(true)} style={({ pressed }) => pressed && { opacity: PRESS_DIM }}>
                          <Ionicons name="close" size={18} color={colors.textFaint} />
                        </Pressable>
                      }
                    />
                  ) : null}
                  {location ? (
                    <FormRow
                      line
                      lead={court && adult ? <CourtGlyph size={16} color={colors.brand} /> : <Ionicons name="location" size={20} color={colors.brand} />}
                      label={location}
                      accessibilityLabel={`Location: ${location}. Tap to change it`}
                      onPress={() => openPlacePicker((value, picked) => { setLocation(value); setCourt(picked ?? null); }, location)}
                      control={
                        <Pressable accessibilityRole="button" accessibilityLabel="Remove location" hitSlop={12} onPress={() => { setLocation(''); setCourt(null); }} style={({ pressed }) => pressed && { opacity: PRESS_DIM }}>
                          <Ionicons name="close-circle" size={18} color={colors.textFaint} />
                        </Pressable>
                      }
                    />
                  ) : (
                    <FormRow line icon="location-outline" label="Add location" chevron onPress={() => openPlacePicker((value, picked) => { setLocation(value); setCourt(picked ?? null); }, location)} />
                  )}
    </>
  );

  // Step 2's photos (features/compose/postFlow): along the top, small, in order, the cover first; a tap goes back to
  // step 1 with everything kept. With none yet (a session), an "Add photos" tile where they will go, as Strava has.
  const toPhotos = (at = 0) => { slideNext.current = 'back'; fromTiles.current = true; setStepAt(at); setCropAt(null); setStage('edit'); };
  // Round 2 (owner, Dec 14: "make the post so that it looks like the real post how it would"): with a picture, step 2's
  // top IS the post as the feed will draw it (GalleryStepPreview), its words typed in place, several photos a carousel.
  // `empty`: the new looks' place for the photo (sessionPhotoLook A and B), in the picture's own frame until there is one.
  // On a session's post, the × beside Edit takes off the picture shown, as the post's own top did (LogComposerTop): with
  // more photos the next one moves up; alone, the post is back to having none.
  const removeShown = (at: number) => { if (album.length) { removePhoto(at); return; } setMedia(null); setPicked(null); setEdit({}); };
  // A session's words come as a maker, so a "Score before the photo" card can put its picture between them (StepWriting).
  const stepPreview = (words: StepWriting, empty?: React.ReactNode) => (stepPost && currentUser ? (
    <View style={styles.stepBleed} onLayout={(e) => { const w = Math.round(e.nativeEvent.layout.width); if (w && w !== stepW) setStepW(w); fitPlace(); }}>
      {stepW ? <GalleryStepPreview post={stepPost} author={currentUser} width={stepW} writing={words} onEdit={media ? toPhotos : undefined} onRemove={logMode && media ? removeShown : undefined} empty={empty} emptyHeight={photoLook === 'A' ? placeH ?? undefined : undefined} startAt={stepAt} /> : null}
    </View>
  ) : null);
  // A with no photo yet: its place is the photo's own 4:5, so on a short screen it pushed the line under it, the one that
  // has to show (Logged for you, or what it was), under the Post foot. The place is drawn shorter, only as much as that
  // line needs to sit clear of the foot, and never shorter than a wide photo (16:9), so it still reads as the photo's
  // place. Found as the page opens, before it shows on a phone; kept once the page is touched or written in, so nothing
  // moves under a finger. The foot's room is the page's own (DOCK_ROOM), the tallest the foot is, streak line and all.
  const fitPlace = () => {
    // Off since Dec 19 (owner: "Make sure the posting screen is in the portrait mode, not like a square"): the place
    // keeps the photo's own portrait shape, and the page scrolls to what is under it.
    if (!PLACE_SHRINKS) return;
    const fit = placeFit.current;
    const page = fitPage.current;
    const line = fitLine.current;
    const top = fitTop.current;
    if (fit.held || !logMode || photoLook !== 'A' || media || !page || !line || (steps ? !stepW : !top)) return;
    const room = (newPage && !autoOpen && !steps ? spacing.xxl : DOCK_ROOM) + insets.bottom + spacing.sm;
    const fitTo = (frameW: number, full: number) => page.measure((_x, _y, _w, pageH) => {
      line.measureLayout(page, (_lx, lineY, _lw, lineH) => {
        if (fit.held || !pageH || !full) return;
        const shown = fit.shown ?? full;
        const want = Math.min(full, Math.max(Math.round(frameW * 9 / 16), shown - (lineY + lineH - (pageH - room))));
        const next = want >= full - 0.5 ? null : Math.round(want);
        if (Math.abs((next ?? full) - shown) >= 1) setPlaceH(next);
      }, () => undefined);
    });
    if (steps) {
      const computer = stepW >= GALLERY.phoneUnder;
      const size = pictureSize(computer ? GALLERY.column : stepW, computer);
      fitTo(size.width, size.height);
    } else top?.measure((_x, _y, w) => { const frameW = w + 2 * spacing.lg; if (w) fitTo(frameW, Math.min(TOP_FRAME_MAX, frameW * 5 / 4)); });
  };
  useLayoutEffect(() => {
    placeFit.current.shown = placeH;
    if (writingNow || keysUp) placeFit.current.held = true;
    fitPlace();
  });
  const stepShots = media ? [media, ...(media.kind === 'photo' || mode === 'post' ? album : [])] : [];
  const stepCanAdd = !media || (mode === 'post' && album.length < CAROUSEL_MAX - 1);
  const stepPhotos = (
    <View style={styles.stepPhotos}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.stepPhotoRow} keyboardShouldPersistTaps="handled">
        {stepShots.map((shot, i) => (
          <Press
            key={shot.uri ?? i}
            accessibilityRole="button"
            accessibilityLabel={i === 0 ? (stepShots.length > 1 ? 'Edit photos. Photo 1, the cover' : media?.kind === 'video' ? 'Edit clip' : 'Edit photo') : `Edit photos. Photo ${i + 1}`}
            onPress={() => toPhotos(i)}
            style={styles.stepPhoto}
          >
            {shot.thumbnailUrl || shot.uri ? <Image accessibilityIgnoresInvertColors source={{ uri: shot.thumbnailUrl ?? shot.uri }} resizeMode="cover" style={StyleSheet.absoluteFill} /> : null}
            {shot.kind === 'video' ? <Ionicons name="play" size={18} color={colors.onMedia} style={styles.tileBadge} /> : null}
          </Press>
        ))}
        {stepCanAdd ? (
          <Press
            accessibilityRole="button"
            accessibilityLabel={media ? 'Add more photos' : 'Add photos'}
            accessibilityState={{ busy: !!preparing || adding }}
            onPress={media ? addPhotos : () => { void openDevice('all', SEVERAL_PHOTOS_EVERYWHERE); }}
            style={[styles.stepPhoto, styles.stepAdd]}
          >
            {preparing || adding ? <PreparingRing size={22} done={prepDone} /> : <Ionicons name={media ? 'add' : 'images-outline'} size={22} color={colors.textMuted} />}
            <Text style={styles.stepAddText} maxFontSizeMultiplier={TextScale.CARD}>{media ? 'Add more' : 'Add photos'}</Text>
          </Press>
        ) : null}
      </ScrollView>
      {pickError ? <Text style={styles.pickError}>{pickError}</Text> : null}
    </View>
  );

  if (stage === 'choose') stageBack.current = () => { closeMenu(); return true; };
  // A choice (Dec 28, owner: "The create page could use a little bit of polishing on UI"): the same cards in the same order,
  // each with its icon in a round tile beside its words, one short line under the name, so all are the same height.
  const choiceTile = (icon: React.ReactNode, on = false) => <View style={[styles.choiceTile, on && styles.choiceTileOn]}>{icon}</View>;
  const choiceWords = (label: string, note: string) => <View style={styles.choiceWords}><Text style={styles.choiceLabel}>{label}</Text><Text style={styles.choiceNote}>{note}</Text></View>;
  // (A key of its own, so the page after it is drawn afresh and can fade in.)
  if (stage === 'choose') return <View key="menu-stage" style={styles.choiceBackdrop}>
    <Reanimated.View pointerEvents="none" style={[StyleSheet.absoluteFill, dimStyle]}><SheetBackdrop /></Reanimated.View>
    <Pressable accessibilityRole="button" accessibilityLabel="Close create menu" onPress={closeMenu} style={StyleSheet.absoluteFill}/>
    {entering || fromGroup ? null : <CourtAhead />}
    <BoxOut ref={boxOut}><Reanimated.View style={[styles.choiceSheet, { maxHeight: menuMaxH }, popStyle]}>
      <View style={styles.choiceHeader}><Text style={styles.choiceTitle}>{entering ? challenge.title : 'Create'}</Text><Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={closeMenu} hitSlop={11} style={({ pressed }) => pressed && { opacity: PRESS_DIM }}><Ionicons name="close" size={22} color={colors.textMuted}/></Pressable></View>
      <ScrollView style={styles.choiceScroll} contentContainerStyle={styles.choiceList} bounces={false} showsVerticalScrollIndicator={false}>
      {/* Find a hit (Dec 30, owner: "it needs to be in the + where u go to schedule a hit"): join a hit near you, or say when you’re free. */}
      {entering || fromGroup ? null : <Press accessibilityRole="button" accessibilityLabel="Find a hit" onPress={() => router.replace('/find-hit')} style={styles.choiceOption}>
        {choiceTile(<Ionicons name="search" size={CHOICE_ICON} color={colors.text}/>)}{choiceWords('Find a hit', 'Near you, or say when you’re free.')}
      </Press>}
      {/* Schedule a hit (Dec 28, owner: "The plus button should also have another thing which allows you to add a hit or
          schedule a hit"): the same sheet Community opens. Not from a group: its page has its own "Set up a hit". */}
      {entering || fromGroup ? null : <Press accessibilityRole="button" accessibilityLabel="Schedule a hit" onPress={() => openSheet('/hit-request/new')} style={styles.choiceOption}>
        {choiceTile(<Ionicons name="calendar-outline" size={CHOICE_ICON} color={colors.text}/>)}{choiceWords('Schedule a hit', 'Pick a time and find a player.')}
      </Press>}
      {/* Session (Oct 6, owner chose "A": one card for both, so the menu stays five cards): a card like the
          others. Tapped, it opens the Session sheet (new-session.tsx; Oct 16, owner: "do a with week strip"):
          your week, Start a session, your tracker's sessions waiting to log, and Log one yourself. It took the
          place of a small two-row menu (Start now / Log a past one). While one is going the card opens that
          one instead, never the sheet; finished and not logged yet, its log. */}
      {entering || fromGroup ? null : <Press
        accessibilityRole="button"
        accessibilityLabel={!liveSession ? 'Session. Start one now, or log one you’ve played' : liveState(liveSession) === 'finished' ? 'Log your finished session' : 'Session in progress. Open it'}
        onPress={() => (!liveSession ? openSheet('/new-session') : liveState(liveSession) === 'finished' && !liveSession.hitId ? finishLive(liveSession, actions, { open: () => openLiveLog('replace') }) : router.replace(livePage(liveSession)))}
        style={styles.choiceOption}
      >
        {choiceTile(<Ionicons name={liveSession ? 'radio-button-on' : 'stopwatch-outline'} size={CHOICE_ICON} color={liveSession ? colors.open : colors.text}/>, !!liveSession)}
        {(() => {
          const status = liveSession ? [liveState(liveSession) === 'finished' ? 'Finished' : `Started ${startWords(liveSession)}`, livePlace(liveSession)].filter(Boolean).join(' · ') : null;
          return choiceWords(!liveSession ? 'Session' : liveState(liveSession) === 'finished' ? 'Log your session' : 'Session in progress', status ?? 'Start one now, or log a past one.');
        })()}
      </Press>}
      {/* Clip is gone from the menu (Dec 19, owner: "maybe we just get rid of clip and we just only make a post and you can
          do both pictures and videos on post"): Post takes a photo or a video. Entering a challenge, which wants a video,
          keeps it as its one way in. */}
      {!entering ? null : <Press accessibilityRole="button" accessibilityLabel={entering ? `Choose your clip for the ${challenge.title} challenge` : 'Create a clip'} onPress={() => { setMode('clip'); void openDevice('video'); }} style={[styles.choiceOption, entering && styles.choiceChallenge]}>
        {choiceTile(preparing === 'video' ? <PreparingRing size={CHOICE_ICON} done={prepDone} /> : <Ionicons name={entering ? 'trophy-outline' : 'videocam-outline'} size={CHOICE_ICON} color={entering ? colors.brand : colors.text}/>)}{choiceWords(entering ? 'Choose your clip' : 'Clip', preparing === 'video' ? 'Getting your video ready — shrinking it so it posts fast.' : entering ? `A video from your phone. #${challenge.tag} is already in the caption.` : 'Share a video from your device.')}
      </Press>}
      {/* Entering the challenge: the clip is the only way in, so nothing else is offered. */}
      {entering ? null : <Press accessibilityRole="button" accessibilityLabel="Create a post" onPress={() => { setMode('post'); if (steps) { slideNext.current = 'menu'; setStage('form'); } else void openDevice('all', true); }} style={styles.choiceOption}>
        {choiceTile(preparing === 'all' ? <PreparingRing size={CHOICE_ICON} done={prepDone} /> : <Ionicons name="images-outline" size={CHOICE_ICON} color={colors.text}/>)}{choiceWords('Post', preparing === 'all' || preparing === 'video' ? 'Getting it ready…' : 'Share a photo or a video.')}
      </Press>}
      {pickError ? <Text style={styles.pickError}>{pickError}</Text> : null}
      {/* Order (Dec 28, owner: "Maybe orient the order better too"): plan it, play it, share it, talk about it — a hit, a
          session, a post, a thread, then an Instant. */}
      {/* From a group: no Thread or Instant either (they post to everyone; fromGroup above). */}
      {entering || fromGroup ? null : <Press accessibilityRole="button" accessibilityLabel="Create a thread or question" onPress={() => openSheet('/ask')} style={styles.choiceOption}>
        {choiceTile(<Ionicons name="chatbubbles-outline" size={CHOICE_ICON} color={colors.text}/>)}{choiceWords('Thread or question', 'Ask the community anything.')}
      </Press>}
      {/* Instants are held back until the server's flag:instants says so (features/stories/instantsSwitch, owner Oct 8): no card, and no gap where it was. */}
      {entering || fromGroup || !flagsOn.instants ? null : <Press accessibilityRole="button" accessibilityLabel="Take an Instant" onPress={() => router.replace('/hit')} style={styles.choiceOption}>
        {choiceTile(<Ionicons name="camera-outline" size={CHOICE_ICON} color={colors.text}/>)}{choiceWords('Instant', 'A photo that stays up for a day.')}
      </Press>}
      </ScrollView>
    </Reanimated.View></BoxOut>
  </View>;

  if (stage === 'edit' && media) {
    // Back from the caption, the editor reopens on the original pick with
    // everything it decided last time still in place. A photo's zoom, turn
    // and drag are not carried back (it reopens uncut); its frame choice is.
    const source = picked ?? media;
    const returning = media !== source;
    const initial = source.kind === 'video'
      ? { ...edit, orientation: returning ? orientation : undefined, cover: media.thumbnailUrl, coverFrom: media.coverFrom }
      : { orientation: returning ? orientation : undefined };
    // Back means "wrong one": straight back into your photos to pick again,
    // not out to the menu. Stories go back to their own library.
    const editBack = () => {
      slideNext.current = 'back';
      // Posting as steps, opened from step 2's photos: back is back to step 2, the photos and words as they were.
      if (steps && fromTiles.current) { fromTiles.current = false; slideNext.current = 'on'; setStage('form'); return; }
      // A session's photo is optional: back drops a fresh pick and returns to the post. Back from
      // "Trim or edit" on one already chosen (returning) keeps it as it was.
      if (opened || liveOnly) { if (!returning) { setMedia(null); setPicked(null); setAlbum([]); } setStage('form'); return; }
      if (params.mode === 'story') { setStage('library'); return; }
      // The + menu's Post: the photo was picked on the post's own page, so back is that page, its words kept.
      if (steps && mode === 'post') { setMedia(null); setPicked(null); setEdit({}); setAlbum([]); setStage('form'); return; }
      setStage('choose');
      // Picking again starts the carousel again too.
      setAlbum([]);
      void openDevice(mode === 'clip' ? 'video' : 'all', mode === 'post');
    };
    stageBack.current = () => { editBack(); return true; };
    // Step 1 with several photos (features/compose/postFlow, round 2): Instagram's edit screen, the photos side by side
    // as a carousel (PhotosStep); a tap on one opens the photo editor on it, Next there comes back to the carousel.
    const several = steps && mode === 'post' && album.length > 0;
    const shots = [media, ...album];
    const toForm = () => { slideNext.current = 'on'; fromTiles.current = false; setCropAt(null); setStage('form'); };
    if (several && cropAt === null) {
      const coverOf = (index: number) => {
        const chosen = shots[index];
        if (!chosen || !index) return;
        if (picked && picked !== media && media.uri) originals.current.set(media.uri, picked);
        setAlbum(shots.filter((_, k) => k !== index));
        setMedia(chosen);
        setPicked((chosen.uri && originals.current.get(chosen.uri)) || chosen);
        setOrientation(chosen.orientation ?? 'portrait');
        setEdit({});
      };
      const removeAt = (index: number) => {
        if (index) { removePhoto(index); return; }
        const [first, ...rest] = album;
        if (!first) return;
        setMedia({ ...first });
        setPicked((first.uri && originals.current.get(first.uri)) || first);
        setOrientation(first.orientation ?? 'portrait');
        setEdit({});
        setAlbum(rest);
      };
      return (
        <View key="edit-stage" style={styles.flex}>
        {groundUnder}
        <Reanimated.View entering={stepIn()} style={[styles.backdrop, { backgroundColor: '#000' }]}>
          <PhotosStep
            key={stepAt}
            photos={shots}
            startAt={stepAt}
            max={CAROUSEL_MAX}
            adding={adding}
            onBack={editBack}
            onNext={toForm}
            onCrop={(index) => { slideNext.current = null; setStepAt(index); setCropAt(index); }}
            onRemove={removeAt}
            onCover={coverOf}
            onAdd={addPhotos}
            // Only a photo is cropped here; a video goes as it is (Dec 22).
            canCrop={(index) => shots[index]?.kind === 'photo'}
            onMove={(from, to) => {
              if (to < 0 || to >= shots.length) return;
              const next = [...shots];
              const [moved] = next.splice(from, 1);
              next.splice(to, 0, moved);
              setStepAt(to);
              arrange(next);
            }}
          />
        </Reanimated.View>
        </View>
      );
    }
    // The editor on one of several (from the carousel): its own photo as first picked, back and Next both to the carousel.
    const one = several && cropAt ? shots[cropAt] : null;
    const oneSource = one ? (one.uri && originals.current.get(one.uri)) || one : null;
    const backToRow = () => { slideNext.current = null; setCropAt(null); };
    // Back (Android's, the browser's) takes the editor's own step: back to your photos, all of them kept.
    if (several) stageBack.current = () => { backToRow(); return true; };
    return (
      <View key="edit-stage" style={styles.flex}>
      {groundUnder}
      <Reanimated.View entering={stepIn()} style={[styles.backdrop, { backgroundColor: '#000' }]}>
        <MediaEditor
          key={steps ? (oneSource ?? source).uri : undefined}
          media={oneSource ?? source}
          portraitRatio={portraitRatio}
          initial={oneSource ? {} : initial}
          onBack={several ? backToRow : editBack}
          onDone={(result) => {
            if (one && oneSource && cropAt) {
              const at = cropAt - 1;
              if (result.media.uri) originals.current.set(result.media.uri, oneSource);
              setAlbum((was) => was.map((m, k) => (k === at ? result.media : m)));
              backToRow();
              return;
            }
            setMedia(result.media);
            setOrientation(result.orientation);
            setEdit({ trimStart: result.trimStart, trimEnd: result.trimEnd, muted: result.muted, volume: result.volume, speed: result.speed, crop: result.crop, coverAt: result.coverAt });
            if (several) { backToRow(); return; }
            toForm();
          }}
          foot={steps && mode === 'post' && source.kind === 'photo' && !several ? (
            // One photo: a small + to make it a carousel (Instagram's), the photos then side by side.
            <View style={styles.addMoreRow}>
              <Press accessibilityRole="button" accessibilityLabel="Add more photos or videos" accessibilityState={{ busy: adding }} onPress={addPhotos} style={styles.addMorePill}>
                {adding ? <PreparingRing size={16} /> : <Ionicons name="add" size={17} color={colors.onMedia} />}
                <Text style={styles.addMoreText} maxFontSizeMultiplier={TextScale.CARD}>Add more</Text>
              </Press>
            </View>
          ) : undefined}
        />
      </Reanimated.View>
      </View>
    );
  }

  if (stage === 'library') {
    // Everything picked this session plus anything you have already posted,
    // so a clip can be reused without another trip through the file dialog.
    const posted: PickedMedia[] = posts
      .filter((p) => p.authorId === currentUserId && (p.videoUrl || p.imageUrl))
      .map((p) => ({
        uri: p.videoUrl ?? p.imageUrl,
        label: p.mediaLabel ?? (p.videoUrl ? 'Video' : 'Photo'),
        kind: p.videoUrl ? 'video' as const : 'photo' as const,
        thumbnailUrl: p.thumbnailUrl ?? p.imageUrl,
      }));
    const seen = new Set<string>();
    const bank = [...getBank(), ...posted].filter((item) => {
      if (!item.uri || seen.has(item.uri)) return false;
      if (mode === 'clip' && item.kind !== 'video') return false;
      seen.add(item.uri);
      return true;
    });
    const libraryBack = () => (params.mode === 'story' ? goBackNow() : setStage('choose'));
    stageBack.current = () => { libraryBack(); return true; };

    return (
      <View style={styles.backdrop}>
        <SheetBackdrop />
        <View style={styles.sheet}>
          <Screen
            title={mode === 'clip' ? 'Your videos' : 'Your library'}
            compactTitle
            onBack={libraryBack}
          >
            <MediaPicker compact selection={mode === 'clip' ? 'video' : 'all'} label={mode === 'clip' ? 'New video from your device' : 'New from your device'} value={null} onChange={pick} />
            <Text style={styles.libraryTitle}>{bank.length ? 'Recent' : 'Nothing here yet'}</Text>
            {bank.length ? (
              <ScrollView contentContainerStyle={styles.grid}>
                {bank.map((item) => (
                  <Press
                    key={item.uri}
                    accessibilityRole="button"
                    accessibilityLabel={`Use ${item.label}`}
                    onPress={() => pick(item)}
                    style={styles.tile}
                  >
                    {item.thumbnailUrl ? (
                      <Image accessibilityIgnoresInvertColors source={{ uri: item.thumbnailUrl }} resizeMode="cover" style={StyleSheet.absoluteFill} />
                    ) : (
                      <View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]}>
                        <Ionicons name="videocam" size={26} color={colors.textFaint} />
                      </View>
                    )}
                    {item.kind === 'video' ? <Ionicons name="play" size={16} color="white" style={styles.tileBadge} /> : null}
                  </Press>
                ))}
              </ScrollView>
            ) : (
              <Text style={styles.note}>Videos and photos you pick show up here so you can use them again.</Text>
            )}
          </Screen>
        </View>
      </View>
    );
  }

  if (logMode) {
    stageBack.current = () => { leaveLog(); return true; };
    // The improved page: Post in the top corner and "Who can see it" for Save privately; a session logged for you
    // keeps its own foot (Keep private or Done), and one logged already has only Post.
    const topPost = newPage && !autoOpen && !loggedOpen && !steps;
    const canKeep = !openedLog;
    const keepOnly = topPost && canKeep && onlyMe;
    const keepOnlyStep = steps && canKeep && onlyMe;
    const postOff = !!busy || checking || !!ticked || (!keepOnly && (!(opened || liveOnly) || !postsChecked || photosComing));
    const typing = newPage && (writingNow || keysUp);
    const doneWriting = () => { writer.current?.done(); Keyboard.dismiss(); };
    const streakNow = savedStreak ?? streakPreview;
    const streakWords = !streakNow || streakNow.now < 1 ? '' : streakNow.now >= 2 ? `Day ${streakNow.now} streak` : streakNow.now > streakNow.before ? 'Starts your streak' : 'Day 1 streak';
    // The new places to add a photo (sessionPhotoLook). A and B: in steps, the photo's place (A) or the session's cover
    // (B) stands where the photo will, so the numbers sit on one line over it, as they do over a photo, and nothing
    // above it moves when the photo lands (A's two large figures had moved the frame 27 points up).
    const frameOn = steps && (photoLook === 'A' || photoLook === 'B') && !media;
    // One tap for both (Dec 19, owner: "you should just be able to do both clicking anywhere"): the picker offers photos
    // and videos together, as Post does; several photos still make a carousel.
    const addPhoto = () => { void openDevice('all', SEVERAL_PHOTOS_EVERYWHERE); };
    const addClip = () => { void openDevice('video'); };
    // Photos still coming with the one before them taken out: the ring is where they are added, as on today's Photo tile.
    const addBusy = adding && !media ? 'photo' as const : preparing;
    const photoRows = photoLook === 'C' && (!media || stepCanAdd) ? (
      <PhotoRows
        onPhoto={media ? undefined : addPhoto}
        onClip={media ? undefined : addClip}
        more={media ? addPhotos : undefined}
        busy={media ? (adding ? 'photo' : null) : addBusy}
        done={prepDone}
        error={pickError}
      />
    ) : null;
    const photoSlot = photoLook === 'A' ? <PhotoPlace optional onPhoto={addPhoto} busy={addBusy} done={prepDone} />
      : photoLook === 'B' ? <SessionCover session={cardSession} onPhoto={addPhoto} busy={addBusy} done={prepDone} play />
      : undefined;
    // (Step 2 may hand it the picture and its buttons to put between the numbers and the description: GalleryStepPreview.)
    const writingWith = (middle?: React.ReactNode) => (newPage ? (
      <PostWriting
        ref={writer}
        title={logTitle}
        onTitle={setTitleText}
        titleHint={logCaption || `${logHint} title`}
        titleMax={TITLE_MAX}
        body={body}
        onBody={setBody}
        bodyMax={POST_MAX - TITLE_MAX - 1}
        onWriting={setWritingNow}
        // Step 2 (postFlow): the words in the card's own type, its numbers between title and description.
        look={steps ? 'card' : undefined}
        between={steps && cardSession ? <StepNumbers session={cardSession} picture={!!media || frameOn} /> : undefined}
        middle={middle}
        bodyLines={steps ? 3 : undefined}
      />
    ) : null);
    const writing = writingWith();
    return (
      <View style={styles.backdrop}>
        {groundUnder}
        <SheetBackdrop shown={!!handed} leaving={away} />
        <Reanimated.View style={[styles.sheet, steps && windowW <= SHEET_MAX && styles.sheetSides, riseStyle]}>
          {/* A first touch keeps A's place for the photo the height it was found at (fitPlace). */}
          <Reanimated.View style={[styles.riseBody, riseBody]} onStartShouldSetResponderCapture={() => { placeFit.current.held = true; return false; }}>
          {/* The page as fitPlace measures it: the whole body, the Post foot along its bottom. */}
          <View ref={fitPage} collapsable={false} pointerEvents="none" style={StyleSheet.absoluteFill} />
          <Reanimated.View entering={stepIn()} style={styles.flex}>
          <Screen
            // Still "New post" with a clip on it (owner, Oct 3): the page stays the same page.
            title="New post"
            compactTitle
            bar={false}
            onBack={leaveLog}
            // The dock has Post session; while the keyboard hides the dock, Post is up here. The improved page: Post
            // always up here (Save when Only me), Done while writing.
            right={typing ? (
              <Press accessibilityRole="button" accessibilityLabel="Done" hitSlop={10} onPress={doneWriting} style={styles.doneWriting}>
                <Text style={styles.doneWritingText} maxFontSizeMultiplier={TextScale.CARD}>Done</Text>
              </Press>
            ) : topPost ? (
              <Button
                size="sm"
                label={ticked ? (ticked === 'log' ? 'Saved' : 'Posted') : keepOnly ? 'Save' : 'Post'}
                accessibilityLabel={keepOnly ? 'Save privately' : 'Post session'}
                // Saved: the button says so ("Posted", "Saved") until the page goes, not greyed out.
                onPress={() => { if (ticked || busy) return; if (keepOnly) justLog(); else submit(); }}
                loading={!!busy && !ticked}
                disabled={postOff && !ticked}
              />
            ) : keysUp && !newPage ? <Button label="Post" variant="secondary" onPress={submit} disabled={!(opened || liveOnly) || !postsChecked || photosComing || !!busy || checking || !!ticked} /> : undefined}
          >
            {/* Several photos: each one small and in order, over the post as it will show (whose picture runs on past the foot of the screen). */}
            {!newPage && photoList && media ? (
              <View style={styles.logPhotos}><CarouselStrip photos={[media, ...album]} max={CAROUSEL_MAX} onRemove={removePhoto} onAdd={addPhotos} adding={adding} /></View>
            ) : null}
            {/* Where the photo is added (sessionPhotoLook): today's "Add photos" box or card and tiles; A and B in the
                picture's own place, C as rows. With a photo or clip on, the post as it will show, as today. */}
            {steps ? (photoLook === 'today' ? (media ? stepPreview(writingWith) : <>{stepPreview(writingWith)}{stepPhotos}</>)
              : photoLook === 'C' ? <>{stepPreview(writingWith)}{photoRows}</>
              : <>{stepPreview(writingWith, media ? undefined : photoSlot)}{!media && pickError ? <Text style={[styles.pickError, styles.addMediaError]}>{pickError}</Text> : null}</>
            ) : photoLook !== 'today' && !media ? <View ref={fitTop} style={styles.logTop} onLayout={fitPlace}>
              <SessionPhotoTop look={photoLook} session={cardSession} onPhoto={addPhoto} onClip={photoLook === 'C' ? addClip : undefined} busy={addBusy} done={prepDone} error={pickError} play={!!cardSession} height={placeH ?? undefined} />
            </View> : <View style={styles.logTop}>
              <LogComposerTop
                session={cardSession}
                people={cardPeople}
                hidden={blockedIds}
                waiting={!opened && !liveOnly}
                media={media}
                replay={ticked ? 1 : 0}
                // Photos still coming with the one before them taken out: the ring is on the Photo tile, where they will show.
                preparing={adding && !media ? 'photo' : preparing}
                prepDone={prepDone}
                onPhoto={() => { void openDevice('photo', SEVERAL_PHOTOS_EVERYWHERE); }}
                onClip={() => { void openDevice('video'); }}
                onEdit={() => setStage('edit')}
                // With more photos, taking out the one on show makes the next the cover; alone, the session's card is back.
                onRemove={() => { if (album.length) { removePhoto(0); return; } setMedia(null); setPicked(null); setEdit({}); }}
                onAddMore={!newPage && SEVERAL_PHOTOS_EVERYWHERE && !album.length ? addPhotos : undefined}
                adding={adding}
                error={pickError}
                // With a photo or clip, the top is the post exactly as Community's card will show it, title and all.
                preview={{ post: previewPost, author: currentUser ?? undefined }}
                writing={media ? writing ?? undefined : undefined}
              />
            </View>}
            {/* The improved page: the photos under the picture, the cover first, a + for more (one photo: just the +). */}
            {newPage && !steps && mode === 'post' && media?.kind === 'photo' && (SEVERAL_PHOTOS_EVERYWHERE || album.length) ? (
              <CarouselStrip photos={[media, ...album]} max={CAROUSEL_MAX} onRemove={removePhoto} onAdd={addPhotos} adding={adding} />
            ) : null}
            {/* The improved page with no picture yet: the words under the session's card, as they will show. */}
            {newPage && !media && !steps ? <View style={styles.writingAlone}>{writing}</View> : null}
            {/* The title, filled in and yours to change, then an optional description: plain lines, no boxes (Dec 9). */}
            {newPage ? null : <View style={styles.logWords}>
              <View style={styles.logWordRow}>
                <Text style={styles.logWordLabel}>Title</Text>
                <Field bare strong accessibilityLabel="Title" value={logTitle} onChangeText={(t) => setTitleText(t.replace(/\n/g, ' '))} placeholder={logCaption || `${logHint} title`} maxLength={TITLE_MAX} />
              </View>
              <View style={[styles.logWordRow, styles.logWordLast]}>
                <Field bare accessibilityLabel="Description" value={body} onChangeText={setBody} placeholder="Add a description (optional)" multiline minHeight={44} mentions maxLength={POST_MAX - TITLE_MAX - 1} />
              </View>
            </View>}
            {autoOpen ? (
              // Logged for you (migration 185), seen by whoever the player chose (migration 193). What it was can still change.
              <Reanimated.View layout={rowsGlide} style={styles.logChips}>
                <Text ref={(n) => { fitLine.current = n; }} style={styles.autoNote}>
                  {`Logged for you · ${seenByLine(autoSeen)} `}
                  {autoLogSharing ? (
                    <Text accessibilityRole="link" accessibilityLabel="Change who sees sessions that log themselves" onPress={() => router.push('/auto-log-sharing')} style={styles.autoNoteLink}>Change</Text>
                  ) : null}
                </Text>
                {/* Not chosen yet (migration 193, review Oct 28): asked here once, Friends and Only me side by side, nothing
                    picked for them. Until they choose, only they see these; the choice is for every one, the ones logged already too. */}
                {autoLogSharing === null ? (
                  <View style={styles.autoAsk}>
                    <Text style={styles.autoAskTitle}>Who sees the tennis that logs itself?</Text>
                    <Text style={styles.autoAskLine}>Friends: people you follow who follow you back, with its time, heart rate, zones and calories. Only me: nobody else. Change it in Settings.</Text>
                    <Chips label="Who sees the tennis that logs itself" value={undefined} onChange={(v) => { if (v) void actions.setAutoLogSharing(v).then((ok) => { if (!ok) setAutoError('That didn’t save. Try again.'); }); }} options={[{ value: 'mutuals' as const, label: 'Friends' }, { value: 'private' as const, label: 'Only me' }]} />
                  </View>
                ) : null}
                {/* Tennis only: Practice or Match (not Fitness; a session that wasn't tennis is removed below). */}
                <Chips value={autoKind} onChange={(k) => { if (k) changeAutoKind(k, k === 'match' ? liveLog?.won : undefined); }} options={autoKind === 'drills' ? WITH_DRILLS.slice(0, 3) : KINDS.slice(0, 2)} />
                {autoKind === 'match' && !liveLog?.sets?.length ? (
                  <Chips brand clearable value={liveLog?.won === undefined ? undefined : liveLog.won ? 'won' : 'lost'} onChange={(v) => changeAutoKind('match', v ? v === 'won' : undefined)} options={[{ value: 'won', label: 'Won' }, { value: 'lost', label: 'Lost' }]} />
                ) : null}
                {addScoreTo ? <AddScore sessionId={addScoreTo} style={styles.addScore} /> : null}
                {autoError ? <Text style={styles.twiceNote}>{autoError}</Text> : null}
              </Reanimated.View>
            ) : openedLog || workoutLog ? (
              // Logged already ("Post it"): what it was is said; a tennis session with no score can still get one.
              addScoreTo ? <AddScore sessionId={addScoreTo} style={styles.addScore} /> : null
            ) : (
              <Reanimated.View layout={rowsGlide} style={[styles.logChips, newPage && styles.logChipsNew]}>
                <View ref={(n) => { fitLine.current = n; }} collapsable={false}>
                  {newPage ? (
                    <SegmentedControl calm radio accessibilityLabel="What it was" segments={kinds} value={kind} onChange={(k) => { setKind(k); if (k !== 'match') setWon(null); }} />
                  ) : <Chips value={kind} onChange={(k) => { if (!k) return; setKind(k); if (k !== 'match') setWon(null); }} options={kinds} />}
                </View>
                {kind === 'match' ? (
                  <Reanimated.View entering={FadeInDown.duration(220).easing(Easing.bezier(0.32, 0.72, 0, 1))} exiting={FadeOut.duration(160)}>
                    {/* A score that says who won decides it; the chips are for a match with no score, or one level on sets. */}
                    {decided === undefined ? (
                      <Chips brand clearable value={won ?? undefined} onChange={(v) => setWon(v ?? null)} options={[{ value: 'won', label: 'Won' }, { value: 'lost', label: 'Lost' }]} />
                    ) : null}
                    <View style={newPage ? null : styles.scoreBox}><ScoreField value={score} onChange={setScore} row={newPage} /></View>
                  </Reanimated.View>
                ) : canScore(kind) ? (
                  // A practice or drills can carry its sets too (Oct 6, owner): optional, no result.
                  <Reanimated.View entering={FadeInDown.duration(220).easing(Easing.bezier(0.32, 0.72, 0, 1))} exiting={FadeOut.duration(160)}>
                    <View style={newPage ? null : styles.scoreBox}><ScoreField kind={kind} label="Score (optional)" value={score} onChange={setScore} row={newPage} /></View>
                  </Reanimated.View>
                ) : null}
              </Reanimated.View>
            )}
            {opened?.type === 'tracker' && !openedLog ? (
              <Reanimated.View layout={rowsGlide} style={styles.lengthBox}>
                <TrackedLength
                  minutes={logMinutes ?? opened.activity.minutes}
                  // From Finish (your tracker's copy of the live session): the clock's time is what goes in, "from your timer", not "edited".
                  trackerMinutes={fromLive && liveMins ? liveMins : opened.activity.minutes}
                  tracker={fromLive && liveMins ? 'your timer' : trackerName(opened.activity)}
                  open={editLength}
                  onOpen={setEditLength}
                  onChange={(m) => setLogMinutes(m === opened.activity.minutes ? null : m)}
                  hint={`Change it if you took a break. Your post keeps ${trackerName(opened.activity)}’s time.`}
                />
              </Reanimated.View>
            ) : handLog ? (
              // By hand: how long and which day, as the log sheet asks them (Dec 19).
              <Reanimated.View layout={rowsGlide} style={styles.lengthBox}>
                <Text style={styles.handLabel} maxFontSizeMultiplier={TextScale.CARD}>How long</Text>
                <LengthPicker minutes={handMins} onChange={setHandMins} />
                <Text style={[styles.handLabel, styles.handLabelNext]} maxFontSizeMultiplier={TextScale.CARD}>When</Text>
                <DayPicker value={handDay} onChange={setHandDay} />
              </Reanimated.View>
            ) : liveOnly && liveMins ? (
              // From Finish with no tracker: the clock's time, one line, with Edit (pauses are already left out).
              <Reanimated.View layout={rowsGlide} style={styles.lengthBox}>
                <TrackedLength
                  minutes={logMinutes ?? liveMins}
                  trackerMinutes={liveMins}
                  tracker="your timer"
                  open={editLength}
                  onOpen={setEditLength}
                  onChange={(m) => setLogMinutes(m === liveMins ? null : m)}
                  hint="Paused time isn’t counted. Change it if you need to."
                />
              </Reanimated.View>
            ) : null}
            {/* Optional, folded away (Oct 8, owner): calories and average heart rate, a timed session with no tracker only. */}
            {canType ? (
              <Reanimated.View layout={rowsGlide} style={styles.manualStats}>
                <ManualStats
                  open={statsOpen}
                  onOpen={(next) => { setStatsOpen(next); setStatsAsked(0); }}
                  kcal={kcalText}
                  avgHr={hrText}
                  onKcal={(t) => { setKcalText(t); setStatsAsked(0); }}
                  onAvgHr={(t) => { setHrText(t); setStatsAsked(0); }}
                  asked={statsAsked}
                />
              </Reanimated.View>
            ) : null}
            {/* Your tracker's copy of this live session is in your log already: saving this too would count the game twice. */}
            {liveOnly && liveTwins.logged ? <Text style={styles.twiceNote}>{`This session is already in your log, from ${fromWho(liveTwins.logged)}. Saving it again counts it twice.`}</Text> : null}
            <Reanimated.View layout={rowsGlide} style={styles.logRows}>
              {whoRow}
              {opened?.type === 'tracker' ? (
                <HealthShareRow line={!!whoRow} activity={numbersOf(opened) ?? {}} choice={health} onChoice={setHealth} label={newPage ? 'Heart rate and calories' : undefined} />
              ) : typedNumbers ? (
                // The numbers typed in above, by the same switch and rules as a tracker's (Oct 8).
                <HealthShareRow line={!!whoRow} activity={typedNumbers} choice={health} onChoice={setHealth} label={newPage ? 'Heart rate and calories' : undefined} />
              ) : null}
              {placeRows}
              {/* One people row: "Who was there" on a match or a practice; on drills or fitness, Tag people once there is a photo or a clip to tag them in. */}
              {!whoRow && (media || tagged.length) ? <TagPlayers variant="row" line label="Tag people" tagged={tagged} onChange={setTagged} /> : null}
            </Reanimated.View>
            {/* The improved page: Save privately is "Only me" here, Post up in the corner; then the streak it makes. */}
            {(topPost || steps) && canKeep ? (
              <View style={styles.whoSees}>
                <Text style={styles.whoSeesTitle} maxFontSizeMultiplier={TextScale.CARD}>Who can see it</Text>
                <SegmentedControl calm radio accessibilityLabel="Who can see it" segments={[{ value: 'everyone', label: 'Everyone' }, { value: 'me', label: 'Only me' }]} value={onlyMe ? 'me' : 'everyone'} onChange={(v) => setOnlyMe(v === 'me')} />
                <Text style={styles.whoSeesNote} maxFontSizeMultiplier={TextScale.CARD}>Only me keeps it in your log and streak, not posted.</Text>
              </View>
            ) : null}
            {topPost && streakWords ? (
              <View style={styles.streakLine} accessible accessibilityLabel={ticked ? `Saved. ${streakWords}` : streakWords}>
                <Ionicons name="flame" size={16} color={flameInk(streakNow?.now ?? 0)} />
                <Text style={styles.streakLineText} maxFontSizeMultiplier={TextScale.CARD}>{streakWords}</Text>
              </View>
            ) : null}
            {topPost && logError ? <Text style={styles.twiceNote}>{logError}</Text> : null}
            {fromLive ? (
              // From Finish: thrown away, asked first (the log sheet's own "Discard session").
              <Press accessibilityRole="button" accessibilityLabel="Discard session" hitSlop={8} onPress={hideIt} style={styles.hideIt}>
                <Text style={styles.hideItText}>Discard session</Text>
              </Press>
            ) : autoOpen ? (
              <Press accessibilityRole="button" accessibilityLabel="Not tennis? Remove this session" hitSlop={8} onPress={removeIt} style={styles.hideIt}>
                <Text style={styles.hideItText}>Not tennis? Remove</Text>
              </Press>
            ) : opened?.type === 'tracker' && !openedLog && opened.activity.status === 'new' ? (
              <Press accessibilityRole="button" accessibilityLabel={workoutLog ? 'Hide this workout' : 'Not tennis? Hide this session'} hitSlop={8} onPress={hideIt} style={styles.hideIt}>
                <Text style={styles.hideItText}>{workoutLog ? 'Hide this workout' : 'Not tennis? Hide it'}</Text>
              </Press>
            ) : null}
            <View style={{ height: (topPost ? spacing.xxl : DOCK_ROOM) + insets.bottom }} />
          </Screen>
          </Reanimated.View>
          {keysUp || topPost ? null : steps && !autoOpen && !loggedOpen ? (
            // Step 2's one big button: Post (Save, for Only me), green, along the foot.
            <LogDock
              canJustLog={false}
              busy={busy ?? (checking ? 'share' : null)}
              ticked={ticked}
              error={logError}
              onJustLog={() => undefined}
              // Only me with words or a picture added: asked first, as Save privately always has (they are not kept).
              onShare={() => { if (keepOnlyStep) justLog(); else submit(); }}
              shareDisabled={keepOnlyStep ? false : !(opened || liveOnly) || !postsChecked || photosComing}
              label={keepOnlyStep ? 'Save' : 'Post'}
              shareA11y={keepOnlyStep ? 'Save privately' : 'Post session'}
              streak={savedStreak ?? streakPreview}
            />
          ) : (
            <LogDock
              canJustLog={justLogShown.current}
              busy={busy ?? (checking ? 'share' : null)}
              ticked={ticked}
              error={logError}
              // Logged for you already: Keep private just closes (asked first when something was written or added).
              // Logged by you already (loggedOpen): Done just closes; it is in your log and your streak either way.
              onJustLog={autoOpen || loggedOpen ? keepPrivate : justLog}
              onShare={submit}
              shareDisabled={!(opened || liveOnly) || !postsChecked || photosComing}
              label="Post session"
              quietLabel={loggedOpen ? 'Done' : autoOpen ? (autoSeen === 'private' ? 'Keep private' : 'Done') : 'Save privately'}
              quietIcon={loggedOpen || (autoOpen && autoSeen !== 'private') ? 'checkmark' : undefined}
              quietHint={loggedOpen ? 'It’s in your log and counts toward your streak' : autoOpen && autoSeen !== 'private' ? `${seenByLine(autoSeen)}, and it counts toward your streak` : undefined}
              streak={savedStreak ?? streakPreview}
            />
          )}
          </Reanimated.View>
        </Reanimated.View>
      </View>
    );
  }

  // (Opened for a workout that has gone, nothing picked: back to the alert it came from, not to an empty picture page.)
  // The + menu's Post, before its picture (posting as steps): the session's page look, its place for the picture a tap
  // anywhere for a photo or a video, the caption under it as the post will show it (Dec 19).
  const plainFirst = steps && mode === 'post' && !media && !opened && !params.activity;
  const formBack = () => {
    // Share still asking about the words or your group: a step back calls it off, or it posted from under the step before.
    if (checking) callOffShare();
    if (mode === 'hit') { router.navigate('/hit'); return; }
    if ((opened || params.activity) && !media) { goBackNow(); return; }
    // The + menu's Post before its picture: back closes it (asked first when a caption is written).
    if (plainFirst) {
      if (body.trim()) confirm({ title: 'Discard post?', message: 'Your caption won’t be kept.', confirmLabel: 'Discard', cancelLabel: 'Keep editing', destructive: true, onConfirm: goBackNow });
      else goBackNow();
      return;
    }
    // Back to step 1 slides in from the left, as an iPhone page going back.
    slideNext.current = 'back';
    fromTiles.current = false;
    setStage('edit');
  };
  stageBack.current = () => { formBack(); return true; };
  // Share is the big green button along the foot, as on a session's post ("Log it"): one look on every
  // posting screen (owner, Oct 6). While the phone's keyboard covers the foot, it is up in the corner, still green.
  const shareLabel = mode === 'story' || mode === 'hit' ? 'Post Instant' : 'Share';
  const shareOff = !canSubmit || groupWaiting || groupGone || photosComing;
  // The picture, small, beside the caption (Instagram's), so Share to, the people, the place and the
  // stats show without scrolling: about 68 wide at the post's own shape, a landscape one a touch wider.
  const thumb = orientation === 'landscape'
    ? { width: 72, height: Math.round(72 * 9 / 16) }
    : { width: 68, height: Math.round(68 / portraitRatio) };
  const withThumb = mode !== 'hit' && mode !== 'story' && !!media?.uri;
  // The minutes box: "90 min" at rest, just the number while typing. Under Add session stats, or a challenge entry's own row.
  const minutesBox = (
    <TextBox
      ref={minutesInput}
      value={minutesFocused || !minutes ? minutes : `${minutes} min`}
      onChangeText={(text) => setMinutes(text.replace(/\D/g, '').slice(0, 3))}
      placeholder="Add"
      placeholderTextColor={colors.textFaint}
      keyboardType="number-pad"
      accessibilityLabel="Minutes on court"
      onFocus={() => { setMinutesFocused(true); reveal(minutesRow.current); }}
      onBlur={() => setMinutesFocused(false)}
      style={styles.minutesInput}
    />
  );
  return (
    <View style={[styles.backdrop, mode === 'hit' && { backgroundColor: colors.bg }]}>
      {groundUnder}
      {mode === 'hit' ? null : <SheetBackdrop shown={slideNext.current === 'menu'} />}
      <Reanimated.View entering={mode === 'post' || mode === 'clip' ? stepIn() : undefined} style={[styles.sheet, steps && windowW <= SHEET_MAX && styles.sheetSides]}>
        <Screen
          title={mode === 'clip' || openedClip ? 'New clip' : mode === 'post' ? 'New post' : mode === 'story' ? 'New story' : 'New Instant'}
          compactTitle
          // No tab bar over this page: no room is kept for one.
          bar={false}
          onBack={formBack}
          right={keysUp ? <Button label={shareLabel} size="sm" onPress={submit} disabled={shareOff || checking} /> : undefined}
        >
          <View style={mode === 'story' || mode === 'hit' ? styles.form : null}>
            {/* Opened for a tracker's session that never came (hidden, gone after 30 days): a plain new post. */}
            {params.activity && !opened && !tracker.waiting ? <Text style={styles.goneNote}>That session is no longer here.</Text> : null}
            {opened ? (
              <AttachSessionStats
                pick={opened}
                attached={withStats}
                onAttach={setAttached}
                health={health}
                onHealth={setHealth}
                posted={openedPosted}
                loggedMinutes={opened.type === 'tracker' ? sessions.find((x) => x.activityId === opened.activity.id)?.minutes : undefined}
              />
            ) : null}
            {opened && withStats && addScoreTo ? <AddScore sessionId={addScoreTo} style={styles.addScoreStats} /> : null}
            {plainFirst ? stepPreview(
              <PostWriting ref={writer} noTitle look="card" bodyLines={2} bodyLabel="Caption" bodyHint="Write a caption…" title="" onTitle={noTitle} titleHint="" titleMax={0}
                body={body} onBody={setBody} bodyMax={POST_MAX} onWriting={setWritingNow} />,
              <PhotoPlace onPhoto={() => { void openDevice('all', SEVERAL_PHOTOS_EVERYWHERE); }} busy={preparing} done={prepDone} />,
            ) : null}
            {plainFirst && pickError ? <Text style={[styles.pickError, styles.addMediaError]}>{pickError}</Text> : null}
            {withThumb || plainFirst ? null : <View style={styles.stage}>
              {opened && !media ? (
                // No picture yet: an invitation to add one, not an empty frame to fill.
                // It is optional only while the stats are on: without them, the picture is the post.
                <>
                  <Press
                    accessibilityRole="button"
                    accessibilityLabel={withStats ? 'Add a photo or video (optional)' : 'Add a photo or video'}
                    onPress={() => { void openDevice('all', SEVERAL_PHOTOS_EVERYWHERE); }}
                    style={styles.addMedia}
                  >
                    {preparing ? <PreparingRing size={22} done={prepDone} /> : <Ionicons name="images-outline" size={22} color={colors.textMuted} />}
                    <Text style={styles.addMediaText}>{preparing ? 'Getting it ready…' : withStats ? 'Add a photo or video (optional)' : 'Add a photo or video'}</Text>
                  </Press>
                  {pickError ? <Text style={[styles.pickError, styles.addMediaError]}>{pickError}</Text> : null}
                </>
              ) : mode === 'hit' && media?.uri ? (
                // The hit is what the camera took, full stop: shown plainly, nothing to click.
                <View style={styles.hitFrame}>
                  <Image source={{ uri: media.uri }} style={StyleSheet.absoluteFill} resizeMode="cover" accessibilityLabel="Your Instant" />
                </View>
              ) : (
                <MediaPicker bare orientation={orientation} portraitRatio={portraitRatio} selection={mode === 'clip' ? 'video' : 'all'} value={media} onChange={setMedia} trim={edit} onCoverAt={(at) => setEdit((was) => ({ ...was, coverAt: at }))} />
              )}
            </View>}
            {mode === 'hit' ? (
              <View style={styles.hitMeta}>
                <View style={styles.hitPill}><Ionicons name="time-outline" size={13} color={colors.brand} /><Text style={styles.hitPillText}>24 hours</Text></View>
                <Text style={styles.hitMetaText}>On the feed for a day, then kept in your archive.</Text>
              </View>
            ) : null}
            {mode === 'story' || mode === 'hit' ? (
              <Field
                value={body}
                onChangeText={setBody}
                placeholder={mode === 'story' ? 'Add a line (optional)' : 'How did it go? (optional)'}
                multiline
                minHeight={64}
                mentions
                maxLength={INSTANT_MAX}
              />
            ) : (
              <>
                {/* The caption, with no label over it: the box says what it is. With a photo or clip, the
                    picture sits small at its left, the words beside it, the way Instagram's share screen has them.
                    Tapping the picture opens the larger preview, and Edit cover the Cover page, as before. */}
                {withThumb && steps && mode !== 'clip' && !openedClip ? (
                  // Step 2 (features/compose/postFlow): the photos along the top, the caption under them, growing as you write.
                  // The caption in the card's own type under the actions, as the Posts feed shows it (two lines at rest).
                  stepPreview(
                    <PostWriting
                      ref={writer}
                      noTitle
                      look="card"
                      bodyLines={2}
                      bodyLabel="Caption"
                      bodyHint={opened && !openedPosted ? `${pickCaption(opened)}. How did it go?` : 'Write a caption…'}
                      title=""
                      onTitle={noTitle}
                      titleHint=""
                      titleMax={0}
                      body={body}
                      onBody={setBody}
                      bodyMax={POST_MAX}
                      onWriting={setWritingNow}
                    />,
                  )
                ) : withThumb ? (
                  <>
                  <View style={styles.captionRow}>
                    <MediaPicker bare thumb={thumb} orientation={orientation} portraitRatio={portraitRatio} selection={mode === 'clip' ? 'video' : 'all'} value={media} onChange={setMedia} trim={edit} onCoverAt={(at) => setEdit((was) => ({ ...was, coverAt: at }))} />
                    <View style={styles.flex}>
                      <Field bare accessibilityLabel="Caption" value={body} onChangeText={setBody} placeholder={opened && !openedPosted ? `${pickCaption(opened)}. How did it go?` : 'Write a caption…'} multiline minHeight={Math.max(64, thumb.height)} mentions maxLength={POST_MAX} />
                    </View>
                  </View>
                  {/* A carousel's photos in order, under the caption: ✕ to take one out, + for more. With one photo, just the +, "Add more photos". */}
                  {mode === 'post' && media?.kind === 'photo' && (SEVERAL_PHOTOS_EVERYWHERE || album.length) ? (
                    <CarouselStrip photos={[media, ...album]} max={CAROUSEL_MAX} onRemove={removePhoto} onAdd={addPhotos} adding={adding} />
                  ) : null}
                  </>
                ) : plainFirst ? null : (
                  <View style={styles.caption}>
                    <Field accessibilityLabel="Caption" value={body} onChangeText={setBody} placeholder={opened && !openedPosted ? `${pickCaption(opened)}. How did it go?` : 'Write a caption…'} multiline minHeight={88} mentions maxLength={POST_MAX} />
                  </View>
                )}
                {inChallenge ? (
                  <View style={styles.challengeChip} accessible accessibilityLabel={`Entering this week’s challenge: ${challenge.title}`}>
                    <Ionicons name="trophy-outline" size={14} color={colors.brand} />
                    <Text style={styles.challengeChipText}>Entering {challenge.title}</Text>
                  </View>
                ) : null}
                {/* Share to: shown once you are in a group. Everyone is the default, and it reaches your groups too; "Only <group>" is the private choice. */}
                {(feedGroups.length || shareTo) && !inChallenge ? (
                  <View style={styles.shareTo} accessibilityRole="radiogroup" accessibilityLabel="Share to">
                    <Text style={styles.shareToLabel}>Share to</Text>
                    <View style={styles.shareToChips}>
                      <Chip label="Everyone" selected={!shareTo} onPress={() => pickShareTo(null)} />
                      {feedGroups.map((g) => <Chip key={g.id} label={`Only ${g.name}`} selected={shareTo === g.id} onPress={() => pickShareTo(g.id)} />)}
                    </View>
                    {groupWaiting ? <Text style={styles.shareToNote}>Checking your groups…</Text>
                      : groupGone ? <Text style={styles.shareToNote}>You’re not in that group anymore. Pick Everyone or one of your groups to share.</Text>
                      : shareTo ? <Text style={styles.shareToNote}>Only people in {feedGroups.find((g) => g.id === shareTo)?.name ?? 'the group'} will see this.</Text>
                      : feedGroups.length ? <Text style={styles.shareToNote}>{`Everyone · also shows in ${alsoShowsIn(feedGroups)}`}</Text> : null}
                  </View>
                ) : null}
                {/* One list of rows, the Settings rows' size without their card. */}
                <View style={styles.rows}>
                  {/* One people row: "Who was there" with a session (its people asked to accept), Tag people without. */}
                  {whoRow ?? copyRow ?? <TagPlayers variant="row" label="Tag people" tagged={tagged} onChange={setTagged} />}
                  {outsiders.length ? <Text style={[styles.shareToNote, styles.outsiders]}>{outsiders.length > 2 ? `${outsiders.length} of them aren’t` : outsiders.length === 2 ? `${outsiders[0]} and ${outsiders[1]} aren’t` : `${outsiders[0]} isn’t`} in this group, so they can’t open the post.</Text> : null}
                  {placeRows}
                  {/* A Post or a Clip can carry one of your sessions: a row to pick it, then its stats in the row's place.
                      How long you played is asked once, here in session stats (owner, Oct 6): a session picked from your
                      log brings its own time; with none to pick, just the minutes, which go on the post as they always did. */}
                  {statsRow && !statsPick ? (
                    <View ref={minutesRow}>
                      <FormRow line icon="stopwatch-outline" label="Add session stats" chevron onPress={pickStats} />
                      {/* The words are the box's label (a tap on them goes to the box); the box is what a screen reader lands on. */}
                      <View style={styles.minutesLine}>
                        <Text style={styles.minutesWords} numberOfLines={1} onPress={() => minutesInput.current?.focus()} aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants">Or just your minutes on court</Text>
                        {minutesBox}
                      </View>
                    </View>
                  ) : null}
                  {statsRow && statsPick ? (
                    <View style={styles.statsCard}>
                      <View style={styles.statsRule} />
                      <AttachSessionStats
                        pick={statsPick}
                        attached
                        onAttach={(on) => { if (!on) { setStatsPick(null); setJustLogged(false); } }}
                        onChange={pickStats}
                        health={health}
                        onHealth={setHealth}
                        posted={false}
                        loggedMinutes={statsPick.type === 'tracker' ? statsPick.session?.minutes : undefined}
                        justLogged={justLogged}
                      />
                    </View>
                  ) : null}
                  {/* A session already knows its time on court. A challenge entry (no session stats) keeps its own row. */}
                  {opened || statsRow ? null : <FormRow
                    ref={minutesRow}
                    line
                    icon="time-outline"
                    label="Minutes on court"
                    // The box itself is what a screen reader lands on; the row is its label.
                    accessible={false}
                    accessibilityRole="none"
                    onPress={() => minutesInput.current?.focus()}
                    control={minutesBox}
                  />}
                  {/* A post with session stats is never offered for CourtSide's Instagram. On for everyone by default (owner, Oct 5);
                      the Terms' "When CourtSide features your post" and the privacy policy quote this label, so change them together. */}
                  {(opened && withStats) || (statsRow && statsPick) || groupPost ? null : <FormRow
                    line
                    icon="megaphone-outline"
                    label="Let CourtSide feature this on its Instagram"
                    accessibilityRole="switch"
                    accessibilityState={{ checked: featureOk }}
                    accessibilityLabel="Let CourtSide feature this on its Instagram"
                    onPress={() => setFeatureOk((on) => !on)}
                    // The row is the switch: the toggle only shows its state, so one tap flips it once.
                    accessory={<View pointerEvents="none" aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants"><Toggle value={featureOk} onChange={setFeatureOk} /></View>}
                  />}
                </View>
              </>
            )}
          </View>
          <View style={{ height: SHARE_DOCK_ROOM }} />
        </Screen>
        {keysUp ? null : (
          <LogDock canJustLog={false} busy={checking ? 'share' : null} ticked={false} error="" onJustLog={() => undefined} onShare={submit} shareDisabled={shareOff} label={shareLabel} />
        )}
      </Reanimated.View>
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  choiceBackdrop: { flex: 1, backgroundColor: 'transparent', alignItems: 'center', justifyContent: 'center', padding: 20 },
  choiceSheet: { width: '100%', maxWidth: 400, borderRadius: corner(24), padding: 16, gap: 8, backgroundColor: colors.bg },
  // Only the choices scroll, and only when the box is held shorter than they are.
  choiceScroll: { flexGrow: 0, flexShrink: 1 },
  choiceList: { gap: 8 },
  // Dec 22 polish: the close is every sheet's plain × (SheetTitle's: 22, Muted Ink), not a heavier one in Court Ink; its
  // slop keeps the 44-point target.
  choiceHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingTop: 4, paddingHorizontal: 4, paddingBottom: 8 },
  // A sheet's title: medium, not bold (DESIGN.md, the Medium Top Rule).
  choiceTitle: { ...typography.title, color: colors.text },
  choiceOption: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 76, paddingVertical: 14, paddingHorizontal: 14, borderRadius: corner(16), backgroundColor: colors.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  choiceTile: { width: 44, height: 44, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceAlt },
  choiceTileOn: { backgroundColor: colors.brandDim },
  choiceChallenge: { borderWidth: 1, borderColor: colors.brand },
  choiceWords: { flex: 1, minWidth: 0, gap: 2 },
  choiceLabel: { fontSize: 16, lineHeight: 21, ...font('600'), color: colors.text },
  choiceNote: { ...typography.small, lineHeight: 18, color: colors.textMuted },
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'transparent' },
  // What fades in as a handed-over sheet grows into the "Log it" page: everything on it, the sheet's own surface staying put.
  riseBody: { flex: 1 },
  sheet: {
    height: '100%',
    maxWidth: SHEET_MAX,
    width: '100%',
    alignSelf: 'center',
    overflow: 'hidden',
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderBottomWidth: 0,
    borderColor: colors.border,
  },
  // Posting as steps on a phone: no side lines, so step 2's post is the feed's full width (the feed has none).
  sheetSides: { borderLeftWidth: 0, borderRightWidth: 0 },
  form: { gap: spacing.md, paddingTop: 0 },
  // Bleed past the screen's own padding so the media runs edge to edge.
  // A little room under the header, so the preview's rounded top corners show.
  stage: { marginTop: spacing.xs },
  // A clip or post: the caption 24 under the preview, the challenge chip 8
  // under that, and the rows 16 under whichever is last.
  caption: { marginTop: spacing.xl },
  // The picture small at the left, the caption beside it, tops level, a thin line under both.
  captionRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md, marginTop: spacing.sm, paddingBottom: spacing.md, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  shareTo: { gap: spacing.sm, marginTop: spacing.md },
  shareToLabel: { ...typography.smallStrong, color: colors.textMuted },
  shareToChips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  shareToNote: { ...typography.small, color: colors.textMuted },
  outsiders: { paddingBottom: spacing.md },
  challengeChip: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 6, marginTop: spacing.sm, paddingVertical: 5, paddingHorizontal: 10, borderRadius: radius.pill, backgroundColor: colors.brandDim },
  challengeChipText: { ...typography.smallStrong, color: colors.brand },
  rows: { marginTop: spacing.lg },
  // "Or just your minutes on court": under Add session stats, starting where its words start (FormRow's 26 icon plus its gap).
  minutesLine: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginLeft: 26 + spacing.md, marginTop: -6, paddingBottom: 10, minHeight: 32 },
  minutesWords: { ...typography.small, color: colors.textMuted, flex: 1 },
  minutesInput: { ...typography.body, color: colors.text, textAlign: 'right', width: 88, alignSelf: 'stretch', paddingVertical: 0, paddingHorizontal: 0, ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : {}) },
  note: { ...typography.small, color: colors.textFaint, lineHeight: 18 },
  pickError: { ...typography.small, color: colors.danger, lineHeight: 18 },
  // A session's stats among a Post's or Clip's rows: the thin line above, like the rows either side.
  statsCard: { gap: spacing.md },
  // Starts where the rows' words start (FormRow's 26 icon plus its gap), as theirs does.
  statsRule: { height: StyleSheet.hairlineWidth, marginLeft: 26 + spacing.md, backgroundColor: colors.border },
  // A session's optional picture: a dashed space to add one.
  addMedia: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 56, paddingHorizontal: spacing.lg, borderRadius: radius.lg, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.borderStrong },
  addMediaText: { ...typography.body, color: colors.textMuted, flexShrink: 1 },
  addMediaError: { marginTop: spacing.sm },
  // "Log it": the card and its tiles, the caption beside your picture, the chips, the rows.
  logTop: { marginTop: spacing.sm },
  logPhotos: { marginBottom: spacing.sm },
  goneNote: { ...typography.smallStrong, color: colors.text, marginTop: spacing.sm, marginBottom: spacing.md },
  // The title and the description: two plain lines on hairlines, the title's small label over it.
  logWords: { marginTop: spacing.lg },
  logWordRow: { paddingBottom: spacing.xs, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  logWordLast: { paddingTop: spacing.xs },
  logWordLabel: { ...font('500'), fontSize: 12, lineHeight: 16, color: colors.textMuted, marginTop: spacing.sm },
  flex: { flex: 1 },
  logChips: { gap: spacing.md, marginTop: spacing.lg },
  // The improved page (features/compose/newPostPage).
  logChipsNew: { marginTop: spacing.xl },
  writingAlone: { marginTop: spacing.md },
  // Posting as steps (features/compose/postFlow).
  stepPhotos: { marginTop: spacing.sm, gap: spacing.sm },
  stepPhotoRow: { gap: spacing.sm, paddingRight: spacing.lg },
  // The post's own 4:5 shape, big enough to see what you picked, small enough that the words sit under it.
  stepPhoto: { width: 112, height: 140, borderRadius: radius.sm, overflow: 'hidden', backgroundColor: colors.surfaceAlt },
  stepAdd: { alignItems: 'center', justifyContent: 'center', gap: spacing.xs },
  stepAddText: { ...font('500'), fontSize: 13, lineHeight: 17, color: colors.textMuted },
  addMoreRow: { paddingTop: spacing.md, alignItems: 'center' },
  addMorePill: { height: 34, flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 14, borderRadius: 17, backgroundColor: 'rgba(255,255,255,0.14)' },
  addMoreText: { ...font('600'), fontSize: 14, lineHeight: 18, color: colors.onMedia },
  stepBleed: { marginHorizontal: -spacing.lg },
  doneWriting: { height: buttonShape.smallHeight, justifyContent: 'center', paddingHorizontal: 2 },
  doneWritingText: { ...font('600'), fontSize: 17, color: colors.brand },
  whoSees: { marginTop: spacing.xl, gap: spacing.sm },
  whoSeesTitle: { ...font('600'), fontSize: 16, lineHeight: 21, color: colors.text },
  whoSeesNote: { ...typography.small, lineHeight: 18, color: colors.textMuted },
  streakLine: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: spacing.xl },
  streakLineText: { ...font('600'), fontSize: 15, lineHeight: 20, color: colors.text },
  scoreBox: { marginTop: spacing.md },
  addScore: { alignSelf: 'flex-start', marginTop: spacing.lg },
  addScoreStats: { alignSelf: 'flex-start', marginTop: -spacing.sm, marginBottom: spacing.lg },
  who: { flexDirection: 'row', alignItems: 'center', gap: 6, maxWidth: 170 },
  whoName: { ...font('600'), fontSize: 15, color: colors.text, flexShrink: 1 },
  whoAsked: { ...typography.small, color: colors.textFaint },
  logRows: { marginTop: spacing.md },
  // How long: the tracker's time on one line, with a small Edit (TrackedLength, as Log your tennis has it).
  lengthBox: { marginTop: spacing.lg },
  handLabel: { ...typography.small, ...font('600'), color: colors.textMuted, marginBottom: spacing.sm },
  handLabelNext: { marginTop: spacing.lg },
  manualStats: { marginTop: spacing.lg },
  hideIt: { alignSelf: 'center', paddingVertical: spacing.lg },
  twiceNote: { ...typography.smallStrong, color: colors.text, marginTop: spacing.md },
  autoNote: { ...typography.small, color: colors.textMuted, marginBottom: spacing.sm },
  autoNoteLink: { ...typography.smallStrong, color: colors.brand },
  autoAsk: { gap: spacing.xs, marginBottom: spacing.md },
  autoAskTitle: { ...typography.smallStrong, color: colors.text },
  autoAskLine: { ...typography.small, color: colors.textMuted, marginBottom: spacing.xs },
  hideItText: { ...font('600'), fontSize: 13, color: colors.textMuted },
  hitFrame: { width: '100%', aspectRatio: 4 / 3, maxHeight: 520, borderRadius: radius.lg, overflow: 'hidden', backgroundColor: '#000', alignSelf: 'center' },
  hitMeta: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  hitPill: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999, borderWidth: 1, borderColor: colors.brand, backgroundColor: colors.brandDim },
  hitPillText: { color: colors.brand, fontSize: 12, ...font('600') },
  hitMetaText: { ...typography.small, color: colors.textMuted, flex: 1 },
  libraryTitle: { ...typography.smallStrong, color: colors.textMuted, paddingTop: spacing.xl, paddingBottom: spacing.sm },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 3 },
  tile: { width: '32.5%', aspectRatio: 9 / 12, borderRadius: radius.sm, overflow: 'hidden', backgroundColor: colors.surfaceAlt },
  tileBadge: { position: 'absolute', right: 6, bottom: 6, textShadowColor: '#0008', textShadowRadius: 3 },
});

/** A carousel page's picture: a photo itself, or a video's still. */
function pagePicture(m: PickedMedia): string | undefined {
  return m.kind === 'photo' ? m.uri : m.thumbnailUrl;
}
