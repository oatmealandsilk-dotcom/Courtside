import React, { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';

import { TileCover } from '@/components/TileCover';
import { Avatar } from '@/components/ui/Avatar';
import { FaceLink } from '@/components/FaceLink';
import type { DetectedActivity, Post, PracticeSession, SessionTag, User } from '@/data/types';
import { ATTACH_DAYS, sourceWord } from '@/features/activity/recent';
import { canScore } from '@/features/activity/score';
import { firstName, yourResult } from '@/features/activity/sessionTags';
import { formatDistance, isTennisActivity } from '@/features/activity/workouts';
import { openPost } from '@/features/navigation/openPost';
import { addDays, pictureOf } from '@/features/players/month/month';
import { dayName, sessionScore, sessionTitle, waitingTitle } from '@/features/players/month/words';
import { shortLength } from '@/features/players/tennisProfile';
import { confirm } from '@/lib/confirm';
import { show as showToast } from '@/lib/toast';
import { useActions } from '@/store/AppContext';
import { PRESS_DIM, PRESS_SHRINK } from '@/theme/press';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { colors, font, typography } from '@/theme';
import { TextScale, useLargeText } from '@/theme/textScale';
import { PHOTO_SPOT } from './DayCell';
import type { MonthTones } from './tones';
import type { Days, Told } from './useDays';

/** The log sheet. On a day of its own it opens ready to fill in (`hand`), past the list of what a tracker found: none of that is from this day, or the day would not be empty. */
export const logOn = (day?: string) => router.push(day ? { pathname: '/log-session', params: { day, hand: '1' } } : '/log-session');

/** What a session opens, as everywhere else: the tag it came from, its own sheet to change, or (the gym, a copy whose tag is gone) its picture to share. */
function openSession({ session: s, from }: Told) {
  if (from) router.push({ pathname: '/session-tag', params: { tag: from.id } });
  else if (canScore(s.kind) && !s.fromSessionId) router.push({ pathname: '/log-session', params: { edit: s.id } });
  else router.push({ pathname: '/share-session', params: { session: s.id } });
}

/** "1h 30m · Alder Park", "1h 2m · Apple Watch", "40m · 3.1 mi · Apple Watch". */
function subOf({ session: s, posts, activity, from }: Told): string {
  const place = !from && s.note?.startsWith('At ') ? s.note.slice(3).split(' · ')[0] : posts.post?.court?.name ?? '';
  const far = activity && !isTennisActivity(activity) ? formatDistance(activity.distanceM) : null;
  const tracker = activity ? sourceWord(activity) : s.activityId ? 'Tracker' : '';
  return [shortLength(s.minutes), far, place || tracker].filter(Boolean).join(' · ');
}

/**
 * The chosen day: its date, then what is on it. One session with a photo lays the photo beside its words; anything
 * else is a row each, with one green word for what comes next. Nothing on it: says so, with the way to log it.
 */
export function DayPart({ day, today, days, tones, checked, lead = false }: { /** The court page: a day's one session said large, in the court's color, with who it was with. */ lead?: boolean; day: string; today: string; days: Days; tones: MonthTones; /** Your posts have been asked for fresh (usePostsChecked). */ checked: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  const d = days.things.get(day);
  const told = days.told(d);
  const date = <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.small}>{dayName(day, today)}</Text>;
  const only = told.length === 1 && !d?.tags.length && !d?.waiting.length ? told[0] : undefined;
  const post = only?.posts.post;
  const picture = post ? pictureOf(post) : undefined;
  // A photo that would not load leaves the day as one without.
  const [failed, setFailed] = useState<string | null>(null);
  // Opened before your posts had come, so as a row: its photo, arriving, takes its small place at the row's end, and
  // nothing under it moves. The big one is there the next time the day is opened.
  const [asRow] = useState(!checked && !picture);

  if (only && post && picture && picture !== failed && !asRow) return <WithPhoto key={only.session.id} told={only} post={post} picture={picture} date={date} onFailed={() => setFailed(picture)} />;

  const rows: React.ReactElement[] = [
    ...told.map((t) => <SessionRow key={t.session.id} lead={lead && !!only} told={t} today={today} tones={tones} checked={checked} failed={failed} />),
    ...(d?.waiting ?? []).map((a) => <WaitingRow key={a.id} activity={a} tones={tones} />),
    ...(d?.tags ?? []).flatMap((t) => { const tagger = days.usersById.get(t.taggerId); return tagger ? [<TagRow key={t.id} tag={t} tagger={tagger} tones={tones} />] : []; }),
  ];
  return (
    <View style={styles.rows}>
      {date}
      {rows.length ? rows.map((row, i) => <React.Fragment key={row.key}>{i ? <View style={styles.line} /> : null}{row}</React.Fragment>) : (
        <View style={styles.item}>
          <View style={styles.grow}><Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.name, styles.muted]}>Nothing logged</Text></View>
          <GreenWord label="Log a session" spoken={`Log a session on ${dayName(day, today)}`} tones={tones} onPress={() => logOn(day)} />
        </View>
      )}
    </View>
  );
}

