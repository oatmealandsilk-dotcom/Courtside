import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Keyboard, Pressable, ScrollView, StyleSheet, Text, View, type TextInput } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';

import { DragSheet } from '@/components/DragSheet';
import { CourtSearch, type CourtsState } from '@/components/CourtSearch';
import { DottedRule, Field } from '@/components/ui';
import { ChipStrip, Chips, Fine, Section, SheetTitle, Submit, Tiles, formBody } from '@/components/sheet/SheetForm';
import type { HitAudience, HitRequest, ID } from '@/data/types';
import { EVERYONE_FRIENDS_LINE, joinedCount, opensAtFor } from '@/features/hits/audience';
import { FLEXIBLE_COURT, flexiblePlace, nearWord } from '@/features/hits/flexible';
import { markJustPosted } from '@/features/hits/hitTips';
import { AudienceMenu, AudienceSettingRow, GroupsCard, InviteRow, nameOf } from '@/features/hits/WhoSeesFirst';
import { daysAhead, hitShort, levelText } from '@/features/hits/format';
import { useHitFormLook } from '@/features/hits/hitFormLook';
import { findDirectChat } from '@/features/messages/groupRules';
import { held } from '@/features/notifications/held';
import { popUp } from '@/features/notifications/whereTo';
import { isMapCourtId, labelOf } from '@/features/places/courtName';
import { courtRows, fetchCourts, isClosedCourt, type Court } from '@/features/players/courts';
import { useCourtHits } from '@/features/places/useCourtHits';
import { CourtMapSnapshots } from '@/components/map/CourtMapThumb';
import { HeightGlide } from '@/components/ui/HeightGlide';
import { CourtHeader, CourtStrip, FlexibleRow, brandOn, FormRowE, GamePick, GroupsLine, HalfSwitch, HereHint, HourGrid, PillsE, StepperE, WeekRow, WhenHeading } from '@/components/hits/HitFormE';
import { notKnownAdult } from '@/features/players/age';
import { milesBetween } from '@/features/players/geo';
import { clockWords, hitsWithinLine } from '@/features/players/openToHit';
import { homeFor, placeFor } from '@/features/players/positions';
import { nearestPlace } from '@/data/locations';
import { useMyCity } from '@/features/players/useMyCity';
import * as haptics from '@/lib/haptics';
import { show as showToast } from '@/lib/toast';
import { KeyboardScrollContext, useFormKeyboard } from '@/lib/keyboardScroll';
import { useApp } from '@/store/AppContext';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { TextScale, colors, font, lift, radius, spacing, typography } from '@/theme';
import { goBack } from '@/lib/goBack';

const HOURS = [6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21];
/**
 * "6pm", "6:30pm", "noon": a time the way people say it, and the way its
 * sibling sheet, Open to hit (opened from the same map), writes its times.
 */
const timeLabel = (h: number, half = false) => { const d = new Date(); d.setHours(h, half ? 30 : 0, 0, 0); return clockWords(d); };
/** A start today is offered while it is at least this far ahead (6:30pm still at 6:05pm, with :30 on). */
const LEAD_MS = 10 * 60_000;
/** Whether h:00 (or h:30, `half`) today is still far enough ahead to offer. */
const aheadToday = (h: number, half: boolean) => { const d = new Date(); d.setHours(h, half ? 30 : 0, 0, 0); return d.getTime() >= Date.now() + LEAD_MS; };
const FORMAT_LABEL: Record<HitRequest['format'], string> = { singles: 'Singles', doubles: 'Doubles', hit: 'Just hitting' };

/**
 * Looking for a hit: when (a day and an hour), where (a court near you, or
 * typed), what level, singles or doubles or just hitting, and how many spots.
 * It goes up in Open hits; whoever says "I'm in" lands in a chat with you.
 * Once it is up, a note offers to send it into your chats and groups too,
 * for the friends who might want the spot. Opened from a court ("Play
 * here"), that court is already where. Opened from "Ask to hit" (?ask=…),
 * the hit also goes straight into your chat with each of those players; it
 * is still an open hit, in Open hits too: anyone nearby may take the
 * spot first, unless "Who sees it" says otherwise (migration 76):
 * Invite first gives the players you tick (and, with My groups, the people
 * in your groups) the first go, and it opens to everyone an hour after
 * posting or three hours before it starts, whichever is sooner; Only people
 * I invite never opens. Either way each one ticked gets it in your chat and
 * is told. "Rematch?" on a match (Oct 4) opens it the same way with
 * ?audience=, ?format= and ?note= set (only them, singles, the last score):
 * all of it can still be changed before Post.
 */
