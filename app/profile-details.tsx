import { brandShadow } from '@/theme/fillMode';
import { PRESS_DIM } from '@/theme/press';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View, useWindowDimensions, type ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { type SharedValue, useSharedValue } from 'react-native-reanimated';

import { StillComing } from '@/components/StillComing';
import { FollowPill } from '@/components/FollowPill';
import { LiveDot } from '@/components/LiveDot';
import { CourtGlyph } from '@/components/map/CourtGlyph';
import { PartnerStreaksBox } from '@/components/PartnerStreak';
import { Duration } from '@/components/session/Duration';
import { PlayerCard, Swatch, upcoming } from '@/components/tennis/PlayerCard';
import { MonthPage } from '@/components/tennis/month/MonthPage';
import { HeaderWord } from '@/components/tennis/month/PlainRows';
import { TheirPage } from '@/components/tennis/month/TheirPage';
import { useToday } from '@/components/tennis/month/useDays';
import { AddRow, Box, Chip, DateTile, DayLead, EmptyRow, MedalGrid, NextMedal, Row, SectionHead, Summary, Tile } from '@/components/tennis/ProfileParts';
import { PIN_GAP, ProfileTabs } from '@/components/tennis/ProfileTabs';
import { SectionPager } from '@/components/SectionPager';
import { WeekBars } from '@/components/tennis/WeekBars';
import { Tappable } from '@/components/Tappable';
import { Avatar, EmptyState, Screen } from '@/components/ui';
import { FaceLink } from '@/components/FaceLink';
import type { PracticeSession, TournamentEntry, User } from '@/data/types';
import { askRemoveSession } from '@/features/activity/autoPostsGo';
import { KIND_LABEL, activityDay, loggedLabel, spokenDuration } from '@/features/activity/format';
import { ScoreBoardCompact } from '@/components/session/ScoreBoard';
import { pickSource, sourceOn, sourceWord } from '@/features/activity/recent';
import { firstName, peopleText, peopleWords } from '@/features/activity/sessionTags';
import { canScore } from '@/features/activity/score';
import { useTennisFlags } from '@/features/activity/useTennisFlags';
import { TrackerHelpCard } from '@/features/activity/TrackerHelpCard';
import { isTennisActivity, workoutIcon } from '@/features/activity/workouts';
import { CourtPage } from '@/components/tennis/court/CourtPage';
import { TheirCourt } from '@/components/tennis/court/TheirCourt';
import { courtPage } from '@/features/players/court/courtLook';
import { useMonthLook } from '@/features/players/month/monthLook';
import { DEMO_EMPTY, DEMO_LOOK, emptied, useTennisProfileLook } from '@/features/players/makeover/tennisProfileLook';
import { GamePage } from '@/components/tennis/makeover/GamePage';
import { PlayPage } from '@/components/tennis/makeover/PlayPage';
import { ScoreboardPage } from '@/components/tennis/makeover/ScoreboardPage';
import { PROFILE_TABS, type ProfileTab, useProfileTab } from '@/features/players/profileTab';
import { useTabUnderline } from '@/features/navigation/useTabUnderline';
import { dayLabel, dayNumbers, daysUntil, eventDate, newestFirst, shortDate, shortLength, surfaceSlot, tournamentName, weekDays, weekNumbers, weekdayDate } from '@/features/players/tennisProfile';
import { localDay } from '@/features/practice/stats';
import { wrappedYear } from '@/features/wrapped/yearInTennis';
import { lastWeekStart } from '@/features/recap/recap';
import { warmRecapAway } from '@/features/recap/recapAway';
import { evaluateAchievements, surfaceLabel } from '@/lib/badges';
import { relativeTime } from '@/lib/format';
import { goBack } from '@/lib/goBack';
import { wayOn } from '@/lib/wayOn';
import * as haptics from '@/lib/haptics';
import { useStillLoading } from '@/lib/useStillLoading';
import { useApp } from '@/store/AppContext';
import { useTheme, useThemedStyles } from '@/theme/ThemeProvider';
import { buttonShape, colors, font, pageIsDark, spacing, typography } from '@/theme';
import { LESS_AI, LESS_AI_ROUND2, corner } from '@/theme/look';

/** Where recovery and sleep come from: Apple Watch exists only alongside an iPhone (Dec 22, Android prep). */
const RECOVERY_FROM = Platform.OS === 'android' ? 'WHOOP' : 'WHOOP or Apple Watch';

/**
 * The Tennis profile (Oct 5): a player's tennis in one place, yours or
 * anyone's. It opens on their player card (the rating, how they play, the
 * numbers worth knowing).
 *
 * Yours (Oct 5, owner: "A is best sectioning for tennis profile") keeps Log a
 * session and Edit under the card, then sorts everything else into three
 * tabs, one showing at a time, each section in a white box of its own:
 *   Activity: this week (time on court, a small chart, sessions, matches and
 *     the longest), what is waiting on you (tags to answer, workouts to
 *     log), your last three sessions; and your year in tennis while it is out.
 *   Health: today's recovery, sleep and HRV with the way to your trackers,
 *     then the injuries and limits coaches plan around.
 *   Game: tournaments, goals, your gear bag and achievements, each with its
 *     own Add or Edit.
 * Activity and Health are yours alone, each saying so once ("Only you").
 * The tabs stay pinned at the top as you scroll, and the page opens on the
 * one you used last.
 *
 * Someone else's has no buttons and no tabs: their card, then only the Game
 * sections they have filled in, in the same boxes. A private account you
 * don't follow is a locked page with Follow, a blocked or suspended one says
 * the player isn't available, and sessions, health and injuries are never
 * drawn for anyone but their owner. Their tournaments are whatever the data
 * layer shares (plans only reach friends who follow each other).
 *
 * Since Dec 14 all of that is the page with MONTH_PAGE and MONTH_VISITOR
 * (features/players/month/monthLook) 'off'. On, yours is your month
 * (components/tennis/month/MonthPage) and theirs the same calm rows
 * (TheirPage); the doors below (blocked, private, not found) are the same.
 */
