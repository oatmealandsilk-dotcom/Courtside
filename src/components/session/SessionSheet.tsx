import { PRESS_DIM } from '@/theme/press';
import { useThemedStyles } from '@/theme/ThemeProvider';
import React, { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Press } from '@/components/Press';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';

import { FormRow } from '@/components/FormRow';
import { CourtGlyph } from '@/components/map/CourtGlyph';
import { Avatar } from '@/components/ui';
import { FaceLink } from '@/components/FaceLink';
import type { DetectedActivity, ID, MatchSet, Post, PracticeSession, SessionTag, User } from '@/data/types';
import { headSource, resultWord, scoreLine, sessionEyebrow, sessionHeading, sourceLabel } from '@/features/activity/format';
import { loggedNumbers } from '@/features/activity/healthShare';
import { flipSets } from '@/features/activity/score';
import { postCutShort } from '@/features/activity/sessionLength';
import { ScoreBoard, boardSides } from './ScoreBoard';
import { isActive, sessionPeople, tagsOnSession } from '@/features/activity/sessionTags';
import { overUsual } from '@/features/activity/usual';
import { cleanZones, hardMinutes, postZones } from '@/features/activity/zones';
import { distanceFigure } from '@/features/activity/workouts';
import { openCourt } from '@/features/players/courtLink';
import { shownName } from '@/features/people/shownName';
import { TipBubble } from '@/components/TipBubble';
import { learned, useTip } from '@/features/tips/tips';
import { colors, font, withAlpha } from '@/theme';
import { Duration, Figure, inkPull, seatedLine } from './Duration';
import { Pop } from './Pop';
import { StatsGrid, type StatNumber } from './StatsGrid';
import { ZoneRows } from './ZoneRows';
import { corner } from '@/theme/look';
import { BETTER, POPUP_LOOK, labelWords, shareInHeader } from './popupLook';


/** How far in from its right end the share tip's pointer sits, under the share button's middle (past the × and the gap between them). */
const SHARE_POINTER = 32 + 12 + 16 - 6;

/** 'better': Share and the × are the same 32-point circle, 12 apart, each with a 44-point touch area. */
const ROUND_SLOP = 6;

/** "6:12" and "pm". */
function clockParts(iso: string): { time: string; mark: string } {
  const s = new Date(iso).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  const m = /^(.*?)[\s ]*([AaPp][.]?[Mm][.]?)$/.exec(s);
  return m ? { time: m[1], mark: m[2].replace(/[.]/g, '').toLowerCase() } : { time: s, mark: '' };
}

/** "2–1": the sets each side took, on a match's score of two sets or more. */
function setsTaken(s: Pick<NonNullable<Post['session']>, 'kind' | 'sets'>): string | null {
  if (s.kind !== 'match' || !s.sets || s.sets.length < 2) return null;
  const won = s.sets.filter(([a, b]) => a > b).length;
  return `${won}–${s.sets.length - won}`;
}

/** A person on the session, as the sheet lists them. */
type Person = { id: ID; handle: string; name: string; opponent: boolean; pending?: boolean };

/**
 * The top of the stats sheet: what it was and when, and the close button.
 * The sheet's own header, so it stays put while the rest scrolls.
 */
export function SessionSheetHeader({ post, onClose, onShare }: {
  post: Post;
  onClose: () => void;
  /** Your own session: the small share button beside the × (popupLook). */
  onShare?: () => void;
}) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <View style={[styles.header, BETTER && styles.headerBetter]}>
      <Text accessibilityRole="header" style={[styles.eyebrow, BETTER && styles.eyebrowBetter]} numberOfLines={1} maxFontSizeMultiplier={1.2}>{post.session ? (BETTER ? sessionHeading : sessionEyebrow)(post.session) : labelWords('TENNIS', 'Tennis')}</Text>
      {onShare && shareInHeader(POPUP_LOOK) ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Share your session" hitSlop={BETTER ? ROUND_SLOP : { top: 10, bottom: 10, left: 10, right: 5 }} onPress={() => { learned('share-session'); onShare(); }} style={({ pressed }) => [styles.close, BETTER && styles.round, { backgroundColor: withAlpha(colors.text, 0.08) }, pressed && styles.pressed]}>
          <Ionicons name="share-outline" size={16} color={colors.textMuted} style={styles.shareIcon} />
        </Pressable>
      ) : null}
      <Pressable accessibilityRole="button" accessibilityLabel="Close" hitSlop={BETTER ? ROUND_SLOP : 10} onPress={onClose} style={({ pressed }) => [styles.close, BETTER && styles.round, { backgroundColor: withAlpha(colors.text, 0.08) }, pressed && styles.pressed]}>
        <Ionicons name="close" size={17} color={colors.textMuted} />
      </Pressable>
    </View>
  );
}