export default function NewHit() {
  const styles = useThemedStyles(styleDefinitions);
  const { currentUser, detectedCoords, users, openness, feedGroups, lastSeen, actions } = useApp();
  const [closeSignal, setCloseSignal] = useState(0);
  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + i); return d; }), []);
  // Dec 16 (owner: "the scheudl to hit page needs to loook alot better"): new layouts of the same form, behind
  // HIT_FORM_LOOK (src/features/hits/hitFormLook.ts). Same state, rules and post; only the layout changes.
  const look = useHitFormLook();
  // "Play here" on a court's page or card: that court is chosen, its map id kept
  // (when it has one) so the hit shows on the court's page.
  const params = useLocalSearchParams<{ courtId?: string; courtName?: string; lat?: string; lng?: string; ask?: string; audience?: string; format?: string; note?: string; rematch?: string; at?: string }>();
  // Look E: the court card's quick step hands over the day and time it had picked (?at=), within the week this sheet offers.
  const [seedAt] = useState(() => {
    if (look !== 'E' || !params.at) return null;
    const d = new Date(params.at);
    if (!Number.isFinite(d.getTime())) return null;
    const ahead = daysAhead(d, new Date());
    // Gone by while the card was open (or not far enough ahead now): the page starts as it always does.
    if (d.getTime() < Date.now() + LEAD_MS) return null;
    if (ahead < 0 || ahead > 6 || !HOURS.includes(d.getHours()) || (d.getMinutes() !== 0 && d.getMinutes() !== 30)) return null;
    return { day: ahead, hour: d.getHours(), half: d.getMinutes() === 30 };
  });
  // Courts book on the half hour too: ":00 / :30" beside Time moves every hour in the row to its half past
  // (Oct 7: one row of times, not a second row repeating the chosen hour). It stays as picked across days and hours.
  const [half, setHalf] = useState(seedAt?.half ?? false);
  // Late in the evening there is no time left today: start on tomorrow, and Today is not offered
  // (picked, it showed no times and kept a 9pm already under way). A time is left while it starts
  // at least LEAD_MS from now, at :00 or :30 as the switch says.
  const todayOpen = HOURS.some((h) => aheadToday(h, half));
  const [day, setDay] = useState(seedAt && (seedAt.day > 0 || todayOpen) ? seedAt.day : todayOpen ? 0 : 1);
  // Left open past 9pm on Today: on to tomorrow.
  useEffect(() => { if (!todayOpen && day === 0) setDay(1); }, [todayOpen, day]);
  const nextHour = HOURS.find((h) => aheadToday(h, false)) ?? 9;
  // Opened after 9pm, tomorrow starts at 9am, not at the 9pm today ran out on (look E: at 6pm, the quick step's own pick for another day).
  const [hour, setHour] = useState(seedAt?.hour ?? (todayOpen ? nextHour : look === 'E' ? 18 : 9));
  // "Ask to hit": the players it also goes to, in your chat with each. Only people you may message (an adult, or a teen who follows you).
  // Worked out again once the server has said who may be messaged (openness, migration 64).
  const asked = useMemo(() => (params.ask ?? '').split(',').filter((id, i, all) => !!id && all.indexOf(id) === i && id !== currentUser?.id && actions.canMessage(id))
    .flatMap((id) => { const u = users.find((x) => x.id === id); return u ? [u] : []; }).slice(0, 5), [params.ask, users, currentUser?.id, actions, openness]);
  const namesOf = (list: { name: string }[]) => (list.length === 1 ? list[0].name.split(' ')[0] : list.length === 2 ? `${list[0].name.split(' ')[0]} and ${list[1].name.split(' ')[0]}` : `${list.length} players`);
  const askedNames = namesOf(asked);
  // Who sees it first: everyone (as before), or the people you invite first, or only them.
  // A rematch starts as an invite for the one player (any of the three can still be picked).
  const [audience, setAudience] = useState<HitAudience>(params.audience === 'invite_first' || params.audience === 'invite_only' ? params.audience : 'everyone');
  const inviting = audience !== 'everyone';
  const askedIds = useMemo(() => asked.map((u) => u.id), [asked]);
  const [picked, setPicked] = useState<ID[]>([]);
  // The players from "Ask to hit" start ticked, once they are known.
  const seeded = useRef(false);
  useEffect(() => { if (!seeded.current && askedIds.length) { seeded.current = true; setPicked(askedIds); } }, [askedIds]);
  const pickedUsers = picked.flatMap((id) => { const u = users.find((x) => x.id === id); return u ? [u] : []; });
  const [withGroups, setWithGroups] = useState(false);
  // "My groups" is for someone known to be an adult. Groups are for everyone
  // now (migration 149), but a teen's hit still reaches only the people the
  // teen rules let see it (hits/visible), never a whole group of strangers,
  // so a teen isn't offered a switch that says it would.
  const groupCount = currentUser && !notKnownAdult(currentUser) ? feedGroups.length : 0;
  const groupsOn = inviting && withGroups && groupCount > 0;
  // Who gets the hit's card in your chat: the ticked when inviting, the asked otherwise.
  const recipients = inviting ? pickedUsers : asked;
  const recipientNames = namesOf(recipients);
  const [place, setPlace] = useState<HitRequest['place'] | null>(() => {
    const name = params.courtName?.trim();
    const lat = Number(params.lat); const lng = Number(params.lng);
    if (!name || !params.lat || !params.lng || !Number.isFinite(lat) || !Number.isFinite(lng)) return null;
    return { ...(isMapCourtId(params.courtId) ? { id: params.courtId } : {}), name: name.slice(0, 120), lat, lng };
  });
  const [typed, setTyped] = useState('');
  const [courts, setCourts] = useState<Court[]>([]);
  // So an empty Where says why: still on their way, or couldn't load.
  const [courtsState, setCourtsState] = useState<CourtsState>('loading');
  // A typed town ("Cary, NC") is looked up first, as the map does, so the courts are never another city's in the same state.
  // Not known to be an adult: a hit reaches only the people who follow you (hits/visible), and the sheet says so.
  const forFriends = !!currentUser && notKnownAdult(currentUser);
  const { town, city: myCityAt, pending: townPending } = useMyCity(currentUser);
  const home = useMemo(() => (currentUser && !(townPending && !detectedCoords) ? homeFor(currentUser, detectedCoords, town) : null), [currentUser, detectedCoords, town, townPending]);
  // "Flexible" (no court yet): offered only when where you are is really known (this phone's spot, the
  // spot you last shared, or your profile's town), never the guess the courts list falls back on,
  // so the hit is never put in a city you aren't in. The town it says it is near is the one beside that
  // spot: your shared spot's, else your profile's, else the nearest town the app knows (each only
  // within 25 miles). The spot is rounded to a town-sized square as it is chosen (features/hits/flexible).
  const mySeen = currentUser ? lastSeen[currentUser.id] : undefined;
  const flexible = useMemo(() => {
    const hint = detectedCoords ?? (mySeen ? { lat: mySeen.lat, lng: mySeen.lng } : null) ?? myCityAt;
    if (!currentUser || !hint) return null;
    const close = (at: { lat: number; lng: number } | null | undefined) => !!at && milesBetween(hint, at) <= 25;
    const known = currentUser.location?.trim() ? placeFor(currentUser.location) : undefined;
    const profileAt = myCityAt ?? (known ? { lat: known.lat, lng: known.lng } : null);
    const nearest = nearestPlace(hint.lat, hint.lng);
    const near = (close(mySeen) ? nearWord(mySeen?.city) : undefined)
      ?? (close(profileAt) ? nearWord(currentUser.location) : undefined)
      ?? (close(nearest) ? nearWord(nearest.name) : undefined);
    return { near, hint };
  }, [currentUser, detectedCoords, mySeen, myCityAt]);
  // Members-only and private courts are never suggested for a hit (a search by name still finds them).
  useEffect(() => {
    if (!home) return undefined;
    let on = true;
    fetchCourts(home).then((list) => { if (on) { setCourts(list.filter((c) => !isClosedCourt(c))); setCourtsState('ready'); } }).catch(() => { if (on) { setCourts([]); setCourtsState('failed'); } });
    return () => { on = false; };
  }, [home]);
  // Asking one player who'd rather hit nearer than you are (migration 120): the same friendly line as their card, where you pick the court.
  const farLine = useMemo(() => {
    const them = asked.length === 1 ? asked[0] : null;
    const spot = them ? lastSeen[them.id] : undefined;
    if (!them || !spot || !home) return null;
    return hitsWithinLine(them, milesBetween(home, spot), spot.city || them.location);
  }, [asked, lastSeen, home]);
  const rating = currentUser?.profile.rating;
  const [level, setLevel] = useState<'any' | 'mine'>(rating ? 'mine' : 'any');
  // The rating may arrive a moment after the sheet: default to your level once it does.
  const levelSet = React.useRef(!!rating);
  useEffect(() => { if (rating && !levelSet.current) { levelSet.current = true; setLevel('mine'); } }, [rating]);
  // Today only offers the times still ahead (at :00 or :30, as the switch says), so the first one is the default;
  // the :30 switch can take one off the row too, so the picked time follows it then.
  const hours = day === 0 ? HOURS.filter((h) => aheadToday(h, half)) : HOURS;
  useEffect(() => { if (hours.length && !hours.includes(hour)) setHour(hours[0]); }, [day, half]); // eslint-disable-line react-hooks/exhaustive-deps
  const [format, setFormat] = useState<HitRequest['format']>(params.format === 'doubles' || params.format === 'hit' ? params.format : 'singles');
  // Doubles needs three more (look E: also when it comes in from the court card's quick step, ?format=doubles).
  const [spots, setSpots] = useState(look === 'E' && params.format === 'doubles' ? 3 : 1);
  // A rematch's note says the last score ("Rematch? Last time 6–4 3–6 10–7").
  const [note, setNote] = useState(() => (params.note ?? '').slice(0, 280));
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  // The hit just posted, so the note after the sheet has gone can offer to send it.
  const posted = useRef<string | null>(null);
  const sentTo = useRef<typeof asked>([]);
  // The post on its way (Post tapped, no answer yet): the sheet closed meanwhile (X, a drag down) still says how it went.
  // It comes to '' when it went up, or the words that say why it didn't.
  const posting = useRef<Promise<string> | null>(null);
  // Look E: "Scheduled · Tomorrow 6pm" on the button for a moment after it went up, then the sheet goes.
  const [scheduled, setScheduled] = useState(false);
  const scheduledTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(scheduledTimer.current), []);
  // The sheet goes once: a hand closing it while "Scheduled" shows, or a second close, never runs what follows twice.
  const finished = useRef(false);

  const start = new Date(days[day]); start.setHours(hour, half ? 30 : 0, 0, 0);
  const past = start.getTime() < Date.now() - 30 * 60_000;
  // Only a chosen court, or a place you chose to use as typed: half a word in the box is not a place yet.
  const where = place;
  const needsInvite = inviting && !pickedUsers.length && !groupsOn;
  const ready = !!where && !past && !saving && !needsInvite;
  // When an invite-first hit goes out to everyone, said as it will be.
  const opensAt = audience === 'invite_first' ? new Date(opensAtFor(start.toISOString())) : null;
  // Starting within 3 hours, that time has already passed: it is in Open hits straight away (as the server opens it).
  const opensNow = !!opensAt && opensAt.getTime() <= Date.now() + 60_000;
  // "at 5:30pm" today, "Sat at 5:30pm" another day: the same words as the times above.
  const opensText = opensAt ? `${opensAt.toDateString() === new Date().toDateString() ? '' : `${opensAt.toLocaleDateString([], { weekday: 'short' })} `}at ${clockWords(opensAt)}` : '';
  // The invite as it will read, updated as you choose.
  const dayWord = day === 0 ? 'Today' : day === 1 ? 'Tomorrow' : days[day].toLocaleDateString([], { weekday: 'long' });
  // One short line under Post that adds only what "Who sees it" doesn't say.
  const fine = audience === 'invite_only'
    ? `Only ${recipients.length ? recipientNames : 'the people you invite'}${groupsOn ? ' and your groups' : ''} can see it.`
    : audience === 'invite_first'
      ? (opensNow ? 'It starts within 3 hours, so it opens to everyone now.' : `If a spot’s left ${opensText}, it opens to everyone.`)
      : forFriends
        ? `${EVERYONE_FRIENDS_LINE}${asked.length ? ` ${askedNames} ${asked.length === 1 ? 'gets' : 'get'} it in your chat too.` : ''}`
        : asked.length ? `${askedNames} ${asked.length === 1 ? 'gets' : 'get'} it in your chat too.`
          // No court yet: the chat is where it gets picked.
          : where?.flexible ? 'Whoever joins picks the court with you in the chat.' : 'Whoever joins gets a chat with you.';
  const summary = [FORMAT_LABEL[format], `${dayWord} at ${timeLabel(hour, half)}`, where?.flexible ? FLEXIBLE_COURT : where?.name].filter(Boolean).join(' · ');

  const post = async () => {
    // A second tap before the first has re-drawn the button (a quick double tap) posts nothing more.
    if (!ready || !where || posting.current || scheduled) return;
    setSaving(true);
    setError('');
    const going = (async () => {
      try {
        const step = currentUser?.profile.skillSystem === 'UTR' ? 1 : 0.5;
        posted.current = await actions.postHit({
          startsAt: start.toISOString(), place: where, format, spots, note: note.trim() || undefined,
          levelMin: level === 'mine' && rating ? Math.max(1, rating - step) : undefined,
          // The database keeps levels from 1 to 16.5 (a UTR of 15.6 or more would go past it, and fail to post).
          levelMax: level === 'mine' && rating ? Math.min(16.5, rating + step) : undefined,
          ...(inviting ? { audience, includeGroups: groupsOn, invitedIds: pickedUsers.map((u) => u.id) } : {}),
        });
        sentTo.current = recipients;
        // Asked or invited: it lands in your chat with each of them, as the hit's own card.
        if (recipients.length) actions.shareToChats({ userIds: recipients.map((u) => u.id) }, { kind: 'hit-request', id: posted.current });
        return '';
      } catch (e) {
        return e instanceof Error ? e.message : 'That didn’t schedule. Try again.';
      }
    })();
    posting.current = going;
    const failed = await going;
    if (posting.current === going) posting.current = null;
    if (failed) {
      setError(failed);
      setSaving(false);
      return;
    }
    // Look E: the button says it went up ("Scheduled · Tomorrow 6pm" with a tick, the court card's own words) a moment
    // before the sheet goes. A timer, not a wait: the sheet closed by hand meanwhile goes once, and the timer with it.
    // A guest (asked to make an account instead) has no hit up: the sheet goes at once.
    if (look === 'E' && posted.current) {
      setScheduled(true);
      haptics.reward();
      scheduledTimer.current = setTimeout(() => setCloseSignal((n) => n + 1), 560);
      return;
    }
    setCloseSignal((n) => n + 1);
  };
  // Look E's "I'm in" on a hit already up then: the sheet goes first, then the hit's chat opens over the page under it.
  const afterClose = useRef<(() => void) | null>(null);

  // Away first, then the note: its "Send to a chat" opens the Send-to sheet over the page, never over this sheet on its way out.
  // Closed while Post was still saving: the note comes once it has (or, if it didn't post, the words the sheet would have said).
  const done = () => {
    if (finished.current) return;
    finished.current = true;
    clearTimeout(scheduledTimer.current);
    goBack();
    const then = afterClose.current;
    afterClose.current = null;
    if (then) { then(); return; }
    const going = posting.current;
    if (!posted.current && going) {
      void going.then((failed) => {
        if (failed) showToast({ title: failed, icon: 'alert-circle-outline' });
        else if (posted.current) noteUp(posted.current);
      });
      return;
    }
    if (posted.current) noteUp(posted.current);
  };

  // "Your hit is scheduled" (or "Sent to Sam"), with a way on: Send to a chat, or Open chat.
  const noteUp = (id: string) => {
    // Its card, back on the list, may say "We'll tell you when someone's in" (the first hit only: features/hits/hitTips).
    markJustPosted(id);
    const to = sentTo.current;
    if (to.length || inviting) {
      const one = to.length === 1 ? to[0] : null;
      const { conversations = [], currentUserId: me } = held();
      const chat = one && me ? findDirectChat(conversations, me, one.id)?.id : undefined;
      showToast({
        title: to.length ? `Sent to ${namesOf(to)}` : 'Your hit is scheduled',
        body: audience === 'invite_only' ? 'Only the people you invited can see it'
          : audience === 'invite_first' ? (opensNow ? 'It’s in Open hits too' : `It opens to everyone ${opensText}`)
          : 'It’s in Open hits too',
        icon: 'paper-plane-outline',
        // Sent to one person: your chat with them, where the hit's card is. Otherwise the hit itself.
        href: chat ? popUp.sent(chat) : popUp.hitUp(id),
        ...(one ? { action: { label: 'Open chat', onPress: () => router.push(`/messages/${actions.openConversationWith(one.id)}`) } } : {}),
      });
      return;
    }
    showToast({
      title: 'Your hit is scheduled',
      // Short enough to sit beside "Send to a chat" on a phone without being cut off.
      // No court page lists a flexible hit or a place you typed (neither has a spot on the map).
      body: forFriends ? EVERYONE_FRIENDS_LINE : where?.lat === undefined ? 'Players near you can see it.' : 'Players can see it at its court.',
      icon: 'checkmark-circle-outline',
      href: popUp.hitUp(id),
      action: { label: 'Send to a chat', onPress: () => router.push({ pathname: '/share', params: { kind: 'hit-request', id } }) },
    });
  };

  // A choice changed is felt (the selection tick), a choice tapped again is not.
  const pickDay = (d: number) => { if (d !== day) { haptics.untap(); setDay(d); } };
  const pickHour = (h: number) => { if (h !== hour) { haptics.untap(); setHour(h); } };
  const pickHalf = (m: 'hour' | 'half' | undefined) => { if (m && (m === 'half') !== half) { haptics.untap(); setHalf(m === 'half'); } };
  const pickFormat = (f: HitRequest['format'] | undefined) => { if (!f || f === format) return; haptics.untap(); setFormat(f); setSpots(f === 'doubles' ? 3 : 1); };
  const pickLevel = (v: 'any' | 'mine' | undefined) => { if (v && v !== level) { haptics.untap(); setLevel(v); } };
  const nudge = (by: 1 | -1) => { haptics.untap(); setSpots((n) => Math.min(3, Math.max(1, n + by))); };
  // A hairline under the title once the form has scrolled beneath it, so the two never run together.
  const [scrolled, setScrolled] = useState(false);
  // The small menu the "Who sees it" row opens.
  const [menuOpen, setMenuOpen] = useState(false);
  const openMenu = () => { Keyboard.dismiss(); setMenuOpen(true); };
  // A box tapped low in the form (Anything else?) is scrolled clear of the keyboard and of Post above it.
  const keyboard = useFormKeyboard();

  const whenWords = hitShort(start.toISOString());
  const stepFor = currentUser?.profile.skillSystem === 'UTR' ? 1 : 0.5;
  const levelWords = level === 'mine' && rating ? levelText({ levelMin: Math.max(1, rating - stepFor), levelMax: Math.min(16.5, rating + stepFor) }) : 'Any level';
  const spotsWords = `${spots} ${spots === 1 ? 'spot' : 'spots'}`;
  const placeWords = where?.flexible ? FLEXIBLE_COURT : where?.name;
  const dayChip = (i: number) => (i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : `${days[i].toLocaleDateString([], { weekday: 'short' })} ${days[i].getDate()}`);
  const dayOptions = days.flatMap((d, i) => (i === 0 && !todayOpen ? [] : [{ value: i, label: dayChip(i), a11y: d.toDateString() }]));
  const halfSwitch = (
    <Chips soft small label="Minutes past the hour" value={half ? 'half' : 'hour'} onChange={pickHalf}
      options={[{ value: 'hour', label: ':00', a11y: 'On the hour' }, { value: 'half', label: ':30', a11y: 'Half past' }]} />
  );
  const dayStrip = <ChipStrip soft reveal label="Day" value={day} onChange={pickDay} options={dayOptions} />;
  const timeStrip = <ChipStrip soft reveal label="Start time" value={hour} onChange={pickHour} options={hours.map((h) => ({ value: h, label: timeLabel(h, half) }))} />;
  const gameChips = <Chips soft fill label="Game" value={format} onChange={pickFormat} options={[{ value: 'singles', label: 'Singles' }, { value: 'doubles', label: 'Doubles' }, { value: 'hit', label: 'Just hitting' }]} />;
  const courtPicker = <CourtSearch home={home} nearby={courts} nearbyState={courtsState} chosen={place} onChoose={(c) => { setPlace(c); if (c && look === 'B') setOpenRow(null); }} typed={typed} onType={(t) => { setTyped(t); setPlace(null); }} flexible={flexible} />;
  const levelChips = <Chips soft label="Level" value={level} onChange={pickLevel} options={[{ value: 'mine', label: rating ? `Around ${rating.toFixed(1)}` : 'My level' }, { value: 'any', label: 'Any' }]} />;
  const stepper = (
    <View style={styles.stepper}>
      <Pressable accessibilityRole="button" accessibilityLabel="One fewer" disabled={spots <= 1} hitSlop={4} onPress={() => nudge(-1)} style={({ pressed }) => [styles.step, spots <= 1 && styles.stepOff, pressed && styles.stepPressed]}>
        <Ionicons name="remove" size={18} color={colors.text} />
      </Pressable>
      <Text style={styles.stepValue} accessibilityLiveRegion="polite">{spots}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="One more" disabled={spots >= 3} hitSlop={4} onPress={() => nudge(1)} style={({ pressed }) => [styles.step, spots >= 3 && styles.stepOff, pressed && styles.stepPressed]}>
        <Ionicons name="add" size={18} color={colors.text} />
      </Pressable>
    </View>
  );
  const inviteBlock = inviting ? (
    <Section title="Invite" hint={pickedUsers.length ? `${pickedUsers.length} picked · each gets it in your chat` : 'Tick who gets it in your chat'}>
      <InviteRow picked={picked} onPicked={setPicked} first={askedIds} />
      {groupCount ? <GroupsCard on={withGroups} onChange={setWithGroups} count={groupCount} /> : null}
    </Section>
  ) : null;
  const noteField = <Field soft value={note} onChangeText={(v) => setNote(v.slice(0, 280))} placeholder="Add a note (optional)" multiline minHeight={56} />;
  // A: the rarely changed choices folded into one row. Open from the start when something there needs a look
  // (an invite to tick, a note already written).
  const [moreOpen, setMoreOpen] = useState(() => inviting || !!(params.note ?? '').trim());
  useEffect(() => { if (needsInvite) setMoreOpen(true); }, [needsInvite]);
  const moreWords = [level === 'mine' && rating ? `Around ${rating.toFixed(1)}` : 'Any level', `${spots} ${spots === 1 ? 'player' : 'players'}`, nameOf(audience, forFriends), note.trim() ? 'Note' : null].filter(Boolean).join(' · ');
  // B: one row open at a time; Where first while no court is chosen.
  const [openRow, setOpenRow] = useState<null | 'where' | 'when' | 'game' | 'level' | 'players'>(() => (place ? null : 'where'));
  const toggleRow = (r: NonNullable<typeof openRow>) => { haptics.untap(); Keyboard.dismiss(); setOpenRow((o) => (o === r ? null : r)); };

  // E: court and time first (src/components/hits/HitFormE.tsx). The court's spot: a court picked from the list or the
  // map has one; Flexible and a place only typed do not (no map, and no hits to show at it).
  const spotE = useMemo(() => (place && !place.flexible && typeof place.lat === 'number' && typeof place.lng === 'number' ? { id: place.id, lat: place.lat, lng: place.lng } : null), [place]);
  const hereHits = useCourtHits(look === 'E' ? spotE : null);
  // The note is one quiet row until tapped (open from the start when it already says something: a rematch's score).
  const [noteOpen, setNoteOpen] = useState(() => !!(params.note ?? '').trim());
  const noteRef = useRef<TextInput>(null);
  // Schedule tapped while something is missing: the part it needs is scrolled to and its words marked for a moment.
  const [nudged, setNudged] = useState<null | 'where' | 'when' | 'invite'>(null);
  // Counted up when Schedule asks you to choose where: the court search takes the keyboard.
  const [findCourt, setFindCourt] = useState(0);
  useEffect(() => { if (!nudged) return undefined; const t = setTimeout(() => setNudged(null), 1600); return () => clearTimeout(t); }, [nudged]);
  const partY = useRef({ where: 0, when: 0 });

  const foot = (
    <View style={styles.footer}>
      {past ? <Text style={styles.error}>That time has passed. Pick a later one.</Text> : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <Submit label={look === 'today' ? 'Schedule' : `Schedule · ${whenWords}`} onPress={post} disabled={!ready} busy={saving} waiting={past ? 'Pick a later time' : !where ? 'Choose where to play' : 'Pick who to invite'} />
      <Fine>{fine}</Fine>
    </View>
  );

  const title = asked.length ? (params.rematch === '1' && asked.length === 1 ? `Rematch with ${askedNames}?` : `Ask ${askedNames} to hit`) : 'Schedule a hit';
  const scroller = (children: React.ReactNode) => (
    <>
      <KeyboardScrollContext.Provider value={keyboard.reveal}>
        <ScrollView ref={keyboard.scroller} style={styles.scroll} contentContainerStyle={[styles.form, look === 'B' && styles.formB]} keyboardShouldPersistTaps="handled" scrollEventThrottle={32}
          onScroll={(e) => { const sc = e.nativeEvent.contentOffset.y > 2; if (sc !== scrolled) setScrolled(sc); }}
          onScrollBeginDrag={keyboard.letGo} onContentSizeChange={keyboard.contentChanged}>
          {children}
        </ScrollView>
      </KeyboardScrollContext.Provider>
      <View pointerEvents="none" style={[styles.topRule, scrolled && styles.topRuleOn]} />
    </>
  );

  if (look === 'E') {
    const now = new Date();
    const me = currentUser?.id ?? null;
    // The hits up at this court (yours too), by the day they start, and on the day picked by the hour.
    const hitsOn = (d: number) => hereHits.filter((x) => daysAhead(new Date(x.startsAt), now) === d);
    const onDay = hitsOn(day);
    const facesAt = (h: number) => onDay.filter((x) => new Date(x.startsAt).getHours() === h).flatMap((x) => { const u = users.find((p) => p.id === x.authorId); return u ? [u] : []; });
    const weekDays = days.flatMap((d, i) => (i === 0 && !todayOpen ? [] : [{
      value: i, top: i === 0 ? 'Today' : d.toLocaleDateString([], { weekday: 'short' }), main: String(d.getDate()),
      a11y: i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : d.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' }), hits: hitsOn(i).length,
    }]));
    // Every hour of the day in view; one already gone today is shown but not offered. The chosen one says its half past.
    const grid = HOURS.map((h) => ({ value: h, label: timeLabel(h, half && h === hour), off: day === 0 && !aheadToday(h, half), faces: facesAt(h) }));
    // What is up in the hour picked: first the one you could join as it is (the quick step's twin: the same start to the
    // minute and the same game, someone else's, a spot free), then one you could join at its own minute or game, else
    // any (yours, one you're in, a full one).
    const atPick = onDay.filter((x) => new Date(x.startsAt).getHours() === hour);
    const joinable = (x: HitRequest) => x.authorId !== me && !(me && x.joinedIds.includes(me)) && x.spots - joinedCount(x) > 0;
    const twin = atPick.find((x) => joinable(x) && new Date(x.startsAt).getTime() === start.getTime() && x.format === format);
    const hint = twin ?? atPick.find(joinable) ?? atPick[0] ?? null;
    const poster = hint ? users.find((u) => u.id === hint.authorId) : undefined;
    // With none at the hour picked, one line says what the faces are, while one of them (on an hour the grid shows) could be joined.
    const facesToJoin = onDay.some((x) => joinable(x) && HOURS.includes(new Date(x.startsAt).getHours()));
    const hintShown = !!hint || facesToJoin;
    const dayWordE = day === 0 ? 'Today' : day === 1 ? 'Tomorrow' : days[day].toLocaleDateString([], { weekday: 'long' });
    const whenHead = `${dayWordE} at ${timeLabel(hour, half)}`;
    // The court as the list knows it (its count, lights, surface), and how far it is.
    const chosenCourt = place?.id ? courts.find((c) => c.id === place.id) : undefined;
    const milesAway = spotE && home ? milesBetween(home, spotE) : null;
    // The nearest four, as Where's list has them (at most two unnamed "Tennis courts").
    let unnamed = 0;
    const nearest = courtRows(courts, home).filter(({ c }) => (c.name === 'Tennis courts' ? ++unnamed <= 2 : true)).slice(0, 4);
    // The strip once the courts are in; until then, or with none (couldn't load), Where's own list says why.
    const strip = courtsState === 'ready' && nearest.length > 0;
    const typing = !!typed.trim();
    const chooseCourt = (c: Court) => { haptics.untap(); Keyboard.dismiss(); setTyped(''); setPlace({ id: c.id, name: labelOf(c), lat: c.lat, lng: c.lng }); };
    const waitingE = past ? 'Pick a later time' : !where ? 'Choose where to play' : needsInvite ? 'Pick who to invite' : undefined;
    const guide = () => {
      haptics.tap();
      Keyboard.dismiss();
      const to = past ? 'when' : !where ? 'where' : 'invite';
      if (to === 'invite') keyboard.scroller.current?.scrollToEnd({ animated: true });
      else keyboard.scroller.current?.scrollTo({ y: Math.max(0, partY.current[to] - spacing.sm), animated: true });
      setNudged(to);
      if (to === 'where') setFindCourt((n) => n + 1);
    };
    const levelHint = level === 'mine' && rating ? levelText({ levelMin: Math.max(1, rating - stepFor), levelMax: Math.min(16.5, rating + stepFor) }, currentUser?.profile.skillSystem) : undefined;
    return (
      <DragSheet closeSignal={closeSignal} onDismissed={done} peekFraction={0.86} slideOpen
        header={<SheetTitle title={title} onClose={() => setCloseSignal((n) => n + 1)} />}>
        <View style={styles.body}>
          {/* First, so the page covers it: where a phone draws the court maps (a browser needs nothing here). */}
          <CourtMapSnapshots />
          {scroller(
            <>
              {/* Where: the court as its map once chosen; before that the nearest courts as small maps, and the search. */}
              <View onLayout={(e) => { partY.current.where = e.nativeEvent.layout.y; }}>
                <HeightGlide style={styles.eBleed}>
                  <View style={[styles.ePart, styles.eInset]}>
                    {place ? (
                      <CourtHeader place={place} court={chosenCourt} miles={milesAway} onChange={() => { haptics.untap(); setPlace(null); setTyped(''); }} />
                    ) : (
                      <Text maxFontSizeMultiplier={TextScale.TITLE} style={[styles.eHead, nudged === 'where' && { color: brandOn(colors.bg) }]} accessibilityRole="header">Where are you playing?</Text>
                    )}
                    {farLine ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.rowHint}>{farLine}</Text> : null}
                    {place ? null : (
                      <>
                        <CourtSearch pillOnly={strip} focusSignal={findCourt} home={home} nearby={courts} nearbyState={courtsState} chosen={null} onChoose={(c) => { if (c) haptics.untap(); setPlace(c); }} typed={typed} onType={(t) => { setTyped(t); setPlace(null); }} flexible={flexible} />
                        {strip && !typing ? <CourtStrip rows={nearest} onPick={chooseCourt} /> : null}
                        {/* Flexible, always in view under the courts (the search's own list has it while the courts aren't in). */}
                        {strip && !typing && flexible ? <FlexibleRow onPress={() => { haptics.untap(); Keyboard.dismiss(); setPlace(flexiblePlace(flexible.near, flexible.hint)); }} /> : null}
                      </>
                    )}
                  </View>
                </HeightGlide>
              </View>

              {/* When: the answer as the heading, the week, every hour of the day, and what is already up then at this court. */}
              <View style={styles.ePart} onLayout={(e) => { partY.current.when = e.nativeEvent.layout.y; }}>
                <View style={styles.eWhenHead}>
                  <WhenHeading words={whenHead} nudged={nudged === 'when' ? 'danger' : null} />
                  <HalfSwitch half={half} onChange={(v) => pickHalf(v ? 'half' : 'hour')} />
                </View>
                <WeekRow days={weekDays} value={day} onChange={pickDay} />
                <HourGrid hours={grid} value={hour} onChange={pickHour} />
                <HeightGlide style={[styles.eBleed, styles.eHintGlide]}>
                  {hintShown ? (
                    <View style={styles.eHint}>
                      <HereHint hit={hint} poster={poster} me={me} faces={facesToJoin} start={start.getTime()} format={format}
                        onJoined={(open) => { afterClose.current = open; setCloseSignal((n) => n + 1); }} />
                    </View>
                  ) : null}
                </HeightGlide>
              </View>

              <DottedRule gap={0} />

              {/* The rest, compact: the game, then the rarely changed choices as rows on hairlines. */}
              <View style={styles.eRest}>
                <GamePick value={format} onChange={pickFormat} />
                <View>
                  {/* With no rating yet there is no "my level" to post (it went up as any level): the row says so instead of offering it. */}
                  <FormRowE first label="Level" hint={levelHint} right={rating ? (
                    <PillsE label="Level" value={level} onChange={pickLevel} options={[{ value: 'mine', label: `Around ${rating.toFixed(1)}` }, { value: 'any', label: 'Any' }]} />
                  ) : <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.eValueText}>Any level</Text>} />
                  <FormRowE label="Players needed" hint="Not counting you" right={<StepperE value={spots} min={1} max={3} onStep={nudge} />} />
                  <FormRowE label="Who sees it" onPress={() => { haptics.untap(); openMenu(); }} a11y={`Who sees it: ${nameOf(audience, forFriends)}. Opens the choices`} right={(
                    <View style={styles.eValue}>
                      <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.eValueText} numberOfLines={1}>{nameOf(audience, forFriends)}</Text>
                      <Ionicons name="chevron-forward" size={16} color={colors.textFaint} />
                    </View>
                  )} />
                  {inviting ? (
                    <View style={styles.eInvite}>
                      <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.rowHint, nudged === 'invite' && [styles.eNudgedLine, { color: brandOn(colors.bg) }]]}>{pickedUsers.length ? `${pickedUsers.length} picked · each gets it in your chat` : 'Tick who gets it in your chat'}</Text>
                      <InviteRow picked={picked} onPicked={setPicked} first={askedIds} />
                      {groupCount ? <GroupsLine on={withGroups} onChange={setWithGroups} count={groupCount} /> : null}
                    </View>
                  ) : null}
                  {noteOpen || note.trim() ? (
                    <View style={[styles.eNote, styles.rule]}>
                      <Field well inputRef={noteRef} value={note} onChangeText={(v) => setNote(v.slice(0, 280))} maxLength={280} accessibilityLabel="Note" placeholder="Pace, match play, who brings balls" multiline minHeight={72} />
                    </View>
                  ) : (
                    <FormRowE label="Add a note" hint="Pace, match play, who brings balls" a11y="Add a note"
                      onPress={() => { haptics.untap(); setNoteOpen(true); setTimeout(() => noteRef.current?.focus(), 80); }}
                      right={<Ionicons name="create-outline" size={19} color={colors.textMuted} />} />
                  )}
                </View>
              </View>
            </>,
          )}
          <View style={styles.footer}>
            {past ? <Text style={styles.error}>That time has passed. Pick a later one.</Text> : null}
            {error ? <Text style={styles.error}>{error}</Text> : null}
            <Submit label={scheduled ? `Scheduled · ${whenWords}` : `Schedule · ${whenWords}`} onPress={post} done={scheduled}
              disabled={!ready && !scheduled} busy={saving && !scheduled} waiting={waitingE} onWaiting={guide} />
            <Fine>{fine}</Fine>
          </View>
          <AudienceMenu visible={menuOpen} onClose={() => setMenuOpen(false)} value={audience} onChange={setAudience} forFriends={forFriends} />
        </View>
      </DragSheet>
    );
  }

  if (look === 'A') {
    return (
      <DragSheet closeSignal={closeSignal} onDismissed={done} peekFraction={0.86} slideOpen
        header={<SheetTitle title={title} line={summary} lines={2} onClose={() => setCloseSignal((n) => n + 1)} />}>
        <View style={styles.body}>
          {scroller(
            <>
              <Section title="Where" hint={farLine ?? undefined}>{courtPicker}</Section>
              {/* When: its label and the :00 / :30 switch on one line, the days and the times under it. */}
              <View style={styles.whenGroup}>
                <View style={styles.labelRow}>
                  <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.groupLabel} accessibilityRole="header">When</Text>
                  {halfSwitch}
                </View>
                {dayStrip}
                {timeStrip}
              </View>
              <Section title="Game">{gameChips}</Section>
              <View>
                <DottedRule gap={0} />
                <Pressable accessibilityRole="button" accessibilityState={{ expanded: moreOpen }} accessibilityLabel={`More: ${moreWords}`} onPress={() => { haptics.untap(); Keyboard.dismiss(); setMoreOpen((o) => !o); }} style={({ pressed }) => [styles.moreRow, pressed && styles.rowPressed]}>
                  <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.rowTitle}>More</Text>
                  <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.moreWords} numberOfLines={1}>{moreWords}</Text>
                  <Ionicons name={moreOpen ? 'chevron-up' : 'chevron-down'} size={16} color={colors.textMuted} />
                </Pressable>
                {moreOpen ? (
                  <View style={styles.moreBody}>
                    <View style={[styles.row, styles.rule]}>
                      <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.rowTitle} accessibilityRole="header">Level</Text>
                      {levelChips}
                    </View>
                    <View style={[styles.row, styles.rule]}>
                      <View style={styles.rowWords}>
                        <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.rowTitle} accessibilityRole="header">Players needed</Text>
                        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.rowHint}>Not counting you</Text>
                      </View>
                      {stepper}
                    </View>
                    <View style={[styles.rule, styles.audienceRow]}><AudienceSettingRow value={audience} onOpen={openMenu} forFriends={forFriends} /></View>
                    {inviteBlock}
                    {noteField}
                  </View>
                ) : null}
              </View>
            </>,
          )}
          {foot}
          <AudienceMenu visible={menuOpen} onClose={() => setMenuOpen(false)} value={audience} onChange={setAudience} forFriends={forFriends} />
        </View>
      </DragSheet>
    );
  }

  if (look === 'B') {
    // One row per choice, its answer on the right; a tap opens its choices under it.
    const row = (key: NonNullable<typeof openRow>, label: string, value: string, editor: React.ReactNode, missing = false) => {
      const open = openRow === key;
      return (
        <View key={key} style={styles.bRowWrap}>
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel={`${label}: ${value}`} onPress={() => toggleRow(key)} style={({ pressed }) => [styles.bRow, pressed && styles.rowPressed]}>
            <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.rowTitle}>{label}</Text>
            <View style={styles.bValue}>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.bValueText, open && styles.bValueOpen, missing && styles.bValueMissing]} numberOfLines={1}>{value}</Text>
              <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={16} color={missing ? colors.brand : colors.textMuted} />
            </View>
          </Pressable>
          {open ? <View style={styles.bEditor}>{editor}</View> : null}
        </View>
      );
    };
    const whatWords = [FORMAT_LABEL[format], levelWords, spotsWords].join(' · ');
    return (
      <DragSheet closeSignal={closeSignal} onDismissed={done} peekFraction={0.86} slideOpen
        header={<SheetTitle title={title} onClose={() => setCloseSignal((n) => n + 1)} />}>
        <View style={styles.body}>
          {scroller(
            <>
              {/* The hit as players will see it in Open hits, live as you choose. */}
              <View style={styles.preview} accessible accessibilityLabel={`How players will see it: ${whenWords}, ${whatWords}, ${placeWords ?? 'no court yet'}`}>
                <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.previewLabel}>How players will see it</Text>
                <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.previewWhen} numberOfLines={1}>{whenWords}</Text>
                <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.previewWhat} numberOfLines={1}>{whatWords}</Text>
                <View style={styles.previewWhere}>
                  <Ionicons name="location-outline" size={15} color={placeWords ? colors.textMuted : colors.brand} />
                  <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.previewWhereText, !placeWords && styles.bValueMissing]} numberOfLines={1}>{placeWords ?? 'Pick a court below'}</Text>
                </View>
                {note.trim() ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.previewNote} numberOfLines={2}>{note.trim()}</Text> : null}
              </View>
              <View style={styles.bRows}>
                {row('where', 'Where', placeWords ?? 'Choose', <>{farLine ? <Text style={styles.rowHint}>{farLine}</Text> : null}{courtPicker}</>, !placeWords)}
                {row('when', 'When', whenWords, <View style={styles.strips}><View style={styles.halfRow}><Text maxFontSizeMultiplier={TextScale.CARD} style={styles.rowHint}>Starts on the hour or half past</Text>{halfSwitch}</View>{dayStrip}{timeStrip}</View>)}
                {row('game', 'Game', FORMAT_LABEL[format], gameChips)}
                {row('level', 'Level', level === 'mine' && rating ? `Around ${rating.toFixed(1)}` : 'Any', levelChips)}
                {row('players', 'Players needed', String(spots), <View style={styles.halfRow}><Text maxFontSizeMultiplier={TextScale.CARD} style={styles.rowHint}>Not counting you</Text>{stepper}</View>)}
                <View style={styles.bRowWrap}><AudienceSettingRow value={audience} onOpen={openMenu} forFriends={forFriends} /></View>
              </View>
              {inviteBlock}
              {noteField}
            </>,
          )}
          {foot}
          <AudienceMenu visible={menuOpen} onClose={() => setMenuOpen(false)} value={audience} onChange={setAudience} forFriends={forFriends} />
        </View>
      </DragSheet>
    );
  }

  return (
    <DragSheet closeSignal={closeSignal} onDismissed={done} peekFraction={0.86} slideOpen
      header={<SheetTitle title={asked.length ? (params.rematch === '1' && asked.length === 1 ? `Rematch with ${askedNames}?` : `Ask ${askedNames} to hit`) : 'Schedule a hit'} line={summary} lines={2} onClose={() => setCloseSignal((n) => n + 1)} />}>
      <View style={styles.body}>
        <KeyboardScrollContext.Provider value={keyboard.reveal}>
        <ScrollView ref={keyboard.scroller} style={styles.scroll} contentContainerStyle={styles.form} keyboardShouldPersistTaps="handled" scrollEventThrottle={32}
          onScroll={(e) => { const s = e.nativeEvent.contentOffset.y > 2; if (s !== scrolled) setScrolled(s); }}
          onScrollBeginDrag={keyboard.letGo} onContentSizeChange={keyboard.contentChanged}>
          <Section strong title="When">
            <Tiles soft scroll value={day} onChange={pickDay} options={days.flatMap((d, i) => (i === 0 && !todayOpen ? [] : [{ value: i, top: i === 0 ? 'Today' : d.toLocaleDateString([], { weekday: 'short' }), main: String(d.getDate()), label: d.toDateString() }]))} />
          </Section>

          {/* One row of times. On the hour or at half past is one switch beside the heading, and every time in the row follows it. */}
          <Section strong title="Time" right={(
            <Chips soft small label="Minutes past the hour" value={half ? 'half' : 'hour'} onChange={pickHalf}
              options={[{ value: 'hour', label: ':00', a11y: 'On the hour' }, { value: 'half', label: ':30', a11y: 'Half past' }]} />
          )}>
            <ChipStrip soft reveal label="Start time" value={hour} onChange={pickHour} options={hours.map((h) => ({ value: h, label: timeLabel(h, half) }))} />
          </Section>

          <Section strong title="Where" hint={farLine ?? undefined}>
            <CourtSearch home={home} nearby={courts} nearbyState={courtsState} chosen={place} onChoose={setPlace} typed={typed} onType={(t) => { setTyped(t); setPlace(null); }} flexible={flexible} />
          </Section>

          <Section strong title="Game">
            <Chips soft fill label="Game" value={format} onChange={pickFormat} options={[{ value: 'singles', label: 'Singles' }, { value: 'doubles', label: 'Doubles' }, { value: 'hit', label: 'Just hitting' }]} />
          </Section>

          {/* Level and how many: a row each, the question on the left and its answer on the right, on a hairline. */}
          <View style={styles.rows}>
            <View style={styles.row}>
              <Text style={styles.rowTitle} accessibilityRole="header">Level</Text>
              <Chips soft label="Level" value={level} onChange={pickLevel} options={[{ value: 'mine', label: rating ? `Around ${rating.toFixed(1)}` : 'My level' }, { value: 'any', label: 'Any' }]} />
            </View>
            <View style={[styles.row, styles.rule]}>
              <View style={styles.rowWords}>
                <Text style={styles.rowTitle} accessibilityRole="header">Players needed</Text>
                <Text style={styles.rowHint}>Not counting you</Text>
              </View>
              <View style={styles.stepper}>
                <Pressable accessibilityRole="button" accessibilityLabel="One fewer" disabled={spots <= 1} hitSlop={4} onPress={() => nudge(-1)} style={({ pressed }) => [styles.step, spots <= 1 && styles.stepOff, pressed && styles.stepPressed]}>
                  <Ionicons name="remove" size={18} color={colors.text} />
                </Pressable>
                <Text style={styles.stepValue} accessibilityLiveRegion="polite">{spots}</Text>
                <Pressable accessibilityRole="button" accessibilityLabel="One more" disabled={spots >= 3} hitSlop={4} onPress={() => nudge(1)} style={({ pressed }) => [styles.step, spots >= 3 && styles.stepOff, pressed && styles.stepPressed]}>
                  <Ionicons name="add" size={18} color={colors.text} />
                </Pressable>
              </View>
            </View>
            {/* Who sees it: one more row of this list, its answer on the right; a tap opens the small menu. */}
            <View style={[styles.rule, styles.audienceRow]}><AudienceSettingRow value={audience} onOpen={openMenu} forFriends={forFriends} /></View>
          </View>

          {inviting ? (
            <Section strong title="Invite" hint={pickedUsers.length ? `${pickedUsers.length} picked · each gets it in your chat` : 'Tick who gets it in your chat'}>
              <InviteRow picked={picked} onPicked={setPicked} first={askedIds} />
              {groupCount ? <GroupsCard on={withGroups} onChange={setWithGroups} count={groupCount} /> : null}
              {/* When it opens to everyone is said once, under Post, where it stays in sight (it was also said here, word for word). */}
            </Section>
          ) : null}

          <Field soft value={note} onChangeText={(v) => setNote(v.slice(0, 280))} placeholder="Anything else? (optional)" multiline minHeight={56} />
        </ScrollView>
        </KeyboardScrollContext.Provider>
        <View pointerEvents="none" style={[styles.topRule, scrolled && styles.topRuleOn]} />

        {/* Post stays in reach at the foot of the sheet, with what it will do said under it. */}
        <View style={styles.footer}>
          {past ? <Text style={styles.error}>That time has passed. Pick a later one.</Text> : null}
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <Submit label="Schedule" onPress={post} disabled={!ready} busy={saving} waiting={past ? 'Pick a later time' : !where ? 'Choose where to play' : 'Pick who to invite'} />
          <Fine>{fine}</Fine>
        </View>
        <AudienceMenu visible={menuOpen} onClose={() => setMenuOpen(false)} value={audience} onChange={setAudience} forFriends={forFriends} />
      </View>
    </DragSheet>
  );
}

