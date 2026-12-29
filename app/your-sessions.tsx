import { PRESS_DIM } from '@/theme/press';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { router, useLocalSearchParams } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';

import { Fold, FoldList } from '@/components/ui/Fold';
import { FoldChevron } from '@/components/ui/FoldChevron';
import { CourtGlyph } from '@/components/map/CourtGlyph';
import { DayLead } from '@/components/tennis/ProfileParts';
import { FlybyPill } from '@/components/flyby/FlybyPill';
import { WeekSummary } from '@/components/recap/RecapCard';
import Reanimated, { FadeIn } from 'react-native-reanimated';
import { Collapse } from '@/components/ui/Collapse';
import { FOLD_AWAY_MS, FoldAway } from '@/components/ui/FoldAway';
import { HeightGlide } from '@/components/ui/HeightGlide';
import { JumpFlash, useJumpTo, type JumpTarget } from '@/components/JumpTo';
import { PartnerStreaksBox } from '@/components/PartnerStreak';
import { PersonalRecords, RecordPill } from '@/components/records/PersonalRecords';
import { boxLook, cardLook, quietBox } from '@/components/session/SessionCard';
import { ScoreBoardCompact } from '@/components/session/ScoreBoard';
import { LoggedTitle, type PeopleLine } from '@/components/LoggedTitle';
import { Avatar, EmptyState, Screen } from '@/components/ui';
import { FaceLink } from '@/components/FaceLink';
import type { DetectedActivity, Post, PracticeSession, SessionTag, User } from '@/data/types';
import { activityTitle, activityWhen, dayWords, loggedLabel } from '@/features/activity/format';
import { canTagKind, firstName, peopleText, peopleWords, yourResult } from '@/features/activity/sessionTags';
import { canScore } from '@/features/activity/score';
import { popUp } from '@/features/notifications/whereTo';
import { show as showToast } from '@/lib/toast';
import { ATTACH_DAYS, pickSource, postOf, postedIndex, sourceOn, type SessionPick } from '@/features/activity/recent';
import { isTracker } from '@/features/activity/flags';
import { useTennisFlags } from '@/features/activity/useTennisFlags';
import { askWithSharing, formatDistance, isTennisActivity, workoutIcon, WORKOUTS_ASK } from '@/features/activity/workouts';
import { consentLine, onConnect } from '@/features/activity/autoLogSharing';
import { appleHealthAvailable } from '@/features/health/appleHealth';
import { computeStats, localDay, previous } from '@/features/practice/stats';
import { usePostsOf } from '@/features/posts/useLoads';
import { lastWeekStart, showWeekCard, weekRange, weekRecap } from '@/features/recap/recap';
import { putRecapAway as storeRecapAway, readRecapAway, recapAwayKnown } from '@/features/recap/recapAway';
import { computeRecords, RECORD_ICON, recordSessionIds, weekStart } from '@/features/records/records';
import { useMonthLook } from '@/features/players/month/monthLook';
import { confirm } from '@/lib/confirm';
import { goBack } from '@/lib/goBack';
import { useArrived } from '@/lib/useArrived';
import { useStillLoading } from '@/lib/useStillLoading';
import { usePressV2 } from '@/features/navigation/pressV2';
import { duration } from '@/lib/format';
import { useApp } from '@/store/AppContext';
import { useTheme, useThemedStyles } from '@/theme/ThemeProvider';
import { colors, font, radius, spacing, typography, withAlpha, buttonShape } from '@/theme';
import { LESS_AI_ROUND2, LESS_AI_SESSIONS } from '@/theme/look';
import { openPost } from '@/features/navigation/openPost';

/** Weeks shown at first; "Show earlier weeks" adds as many again. */
const WEEKS = 8;
/**
 * Sessions built with the page (whole weeks, at least this many rows: more than a screenful under
 * the summary); the rest of the weeks once the page has slid in (useArrived).
 */
const FIRST_ROWS = 10;
/** A session row's top and bottom padding, and the height of its first line (the big number, and the button beside it). */
const ROW_PAD = 14;
const HERO_LINE = 32;
/** The row's lead column: the icon (22), or the date under the hand-made look (34). */
const LEAD = LESS_AI_SESSIONS ? 34 : 22;

/** The Monday a day's week starts on, as a day ("2026-09-28"). */
function weekOf(day: string): string {
  const d = new Date(`${day}T12:00:00`);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return localDay(d);
}

/** A phrase kept whole ("Apple Watch", "1h 15m"): a small line then breaks only between its parts, never inside one. */
const keep = (s: string) => s.replace(/ /g, ' ');

/** "This week", "Last week", or "Sep 15 – 21" ("Sep 29 – Oct 5" across a month). */
function weekLabel(start: string, now = new Date()): string {
  const thisWeek = weekOf(localDay(now));
  if (start === thisWeek) return 'This week';
  const last = new Date(`${thisWeek}T12:00:00`);
  last.setDate(last.getDate() - 7);
  if (start === localDay(last)) return 'Last week';
  const a = new Date(`${start}T12:00:00`);
  const b = new Date(a);
  b.setDate(b.getDate() + 6);
  const month = (d: Date) => d.toLocaleDateString(undefined, { month: 'short' });
  return a.getMonth() === b.getMonth() ? `${month(a)} ${a.getDate()} – ${b.getDate()}` : `${month(a)} ${a.getDate()} – ${month(b)} ${b.getDate()}`;
}

/**
 * Your sessions, for your eyes only: what your tracker picked up and nobody
 * has logged yet at the top, with Log it; then everything you logged, newest
 * first, a week at a time with that week's hours on court. Each says what it
 * was, how long, where it came from and where it was, if you said; and
 * "Post it" to put it on a post (photo optional), or "Posted" once it is on
 * one. A session is posted once at most, and only when you choose: logging
 * never posts anything (owner, Oct 2). A tracker whose source the server has
 * switched off shows nothing of its own here: its sessions waiting to be
 * logged are left out, and logged ones say "Tracker", not WHOOP or the Watch.
 *
 * Who you played (migration 62), by first name: a tag still waiting reads
 * "vs June · Waiting", an accepted one "vs Mira" with a small tick. A tap on
 * a match or a practice opens its score and "Who you played", to add a score
 * or tag people after the fact; on drills, its score (Oct 6). Tags of you
 * that you haven't answered sit at the very top, under
 * "Tagged you", with Accept and Decline and your side of the result ("You
 * won"); a session you accepted into your log reads as yours, shared with
 * you ("Practice", labelled "with Mira"), with Post it to post it as your
 * own (its people named by the server, migration 77), and a tap on it opens
 * that tag. The phone alert for
 * a tag opens this page with ?tag= (the tagger's session), and the tag's
 * sheet opens on top. A note about a session ("Logged", "Tag accepted")
 * opens it with ?session=: scrolled to that session, or to your copy of it,
 * which lights up for a moment (Dec 14).
 */
