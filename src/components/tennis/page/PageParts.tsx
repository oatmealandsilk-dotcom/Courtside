import React, { useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';

import { LiveDot } from '@/components/LiveDot';
import { OfficialCheck } from '@/components/OfficialCheck';
import { TileCover } from '@/components/TileCover';
import { OpenRing } from '@/components/map/OpenRing';
import { SessionTile } from '@/components/session/SessionTile';
import { boxLook, cardLook, quietBox, type CardLook } from '@/components/session/SessionCard';
import { CardGround, Swatch, cleanEdgeLook, cleanGreenLook } from '@/components/tennis/PlayerCard';
import { Hairline } from '@/components/tennis/month/PlainRows';
import { useMonthTones } from '@/components/tennis/month/tones';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import type { Post, User } from '@/data/types';
import { useMessageReady } from '@/features/messages/useMessageReady';
import { askToHit, openCourt } from '@/features/players/courtLink';
import { tennisCardEdge, useOldTennisCard } from '@/features/players/makeover/tennisProfileLook';
import { playFacts } from '@/features/players/makeover/facts';
import { isOpenToHit, tillLabel } from '@/features/players/openToHit';
import { bagRows, coverOf, postWords, shownRating } from '@/features/players/page/pageFacts';
import { ratingBand } from '@/features/players/ratingScales';
import { cityOf, stripItems, styleWord, surfaceOf, surfaceWord, type StripItem } from '@/features/players/tennisProfile';
import { usePerWeek } from '@/features/players/usePerWeek';
import { openGridTile } from '@/features/posts/openTile';
import { confirmUnfollow } from '@/lib/confirm';
import { isChatOf, openOrReturn } from '@/lib/goBack';
import { show as showToast } from '@/lib/toast';
import { useApp } from '@/store/AppContext';
import { PRESS_DIM } from '@/theme/press';
import { useTheme, useThemedStyles } from '@/theme/ThemeProvider';
import { colors, font, spacing, typography } from '@/theme';
import { LESS_AI_ROUND2 } from '@/theme/look';
import { TextScale } from '@/theme/textScale';

/*
 * The pieces of the redrawn Tennis profile (features/players/page/tennisPageLook), shared by its two directions:
 * who they are, their level and numbers, the things to do (Follow, Message, Ask to hit; Log a session and Edit on
 * yours), how they play as a spec sheet, the bag, and their sessions as pictures. Every colour from the theme.
 */

/** The Profile tab's Tennis profile band, exactly as it is drawn there: the Sage on Clean, Night's own, a court's tint. */
export function useBandLook(): { look: CardLook; green: boolean } {
  const { theme } = useTheme();
  const old = useOldTennisCard();
  const green = old === 'green';
  const look = green ? (tennisCardEdge ? cleanEdgeLook() : cleanGreenLook()) : old === 'card' ? cardLook(theme) : LESS_AI_ROUND2 || quietBox(theme) ? boxLook(theme) : cardLook(theme);
  return { look, green };
}

/** Their face, ringed in green while they are open to hit (the map's Open Ring). */
export function Face({ user, size, open }: { user: User; size: number; open: boolean }) {
  const face = <Avatar name={user.name} seed={user.avatarSeed} uri={user.avatarUrl} size={size} ring={user.isCoach} />;
  return open ? <OpenRing open size={size} halo="small">{face}</OpenRing> : face;
}

/** "Open to hit till 10pm · within 10 mi", with the live dot; nothing while they are not. */
export function OpenLine({ user, ink }: { user: User; ink: string }) {
  const styles = useThemedStyles(styleDefinitions);
  const till = isOpenToHit(user) ? tillLabel(user.openToHitUntil) : null;
  if (!till) return null;
  const words = ['Open to hit', till, user.openToHitMiles ? `· within ${user.openToHitMiles} mi` : ''].filter(Boolean).join(' ');
  return (
    <View accessible accessibilityLabel={words} style={styles.openLine}>
      <LiveDot size={7} />
      <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.openText, { color: ink }]}>{words}</Text>
    </View>
  );
}

