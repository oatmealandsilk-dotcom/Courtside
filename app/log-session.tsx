import { PRESS_DIM } from '@/theme/press';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';

import { CourtSpinner } from '@/components/CourtSpinner';
import { DragSheet } from '@/components/DragSheet';
import { Collapse } from '@/components/ui/Collapse';
import { Chips, FormFold, Section, SheetTitle, Submit, formBody } from '@/components/sheet/SheetForm';
import { WhoYouPlayed } from '@/components/WhoYouPlayed';
import { KIND_LABEL, activityDay, activityTitle, activityWhen, dayWords, fromWho, loggedLabel, privateLine, sessionEyebrow } from '@/features/activity/format';
import { showLogged } from '@/features/activity/useTrackerSession';
import { headToHeadAfter } from '@/features/headToHead/record';
import { askAfterLogged } from '@/features/activity/askAfterLog';
import { Duration } from '@/components/session/Duration';
import { trackerName } from '@/features/activity/lengths';
import { TrackedLength } from '@/components/session/TrackedLength';
import { LengthPicker } from '@/components/session/LengthPicker';
import { DayPicker } from '@/components/session/DayPicker';
import { PlayedAt, type PlayedAtValue } from '@/components/session/PlayedAt';
import { ScoreField } from '@/components/session/ScoreField';
import { ManualStats } from '@/components/session/ManualStats';
import { readManualStats, type ManualRead } from '@/features/activity/manualStats';
import { notTagged, sayNotTagged } from '@/features/activity/notTagged';
import { canScore, readScore, scoreText, setsWinner, tookScoreNotKept } from '@/features/activity/score';
import { computeStats } from '@/features/practice/stats';
import { andList, canTagKind, firstName as firstOfName, isActive, tagsOnSession } from '@/features/activity/sessionTags';
import { pickSource, postOf, postedIndex, sourceOn } from '@/features/activity/recent';
import { canSetLength, cutShort, wholeLine, withLength } from '@/features/activity/sessionLength';
import { formatDistance, isTennisActivity, workoutIcon, workoutName } from '@/features/activity/workouts';
import { useTennisFlags } from '@/features/activity/useTennisFlags';
import { hitPrefill, namesLeft, prefillFor } from '@/features/hits/followUp';
import { useHitPlayers, usePickedPlayers } from '@/features/hits/useHitPlayers';
import { useHitReady } from '@/features/hits/useHitReady';
import { beatenBy, recordToast } from '@/features/records/records';
import { flybyAfter } from '@/features/flyby/flyby';
import { popUp } from '@/features/notifications/whereTo';
import { localDay } from '@/features/practice/stats';
import type { DetectedActivity, ID, PracticeSession, SessionDetail, SessionPlayer, SessionTagStatus } from '@/data/types';
import { confirm } from '@/lib/confirm';
import { duration } from '@/lib/format';
import { KeyboardScrollContext, useKeyboardReveal } from '@/lib/keyboardScroll';
import { isSupabaseConfigured } from '@/lib/supabase';
import { show as showToast } from '@/lib/toast';
import { sessionHref, useSessionNudge } from '@/features/activity/sessionNudge';
import { useApp } from '@/store/AppContext';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { colors, font, spacing, typography, buttonShape } from '@/theme';
import { TextScale } from '@/theme/textScale';
import { corner } from '@/theme/look';
import { goBack, useTabLeave } from '@/lib/goBack';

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
 * What a fitness session logged by hand was, kept as the same slugs a
 * tracker's workouts use (migration 107), so it reads "Run", "Gym" in your
 * sessions like one from the Watch. Each chip says the name it saves as
 * (workoutName, the same list as the server's): what you tap is what the
 * row, the note and the picture say ("Bike ride", never "Ride" then "Bike
 * ride"). Nothing picked stays "Fitness".
 */
const WORKOUT_KINDS: { value: string; label: string }[] = ['run', 'ride', 'swim', 'gym'].map((value) => ({ value, label: workoutName(value) }));

/**
 * Log a session in two taps: what it was (practice is picked already) and
 * how long, then Save. A match can say whether you won. How long is hours
 * and minutes, an hour to start (Oct 7, owner: "just custom"); When is Today,
 * Yesterday or any day of the last four weeks, for the session you forgot to
 * log (Oct 6, owner). A session counts for the day picked.
 *
 * Opened from a "Tennis detected" alert (?activity=), it comes filled in
 * from the tracker's session: its day, its exact length, and a private line
 * of its numbers. Save counts it toward the streak, once; "Not tennis?"
 * hides it instead (migration 58). "Save and post" (or "Post it", once
 * logged) saves the same way, then opens a new post with the session's stats
 * on it: nothing from the tracker is public until that post is shared.
 *
 * Opened from "How was the hit?" (?hit=), it comes filled in from the hit:
 * practice or a match, its usual length, its day, and who played; where it
 * was is kept as the session's note. When your tracker picked up the same
 * game, the prompt sends both (?activity=&hit=): the tracker's session is
 * the one logged, with its own day and length, and the hit fills in the
 * rest, so one game is never logged twice.
 *
 * A match can carry its score (Oct 4, migration 91), typed as "6-4 3-6
 * 10-7", your games first; the result then follows the sets. A practice or
 * drills can too (Oct 6, owner: "well practices can have scores too"), as
 * just the sets: only a match has a result. Editing a logged session
 * (?edit=) can add or change it; ?focus=score (Share's "Add score") opens
 * with the caret in the box, and Save goes back to where it came from.
 *
 * "Who was there" (a match or a practice) tags CourtSide players, up to
 * 3 on a match or 20 on a practice, each asked to accept before their name shows on a post; a name
 * typed that isn't on CourtSide stays private, as before (migration 62).
 * From a hit, its people are tagged already (Dec 29; useHitPlayers), a tap to take off. Opened on a session already
 * logged (?edit=, a row in Your sessions), the sheet is its score and that
 * part, so people can be tagged after the fact; one logged by hand can also
 * change its length and day there (Oct 6), and one that logged itself its
 * length (Dec 14, owner: a watch nobody stopped; sessionLength.ts). A copy of
 * someone else's session (from their tag) is theirs to tag, so it says so instead.
 *
 * Logged by hand, "+ Add calories & heart rate" (Oct 8, owner) opens two
 * optional number boxes at the foot, closed to start with so logging stays
 * two taps. They go in your private log only; a post of the session shows
 * them as "Share health data" says, like a tracker's (migration 154). Not
 * offered until the server keeps them, and never for a tracker's session,
 * whose own numbers win.
 *
 * A live session's Finish (Oct 7) opens the "Log it" composer instead
 * (compose?live=1, see features/activity/finishLive); an address still
 * saying log-session?live=1 is handed on there.
 */
/**
 * A new session logged by hand goes on the New post page (compose?hand=1, Dec 19); false, it is logged on this sheet.
 * Back to the sheet (Dec 20, owner: "I don't even mind if it is like a two-part thing ... when you log it you get brought
 * immediately to a post page exactly the one I shared"): logged here, then straight on to its post page (POST_AFTER_HAND_LOG).
 */
const BY_HAND_ON_POST_PAGE = false;
/**
 * A session logged by hand on this sheet opens its post page the moment it is saved (compose?session=): the same page as a
 * WHOOP session's, with what was typed here on it, a photo, the place and who was there still to add, Done or Post session.
 * false: the "Logged" note and back where the sheet was opened, as before.
 */
const POST_AFTER_HAND_LOG = true;

export default function LogSessionRoute() {
  const params = useLocalSearchParams<Record<string, string>>();
  const { activity, hit, edit, live } = params;
  // Logging one by hand, a player with no watch connected may get "Let your watch log it" first, when it is its turn
  // (features/activity/sessionNudge); it comes back here with ?nudged=1 and the same params. Never for a tracker's
  // session, an edit, or the live session's Finish.
  const nudge = useSessionNudge(() => sessionHref('/log-session', params), params.nudged === '1' || !!activity || !!edit || live === '1');
  // Opened for a hit after a reload, the hit is read again first.
  const hitReady = useHitReady(activity || edit || live === '1' ? undefined : hit);
  if (nudge) return <Redirect href={nudge} />;
  // A tracker's session is logged from the composer now (Oct 2): "Log it"
  // opens a new post with the session on it, with "Save privately" beside Post session.
  // This page still opens from the lock screen's alert and older alert rows
  // (the server's link says /log-session?activity=), so it hands those on.
  if (activity && !edit) return <ToComposer activity={activity} hit={hit} />;
  // A live session's Finish: the same composer, filled in from the clock (Oct 7).
  if (live === '1' && !edit) return <ToLiveLog />;
  if (!hitReady) return null;
  return <LogSession />;
}

function ToLiveLog() {
  useEffect(() => { router.replace({ pathname: '/compose', params: { live: '1' } }); }, []);
  return null;
}

/** What a tracker's session was, with a workout's distance: "Tennis", "Run · 3.1 mi". */
function pickTitle(x: DetectedActivity): string {
  const far = isTennisActivity(x) ? null : formatDistance(x.distanceM);
  return far ? `${activityTitle(x)} · ${far}` : activityTitle(x);
}

function ToComposer({ activity, hit }: { activity: string; hit?: string }) {
  useEffect(() => { router.replace({ pathname: '/compose', params: { activity, ...(hit ? { hit } : {}) } }); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

/*
 * Logging by hand (Your sessions, the + menu, a hit with no tracker copy) and
 * editing a log (?edit=). Since Oct 2 a tracker's session (?activity=) never
 * reaches here: LogSessionRoute hands it to the composer. The tracker parts
 * below (`fresh`, "Save and post", "Post it") are only kept for an address
 * carrying both ?edit= and ?activity=, which nothing in the app sends; they
 * can go once the old lock-screen links have aged out (30 days).
 */
function LogSession() {
  const styles = useThemedStyles(styleDefinitions);
  // `day`: the day it was played, already chosen (an empty day on the Tennis profile's calendar).
  const { activity, hit, edit, focus, hand, day: onDay, minutes: forMinutes, court: atCourt, courtName: atCourtName } = useLocalSearchParams<{ activity?: string; hit?: string; edit?: string; focus?: string; hand?: string; day?: string; minutes?: string; court?: string; courtName?: string }>();
  // Where it was played and whether it lights that court (PlayedAt, Dec 22).
  const [where, setWhere] = useState<PlayedAtValue>({ court: null, light: false });
  // Whether Played at has answered yet: until then a hit's own court still goes with the session; after, only what it shows.
  const whereSet = useRef(false);
  const { actions, detectedActivities, remoteLoaded, ready, hitRequests, currentUserId, users, posts, stories, sessions, sessionTags, sessionTagsReady, manualStatsReady } = useApp();
  // The box you type in stays above a phone's keyboard, and so do the names listed under it.
  const { scroller, onScroll, reveal } = useKeyboardReveal();
  // The hit it was opened for: the prompt's words, or the hit itself if the app was reloaded on the way.
  const [fromHit] = useState(() => {
    if (!hit) return null;
    const known = hitPrefill(hit);
    if (known) return known;
    const h = hitRequests.find((x) => x.id === hit);
    return h && currentUserId ? prefillFor(h, currentUserId, users) : null;
  });
  const [closeSignal, setCloseSignal] = useState(0);
  // The sheet has landed: the long list of names, below the fold, is drawn only then, so nothing holds up the slide (Dec 28).
  // The timer is for a rise that never says it ended (a finger caught it on the way).
  const [landed, setLanded] = useState(false);
  useEffect(() => { const t = setTimeout(() => setLanded(true), 900); return () => clearTimeout(t); }, []);
  // Whether the sheet has started to close (any close: x, Save, a drag, a tap outside, Back) or is gone. A save
  // that fails after that is said in the app's own note, as nobody is left to read the words under the button.
  const sheetGone = useRef(false);
  useEffect(() => { sheetGone.current = false; return () => { sheetGone.current = true; }; }, []);
  const close = () => { sheetGone.current = true; setCloseSignal((n) => n + 1); };
  // On to a session's "Log it" page: this sheet hands over and grows into it, never sliding away first (Oct 16, sheetHandOver).
  const [handOver, setHandOver] = useState(0);
  const toPost = (id: string) => { next.current = id; setHandOver((n) => n + 1); };
  // The session to post once the sheet has slid away, when the player chose to post it.
  const next = useRef<string | null>(null);
  // A session just logged by hand (POST_AFTER_HAND_LOG): its post page, once the sheet has handed over.
  const nextLogged = useRef<string | null>(null);
  // A match against someone: your head to head with them first (app/head-to-head), which goes on from there.
  const nextHead = useRef<ReturnType<typeof headToHeadAfter>>(null);
  // Posting is offered only while the server has tennis sessions switched on for its source.
  const flags = useTennisFlags();
  const postable = (x: DetectedActivity) => sourceOn(x, flags);

  // The tracker session it was opened for. A copy of one already waiting
  // (the same game from the watch and from WHOOP) opens that one instead.
  const found = activity ? detectedActivities.find((x) => x.id === activity) : undefined;
  const twin = found?.status === 'duplicate' && found.duplicateOf ? detectedActivities.find((x) => x.id === found.duplicateOf && x.status === 'new') : undefined;

  // An alert opened from cold lands here before the sessions have loaded:
  // the sheet waits for them, asks once more if it is still not there, and
  // gives up after a while rather than spinning for ever.
  const [looked, setLooked] = useState(false);
  const [gaveUp, setGaveUp] = useState(false);
  useEffect(() => {
    if (!activity || found || !remoteLoaded || looked) return;
    void actions.refreshActivities().finally(() => setLooked(true));
  }, [activity, found, remoteLoaded, looked, actions]);
  useEffect(() => {
    if (!activity) return;
    const t = setTimeout(() => setGaveUp(true), 10_000);
    return () => clearTimeout(t);
  }, [activity]);
  const waiting = !!activity && !found && isSupabaseConfigured && !gaveUp && (!remoteLoaded || !looked);

  // Once saved or hidden, the sheet keeps showing what it was while it slides away.
  const [frozen, setFrozen] = useState<DetectedActivity | null>(null);
  const a = frozen ?? twin ?? found;
  const fresh = a?.status === 'new' ? a : undefined;
  const done = !fresh && (a?.status === 'logged' || a?.status === 'duplicate') ? a : undefined;
  const gone = !!activity && !waiting && !fresh && !done;
  // One session, one post: a logged session already on one of your posts
  // offers no "Post it". Your posts with a session are asked for fresh, as
  // the app may hold only the newest few (the post page checks again).
  useEffect(() => { if (activity) void actions.loadMySessionPosts(); }, [activity, currentUserId]); // eslint-disable-line react-hooks/exhaustive-deps
  const alreadyPosted = !!done && !!postOf({ type: 'tracker', activity: done }, postedIndex(posts, currentUserId));

  const [kind, setKind] = useState<PracticeSession['kind']>(fromHit?.kind ?? 'practice');
  const [kinds] = useState(() => (kind === 'drills' ? WITH_DRILLS : KINDS));
  // A fitness session's kind ("run", "gym"), when picked.
  const [workout, setWorkout] = useState<string | undefined>();
  // Court detection's "Log your tennis at Larkspur?" (Dec 22) opens with how long you were there: 10 minutes to 6 hours.
  const courtMinutes = /^\d{1,3}$/.test(forMinutes ?? '') ? Math.min(360, Math.max(10, Number(forMinutes))) : null;
  const [minutes, setMinutes] = useState<number | null>(fresh ? fresh.minutes : fromHit ? fromHit.minutes : courtMinutes);
  const [editLength, setEditLength] = useState(false);
  // A session that arrives after the sheet opened starts on its own length too.
  const [preset, setPreset] = useState(fresh?.id);
  if (fresh && preset !== fresh.id) { setPreset(fresh.id); setMinutes(fresh.minutes); }
  const [won, setWon] = useState<'won' | 'lost' | null>(null);
  // The score, as typed, on any tennis session (Oct 6). On a match, when one side took more sets it decides the result, and the Won/Lost chips step aside.
  const [score, setScore] = useState('');
  const scored = readScore(score);
  const decided = kind === 'match' ? setsWinner(scored.sets) : undefined;
  const shownWon: 'won' | 'lost' | null = decided === undefined ? won : decided ? 'won' : 'lost';
  // Who you played: CourtSide players to tag, and any name typed that isn't on CourtSide.
  // From a hit, its people are tagged already; with no tagging yet, their names start in the box.
  const hitPlayers = useHitPlayers(fromHit, kind);
  const { players, setPlayers, touched: pickedWho } = usePickedPlayers(hitPlayers);
  const [opponent, setOpponent] = useState(fromHit && !sessionTagsReady ? fromHit.who : '');
  // The words it opened with, so closing asks only about words typed here.
  const [hitWords] = useState(opponent);
  // The hit's names in the title's line, until the list is changed by hand: then the list says who was there.
  const hitWho = pickedWho ? '' : fromHit?.who ?? '';
  // Tagging answered after the sheet opened: the hit's people are tagged instead, so their names leave the box (unless it was typed in).
  useEffect(() => {
    if (sessionTagsReady && hitWords) setOpponent((now) => (now === hitWords ? '' : now));
  }, [sessionTagsReady, hitWords]);
  // The day it was played (Oct 6: any of the last four weeks, not just today or yesterday). From a hit, the hit's day; never one still to come.
  const [playedOn, setPlayedOn] = useState(() => {
    const today = localDay(new Date());
    const from = fromHit?.day ?? (/^\d{4}-\d\d-\d\d$/.test(onDay ?? '') ? onDay : undefined);
    return from && from < today ? from : today;
  });
  // Calories and average heart rate typed in (Oct 8): folded away until asked for, never on a tracker's session.
  const [statsOpen, setStatsOpen] = useState(false);
  const [kcalText, setKcalText] = useState('');
  const [hrText, setHrText] = useState('');
  // How many times Save met a number out of range since the boxes last changed: says why, and puts the caret there.
  const [statsAsked, setStatsAsked] = useState(0);
  const canType = manualStatsReady && !fresh;
  const typedStats: ManualRead = canType && statsOpen ? readManualStats(kcalText, hrText) : {};
  const [saving, setSaving] = useState(false);
  // Which button the save came from, so only that one spins.
  const [andPost, setAndPost] = useState(false);
  const [error, setError] = useState('');

  const firstOf = (id: ID) => users.find((u) => u.id === id)?.name.trim().split(/\s+/)[0] ?? 'They';

  /*
   * "Log a session" with nothing else asked (Your sessions' + Log, Profile,
   * the + menu): first the sessions your tracker picked up that nobody has
   * logged yet, newest first, each opening the composer for it ("Log it"),
   * and "Log one yourself" under them for the by-hand log (owner, Oct 3).
   * With none waiting, the by-hand log opens straight away, as before.
   * Decided once, so it never swaps under your thumb, but only once your
   * tracker's sessions are here: opened before they load (from cold, a link,
   * a refresh in a browser), the sheet waits a moment rather than offering
   * the by-hand log over a session already waiting (the same game, twice).
   */
  const plain = !activity && !hit && !edit;
  const unlogged = useMemo(
    () => (plain ? detectedActivities.filter((x) => x.userId === currentUserId && x.status === 'new' && sourceOn(x, flags)).sort((x, y) => y.startedAt.localeCompare(x.startedAt)) : []),
    [plain, detectedActivities, currentUserId, flags],
  );
  const listLoaded = isSupabaseConfigured ? remoteLoaded : ready;
  // A slow or failed load never keeps the sheet waiting for ever: after a few seconds it goes on with what it has.
  const [waitedOut, setWaitedOut] = useState(false);
  useEffect(() => {
    if (!plain || listLoaded) return undefined;
    const t = setTimeout(() => setWaitedOut(true), 4000);
    return () => clearTimeout(t);
  }, [plain, listLoaded]);
  const [offered, setOffered] = useState<boolean | null>(() => (unlogged.length > 0 ? true : listLoaded ? false : null));
  useEffect(() => {
    if (offered !== null) return;
    if (unlogged.length > 0) setOffered(true);
    else if (listLoaded || waitedOut) setOffered(false);
  }, [offered, unlogged.length, listLoaded, waitedOut]);
  // ?hand=1 (the Session sheet's "Log one yourself", new-session.tsx; Oct 16): straight to the by-hand form,
  // never the tracker's list first (the sheet has just shown it), and never a wait for that list.
  const [byHand, setByHand] = useState(hand === '1');
  const deciding = plain && !byHand && offered === null;
  const choosing = !!offered && !byHand && unlogged.length > 0;
  const logThis = (x: DetectedActivity) => toPost(x.id);

  // Opened on a session already logged (?edit=): its score and who you played (and, logged by hand, its length and day).
  const editing = edit ? sessions.find((x) => x.id === edit && x.userId === currentUserId) : undefined;
  // Your log (and its tags) may still be on its way when the sheet opens from a link.
  const loaded = listLoaded;
  const editTags = editing ? tagsOnSession(sessionTags, editing.id, currentUserId) : [];
  const activeOn = editTags.filter(isActive).map((t) => ({ id: t.taggedId, role: t.role }));
  // What the sheet opened with: the people tagged and the name typed. It is
  // taken again if they arrive after the sheet opened, until anything is touched.
  const [editStart, setEditStart] = useState<{ players: SessionPlayer[]; text: string }>({ players: activeOn, text: editing?.opponent ?? '' });
  const [editPlayers, setEditPlayers] = useState<SessionPlayer[]>(editStart.players);
  const [editText, setEditText] = useState(editStart.text);
  // A logged session's score, as it is in your log (migration 91; any tennis session since Oct 6), to add or change here.
  const [editScore, setEditScore] = useState(scoreText(editing?.sets, true));
  const editScored = readScore(editScore);
  const scoreTouched = useRef(false);
  useEffect(() => {
    if (!editing || scoreTouched.current) return;
    setEditScore(scoreText(editing.sets, true));
  }, [editing?.id, scoreText(editing?.sets)]); // eslint-disable-line react-hooks/exhaustive-deps
  const touched = useRef(false);
  const seedKey = `${editing?.id ?? ''}|${editing?.opponent ?? ''}|${activeOn.map((p) => `${p.id}:${p.role}`).join(',')}`;
  useEffect(() => {
    if (!editing || touched.current) return;
    setEditStart({ players: activeOn, text: editing.opponent ?? '' });
    setEditPlayers(activeOn);
    setEditText(editing.opponent ?? '');
  }, [seedKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const editStatus: Record<ID, SessionTagStatus> = Object.fromEntries(editTags.map((t) => [t.taggedId, t.status]));
  // A no (or a name taken back off) shows until you take it off your log here; the server keeps it, so they are never asked again.
  const [drops, setDrops] = useState<ID[]>([]);
  const editDeclined = editTags.filter((t) => !isActive(t) && !drops.includes(t.taggedId)).map((t) => ({ id: t.taggedId, status: t.status }));
  const editClosed = editing ? tagsOnSession(sessionTags, editing.id, currentUserId, true).filter((t) => !isActive(t)).map((t) => t.taggedId) : [];
  const fromTag = editing?.fromSessionId ? sessionTags.find((t) => t.taggedId === currentUserId && (t.mirroredSessionId === editing.id || t.sessionId === editing.fromSessionId)) : undefined;
  const fromName = fromTag ? firstOfName(users.find((u) => u.id === fromTag.taggerId)?.name ?? '') : '';
  const editScoring = !!editing && canScore(editing.kind) && !editing.fromSessionId;
  // A session logged by hand can change its day and length here too (Oct 6), shown as saved until
  // something is picked. A tracker's keeps the tracker's day and time; a copy of someone else's is theirs.
  const timeEditable = editScoring && !editing?.activityId;
  // One that logged itself keeps the tracker's day, but its length can be put right (Dec 14, owner), by the same control.
  const lengthEditable = timeEditable || (editScoring && canSetLength(editing));
  const [pickedMinutes, setPickedMinutes] = useState<number | null>(null);
  const [pickedDay, setPickedDay] = useState<string | null>(null);
  const editMinutes = pickedMinutes ?? editing?.minutes ?? null;
  const editDay = pickedDay ?? editing?.day ?? localDay(new Date());
  const timeChanged = !!editing && lengthEditable && (editDay !== editing.day || editMinutes !== editing.minutes);
  // Its tracker's own recording: as this phone holds it (two weeks), else what the log remembers. Set shorter, the
  // recording's heart rate and calories come off (sessionLength.ts), and the page says so before Save.
  const recording = editing?.activityId ? detectedActivities.find((x) => x.id === editing.activityId && x.userId === currentUserId) : undefined;
  const recorded = canSetLength(editing) ? recording?.minutes ?? editing?.trackerMinutes ?? editing?.minutes : undefined;
  const shortened = !!editing && recorded != null && editMinutes != null && cutShort(withLength(editing, editMinutes, recorded), recorded);
  // Without the recording here, the numbers on its post (put by there once it is set shorter). A post too old to be here is asked for.
  const heldStats = recorded != null && !recording ? posts.find((p) => p.authorId === currentUserId && p.session?.sessionId === editing?.id)?.session : undefined;
  const [olderStats, setOlderStats] = useState<SessionDetail | null>(null);
  const askStats = recorded != null && !recording && !heldStats ? editing?.id : undefined;
  useEffect(() => {
    if (!askStats) return undefined;
    let on = true;
    void actions.sessionPostStats(askStats).then((got) => { if (on) setOlderStats(got); });
    return () => { on = false; };
  }, [askStats]); // eslint-disable-line react-hooks/exhaustive-deps
  const postStats = heldStats ?? olderStats;
  const lengthNote = shortened ? wholeLine(recording ?? (postStats ? { ...postStats, ...postStats.whole } : undefined), recorded) : undefined;
  // Folding away, it keeps its words until it is gone.
  const noteShown = useRef<string | undefined>(undefined);
  if (lengthNote) noteShown.current = lengthNote;
  // Anyone who accepted is asked again once the day or length changes (the server does it, migration 62): said before Save.
  const reasked = timeChanged ? editTags.filter((t) => t.status === 'accepted').map((t) => firstOf(t.taggedId)) : [];
  /**
   * A save that failed after the sheet was closed. A generic failure (no signal, the server down) offers Try again;
   * a real reason ("Already logged.", a score the server won't take) is said as it is, with nothing to try again.
   */
  const lostSave = (said: string, again: () => void) => {
    const generic = /didn’t save\. Try again\.$/.test(said);
    showToast({
      title: 'Your session didn’t save',
      body: generic ? 'Check your connection and try again.' : said,
      icon: 'alert-circle-outline',
      long: true,
      ...(generic ? { action: { label: 'Try again', onPress: again } } : {}),
    });
  };
  const saveEdit = async () => {
    if (!editing || saving) return;
    // A score that isn't one yet says why, and nothing is saved.
    if (editScoring && editScored.problem) { setError(editScored.problem); return; }
    setSaving(true);
    setError('');
    try {
      // The day and length, only when changed: streak, hours and the week follow.
      if (timeChanged && editMinutes) await actions.setSessionTime(editing.id, { day: editDay, minutes: editMinutes });
      if (canTagKind(editing.kind)) await actions.setSessionOpponent(editing.id, editText);
      // The score, only when it changed: on a match, anyone who accepted is asked again (migration 91).
      if (editScoring && scoreText(editScored.sets) !== scoreText(editing.sets)) {
        await actions.setSessionScore(editing.id, editScored.sets ?? null);
      }
      // Drills has nobody to tag: its score is all there is to save.
      if (!canTagKind(editing.kind)) {
        showToast({ title: 'Saved', icon: 'checkmark-circle-outline', href: popUp.sessionSaved(editing.id) });
        close();
        return;
      }
      // A no taken off your log: off it (the server keeps it, so they are not asked again).
      for (const id of drops) {
        const t = editTags.find((x) => x.taggedId === id && !isActive(x));
        if (t) await actions.removeSessionTag(t.id);
      }
      // Only what was changed here is changed: anyone taken out comes off, anyone
      // added is tagged, a side switched is switched. A tag that arrived from
      // elsewhere in the meantime is left as it is.
      const now = new Set(editPlayers.map((p) => p.id));
      const removed = new Set(editStart.players.filter((p) => !now.has(p.id)).map((p) => p.id));
      const standing = tagsOnSession(sessionTags, editing.id, currentUserId).filter(isActive);
      const wanted: SessionPlayer[] = [
        ...standing.filter((t) => !removed.has(t.taggedId)).map((t) => ({ id: t.taggedId, role: editPlayers.find((p) => p.id === t.taggedId)?.role ?? t.role })),
        ...editPlayers.filter((p) => !standing.some((t) => t.taggedId === p.id)),
      ];
      const before = new Set(standing.map((t) => t.taggedId));
      const added = wanted.filter((p) => !before.has(p.id));
      const refused = sessionTagsReady ? await actions.setSessionPlayers(editing.id, wanted) : [];
      // Who wasn't tagged goes in the same note: one of its own was pushed off by "Saved" before it was drawn (sweep Dec 29).
      const no = notTagged(refused, firstOf);
      const asked = andList(added.filter((p) => !refused.some((r) => r.id === p.id)).map((p) => firstOf(p.id)));
      // The score or the other player only now: this is when the match is between the two of you.
      const had = setsWinner(editing.sets) !== undefined;
      const has = editScoring ? setsWinner(editScored.sets) !== undefined : had;
      const nobody = !standing.some((t) => t.role === 'opponent') && !(editing.opponent ?? '').trim();
      if (has && (!had || nobody)) {
        nextHead.current = headToHeadAfter({ sessionId: editing.id, kind: editing.kind, players: wanted.filter((p) => !refused.some((r) => r.id === p.id)), text: editText, after: { to: 'back' } });
      }
      if (!nextHead.current || no) showToast({ title: 'Saved', body: [no && `${no.title}. ${no.body}`, asked && `${asked} will be asked to accept.`].filter(Boolean).join(' ') || undefined, icon: 'checkmark-circle-outline', href: popUp.sessionSaved(editing.id), ...(no ? { long: true } : {}) });
      close();
    } catch (e) {
      const said = e instanceof Error ? e.message : 'That didn’t save. Try again.';
      if (sheetGone.current) lostSave(said, () => { void saveEdit(); });
      setError(said);
      setSaving(false);
    }
  };

  const save = async (post = false) => {
    if (!minutes || saving) return;
    if (canScore(kind) && scored.problem) { setError(scored.problem); return; }
    // A number out of range says why, by its box, and nothing is saved.
    if (typedStats.problem) { setStatsAsked((n) => n + 1); return; }
    setSaving(true);
    setAndPost(post);
    setError('');
    // The day it counts for (streak, hours, the week): the tracker's own, or the day picked under When.
    const day = fresh ? activityDay(fresh) : playedOn;
    if (fresh) setFrozen(fresh);
    // Who you played goes with a match or a practice only.
    const tagging = canTagKind(kind) ? players : [];
    // From a hit, with nothing typed, anyone who couldn't be tagged for you is kept as private words, as before. Taken off by hand, they weren't there.
    const typed = canTagKind(kind) ? (opponent.trim() || (fromHit && !pickedWho ? namesLeft(fromHit, tagging, users) : '')) : '';
    try {
      // A score on any tennis session (Oct 6); never on a workout.
      const sets = canScore(kind) ? scored.sets : undefined;
      const id = await actions.logSession({
        minutes, kind, won: shownWon === 'won' ? true : shownWon === 'lost' ? false : undefined, ...(sets ? { sets } : {}), opponent: typed, day,
        ...(kind === 'fitness' && workout ? { workout } : {}),
        // A tracker's session: logged as that session, which then counts as logged (migration 58).
        ...(fresh ? { activityId: fresh.id } : {}),
        // From a hit: where it was, as the note, and the court itself in your log (migration 130).
        // A hit with no court yet (Flexible) gives its town, or nothing.
        ...(fromHit?.place ? { note: `At ${fromHit.place}` } : {}),
        ...(where.court ? { courtId: where.court.id, lightsCourt: where.light } : !whereSet.current && fromHit?.placeId ? { courtId: fromHit.placeId } : {}),
        // Typed in by hand (Oct 8): private to your log.
        ...(typedStats.kcal ? { kcal: typedStats.kcal } : {}),
        ...(typedStats.avgHr ? { avgHr: typedStats.avgHr } : {}),
      });
      // Each person tagged is asked to accept; anyone the server turns away is said after.
      if (tagging.length) {
        void actions.setSessionPlayers(id, tagging).then((refused) => sayNotTagged(refused, firstOf));
      }
      const asked = andList(tagging.map((p) => firstOf(p.id)));
      // Logged by hand: straight on to its post page (POST_AFTER_HAND_LOG), which says the streak itself, so no note
      // sits over its buttons. Who was asked to accept is said there by the tag answers above.
      if (POST_AFTER_HAND_LOG && !fresh && !fromHit) {
        sheetGone.current = true;
        nextLogged.current = id;
        nextHead.current = headToHeadAfter({ sessionId: id, kind, players: tagging, text: typed, after: { to: 'post' } });
        setHandOver((n) => n + 1);
        return;
      }
      // Posting goes straight on to the new post, which only opens once the
      // save went through, and says "Posted" when shared. A toast there would
      // sit over its Share button for a few seconds.
      if (post && fresh) next.current = fresh.id;
      // A match against someone: the head to head says it, in place of the note.
      else if ((nextHead.current = headToHeadAfter({ sessionId: id, kind, players: tagging, text: typed, after: { to: 'back' } }))) { /* opened once the sheet has gone (dismissed) */ }
      // The server didn't keep the score (a practice's, before migration 136): said here too, never shown as saved.
      else if (asked) showToast(tookScoreNotKept(id)
        ? { title: 'Logged without the score', body: `Scores aren’t ready yet. ${asked} will be asked to accept.`, icon: 'alert-circle-outline', long: true, href: popUp.sessionSaved(id) }
        : { title: 'Logged', body: `${asked} will be asked to accept.`, glyph: 'logged', href: popUp.sessionSaved(id) });
      else {
        // "Logged · 1h 30m · Match · Won", and the streak once it is two days or more (rolling up only if this made it grow).
        const streak = currentUserId
          ? {
            now: computeStats(currentUserId, [{ id: id, userId: currentUserId, day, minutes, kind, createdAt: new Date().toISOString() }, ...sessions], posts, stories).currentStreakDays,
            before: computeStats(currentUserId, sessions, posts, stories).currentStreakDays,
          }
          : { now: 0, before: 0 };
        const won = kind === 'match' && shownWon ? shownWon === 'won' : undefined;
        // A personal record it beat is the moment instead (records.ts).
        const added: PracticeSession = { id, userId: currentUserId ?? '', day, minutes, kind, won, ...(sets ? { sets } : {}), createdAt: new Date().toISOString() };
        const record = currentUserId ? recordToast(beatenBy(currentUserId, sessions, added, posts, stories), [added, ...sessions]) : null;
        // Then, once that note has gone by itself or been put away (never over a record, a hit's "who else
        // was there", or the Instagram picture): "Something come up today? · Ask" (R11, askAfterLog).
        showLogged(minutes, { kind, won, sets, workout: kind === 'fitness' ? workout : undefined }, streak, id, record, record || fromHit?.placeId ? undefined : askAfterLogged(kind));
        // Logged from a hit at a court: who else was there that day, a few seconds on.
        if (fromHit?.placeId) {
          const people = users;
          flybyAfter({ courtId: fromHit.placeId, courtName: fromHit.place, day, ask: actions.flyby, users: () => people, skip: fromHit.playerIds, delayMs: record ? 5500 : undefined });
        }
      }
      close();
    } catch (e) {
      setFrozen(null);
      const said = e instanceof Error ? e.message : 'That session didn’t save. Try again.';
      // Logged already (on another phone, say): the sheet catches up and says so.
      if (said === 'Already logged.') void actions.refreshActivities();
      // Closed while it was saving: said in a note, with Try again sending the same session once more. Never
      // the hand-over to the New post page from there: the retry says "Logged" instead.
      if (sheetGone.current) lostSave(said, () => { void save(false); });
      setError(said);
      setSaving(false);
    }
  };

  const heroDay = playedOn;
  // From a hit, the time it was set for goes beside its day: "MATCH · TODAY, 6:00PM". Another day picked under When is no longer that time.
  const heroTime = fromHit?.time && playedOn === fromHit.day ? `, ${fromHit.time}` : '';
  const eyebrow = `${sessionEyebrow({ kind, day: heroDay, workout: kind === 'fitness' ? workout : undefined })}${heroTime.toUpperCase()}`;
  const hide = (x: DetectedActivity) => confirm({
    title: 'Hide this session?',
    message: 'It won’t count toward your streak.',
    confirmLabel: 'Hide',
    destructive: true,
    look: 'today',
    onConfirm: () => { setFrozen(x); actions.dismissActivity(x.id); close(); },
  });

  // ---------------------------------------------------------------- closing without losing anything
  // Asked only when something was really typed or tagged. A kind or result chip, a length (the picker's own 60
  // included) or a day alone never ask, so the quick two-tap log stays two taps. A hit's own words (hitWords) and people don't count.
  const typedNew = !!score.trim() || (pickedWho && (players.length > 0 || hitPlayers.length > 0)) || (opponent.trim() !== hitWords.trim() && !!opponent.trim()) || !!kcalText.trim() || !!hrText.trim();
  const formShown = !edit && !waiting && !done && !gone && !deciding && !choosing;
  // Editing: whatever Save would change (the same tests it uses).
  const sameAs = (x: SessionPlayer[], y: SessionPlayer[]) => x.length === y.length && x.every((p) => y.some((q) => q.id === p.id && q.role === p.role));
  const changedEdit = !!editing && (
    timeChanged
    || (editScoring && editScore.trim() !== scoreText(editing.sets, true).trim())
    || editText.trim() !== editStart.text.trim()
    || !sameAs(editPlayers, editStart.players)
    || drops.length > 0
  );
  /** Whether a close the person started can go ahead now; if not, the Discard question decides it. Never while saving or handing over. */
  const mayClose = (then: () => void = close): boolean => {
    if (saving || next.current || sheetGone.current) return true;
    if (changedEdit) {
      confirm({ title: 'Discard your changes?', message: 'Your changes to this session won’t be saved.', confirmLabel: 'Discard', destructive: true, look: 'today', onConfirm: then });
      return false;
    }
    if (formShown && typedNew) {
      confirm({ title: 'Discard this session?', message: 'It hasn’t been logged yet, so what you’ve filled in will be lost.', confirmLabel: 'Discard', destructive: true, look: 'today', onConfirm: then });
      return false;
    }
    return true;
  };
  const guard = useRef(mayClose);
  guard.current = mayClose;
  // A click on a tab in the side menu (a computer) asks the same, and Discard goes on to that tab (useTabLeave).
  useTabLeave((go) => !guard.current(go));
  // The x asks by itself (a close through closeSignal never is); a drag, a tap outside and Back ask through beforeClose.
  const askClose = () => { if (guard.current()) close(); };
  const beforeClose = () => {
    const ok = guard.current();
    if (ok) sheetGone.current = true;
    return ok;
  };

  // A new session by hand (Dec 19, owner: "you should be able to do everything in one step ... it should just be in one
  // place"): the New post page logs it, with its photo, its words, its score and who was there, Save privately or Post
  // session (compose?hand=1). Edits, a tracker's session and a hit's stay on this sheet. BY_HAND_ON_POST_PAGE false: this sheet, as before.
  const handForm = BY_HAND_ON_POST_PAGE && !edit && !activity && !waiting && !fresh && !done && !deciding && !choosing && !fromHit;
  useEffect(() => {
    if (!handForm) return;
    const today = localDay(new Date());
    router.replace({ pathname: '/compose', params: { hand: '1', ...(playedOn < today ? { day: playedOn } : {}) } });
  }, [handForm]); // eslint-disable-line react-hooks/exhaustive-deps
  if (handForm) return null;

  const header = editing ? (
    <SheetTitle title={editing.fromSessionId || !canScore(editing.kind) ? 'Who was there' : `Edit ${KIND_LABEL[editing.kind].toLowerCase()}`} line={`${loggedLabel(editing)} · ${dayWords(editing.day)} · ${duration(editing.minutes)}`} onClose={askClose} />
  ) : edit ? (
    <SheetTitle title="Who was there" onClose={askClose} />
  ) : waiting ? (
    <SheetTitle title="Log your tennis" onClose={askClose} />
  ) : fresh ? (
    <SheetTitle title={fromHit ? 'How was the hit?' : isTennisActivity(fresh) ? 'Log your tennis' : 'Log your workout'} line={`${fromHit?.place ? `${fromHit.place}. ` : ''}From ${fromWho(fresh)} · ${activityWhen(fresh)}. Only you see this.`} lines={2} onClose={askClose} />
  ) : done ? (
    <SheetTitle title={isTennisActivity(done) ? 'Log your tennis' : 'Log your workout'} line={done.status === 'logged' ? 'Logged. It counts toward your streak and hours.' : 'You already logged this session.'} lines={2} onClose={askClose} />
  ) : deciding ? (
    <SheetTitle title="Log a session" onClose={askClose} />
  ) : choosing ? (
    <SheetTitle title="Log a session" line="Your tracker picked these up. Pick one, or log one yourself." lines={2} onClose={askClose} />
  ) : fromHit ? (
    <SheetTitle title="How was the hit?" line={`${fromHit.place ? `${fromHit.place}${hitWho ? ` · with ${hitWho}` : ''}` : hitWho ? `With ${hitWho}` : 'Your hit'}. ${canTagKind(kind) && players.length ? `${players.length === 1 ? `${firstOf(players[0].id)} is` : 'They’re'} asked to accept when you save.` : 'Only you see this.'}`} lines={2} onClose={askClose} />
  ) : (
    <SheetTitle title="Log a session" line="Counts toward your streak. Only you see it." lines={2} onClose={askClose} />
  );
  // A tracker's numbers, yours alone.
  const numbers = fresh ? privateLine(fresh) : '';
  // Once the sheet is gone: the new post with this session's stats, in this page's place, or back where it was opened from.
  const dismissed = () => (next.current ? router.replace({ pathname: '/compose', params: { activity: next.current } })
    : nextHead.current ? router.replace(nextHead.current)
    : nextLogged.current ? router.replace({ pathname: '/compose', params: { session: nextLogged.current } }) : goBack());

  return (
    <DragSheet fitContent slideOpen closeSignal={closeSignal} handOverSignal={handOver} onDismissed={dismissed} beforeClose={beforeClose} onSettled={() => setLanded(true)} peekFraction={edit && !lengthEditable ? 0.6 : 0.7} header={header}>
      <KeyboardScrollContext.Provider value={reveal}>
      {edit ? (
        <>
        <ScrollView ref={scroller} onScroll={onScroll} scrollEventThrottle={32} style={styles.scroll} contentContainerStyle={formBody} keyboardShouldPersistTaps="handled">
          {!editing && !loaded ? (
            <View style={styles.wait}><CourtSpinner size={34} /></View>
          ) : !editing ? (
            <>
              <Text style={styles.notice}>That session is no longer here.</Text>
              <Submit label="Close" onPress={close} />
            </>
          ) : editing.fromSessionId ? (
            <>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.hint}>{fromName ? `This session came from ${fromName}’s tag. It’s theirs to tag.` : 'This session came from someone else’s tag. It’s theirs to tag.'}</Text>
              <Submit label="Close" onPress={close} />
            </>
          ) : !canScore(editing.kind) ? (
            <>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.hint}>Players can be tagged on a match or a practice.</Text>
              <Submit label="Close" onPress={close} />
            </>
          ) : (
            <>
              {/* How long, as the log has it: hours and minutes (Oct 7). */}
              {lengthEditable ? (
                <Section title="How long">
                  <View>
                    <LengthPicker minutes={editMinutes} onChange={setPickedMinutes} stop={recorded} />
                    {/* Under the buttons, so they stay where the finger is; what is below glides down for it. */}
                    <Collapse open={!!lengthNote}><Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.hint, styles.lengthNote]}>{noteShown.current}</Text></Collapse>
                  </View>
                </Section>
              ) : null}
              {/* Any tennis session's score (Oct 6): a match's as before; a practice's or drills' is optional and only the sets. */}
              <Section title={editing.kind === 'match' ? 'Score' : 'Score (optional)'} hint={editing.kind === 'match' && editTags.some((t) => t.status === 'accepted') ? 'Changing it asks the players who accepted to confirm again.' : undefined}>
                <ScoreField kind={editing.kind} focus={focus === 'score'} value={editScore} onChange={(next) => { scoreTouched.current = true; setEditScore(next); }} />
              </Section>
              {timeEditable ? (
                <Section title="When">
                  <DayPicker value={editDay} onChange={setPickedDay} />
                </Section>
              ) : null}
              {canTagKind(editing.kind) ? (
                // Its own heading now the sheet is titled for the session ("Edit practice").
                <Section title="Who was there">
                  <WhoYouPlayed
                    kind={editing.kind}
                    players={editPlayers}
                    onPlayers={(next) => { touched.current = true; setEditPlayers(next); }}
                    text={editText}
                    onText={(next) => { touched.current = true; setEditText(next); }}
                    search={sessionTagsReady}
                    ready={landed}
                    status={editStatus}
                    declined={editDeclined}
                    closed={editClosed}
                    onDrop={(id) => { touched.current = true; setDrops((was) => [...was, id]); }}
                  />
                </Section>
              ) : null}
              {reasked.length ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.hint}>Changing the {timeEditable ? 'day or length' : 'length'} asks {andList(reasked)} to confirm again.</Text> : null}
            </>
          )}
        </ScrollView>
        {editing && !editing.fromSessionId && canScore(editing.kind) ? (
          <View style={styles.footer}>
            {error ? <Text style={styles.error}>{error}</Text> : null}
            <Submit label="Save" onPress={() => { void saveEdit(); }} busy={saving} />
          </View>
        ) : null}
        </>
      ) : waiting || deciding ? (
        <View style={styles.wait}><CourtSpinner size={34} /></View>
      ) : choosing ? (
        <ScrollView contentContainerStyle={formBody}>
          <View style={styles.group}>
            {unlogged.map((x, i) => (
              <Pressable
                key={x.id}
                accessibilityRole="button"
                accessibilityLabel={`Log it: ${activityTitle(x)}, ${duration(x.minutes)}, ${pickSource({ type: 'tracker', activity: x })}, ${activityWhen(x)}`}
                onPress={() => logThis(x)}
                style={({ pressed }) => [styles.pickRow, i > 0 && styles.pickLine, pressed && styles.pressed]}
              >
                <View style={styles.pickIcon}><Ionicons name={isTennisActivity(x) ? 'stopwatch-outline' : workoutIcon(x.sport)} size={18} color={colors.court} /></View>
                <View style={styles.pickWords}>
                  <View style={styles.pickHeroLine}>
                    <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.pickHero}>{duration(x.minutes)}</Text>
                    <View style={styles.pickTag}><Text maxFontSizeMultiplier={TextScale.CARD} style={styles.pickTagText} numberOfLines={1}>{pickSource({ type: 'tracker', activity: x })}</Text></View>
                  </View>
                  {/* "Run · 3.1 mi", as Your sessions and the note say it. */}
                  <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.pickTitle} numberOfLines={1}>{pickTitle(x)}</Text>
                  <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.pickWhen}>{activityWhen(x, new Date(), ' · ')}</Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={colors.textFaint} style={styles.pickChevron} />
              </Pressable>
            ))}
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="Log one yourself" onPress={() => setByHand(true)} style={({ pressed }) => [styles.second, styles.byHand, pressed && styles.pressed]}>
            <Ionicons name="add" size={18} color={colors.text} />
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.secondText}>Log one yourself</Text>
          </Pressable>
        </ScrollView>
      ) : done ? (
        <ScrollView contentContainerStyle={formBody}>
          {done.status === 'logged' && postable(done) && !alreadyPosted ? (
            <>
              <Submit label="Post it" onPress={() => toPost(done.id)} />
              <Pressable accessibilityRole="button" onPress={close} style={({ pressed }) => [styles.second, pressed && styles.pressed]}>
                <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.secondText}>Close</Text>
              </Pressable>
            </>
          ) : (
            <Submit label="Close" onPress={close} />
          )}
        </ScrollView>
      ) : (
        <>
        <ScrollView ref={scroller} onScroll={onScroll} scrollEventThrottle={32} style={styles.scroll} contentContainerStyle={formBody} keyboardShouldPersistTaps="handled">
          {gone ? <Text style={styles.notice}>That session is no longer here.</Text> : null}
          {numbers ? <Text style={styles.numbers}>{numbers}</Text> : null}
          {/* The session as it will go in your log, in the sessions' own look: what and when, then the time, big. */}
          {minutes && !fresh ? (
            <View style={styles.hero} accessible accessibilityLabel={`${eyebrow.toLowerCase()}, ${duration(minutes)}`}>
              <Text maxFontSizeMultiplier={TextScale.CHROME} style={styles.heroEyebrow}>{eyebrow}</Text>
              <View style={styles.heroRow}>
                <Duration minutes={minutes} size={56} color={colors.text} unitColor={colors.textMuted} />
                {kind === 'match' && shownWon ? (
                  <View style={[styles.result, shownWon === 'won' ? styles.resultWon : styles.resultLost]}>
                    <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.resultText, { color: shownWon === 'won' ? colors.brandInk : colors.textMuted }]}>{shownWon === 'won' ? 'Won' : 'Lost'}</Text>
                  </View>
                ) : null}
              </View>
            </View>
          ) : null}
          <Section title="What was it">
            <Chips value={kind} onChange={(k) => { if (k) setKind(k); }} options={kinds} />
          </Section>
          {/* Fitness can say what it was, the way a workout from the Watch does: "Run", "Gym". */}
          {/* Each section that comes with a kind folds open and shut as the kind changes, so Save glides (Oct 22). */}
          <FormFold open={kind === 'fitness' && !fresh} render={() => (
            <Section title="What kind">
              <Chips clearable value={workout} onChange={setWorkout} options={WORKOUT_KINDS} />
            </Section>
          )} />
          <Section title="How long">
            {/* From a tracker the length is simply the tracker's (Oct 3): one line, with Edit for a break (hours and minutes, then Done). */}
            {fresh ? (
              <TrackedLength
                minutes={minutes ?? fresh.minutes}
                trackerMinutes={fresh.minutes}
                tracker={trackerName(fresh)}
                open={editLength}
                onOpen={setEditLength}
                onChange={(m) => setMinutes(m)}
              />
            ) : (
              // Hours and minutes, an hour or five minutes a tap (Oct 7, owner: "just custom").
              <LengthPicker minutes={minutes} onChange={setMinutes} />
            )}
          </Section>
          <FormFold open={kind === 'match'} render={() => (
            <Section title="Result">
              {/* A score that says who won decides it; the chips are for a match with no score, or one level on sets. */}
              {decided === undefined ? (
                <Chips clearable value={won ?? undefined} onChange={(v) => setWon(v ?? null)} options={[{ value: 'won', label: 'Won' }, { value: 'lost', label: 'Lost' }]} />
              ) : null}
              <ScoreField value={score} onChange={setScore} />
            </Section>
          )} />
          {/* A practice or drills can be scored too (Oct 6, owner): optional, just the sets. */}
          <FormFold open={kind !== 'match' && canScore(kind)} render={() => (
            <Section title="Score (optional)">
              <ScoreField kind={kind} value={score} onChange={setScore} />
            </Section>
          )} />
          {/* Where it was played, and Light it up (Dec 22): tennis only. */}
          {kind !== 'fitness' ? (
            <PlayedAt
              day={fresh ? activityDay(fresh) : playedOn}
              adult={users.find((u) => u.id === currentUserId)?.ageGroup === 'adult'}
              given={fromHit?.placeId ? { id: fromHit.placeId, name: fromHit.place || 'the court' } : atCourt ? { id: atCourt, name: atCourtName || 'the court' } : null}
              value={where}
              onChange={(next) => { whereSet.current = true; setWhere(next); }}
            />
          ) : null}
          {/* A tracker's session already knows its day. */}
          {fresh ? null : (
            <Section title="When">
              <DayPicker value={playedOn} onChange={setPlayedOn} />
              {/* Your tracker's session that day is in your log already (logged for you, migration 185): logging it again counts it twice. */}
              {sessions.some((x) => x.userId === currentUserId && x.autoLogged && x.day === playedOn)
                ? <Text style={styles.hint}>Your tracker already logged a session this day. Add the score to that one in Your sessions.</Text>
                : null}
            </Section>
          )}
          {/* Optional, at the foot, folded away (Oct 8, owner): the two taps to log stay two taps. */}
          {canType ? (
            <ManualStats
              open={statsOpen}
              onOpen={(next) => { setStatsOpen(next); setStatsAsked(0); }}
              kcal={kcalText}
              avgHr={hrText}
              onKcal={(t) => { setKcalText(t); setStatsAsked(0); }}
              onAvgHr={(t) => { setHrText(t); setStatsAsked(0); }}
              asked={statsAsked}
              note="A post shows them only if you share health data."
            />
          ) : null}
          {fresh ? (
            <Pressable accessibilityRole="button" accessibilityLabel={isTennisActivity(fresh) ? 'Not tennis? Hide this session' : 'Hide this workout'} hitSlop={8} onPress={() => hide(fresh)} style={({ pressed }) => [styles.hide, pressed && { opacity: PRESS_DIM }]}>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.hideText}>{isTennisActivity(fresh) ? 'Not tennis? Hide it' : 'Hide this workout'}</Text>
            </Pressable>
          ) : null}
          {/* Last: it lists up to 30 people to tick, and nothing should sit under them (Jan 1). */}
          <FormFold open={canTagKind(kind)} render={() => (
            <Section title="Who was there">
              <WhoYouPlayed
                kind={kind}
                players={players}
                onPlayers={setPlayers}
                text={opponent}
                onText={setOpponent}
                search={sessionTagsReady}
                ready={landed}
                suggested={fromHit?.playerIds ?? []}
              />
            </Section>
          )} />
        </ScrollView>
        {/* Held at the foot, always in sight: it was under the list of people, a long scroll down (Jan 1). */}
        <View style={styles.footer}>
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <Submit label="Save" onPress={() => { void save(); }} disabled={!minutes} busy={saving && !andPost} waiting="Pick how long" />
          {fresh && postable(fresh) ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Save and post"
              accessibilityState={{ disabled: !minutes || saving, busy: saving && andPost }}
              disabled={!minutes || saving}
              onPress={() => { void save(true); }}
              style={({ pressed }) => [styles.second, (!minutes || (saving && !andPost)) && styles.secondOff, pressed && styles.pressed]}
            >
              {saving && andPost ? <ActivityIndicator size="small" color={colors.text} /> : null}
              <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.secondText}>Save and post</Text>
            </Pressable>
          ) : null}
        </View>
        </>
      )}
      </KeyboardScrollContext.Provider>
    </DragSheet>
  );
}

