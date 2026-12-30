import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Keyboard, Platform, StyleSheet, Text, View, type ScrollView } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import Reanimated, { FadeIn, FadeInDown } from 'react-native-reanimated';

import { InkButton } from '@/components/plain/Plain';
import { Bone, Breathing } from '@/components/Skeleton';
import { Avatar, Field, GlideHeight, Screen, Toggle } from '@/components/ui';
import { glowInks } from '@/components/tennis/CourtGlow';
import type { Coach, Lesson, LessonPeople, User } from '@/data/types';
import { coachFacts, readableReviews } from '@/features/coaching/coachesFirst/model';
import { Note } from '@/features/coaching/coachesFirst/Parts';
import { firstOf, oneParagraph } from '@/features/coaching/coachesFirst/words';
import { openJoinSheet } from '@/features/guest/joinAsk';
import { addToCalendar } from '@/features/lessons/calendar';
import { barredWords } from '@/features/lessons/barred';
import { Band, BandHead, BigFigure, DayBars, Figures, FootBar, GlowFace, Tile, Tiles, Title, WayRow, WeekArrows } from '@/features/lessons/look';
import { PEOPLE_WORDS, addDays, byDay, dayDate, dayKey, dayLong, dayTop, dayWords, lengthWords, priceEach, priceWords, sizesOf, timeIn, totalFor, zoneNote } from '@/features/lessons/times';
import { useLessonPage } from '@/features/lessons/useLessons';
import { useMessage } from '@/features/lessons/useMessage';
import { openOffer } from '@/features/lessons/week';
import { formatMiles, milesBetween } from '@/features/players/geo';
import { homeFor, homeIsKnown } from '@/features/players/positions';
import { cutWords } from '@/lib/cutWords';
import { goBack, openOrReturn } from '@/lib/goBack';
import * as haptics from '@/lib/haptics';
import { show as showToast } from '@/lib/toast';
import { useIsFocused } from '@/lib/useIsFocused';
import { useStillLoading } from '@/lib/useStillLoading';
import { useApp } from '@/store/AppContext';
import { colors, font, spacing, typography } from '@/theme';
import { TextScale } from '@/theme/textScale';
import { useThemedStyles } from '@/theme/ThemeProvider';

/** Days shown at once, and how many weeks of them there are (players book three weeks out). */
const WEEK = 7;
const WEEKS = 4;
const TILE_WORDS: Record<LessonPeople, string> = { 1: 'Just me', 2: PEOPLE_WORDS[2], 4: PEOPLE_WORDS[4] };

/**
 * Booking a lesson, all on one page (Dec 30, 2026, owner's pick "Your week"; migration 290): who is playing, the day, the
 * time, and a bar at the foot that says it back in full beside Book. Booked at once; the coach hears of it. A parent books
 * for their child here, with no name or age asked. A visitor sees the same and is asked to join at Book.
 */
export default function BookLesson() {
  const { coach: coachId, start, minutes, people } = useLocalSearchParams<{ coach?: string; start?: string; minutes?: string; people?: string }>();
  const { coaches, users, currentUserId, isGuest, guestLoaded } = useApp();
  const loading = useStillLoading() || (isGuest && !guestLoaded);
  const coach = coaches.find((c) => c.id === coachId);
  const user = users.find((u) => u.id === coach?.userId);
  // Their own page has no booking for them: the studio has their week.
  const own = !!coach && coach.userId === currentUserId;
  const gone = own || (!loading && (!coach || !user));
  const focused = useIsFocused();
  useEffect(() => {
    if (!gone || !focused) return;
    // (A coach who logged in from their own times: the studio, where those are theirs to change.)
    if (own) { router.replace('/coach-studio'); return; }
    showToast({ title: 'This coach isn’t taking lessons right now', icon: 'calendar-outline' });
    goBack(coachId ? `/coach/${coachId}` : '/coaches');
  }, [gone, focused]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!coach || !user || gone) return <Screen title="Book a lesson" compactTitle bar={false} onBack={() => goBack('/coaches')}><Places /></Screen>;
  return <Booking key={coach.id} coach={coach} user={user} start={start} length={Number(minutes) || undefined} size={people === '2' ? 2 : people === '4' ? 4 : 1} />;
}

