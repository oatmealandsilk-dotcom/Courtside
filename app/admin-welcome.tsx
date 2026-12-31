import { useThemedStyles } from '@/theme/ThemeProvider';
import { Press } from '@/components/Press';
import { plainList } from '@/components/plain/settingsCard';
import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';

import { AdminsOnly } from '@/components/AdminsOnly';
import { TileCover } from '@/components/TileCover';
import { FollowPill } from '@/components/FollowPill';
import { EmptyState, Avatar, Screen } from '@/components/ui';
import { FaceLink } from '@/components/FaceLink';
import { CourtSpinner } from '@/components/CourtSpinner';
import type { Post } from '@/data/types';
import { remote, type ComebackWeek, type FirstDayStats, type FirstMove, type NewPlayer } from '@/data/remote';
import { isSupabaseConfigured } from '@/lib/supabase';
import { goBack, useStillInFront } from '@/lib/goBack';
import { relativeAgo, relativeTime } from '@/lib/format';
import { PaneFade } from '@/components/PickEase';
import { show as showToast } from '@/lib/toast';
import { confirmUnfollow } from '@/lib/confirm';
import { tileCropLayer } from '@/lib/crop';
import { useApp } from '@/store/AppContext';
import { buttonShape, colors, radius, spacing, typography } from '@/theme';
import { corner, LESS_AI_ROUND2 } from '@/theme/look';

/**
 * Everyone who joined this week (Oct 20 sweep, R4: "Welcome every new
 * player, not just posters"; most new players never post), with Follow and,
 * for adults, Say hi. Then everyone's first post from the last month, newest
 * first, and whether you have said hello yet. A comment from the founder on
 * day one is the best thing that can happen to a new account.
 */
