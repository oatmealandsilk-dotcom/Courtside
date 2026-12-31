import React, { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';

import { HitCard } from '@/components/HitCard';
import { StillComing } from '@/components/StillComing';
import { Avatar } from '@/components/ui';
import type { HitRequest, ID, User } from '@/data/types';
import { anytimeOn, dayMoment, isAnytime } from '@/features/hits/anytime';
import { EVERYONE_FRIENDS_LINE, spotsFor } from '@/features/hits/audience';
import { clocksDiffer } from '@/features/hits/courtClock';
import { flexiblePlace, hitArea, isFlexibleHit } from '@/features/hits/flexible';
import { hitTime } from '@/features/hits/format';
import { NEAR_HIT_MILES, canSeeHitAt, hitSpot, openHits } from '@/features/hits/visible';
import { forced } from '@/features/noBoxes/demoForce';
import { notKnownAdult } from '@/features/players/age';
import { milesBetween } from '@/features/players/geo';
import { useMyCity } from '@/features/players/useMyCity';
import { hitShareText } from '@/features/share/shareText';
import { shareLink } from '@/lib/shareLink';
import { shareOutside } from '@/lib/shareOutside';
import { show as showToast } from '@/lib/toast';
import { useStillLoading } from '@/lib/useStillLoading';
import { useApp } from '@/store/AppContext';
import { colors, spacing, typography } from '@/theme';
import { TextScale } from '@/theme/textScale';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { DayOnePage, DayPicker, DoneMark, LinePill, daysToPick, inWords, type PathProps } from './DayOnePage';

/** How many hits are offered: a choice, not a list. The rest are on the map. */
const MOST = 2;

/** At their level: the hit asks for none, or for one that takes in theirs, on the same scale. */
function fits(hit: HitRequest, me: User, author: User | undefined): boolean {
  if (hit.levelMin === undefined && hit.levelMax === undefined) return true;
  const rating = me.profile?.rating;
  if (!rating || author?.profile?.skillSystem !== me.profile.skillSystem) return false;
  return (hit.levelMin === undefined || rating >= hit.levelMin) && (hit.levelMax === undefined || rating <= hit.levelMax);
}

/**
 * The open hits offered to someone new: near them and at their level, or, not known to be an adult, only their friends'.
 * `offered` is null while they are looked for; `inHit` is the one just joined.
 */
export function useNearHits() {
  const { currentUser, currentUserId, users, hitRequests, conversations, blockedIds, blockedMeIds, mutedIds, followingIds, followEdges, feedGroups, seeing } = useApp();
  const loading = useStillLoading();
  const { city, pending } = useMyCity(currentUser);
  const teen = !currentUser || notKnownAdult(currentUser);
  const found = useMemo(() => {
    if (!currentUser || !currentUserId || loading || pending) return null;
    if (forced('day-one-quiet')) return [];
    const usersById = new Map(users.map((u) => [u.id, u]));
    const friends = new Set(followEdges.filter((e) => e.followingId === currentUserId && followingIds.includes(e.followerId)).map((e) => e.followerId));
    return openHits(hitRequests, { blockedIds: [...blockedIds, ...blockedMeIds], mutedIds })
      // One kept to a group (made on the website) is left out: which group isn't known here.
      .filter((h) => !h.groupOnly && h.authorId !== currentUserId && !h.joinedIds.includes(currentUserId) && spotsFor(h, currentUserId) > 0 && Date.parse(h.startsAt) > Date.now()
        && canSeeHitAt(h, { usersById, followingIds, currentUserId, seeing })
        && fits(h, currentUser, usersById.get(h.authorId)) && (!teen || friends.has(h.authorId)))
      .flatMap((h) => {
        const at = hitSpot(h) ?? hitArea(h);
        const miles = city && at ? milesBetween(city, at) : undefined;
        // A friend's hit is worth showing wherever it is; anyone else's only near.
        return teen || (miles !== undefined && miles <= NEAR_HIT_MILES) ? [{ id: h.id, miles }] : [];
      })
      .slice(0, MOST);
  }, [currentUser, currentUserId, loading, pending, users, hitRequests, blockedIds, blockedMeIds, mutedIds, followingIds, followEdges, feedGroups, seeing, teen, city]);
  // Settled once, so nothing moves under a finger, and one just joined stays where it is.
  const [offered, setOffered] = useState<{ id: ID; miles?: number }[] | null>(null);
  useEffect(() => { if (!offered && found) setOffered(found); }, [offered, found]);
  const hits = (offered ?? []).flatMap((o) => { const hit = hitRequests.find((h) => h.id === o.id && !h.cancelled); return hit ? [{ hit, miles: o.miles }] : []; });

  // In: once its chat is here too, so a join the server turned down never shows "You're in".
  const inHit = hits.find(({ hit }) => currentUserId && hit.joinedIds.includes(currentUserId) && !!hit.conversationId && conversations.some((c) => c.id === hit.conversationId))?.hit;
  return { offered, hits, inHit };
}

/**
 * "Find someone to hit with". Up to two open hits near them, at their level, each with its own I'm in (HitCard, the app's
 * own card and its own rules), and days to pick if neither suits. With none near: days straight away, each posted as an
 * Anytime hit with the court left open, then a link to send a friend.
 *
 * Someone not known to be an adult is offered only the hits of friends (they follow each other), never a stranger's, though
 * the server would refuse the join anyway; the days they pick are seen only by those same friends (migration 95), and
 * their town is not named on them.
 */
export function HitsPath({ onBack, onDone }: PathProps) {
  const styles = useThemedStyles(styleDefinitions);
  const { currentUser, actions } = useApp();
  const { city } = useMyCity(currentUser);
  const teen = !currentUser || notKnownAdult(currentUser);
  const town = (currentUser?.location ?? '').split(',')[0].trim();

  const { offered, hits, inHit } = useNearHits();

  const [days] = useState(() => daysToPick());
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [posted, setPosted] = useState<ID[]>([]);
  const going = useRef(false);
  const chosen = days.filter((d) => picked.includes(d.key));

  const post = async () => {
    if (going.current || !currentUser || !city || !chosen.length) return;
    going.current = true;
    setBusy(true);
    setError('');
    const rating = currentUser.profile?.rating;
    const step = currentUser.profile?.skillSystem === 'UTR' ? 1 : 0.5;
    const up: ID[] = [];
    try {
      for (const d of chosen) {
        const id = await actions.postHit({
          startsAt: anytimeOn(d.date).toISOString(), place: flexiblePlace(teen ? undefined : currentUser.location, city), format: 'hit', spots: 1,
          levelMin: rating ? Math.max(1, rating - step) : undefined,
          levelMax: rating ? Math.min(16.5, rating + step) : undefined,
        });
        if (id) up.push(id);
      }
    } catch (e) {
      if (!up.length) setError(e instanceof Error ? e.message : 'That didn’t go through. Try again.');
      else showToast({ title: 'Not every day went up', body: 'Add the others from the map.', icon: 'alert-circle-outline' });
    }
    going.current = false;
    setBusy(false);
    if (up.length) setPosted(up);
  };

  if (!offered) return <DayOnePage step="hits-wait" title="Hits near you" onBack={onBack}><StillComing /></DayOnePage>;
  if (inHit) return <JoinedHit hit={inHit} onDone={onDone} />;
  if (posted.length) return <DaysUp ids={posted} teen={teen} onDone={onDone} />;

  const toggle = (key: string) => { setError(''); setPicked((was) => (was.includes(key) ? was.filter((k) => k !== key) : [...was, key])); };
  const names = chosen.map((d) => d.top);
  const go = chosen.length ? { label: `I’m free ${chosen.length === 1 ? chosen[0].date.toLocaleDateString([], { weekday: 'long' }) : inWords(names)}`, onPress: () => { void post(); }, loading: busy } : undefined;
  const skip = { label: 'Skip', onPress: () => onDone(), disabled: busy };
  // No town to put a day in (skipped in sign-up, or not one we could place): the full form, where a court can be picked.
  const picker = city ? <DayPicker days={days} picked={picked} onToggle={toggle} /> : (
    <LinePill label="Schedule a hit" icon="calendar-outline" onPress={() => onDone(() => router.push('/hit-request/new'))} />
  );
  if (!hits.length) {
    return (
      <DayOnePage
        step="days" title="When could you hit?" onBack={busy ? undefined : onBack} note={error || undefined}
        lead={teen ? `Pick your days. ${EVERYONE_FRIENDS_LINE}` : `No open hits near ${town || 'you'} right now. Pick your days and players nearby can say they’re in.`}
        main={go ?? (city ? { label: 'Pick a day', onPress: () => undefined, disabled: true } : undefined)} quiet={skip}
      >
        {picker}
      </DayOnePage>
    );
  }
  return (
    <DayOnePage
      step="hits" onBack={busy ? undefined : onBack} main={go} quiet={skip} note={error || undefined}
      title={teen ? (hits.length === 1 ? 'A friend’s hit' : 'Your friends’ hits') : hits.length === 1 ? 'A hit near you' : 'Two hits near you'}
      lead={hits.length === 1 ? 'It has a spot at your level.' : 'Both have a spot at your level.'}
    >
      <View>
        {hits.map(({ hit, miles }) => <View key={hit.id} style={styles.row}><HitCard hit={hit} miles={miles} flat /></View>)}
      </View>
      <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.or}>{hits.length === 1 ? 'Doesn’t work? Pick a day you’re free.' : 'Neither works? Pick a day you’re free.'}</Text>
      {picker}
    </DayOnePage>
  );
}

