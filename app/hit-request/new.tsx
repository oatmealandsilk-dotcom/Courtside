import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Keyboard, Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions, type LayoutChangeEvent, type TextInput } from 'react-native';
import { router, useLocalSearchParams, useNavigation } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';

import { FoldChevron } from '@/components/ui/FoldChevron';
import { DragSheet } from '@/components/DragSheet';
import { CourtSearch, type CourtsState } from '@/components/CourtSearch';
import { DottedRule, Field } from '@/components/ui';
import { ChipStrip, Chips, Fine, Section, SheetTitle, Submit, Tiles, formBody } from '@/components/sheet/SheetForm';
import type { HitAudience, HitRequest, ID, User } from '@/data/types';
import { firstDaySays } from '@/features/dayOne/dayOne';
import type { PhoneContact } from '@/features/contacts/phoneContacts';
import { firstName, textToHit } from '@/features/contacts/textContact';
import { EVERYONE_FRIENDS_LINE, HIT_FRIENDS, MAX_SPOTS, opensAtFor, savedUntilFor, spotsFor } from '@/features/hits/audience';
import { FLEXIBLE_COURT, FLEXIBLE_LINE, FLEXIBLE_TITLE, flexiblePlace, nearWord } from '@/features/hits/flexible';
import { groupBars } from '@/features/hits/groupHit';
import { markJustPosted } from '@/features/hits/hitTips';
import { groupName } from '@/features/messages/groupRules';
import { InvitePlayersPage, groupOfWho, whoOptions, whoValue } from '@/features/hits/InvitePlayers';
import { AudienceMenu, AudienceSettingRow, GroupsCard, HIT_INVITE_MAX, InviteRow, nameOf } from '@/features/hits/WhoSeesFirst';
import { daysAhead, hitShort, levelText } from '@/features/hits/format';
import { cleanHitName } from '@/features/hits/hitName';
import { useHitFormLook } from '@/features/hits/hitFormLook';
import { findDirectChat } from '@/features/messages/groupRules';
import { held } from '@/features/notifications/held';
import { popUp } from '@/features/notifications/whereTo';
import { isMapCourtId, labelOf } from '@/features/places/courtName';
import { courtRows, fetchCourts, isClosedCourt, peekCourts, type Court } from '@/features/players/courts';
import { useCourtHits } from '@/features/places/useCourtHits';
import { CourtMapSnapshots } from '@/components/map/CourtMapThumb';
import { Collapse } from '@/components/ui/Collapse';
import { Fold, useFoldTogether, useFoldTrack, type FoldTrack } from '@/components/ui/Fold';
import { HeightGlide } from '@/components/ui/HeightGlide';
import { CourtHeader, CourtStrip, FlexibleRow, brandOn, FormRowE, GamePick, GroupsLine, HalfSwitch, HereHint, HourGrid, PillsE, StepperE, WeekRow, WhenHeading } from '@/components/hits/HitFormE';
import { HitCourt, useCourtRoom } from '@/components/hits/HitCourt';
import { otherClockLine } from '@/features/hits/courtClock';
import { Cells, GameTabs, JoinInstead, LINE_MS, Line, Options, WhenPanel, WhereList, WordsRow, levelOptions, type LineState, type WhereChoice } from '@/components/hits/HitForm1';
import { anytimeOn, dayMoment, isAnytime } from '@/features/hits/anytime';
import { HitNameField } from '@/components/hits/HitNameField';
import { HIT_UP_MS, HitUp } from '@/components/hits/HitUp';
import type { DayItem } from '@/components/hits/DayStrip';
import type { WheelItem } from '@/components/hits/WhenWheel';
import { RepeatPanel, repeatShort, repeatWords } from '@/components/hits/RepeatRow';
import type { HitRepeat } from '@/features/hits/repeat';
import { CourtGlyph } from '@/components/map/CourtGlyph';
import { useToday } from '@/components/tennis/month/useDays';
import { lastHitNow, loadLastHit, saveLastHit, type LastHit } from '@/features/hits/lastHit';
import { useFindable } from '@/features/people/findable';
import { notKnownAdult } from '@/features/players/age';
import { formatMiles, milesBetween } from '@/features/players/geo';
import { clockWords, hitsWithinLine } from '@/features/players/openToHit';
import { homeFor, homeIsStandIn, placeFor } from '@/features/players/positions';
import { useNoHomeLine } from '@/features/players/useNoHomeLine';
import { nearestPlace } from '@/data/locations';
import { useMyCity } from '@/features/players/useMyCity';
import { confirm } from '@/lib/confirm';
import * as haptics from '@/lib/haptics';
import { show as showToast } from '@/lib/toast';
import { KeyboardScrollContext, useFormKeyboard } from '@/lib/keyboardScroll';
import { useKeysUp } from '@/lib/useKeysUp';
import { useApp, useReach } from '@/store/AppContext';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { TextScale, colors, font, lift, radius, spacing, typography } from '@/theme';
import { goBack, useTabLeave } from '@/lib/goBack';
import { useStillLoading } from '@/lib/useStillLoading';
import { cutWords } from '@/lib/cutWords';

const HOURS = [6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21];
/**
 * "6pm", "6:30pm", "12pm": a time the way people say it, and the way its
 * sibling sheet, Open to hit (opened from the same map), writes its times.
 */
const timeLabel = (h: number, half = false) => { const d = new Date(); d.setHours(h, half ? 30 : 0, 0, 0); return clockWords(d); };
/** A start today is offered while it is at least this far ahead (6:30pm still at 6:05pm, with :30 on). */
const LEAD_MS = 10 * 60_000;
/** Whether h:00 (or h:30, `half`) today is still far enough ahead to offer. */
const aheadToday = (h: number, half: boolean) => { const d = new Date(); d.setHours(h, half ? 30 : 0, 0, 0); return d.getTime() >= Date.now() + LEAD_MS; };
const FORMAT_LABEL: Record<HitRequest['format'], string> = { singles: 'Singles', doubles: 'Doubles', hit: 'Just hitting' };
/**
 * Look 1's wheels (Dec 17): two weeks of days (today and the fourteen after) and a start every 15 minutes from 6am to
 * 10pm, as minutes after midnight.
 */
const WHEEL_DAYS = 15;
const FIRST_MIN = 6 * 60;
const LAST_MIN = 22 * 60;
const STEP_MIN = 15;
const WHEEL_TIMES = Array.from({ length: (LAST_MIN - FIRST_MIN) / STEP_MIN + 1 }, (_, i) => FIRST_MIN + i * STEP_MIN);
/** How many of the likeliest people to invite look 1 shows before "See everyone". */
/** A day (its midnight) at a time of day, in minutes. */
const atMinutes = (dayStart: Date, mins: number) => { const d = new Date(dayStart); d.setHours(Math.floor(mins / 60), mins % 60, 0, 0); return d; };
/** Whether a start today at `mins` is still far enough ahead to offer (look 1's wheel). */
const aheadTodayAt = (mins: number) => { const d = new Date(); d.setHours(Math.floor(mins / 60), mins % 60, 0, 0); return d.getTime() >= Date.now() + LEAD_MS; };
/**
 * The soonest start today: LEAD_MS from now, on the next five minutes (Dec 28, owner: "You can schedule as soon youd like
 * within 10 min"). On quarter hours alone the first one could be 24 minutes off. Null when it is a quarter hour itself
 * (the wheel has it already) or outside the wheel's hours.
 */