export default function YourSessions() {
  const styles = useThemedStyles(styleDefinitions);
  const monthLook = useMonthLook();
  const { currentUserId, sessions, detectedActivities, posts, stories, sessionTags, users, actions, integrations, partnerStreaks, ready, snapshotShown } = useApp();
  // Opened by its own address, the app holds only the newest few of your posts, and a streak counts them all.
  usePostsOf(currentUserId);
  const flags = useTennisFlags();
  const apple = integrations.find((i) => i.provider === 'apple-health');
  // Past workouts (Oct 5): once every workout is switched on and Apple Health reads them (their own yes
  // to it, kept on the connection itself, so only ever there while Apple Health is connected).
  const pastOn = flags.workoutsApple && !!apple?.readsWorkouts && !!apple.readsAllWorkouts;
  // The list also holds tennis from WHOOP and the other trackers that have sessions on: it says so.
  const otherTrackers = integrations.some((i) => i.provider !== 'apple-health' && i.connected && i.readsWorkouts
    && (i.provider === 'whoop' ? flags.whoop : isTracker(i.provider) ? flags[i.provider] : false));
  const pastFrom = otherTrackers ? 'your trackers' : 'Apple Health';
  // Tennis sessions on from Apple Health, every workout not yet: offered here too (on this iPhone), never switched on for them.
  // Not on an iPhone or iPad (Apple's 5.1.1(iv), build 22 review, Nov 12): the card has its own Not now and leads to
  // Apple's Health sheet. Every workout is still turned on from the Health page's own row, straight to Apple's sheet.
  const offerOn = Platform.OS !== 'ios' && flags.workoutsApple && !!apple?.connected && !!apple.readsWorkouts && !apple.readsAllWorkouts && appleHealthAvailable();
  // Opened from a tag's phone alert: its sheet opens over this page, once.
  const { tag: tagParam, session: sessionParam } = useLocalSearchParams<{ tag?: string; session?: string }>();
  const opened = useRef<string | null>(null);
  useEffect(() => {
    if (!tagParam || opened.current === tagParam) return;
    opened.current = tagParam;
    const t = setTimeout(() => router.push({ pathname: '/session-tag', params: { session: tagParam } }), 250);
    return () => clearTimeout(t);
  }, [tagParam]);
  // Your tags asked for fresh, so a "Waiting" that has since been answered says so.
  useEffect(() => { if (currentUserId) void actions.refreshSessionTags(); }, [currentUserId]); // eslint-disable-line react-hooks/exhaustive-deps
  const taggedYou = useMemo(
    () => sessionTags.filter((t) => t.taggedId === currentUserId && t.status === 'pending' && !t.dropped && users.some((u) => u.id === t.taggerId)).sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [sessionTags, currentUserId, users],
  );
  const [weeks, setWeeks] = useState(WEEKS);
  // Sessions on their way off the list: each folds shut (FoldAway) and is then removed (Oct 22).
  const [leaving, setLeaving] = useState<Set<string>>(() => new Set());
  const removeSession = (id: string) => {
    setLeaving((was) => new Set(was).add(id));
    setTimeout(() => {
      actions.deleteSession(id);
      // Then let go of it: gone from the list, or (a remove that failed and came back) shown again,
      // instead of kept folded shut at no height until the page is left.
      setLeaving((was) => { if (!was.has(id)) return was; const next = new Set(was); next.delete(id); return next; });
    }, FOLD_AWAY_MS);
  };
  // "Post it" waits until your posts with a session have been asked for
  // fresh (the app may hold only the newest few), so a session already on a
  // post never offers a second one. If they could not be read, the posts the
  // app holds are all there is to go on.
  const [checked, setChecked] = useState(false);
  useEffect(() => {
    // Opened from a link or reloaded, the page is up before the account is known: it waits for it.
    if (!currentUserId) return undefined;
    let on = true;
    void actions.loadMySessionPosts().finally(() => { if (on) setChecked(true); });
    return () => { on = false; };
  }, [currentUserId]); // eslint-disable-line react-hooks/exhaustive-deps

  const waiting = useMemo(
    () => detectedActivities.filter((a) => a.userId === currentUserId && a.status === 'new' && sourceOn(a, flags)).sort((a, b) => b.startedAt.localeCompare(a.startedAt)),
    [detectedActivities, currentUserId, flags],
  );
  const posted = useMemo(() => postedIndex(posts, currentUserId), [posts, currentUserId]);
  const groups = useMemo(() => {
    const mine = sessions.filter((s) => s.userId === currentUserId)
      .sort((a, b) => (a.day < b.day ? 1 : a.day > b.day ? -1 : b.createdAt.localeCompare(a.createdAt)));
    const byWeek: { start: string; list: PracticeSession[] }[] = [];
    for (const s of mine) {
      const start = weekOf(s.day);
      const last = byWeek[byWeek.length - 1];
      if (last?.start === start) last.list.push(s);
      else byWeek.push({ start, list: [s] });
    }
    return byWeek;
  }, [sessions, currentUserId]);
  // A page can only start to slide in once all of it is built, and eight weeks of rows held the
  // tap on the streak pill or "See your sessions" up (Oct 24, owner: "Buttons need to be way more
  // responsive. They are way to delayed when I click them"). So the first weeks come with the
  // page, enough to fill the screen (FIRST_ROWS), and the rest once it has slid in, as background
  // work, below the first screen; the foot of the page (Show earlier weeks, the hint, Past
  // workouts) waits with them, so nothing is seen moving down.
  // That wait is the quicker press feel's (pressV2). Not on the website, which has no slide to wait
  // for: every week comes with the page there, as before.
  const arrived = useArrived(usePressV2() && Platform.OS !== 'web');
  const firstWeeks = useMemo(() => {
    let rows = 0;
    let n = 0;
    while (n < groups.length && rows < FIRST_ROWS) { rows += groups[n].list.length; n += 1; }
    return n;
  }, [groups]);
  // Opened at one session (?session=): its week is shown however far back it is, and the page goes to it.
  const atSession = useMemo(() => {
    if (!sessionParam) return null;
    const is = (s: PracticeSession) => s.id === sessionParam || s.fromSessionId === sessionParam;
    const week = groups.findIndex((g) => g.list.some(is));
    return week < 0 ? null : { id: groups[week].list.find(is)!.id, weeks: week + 1 };
  }, [sessionParam, groups]);
  const jump = useJumpTo(atSession?.id);
  const openWeeks = Math.max(weeks, atSession?.weeks ?? 0);
  const shownWeeks = arrived ? openWeeks : Math.min(openWeeks, firstWeeks);
  const allBuilt = shownWeeks >= Math.min(openWeeks, groups.length);
  // What each row looks up, found once rather than by searching every list for every row.
  const lookups = useMemo(() => {
    // The first of each id wins, as the old search (find) found it, should a list ever hold one twice.
    const firstById = <T extends { id: string }>(list: readonly T[]) => {
      const byId = new Map<string, T>();
      list.forEach((item) => { if (!byId.has(item.id)) byId.set(item.id, item); });
      return byId;
    };
    const activityById = firstById(detectedActivities);
    const postById = firstById(posts);
    const userById = firstById(users);
    // A copy from someone's tag: its tag is the first of yours (in the list's order) whose copy is
    // this session, or whose session this one came from.
    const byCopy = new Map<string, { tag: SessionTag; at: number }>();
    const bySource = new Map<string, { tag: SessionTag; at: number }>();
    sessionTags.forEach((tag, at) => {
      if (tag.taggedId !== currentUserId) return;
      if (tag.mirroredSessionId && !byCopy.has(tag.mirroredSessionId)) byCopy.set(tag.mirroredSessionId, { tag, at });
      if (!bySource.has(tag.sessionId)) bySource.set(tag.sessionId, { tag, at });
    });
    const tagOf = (s: PracticeSession): SessionTag | undefined => {
      if (!s.fromSessionId) return undefined;
      const a = byCopy.get(s.id);
      const b = bySource.get(s.fromSessionId);
      return a && b ? (a.at <= b.at ? a.tag : b.tag) : (a ?? b)?.tag;
    };
    return { activityById, postById, userById, tagOf };
  }, [detectedActivities, posts, users, sessionTags, currentUserId]);
  // Old enough that its tracker numbers are gone (30 days, migration 58) is too old to post: the same two weeks "Add session stats" offers.
  const firstPostable = localDay(Date.now() - ATTACH_DAYS * 86_400_000);

  // Personal records (Oct 5): from 3 sessions on. The sessions holding one wear a gold "Record", the best week "Best week".
  const tennisCount = useMemo(() => sessions.filter((s) => s.userId === currentUserId && s.kind !== 'fitness').length, [sessions, currentUserId]);
  const records = useMemo(() => (currentUserId ? computeRecords(currentUserId, sessions, posts, stories) : {}), [currentUserId, sessions, posts, stories]);
  // The gold marks too: a first session, or a first week, is not yet the best of anything.
  const enoughForRecords = tennisCount >= 3;
  const recordIds = useMemo(() => recordSessionIds(enoughForRecords ? records : {}), [records, enoughForRecords]);
  const streakNow = useMemo(() => (currentUserId ? computeStats(currentUserId, sessions, posts, stories).currentStreakDays : 0), [currentUserId, sessions, posts, stories]);

  // "Your week" (the weekly recap, in the app): Monday to Wednesday, until put away for that week.
  const recap = useMemo(() => (currentUserId ? weekRecap(currentUserId, sessions, posts, stories, lastWeekStart()) : null), [currentUserId, sessions, posts, stories]);
  // Known from an earlier visit or read ahead by the Tennis profile, it is there on the first frame (Oct 22):
  // the summary no longer drops in and pushes the lists down.
  const [recapAway, setRecapAway] = useState<boolean | null>(() => (currentUserId && recap ? recapAwayKnown(currentUserId, recap.week) : null));
  useEffect(() => {
    if (!currentUserId || !recap) return undefined;
    let on = true;
    void readRecapAway(currentUserId, recap.week).then((v) => { if (on) setRecapAway(v); });
    return () => { on = false; };
  }, [currentUserId, recap?.week]); // eslint-disable-line react-hooks/exhaustive-deps
  const putRecapAway = () => {
    setRecapAway(true);
    if (currentUserId && recap) storeRecapAway(currentUserId, recap.week);
  };

  // Flyby (Oct 5): today's and yesterday's sessions played at a court carry "3 others here today".
  const flybyDays = [localDay(new Date()), previous(localDay(new Date()))];

  // The page's cards wear the Share card's cream (Oct 6, owner: "those are better than green"), read from the live theme.
  const { theme } = useTheme();
  // The summary is one of the session boxes (Oct 6, owner: "they need the wash"): their look and wash, from cardLook.
  // On Clean the summary is drawn like the stats sheet (Oct 25, "D all for less ai", item 4): the session boxes' in-app
  // look (boxLook), light with a hairline and black figures. Every court but Night is the quiet box near the page
  // (Oct 25, owner: "I meant the tennis profile card and the activity cards"): boxLook too.
  const look = LESS_AI_ROUND2 || quietBox(theme) ? boxLook(theme) : cardLook(theme);
  // A full-colour box (a city court's shirt, the green box): the records row takes the box's own ink.
  const onBrand = look.filled;
  // The summary is last week's recap while it is up (Monday to Wednesday, until put away), else this week so far.
  const recapUp = !!recap && showWeekCard(recap);
  const showRecap = recapUp && recapAway === false;
  const thisWeek = useMemo(() => (currentUserId ? weekRecap(currentUserId, sessions, posts, stories, weekStart(localDay(new Date()))) : null), [currentUserId, sessions, posts, stories]);
  // Personal records fold into one row at the summary's foot; a tap opens them under it.
  const [recordsOpen, setRecordsOpen] = useState(false);
  const recordList = Object.values(records).filter((r): r is NonNullable<typeof r> => !!r);
  const recordsShown = enoughForRecords && recordList.length > 0;
  const freshRecord = recordList.some((r) => r.reached >= localDay(Date.now() - 7 * 86_400_000));

  // The one filled green button on the page: everything else is a white outline or words.
  const logButton = (
    <Pressable accessibilityRole="button" accessibilityLabel="Log a session" hitSlop={10} onPress={() => router.push('/log-session')} style={({ pressed }) => [styles.log, pressed && styles.pressed]}>
      <Ionicons name="add" size={16} color={colors.bg} />
      <Text style={styles.logText}>Log</Text>
    </Pressable>
  );

  const recordsRow = recordsShown ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Personal records, ${recordList.length}${freshRecord ? ', one new this week' : ''}`}
      accessibilityState={{ expanded: recordsOpen }}
      onPress={() => setRecordsOpen((o) => !o)}
      style={({ pressed }) => [styles.recordsRow, pressed && styles.pressed]}
    >
      <Ionicons name={RECORD_ICON} size={16} color={onBrand ? look.ink : colors.sun} />
      <Text style={[styles.recordsWord, { color: onBrand ? look.ink : colors.text }]}>Personal records</Text>
      {freshRecord ? (onBrand ? <View style={[styles.newPill, { backgroundColor: withAlpha(look.ink, 0.16) }]}><Text style={[styles.newText, { color: look.ink }]}>New</Text></View> : <RecordPill label="New" />) : null}
      <Text style={[styles.recordsCount, { color: look.muted }]}>{recordList.length}</Text>
      <FoldChevron open={recordsOpen} color={look.muted} />
    </Pressable>
  ) : null;

  /*
   * Opened from a link, your streaks with partners come a moment after the page, and the lists under them were pushed
   * down 110 px as you started to read. Opened that way, the lists wait for them (under a second: they may never come),
   * then fade in where they stay. Opened inside the app, everything is there on the first frame, as before.
   */
  const stillLoading = useStillLoading();
  const [fromLink] = useState(() => !ready);
  const accountHere = !stillLoading || snapshotShown;
  const [waitedOut, setWaitedOut] = useState(false);
  useEffect(() => {
    if (!fromLink || !accountHere) return undefined;
    const t = setTimeout(() => setWaitedOut(true), 900);
    return () => clearTimeout(t);
  }, [fromLink, accountHere]);
  const listsNow = !fromLink || !monthLook.mine || (accountHere && partnerStreaks !== null) || waitedOut;

  const todo = taggedYou.length + waiting.length;
  // Whether the summary missed the first frame: then (only then) it fades in when it comes.
  const summaryLate = useRef(false);
  const summaryNow = !!(groups.length && recap && thisWeek && (!recapUp || recapAway !== null));
  useEffect(() => { if (!summaryNow) summaryLate.current = true; }, [summaryNow]);
  // Put away, "Your week" gives way to This week inside the same box: the box stays and only its words fade (WeekSummary).

  return (
    // "Only you see this." goes on Your sessions (Oct 24, owner circled the panel that drops it: "Do these quadrants").
    <Screen title="Your sessions" subtitle={LESS_AI_SESSIONS ? undefined : 'Only you see this.'} compactTitle onBack={() => goBack('/profile')} right={logButton} scrollRef={jump.scrollRef}>
      {/* 1. One summary: the week's time on court, big, with your records folded into its foot. */}
      {/* The first time ever (nothing read ahead yet) it still arrives a beat late: it fades in as the page below glides down. */}
      <HeightGlide duration={260}>
      {groups.length && recap && thisWeek && (!recapUp || recapAway !== null) ? (
        <Reanimated.View entering={summaryLate.current ? FadeIn.duration(220) : undefined}>
        {showRecap ? (
          <WeekSummary recap={recap} look={look} label={`Last week · ${weekRange(recap.week)}`} onOpen={() => router.push({ pathname: '/weekly-recap', params: { week: recap.week } })} onClose={putRecapAway}>
            {recordsRow}
          </WeekSummary>
        ) : (
          <WeekSummary recap={thisWeek} look={look} label="This week" extra={streakNow > 1 ? `${streakNow}-day streak` : null}>
            {recordsRow}
          </WeekSummary>
        )}
        </Reanimated.View>
      ) : null}
      </HeightGlide>
      {/* Your records fold out under the summary with a smooth height change, and fold back (Oct 22). */}
      <Collapse open={recordsShown && recordsOpen}>
        {recordsShown ? (
          <View style={styles.recordsOpen}>
            <PersonalRecords records={records} sessions={sessions} sessionTags={sessionTags} users={users} currentStreak={streakNow} privateNote={false} heading={false} />
          </View>
        ) : null}
      </Collapse>
      {listsNow ? (
      <Reanimated.View entering={fromLink ? FadeIn.duration(220) : undefined}>
      {/* Your weekly streaks with hitting partners, here now the Tennis profile is your month (Dec 14, monthLook). */}
      {monthLook.mine ? <PartnerStreaksBox head={<Text accessibilityRole="header" style={styles.sectionTitle}>Partner streaks</Text>} wrap={(rows) => <PlainRows>{rows}</PlainRows>} /> : null}
      {!waiting.length && !groups.length && !taggedYou.length ? (
        <EmptyState
          icon="stopwatch-outline"
          title="No sessions yet"
          // The page's subtitle already says only you see it. One sentence a line: no word left on its own under the rest.
          body={'Log one after you play.\nIt keeps your streak going.'}
          action={{ label: 'Log a session', onPress: () => router.push('/log-session') }}
        />
      ) : null}

      {/* 2. One "To do": tags waiting on your answer, then what your trackers picked up, as compact rows with quiet buttons. */}
      {/* (The last one answered, To do folds away whole, its heading with it: both used to go in one frame.) */}
      <Fold open={todo > 0}>
        <View style={styles.weekHead}>
          <Text accessibilityRole="header" style={[styles.sectionTitle, styles.weekName]}>To do</Text>
          <Text style={styles.weekHours}>{todo}</Text>
        </View>
        <PlainRows>
          {/* Answered, a row folds out and the ones under it glide up (as Notifications). */}
          <FoldList items={taggedYou} keyOf={(t) => t.id} render={(t, i) => <TaggedYou tag={t} tagger={users.find((u) => u.id === t.taggerId)!} line={i > 0} />} />
          <FoldList items={waiting} keyOf={(a) => a.id} render={(a, i) => <Waiting activity={a} line={i > 0 || taggedYou.length > 0} />} />
        </PlainRows>
      </Fold>

      {/* 3. Your sessions, a week at a time. */}
      {groups.slice(0, shownWeeks).map(({ start, list }) => {
        const onCourt = list.filter((s) => s.kind !== 'fitness').reduce((sum, s) => sum + s.minutes, 0);
        return (
          // A week whose last session is removed folds shut as a whole, heading and all.
          <FoldAway key={start} gone={list.every((x) => leaving.has(x.id))}>
            <View style={styles.weekHead}>
              <Text accessibilityRole="header" style={[styles.sectionTitle, styles.weekName]}>{weekLabel(start)}</Text>
              {enoughForRecords && records.week?.from === start ? <View style={styles.bestWeek}><RecordPill label="Best week" /></View> : null}
              {/* This week's hours are the card's at the top: said once under the hand-made look (Oct 24). */}
              {onCourt && !(LESS_AI_SESSIONS && weekLabel(start) === 'This week') ? <Text style={styles.weekHours}>{duration(onCourt)} on court</Text> : null}
            </View>
            <PlainRows>
              {list.map((s, i) => {
                const found = s.activityId ? lookups.activityById.get(s.activityId) : undefined;
                // A tracker's session posts with its tracker numbers, and is named for its tracker, only while its source is switched on; otherwise as you logged it.
                const activity = found && sourceOn(found, flags) ? found : undefined;
                const pick: SessionPick = activity ? { type: 'tracker', activity, session: s } : { type: 'logged', session: s };
                const postId = postOf(pick, posted);
                // A copy from someone's tag reads as yours, a session shared with you: "with Mira" beside its length
                // ("Match · Lost vs Mira" when she was across the net), Post it to post it as your own, and a tap opens the tag.
                const from = lookups.tagOf(s);
                const fromWho = from ? lookups.userById.get(from.taggerId) : undefined;
                const fromFirst = fromWho ? firstName(fromWho.name) : '';
                const people: PeopleLine | null = from && fromFirst
                  ? (s.kind === 'match' && from.role === 'opponent' ? { vs: [{ name: fromFirst, state: 'typed' }], with: [], allWaiting: false } : null)
                  : peopleWords(s, sessionTags, users);
                // Where it was played: the log's own court, else the court on its post (migration 130).
                const itsPost = postId ? lookups.postById.get(postId) : undefined;
                const courtId = s.courtId ?? itsPost?.court?.id;
                const courtName = s.note?.startsWith('At ') ? s.note.slice(3).split(' · ')[0] : itsPost?.court?.name ?? 'this court';
                const flyby = courtId && flybyDays.includes(s.day) && s.kind !== 'fitness'
                  ? <FlybyPill courtId={courtId} courtName={courtName} day={s.day} />
                  : null;
                const share = () => router.push({ pathname: '/share-session', params: postId ? { post: postId, session: s.id } : { session: s.id } });
                // Where it came from, on the day's line: the tracker's name ("WHOOP"), or who shared it with you. Logged
                // by hand is the usual, so it says nothing. A tag copy whose title already names them says it once.
                const tracked = s.fromSessionId ? (people ? '' : fromFirst ? `with ${fromFirst}` : 'Shared with you')
                  : pick.type === 'tracker' ? pickSource(pick) : s.activityId ? 'Tracker' : '';
                // Logged for you by the server, privately (migration 185): "Logged for you · WHOOP".
                const source = s.autoLogged ? `Logged for you${tracked ? ` · ${tracked}` : ''}` : tracked;
                return (
                  <FoldAway key={s.id} gone={leaving.has(s.id)}>
                  <Logged
                    session={s}
                    people={people}
                    // A match or a practice opens who you played (a tag's copy, its tag); drills and fitness open their picture to share.
                    onOpen={from ? () => router.push({ pathname: '/session-tag', params: { tag: from.id } })
                      : canScore(s.kind) && !s.fromSessionId ? () => router.push({ pathname: '/log-session', params: { edit: s.id } })
                      : share}
                    openWord={from ? 'Open the tag' : canScore(s.kind) && !s.fromSessionId ? (canTagKind(s.kind) ? 'Score and who you played' : 'Score') : 'Share'}
                    // Built from the tag, the title already says who it was with: no note line repeating it.
                    hideNote={!!(from && fromFirst)}
                    source={source}
                    // A run from the Watch keeps its distance once logged: "Run · 3.1 mi", as it said while waiting.
                    far={activity && !isTennisActivity(activity) ? formatDistance(activity.distanceM) : null}
                    postId={postId}
                    post={itsPost}
                    // Post it only on the last 7 days' sessions under the hand-made look (Oct 24): an old one is quieter as it is.
                    postable={checked && !postId && s.day >= firstPostable && (!LESS_AI_SESSIONS || s.day >= localDay(new Date(Date.now() - 7 * 86400000)))}
                    onPost={() => router.push({ pathname: '/compose', params: pick.type === 'tracker' ? { activity: pick.activity.id } : { session: s.id } })}
                    onShare={share}
                    onRemove={() => confirm({ title: 'Remove this session?', message: 'It comes off your streak and totals.', confirmLabel: 'Remove', destructive: true, onConfirm: () => removeSession(s.id) })}
                    // Logged for you and not posted: the undo in plain sight (it never comes back to To do).
                    onNotTennis={s.autoLogged && !postId ? () => confirm({ title: 'Not tennis?', message: 'It comes off your streak and totals, and won’t come back.', confirmLabel: 'Remove', destructive: true, onConfirm: () => removeSession(s.id) }) : undefined}
                    line={i > 0}
                    record={recordIds.has(s.id)}
                    flyby={flyby}
                    mark={jump.target(s.id)}
                  />
                  </FoldAway>
                );
              })}
            </PlainRows>
          </FoldAway>
        );
      })}

      {allBuilt && groups.length > openWeeks ? (
        <Pressable accessibilityRole="button" onPress={() => setWeeks(openWeeks + WEEKS)} style={({ pressed }) => [styles.more, pressed && styles.pressed]}>
          <Text style={styles.moreText}>Show earlier weeks</Text>
        </Pressable>
      ) : null}
      {/* The one place that says how a session comes off the log (a hold, here or on the Tennis profile). */}
      {allBuilt && groups.length ? <Text style={styles.holdHint}>Hold a session to remove it.</Text> : null}

      {/* 4. Older workouts, a quiet link at the foot: browsing never outranks the things to do. */}
      {allBuilt && pastOn ? (
        <Pressable accessibilityRole="button" accessibilityLabel={`Past workouts: the last 30 days from ${pastFrom}`} onPress={() => router.push('/workouts')} style={({ pressed }) => [styles.pastRow, pressed && styles.pressed]}>
          <Ionicons name="fitness-outline" size={17} color={colors.textMuted} />
          <View style={styles.words}>
            <Text style={styles.pastText}>Past workouts</Text>
            <Text style={styles.when} numberOfLines={1}>Last 30 days from {pastFrom}</Text>
          </View>
          <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
        </Pressable>
      ) : null}
      {allBuilt && offerOn && currentUserId ? <WorkoutsOffer me={currentUserId} /> : null}
      </Reanimated.View>
      ) : null}
    </Screen>
  );
}

/** A list of rows (To do, a week of sessions, the offer), straight on the page: hairlines between rows, no box and no wash (Dec 26). */
function PlainRows({ style, children }: { style?: object; children: React.ReactNode }) {
  return <View style={style}>{children}</View>;
}

/** "Not now" on the offer below, kept on this phone per account. */
const offerKey = (me: string) => `courtside-workouts-offer:${me}`;

/**
 * The offer of every workout (migration 107) to someone who turned on tennis
 * sessions from Apple Health only: they agreed to their tennis workouts, so
 * runs, rides and the gym are never picked up until they say yes here (or on
 * the Health page), after the same explanation anyone new gets. "Not now"
 * puts it away on this phone; the Health page keeps offering it.
 */
function WorkoutsOffer({ me }: { me: string }) {
  const styles = useThemedStyles(styleDefinitions);
  const { actions, autoLogSharing, currentUser } = useApp();
  // Who sees the tennis that logs itself, said before Continue (migration 193). Apple Health's: never chosen here.
  const seenBy = onConnect(autoLogSharing, 'apple-health', currentUser);
  // Hidden until this phone has said whether it was put away, so it never flashes up and away.
  const [shown, setShown] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let on = true;
    AsyncStorage.getItem(offerKey(me)).then((v) => { if (on && !v) setShown(true); }).catch(() => { if (on) setShown(true); });
    return () => { on = false; };
  }, [me]);
  if (!shown) return null;
  const later = () => {
    setShown(false);
    void AsyncStorage.setItem(offerKey(me), '1').catch(() => undefined);
  };
  const turnOn = () => confirm({
    ...askWithSharing(WORKOUTS_ASK, consentLine(seenBy, currentUser, autoLogSharing)),
    confirmLabel: 'Continue',
    onConfirm: async () => {
      setBusy(true);
      try {
        await actions.turnOnTennis('apple-health', { workouts: true });
      } catch (err) {
        showToast({ title: 'Couldn’t turn that on', body: err instanceof Error ? err.message : 'Try again in a moment.', icon: 'alert-circle-outline' });
      } finally {
        setBusy(false);
      }
    },
  });
  return (
    <PlainRows style={styles.offer}>
      <View style={styles.offerTop}>
        <View style={styles.pastIcon}><Ionicons name="fitness-outline" size={18} color={colors.textMuted} /></View>
        <View style={styles.words}>
          <Text style={styles.title}>Also pick up runs, rides and the gym?</Text>
          <Text style={styles.when}>Your other workouts from Apple Health, ready to log like your tennis. Only you see them.</Text>
        </View>
      </View>
      <View style={styles.offerButtons}>
        <Pressable accessibilityRole="button" accessibilityLabel="Not now" disabled={busy} hitSlop={8} onPress={later} style={({ pressed }) => [styles.offerLater, pressed && styles.pressed]}>
          <Text style={styles.offerLaterText}>Not now</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Turn on every workout from Apple Health" accessibilityState={{ busy, disabled: busy }} disabled={busy} hitSlop={8} onPress={turnOn} style={({ pressed }) => [styles.action, styles.offerOn, pressed && styles.pressed]}>
          {busy ? <ActivityIndicator size="small" color={colors.textMuted} /> : <Text style={styles.actionText}>Turn on</Text>}
        </Pressable>
      </View>
    </PlainRows>
  );
}

/**
 * A tracker's session nobody has logged, as one compact row of To do: what
 * it was and how long ("Tennis · 1h 24m"), then the day, the times and the
 * tracker on a quiet line, and Log it as a white outline button at the right.
 */
function Waiting({ activity, line }: { activity: DetectedActivity; line: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  const source = pickSource({ type: 'tracker', activity });
  // A workout's distance beside its name: "Run · 3.1 mi".
  const far = isTennisActivity(activity) ? null : formatDistance(activity.distanceM);
  const what = far ? `${activityTitle(activity)} · ${far}` : activityTitle(activity);
  return (
    <View style={[styles.todoRow, line && styles.line]}>
      <View style={styles.todoIcon}><Ionicons name={isTennisActivity(activity) ? 'stopwatch-outline' : workoutIcon(activity.sport)} size={18} color={colors.textMuted} /></View>
      <View style={styles.words}>
        <Text style={styles.title} numberOfLines={1}>{what} · {duration(activity.minutes)}</Text>
        <Text style={styles.when} numberOfLines={2}>{`${activityWhen(activity)}\n${source}`}</Text>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={`Log it: ${activityTitle(activity)}, ${duration(activity.minutes)}`} hitSlop={8} onPress={() => router.push({ pathname: '/compose', params: { activity: activity.id } })} style={({ pressed }) => [styles.outline, pressed && styles.pressed]}>
        <Text style={styles.actionText}>Log it</Text>
      </Pressable>
    </View>
  );
}

/**
 * Someone tagged you and is waiting on your answer, as one compact row of To
 * do: who, your side of it ("You won"), when and how long, with Accept (it
 * goes in your log too) as a white outline button and Decline as a round ×
 * beside it. A tap on the rest opens the tag's sheet, which says more and
 * lets you accept without adding it to your log.
 */
function TaggedYou({ tag, tagger, line }: { tag: SessionTag; tagger: User; line: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  const { actions } = useApp();
  const [busy, setBusy] = useState<'accept' | 'decline' | null>(null);
  const first = tagger.name.trim().split(/\s+/)[0] || tagger.handle;
  // Your side of it: "You won", "You lost", "Practice".
  const what = yourResult(tag);
  const answer = async (accept: boolean) => {
    if (busy) return;
    setBusy(accept ? 'accept' : 'decline');
    try {
      await actions.respondSessionTag(tag.id, accept);
      showToast(accept ? { title: 'Tag accepted', body: 'It’s in your sessions too.', icon: 'checkmark-circle-outline', href: popUp.tagAccepted(tag, true) } : { title: 'Tag declined', body: 'Your name stays off their posts.', icon: 'close-circle-outline' });
    } catch (e) {
      showToast({ title: 'That didn’t go through', body: e instanceof Error ? e.message : undefined, icon: 'alert-circle-outline' });
      setBusy(null);
    }
  };
  return (
    <View style={[styles.todoRow, line && styles.line]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${tagger.name} tagged you in a ${tag.kind === 'match' ? 'match' : 'practice'}. ${what}, ${dayWords(tag.day)}, ${duration(tag.minutes)}. Open`}
        onPress={() => router.push({ pathname: '/session-tag', params: { tag: tag.id } })}
        style={({ pressed }) => [styles.todoOpen, pressed && styles.pressed]}
      >
        {/* The tagger's picture opens their profile; the rest of the row still opens the tag (owner, Dec 19: "Anytime your click on someone's pfp it should take u to their profiel"). */}
        <FaceLink userId={tagger.id} name={tagger.name}><Avatar name={tagger.name} seed={tagger.avatarSeed} uri={tagger.avatarUrl} size={32} /></FaceLink>
        <View style={styles.words}>
          <Text style={styles.title} numberOfLines={1}>{first} tagged you</Text>
          <Text style={styles.when} numberOfLines={3}>{`${what}\n${[dayWords(tag.day), duration(tag.minutes)].map(keep).join(' · ')}`}</Text>
        </View>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={`Accept ${first}’s tag`} accessibilityState={{ busy: busy === 'accept' }} disabled={!!busy} hitSlop={5} onPress={() => { void answer(true); }} style={({ pressed }) => [styles.outline, pressed && styles.pressed]}>
        {busy === 'accept' ? <ActivityIndicator size="small" color={colors.textMuted} /> : <Text style={styles.actionText}>Accept</Text>}
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={`Decline ${first}’s tag`} accessibilityState={{ busy: busy === 'decline' }} disabled={!!busy} hitSlop={5} onPress={() => { void answer(false); }} style={({ pressed }) => [styles.circle, pressed && styles.pressed]}>
        {busy === 'decline' ? <ActivityIndicator size="small" color={colors.textMuted} /> : <Ionicons name="close" size={16} color={colors.textMuted} />}
      </Pressable>
    </View>
  );
}

