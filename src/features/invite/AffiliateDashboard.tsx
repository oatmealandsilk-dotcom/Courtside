import { Press } from '@/components/Press';
import { plainList } from '@/components/plain/settingsCard';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Reanimated, { Easing, runOnJS, useAnimatedReaction, useAnimatedStyle, useSharedValue, withDelay, withSequence, withSpring, withTiming, type SharedValue } from 'react-native-reanimated';

import { BrandMark } from '@/components/BrandMark';
import { CardWash, cardLook, type CardLook } from '@/components/session/SessionCard';
import { CountUp } from '@/components/session/CountUp';
import { Avatar } from '@/components/ui';
import type { AffiliateStats, Invitee, LinkDownloads, ReferralCandidate } from '@/data/types';
import * as haptics from '@/lib/haptics';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { useTheme, useThemedStyles } from '@/theme/ThemeProvider';
import { colors, font, radius, spacing, typography, buttonShape } from '@/theme';
import { LINK_CAP_PER_PLAYER, LINK_RATE_CENTS, REWARDS, centsWord, dollars, ladderCount, moneyTotals, nextReward, notCountedReason, playersWord, wontCount, type Reward } from './affiliate';
import { corner } from '@/theme/look';
import { InkButton, PlainActions, PlainWords, TextAction } from '@/components/plain/Plain';
import { forced } from '@/features/noBoxes/demoForce';
import { noBoxes } from '@/features/noBoxes/noBoxes';
import { webHitArea } from '@/lib/webHitArea';
import { TextScale } from '@/theme/textScale';
import { earningsGlow, earningsLook } from './earningsLook';
import { EarningsGlow } from './EarningsGlow';
import { useMyShopSales } from '@/features/merch/codes';
import { PickAction, stepNote, stepSpoken, stepTitle, useRewardPicks, type RewardPicks } from './RewardPicks';

// The code chip's box on the website: 44 tall round the 30 chip.
const CODE_HIT = webHitArea(7, 0);

const shortDate = (iso: string) => {
  const at = new Date(iso);
  return Number.isNaN(at.getTime()) ? '' : at.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
};

/** The earnings count up, and the ladder fills, once per person per time the app is open, never on every visit. */
const played = new Set<string>();

/** The highest reward step this phone has shown them reached: a step past it is new, and gets its moment once. */
const seenKey = (userId: string) => `courtside-reward-seen:${userId}`;

/**
 * The Invites page for an affiliate (Oct 6, owner: "for affiliates their
 * screen looks kind ass to see their referrals"). Everyone else keeps the
 * plain Invite friends page; this is the same route, for the people on the
 * server's affiliates list (migration 147). Top to bottom:
 *
 * 1. What they have earned, big, with what has been paid and what is owed
 *    under it: on the page itself (earningsLook 'a', Dec 17), a soft light of
 *    the court's tint behind it when EARNINGS_GLOW is on; the session box's
 *    own colours before that ('today'). The numbers are the ones Admin →
 *    Invites shows for them.
 * 2. The rewards ladder: three steps (owner, Dec 17: "25,50,75"), "N more
 *    to your first pick", and the rewards on rows: at 25 a CourtSide tee,
 *    performance tee or cap, at 50 a hoodie, at 75 sweatpants and the
 *    Ambassador badge ("75 is sweapants and ambassador"), or the step's cash
 *    instead ("Ok so 60%"), each theirs to pick once reached (Choose, then
 *    Change until it is sent: RewardPicks, migration 244).
 * 3. Their link and code, with Share and Copy (the page's own actions). With
 *    a short code (migration 157, "blick") that is the code shown and the
 *    link is the short one, courtsidebase.com/?ref=blick; otherwise their
 *    @handle and their join link.
 * 4. Downloaded from your link (migration 242; owner, Dec 17: "make them a
 *    area under their invites that show like downloaded with your code but
 *    didnt credit you. ythose could be 50c per" — "worth .5 of a person"):
 *    Apple's count of App Store downloads through their link, how many used
 *    their code, and how many did not (50¢ each, half a player on the ladder,
 *    up to 3 for each player of theirs: "yes add the cap"). Until Apple's
 *    numbers are in, one plain line instead of zeros.
 * 5. Their players: counted first, newest first, each with "Counted" or
 *    "Not counted yet" and, when it is theirs to know, the one plain reason.
 *
 * The money at the top and the ladder add the downloads in: earned, paid and
 * owed are the players' dollars plus the downloads' 50¢s; the ladder counts
 * each real player as one and each download that counts as half.
 *
 * The page's ScrollView, the sheet and the actions belong to the page
 * (app/invite.tsx); this draws what is inside.
 */