/** "@samhits · Los Angeles · Coach". */
export const fromLine = (user: User) => [`@${user.handle}`, user.location ? cityOf(user.location) : '', user.isCoach ? 'Coach' : ''].filter(Boolean).join(' · ');

/** The numbers the Profile tab's card leads with (record, hours, the streak or how often), the same three. */
export function useNumbers(user: User): StripItem[] {
  const week = usePerWeek(user);
  return stripItems(user, 3, week);
}

/* ------------------------------------------------------------------ A: the band ------------------------------------------------------------------ */

/**
 * A's top: the Profile tab's band carried onto the page, taller. The face and name, the level with its words (and
 * "Verified" once an admin has checked a rating above the line), how they play, the three numbers in thirds, and
 * whether they are open to hit.
 */
export function HeroBand({ user, mine }: { user: User; mine: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  const { look, green } = useBandLook();
  const items = useNumbers(user);
  const rating = shownRating(user, mine);
  const p = user.profile;
  const court = surfaceOf(p);
  const game = styleWord(p);
  const ratingInk = look.plain ? look.touch ?? colors.brand : look.figure;
  const band = rating && rating.system !== 'ITF' ? ratingBand(rating.system as 'NTRP' | 'UTR', Number(rating.figure)) : '';
  return (
    <View style={styles.band}>
      <CardGround look={look} green={green} bleed={spacing.lg} />
      <View accessible accessibilityRole="summary" accessibilityLabel={[user.name, fromLine(user), rating ? `${rating.figure} ${rating.system}${rating.verified ? ', verified' : ''}` : ''].filter(Boolean).join(', ')} style={styles.who}>
        <Face user={user} size={60} open={isOpenToHit(user)} />
        <View style={styles.grow}>
          <View style={styles.nameLine}>
            <Text maxFontSizeMultiplier={TextScale.CARD} numberOfLines={2} style={[styles.bandName, { color: look.ink }]}>{user.name}</Text>
            <OfficialCheck userId={user.id} size={16} />
          </View>
          <Text maxFontSizeMultiplier={TextScale.CARD} numberOfLines={1} style={[styles.small, { color: look.muted }]}>{fromLine(user)}</Text>
        </View>
      </View>

      {rating ? (
        <View style={styles.level}>
          <Text maxFontSizeMultiplier={1.3} style={[styles.levelFigure, { color: ratingInk }]}>{rating.figure}</Text>
          <View style={styles.levelSide}>
            <View style={styles.levelTop}>
              <Text maxFontSizeMultiplier={1.3} style={[styles.system, { color: look.eyebrow }]}>{rating.system}</Text>
              {rating.verified ? (
                <View style={styles.verified}>
                  <Ionicons name="checkmark-circle" size={14} color={look.ink} />
                  <Text maxFontSizeMultiplier={1.3} style={[styles.verifiedText, { color: look.ink }]}>Verified</Text>
                </View>
              ) : rating.mark ? <Text maxFontSizeMultiplier={1.3} style={[styles.system, { color: look.muted }]}>· {rating.mark}</Text> : null}
            </View>
            {band ? <Text maxFontSizeMultiplier={TextScale.CARD} numberOfLines={1} style={[styles.small, { color: look.muted }]}>{band}</Text> : null}
          </View>
        </View>
      ) : mine ? (
        <Pressable accessibilityRole="link" accessibilityLabel="Add your level" hitSlop={10} onPress={() => router.push({ pathname: '/onboarding', params: { from: 'edit', only: 'rating' } })} style={({ pressed }) => [styles.addLevel, pressed && styles.pressed]}>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.addLevelText, { color: look.ink }]}>Add your level</Text>
          <Ionicons name="chevron-forward" size={15} color={look.ink} />
        </Pressable>
      ) : null}

      {game || court ? (
        <View style={styles.gameLine}>
          {game ? <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.gameText, { color: look.ink }]}>{game}</Text> : null}
          {game && court ? <Text style={[styles.gameText, { color: look.muted }]}>{'  ·  '}</Text> : null}
          {court ? <><Swatch surface={court} look={look} size={10} /><Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.gameText, { color: look.ink }]}>{surfaceWord[court]}</Text></> : null}
        </View>
      ) : null}

      {items.length ? (
        <View accessible accessibilityLabel={items.map((i) => i.spoken).join(', ')} style={[styles.strip, { borderTopColor: look.lines }]}>
          {items.map((i, n) => (
            <View key={i.key} style={[styles.cell, n > 0 && { borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: look.lines, paddingLeft: 14 }]}>
              <Text maxFontSizeMultiplier={1.3} numberOfLines={1} adjustsFontSizeToFit style={[i.word ? styles.cellWord : styles.cellFigure, { color: look.ink }]}>{i.figure}</Text>
              <Text maxFontSizeMultiplier={TextScale.CARD} numberOfLines={1} style={[styles.cellLabel, { color: look.muted }]}>{i.label}</Text>
            </View>
          ))}
        </View>
      ) : null}

      <OpenLine user={user} ink={look.ink} />
    </View>
  );
}