/**
 * A session's stats, raised from a clip's pill (the clip still playing above)
 * or from a post's card or strip. Everyone sees what the post shares: the
 * time and the result, who it was against (only players who accepted), the
 * court the author tagged, and the health numbers the author chose to share
 * (heart rate, its zones, Strain, calories: "Share health data", migration
 * 72). The author also sees, in a box marked "Only you", what is not on the
 * post: the start time, and any of those numbers they did not share, read
 * from their own tracker's record while it is still kept.
 *
 * A match with a score (migration 91) shows it under the time. "Rematch?"
 * (Oct 4) is offered to the two across the net: the author, to their first
 * opponent, and an opponent on the post, to the author; it opens the hit
 * form as an invite for that one player, with the last score in its note.
 */
export function SessionSheet({ post, me, users, sessions, sessionTags, activities, hidden, play = true, onEdit, onShare, onRematch, canAsk }: {
  post: Post;
  me: ID | null;
  users: User[];
  sessions: PracticeSession[];
  sessionTags: SessionTag[];
  activities: DetectedActivity[];
  hidden: ID[];
  play?: boolean;
  onEdit?: (sessionId: ID) => void;
  /** The author's own: the session as a picture for Instagram (share-session). */
  onShare?: () => void;
  /** "Rematch?": a hit invite to this player, with the score from the viewer's side. */
  onRematch?: (userId: ID, sets?: MatchSet[]) => void;
  /** Whether this player may be asked to hit (someone you may message), as "Ask to hit" on the map. */
  canAsk?: (userId: ID) => boolean;
}) {
  const styles = useThemedStyles(styleDefinitions);
  const s = post.session;
  const mine = !!me && post.authorId === me;
  // The first three people show; a tap on "and 2 more" shows the rest.
  const [everyone, setEveryone] = useState(false);
  // Tip (features/tips): the first time your own stats are open, share them like Strava.
  // Asked before the return below: a hook must run every time, also when the post loses its session while this is open.
  const shareTip = useTip('share-session', !!s && mine && !!onShare && (BETTER || !shareInHeader(POPUP_LOOK)));
  if (!s) return null;
  const activity = mine && s.activityId ? activities.find((a) => a.id === s.activityId && a.userId === me) : undefined;
  const logId = s.sessionId ?? activity?.sessionId;
  const log = mine && logId ? sessions.find((x) => x.id === logId && x.userId === me) : undefined;
  const result = resultWord(s);
  const hr = s.maxHr != null;
  // An average on its own (typed into a session logged by hand, Oct 8) shows as a tracker's does.
  const avg = s.avgHr ? s.avgHr : null;
  const zones = postZones(s);
  // Shared on the post (migration 72); Strain is WHOOP's alone.
  const strain = s.strain != null ? s.strain : null;
  const kcal = s.kcal ? s.kcal : null;
  // A workout's distance (migration 107): only ever on a workout's post, never on tennis.
  const far = s.workout ? distanceFigure(s.distanceM) : null;
  // Like with like: tennis against tennis (as before workouts were logged), a run against your runs.
  const over = mine ? overUsual(sessions, me, s.minutes, { exclude: log?.id, workout: s.workout }) : null;

  // Who played: those who accepted, for everyone; to the author, those still waiting too, faded.
  const { opponents, partners } = sessionPeople(s, hidden);
  const people: Person[] = [
    ...opponents.map((w) => ({ id: w.id, handle: w.handle, name: w.name, opponent: true })),
    ...partners.map((w) => ({ id: w.id, handle: w.handle, name: w.name, opponent: false })),
  ];
  if (mine && log) {
    for (const t of tagsOnSession(sessionTags, log.id, me).filter(isActive)) {
      if (t.status !== 'pending' || people.some((p) => p.id === t.taggedId)) continue;
      const u = users.find((x) => x.id === t.taggedId);
      if (u) people.push({ id: u.id, handle: u.handle, name: u.name, opponent: t.role === 'opponent' && log.kind === 'match', pending: true });
    }
  }
  const shown = everyone ? people : people.slice(0, 3);
  const more = people.length - shown.length;
  const score = scoreLine(s);
  // Who a rematch is with: the author's first opponent (waiting ones too: the hit invite has its own rules),
  // or, for an opponent on someone else's post, the author, the score turned round to their side.
  const rival = s.kind !== 'match' || !me ? null
    : mine ? (people.find((p) => p.opponent) ? { id: people.find((p) => p.opponent)!.id, sets: s.sets } : null)
    : opponents.some((w) => w.id === me) && !hidden.includes(post.authorId) ? { id: post.authorId, sets: s.sets ? flipSets(s.sets) : undefined }
    : null;
  const rivalName = rival ? users.find((u) => u.id === rival.id)?.name.trim().split(/\s+/)[0] : undefined;
  const court = post.court;
  const tracker = !!s.activityId;
  const sparse = !hr && !avg && !zones && strain == null && !kcal && !far;

  // The author's own numbers that are not on the post. None beside a length they set shorter than the recording: these are for all of it (sessionLength.ts).
  const recording = activity && !postCutShort(s, log, activity.minutes) ? activity : undefined;
  const privateHr = recording && !hr && recording.maxHr ? recording : undefined;
  const ownZones = recording && !zones ? cleanZones(recording.zones) : null;
  // Typed into your log by hand (Oct 8) and not shared on the post: yours alone too, as a tracker's are.
  const typed = mine && !s.activityId && log ? loggedNumbers(log) : undefined;
  const owner = [
    ...(recording ? [
      strain == null && recording.source === 'whoop' && recording.strain != null ? { key: 'strain', value: recording.strain, unit: '', label: labelWords('STRAIN', 'Strain'), dec: true } : null,
      !kcal && recording.kcal ? { key: 'kcal', value: recording.kcal, unit: '', label: labelWords('CALORIES', 'Calories'), dec: false } : null,
    ] : []),
    ...(typed ? [
      !avg && typed.avgHr ? { key: 'avg', value: typed.avgHr, unit: 'bpm', label: labelWords('AVG HEART RATE', 'Average'), dec: false } : null,
      !kcal && typed.kcal ? { key: 'kcal', value: typed.kcal, unit: '', label: labelWords('CALORIES', 'Calories'), dec: false } : null,
    ] : []),
  ].filter((x): x is { key: string; value: number; unit: string; label: string; dec: boolean } => !!x);
  const started = activity ? clockParts(activity.startedAt) : null;

  const peopleRow = shown.length || (court && !sparse) ? (
    <View style={[styles.peopleRow, BETTER && styles.peopleRowBetter]}>
      {/* 'better': who played on one line, the court's whole name on its own line under it. */}
      {BETTER && !shown.length ? null : <View style={[styles.people, BETTER && styles.peopleBetter]}>
        {shown.map((p, i) => (
          <View key={p.id} style={[styles.person, p.pending && !BETTER && styles.pending]}>
            {/* The face opens their profile, as their name beside it does (owner, Dec 19: "Anytime your click on someone's pfp it should take u to their profiel"). */}
            <FaceLink userId={p.id} name={p.name}><Avatar name={p.name} seed={p.id} size={28} /></FaceLink>
            <Text style={styles.vs} maxFontSizeMultiplier={1.2}>{i === 0 || p.opponent !== shown[i - 1].opponent ? (p.opponent ? 'vs' : 'with') : 'and'}</Text>
            {/* Their real name, as everywhere else (Dec 15; @handle with no name), one line, a long one ending in "…". */}
            <Text accessibilityRole="link" accessibilityLabel={`${shownName(p)}, open profile`} onPress={() => router.push(`/user/${p.id}`)} style={styles.handle} numberOfLines={1} maxFontSizeMultiplier={1.2}>{shownName(p)}</Text>
            {/* The clock alone didn't say what it meant: a quiet word after it (Oct 4, owner). */}
            {p.pending ? (
              <View style={styles.waiting} accessible accessibilityLabel="waiting to accept">
                <Ionicons name="time-outline" size={13} color={BETTER ? colors.textMuted : colors.textFaint} />
                <Text style={styles.waitingText} maxFontSizeMultiplier={1.2}>waiting</Text>
              </View>
            ) : null}
          </View>
        ))}
        {more > 0 ? (
          <Press accessibilityRole="button" accessibilityLabel={`Show ${more} more ${more === 1 ? 'person' : 'people'} who ${more === 1 ? 'was' : 'were'} there`} hitSlop={8} onPress={() => setEveryone(true)} style={styles.person}>
            <Text style={styles.vs} maxFontSizeMultiplier={1.2}>and</Text>
            <Text style={styles.handle} maxFontSizeMultiplier={1.2}>{more} more</Text>
          </Press>
        ) : null}
      </View>}
      {court && !sparse ? (
        <Press accessibilityRole="link" accessibilityLabel={`${court.name}, see posts from here`} hitSlop={8} onPress={() => openCourt(court)} style={[styles.court, BETTER && styles.courtBetter]}>
          <Ionicons name="location-outline" size={13} color={colors.textMuted} />
          <Text style={styles.courtText} numberOfLines={1} maxFontSizeMultiplier={1.2}>{BETTER ? court.name : court.name.split(/\s+/).slice(0, 2).join(' ')}</Text>
        </Press>
      ) : null}
    </View>
  ) : null;

  return (
    <View style={[styles.body, BETTER && styles.bodyBetter]}>
      <Together>
      {/* 'better': the same first-time tip, pointing up at the small share button; in the page, so it covers nothing. */}
      {BETTER && shareTip.shown ? <TipBubble tip="share-session" words={'Share it like Strava:\nyour stats as a story.'} on="page" shown onClose={shareTip.close} pointer="up" pointerRight={SHARE_POINTER} style={styles.shareTip} /> : null}
      <View style={styles.hero}>
        <Duration minutes={s.minutes} size={68} color={colors.text} unitColor={colors.textMuted} play={play} delay={120} duration={900} seated={BETTER} />
        {result ? (
          <Pop delay={play ? 750 : 0} duration={300} from={0.7} rise={0} style={[styles.result, s.won ? styles.won : styles.lost]}>
            {s.won ? <Ionicons name="checkmark" size={15} color={colors.brandInk} /> : null}
            <Text style={[styles.resultText, { color: s.won ? colors.brandInk : colors.textMuted }]} maxFontSizeMultiplier={1.2}>{result}</Text>
          </Pop>
        ) : null}
      </View>
      {/* Garmin's name straight under the heading, where its brand rules want it (headSource). */}
      {headSource(s) ? <Text style={styles.named} maxFontSizeMultiplier={1.2}>{headSource(s)}</Text> : null}
      {score ? (
        // A long score (tiebreak points, Oct 10) a little smaller, so it all fits on its line.
        // The ScoreBoard (T1, Oct 22): on the court's soft wash, no card of its own; the pill above says the result.
        <View style={[styles.board, BETTER && styles.boardBetter]}>
          <ScoreBoard sets={s.sets!} {...boardSides(s, users.find((u) => u.id === post.authorId)?.name ?? '', hidden)} youWon={s.won} ended={s.ended} frame="open" status={false} headers />
        </View>
      ) : null}
      {over ? (
        <View style={[styles.usual, BETTER && styles.usualBetter]} accessible accessibilityLabel={`${over} minutes over your usual. Only you see this.`}>
          <Ionicons name="arrow-up" size={12} color={colors.brand} />
          <Text style={[styles.usualText, BETTER && styles.usualTextBetter]} maxFontSizeMultiplier={1.2}>{over}m over your usual</Text>
        </View>
      ) : null}
      {/* Share, near the top where it is seen, as Strava's is (Oct 15, owner: "right now it's kind of tucked away"). */}
      {mine && onShare && !shareInHeader(POPUP_LOOK) ? (
        <View>
          {shareTip.shown ? <TipBubble tip="share-session" shown onClose={shareTip.close} pointer="down" style={{ position: 'relative', alignSelf: 'center', marginBottom: 6 }} /> : null}
          <Pressable accessibilityRole="button" accessibilityLabel="Share your session" onPress={() => { learned('share-session'); onShare(); }} style={({ pressed }) => [styles.share, pressed && styles.pressed]}>
            <Ionicons name="share-outline" size={18} color={colors.brandInk} />
            <Text style={styles.shareText} maxFontSizeMultiplier={1.2}>Share your session</Text>
          </Pressable>
        </View>
      ) : null}
      {peopleRow}
      {sparse && court ? (
        <FormRow lead={<CourtGlyph size={16} color={colors.brand} />} label={court.name} chevron onPress={() => openCourt(court)} accessibilityLabel={`${court.name}, see posts from here`} />
      ) : null}
      </Together>

      {/* Every shared number in one labelled grid, the zones' rows under it (Oct 8, owner: "Ok pop up one then. Ship 1"). */}
      {!sparse ? (
        <>
          <View style={[styles.rule, BETTER && styles.ruleBetter]} />
          {POPUP_LOOK === 'first' ? (
            <>
              {far ? (
                <View style={styles.columns}>
                  <Column label="DISTANCE"><Figure value={far.value} part={far.value < 10 ? 'dec1' : 'int'} unit={far.unit} size={34} color={colors.text} unitColor={colors.textMuted} play={play} delay={160} /></Column>
                </View>
              ) : null}
              {avg || hr || zones ? (
                <View style={styles.columns}>
                  {avg ? <Column label="AVG HEART RATE"><Figure value={avg} unit="bpm" size={34} color={colors.text} unitColor={colors.textMuted} play={play} delay={200} /></Column> : null}
                  {hr ? <Column label="MAX"><Figure value={s.maxHr!} unit="bpm" size={34} color={colors.text} unitColor={colors.textMuted} play={play} delay={200} /></Column> : null}
                  {zones ? <Column label="ZONES 4–5"><Figure value={hardMinutes(zones)} unit="min" size={34} color={colors.text} unitColor={colors.textMuted} play={play} delay={200} /></Column> : null}
                </View>
              ) : null}
              {strain != null || kcal ? (
                <View style={styles.columns}>
                  {strain != null ? <Column label="STRAIN"><Figure value={strain} part="dec1" size={34} color={colors.text} unitColor={colors.textMuted} play={play} delay={260} /></Column> : null}
                  {kcal ? <Column label="CALORIES"><Figure value={kcal} size={34} color={colors.text} unitColor={colors.textMuted} play={play} delay={260} /></Column> : null}
                </View>
              ) : null}
              {zones ? (
                <View style={styles.zones}>
                  <Text style={styles.label} maxFontSizeMultiplier={1.2}>HEART RATE ZONES</Text>
                  <ZoneRows zones={zones} play={play} />
                </View>
              ) : null}
            </>
          ) : (
            <StatsGrid
              numbers={[
                far ? { key: 'far', label: labelWords('DISTANCE', 'Distance'), spoken: 'Distance', value: far.value, unit: far.unit, dec: far.value < 10 } : null,
                avg ? { key: 'avg', label: labelWords('AVG HR', 'Average'), spoken: 'Average heart rate', value: avg, unit: 'bpm' } : null,
                hr ? { key: 'max', label: labelWords('MAX HR', 'Max'), spoken: 'Max heart rate', value: s.maxHr!, unit: 'bpm' } : null,
                kcal ? { key: 'kcal', label: labelWords('CALORIES', 'Calories'), spoken: 'Calories', value: kcal } : null,
                strain != null ? { key: 'strain', label: labelWords('STRAIN', 'Strain'), spoken: 'Strain', value: strain, dec: true } : null,
                // 'better': the Hard and Peak rows right under the numbers already say it.
                zones && !BETTER ? { key: 'hard', label: 'ZONES 4–5', spoken: 'Time in zones 4 to 5', value: hardMinutes(zones), unit: 'min' } : null,
              ].filter((n): n is StatNumber => !!n)}
              sets={setsTaken(s)}
              zones={zones}
              play={play}
            />
          )}
        </>
      ) : null}

      {(activity || typed) && (owner.length || started || privateHr) ? (
        <Pop delay={play ? 400 : 0} duration={260} from={1} rise={8} style={[styles.only, BETTER && zones && styles.onlyBelowZones]}>
          <View style={styles.onlyHead}>
            <Ionicons name="eye-off-outline" size={12} color={colors.textMuted} />
            <Text style={BETTER ? styles.words : styles.label} maxFontSizeMultiplier={1.2}>{labelWords('ONLY YOU', 'Only you')}</Text>
          </View>
          <View style={styles.onlyRow}>
            {owner.map((o) => (
              <Column key={o.key} label={o.label}><Figure value={o.value} unit={o.unit || undefined} part={o.dec ? 'dec1' : BETTER ? 'grouped' : 'int'} size={26} seated={BETTER} color={colors.text} unitColor={colors.textMuted} play={play} delay={400} /></Column>
            ))}
            {started ? (
              <Column label={labelWords('STARTED', 'Started')}>
                <View style={styles.clock}>
                  {BETTER ? <Text style={[styles.clockTime, seatedLine(26, 29), { marginLeft: inkPull(started.time, 26) }]} maxFontSizeMultiplier={1.2}>{started.time}{started.mark ? <Text style={styles.clockMarkIn}> {started.mark}</Text> : null}</Text> : <><Text style={styles.clockTime} maxFontSizeMultiplier={1.2}>{started.time}</Text>
                  {started.mark ? <Text style={styles.clockMark} maxFontSizeMultiplier={1.2}>{started.mark}</Text> : null}</>}
                </View>
              </Column>
            ) : null}
          </View>
          {privateHr ? (
            <View style={styles.onlyRow}>
              {privateHr.avgHr ? <Column label={labelWords('AVG HEART RATE', 'Average')}><Figure value={privateHr.avgHr} unit="bpm" size={26} seated={BETTER} color={colors.text} unitColor={colors.textMuted} play={play} delay={400} /></Column> : null}
              <Column label={labelWords('MAX', 'Max')}><Figure value={privateHr.maxHr!} unit="bpm" size={26} seated={BETTER} color={colors.text} unitColor={colors.textMuted} play={play} delay={400} /></Column>
            </View>
          ) : null}
          {ownZones ? <ZoneRows zones={ownZones} play={play} delay={460} quietZeros={BETTER} /> : null}
        </Pop>
      ) : null}
      {/* A workout's log (a run, the gym: migration 107) has nobody to tag and no score, so nothing to edit there. */}
      {mine && log && onEdit && !(log.kind === 'fitness' && log.workout) ? (
        <FormRow icon="create-outline" label="Edit session" chevron onPress={() => onEdit(log.id)} />
      ) : null}
      {rival && onRematch && (!canAsk || canAsk(rival.id)) ? (
        <FormRow icon="repeat-outline" label="Rematch?" value={rivalName} chevron onPress={() => onRematch(rival.id, rival.sets)} accessibilityLabel={`Rematch${rivalName ? ` with ${rivalName}` : ''}: invite them to hit`} />
      ) : null}

      {tracker && !headSource(s) ? <Text style={styles.source} maxFontSizeMultiplier={1.2}>{sourceLabel(s.source ?? 'apple-health')}</Text> : null}
    </View>
  );
}