export default function AdminWelcome() {
  const styles = useThemedStyles(styleDefinitions);
  const { users, comments, currentUser, currentUserId, actions } = useApp();
  const [posts, setPosts] = useState<Post[] | null>(null);
  // First posts that didn't come say so, with Try again, never "No first posts yet".
  const [failed, setFailed] = useState(false);
  const [stats, setStats] = useState<FirstDayStats | null>(null);
  const [weeks, setWeeks] = useState<ComebackWeek[] | null>(null);
  // The list with how many days it is of, so its heading is always its own.
  const [joined, setJoined] = useState<{ days: number; players: NewPlayer[] } | null>(null);
  // This week by default; one tap asks for the last 30 days.
  const [asked, setAsked] = useState({ days: 7 });
  const load = useCallback(async () => {
    const [got, numbers, comeback, fresh] = await Promise.all([
      actions.loadFirstPosts(),
      actions.loadFirstDayStats(),
      // The demo has no app opens to count.
      isSupabaseConfigured ? remote.fetchComebackWeeks().catch(() => null) : Promise.resolve(null),
      actions.loadNewPlayers(asked.days),
    ]);
    // A first post an admin took down (migration 108) needs no welcome.
    if (got) setPosts(got.filter((p) => !p.removed));
    setFailed(!got);
    setStats(numbers);
    setWeeks(comeback);
    if (fresh) setJoined({ days: asked.days, players: fresh });
    else showToast({ title: 'Couldn’t load new players', body: 'Check your connection and try again.', icon: 'alert-circle-outline' });
  }, [actions, asked]);
  const isAdmin = !!currentUser?.isAdmin;
  useEffect(() => { if (isAdmin) void load(); }, [isAdmin, load]);

  if (!isAdmin) {
    return <AdminsOnly title="Welcome new players" />;
  }

  const welcomed = (post: Post) => comments.some((c) => c.postId === post.id && c.authorId === currentUserId);
  const waiting = posts?.filter((p) => !welcomed(p)).length ?? 0;

  return (
    <Screen title="Welcome new players" compactTitle onBack={() => goBack()} onRefresh={load}>
      <Text style={styles.lead}>
        {posts === null || !posts.length ? '' : waiting ? `${waiting} new ${waiting === 1 ? 'player has' : 'players have'} posted for the first time, and you haven’t said hi yet. ` : 'Everyone has been welcomed. '}Saying hi on someone’s first day is the best way to get them to come back.
      </Text>
      {stats ? <Numbers stats={stats} /> : null}
      {weeks?.length ? <Comebacks weeks={weeks} /> : null}
      {joined ? <NewThisWeek players={joined.players} longer={joined.days > 7} onLonger={() => setAsked({ days: joined.days > 7 ? 7 : 30 })} /> : null}
      {posts !== null ? <Text accessibilityRole="header" style={[styles.heading, styles.headingAlone]}>First posts</Text> : null}
      {posts === null && failed ? (
        <EmptyState icon="cloud-offline-outline" title="Couldn’t load first posts" body="Check your connection and try again." action={{ label: 'Try again', onPress: () => { setFailed(false); void load(); } }} />
      ) : posts === null ? (
        <View style={styles.loading}><CourtSpinner size={28} /></View>
      ) : !posts.length ? (
        <EmptyState icon="people-outline" title="No first posts yet" body="When a new player posts for the first time, it shows up here." />
      ) : (
        <View style={styles.card}>
          {posts.map((post, index) => {
            const author = users.find((u) => u.id === post.authorId);
            const done = welcomed(post);
            const picture = post.thumbnailUrl ?? post.imageUrl;
            return (
              <Pressable key={post.id} accessibilityRole="link" accessibilityLabel={`${author?.name ?? 'A new player'}'s first post`} onPress={() => router.push(`/post/${post.id}`)} style={({ pressed }) => [styles.row, index > 0 && styles.rowLine, pressed && { backgroundColor: colors.surfaceAlt }]}>
                {/* The picture opens the new player; the rest of the row still opens their first post (owner, Dec 19: "Anytime your click on someone's pfp it should take u to their profiel"). */}
                <FaceLink userId={post.authorId} name={author?.name}><Avatar name={author?.name ?? '?'} seed={author?.avatarSeed ?? post.authorId} size={44} /></FaceLink>
                <View style={styles.words}>
                  <Text style={styles.name} numberOfLines={1}>{author?.name ?? 'New player'}</Text>
                  <Text style={styles.meta} numberOfLines={1}>{[author?.handle ? `@${author.handle}` : null, author?.location?.split(',')[0] || null, relativeTime(post.createdAt)].filter(Boolean).join(' · ')}</Text>
                  {post.body ? <Text style={styles.body} numberOfLines={1}>{post.body}</Text> : null}
                </View>
                {picture ? <View style={styles.thumb}><TileCover accessibilityIgnoresInvertColors uri={picture} style={tileCropLayer(post, 40 / 50)} /></View> : null}
                {done ? (
                  <View style={styles.done}><Ionicons name="checkmark" size={14} color={colors.brand} /><Text style={styles.doneText}>Said hi</Text></View>
                ) : (
                  <Press accessibilityRole="button" accessibilityLabel={`Say hi to ${author?.name ?? 'them'}`} hitSlop={6} onPress={() => router.push({ pathname: '/comments', params: { kind: 'post', id: post.id } })} style={styles.hi}>
                    <Text style={styles.hiText}>Say hi</Text>
                  </Press>
                )}
              </Pressable>
            );
          })}
        </View>
      )}
    </Screen>
  );
}

/**
 * Everyone who joined lately, newest first, posted or not (Oct 20 sweep,
 * R4). Follow for everyone: a follow sends the usual "started following
 * you" alert. Say hi (a message you write yourself) only for adults: a teen,
 * or someone who gave no birthday, gets only the follow, per the teen rules
 * (no messages from people they do not follow). The message rules are
 * checked again before the chat opens.
 */