/* ------------------------------------------------------------------ B: the plain top ------------------------------------------------------------------ */

/**
 * B's top, on the page's own ground: a big face (ringed while open to hit), the name, where they are, and their level
 * said in one line with its words; then the three numbers as one quiet scoreboard row.
 */
export function HeroPlain({ user, mine }: { user: User; mine: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  const tones = useMonthTones();
  useTheme();
  const items = useNumbers(user);
  const rating = shownRating(user, mine);
  const p = user.profile;
  const court = surfaceOf(p);
  const game = styleWord(p);
  const band = rating && rating.system !== 'ITF' ? ratingBand(rating.system as 'NTRP' | 'UTR', Number(rating.figure)) : '';
  return (
    <View style={styles.plain}>
      <View accessible accessibilityRole="summary" accessibilityLabel={[user.name, fromLine(user)].join(', ')} style={styles.plainWho}>
        <Face user={user} size={76} open={isOpenToHit(user)} />
        <View style={styles.grow}>
          <View style={styles.nameLine}>
            <Text maxFontSizeMultiplier={TextScale.CARD} numberOfLines={2} style={styles.plainName}>{user.name}</Text>
            <OfficialCheck userId={user.id} size={16} />
          </View>
          <Text maxFontSizeMultiplier={TextScale.CARD} numberOfLines={1} style={styles.mutedSmall}>{fromLine(user)}</Text>
          {game || court ? (
            <View style={styles.gameLineSmall}>
              {game ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.mutedSmall}>{game}</Text> : null}
              {game && court ? <Text style={styles.mutedSmall}>{'  ·  '}</Text> : null}
              {court ? <><Swatch surface={court} look={{ filled: false, ink: colors.text }} size={9} /><Text maxFontSizeMultiplier={TextScale.CARD} style={styles.mutedSmall}>{surfaceWord[court]}</Text></> : null}
            </View>
          ) : null}
        </View>
      </View>

      {rating ? (
        <View accessible accessibilityLabel={`${rating.figure} ${rating.system}${rating.verified ? ', verified' : ''}${band ? `, ${band}` : ''}`} style={styles.plainLevel}>
          <Text maxFontSizeMultiplier={1.3} style={[styles.plainFigure, { color: tones.link }]}>{rating.figure}</Text>
          <Text maxFontSizeMultiplier={1.3} style={styles.plainSystem}>{rating.system}</Text>
          {rating.verified ? (
            <View style={[styles.verifiedTag, { borderColor: colors.border }]}>
              <Ionicons name="checkmark-circle" size={13} color={tones.link} />
              <Text maxFontSizeMultiplier={1.3} style={[styles.verifiedText, { color: colors.text }]}>Verified</Text>
            </View>
          ) : rating.mark ? <Text maxFontSizeMultiplier={1.3} style={styles.plainSystem}>· {rating.mark}</Text> : null}
          {band ? <Text maxFontSizeMultiplier={TextScale.CARD} numberOfLines={1} style={[styles.mutedSmall, styles.grow, styles.bandWords]}>{band}</Text> : null}
        </View>
      ) : mine ? (
        <Pressable accessibilityRole="link" accessibilityLabel="Add your level" hitSlop={10} onPress={() => router.push({ pathname: '/onboarding', params: { from: 'edit', only: 'rating' } })} style={({ pressed }) => [styles.addLevel, pressed && styles.pressed]}>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.addLevelText, { color: tones.link }]}>Add your level</Text>
          <Ionicons name="chevron-forward" size={15} color={tones.link} />
        </Pressable>
      ) : null}

      {items.length ? (
        <View accessible accessibilityLabel={items.map((i) => i.spoken).join(', ')} style={styles.board}>
          {items.map((i, n) => (
            <View key={i.key} style={[styles.boardCell, n > 0 && styles.boardRule]}>
              <Text maxFontSizeMultiplier={1.3} numberOfLines={1} adjustsFontSizeToFit style={i.word ? styles.boardWord : styles.boardFigure}>{i.figure}</Text>
              <Text maxFontSizeMultiplier={TextScale.CARD} numberOfLines={1} style={styles.mutedSmall}>{i.label}</Text>
            </View>
          ))}
        </View>
      ) : null}

      <OpenLine user={user} ink={colors.text} />
    </View>
  );
}

