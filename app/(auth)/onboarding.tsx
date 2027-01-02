import { useThemedStyles } from '@/theme/ThemeProvider';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Keyboard, Animated, Easing, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { PickBox, PickMark } from '@/components/PickEase';
import { Press } from '@/components/Press';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { goBack, useBrowserBack } from '@/lib/goBack';
import { useAndroidBack } from '@/lib/androidBack';

import { catchSecondTap } from '@/components/ConfirmHost';
import { CourtSpinner } from '@/components/CourtSpinner';
import { LocationField } from '@/components/LocationField';
import { finishTown } from '@/features/places/search';
import { PermissionRows } from '@/components/PermissionRows';
import { Button, Collapse, Field, SegmentedControl, Toggle } from '@/components/ui';
import { SetupFooter, SetupProgress, setupLook, useFootEdge } from '@/components/setup/SetupBits';
import { PlayerCard } from '@/components/tennis/PlayerCard';
import { StatusShade } from '@/components/StatusShade';
import { Wash } from '@/components/Wash';
import { FriendPick, NOBODY_ADDED } from '@/components/setup/FriendPick';
import { InvitedBy } from '@/components/setup/InvitedBy';
import type { SidewaysSwipe } from '@/components/PageSwipeBack';
import { StepSwipe, useStaysPut } from '@/components/setup/StepSwipe';
import { FORCED as THREE_FORCED, threeAsks } from '@/features/three/three';
import { useSetupCount } from '@/features/onboarding/setupCount';
import { ONBOARDING_V2 } from '@/features/onboarding/onboardingV2';
import { AskPage } from '@/features/onboarding/ask/AskPage';
import { CourtPick, DEEP } from '@/features/onboarding/ask/CourtPick';
import { TownFoot } from '@/features/onboarding/ask/TownFoot';
import { townHere } from '@/features/onboarding/ask/townHere';
import { TownMap, TownTaps, useTownPlaces } from '@/features/onboarding/ask/TownMap';
import { useMyCity } from '@/features/players/useMyCity';
import { AskRow, AskWords } from '@/features/onboarding/ask/AskBits';
import { CourtStage } from '@/features/onboarding/ask/CourtStage';
import { TapPick, yearsRangeOf } from '@/features/onboarding/ask/TapPick';
import { NameExtras, NamePage } from '@/features/onboarding/ask/NamePage';
import { boardAhead } from '@/features/onboarding/ask/board/boardFiles';
import { ASK_PAGES } from '@/features/onboarding/ask/switch';
import Ionicons from '@expo/vector-icons/Ionicons';
import { SCALES } from '@/features/players/ratingScales';
import { linkNeededFor, linkOnScale, proofLater, proofLinkOk } from '@/features/players/ratingProof';
import { RatingProofField } from '@/components/RatingProofField';
import { notKnownAdult } from '@/features/players/age';
import { daysUntil, perWeekText, playingFor, startedYearBounds, yearsFromStarted, yearsWords } from '@/features/players/tennisProfile';
import { useTrackerPerWeek } from '@/features/players/usePerWeek';
import { experienceLabel } from '@/lib/format';
import { writeSkipped, type SetupStep } from '@/features/onboarding/setupProgress';
import { forgetSetupKept, keepSetup, readSetupKept, type SetupKept } from '@/features/onboarding/setupKept';
import { replaceWithStart } from '@/features/navigation/startTab';
import { sayNobodyInvited } from '@/features/invite/nobodyInvited';
import { forgetTyped, handleFromText, isWaitlistCode, peekReferrer, peekShareTarget, peekTyped, rememberTyped } from '@/features/invite/referral';
import { FOUND_VIA, guessFoundVia } from '@/features/onboarding/foundVia';
import { campaignThisVisit } from '@/features/guest/campaignLabel';
import { openJoinSheet } from '@/features/guest/joinAsk';
import type { InviteCodeResult, InviteMatch, MyInviter } from '@/data/remote';
import * as haptics from '@/lib/haptics';
import { NAME_NOT_EMAIL, badName, hasEmail } from '@/lib/shownName';
import { useApp } from '@/store/AppContext';
import { isSupabaseConfigured } from '@/lib/supabase';
import { useGateSpace } from '@/lib/useGateSpace';
import { webHitArea } from '@/lib/webHitArea';
import Reanimated, { FadeIn, FadeOut, LinearTransition } from 'react-native-reanimated';
import { KeyboardScrollContext, useKeyboardReveal } from '@/lib/keyboardScroll';
import { KEYBOARD_ROOM, useKeyboardRoom } from '@/lib/keyboardRoom';
import type {
  Backhand,
  FoundVia,
  FitnessLevel,
  Handedness,
  PlayStyle,
  PlayerProfile,
  SkillSystem,
  SurfacePreference,
} from '@/data/types';
import { buttonShape, colors, font, radius, spacing, typography } from '@/theme';
import { PRESS_DIM } from '@/theme/press';
import { TextScale } from '@/theme/textScale';

const PLAY_STYLES: { value: PlayStyle; label: string; detail: string }[] = [
  { value: 'aggressive-baseliner', label: 'Aggressive baseliner', detail: 'Big forehand, dictates' },
  { value: 'counterpuncher', label: 'Counterpuncher', detail: 'Defends, forces errors' },
  { value: 'all-court', label: 'All-court', detail: 'Comfortable everywhere' },
  { value: 'serve-and-volley', label: 'Serve and volley', detail: 'Gets forward' },
  { value: 'pusher', label: 'Retriever', detail: 'Consistency first' },
];

const FITNESS: { value: FitnessLevel; label: string }[] = [
  { value: 'beginner', label: 'Building' },
  { value: 'recreational', label: 'Recreational' },
  { value: 'competitive', label: 'Competitive' },
  { value: 'elite', label: 'Elite' },
];

const SURFACES: { value: SurfacePreference; label: string }[] = [
  { value: 'hard', label: 'Hard' },
  { value: 'clay', label: 'Clay' },
  { value: 'grass', label: 'Grass' },
  { value: 'indoor', label: 'Indoor' },
];

const GOAL_IDEAS = ['Better second serve', 'Move up a rating', '100 hours on court', 'Win the club ladder', 'First tournament'];

const WINDOWS = [
  { label: '2 weeks', value: 14 },
  { label: '1 month', value: 30 },
  { label: '2 months', value: 60 },
  { label: '3 months', value: 90 },
];

/**
 * Steps, in order. `skip` names the reminder the profile shows if it is skipped.
 * A step whose boxes speak for themselves has no lead: a line that only lists
 * the boxes below it is one more thing to read.
 */
// One step into the next (item 30): the old fades out quickly as the new fades in.
const STEP_IN = FadeIn.duration(240);
const STEP_OUT = FadeOut.duration(160);
// Not on the web: there a glide is a translate plus a scale, and this box's
// height changes with the lead line, so the whole step would stretch.
const STEP_GLIDE = Platform.OS === 'web' ? undefined : LinearTransition.duration(240);

const STEPS: { title: string; lead?: string; skip?: SetupStep }[] = [
  { title: 'About you' },
  { title: 'Your game' },
  // Said the same way as the Permissions page, which knows a browser is not a phone.
  { title: 'Permissions', lead: Platform.OS === 'web' ? 'What CourtSide may use in this browser.' : 'What CourtSide may use on this phone.', skip: 'permissions' },
  { title: 'Body and goals', lead: 'Shapes your weekly plan.', skip: 'body' },
  { title: 'Calendar', lead: 'Optional. Gives the plan a target.', skip: 'calendar' },
  { title: 'Review', lead: 'What the coach works from.' },
];

/**
 * The redraw's one line under About you and Your game (ONBOARDING_V2, round 2, Oct 29, owner: "3 and 5
 * specifically need to push more for ppl to put in information"): why it is worth filling in, said once.
 */
const V2_LEADS: Record<number, string> = {
  // Dec 23 (owner: "emphasize why we are asking … them putting it in to help them and join a community", "relatable
  // is good as well"): each line says what the answer gets them, in a player's words, never what CourtSide needs.
  0: 'Nobody wants a 6–0, 6–0. Your level finds you a real match nearby.',
  1: 'Lefty with a big serve? Warn your partners.',
};
/**
 * A teen's (round 2 review): a teen is never listed to strangers by town (players_in_town, migration 190) and is
 * searched for by name or @handle only (migration 118), so the adults' lines would not be true for them.
 */
const V2_TEEN_LEADS: Record<number, string> = {
  0: 'Your friends find you by name, and your level tells them how hard to hit.',
  1: 'Lefty with a big serve? Warn your friends.',
};

/** Opened from the Tennis profile to change your answers: the steps about you and your game, with Save on each. */
const EDIT_STEPS = [0, 1, 3, 4];
/**
 * Joining asks only who you are and how you play. Body, goals and calendar
 * only feed the AI coach, so the coach asks them the first time it is opened
 * (COACH_STEPS); camera, photos and location are asked for when first used.
 */
const JOIN_STEPS = [0, 1];
const COACH_STEPS = [3, 4];

/**
 * Where "How did you find CourtSide?" sits (Oct 18, owner: "Add the question,
 * as long as it's for the benefit of the app and does not take away"): the
 * step it is asked on, joining only. Never a step of its own, never required.
 */
const FOUND_VIA_STEP: number = 1;

/** Sign-up's questions, one a page (ASK_PAGES), in order. */
const BEATS = ['court', 'about', 'town', 'level', 'game'] as const;

const round = (n: number, decimals: number) => Number(n.toFixed(decimals));

/** How long Continue waits for each answer about an inviter: whether one can still be given, and who (claimCode). Then it goes on without. */
const INVITER_WAIT_MS = 5000;
const inviterWait = () => new Promise<undefined>((late) => setTimeout(() => late(undefined), INVITER_WAIT_MS));
/** How long after Continue, Finish or Skip moves on that another tap on them is let go (a double tap's second). */
const STEP_GUARD_MS = 400;
/** What the "Join CourtSide to …" pop-up says to a visitor with no account who taps Continue, Finish or Skip here (askToJoin). */
const JOIN_TO = 'set up your profile';

/*
 * Bigger tap areas for the small words under the rating and "Invited by someone?" (sweep Dec 15), with nothing moving:
 * 44 tall where they reach no other control. A phone grows a button's reach with hitSlop; the website ignores that, so
 * there padding grows the button and an equal negative margin takes the room back (as webHitArea does).
 * "Not sure?" (setup) sits 6 under the rating's boxes, so it reaches only a little up and the rest down, where only words
 * are (the levels it opens lie over that reach, and take their own taps). The other setup page's "Not sure?" has 16 of
 * air above and below. "Invited by someone?" is 32 tall already (a phone adds 8 around it): 44 on the website.
 */
const NOT_SURE_SLOP = { top: 8, bottom: 20, left: 8, right: 8 };
const NOT_SURE_HIT = Platform.OS === 'web' ? { paddingTop: 6, marginTop: -6, paddingBottom: 22, marginBottom: -22, paddingHorizontal: 8, marginHorizontal: -8 } : null;
const OLD_NOT_SURE_SLOP = { top: 14, bottom: 14, left: 8, right: 8 };
const OLD_NOT_SURE_HIT = webHitArea(14, 8);
const INVITE_HIT = Platform.OS === 'web' ? { minHeight: 44, marginVertical: -6, paddingHorizontal: 8, marginHorizontal: -8 } : null;

/**
 * Changing answers already saved (Game details, the AI coach's setup, the
 * profile's "finish setting up"): opened before the app has the account (a
 * reload, a link), the page waits for it, so every box starts from what is
 * saved. Drawn straight away, the boxes kept their defaults (no name, no
 * town, NTRP 3.5) and Save put those over the real ones.
 */
export default function Onboarding() {
  const styles = useThemedStyles(styleDefinitions);
  const { currentUser, currentUserId, authResolved, error } = useApp();
  const { from } = useLocalSearchParams<{ from?: string }>();
  const fromSaved = from === 'edit' || from === 'coach' || from === 'profile';
  // Nobody signed in (a login that ran out, a visitor with an old link): no
  // account will come, so sign-in rather than a spinner that never ends.
  if (fromSaved && authResolved && !currentUserId) return <Redirect href="/sign-in" />;
  // The account didn't load: the start page says so, with Try again.
  if (fromSaved && !currentUser && error) return <Redirect href="/" />;
  if (fromSaved && !currentUser) {
    return <View style={[styles.root, styles.waiting]}><CourtSpinner size={28} /></View>;
  }
  return <OnboardingSteps key={fromSaved ? currentUser?.id : undefined} />;
}

