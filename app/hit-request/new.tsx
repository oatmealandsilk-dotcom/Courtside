import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Keyboard, Pressable, ScrollView, StyleSheet, Text, View, type TextInput } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';

import { DragSheet } from '@/components/DragSheet';
import { CourtSearch, type CourtsState } from '@/components/CourtSearch';
import { DottedRule, Field, Toggle } from '@/components/ui';
import { AddRow, DayStrip, ExtraRow, FootButton, GameList, HitPreview, STEPS, Segments, StepBody, StepHeader, StepHeading, Stepper, TimeAnswer, TimeGrid, type HitStep } from '@/components/hits/HitSteps';
import { ChipStrip, Chips, Fine, Section, SheetTitle, Submit, Tiles, formBody } from '@/components/sheet/SheetForm';
import type { HitAudience, HitRequest, ID } from '@/data/types';
import { EVERYONE_FRIENDS_LINE, audienceLine, opensAtFor } from '@/features/hits/audience';
import { FLEXIBLE_COURT, nearWord, placeLabel } from '@/features/hits/flexible';
import { markJustPosted } from '@/features/hits/hitTips';
import { AudienceMenu, AudienceSettingRow, GroupsCard, InviteRow, nameOf } from '@/features/hits/WhoSeesFirst';
import { hitShort, hitWhen, levelText } from '@/features/hits/format';
import { useHitFormLook } from '@/features/hits/hitFormLook';
import { findDirectChat } from '@/features/messages/groupRules';
import { held } from '@/features/notifications/held';
import { popUp } from '@/features/notifications/whereTo';
import { isMapCourtId } from '@/features/places/courtName';
import { fetchCourts, isClosedCourt, useLoadedSurface, type Court } from '@/features/players/courts';
import { surfaceKind } from '@/features/places/courtSurface';
import { notKnownAdult } from '@/features/players/age';
import { formatMiles, milesBetween } from '@/features/players/geo';
import { clockWords, hitsWithinLine, onTheMinute } from '@/features/players/openToHit';
import { homeFor, placeFor } from '@/features/players/positions';
import { nearestPlace } from '@/data/locations';
import { useMyCity } from '@/features/players/useMyCity';
import * as haptics from '@/lib/haptics';
import { show as showToast } from '@/lib/toast';
import { KeyboardScrollContext, useFormKeyboard } from '@/lib/keyboardScroll';
import { useApp } from '@/store/AppContext';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { TextScale, colors, font, lift, radius, readsOn, spacing, typography } from '@/theme';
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
/** D: how long "Scheduled · …" shows on the button before the sheet goes. */
const DONE_MS = 650;
/** D: how long a picked answer shows as picked before the next step comes. */
const ADVANCE_MS = 200;
/** D: another day starts at 6pm, as the court card's quick step does (components/map/QuickHit). */
const LATER_PICK = 18;
/**
 * D: the day and hour the court card's quick step passed on (?day= days from today, ?hour=), each only if it is one
 * this sheet offers: a day in its week (today only while it still has a time ahead), an hour on its list, and not
 * one that has gone by today.
 */