const styleDefinitions = StyleSheet.create({
  error: { ...typography.small, color: colors.danger },
  scroll: { flexShrink: 1, minHeight: 0 },
  footer: { paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: spacing.sm, gap: spacing.lg, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border, backgroundColor: colors.bg },
  hero: { gap: 4 },
  heroEyebrow: { ...font('600'), fontSize: 11, letterSpacing: 0.88, color: colors.textMuted },
  heroRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  result: { minHeight: 30, paddingHorizontal: 12, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  resultWon: { backgroundColor: colors.brand },
  resultLost: { borderWidth: 1, borderColor: colors.borderStrong },
  resultText: { ...font('700'), fontSize: 14 },
  wait: { alignItems: 'center', justifyContent: 'center', paddingVertical: spacing.xxl },
  notice: { ...typography.smallStrong, color: colors.text },
  numbers: { ...typography.caption, color: colors.textMuted, fontVariant: ['tabular-nums'] },
  hint: { ...typography.small, color: colors.textFaint },
  lengthNote: { paddingTop: spacing.sm },
  // A full 44-point target for the finger (it was about 34 with its slop).
  hide: { alignSelf: 'center', minHeight: 44, justifyContent: 'center', paddingHorizontal: spacing.sm },
  hideText: { ...typography.smallStrong, color: colors.textMuted },
  // The quieter of the two buttons: Save's size and shape, outlined rather than filled.
  second: { flexDirection: 'row', gap: 10, minHeight: 48, marginTop: -spacing.sm, borderRadius: buttonShape.radius, ...buttonShape.curve, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.borderStrong, backgroundColor: colors.surface },
  secondOff: { opacity: 0.5 },
  secondText: { ...typography.bodyStrong, fontSize: 16, color: colors.text },
  pressed: { opacity: PRESS_DIM },
  // The tracker's sessions waiting to be logged, as Your sessions lists them: how long, big, with the tracker's tag; what; the day and times.
  group: { borderRadius: corner(20), borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border, backgroundColor: colors.surface, overflow: 'hidden', paddingHorizontal: spacing.lg },
  pickRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md, paddingVertical: 14 },
  pickLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  pickIcon: { width: 22, height: 32, alignItems: 'center', justifyContent: 'center' },
  pickWords: { flex: 1, minWidth: 0, gap: 3 },
  pickHeroLine: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 32 },
  // Dec 22 polish: medium, as Past workouts' rows (DESIGN.md, the Medium Top Rule: nothing above 17px heavier than 500).
  pickHero: { fontSize: 21, lineHeight: 26, ...font('500'), letterSpacing: -0.5, color: colors.text, fontVariant: ['tabular-nums'] },
  // A tag, not a pill: it can't be pressed (DESIGN.md, the Pill Rule), so a small corner, as the hit card's tag.
  pickTag: { flexShrink: 1, paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6, backgroundColor: colors.surfaceAlt },
  pickTagText: { fontSize: 11, lineHeight: 15, ...font('600'), letterSpacing: 0.2, color: colors.textMuted },
  pickTitle: { fontSize: 15, lineHeight: 20, ...font('500'), color: colors.text },
  pickWhen: { fontSize: 14, lineHeight: 19, color: colors.textMuted, fontVariant: ['tabular-nums'] },
  pickChevron: { alignSelf: 'center' },
  byHand: { marginTop: 0 },
});