export default function TennisProfile() {
  const styles = useThemedStyles(styleDefinitions);
  useTheme();
  // `day`: open on that day. `tab`: an old link to one of the three tabs.
  const { userId, day, tab } = useLocalSearchParams<{ userId?: string; day?: string; tab?: string }>();
  const look = useMonthLook();
  // The makeover's three looks (features/players/makeover/tennisProfileLook): 'today' is the page as it is.
  const makeover = useTennisProfileLook();
  const { currentUser, currentUserId, users, followingIds, followRequests, blockedIds, actions } = useApp();
  const loading = useStillLoading();
  // The page's scroll, for the tabs to pin themselves at the top and to jump back up to when switched there.
  const offsetY = useSharedValue(0);
  const scrollRef = useRef<ScrollView | null>(null);
  const user = userId ? users.find((u) => u.id === userId) ?? null : currentUser;
  const isMe = !!user && user.id === currentUser?.id;
  // Someone else's tournament plans show only while you follow each other
  // (migration 123): asked again on opening, so a follow-back since the app
  // opened counts, and an unfollow hides them.
  const otherId = user && !isMe ? user.id : null;
  const { loadTournamentPlans } = actions;
  useEffect(() => { if (otherId) void loadTournamentPlans(); }, [otherId, loadTournamentPlans]);

  const shell = (children: React.ReactNode, right?: React.ReactNode) => <Screen title="Tennis profile" compactTitle onBack={() => goBack()} offsetY={offsetY} scrollRef={scrollRef} right={right}>{children}</Screen>;

  if (!user) {
    return shell(loading ? <StillComing /> : <EmptyState icon="person-outline" title="Player not found" body="They may have deleted their account." action={wayOn.findPlayers} />);
  }
  const first = firstName(user.name);
  // The same doors as their profile page (user/[id]): blocked or suspended shows nothing.
  if (!isMe && (blockedIds.includes(user.id) || (!!user.suspended && !currentUser?.isAdmin))) {
    return shell(<EmptyState icon="person-outline" title="This player isn’t available" action={wayOn.findPlayers} />);
  }
  // A private account keeps its tennis (goals, gear, tournaments with their dates and places)
  // for followers they approved: until then, a lock and the way to ask.
  if (!isMe && user.isPrivate && !followingIds.includes(user.id)) {
    const requested = !!currentUserId && followRequests.some((r) => r.fromId === currentUserId && r.toId === user.id);
    return shell(
      <View style={styles.locked}>
        <View style={styles.lockTile}><Ionicons name="lock-closed-outline" size={24} color={colors.textMuted} /></View>
        <Text style={styles.lockedTitle}>{first}’s tennis profile is private</Text>
        <Text style={styles.lockedBody}>{requested ? `Requested. Once ${first} accepts, you’ll see how they play.` : `Follow @${user.handle}. Once ${first} accepts, you’ll see how they play.`}</Text>
        <View style={styles.lockedFollow}><FollowPill following={false} userId={user.id} name={user.name} onPress={() => actions.toggleFollow(user.id)} /></View>
        <Pressable accessibilityRole="link" hitSlop={10} onPress={() => router.push({ pathname: '/user/[id]', params: { id: user.id } })} style={({ pressed }) => [styles.ghost, pressed && styles.pressed]}>
          <Text style={styles.ghostText}>Go to {first}’s profile</Text>
        </Pressable>
      </View>,
    );
  }

  if (isMe && look.mine) {
    // What the Health tab held is the Health page's now; Activity and Game are on the page itself.
    if (tab === 'health') return <Redirect href="/health" />;
    const edit = () => router.push({ pathname: '/onboarding', params: { from: 'edit', step: '0' } });
    const editWord = <HeaderWord label="Edit" spoken="Edit your tennis profile" onPress={edit} />;
    const shown = DEMO_EMPTY ? emptied(user) : user;
    // Your own court (Dec 30): in place of both pages below, unless COURT_PAGE is 'off' or the demo asked for one of them.
    if (courtPage && !DEMO_LOOK) return <CourtPage user={shown} asked={/^\d{4}-\d\d-\d\d$/.test(day ?? '') ? day : undefined} />;
    // A tracker that stopped sending sessions, or Apple Health with no workouts: one quiet card on top (features/activity/trackerHelp).
    const help = <TrackerHelpCard style={styles.helpSpot} />;
    if (makeover === 'A') return shell(<>{help}<GamePage user={shown} /></>, editWord);
    if (makeover === 'B') return shell(<>{help}<PlayPage user={shown} /></>, editWord);
    if (makeover === 'C') return shell(<>{help}<ScoreboardPage user={shown} /></>, editWord);
    return shell(<>{help}<MonthPage user={user} asked={/^\d{4}-\d\d-\d\d$/.test(day ?? '') ? day : undefined} /></>, editWord);
  }
  if (!isMe && look.visitor && courtPage) return <TheirCourt user={user} />;
  if (!isMe && look.visitor) return shell(<TheirPage user={user} />);
  return shell(isMe ? <><TrackerHelpCard style={styles.helpSpot} /><Mine user={user} offsetY={offsetY} scrollRef={scrollRef} /></> : <Theirs user={user} />);
}

/** Your own page: the card, the two buttons, the tabs, and the open tab's sections. */
function Mine({ user, offsetY, scrollRef }: { user: User; offsetY: SharedValue<number>; scrollRef: React.MutableRefObject<ScrollView | null> }) {
  const styles = useThemedStyles(styleDefinitions);
  const { tab, choose, ready } = useProfileTab(user.id);
  return (
    <>
      <View style={styles.cardSpot}><PlayerCard user={user} variant="full" /></View>
      <View style={styles.buttons}>
        <View style={styles.primarySpot}>
          <Tappable accessibilityRole="button" accessibilityLabel="Log a session" onPress={() => router.push('/log-session')} scaleTo={0.97} hoverTo={1.02} style={[styles.primary, pageIsDark() ? styles.liftDark : styles.lift]}>
            <View style={styles.pillInner}>
              <Ionicons name="add" size={20} color={colors.bg} />
              <Text style={styles.primaryText}>Log a session</Text>
            </View>
          </Tappable>
        </View>
        <Tappable accessibilityRole="button" accessibilityLabel="Edit your tennis profile" onPress={() => router.push({ pathname: '/onboarding', params: { from: 'edit', step: '0' } })} scaleTo={0.97} hoverTo={1.02} style={styles.secondary}>
          <View style={styles.pillInner}>
            <Ionicons name="pencil-outline" size={16} color={colors.text} />
            <Text style={styles.secondaryText}>Edit</Text>
          </View>
        </Tappable>
      </View>
      {/* Until the remembered tab is read, the bar shows no tab chosen. The tabs and their sections are
          built once it is known, so the raised pill starts on that tab instead of sliding over from Activity. */}
      {ready
        ? <MineTabs user={user} tab={tab} choose={choose} offsetY={offsetY} scrollRef={scrollRef} />
        : <ProfileTabs value={null} onChange={choose} offsetY={offsetY} />}
    </>
  );
}