function NewThisWeek({ players, longer, onLonger }: { players: NewPlayer[]; longer: boolean; onLonger: () => void }) {
  const styles = useThemedStyles(styleDefinitions);
  const { users, followingIds, conversations, messages, currentUserId, actions } = useApp();
  const inFront = useStillInFront();
  // People you have already sent a message to one-to-one.
  const messaged = new Set<string>();
  for (const c of conversations) {
    if (c.isGroup || c.participantIds.length !== 2 || !currentUserId) continue;
    const other = c.participantIds.find((id) => id !== currentUserId);
    if (other && messages.some((m) => m.conversationId === c.id && m.senderId === currentUserId)) messaged.add(other);
  }
  const shown = players.flatMap((p) => { const user = users.find((u) => u.id === p.id); return user ? [{ ...p, user }] : []; });
  const waiting = shown.filter((p) => !followingIds.includes(p.id)).length;
  const follow = (id: string) => {
    const who = users.find((u) => u.id === id);
    if (who && followingIds.includes(id)) confirmUnfollow(who, () => actions.toggleFollow(id));
    else actions.toggleFollow(id);
  };
  const sayHi = async (id: string) => {
    const lock = await actions.messageLock(id);
    // Gone on to another page meanwhile: no chat opens over it.
    if (!inFront()) return;
    if (lock) { showToast({ title: lock, icon: 'lock-closed-outline', long: true }); return; }
    router.push(`/messages/${actions.openConversationWith(id)}`);
  };
  return (
    <View style={styles.joined}>
      <Text accessibilityRole="header" style={styles.heading}>{longer ? 'Joined in the last 30 days' : 'Joined this week'}</Text>
      <Text style={styles.sub}>
        {!shown.length ? 'Nobody new yet.' : `${shown.length} new ${shown.length === 1 ? 'player' : 'players'}${!waiting ? '' : waiting < shown.length ? `, ${waiting} you don’t follow yet` : shown.length === 1 ? ' you don’t follow yet' : ', none you follow yet'}. A follow on day one brings people back. Say hi is for adults only; teens and players with no birthday get a follow.`}
      </Text>
      {shown.length ? (
        <PaneFade of={longer ? 'month' : 'week'} style={styles.card}>
          {shown.map(({ user, joinedAt, adult, posted }, index) => (
            <Pressable key={user.id} accessibilityRole="link" accessibilityLabel={`${user.name}, open profile`} onPress={() => router.push(`/user/${user.id}`)} style={({ pressed }) => [styles.row, index > 0 && styles.rowLine, pressed && { backgroundColor: colors.surfaceAlt }]}>
              <Avatar name={user.name} seed={user.avatarSeed} uri={user.avatarUrl} size={44} />
              <View style={styles.words}>
                <Text style={styles.name} numberOfLines={1}>{user.name}</Text>
                <Text style={styles.meta} numberOfLines={1}>{[`@${user.handle}`, user.location.split(',')[0] || null].filter(Boolean).join(' · ')}</Text>
                <Text style={styles.body} numberOfLines={1}>{posted ? `Joined ${relativeAgo(joinedAt)} · posted` : `Joined ${relativeAgo(joinedAt)}`}</Text>
              </View>
              <View style={styles.buttons}>
                <FollowPill small soft={LESS_AI_ROUND2} following={followingIds.includes(user.id)} userId={user.id} onPress={() => follow(user.id)} name={user.name.split(' ')[0]} />
                {!adult ? (
                  // A teen, or no birthday on file: no message from someone they do not follow (teen rules).
                  <Text style={styles.teen} accessibilityLabel="Follow only: teen rules">Follow only</Text>
                ) : messaged.has(user.id) ? (
                  <View style={[styles.done, styles.under]}><Ionicons name="checkmark" size={14} color={colors.brand} /><Text style={styles.doneText}>Said hi</Text></View>
                ) : (
                  <Press accessibilityRole="button" accessibilityLabel={`Say hi to ${user.name} in a message`} hitSlop={8} onPress={() => { void sayHi(user.id); }} style={styles.hi}>
                    <Text style={styles.hiText}>Say hi</Text>
                  </Press>
                )}
              </View>
            </Pressable>
          ))}
        </PaneFade>
      ) : null}
      <Press accessibilityRole="button" onPress={onLonger} hitSlop={13} style={styles.longer}>
        <Text style={styles.longerText}>{longer ? 'Just this week' : 'Show the last 30 days'}</Text>
      </Press>
    </View>
  );
}

const pct = (part: number, whole: number) => (whole ? `${Math.round((part / whole) * 100)}%` : '—');