/** Taking a session off your log: held, or asked for through a screen reader's actions. */
function useRemove(s: PracticeSession) {
  const actions = useActions();
  const ask = () => confirm({ title: 'Remove this session?', message: 'It comes off your streak and totals.', confirmLabel: 'Remove', destructive: true, onConfirm: () => actions.deleteSession(s.id) });
  return { onLongPress: ask, accessibilityActions: [{ name: 'remove', label: 'Remove' }], onAccessibilityAction: ask } as const;
}

function WithPhoto({ told, post, picture, date, onFailed }: { told: Told; post: Post; picture: string; date: React.ReactNode; onFailed: () => void }) {
  const styles = useThemedStyles(styleDefinitions);
  const s = told.session;
  const remove = useRemove(s);
  const title = sessionTitle(s, told.who);
  const score = sessionScore(s);
  const sub = subOf(told);
  return (
    <View style={styles.day}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={[title, score, sub].filter(Boolean).join(', ')}
        onPress={() => openSession(told)}
        {...remove}
        style={({ pressed }) => [styles.words, pressed && styles.pressed]}
      >
        {date}
        <View style={styles.who}>
          <Text maxFontSizeMultiplier={TextScale.CARD} numberOfLines={3} style={styles.whoText}>{title}</Text>
          <Ionicons name="chevron-forward" size={16} color={colors.textFaint} />
        </View>
        {score ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.score}>{score}</Text> : null}
        <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.small, styles.where]}>{sub}</Text>
      </Pressable>
      <Pressable accessibilityRole="link" accessibilityLabel={`Your post, ${title}`} onPress={() => openPost(post, post.id)} style={({ pressed }) => [styles.picture, pressed && styles.shrink]}>
        <TileCover accessibilityIgnoresInvertColors uri={picture} contentFit="cover" contentPosition={PHOTO_SPOT} recyclingKey={picture} cachePolicy="memory-disk" onError={onFailed} style={StyleSheet.absoluteFill} />
      </Pressable>
    </View>
  );
}

/** A session on a day with more than one thing, or with no photo: what it was, how long and where, and the next step. */
function SessionRow({ told, today, tones, checked, failed, lead }: { lead: boolean; told: Told; today: string; tones: MonthTones; checked: boolean; failed: string | null }) {
  const styles = useThemedStyles(styleDefinitions);
  const s = told.session;
  const remove = useRemove(s);
  const title = sessionTitle(s, told.who);
  const sub = [sessionScore(s), subOf(told)].filter(Boolean).join(' · ');
  const face = lead ? told.people[0] : undefined;
  return (
    <View style={styles.item}>
      {face ? <FaceLink userId={face.id} name={face.name}><Avatar name={face.name} seed={face.avatarSeed} uri={face.avatarUrl} size={44} /></FaceLink> : null}
      <Pressable accessibilityRole="button" accessibilityLabel={`${title}, ${sub}`} onPress={() => openSession(told)} {...remove} style={({ pressed }) => [styles.grow, pressed && styles.pressed]}>
        <Text maxFontSizeMultiplier={TextScale.CARD} numberOfLines={3} style={[styles.name, lead && styles.lead, lead && { color: tones.link }]}>{title}</Text>
        <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.small, styles.sub]}>{sub}</Text>
      </Pressable>
      <NextStep told={told} title={title} today={today} tones={tones} checked={checked} failed={failed} />
    </View>
  );
}

/**
 * What a session is waiting for. Posted: its photo, or the word, either way the post. Not posted, and recent enough
 * to be (the two weeks Your sessions and New post allow): Post it; one that logged itself and was shown to friends
 * without a photo asks for one, which opens the same page its "Tennis logged" alert does.
 */