/* ------------------------------------------------------------------ actions ------------------------------------------------------------------ */

/**
 * Someone else's three things to do, as on their profile and the map's card: Follow (Following, Requested), Message
 * (its server check asked as the page opens), and Ask to hit while the teen rules let you message them.
 */
export function PlayerActions({ user }: { user: User }) {
  const styles = useThemedStyles(styleDefinitions);
  const { followingIds, followRequests, currentUserId, blockedIds, actions } = useApp();
  const following = followingIds.includes(user.id);
  const requested = !following && !!currentUserId && followRequests.some((r) => r.fromId === currentUserId && r.toId === user.id);
  useMessageReady(blockedIds.includes(user.id) ? null : user.id);
  const busy = useRef(false);
  const [opening, setOpening] = useState(false);
  const toChat = (id: string) => openOrReturn(`/messages/${id}`, isChatOf(id));
  const message = async () => {
    if (busy.current) return;
    if (actions.canMessage(user.id)) { toChat(actions.openConversationWith(user.id)); return; }
    busy.current = true;
    setOpening(true);
    try {
      const lock = await actions.messageLock(user.id);
      if (lock) { showToast({ title: lock, icon: 'lock-closed-outline', long: true }); return; }
      toChat(actions.openConversationWith(user.id));
    } finally {
      busy.current = false;
      setOpening(false);
    }
  };
  const canAsk = actions.canMessage(user.id);
  // One green thing at most: Follow until you do; then Ask to hit while they are open to hit.
  const askFirst = (following || requested) && canAsk && isOpenToHit(user);
  return (
    <View style={styles.actions}>
      <View style={styles.grow}>
        <Button label={following ? 'Following' : requested ? 'Requested' : 'Follow'} variant={following || requested ? 'secondary' : 'primary'} accessibilityLabel={following ? `Following ${user.name}` : requested ? `Requested to follow ${user.name}` : `Follow ${user.name}`} onPress={following ? () => confirmUnfollow(user, () => actions.toggleFollow(user.id)) : () => actions.toggleFollow(user.id)} full size="sm" />
      </View>
      <View style={styles.grow}><Button label="Message" variant="secondary" accessibilityLabel={`Message ${user.name}`} onPress={() => void message()} loading={opening} full size="sm" /></View>
      {canAsk ? <View style={styles.grow}><Button label="Ask to hit" variant={askFirst ? 'primary' : 'secondary'} accessibilityLabel={`Ask ${user.name.split(' ')[0]} to hit`} onPress={() => askToHit([user.id])} full size="sm" /></View> : null}
    </View>
  );
}

/** Yours: Log a session, the one green thing, and Edit beside it. */
export function MyActions() {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <View style={styles.actions}>
      <View style={styles.wide}><Button label="Log a session" onPress={() => router.push('/log-session')} full size="sm" /></View>
      <View style={styles.grow}><Button label="Edit" variant="secondary" accessibilityLabel="Edit your tennis profile" onPress={() => router.push({ pathname: '/onboarding', params: { from: 'edit', step: '0' } })} full size="sm" /></View>
    </View>
  );
}

