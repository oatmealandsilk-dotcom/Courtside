import React, { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';

import { StillComing } from '@/components/StillComing';
import { HitDetailCard } from '@/components/HitDetailCard';
import { HitGlyph } from '@/components/HitGlyph';
import { HitPlayBar } from '@/components/hits/HitPlayBar';
import { LevelPill } from '@/components/LevelPill';
import { Avatar, EmptyState, Screen } from '@/components/ui';
import { FaceLink } from '@/components/FaceLink';
import type { HitRequest } from '@/data/types';
import { joinedCount, spotsFor } from '@/features/hits/audience';
import { hitWhenHere } from '@/features/hits/courtClock';
import { hitEnds } from '@/features/hits/nextHit';
import { usePassed } from '@/features/hits/useWhen';
import { openHits } from '@/features/hits/visible';
import { goBack } from '@/lib/goBack';
import { wayOn } from '@/lib/wayOn';
import { useStillLoading } from '@/lib/useStillLoading';
import { routeId } from '@/lib/routeId';
import { useApp } from '@/store/AppContext';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { colors, font, spacing, typography } from '@/theme';
import { publicRoute } from '@/features/share/publicRoute';
import { HitSeats, HitSeatsMenu } from '@/features/inspo/HitSeats';
import { CourtMapSnapshots } from '@/components/map/CourtMapThumb';
import { useSeatLook } from '@/features/inspo/seat';
import { shownName } from '@/features/people/shownName';

/** How long a hit that is not here is waited for before the page says it is over. */
const ASK_MS = 6_000;

/**
 * One hit on its own page, for a notification ("Mira is in for your hit") to
 * land on. Opened cold (a push for a hit this phone hasn't loaded yet), it
 * waits for the account's data before saying the hit is over. Under the card,
 * who's in by name (Oct 7, audit item 12): whoever posted it, then everyone
 * who joined, each opening their profile.
 *
 * A hit called off (migration 151) says so, by whom, and when and where it
 * was, with the way into its chat, where the line about it is and a new time
 * can be found. Called off, the hit leaves the app's lists, so who called it
 * off and when come from your note about it.
 */
function HitRequestPage() {
  const id = routeId(useLocalSearchParams<{ id?: string }>().id);
  const { hitRequests, myPastHits, notifications, messages, conversations, users, currentUserId, actions } = useApp();
  const stillLoading = useStillLoading();
  // Round 1 #6, off until the owner says yes (features/inspo/seat): the hit laid out with its seats.
  const seatLook = useSeatLook();
  // (One of yours from the last two days is kept once it has left the open list, for Finish hit and what became of it.)
  const found = hitRequests.find((h) => h.id === id) ?? myPastHits.find((h) => h.id === id);
  // Your own hit that you just called off on this phone: gone from the lists, but said as called off at once, by you.
  const mine = !found && id ? actions.calledOffHit(id) : undefined;
  // An alert can be about a hit posted since this phone last had the list (the app left open behind others): the list is
  // asked for once before saying the hit is over, and for no longer than ASK_MS.
  const [asked, setAsked] = useState<string | undefined>(undefined);
  const { refreshHits, recentHits } = actions;
  const asking = !found && !mine && !stillLoading && asked !== id;
  useEffect(() => {
    if (!asking) return undefined;
    let on = true;
    const done = () => { if (on) setAsked(id); };
    void Promise.all([refreshHits(), recentHits()]).then(done, done);
    const late = setTimeout(done, ASK_MS);
    return () => { on = false; clearTimeout(late); };
  }, [asking, id, refreshHits, recentHits]);
  const loading = stillLoading || asking;
  const hit = found && !found.cancelled ? found : undefined;
  // (Drawn again as it ends, on a page left open.)
  usePassed(hit ? hitEnds(hit) : undefined);
  // Played already, and nothing of yours (the app left open since before it): it says so, never "I'm in" for a day gone by.
  const over = !!hit && hit.authorId !== currentUserId && !hit.joinedIds.includes(currentUserId ?? '') && !openHits([hit], { blockedIds: [], mutedIds: [] }).length;
  const note = !found ? notifications.find((n) => n.kind === 'hit-called-off' && n.targetId === id && n.userId === currentUserId) : undefined;
  // Called off with this page open: the line in its chat can be here well before the alert about it is.
  const line = messages.find((m) => m.event?.type === 'called-off' && m.event.hitId === id);
  // The hit as this page last had it, for when and where it was once it is gone from the lists.
  const kept = useRef<HitRequest | undefined>(undefined);
  if (found) kept.current = found;
  const words = (h: HitRequest) => `${hitWhenHere(h)} · ${h.place.name}`;
  const calledOff = found?.cancelled
    ? { by: found.authorId, words: words(found) }
    : mine ? { by: mine.authorId, words: words(mine) }
    : note ? { by: note.actorId, words: note.preview ? note.preview.charAt(0).toUpperCase() + note.preview.slice(1) : undefined }
    : !found && line ? { by: line.senderId, words: kept.current && kept.current.id === id ? words(kept.current) : undefined } : null;
  const chatId = found?.conversationId ?? mine?.conversationId ?? line?.conversationId;
  const chat = chatId && conversations.some((c) => c.id === chatId) ? chatId : undefined;
  const byName = calledOff ? (calledOff.by === currentUserId ? 'You' : users.find((u) => u.id === calledOff.by)?.name.split(' ')[0] ?? 'The poster') : '';
  return (
    <View style={pageRoot.root}>
    {/* First, so everything else covers it, and outside the page's scroll, so it is always in the visible screen (a web
        view scrolled out of sight may never draw): where the seat look's small court map is drawn (a browser needs none). */}
    {seatLook ? <CourtMapSnapshots /> : null}
    <Screen title="Hit" compactTitle onBack={() => goBack('/discuss')} right={seatLook && hit ? <HitSeatsMenu hit={hit} /> : undefined}>
      {calledOff ? (
        <EmptyState glyph={<HitGlyph size={28} color={colors.textFaint} />} title={`${byName} called off this hit`} body={calledOff.words} action={chat ? { label: 'Open the chat', onPress: () => router.push(`/messages/${chat}`) } : undefined} />
      ) : hit && over ? (
        <EmptyState glyph={<HitGlyph size={28} color={colors.textFaint} />} title="This hit is over" body={words(hit)} action={wayOn.seeHits} />
      ) : hit && seatLook ? (
        <HitSeats hit={hit} />
      ) : hit ? (
        <View style={{ paddingTop: 4, gap: spacing.xl }}>
          <HitDetailCard hit={hit} />
          <HitPlayBar hit={hit} />
          <WhosIn hit={hit} />
        </View>
      ) : loading ? <StillComing /> : (
        // Over, called off, or only for others (invite only, or invited people first): this phone is told none of them apart, so it says none for sure.
        <EmptyState glyph={<HitGlyph size={28} color={colors.textFaint} />} title="This hit isn’t available" body="It’s over, it was called off, or it isn’t open to you." action={wayOn.seeHits} />
      )}
    </Screen>
    </View>
  );
}

/**
 * Who's in, as rows on hairlines: the poster, then each player in it. Only
 * the people this account is shown (joinedIds); anyone else in it (a teen
 * who joined, to someone they do not follow: hiddenJoins) is counted, never
 * named. Spots still open close the list.
 */
function WhosIn({ hit }: { hit: HitRequest }) {
  const styles = useThemedStyles(styleDefinitions);
  const { users, currentUserId, blockedIds, blockedMeIds } = useApp();
  const author = users.find((u) => u.id === hit.authorId);
  // Never someone blocked either way (Oct 27 audit #4; the server leaves them out too, migration 191): counted, not named.
  const joined = hit.joinedIds.filter((uid) => !blockedIds.includes(uid) && !blockedMeIds.includes(uid))
    .map((uid) => users.find((u) => u.id === uid)).filter((u): u is NonNullable<typeof u> => !!u);
  const total = joinedCount(hit);
  const unnamed = Math.max(0, total - joined.length);
  const left = spotsFor(hit, currentUserId);
  const rows = [...(author ? [{ user: author, role: 'Scheduled the hit' }] : []), ...joined.map((user) => ({ user, role: 'In' }))];
  if (!rows.length) return null;
  return (
    <View>
      <Text accessibilityRole="header" style={styles.title}>Who’s in</Text>
      {rows.map(({ user, role }, index) => {
        const you = user.id === currentUserId;
        return (
          <Pressable key={user.id} accessibilityRole={you ? undefined : 'link'} accessibilityLabel={you ? undefined : `${user.name}. Open profile`} disabled={you} onPress={() => router.push(`/user/${user.id}`)} style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}>
            {/* Anyone else's row opens them already; your own row is still, so only your picture goes to your Profile tab (owner, Dec 19: "Anytime your click on someone's pfp it should take u to their profiel"). */}
            <FaceLink userId={you ? user.id : undefined} name={user.name}><Avatar name={user.name} seed={user.avatarSeed} uri={user.avatarUrl} size={40} /></FaceLink>
            <View style={[styles.rowBody, index > 0 && styles.rowLine]}>
              <View style={styles.rowWords}>
                {/* The name with its level, the way Near you lists players: tennis context with the person. */}
                <View style={styles.nameRow}>
                  <Text style={styles.name} numberOfLines={1}>{you ? 'You' : shownName(user)}</Text>
                  <LevelPill profile={user.profile} userId={user.id} small />
                </View>
                {/* Every row two lines, so they line up: the poster's role, that a player joined, or that you're in
                    (their real name above is the only name, Dec 15: the @handle is on their profile). */}
                <Text style={styles.meta} numberOfLines={1}>{role !== 'In' ? role : you ? 'You’re in' : 'Joined'}</Text>
              </View>
              {you ? null : <Ionicons name="chevron-forward" size={16} color={colors.textFaint} />}
            </View>
          </Pressable>
        );
      })}
      {unnamed || left ? (
        <Text style={styles.foot}>
          {[unnamed ? `and ${unnamed} more ${unnamed === 1 ? 'player' : 'players'}` : null, left ? `${left} ${left === 1 ? 'spot' : 'spots'} still open` : null].filter(Boolean).join(' · ')}
        </Text>
      ) : null}
    </View>
  );
}

const pageRoot = StyleSheet.create({ root: { flex: 1 } });

const styleDefinitions = StyleSheet.create({
  title: { ...typography.heading, color: colors.text, marginBottom: spacing.xs },
  // Rows on hairlines, the line starting at the words.
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  rowPressed: { backgroundColor: colors.surfaceAlt },
  rowBody: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: 14 },
  rowLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  rowWords: { flex: 1, minWidth: 0, gap: 2 },
  // On a narrow phone the level goes under the name rather than cutting it ("Mira O…").
  nameRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 8, rowGap: 2 },
  name: { ...typography.body, ...font('500'), fontSize: 16, color: colors.text, flexShrink: 1 },
  meta: { ...typography.small, color: colors.textMuted },
  foot: { ...typography.small, color: colors.textMuted, paddingTop: spacing.sm },
});

// A link shared outside the app opens here for anyone; signed out, it shows the public look (see SharedPage).
export default publicRoute('hit-request', HitRequestPage);