const soonestToday = () => {
  const d = new Date(Date.now() + LEAD_MS);
  if (d.getDate() !== new Date().getDate()) return null;
  const m = Math.ceil((d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60) / 5) * 5;
  return m % STEP_MIN === 0 || m < FIRST_MIN || m > LAST_MIN ? null : m;
};
/** A time of day put on the wheel: to its 15 minutes, between 6am and 10pm. */
const onWheel = (mins: number) => Math.min(LAST_MIN, Math.max(FIRST_MIN, Math.round(mins / STEP_MIN) * STEP_MIN));
/** How far ahead the sheet's first guess at a time is: the next evening at least this far off (look 1). */
const GUESS_AHEAD_MS = 3 * 3_600_000;
/** The courts near you that a hit may be at. The same list for the same courts, so asking for them again changes nothing on the page. */
const offered = new WeakMap<Court[], Court[]>();
const openCourts = (list: Court[]): Court[] => {
  const open = offered.get(list) ?? list.filter((c) => !isClosedCourt(c));
  offered.set(list, open);
  return open;
};
/** A court further than this from you is not offered as your court (you're away from home). */
const YOUR_COURT_MILES = 30;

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
  const { currentUser, detectedCoords, users, openness, feedGroups, feedGroupsOn, lastSeen, hitRequests, followedCourts, conversations, currentUserId, blockedIds, followEdges, actions } = useApp();
  useReach();
  const { findable } = useFindable();
  const [closeSignal, setCloseSignal] = useState(0);
  // Dec 16 (owner: "the scheudl to hit page needs to loook alot better"): new layouts of the same form, behind
  // HIT_FORM_LOOK (src/features/hits/hitFormLook.ts). Same state, rules and post; only the layout changes.
  const look = useHitFormLook();
  // The days offered: a week, or two on look 1's day wheel. Counted again from the new today when the date changes with the sheet open.
  const today = useToday();
  const days = useMemo(() => Array.from({ length: look === '1' ? WHEEL_DAYS : 7 }, (_, i) => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + i); return d; }), [today]); // eslint-disable-line react-hooks/exhaustive-deps
  // "Play here" on a court's page or card: that court is chosen, its map id kept
  // (when it has one) so the hit shows on the court's page.
  const params = useLocalSearchParams<{ courtId?: string; courtName?: string; lat?: string; lng?: string; ask?: string; audience?: string; format?: string; note?: string; rematch?: string; at?: string; chat?: string; group?: string }>();
  // "Set up a hit" in a chat, or on a group's page: it is for the people in that chat, and lands there as a card rather than in
  // a chat with each of them. Only they see it, unless Who sees it is changed.
  const forChat = params.chat ? conversations.find((c) => c.id === params.chat) : undefined;
  // From a group's page or its chat: for everyone in the group, each told by the invite itself, in its chat or not.
  const groupId = params.group ?? forChat?.feedGroupId;
  const forGroup = groupId ? feedGroups.find((g) => g.id === groupId) : undefined;
  const forIds = forGroup?.members.map((m) => m.id) ?? forChat?.participantIds;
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
  // Look 1: the court card's quick step (or any link) hands over a day and time (?at=) on the wheels' grid, within their two weeks.
  const [seed1] = useState(() => {
    if (look !== '1' || !params.at) return null;
    const d = new Date(params.at);
    if (!Number.isFinite(d.getTime()) || d.getTime() < Date.now() + LEAD_MS) return null;
    const ahead = daysAhead(d, new Date());
    if (isAnytime(d) && ahead < WHEEL_DAYS) return { day: ahead, mins: 18 * 60, anytime: true };
    const m = d.getHours() * 60 + d.getMinutes();
    if (ahead < 0 || ahead >= WHEEL_DAYS || m < FIRST_MIN || m > LAST_MIN || m % STEP_MIN) return null;
    return { day: ahead, mins: m, anytime: false };
  });
  // Look 1: today is on the day wheel while one of its times is still ahead.
  const todayOpen1 = WHEEL_TIMES.some(aheadTodayAt); // (10pm is a quarter hour, so the soonest start never outlasts these.)
  // The soonest start, as the sheet opened: an extra row on today's time wheel, there to pick until it has gone by.
  const [soonest] = useState(soonestToday);
  const todayHas = look === '1' ? todayOpen1 : todayOpen;
  // The day picked, kept as counted from the day the sheet opened, so past midnight it is still the same date (Tomorrow is then Today).
  const [openedOn] = useState(() => days[0]);
  const gone = daysAhead(days[0], openedOn);
  const [dayKept, keepDay] = useState(look === '1' ? (seed1?.day ?? 1) : seedAt && (seedAt.day > 0 || todayOpen) ? seedAt.day : todayOpen ? 0 : 1);
  const day = Math.min(days.length - 1, Math.max(0, dayKept - gone));
  const setDay = (d: number) => keepDay(d + gone);
  // Look 1: the start as minutes after midnight, on the wheel's 15 minutes (the first guess replaces it as the sheet fills in).
  const [mins, setMins] = useState(seed1?.mins ?? 18 * 60);
  // Look 1: the day alone, with no start time (features/hits/anytime).
  const [anytime, setAnytime] = useState(seed1?.anytime ?? false);
  // Look 1: it comes round every day, week or two weeks (features/hits/repeat). Never remembered: each time it is chosen.
  const [repeats, setRepeats] = useState<HitRepeat | null>(null);
  const noRepeat = useRef<string | null>(null);
  // Left open past 9pm on Today: on to tomorrow.
  useEffect(() => { if (!todayHas && day === 0) setDay(1); }, [todayHas, day]);
  const nextHour = HOURS.find((h) => aheadToday(h, false)) ?? 9;
  // Opened after 9pm, tomorrow starts at 9am, not at the 9pm today ran out on (look E: at 6pm, the quick step's own pick for another day).
  const [hour, setHour] = useState(seedAt?.hour ?? (todayOpen ? nextHour : look === 'E' ? 18 : 9));
  // "Ask to hit": the players it also goes to, in your chat with each. Only people you may message (an adult, or a teen who follows you).
  // Worked out again once the server has said who may be messaged (openness, migration 64).
  // Someone who came already picked follows the same rules as someone picked here: findable, and for a teen, following each other.
  const mayAsk = (u: User) => findable(u) && (look !== '1' || !currentUser || !notKnownAdult(currentUser)
    || (followEdges.some((e) => e.followerId === currentUser.id && e.followingId === u.id) && followEdges.some((e) => e.followerId === u.id && e.followingId === currentUser.id)));
  const asked = useMemo(() => (forIds ? forIds.filter((id) => id !== currentUserId && !blockedIds.includes(id)).flatMap((id) => { const u = users.find((x) => x.id === id); return u ? [u] : []; }) : (params.ask ?? '').split(',').filter((id, i, all) => !!id && all.indexOf(id) === i && id !== currentUser?.id && actions.canMessage(id))
    .flatMap((id) => { const u = users.find((x) => x.id === id); return u && mayAsk(u) ? [u] : []; }).slice(0, HIT_INVITE_MAX)), [forIds?.join(), currentUserId, blockedIds, params.ask, users, currentUser, findable, followEdges, actions, openness]); // eslint-disable-line react-hooks/exhaustive-deps
  const namesOf = (list: { name: string }[]) => (list.length === 1 ? list[0].name.split(' ')[0] : list.length === 2 ? `${list[0].name.split(' ')[0]} and ${list[1].name.split(' ')[0]}` : `${list.length} players`);
  const chatName = forChat ? groupName(forChat, users, currentUserId) : forGroup?.name ?? '';
  const askedNames = chatName ? chatName : namesOf(asked);
  // Who sees it first: everyone (as before), or the people you invite first, or only them.
  // A rematch starts as an invite for the one player (any of the three can still be picked).
  const [chosenAudience, setAudience] = useState<HitAudience>(params.audience === 'save_spot' || params.audience === 'invite_first' || params.audience === 'invite_only' ? params.audience : params.chat || params.group ? 'invite_only' : 'everyone');
  const askedIds = useMemo(() => asked.map((u) => u.id), [asked]);
  const [picked, setPicked] = useState<ID[]>([]);
  // Look 1: everyone sees it, and only the people of this group can join (features/hits/groupHit). An adult's choice alone:
  // a teen's hit reaches the friends who follow them back, never a group.
  const [groupOnlyId, setGroupOnly] = useState<ID | null>(null);
  const joinGroups = look === '1' && currentUser && !notKnownAdult(currentUser) ? feedGroups : [];
  const groupOnly = joinGroups.find((g) => g.id === groupOnlyId);
  const groupOnlyIds = useMemo(() => groupOnly?.members.map((m) => m.id), [groupOnly]);
  // The group's own chat, when you are in it: the hit's card goes there too.
  const groupOnlyChat = groupOnly ? conversations.find((c) => c.feedGroupId === groupOnly.id) : undefined;
  // (Once the account is known: opened by a link or a reload, the page is here before it.)
  useEffect(() => { if (look === '1' && currentUserId && feedGroupsOn === null) void actions.loadFeedGroups(); }, [currentUserId]); // eslint-disable-line react-hooks/exhaustive-deps
  // Picked before a group was, and not in it: they come back if the hit opens up again, or goes to a group they are in.
  const outside = useRef<ID[]>([]);
  const pickAudience = (v: HitAudience) => {
    if (outside.current.length) { setPicked([...new Set([...picked, ...outside.current])].slice(0, HIT_INVITE_MAX)); outside.current = []; }
    setError(''); setGroupOnly(null); setAudience(v);
  };
  const pickGroupOnly = (id: ID) => {
    const inIt = feedGroups.find((g) => g.id === id)?.members.map((m) => m.id) ?? [];
    setAudience('everyone');
    setError('');
    setGroupOnly(id);
    // Nobody from outside it could join: they are not asked.
    const all = [...new Set([...picked, ...outside.current])];
    outside.current = all.filter((x) => !inIt.includes(x));
    setPicked(all.filter((x) => inIt.includes(x)));
  };
  // Look 1 (Dec 28): anyone can join, and whoever you invite has a spot saved, with no choice to make between the two.
  const audience: HitAudience = look === '1' && (chosenAudience === 'everyone' || chosenAudience === 'save_spot') ? (picked.length && !groupOnly ? 'save_spot' : 'everyone') : chosenAudience;
  const inviting = audience !== 'everyone';
  // The players from "Ask to hit" start ticked, once they are known.
  const seeded = useRef(false);
  useEffect(() => { if (!seeded.current && askedIds.length) { seeded.current = true; setPicked((p) => [...askedIds, ...p.filter((id) => !askedIds.includes(id))].slice(0, HIT_INVITE_MAX)); } }, [askedIds]);
  // People in your contacts who aren't on CourtSide: each gets a text you send, once the hit is up (features/hits/ContactPanes).
  // Only on a hit anyone can join: a link to one for invites, or for a group, would let nobody new in. They come back if it opens up again.
  const [textPicks, setTexts] = useState<PhoneContact[]>([]);
  const canText = look === '1' && !groupOnly && (audience === 'everyone' || audience === 'save_spot');
  const texting = canText ? textPicks : [];
  const pickedUsers = picked.flatMap((id) => { const u = users.find((x) => x.id === id); return u ? [u] : []; });
  const [withGroups, setWithGroups] = useState(false);
  // "My groups" is for someone known to be an adult. Groups are for everyone
  // now (migration 149), but a teen's hit still reaches only the people the
  // teen rules let see it (hits/visible), never a whole group of strangers,
  // so a teen isn't offered a switch that says it would.
  const groupCount = currentUser && !notKnownAdult(currentUser) ? feedGroups.length : 0;
  // A saved spot is for someone by name, never a whole group.
  const groupsOn = inviting && audience !== 'save_spot' && withGroups && groupCount > 0;
  // Who gets the hit's card in your chat: the ticked when inviting, the asked otherwise.
  const recipients = inviting || look === '1' ? pickedUsers : asked;
  // Over the people to tick. From a chat or group each is invited; otherwise each also gets the card in your chat.
  const inviteHint = forIds ? (pickedUsers.length ? `${pickedUsers.length} picked · each is invited` : 'Tick who to invite')
    : pickedUsers.length ? `${pickedUsers.length} picked · each gets it in your chat` : 'Tick who gets it in your chat';
  // Exactly the people in the chat or group reads as its name; anyone left out or added, as how many.
  const others = (forIds ?? []).filter((id) => id !== currentUserId);
  const whole = !!chatName && recipients.length === others.length && recipients.every((u) => others.includes(u.id));
  const recipientNames = whole ? chatName : namesOf(recipients);
  const overCap = audience === 'invite_only' && others.length > HIT_INVITE_MAX && recipients.length === HIT_INVITE_MAX;
  const [place, setPlace] = useState<HitRequest['place'] | null>(() => {
    const name = params.courtName?.trim();
    const lat = Number(params.lat); const lng = Number(params.lng);
    if (!name || !params.lat || !params.lng || !Number.isFinite(lat) || !Number.isFinite(lng)) return null;
    return { ...(isMapCourtId(params.courtId) ? { id: params.courtId } : {}), name: cutWords(name, 120), lat, lng };
  });
  const [typed, setTyped] = useState('');
  // A typed town ("Cary, NC") is looked up first, as the map does, so the courts are never another city's in the same state.
  // Not known to be an adult: a hit reaches only the friends who follow you back (hits/visible), and the sheet says so.
  const forFriends = !!currentUser && notKnownAdult(currentUser);
  const { town, city: myCityAt, pending: townPending } = useMyCity(currentUser);
  const home = useMemo(() => (currentUser && !(townPending && !detectedCoords) ? homeFor(currentUser, detectedCoords, town) : null), [currentUser, detectedCoords, town, townPending]);
  // Where the courts are listed and measured from: never a stand-in for a town that isn't known (homeIsStandIn). Then no court
  // is filled in and none is called near; the sheet says what to do (`lost`) and the search finds courts by name anywhere.
  const standIn = !!currentUser && homeIsStandIn(currentUser, detectedCoords, town);
  const from = standIn ? null : home;
  const lost = useNoHomeLine(currentUser, !!home && standIn);
  // Already on the phone (the map asks for the same ones), the courts are in from the first drawing.
  const [onPhone] = useState(() => (from ? peekCourts(from) : undefined));
  const [courts, setCourts] = useState<Court[]>(() => (onPhone ? openCourts(onPhone) : []));
  // So an empty Where says why: still on their way, or couldn't load.
  const [courtsState, setCourtsState] = useState<CourtsState>(onPhone ? 'ready' : 'loading');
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
    if (!from) { setCourts((had) => (had.length ? [] : had)); setCourtsState('loading'); return undefined; }
    let on = true;
    fetchCourts(from).then((list) => { if (on) { setCourts(openCourts(list)); setCourtsState('ready'); } }).catch(() => { if (on) { setCourts([]); setCourtsState('failed'); } });
    return () => { on = false; };
  }, [from]);
  // Asking one player who'd rather hit nearer than you are (migration 120): the same friendly line as their card, where you pick the court.
  const farLine = useMemo(() => {
    const them = asked.length === 1 ? asked[0] : null;
    const spot = them ? lastSeen[them.id] : undefined;
    if (!them || !spot || !from) return null;
    return hitsWithinLine(them, milesBetween(from, spot), spot.city || them.location);
  }, [asked, lastSeen, from]);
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
  const [spots, setSpots] = useState((look === 'E' || look === '1') && params.format === 'doubles' ? 3 : 1);
  // A rematch's note says the last score ("Rematch? Last time 6–4 3–6 10–7").
  const [note, setNote] = useState(() => cutWords(params.note ?? '', 280));
  // What they call it ("Open doubles"), said first on its card. Never needed.
  const [hitTitle, setHitTitle] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  // The hit just posted, so the note after the sheet has gone can offer to send it.
  const posted = useRef<string | null>(null);
  const sentTo = useRef<typeof asked>([]);
  const invited = useRef<ID[] | null | undefined>(undefined);
  // The post on its way (Post tapped, no answer yet): the sheet closed meanwhile (X, a drag down) still says how it went.
  // It comes to '' when it went up, or the words that say why it didn't.
  const posting = useRef<Promise<string> | null>(null);
  // Look E: "Scheduled · Tomorrow 6pm" on the button for a moment after it went up, then the sheet goes.
  const [scheduled, setScheduled] = useState(false);
  const scheduledTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(scheduledTimer.current), []);
  // The sheet goes once: a hand closing it while "Scheduled" shows, or a second close, never runs what follows twice.
  const finished = useRef(false);

  const start = look === '1' ? (anytime ? anytimeOn(days[day]) : atMinutes(days[day], mins)) : new Date(days[day]); if (look !== '1') start.setHours(hour, half ? 30 : 0, 0, 0);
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
  const atWords = (d: Date) => `${d.toDateString() === new Date().toDateString() ? '' : `${d.toLocaleDateString([], { weekday: 'short' })} `}at ${clockWords(d)}`;
  const opensText = opensAt ? atWords(opensAt) : '';
  const savedText = audience === 'save_spot' ? atWords(new Date(savedUntilFor(start.toISOString()))).replace(/^at /, '').replace(' at ', ' ') : '';
  // The invite as it will read, updated as you choose.
  const dayWord = day === 0 ? 'Today' : day === 1 ? 'Tomorrow' : days[day].toLocaleDateString([], { weekday: 'long' });
  // For everyone, and sent to someone too: the card goes in the chat it was started from, or in yours with each one asked.
  // Started from a group's page with no chat of yours, nothing more is sent.
  const alsoSent = forChat ? `It goes in ${chatName} too.` : forGroup || !asked.length || look === '1' ? '' : `${askedNames} ${asked.length === 1 ? 'gets' : 'get'} it in your chat too.`;
  // One short line under Post that adds only what "Who sees it" doesn't say.
  // Who an invite-first hit opens to afterwards: someone not known to be an adult is only ever seen by friends who follow them back.
  const opens = (at: string) => (forFriends ? `opens ${at} to ${HIT_FRIENDS}` : `opens to everyone ${at}`);
  const fine = audience === 'save_spot'
    ? `${recipients.length ? `${recipientNames} ${recipients.length === 1 ? 'has' : 'have'}` : 'They have'} until ${savedText}. Then anyone can take a saved spot.`
    : audience === 'invite_only'
    ? `Only ${recipients.length ? recipientNames : 'the people you invite'}${groupsOn ? ' and your groups' : ''} can see it.${overCap ? ` An invite goes to ${HIT_INVITE_MAX} people at most.` : ''}`
    : audience === 'invite_first'
      ? (opensNow ? `It starts within 3 hours, so it ${opens('now')}.` : `If a spot’s left ${opensText}, it opens to ${forFriends ? HIT_FRIENDS : 'everyone'}.`)
      : forFriends
        ? `${EVERYONE_FRIENDS_LINE}${alsoSent ? ` ${alsoSent}` : ''}`
        : alsoSent ? alsoSent
          // No court yet: the chat is where it gets picked.
          : where?.flexible ? 'Whoever joins picks the court with you in the chat.' : 'Whoever joins gets a chat with you.';
  const summary = [FORMAT_LABEL[format], `${dayWord} at ${timeLabel(hour, half)}`, where?.flexible ? FLEXIBLE_COURT : where?.name].filter(Boolean).join(' · ');

  const post = async () => {
    // A second tap before the first has re-drawn the button (a quick double tap) posts nothing more.
    if (!ready || !where || posting.current || scheduled) return;
    // Out of the picked group since (or it was deleted): never put up for everyone instead.
    if (groupOnlyId && !groupOnly) { setError('You’re not in that group anymore. Pick who can join again.'); return; }
    // It goes up as it is now: until the answer the form takes no more words or taps, which closed with it, unsaid (sweep Dec 30).
    Keyboard.dismiss();
    setOpenLine(null);
    setSaving(true);
    setError('');
    const going = (async () => {
      try {
        const step = currentUser?.profile.skillSystem === 'UTR' ? 1 : 0.5;
        posted.current = await actions.postHit({
          startsAt: start.toISOString(), place: where, format, spots, title: cleanHitName(hitTitle) || undefined, note: note.trim() || undefined,
          levelMin: level === 'mine' && rating ? Math.max(1, rating - step) : undefined,
          // The database keeps levels from 1 to 16.5 (a UTR of 15.6 or more would go past it, and fail to post).
          levelMax: level === 'mine' && rating ? Math.min(16.5, rating + step) : undefined,
          ...(groupOnly ? { forGroup: { id: groupOnly.id, name: groupOnly.name, look: groupOnly.look, member: true }, invitedIds: pickedUsers.map((u) => u.id) } : {}),
          ...(inviting ? { audience, includeGroups: groupsOn, invitedIds: pickedUsers.map((u) => u.id) } : {}),
          ...(look === '1' && repeats ? { repeats } : {}),
        }, (took) => { invited.current = took; }, (why) => { noRepeat.current = why; });
        sentTo.current = recipients;
        // Look 1 opens filled in from your last hit next time (on this phone only).
        if (look === '1' && currentUser && posted.current) saveLastHit(currentUser.id, { place: where, minutes: mins, format, spots });
        // Asked or invited: it lands in your chat with each of them, as the hit's own card.
        if (forChat) { if (posted.current) actions.shareToChats({ conversationIds: [forChat.id] }, { kind: 'hit-request', id: posted.current }); }
        else if (recipients.length && !forGroup) actions.shareToChats({ userIds: recipients.map((u) => u.id) }, { kind: 'hit-request', id: posted.current });
        if (groupOnlyChat && groupOnlyChat.id !== forChat?.id && posted.current) actions.shareToChats({ conversationIds: [groupOnlyChat.id] }, { kind: 'hit-request', id: posted.current });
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
    if ((look === 'E' || look === '1') && posted.current) {
      setScheduled(true);
      haptics.reward();
      // More than one text to send: it stays, with a button for each.
      if (texting.length < 2) scheduledTimer.current = setTimeout(() => setCloseSignal((n) => n + 1), look === '1' ? HIT_UP_MS : 560);
      return;
    }
    setCloseSignal((n) => n + 1);
  };
  // "I'm in" on a hit already up then: the sheet goes first, then "You're in" shows over the page under it.
  const afterClose = useRef<(() => void) | null>(null);

  // Away first, then the note: its "Send to a chat" opens the Send-to sheet over the page, never over this sheet on its way out.
  // Closed while Post was still saving: the note comes once it has (or, if it didn't post, the words the sheet would have said).
  const navigation = useNavigation();
  const done = () => {
    if (finished.current) return;
    finished.current = true;
    clearTimeout(scheduledTimer.current);
    // From the Create box on a phone, its page is still under this one, clear (compose's openSheet): the two go as one.
    const { routes, index } = navigation.getState() as { routes: { name: string }[]; index: number };
    if (Platform.OS !== 'web' && routes[index]?.name === 'hit-request/new' && routes[index - 1]?.name === 'compose') router.dismiss(2);
    else goBack();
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
  const anyTexted = useRef(false);
  const textAbout = (c: PhoneContact, id: string) => { anyTexted.current = true; if (currentUser) void textToHit(c, { id, startsAt: start.toISOString() }, currentUser.handle, notKnownAdult(currentUser)); };
  const noteUp = (id: string) => {
    // The one text you asked for opens as the sheet goes, ready for you to send.
    if (texting.length === 1) textAbout(texting[0], id);
    // Its card, back on the list, may say "We'll tell you when someone's in" (the first hit only: features/hits/hitTips).
    markJustPosted(id);
    const to = sentTo.current;
    // From a chat: the card is there, and pinned at its top, so the note only says it went.
    // Who the server really invited, as it answered; null: the invites didn't go.
    const took = invited.current;
    // The invites didn't go: the store has already said so, and that note stays.
    if ((inviting || groupOnly) && to.length && took === null) return;
    // Up, but only this once: the one thing to know.
    if (noRepeat.current) { showToast({ title: 'Your hit is scheduled, but it won’t repeat', body: noRepeat.current, icon: 'alert-circle-outline', href: popUp.hitUp(id) }); return; }
    // Fewer than you ticked (the server leaves out anyone you can't invite): said, so nobody waits for them.
    const none = !!took && !took.length && to.length > 0;
    const body = none ? `${to.length === 1 ? `${namesOf(to)} can’t` : 'The people you picked can’t'} be invited.${audience === 'invite_only' && !groupsOn ? ' Nobody else can see it.' : ''}`
      : took && took.length < to.length ? `${took.length} of ${to.length} were invited.${audience === 'invite_only' && !groupsOn ? ' The rest can’t see it.' : ''}` : undefined;
    // Gone before any of several texts was opened: where they are still a tap away.
    if (texting.length > 1 && !anyTexted.current) { showToast({ title: 'Your hit is scheduled', body: `${body ? `${body} ` : ''}Your texts haven’t been sent.`, icon: 'chatbubble-outline', href: popUp.hitUp(id) }); return; }
    // Back on a new player's first page, which says it itself (features/dayOne). Someone left out is still said.
    if (!body && firstDaySays()) return;
    if (forChat) { showToast({ title: `Sent to ${chatName}`, body, icon: 'paper-plane-outline', href: popUp.sent(forChat.id) }); return; }
    if (forGroup) { showToast({ title: `Your hit with ${groupOnly?.name ?? chatName} is up`, body, icon: 'checkmark-circle-outline', href: popUp.hitUp(id) }); return; }
    if (to.length || inviting) {
      const one = to.length === 1 ? to[0] : null;
      const { conversations = [], currentUserId: me } = held();
      const chat = one && me ? findDirectChat(conversations, me, one.id)?.id : undefined;
      showToast({
        title: to.length && !none ? `Sent to ${namesOf(to)}` : 'Your hit is scheduled',
        body: body ?? (audience === 'save_spot' ? (forFriends ? EVERYONE_FRIENDS_LINE : `Everyone can see it. Saved until ${savedText}`)
          : audience === 'invite_only' ? 'Only the people you invited can see it'
          : audience === 'invite_first' ? (opensNow ? 'It’s in Open hits too' : `It ${opens(opensText)}`)
          : 'It’s in Open hits too'),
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
      body: groupOnly ? `Only ${groupOnly.name} can join.` : forFriends ? EVERYONE_FRIENDS_LINE : where?.lat === undefined ? 'Players near you can see it.' : 'Players can see it at its court.',
      icon: 'checkmark-circle-outline',
      href: popUp.hitUp(id),
      action: { label: 'Send to a chat', onPress: () => router.push({ pathname: '/share', params: { kind: 'hit-request', id } }) },
    });
  };

  // A choice changed is felt (the selection tick), a choice tapped again is not.
  const pickDay = (d: number) => { if (d !== day) { haptics.untap(); setDay(d); } };
  const pickHour = (h: number) => { if (h !== hour) { haptics.untap(); setHour(h); } };
  const pickHalf = (m: 'hour' | 'half' | undefined) => { if (m && (m === 'half') !== half) { haptics.untap(); setHalf(m === 'half'); } };
  // A number of players you chose yourself stays when the game changes; else it is the game's own.
  const countSet = useRef(false);
  const pickFormat = (f: HitRequest['format'] | undefined) => { if (!f || f === format) return; haptics.untap(); setFormat(f); if (!countSet.current) setSpots(f === 'doubles' ? 3 : 1); };
  // Closing with a name or a note written, or people picked to invite, asks before it is thrown away (as Ask the room does).
  // Nothing of yours in it, already posting or up, it closes at once.
  const mayClose = (then: () => void = () => setCloseSignal((n) => n + 1)): boolean => {
    const written = !!hitTitle.trim() || note.trim() !== cutWords(params.note ?? '', 280).trim() || picked.some((id) => !askedIds.includes(id)) || textPicks.length > 0;
    if (!written || saving || scheduled || posted.current || posting.current) return true;
    confirm({ title: 'Discard this hit?', message: 'It hasn’t been scheduled yet, so what you’ve filled in will be lost.', confirmLabel: 'Discard', cancelLabel: 'Keep editing', destructive: true, onConfirm: then });
    return false;
  };
  const guard = useRef(mayClose);
  guard.current = mayClose;
  // A click on a tab in the side menu (a computer) asks the same, and Discard goes on to that tab (useTabLeave).
  useTabLeave((go) => !guard.current(go));
  const askClose = () => { if (guard.current()) setCloseSignal((n) => n + 1); };
  const pickLevel = (v: 'any' | 'mine' | undefined) => { if (v && v !== level) { haptics.untap(); setLevel(v); } };
  const nudge = (by: 1 | -1) => { haptics.untap(); countSet.current = true; setSpots((n) => Math.min(MAX_SPOTS, Math.max(1, n + by))); };
  const pickSpots = (n: number) => { haptics.untap(); countSet.current = true; setSpots(n); };
  // A hairline under the title once the form has scrolled beneath it, so the two never run together.
  const [scrolled, setScrolled] = useState(false);
  // The small menu the "Who sees it" row opens.
  const [menuOpen, setMenuOpen] = useState(false);
  // Look 1: the whole list of people to invite, over the sheet.
  const [invitePage, setInvitePage] = useState(false);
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
  const courtPicker = <CourtSearch home={home} lost={lost} nearby={courts} nearbyState={courtsState} chosen={place} onChoose={(c) => { setPlace(c); if (c && look === 'B') setOpenRow(null); }} typed={typed} onType={(t) => { setTyped(t); setPlace(null); }} flexible={flexible} />;
  const levelChips = <Chips soft label="Level" value={level} onChange={pickLevel} options={[{ value: 'mine', label: rating ? `Around ${rating.toFixed(1)}` : 'My level' }, { value: 'any', label: 'Any' }]} />;
  const stepper = (
    <View style={styles.stepper}>
      <Pressable accessibilityRole="button" accessibilityLabel="One fewer" disabled={spots <= 1} hitSlop={4} onPress={() => nudge(-1)} style={({ pressed }) => [styles.step, spots <= 1 && styles.stepOff, pressed && styles.stepPressed]}>
        <Ionicons name="remove" size={18} color={colors.text} />
      </Pressable>
      <Text style={styles.stepValue} accessibilityLiveRegion="polite">{spots}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="One more" disabled={spots >= MAX_SPOTS} hitSlop={4} onPress={() => nudge(1)} style={({ pressed }) => [styles.step, spots >= MAX_SPOTS && styles.stepOff, pressed && styles.stepPressed]}>
        <Ionicons name="add" size={18} color={colors.text} />
      </Pressable>
    </View>
  );
  const inviteBlock = inviting ? (
    <Section title="Invite" hint={inviteHint}>
      <InviteRow picked={picked} onPicked={setPicked} first={askedIds} />
      {groupCount && audience !== 'save_spot' ? <GroupsCard on={withGroups} onChange={setWithGroups} count={groupCount} /> : null}
    </Section>
  ) : null;
  const noteField = <Field soft value={note} onChangeText={(v) => setNote(cutWords(v, 280))} placeholder="Add a note (optional)" multiline minHeight={56} />;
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
  const hereHits = useCourtHits(look === 'E' || look === '1' ? spotE : null);
  // The note is one quiet row until tapped (open from the start when it already says something: a rematch's score).
  const [noteOpen, setNoteOpen] = useState(() => !!(params.note ?? '').trim());
  const noteRef = useRef<TextInput>(null);
  // Schedule tapped while something is missing: the part it needs is scrolled to and its words marked for a moment.
  const [nudged, setNudged] = useState<null | 'where' | 'when' | 'invite'>(null);
  // Look 1: which line is open (one at a time), where each line sits in the form, and how much of it is in view.
  const [openLine, setOpenLine] = useState<null | 'when' | 'where' | 'level' | 'who' | 'repeat' | 'note'>(null);
  const lineAt = useRef<Record<string, { y: number; h: number }>>({});
  const groupAt = useRef<{ head?: number; rows?: number }>({});
  const scrollAt = useRef({ y: 0, h: 0, c: 0 });
  const narrow = useWindowDimensions().width < 360;
  // Look 1: whether its lines are taller than the room for them (a hairline over the button then).
  const [overflow, setOverflow] = useState(false);
  const measured = () => { const { h, c } = scrollAt.current; if (h && c) setOverflow(c > h + 1); };
  const together = useFoldTogether();
  // How open each line is: the court gives them their room (HitCourt's useCourtRoom).
  const whenT = useFoldTrack(); const whereT = useFoldTrack(); const levelT = useFoldTrack(); const whoT = useFoldTrack(); const noteT = useFoldTrack();
  const repeatT = useFoldTrack(); const repeatSaysT = useFoldTrack(); const repeatMineT = useFoldTrack();
  const tracks = useMemo(() => [whenT, whereT, levelT, whoT, repeatT, repeatSaysT, repeatMineT, noteT], [whenT, whereT, levelT, whoT, repeatT, repeatSaysT, repeatMineT, noteT]);
  const repeatTracks = useMemo((): [FoldTrack, FoldTrack, FoldTrack] => [repeatT, repeatSaysT, repeatMineT], [repeatT, repeatSaysT, repeatMineT]);
  // Typing: the boxes have the room, and the button waits behind Done (or the keyboard's own key).
  const keysUp = useKeysUp();
  const nameRef = useRef<TextInput>(null);
  // Counted up when Schedule asks you to choose where: the court search takes the keyboard.
  const [findCourt, setFindCourt] = useState(0);
  useEffect(() => { if (!nudged) return undefined; const t = setTimeout(() => setNudged(null), 1600); return () => clearTimeout(t); }, [nudged]);
  const partY = useRef({ where: 0, when: 0 });

  // ---- Look 1, "Ready to go": the sheet opens filled in. ----
  // What you scheduled last on this phone (src/features/hits/lastHit.ts), else your newest hit still up: where, at what time
  // of day, what game. With neither, you're new to hits and the sheet makes a first guess (the next evening, the nearest
  // court) and says so.
  const meId = currentUser?.id ?? null;
  const [memory, setMemory] = useState<LastHit | null | undefined>(() => (look === '1' ? (meId ? lastHitNow(meId) : undefined) : null));
  // Opened by a link or a reload, the account comes a moment after the page: what was scheduled last waits for it.
  const accountComing = useStillLoading();
  useEffect(() => {
    if (look !== '1' || memory !== undefined) return undefined;
    if (!meId) { if (!accountComing) setMemory(null); return undefined; }
    let on = true;
    void loadLastHit(meId).then((m) => { if (on) setMemory(m); });
    return () => { on = false; };
  }, [look, memory, meId, accountComing]);
  const mineLast = useMemo<LastHit | null>(() => {
    if (look !== '1' || !meId) return null;
    const mine = hitRequests.filter((h) => h.authorId === meId);
    if (!mine.length) return null;
    const h = mine.reduce((a, b) => (a.createdAt > b.createdAt ? a : b));
    const at = new Date(h.startsAt);
    return { place: h.place, minutes: isAnytime(h.startsAt) ? 18 * 60 : at.getHours() * 60 + at.getMinutes(), format: h.format, spots: h.spots };
  }, [look, meId, hitRequests]);
  const last1 = memory ?? mineLast;
  const returning = !!last1;
  // Said as a guess (the next free evening, the nearest court) until it is changed.
  const [guessWhen, setGuessWhen] = useState(false);
  const [guessWhere, setGuessWhere] = useState(false);
  const [filled, setFilled] = useState(false);
  // The next day (today, if still 3 hours off) at this time of day, on the wheel.
  const nextFree = useCallback((m: number) => {
    const at = onWheel(m);
    for (let d = 0; d < WHEEL_DAYS; d++) if (atMinutes(days[d], at).getTime() >= Date.now() + GUESS_AHEAD_MS) return { day: d, mins: at };
    return { day: 1, mins: at };
  }, [days]);
  // Set while the page is being drawn, not after it: with what you scheduled last already known (the Create box reads it
  // ahead) the sheet comes up with its lines in it, drawn once.
  if (look === '1' && !filled && memory !== undefined) {
    if (!seed1) {
      const next = nextFree(last1?.minutes ?? 18 * 60);
      setDay(next.day);
      setMins(next.mins);
      setGuessWhen(!last1);
    }
    // (A game the page was opened with, a rematch's singles, is kept.)
    if (last1 && params.format !== 'singles' && params.format !== 'doubles' && params.format !== 'hit') { setFormat(last1.format); setSpots(last1.spots); }
    setFilled(true);
  }
  // Where: your court (the last hit's, else one you follow), else the nearest. The courts you follow are asked for once;
  // after a moment without them the nearest is used.
  useEffect(() => { if (look === '1' && currentUserId && followedCourts === null) void actions.loadFollowedCourts(); }, [currentUserId]); // eslint-disable-line react-hooks/exhaustive-deps
  const [followWaitOver, setFollowWaitOver] = useState(false);
  const [whereSet, setWhereSet] = useState(!!place);
  useEffect(() => { if (look !== '1' || whereSet) return undefined; const t = setTimeout(() => setFollowWaitOver(true), 1200); return () => clearTimeout(t); }, [look, whereSet]);
  const nearHome = useCallback((p: { lat?: number; lng?: number }) => typeof p.lat !== 'number' || typeof p.lng !== 'number' || !from || milesBetween(from, { lat: p.lat, lng: p.lng }) <= YOUR_COURT_MILES, [from]);
  const yourCourts = useMemo(() => {
    if (look !== '1') return [] as HitRequest['place'][];
    const out: HitRequest['place'][] = [];
    const lp = last1?.place;
    if (lp && !lp.flexible && nearHome(lp)) out.push(lp);
    for (const c of followedCourts ?? []) if (!out.some((p) => p.id === c.courtId) && nearHome(c)) out.push({ id: c.courtId, name: c.name ?? 'Tennis courts', lat: c.lat, lng: c.lng });
    return out;
  }, [look, last1, followedCourts, nearHome]);
  /** The court to start with, once it can be told; `guess` when it is only the nearest one. */
  const firstCourt = (): { at: HitRequest['place']; guess?: boolean } | null => {
    if (last1?.place.flexible && flexible) return { at: flexiblePlace(flexible.near, flexible.hint) };
    const lp = last1?.place;
    if (lp && !lp.flexible && nearHome(lp)) return { at: lp };
    if (followedCourts === null && !followWaitOver) return null;
    if (yourCourts[0]) return { at: yourCourts[0] };
    // (Only ever round where you really are: with your town not known no courts are loaded, so none is picked for you.)
    const near = courtsState === 'loading' ? undefined : courtRows(courts, from)[0];
    return near ? { at: { id: near.c.id, name: labelOf(near.c), lat: near.c.lat, lng: near.c.lng }, guess: true } : null;
  };
  // (As the page is drawn too.)
  const starts = look === '1' && !whereSet && !place && memory !== undefined ? firstCourt() : null;
  if (starts) {
    setWhereSet(true);
    setPlace(starts.at);
    if (starts.guess) setGuessWhere(!returning);
  }
  // The keyboard comes up with the line, not after it.
  useEffect(() => { if (look === '1' && openLine === 'note') (hitTitle.trim() ? noteRef : nameRef).current?.focus(); }, [look, openLine]); // eslint-disable-line react-hooks/exhaustive-deps
  // An opened line is brought into view once it has unfolded (and the court has made room for it).
  useEffect(() => {
    if (look !== '1' || !openLine) return undefined;
    const t = setTimeout(() => {
      const at = lineAt.current[openLine];
      const { y, h } = scrollAt.current;
      if (!at || !h) return;
      const top = at.y + (groupAt.current[openLine === 'when' || openLine === 'where' ? 'head' : 'rows'] ?? 0);
      const to = top < y ? top - spacing.sm : top + at.h > y + h ? Math.min(top - spacing.sm, top + at.h - h + spacing.sm) : null;
      if (to !== null) keyboard.scroller.current?.scrollTo({ y: Math.max(0, to), animated: true });
    }, LINE_MS + 60);
    return () => clearTimeout(t);
  }, [look, openLine]); // eslint-disable-line react-hooks/exhaustive-deps

  const foot = (
    <View style={styles.footer}>
      {past ? <Text style={styles.error}>That time has passed. Pick a later one.</Text> : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <Submit label={look === 'today' ? 'Schedule' : `Schedule · ${whenWords}`} onPress={post} disabled={!ready} busy={saving} waiting={past ? 'Pick a later time' : !where ? 'Choose where to play' : 'Pick who to invite'} />
      <Fine>{fine}</Fine>
    </View>
  );

  const title = asked.length ? (params.rematch === '1' && asked.length === 1 ? `Rematch with ${askedNames}?` : chatName ? `Hit with ${askedNames}` : `Ask ${askedNames} to hit`) : 'Schedule a hit';
  const scroller = (children: React.ReactNode) => (
    <>
      <KeyboardScrollContext.Provider value={keyboard.reveal}>
        <ScrollView ref={keyboard.scroller} pointerEvents={look === '1' && saving ? 'none' : 'auto'} style={styles.scroll} contentContainerStyle={[styles.form, look === 'B' && styles.formB, look === '1' && styles.form1]} keyboardShouldPersistTaps="handled" scrollEventThrottle={16}
          onScroll={(e) => { const { y } = e.nativeEvent.contentOffset; scrollAt.current.y = y; setScrolled(y > 2); }}
          onLayout={(e) => { scrollAt.current.h = e.nativeEvent.layout.height; measured(); }}
          onScrollBeginDrag={keyboard.letGo} onContentSizeChange={(_w, h) => { keyboard.contentChanged(); scrollAt.current.c = h; measured(); }}>
          {children}
        </ScrollView>
      </KeyboardScrollContext.Provider>
      {look === '1' ? null : <View pointerEvents="none" style={[styles.topRule, scrolled && styles.topRuleOn]} />}
    </>
  );

  if (look === '1') {
    const now = new Date();
    const me = currentUser?.id ?? null;
    const lineState = (l: NonNullable<typeof openLine>): LineState => (openLine === l ? 'open' : openLine ? 'small' : 'rest');
    const toggle = (l: NonNullable<typeof openLine>) => {
      haptics.untap();
      Keyboard.dismiss();
      setTyped('');
      const opening = openLine !== l;
      setOpenLine(opening ? l : null);
    };
    const fold = () => { Keyboard.dismiss(); setTyped(''); setOpenLine(null); };
    // Each line's place on the page: its group's, and its own inside it.
    const inGroup = (g: 'head' | 'rows') => (e: LayoutChangeEvent) => { groupAt.current[g] = e.nativeEvent.layout.y; };
    const placed = (l: NonNullable<typeof openLine>) => (e: LayoutChangeEvent) => { lineAt.current[l] = { y: e.nativeEvent.layout.y, h: e.nativeEvent.layout.height }; };

    // When: the days in a row (today while a time is left, then the fourteen days after) and the time wheel.
    const dayOffset = todayOpen1 ? 0 : 1;
    const dayItems: DayItem[] = days.slice(dayOffset).map((d, k) => {
      const i = k + dayOffset;
      const full = d.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' });
      return {
        key: d.toDateString(),
        top: i === 0 ? 'Today' : d.toLocaleDateString([], { weekday: 'short' }),
        date: String(d.getDate()),
        a11y: i === 0 ? `Today, ${full}` : i === 1 ? `Tomorrow, ${full}` : full,
      };
    });
    const todayTimes = soonest === null ? WHEEL_TIMES : [...WHEEL_TIMES, soonest].sort((a, b) => a - b);
    const times1 = day === 0 ? todayTimes : WHEEL_TIMES;
    const timeItems: WheelItem[] = times1.map((m) => ({ key: String(m), label: clockWords(atMinutes(days[0], m)) }));
    const firstToday = Math.max(0, todayTimes.findIndex((m) => (m === soonest ? atMinutes(now, m) > now : aheadTodayAt(m))));
    const timeMin = day === 0 ? firstToday : 0;
    const onDay = (k: number) => {
      const d = k + dayOffset;
      setGuessWhen(false);
      setDay(d);
      // Today: a time already gone by moves on to the first one still ahead.
      if (d === 0 && mins < todayTimes[firstToday]) setMins(todayTimes[firstToday]);
      // Another day has only the quarter hours: the soonest start goes to the nearest of them.
      else if (d !== 0 && !WHEEL_TIMES.includes(mins)) setMins(onWheel(mins));
    };
    const onTime = (i: number) => { setGuessWhen(false); setMins(times1[Math.min(times1.length - 1, Math.max(timeMin, i))]); };
    const ahead = daysAhead(start, now);
    const dayWord1 = ahead === 0 ? 'Today' : ahead === 1 ? 'Tomorrow' : ahead < 7 ? start.toLocaleDateString([], { weekday: 'long' }) : start.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
    const whenTitle = anytime ? `${dayWord1}, anytime` : `${dayWord1} at ${clockWords(start)}`;
    const onAnytime = (on: boolean) => { haptics.untap(); setGuessWhen(false); setAnytime(on); };

    // Where: your court and the nearest ones, each with how far, how many courts and lights, then Flexible.
    const keyOf = (p: HitRequest['place']) => (p.flexible ? 'flexible' : p.id ?? `typed:${p.name}`);
    const isYours = (p: HitRequest['place']) => !!p.id && yourCourts.some((y) => y.id === p.id);
    const nearestRows = (() => { let unnamed = 0; return courtRows(courts, home).filter(({ c }) => (c.name === 'Tennis courts' ? ++unnamed <= 2 : true)).slice(0, 3); })();
    const nearestId = nearestRows[0]?.c.id;
    const courtOf = (id?: string) => (id ? courts.find((c) => c.id === id) : undefined);
    const milesTo = (p: HitRequest['place']) => (typeof p.lat === 'number' && typeof p.lng === 'number' && from ? milesBetween(from, { lat: p.lat, lng: p.lng }) : null);
    const tagOf = (p: HitRequest['place']) => (isYours(p) ? 'Your court' : from && p.id && p.id === nearestId ? (guessWhere && keyOf(p) === (place ? keyOf(place) : '') ? 'The nearest court' : 'Nearest') : null);
    const metaOf = (p: HitRequest['place'], withCount: boolean) => {
      if (p.flexible) return FLEXIBLE_LINE;
      if (typeof p.lat !== 'number') return 'The place you typed';
      const c = courtOf(p.id);
      const miles = milesTo(p);
      return [tagOf(p), miles !== null ? formatMiles(miles) : null, withCount && c && c.count > 1 ? `${c.count} courts` : null, c?.lit ? 'lights' : null].filter(Boolean).join(' · ');
    };
    const whereRows: WhereChoice[] = [];
    const listed = new Set<string>();
    const addRow = (p: HitRequest['place']) => { const k = keyOf(p); if (listed.has(k)) return; listed.add(k); whereRows.push({ key: k, name: p.flexible ? FLEXIBLE_TITLE : p.name, meta: metaOf(p, true), place: p }); };
    const ordered = [...yourCourts.slice(0, 2), ...nearestRows.map(({ c }) => ({ id: c.id, name: labelOf(c), lat: c.lat, lng: c.lng }))];
    // The one chosen goes first when the list wouldn't have it (found by search, typed, or from a court's page).
    if (place && !place.flexible && !ordered.some((p) => keyOf(p) === keyOf(place))) addRow(place);
    ordered.forEach(addRow);
    if (flexible) addRow(place?.flexible ? place : flexiblePlace(flexible.near, flexible.hint));
    const pickWhere = (p: HitRequest['place'] | null) => {
      if (!p) return;
      haptics.untap();
      setPlace(p);
      setGuessWhere(false);
      fold();
    };
    const whereTitle = place ? (place.flexible ? FLEXIBLE_TITLE : place.name) : courtsState === 'loading' && !followWaitOver && !lost ? 'Finding courts near you…' : 'Choose where to play';

    // The game and level.
    const levelRange1 = rating ? levelText({ levelMin: Math.max(1, rating - stepFor), levelMax: Math.min(16.5, rating + stepFor) }, currentUser?.profile.skillSystem).replace('–', ' to ') : undefined;

    // Under the button, only what picking someone adds: the spot kept for them.
    const kept = Math.min(spots, picked.length);
    const invites = picked.length + texting.length;
    // Every spot kept for someone ticked: whoever you text would be turned away, so say so before, not to them.
    const noRoom = texting.length > 0 && picked.length >= spots;
    const textLine = noRoom ? `${spots === 1 ? 'The spot is' : 'Every spot is'} held${spots < MAX_SPOTS ? `. Tap + to add one for ${texting.length === 1 ? firstName(texting[0]) : 'who you text'}` : ', so who you text can’t join yet'}.` : texting.length === 1 ? `Your text to ${firstName(texting[0])} opens next.` : texting.length ? 'You send each text yourself, right after.' : textPicks.length ? `Only people on CourtSide can join this one, so ${textPicks.length === 1 ? `${firstName(textPicks[0])} gets no text` : 'nobody gets a text'}.` : '';
    // (Said as how long they have, not the clock: at half past one at night "until 4:31am" read like a mistake.)
    const held1 = Date.parse(savedUntilFor(start.toISOString())) - Date.now() > 3 * 3_600_000 - 60_000 ? 'for 3 hours' : `until ${savedText}`;
    const savedLine = audience === 'everyone' || audience === 'save_spot' ? (groupOnly ? `Everyone sees it. Only ${groupOnly.name} can join.` : kept ? `${kept === 1 ? 'A spot is' : `${kept} spots are`} held for ${picked.length > 2 && !whole ? 'them' : recipientNames} ${held1}.` : '') : fine;
    // How it reaches the people picked (a card in your chat with each), or the chat it was started from.
    const fine1 = textLine ? textLine : forChat ? alsoSent : groupOnlyChat ? 'It goes in the group’s chat too.' : picked.length && !forGroup ? (picked.length === 1 ? `${recipientNames} gets it in your chat.` : 'Each of them gets it in your chat.')
      : audience === 'everyone' && where?.flexible ? fine : '';

    // Someone's hit already up at this court within an hour of the time picked (or that day, when either is Anytime), the
    // same game and a spot free: join it instead.
    const near1 = (x: HitRequest) => (anytime || isAnytime(x.startsAt) ? daysAhead(dayMoment(x.startsAt), now) === day : Math.abs(Date.parse(x.startsAt) - startMs) <= 3_600_000);
    const startMs = start.getTime();
    const twin1 = spotE ? hereHits
      .filter((x) => x.authorId !== me && !(me && x.joinedIds.includes(me)) && spotsFor(x, me) > 0 && !groupBars(x, me, feedGroups) && x.format === format && near1(x))
      .sort((a, b) => Math.abs(Date.parse(a.startsAt) - startMs) - Math.abs(Date.parse(b.startsAt) - startMs))[0] : undefined;
    // Not while the wheel turns (it would come and go under your thumb): once the time is set.
    const showJoin = !!twin1 && openLine !== 'when' && !scheduled;
    const waiting1 = past ? 'Pick a later time' : !where ? (whereTitle === 'Finding courts near you…' ? 'Finding courts near you…' : 'Choose where to play') : needsInvite ? 'Pick who to invite' : undefined;
    const guide1 = () => {
      haptics.tap();
      Keyboard.dismiss();
      const to = past ? 'when' : !where ? 'where' : 'invite';
      setNudged(to);
      if (to === 'invite') { setOpenLine(null); setInvitePage(true); return; }
      setOpenLine(to);
      if (to === 'where') setFindCourt((n) => n + 1);
    };
    const whoNow = whoValue(audience, groupOnlyId);
    const whoList = whoOptions(forFriends, joinGroups);
    const whoWords = whoList.find((o) => o.value === whoNow)?.words ?? 'Choose';
    // The narrowest phones: the court's name alone, on one line.
    const milesHere = place && !place.flexible ? milesTo(place) : null;
    const cells = [
      ...(levelRange1 ? [{ key: 'level' as const, label: 'Level', value: level === 'mine' ? levelRange1 : 'Any level', wide: 1.2 }] : []),
      { key: 'who' as const, label: 'Who can join', value: whoWords },
      { key: 'repeat' as const, label: 'Repeat', value: repeatShort(repeats), says: repeatWords(repeats, start), wide: 0.75 },
    ];
    const cellsOpen = openLine === 'level' || openLine === 'who' || openLine === 'repeat' ? openLine : null;
    const clockLine = otherClockLine(start.toISOString(), place);
    // About how much of the court the open line takes, before it is measured: two or a few answers, or a good deal more.
    const giving = scheduled || !openLine ? 0 : openLine === 'level' ? 104 : openLine === 'who' ? 16 + 44 * whoList.length : openLine === 'repeat' ? 192 : 400;
    const groupsAsked = inviting && !!groupCount && audience !== 'save_spot';
    return (
      <DragSheet closeSignal={closeSignal} beforeClose={() => guard.current()} onDismissed={done} peekFraction={1} slideOpen coverHeader
        header={<Court1 title={title} place={place} me={currentUser} asked={scheduled ? pickedUsers.filter((u) => invited.current?.includes(u.id)) : pickedUsers} texted={texting.map((c) => ({ id: c.id, name: c.name, avatarSeed: c.id }))} spots={spots} onSpots={pickSpots}
          onSpot={() => { haptics.untap(); Keyboard.dismiss(); setInvitePage(true); }} tracks={tracks} keys={keysUp} giving={giving} up={scheduled} locked={saving} onClose={askClose}
          more={(showJoin ? 84 : 0) + (savedLine ? 28 : 0) + (fine1 ? 22 : 0) + (clockLine ? 20 : 0) + (past || error ? 34 : 0) + (groupsAsked ? 64 : 0)} />}>
        {/* (Up: "Your hit is up" covers the form, and its own taps count.) */}
        <View style={styles.body} pointerEvents={saving && !scheduled ? 'none' : 'auto'}>
          {scroller(filled ? (
            <>
              <View onLayout={inGroup('head')}>
                <Line name="When" says={whenTitle} big state={lineState('when')} together={together} onToggle={() => toggle('when')} onLayout={placed('when')}
                  title={whenTitle.replace(' at ', ', ')} hint={clockLine} track={whenT} nudged={nudged === 'when'}>
                  <WhenPanel days={dayItems} day={Math.max(0, day - dayOffset)} onDay={onDay} times={timeItems} time={Math.max(0, times1.indexOf(mins))} onTime={onTime} timeMin={timeMin} anytime={anytime} onAnytime={onAnytime} />
                </Line>
                <Line name="Where" state={lineState('where')} together={together} onToggle={() => toggle('where')} onLayout={placed('where')}
                  title={whereTitle} after={milesHere !== null && !narrow ? formatMiles(milesHere) : undefined} track={whereT} hint={place ? null : lost} nudged={nudged === 'where'}>
                  {farLine ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.rowHint}>{farLine}</Text> : null}
                  <CourtSearch pillOnly pillOnSurface focusSignal={findCourt} home={home} lost={lost} nearby={courts} nearbyState={courtsState} chosen={null}
                    onChoose={pickWhere} typed={typed} onType={setTyped} flexible={flexible} />
                  {typed.trim() ? null : <WhereList rows={whereRows} chosen={place ? keyOf(place) : null} onPick={pickWhere} />}
                </Line>
              </View>
              <View onLayout={inGroup('rows')} style={styles.rows1}>
                <GameTabs value={format} onChange={(f) => { fold(); pickFormat(f); }} />
                <View onLayout={(e) => { for (const l of ['level', 'who', 'repeat'] as const) placed(l)(e); }}>
                  <Cells items={cells} open={cellsOpen} onToggle={toggle} />
                  {levelRange1 ? (
                    <Collapse open={openLine === 'level'} duration={LINE_MS} closeDuration={LINE_MS} together={together} track={levelT}>
                      <Options label="Level" options={levelOptions(levelRange1)} value={level} onChange={pickLevel} onDone={fold} />
                    </Collapse>
                  ) : null}
                  <Collapse open={openLine === 'who'} duration={LINE_MS} closeDuration={LINE_MS} together={together} track={whoT}>
                    <Options label="Who can join" options={whoList} value={whoNow} onChange={(v) => { haptics.untap(); const g = groupOfWho(v); if (g) pickGroupOnly(g); else pickAudience(v as HitAudience); }} onDone={fold} />
                  </Collapse>
                  <RepeatPanel value={repeats} start={start} onChange={(v) => { haptics.untap(); setRepeats(v); }} open={openLine === 'repeat'} together={together} tracks={repeatTracks} onDone={fold} />
                </View>
                {groupsAsked ? <GroupsLine tint={colors.text} on={withGroups} onChange={setWithGroups} count={groupCount} /> : null}
                <WordsRow title={hitTitle} note={note} open={openLine === 'note'} together={together} onToggle={() => (openLine === 'note' ? fold() : toggle('note'))} onLayout={placed('note')} track={noteT}
                  name={<HitNameField inputRef={nameRef} value={hitTitle} onChange={setHitTitle} />}>
                  <Field inputRef={noteRef} value={note} onChangeText={(v) => setNote(cutWords(v, 280))} maxLength={280} accessibilityLabel="Note" placeholder="Pace, match play, who brings balls" multiline minHeight={76} />
                </WordsRow>
              </View>
            </>
          ) : null)}
          <Fold open={!keysUp} duration={LINE_MS} closeDuration={LINE_MS}>
          <View style={[styles.footer, styles.footer1, overflow && styles.footer1Rule]}>
            <Fold open={showJoin} together={together} gap={spacing.lg} duration={LINE_MS} closeDuration={LINE_MS}>
              {twin1 ? (
                <JoinInstead key={twin1.id} hit={twin1} poster={users.find((u) => u.id === twin1.authorId)}
                  onJoined={(open) => { afterClose.current = open; setCloseSignal((n) => n + 1); }} />
              ) : null}
            </Fold>
            {past ? <Text style={styles.error}>That time has passed. Pick a later one.</Text> : null}
            {error ? <Text style={styles.error}>{error}</Text> : null}
            <Submit radius={28} label={scheduled ? 'Scheduled' : showJoin ? 'Schedule mine' : !picked.length && texting.length === 1 ? `Schedule and invite ${firstName(texting[0])}` : invites ? `Schedule and invite ${invites}` : 'Schedule'} onPress={post} done={scheduled}
              disabled={(!ready || !filled) && !scheduled} busy={saving && !scheduled} waiting={waiting1} onWaiting={guide1} />
            {fine1 ? <Fine>{fine1}</Fine> : null}
            {savedLine ? <Fine>{savedLine}</Fine> : null}
          </View>
          </Fold>
          {scheduled ? <HitUp name={cleanHitName(hitTitle)} invited={pickedUsers.filter((u) => invited.current?.includes(u.id))} waits={audience !== 'invite_only' || groupsOn || !!invited.current?.length || !pickedUsers.length} when={whenTitle} where={whereTitle} said={texting.length === 1 && !pickedUsers.length ? `Your text to ${firstName(texting[0])} opens now.` : undefined} texts={texting.length > 1 ? { list: texting, onText: (c) => { if (posted.current) textAbout(c, posted.current); } } : undefined} onDone={() => { clearTimeout(scheduledTimer.current); setCloseSignal((n) => n + 1); }} /> : null}
        </View>
        <InvitePlayersPage visible={invitePage && !saving} focus={false} onClose={() => { setInvitePage(false); setNudged(null); }} picked={picked} onPicked={setPicked} first={askedIds} today={day === 0} only={groupOnlyIds} texts={{ picked: textPicks, onPicked: setTexts, can: canText }} />
      </DragSheet>
    );
  }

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
    const joinable = (x: HitRequest) => x.authorId !== me && !(me && x.joinedIds.includes(me)) && spotsFor(x, me) > 0 && !groupBars(x, me, feedGroups);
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
    const milesAway = spotE && from ? milesBetween(from, spotE) : null;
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
      <DragSheet closeSignal={closeSignal} beforeClose={() => guard.current()} onDismissed={done} peekFraction={0.86} slideOpen
        header={<SheetTitle title={title} onClose={askClose} />}>
        <View style={styles.body} pointerEvents={saving ? 'none' : 'auto'}>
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
                        <CourtSearch pillOnly={strip} focusSignal={findCourt} home={home} lost={lost} nearby={courts} nearbyState={courtsState} chosen={null} onChoose={(c) => { if (c) haptics.untap(); setPlace(c); }} typed={typed} onType={(t) => { setTyped(t); setPlace(null); }} flexible={flexible} />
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
                  <FormRowE label="Players needed" hint="Not counting you" right={<StepperE value={spots} min={1} max={MAX_SPOTS} onStep={nudge} />} />
                  <FormRowE label="Who sees it" onPress={() => { haptics.untap(); openMenu(); }} a11y={`Who sees it: ${nameOf(audience, forFriends)}. Opens the choices`} right={(
                    <View style={styles.eValue}>
                      <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.eValueText} numberOfLines={1}>{nameOf(audience, forFriends)}</Text>
                      <Ionicons name="chevron-forward" size={16} color={colors.textFaint} />
                    </View>
                  )} />
                  {inviting ? (
                    <View style={styles.eInvite}>
                      <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.rowHint, nudged === 'invite' && [styles.eNudgedLine, { color: brandOn(colors.bg) }]]}>{inviteHint}</Text>
                      <InviteRow picked={picked} onPicked={setPicked} first={askedIds} />
                      {groupCount && audience !== 'save_spot' ? <GroupsLine on={withGroups} onChange={setWithGroups} count={groupCount} /> : null}
                    </View>
                  ) : null}
                  {noteOpen || note.trim() ? (
                    <View style={[styles.eNote, styles.rule]}>
                      <Field well inputRef={noteRef} value={note} onChangeText={(v) => setNote(cutWords(v, 280))} maxLength={280} accessibilityLabel="Note" placeholder="Pace, match play, who brings balls" multiline minHeight={72} />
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
      <DragSheet closeSignal={closeSignal} beforeClose={() => guard.current()} onDismissed={done} peekFraction={0.86} slideOpen
        header={<SheetTitle title={title} line={summary} lines={2} onClose={askClose} />}>
        <View style={styles.body} pointerEvents={saving ? 'none' : 'auto'}>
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
                  <FoldChevron open={moreOpen} color={colors.textMuted} />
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
              <FoldChevron open={open} color={missing ? colors.brand : colors.textMuted} />
            </View>
          </Pressable>
          {open ? <View style={styles.bEditor}>{editor}</View> : null}
        </View>
      );
    };
    const whatWords = [FORMAT_LABEL[format], levelWords, spotsWords].join(' · ');
    return (
      <DragSheet closeSignal={closeSignal} beforeClose={() => guard.current()} onDismissed={done} peekFraction={0.86} slideOpen
        header={<SheetTitle title={title} onClose={askClose} />}>
        <View style={styles.body} pointerEvents={saving ? 'none' : 'auto'}>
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
    <DragSheet closeSignal={closeSignal} beforeClose={() => guard.current()} onDismissed={done} peekFraction={0.86} slideOpen
      header={<SheetTitle title={asked.length ? (params.rematch === '1' && asked.length === 1 ? `Rematch with ${askedNames}?` : chatName ? `Hit with ${askedNames}` : `Ask ${askedNames} to hit`) : 'Schedule a hit'} line={summary} lines={2} onClose={askClose} />}>
      <View style={styles.body} pointerEvents={saving ? 'none' : 'auto'}>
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
            <CourtSearch home={home} lost={lost} nearby={courts} nearbyState={courtsState} chosen={place} onChoose={setPlace} typed={typed} onType={(t) => { setTyped(t); setPlace(null); }} flexible={flexible} />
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
                <Pressable accessibilityRole="button" accessibilityLabel="One more" disabled={spots >= MAX_SPOTS} hitSlop={4} onPress={() => nudge(1)} style={({ pressed }) => [styles.step, spots >= MAX_SPOTS && styles.stepOff, pressed && styles.stepPressed]}>
                  <Ionicons name="add" size={18} color={colors.text} />
                </Pressable>
              </View>
            </View>
            {/* Who sees it: one more row of this list, its answer on the right; a tap opens the small menu. */}
            <View style={[styles.rule, styles.audienceRow]}><AudienceSettingRow value={audience} onOpen={openMenu} forFriends={forFriends} /></View>
          </View>

          {inviting ? (
            <Section strong title="Invite" hint={inviteHint}>
              <InviteRow picked={picked} onPicked={setPicked} first={askedIds} />
              {groupCount && audience !== 'save_spot' ? <GroupsCard on={withGroups} onChange={setWithGroups} count={groupCount} /> : null}
              {/* When it opens to everyone is said once, under Post, where it stays in sight (it was also said here, word for word). */}
            </Section>
          ) : null}

          <Field soft value={note} onChangeText={(v) => setNote(cutWords(v, 280))} placeholder="Anything else? (optional)" multiline minHeight={56} />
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

/** Look 1's lines at rest and its button: the court has the rest of the sheet. */
const LINES_1 = 320;

/** Look 1's court, with its room worked out here, so a line opening moves the court alone and not the whole page with it. */
function Court1({ tracks, giving, keys, more, ...court }: Omit<React.ComponentProps<typeof HitCourt>, 'room'> & { tracks: FoldTrack[]; giving: number; keys: boolean; /** What else is under the lines or the button just now. */ more: number }) {
  return <HitCourt {...court} room={useCourtRoom(LINES_1 + more, tracks, giving, keys)} />;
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
  // 1: the lines run edge to edge of the column, close under the title; Schedule sits under them with no rule until they scroll.
  form1: { paddingTop: 0, paddingBottom: spacing.sm, gap: 0 },
  rows1: { marginTop: spacing.xs },
  footer1: { borderTopColor: 'transparent', gap: spacing.lg },
  footer1Rule: { borderTopColor: colors.border },
});