/** Each first move, as the Picked line names it. */
const PICK_LABEL: Record<FirstMove, string> = { invite: 'Shared their link', follow: 'Followed someone', find: 'Found a friend', post: 'Posted', instant: 'Posted an Instant', answer: 'Answered', ask: 'Asked', later: 'Skipped',
  hits: 'Find someone to hit with', people: 'Meet tennis people', talk: 'Tips and talking tennis', memories: 'Keep memories', look: 'Just looking around' };

/** What counts as doing something on day one. */
const DID_LABEL = { hit: 'Hits', follow: 'Follows', vote: 'Votes', message: 'Messages', log: 'Logged a session', post: 'Posts and answers' };

/**
 * Whether the first-move step works. Day one: what share of new players
 * do something within a day of joining (post, answer or ask; since migration 292 also a hit, follow, vote, message or log). Week two: of players old
 * enough to tell, how often those who moved came back, against those who
 * did not. If movers come back more, push the step harder; if people stop
 * at it, soften it.
 */
function Numbers({ stats }: { stats: FirstDayStats }) {
  const styles = useThemedStyles(styleDefinitions);
  const others = stats.cohort - stats.movers;
  // The first-move page's new moves (invite, follow, find) come with migration 133; before it they are not in the numbers at all.
  const picks = (['invite', 'follow', 'find', 'post', 'instant', 'answer', 'ask', 'later'] as const).filter((k) => (stats.picked[k] ?? 0) > 0);
  // What brings them here (features/dayOne, migration 292): of those who answered, most picked first.
  const came = (['hits', 'people', 'talk', 'memories', 'look'] as const).filter((k) => (stats.picked[k] ?? 0) > 0).sort((a, b) => stats.picked[b] - stats.picked[a]);
  const did = (Object.keys(DID_LABEL) as (keyof typeof DID_LABEL)[]).filter((k) => (stats.did?.[k] ?? 0) > 0).sort((a, b) => (stats.did?.[b] ?? 0) - (stats.did?.[a] ?? 0));
  return (
    <View style={styles.numbers}>
      <View style={styles.numRow}>
        <View style={styles.num}><Text style={styles.numValue}>{pct(stats.moved30, stats.new30)}</Text><Text style={styles.numLabel}>did something on their first day</Text><Text style={styles.numFoot}>{stats.moved30} of {stats.new30} new players, last 30 days</Text></View>
        <View style={styles.num}><Text style={styles.numValue}>{pct(stats.moversBack, stats.movers)} <Text style={styles.numVs}>vs {pct(stats.othersBack, others)}</Text></Text><Text style={styles.numLabel}>came back a week later if they did something on day one (vs if they didn’t)</Text><Text style={styles.numFoot}>{stats.cohort ? `Out of ${stats.cohort} players who joined 2+ weeks ago` : 'Needs players who joined 2+ weeks ago'}</Text></View>
      </View>
      {did.length ? <Text style={styles.picks}>On day one: {did.map((k) => `${DID_LABEL[k]} ${stats.did?.[k]}`).join(' · ')}</Text> : null}
      {came.length ? <Text style={styles.picks}>What brings them here: {came.map((k) => `${PICK_LABEL[k]} ${stats.picked[k]}`).join(' · ')}</Text> : null}
      {picks.length ? <Text style={styles.picks}>Their first step: {picks.map((k) => `${PICK_LABEL[k]} ${stats.picked[k] ?? 0}`).join(' · ')}</Text> : null}
    </View>
  );
}