export const weekday = (startsAt: string) => dayMoment(startsAt).toLocaleDateString([], { weekday: 'long' });

/** "today", "tomorrow", "Saturday". */
export function soonDay(startsAt: string): string {
  const day = dayMoment(startsAt).toDateString();
  const now = new Date();
  return day === now.toDateString() ? 'today' : day === new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).toDateString() ? 'tomorrow' : weekday(startsAt);
}

/** Right after I'm in: when and where, and a hello to send with one tap. */
export function JoinedHit({ hit, onDone }: { hit: HitRequest; onDone: PathProps['onDone'] }) {
  const styles = useThemedStyles(styleDefinitions);
  const { users, actions } = useApp();
  const [sent, setSent] = useState<string | null>(null);
  const author = users.find((u) => u.id === hit.authorId);
  const first = author?.name.split(' ')[0] ?? 'them';
  const day = soonDay(hit.startsAt);
  const chat = hit.conversationId;
  const say = (body: string) => {
    if (!chat || sent) return;
    setSent(body);
    // Not taken: the chips come back (the app has said why).
    void actions.sendMessage(chat, body).then((r) => { if (r) setSent(null); }, () => setSent(null));
  };
  const when = isAnytime(hit.startsAt) ? 'Any time' : `${hitTime(hit.startsAt)}${clocksDiffer(hit) ? ' your time' : ''}`;
  const where = isFlexibleHit(hit) ? 'court to be picked together' : `at ${hit.place.name}`;
  const hellos = ['Looking forward to it', 'Should I bring balls?', `First time here, see you ${day}`];
  return (
    <DayOnePage
      step="in" title={`You’re in for ${day}`} lead={isFlexibleHit(hit) ? `${when}, ${where}, with ${first}.` : `${when} ${where}, with ${first}.`}
      main={chat ? { label: 'Open the chat', onPress: () => onDone(() => router.push(`/messages/${chat}`)) } : { label: 'See the map', onPress: () => onDone() }}
      quiet={chat ? { label: 'See the map', onPress: () => onDone() } : undefined}
    >
      <DoneMark />
      {/* (Its chat can land a moment after the join.) */}
      {chat ? <>
      <View style={styles.hello}>
        <Avatar name={author?.name ?? ''} seed={author?.avatarSeed ?? hit.authorId} uri={author?.avatarUrl} size={44} />
        <View style={styles.helloWords}>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.strong}>Say hi to {first}</Text>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.small}>Tap one to send it to the hit’s chat</Text>
        </View>
      </View>
      <View style={styles.pills}>
        {hellos.map((h) => <LinePill key={h} label={h} done={sent === h} disabled={!!sent && sent !== h} onPress={() => say(h)} />)}
      </View>
      </> : null}
    </DayOnePage>
  );
}