function Booking({ coach, user, start, length, size: asked }: { coach: Coach; user: User; start?: string; length?: number; size: LessonPeople }) {
  const styles = useThemedStyles(styleDefinitions);
  const { currentUser, isGuest, coachReviews, reportedIds, blockedIds, users, detectedCoords, lessons, actions } = useApp();
  const { page, failed, again } = useLessonPage(coach.id);
  const first = firstOf(user.name, 'your coach');
  const scroller = useRef<ScrollView | null>(null);

  // ---- What is picked ----
  const [minutes, setMinutes] = useState<number | null>(length ?? null);
  const [people, setPeople] = useState<LessonPeople>(asked);
  const [time, setTime] = useState<string | null>(start && length && Number.isFinite(Date.parse(start)) ? new Date(start).toISOString() : null);
  const [picked, setPicked] = useState<string | null>(null);
  const [turned, setTurned] = useState<number | null>(null);
  const [child, setChild] = useState(false);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [booked, setBooked] = useState<Lesson | null>(null);

  const offer = page?.offers.find((o) => o.minutes === minutes) ?? (page ? openOffer(page.offers) : undefined);
  const tz = page?.tz ?? 'America/New_York';
  const days = useMemo(() => byDay(offer?.times ?? [], tz), [offer, tz]);
  const sizes = offer ? sizesOf(offer) : [1 as const];
  const size = sizes.includes(people as never) ? people : 1;
  // A time someone else took while the page was open is let go, and said.
  const has = (t: string | null) => !!t && !!offer?.times.some((x) => Date.parse(x) === Date.parse(t));
  const chosen = has(time) && offer?.minutes === minutes ? time : null;
  const day = (picked && days.some((d) => d.day === picked) ? picked : null) ?? (chosen ? dayKey(chosen, tz) : days[0]?.day ?? null);
  const times = days.find((d) => d.day === day)?.times ?? [];

  const today = dayKey(new Date(), tz);
  const weekOf = (key: string | null) => (key ? Math.max(0, Math.min(WEEKS - 1, Math.floor((dayDate(key).getTime() - dayDate(today).getTime()) / 86_400_000 / WEEK))) : 0);
  const week = turned ?? weekOf(day);
  const lastWeek = weekOf(days[days.length - 1]?.day ?? null);
  const shown = Array.from({ length: WEEK }, (_, i) => addDays(today, week * WEEK + i));
  const turn = (by: number) => { setTurned(week + by); };

  const price = totalFor(offer, size);
  const pay = price === null ? `Ask ${first} for the price.` : price === 0 ? 'Free.' : `Pay ${first} ${priceWords(price)}${size > 1 ? ' in all,' : ''} in person.`;
  const barred = barredWords(currentUser, isGuest);

  // The page is read again every minute. When the coach changed a length, a price or the park meanwhile, a picked time is
  // let go and said: Book never books something else than what was picked.
  const terms = page ? JSON.stringify([page.place.name, page.offers.map((o) => [o.minutes, o.price, o.duo, o.group])]) : null;
  const agreed = useRef<string | null>(null);
  useEffect(() => {
    const before = agreed.current;
    agreed.current = terms ?? before;
    if (!terms || !before || terms === before || !time) return;
    setTime(null);
    setError(`${first} just changed their lessons. Pick again.`);
  }, [terms]); // eslint-disable-line react-hooks/exhaustive-deps
  // A try that seemed to fail may have gone through, its answer lost on the way: looked up whenever the times are read again.
  const [tried, setTried] = useState<string | null>(null);
  useEffect(() => { if (tried && !booked && !busy) void actions.loadLessons(); }, [page, tried]); // eslint-disable-line react-hooks/exhaustive-deps
  const through = tried && !booked && !busy && Array.isArray(lessons) ? lessons.find((l) => l.coachId === coach.id && !l.yours && !l.cancelledBy && Date.parse(l.startsAt) === Date.parse(tried)) : undefined;
  useEffect(() => { if (through) { setBooked(through); scroller.current?.scrollTo({ y: 0, animated: false }); } }, [through]);

  const book = async () => {
    if (busy || booked || !chosen || !offer || !page) return;
    if (isGuest) { openJoinSheet(`book a lesson with ${first}`, { who: first, target: { href: `/book-lesson?coach=${encodeURIComponent(coach.id)}&start=${encodeURIComponent(chosen)}&minutes=${offer.minutes}&people=${size}` } }); return; }
    Keyboard.dismiss();
    setBusy(true);
    setError('');
    try {
      const id = await actions.bookLesson(coach.id, chosen, offer.minutes, size, price, page.place.name, child, note.trim());
      haptics.commit();
      setBooked({ id, coachId: coach.id, coachUserId: coach.userId, playerId: currentUser?.id ?? null, heldFor: null, startsAt: chosen, endsAt: new Date(Date.parse(chosen) + offer.minutes * 60_000).toISOString(), tz, people: size, price, place: page.place, forChild: child, note: note.trim() || null, cancelledBy: null, yours: false });
      scroller.current?.scrollTo({ y: 0, animated: false });
    } catch (e) { setTried(chosen); setError(e instanceof Error ? e.message : 'That didn’t go through.'); } finally { setBusy(false); }
  };

  // ---- Who they are, in three numbers ----
  const known = currentUser && homeIsKnown(currentUser, detectedCoords) ? homeFor(currentUser, detectedCoords) : null;
  const { lat, lng } = page?.place ?? {};
  const miles = known && lat !== undefined && lng !== undefined ? formatMiles(milesBetween(known, { lat, lng })) : null;
  const reply = coachFacts(coach).find((f) => f.unit);
  const figures = [
    coach.ratingCount ? { figure: coach.ratingAvg.toFixed(1), label: `${coach.ratingCount} ${coach.ratingCount === 1 ? 'review' : 'reviews'}` } : { figure: 'New', label: 'No reviews yet' },
    ...(offer ? [{ figure: offer.price === null ? 'Ask' : priceWords(offer.price), label: `${lengthWords(offer.minutes)}, private` }] : []),
    ...(miles ? [{ figure: miles.split(' ')[0], unit: miles.split(' ').slice(1).join(' ') || undefined, label: 'From you' }] : reply ? [{ figure: reply.figure, unit: reply.unit, label: 'To reply' }] : []),
  ];
  const review = readableReviews(coachReviews, coach.id, reportedIds, blockedIds).find((r) => r.rating >= 4 && r.body.trim());
  const writer = review ? users.find((u) => u.id === review.authorId) : undefined;
  const zone = page ? zoneNote(page.tz) : null;
  const toCoach = () => openOrReturn(`/coach/${coach.id}`, (r) => r.name === 'coach/[id]' && (r.params as { id?: string } | undefined)?.id === coach.id);

  if (booked) return <Booked lesson={booked} coach={user} me={currentUser} />;
  const full = !!page && page.offers.every((o) => !o.times.length);
  const ready = !!page && !!offer && !barred && !full;
  return (
    <View style={styles.page}>
      <View style={styles.fill}>
        <Screen title="Book a lesson" compactTitle bar={false} topGlow={150} scrollRef={scroller} onBack={() => goBack(`/coach/${coach.id}`)}>
          <Band>
            <View style={styles.who}>
              <GlowFace><Avatar name={user.name} seed={user.avatarSeed} uri={user.avatarUrl} size={60} /></GlowFace>
              <View style={styles.words}>
                <Text maxFontSizeMultiplier={TextScale.CARD} numberOfLines={2} style={styles.name}>{user.name}</Text>
                <Text maxFontSizeMultiplier={TextScale.CARD} numberOfLines={2} style={[styles.where, { color: glowInks().words }]}>{page ? page.place.name : 'Coach'}</Text>
              </View>
            </View>
            <Figures items={figures} />
          </Band>

          {failed ? <Note title="Couldn’t load the lesson times" line="Check your connection and try again." action={{ label: 'Try again', onPress: again }} />
            : page === undefined ? <Places />
            : !page || !offer ? <Note title={`${first} isn’t taking lessons right now`} line="Send a message to ask about a time." />
            : barred ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.barred}>{barred}</Text>
            : full ? <Note title={`${first} is fully booked`} line="No open times in the next three weeks. Send a message to ask about another one." />
            : (
              <>
                {page.offers.length > 1 ? (
                  <>
                    <Title>How long?</Title>
                    <Tiles label="How long">{page.offers.map((o) => <Tile key={o.minutes} words={lengthWords(o.minutes)} line={o.price === null ? 'Ask' : priceWords(o.price)} on={o.minutes === offer.minutes} onPress={() => { haptics.untap(); setError(''); setMinutes(o.minutes); if (time && !o.times.some((x) => Date.parse(x) === Date.parse(time))) setTime(null); }} />)}</Tiles>
                  </>
                ) : null}
                {sizes.length > 1 ? (
                  <>
                    <Title>Who’s playing?</Title>
                    <Tiles label="Who’s playing">{sizes.map((n) => <Tile key={n} words={TILE_WORDS[n]} line={n === 1 ? (offer.price === null ? 'Ask' : priceWords(offer.price)) : priceEach(n === 2 ? offer.duo! : offer.group!)} on={n === size} onPress={() => { haptics.untap(); setPeople(n); }} />)}</Tiles>
                  </>
                ) : null}

                {days.length ? (
                <>
                <Title right={lastWeek ? <WeekArrows back={week > 0 ? () => turn(-1) : undefined} on={week < lastWeek ? () => turn(1) : undefined} /> : undefined}>Pick a day</Title>
                <DayBars fill label="Pick a day" picked={day} onPick={(key) => { setPicked(key); setTurned(week); setTime(null); }} days={shown.map((key) => {
                  const n = days.find((d) => d.day === key)?.times.length ?? 0;
                  return { key, top: dayTop(key, tz), date: String(dayDate(key).getUTCDate()), a11y: `${dayLong(key)}, ${n ? `${n} open ${n === 1 ? 'time' : 'times'}` : 'nothing open'}`, full: 0, open: n, count: n ? String(n) : undefined, disabled: !n };
                })} />

                <Title right={day ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.small}>{dayLong(day)}</Text> : undefined}>Pick a time</Title>
                <GlideHeight>
                  <Tiles label="Pick a time">
                    {times.map((t) => <Tile key={t} basis="33.33%" third words={timeIn(t, tz)} a11y={`${dayLong(day!)} at ${timeIn(t, tz)}`} on={!!chosen && Date.parse(t) === Date.parse(chosen)} onPress={() => { haptics.untap(); setError(''); setPicked(day); setMinutes(offer.minutes); setTime(t); }} />)}
                  </Tiles>
                </GlideHeight>
                </>
                ) : <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.barred}>{`No open times for ${lengthWords(offer.minutes)} in the next three weeks. Try another length.`}</Text>}
                {zone ? <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.small, styles.under]}>{zone}</Text> : null}
                {page.note ? <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.small, styles.under]}>“{page.note}”</Text> : null}

                {isGuest ? null : (
                  <>
                    <Title>{`Anything ${first} should know?`}</Title>
                    <View style={styles.note}><Field value={note} onChangeText={(v) => setNote(cutWords(v, 280))} maxLength={280} accessibilityLabel={`Note for ${first}`} placeholder="Your level, what you want to work on" multiline minHeight={64} /></View>
                    <View style={styles.child}>
                      <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.rowName, styles.words]}>It’s for my child</Text>
                      <Toggle haptic value={child} onChange={setChild} accessibilityLabel="It’s for my child" />
                    </View>
                  </>
                )}
                {review ? <WayRow last title={`“${cutWords(oneParagraph(review.body), 90)}${oneParagraph(review.body).length > 90 ? '…' : ''}”`} line={writer?.name ?? 'A player'} spoken={`Review by ${writer?.name ?? 'a player'}. See ${first}’s page`} onPress={toCoach} /> : null}
                <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.small, styles.under]}>{first} sees your name and note. You can cancel until it starts.</Text>
              </>
            )}
        </Screen>
      </View>
      {ready ? (
        <FootBar>
          {error ? <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text> : null}
          <View style={styles.footRow}>
            <View style={styles.words} accessibilityLiveRegion="polite">
              <Text maxFontSizeMultiplier={TextScale.CARD} numberOfLines={2} style={styles.footTitle}>{chosen ? `${dayWords(dayKey(chosen, tz), tz)} at ${timeIn(chosen, tz)}` : time && offer.minutes === minutes ? 'That time was just taken' : 'Pick a time'}</Text>
              <Text maxFontSizeMultiplier={TextScale.CARD} numberOfLines={2} style={styles.small}>{lengthWords(offer.minutes)}. {pay}</Text>
            </View>
            <InkButton tone="brand" label="Book" accessibilityLabel={chosen ? `Book it, ${dayLong(dayKey(chosen, tz))} at ${timeIn(chosen, tz)}` : 'Book'} disabled={!chosen} loading={busy} onPress={() => { void book(); }} style={styles.book} />
          </View>
        </FootBar>
      ) : null}
    </View>
  );
}