export function AffiliateDashboard({ stats, people, peopleAsked, userId, code, link, friendsOnly, copied, copiedCode, onShare, onCopy, onCopyCode, onOpen, onClaim, claimable, tools }: {
  stats: AffiliateStats;
  /** Counted first, newest first; null while unknown. */
  people: Invitee[] | null;
  /** The list has been asked for and answered (or failed): null after this means it could not be fetched. */
  peopleAsked: boolean;
  userId: string;
  /** What they tell people to type at "Invited by?": their short code, else their @handle. */
  code: string;
  /** The link they share: the short link with their short code, else their join link. */
  link: string;
  /** A teen, or anyone not known to be an adult: told to send it to their friends, as the plain page says (no poster either; the page leaves it out of `tools`). */
  friendsOnly: boolean;
  copied: boolean;
  copiedCode: boolean;
  onShare: () => void;
  onCopy: () => void;
  onCopyCode: () => void;
  onOpen: (id: string) => void;
  /** Find friends from contacts, the club poster: the page's own rows. */
  tools?: React.ReactNode;
  /** "Who did you bring?" (migration 263): someone who joined without the code, claimed and confirmed by them. */
  onClaim?: () => void;
  /** Who they could claim now (joined in the last 3 days with no code); null while unknown. */
  claimable?: ReferralCandidate[] | null;
}) {
  const styles = useThemedStyles(styleDefinitions);
  const counted = stats.qualified;
  return (
    <View style={styles.wrap}>
      <Earnings stats={stats} userId={userId} />
      <Rewards counted={ladderCount(stats)} userId={userId} />

      <View style={styles.card}>
        <View style={styles.cardHead}>
          <Text style={styles.cardTitle}>Your link</Text>
          {/* The chip drawn inside a box a finger's height to hit (30 was all there was, sweep Dec 15): hitSlop on a phone,
              padding on the website (which ignores it), so the chip draws exactly where it did. */}
          <Press reach={false} accessibilityRole="button" accessibilityLabel={`Copy your code, ${code}`} hitSlop={{ top: 7, bottom: 7, left: 6, right: 6 }} onPress={onCopyCode} style={[styles.codeHit, CODE_HIT]}>
            <View style={styles.code}>
              <Text style={styles.codeText} numberOfLines={1}>{copiedCode ? 'Copied' : `code: ${code}`}</Text>
            </View>
          </Press>
        </View>
        <Text style={styles.cardLead}>
          {friendsOnly ? 'Send it to your friends' : 'Share it anywhere'}, or they type <Text style={styles.strong}>{code}</Text> at “Invited by?” when they sign up.
        </Text>
        <View style={styles.linkBox}>
          <Ionicons name="link-outline" size={16} color={colors.textMuted} />
          <Text style={styles.link} numberOfLines={1}>{link.replace('https://', '')}</Text>
        </View>
        {noBoxes(38) ? (
          // No boxes: Share link in ink sized to its words, Copy as words beside it.
          <PlainActions align="start" style={styles.plainActions}>
            <InkButton label="Share link" accessibilityLabel="Share your invite link" onPress={onShare} />
            <TextAction label={copied ? 'Copied' : 'Copy'} accessibilityLabel="Copy your invite link" onPress={onCopy} />
          </PlainActions>
        ) : (
        <View style={styles.actions}>
          <Press accessibilityRole="button" accessibilityLabel="Share your invite link" onPress={onShare} style={styles.primary}>
            <Ionicons name="paper-plane-outline" size={16} color={colors.bg} />
            <Text style={styles.primaryText}>Share link</Text>
          </Press>
          <Press accessibilityRole="button" accessibilityLabel="Copy your invite link" onPress={onCopy} style={styles.secondary}>
            <Text style={styles.secondaryText}>{copied ? 'Copied' : 'Copy'}</Text>
          </Press>
        </View>
        )}
        {tools ? <View style={styles.tools}>{tools}</View> : null}
      </View>

      <FromYourLink link={stats.link} />

      <ShopSalesCard userId={userId} code={code} />

      {onClaim ? <ClaimRow people={claimable ?? null} onPress={onClaim} /> : null}

      <People people={people} asked={peopleAsked} invited={stats.invited} counted={people ? people.filter((p) => p.countedAt).length : counted} onOpen={onOpen} />

      <View style={styles.foot}>
        <Text style={styles.footTitle}>What counts</Text>
        <Text style={styles.footText}>
          Someone counts when they join with your link or type {code} at “Invited by?”, then come back another day to actually use the app. Fake or duplicate accounts never count.
        </Text>
      </View>
    </View>
  );
}

