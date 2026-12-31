import { useSimTrace } from '@/lib/simTrace';
import { useFloatTopOn, useTopFadeOn } from '@/features/topBar/topFade';
import { brandShadow } from '@/theme/fillMode';
import { PRESS_DIM, PRESS_SHRINK } from '@/theme/press';
import { asTabRoute } from '@/features/navigation/tabFocus';
import { useThemedStyles } from '@/theme/ThemeProvider';
import React, { useRef } from 'react';
import { ScrollView, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { SwipePressable } from '@/components/SwipePressable';
import { router } from 'expo-router';
import { openJoinSheet } from '@/features/guest/joinAsk';
import { GuestJoinCard } from '@/features/guest/GuestFindPlayers';
import { GuestSignIn } from '@/features/guest/GuestSignIn';
import Ionicons from '@expo/vector-icons/Ionicons';

import { Avatar, Button, Screen } from '@/components/ui';
import { LiveDot } from '@/components/LiveDot';
import { InboxButton, NotificationButton } from '@/components/InboxButton';
import { TopRoundIcon, useSlimTopOn } from '@/features/topBar/TopBar';
import { useTopBarSlim } from '@/features/topBar/topBarLook';
import { lockPageSwipe } from '@/features/navigation/swipeLock';
import { money, relativeTime } from '@/lib/format';
import { useApp } from '@/store/AppContext';
import { useAiCoachOn } from '@/features/aiCoach/switch';
import { statusLabel, usePaidBooking } from '@/features/coaching/bookings';
import { CoachingTab } from '@/features/coaching/coachesFirst/CoachingTab';
import { useCoachesFirst } from '@/features/coaching/coachesFirst/reach';
import { studioLine, tabQuestions } from '@/features/coaching/studioSummary';
import { colors, font, lift, radius, spacing, typography } from '@/theme';
import { isDesktopBrowser } from '@/lib/browserDevice';
import { useTourOpen } from '@/features/tour/tourStore';
import { TipBubble } from '@/components/TipBubble';
import { forNewPlayer, learned, useTip } from '@/features/tips/tips';
import { useShownAt } from '@/features/navigation/shownAt';
import { TextScale } from '@/theme/textScale';
import { LESS_AI, LESS_AI_ROUND2, corner } from '@/theme/look';
import { noBoxes } from '@/features/noBoxes/noBoxes';
import { shownName } from '@/features/people/shownName';

/** No boxes: a guest's way in is a group of its own, so the next row stands a full step (24) under it. */
const PLAIN = noBoxes(16);

function Coaching() {
  useSimTrace('Coaching');
  const styles = useThemedStyles(styleDefinitions);
  const { coaches, users, coachingRequests, coachQuestions, currentUserId, currentUser, actions, isGuest } = useApp();
  const topBarSlim = useTopBarSlim();
  const topFade = useTopFadeOn();
  const aiCoachOn = useAiCoachOn();
  const paidBooking = usePaidBooking();
  // The slim top (topBarLook 'slim', on a phone), and the floating top (topFade '7'): the same three as round glass buttons.
  const floatTop = useFloatTopOn();
  const slimTop = useSlimTopOn() || floatTop;
  // Where the box sits on screen, so the question page can grow out of it.
  const askPill = useRef<View>(null);
  // The first time a new player opens Coaching, a tip over the box (Oct 5: it
  // was the tutorial's fifth tip). Only on this tab, never a picture of it
  // sliding in, and never under the tutorial. Whether this tab is on show is asked
  // by the tip itself (AskTip), not here (see useShownAt).
  const tourOpen = useTourOpen();
  const askTipEligible = !tourOpen && forNewPlayer(currentUser?.joinedAt);
  const openAsk = () => {
    // A guest (guest mode, Oct 17): asking needs a profile.
    if (isGuest) { openJoinSheet('ask a coach'); return; }
    learned('ask-coach');
    const pill = askPill.current;
    if (!pill) { router.push('/ask-coach'); return; }
    pill.measureInWindow((x, y, w, h) => {
      router.push(w && h ? { pathname: '/ask-coach', params: { from: [x, y, w, h].map(Math.round).join(',') } } : '/ask-coach');
    });
  };
  // Yours stay however many are asked after them; the newest fill the rest (see tabQuestions).
  const recentQuestions = tabQuestions(coachQuestions, currentUserId);
  const unanswered = coachQuestions.filter((q) => !q.removed && q.replyIds.length === 0).length;
  // Your bookings; one still at Stripe's pay page is not a booking yet.
  const myRequests = coachingRequests.filter((r) => r.userId === currentUserId && r.status !== 'awaiting-payment').sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  const myCoach = coaches.find((c) => c.userId === currentUserId);
  // A coach's own way into their studio, with where it stands: what is waiting, or how far setup has got.
  const studio = myCoach ? studioLine(myCoach, coachingRequests, coachQuestions, currentUserId) : null;
  // Everyone sees listed coaches; a coach also sees their own listing before it is listed.
  const shown = coaches.filter((c) => c.listed !== false);

  return (
    <Screen memoryKey="coaches" title="Coaching" wash slimTop={topBarSlim} fadeTop={topFade} slimRowHold={!isGuest} onRefresh={isDesktopBrowser() ? undefined : actions.refresh} right={isGuest ? <GuestSignIn floating={floatTop} /> : slimTop ? <>
          <NotificationButton round />
          <InboxButton variant="round" coaching />
          <TopRoundIcon icon="search" label="Search coaches and players" onPress={() => router.push({ pathname: '/search', params: { scope: 'coaches' } })} />
        </> :
        // Bell, chats, search: the same three, sizes and spacing as Community's header, so the chats
        // button sits in exactly the same spot on every tab (Oct 5, owner). Search opens on people (coaches).
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 18 }}>
          <NotificationButton size={25} />
          <InboxButton size={27} coaching />
          <SwipePressable accessibilityRole="link" accessibilityLabel="Search coaches and players" onPress={() => router.push({ pathname: '/search', params: { scope: 'coaches' } })} hitSlop={8}>
            <Ionicons name="search" size={23} color={colors.text} />
          </SwipePressable>
        </View>
      }>
      {/* ------------------------------ Coach studio ---------------------------- */}
      {/* Coaches only: their studio comes first, not tucked under everything else. */}
      {myCoach && studio ? (
        <SwipePressable
          accessibilityRole="link"
          accessibilityLabel={`Coach studio. ${studio.line}`}
          onPress={() => router.push('/coach-studio')}
          style={({ pressed }) => [styles.studio, pressed && styles.pressed]}
        >
          <View style={styles.studioMark}><Ionicons name="ribbon-outline" size={20} color={colors.brand} /></View>
          <View style={styles.rowWords}>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.footTitle}>Coach studio</Text>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.meta} numberOfLines={1}>{studio.line}</Text>
            {studio.doneCount < 4 ? (
              <View style={styles.studioProgress}>
                {[0, 1, 2, 3].map((i) => <View key={i} style={[styles.studioBit, i < studio.doneCount && styles.studioBitOn]} />)}
              </View>
            ) : null}
          </View>
          {studio.waiting ? <View style={styles.studioCount}><Text maxFontSizeMultiplier={TextScale.CARD} style={styles.studioCountText}>{studio.waiting}</Text></View> : null}
          <Ionicons name="chevron-forward" size={18} color={colors.textFaint} />
        </SwipePressable>
      ) : null}
      {/* ------------------------------ Ask a coach ----------------------------- */}
      <View style={[styles.section, myCoach ? null : styles.sectionFirst]}>
        <View style={styles.sectionRow}>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.sectionTitle}>Ask a coach</Text>
          {LESS_AI ? null : <Text maxFontSizeMultiplier={TextScale.CHROME} style={styles.sectionCount}>free</Text>}
        </View>
      </View>
      {/* The first-visit tip, in the page's flow just above the box and pointing down at it:
          it covers nothing (not the note under the box, the one place the tab says asking is
          public), and the box eases back up once it is closed. */}
      <AskTip eligible={askTipEligible} style={styles.askTip} />
      {/* Tapped, this box grows and lifts into the full question page (see ask-coach), where you type from the start. */}
      <SwipePressable
        ref={askPill}
        accessibilityRole="button"
        accessibilityLabel="Ask a coach a question"
        onPress={openAsk}
        style={({ pressed }) => [styles.askField, pressed && styles.askFieldPressed]}
      >
        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.askPlaceholder}>Your question</Text>
        <View style={styles.askGo}><Ionicons name="arrow-forward" size={16} color={colors.brandInk} /></View>
      </SwipePressable>
      {/* No promise nobody can keep: until coaches are on, the note says what really happens.
          This is the one place the tab says asking is public (and, once coaches are on, that
          they are verified), so the header and the Coaches section don't repeat it. */}
      {/* Oct 25 ("D all for less ai", item 7): the line goes; the question page itself says "Free and public." */}
      {LESS_AI_ROUND2 ? null : <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.askNote}>{shown.length ? 'Public. A verified coach answers, usually within a day.' : 'Public. Your question stays up until a coach answers.'}</Text>}
      {/* A guest with no coach to show yet (only public adults' listings show signed out): the way in, in the page. */}
      {isGuest && !shown.length ? <GuestJoinCard body="Make a free account to ask a coach about your game and see coaches near you." /> : null}
      {/* The AI coach shows up here once it is switched on (its key added on the server). */}
      {aiCoachOn ? (
        <SwipePressable accessibilityRole="link" accessibilityLabel="AI coach" onPress={() => router.push('/ai-coach')} style={({ pressed }) => [styles.ai, PLAIN && isGuest && !shown.length && styles.aiAfterGuest, pressed && styles.pressed]}>
          {/* Just "AI coach" and a chevron (Oct 25, item 7): no sparkle tile, no sales line. */}
          {LESS_AI_ROUND2 ? null : <View style={styles.aiMark}><Ionicons name="sparkles" size={16} color={colors.brand} /></View>}
          <View style={styles.rowWords}>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.footTitle}>AI coach</Text>
            {LESS_AI_ROUND2 ? null : <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.meta}>A weekly plan, and answers any time.</Text>}
          </View>
          <Ionicons name="chevron-forward" size={16} color={colors.textFaint} />
        </SwipePressable>
      ) : null}
      {/* ------------------------------ Coaches ---------------------------------- */}
      <View style={styles.section}>
        <View style={styles.sectionRow}>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.sectionTitle}>Coaches</Text>
          {/* A visitor sees no bare "0" (Nov 27). */}
          {isGuest && !shown.length ? null : <Text maxFontSizeMultiplier={TextScale.CHROME} style={styles.sectionCount}>{shown.length}</Text>}
        </View>
      </View>
      {shown.length === 0 ? (
        <View style={styles.none}>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.noneTitle}>No coaches yet</Text>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.noneBody}>We’re approving the first ones now.</Text>
          {/* Applying to coach needs an account: a visitor isn't asked before having one (Nov 27). */}
          {currentUser?.isCoach || isGuest ? null : (
            <Button label="Apply to coach" variant="secondary" onPress={() => router.push('/coach-apply?from=app')} />
          )}
        </View>
      ) : (
        <ScrollView
          horizontal
          nativeID="coach-rail"
          onTouchStart={() => lockPageSwipe(true)}
          onTouchEnd={() => lockPageSwipe(false)}
          onTouchCancel={() => lockPageSwipe(false)}
          showsHorizontalScrollIndicator={false}
          style={styles.rail}
          contentContainerStyle={styles.railRow}
        >
          {shown.map((coach) => {
            const user = users.find((u) => u.id === coach.userId);
            const price = coach.services.length ? Math.min(...coach.services.map((s) => s.priceCents)) : 0;
            return (
              <SwipePressable key={coach.id} accessibilityRole="link" onPress={() => router.push(`/coach/${coach.id}`)} style={({ pressed }) => [styles.coachCard, pressed && styles.pressed]}>
                {/* The coach's own picture colour, the same as on their page and in Messages (Oct 20 sweep: Tomás was beige here, blue everywhere else). */}
                <Avatar name={user?.name ?? 'Coach'} seed={user?.avatarSeed ?? coach.id} uri={user?.avatarUrl} size={64} />
                <View style={styles.coachWords}>
                  {/* The whole card is the coach's page; the name is not a second door. */}
                  <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.coachName} numberOfLines={1}>{user?.name}</Text>
                  {/* The hand-made look (Oct 24): their headline on one line, and what they coach on the muted line under it. */}
                  {LESS_AI && coach.headline ? <>
                  <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.meta} numberOfLines={1}>{coach.headline}</Text>
                  {coach.specialties.length ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.meta} numberOfLines={1}>{coach.specialties.slice(0, 2).map((x) => x.charAt(0).toUpperCase() + x.slice(1)).join(' & ')}</Text> : null}
                  </> : <>
                  <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.meta} numberOfLines={1}>{coach.credentials[0]}</Text>
                  <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.meta} numberOfLines={1}>{coach.specialties.slice(0, 2).map((x) => x.charAt(0).toUpperCase() + x.slice(1)).join(' & ')}</Text>
                  </>}
                </View>
                <View style={styles.coachFoot}>
                  {coach.ratingCount ? (
                    <View style={[styles.metaRow, styles.footRating]}>
                      <Ionicons name="star" size={12} color={colors.text} />
                      <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.rating}>{coach.ratingAvg.toFixed(1)}</Text>
                      <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.meta}>· {coach.ratingCount}</Text>
                    </View>
                  ) : <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.meta}>New</Text>}
                  {/* Prices only where paid booking is open (admins, until it is released): no "Booking soon" placeholders. */}
                  {paidBooking && coach.payoutsReady !== false && price ? <View style={styles.priceTag}><Text maxFontSizeMultiplier={TextScale.CARD} style={styles.priceText}>from {money(price)}</Text></View> : null}
                </View>
              </SwipePressable>
            );
          })}
        </ScrollView>
      )}

      {/* ------------------------------ Questions -------------------------------- */}
      {(recentQuestions.length || myRequests.length) ? (
        <>
          <View style={styles.section}>
            <View style={styles.sectionRow}>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.sectionTitle}>Questions</Text>
              <Text maxFontSizeMultiplier={TextScale.CHROME} style={styles.sectionCount}>{unanswered ? `${unanswered} waiting` : 'all answered'}</Text>
            </View>
            {/* No explainer line: a private booking already says "Private, with <coach>" and carries a lock. */}
          </View>
          <View style={styles.group}>
            {[
              ...recentQuestions.map((question) => ({ key: `q-${question.id}`, at: question.createdAt, question, request: null as (typeof myRequests)[number] | null })),
              ...myRequests.map((request) => ({ key: `r-${request.id}`, at: request.createdAt, question: null as (typeof recentQuestions)[number] | null, request })),
            ]
              .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
              .map((entry, index) => {
                if (entry.question) {
                  const question = entry.question;
                  const author = users.find((u) => u.id === question.authorId);
                  const waiting = question.replyIds.length === 0;
                  return (
                    <SwipePressable
                      key={entry.key}
                      accessibilityRole="link"
                      onPress={() => router.push(`/coach-question/${question.id}`)}
                      style={({ pressed }) => [styles.row, index > 0 && styles.rowLine, pressed && styles.pressed]}
                    >
                      <View style={styles.rowWords}>
                        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.rowTitle} numberOfLines={2}>{question.title}</Text>
                        <View style={styles.metaRow}>
                          {waiting ? <View style={styles.dotSlot}><LiveDot size={7} /></View> : LESS_AI ? null : <Ionicons name="checkmark-circle" size={13} color={colors.success} />}
                          {/* The whole row is the question; the name is not a second door. */}
                          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.meta}>
                            {waiting ? 'Waiting for a coach' : question.resolved ? 'Answered' : `${question.replyIds.length} ${question.replyIds.length === 1 ? 'reply' : 'replies'}`} · {question.authorId === currentUserId ? 'You' : author ? shownName(author) : 'A player'} · {relativeTime(question.createdAt)}
                          </Text>
                        </View>
                      </View>
                      <Ionicons name="chevron-forward" size={16} color={colors.textFaint} />
                    </SwipePressable>
                  );
                }
                const r = entry.request!;
                const coach = coaches.find((c) => c.id === r.coachId);
                const coachUser = users.find((u) => u.id === coach?.userId);
                const service = coach?.services.find((x) => x.id === r.serviceId);
                const waiting = r.status === 'submitted' || r.status === 'in-review';
                return (
                  <SwipePressable key={entry.key} accessibilityRole="link" onPress={() => router.push(`/coach-request/${r.id}`)} style={({ pressed }) => [styles.row, index > 0 && styles.rowLine, pressed && styles.pressed]}>
                    <View style={styles.rowWords}>
                      <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.rowTitle} numberOfLines={2}>{r.question || service?.title || 'Coaching request'}</Text>
                      <View style={styles.metaRow}>
                        {waiting ? <View style={styles.dotSlot}><LiveDot size={7} /></View> : LESS_AI ? null : <Ionicons name="checkmark-circle" size={13} color={colors.success} />}
                        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.meta} numberOfLines={1}>
                          {statusLabel(r)} · Private, with {coachUser?.name ?? 'a coach'} · {relativeTime(r.createdAt)}
                        </Text>
                      </View>
                    </View>
                    <Ionicons name="lock-closed-outline" size={14} color={colors.textFaint} />
                  </SwipePressable>
                );
              })}
          </View>
        </>
      ) : null}

      {/* --------------------------- Coach on CourtSide -------------------------- */}
      {/* A coach with a studio has the card at the top (it counts the questions too). */}
      {myCoach ? null : currentUser?.isCoach ? (
        <SwipePressable accessibilityRole="link" onPress={() => router.push('/coach-inbox')} style={({ pressed }) => [styles.foot, pressed && styles.pressed]}>
          <View style={styles.rowWords}>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.footTitle}>{unanswered} {unanswered === 1 ? 'question needs' : 'questions need'} an answer</Text>
          </View>
          <Ionicons name="arrow-forward" size={18} color={colors.text} />
        </SwipePressable>
      ) : shown.length === 0 ? null : LESS_AI ? (
        // A plain text link, not a card (Oct 24).
        <SwipePressable accessibilityRole="link" accessibilityLabel="Apply to be a coach" onPress={() => router.push('/coach-apply?from=app')} hitSlop={8} style={({ pressed }) => [styles.applyLink, pressed && styles.pressed]}>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.meta}>Coach? <Text style={styles.applyLinkWord}>Apply to get listed</Text></Text>
        </SwipePressable>
      ) : (
        <SwipePressable accessibilityRole="link" accessibilityLabel="Apply to be a coach" onPress={() => router.push('/coach-apply?from=app')} style={({ pressed }) => [styles.foot, pressed && styles.pressed]}>
          <View style={styles.rowWords}>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.footTitle}>Coach on CourtSide</Text>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.meta}>Apply to get listed.</Text>
          </View>
          <Ionicons name="arrow-forward" size={18} color={colors.text} />
        </SwipePressable>
      )}
    </Screen>
  );
}