const styleDefinitions = StyleSheet.create({
  // The form scrolls; Post stays put beneath it.
  body: { flex: 1, minHeight: 0 },
  scroll: { flex: 1, minHeight: 0 },
  // The sheet's rhythm: 24 between parts, the parts' own headings 10 above their choices.
  form: { ...formBody, gap: spacing.xl, paddingBottom: spacing.xl },
  topRule: { position: 'absolute', top: 0, left: 0, right: 0, height: StyleSheet.hairlineWidth, backgroundColor: colors.border, opacity: 0 },
  topRuleOn: { opacity: 1 },
  footer: { paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: spacing.sm, gap: 20, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border, backgroundColor: colors.bg },
  error: { ...typography.small, color: colors.danger, textAlign: 'center', marginBottom: -spacing.sm },
  // Level and Players needed: the question left, the answer right, a hairline between the two. The pair
  // gives back its outer padding, so its first pills sit 24 under Game's, as every part sits under the last.
  rows: { marginVertical: -spacing.md },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md, minHeight: 48, paddingVertical: spacing.md },
  rule: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  // Who sees it: one more row of the list.
  audienceRow: { paddingVertical: spacing.xs },
  rowWords: { flexShrink: 1, gap: 2 },
  rowTitle: { ...typography.bodyStrong, color: colors.text },
  rowHint: { ...typography.small, color: colors.textMuted },
  // One white capsule, minus and plus at its ends: the phone's own stepper, in the sheet's soft white.
  stepper: { ...lift, flexDirection: 'row', alignItems: 'center', borderRadius: radius.pill, backgroundColor: colors.surface, padding: 3 },
  step: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  stepOff: { opacity: 0.3 },
  stepPressed: { backgroundColor: colors.surfaceAlt },
  stepValue: { minWidth: 28, textAlign: 'center', fontSize: 17, ...font('600'), color: colors.text, fontVariant: ['tabular-nums'] },
  // A and B (HIT_FORM_LOOK).
  strips: { gap: spacing.sm },
  whenGroup: { gap: spacing.sm },
  labelRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md, minHeight: 36 },
  groupLabel: { ...typography.smallStrong, color: colors.textMuted },
  rowPressed: { backgroundColor: colors.surfaceAlt },
  // A: More, one calm row under a dotted break; open, its rows on hairlines.
  moreRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 52, marginHorizontal: -spacing.lg, paddingHorizontal: spacing.lg },
  moreWords: { ...typography.small, color: colors.textMuted, flex: 1, textAlign: 'right' },
  moreBody: { gap: spacing.lg, paddingBottom: spacing.sm },
  // B: a little less air between parts, the rows carry the rhythm.
  formB: { gap: spacing.lg },
  preview: { gap: 3, paddingVertical: spacing.md, paddingHorizontal: spacing.lg, marginHorizontal: -spacing.xs, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border, backgroundColor: colors.surface },
  previewLabel: { ...typography.smallStrong, color: colors.textMuted, marginBottom: 4 },
  previewWhen: { ...font('500'), fontSize: 22, lineHeight: 28, letterSpacing: -0.66, color: colors.text },
  previewWhat: { ...typography.body, color: colors.textMuted },
  previewWhere: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 },
  previewWhereText: { ...typography.bodyStrong, color: colors.text, flexShrink: 1 },
  previewNote: { ...typography.small, color: colors.textMuted, marginTop: 4 },
  bRows: { marginHorizontal: -spacing.lg },
  bRowWrap: { paddingHorizontal: spacing.lg, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  bRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md, minHeight: 52, marginHorizontal: -spacing.lg, paddingHorizontal: spacing.lg },
  bValue: { flexDirection: 'row', alignItems: 'center', gap: 4, flexShrink: 1 },
  bValueText: { ...typography.body, color: colors.textMuted, flexShrink: 1 },
  bValueOpen: { color: colors.text },
  bValueMissing: { color: colors.brand, ...font('600') },
  bEditor: { gap: spacing.sm, paddingBottom: spacing.lg },
  halfRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
  // E: court and time first.
  // Out to the sheet's edges and back in, so a part that glides its height never clips the strip running to the edge.
  eBleed: { marginHorizontal: -spacing.lg },
  ePart: { gap: spacing.md },
  eInset: { paddingHorizontal: spacing.lg },
  eHead: { ...font('500'), fontSize: 20, lineHeight: 25, letterSpacing: -0.4, color: colors.text },
  eNudgedLine: { ...font('600') },
  eWhenHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 36 },
  // The line under the hours takes the part's gap inside its glide, so with nothing to say it takes no room at all.
  eHintGlide: { marginTop: -spacing.md },
  eHint: { paddingTop: spacing.md, paddingHorizontal: spacing.lg },
  eRest: { gap: spacing.md },
  eValue: { flexDirection: 'row', alignItems: 'center', gap: 4, flexShrink: 1 },
  eValueText: { ...typography.bodyStrong, color: colors.text, flexShrink: 1 },
  eInvite: { gap: spacing.sm, paddingBottom: spacing.md },
  eNote: { paddingTop: spacing.md },
});