/** "Oct 12" for a week's Sunday (YYYY-MM-DD), read as that date wherever the phone is. */
const weekName = (week: string) => new Date(`${week}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });

/**
 * Of the players who joined each week, how many opened the app again the
 * next day and a week later. Any open counts (the map, Discussions, a chat),
 * not only the Feed. A week whose next day, or week later, has not come yet
 * shows a dash.
 */
function Comebacks({ weeks }: { weeks: ComebackWeek[] }) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <View style={styles.weeks}>
      <Text style={styles.numLabel}>Came back, by the week they joined (any open of the app)</Text>
      <View style={styles.weekRow}>
        <Text style={[styles.weekCell, styles.weekHead, styles.weekFirst]}>Joined</Text>
        <Text style={[styles.weekCell, styles.weekHead]}>Players</Text>
        <Text style={[styles.weekCell, styles.weekHead]}>Next day</Text>
        <Text style={[styles.weekCell, styles.weekHead]}>A week later</Text>
      </View>
      {weeks.map((w) => (
        <View key={w.week} style={styles.weekRow}>
          <Text style={[styles.weekCell, styles.weekFirst]}>Week of {weekName(w.week)}</Text>
          <Text style={styles.weekCell}>{w.joined}</Text>
          <Text style={styles.weekCell}>{w.day1Of ? `${pct(w.day1Back, w.day1Of)} (${w.day1Back})` : '—'}</Text>
          <Text style={styles.weekCell}>{w.day7Of ? `${pct(w.day7Back, w.day7Of)} (${w.day7Back})` : '—'}</Text>
        </View>
      ))}
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  // The same card as `num`, as tall as its rows.
  weeks: { gap: spacing.xs, marginBottom: spacing.lg, padding: spacing.md, borderRadius: corner(16), backgroundColor: colors.surface },
  weekRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  weekCell: { ...typography.small, color: colors.text, flex: 1, textAlign: 'right', fontVariant: ['tabular-nums'] },
  weekFirst: { flex: 1.6, textAlign: 'left' },
  weekHead: { ...typography.caption, letterSpacing: 0, color: colors.textFaint },
  lead: { ...typography.small, color: colors.textMuted, lineHeight: 20, paddingBottom: spacing.lg },
  loading: { paddingVertical: spacing.xxl, alignItems: 'center' },
  numbers: { gap: spacing.sm, marginBottom: spacing.lg },
  numRow: { flexDirection: 'row', gap: spacing.sm },
  num: { flex: 1, gap: 2, padding: spacing.md, borderRadius: corner(16), backgroundColor: colors.surface },
  numValue: { ...typography.title, color: colors.text, fontVariant: ['tabular-nums'] },
  numVs: { ...typography.body, color: colors.textMuted },
  numLabel: { ...typography.small, color: colors.textMuted, lineHeight: 18 },
  numFoot: { ...typography.caption, letterSpacing: 0, color: colors.textFaint, marginTop: 2 },
  picks: { ...typography.small, color: colors.textMuted },
  card: plainList,
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
  rowLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  // minWidth 0 so a long name truncates instead of pushing Say hi off the row.
  words: { flex: 1, gap: 1, minWidth: 0 },
  name: { ...typography.bodyStrong, color: colors.text },
  meta: { ...typography.small, color: colors.textMuted },
  body: { ...typography.small, color: colors.textFaint },
  thumb: { width: 40, height: 50, borderRadius: radius.sm, overflow: 'hidden', backgroundColor: colors.surfaceAlt },
  // Dec 22 polish: the section heads, their lines and the 30-days link sat 4pt in from the page's own edge (the lead above
  // them has none), so nothing lined up; they start on the same edge now. Heads take the Heading style, as Invites' do,
  // and a section break is 24pt.
  joined: { marginBottom: spacing.xl },
  heading: { ...typography.heading, color: colors.text, paddingBottom: spacing.xs },
  headingAlone: { paddingBottom: spacing.sm },
  sub: { ...typography.small, color: colors.textMuted, lineHeight: 19, paddingBottom: spacing.md },
  // Follow, then Say hi under it, the same shape and width: one column of buttons, its words centred.
  buttons: { alignItems: 'stretch', gap: 6 },
  under: { justifyContent: 'center', minHeight: 28 },
  teen: { ...typography.caption, letterSpacing: 0, color: colors.textFaint, height: 28, lineHeight: 28, textAlign: 'center' },
  longer: { alignSelf: 'flex-start', paddingTop: spacing.sm },
  longerText: { ...typography.smallStrong, color: colors.brand },
  hi: { minHeight: buttonShape.smallHeight, paddingHorizontal: 14, borderRadius: buttonShape.smallRadius, ...buttonShape.curve, backgroundColor: colors.surfaceAlt, alignItems: 'center', justifyContent: 'center' },
  hiText: { ...typography.smallStrong, color: colors.text },
  done: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  doneText: { ...typography.smallStrong, color: colors.brand },
});