/** What they have made: the session box's look, the dollars big, paid and owed under them. */
function Earnings({ stats, userId }: { stats: AffiliateStats; userId: string }) {
  const styles = useThemedStyles(styleDefinitions);
  const { theme } = useTheme();
  const look = cardLook(theme);
  const reduced = useReducedMotion();
  const key = `earned:${userId}`;
  // Decided once, on the first draw: a later redraw never starts it over.
  const [play] = useState(() => !reduced && !played.has(key));
  useEffect(() => { played.add(key); }, [key]);
  // The players' dollars and the downloads' 50¢s together (migration 242).
  const money = moneyTotals(stats);
  const whole = money.earnedCents % 100 === 0;
  const paidAt = [stats.lastPaidAt, stats.link?.lastPaidAt].filter((v): v is string => !!v).sort().pop();
  const lastPaid = paidAt ? shortDate(paidAt) : '';
  const fromLink = stats.link?.counted ?? 0;
  const spoken = `${dollars(money.earnedCents)} earned from ${stats.qualified} counted ${stats.qualified === 1 ? 'player' : 'players'}${fromLink ? ` and ${fromLink} ${fromLink === 1 ? 'download' : 'downloads'} from your link` : ''}. ${dollars(money.paidCents)} paid, ${dollars(money.owedCents)} owed. Paid out weekly${lastPaid ? `, last paid ${lastPaid}` : ''}.`;
  const cells: { key: string; figure: string; label: string }[] = [
    { key: 'paid', figure: dollars(money.paidCents), label: 'Paid' },
    { key: 'owed', figure: dollars(money.owedCents), label: 'Owed' },
    { key: 'counted', figure: String(stats.qualified), label: stats.qualified === 1 ? 'Player counted' : 'Players counted' },
  ];
  // Once per player, never weekly (owner, Dec 17: "Not every week it's a one time"); the weekly is the payout, on its own line.
  const rateLine = `A one-time ${dollars(stats.rateCents)} for each real player you bring`;
  const payLine = `Paid out weekly${lastPaid ? ` · last paid ${lastPaid}` : ''}`;
  const view = earningsLook();

  // A, B and C (earningsLook; Dec 17, owner: "not the biggest fan of the dark green card"): the page's own inks.
  if (view !== 'today') {
    const card = view === 'b';
    // "$13.50 earned" as one lockup, as in the box: the dollar sign small with its top on the figure's, the word on its baseline.
    const figure = [view === 'c' ? styles.figureMid : styles.figureCalm, card ? styles.inkBrand : styles.inkText];
    const sign = [view === 'c' ? styles.dollarMid : styles.dollarCalm, card ? styles.inkBrand : styles.inkText];
    const lockup = (
      <View style={[styles.earnedRow, view === 'c' ? styles.earnedRowMid : styles.earnedRowCalm]}>
        <Text maxFontSizeMultiplier={TextScale.CARD} style={sign}>$</Text>
        {whole ? (
          <CountUp value={money.earnedCents / 100} play={play} duration={800} maxFontSizeMultiplier={TextScale.CARD} style={figure} />
        ) : (
          <Text maxFontSizeMultiplier={TextScale.CARD} style={[...figure, styles.tabular]}>{(money.earnedCents / 100).toFixed(2)}</Text>
        )}
        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.earnedWordCalm}>earned</Text>
      </View>
    );
    if (view === 'c') {
      // How it adds up: what was earned and from what, then the same money as paid and owed, the rows the page's
      // own (Downloaded from your link's). A firmer rule where the sum turns into paid and owed, as on a receipt.
      const linkCents = (stats.link?.paidCents ?? 0) + (stats.link?.owedCents ?? 0);
      const rows: { key: string; label: string; note?: string; figure: string; owed?: boolean }[] = [
        { key: 'players', label: `${stats.qualified} ${stats.qualified === 1 ? 'player' : 'players'} counted`, note: `${centsWord(stats.rateCents)} each`, figure: dollars(stats.earnedCents) },
        ...(fromLink > 0 ? [{ key: 'link', label: `${fromLink} ${fromLink === 1 ? 'download' : 'downloads'} from your link`, note: `${centsWord(stats.link?.rateCents || LINK_RATE_CENTS)} each`, figure: dollars(linkCents) }] : []),
        { key: 'paid', label: 'Paid', note: lastPaid ? `Last paid ${lastPaid}` : undefined, figure: dollars(money.paidCents) },
        { key: 'owed', label: 'Owed', note: 'Paid out weekly', figure: dollars(money.owedCents), owed: true },
      ];
      return (
        <View accessible accessibilityRole="summary" accessibilityLabel={spoken} style={styles.onPage}>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.cardTitle}>Your earnings</Text>
          {lockup}
          <View style={styles.ledger}>
            {rows.map((r, i) => (
              <View key={r.key} style={[styles.linkRow, i > 0 && styles.rowLine, r.key === 'paid' && styles.sumLine]}>
                <View style={styles.linkWords}>
                  <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.linkLabel}>{r.label}</Text>
                  {r.note ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.linkNote}>{r.note}</Text> : null}
                </View>
                <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.linkFigure, r.owed && styles.inkBrand]}>{r.figure}</Text>
              </View>
            ))}
          </View>
        </View>
      );
    }
    // A (the pick): on the page, as Profile's words are, with a soft light behind it when EARNINGS_GLOW is on. B: the page's own card with a hairline round it, the mark in its corner.
    return (
      <View accessible accessibilityRole="summary" accessibilityLabel={spoken} style={card ? [styles.card, styles.cardEdge] : styles.onPage}>
        {/* A's light on the page (owner, Dec 17: "add tiny graident"), off for now (EARNINGS_GLOW): laid first, under the words. */}
        {!card && earningsGlow() ? <EarningsGlow /> : null}
        <View style={styles.heroHead}>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.cardTitle}>Your earnings</Text>
          {card ? <BrandMark size={20} color={colors.brand} /> : null}
        </View>
        {lockup}
        <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.heroLine, styles.inkMuted]}>{rateLine}</Text>
        <Strip cells={cells} look={{ figure: colors.text, muted: colors.textMuted, lines: colors.border }} calm />
        <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.heroNote, styles.inkMuted]}>{payLine}</Text>
      </View>
    );
  }

  return (
    <View accessible accessibilityRole="summary" accessibilityLabel={spoken} style={[styles.hero, { backgroundColor: look.fill, borderColor: look.border }, look.dark && styles.bordered]}>
      <CardWash look={look} radius={corner(20)} />
      <View style={styles.heroHead}>
        <Text style={[styles.heroTitle, { color: look.ink }]}>Your earnings</Text>
        <BrandMark size={22} color={look.figure} />
      </View>
      <View style={styles.earnedRow}>
        <Text maxFontSizeMultiplier={1.3} style={[styles.dollar, { color: look.figure }]}>$</Text>
        {whole ? (
          <CountUp value={money.earnedCents / 100} play={play} duration={800} maxFontSizeMultiplier={1.3} style={[styles.figure, { color: look.figure }]} />
        ) : (
          <Text maxFontSizeMultiplier={1.3} style={[styles.figure, styles.tabular, { color: look.figure }]}>{(money.earnedCents / 100).toFixed(2)}</Text>
        )}
        <Text maxFontSizeMultiplier={1.3} style={[styles.earnedWord, { color: look.ink }]}>earned</Text>
      </View>
      <Text style={[styles.heroLine, { color: look.muted }]}>{rateLine}</Text>
      <Strip cells={cells} look={look} />
      <Text style={[styles.heroNote, { color: look.muted }]}>{payLine}</Text>
    </View>
  );
}