function NextStep({ told, title, today, tones, checked, failed }: { told: Told; title: string; today: string; tones: MonthTones; checked: boolean; failed: string | null }) {
  const styles = useThemedStyles(styleDefinitions);
  const { session: s, activity, posts: { post, auto } } = told;
  if (post) {
    const picture = pictureOf(post);
    const open = () => openPost(post, post.id);
    if (picture && picture !== failed) {
      return (
        <Pressable accessibilityRole="link" accessibilityLabel={`Your post, ${title}`} hitSlop={2} onPress={open} style={({ pressed }) => [styles.thumb, pressed && styles.shrink]}>
          <TileCover accessibilityIgnoresInvertColors uri={picture} contentFit="cover" contentPosition={PHOTO_SPOT} recyclingKey={picture} cachePolicy="memory-disk" style={StyleSheet.absoluteFill} />
        </Pressable>
      );
    }
    return (
      <Pressable accessibilityRole="link" accessibilityLabel={`Posted. Open your post, ${title}`} onPress={open} style={({ pressed }) => [styles.word, pressed && styles.pressed]}>
        <Text maxFontSizeMultiplier={TextScale.TITLE} style={[styles.wordText, styles.muted]}>Posted</Text>
      </Pressable>
    );
  }
  if (!checked || s.day < addDays(today, -ATTACH_DAYS)) return null;
  const label = s.autoLogged && auto && !auto.autoHeld ? 'Add a photo' : 'Post it';
  return <GreenWord label={label} spoken={`${label}: ${title}`} tones={tones} onPress={() => router.push({ pathname: '/compose', params: activity ? { activity: activity.id } : { session: s.id } })} />;
}

/** What a tracker picked up and nobody has logged. */
function WaitingRow({ activity: a, tones }: { activity: DetectedActivity; tones: MonthTones }) {
  const styles = useThemedStyles(styleDefinitions);
  const title = waitingTitle(a);
  const sub = [shortLength(a.minutes), isTennisActivity(a) ? null : formatDistance(a.distanceM), sourceWord(a)].filter(Boolean).join(' · ');
  const log = () => router.push({ pathname: '/compose', params: { activity: a.id } });
  return (
    <View style={styles.item}>
      <Pressable accessibilityRole="button" accessibilityLabel={`${title}, ${sub}. Not logged yet`} onPress={log} style={({ pressed }) => [styles.grow, pressed && styles.pressed]}>
        <Text maxFontSizeMultiplier={TextScale.CARD} numberOfLines={2} style={styles.name}>{title}</Text>
        <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.small, styles.sub]}>{sub}</Text>
      </Pressable>
      <GreenWord label="Log it" spoken={`Log it: ${title}`} tones={tones} onPress={log} />
    </View>
  );
}

/** Someone tagged you: Accept or the cross, here; the words open the tag's own sheet. */
function TagRow({ tag, tagger, tones }: { tag: SessionTag; tagger: User; tones: MonthTones }) {
  const styles = useThemedStyles(styleDefinitions);
  const actions = useActions();
  // With larger text the two buttons go under the words, so neither is squeezed.
  const large = useLargeText();
  const [busy, setBusy] = useState<'accept' | 'decline' | null>(null);
  const first = firstName(tagger.name);
  const sub = `${yourResult(tag)} · ${shortLength(tag.minutes)}`;
  const answer = async (accept: boolean) => {
    if (busy) return;
    setBusy(accept ? 'accept' : 'decline');
    try {
      await actions.respondSessionTag(tag.id, accept);
      showToast(accept ? { title: 'Tag accepted', body: 'It’s in your sessions too.', icon: 'checkmark-circle-outline' } : { title: 'Tag declined', body: 'Your name stays off their posts.', icon: 'close-circle-outline' });
    } catch (e) {
      showToast({ title: 'That didn’t go through', body: e instanceof Error ? e.message : undefined, icon: 'alert-circle-outline' });
      setBusy(null);
    }
  };
  return (
    <View style={[styles.item, large && styles.itemLarge]}>
      <Pressable accessibilityRole="button" accessibilityLabel={`${tagger.name} tagged you. ${sub}. Open`} onPress={() => router.push({ pathname: '/session-tag', params: { tag: tag.id } })} style={({ pressed }) => [styles.tagged, large && styles.taggedLarge, pressed && styles.pressed]}>
        {/* The face opens who tagged you; the rest of the row still opens the tag (owner, Dec 19: "Anytime your click on someone's pfp it should take u to their profiel"). */}
        <FaceLink userId={tagger.id} name={tagger.name}><Avatar name={tagger.name} seed={tagger.avatarSeed} uri={tagger.avatarUrl} size={36} /></FaceLink>
        <View style={styles.grow}>
          <Text maxFontSizeMultiplier={TextScale.CARD} numberOfLines={3} style={styles.name}>{first} tagged you</Text>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.small, styles.sub]}>{sub}</Text>
        </View>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={`Accept ${first}’s tag`} accessibilityState={{ busy: busy === 'accept' }} disabled={!!busy} hitSlop={6} onPress={() => { void answer(true); }} style={({ pressed }) => [styles.accept, large && styles.acceptLarge, pressed && styles.shrink]}>
        {busy === 'accept' ? <ActivityIndicator size="small" color={colors.textMuted} /> : <Text maxFontSizeMultiplier={TextScale.TITLE} style={[styles.wordText, { color: tones.linkOnField }]}>Accept</Text>}
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={`Decline ${first}’s tag`} accessibilityState={{ busy: busy === 'decline' }} disabled={!!busy} hitSlop={{ top: 6, bottom: 6, left: 4, right: 8 }} onPress={() => { void answer(false); }} style={({ pressed }) => [styles.decline, pressed && styles.shrink]}>
        {busy === 'decline' ? <ActivityIndicator size="small" color={colors.textMuted} /> : <Ionicons name="close" size={18} color={colors.textMuted} />}
      </Pressable>
    </View>
  );
}