/** The tabs and the open tab's sections, built once the remembered tab is known. */
function MineTabs({ user, tab, choose, offsetY, scrollRef }: { user: User; tab: ProfileTab; choose: (next: ProfileTab) => void; offsetY: SharedValue<number>; scrollRef: React.MutableRefObject<ScrollView | null> }) {
  const tabIndex = Math.max(0, PROFILE_TABS.findIndex((t) => t.value === tab));
  const [stride, setStride] = useState(0);
  // Starts at the remembered tab, so nothing glides on opening.
  const line = useTabUnderline(tabIndex, PROFILE_TABS.length, stride);
  // Where the tabs sit on the page, and how tall they are, once laid out.
  const tabsAt = useRef<number | null>(null);
  const [tabsH, setTabsH] = useState(0);
  // Switched while the tabs ride pinned at the top: the new tab starts just under them, not part way down it.
  const toTabs = () => {
    const at = tabsAt.current;
    if (at !== null && offsetY.value > at - PIN_GAP) scrollRef.current?.scrollTo({ y: Math.max(0, at - PIN_GAP), animated: false });
  };
  const pick = (next: ProfileTab) => {
    if (next === tab) return;
    toTabs();
    choose(next);
  };
  // Each tab is at least a screen tall under the pinned tabs (as Instagram keeps its profile tabs), so a
  // short one (Health) never shrinks the page under a pinned position and makes it jump on landing.
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const minHeight = Math.max(0, height - insets.top - insets.bottom - PIN_GAP - tabsH - spacing.xxxl);
  const pane = (key: string, body: React.ReactNode) => <View key={key} style={{ minHeight }}>{body}</View>;
  return (
    <>
      <ProfileTabs value={tab} onChange={pick} offsetY={offsetY} onPlaced={(y, h) => { tabsAt.current = y; setTabsH(h); }} pill={line} onStride={setStride} />
      {/* Activity, Health and Game side by side, as Profile's sections: a swipe slides between
          them and a tap glides, the raised pill riding along (Oct 22), instead of the page swapping in one frame.
          A swipe lands like a tap: the new tab starts right under the pinned tabs (in a browser before the
          landed pane is painted; on a phone as it lands). */}
      <SectionPager
        index={tabIndex}
        panes={[pane('activity', <ActivityTab user={user} />), pane('health', <HealthTab user={user} />), pane('game', <GameTab user={user} />)]}
        progress={line.progress}
        onIndex={(i) => { if (Platform.OS !== 'web') toTabs(); choose(PROFILE_TABS[i].value); }}
        onLand={Platform.OS === 'web' ? toTabs : undefined}
        edgeBack
        slideOnTap
        bleed={spacing.lg}
      />
    </>
  );
}

/** This week, what is waiting on you, your last sessions; in December and early January your year in tennis first. */
function ActivityTab({ user }: { user: User }) {
  const styles = useThemedStyles(styleDefinitions);
  const year = wrappedYear();
  // Read ahead for Your sessions (opened from here), so its summary is there on its first frame.
  useEffect(() => { warmRecapAway(user.id, lastWeekStart()); }, [user.id]);
  return (
    <View style={styles.tabBody}>
      {year ? (
        <Box>
          <Row first lead={LESS_AI ? undefined : <Tile><Ionicons name="calendar-outline" size={18} color={colors.brand} /></Tile>} title={`Your ${year} in tennis`} chevron accessibilityRole="link" onPress={() => router.push('/wrapped')} />
        </Box>
      ) : null}
      <ThisWeek user={user} />
      {/* Your weekly streaks with hitting partners (sweep R12): only when you have one going. */}
      <PartnerStreaksBox gap={spacing.xxl} />
      <Waiting user={user} />
      <Recent user={user} />
    </View>
  );
}

/** Today's numbers from your tracker, then the injuries and limits coaches plan around. */
function HealthTab({ user }: { user: User }) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <View style={styles.tabBody}>
      <Health />
      <Limits user={user} />
    </View>
  );
}

/** What other players see of yours, with your Add and Edit on each. */
function GameTab({ user }: { user: User }) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <View style={styles.tabBody}>
      <Tournaments user={user} mine />
      <Goals user={user} mine />
      <Gear user={user} mine />
      <Achievements user={user} mine />
    </View>
  );
}

/** Someone else's: their card, then only the Game sections they have filled in. Never their sessions, health or injuries. */
function Theirs({ user }: { user: User }) {
  const styles = useThemedStyles(styleDefinitions);
  const p = user.profile;
  const gear = p.gear;
  const parts = [
    upcoming(user).length ? <Tournaments key="t" user={user} /> : null,
    p.goals.length ? <Goals key="g" user={user} /> : null,
    gear && (gear.racket || gear.strings || gear.shoes) ? <Gear key="b" user={user} /> : null,
    evaluateAchievements(user).some((a) => a.unlocked) ? <Achievements key="a" user={user} /> : null,
  ].filter(Boolean) as React.ReactElement[];
  const first = firstName(user.name);
  return (
    <>
      <View style={styles.cardSpot}><PlayerCard user={user} variant="full" /></View>
      {parts.length ? <View style={styles.theirBody}>{parts}</View> : null}
      {LESS_AI ? null : <Text style={styles.allShared}>{parts.length ? `That’s everything ${first} shares.` : `That’s everything ${first} has shared so far.`}</Text>}
    </>
  );
}

/**
 * The last seven days (only you see them): time on court in big figures, a
 * small bar a day, then sessions, matches and the longest. Fitness is left
 * out, as on the card.
 *
 * Tap a day's bar (Oct 6, owner: "almost like iphone screen time") and the
 * big figures count up to that day's time, the line under them names the
 * day, and the three numbers are that day's. Tap the same bar again, or
 * anywhere else on the card, and it counts back up to the week. Until the
 * first tap the week's time stands still, as it always has.
 */