function OnboardingSteps() {
  const styles = useThemedStyles(styleDefinitions);
  const { currentUser, currentUserId, posts, questions, answers, actions, onboardingComplete, remoteLoaded, isGuest, detectedCoords } = useApp();
  // The progress bar sits a calm step below the status bar; the buttons clear the home bar.
  const space = useGateSpace();
  // The box you tap is scrolled clear of the keyboard, on every step. Android:
  // with room under the form to scroll into (the app is drawn under the
  // keyboard there and the window never shrinks). iPhone (Oct 6, owner: "The
  // keyboard covers text box"): the page makes room for the keys itself
  // (automaticallyAdjustKeyboardInsets) and the same reveal scrolls the box up.
  const keyboard = useKeyboardReveal();
  const keyboardRoom = useKeyboardRoom(space.footer);
  // Dec 22 polish: the foot draws its hairline when the step runs on under it (useFootEdge), as on every
  // other setup page; here the chips of "How did you find CourtSide?" were cut mid-height with no edge.
  const foot = useFootEdge();
  // The profile's "finish setting up" card lands straight on the step it names.
  const params = useLocalSearchParams<{ step?: string; from?: string; only?: string }>();
  const editing = params.from === 'edit';
  // Edit Profile's Rating row: the rating alone, nothing else from the first step (Oct 5, owner:
  // "when I click edit rating it takes me to a page where it's not just edit rating").
  const ratingOnly = editing && params.only === 'rating';
  const forCoach = params.from === 'coach';
  // Finishing a skipped step from the profile's reminder card: the old full list, so that step is reachable.
  const order = ratingOnly ? [0] : editing ? EDIT_STEPS : forCoach ? COACH_STEPS : params.from === 'profile' ? STEPS.map((_, i) => i).filter((i) => !(Platform.OS === 'ios' && i === 2)) : JOIN_STEPS;
  const startAt = Math.min(STEPS.length - 1, Math.max(0, Number(params.step) || 0));
  const [step, setStep] = useState(order.includes(startAt) ? startAt : order[0]);
  const position = Math.max(0, order.indexOf(step));
  // Changing a saved answer opened straight on a later step (Edit profile's Game details, a Tournaments row): that step
  // is where this visit starts, so it offers Cancel as the first step does, not Back to a step never come through
  // (sweep Dec 15). Steps reached from it with Next keep Back.
  const [openedOn] = useState(step);
  // Come from the Tournaments page to change that one thing: it is named for it, with no count of steps never asked for.
  const tournamentOnly = editing && openedOn === 4 && step === 4;
  const firstHere = position <= 0 || (editing && step === openedOn);
  // Joining (not changing saved answers): one step count across all of setup, and setup's shared buttons (Oct 20 sweep).
  const setupRun = !editing && !forCoach && params.from !== 'profile';
  // With one question a page (ASK_PAGES), joining is four questions, one a page, over the same two steps: the first three are
  // About you's, the last is Your game's.
  const onePage = ASK_PAGES && ONBOARDING_V2 && setupRun;
  const [beat, setBeat] = useState(0);
  const beatNow = useRef(beat);
  beatNow.current = beat;
  const setupCount = useSetupCount(onePage ? BEATS[beat] : step === 0 ? 'about' : 'game', setupRun);
  // The sign-up redraw (ONBOARDING_V2): only while joining. Game details, Edit rating, the coach's
  // setup and the profile's "finish setting up" stay exactly as they are.
  const v2 = ONBOARDING_V2 && setupRun;
  const skipped = useRef<Set<SetupStep>>(new Set());
  // Set as Finish is pressed, so the account becoming set up here is never taken for one that already was (below).
  const leaving = useRef(false);
  // Continue, Finish and Skip move on once (sweep Dec 15): the second tap of a quick double tap landed on the next
  // step's own button (Continue had become Finish) and finished setup with "Your game" never seen. A tap while one is
  // still on its way (an invite code being checked) or in the first moments after the step changed is let go, as the
  // app's other double-tap guards do. Back is never held up.
  const movedAt = useRef(0);
  const moving = useRef(false);
  const settling = () => moving.current || Date.now() - movedAt.current < STEP_GUARD_MS;
  const moveTo = (to: number) => { movedAt.current = Date.now(); setStep(to); };
  // A visitor with no account (the website, signed out, here from an old link): nothing on this page can be saved, so
  // Continue, Finish and Skip open the usual "Join CourtSide" pop-up instead, and the page stays as it is (sweep Dec 15).
  const askToJoin = () => { if (!isGuest) return false; openJoinSheet(JOIN_TO); return true; };

  const existing = currentUser?.profile;
  const [name, setName] = useState(currentUser?.name ?? '');
  // Joining, the page can open a moment before the account is here: its name goes in the box then, unless one is being typed.
  const named = useRef(!!currentUser?.name);
  const nameSoFar = setupRun ? currentUser?.name : undefined;
  useEffect(() => { if (named.current || !nameSoFar) return; named.current = true; setName((typed) => typed || nameSoFar); }, [nameSoFar]);
  const [location, setLocation] = useState(currentUser?.location ?? '');
  const [cityAt, setCityAt] = useState(currentUser?.cityAt ?? null);
  // The live card's town (round 2 review): only a picked town, or what is in the box once it is left, never each keystroke ("Los Ang").
  const [cardTown, setCardTown] = useState(location);
  const typedTown = useRef(location);
  // A tall phone (844pt and up, not an SE): the live card gets a little more room inside (round 2 review).
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const tall = windowHeight >= 780;
  // The narrowest phones (320): "Your game"'s switches keep the plain look's smaller words, and Hand and Backhand share
  // the row evenly, or a browser cuts them short ("Ri…", "Indo…").
  const narrow = windowWidth < 350;
  // Where the town on the card is, kept while its name is being edited: the map stays on it until the box is left.
  const [townAt, setTownAt] = useState({ name: location, at: cityAt });
  const changeTown = (next: string, at: { lat: number; lng: number } | null) => { setLocation(next); setCityAt(at); typedTown.current = next; if (at) { setCardTown(next); setTownAt({ name: next, at }); if (onePage) Keyboard.dismiss(); } };
  // The town's own page (Dec 31): asked on a map, typed on a plain page of its own, then shown on the map with its courts.
  const townPicker = useRef<((x: number, y: number, got: (place: number) => void) => void) | null>(null);
  const [townTyping, setTownTyping] = useState(false);
  const [townFinding, setTownFinding] = useState(false);
  const [townNear, setTownNear] = useState<{ lat: number; lng: number } | null>(null);
  const [townProblem, setTownProblem] = useState('');
  const [placePicked, setPlacePicked] = useState<string | null>(null);
  // What the typing began from, for the way back; and which go at answering this is, so a late answer to an earlier one is let go.
  const townBefore = useRef<{ name: string; at: { lat: number; lng: number } | null }>({ name: '', at: null });
  const townTurn = useRef(0);
  const { city: mapTown, pending: townPending } = useMyCity(onePage && currentUser && cardTown.trim() ? { ...currentUser, location: cardTown.trim(), cityAt: townAt.name === cardTown ? townAt.at ?? undefined : undefined } : null);
  const townRoom = windowHeight >= 740 ? 3 : windowHeight >= 640 ? 2 : 1;
  const { places: townPlaces, failed: townPlacesFailed, zoom: townZoom } = useTownPlaces(onePage ? mapTown : null, townRoom, Math.max(60, (windowHeight - (townRoom === 3 ? 460 : 410)) / 2 - 44));
  const openTownTyping = () => {
    // A second tap meant for your name, as it moves off (nameDone).
    if (settling()) return;
    townTurn.current += 1;
    townBefore.current = { name: location, at: cityAt };
    setTownFinding(false); setTownProblem(''); setPlacePicked(null);
    if (location) { changeTown('', null); setCardTown(''); }
    setTownTyping(true);
  };
  // Back out of the typing: the town as it was before.
  const leaveTownTyping = () => {
    townTurn.current += 1;
    setTownFinding(false);
    Keyboard.dismiss();
    const was = townBefore.current;
    changeTown(was.name, was.at);
    setCardTown(was.name);
    setTownTyping(false);
    // Half a name, left before it could be finished: finished now, unless it has been changed by then.
    if (was.name && !was.at) void finishTown(was.name, detectedCoords).then((hit) => { if (hit && typedTown.current === was.name) changeTown(hit.name, { lat: hit.lat, lng: hit.lng }); });
  };
  // "Done": the box is left first, which finishes half a town's name (LocationField).
  const doneTownTyping = () => { Keyboard.dismiss(); setCardTown(typedTown.current); setTimeout(() => setTownTyping(false), 200); };
  const findTown = async () => {
    if (townFinding || settling()) return;
    const turn = (townTurn.current += 1);
    setTownFinding(true); setTownProblem('');
    const found = await townHere((near) => { if (townTurn.current === turn) setTownNear(near); });
    if (townTurn.current !== turn) return;
    setTownFinding(false);
    if ('town' in found) { townTurn.current += 1; haptics.tap(); changeTown(found.town.name, { lat: found.town.lat, lng: found.town.lng }); setTownTyping(false); }
    else setTownProblem(found.problem === 'denied' ? `Location is off for CourtSide in ${Platform.OS === 'web' ? 'this browser' : 'your phone’s Settings'}. Search for your town instead.` : 'Couldn’t find your town. Search for it instead.');
  };
  const [skillSystem, setSkillSystem] = useState<'NTRP' | 'UTR'>(existing?.skillSystem === 'UTR' ? 'UTR' : 'NTRP');
  // Joining, the rating starts empty (Oct 5): it used to start at 3.5, and
  // beginners kept it and were matched at the wrong level. "Not sure?" under
  // it lists the levels in plain words. Changing your answers later starts
  // from what you have.
  const joining = !editing && !forCoach && params.from !== 'profile' && !existing?.onboardedAt;
  const [rating, setRating] = useState(existing?.rating && existing.skillSystem !== 'ITF' ? existing.rating : 3.5);
  const [ratingText, setRatingText] = useState(joining || !existing?.rating ? '' : String(existing.skillSystem !== 'ITF' ? existing.rating : '3.5'));
  const [levelsOpen, setLevelsOpen] = useState(false);
  // A rating above the line needs a UTR or USTA profile link (Dec 16, owner; features/players/ratingProof): the box
  // shows under the rating, starting with the link already sent for it.
  const [proofLink, setProofLink] = useState(existing?.ratingClaim?.status === 'pending' ? existing.ratingClaim.link ?? '' : '');
  // How many years they have played, typed (Oct 6, owner: "maybe we just say how many years they've been
  // playing I feel like that's easier"; before, it asked the year they started). It is still kept as the
  // year they started (this year less the years), so the profile and everything else reading it are
  // unchanged; editing shows it back as years. A profile from before with only the old range: the box
  // starts empty and the range stays until a number is typed.
  const [yearsText, setYearsText] = useState(existing?.startedYear != null ? String(yearsFromStarted(Number(existing.startedYear))) : '');
  // Style, hand, backhand and court start as the player left them, and with nothing picked when they never picked
  // one (Dec 15, owner: "Start with nothing picked", "Only what the player taps gets saved"). Each stays optional:
  // Continue and Finish never wait for them, and one left unpicked is saved as nothing, never as a guess.
  const [playStyle, setPlayStyle] = useState<PlayStyle | undefined>(existing?.playStyle);
  const [styleOpen, setStyleOpen] = useState(false);
  const chevronTurn = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(chevronTurn, { toValue: styleOpen ? 1 : 0, duration: 220, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [styleOpen, chevronTurn]);
  const [handedness, setHandedness] = useState<Handedness | undefined>(existing?.handedness);
  const [backhand, setBackhand] = useState<Backhand | undefined>(existing?.backhand);
  const [surface, setSurface] = useState<SurfacePreference | undefined>(existing?.preferredSurface);
  // Fitness the same way (Dec 15, the same evening): none picked until they tap one, never Recreational as a guess.
  const [fitnessLevel, setFitnessLevel] = useState<FitnessLevel | undefined>(existing?.fitnessLevel);
  const [sessionsPerWeek, setSessionsPerWeek] = useState<number | undefined>(existing?.sessionsPerWeek);
  // With a tracker bringing in your tennis, sessions a week is its count, not a pick (Oct 5, owner: "Let's only do
  // one. Maybe if you have tracker it's just tracker if no tracker then you can select"). The picked number stays
  // stored as it was, for the coach's plan.
  const trackedPerWeek = useTrackerPerWeek();
  const trackerLine = trackedPerWeek === null ? null : `From your tracker: ${perWeekText(trackedPerWeek)} a week (last 4 weeks)`;
  const [goalOne, setGoalOne] = useState(existing?.goals[0]?.label ?? '');
  const [tournamentName, setTournamentName] = useState(existing?.tournaments[0]?.name ?? '');
  // Back in setup with a tournament already saved: count from its real date, not a fresh 30 days.
  const savedTournament = existing?.tournaments[0];
  const [tournamentDays, setTournamentDays] = useState(savedTournament ? Math.max(1, daysUntil(savedTournament.startsAt)) : 30);

  // "Invited by?": only while joining, and only while no invite link has set it.
  const asksInviter = !editing && !forCoach;
  const [inviter, setInviter] = useState<MyInviter | null>(null);
  // Whether that has been answered (or there is nothing to ask): "Who invited you?" may still turn up until then.
  const [inviterKnown, setInviterKnown] = useState(!asksInviter);
  // One adult and one teen: no automatic follow; a Follow button instead (Oct 4, owner).
  const [followOffer, setFollowOffer] = useState<{ id: string; handle: string } | null>(null);
  const [inviteCode, setInviteCode] = useState('');
  const inviteNow = useRef(inviteCode);
  inviteNow.current = inviteCode;
  // The handle filled in for them, so the hint names what is actually in the box.
  const [prefilled, setPrefilled] = useState<string | null>(null);
  const [inviteNote, setInviteNote] = useState<string | undefined>();
  const [claiming, setClaiming] = useState(false);
  const whoKept = useRef(false);
  // The name a link (or the waitlist) gave, for "Who invited you?" gone back to after "No one invited me" emptied its box.
  const linkName = useRef<string | null>(null);
  // That question on its way, for a Continue tapped before its answer (claimCode).
  const inviterAsk = useRef<Promise<MyInviter | null> | null>(null);
  useEffect(() => {
    // Opened by a reload, the page is up before the account is: asked then, "nobody" came back and the question was gone for good.
    if (!asksInviter || !currentUserId) return;
    let live = true;
    void (async () => {
      inviterAsk.current = actions.myInviter().catch(() => null);
      const r = await inviterAsk.current;
      if (!live) return;
      if (!r?.canSet) { setInviter(r); setInviterKnown(true); return; }
      // Filled in for them, still theirs to change: first a name they typed
      // here with no answer yet, then the invite link this
      // phone opened (kept only when its claim did not get through), then the
      // waitlist's guess (a credit made from it, or a match only offered:
      // nothing counts until they press Continue).
      const kept = (await peekTyped(currentUserId)) ?? (await peekReferrer().catch(() => null));
      const suggested = kept ?? r.handle ?? r.suggested ?? null;
      if (!live) return;
      linkName.current = suggested;
      // Known before "Who invited you?" is drawn: its box is filled as it opens, never after. Not where it was answered
      // before a reload (below): "No one invited me" stays so.
      if (suggested && !whoKept.current) { setInviteCode((typed) => typed || suggested); setPrefilled(suggested); }
      setInviter(r);
      setInviterKnown(true);
    })();
    return () => { live = false; };
  }, [asksInviter, actions, currentUserId]);
  // "How did you find CourtSide?" (Oct 18): asked once, while joining, and never required:
  // Continue and Finish work with no answer. A link they came through picks its chip for them
  // (our Facebook link picks Facebook, a friend's invite picks A friend); theirs to change or clear.
  const asksFoundVia = joining;
  const [foundVia, setFoundVia] = useState<FoundVia | null>(null);
  const [foundGuess, setFoundGuess] = useState<FoundVia | null>(null);
  const [foundTouched, setFoundTouched] = useState(false);
  const foundSent = useRef<FoundVia | null>(null);
  useEffect(() => {
    if (!asksFoundVia || foundTouched) return;
    let live = true;
    void (async () => {
      const referrer = await peekReferrer().catch(() => null);
      const guess = guessFoundVia({ campaign: campaignThisVisit(), referrer, invited: !!inviter?.handle });
      if (!live || !guess) return;
      setFoundGuess(guess);
      setFoundVia(guess);
    })();
    return () => { live = false; };
  }, [asksFoundVia, inviter?.handle, foundTouched]);
  const pickFoundVia = (value: FoundVia) => {
    haptics.tap();
    setFoundTouched(true);
    setFoundVia((was) => (was === value ? null : value));
    if (foundVia === 'friend') void dropFriend();
    if (value === 'friend' && foundVia !== 'friend' && inviter?.canSet) setTimeout(() => friendInput.current?.focus(), 280);
  };
  // "A friend": which one (Dec 30, FriendPick), while who invited them can still be said. Only while that is the answer, and
  // only for someone who has not said it earlier in sign-up (Dec 31, owner: "it only shows up if you didn’t enter it earlier"),
  // a name still waiting for its answer included.
  const [friendText, setFriendText] = useState('');
  /** "Who invited you?" found one saved already, or that it is too late to save one. */
  const [whoClosed, setWhoClosed] = useState(false);
  const [friend, setFriend] = useState<InviteMatch | null>(null);
  const [friendNote, setFriendNote] = useState<string | undefined>();
  const friendInput = useRef<TextInput>(null);
  // Finish stops once for a name typed and nobody picked; the next one goes on without.
  const friendAsked = useRef(false);
  const asksFriend = asksFoundVia && asksInviter && foundVia === 'friend' && !!inviter?.canSet && !whoClosed && !handleFromText(inviteCode);
  // The last one Finish tried to save: let go if they are taken out again before setup is over.
  const friendTried = useRef<string | null>(null);
  /** Taken out again after a save that got no answer: not saved behind their back as the app next opens. */
  const dropFriend = async () => {
    const tried = friendTried.current;
    if (!tried || !currentUserId) return;
    friendTried.current = null;
    if ((await peekTyped(currentUserId)) === tried) await forgetTyped(currentUserId);
  };
  const meNow = useRef(currentUserId);
  meNow.current = currentUserId;
  /** Saves the friend picked, as "Who invited you?" would. True when setup may go on. */
  const claimFriend = async (): Promise<boolean> => {
    // Reloaded with a name typed, and Finish tapped before the server had said whether one can still be given: waited for,
    // never for good. The box opens then, for them to be tapped.
    if (asksFoundVia && asksInviter && foundVia === 'friend' && friendText.trim() && !inviterKnown && !handleFromText(inviteCode)) {
      setClaiming(true);
      const answer = await Promise.race([inviterAsk.current, inviterWait()]);
      setClaiming(false);
      return !answer?.canSet;
    }
    if (asksFriend && friend && !friendAsked.current) {
      const code = friend.code && friend.code === handleFromText(friendText) ? friend.code : friend.handle;
      friendTried.current = handleFromText(code);
      const back = backs.current;
      if (await claimCode(code)) return true;
      // Turned down (or saved, with Follow to see): said once, and the next Finish goes on. Not a quick double tap's second,
      // nor for an answer to one tried before Back.
      if (backs.current === back) { friendAsked.current = true; movedAt.current = Date.now(); }
      return false;
    }
    if (foundVia !== 'friend' || handleFromText(friendText) !== friendTried.current) await dropFriend();
    if (!asksFriend || !friendText.trim() || friendAsked.current) return true;
    friendAsked.current = true;
    // (A quick double tap's second is let go, or the note would never be read.)
    movedAt.current = Date.now();
    haptics.reject();
    setFriendNote(NOBODY_ADDED);
    return false;
  };
  /** Sends the answer as its step is left, only when it changed since last sent (no answer sends nothing). */
  const sendFoundVia = () => {
    if (!asksFoundVia || foundVia === foundSent.current) return;
    foundSent.current = foundVia;
    actions.setFoundVia(foundVia);
  };

  const INVITE_ERRORS: Record<Exclude<InviteCodeResult['error'], undefined>, string> = {
    'not-found': 'No player with that username. Check the spelling.',
    self: "That’s you. Enter the username of whoever invited you.",
    already: 'Someone is already saved as your inviter.',
    'too-late': 'Codes can only be added on the day you join.',
    offline: 'Couldn’t check that code. Try again.',
  };
  /** Claims a typed code. True when there is nothing left to claim (so setup may go on). */
  const claimCode = async (given?: string): Promise<boolean> => {
    // A pasted invite link, spaces or an @ all come down to the handle. `given`: the friend picked on the last page.
    const code = handleFromText(given ?? inviteCode);
    const sayWhy = given === undefined ? setInviteNote : setFriendNote;
    if (inviter && !inviter.canSet) return true;
    // Kept here for this account alone until the server has answered (referral.ts). Without an answer setup goes on, and the
    // name is claimed as soon as it can be, or as the app next opens. (Kept before the waiting: a log out meanwhile takes it.)
    const me = currentUserId ?? undefined;
    if (me && isSupabaseConfigured) await rememberTyped(me, code);
    if (!code) return true;
    const lateAnswer = (r: InviteCodeResult | null) => {
      if (r?.ok) setInviter({ id: r.id, handle: r.handle, canSet: false });
      // Nobody by that name: said in a note, as setup has gone on and the box may be behind you (it was dropped without a word).
      else {
        sayNobodyInvited(r?.error, code);
        if (r?.error === 'already' || r?.error === 'too-late') setInviter(r.handle ? { handle: r.handle, canSet: false } : { canSet: false });
        // Nobody by that name: as if none had been given, so "A friend" can still ask.
        else if (r && r.error !== 'offline' && given === undefined && handleFromText(inviteNow.current) === code) setInviteCode('');
      }
    };
    setClaiming(true);
    if (!inviter) {
      // Reloaded with a friend's username typed, and Continue tapped before the server had said whether one can still be
      // given: that is waited for, but never for good. It went on as if nothing had been typed, and the friend was never
      // credited (sweep Dec 29).
      const ask = inviterAsk.current;
      const answer = inviterKnown ? null : await Promise.race([ask, inviterWait()]);
      if (!answer) {
        setClaiming(false);
        void ask?.then((late) => {
          if (late && !late.canSet) void forgetTyped(me);
          // (Not one taken out of the box, or changed, since.)
          return late?.canSet && (given !== undefined || handleFromText(inviteNow.current) === code) ? actions.claimInviteCode(code, false, me) : null;
        }).then(lateAnswer).catch(() => undefined);
        return true;
      }
      if (!answer.canSet) { setClaiming(false); void forgetTyped(me); return true; }
    }
    // The claim itself is not waited for without end either: Continue stayed a wheel until a reload (sweep Dec 30).
    const asked = actions.claimInviteCode(code, false, me);
    const r = await Promise.race([asked, inviterWait()]);
    setClaiming(false);
    if (!r) { void asked.then(lateAnswer).catch(() => undefined); return true; }
    if (r.ok) {
      haptics.commit();
      setInviter({ id: r.id, handle: r.handle, canSet: false });
      sayWhy(undefined);
      // Not followed automatically (an adult and a teen): stay a moment so the Follow button can be seen.
      if (!r.followed) { setFollowOffer({ id: r.id, handle: r.handle }); return false; }
      return true;
    }
    if (r.error === 'already' || r.error === 'too-late') {
      setInviter(r.handle ? { handle: r.handle, canSet: false } : { canSet: false });
      setInviteCode('');
      return true;
    }
    // The last page never waits for a signal: the name is kept (above), and claimed as the app next opens.
    if (given !== undefined && r.error === 'offline') return meNow.current === me;
    // A friend's waitlist link whose owner has no CourtSide account to credit yet.
    sayWhy(r.error === 'not-found' && isWaitlistCode(code)
      ? "That’s a waitlist link we can’t match to a player yet. Type your friend’s @username instead, or clear this box."
      : INVITE_ERRORS[r.error]);
    return false;
  };

  const scale = SCALES[skillSystem];
  const band = scale.bands.find((b) => rating <= b.upTo) ?? scale.bands[scale.bands.length - 1];
  const parsed = Number(ratingText.replace(',', '.'));
  const ratingValid = ratingText.trim() !== '' && Number.isFinite(parsed) && parsed >= scale.min && parsed <= scale.max;
  // Above the line (and not the number already approved): the link box shows. A new number there can't be saved without
  // a link; the number already saved and waiting for its link can (the Profile card asks for it).
  const proofShown = ratingValid && linkNeededFor(existing, skillSystem, rating);
  const proofTyped = proofLink.trim() !== '';
  const proofHolds = !proofShown || !proofTyped || proofLinkOk(proofLink);
  const proofSent = proofShown && proofTyped && proofLinkOk(proofLink) ? proofLink : undefined;

  // Years played: empty (not said), or a whole number from 0 (less than a year) to 80 (15 for a teen).
  const years = startedYearBounds(currentUser?.ageGroup);
  const maxYears = Math.min(80, years.max - years.min);
  const typedYears = /^\d{1,2}$/.test(yearsText) ? Number(yearsText) : NaN;
  const yearsOk = typedYears >= 0 && typedYears <= maxYears;
  const yearValid = yearsText === '' || yearsOk;
  const underOne = yearsText === '0';
  // What gets saved: the year they started, this year less the years typed (the one saved before
  // when the number is the same); nothing once the box is emptied of one saved before; and while
  // what is typed is not a number in range, whatever was saved stays as it was.
  const savedYears = existing?.startedYear != null ? yearsFromStarted(Number(existing.startedYear)) : undefined;
  const startedYear = yearsOk ? (typedYears === savedYears ? existing?.startedYear : years.max - typedYears) : yearsText === '' ? undefined : existing?.startedYear;
  const oldRange = existing?.startedYear == null ? existing?.yearsPlaying : undefined;
  // Sign-up asks for a range, tapped (TapPick): kept as the range alone, never turned into a year nobody gave.
  const [yearsRange, setYearsRange] = useState(oldRange);
  const yearsPlaying = startedYear !== undefined ? yearsFromStarted(startedYear) : yearsRange;
  const playing = playingFor({ startedYear, yearsPlaying });
  const yearNote = yearsText !== '' && !yearsOk ? `Enter a number from 0 to ${maxYears}`
    : playing ? (playing.since !== undefined ? yearsWords(playing) : `Your profile says ${experienceLabel(playing.years).toLowerCase()}. Add how many years you’ve played.`)
    : 'A rough number is fine.';
  // The redraw says nothing until there is something to say (an out-of-range number, or what the number means).
  const yearNoteV2 = yearsText !== '' && !yearsOk ? yearNote : playing ? yearNote : '';
  // The redraw's "Invited by": a quiet link until it is tapped, or open from the start when a link filled it in.
  const [inviteOpen, setInviteOpen] = useState(false);
  // "Who invited you?" as a whole screen first (InvitedBy, Dec 22), while joining and while it can still be said.
  const [whoAnswered, setWhoAnswered] = useState(false);
  const asksWhoFirst = setupRun && asksInviter && !!inviter?.canSet && !whoAnswered;
  // Back to it from the court, while a name can still be given (Dec 30, owner: "Should be small button to go back to
  // previous page for the code thing"). Once one is saved it can't be changed, so there is no way back to it.
  const [whoReturned, setWhoReturned] = useState(false);
  const canReturnToWho = onePage && asksInviter && !!inviter?.canSet && whoAnswered && !whoClosed;
  // When Back last led to the court: the second tap of a quick double tap stays there.
  const cameToCourtAt = useRef(0);
  const returnToWho = () => { if (Date.now() - cameToCourtAt.current < STEP_GUARD_MS) return; setPrefilled(handleFromText(inviteCode) || linkName.current); setWhoReturned(true); setWhoAnswered(false); };
  // Reloaded part way (a phone drops a tab left in the background, while they are in their mail app): on from the question
  // they were on, with their answers, as soon as the account is known and before anything of the start is shown
  // (setupKept). Something tapped in the meantime stays. Once, for the account this page opened for: these are its boxes. Not
  // in the demo, which has no account to keep them for and opens on the first question each time (the auto-tester counts on it).
  const [keptFor, setKeptFor] = useState<string | null>(null);
  useEffect(() => {
    if (!onePage || !isSupabaseConfigured || !currentUserId || keptFor) return undefined;
    const putBack = (kept: SetupKept | null) => {
      if (kept) {
        whoKept.current = kept.who;
        if (kept.who) { setWhoAnswered(true); setInviteCode(kept.inviteCode); }
        // Never past the name with none given: it is the one question here that has to be answered.
        const at = Math.min(Math.max(0, BEATS.findIndex((b) => b === kept.page)), badName(kept.name) ? BEATS.indexOf('about') : BEATS.length - 1);
        setBeat((now) => now || at);
        setStep((now) => now || (BEATS[at] === 'game' ? 1 : 0));
        if (!badName(kept.name)) { named.current = true; setName(kept.name); }
        if (kept.location.trim()) {
          changeTown(kept.location, kept.cityAt);
          setCardTown(kept.location);
          // Half a town's name is finished as its box is left (LocationField), and nobody is in it now to leave it: "Raleig"
          // was saved so, with no place on the map (sweep Dec 29). Unless it has been changed by the time the answer is in.
          if (!kept.cityAt) void finishTown(kept.location, detectedCoords).then((hit) => { if (hit && typedTown.current === kept.location) changeTown(hit.name, { lat: hit.lat, lng: hit.lng }); });
        }
        setSkillSystem(kept.system === 'UTR' ? 'UTR' : 'NTRP');
        setRating(kept.rating);
        setRatingText(kept.ratingText);
        setYearsText(kept.yearsText);
        setYearsRange(kept.yearsRange);
        setPlayStyle(kept.playStyle);
        setHandedness(kept.handedness);
        setBackhand(kept.backhand);
        setSurface((now) => now ?? kept.surface);
        if (kept.foundTouched) { setFoundTouched(true); setFoundVia(kept.foundVia); }
        if (kept.friendText) { setFriendText(kept.friendText); friendTried.current = handleFromText(kept.friendText); }
      }
      setKeptFor(currentUserId);
    };
    // The app reads its own from the phone the first time after it opens, a moment later; the website has it at once.
    const kept = readSetupKept(currentUserId);
    if (!(kept instanceof Promise)) { putBack(kept); return undefined; }
    let live = true;
    void kept.then((k) => { if (live) putBack(k); });
    return () => { live = false; };
  }, [onePage, currentUserId]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    // A name given earlier that nobody is waiting on any more (turned down while the page was away, or one that can't be kept
    // to ask again): as if none had been given, so "A friend" can still ask which one.
    if (!onePage || !isSupabaseConfigured || !currentUserId || keptFor !== currentUserId) return undefined;
    if (BEATS[beat] !== 'game' || claiming || !inviterKnown || !inviter?.canSet || !inviteCode) return undefined;
    let live = true;
    void peekTyped(currentUserId).then((waiting) => { if (live && !waiting) setInviteCode(''); });
    return () => { live = false; };
  }, [onePage, currentUserId, keptFor, beat, claiming, inviterKnown, inviter, inviteCode, foundVia]);
  useEffect(() => {
    // Not before they were put back, or the page's empty start would be written over them; nor once Finish is pressed.
    if (!onePage || !keptFor || keptFor !== currentUserId || leaving.current) return;
    // Being changed and nothing typed yet: the town they had is what a reload brings back.
    const town = townTyping && !location ? townBefore.current : { name: location, at: cityAt };
    keepSetup(keptFor, {
      who: whoAnswered, page: BEATS[beat], inviteCode, name, location: town.name, cityAt: town.at, system: skillSystem, rating, ratingText, yearsText, yearsRange,
      playStyle, handedness, backhand, surface, foundVia, foundTouched, friendText,
    });
  }, [onePage, keptFor, currentUserId, whoAnswered, beat, inviteCode, name, location, cityAt, townTyping, skillSystem, rating, ratingText, yearsText, yearsRange, playStyle, handedness, backhand, surface, foundVia, foundTouched, friendText]);
  // Opened by the link tap (never when a link filled it in): the box takes the caret once the fold has opened, so one tap is enough to start typing.
  const inviteInput = useRef<TextInput>(null);
  useEffect(() => {
    if (!inviteOpen) return undefined;
    const t = setTimeout(() => inviteInput.current?.focus(), 280);
    return () => clearTimeout(t);
  }, [inviteOpen]);

  /* ------------------------------ Animation ------------------------------ */

  const progress = useRef(new Animated.Value((position + 1) / order.length)).current;
  const scrollRef = keyboard.scroller;
  useEffect(() => {
    Animated.timing(progress, { toValue: (position + 1) / order.length, duration: 360, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  }, [step, progress]);
  // Continue and Back cross-fade the old step into the new one, title and all
  // (Oct 22 sweep, item 30: the page blinked, the title changed at once, and
  // only then did the new step fade up). The page's first step simply shows.
  const [firstStep] = useState(step);
  const stepped = useRef(false);
  if (step !== firstStep) stepped.current = true;
  const stepIn = stepped.current ? STEP_IN : undefined;

  const pick = <T,>(setter: (v: T) => void) => (value: T) => { haptics.tap(); setter(value); };
  const typeRating = (text: string) => {
    setRatingText(text);
    const n = Number(text.replace(',', '.'));
    if (text.trim() !== '' && Number.isFinite(n) && n >= scale.min && n <= scale.max) setRating(round(n, scale.decimals));
  };
  // Figures only, four at most: a year.
  const typeYears = (text: string) => setYearsText(text.replace(/\D/g, '').slice(0, 2));
  const pickUnderOne = () => { haptics.tap(); setYearsText(underOne ? '' : '0'); };
  // The number each scale last had, kept for coming back to it (sweep Dec 15: UTR and back to NTRP quietly made a 4.0
  // into 3.5). A scale left with an empty box has none.
  const onScale = useRef<Partial<Record<'NTRP' | 'UTR', { rating: number; text: string }>>>({});
  const changeSystem = (next: 'NTRP' | 'UTR') => {
    if (next === skillSystem) return;
    haptics.tap();
    if (ratingText.trim()) onScale.current[skillSystem] = { rating, text: ratingText };
    else delete onScale.current[skillSystem];
    setSkillSystem(next);
    setProofLink((was) => linkOnScale(was, existing, next));
    const kept = onScale.current[next];
    if (kept) {
      setRating(kept.rating);
      setRatingText(kept.text);
      return;
    }
    // A scale with no number yet starts from its middle.
    const fresh = next === 'UTR' ? 6.0 : 3.5;
    setRating(fresh);
    // Nothing typed yet stays nothing: switching scale is not picking a level.
    setRatingText((was) => (was.trim() ? fresh.toFixed(1) : ''));
  };
  // "Not sure?": each level in plain words, with the number it stands for (the top of its band; the last, half a step past the one before).
  const levels = scale.bands.map((b, i, all) => ({ label: b.label, value: i === all.length - 1 ? all[i - 1].upTo + (skillSystem === 'NTRP' ? 0.5 : 1) : b.upTo }));
  const pickLevel = (value: number) => {
    haptics.tap();
    setRating(value);
    setRatingText(value.toFixed(1));
    setLevelsOpen(false);
  };

  /* -------------------------------- Profile ------------------------------- */

  // Never asked on the pages of this visit, or left empty: the rating stays what it was (none stays none).
  const rated = order.includes(0) && !!ratingText.trim();
  const profile = useMemo<PlayerProfile>(() => {
    const { onboardedAt: _joined, ...kept } = existing ?? {};
    // A goal or tournament that did not change keeps everything it had (done, a target date, its id).
    const keptGoal = existing?.goals[0];
    const goals = [goalOne]
      .map((label) => label.trim())
      .filter(Boolean)
      .map((label, i) => (i === 0 && keptGoal && keptGoal.label === label ? keptGoal : { id: `g-onboard-${i}`, label, done: false }));
    // Only the first tournament is asked here: changing or clearing it leaves the others
    // (added before, or shown on the Tennis profile) as they were, as the goals do.
    const otherTournaments = existing?.tournaments.slice(1) ?? [];
    const sameTournament = savedTournament && savedTournament.name === tournamentName.trim()
      && Math.abs(Math.round((Date.parse(savedTournament.startsAt) - Date.now()) / 86_400_000) - tournamentDays) <= 1;
    const tournaments = sameTournament ? [savedTournament!, ...otherTournaments] : tournamentName.trim()
      ? [{
          id: otherTournaments.some((t) => t.id === 't-onboard') ? `t-onboard-${Date.now().toString(36)}` : 't-onboard',
          name: tournamentName.trim(),
          startsAt: new Date(Date.now() + Math.max(1, tournamentDays) * 86_400_000).toISOString(),
          // The court picked under Your game; with none picked, the plan has none either.
          ...(surface ? { surface } : {}),
          level: rated ? `${skillSystem} ${rating}` : existing?.rating ? `${existing.skillSystem} ${existing.rating}` : '',
          location: location.trim(),
          registered: true,
        }, ...otherTournaments]
      : otherTournaments;
    return {
      // Whatever setup does not ask (the gear bag, and anything added later) stays as it was: saving
      // the steps once dropped the gear bag. Everything below is what the steps hold now; when you
      // joined is stamped by the caller, as before.
      ...kept,
      ...(rated ? { skillSystem: skillSystem as SkillSystem, rating } : { skillSystem: existing?.skillSystem ?? 'NTRP', rating: existing?.rating ?? 0 }),
      // Only what was picked (here or before): one never picked is left out, not saved as a guess.
      ...(fitnessLevel ? { fitnessLevel } : {}),
      ...(playStyle ? { playStyle } : {}),
      ...(handedness ? { handedness } : {}),
      ...(backhand ? { backhand } : {}),
      ...(surface ? { preferredSurface: surface } : {}),
      // The started year, and the old range filled in from it for an app from before (see PlayerProfile).
      sessionsPerWeek, yearsPlaying, startedYear,
      // Setup only asks about the first goal; any others you had stay as they were. No goal given means none, not an invented one.
      goals: [...goals, ...(existing?.goals.slice(1) ?? [])],
      // Injury and schedule notes are added later, from the profile.
      constraints: existing?.constraints ?? [],
      tournaments,
    };
  }, [skillSystem, rating, rated, playStyle, handedness, backhand, fitnessLevel, surface, sessionsPerWeek, yearsPlaying, startedYear, goalOne, tournamentName, tournamentDays, location, existing, savedTournament]);

  const finish = () => {
    if (leaving.current || settling() || askToJoin()) return;
    leaving.current = true;
    haptics.commit();
    if (currentUser && (name.trim() !== currentUser.name || location.trim() !== currentUser.location)) {
      actions.updateIdentity({ name: badName(name) ? currentUser.name : name.trim(), bio: currentUser.bio, location: location.trim(), cityAt: !location.trim() ? null : cityAt ?? (location.trim() === currentUser.location ? currentUser.cityAt ?? null : null) });
    }
    if (editing) {
      // Changing answers later: keep when you first joined, leave the setup reminders alone, and go back.
      actions.completeOnboarding({ ...profile, onboardedAt: existing?.onboardedAt }, proofSent);
      goBack(ratingOnly ? '/edit-profile' : '/profile-details');
      return;
    }
    if (forCoach) {
      // The coach's own questions, answered: back down to the coach they
      // were opened from (it moves on to the week by itself), not a second
      // copy of it on top, which Back then had to close as well.
      actions.completeOnboarding({ ...profile, onboardedAt: existing?.onboardedAt }, proofSent);
      goBack('/ai-coach');
      return;
    }
    if (step === FOUND_VIA_STEP) sendFoundVia();
    actions.completeOnboarding(profile, proofSent);
    forgetSetupKept();
    if (currentUserId) void writeSkipped(currentUserId, [...skipped.current]);
    // Came here from the profile's "finish setting up"? Back down to the profile underneath (never a second copy of the tabs on top), not to where the app opens.
    // A new player with nothing posted yet goes on to their first move; anyone
    // else into the app on its start page (Community, on the map: see startTab).
    const hasPosted = !!currentUserId && (posts.some((p) => p.authorId === currentUserId && !p.autoLogged) || questions.some((q) => q.authorId === currentUserId) || answers.some((a) => a.authorId === currentUserId));
    // Joined from a shared link: straight on to what they opened (see useShareLanding), not the first-move page.
    if (params.from === 'profile') goBack('/(tabs)/profile');
    // (The demo's ?three=: its player has posted, and setup still ends on the page a new one ends on.)
    else if (THREE_FORCED && !peekShareTarget()) router.replace('/three');
    else if (hasPosted || peekShareTarget()) replaceWithStart();
    // The photo page first (Dec 22, owner: "push for pfp"), then Log your tennis automatically, which steps on to
    // the first-move page itself. The photo page steps straight past itself for anyone who already has a photo.
    // Your username first (Dec 31, owner: "Why don't we have an option to change username", "Somewhere in the setup");
    // it steps past itself too, for anyone who typed theirs on the sign-up form.
    else router.replace('/username');
    // The next page has its own button right where Continue was: a double tap's second is let go.
    catchSecondTap();
  };

  // Skip moves on along this page's own steps, the same as Continue. The
  // AI coach's setup skipping its last step (Calendar) finishes it, rather
  // than landing on a Review page that is not one of its steps and loops back.
  const skipStep = () => {
    if (settling() || askToJoin()) return;
    const key = STEPS[step].skip;
    if (key) skipped.current.add(key);
    const nextStep = order[position + 1];
    if (nextStep === undefined) { finish(); return; }
    moveTo(nextStep);
  };
  const next = async () => {
    if (settling() || askToJoin()) return;
    moving.current = true;
    try {
      if (step === 0 && asksInviter && !(await claimCode())) return;
      if (step === FOUND_VIA_STEP) sendFoundVia();
      const key = STEPS[step].skip;
      if (key) skipped.current.delete(key);
      moveTo(order[position + 1] ?? step + 1);
    } finally {
      moving.current = false;
    }
  };
  const backs = useRef(0);
  const finishNow = useRef(finish);
  finishNow.current = finish;
  /** Setup on the court: on to the next question, saving as the old steps did once each is left. */
  const beatOn = async () => {
    if (settling() || askToJoin()) return;
    if (beat === BEATS.length - 1) {
      moving.current = true;
      const back = backs.current;
      try {
        // (Back was tapped meanwhile: it never finishes by itself, even from this page again.)
        if (!(await claimFriend()) || backs.current !== back) return;
      } finally {
        if (backs.current === back) moving.current = false;
      }
      // (As the page is now: an answer changed while the friend was being saved is kept.)
      finishNow.current();
      return;
    }
    moving.current = true;
    try {
      haptics.tap();
      cameBack.current = false;
      // The name's keyboard goes with its page (Dec 31: the town's map came up behind it), and a search for where they are is let go.
      Keyboard.dismiss();
      if (townFinding) { townTurn.current += 1; setTownFinding(false); }
      setTownTyping(false);
      setBeat(beat + 1);
      moveTo(BEATS[beat + 1] === 'game' ? 1 : 0);
    } finally {
      moving.current = false;
    }
  };
  const cameBack = useRef(false);
  // Your name moves over the page after it, going on and coming back (NamePage). Each visit is a page of its own.
  const [nameMove, setNameMove] = useState<'on' | 'back' | null>(null);
  const [nameVisit, setNameVisit] = useState(0);
  const nameVisitNow = useRef(nameVisit);
  // The town's page is in already, under the name still being looked at: its map may start, and Back is straight back to the name.
  const [mapAhead, setMapAhead] = useState(false);
  const nameHolds = useRef(false);
  nameVisitNow.current = nameVisit;
  const townPage = useRef<React.ReactNode>(null);
  const nameCount = useRef<typeof setupCount | undefined>(undefined);
  // Its video, one for each court, is fetched while the court is being picked.
  const onCourtNow = onePage && BEATS[beat] === 'court';
  const courtPicked = surface ?? existing?.preferredSurface ?? 'hard';
  useEffect(() => { if (!onCourtNow) return; const t = setTimeout(() => boardAhead(courtPicked), surface ? 500 : 2500); return () => clearTimeout(t); }, [onCourtNow, courtPicked, surface]);
  /** The name last shown on the scoreboard: come back to and left as it was, it is not shown again. */
  const nameRolled = useRef('');
  /** What Continue waits for on your name, before the camera goes down. */
  const nameCheck = async () => {
    if (settling() || askToJoin()) return false;
    const visit = nameVisit;
    moving.current = true;
    try {
      if (asksInviter && !(await claimCode())) return false;
      // Back was tapped while the friend's username was looked up so it stays where that led (sweep Dec 30), this page again included.
      if (beatNow.current !== beat || nameVisitNow.current !== visit) return false;
      haptics.tap();
      return true;
    } finally {
      moving.current = false;
    }
  };
  const nameDone = (early: boolean) => {
    if (beatNow.current !== beat) return;
    nameRolled.current = `${courtPicked} ${name.trim()}`;
    cameBack.current = false;
    movedAt.current = Date.now();
    nameHolds.current = early;
    setMapAhead(early);
    setNameMove('on');
    setBeat(beat + 1);
    moveTo(0);
  };
  // (Continue on the page it leads to works at once, whatever the one left behind still waits for.)
  const beatBack = () => { backs.current += 1; if (BEATS[beat] === 'town') { if (townTyping) { leaveTownTyping(); return; } townTurn.current += 1; setTownFinding(false); } if (beat === 1) cameToCourtAt.current = Date.now(); cameBack.current = true; moving.current = false; movedAt.current = Date.now(); setClaiming(false); setNameMove(BEATS[beat - 1] === 'about' && !nameHolds.current ? 'back' : null); nameHolds.current = false; setNameVisit((n) => n + 1); setBeat(beat - 1); setStep(0); };
  const back = () => setStep(order[position - 1] ?? step - 1);
  // Android's Back goes back a step, as the Back button on the page does. At
  // sign-up this is the only page, so before, it left the app and lost the steps.
  const stepBack = () => { if (onePage) { if (beat) beatBack(); else if (canReturnToWho) returnToWho(); else return false; return true; } if (firstHere) return false; back(); return true; };
  useAndroidBack(stepBack);
  // The website's Back does the same while joining (changing saved answers, it closes the page as before). Your level is two
  // questions on one page, with a way back of its own, as it has for Android's.
  const levelBack = useRef<(() => void) | null>(null);
  useBrowserBack(() => { if (onePage && BEATS[beat] === 'level' && levelBack.current) { levelBack.current(); return true; } return stepBack(); }, setupRun, setupRun && onePage && (beat > 0 || canReturnToWho));
  // An iPhone's swipe back, the same (Dec 31, owner: "it just took me out of the sign up"): one question back, never out of
  // sign-up. The courts and the map have sideways drags of their own, so there it starts at the screen's left edge
  // (the courts take it themselves, CourtPick).
  useStaysPut(setupRun);
  const courtSwipe = useRef<SidewaysSwipe | null>(null);
  const swipeBack = !onePage || asksWhoFirst ? undefined : beat > 0 ? () => { if (BEATS[beat] === 'level' && levelBack.current) levelBack.current(); else beatBack(); } : canReturnToWho ? returnToWho : undefined;
  // Setup for joining, open for an account the server says is set up already (owner, Oct 20: "It's
  // making me reinput everything and my account basically got reset"): it leaves for the start page,
  // in place of this one, and the form is never shown, so its blank boxes can never be saved over
  // the real profile. Changing your answers (Game details, the coach, the profile's card) is not joining.
  const joiningHere = !editing && !forCoach && params.from !== 'profile';
  const setUpAlready = joiningHere && isSupabaseConfigured && remoteLoaded && onboardingComplete && !leaving.current;
  useEffect(() => { if (setUpAlready) { forgetSetupKept(); replaceWithStart(); } }, [setUpAlready]);

  const last = position === order.length - 1;
  const canContinue = step === 0 ? (ratingOnly ? ratingValid && proofHolds : !badName(name) && ratingValid && proofHolds && yearValid && !claiming) : true;
  // Everything else is in and only the rating is still empty: Continue stays greyed, but a tap
  // on it opens "Not sure?" (the levels in plain words) rather than doing nothing.
  const ratingMissing = step === 0 && !canContinue && !ratingText.trim() && (ratingOnly || (!badName(name) && !claiming));
  const askLevel = () => { haptics.tap(); setLevelsOpen(true); };

  // One quiet row of chips under a hairline, marked optional; one tap picks, a second tap clears.
  const foundViaBlock = (
    <View style={styles.found} accessibilityRole="radiogroup" accessibilityLabel="How did you find CourtSide? Optional">
      <View style={styles.foundHead}>
        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.groupLabel}>How did you find CourtSide?</Text>
        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.optional}>Optional</Text>
      </View>
      <View style={styles.chips}>
        {FOUND_VIA.map((o) => {
          const on = foundVia === o.value;
          return (
            <Press key={o.value} accessibilityRole="radio" accessibilityState={{ selected: on, checked: on }} accessibilityLabel={o.label} onPress={() => pickFoundVia(o.value)} style={[styles.chip, on && styles.chipOn]}>
              <Text maxFontSizeMultiplier={TextScale.TITLE} style={[styles.chipText, on && { color: colors.brandInk }]}>{o.label}</Text>
            </Press>
          );
        })}
      </View>
      {foundGuess && foundVia === foundGuess && !foundTouched ? (
        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.note}>Picked for you from how you joined. Tap to change it.</Text>
      ) : null}
    </View>
  );

  // The redraw's version: a tidy grid of equal chips, three to a row.
  const foundViaBlockV2 = (
    <View style={styles.v2Found} accessibilityRole="radiogroup" accessibilityLabel="How did you find CourtSide? Optional">
      <View style={styles.foundHead}>
        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.v2SmallLabel}>How did you find CourtSide?</Text>
        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.optional}>Optional</Text>
      </View>
      <View style={styles.v2Grid}>
        {FOUND_VIA.map((o) => {
          const on = foundVia === o.value;
          return (
            <Press key={o.value} accessibilityRole="radio" accessibilityState={{ selected: on, checked: on }} accessibilityLabel={o.label} onPress={() => pickFoundVia(o.value)} style={[styles.v2Chip, styles.v2GridChip, on && styles.v2ChipOn]}>
              <Text maxFontSizeMultiplier={TextScale.TITLE} style={[styles.v2ChipText, styles.v2GridText, on && { color: colors.brandInk }]}>{o.label}</Text>
            </Press>
          );
        })}
      </View>
      {foundGuess && foundVia === foundGuess && !foundTouched ? (
        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.v2Note}>Picked from how you joined.</Text>
      ) : null}
    </View>
  );

  const styleNow = PLAY_STYLES.find((p) => p.value === playStyle);
  // The live card on About you and Your game (round 2): the account as it stands with what is typed here laid
  // over it. Display only: nothing is saved until Continue, which saves exactly as before.
  const draft = useMemo(() => (currentUser ? {
    ...currentUser,
    name,
    location: cardTown,
    profile: { ...currentUser.profile, skillSystem: skillSystem as SkillSystem, rating, startedYear, playStyle, handedness, backhand, preferredSurface: surface },
  } : null), [currentUser, name, cardTown, skillSystem, rating, startedYear, playStyle, handedness, backhand, surface]);
  const liveCard = (game: boolean) => (draft ? (
    <>
      <PlayerCard variant="setup" user={draft} setup={{ rated: ratingValid, years: yearsOk ? typedYears : null, game, roomy: tall }} />
      {/* Dec 23 (owner: "Make it subtle that the bottom bars are where u fill it out not the top card"): one faint line
          under the card says it is a preview, and points down to the boxes. About you only: Your game is a full page already. */}
      {game ? null : <View style={styles.v2CardNote} accessible accessibilityLabel="Your card fills in as you type below">
        <Ionicons name="arrow-down" size={13} color={colors.textFaint} />
        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.v2CardNoteText}>Your card fills in as you type below</Text>
      </View>}
    </>
  ) : null);
  const inviteShown = inviteOpen || !!prefilled || !!inviteCode || !!inviteNote;

  // About you, redrawn: who you are, your rating on one row, years playing, and "Invited by" only when wanted.
  // In parts, since sign-up's own pages (ASK_PAGES) use the last of them.
  const youBlock = (
    <View style={styles.v2You}>
      {/* Name and town as one inset list, each label beside its box (round 2: two boxes with labels over them took about 40pt more). */}
      <View style={styles.v2Inset}>
        <View style={styles.v2FieldRow}>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.v2FieldLabel}>Name</Text>
          <View style={styles.v2FieldBox}>
            <Field row accessibilityLabel="Name" placeholder="Your name" value={name} onChangeText={setName} autoCapitalize="words" maxLength={60} />
          </View>
        </View>
        {hasEmail(name) ? <Text accessibilityLiveRegion="polite" maxFontSizeMultiplier={TextScale.CARD} style={[styles.note, { paddingBottom: spacing.sm }]}>{NAME_NOT_EMAIL}</Text> : null}
        <View style={styles.v2Hairline} />
        <LocationField row value={location} onChange={changeTown} onSettle={() => setCardTown(typedTown.current)} />
      </View>
      {currentUser?.ageGroup === 'teen' ? (
        <View style={[styles.v2Inset, styles.v2PrivRow]}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.privacyTitle}>Private account</Text>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.v2Note}>{currentUser.isPrivate ? 'Only people you approve see your posts.' : 'Anyone can see your posts.'}</Text>
          </View>
          <Toggle value={!!currentUser.isPrivate} onChange={actions.setPrivateAccount} accessibilityLabel="Private account" />
        </View>
      ) : null}
    </View>
  );
  const ratingBlock = (
    <View style={styles.v2Section}>
      <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.v2SmallLabel}>Rating</Text>
      <View style={styles.v2RatingRow}>
        <View style={{ flex: 1 }}>
          <Field accessibilityLabel="Rating" value={ratingText} onChangeText={typeRating} placeholder={skillSystem === 'UTR' ? 'e.g. 6.0' : 'e.g. 3.5'} keyboardType="decimal-pad" selectTextOnFocus />
        </View>
        <View style={styles.v2System}>
          <SegmentedControl<'NTRP' | 'UTR'> calm accessibilityLabel="Rating system" value={skillSystem} onChange={changeSystem} segments={[{ value: 'NTRP', label: 'NTRP' }, { value: 'UTR', label: 'UTR' }]} />
        </View>
      </View>
      <View style={styles.v2NoteRow}>
        <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.v2Note, { flex: 1 }]}>{ratingValid ? band.label : ratingText.trim() ? `Enter ${scale.min.toFixed(1)}–${scale.max.toFixed(1)}` : ''}</Text>
        <Press reach={false} accessibilityRole="button" accessibilityState={{ expanded: levelsOpen }} accessibilityLabel="Not sure of your rating? Pick your level" hitSlop={NOT_SURE_SLOP} style={NOT_SURE_HIT} onPress={() => { haptics.tap(); setLevelsOpen((o) => !o); }}>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.v2NotSure}>{levelsOpen ? 'Close' : 'Not sure?'}</Text>
        </Press>
      </View>
      {/* Dec 22 polish: a shut Collapse still takes the section's 8pt gap, so the two shut ones under "Not sure?"
          left 16pt of air nobody could see the reason for (Years playing sat further down than Rating sat under
          Town). Held together with the gap taken back, each fold carries its own 8 inside it: open, the spacing is
          exactly as before; shut, nothing. */}
      <View style={styles.v2Folds}>
        <Collapse open={proofShown}>
          <View style={styles.v2FoldIn}>
            <RatingProofField value={proofLink} onChangeText={setProofLink} claim={existing?.ratingClaim} system={skillSystem} />
          </View>
        </Collapse>
        <Collapse open={levelsOpen}>
          <View style={styles.v2FoldIn}>
            <View style={[styles.v2Inset, styles.v2Levels]}>
              {levels.map((l, i) => (
                <Row key={l.label} check label={l.label} detail={`${skillSystem} ${l.value.toFixed(1)}`} selected={ratingValid && rating === l.value} first={i === 0} onPress={() => pickLevel(l.value)} />
              ))}
            </View>
          </View>
        </Collapse>
      </View>
    </View>
  );
  const yearsBlock = (
    <View style={styles.v2Section}>
      <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.v2SmallLabel}>Years playing</Text>
      <View style={styles.v2YearsRow}>
        <View style={styles.v2YearBox}>
          <Field accessibilityLabel="How many years have you played?" placeholder="e.g. 5" value={yearsText} onChangeText={typeYears} keyboardType="number-pad" selectTextOnFocus />
        </View>
        <Press accessibilityRole="button" accessibilityState={{ selected: underOne }} accessibilityLabel="Less than 1 year" onPress={pickUnderOne} style={[styles.v2Chip, underOne && styles.v2ChipOn]}>
          <Text maxFontSizeMultiplier={TextScale.TITLE} style={[styles.v2ChipText, underOne && { color: colors.brandInk }]}>Less than 1</Text>
        </Press>
      </View>
      {yearNoteV2 ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.v2Note} accessibilityLiveRegion="polite">{yearNoteV2}</Text> : null}
    </View>
  );
  // Who invited them, once that is saved: on the name's page and under "A friend".
  const invitedRow = asksInviter && inviter?.handle && !inviter.canSet ? (
    <View style={[styles.v2Section, styles.v2InvitedRow]}>
      <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.v2Note} accessibilityLabel={`Invited by @${inviter.handle}`}>Invited by @{inviter.handle}</Text>
      {followOffer ? (
        onePage ? (
          <Pressable accessibilityRole="button" accessibilityLabel={`Follow @${followOffer.handle}`} hitSlop={6} onPress={() => { actions.toggleFollow(followOffer.id); setFollowOffer(null); }} style={({ pressed }) => [styles.askFollow, pressed && { opacity: PRESS_DIM }]}>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.askFollowText}>Follow</Text>
          </Pressable>
        ) : <Button label={`Follow @${followOffer.handle}`} variant="secondary" onPress={() => { actions.toggleFollow(followOffer.id); setFollowOffer(null); }} />
      ) : null}
    </View>
  ) : null;
  const invitedBlock = (
    <>
      {invitedRow ?? (asksInviter && inviter?.canSet ? (
        <View style={styles.v2Section}>
          {inviteShown ? null : (
            <Press reach={false} accessibilityRole="button" accessibilityLabel="Invited by someone?" hitSlop={8} onPress={() => { haptics.tap(); setInviteOpen(true); }} style={[styles.v2InviteLink, INVITE_HIT]}>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.v2QuietLink}>Invited by someone?</Text>
            </Press>
          )}
          <Collapse open={inviteShown}>
            <Field
              inputRef={inviteInput}
              label="Invited by"
              placeholder="Their @username or link"
              value={inviteCode}
              onChangeText={(t) => { setInviteCode(t); setInviteNote(undefined); }}
              autoCapitalize="none"
              autoCorrect={false}
              hint={inviteNote ?? (prefilled && handleFromText(inviteCode) === prefilled ? `Matched from the link you used. Not @${prefilled}? Type who invited you.` : 'Can only be set once.')}
              onSubmitEditing={() => void claimCode()}
            />
          </Collapse>
        </View>
      ) : null)}
    </>
  );
  const aboutV2 = (
    <>
      {liveCard(false)}
      {youBlock}
      {ratingBlock}
      {yearsBlock}
      {/* Round 2 review: the page's spare height goes here, so "Invited by" sits just over Continue with no empty middle (none on an SE). */}
      {asksInviter && (inviter?.handle || inviter?.canSet) ? <View style={styles.v2Spring} /> : null}
      {invitedBlock}
    </>
  );

  // Your game, redrawn: the style as one pop-up row, hand and backhand side by side, the surface, then the optional question.
  const styleBlock = (
    <View style={[styles.v2Inset, styles.v2GameFirst]}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: styleOpen }} accessibilityLabel="Style of play" onPress={() => setStyleOpen((o) => !o)} style={({ pressed }) => [styles.v2StyleRow, pressed && { backgroundColor: colors.surfaceAlt }]}>
        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.v2StyleLabel}>Style</Text>
        <View style={styles.v2StyleValue}>
          {/* None picked yet: said as not set, in the boxes' own placeholder ink, until one is tapped below. */}
          <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.v2StyleNow, !styleNow && styles.notSet]} numberOfLines={1}>{styleNow ? styleNow.label : 'Not set'}</Text>
          <Animated.View style={{ transform: [{ rotate: chevronTurn.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '180deg'] }) }] }}>
            <Ionicons name="chevron-down" size={16} color={colors.textMuted} />
          </Animated.View>
        </View>
      </Pressable>
      <Collapse open={styleOpen}>
        {PLAY_STYLES.filter((p) => p.value !== playStyle).map((p) => (
          <Row key={p.value} check label={p.label} detail={p.detail} selected={false} first={false} onPress={() => { pick(setPlayStyle)(p.value); setStyleOpen(false); }} />
        ))}
      </Collapse>
    </View>
  );
  const handBlock = (
    <View style={[styles.twoCol, styles.v2GameRow]}>
      <View style={{ flex: 1 }}>
        <Group label="Hand">
          <SegmentedControl<Handedness> calm={!narrow} value={handedness ?? null} onChange={pick(setHandedness)} segments={[{ value: 'right', label: 'Right' }, { value: 'left', label: 'Left' }]} />
        </Group>
      </View>
      <View style={{ flex: 1 }}>
        <Group label="Backhand">
          <SegmentedControl<Backhand> calm={!narrow} value={backhand ?? null} onChange={pick(setBackhand)} segments={[{ value: 'two-handed', label: 'Two' }, { value: 'one-handed', label: 'One' }]} />
        </Group>
      </View>
    </View>
  );
  const gameV2 = (
    <>
      {liveCard(true)}
      {styleBlock}
      {handBlock}
      <View style={[styles.v2Section, styles.v2GameRow]}>
        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.groupLabel}>Surface</Text>
        <SegmentedControl<SurfacePreference> calm={!narrow} value={surface ?? null} onChange={pick(setSurface)} segments={SURFACES} />
      </View>
      {FOUND_VIA_STEP === 1 && asksFoundVia ? foundViaBlockV2 : null}
    </>
  );

  const v2Leads = currentUser && notKnownAdult(currentUser) ? V2_TEEN_LEADS : V2_LEADS;
  if (setUpAlready) return <View style={[styles.root, styles.waiting]}><CourtSpinner size={28} /></View>;
  const invitedBy = asksWhoFirst ? (
    <InvitedBy
      // Naming someone lets them skip the two invites at the end (features/three). Said as a plus here, not as a rule, so
      // nobody who came on their own is put off this early.
      lead={Platform.OS !== 'web' ? 'Add their group code, code or @username.' : threeAsks(currentUser) ? 'Add their code or @username. It lets you skip a step later.' : undefined}
      initial={prefilled}
      search={actions.searchInviteCodes}
      preview={actions.previewInviteCode}
      claim={(code) => actions.claimInviteCode(code, true)}
      onDone={(claimed, late) => {
        // A second tap lands on the court coming in: its Continue waits for the move, as after any page.
        movedAt.current = Date.now();
        setWhoAnswered(true);
        if (claimed) {
          setInviter({ id: claimed.id, handle: claimed.handle, canSet: false });
          setInviteNote(undefined);
          // Not followed automatically (an adult and a teen): the Follow button waits under "Invited by".
          if (!claimed.followed) setFollowOffer({ id: claimed.id, handle: claimed.handle });
        } else {
          // "No one invited me": nothing is saved for them on Continue either.
          setInviteCode('');
          setPrefilled(null);
          // Too late to save one, or one is saved already: nothing to come back for.
          if (late) setWhoClosed(true);
        }
      }}
    />
  ) : null;
  if (onePage) {
    const teen = !!currentUser && notKnownAdult(currentUser);
    // By the name just given, on a line of its own from the page after it (left out where it would crowd the map: a very long one, the smallest phones).
    const first = name.trim().split(/\s+/)[0] ?? '';
    const hi = first && first.length <= (windowWidth >= 375 ? 11 : 8) && windowWidth >= 350 ? `Welcome, ${first}.` : '';
    const nameLead = hasEmail(name) ? NAME_NOT_EMAIL : teen ? 'Your friends find you by it.' : 'It’s how other players know you.';
    const words = [
      { title: 'Pick your court', lead: 'The surface you play on most.' },
      { title: 'What’s your name?', lead: nameLead },
      // The town on a map, with its courts, as it is asked for (Dec 25, owner: "push the city more in the sign up to show the map").
      { title: 'Where do you play?', lead: townProblem || (teen ? 'So your courts are close by.' : 'So your courts and players are close by.') },
      { title: 'What’s your level?', lead: '' },
      { title: 'How do you play?', lead: 'All optional. It shows on your profile.' },
    ][beat];
    const page = BEATS[beat];
    const goOn = page === 'game' && (!setupCount || setupCount.index === setupCount.total - 1) ? 'Finish' : 'Continue';
    const typingTurn = townTurn.current;
    // Asked, being typed, or answered: the answer takes the question's place, with what is there to play on under it.
    const townPart = page !== 'town' ? '' : townTyping ? 'typing' : location.trim() ? 'town' : 'ask';
    const placesSaid = townPlaces?.length ? `${townPlaces.length === 1 ? '1 place' : `${townPlaces.length} places`} to play nearby` : mapTown || townPending ? townPlaces || townPlacesFailed ? 'Your map opens here' : 'Finding its courts…' : 'We couldn’t find that town. Check the spelling.';
    const lookAt = (id: string | null) => { haptics.tap(); setPlacePicked((was) => (was === id ? null : id)); };
    if (page === 'about') nameCount.current = setupCount;
    const nameExtras = currentUser?.ageGroup === 'teen' || (asksInviter && (inviter?.canSet || inviter?.handle)) ? (
      <NameExtras headed={currentUser?.ageGroup === 'teen'}>
        {currentUser?.ageGroup === 'teen' ? (
          <View style={styles.askSwitch}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.askLabel}>Private account</Text>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.v2Note}>{currentUser.isPrivate ? 'Only people you approve see your posts.' : 'Anyone can see your posts.'}</Text>
            </View>
            <Toggle value={!!currentUser.isPrivate} onChange={actions.setPrivateAccount} accessibilityLabel="Private account" />
          </View>
        ) : null}
        {invitedBlock}
      </NameExtras>
    ) : null;
    const system = skillSystem === 'UTR' ? 'UTR' as const : 'NTRP' as const;
    const giveRating = (v: number) => { setRating(v); setRatingText(v.toFixed(1)); };
    // The range the exact year saved before is in: that year stays.
    const giveYears = (v: number) => { setYearsText(savedYears !== undefined && yearsRangeOf(savedYears) === v ? String(savedYears) : ''); setYearsRange(v); };
    const gameAnswer = (
      <View>
        <AskRow first label="Hand"><AskWords<Handedness> label="Hand" value={handedness} onChange={pick(setHandedness)} options={[{ value: 'right', label: 'Right' }, { value: 'left', label: 'Left' }]} /></AskRow>
        <AskRow label="Backhand"><AskWords<Backhand> label="Backhand" value={backhand} onChange={pick(setBackhand)} options={[{ value: 'two-handed', label: 'Two hands' }, { value: 'one-handed', label: 'One' }]} /></AskRow>
        <Pressable accessibilityRole="button" accessibilityState={{ expanded: styleOpen }} accessibilityLabel={`Style of play, ${styleNow ? styleNow.label : 'not set'}`} onPress={() => setStyleOpen((o) => !o)} style={({ pressed }) => pressed && { opacity: PRESS_DIM }}>
          <AskRow label="Style">
            <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.askLabel, styleNow ? styles.askPicked : styles.askQuiet]} numberOfLines={1}>{styleNow ? styleNow.label : 'Choose'}</Text>
            <Animated.View style={{ transform: [{ rotate: chevronTurn.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '180deg'] }) }] }}>
              <Ionicons name="chevron-down" size={16} color={colors.textMuted} />
            </Animated.View>
          </AskRow>
        </Pressable>
        <Collapse open={styleOpen}>
          {PLAY_STYLES.map((p) => (
            <Pressable key={p.value} accessibilityRole="radio" accessibilityState={{ selected: p.value === playStyle, checked: p.value === playStyle }} accessibilityLabel={`${p.label}, ${p.detail}`} onPress={() => { pick(setPlayStyle)(p.value); setStyleOpen(false); }} style={({ pressed }) => [styles.askStyle, pressed && { opacity: PRESS_DIM }]}>
              <View style={{ flex: 1 }}>
                <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.askLabel, p.value === playStyle && styles.askPicked]}>{p.label}</Text>
                <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.v2Note}>{p.detail}</Text>
              </View>
              {p.value === playStyle ? <Ionicons name="checkmark" size={20} color={colors.brand} /> : null}
            </Pressable>
          ))}
          <View style={styles.askStylesEnd} />
        </Collapse>
        {asksFoundVia ? (
          <View style={styles.askFound} accessibilityRole="radiogroup" accessibilityLabel="How did you find CourtSide? Optional">
            <View style={styles.foundHead}>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.askLabel}>How did you find CourtSide?</Text>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.optional}>Optional</Text>
            </View>
            <View style={styles.askChips}>
              {FOUND_VIA.map((o) => {
                const on = foundVia === o.value;
                return (
                  <Pressable key={o.value} accessibilityRole="radio" accessibilityState={{ selected: on, checked: on }} accessibilityLabel={o.label} onPress={() => pickFoundVia(o.value)} style={({ pressed }) => [styles.askChip, on && styles.askChipOn, pressed && { opacity: PRESS_DIM }]}>
                    <Text maxFontSizeMultiplier={TextScale.TITLE} style={[styles.askChipText, on && styles.askPicked]}>{o.label}</Text>
                  </Pressable>
                );
              })}
            </View>
            {/* Which friend, or who it was once that is saved. */}
            {foundVia === 'friend' ? invitedRow : null}
            <Collapse open={asksFriend}>
              <FriendPick
                inputRef={friendInput}
                text={friendText}
                onText={(t) => { setFriendText(t); void dropFriend(); setFriendNote(undefined); friendAsked.current = false; }}
                picked={friend}
                onPick={(f) => { setFriend(f); if (!f) void dropFriend(); setFriendNote(undefined); friendAsked.current = false; }}
                note={friendNote}
                button={goOn}
                hint={`Which friend? Type their whole @username.${threeAsks(currentUser) ? ' It lets you skip a step later.' : ''}`}
                busy={claiming}
                search={actions.searchInviteCodes}
                preview={actions.previewInviteCode}
                onSubmit={() => friendInput.current?.blur()}
              />
            </Collapse>
          </View>
        ) : null}
      </View>
    );
    // Hard is picked from the start, as the picture behind shows it (Dec 28, owner: "it starts on hard even though it’s not
    // selected"); Continue is what saves it.
    const courtNow = courtPicked;
    const over = page === 'court' ? (
      <CourtPick count={setupCount} title={words.title} lead={words.lead} options={SURFACES} value={courtNow} onChange={pick(setSurface)} onContinue={() => { if (!surface) setSurface(courtNow); void beatOn(); }} onBack={canReturnToWho ? returnToWho : undefined} swipe={courtSwipe} />
    ) : page === 'level' ? (
      <TapPick
        count={setupCount}
        title={words.title}
        startAt={cameBack.current ? 'years' : 'level'}
        system={system}
        rating={rating}
        picked={ratingValid}
        years={yearsPlaying === undefined ? undefined : yearsRangeOf(yearsPlaying)}
        note={proofShown ? proofLater(skillSystem) : undefined}
        onSystem={changeSystem}
        onRating={giveRating}
        onYears={giveYears}
        onBack={beatBack}
        backRef={levelBack}
        onDone={() => void beatOn()}
      />
    ) : null;
    const asked = over || page === 'about' ? null : (
        <AskPage
          count={setupCount}
          step={page}
          part={townPart}
          hello={townPart === 'town' ? 'Your town' : townPart === 'ask' && hi ? hi : undefined}
          title={townPart === 'town' ? location.trim() : words.title}
          aside={townPart === 'town' ? { label: 'Change', accessibilityLabel: 'Change your town', onPress: openTownTyping } : undefined}
          lead={townPart === 'town' ? placesSaid : townPart === 'typing' ? townProblem || undefined : words.lead}
          // Asked for, never required.
          onSkip={townPart === 'ask' || townPart === 'typing' ? () => { if (townPart === 'typing') leaveTownTyping(); void beatOn(); } : undefined}
          onBack={beat > 0 ? beatBack : undefined}
          // The map starts while the name is at rest over it, or waits for it to have moved off: starting it holds that up for half a second.
          behind={page === 'town' && (nameMove !== 'on' || mapAhead) ? (top, foot) => <TownMap top={top} foot={foot} at={mapTown} zoom={townZoom} near={townNear} places={townPlaces} picked={placePicked} covered={townTyping} picker={townPicker} /> : undefined}
          bleed={townPart === 'town' || townPart === 'ask' ? <TownTaps picker={townPicker} onPick={(i) => { const p = townPlaces?.[i]; if (p) lookAt(p.id); else if (placePicked) lookAt(null); }} /> : undefined}
          foot={(under) => (townPart === 'ask' ? <TownFoot ask={{ finding: townFinding, onLocate: () => void findTown(), onSearch: openTownTyping }} />
            : townPart === 'typing' ? <TownFoot typing={{ ready: !!location.trim(), onDone: doneTownTyping }} />
            : townPart === 'town' ? <TownFoot town={{ waiting: !townPlaces && !townPlacesFailed && (!!mapTown || townPending), rows: (townPlaces ?? []).filter((p) => p.top), room: townRoom, picked: placePicked, onPick: lookAt, onContinue: () => void beatOn() }} />
            : <SetupFooter
              edge={under}
              primary={{ label: goOn, loading: claiming, onPress: () => void beatOn() }}
            />
          )}
        >
          {townPart === 'typing' ? (
              <View>
                <LocationField big openAtOnce value={location} onSettle={() => setCardTown(typedTown.current)} onChange={(next, at) => {
                  // The page has moved on: only the rest of the half name it was left with is still wanted.
                  if (townTurn.current !== typingTurn) { if (at && location && typedTown.current === location) changeTown(next, at); return; }
                  // Typing instead of waiting for where they are: that answer is let go.
                  if (!at && townFinding) { townTurn.current += 1; setTownFinding(false); }
                  setTownProblem(''); setPlacePicked(null); changeTown(next, at); if (at) { townTurn.current += 1; setTownTyping(false); }
                }} />
                {location ? null : (
                  <Pressable accessibilityRole="button" accessibilityLabel="Use my location" accessibilityState={{ busy: townFinding }} onPress={() => void findTown()} style={({ pressed }) => [styles.townHere, pressed && { opacity: PRESS_DIM }]}>
                    {townFinding ? <CourtSpinner size={16} ink={colors.brand} /> : <Ionicons name="navigate" size={16} color={colors.brand} />}
                    <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.askLabel}>{townFinding ? 'Finding your town…' : 'Use my location'}</Text>
                  </Pressable>
                )}
              </View>
            )
            : page === 'town' ? null
            : gameAnswer}
        </AskPage>
    );
    if (page === 'town') townPage.current = asked;
    const naming = page === 'about' || (page === 'town' && nameMove === 'on');
    const plain = over ? null : (
      <>
        {page === 'about' && nameMove === 'back' ? townPage.current : asked}
        {naming ? (
          <NamePage
            key={`name${nameVisit}`}
            court={courtPicked}
            count={nameCount.current ?? setupCount}
            title="What’s your name?"
            lead={nameLead}
            value={name}
            onChange={setName}
            ready={!badName(name) && !claiming}
            busy={claiming}
            rolledFor={nameRolled.current.startsWith(`${courtPicked} `) ? nameRolled.current.slice(courtPicked.length + 1) : ''}
            check={nameCheck}
            onDone={nameDone}
            onGoing={() => { nameHolds.current = false; movedAt.current = Date.now(); }}
            onBack={beatBack}
            coming={nameMove === 'back'}
            leaving={page !== 'about'}
            onMoved={() => setNameMove(null)}
          >
            {nameExtras}
          </NamePage>
        ) : null}
      </>
    );
    // "Who invited you?" is a page over the court like the rest, so it moves off to show the court under it (Dec 28, owner:
    // "The transition from that screen to this is not smooth"; it was laid on top, and gone in one frame).
    // The court waits only where that question may still turn up: not once it is answered, nor for someone signed out.
    return (
      <StepSwipe onBack={swipeBack} edgeOnly={page === 'town'} sideways={page === 'court' && !invitedBy ? courtSwipe : undefined} ground={over && !invitedBy ? DEEP : undefined}>
      <View style={styles.root}>
        <CourtStage surface={courtNow} surfaces={page === 'court' ? SURFACES.map((o) => o.value) : [courtNow]} over={over} page={invitedBy ?? plain} at={invitedBy ? -1 : beat} wait={!inviterKnown && !whoAnswered && !isGuest} returned={whoReturned} />
      </View>
      </StepSwipe>
    );
  }
  return (
    <KeyboardScrollContext.Provider value={Platform.OS === 'web' ? null : keyboard.reveal}>
    <View style={[styles.root, { paddingTop: space.header }]}>
      {/* Setup's faint court wash (round 2), drawn once behind the whole page: it stays still while the steps move over it. */}
      {setupRun && ONBOARDING_V2 ? <Wash height={setupLook.wash.height} strength={setupLook.wash.strength} /> : null}
      <View style={[styles.head, v2 && styles.v2Narrow]}>
        {setupRun ? <View style={v2 ? styles.v2Progress : styles.progress}><SetupProgress count={setupCount} /></View> : ratingOnly || tournamentOnly ? null : (
          <View style={styles.track}>
            <Animated.View style={[styles.fill, { transform: [{ scaleX: progress }] }]} />
          </View>
        )}
        <View style={styles.headRow}>
          <Reanimated.Text key={ratingOnly ? 'rating' : tournamentOnly ? 'tournament' : STEPS[step].title} entering={stepIn} exiting={STEP_OUT} maxFontSizeMultiplier={TextScale.TITLE} style={styles.title}>{ratingOnly ? 'Your rating' : tournamentOnly ? 'Next tournament' : STEPS[step].title}</Reanimated.Text>
          {ratingOnly || tournamentOnly || setupRun ? null : <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.stepLabel}>{position + 1} / {order.length}</Text>}
        </View>
        {v2 && v2Leads[step] ? <Reanimated.Text key={v2Leads[step]} entering={stepIn} exiting={STEP_OUT} maxFontSizeMultiplier={TextScale.CARD} style={styles.v2Lead}>{v2Leads[step]}</Reanimated.Text>
          : ratingOnly ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.lead}>NTRP or UTR, whichever you know. It shows on your profile.</Text>
          : tournamentOnly ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.lead}>Your training plan builds up to it.</Text>
          : STEPS[step].lead ? <Reanimated.Text key={STEPS[step].lead} entering={stepIn} exiting={STEP_OUT} maxFontSizeMultiplier={TextScale.CARD} style={styles.lead}>{STEPS[step].lead}</Reanimated.Text> : null}
      </View>

      {/* A step with a lead line under its title (or without one) moves the page down (or up) smoothly. */}
      <Reanimated.View layout={STEP_GLIDE} style={styles.bodyBox}>
      <ScrollView
        ref={scrollRef}
        onScroll={(e) => { keyboard.onScroll(e); foot.scroll.onScroll(e); }}
        onLayout={foot.scroll.onLayout}
        onContentSizeChange={foot.scroll.onContentSizeChange}
        scrollEventThrottle={16}
        // The rating alone sits right under its title; the setup steps stay centred as before.
        contentContainerStyle={[styles.body, ratingOnly && styles.bodyTop, v2 && styles.v2Body]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'}
        // The number pad has no return key: a drag down the page puts the keys away.
        keyboardDismissMode={Platform.OS === 'android' ? 'on-drag' : Platform.OS === 'ios' ? 'interactive' : undefined}
      >
        <Reanimated.View key={step} entering={stepIn} exiting={STEP_OUT} style={v2 ? styles.v2Step : { gap: spacing.lg }}>
          {v2 && step === 0 ? aboutV2 : v2 && step === 1 ? gameV2 : null}
          {!v2 && step === 0 ? (
            <>
              {ratingOnly ? null : <>
              <Field label="Name" value={name} onChangeText={setName} autoCapitalize="words" maxLength={60} hint={hasEmail(name) ? NAME_NOT_EMAIL : undefined} />
              {/* The box carries its own "Location" label; a second heading over it said the same thing twice. */}
              <LocationField value={location} onChange={(next, at) => { setLocation(next); setCityAt(at); }} />
              {currentUser?.ageGroup === 'teen' ? (
                // Under 18 starts private; the choice is right here, not buried in Settings.
                <View style={styles.privacyRow}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.privacyTitle}>Private account</Text>
                    <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.privacyNote}>{currentUser.isPrivate ? 'Only people you approve can see your posts. Turn off to let anyone see them.' : 'Anyone can see your posts. You can make your account private any time in Settings.'}</Text>
                  </View>
                  <Toggle value={!!currentUser.isPrivate} onChange={actions.setPrivateAccount} accessibilityLabel="Private account" />
                </View>
              ) : null}
              </>}
              <View style={styles.twoCol}>
                <View style={{ flex: 1 }}>
                  <Group label="Rating system">
                    <SegmentedControl<'NTRP' | 'UTR'> calm
                      value={skillSystem}
                      onChange={changeSystem}
                      segments={[{ value: 'NTRP', label: 'NTRP' }, { value: 'UTR', label: 'UTR' }]}
                    />
                  </Group>
                </View>
                <View style={{ width: 120 }}>
                  <Field
                    label="Rating"
                    value={ratingText}
                    onChangeText={typeRating}
                    placeholder={skillSystem === 'UTR' ? 'e.g. 6.0' : 'e.g. 3.5'}
                    keyboardType="decimal-pad"
                    selectTextOnFocus
                  />
                </View>
              </View>
              <View style={styles.noteRow}>
                <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.note, { flex: 1 }]}>{ratingValid ? band.label : ratingText.trim() ? `Enter ${scale.min.toFixed(1)}–${scale.max.toFixed(1)}` : 'Add your rating to continue.'}</Text>
                <Press reach={false} accessibilityRole="button" accessibilityState={{ expanded: levelsOpen }} accessibilityLabel="Not sure of your rating? Pick your level" hitSlop={OLD_NOT_SURE_SLOP} style={OLD_NOT_SURE_HIT} onPress={() => { haptics.tap(); setLevelsOpen((o) => !o); }}>
                  <Text style={styles.notSure}>{levelsOpen ? 'Close' : 'Not sure?'}</Text>
                </Press>
              </View>
              {/* Dec 22 polish: the two shut folds took the step's 16pt gap each (32pt of empty page between "Not sure?" and
                  the years). Held together with the gap taken back, each carries its own 16 inside: open, as before. */}
              <View style={styles.folds}>
                <Collapse open={proofShown}>
                  <View style={styles.foldIn}>
                    <RatingProofField value={proofLink} onChangeText={setProofLink} claim={existing?.ratingClaim} system={skillSystem} />
                  </View>
                </Collapse>
                {/* The levels in plain words, easing open under the rating; one tap fills it in. */}
                <Collapse open={levelsOpen}>
                  <View style={styles.foldIn}>
                    <View style={styles.list}>
                      {levels.map((l, i) => (
                        <Row key={l.label} label={l.label} detail={`${skillSystem} ${l.value.toFixed(1)}`} selected={ratingValid && rating === l.value} first={i === 0} onPress={() => pickLevel(l.value)} />
                      ))}
                    </View>
                  </View>
                </Collapse>
              </View>
              {ratingOnly ? null : <>
              {/* How many years they have played: a number on the number pad, or one tap for less than a year. */}
              <Group label="How many years have you played?">
                <View style={styles.yearsRow}>
                  <View style={styles.yearBox}>
                    <Field
                      accessibilityLabel="How many years have you played?"
                      placeholder="e.g. 5"
                      value={yearsText}
                      onChangeText={typeYears}
                      keyboardType="number-pad"
                      selectTextOnFocus
                    />
                  </View>
                  <Press accessibilityRole="button" accessibilityState={{ selected: underOne }} accessibilityLabel="Less than 1 year" onPress={pickUnderOne} style={[styles.chip, underOne && styles.chipOn]}>
                    <Text maxFontSizeMultiplier={TextScale.TITLE} style={[styles.chipText, underOne && { color: colors.brandInk }]}>Less than 1</Text>
                  </Press>
                </View>
              </Group>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.note} accessibilityLiveRegion="polite">{yearNote}</Text>
              {asksInviter && inviter?.handle && !inviter.canSet ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                  <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.note} accessibilityLabel={`Invited by @${inviter.handle}`}>Invited by @{inviter.handle}</Text>
                  {followOffer ? (
                    <Button label={`Follow @${followOffer.handle}`} variant="secondary" onPress={() => { actions.toggleFollow(followOffer.id); setFollowOffer(null); }} />
                  ) : null}
                </View>
              ) : asksInviter && inviter?.canSet ? (
                <Field
                  label="Invited by?"
                  placeholder="Their @username (or paste their link)"
                  value={inviteCode}
                  onChangeText={(t) => { setInviteCode(t); setInviteNote(undefined); }}
                  autoCapitalize="none"
                  autoCorrect={false}
                  // A handle matched from the link they used: theirs to keep or change, today only.
                  hint={inviteNote ?? (prefilled && handleFromText(inviteCode) === prefilled ? `Matched from the link you used. Not @${prefilled}? Type who invited you.` : 'Optional. Can only be set once.')}
                  onSubmitEditing={() => void claimCode()}
                />
              ) : null}
              </>}
              {FOUND_VIA_STEP === 0 && asksFoundVia && !ratingOnly ? foundViaBlock : null}
            </>
          ) : null}

          {!v2 && step === 1 ? (
            <>
              <Group label="Style of play">
                <View style={styles.list}>
                  <Press accessibilityRole="button" accessibilityState={{ expanded: styleOpen }} accessibilityLabel="Style of play" onPress={() => setStyleOpen((o) => !o)} style={styles.dropdown}>
                    <View style={{ flex: 1 }}>
                      {styleNow ? (
                        <>
                          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.dropdownValue}>{styleNow.label}</Text>
                          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.rowDetail}>{styleNow.detail}</Text>
                        </>
                      ) : <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.dropdownValue, styles.notSet]}>Not set</Text>}
                    </View>
                    {/* Dec 22 polish: the redraw's own chevron icon (as on Your game in setup), in place of a "▾" text glyph. */}
                    <Animated.View style={{ transform: [{ rotate: chevronTurn.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '180deg'] }) }] }}>
                      <Ionicons name="chevron-down" size={16} color={colors.textMuted} />
                    </Animated.View>
                  </Press>
                  {/* The other styles ease open underneath rather than popping in. */}
                  <Collapse open={styleOpen}>
                    {PLAY_STYLES.filter((p) => p.value !== playStyle).map((p) => (
                      <Row key={p.value} label={p.label} detail={p.detail} selected={false} first={false} onPress={() => { pick(setPlayStyle)(p.value); setStyleOpen(false); }} />
                    ))}
                  </Collapse>
                </View>
              </Group>
              <View style={styles.twoCol}>
                <View style={{ flex: 1 }}>
                  <Group label="Hand">
                    <SegmentedControl<Handedness> calm={!narrow} value={handedness ?? null} onChange={pick(setHandedness)} segments={[{ value: 'right', label: 'Right' }, { value: 'left', label: 'Left' }]} />
                  </Group>
                </View>
                <View style={{ flex: narrow ? 1 : 1.3 }}>
                  <Group label="Backhand">
                    <SegmentedControl<Backhand> calm={!narrow} value={backhand ?? null} onChange={pick(setBackhand)} segments={[{ value: 'two-handed', label: 'Two' }, { value: 'one-handed', label: 'One' }]} />
                  </Group>
                </View>
              </View>
              <Group label="Preferred surface">
                <SegmentedControl<SurfacePreference> calm={!narrow} value={surface ?? null} onChange={pick(setSurface)} segments={SURFACES} />
              </Group>
              {FOUND_VIA_STEP === 1 && asksFoundVia ? foundViaBlock : null}
            </>
          ) : null}

          {/* The reassurance sits as the list's own footnote, set the same way as on the Permissions page. */}
          {step === 2 ? <PermissionRows footnote="CourtSide works without these. Allow them anytime in Settings." /> : null}

          {step === 3 ? (
            <>
              <Group label="Fitness">
                <SegmentedControl<FitnessLevel> calm value={fitnessLevel ?? null} onChange={pick(setFitnessLevel)} segments={FITNESS} wrap />
              </Group>
              <Group label="Sessions per week">
                {trackerLine ? <Text style={styles.fixed}>{trackerLine}</Text> : (
                  <SegmentedControl<string> calm
                    value={sessionsPerWeek === undefined ? '' : String(sessionsPerWeek)}
                    onChange={(v) => pick(setSessionsPerWeek)(Number(v))}
                    segments={[1, 2, 3, 4, 5, 6, 7].map((n) => ({ value: String(n), label: String(n) }))}
                  />
                )}
              </Group>
              <Field label="Goal" value={goalOne} onChangeText={setGoalOne} />
              <View style={styles.chips}>
                {GOAL_IDEAS.map((idea) => {
                  const on = goalOne === idea;
                  return (
                    <Press key={idea} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => { haptics.tap(); setGoalOne(on ? '' : idea); }} style={[styles.chip, on && styles.chipOn]}>
                      <Text maxFontSizeMultiplier={TextScale.TITLE} style={[styles.chipText, on && { color: colors.brandInk }]}>{idea}</Text>
                    </Press>
                  );
                })}
              </View>
            </>
          ) : null}

          {step === 4 ? (
            <>
              <Field label={tournamentOnly ? 'Name' : 'Next tournament'} value={tournamentName} onChangeText={setTournamentName} />
              <Group label="Starts in">
                {/* The smaller words: the calm look's own cut "2 months" short in a phone's browser. */}
                <SegmentedControl<string> calm small
                  value={String(tournamentDays)}
                  onChange={(v) => pick(setTournamentDays)(Number(v))}
                  segments={WINDOWS.map((w) => ({ value: String(w.value), label: w.label }))}
                />
              </Group>
              <View style={styles.list}>
                {[
                  ['Base', 'Volume and fundamentals'],
                  ['Sharpen', 'Match patterns in the final month'],
                  ['Taper', 'Reduced load in the final week'],
                ].map(([label, detail], i) => (
                  <View key={label} style={[styles.row, i > 0 && styles.rowBorder]}>
                    <Text style={styles.phaseIndex}>{i + 1}</Text>
                    <View style={{ flex: 1 }}>
                      <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.rowLabel}>{label}</Text>
                      <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.rowDetail}>{detail}</Text>
                    </View>
                  </View>
                ))}
              </View>
            </>
          ) : null}

          {step === 5 ? (
            <>
              <View style={styles.list}>
                {[
                  ['Name', name.trim() || currentUser?.name || ''],
                  ['From', location.trim() || '—'],
                  ['Rating', rated ? `${skillSystem} ${rating.toFixed(1)} · ${band.label}` : 'Not set'],
                  ['Experience', playing ? yearsWords(playing) : 'Not set'],
                  // Style, hand, court and fitness only as picked: one never picked says so, as Experience and Goal do.
                  ['Style', styleNow?.label ?? 'Not set'],
                  ['Hand', handedness && backhand ? `${handedness === 'left' ? 'Left' : 'Right'} · ${backhand === 'one-handed' ? 'one-handed' : 'two-handed'} backhand`
                    : handedness ? (handedness === 'left' ? 'Left' : 'Right')
                    : backhand ? `${backhand === 'one-handed' ? 'One' : 'Two'}-handed backhand` : 'Not set'],
                  ['Surface', SURFACES.find((s) => s.value === surface)?.label ?? 'Not set'],
                  ['Fitness', FITNESS.find((f) => f.value === fitnessLevel)?.label ?? 'Not set'],
                  ['Sessions', trackerLine ?? (sessionsPerWeek === undefined ? 'Not set' : `${sessionsPerWeek} per week`)],
                  // No goal given means none is saved (see profile above), so none is shown.
                  ['Goal', goalOne.trim() || 'Not set'],
                  tournamentName.trim() ? ['Tournament', `${tournamentName.trim()} · ${tournamentDays} days`] : null,
                ].filter((r): r is [string, string] => r !== null).map(([label, value], i) => (
                  <View key={label} style={[styles.row, i > 0 && styles.rowBorder]}>
                    <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.summaryLabel}>{label}</Text>
                    <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.summaryValue}>{value}</Text>
                  </View>
                ))}
              </View>
            </>
          ) : null}
        </Reanimated.View>
        {KEYBOARD_ROOM ? <Reanimated.View pointerEvents="none" style={keyboardRoom} /> : null}
      </ScrollView>
      </Reanimated.View>

      {setupRun ? (
        // Setup's bottom, the same on every setup page: the main button full width, Back as a word under it.
        <SetupFooter
          edge={foot.under}
          primary={{ label: last && (!setupCount || setupCount.index === setupCount.total - 1) ? 'Finish' : 'Continue', disabled: !canContinue && !ratingMissing, dim: ratingMissing, onPress: () => (ratingMissing ? askLevel() : last ? finish() : void next()) }}
          link={position > 0 ? { label: 'Back', onPress: back } : undefined}
        />
      ) : (
      <View style={[styles.footer, { paddingBottom: space.footer }]}>
        <View style={styles.footerLeft}>
          {!firstHere ? <Button label="Back" variant="ghost" onPress={back} />
            : editing ? <Button label="Cancel" variant="ghost" onPress={() => goBack(ratingOnly ? '/edit-profile' : '/profile-details')} /> : null}
        </View>
        <View style={styles.footerRight}>
          {editing ? (
            <>
              {!last ? (
                <Press accessibilityRole="button" accessibilityLabel="Next step" onPress={() => void next()} style={styles.skip}>
                  <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.skipText}>Next</Text>
                </Press>
              ) : null}
              <Button label="Save" disabled={!canContinue && !ratingMissing} dim={ratingMissing} onPress={ratingMissing ? askLevel : finish} />
            </>
          ) : STEPS[step].skip ? (
            <Press accessibilityRole="button" accessibilityLabel="Skip this step" onPress={skipStep} style={styles.skip}>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.skipText}>Skip</Text>
            </Press>
          ) : null}
          {editing ? null : <Button label={last ? 'Finish' : 'Continue'} disabled={!canContinue && !ratingMissing} dim={ratingMissing} onPress={() => (ratingMissing ? askLevel() : last ? finish() : void next())} />}
        </View>
      </View>
      )}
      {/* What scrolls up stops at the status bar, painted like the page behind it. */}
      {v2 ? <StatusShade wash={setupLook.wash} /> : null}
      {invitedBy}
    </View>
    </KeyboardScrollContext.Provider>
  );
}