/* ------------------------------------------------------------------ sections ------------------------------------------------------------------ */

/** A part of the page: its name, a quiet line under it, one green word at the right. */
export function PagePart({ title, line, action, children }: { title: string; line?: string; action?: { label: string; spoken?: string; onPress: () => void }; children: React.ReactNode }) {
  const styles = useThemedStyles(styleDefinitions);
  const tones = useMonthTones();
  return (
    <View>
      <View style={styles.partHead}>
        <View style={styles.grow}>
          <Text accessibilityRole="header" maxFontSizeMultiplier={TextScale.TITLE} style={styles.partTitle}>{title}</Text>
          {line ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.partLine}>{line}</Text> : null}
        </View>
        {action ? (
          <Pressable accessibilityRole="button" accessibilityLabel={action.spoken ?? action.label} hitSlop={{ top: 8, bottom: 8, left: 8, right: 12 }} onPress={action.onPress} style={({ pressed }) => [styles.partAction, pressed && styles.pressed]}>
            <Text maxFontSizeMultiplier={TextScale.TITLE} style={[styles.partActionText, { color: tones.link }]}>{action.label}</Text>
          </Pressable>
        ) : null}
      </View>
      {children}
    </View>
  );
}

/**
 * How they play as a spec sheet: two facts to a row on hairlines, each its name small over the answer. Only what
 * they picked; the court with its surface colour.
 */
export function SpecSheet({ user }: { user: User }) {
  const styles = useThemedStyles(styleDefinitions);
  const facts = playFacts(user.profile);
  const court = surfaceOf(user.profile);
  if (!facts.length) return null;
  const rows: [string, string][][] = [];
  for (let i = 0; i < facts.length; i += 2) rows.push(facts.slice(i, i + 2));
  return (
    <View style={styles.spec}>
      {rows.map((row, r) => (
        <React.Fragment key={r}>
          {r ? <Hairline /> : null}
          <View style={styles.specRow}>
            {row.map(([name, value], c) => (
              <View key={name} accessible accessibilityLabel={`${name}: ${value}`} style={[styles.specCell, c === 1 && styles.specRight]}>
                <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.specName}>{name}</Text>
                <View style={styles.specValueLine}>
                  {name === 'Favourite court' && court ? <Swatch surface={court} look={{ filled: false, ink: colors.text }} size={10} /> : null}
                  <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.specValue}>{value}</Text>
                </View>
              </View>
            ))}
            {row.length === 1 ? <View style={[styles.specCell, styles.specRight]} /> : null}
          </View>
        </React.Fragment>
      ))}
    </View>
  );
}

/** The bag, a row each, the name in a column of its own so the answers line up. */
export function Bag({ user }: { user: User }) {
  const styles = useThemedStyles(styleDefinitions);
  const rows = bagRows(user.profile.gear);
  if (!rows.length) return null;
  return (
    <View>
      {rows.map((r, i) => (
        <React.Fragment key={r.key}>
          {i ? <Hairline /> : null}
          <View accessible accessibilityLabel={`${r.name}: ${r.value}`} style={styles.bagRow}>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.bagName}>{r.name}</Text>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.bagValue}>{r.value}</Text>
          </View>
        </React.Fragment>
      ))}
    </View>
  );
}

/** "Plays at Alder Park": the court they tag most, opening its page. */
export function CourtRow({ court }: { court: { id: string; name: string; lat: number; lng: number } }) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <Pressable accessibilityRole="link" accessibilityLabel={`Usually plays at ${court.name}. Open the court`} onPress={() => openCourt(court)} style={({ pressed }) => [styles.courtRow, pressed && styles.pressed]}>
      <Ionicons name="location-outline" size={18} color={colors.textMuted} />
      <Text maxFontSizeMultiplier={TextScale.CARD} numberOfLines={1} style={[styles.courtText, styles.grow]}>Usually plays at <Text style={styles.courtName}>{court.name}</Text></Text>
      <Ionicons name="chevron-forward" size={16} color={colors.textFaint} />
    </Pressable>
  );
}