function ThisWeek({ user }: { user: User }) {
  const styles = useThemedStyles(styleDefinitions);
  const { sessions } = useApp();
  // Moves on at midnight with the page left open: the seven days, and what is in them, stayed on yesterday's (sweep Dec 30).
  const today = useToday();
  const now = useMemo(() => new Date(`${today}T12:00:00`), [today]);
  const days = useMemo(() => weekDays(sessions, user.id, now), [sessions, user.id, now]);
  const week = useMemo(() => weekNumbers(sessions, user.id, now), [sessions, user.id, now]);
  const total = days.reduce((sum, d) => sum + d.minutes, 0);
  const [selected, setSelected] = useState<string | null>(null);
  // Off until the first tap, so the page opens on the week's time standing still.
  const [counting, setCounting] = useState(false);
  // The tapped day, while it is still one of the seven (past midnight it drops off).
  const pick = selected ? days.find((d) => d.day === selected) ?? null : null;
  const dayN = useMemo(() => (pick ? dayNumbers(sessions, user.id, pick.day) : null), [pick, sessions, user.id]);
  const n = dayN ?? week;
  const choose = (day: string | null) => {
    setSelected(day);
    setCounting(true);
    if (day) haptics.tap(); else haptics.untap();
  };
  const minutes = pick ? pick.minutes : total;
  const when = !pick ? 'in the last 7 days' : pick.today ? 'today' : dayLabel(pick.day) === 'Yesterday' ? 'yesterday' : `on ${weekdayDate(pick.day)}`;
  const matches = n.matches && n.told ? `${n.won}–${n.lost}` : String(n.matches);
  const matchesSpoken = n.matches && n.told ? `${n.matches} ${n.matches === 1 ? 'match' : 'matches'}, ${n.won} won, ${n.lost} lost` : `${n.matches} ${n.matches === 1 ? 'match' : 'matches'}`;
  return (
    <View>
      <SectionHead title="This week" onlyYou />
      <Box padded>
        {/* A tap anywhere on the card but a bar goes back to the whole week. */}
        <Pressable accessible={false} focusable={false} tabIndex={-1} disabled={!pick} onPress={() => choose(null)} style={styles.weekCard}>
          {total > 0 ? (
            <View accessible accessibilityLabel={`${spokenDuration(minutes)} on court ${when}`} accessibilityLiveRegion="polite">
              {/* A new key for each day, so the figures count up afresh with every tap. */}
              <Duration key={pick?.day ?? 'week'} minutes={minutes} size={34} color={colors.text} unitColor={colors.textMuted} play={counting} />
              <Text style={styles.weekCaption}>{`on court ${when}`}</Text>
            </View>
          ) : <Text style={styles.weekNone}>Nothing on court in the last 7 days</Text>}
          <WeekBars days={days} selected={pick?.day ?? null} onSelect={total > 0 ? (day) => choose(day === pick?.day ? null : day) : undefined} />
          {week.sessions ? (
            <View style={styles.weekStats}>
              <View style={styles.weekStat} accessible accessibilityLabel={`${n.sessions} ${n.sessions === 1 ? 'session' : 'sessions'}`}>
                <Text maxFontSizeMultiplier={1.25} style={styles.weekFigure}>{n.sessions}</Text>
                <Text style={styles.weekLabel}>{n.sessions === 1 ? 'Session' : 'Sessions'}</Text>
              </View>
              <View style={[styles.weekStat, styles.weekDivide]} accessible accessibilityLabel={matchesSpoken}>
                <Text maxFontSizeMultiplier={1.25} style={styles.weekFigure}>{matches}</Text>
                <Text style={styles.weekLabel}>{n.matches === 1 && !n.told ? 'Match' : 'Matches'}</Text>
              </View>
              <View style={[styles.weekStat, styles.weekDivide]} accessible accessibilityLabel={`Longest, ${spokenDuration(n.longest)}`}>
                <Duration minutes={n.longest} size={20} color={colors.text} unitColor={colors.textMuted} unitScale={0.65} />
                <Text style={styles.weekLabel}>Longest</Text>
              </View>
            </View>
          ) : null}
        </Pressable>
      </Box>
    </View>
  );
}

/** "Yesterday’s match", "Saturday’s practice", "Match on Sep 28": a tagged session, said the short way. */
function taggedWhat(kind: PracticeSession['kind'], day: string): string {
  const what = kind === 'fitness' ? 'workout' : KIND_LABEL[kind].toLowerCase();
  const when = dayLabel(day);
  return /\d/.test(when) ? `${what.charAt(0).toUpperCase()}${what.slice(1)} on ${when}` : `${when}’s ${what}`;
}