/* ------------------------------- Pieces --------------------------------- */

function Group({ label, children }: { label: string; children: React.ReactNode }) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <View style={styles.group}>
      <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.groupLabel}>{label}</Text>
      {children}
    </View>
  );
}

function Row({ label, detail, selected, first, onPress, check }: { label: string; detail?: string; selected: boolean; first: boolean; onPress: () => void; /** The redraw: a checkmark on the one picked, as the iPhone's own lists, in place of the radio. */ check?: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={({ pressed }) => [styles.row, check && styles.v2Row, !first && styles.rowBorder, pressed && { backgroundColor: colors.surfaceAlt }]}
    >
      <View style={{ flex: 1, gap: 2 }}>
        <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.rowLabel, selected && { color: colors.text }]}>{label}</Text>
        {detail ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.rowDetail}>{detail}</Text> : null}
      </View>
      {check ? (selected ? <Ionicons name="checkmark" size={20} color={colors.brand} /> : null) : (
        <PickBox style={[styles.radio, selected && styles.radioOn]}>
          <PickMark on={selected}><View style={styles.radioDot} /></PickMark>
        </PickBox>
      )}
    </Pressable>
  );
}

const styleDefinitions = StyleSheet.create({
  privacyRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  privacyTitle: { ...typography.bodyStrong, color: colors.text },
  privacyNote: { ...typography.small, color: colors.textMuted, lineHeight: 19 },
  root: { flex: 1, backgroundColor: colors.bg },
  waiting: { alignItems: 'center', justifyContent: 'center' },
  head: { paddingHorizontal: spacing.xl, gap: spacing.xs, paddingBottom: spacing.sm, maxWidth: 560, width: '100%', alignSelf: 'center' },
  track: { height: 2, backgroundColor: colors.surfaceAlt, marginBottom: spacing.md },
  progress: { marginBottom: spacing.md },
  // Scaled on the native driver (not its width on the JS thread), so it never hitches with the page fade.
  fill: { height: '100%', width: '100%', transformOrigin: 'left', backgroundColor: colors.brand },
  headRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  title: { ...typography.display, color: colors.text },
  stepLabel: { ...typography.small, color: colors.textFaint, fontVariant: ['tabular-nums'] },
  lead: { ...typography.small, color: colors.textMuted },
  // From the top, under its title (Oct 5): centred, a short step left a large empty gap above the form.
  bodyBox: { flex: 1 },
  body: { flexGrow: 1, justifyContent: 'flex-start', paddingHorizontal: spacing.xl, paddingTop: spacing.lg, paddingBottom: spacing.lg, maxWidth: 560, width: '100%', alignSelf: 'center' },
  bodyTop: { justifyContent: 'flex-start', paddingTop: spacing.xl },
  // The rating's two folds on the older steps (see where they are drawn): the step's 16 taken back once, given back inside each.
  folds: { marginTop: -spacing.lg },
  foldIn: { paddingTop: spacing.lg },
  group: { gap: spacing.sm },
  groupLabel: { ...typography.smallStrong, color: colors.textMuted },
  note: { ...typography.small, color: colors.textFaint, lineHeight: 18 },
  noteRow: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.md },
  notSure: { ...typography.smallStrong, color: colors.brand },
  // A number setup does not ask, said as it is (sessions a week from a tracker).
  fixed: { ...typography.body, color: colors.text },
  twoCol: { flexDirection: 'row', gap: spacing.md, alignItems: 'flex-end' },
  // A year is four figures: a short box, not the full width.
  yearBox: { width: 112 },
  yearsRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },

  list: { borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.md, paddingVertical: 13, minHeight: 52 },
  rowBorder: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  rowLabel: { ...typography.body, color: colors.text },
  rowDetail: { ...typography.small, color: colors.textMuted },
  radio: { width: 20, height: 20, borderRadius: 10, borderWidth: 1.5, borderColor: colors.borderStrong, alignItems: 'center', justifyContent: 'center' },
  radioOn: { borderColor: colors.brand },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.brand },
  phaseIndex: { ...typography.smallStrong, color: colors.textFaint, width: 16, fontVariant: ['tabular-nums'] },

  dropdown: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.md, paddingVertical: 13, minHeight: 56 },
  dropdownValue: { ...typography.bodyStrong, color: colors.text },
  // No style picked yet: "Not set" in the placeholder ink the boxes use (Field's placeholderTextColor), not as a value.
  notSet: { ...font('400'), color: colors.textFaint },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  // "How did you find CourtSide?": set apart from the questions above it by a hairline.
  found: { gap: spacing.sm, paddingTop: spacing.lg, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  foundHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: spacing.md },
  optional: { ...typography.small, color: colors.textFaint },
  chip: { paddingHorizontal: spacing.md, paddingVertical: 9, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  chipOn: { backgroundColor: colors.brand, borderColor: colors.brand },
  chipText: { ...typography.smallStrong, color: colors.textMuted },
  summaryLabel: { ...typography.small, color: colors.textFaint, width: 96 },
  summaryValue: { ...typography.small, color: colors.text, flex: 1 },

  footer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    maxWidth: 560,
    width: '100%',
    alignSelf: 'center',
  },
  // Words with no box: they start on the page's own left edge, not the button's padding in from it.
  footerLeft: { marginLeft: -spacing.xl },
  footerRight: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  skip: { paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  skipText: { ...typography.smallStrong, color: colors.textMuted },

  // One question a page (ASK_PAGES).
  townHere: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 52 },
  askSwitch: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 56 },
  askLabel: { ...typography.body, fontSize: 16, lineHeight: 22, color: colors.text },
  askPicked: { ...font('600'), color: colors.text },
  askQuiet: { color: colors.textMuted },
  // The last style keeps clear of the hairline under the open list.
  askStylesEnd: { height: spacing.sm },
  askStyle: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 56, paddingVertical: spacing.sm },
  askFound: { gap: spacing.md, paddingTop: spacing.lg, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  askChips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  askChip: { minHeight: 40, paddingHorizontal: 14, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, justifyContent: 'center' },
  askChipOn: { borderColor: colors.text },
  askChipText: { ...typography.body, lineHeight: 20, color: colors.textMuted },
  askFollow: { minHeight: 36, minWidth: 92, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center', borderRadius: buttonShape.smallRadius, borderWidth: 1, borderColor: colors.borderStrong },
  askFollowText: { ...typography.smallStrong, fontSize: 14, color: colors.text },
  // The sign-up redraw (ONBOARDING_V2), joining only.
  v2Narrow: { maxWidth: 460 },
  // The title 24pt under the bar (the head's own 4pt gap and this).
  v2Progress: { marginBottom: setupLook.titleGap - spacing.xs },
  // The live card 16pt under the lead (the head's own 8 and this).
  v2Body: { maxWidth: 460, paddingTop: spacing.sm },
  v2You: { gap: spacing.md, marginTop: 20 },
  // Round 2 review: the step fills the page, and a spring before "Invited by" takes what is left.
  v2Step: { flexGrow: 1 },
  v2Spring: { flexGrow: 1 },
  // Round 2: 20 between groups (was 24), so the page fills without an empty middle.
  v2Section: { marginTop: 20, gap: spacing.sm },
  v2Lead: { ...setupLook.lead, marginTop: spacing.xs },
  v2FieldRow: { flexDirection: 'row', alignItems: 'center', minHeight: 48, paddingHorizontal: spacing.lg },
  v2FieldLabel: { ...typography.body, color: colors.textMuted, width: 88 },
  v2FieldBox: { flex: 1, minWidth: 0 },
  v2Hairline: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginLeft: spacing.lg },
  v2SmallLabel: { ...typography.small, fontSize: 13, color: colors.textMuted },
  v2NotSure: { ...typography.smallStrong, color: colors.textMuted },
  v2GameFirst: { marginTop: 20 },
  v2GameRow: { marginTop: spacing.lg },
  v2SectionRow: { marginTop: setupLook.sectionGap },
  v2Inset: { ...setupLook.inset },
  v2PrivRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 52, paddingVertical: spacing.md, paddingHorizontal: spacing.lg },
  v2RatingRow: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.md },
  v2System: { width: 140 },
  v2NoteRow: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.md, marginTop: -2 },
  v2Note: { ...typography.small, lineHeight: 18, color: colors.textMuted },
  v2CardNote: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: spacing.sm, paddingHorizontal: spacing.xs },
  v2CardNoteText: { ...typography.small, fontSize: 13, lineHeight: 17, color: colors.textFaint },
  v2Levels: { marginTop: spacing.xs },
  // The rating's two folds (see where they are drawn): the section's gap taken back once, given back inside each fold.
  v2Folds: { marginTop: -spacing.sm },
  v2FoldIn: { paddingTop: spacing.sm },
  v2YearsRow: { flexDirection: 'row', alignItems: 'stretch', gap: spacing.md },
  v2YearBox: { width: 96 },
  v2Chip: { ...setupLook.chip },
  v2ChipOn: { ...setupLook.chipOn },
  v2ChipText: { ...setupLook.chipText, textAlign: 'center' },
  v2InvitedRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  v2InviteLink: { alignSelf: 'flex-start', minHeight: 32, justifyContent: 'center' },
  v2QuietLink: { ...typography.smallStrong, color: colors.textMuted },
  v2Row: { paddingHorizontal: spacing.lg },
  v2StyleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md, minHeight: 52, paddingHorizontal: spacing.lg },
  v2StyleLabel: { ...typography.body, color: colors.textMuted },
  v2StyleValue: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 },
  v2StyleNow: { ...typography.body, ...font('500'), color: colors.text, flexShrink: 1 },
  v2Found: { marginTop: 20, paddingTop: spacing.lg, gap: spacing.sm, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  v2Grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  // Round 2: 32pt chips, three to a row.
  v2GridChip: { flexBasis: '30%', flexGrow: 1, minHeight: 32, paddingHorizontal: spacing.sm, paddingVertical: 4 },
  v2GridText: { fontSize: 14 },
});