/* ------------------------------------------------------------------ their sessions as pictures ------------------------------------------------------------------ */

/** A session post as a picture: its cover (or the session's own tile), shaded at the foot, the result and when over it. */
function SessionPicture({ post, width, height, big = false, onPress }: { post: Post; width: number; height: number; big?: boolean; onPress: () => void }) {
  const styles = useThemedStyles(styleDefinitions);
  const w = postWords(post);
  const cover = coverOf(post);
  const said = [w.result, w.score, w.when, w.place].filter(Boolean).join(', ');
  return (
    <Pressable accessibilityRole="link" accessibilityLabel={`Open ${said}`} onPress={onPress} style={({ pressed }) => [styles.picture, { width, height, borderRadius: big ? 16 : 12 }, pressed && styles.pressed]}>
      {cover ? <TileCover accessibilityIgnoresInvertColors uri={cover} style={StyleSheet.absoluteFill} contentFit="cover" recyclingKey={post.id} transition={120} /> : <SessionTile session={post.session!} width={width} />}
      {cover ? (
        <>
          {/* A picture is its own ground: black shade and white words, whatever the theme. */}
          <LinearGradient pointerEvents="none" colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.62)']} locations={[0.38, 1]} style={StyleSheet.absoluteFill} />
          <View style={[styles.pictureWords, big && styles.pictureWordsBig]}>
            <Text maxFontSizeMultiplier={TextScale.CHROME} numberOfLines={1} style={big ? styles.pictureResultBig : styles.pictureResult}>{[w.result, w.score].filter(Boolean).join('  ')}</Text>
            <Text maxFontSizeMultiplier={TextScale.CHROME} numberOfLines={1} style={big ? styles.pictureWhenBig : styles.pictureWhen}>{big ? [w.when, w.place].filter(Boolean).join(' · ') : w.when}</Text>
          </View>
        </>
      ) : null}
      {post.kind === 'clip' ? <Ionicons name="play" size={big ? 18 : 13} color="#FFFFFF" style={styles.play} /> : null}
    </Pressable>
  );
}

const useOpen = (userId: string, list: Post[]) => {
  const { currentUserId } = useApp();
  return (p: Post) => openGridTile(p, userId, 'activity', list, currentUserId);
};

/** A: their last sessions as a row of tall pictures that slides sideways, bleeding to the screen's edge. */
export function SessionStrip({ user, posts }: { user: User; posts: Post[] }) {
  const styles = useThemedStyles(styleDefinitions);
  const open = useOpen(user.id, posts);
  const shown = posts.slice(0, 8);
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.stripScroll} contentContainerStyle={styles.stripRow}>
      {shown.map((p) => <SessionPicture key={p.id} post={p} width={148} height={196} onPress={() => open(p)} />)}
    </ScrollView>
  );
}

/** B: their latest session as one big picture across the page, the next three as rows with a small picture each. */
export function LatestSessions({ user, posts, width }: { user: User; posts: Post[]; width: number }) {
  const styles = useThemedStyles(styleDefinitions);
  const open = useOpen(user.id, posts);
  // The big one is the newest with a picture; the rest are rows, newest first. None with a picture: rows alone.
  const first = posts.find((p) => !!coverOf(p));
  const rest = posts.filter((p) => p !== first).slice(0, first ? 3 : 4);
  if (width <= 0 || !posts.length) return null;
  return (
    <View>
      {first ? <SessionPicture post={first} width={width} height={Math.round(width * 0.72)} big onPress={() => open(first)} /> : null}
      {rest.map((p, i) => {
        const w = postWords(p);
        const cover = coverOf(p);
        return (
          <React.Fragment key={p.id}>
            {i || first ? <Hairline /> : null}
            <Pressable accessibilityRole="link" accessibilityLabel={`Open ${[w.result, w.score, w.when, w.place].filter(Boolean).join(', ')}`} onPress={() => open(p)} style={({ pressed }) => [styles.postRow, pressed && styles.pressed]}>
              <View style={styles.postThumb}>{cover ? <TileCover accessibilityIgnoresInvertColors uri={cover} style={StyleSheet.absoluteFill} contentFit="cover" recyclingKey={p.id} transition={120} /> : <Ionicons name="tennisball-outline" size={22} color={colors.textMuted} />}</View>
              <View style={styles.grow}>
                <Text maxFontSizeMultiplier={TextScale.CARD} numberOfLines={1} style={styles.postTitle}>{[w.result, w.score].filter(Boolean).join('  ')}</Text>
                <Text maxFontSizeMultiplier={TextScale.CARD} numberOfLines={1} style={styles.mutedSmall}>{[w.when, w.place].filter(Boolean).join(' · ')}</Text>
              </View>
              <Ionicons name="chevron-forward" size={16} color={colors.textFaint} />
            </Pressable>
          </React.Fragment>
        );
      })}
    </View>
  );
}