/**
 * One session you logged, with Post it, or Posted (which opens the post), and
 * a share button beside it (the session as a picture for Instagram). A tap on
 * the rest opens who you played (or, for a copy from a tag, that tag; for
 * drills and fitness, its picture to share).
 *
 * The big line holds only how long and, when it holds one, the gold Record:
 * where it came from ("WHOOP", "with Mira") reads on the day's line, so
 * nothing on the big line is ever squeezed to fit beside the buttons.
 */
function Logged({ session: s, people, onOpen, openWord, hideNote = false, source, far = null, postId, post, postable, onPost, onShare, onRemove, onNotTennis, line, record = false, flyby = null, mark = null }: {
  session: PracticeSession;
  /** "vs Mira" (accepted), "vs June · Waiting", "with Dev", a name you typed. */
  people: PeopleLine | null;
  onOpen: () => void;
  /** What a tap on the row does, for a screen reader: "Who you played", "Open the tag", "Share". */
  openWord: string;
  /** The note says nothing the title doesn't (a copy from a tag). */
  hideNote?: boolean;
  /** "WHOOP", "Apple Watch", "with Mira"; empty for a session logged by hand. */
  source: string;
  /** A workout's distance from its tracker ("3.1 mi"). */
  far?: string | null;
  postId?: string; postable: boolean; onPost: () => void; onShare: () => void;
  /** Its post, when it is here: Posted opens it directly (openPost), and it says where when the log does not. */
  post?: Post;
  /** A hold on the row: remove it from your log (after a yes). Offered to a screen reader as an action of its own. */
  onRemove: () => void;
  /** Logged for you by the server (migration 185): a small "Not tennis? Remove" under the row. */
  onNotTennis?: () => void;
  line: boolean;
  /** It holds a personal record now: a small gold "Record" beside its length. */
  record?: boolean;
  /** "3 others here today" (Flyby), under the day. */
  flyby?: React.ReactNode;
  /** The page was opened at this one (?session=): scrolled to, and lit for a moment. */
  mark?: JumpTarget | null;
}) {
  const styles = useThemedStyles(styleDefinitions);
  // A score is the small ScoreBoard beside the length (T1, Oct 22): the words leave it out, the screen reader keeps it.
  const board = canScore(s.kind) && !!s.sets?.length;
  const label = far ? `${loggedLabel(s, !board)} · ${far}` : loggedLabel(s, !board);
  const title = `${far ? `${loggedLabel(s)} · ${far}` : loggedLabel(s)}${people ? ` ${peopleText(people)}` : ''}`;
  // A note that only says who it was with ("With Mira"), when the title already names them, is skipped under the hand-made look (Oct 24).
  const names = people ? [...people.vs, ...people.with].map((w) => w.name.toLowerCase()) : [];
  const onlyNames = LESS_AI_SESSIONS && !!s.note && names.length > 0 && s.note.toLowerCase().replace(/\b(with|vs\.?|against|and)\b|[,.&!]/g, ' ').split(/\s+/).filter(Boolean).every((w) => names.some((n) => n.split(' ').includes(w)));
  const shownNote = s.note && !hideNote && !onlyNames ? s.note : '';
  // Where: the log's own ("At Alder Park"), else the place on its post, for a session that went into the log before its court was picked.
  const place = shownNote.startsWith('At ') ? shownNote.slice(3) : s.note ? '' : (post?.court?.name ?? post?.location)?.trim() ?? '';
  const note = place ? '' : shownNote;
  // The day, and where it came from: "Sat Oct 3 · WHOOP".
  // The hand-made look leads the row with the date, so the line under it leaves the date out.
  const day = LESS_AI_SESSIONS ? source : source ? `${dayWords(s.day)} · ${source}` : dayWords(s.day);
  // Where, on the same line when it all fits on a phone ("Yesterday · Alder Park"), else on a line of its own.
  const placeOnDay = !!place && !!day && `${day} · ${place}`.length <= 30;
  return (
    <View ref={mark?.ref} onLayout={mark?.onLayout} collapsable={mark ? false : undefined} style={[styles.row, line && styles.line]}>
      {mark ? <JumpFlash lit={mark.lit} inset={spacing.lg} square /> : null}
      {/* The row itself, beside its button rather than around it: a button inside a button is not allowed in a browser. */}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${title}, ${duration(s.minutes)}, ${dayWords(s.day)}${source ? `, ${source}` : ''}${record ? ', personal record' : ''}. ${openWord}`}
        accessibilityActions={[{ name: 'longpress', label: 'Remove' }]}
        onAccessibilityAction={(e) => { if (e.nativeEvent.actionName === 'longpress') onRemove(); }}
        onPress={onOpen}
        onLongPress={onRemove}
        delayLongPress={450}
        style={({ pressed }) => [styles.rowMain, pressed && styles.pressed]}
      >
        {LESS_AI_SESSIONS ? <View style={styles.dayLead}><DayLead day={s.day} width={LEAD} /></View> : <View style={styles.icon}>
          {s.kind === 'match' ? <Ionicons name="trophy-outline" size={18} color={colors.textMuted} />
            : s.kind === 'fitness' ? <Ionicons name={s.workout ? workoutIcon(s.workout) : 'barbell-outline'} size={18} color={colors.textMuted} />
            : <CourtGlyph size={15} color={colors.textMuted} />}
        </View>}
        <View style={styles.words}>
          {/* How long, big: the number you scan a week of sessions for. A record wears its gold pill beside it. */}
          <View style={[styles.heroLine, LESS_AI_SESSIONS ? styles.heroLinePost : styles.heroLineShare]}>
            <Text style={[styles.hero, LESS_AI_SESSIONS && styles.heroInk]}>{duration(s.minutes)}</Text>
            {record ? <RecordPill /> : null}
          </View>
          {/* A score is the small ScoreBoard at the right of the words, under the row's buttons. */}
          <View style={board ? styles.scoredLine : null}>
            <View style={board ? styles.scoredWords : null}>
              <LoggedTitle label={label} people={people} style={styles.title} faint={styles.waiting} numberOfLines={2} />
              {day ? <Text style={styles.when}>
                {day}
                {placeOnDay ? <>{' · '}<Ionicons name="location-outline" size={13} color={colors.textFaint} />{` ${place}`}</> : null}
              </Text> : null}
            </View>
            {board ? <View style={styles.board}><ScoreBoardCompact sets={s.sets!} youWon={s.won} ended={s.ended} /></View> : null}
          </View>
          {place && !placeOnDay ? (
            <View style={styles.placeRow}>
              <Ionicons name="location-outline" size={13} color={colors.textFaint} />
              <Text style={styles.note} numberOfLines={2}>{place}</Text>
            </View>
          ) : null}
          {/* Any other note, as it was written. */}
          {note ? <Text style={styles.note} numberOfLines={2}>{note}</Text> : null}
        </View>
      </Pressable>
      {/* Its own button under the words, outside the row's: a button inside a button is not allowed in a browser. */}
      {flyby ? <View style={styles.flybyRow}>{flyby}</View> : null}
      {onNotTennis ? (
        <Pressable accessibilityRole="button" accessibilityLabel={`Not tennis? Remove: ${title}`} hitSlop={8} onPress={onNotTennis} style={({ pressed }) => [styles.notTennis, pressed && styles.pressed]}>
          <Text style={styles.notTennisText}>Not tennis? Remove</Text>
        </Pressable>
      ) : null}
      {/* Beside the big number, outside the row's own button. Post it / Posted keep a slot of the same width on every
          row, so the share buttons stand in one line down the list, even on a row too old to post. */}
      <View style={[styles.actionSpot, styles.actionRow]}>
        {/* The hand-made look (Oct 24): the circle goes, the share stays as a bare quiet icon (the only way to share a match or practice from here). */}
        <Pressable accessibilityRole="button" accessibilityLabel={`Share to Instagram: ${title}`} hitSlop={8} onPress={onShare} style={({ pressed }) => [LESS_AI_SESSIONS ? styles.shareBare : styles.share, pressed && styles.pressed]}>
          <Ionicons name="share-outline" size={16} color={LESS_AI_SESSIONS ? colors.textFaint : colors.text} />
        </Pressable>
        <View style={styles.postSlot}>
          {postId ? (
            <Pressable accessibilityRole="link" accessibilityLabel={`Posted. Open the post: ${title}`} hitSlop={{ top: 8, bottom: 8, left: 2, right: 8 }} onPress={() => openPost(post, postId)} style={({ pressed }) => [styles.posted, pressed && styles.pressed]}>
              <Ionicons name="checkmark" size={14} color={colors.textMuted} />
              <Text style={styles.postedText}>Posted</Text>
            </Pressable>
          ) : postable ? (
            <Pressable accessibilityRole="button" accessibilityLabel={`Post it: ${title}`} hitSlop={{ top: 8, bottom: 8, left: 2, right: 8 }} onPress={onPost} style={({ pressed }) => [LESS_AI_SESSIONS ? styles.postWord : styles.action, pressed && styles.pressed]}>
              <Text style={[styles.actionText, LESS_AI_SESSIONS && styles.postWordText]}>Post it</Text>
            </Pressable>
          ) : null}
        </View>
      </View>
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  notTennis: { alignSelf: 'flex-start', paddingLeft: LEAD + spacing.md, paddingTop: 4, paddingBottom: spacing.sm },
  notTennisText: { ...typography.small, color: colors.textMuted },
  sectionTitle: { ...typography.bodyStrong, color: colors.text, paddingTop: spacing.xxl, paddingBottom: spacing.xs },
  weekHead: { flexDirection: 'row', alignItems: 'flex-end', columnGap: spacing.sm },
  weekName: { flex: 1 },
  weekHours: { ...typography.small, color: colors.textMuted, fontVariant: ['tabular-nums'], paddingBottom: spacing.xs },
  // Level with the hours beside it, on the head's own line.
  bestWeek: { paddingBottom: 3 },
  // A session: how long (big, in green) with a gold Record beside it, what it was, then when. The buttons ride the big number's line, top right.
  row: { paddingVertical: ROW_PAD },
  rowMain: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  waiting: { ...typography.small, ...font('500'), color: colors.textMuted },
  line: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  // Centred on the big number's line.
  icon: { width: 22, height: HERO_LINE, alignItems: 'center', justifyContent: 'center' },
  words: { flex: 1, minWidth: 0, gap: 2 },
  heroLine: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: HERO_LINE },
  scoredLine: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  scoredWords: { flex: 1, minWidth: 0 },
  board: { flexShrink: 0 },
  // The figure in the brand's green, as on the Share card.
  // Dec 22 polish: medium, not semibold (DESIGN.md, the Medium Top Rule: nothing above 17px heavier than 500).
  hero: { fontSize: 19, lineHeight: 24, ...font('500'), letterSpacing: -0.4, color: colors.brand, fontVariant: ['tabular-nums'], flexShrink: 0 },
  // Flyby's pill, lined up with the words (past the icon and the gap).
  flybyRow: { paddingLeft: LEAD + spacing.md, paddingTop: 6 },
  title: { fontSize: 15, lineHeight: 20, ...font('500'), color: colors.text },
  when: { fontSize: 13.5, lineHeight: 18, color: colors.textMuted, fontVariant: ['tabular-nums'] },
  placeRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  note: { fontSize: 13.5, lineHeight: 18, color: colors.textMuted, flexShrink: 1 },
  actionSpot: { position: 'absolute', right: 0, top: ROW_PAD, height: HERO_LINE, justifyContent: 'center' },
  // A logged session's share button sits before Post it / Posted; its big line keeps clear of both.
  actionRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  heroLineShare: { paddingRight: 116 },
  heroLinePost: { paddingRight: 112 },
  shareBare: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  heroInk: { color: colors.text },
  dayLead: { minHeight: HERO_LINE, justifyContent: 'center' },
  // Post it as plain brand words (Oct 24), not an outlined pill.
  postWord: { height: 32, justifyContent: 'center', paddingHorizontal: 4 },
  postWordText: { color: colors.brand },
  // The Share page's buttons: white, round, a hairline round them.
  share: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.borderStrong },
  circle: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.borderStrong },
  // As wide as Post it, its button at the right edge: the share buttons line up whatever is beside them.
  postSlot: { width: 76, alignItems: 'flex-end' },
  // Post it, Log it, Accept, Turn on: a white outline pill. The page's one filled green button is Log, at the top.
  action: { height: 32, justifyContent: 'center', paddingHorizontal: 14, borderRadius: buttonShape.smallRadius, ...buttonShape.curve, backgroundColor: colors.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.borderStrong },
  outline: { height: 32, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 14, borderRadius: buttonShape.smallRadius, ...buttonShape.curve, backgroundColor: colors.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.borderStrong },
  actionText: { ...typography.smallStrong, color: colors.text },
  posted: { flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 4, paddingVertical: 6 },
  postedText: { ...typography.smallStrong, color: colors.textMuted },
  log: { flexDirection: 'row', alignItems: 'center', gap: 2, paddingLeft: 10, paddingRight: 14, paddingVertical: 7, borderRadius: buttonShape.smallRadius, ...buttonShape.curve, backgroundColor: colors.text },
  logText: { ...typography.smallStrong, color: colors.bg },
  // To do: one compact row each, its buttons on the right.
  todoRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: 12 },
  todoOpen: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  todoIcon: { width: 32, alignItems: 'center', marginRight: spacing.xs },
  // Personal records: one row at the summary's foot, opening the tiles under the card.
  recordsRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: 13 },
  recordsWord: { ...font('600'), fontSize: 14.5, color: colors.text, flex: 1 },
  recordsCount: { ...typography.smallStrong, color: colors.textMuted, fontVariant: ['tabular-nums'] },
  recordsOpen: { marginTop: spacing.md },
  newPill: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: radius.pill },
  newText: { fontSize: 11, lineHeight: 15, ...font('600'), letterSpacing: 0.2 },
  more: { alignSelf: 'center', marginTop: spacing.lg, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm },
  moreText: { ...typography.smallStrong, color: colors.text },
  holdHint: { ...typography.small, color: colors.textMuted, textAlign: 'center', marginTop: spacing.lg },
  // Past workouts: a quiet link at the foot of the page, no card of its own.
  pastRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.xl, paddingVertical: 12, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  pastText: { ...font('500'), fontSize: 14.5, color: colors.text },
  pastIcon: { width: 22, alignItems: 'center', justifyContent: 'center' },
  // The offer of every workout: the same cream card, its words, then Not now and Turn on at the right.
  offer: { paddingVertical: 14, marginTop: spacing.sm, gap: spacing.md },
  offerTop: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  offerButtons: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: spacing.sm },
  offerLater: { paddingHorizontal: 12, paddingVertical: 7 },
  offerLaterText: { ...typography.smallStrong, color: colors.textMuted },
  offerOn: { minWidth: 84, alignItems: 'center' },
  pressed: { opacity: PRESS_DIM },
});