/** It went through: the same page says so, the time large where the coach was, with what to do next. */
function Booked({ lesson: l, coach, me }: { lesson: Lesson; coach: User; me: User | null }) {
  const styles = useThemedStyles(styleDefinitions);
  const first = firstOf(coach.name, 'your coach');
  const { messaging, message } = useMessage(coach, (then) => then());
  const day = dayWords(dayKey(l.startsAt, l.tz), l.tz);
  // Reminders are phone alerts (remind_lessons), so none on the website, nor for a lesson about to come round.
  const reminded = Platform.OS !== 'web' && Date.parse(l.startsAt) - Date.now() > 26 * 3_600_000;
  useEffect(() => { AccessibilityInfo.announceForAccessibility(`Your lesson is booked. ${day} at ${timeIn(l.startsAt, l.tz)}`); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const calendar = () => { void addToCalendar(l, `Tennis lesson with ${coach.name}`).catch(() => showToast({ title: 'Couldn’t open a calendar', icon: 'alert-circle-outline' })); };
  const done = () => goBack(`/coach/${l.coachId}`);
  // Cancelled on the lesson's own sheet, opened from here: this page has nothing left to say.
  const { lessons } = useApp();
  const focused = useIsFocused();
  const off = Array.isArray(lessons) && !!lessons.find((x) => x.id === l.id)?.cancelledBy;
  useEffect(() => { if (off && focused) done(); }, [off, focused]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Screen title="You’re booked" compactTitle bar={false} topGlow={190} onBack={done}>
      <Band>
        <Reanimated.View entering={FadeInDown.duration(320)}>
          <BandHead title={`Lesson with ${first}`} />
          <BigFigure figure={timeIn(l.startsAt, l.tz)} after={day.replace(/^To/, 'to')} />
          <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.where, { color: glowInks().words }]}>{[l.place.name, lengthWords((Date.parse(l.endsAt) - Date.parse(l.startsAt)) / 60_000), l.price ? `${priceWords(l.price)} in person` : l.price === 0 ? 'free' : null].filter(Boolean).join(' · ')}</Text>
        </Reanimated.View>
        <View style={styles.faces}>
          {[me, coach].flatMap((u, i) => (u ? [<Reanimated.View key={u.id} entering={FadeIn.duration(240).delay(200 + i * 60)}><GlowFace><Avatar name={u.name} seed={u.avatarSeed} uri={u.avatarUrl} size={52} /></GlowFace></Reanimated.View>] : []))}
        </View>
      </Band>
      <Text maxFontSizeMultiplier={TextScale.BODY} style={styles.knows}>{first} knows. {reminded ? 'You’ll get a reminder before it.' : 'Add it to your calendar so you don’t forget.'}</Text>
      <InkButton tone="brand" label="Add to calendar" onPress={calendar} style={styles.wide} />
      <View style={styles.after}>
        <WayRow title={`Message ${first}`} line="Ask about anything before you meet" onPress={() => { void message(); }} spoken={`Message ${first}`} right={messaging ? <View /> : undefined} />
        <WayRow last title="See the lesson" line="Change your mind? Cancel it there" onPress={() => router.push({ pathname: '/lesson', params: { id: l.id } })} />
      </View>
    </Screen>
  );
}