/** The days are up: what happens next, and a link for someone they already know. */
function DaysUp({ ids, teen, onDone }: { ids: ID[]; teen: boolean; onDone: PathProps['onDone'] }) {
  const styles = useThemedStyles(styleDefinitions);
  const { hitRequests, currentUser, currentUserId } = useApp();
  const mine = ids.flatMap((id) => hitRequests.find((h) => h.id === id) ?? []);
  const names = mine.map((h) => weekday(h.startsAt));
  const send = async (hit: HitRequest) => {
    try {
      const said = await shareOutside(hitShareText(hit, currentUser ?? undefined, currentUserId), shareLink('hit-request', hit.id, currentUser?.handle));
      if (said) showToast({ title: said, icon: 'link-outline' });
    } catch { /* the share sheet failed: the page stays */ }
  };
  return (
    <DayOnePage
      step="days-up" title={names.length === 1 ? `${names[0]} is up` : `${inWords(names)} are up`}
      lead={teen ? `${EVERYONE_FRIENDS_LINE} We’ll tell you when someone’s in.` : `Players nearby can see ${names.length === 1 ? 'it' : 'them'}. We’ll tell you when someone’s in.`}
      main={{ label: 'See the map', onPress: () => onDone() }}
    >
      <DoneMark />
      <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.strong}>Know someone who plays?</Text>
      <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.small, styles.under]}>Send them the link. They tap I’m in and it’s set.</Text>
      <View style={styles.pills}>
        {mine.map((h) => <LinePill key={h.id} icon="paper-plane-outline" label={mine.length === 1 ? 'Send to a friend' : `Send ${weekday(h.startsAt)}`} onPress={() => { void send(h); }} />)}
      </View>
    </DayOnePage>
  );
}

const styleDefinitions = StyleSheet.create({
  row: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  or: { ...typography.bodyStrong, color: colors.text, marginTop: spacing.xl, marginBottom: spacing.md },
  hello: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingTop: spacing.lg, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  helloWords: { flex: 1, minWidth: 0, gap: 1 },
  strong: { ...typography.bodyStrong, color: colors.text },
  small: { ...typography.small, color: colors.textMuted },
  under: { marginTop: 2 },
  pills: { gap: spacing.md, marginTop: spacing.lg },
});