/**
 * The box's numbers on hairlines, as the Tennis profile card sets its own. `calm` (looks A and B): the figures at
 * the page's 500, as nothing above 17 points is set heavier (DESIGN.md, the Medium Top Rule).
 */
function Strip({ cells, look, calm = false }: { cells: { key: string; figure: string; label: string }[]; look: Pick<CardLook, 'figure' | 'muted' | 'lines'>; calm?: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <View style={[styles.strip, { borderTopColor: look.lines }]}>
      {cells.map((c, i) => (
        <View key={c.key} style={[styles.cell, i > 0 && { borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: look.lines, paddingLeft: 12 }]}>
          <Text numberOfLines={1} maxFontSizeMultiplier={1.3} style={[styles.cellLabel, { color: look.muted }]}>{c.label}</Text>
          <Text numberOfLines={1} maxFontSizeMultiplier={1.25} style={[styles.cellFigure, calm && styles.cellFigureCalm, styles.tabular, { color: look.figure }]}>{c.figure}</Text>
        </View>
      ))}
    </View>
  );
}

/**
 * The ladder to the next reward, and the rewards themselves. `counted` may
 * hold a half: a download from their link that did not use the code counts
 * as half a player (migration 242), so it reads "13.5 of 20".
 */
function Rewards({ counted, userId }: { counted: number; userId: string }) {
  const styles = useThemedStyles(styleDefinitions);
  // What they picked at each step reached, and the sheet to pick (migration 244).
  const picks = useRewardPicks(counted);
  const next = nextReward(counted);
  const toGo = next ? next.at - counted : 0;
  const have = playersWord(counted);
  const more = playersWord(toGo);
  return (
    <View style={styles.card}>
      <View style={styles.cardHead}>
        <Text style={styles.cardTitle}>Rewards</Text>
        <Text style={styles.cardCount}>{next ? `${have} of ${next.at}` : `${have} players`}</Text>
      </View>
      <Text style={styles.nextLine}>{next ? `${more} more to your ${next.next}` : 'Every reward unlocked'}</Text>
      <Ladder
        counted={counted}
        userId={userId}
        label={next ? `${have} counted. ${more} more to your ${next.next}.` : `${have} counted. Every reward unlocked.`}
      />
      <View style={styles.rewardList}>
        {REWARDS.map((r, i) => {
          const got = counted >= r.at;
          const isNext = next?.at === r.at;
          const pick = got ? picks.of(r.at) : undefined;
          return (
            <View key={r.at} style={[styles.reward, i > 0 && styles.rowLine]} accessible={!got} accessibilityLabel={`${r.name}${r.note ? `, ${r.note}` : ''}, at ${r.at} players. ${got ? 'Unlocked' : isNext ? `${more} to go` : 'Not yet'}.`}>
              <RewardTile reward={r} got={got} isNext={isNext} picked={!!pick} picks={picks} />
              <View style={styles.rewardWords} accessible={got} accessibilityLabel={got ? stepSpoken(r, pick) : undefined}>
                <Text style={styles.rewardName} numberOfLines={2}>{got ? stepTitle(r, pick) : r.name}</Text>
                {/* Reached and theirs to choose: "Unlocked at 25", a shade firmer. Not reached yet: only where it unlocks (what to pick comes with Choose). */}
                {got && !pick && picks.picks ? (
                  <Text style={[styles.rewardAt, styles.rewardAtOn]}>{`Unlocked at ${r.at}`}</Text>
                ) : (
                  <Text style={styles.rewardAt}>{got ? stepNote(r, pick) : `${r.at} players`}</Text>
                )}
              </View>
              {got ? (
                <PickAction reward={r} picks={picks} />
              ) : isNext ? (
                <Text style={styles.toGo}>{`${more} to go`}</Text>
              ) : null}
            </View>
          );
        })}
        <View style={[styles.reward, styles.rowLine]} accessible accessibilityLabel="A shoutout on @courtsidebase for the month’s number one.">
          <View style={styles.rewardIcon}>
            <Ionicons name="megaphone-outline" size={17} color={colors.textMuted} />
          </View>
          <View style={styles.rewardWords}>
            <Text style={styles.rewardName} numberOfLines={1}>Shoutout on @courtsidebase</Text>
            <Text style={styles.rewardAt}>#1 of the month</Text>
          </View>
        </View>
      </View>
      {picks.sheet}
    </View>
  );
}

/**
 * The ladder: three tracks, one per step, filled by one count. The first time
 * the page opens while the app is open it fills from nothing to where they
 * are, easing out, and each step's number takes its tick as the fill passes
 * it. A step reached since this phone last showed the page (seenKey) gets its
 * moment there, once: the tick springs in, with a light tap on an iPhone for
 * the highest one. Later visits draw it filled, still.
 */
function Ladder({ counted, userId, label }: { counted: number; userId: string; label: string }) {
  const styles = useThemedStyles(styleDefinitions);
  const key = `ladder:${userId}`;
  const [play] = useState(() => !played.has(key));
  useEffect(() => { played.add(key); }, [key]);
  const fill = useSharedValue(play ? 0 : counted);
  // Unknown until read (no moment at all); then the highest step it had shown reached.
  const seen = useSharedValue(Number.POSITIVE_INFINITY);
  const top = [...REWARDS].reverse().find((r) => counted >= r.at)?.at ?? 0;
  useEffect(() => {
    let on = true;
    AsyncStorage.getItem(seenKey(userId)).then((v) => {
      if (!on) return;
      const was = Number(v) || 0;
      seen.value = was;
      if (top > was) void AsyncStorage.setItem(seenKey(userId), String(top)).catch(() => undefined);
    }, () => undefined);
    return () => { on = false; };
  }, [seen, top, userId]);
  useEffect(() => {
    fill.value = withDelay(play ? 250 : 0, withTiming(counted, { duration: play ? 1100 : 500, easing: Easing.out(Easing.cubic) }));
  }, [counted, fill, play]);
  return (
    <View
      style={styles.ladder}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityValue={{ now: Math.min(counted, REWARDS[REWARDS.length - 1].at), min: 0, max: REWARDS[REWARDS.length - 1].at }}
    >
      {REWARDS.map((r, i) => (
        <View key={r.at} style={styles.step}>
          <Track from={i === 0 ? 0 : REWARDS[i - 1].at} to={r.at} fill={fill} />
          <StepMark at={r.at} fill={fill} seen={seen} buzz={r.at === top} startOn={!play && counted >= r.at} />
        </View>
      ))}
    </View>
  );
}