const styleDefinitions = StyleSheet.create({
  pressed: { opacity: PRESS_DIM },
  askNote: { ...typography.small, color: colors.textMuted, lineHeight: 18, paddingTop: spacing.sm, paddingLeft: 2 },
  // The tip above the box, a little air between its pointer and the box's top edge.
  askTip: { paddingBottom: spacing.sm },
  // The way in is a question you could start typing, not a card about asking.
  askField: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md,
    paddingLeft: spacing.lg, paddingRight: 6, paddingVertical: 6, minHeight: 52,
    ...lift, borderRadius: radius.pill, backgroundColor: colors.surface,
  },
  askFieldPressed: { transform: [{ scale: PRESS_SHRINK }] },
  askPlaceholder: { ...typography.body, fontSize: 16, color: colors.textFaint, flex: 1 },
  askGo: { width: 38, height: 38, borderRadius: 19, backgroundColor: colors.brand, alignItems: 'center', justifyContent: 'center', ...(LESS_AI ? null : brandShadow) },
  applyLink: { alignSelf: 'flex-start', marginTop: spacing.xl, paddingVertical: spacing.sm },
  applyLinkWord: { color: colors.brand, ...font('500') },
  // Everything else is rows on hairlines, not boxes.
  list: { marginTop: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: 14, paddingHorizontal: spacing.lg },
  rowLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  rowWords: { flex: 1, gap: 5, minWidth: 0 },
  rowTitle: { ...typography.body, ...font('500'), color: colors.text, lineHeight: 21 },
  // The dot takes the tick's room, so the words after either start at the same place.
  dotSlot: { width: 13, alignItems: 'center' },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  meta: { ...typography.small, color: colors.textMuted, lineHeight: 18 },
  section: { gap: 3, paddingTop: spacing.xxl, paddingBottom: spacing.md },
  sectionFirst: { paddingTop: spacing.sm },
  sectionRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: spacing.md },
  sectionCount: { ...typography.small, color: colors.textFaint },
  group: { ...(LESS_AI ? { borderWidth: 1, borderColor: colors.border } : lift), borderRadius: corner(20), backgroundColor: colors.surface, overflow: 'hidden' },
  sectionTitle: { ...typography.heading, color: colors.text },
  none: { gap: spacing.sm, paddingVertical: spacing.lg, alignItems: 'flex-start' },
  noneTitle: { ...typography.heading, color: colors.text },
  noneBody: { ...typography.small, color: colors.textMuted, lineHeight: 19, marginBottom: spacing.sm },
  coach: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: 14, paddingHorizontal: spacing.lg },
  // Room above and below so the cards' shadows are not cut off by the scroller.
  rail: { flexGrow: 0, marginHorizontal: -spacing.lg, marginVertical: -spacing.md },
  railRow: { gap: spacing.md, paddingHorizontal: spacing.lg, paddingTop: spacing.md + spacing.xs, paddingBottom: spacing.lg + spacing.xs },
  coachCard: { ...(LESS_AI ? { borderWidth: 1, borderColor: colors.border } : lift), width: 176, gap: spacing.md, padding: spacing.lg, borderRadius: corner(20), backgroundColor: colors.surface },
  coachWords: { gap: 3 },
  coachName: { ...typography.bodyStrong, color: colors.text },
  // The stars and the price fit the card's 144 points (Nov 3 sweep: the pill ran 10 points past the line); with
  // big text the price drops under the stars rather than being cut off at the card's edge.
  coachFoot: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm, rowGap: 6, ...(LESS_AI ? { marginTop: 'auto' } : { paddingTop: spacing.sm, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border }) },
  footRating: { gap: 4 },
  priceTag: { paddingHorizontal: 7, paddingVertical: 3, borderRadius: radius.pill, backgroundColor: colors.brandDim },
  priceText: { ...typography.caption, color: colors.brand },
  name: { ...typography.body, ...font('500'), fontSize: 16, color: colors.text },
  rating: { ...typography.smallStrong, color: colors.text },
  priceCol: { alignItems: 'flex-end', gap: 2 },
  price: { ...typography.bodyStrong, color: colors.text, fontVariant: ['tabular-nums'] },
  foot: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.lg, marginTop: spacing.xl, borderRadius: corner(20), borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border, backgroundColor: colors.surface },
  footTitle: { ...typography.body, ...font('500'), fontSize: 16, color: colors.text },
  studio: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginTop: spacing.sm, padding: spacing.lg, borderRadius: corner(20), borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border, backgroundColor: colors.surface },
  studioMark: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.brandDim, alignItems: 'center', justifyContent: 'center' },
  studioProgress: { flexDirection: 'row', gap: 3, marginTop: 4, maxWidth: 140 },
  studioBit: { flex: 1, height: 3, borderRadius: 2, backgroundColor: colors.surfaceAlt },
  studioBitOn: { backgroundColor: colors.brand },
  studioCount: { minWidth: 24, height: 24, paddingHorizontal: 7, borderRadius: 12, backgroundColor: colors.brand, alignItems: 'center', justifyContent: 'center' },
  studioCountText: { ...typography.caption, letterSpacing: 0, color: colors.brandInk, fontVariant: ['tabular-nums'] },
  aiAfterGuest: { marginTop: spacing.xl },
  ai: { ...(LESS_AI ? { borderWidth: 1, borderColor: colors.border } : lift), flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginTop: spacing.lg, paddingVertical: spacing.md, paddingHorizontal: spacing.lg, borderRadius: corner(20), backgroundColor: colors.surface },
  aiMark: { width: 34, height: 34, borderRadius: 17, backgroundColor: colors.brandDim, alignItems: 'center', justifyContent: 'center' },
});

/**
 * The box's first-visit tip, while Coaching is the page on show. It asks that itself, so a page
 * opening anywhere redraws this, not the whole tab (see useShownAt).
 */
function AskTip({ eligible, style }: { eligible: boolean; style: StyleProp<ViewStyle> }) {
  const askTip = useTip('ask-coach', useShownAt('/coaches') && eligible);
  return <TipBubble tip="ask-coach" shown={askTip.shown} onClose={askTip.close} pointer="down" inline on="page" style={style} />;
}

/** The tab with the coaches first (owner's pick, Dec 14), or the one above: coachesFirst/reach says which. */
function CoachingPage() {
  return useCoachesFirst() ? <CoachingTab /> : <Coaching />;
}

export default asTabRoute(CoachingPage, '/coaches');