/** "WHOOP", "WHOOP and Apple Watch", "WHOOP, Oura and Apple Watch". */
const andList = (words: string[]) => (words.length <= 1 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`);

/**
 * What is waiting on you (only you see it): someone's tag waiting for your
 * yes, then a tracker's workout waiting to be logged. Nothing at all while
 * nothing waits.
 */
function Waiting({ user }: { user: User }) {
  const { sessionTags, users, detectedActivities, currentUserId } = useApp();
  const flags = useTennisFlags();
  const waiting = useMemo(
    () => detectedActivities.filter((a) => a.userId === user.id && a.status === 'new' && sourceOn(a, flags)).sort((a, b) => b.startedAt.localeCompare(a.startedAt)),
    [detectedActivities, user.id, flags],
  );
  // Tags of you still to answer, as Your sessions lists them (only from players still here).
  const asking = useMemo(
    () => sessionTags.filter((t) => t.taggedId === currentUserId && t.status === 'pending' && !t.dropped && users.some((u) => u.id === t.taggerId)).sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [sessionTags, currentUserId, users],
  );
  const tagger = asking[0] ? users.find((u) => u.id === asking[0].taggerId) : undefined;
  const ask = asking.length && tagger ? asking[0] : undefined;
  const w = waiting[0];
  if (!ask && !w) return null;
  const what = w && isTennisActivity(w) ? 'session' : 'workout';
  const sources = andList([...new Set(waiting.map((a) => sourceWord(a)))]);
  return (
    <View>
      {/* One for each row, as the mock counts them; each row says its own number ("4 workouts to log"). */}
      {/* "To do" (Oct 24, owner: "Rename to todo"), the name Your sessions already uses for the same list. */}
      {/* No count circle beside the heading (Oct 25, "D all for less ai", item 10). */}
      <SectionHead title="To do" count={LESS_AI_ROUND2 ? undefined : (ask ? 1 : 0) + (w ? 1 : 0)} />
      <Box>
        {ask && tagger ? (
          <Row first
            // The tagger's picture opens their profile; the rest of the row still opens Your sessions (owner, Dec 19: "Anytime your click on someone's pfp it should take u to their profiel").
            lead={LESS_AI ? <FaceLink userId={tagger.id} name={tagger.name}><Avatar name={tagger.name} seed={tagger.avatarSeed} uri={tagger.avatarUrl} size={36} /></FaceLink> : <Tile icon="pricetag-outline" />}
            title={asking.length === 1 ? `${firstName(tagger.name)} tagged you` : `${asking.length} players tagged you`}
            sub={LESS_AI ? (asking.length === 1 ? taggedWhat(ask.kind, ask.day) : undefined) : asking.length === 1 ? `${taggedWhat(ask.kind, ask.day)} · Accept or decline` : 'Accept or decline'}
            chevron
            accessibilityRole="link"
            onPress={() => router.push('/your-sessions')}
          />
        ) : null}
        {w ? (
          <Row first={!ask}
            lead={LESS_AI ? undefined : <Tile><LiveDot size={8} /></Tile>}
            title={waiting.length === 1 ? `1 ${what} from ${pickSource({ type: 'tracker', activity: w })} to log` : `${waiting.length} workouts to log`}
            sub={waiting.length === 1 ? `${dayLabel(activityDay(w))} · ${shortLength(w.minutes)}` : `From ${sources || 'your trackers'}`}
            chevron
            onPress={() => (waiting.length === 1 ? router.push({ pathname: '/compose', params: { activity: w.id } }) : router.push('/your-sessions'))}
          />
        ) : null}
      </Box>
    </View>
  );
}

/**
 * Your last three sessions (only you see them). "See all" is always there,
 * since Your sessions also keeps the tags, past workouts and the
 * every-workout offer. Hold a session to remove it.
 */
function Recent({ user }: { user: User }) {
  const { sessions, sessionTags, users, currentUserId, actions } = useApp();
  const recent = useMemo(() => sessions.filter((s) => s.userId === user.id).sort(newestFirst).slice(0, 3), [sessions, user.id]);
  const remove = (s: PracticeSession) => askRemoveSession(s, () => actions.deleteSession(s.id));
  return (
    <View>
      <SectionHead title="Recent sessions" link={{ label: 'See all', accessibilityLabel: 'See all your sessions', onPress: () => router.push('/your-sessions') }} />
      <Box>
        {recent.length
          ? recent.map((s, i) => <SessionRow key={s.id} session={s} first={i === 0} me={currentUserId} sessionTags={sessionTags} users={users} onRemove={() => remove(s)} />)
          : <AddRow icon="stopwatch-outline" title="Log your first session" sub="It builds your record, hours and streak." onPress={() => router.push('/log-session')} />}
      </Box>
    </View>
  );
}

/** One logged session: what it was, who and when, and how long. A tap opens the same sheet Your sessions does; a hold offers to remove it. */
function SessionRow({ session: s, first, me, sessionTags, users, onRemove }: { session: PracticeSession; first: boolean; me: string | null; sessionTags: ReturnType<typeof useApp>['sessionTags']; users: User[]; onRemove: () => void }) {
  // As Your sessions reads it: a copy from someone's tag reads as yours, shared with you, and opens that tag.
  const from = s.fromSessionId ? sessionTags.find((t) => t.taggedId === me && (t.mirroredSessionId === s.id || t.sessionId === s.fromSessionId)) : undefined;
  const fromWho = from ? users.find((u) => u.id === from.taggerId) : undefined;
  const fromFirst = fromWho ? firstName(fromWho.name) : '';
  const people = from && fromFirst ? null : peopleWords(s, sessionTags, users);
  const who = from && fromFirst ? (s.kind === 'match' && from.role === 'opponent' ? `vs ${fromFirst}` : `with ${fromFirst}`) : people ? peopleText(people, false) : '';
  const note = s.note && !from ? s.note : '';
  const place = note.startsWith('At ') ? note.slice(3).split(' · ')[0] : '';
  // The date leads the row ("TUE" over "21"), as on Your sessions (Oct 25, "D all for less ai", item 11), so the line under says only who and where.
  const sub = [who, LESS_AI_ROUND2 ? null : dayLabel(s.day), place].filter(Boolean).join(' · ');
  const onOpen = from ? () => router.push({ pathname: '/session-tag', params: { tag: from.id } })
    : canScore(s.kind) && !s.fromSessionId ? () => router.push({ pathname: '/log-session', params: { edit: s.id } })
    // Anything else (a run, the gym, a copy whose tag is gone) opens its share picture, as on Your sessions.
    : () => router.push({ pathname: '/share-session', params: { session: s.id } });
  const icon = s.kind === 'match' ? <Ionicons name="trophy-outline" size={18} color={colors.textMuted} />
    : s.kind === 'practice' ? <CourtGlyph size={15} color={colors.textMuted} />
    : <Ionicons name={s.kind === 'fitness' && s.workout ? workoutIcon(s.workout) : 'barbell-outline'} size={18} color={colors.textMuted} />;
  // A score is the small ScoreBoard beside the length (T1, Oct 22), so the title leaves it out.
  const board = canScore(s.kind) && !!s.sets?.length;
  return (
    <Row first={first} minHeight={60} lead={LESS_AI_ROUND2 ? <DayLead day={s.day} /> : <Tile>{icon}</Tile>} title={loggedLabel(s, !board)} sub={sub || undefined} subLines={board ? 2 : 1}
      right={(
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          {board ? <ScoreBoardCompact sets={s.sets!} youWon={s.won} ended={s.ended} /> : null}
          <Duration minutes={s.minutes} size={15} color={colors.text} unitColor={colors.textMuted} unitScale={0.8} />
        </View>
      )}
      onPress={onOpen}
      onLongPress={{ label: 'Remove', run: onRemove }}
      accessibilityLabel={`${loggedLabel(s)}${sub ? `, ${sub}` : ''}${LESS_AI_ROUND2 ? `, ${dayLabel(s.day)}` : ''}, ${shortLength(s.minutes)}. Open`}
    />
  );
}

/**
 * Today's recovery, sleep and HRV from your tracker (only you see them), and
 * the way to the Health page. Numbers only; never advice. A reading from an
 * earlier day says which day, under "Latest".
 */
function Health() {
  const styles = useThemedStyles(styleDefinitions);
  const { healthHistory, integrations } = useApp();
  const latest = healthHistory[0];
  if (!latest) {
    // Nothing to show yet. A tracker already linked says so, instead of offering to connect one
    // (Oct 24: a player with Fitbit linked was told to connect a tracker, then told it was connected).
    // Recovery and sleep come from WHOOP and Apple Health; Fitbit, Oura and Polar bring sessions only.
    const wearable = integrations.find((i) => i.connected && i.category === 'wearable');
    const other = integrations.find((i) => i.connected && i.category === 'activity' && i.readsWorkouts);
    const appleElsewhere = wearable?.provider === 'apple-health' && Platform.OS !== 'ios';
    return (
      <View>
        <SectionHead title="Recovery and sleep" onlyYou />
        <Box>
          {wearable || other ? (
            <Row first
              lead={LESS_AI ? undefined : <Tile icon="pulse-outline" />}
              title={`${(wearable ?? other)!.label} connected`}
              sub={wearable
                ? (appleElsewhere ? 'Read on your iPhone: open CourtSide there to bring it in.' : 'Recovery and sleep show here after its next sync.')
                : `It brings in your sessions. Recovery and sleep come from ${RECOVERY_FROM}.`}
              subLines={2}
              chevron
              accessibilityRole="link"
              onPress={() => router.push('/health')}
            />
          ) : (
            <AddRow icon="pulse-outline" title="Connect a tracker" sub={Platform.OS === 'android' ? 'Recovery and sleep from WHOOP.' : 'Recovery, sleep and food from WHOOP or Apple Watch.'} onPress={() => router.push('/health')} />
          )}
        </Box>
      </View>
    );
  }
  const source = integrations.filter((i) => i.connected && i.category === 'wearable').sort((a, b) => (b.lastSyncedAt ?? '').localeCompare(a.lastSyncedAt ?? ''))[0];
  const ago = source?.lastSyncedAt ? relativeTime(source.lastSyncedAt) : '';
  const synced = !ago ? '' : ago === 'just now' ? 'synced just now' : /\d[mh]$/.test(ago) ? `synced ${ago} ago` : `synced ${ago}`;
  // A plain YYYY-MM-DD (as the server keeps it) is read as it is, never through a Date (which takes it
  // as UTC midnight, a day early in America). A full timestamp (the demo's) is read on this phone's
  // clock: its UTC date is tomorrow every American evening.
  const dayWord = dayLabel(latest.date.length > 10 ? localDay(latest.date) : latest.date);
  const recent = dayWord === 'Today' || dayWord === 'Yesterday';
  const from = source ? (recent ? `From ${source.label}` : `${dayWord}, from ${source.label}`) : recent ? '' : dayWord;
  const line = [from, synced].filter(Boolean).join(' · ');
  const sleepMin = Math.round((latest.sleepHours || 0) * 60);
  const cells: { label: string; icon: 'pulse-outline' | 'moon-outline' | 'heart-outline'; parts: [string, string][]; spoken: string }[] = [
    { label: 'Recovery', icon: 'pulse-outline', parts: latest.recovery ? [[String(latest.recovery), '%']] : [], spoken: latest.recovery ? `Recovery ${latest.recovery} percent` : 'Recovery not read' },
    { label: 'Sleep', icon: 'moon-outline', parts: sleepMin ? (sleepMin >= 60 ? [[String(Math.floor(sleepMin / 60)), 'h'], ...(sleepMin % 60 ? [[String(sleepMin % 60).padStart(2, '0'), 'm'] as [string, string]] : [])] : [[String(sleepMin), 'm']]) : [], spoken: sleepMin ? `Sleep ${shortLength(sleepMin)}` : 'Sleep not read' },
    { label: 'HRV', icon: 'heart-outline', parts: latest.hrvMs ? [[String(latest.hrvMs), ' ms']] : [], spoken: latest.hrvMs ? `HRV ${latest.hrvMs} milliseconds` : 'HRV not read' },
  ];
  return (
    <View>
      <SectionHead title={recent ? dayWord : 'Latest'} onlyYou line={line || undefined} />
      <Box>
        <View style={styles.healthRow}>
          {cells.map((c, i) => (
            <View key={c.label} accessible accessibilityLabel={c.spoken} style={[styles.healthCell, i > 0 && styles.healthDivide]}>
              <View style={styles.healthLabelRow}>
                {LESS_AI ? null : <Ionicons name={c.icon} size={12} color={colors.textMuted} />}
                <Text style={styles.healthLabel}>{c.label}</Text>
              </View>
              <Text maxFontSizeMultiplier={1.25} style={styles.healthFigure}>
                {c.parts.length ? c.parts.map(([n, u], j) => <React.Fragment key={j}>{j > 0 ? ' ' : ''}{n}<Text style={styles.healthUnit}>{u}</Text></React.Fragment>) : '—'}
              </Text>
            </View>
          ))}
        </View>
        <Row minHeight={52} title="Trackers, sleep and food" chevron accessibilityRole="link" onPress={() => router.push('/health')} />
      </Box>
    </View>
  );
}

/** What coaches plan around: injuries and time limits, only ever yours to see. */
function Limits({ user }: { user: User }) {
  const styles = useThemedStyles(styleDefinitions);
  const shown = user.profile.constraints.filter((c) => c.active);
  const add = () => router.push({ pathname: '/tennis-sheet', params: { kind: 'limit' } });
  return (
    <View>
      <SectionHead title="Injuries and limits" line={shown.length && !LESS_AI ? 'Coaches plan around these.' : undefined} link={shown.length ? { label: 'Add', accessibilityLabel: 'Add an injury or a time limit', onPress: add } : undefined} />
      <Box>
        {shown.length ? shown.map((c, i) => (
          <Row key={c.id} first={i === 0} lead={LESS_AI ? undefined : <Tile icon={c.kind === 'injury' ? 'bandage-outline' : 'calendar-outline'} />}
            title={LESS_AI ? <Text style={styles.gearName} numberOfLines={2}><Text style={styles.kindWord}>{c.kind === 'injury' ? 'Injury' : 'Time limit'} · </Text>{c.label}</Text> : c.label} sub={c.note} subLines={3}
            onPress={() => router.push({ pathname: '/tennis-sheet', params: { kind: 'limit', id: c.id } })}
            accessibilityLabel={`${c.kind === 'injury' ? 'Injury' : 'Limit'}: ${c.label}${c.note ? `. ${c.note}` : ''}. Edit or remove`}
          />
        )) : <AddRow icon="bandage-outline" title="Add an injury or a time limit" sub="A sore shoulder, or courts only before 8am: coaches plan around it." onPress={add} />}
      </Box>
    </View>
  );
}

/*
 * The Game tab (Oct 6, owner: "the game sections ui has to be a lot
 * better"): four sections with the same head (a title and one link, no
 * stray counts under it), each in its white box. Tournaments lead with the
 * next one as a hero card; goals and achievements open on a summary line
 * with a thin bar; an empty section is one tidy row with an Add button.
 */

const TOURNAMENTS_EDIT = { pathname: '/onboarding', params: { from: 'edit', step: '4' } } as const;

/** "49 days to go" in words, for a screen reader and the rows under the hero. */
function whenWords(days: number): string {
  return days <= 0 ? 'today' : days === 1 ? 'tomorrow' : `in ${days} days`;
}

/** Tournaments still to come: the next as a hero card, any after it on rows under it. */
function Tournaments({ user, mine = false }: { user: User; mine?: boolean }) {
  const list = upcoming(user);
  const edit = () => router.push(TOURNAMENTS_EDIT);
  const [next, ...later] = list;
  return (
    <View>
      <SectionHead title="Tournaments" link={mine && list.length ? { label: 'Edit', accessibilityLabel: 'Edit your tournaments', onPress: edit } : undefined} />
      {next ? (
        <Box>
          <NextUp t={next} onPress={mine ? edit : undefined} />
          {later.map((t) => <LaterEvent key={t.id} t={t} onPress={mine ? edit : undefined} />)}
        </Box>
      ) : mine ? (
        <Box>
          <EmptyRow icon="trophy-outline" title="No tournament yet" sub="A date on the calendar gives your training a target." accessibilityLabel="Add a tournament" onPress={edit} />
        </Box>
      ) : null}
    </View>
  );
}

/**
 * The next tournament as the tab's hero: how many days to go as the one big
 * figure in the brand colour, the name as it is written on the card (short
 * initials in capitals: "RRC"), the court and the date with the court's
 * colour as a dot, and whether you are in as a quiet chip. Yours opens your
 * tournaments to change.
 */
function NextUp({ t, onPress }: { t: TournamentEntry; onPress?: () => void }) {
  const styles = useThemedStyles(styleDefinitions);
  useTheme();
  const days = daysUntil(t.startsAt);
  const name = tournamentName(t.name);
  const place = t.location ? t.location.split(',')[0] : '';
  const status = t.registered ? 'Entered' : 'Watching';
  // Its court only when it has one (a plan added before any court was picked has none: nothing shown for it).
  const spoken = `Next up: ${name}, ${whenWords(days)}, ${eventDate(t.startsAt)}${t.surface ? `, ${surfaceLabel[t.surface]} court` : ''}${place ? `, ${place}` : ''}. ${status}`;
  const body = (
    <>
      <View style={styles.heroTop}>
        <Text style={styles.eyebrow}>Next up</Text>
        <Chip label={status} icon={t.registered ? 'checkmark' : 'eye-outline'} on={t.registered} />
      </View>
      <View style={styles.heroCount}>
        <Text maxFontSizeMultiplier={1.2} style={[styles.heroFigure, { color: colors.brand }]}>{days <= 0 ? 'Today' : String(days)}</Text>
        {days > 0 ? <Text style={styles.heroUnit}>{days === 1 ? 'day to go' : 'days to go'}</Text> : null}
      </View>
      <View style={styles.heroFoot}>
        <View style={styles.heroWords}>
          <Text style={styles.heroName} numberOfLines={2}>{name}</Text>
          <View style={styles.eventLine}>
            {t.surface ? <View style={[styles.surfaceDot, { backgroundColor: colors[surfaceSlot(t.surface)] }]} /> : null}
            <Text style={[styles.eventMeta, styles.shrink]} numberOfLines={1}>{t.surface ? `${surfaceLabel[t.surface]} · ` : ''}{eventDate(t.startsAt)}{place ? ` · ${place}` : ''}</Text>
          </View>
        </View>
        {onPress ? <Ionicons name="chevron-forward" size={16} color={colors.textFaint} /> : null}
      </View>
    </>
  );
  if (!onPress) return <View style={styles.hero} accessible accessibilityLabel={spoken}>{body}</View>;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={spoken} accessibilityHint="Edit your tournaments" onPress={onPress} style={({ pressed }) => [styles.hero, pressed && styles.pressed]}>
      {body}
    </Pressable>
  );
}

/** A tournament after the next: its date as a small calendar tile, the name, the court with its dot and how far off. */
function LaterEvent({ t, onPress }: { t: TournamentEntry; onPress?: () => void }) {
  const styles = useThemedStyles(styleDefinitions);
  useTheme();
  const days = daysUntil(t.startsAt);
  const name = tournamentName(t.name);
  const place = t.location ? t.location.split(',')[0] : '';
  const status = t.registered ? 'Entered' : 'Watching';
  return (
    <Row
      lead={<DateTile iso={t.startsAt} />}
      title={<Text style={styles.eventName} numberOfLines={2}>{name}</Text>}
      sub={(
        <View style={styles.eventLine}>
          {t.surface ? <View style={[styles.surfaceDot, { backgroundColor: colors[surfaceSlot(t.surface)] }]} /> : null}
          <Text style={[styles.eventMeta, styles.shrink]} numberOfLines={1}>{t.surface ? `${surfaceLabel[t.surface]} · ` : ''}{whenWords(days)}{place ? ` · ${place}` : ''}</Text>
        </View>
      )}
      right={<Chip label={status} on={t.registered} />}
      onPress={onPress}
      accessibilityLabel={`${name}, ${eventDate(t.startsAt)}, ${whenWords(days)}${t.surface ? `, ${surfaceLabel[t.surface]} court` : ''}${t.location ? `, ${t.location}` : ''}. ${status}`}
    />
  );
}

/** How long until a goal's date, in a few words: "75 days left", "2 months left", "date passed". */
function goalLeft(iso: string): string {
  const d = daysUntil(iso);
  if (d < 0) return 'date passed';
  if (d === 0) return 'due today';
  if (d === 1) return '1 day left';
  return d < 60 ? `${d} days left` : `${Math.floor(d / 30)} months left`;
}

/** Goals, open ones first, under how many are done; yours to tick off, change or add to. */
function Goals({ user, mine = false }: { user: User; mine?: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  useTheme();
  const goals = [...user.profile.goals].sort((a, b) => Number(a.done) - Number(b.done));
  const open = goals.filter((g) => !g.done).length;
  const done = goals.length - open;
  const add = () => router.push({ pathname: '/tennis-sheet', params: { kind: 'goal' } });
  return (
    <View>
      <SectionHead title="Goals" link={mine && goals.length ? { label: 'Add', accessibilityLabel: 'Add a goal', onPress: add } : undefined} />
      <Box>
        {goals.length ? <Summary label={done ? `${done} of ${goals.length} done` : `${open} in progress`} share={done / goals.length} /> : null}
        {goals.map((g, i) => {
          const by = g.targetDate ? `By ${shortDate(g.targetDate)}${g.done ? '' : ` · ${goalLeft(g.targetDate)}`}` : '';
          return (
            <Row key={g.id} first={i === 0} leadWidth={24}
              lead={<Ionicons name={g.done ? 'checkmark-circle' : 'ellipse-outline'} size={24} color={g.done ? colors.brand : colors.borderStrong} />}
              title={<Text style={[styles.goal, g.done && styles.goalDone]} numberOfLines={3}>{g.label}</Text>}
              sub={g.done ? (by ? `Done · ${by}` : 'Done') : by || undefined}
              chevron={mine}
              onPress={mine ? () => router.push({ pathname: '/tennis-sheet', params: { kind: 'goal', id: g.id } }) : undefined}
              accessibilityLabel={`${g.label}${g.targetDate ? `, by ${shortDate(g.targetDate)}` : ''}${g.done ? ', done' : ''}${mine ? '. Mark done, edit or remove' : ''}`}
            />
          );
        })}
        {mine && !goals.length ? <EmptyRow icon="flag-outline" title="No goals yet" sub="Something to aim at. Coaches plan toward it." accessibilityLabel="Add a goal" onPress={add} /> : null}
      </Box>
    </View>
  );
}

/** What they play with: the racket, the strings (and their tension) and the shoes, a row each. */
function Gear({ user, mine = false }: { user: User; mine?: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  const g = user.profile.gear ?? {};
  const tension = g.tension ? (/^\d+(\.\d+)?$/.test(g.tension.trim()) ? `${g.tension.trim()} lbs` : g.tension.trim()) : '';
  const rows: { key: string; icon: React.ComponentProps<typeof Ionicons>['name']; title: string; sub: string }[] = [];
  if (g.racket) rows.push({ key: 'racket', icon: 'tennisball-outline', title: g.racket, sub: 'Racket' });
  if (g.strings) rows.push({ key: 'strings', icon: 'grid-outline', title: g.strings, sub: tension ? `Strings · ${tension}` : 'Strings' });
  else if (tension) rows.push({ key: 'strings', icon: 'grid-outline', title: `Strung at ${tension}`, sub: 'Strings' });
  if (g.shoes) rows.push({ key: 'shoes', icon: 'footsteps-outline', title: g.shoes, sub: 'Shoes' });
  const edit = () => router.push('/edit-gear');
  return (
    <View>
      <SectionHead title="Gear bag" link={mine && rows.length ? { label: 'Edit', accessibilityLabel: 'Edit your gear bag', onPress: edit } : undefined} />
      {rows.length ? (
        <Box>
          {rows.map((r, i) => (
            <Row key={r.key} first={i === 0} lead={LESS_AI ? undefined : <Tile icon={r.icon} />}
              title={LESS_AI ? <View style={styles.gearWords}><Text style={styles.kindWord} numberOfLines={1}>{r.sub}</Text><Text style={styles.gearName} numberOfLines={2}>{r.title}</Text></View> : <Text style={styles.gearName} numberOfLines={2}>{r.title}</Text>} sub={LESS_AI ? undefined : r.sub}
              onPress={mine ? edit : undefined}
              accessibilityLabel={`${r.sub.split(' · ')[0]}: ${r.title}${r.sub.includes(' · ') ? `, ${r.sub.split(' · ').slice(1).join(', ')}` : ''}`}
            />
          ))}
        </Box>
      ) : mine ? (
        <Box>
          <EmptyRow icon="bag-handle-outline" title="Your bag is empty" sub="Racket, strings and shoes. Players always ask." accessibilityLabel="Add your racket, strings and shoes" onPress={edit} />
        </Box>
      ) : null}
    </View>
  );
}

/**
 * Medals as a grid under how many are won: yours show the won ones in
 * colour and then the nearest still to win, greyed and named, so the box is
 * never half-empty, with the bar to the next one under them; someone
 * else's show only what they have won.
 */
function Achievements({ user, mine = false }: { user: User; mine?: boolean }) {
  const all = evaluateAchievements(user);
  const won = all.filter((a) => a.unlocked);
  const next = mine ? all.filter((a) => !a.unlocked).sort((a, b) => b.progress - a.progress)[0] : undefined;
  return (
    <View>
      <SectionHead title="Achievements" link={mine ? { label: 'See all', accessibilityLabel: 'See all achievements', onPress: () => router.push({ pathname: '/tennis-sheet', params: { kind: 'achievements' } }) } : undefined} />
      <Box>
        <Summary label={mine ? `${won.length} of ${all.length} unlocked` : `${won.length} unlocked`} share={mine && all.length ? won.length / all.length : undefined} />
        <MedalGrid items={all} locked={mine} />
        {next ? <NextMedal next={next} /> : null}
      </Box>
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  pressed: { opacity: PRESS_DIM },
  shrink: { flexShrink: 1 },
  cardSpot: { marginTop: 6 },
  // The tracker reminder over the page: Community's photo prompt's own gap above, a little more under it.
  helpSpot: { marginTop: spacing.sm, marginBottom: spacing.md },
  buttons: { flexDirection: 'row', gap: 10, marginTop: spacing.lg },
  pillInner: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  primarySpot: { flex: 1 },
  primary: { height: buttonShape.height, borderRadius: buttonShape.radius, ...buttonShape.curve, backgroundColor: colors.text, justifyContent: 'center', overflow: 'visible' },
  // The one shadow on the page: the primary action's, in its own colour (plain dark on a dark page).
  lift: { ...brandShadow },
  liftDark: { ...brandShadow },
  primaryText: { ...typography.bodyStrong, color: colors.bg },
  secondary: { height: buttonShape.height, paddingHorizontal: 20, borderRadius: buttonShape.radius, ...buttonShape.curve, backgroundColor: colors.surfaceAlt, borderWidth: 1, borderColor: colors.borderStrong, justifyContent: 'center' },
  secondaryText: { ...typography.bodyStrong, color: colors.text },
  // A tab's sections, each in its box, with room between them.
  tabBody: { gap: spacing.xxl, paddingTop: spacing.xl },
  theirBody: { gap: spacing.xxl, paddingTop: spacing.xxl },
  locked: { alignItems: 'center', paddingTop: 56, paddingHorizontal: spacing.xl, gap: spacing.sm },
  lockTile: { width: 56, height: 56, borderRadius: corner(16), backgroundColor: colors.surfaceAlt, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.sm },
  lockedTitle: { ...typography.heading, color: colors.text, textAlign: 'center' },
  lockedBody: { ...typography.small, lineHeight: 19, color: colors.textMuted, textAlign: 'center', maxWidth: 300 },
  lockedFollow: { marginTop: spacing.md },
  ghost: { minHeight: 44, justifyContent: 'center', paddingHorizontal: spacing.md },
  ghostText: { ...typography.smallStrong, color: colors.textMuted },
  allShared: { ...typography.small, color: colors.textFaint, textAlign: 'center', paddingTop: spacing.xxl },
  // The card's own tap (back to the week) shows no hand pointer: only the bars are buttons.
  weekCard: { cursor: 'auto' },
  weekCaption: { ...typography.small, color: colors.textMuted, marginTop: 4 },
  weekNone: { ...typography.body, ...font('500'), color: colors.textMuted },
  weekStats: { flexDirection: 'row', marginTop: spacing.lg, paddingTop: spacing.md, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  weekStat: { flex: 1, gap: 2 },
  weekDivide: { borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: colors.border, paddingLeft: spacing.md },
  weekFigure: { ...font('600'), fontSize: 20, lineHeight: 22, letterSpacing: -0.5, color: colors.text, fontVariant: ['tabular-nums'] },
  weekLabel: { fontSize: 12, lineHeight: 16, color: colors.textMuted },
  healthRow: { flexDirection: 'row', paddingTop: 14, paddingBottom: 14 },
  healthCell: { flex: 1, gap: 4 },
  healthDivide: { borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: colors.border, paddingLeft: spacing.md },
  healthLabelRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  // Health in the page's own ink, not the brand's: it is not a tennis score.
  healthFigure: { ...font('600'), fontSize: 26, lineHeight: 31, letterSpacing: -0.7, color: colors.text, fontVariant: ['tabular-nums'] },
  healthUnit: { ...font('500'), fontSize: 14, letterSpacing: 0, color: colors.textMuted },
  healthLabel: { fontSize: 12, lineHeight: 16, color: colors.textMuted },
  eventName: { ...font('500'), fontSize: 16, lineHeight: 21, color: colors.text },
  eventLine: { flexDirection: 'row', alignItems: 'center', gap: 6, minWidth: 0 },
  surfaceDot: { width: 8, height: 8, borderRadius: 4 },
  // The next tournament: an eyebrow and its chip, the days to go as the tab's one big figure, then the name and when.
  hero: { paddingTop: 14, paddingBottom: 16 },
  heroTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm, minHeight: 24 },
  eyebrow: { ...typography.smallStrong, color: colors.textMuted },
  heroCount: { flexDirection: 'row', alignItems: 'baseline', gap: 8, marginTop: 6 },
  heroFigure: { ...font('600'), fontSize: 44, lineHeight: 50, letterSpacing: -1.1, fontVariant: ['tabular-nums'] },
  heroUnit: { ...typography.body, ...font('500'), color: colors.textMuted },
  heroFoot: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginTop: 10, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  heroWords: { flex: 1, minWidth: 0, gap: 3 },
  heroName: { ...font('600'), fontSize: 19, lineHeight: 24, letterSpacing: -0.2, color: colors.text },
  eventMeta: { ...typography.small, lineHeight: 18, color: colors.textMuted },
  goal: { ...typography.body, lineHeight: 20, color: colors.text },
  goalDone: { color: colors.textMuted },
  gearName: { ...font('500'), fontSize: 16, lineHeight: 21, color: colors.text },
  // What a row is, in muted ink ("Racket", "Injury"), where the icon tile was (Oct 24).
  kindWord: { ...typography.small, ...font('400'), color: colors.textMuted },
  gearWords: { gap: 1 },
});