function Track({ from, to, fill }: { from: number; to: number; fill: SharedValue<number> }) {
  const styles = useThemedStyles(styleDefinitions);
  const width = useAnimatedStyle(() => ({ width: `${Math.max(0, Math.min(1, (fill.value - from) / (to - from))) * 100}%` }));
  return (
    <View style={styles.track}>
      <Reanimated.View style={[styles.fill, width]} />
    </View>
  );
}

/** A step's number under its track: a tick beside it once reached, sprung in when the fill reaches a new one. */
function StepMark({ at, fill, seen, buzz, startOn }: { at: number; fill: SharedValue<number>; seen: SharedValue<number>; buzz: boolean; startOn: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  const [on, setOn] = useState(startOn);
  const scale = useSharedValue(1);
  const tapNow = useCallback(() => haptics.reward(), []);
  useAnimatedReaction(
    () => fill.value >= at,
    (now, was) => {
      if (now === was) return;
      runOnJS(setOn)(now);
      if (!now || was !== false || at <= seen.value) return;
      scale.value = withSequence(withTiming(1.3, { duration: 150, easing: Easing.out(Easing.quad) }), withSpring(1, { damping: 33, stiffness: 260, mass: 1 }));
      if (buzz) runOnJS(tapNow)();
    },
    [at, buzz],
  );
  const pop = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return (
    <Reanimated.View style={[styles.mark, pop]}>
      {on ? <Ionicons name="checkmark-circle" size={13} color={colors.brand} /> : null}
      <Text style={[styles.stepAt, on && styles.stepAtOn]}>{at}</Text>
    </Reanimated.View>
  );
}

/**
 * A reward's round tile: muted before, the brand's tint for the next one, the
 * brand once reached, and a tick once they have picked. A pick just saved
 * settles in: the tile gives a little and springs back as the sheet goes.
 */
function RewardTile({ reward, got, isNext, picked, picks }: { reward: Reward; got: boolean; isNext: boolean; picked: boolean; picks: RewardPicks }) {
  const styles = useThemedStyles(styleDefinitions);
  const scale = useSharedValue(1);
  const n = picks.saved?.tier === reward.at ? picks.saved.n : 0;
  const was = useRef(n);
  useEffect(() => {
    if (n === was.current) return;
    was.current = n;
    scale.value = withDelay(160, withSequence(withTiming(0.78, { duration: 110, easing: Easing.out(Easing.quad) }), withSpring(1, { damping: 31, stiffness: 240, mass: 1 })));
  }, [n, scale]);
  const pop = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return (
    <Reanimated.View style={[styles.rewardIcon, got ? styles.rewardIconOn : isNext ? styles.rewardIconNext : null, pop]}>
      <Ionicons name={got && picked ? 'checkmark' : reward.icon} size={got && picked ? 19 : 17} color={got ? colors.brandInk : isNext ? colors.brand : colors.textMuted} />
    </Reanimated.View>
  );
}

/**
 * Downloaded from your link (migration 242): Apple's count of first-time App
 * Store downloads through their link, how many of those used their code, and
 * how many did not (50¢ each, half a player, up to 3 for each player who
 * used the code). Apple's numbers come a day or two late and only once a row
 * has 5 or more people, so until there are any it says that, never zeros.
 * Nothing here is tappable; the numbers are the ones Admin → Invites shows.
 */
function FromYourLink({ link }: { link?: LinkDownloads }) {
  const styles = useThemedStyles(styleDefinitions);
  const waiting = !link || link.downloads === 0;
  const per = link?.capPerPlayer || LINK_CAP_PER_PLAYER;
  const each = centsWord(link?.rateCents || LINK_RATE_CENTS);
  // The cap holds some back: say how many count for now.
  const held = !!link && link.counted < link.uncredited;
  const capLine = `Up to ${per} for each player who used your code`;
  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>Downloaded from your link</Text>
      {waiting || !link ? (
        <Text style={styles.cardLead}>Downloads from your link show here a day or two after they happen, once there are 5 or more.</Text>
      ) : (
        <>
          <View style={styles.linkRows}>
            <LinkRow label="Downloads from your link" value={link.downloads} />
            <LinkRow label="Used your code" value={link.usedCode} line />
            <LinkRow label="Didn’t use your code" value={link.uncredited} line note={`${each} each · counts as half a player`} />
          </View>
          <Text style={styles.capLine}>
            {held ? `${capLine}, so ${link.counted} ${link.counted === 1 ? 'counts' : 'count'} for now.` : `${capLine}.`}
          </Text>
        </>
      )}
    </View>
  );
}

/**
 * Their code in the Shop (Dec 28, migration 282): what it takes off, what they get, and what it has made. Its own
 * money, paid apart from the players' at the top. Not there until the owner switches codes on. Never who bought.
 */