/** The thumbnail beside one of your own sessions, when you posted it with a picture. */
export function useSessionCovers(userId: string): Map<string, Post> {
  const { posts } = useApp();
  return useMemo(() => {
    const m = new Map<string, Post>();
    for (const p of posts) if (p.authorId === userId && !p.archived && p.session?.sessionId && coverOf(p) && !m.has(p.session.sessionId)) m.set(p.session.sessionId, p);
    return m;
  }, [posts, userId]);
}

const styleDefinitions = StyleSheet.create({
  pressed: { opacity: PRESS_DIM },
  grow: { flex: 1, minWidth: 0 },
  wide: { flex: 1.6, minWidth: 0 },
  small: { ...typography.small, lineHeight: 18 },
  mutedSmall: { ...typography.small, lineHeight: 18, color: colors.textMuted },
  nameLine: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 },

  // A's band: room above and below inside it, the words on the page's margin.
  band: { paddingTop: spacing.xl, paddingBottom: spacing.xl },
  who: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  bandName: { ...font('500'), fontSize: 22, lineHeight: 27, letterSpacing: -0.6, flexShrink: 1 },
  level: { flexDirection: 'row', alignItems: 'flex-end', gap: 10, marginTop: 20 },
  levelFigure: { ...font('500'), fontSize: 52, lineHeight: 54, letterSpacing: -2, fontVariant: ['tabular-nums'] },
  levelSide: { flex: 1, minWidth: 0, paddingBottom: 5, gap: 1 },
  levelTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  system: { ...font('600'), fontSize: 15, lineHeight: 19, letterSpacing: -0.1 },
  verified: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  verifiedText: { ...font('600'), fontSize: 13, lineHeight: 17 },
  addLevel: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 18, minHeight: 32, alignSelf: 'flex-start' },
  addLevelText: { ...font('600'), fontSize: 17, lineHeight: 22, letterSpacing: -0.2 },
  gameLine: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', marginTop: 12 },
  gameText: { ...font('500'), fontSize: 15, lineHeight: 20, letterSpacing: -0.1 },
  strip: { flexDirection: 'row', marginTop: 18, paddingTop: 14, borderTopWidth: StyleSheet.hairlineWidth },
  cell: { flex: 1, minWidth: 0, gap: 2 },
  cellFigure: { ...font('500'), fontSize: 24, lineHeight: 29, letterSpacing: -0.7, fontVariant: ['tabular-nums'] },
  cellWord: { ...font('500'), fontSize: 17, lineHeight: 29, letterSpacing: -0.3 },
  cellLabel: { ...font('500'), fontSize: 12, lineHeight: 16 },
  openLine: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 16 },
  openText: { ...font('500'), fontSize: 14, lineHeight: 19 },

  // B's plain top.
  plain: { paddingTop: spacing.lg },
  plainWho: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  plainName: { ...font('500'), fontSize: 22, lineHeight: 27, letterSpacing: -0.6, color: colors.text, flexShrink: 1 },
  gameLineSmall: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', marginTop: 2 },
  plainLevel: { flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', gap: 6, marginTop: 18 },
  plainFigure: { ...font('500'), fontSize: 30, lineHeight: 34, letterSpacing: -1.05, fontVariant: ['tabular-nums'] },
  plainSystem: { ...font('600'), fontSize: 15, lineHeight: 19, color: colors.textMuted },
  verifiedTag: { flexDirection: 'row', alignItems: 'center', gap: 3, alignSelf: 'center', paddingHorizontal: 7, minHeight: 22, borderRadius: 6, borderWidth: StyleSheet.hairlineWidth },
  bandWords: { marginLeft: 4 },
  board: { flexDirection: 'row', marginTop: 16, paddingVertical: 12, borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  boardCell: { flex: 1, minWidth: 0, alignItems: 'center', gap: 1 },
  boardRule: { borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: colors.border },
  boardFigure: { ...font('500'), fontSize: 22, lineHeight: 27, letterSpacing: -0.6, color: colors.text, fontVariant: ['tabular-nums'] },
  boardWord: { ...font('500'), fontSize: 16, lineHeight: 27, letterSpacing: -0.2, color: colors.text },

  actions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.lg },

  partHead: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md, marginBottom: 8 },
  partTitle: { ...typography.heading, lineHeight: 22, color: colors.text },
  partLine: { ...typography.small, lineHeight: 18, color: colors.textMuted, marginTop: 1 },
  partAction: { minHeight: 28, justifyContent: 'center' },
  partActionText: { ...font('600'), fontSize: 15, lineHeight: 20 },

  spec: {},
  specRow: { flexDirection: 'row', gap: 16, paddingVertical: 12 },
  specCell: { flex: 1, minWidth: 0, gap: 3 },
  specRight: {},
  specName: { ...typography.small, lineHeight: 17, color: colors.textMuted },
  specValueLine: { flexDirection: 'row', alignItems: 'center' },
  specValue: { ...font('500'), fontSize: 16, lineHeight: 21, letterSpacing: -0.1, color: colors.text, flexShrink: 1 },

  bagRow: { flexDirection: 'row', alignItems: 'baseline', gap: 12, minHeight: 50, paddingVertical: 14 },
  bagName: { ...typography.body, lineHeight: 20, color: colors.textMuted, width: 72 },
  bagValue: { ...font('500'), fontSize: 16, lineHeight: 21, letterSpacing: -0.1, color: colors.text, flex: 1, minWidth: 0 },

  courtRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, paddingVertical: 10 },
  courtText: { ...typography.body, lineHeight: 20, color: colors.textMuted },
  courtName: { ...font('500'), color: colors.text },

  picture: { overflow: 'hidden', backgroundColor: colors.surfaceAlt },
  pictureWords: { position: 'absolute', left: 10, right: 10, bottom: 9, gap: 1 },
  pictureWordsBig: { left: 16, right: 16, bottom: 14, gap: 2 },
  pictureResult: { ...font('600'), fontSize: 14, lineHeight: 18, color: '#FFFFFF', fontVariant: ['tabular-nums'] },
  pictureWhen: { ...font('500'), fontSize: 12, lineHeight: 16, color: 'rgba(255,255,255,0.86)' },
  pictureResultBig: { ...font('500'), fontSize: 22, lineHeight: 27, letterSpacing: -0.5, color: '#FFFFFF', fontVariant: ['tabular-nums'] },
  pictureWhenBig: { ...font('500'), fontSize: 14, lineHeight: 19, color: 'rgba(255,255,255,0.88)' },
  play: { position: 'absolute', top: 9, right: 9 },
  stripScroll: { marginHorizontal: -spacing.lg },
  stripRow: { paddingHorizontal: spacing.lg, gap: 8 },
  postRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 68, paddingVertical: 8 },
  postThumb: { width: 52, height: 52, borderRadius: 10, overflow: 'hidden', backgroundColor: colors.surfaceAlt, alignItems: 'center', justifyContent: 'center' },
  postTitle: { ...font('500'), fontSize: 16, lineHeight: 21, letterSpacing: -0.1, color: colors.text, fontVariant: ['tabular-nums'] },
});