/** 'better': what it was, who with and where, close together as one group; today's look keeps the sheet's own even steps. */
function Together({ children }: { children: React.ReactNode }) {
  const styles = useThemedStyles(styleDefinitions);
  return BETTER ? <View style={styles.together}>{children}</View> : <>{children}</>;
}

function Column({ label, children }: { label: string; children: React.ReactNode }) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <View style={styles.column}>
      {children}
      <Text style={BETTER ? styles.words : styles.label} numberOfLines={1} maxFontSizeMultiplier={1.2}>{label}</Text>
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, paddingHorizontal: 20, paddingBottom: 4 },
  // The arrow's own weight sits low in its box: up a hair, so it looks centred in the circle.
  shareIcon: { marginTop: -2 },
  eyebrow: { ...font('600'), fontSize: 11, letterSpacing: 0.88, color: colors.textMuted, flex: 1 },
  // 'better': what it was and when, in normal words.
  eyebrowBetter: { ...font('600'), fontSize: 15, lineHeight: 20, letterSpacing: 0 },
  shareTip: { position: 'relative', alignSelf: 'flex-end', alignItems: 'flex-end', marginBottom: -4 },
  headerBetter: { gap: 12 },
  round: { width: 32, height: 32, borderRadius: 16 },
  close: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: PRESS_DIM },
  body: { paddingHorizontal: 20, paddingBottom: 28, gap: 14 },
  // 'better': one rhythm, 8 inside a group and 22 either side of the line between two groups.
  bodyBetter: { gap: 22 },
  together: { gap: 8 },
  boardBetter: { marginTop: 0 },
  hero: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  result: { flexDirection: 'row', alignItems: 'center', gap: 4, height: 30, paddingHorizontal: 12, borderRadius: 15 },
  won: { backgroundColor: colors.brand },
  lost: { borderWidth: 1, borderColor: colors.borderStrong },
  resultText: { ...font('700'), fontSize: 14 },
  board: { marginTop: -6 },
  usual: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, backgroundColor: colors.brandDim, marginTop: -4 },
  usualText: { ...font('600'), fontSize: 12, color: colors.brand },
  // "Share your session": the brand's own filled pill, full width, a 44-point target.
  share: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 44, borderRadius: 999, backgroundColor: colors.brand, paddingHorizontal: 16 },
  shareText: { ...font('600'), fontSize: 15, color: colors.brandInk },
  peopleRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  people: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 12, rowGap: 8 },
  person: { flexDirection: 'row', alignItems: 'center', gap: 6, maxWidth: '100%' },
  pending: { opacity: 0.6 },
  waiting: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  waitingText: { ...font('500'), fontSize: 13, color: colors.textMuted },
  vs: { ...font('400'), fontSize: 15, color: colors.textMuted },
  handle: { ...font('600'), fontSize: 15, color: colors.text, flexShrink: 1 },
  // 'better': no pill behind it, on the left edge with the rest.
  usualBetter: { paddingHorizontal: 0, paddingVertical: 0, backgroundColor: 'transparent', marginTop: 0 },
  usualTextBetter: { fontSize: 13, lineHeight: 18 },
  // 'better': who played, then the court's whole name on a line of its own.
  peopleRowBetter: { flexDirection: 'column', alignItems: 'stretch', gap: 8 },
  peopleBetter: { flexGrow: 0, flexShrink: 0, flexBasis: 'auto' },
  courtBetter: { maxWidth: '100%', alignSelf: 'flex-start' },
  ruleBetter: { marginTop: 0, marginBottom: 0 },
  court: { flexDirection: 'row', alignItems: 'center', gap: 4, maxWidth: 130 },
  courtText: { ...font('500'), fontSize: 13, color: colors.textMuted, flexShrink: 1 },
  rule: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginTop: 4, marginBottom: 2 },
  columns: { flexDirection: 'row', gap: 22 },
  column: { gap: 3 },
  zones: { gap: 6, marginTop: 4 },
  label: { ...font('600'), fontSize: 11, letterSpacing: 0.66, color: colors.textMuted },
  words: { ...font('500'), fontSize: 13, lineHeight: 16, color: colors.textMuted },
  // A calm filled tile, no outline: the dashed edge read as unfinished (Oct 6, owner). 17 = the old 16 plus its 1pt border, so nothing moves.
  only: { borderRadius: corner(18), backgroundColor: colors.bgElevated, padding: 17, gap: 12, marginTop: 4 },
  // 'better': past the bottom edge when it opens, so the zones end on calm space, not on a sliver of this box.
  onlyBelowZones: { marginTop: 18 },
  onlyHead: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  onlyRow: { flexDirection: 'row', gap: 26 },
  clock: { flexDirection: 'row', alignItems: 'flex-end' },
  clockTime: { ...font('600'), fontSize: 26, lineHeight: 29, letterSpacing: -1, color: colors.text, fontVariant: ['tabular-nums'] },
  clockMark: { ...font('500'), fontSize: 11, color: colors.textMuted, marginLeft: 3, marginBottom: 3 },
  // Inside the time's own line, so it shares its baseline; a browser would let its inherited line push the row taller.
  clockMarkIn: { ...font('500'), fontSize: 11, letterSpacing: 0, color: colors.textMuted, ...(Platform.OS === 'web' ? { lineHeight: 14 } : {}) },
  named: { ...font('600'), fontSize: 14, color: colors.text },
  source: { ...font('600'), fontSize: 11, color: colors.textFaint, marginTop: 2 },
});