function ShopSalesCard({ userId, code }: { userId: string; code: string }) {
  const styles = useThemedStyles(styleDefinitions);
  const sales = useMyShopSales(userId);
  if (!sales) return null;
  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>Shop sales</Text>
      {sales.on ? (
        <Text style={styles.cardLead}>
          Anyone who types <Text style={styles.strong}>{code}</Text> in the Shop gets {sales.discountPercent}% off, and you get {sales.cutPercent}% of what they pay for the piece{sales.cutFixedCents ? `, plus ${dollars(sales.cutFixedCents)}` : ''}.
        </Text>
      ) : null}
      <View style={styles.linkRows}>
        <LinkRow label="Sold with your code" value={sales.sold} />
        <LinkRow label="Paid" value={dollars(sales.paidCents)} line note={sales.lastPaidAt ? `Last paid ${shortDate(sales.lastPaidAt)}` : undefined} />
        <LinkRow label="Owed" value={dollars(sales.owedCents)} line />
      </View>
    </View>
  );
}

function LinkRow({ label, value, note, line }: { label: string; value: number | string; note?: string; line?: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <View style={[styles.linkRow, line && styles.rowLine]} accessible accessibilityLabel={`${label}: ${value}${note ? `. ${note}` : ''}`}>
      <View style={styles.linkWords}>
        <Text style={styles.linkLabel}>{label}</Text>
        {note ? <Text style={styles.linkNote}>{note}</Text> : null}
      </View>
      <Text style={styles.linkFigure} maxFontSizeMultiplier={TextScale.CARD}>{value}</Text>
    </View>
  );
}

/** The server's list stops here (referral_candidates, migration 263): this many may be more. */
const CLAIM_LIST_MAX = 80;

/**
 * Someone who joined without their code (migration 263), claimed here and confirmed by them. A row of its own just above the
 * players (Dec 25, owner: "more apparent more visable", then of a card near the top "original sceen was good"; Dec 27
 * his pick over one under the players): a few faces, how many there are, and Claim in green. With nobody new, or the list unknown, it
 * asks the question instead, never a zero.
 */
function ClaimRow({ people, onPress }: { people: ReferralCandidate[] | null; onPress: () => void }) {
  const styles = useThemedStyles(styleDefinitions);
  const open = (people ?? []).filter((p) => !p.status);
  const n = (people?.length ?? 0) >= CLAIM_LIST_MAX ? `${open.length}+` : String(open.length);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="Claim someone who joined without your code" onPress={onPress} style={({ pressed }) => [styles.list, styles.claimRow, pressed && styles.personPressed]}>
      {open.length ? (
        <View style={styles.claimFaces} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {open.slice(0, 2).map((p, i) => (
            <View key={p.id} style={[styles.claimFace, i > 0 && styles.claimFaceOver]}>
              <Avatar name={p.name || p.handle} seed={p.id} uri={p.avatarUrl} size={36} />
            </View>
          ))}
        </View>
      ) : (
        <View style={styles.rewardIcon}><Ionicons name="person-add-outline" size={17} color={colors.textMuted} /></View>
      )}
      <View style={styles.claimWords}>
        <Text style={styles.claimTitle}>{open.length ? `${n} joined without a code` : 'Joined without your code?'}</Text>
        <Text style={styles.personNote}>{open.length ? 'Did you bring one of them?' : 'Claim someone you brought'}</Text>
      </View>
      <Text style={styles.claimAction}>Claim</Text>
    </Pressable>
  );
}