/** The one next step on a row, as a word in the court's colour. */
export function GreenWord({ label, spoken, tones, onPress }: { label: string; spoken: string; tones: MonthTones; onPress: () => void }) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={spoken} hitSlop={{ right: 12 }} onPress={onPress} style={({ pressed }) => [styles.word, pressed && styles.pressed]}>
      <Text maxFontSizeMultiplier={TextScale.TITLE} style={[styles.wordText, { color: tones.link }]}>{label}</Text>
    </Pressable>
  );
}

const styleDefinitions = StyleSheet.create({
  pressed: { opacity: PRESS_DIM },
  shrink: { transform: [{ scale: PRESS_SHRINK }] },
  grow: { flex: 1, minWidth: 0 },
  muted: { color: colors.textMuted },
  small: { ...typography.small, lineHeight: 18, color: colors.textMuted },
  // One session and its photo.
  day: { flexDirection: 'row', gap: 14, paddingVertical: 15, minHeight: 150 },
  words: { flex: 1, minWidth: 0, justifyContent: 'center' },
  who: { flexDirection: 'row', alignItems: 'center', gap: 2, marginTop: 4 },
  whoText: { ...font('600'), fontSize: 17, lineHeight: 22, letterSpacing: -0.2, color: colors.text, flexShrink: 1 },
  score: { fontSize: 17, lineHeight: 22, color: colors.text, marginTop: 2, fontVariant: ['tabular-nums'] },
  where: { marginTop: 8 },
  picture: { width: 120, height: 120, borderRadius: 12, borderCurve: 'continuous', overflow: 'hidden', backgroundColor: colors.surfaceAlt },
  // Anything else: a row each.
  rows: { paddingTop: 15 },
  line: { height: StyleSheet.hairlineWidth, marginBottom: -StyleSheet.hairlineWidth, backgroundColor: colors.border },
  item: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 58, paddingVertical: 8 },
  name: { ...font('500'), fontSize: 16, lineHeight: 21, letterSpacing: -0.1, color: colors.text },
  lead: { ...font('600'), fontSize: 21, lineHeight: 26, letterSpacing: -0.4 },
  sub: { marginTop: 1 },
  tagged: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 12 },
  itemLarge: { flexWrap: 'wrap', rowGap: 10 },
  taggedLarge: { flex: 0, flexBasis: '100%' },
  acceptLarge: { marginLeft: 48 },
  word: { minHeight: 44, justifyContent: 'center', paddingLeft: 12, marginVertical: -8 },
  wordText: { ...font('600'), fontSize: 15, lineHeight: 20, letterSpacing: -0.1 },
  thumb: { width: 40, height: 40, borderRadius: 8, borderCurve: 'continuous', overflow: 'hidden', backgroundColor: colors.surfaceAlt },
  accept: { minHeight: 32, minWidth: 79, paddingHorizontal: 14, borderRadius: 16, backgroundColor: colors.surfaceAlt, alignItems: 'center', justifyContent: 'center' },
  decline: { width: 32, height: 32, borderRadius: 16, backgroundColor: colors.surfaceAlt, alignItems: 'center', justifyContent: 'center', marginLeft: -4 },
});