function carryOver(dayParam: string | undefined, hourParam: string | undefined, todayOpen: boolean): { day?: number; hour?: number } {
  const d = Number(dayParam);
  const day = dayParam && Number.isInteger(d) && d >= 0 && d < 7 && (d > 0 || todayOpen) ? d : undefined;
  const h = Number(hourParam);
  const hour = day !== undefined && hourParam && HOURS.includes(h) && (day > 0 || aheadToday(h, false)) ? h : undefined;
  return { day, hour };
}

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
  // "Play here" on a court's page or card: that court is chosen, its map id kept
  // (when it has one) so the hit shows on the court's page.
  const params = useLocalSearchParams<{ courtId?: string; courtName?: string; lat?: string; lng?: string; ask?: string; audience?: string; format?: string; note?: string; rematch?: string; day?: string; hour?: string }>();
  // Dec 16 (owner: "the scheudl to hit page needs to loook alot better"): new layouts of the same form, behind
  // HIT_FORM_LOOK (src/features/hits/hitFormLook.ts). Same state, rules and post as below; only the layout changes.
  const look = useHitFormLook();
  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + i); return d; }), []);
  // Courts book on the half hour too: ":00 / :30" beside Time moves every hour in the row to its half past
  // (Oct 7: one row of times, not a second row repeating the chosen hour). It stays as picked across days and hours.
  const [half, setHalf] = useState(false);
  // Late in the evening there is no time left today: start on tomorrow, and Today is not offered
  // (picked, it showed no times and kept a 9pm already under way). A time is left while it starts
  // at least LEAD_MS from now, at :00 or :30 as the switch says.
  const todayOpen = HOURS.some((h) => aheadToday(h, half));
  // D: the day and time picked on the court card's quick step come along (?day=, days from today; ?hour=), when still ahead.
  const carried = useMemo(() => (look === 'D' ? carryOver(params.day, params.hour, todayOpen) : null), []); // eslint-disable-line react-hooks/exhaustive-deps
  const [day, setDay] = useState(carried?.day ?? (todayOpen ? 0 : 1));
  // Left open past 9pm on Today: on to tomorrow.
  useEffect(() => { if (!todayOpen && day === 0) setDay(1); }, [todayOpen, day]);
  const nextHour = HOURS.find((h) => aheadToday(h, false)) ?? 9;
  // Opened after 9pm, tomorrow starts at 9am, not at the 9pm today ran out on (D: at 6pm, the court card's quick step's own pick).
  const [hour, setHour] = useState(carried?.hour ?? (carried?.day !== undefined && carried.day > 0 ? LATER_PICK : todayOpen ? nextHour : look === 'D' ? LATER_PICK : 9));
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
  // D: doubles from the court card's quick step (?format=doubles) needs three, as it would there.
  const [spots, setSpots] = useState(look === 'D' && params.format === 'doubles' ? 3 : 1);
  // A rematch's note says the last score ("Rematch? Last time 6–4 3–6 10–7").
  const [note, setNote] = useState(() => (params.note ?? '').slice(0, 280));
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  // D: posted, the button says so with a tick for a moment before the sheet goes.
  const [justDone, setJustDone] = useState(false);
  // The hit just posted, so the note after the sheet has gone can offer to send it.
  const posted = useRef<string | null>(null);
  const sentTo = useRef<typeof asked>([]);
  // The post on its way (Post tapped, no answer yet): the sheet closed meanwhile (X, a drag down) still says how it went.
  // It comes to '' when it went up, or the words that say why it didn't.
  const posting = useRef<Promise<string> | null>(null);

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
    if (!ready || !where) return;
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
    // D: "Scheduled · Tomorrow 6pm" with a tick, as the court card says once its quick step has posted, then away.
    if (look === 'D' && posted.current) {
      setJustDone(true);
      setTimeout(() => setCloseSignal((n) => n + 1), DONE_MS);
      return;
    }
    setCloseSignal((n) => n + 1);
  };

  // Away first, then the note: its "Send to a chat" opens the Send-to sheet over the page, never over this sheet on its way out.
  // Closed while Post was still saving: the note comes once it has (or, if it didn't post, the words the sheet would have said).
  const done = () => {
    goBack();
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

  // D: one step at a time. A court already chosen (Play here, the court card) starts on the time; the court card's
  // More options (its day and time come along) starts on the hit itself, with the rarer choices under it.
  const [step, setStep] = useState<HitStep>(() => (!place ? 'where' : carried?.hour !== undefined ? 'review' : 'when'));
  const [dir, setDir] = useState<1 | -1>(1);
  // Once the hit itself has been seen, a step gone back to returns straight to it.
  const [reached, setReached] = useState(step === 'review');
  // Whether a step has been changed yet (the first one comes up with the sheet, with no slide of its own).
  const [moved, setMoved] = useState(false);
  // The time has been picked by hand: another day keeps it rather than starting at 6pm.
  const hourPicked = useRef(carried?.hour !== undefined);
  const [noteOpen, setNoteOpen] = useState(() => !!note.trim());
  const noteInput = useRef<TextInput>(null);
  // "Choose where to play" tapped before a court is: the search box takes the keyboard.
  const [findCourt, setFindCourt] = useState(0);
  // The court's surface on its card, once the courts on the phone know it (as HitCard says it).
  const loadedSurface = useLoadedSurface(look === 'D' ? place?.id : undefined);
  const advance = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(advance.current), []);
  const go = (to: HitStep) => {
    clearTimeout(advance.current);
    Keyboard.dismiss();
    setDir(STEPS.indexOf(to) >= STEPS.indexOf(step) ? 1 : -1);
    setMoved(true);
    setStep(to);
    if (to === 'review') setReached(true);
    keyboard.scroller.current?.scrollTo({ y: 0, animated: false });
  };
  // After a pick: the next step, or the hit itself once it has been seen.
  const nextAfter = (s: HitStep): HitStep => (reached ? 'review' : STEPS[Math.min(STEPS.length - 1, STEPS.indexOf(s) + 1)]);
  const onAfter = (s: HitStep) => { clearTimeout(advance.current); advance.current = setTimeout(() => go(nextAfter(s)), ADVANCE_MS); };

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

  if (look === 'D') {
    const back = STEPS.indexOf(step) > 0 ? () => { haptics.untap(); go(STEPS[STEPS.indexOf(step) - 1]); } : undefined;
    const close = () => setCloseSignal((n) => n + 1);
    const miles = where && where.lat !== undefined && where.lng !== undefined && home ? formatMiles(milesBetween(home, { lat: where.lat, lng: where.lng })) : null;
    const placeLine = where ? [placeLabel(where), miles].filter(Boolean).join(' · ') : null;
    // The day and time in words, as they will be said: "Tomorrow at 6pm", "Saturday at 9:30am".
    const timeWords = `${dayWord} at ${timeLabel(hour, half)}`;
    const pickCourt = (c: HitRequest['place'] | null) => { setPlace(c); if (c) { haptics.untap(); onAfter('where'); } };
    const pickDayD = (d: number) => {
      if (d === day) return;
      haptics.untap(); setDay(d);
      // Not picked by hand yet: today starts at the next time ahead, another day at 6pm (the quick step's own rule).
      if (!hourPicked.current) setHour(d === 0 ? (HOURS.find((h) => aheadToday(h, half)) ?? hour) : LATER_PICK);
    };
    const pickTime = (h: number) => { hourPicked.current = true; if (h !== hour) { haptics.untap(); setHour(h); } onAfter('when'); };
    const pickGame = (f: HitRequest['format']) => { pickFormat(f); onAfter('game'); };
    const levelChoice = level === 'mine' && rating ? levelText({ levelMin: Math.max(1, rating - stepFor), levelMax: Math.min(16.5, rating + stepFor) }, currentUser?.profile.skillSystem) : null;
    const levelMine = rating ? levelText({ levelMin: Math.max(1, rating - stepFor), levelMax: Math.min(16.5, rating + stepFor) }, currentUser?.profile.skillSystem) : null;
    const loaded = surfaceKind(loadedSurface);
    // While it isn't out for everyone, the line its card will carry (HitCard's own words, from audienceLine).
    const draft = { audience, opensAt: opensAt ? onTheMinute(opensAt).toISOString() : undefined, spots, joinedIds: [], authorId: currentUser?.id ?? '', invitedIds: pickedUsers.map((u) => u.id) } as unknown as HitRequest;
    const audienceWords = inviting ? audienceLine(draft, currentUser?.id ?? null) : null;
    // What still stands between you and Schedule, and where a tap on the waiting button takes you.
    const waiting = past ? 'Pick a later time' : !where ? 'Choose where to play' : needsInvite ? 'Pick who to invite' : null;
    const guide = () => {
      haptics.reject();
      if (past) go('when');
      else if (!where) go('where');
      else keyboard.scroller.current?.scrollToEnd({ animated: true });
    };
    const footLabel = step === 'review' ? `${justDone ? 'Scheduled' : 'Schedule'} · ${whenWords}` : reached ? 'Done' : 'Next';
    const footPress = step === 'review' ? (waiting ? guide : () => { void post(); })
      : step === 'where' && !where ? () => { haptics.untap(); setFindCourt((n) => n + 1); }
        : () => { haptics.untap(); go(nextAfter(step)); };
    const footWaiting = step === 'review' ? waiting : step === 'where' && !where ? 'Choose where to play' : null;
    const openNote = () => { haptics.untap(); setNoteOpen(true); setTimeout(() => noteInput.current?.focus(), 60); };
    const heading = step === 'where' ? { title: 'Which court?', line: farLine }
      : step === 'when' ? { title: 'What time?', line: placeLine }
        : step === 'game' ? { title: 'What game?', line: [placeLine, whenWords].filter(Boolean).join(' · ') }
          : { title: 'Look good?', line: null };
    return (
      <DragSheet closeSignal={closeSignal} onDismissed={done} peekFraction={0.86} slideOpen
        header={<StepHeader title={title} step={step} onBack={back} onClose={close} />}>
        <View style={styles.body}>
          <KeyboardScrollContext.Provider value={keyboard.reveal}>
            <ScrollView ref={keyboard.scroller} style={styles.scroll} contentContainerStyle={styles.formD} keyboardShouldPersistTaps="handled" scrollEventThrottle={32}
              onScroll={(e) => { const sc = e.nativeEvent.contentOffset.y > 2; if (sc !== scrolled) setScrolled(sc); }}
              onScrollBeginDrag={keyboard.letGo} onContentSizeChange={keyboard.contentChanged}>
              <StepBody step={step} dir={dir} animate={moved}>
                <StepHeading title={heading.title} line={heading.line} />
                {step === 'where' ? (
                  <CourtSearch asRows focusSignal={findCourt} home={home} nearby={courts} nearbyState={courtsState} chosen={place} onChoose={pickCourt} typed={typed} onType={(t) => { setTyped(t); setPlace(null); }} flexible={flexible} />
                ) : step === 'when' ? (
                  <View style={styles.whenD}>
                    <DayStrip value={day} onChange={pickDayD}
                      days={days.flatMap((d, i) => (i === 0 && !todayOpen ? [] : [{ value: i, top: i === 0 ? 'Today' : d.toLocaleDateString([], { weekday: 'short' }), main: String(d.getDate()), a11y: i === 0 ? 'Today' : i === 1 ? `Tomorrow, ${d.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' })}` : d.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' }) }]))} />
                    <View style={styles.timesD}>
                      <TimeAnswer words={timeWords} half={half} onHalf={(h) => pickHalf(h ? 'half' : 'hour')} />
                      <TimeGrid value={hour} onChange={pickTime} options={hours.map((h) => ({ value: h, label: timeLabel(h, half) }))} />
                    </View>
                  </View>
                ) : step === 'game' ? (
                  <GameList value={format} onChange={pickGame} />
                ) : (
                  <>
                    <HitPreview me={{ name: currentUser?.name ?? 'You', seed: currentUser?.avatarSeed ?? 'me', uri: currentUser?.avatarUrl }}
                      when={hitWhen(start.toISOString())} place={where ? placeLabel(where) : null} miles={miles} surface={loaded}
                      format={format} level={levelChoice ?? 'Any level'} spots={spots} note={note.trim()}
                      audience={audienceWords ? { line: audienceWords, icon: audience === 'invite_only' ? 'lock-closed-outline' : 'time-outline' } : null}
                      onWhen={() => go('when')} onWhere={() => go('where')} onGame={() => go('game')} />
                    <View>
                      <ExtraRow first label="Level" answer={levelMine ? undefined : 'Any level'}
                        control={levelMine ? <Segments label="Level" value={level} onChange={pickLevel} options={[{ value: 'mine', label: levelMine, a11y: `Around your level, ${levelMine}` }, { value: 'any', label: 'Any' }]} /> : undefined} />
                      <ExtraRow label="Players needed" hint="Not counting you" control={<Stepper value={spots} min={1} max={3} onChange={nudge} />} />
                      <ExtraRow label="Who sees it" answer={nameOf(audience, forFriends)} onPress={() => { haptics.untap(); openMenu(); }}
                        a11y={`Who sees it: ${nameOf(audience, forFriends)}. Opens the choices`} />
                      {inviting ? (
                        <View style={[styles.rule, styles.inviteD]}>
                          <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.rowHint, needsInvite && styles.inviteNeeded, needsInvite && !readsOn(colors.brand, colors.bg) && { color: colors.text }]}>{pickedUsers.length ? `${pickedUsers.length} picked · each gets it in your chat` : 'Tick who gets it in your chat'}</Text>
                          <InviteRow picked={picked} onPicked={setPicked} first={askedIds} />
                          {groupCount ? (
                            <Pressable accessibilityRole="switch" accessibilityState={{ checked: withGroups }} accessibilityLabel="My groups"
                              onPress={() => { (withGroups ? haptics.untap : haptics.tap)(); setWithGroups(!withGroups); }} style={({ pressed }) => [styles.groupsD, pressed && styles.rowPressed]}>
                              <View style={styles.rowWords}>
                                <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.groupsTitle}>My groups</Text>
                                <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.rowHint}>{withGroups ? `Everyone in your ${groupCount === 1 ? 'group' : `${groupCount} groups`} can see it and join.` : 'Only the people you tick.'}</Text>
                              </View>
                              <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants"><Toggle value={withGroups} onChange={setWithGroups} /></View>
                            </Pressable>
                          ) : null}
                        </View>
                      ) : null}
                      {noteOpen ? (
                        <View style={[styles.rule, styles.noteD]}>
                          <Field inputRef={noteInput} soft well value={note} onChangeText={(v) => setNote(v.slice(0, 280))} placeholder="Pace, match play, who brings balls…" multiline minHeight={80} accessibilityLabel="Note" />
                        </View>
                      ) : <AddRow label="Add a note" icon="create-outline" onPress={openNote} />}
                    </View>
                  </>
                )}
              </StepBody>
            </ScrollView>
          </KeyboardScrollContext.Provider>
          <View pointerEvents="none" style={[styles.topRule, scrolled && styles.topRuleOn]} />
          <View style={styles.footerD}>
            {step === 'review' && past ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.errorD}>That time has passed. Pick a later one.</Text> : null}
            {step === 'review' && error ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.errorD} accessibilityLiveRegion="polite">{error}</Text> : null}
            <FootButton label={footLabel} waiting={footWaiting} busy={saving && !justDone} done={justDone} onPress={footPress}
              a11y={step === 'review' && !waiting ? `Schedule: ${FORMAT_LABEL[format]}, ${whenWords}` : undefined} />
            {step === 'review' ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.fineD}>{fine}</Text> : null}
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
  // D: one column on the sheet's 16 margins; the step's parts 24 apart; the foot's button over one quiet line.
  formD: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xxl },
  whenD: { gap: spacing.xl },
  timesD: { gap: spacing.sm },
  inviteD: { gap: spacing.md, paddingVertical: spacing.md },
  inviteNeeded: { color: colors.brand, ...font('600') },
  groupsD: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 56, marginHorizontal: -spacing.lg, paddingHorizontal: spacing.lg },
  groupsTitle: { ...typography.bodyStrong, fontSize: 16, color: colors.text },
  noteD: { paddingVertical: spacing.md },
  footerD: { paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: spacing.sm, gap: spacing.sm, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border, backgroundColor: colors.bg },
  errorD: { ...typography.small, color: colors.danger, textAlign: 'center' },
  fineD: { ...typography.small, color: colors.textMuted, textAlign: 'center' },
});