/** Their players, counted first: a row each, the status at the end of the name's line. */
function People({ people, asked, invited, counted, onOpen }: { people: Invitee[] | null; asked: boolean; invited: number; counted: number; onOpen: (id: string) => void }) {
  const styles = useThemedStyles(styleDefinitions);
  const list = forced('affiliate-empty') ? [] : people ?? [];
  // Still on its way (the earnings can come first): no "No one yet" for a moment before the list.
  // Could not be fetched: how many joined, from the earnings' own count, never "No one yet".
  const unknown = people === null;
  return (
    <View style={styles.section}>
      <View style={styles.sectionHead}>
        <Text style={styles.cardTitle}>Your players</Text>
        {list.length ? <Text style={styles.cardCount}>{`${counted} of ${list.length} counted`}</Text> : null}
      </View>
      {unknown ? (
        asked && invited > 0 ? (
          <Text style={styles.unknown}>{`${invited} ${invited === 1 ? 'player has' : 'players have'} joined through you.`}</Text>
        ) : asked ? null : <View style={styles.waiting} />
      ) : list.length ? (
        <View style={styles.list}>
          {list.map((p, i) => {
            const name = p.name || `@${p.handle}`;
            const reason = notCountedReason(p);
            const status = p.countedAt ? 'Counted' : wontCount(p) ? 'Not counted' : 'Not counted yet';
            return (
              <Pressable
                key={p.id}
                accessibilityRole="link"
                accessibilityLabel={`${name}, ${status.toLowerCase()}${reason ? `. ${reason}` : ''}. Open profile`}
                onPress={() => onOpen(p.id)}
                style={({ pressed }) => [styles.person, pressed && styles.personPressed]}
              >
                <Avatar name={p.name || p.handle} seed={p.id} uri={p.avatarUrl} size={40} style={styles.personAvatar} />
                <View style={[styles.personBody, i > 0 && styles.rowLine]}>
                  <View style={styles.personTop}>
                    <Text style={styles.personName} numberOfLines={1}>{name}</Text>
                    {p.countedAt ? (
                      <View style={[styles.pill, styles.pillOn]}>
                        <Ionicons name="checkmark-circle" size={14} color={colors.brand} />
                        <Text style={styles.pillOnText}>Counted</Text>
                      </View>
                    ) : (
                      <View style={styles.pill}>
                        <Text style={styles.pillText}>{status}</Text>
                      </View>
                    )}
                  </View>
                  {/* The date first: on a small phone a long handle gives way, never the date. */}
                  <Text style={styles.personNote} numberOfLines={1}>{`Joined ${shortDate(p.joinedAt)}`}{p.name ? ` · @${p.handle}` : ''}</Text>
                  {reason ? (
                    <View style={styles.reasonRow}>
                      <Ionicons name={wontCount(p) ? 'close-circle-outline' : 'time-outline'} size={13} color={colors.textMuted} />
                      <Text style={styles.reason} numberOfLines={2}>{reason}</Text>
                    </View>
                  ) : null}
                </View>
              </Pressable>
            );
          })}
        </View>
      ) : (
        noBoxes(38) ? (
          // No boxes: plain words under the heading, no card or icon tile.
          // Under its section heading: words, not a second heading, on the heading's own edge.
          <PlainWords size="sm" title="No one yet" body="When someone joins with your link or code, they show up here." style={{ paddingTop: spacing.xs, paddingBottom: spacing.sm, paddingHorizontal: spacing.xs }} />
        ) : (
        <View style={[styles.card, styles.empty]}>
          <View style={styles.emptyIcon}><Ionicons name="people-outline" size={22} color={colors.brand} /></View>
          <Text style={styles.emptyTitle}>No one yet</Text>
          <Text style={styles.emptyText}>When someone joins with your link or code, they show up here.</Text>
        </View>
        )
      )}
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  wrap: { gap: spacing.lg },
  tabular: { fontVariant: ['tabular-nums'] },

  // The earnings box: the session box's shape (20 corners, its fade laid first).
  hero: { borderRadius: corner(20), padding: 20, overflow: 'hidden' },
  bordered: { borderWidth: 1 },
  heroHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  heroTitle: { ...font('600'), fontSize: 17, letterSpacing: -0.2 },
  // "$12 earned" as one lockup: the dollar sign small with its top on the figure's, the word on its baseline.
  earnedRow: { flexDirection: 'row', alignItems: 'flex-end', marginTop: 18 },
  dollar: { ...font('600'), fontSize: 30, lineHeight: 34, letterSpacing: -0.5, alignSelf: 'flex-start', marginTop: 2, marginRight: 2 },
  figure: { ...font('600'), fontSize: 64, lineHeight: 64, letterSpacing: -2, marginVertical: -5, minWidth: 36 },
  earnedWord: { ...font('500'), fontSize: 19, lineHeight: 24, letterSpacing: -0.2, marginLeft: 8, marginBottom: 2 },
  heroLine: { ...font('400'), fontSize: 13, lineHeight: 19, marginTop: 10 },
  heroNote: { ...font('400'), fontSize: 12, lineHeight: 16, marginTop: 10 },
  strip: { flexDirection: 'row', marginTop: 16, paddingTop: 14, borderTopWidth: StyleSheet.hairlineWidth },
  cell: { flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: 0, gap: 2 },
  cellFigure: { ...font('600'), fontSize: 22, lineHeight: 26, letterSpacing: -0.6 },
  cellLabel: { ...font('400'), fontSize: 12, lineHeight: 16 },

  // Looks A, B and C (earningsLook): the page's own inks, the figure at 500 (the Medium Top Rule).
  // A and C sit on the page, on the section heads' edge; B is the page's card with a hairline round it.
  onPage: { paddingHorizontal: spacing.xs, paddingTop: spacing.xs, paddingBottom: spacing.sm },
  cardEdge: { borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  earnedRowCalm: { marginTop: 14 },
  earnedRowMid: { marginTop: 10 },
  figureCalm: { ...font('500'), fontSize: 56, lineHeight: 60, letterSpacing: -2, marginVertical: -4, minWidth: 32 },
  dollarCalm: { ...font('500'), fontSize: 28, lineHeight: 32, letterSpacing: -0.5, alignSelf: 'flex-start', marginTop: 4, marginRight: 2 },
  figureMid: { ...font('500'), fontSize: 44, lineHeight: 48, letterSpacing: -1.5, marginVertical: -3, minWidth: 26 },
  dollarMid: { ...font('500'), fontSize: 22, lineHeight: 26, letterSpacing: -0.4, alignSelf: 'flex-start', marginTop: 3, marginRight: 2 },
  earnedWordCalm: { ...font('500'), fontSize: 17, lineHeight: 22, letterSpacing: -0.3, marginLeft: 8, marginBottom: 3, color: colors.textMuted },
  cellFigureCalm: { ...font('500'), letterSpacing: -0.66 },
  inkText: { color: colors.text },
  inkBrand: { color: colors.brand },
  inkMuted: { color: colors.textMuted },
  ledger: { marginTop: spacing.md },
  // Where the sum turns into paid and owed: the firmer of the page's two rules.
  sumLine: { borderTopColor: colors.borderStrong },

  // A card on the sheet: the grouped list's (Archive, Change handle).
  card: { paddingTop: spacing.xl, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  cardHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
  cardTitle: { ...typography.heading, color: colors.text },
  cardCount: { ...typography.smallStrong, color: colors.textMuted, fontVariant: ['tabular-nums'] },
  cardLead: { ...typography.small, color: colors.textMuted, lineHeight: 19, marginTop: spacing.xs },
  strong: { ...font('600'), color: colors.text },

  nextLine: { ...typography.title, color: colors.text, marginTop: spacing.sm },
  ladder: { flexDirection: 'row', gap: 4, marginTop: spacing.md },
  step: { flex: 1, gap: 6 },
  track: { height: 8, borderRadius: radius.pill, backgroundColor: colors.surfaceAlt, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: radius.pill, backgroundColor: colors.brand },
  // A step's number, right under the end of its track; reached, a tick before it.
  mark: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 3, alignSelf: 'flex-end' },
  stepAt: { ...typography.small, color: colors.textMuted, textAlign: 'right', fontVariant: ['tabular-nums'] },
  stepAtOn: { ...font('600'), color: colors.text },
  rewardList: { marginTop: spacing.sm },
  reward: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: 10 },
  rowLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  rewardIcon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceAlt },
  rewardIconNext: { backgroundColor: colors.brandDim },
  rewardIconOn: { backgroundColor: colors.brand },
  rewardWords: { flex: 1, minWidth: 0 },
  rewardName: { ...typography.bodyStrong, color: colors.text },
  rewardAt: { ...typography.small, color: colors.textMuted },
  rewardAtOn: { ...typography.smallStrong, color: colors.text },
  toGo: { ...typography.smallStrong, color: colors.textMuted, fontVariant: ['tabular-nums'] },

  linkBox: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.md, height: 44, borderRadius: radius.md, backgroundColor: colors.surfaceAlt, marginTop: spacing.md },
  link: { ...typography.small, color: colors.text, flex: 1 },
  codeHit: { maxWidth: '55%' },
  code: { height: 30, paddingHorizontal: 12, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.borderStrong, alignItems: 'center', justifyContent: 'center' },
  codeText: { ...typography.smallStrong, color: colors.text },
  actions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
  plainActions: { marginTop: spacing.md },
  primary: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, height: buttonShape.height, borderRadius: buttonShape.radius, ...buttonShape.curve, backgroundColor: colors.text },
  primaryText: { ...typography.bodyStrong, color: colors.bg },
  // Wide enough for "Copied", so it never grows as it says so.
  secondary: { minWidth: 96, height: buttonShape.height, paddingHorizontal: 20, borderRadius: buttonShape.radius, ...buttonShape.curve, borderWidth: 1, borderColor: colors.borderStrong, alignItems: 'center', justifyContent: 'center' },
  secondaryText: { ...typography.bodyStrong, color: colors.text },
  tools: { marginTop: spacing.sm },

  // Downloaded from your link: label on the left, the figure on the right, hairlines between.
  linkRows: { marginTop: spacing.sm },
  linkRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: 10 },
  linkWords: { flex: 1, minWidth: 0, gap: 1 },
  linkLabel: { ...typography.body, color: colors.text },
  linkNote: { ...typography.small, color: colors.textMuted },
  linkFigure: { ...typography.heading, color: colors.text, fontVariant: ['tabular-nums'] },
  capLine: { ...typography.small, color: colors.textMuted, lineHeight: 19, marginTop: spacing.xs },

  section: { gap: spacing.sm },
  claimRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 68, paddingVertical: spacing.md, paddingHorizontal: spacing.lg },
  claimFaces: { flexDirection: 'row' },
  claimFace: { borderRadius: radius.pill, borderWidth: 2, borderColor: colors.surface },
  claimFaceOver: { marginLeft: -10 },
  claimAction: { ...typography.bodyStrong, color: colors.brand },
  claimWords: { flex: 1, minWidth: 0, gap: 1 },
  claimTitle: { ...typography.bodyStrong, color: colors.text },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
  list: plainList,
  person: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md, paddingLeft: spacing.lg },
  personPressed: { backgroundColor: colors.surfaceAlt },
  // Level with the name's line (the words carry the row's padding, so their hairline runs from the name).
  personAvatar: { marginTop: 12 },
  // The words own the hairline, so it runs from the name's left edge, not the picture's.
  personBody: { flex: 1, minWidth: 0, paddingVertical: 12, paddingRight: spacing.lg, gap: 1 },
  personTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 24 },
  personName: { ...typography.bodyStrong, color: colors.text, flex: 1, minWidth: 0 },
  personNote: { ...typography.small, color: colors.textMuted },
  reasonRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 },
  reason: { ...typography.small, color: colors.textMuted, flexShrink: 1 },
  // Not counted: an outline only, so on every court (Night's included) it never reads like the tinted "Counted".
  pill: { flexDirection: 'row', alignItems: 'center', gap: 4, height: 24, paddingHorizontal: 10, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border },
  pillText: { ...typography.smallStrong, color: colors.textMuted },
  // The check in the court's colour, the word in the text colour (Melbourne's blue falls short for small words).
  pillOn: { backgroundColor: colors.brandDim, borderColor: colors.brandDim, paddingLeft: 7 },
  pillOnText: { ...typography.smallStrong, color: colors.text },

  // The list's place while it is on its way: about one row, so the page does not jump far when it lands.
  waiting: { height: 64 },
  unknown: { ...typography.small, color: colors.textMuted, lineHeight: 19, paddingHorizontal: spacing.xs },
  empty: { alignItems: 'center', gap: spacing.xs, paddingVertical: spacing.xl },
  emptyIcon: { width: 48, height: 48, borderRadius: radius.lg, backgroundColor: colors.brandDim, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.xs },
  emptyTitle: { ...typography.heading, color: colors.text },
  emptyText: { ...typography.small, color: colors.textMuted, textAlign: 'center', lineHeight: 19 },

  foot: { gap: spacing.xs, paddingHorizontal: spacing.xs },
  footTitle: { ...typography.smallStrong, color: colors.text },
  footText: { ...typography.small, color: colors.textMuted, lineHeight: 19 },
});