/** Where the choices will be, while they are read. */
function Places() {
  return <Breathing><View accessibilityRole="progressbar" accessibilityLabel="Loading" style={{ gap: 14, paddingTop: 22 }}><Bone w={110} h={15} /><Bone h={52} r={12} /><Bone w={90} h={15} /><Bone h={96} r={12} /><Bone w={96} h={15} /><Bone h={48} r={12} /></View></Breathing>;
}

const styleDefinitions = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.bg },
  fill: { flex: 1, minHeight: 0 },
  who: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  words: { flex: 1, minWidth: 0 },
  name: { ...font('500'), fontSize: 22, lineHeight: 27, letterSpacing: -0.6, color: colors.brand },
  where: { ...font('400'), fontSize: 15, lineHeight: 20, letterSpacing: -0.1, marginTop: 1 },
  barred: { ...typography.body, lineHeight: 22, color: colors.text, paddingTop: spacing.lg },
  small: { ...typography.small, fontSize: 14, lineHeight: 19, color: colors.textMuted },
  under: { paddingTop: spacing.md },
  note: { marginTop: spacing.sm },
  child: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 60, marginTop: spacing.xs, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  rowName: { ...font('500'), fontSize: 16, lineHeight: 21, letterSpacing: -0.2, color: colors.text },
  // The bar at the foot: what is picked, said back, beside the button.
  footRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  footTitle: { ...font('600'), fontSize: 16, lineHeight: 21, letterSpacing: -0.2, color: colors.text },
  book: { minWidth: 104, minHeight: 48 },
  error: { ...typography.small, color: colors.danger },
  faces: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.lg },
  knows: { ...typography.body, fontSize: 16, lineHeight: 22, color: colors.text, marginTop: spacing.md },
  wide: { alignSelf: 'stretch', marginTop: spacing.lg },
  after: { marginTop: spacing.md },
});
