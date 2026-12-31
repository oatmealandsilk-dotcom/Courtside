import { PRESS_DIM } from '@/theme/press';
import React, { memo, useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Animated, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, useWindowDimensions, View, type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent, type ViewStyle } from 'react-native';
import { PaneFade, PickBox } from '@/components/PickEase';
import { router, useLocalSearchParams } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import Ionicons from '@expo/vector-icons/Ionicons';
import Reanimated, { runOnJS, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Defs, Pattern, Rect } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Press } from '@/components/Press';
import { CourtSpinner } from '@/components/CourtSpinner';
import { ShareDensity } from '@/components/share/density';
import { SessionStoryArt, ownGround, storyDesigns, type StoryDesign, type StoryGround } from '@/components/share/SessionStoryArt';
import { ShareActions } from '@/components/share/ShareActions';
import { Button, EmptyState, Screen } from '@/components/ui';
import { postedIndex, sourceOn } from '@/features/activity/recent';
import { useTennisFlags } from '@/features/activity/useTennisFlags';
import { storyFromLog, storyFromPost, type SessionStory } from '@/features/share/sessionStory';
import { canScore } from '@/features/activity/score';
import { AddScore } from '@/components/session/ScoreField';
import { INSTAGRAM_NOTE, STICKER_COPY, exportStory, stageSize, stickerDensity, storyNoteOk, warmStory, type StoryAction, type StoryLook, type StorySticker } from '@/features/share/storyImage';
import { closedWithoutSharing, sharedFromScreen } from '@/features/share/afterPost';
import { mixHex } from '@/features/activity/zones';
import { HOME, goBack } from '@/lib/goBack';
import { wayOn } from '@/lib/wayOn';
import * as haptics from '@/lib/haptics';
import { show as showToast } from '@/lib/toast';
import { setUploadAside, useUploadState } from '@/lib/uploads';
import { useApp } from '@/store/AppContext';
import { ThemeScope, themes, useTheme, useThemedStyles, type ThemeName } from '@/theme/ThemeProvider';
import { colors, font, pageIsDark, radius, spacing, typography, withAlpha } from '@/theme';
import { TextScale } from '@/theme/textScale';
import { corner } from '@/theme/look';
import { useSendToLook } from '@/features/inspo/sendto';
import { SendToRow, useSendTo, type SentTo } from '@/features/inspo/SendToRow';
import { goTo as openPlace } from '@/features/notifications/goTo';

/**
 * Share a session to Instagram, the way Strava does: pictures to swipe between
 * (Photo, Story, Card, Overlay, and Heart rate when the post shares its zones
 * and heart rate; components/share/SessionStoryArt says how each is laid out),
 * then Instagram Stories, Copy, Save or More. Opened
 * with ?post= (one of your posts with a session) or ?session= (a session in
 * your log; when it is on a post, the post's numbers and photo are used).
 * Only your own: anyone else's is not found.
 *
 * The pictures take the room at the top; "Add score" and the buttons sit at
 * the bottom, in thumb's reach, as Strava's do (Oct 5 polish). What a button
 * did (Copied, Saved) is said in a toast, so nothing moves under the finger;
 * Instagram's own steps, when an older iPhone build hands the picture over by
 * the clipboard, stay on a line under the buttons until you change design.
 *
 * Behind a switch that is off (features/share/storyFullLook.ts, Dec 14): Story, after
 * Photo, your photo filling the whole story with the title, the numbers and the
 * heart rate zones straight on it.
 *
 * What is behind the words is one choice for every design (Dec 26, owner: "All of these should be the same showing
 * background and then option to switch it off"), one thing at a time: your photo, with the Photo background switch
 * on and no dot picked, or one of the dots under it, with the switch off: a court's colour (these pictures only,
 * never the app), or Clear, nothing at all, a see-through sticker previewed on a checkerboard. And Send, to someone
 * on CourtSide, since a post's share arrow opens here.
 *
 * And it opens by itself straight after a session's post goes up, Strava's
 * way (?posted=1, Oct 15, owner: "Like strava"; features/share/afterPost.ts):
 * then it is "Share your session", with a quiet line saying the post is up
 * (or still going up) and Done, back to the feed, in place of the back arrow.
 * Everything else is as ever.
 *
 * Each picture is drawn twice: small to look at, and once more out of sight
 * at exactly 1080 × 1920 pixels, which is the one photographed (storyImage.ts).
 */
/** Room above and below the preview for its shadow, which the swiping row would otherwise cut off. */
const SHADOW_ROOM = 16;
/** Space between the designs as they sit side by side. */
const CARD_GAP = 14;
/** On a computer the row ends inside the window, not at its edge: the cards beside it fade out there rather than being cut. */
const EDGE_FADE = { maskImage: 'linear-gradient(to right, transparent, #000 56px, #000 calc(100% - 56px), transparent)' } as ViewStyle;
/** A browser too short for the pictures: the strip over the buttons scrolls, starting at its top. */
const SCROLLS = { overflowY: 'auto', justifyContent: 'flex-start' } as ViewStyle;
const WHOLE: ViewStyle = { flexShrink: 0 };
/** How long after Send the share buttons in its place ignore a tap: a double tap's second (app/user/[id]'s guard). */
const SEND_GUARD_MS = 400;
/** What the page keeps for everything but the pictures: the title, the designs' names, the Photo background switch, the colour dots, Add score and the buttons. */
const CHROME_H = 464;
/** Straight after posting, the quiet line under the title and its gap: the pictures give up that much. */
const POSTED_LINE = 20;
/**
 * Round 2 "Send to" row (features/inspo/sendto.ts, off). Its heading, faces and names (about 116 points) fit in the
 * room the page already keeps spare around the pictures, so the pictures keep their size and only move up, as in
 * the picture, but for SENDTO_ROOM, a little air between the names and the buttons. Add score (a session with no
 * score yet) takes most of that spare room, so then the pictures give up SENDTO_WITH_SCORE instead; and the row's
 * words, when the phone's text is turned up, what they grow by.
 */
const SENDTO_ROOM = 16;
const SENDTO_WITH_SCORE = 48;
const SENDTO_WORDS_H = 36;
/** With the Send to row, the smallest the pictures get on a short window (9:16, as ever). */
const SENDTO_CARD_MIN = 100;
/** The size every design is drawn at, on screen as in the shared picture. */
const ART = stageSize();
/** One side of a square of the see-through checkerboard, in points: small, so it reads as a calm texture. */
const CHECK = 6;

/** Down to the foot of the "Change photo" chip, from the picture's top. */
const CHIP_H = 30;

/** Six designs' names at their normal size, without the space between them: what they need to stay on one line (Story). */
const SIX_NAMES_W = 262;

/** What is behind the words: your photo (the switch), or a dot: a court's colour, or Clear, nothing at all. */
type Paint = ThemeName | 'clear' | 'photo';

/**
 * The dots under the pictures (Oct 15, owner: "do the color changing for the
 * cards"): Clear first (owner, the same night: "make clear also a dot, and
 * make it the first one"), then one per court, named for its city, never the
 * tournament (trademarks). Clean only when it is the court you use. None is
 * picked while the photo is behind the words, one always is when it is not
 * (Dec 26, owner).
 */
const PAINTS: { name: Exclude<Paint, 'photo'>; label: string }[] = [
  { name: 'clear', label: 'Clear' },
  { name: 'default', label: 'Light' },
  { name: 'night', label: 'Dark' },
  { name: 'ao', label: 'Melbourne' },
  { name: 'roland-garros', label: 'Paris' },
  { name: 'wimbledon', label: 'London' },
  { name: 'us-open', label: 'New York' },
];

/**
 * How Instagram's story editor gets a design: with a background, as the whole
 * story; under the Clear dot, as a sticker over two colours. The words are
 * white then, so they go over the court's darkest colour, faintly tinted with
 * the court at the top (Oct 4 audit): on brand-to-page they faded into the
 * cream at the bottom on the default court. Darkest rather than a deepened
 * court colour, because the CourtSide mark is in the brand colour, the court's
 * own hue: on deep green it all but vanished; here white reads at 12:1 or
 * better. Read when tapped, so a court changed meanwhile is used.
 */
function storyLook(design: StoryDesign, ground: StoryGround, court: ThemeName): StoryLook {
  if (ground === 'none') {
    const deep = (pageIsDark() ? colors.bg : colors.text).slice(0, 7);
    return { sticker: true, top: mixHex(deep, colors.court.slice(0, 7), 0.15), bottom: deep };
  }
  const c = themes[court];
  // CourtSide's own: the card's ground, never a green strip above and below it.
  if (ownGround(court)) return { sticker: design === 'sticker', top: c.cardFill.slice(0, 7), bottom: c.cardFill.slice(0, 7) };
  return { sticker: design === 'sticker', top: c.brand.slice(0, 7), bottom: (design === 'overlay' || design === 'heart' ? c.brand : c.bg).slice(0, 7) };
}

/**
 * What a see-through design is previewed on: the checkerboard that means
 * "see-through" everywhere (Oct 15, owner: "the options should be transparent
 * background not with the photo in the back"), so nobody wonders whether the
 * photo goes too. Two dark greys, so the white numbers and the green mark read
 * on it. One drawn tile of four squares, repeated: cheap at any size.
 */
function Checker({ check = CHECK, light = false }: { check?: number; light?: boolean }) {
  const id = `check${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  // `light`: white and pale grey, the see-through sign everyone knows, for the small Clear dot.
  const square = light ? withAlpha(colors.checkerAlt, 0.28) : colors.checkerAlt;
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: light ? colors.onMedia : colors.checker }]}>
      <Svg width="100%" height="100%">
        <Defs>
          <Pattern id={id} width={check * 2} height={check * 2} patternUnits="userSpaceOnUse">
            <Rect x={0} y={0} width={check} height={check} fill={square} />
            <Rect x={check} y={check} width={check} height={check} fill={square} />
          </Pattern>
        </Defs>
        <Rect x={0} y={0} width="100%" height="100%" fill={`url(#${id})`} />
      </Svg>
    </View>
  );
}

/** How long a card takes to cross from one background to the next. */
const CROSS_MS = 170;

/**
 * One look of a card. A colour, Clear or the photo picked crosses over instead of swapping in one frame: the look it had
 * stays as it was drawn, over the new one, and fades away (`leaving`).
 */
function CardLook({ leaving, onGone, children }: { leaving: boolean; onGone: () => void; children: React.ReactNode }) {
  const shown = useSharedValue(1);
  const gone = useRef(onGone);
  gone.current = onGone;
  const end = useCallback(() => gone.current(), []);
  useEffect(() => {
    if (leaving) shown.value = withTiming(0, { duration: CROSS_MS }, (done) => { if (done) runOnJS(end)(); });
  }, [leaving, shown, end]);
  const fade = useAnimatedStyle(() => ({ opacity: shown.value }));
  return (
    <Reanimated.View pointerEvents={leaving ? 'none' : 'auto'} aria-hidden={leaving || undefined} accessibilityElementsHidden={leaving} importantForAccessibility={leaving ? 'no-hide-descendants' : 'auto'} style={[StyleSheet.absoluteFill, fade]}>
      {children}
    </Reanimated.View>
  );
}

/**
 * One design's card in the row: the picture, its checkerboard when see-through, and
 * "Choose a photo" when it has the photo behind it. On its own and memoised, so the row crossing halfway to the next design
 * (which changes the one showing) does not redraw every card while the swipe is still moving.
 */
const DesignCard = memo(function DesignCard({ design, label, court, story, cardW, cardH, photo, crop, blockedIds, ground, crosses, onChoosePhoto, onFrame }: {
  design: StoryDesign; label: string; court: ThemeName; story: SessionStory; cardW: number; cardH: number;
  photo: React.ComponentProps<typeof SessionStoryArt>['photo']; crop: React.ComponentProps<typeof SessionStoryArt>['crop']; blockedIds: string[]; ground: StoryGround;
  /** Whether this card is in view just now, so worth crossing over (read as the background changes, so a swipe never redraws it). */
  crosses: (design: StoryDesign) => boolean;
  onChoosePhoto: () => void;
  /** The card as it is on screen, checkerboard and all: the share sheet's little preview (storyImage). */
  onFrame: (design: StoryDesign, view: View | null) => void;
}) {
  const styles = useThemedStyles(styleDefinitions);
  // The words start 12% down (SessionStoryArt): on a small picture the chip is its icon alone, clear of them.
  const roomy = cardH * 0.12 >= CHIP_H;
  // The background it has, and the one it had, still over it while that fades.
  const [looks, setLooks] = useState<{ n: number; court: ThemeName; ground: StoryGround }[]>([{ n: 0, court, ground }]);
  const now = looks[0];
  if (now.court !== court || now.ground !== ground) setLooks([{ n: now.n + 1, court, ground }, ...(crosses(design) ? [now] : [])]);
  return (
    <View ref={(v) => { onFrame(design, v); }} collapsable={false} style={[styles.frame, { width: cardW, height: cardH }]} accessible accessibilityLabel={`${label} design`}>
      {looks.map((look, i) => (
        <CardLook key={look.n} leaving={i > 0} onGone={() => setLooks((all) => all.filter((l) => l.n !== look.n))}>
          {look.ground === 'none' ? <Checker /> : null}
          <ThemeScope theme={look.court}>
            {/* A true miniature: drawn at the size it is shared at, then shrunk whole. Drawn small instead, its words held at
                their least size, so the names were cut ("Alex Ri…") and lines ran into each other as the shared picture's don't. */}
            <View style={{ width: ART.width, height: ART.height, transformOrigin: 'top left', transform: [{ scale: cardW / ART.width }] }}>
              <SessionStoryArt design={design} story={story} width={ART.width} photo={photo} crop={crop} hidden={blockedIds} ground={look.ground} />
            </View>
          </ThemeScope>
          {look.ground === 'photo' ? (
            <Pressable accessibilityRole="button" accessibilityLabel={photo ? 'Change photo' : 'Choose a photo'} onPress={onChoosePhoto} style={({ pressed }) => [styles.photoButton, !roomy && styles.photoButtonSmall, pressed && styles.pressed]}>
              <View style={[styles.photoChip, !roomy && styles.photoChipSmall]}>
                <Ionicons name="image-outline" size={roomy ? 14 : 12} color={colors.onMedia} />
                {roomy ? <Text maxFontSizeMultiplier={1} style={styles.photoButtonText}>{photo ? 'Change photo' : 'Choose a photo'}</Text> : null}
              </View>
            </Pressable>
          ) : null}
        </CardLook>
      ))}
    </View>
  );
});

export default function ShareSession() {
  const styles = useThemedStyles(styleDefinitions);
  const insets = useSafeAreaInsets();
  const { post: postParam, session: sessionParam, posted: postedParam } = useLocalSearchParams<{ post?: string; session?: string; posted?: string }>();
  const { posts, sessions, detectedActivities, currentUser, currentUserId, blockedIds, ready, actions } = useApp();
  // Opened by itself straight after posting (see above): "Share your session", with Done.
  const posted = postedParam === '1' && !!postParam;
  // Round 2 (off): a "Send to" row of faces under the colour dots in place of the Send circle.
  const sendToLook = useSendToLook();
  const flags = useTennisFlags();
  const { theme } = useTheme();
  // What is behind the words, the same for every design as you swipe: your photo to start with, or a dot's
  // colour or nothing. One value, so the switch and the dots always agree. Only these pictures change, never the app.
  const [paint, setPaint] = useState<Paint>('photo');
  const paints = theme === 'clean' ? [...PAINTS, { name: 'clean' as const, label: 'Clean' }] : PAINTS;
  const ground: StoryGround = paint === 'photo' ? 'photo' : paint === 'clear' ? 'none' : 'color';
  const court: ThemeName = paint === 'photo' || paint === 'clear' ? theme : paint;

  const liveStory = useMemo((): SessionStory | null => {
    const me = currentUser ?? undefined;
    let post = postParam ? posts.find((p) => p.id === postParam && p.authorId === currentUserId) : undefined;
    // Straight after posting, one whose photo or clip is still going up is in nobody's list yet: drawn from
    // what is going up (its picture still on this phone), so the screen never waits for the upload.
    if (!post && posted && postParam) {
      const going = actions.outgoingPost(postParam);
      if (going?.authorId === currentUserId) post = going;
    }
    const log = sessionParam ? sessions.find((s) => s.id === sessionParam && s.userId === currentUserId) : undefined;
    // A session already on a post shares as the post shows it: its numbers, its photo.
    if (!post && log) {
      const index = postedIndex(posts, currentUserId);
      const id = (log.activityId ? index.get(`a:${log.activityId}`) : undefined) ?? index.get(`s:${log.id}`);
      post = id ? posts.find((p) => p.id === id) : undefined;
    }
    if (post?.session) return storyFromPost(post, me);
    if (log) {
      const found = log.activityId ? detectedActivities.find((a) => a.id === log.activityId) : undefined;
      return storyFromLog(log, me, found && sourceOn(found, flags) ? found : undefined);
    }
    return null;
  }, [postParam, sessionParam, posts, sessions, detectedActivities, currentUser, currentUserId, flags, posted, actions]);
  // Posted, then gone (a photo or clip that didn't go up after all): the pictures stay as last drawn, the session still yours to share.
  const lastDrawn = useRef<SessionStory | null>(null);
  if (posted && liveStory) lastDrawn.current = liveStory;
  const story = liveStory ?? (posted ? lastDrawn.current : null);
  const postGone = posted && !liveStory && !!story;
  const sendTo = useSendTo(story, sendToLook && !postGone);
  const sendToRow = sendTo.available;
  const sendPicked = sendToRow && sendTo.selected.length > 0;
  // When Send last sent (the share buttons take its place at once).
  const sentAt = useRef(0);
  // Straight after posting, who it was last sent to, said under the title ("Posted. Sent to June ✓") instead of a note
  // over the top of the page, which sat on Done (Dec 15 sweep loop, #2). A tap on it opens the chat, as the note's did.
  const [sentTo, setSentTo] = useState<SentTo | null>(null);
  // The buttons' own height, kept by Send when it takes their place, so the pictures never jump.
  const [actionsH, setActionsH] = useState(0);
  // How its upload is going, if it has one, said in the line under the title (the strip stands aside meanwhile, below).
  const upload = useUploadState(posted ? postParam : undefined);

  const { height: windowH, width: windowW, fontScale } = useWindowDimensions();
  // The score is the session's own, saved in your log and drawn by the designs themselves (Oct 6, owner:
  // "practices can have scores too"): no Score box here. A tennis session of yours with none yet offers
  // a quiet "Add score", which opens its edit with the score ready to type, then comes back here.
  const logId = sessionParam ?? story?.session.sessionId;
  const log = logId ? sessions.find((s) => s.id === logId && s.userId === currentUserId) : undefined;
  const addScore = log && canScore(log.kind) && !log.fromSessionId && !log.sets?.length && !story?.session.sets?.length ? log.id : undefined;
  const [pageW, setPageW] = useState(0);
  // Narrow enough that the designs either side peek in, the way Strava's share screen shows there is more to swipe (Oct 5, owner).
  const sendToRoom = sendToRow ? (addScore ? SENDTO_WITH_SCORE : SENDTO_ROOM) + Math.ceil(SENDTO_WORDS_H * Math.max(0, Math.min(fontScale || 1, TextScale.CARD) - 1)) : 0;
  const chrome = CHROME_H + (posted ? POSTED_LINE : 0) + sendToRoom;
  // Until the page has been measured, the window's width stands in (the page is the window's width on a phone), so the
  // first frame already holds the cards' room and nothing under them moves when they arrive.
  // With the Send to row, a short window (a laptop, a phone's browser with its bars, big text) has less room above the
  // controls than the floor of 150 counted on: the pictures fit the room measured for them (the strip's height less the
  // designs' names, the colour dots and the row) rather than overflow the strip and be cut off, down to SENDTO_CARD_MIN.
  const [topH, setTopH] = useState(0);
  const [around, setAround] = useState<{ names?: number; see?: number; paints?: number; row?: number }>({});
  const aroundOf = (k: 'names' | 'see' | 'paints' | 'row') => (e: LayoutChangeEvent) => {
    const h = Math.round(e.nativeEvent.layout.height);
    setAround((was) => (was[k] === h ? was : { ...was, [k]: h }));
  };
  const fitW = sendToRow && topH && around.names !== undefined && around.see !== undefined && around.paints !== undefined && around.row !== undefined
    // The strip's three gaps, less the dots' and the row's pull up (styles.paints, styles.sendTo).
    ? ((topH - around.names - around.see - around.paints - around.row - (spacing.md * 3 - spacing.sm - (spacing.md - spacing.sm)) - SHADOW_ROOM * 2) * 9) / 16
    : Infinity;
  const cardW = Math.floor(Math.max(sendToRow ? SENDTO_CARD_MIN : 150, Math.min(290, (pageW || windowW) - 96, ((windowH - chrome - insets.top - insets.bottom) * 9) / 16, fitW)));
  const cardH = Math.round((cardW * 16) / 9);
  // Smaller than that they would say nothing: in a browser too short for them (a small iPhone's, a phone on its side)
  // the strip scrolls instead of cutting the pictures in half. An app always has the room.
  const scrolls = Platform.OS === 'web' && fitW < cardW;
  const step = cardW + CARD_GAP;
  const sidePad = Math.max(0, (pageW - cardW) / 2 - CARD_GAP / 2);
  const scrollX = useRef(new Animated.Value(0)).current;

  const [picked, setPicked] = useState<string | undefined>();
  // Straight after posting, the picture first drawn stays: a photo still going up is the copy on this phone,
  // and it never blinks out while the hosted one loads once the post has landed.
  const heldPhoto = useRef<string | undefined>(undefined);
  if (posted && !heldPhoto.current && story?.photo) heldPhoto.current = story.photo;
  const photo = picked ?? heldPhoto.current ?? story?.photo;
  const crop = picked ? undefined : story?.crop;
  // The four designs, and Heart rate after them when the post shares its zones and heart rate (storyDesigns).
  const designs = useMemo(() => storyDesigns(story), [story]);
  // Each card's ease as you swipe (full size in the middle, its neighbours a touch smaller and quieter), made once per row.
  const looks = useMemo(() => designs.map((_, i) => {
    const range = [(i - 1) * step, i * step, (i + 1) * step];
    return {
      opacity: scrollX.interpolate({ inputRange: range, outputRange: [0.55, 1, 0.55], extrapolate: 'clamp' }),
      transform: [{ scale: scrollX.interpolate({ inputRange: range, outputRange: [0.92, 1, 0.92], extrapolate: 'clamp' }) }],
    };
  }), [step, designs.length]); // eslint-disable-line react-hooks/exhaustive-deps
  // Photo's "Choose a photo", the same function every render (the cards are memoised), always running the latest.
  const choosePhotoRef = useRef<() => Promise<void>>(async () => {});
  const onChoosePhoto = useCallback(() => { void choosePhotoRef.current(); }, []);
  const frames = useRef<Partial<Record<StoryDesign, View | null>>>({});
  const onFrame = useCallback((d: StoryDesign, v: View | null) => { frames.current[d] = v; }, []);
  const [index, setIndex] = useState<number | null>(null);
  const shownIndex = Math.min(index ?? (story?.photo ? 0 : designs.findIndex((d) => d.key === 'card')), designs.length - 1);
  const design: StoryDesign = designs[shownIndex].key;
  // The card in the middle and the two peeking in beside it.
  const inView = useRef<StoryDesign[]>([]);
  inView.current = designs.slice(Math.max(0, shownIndex - 1), shownIndex + 2).map((d) => d.key);
  const crosses = useCallback((d: StoryDesign) => inView.current.includes(d), []);

  // With Story there are six names: on a narrow phone, or with the phone's text turned up, they sit closer and
  // grow less so all six stay on the one line. The five of today are as they were.
  const six = designs.length > 5;
  const namesPad = six ? Math.max(4, Math.min(spacing.sm, (pageW - 8 - SIX_NAMES_W * Math.min(TextScale.CARD, fontScale)) / 12)) : spacing.sm;
  const namesScale = six ? Math.max(1, Math.min(TextScale.CARD, (pageW - 8 - 48) / SIX_NAMES_W)) : TextScale.CARD;

  const pager = useRef<ScrollView>(null);
  const placed = useRef(false);
  useEffect(() => {
    if (!pageW || placed.current || !story) return;
    placed.current = true;
    pager.current?.scrollTo({ x: shownIndex * step, y: 0, animated: false });
  }, [pageW, story, shownIndex, step]);
  // A tap on a name glides the row there; the designs it passes on the way are not the one picked,
  // so the dot stays on the tapped name instead of flickering across the ones between (Oct 17, owner:
  // "the animation is weird ... it flickers between the two options"). A finger on the row takes over.
  const heading = useRef<number | null>(null);
  const headingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (headingTimer.current) clearTimeout(headingTimer.current); }, []);
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (!pageW) return;
    const x = e.nativeEvent.contentOffset.x;
    const i = Math.max(0, Math.min(designs.length - 1, Math.round(x / step)));
    if (heading.current !== null) {
      if (i === heading.current && Math.abs(x - i * step) < 2) heading.current = null;
      return;
    }
    if (i !== shownIndex) setIndex(i);
  };
  const goTo = (i: number) => {
    heading.current = i;
    if (headingTimer.current) clearTimeout(headingTimer.current);
    // In case the row never quite reports arriving: from then on the row's own position decides again.
    headingTimer.current = setTimeout(() => { heading.current = null; }, 700);
    setIndex(i);
    pager.current?.scrollTo({ x: i * step, y: 0, animated: true });
  };

  // The out-of-sight copy that is photographed, and whether its photo has drawn.
  const stage = useRef<View>(null);
  const size = stageSize();
  const [loaded, setLoaded] = useState<{ uri: string; design: StoryDesign; ok: boolean } | null>(null);
  // Per design: each draws the photo anew, so one's being in does not mean the other's is.
  const photoState = photo ? (loaded?.uri === photo && loaded.design === design ? (loaded.ok ? 'ready' : 'failed') : 'loading') : 'none';
  const waitFor = useRef(photoState);
  waitFor.current = photoState;
  // With the photo off the picture, it is drawn anew when it comes back: wait for it again then.
  const photoShown = ground === 'photo';
  useEffect(() => { if (!photoShown) setLoaded(null); }, [photoShown]);
  useEffect(() => { warmStory(); }, []);

  // A see-through design's sticker, sharper (Oct 16, owner: "the courtside overlays are kinda blurry, pixelated,
  // make it super high quality"; storyImage.ts). It is still the whole story, framed exactly as today's, so
  // Instagram drops it in at today's size and spot (Oct 17); only it has `density` times the pixels, so it stays
  // sharp when pinched bigger. On a phone the story is drawn once more, out of sight and `density` times bigger,
  // only while it is photographed, then let go, so an older iPhone never keeps a big picture about; a browser
  // draws the hidden copy above at a finer scale.
  const bigStage = useRef<View>(null);
  const density = stickerDensity(design === 'card');
  const big = { width: size.width * density, height: size.height * density };
  const [bigCopy, setBigCopy] = useState(false);
  const bigLaidOut = useRef<(() => void) | null>(null);
  const drawBigCopy = async (): Promise<View | null> => {
    if (!STICKER_COPY) return stage.current;
    await new Promise<void>((resolve) => {
      const timer = setTimeout(resolve, 2000);
      bigLaidOut.current = () => { clearTimeout(timer); resolve(); };
      setBigCopy(true);
    });
    bigLaidOut.current = null;
    // Laid out, then drawn: two frames.
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    return bigStage.current;
  };

  // Straight after posting, the post's upload is said in the line under the title, not on the strip across
  // the top, which would sit over the title and Done (a failure still shows there). Back on it once closed.
  useEffect(() => {
    if (!posted || !postParam) return undefined;
    setUploadAside(postParam, true);
    return () => setUploadAside(postParam, false);
  }, [posted, postParam]);
  // Strava's way without the nag (afterPost.ts): closed straight after posting without sharing counts toward
  // it no longer opening by itself; anything shared from here, however it was opened, starts the count again.
  const shared = useRef(false);
  const noteShared = () => {
    shared.current = true;
    if (currentUserId) sharedFromScreen(currentUserId);
  };
  useEffect(() => {
    if (!posted || !currentUserId) return undefined;
    const me = currentUserId;
    return () => { if (!shared.current && lastDrawn.current) closedWithoutSharing(me); };
  }, [posted, currentUserId]);

  const [busy, setBusy] = useState<StoryAction | null>(null);
  // Instagram's steps (INSTAGRAM_NOTE), kept under the buttons for when you come back from Instagram;
  // gone once you pick another design or tap again.
  const [steps, setSteps] = useState<string | null>(null);
  useEffect(() => { setSteps(null); }, [design]);
  const run = async (action: StoryAction) => {
    if (busy) return;
    noteShared();
    setBusy(action);
    setSteps(null);
    try {
      // The photo has to have drawn in the hidden copy first: a few seconds at most.
      if (photoShown) {
        for (let t = 0; t < 50 && waitFor.current === 'loading'; t += 1) await new Promise((r) => setTimeout(r, 100));
      }
      // A see-through design goes into a story as a sticker: the whole story, sharper (Oct 16, see drawBigCopy).
      const look = storyLook(design, ground, court);
      const sticker: StorySticker | undefined = look.sticker && (action === 'copy' || action === 'instagram') ? { view: await drawBigCopy(), density } : undefined;
      // Your invite link goes along as words (Copy, More), never on the picture: Strava's way (Oct 5).
      const said = await exportStory(stage.current, action, 'My session on CourtSide', look, story?.invite, sticker, frames.current[design]);
      if (!said) haptics.commit();
      else if (said === INSTAGRAM_NOTE) { haptics.commit(); setSteps(said); }
      else if (storyNoteOk(said)) { haptics.commit(); showToast({ title: said, icon: 'checkmark-circle-outline', long: said.length > 40 }); }
      else showToast({ title: 'That didn’t work', body: said, icon: 'alert-circle-outline', long: true });
    } catch (error) {
      showToast({ title: 'That didn’t work', body: error instanceof Error && error.message ? error.message : 'The picture couldn’t be made. Try again.', icon: 'alert-circle-outline', long: true });
    } finally {
      setBigCopy(false);
      setBusy(null);
    }
  };

  const choosePhoto = async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.9, exif: false });
      if (result.canceled || !result.assets[0]) return;
      setPicked(result.assets[0].uri);
      // A photo picked is a photo wanted behind it.
      setPaint('photo');
    } catch {
      showToast({ title: 'Your photos couldn’t be opened', icon: 'alert-circle-outline' });
    }
  };
  choosePhotoRef.current = choosePhoto;

  // Straight after posting: Done, in place of the back arrow, back to the feed the post landed on (the feed
  // itself when this was the first page opened, a browser reloaded on it). Otherwise the way back, as ever.
  const doneButton = (
    <Pressable accessibilityRole="button" accessibilityLabel="Done" hitSlop={{ top: 9, bottom: 9, left: 10, right: 10 }} onPress={() => goBack(HOME)} style={({ pressed }) => [styles.done, pressed && styles.pressed]}>
      <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.doneText}>Done</Text>
    </Pressable>
  );
  const header = posted ? { title: 'Share your session', right: doneButton } : { title: 'Share', onBack: () => goBack('/your-sessions') };
  // Under the title: the post is up (or still going up, or didn't go up after all), and the ask.
  // Sent from here: "Posted." and who got it, in green with a tick.
  const postedLine = !posted ? undefined
    : postGone ? 'Your post didn’t go up.'
    : sentTo ? <>Posted. <Text accessibilityRole="link" onPress={() => openPlace(sentTo.href())} style={styles.sent}>{sentTo.to ? `Sent to ${sentTo.to}` : 'Sent'} ✓</Text></>
    : upload === 'uploading' ? 'Posting… Add it to your story?'
    : 'Posted. Add it to your story?';

  if (!story) {
    return (
      <Screen {...header} compactTitle bar={false}>
        {/* Opened from a link while the app is still loading: wait for it before saying it is gone. */}
        {!ready ? <View style={styles.wait}><CourtSpinner size={28} /></View> : (
          <EmptyState icon="image-outline" title="This session isn’t available" body="It may have been deleted, or it isn’t yours to share." action={wayOn.seeSessions} />
        )}
      </Screen>
    );
  }

  return (
    <View style={styles.root}>
      {/* The copy that is photographed: full size, out of sight under the page. */}
      <View pointerEvents="none" aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[styles.stage, size]}>
        <View ref={stage} collapsable={false} style={size}>
          <ThemeScope theme={court}>
            <SessionStoryArt design={design} story={story} width={size.width} photo={photo} crop={crop} hidden={blockedIds} ground={ground} onPhotoLoad={(ok) => { if (photo) setLoaded((was) => (was?.uri === photo && was.design === design && was.ok === ok ? was : { uri: photo, design, ok })); }} />
          </ThemeScope>
        </View>
      </View>
      {/* A phone's sticker: the same story, `density` times bigger, drawn only while it is photographed (drawBigCopy). */}
      {bigCopy ? (
        <View pointerEvents="none" aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[styles.stage, big]} onLayout={() => bigLaidOut.current?.()}>
          <View ref={bigStage} collapsable={false} style={big}>
            <ShareDensity.Provider value={density}>
              <ThemeScope theme={court}>
                <SessionStoryArt design={design} story={story} width={big.width} hidden={blockedIds} ground={ground} />
              </ThemeScope>
            </ShareDensity.Provider>
          </View>
        </View>
      ) : null}
      <View style={styles.page}>
        <Screen {...header} subtitle={postedLine} compactTitle bar={false} padded={false} scroll={false}>
          <View style={styles.body}>
            {/* The pictures, centred in all the room above the controls. */}
            <View style={[styles.top, scrolls && SCROLLS]} onLayout={(e) => { setPageW(Math.round(e.nativeEvent.layout.width)); setTopH(Math.round(e.nativeEvent.layout.height)); }}>
              {pageW ? (
                <Animated.ScrollView
                  ref={pager as never}
                  horizontal
                  snapToInterval={step}
                  decelerationRate="fast"
                  disableIntervalMomentum
                  showsHorizontalScrollIndicator={false}
                  onScroll={Animated.event([{ nativeEvent: { contentOffset: { x: scrollX } } }], { useNativeDriver: true, listener: onScroll })}
                  onScrollBeginDrag={() => { heading.current = null; }}
                  scrollEventThrottle={16}
                  contentContainerStyle={{ paddingHorizontal: sidePad }}
                  style={[{ width: pageW, height: cardH + SHADOW_ROOM * 2, flexGrow: 0 }, scrolls && WHOLE, Platform.OS === 'web' && pageW < windowW - 100 && EDGE_FADE]}
                >
                  {designs.map((d, i) => (
                    // The one in the middle full size; its neighbours a touch smaller and quieter, easing as you swipe.
                    <Animated.View key={d.key} style={[styles.pageSlot, { width: step, height: cardH + SHADOW_ROOM * 2 }, looks[i]]}>
                      <Pressable disabled={i === shownIndex} onPress={() => goTo(i)} accessible={false} tabIndex={-1}>
                        <DesignCard design={d.key} label={d.label} court={court} story={story} cardW={cardW} cardH={cardH} photo={photo} crop={crop} blockedIds={blockedIds} ground={ground} crosses={crosses} onChoosePhoto={onChoosePhoto} onFrame={onFrame} />
                      </Pressable>
                    </Animated.View>
                  ))}
                </Animated.ScrollView>
              ) : <View style={{ height: cardH + SHADOW_ROOM * 2 }} />}

              {/* The designs' names under the cards, the one showing marked with a dot; a tap goes to it. */}
              <View style={styles.designs} accessibilityRole="tablist" onLayout={aroundOf('names')}>
                {designs.map((d, i) => {
                  const on = i === shownIndex;
                  return (
                    <Press key={d.key} accessibilityRole="tab" accessibilityState={{ selected: on }} aria-selected={on} onPress={() => goTo(i)} style={[styles.design, six && { paddingHorizontal: namesPad }]}>
                      <Text maxFontSizeMultiplier={namesScale} style={[styles.designText, on && styles.designTextOn]}>{d.label}</Text>
                      <PickBox style={[styles.designDot, on && styles.designDotOn]} />
                    </Press>
                  );
                })}
              </View>

              {/* Your photo behind every design, on or off; off goes to Clear, and a dot takes it from there. */}
              <View style={styles.see} onLayout={aroundOf('see')}>
                <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.seeText}>Photo background</Text>
                <Switch
                  accessibilityLabel="Photo background"
                  value={photoShown}
                  onValueChange={(on) => { haptics.tap(); setPaint(on ? 'photo' : 'clear'); }}
                  trackColor={{ false: colors.border, true: colors.brand }}
                  thumbColor={colors.onMedia}
                  // An iPhone's switch sits at the top of its row unless told otherwise.
                  style={styles.seeSwitch}
                  {...{ activeThumbColor: colors.onMedia }}
                />
              </View>

              {/* What is there instead of the photo: nothing (Clear) or a court's colour. A tap turns the photo off. */}
              <View style={styles.paints} onLayout={aroundOf('paints')} accessibilityRole="radiogroup" accessibilityLabel="Background color">
                {paints.map((p) => {
                  const on = p.name === paint;
                  const dot = p.name === 'clear' ? null : themes[p.name];
                  return (
                    <Pressable
                      key={p.name}
                      accessibilityRole="radio"
                      accessibilityLabel={p.label}
                      accessibilityState={{ checked: on }}
                      // The website reads only the aria form (react-native-web drops accessibilityState).
                      aria-checked={on}
                      onPress={() => { if (!on) { haptics.tap(); setPaint(p.name); } }}
                      style={({ pressed }) => [styles.paint, windowW < 360 && { width: 38 }, pressed && styles.pressed]}
                    >
                      {/* The court's own card colour, with its lettering's colour in the middle; Clear, the checkerboard that means see-through. */}
                      <PickBox style={[styles.paintRing, on && styles.paintRingOn]}>
                        {dot ? (
                          <View style={[styles.paintDot, { backgroundColor: dot.cardFill }]}>
                            <View style={[styles.paintInner, { backgroundColor: dot.cardFigure }]} />
                          </View>
                        ) : (
                          <View style={[styles.paintDot, styles.paintClear]}>
                            <Checker check={4} light />
                          </View>
                        )}
                      </PickBox>
                    </Pressable>
                  );
                })}
              </View>

              {/* Round 2 (off): the people to send it to, Spotify's way, the players on the session first. */}
              {sendToRow ? (
                <View style={styles.sendTo} onLayout={aroundOf('row')}>
                  <SendToRow
                    targets={sendTo.targets}
                    selected={sendTo.selected}
                    onToggle={sendTo.toggle}
                    // Search: today's Send sheet, with everyone.
                    onSearch={() => {
                      noteShared();
                      if (!posts.some((p) => p.id === story.postId)) { showToast({ title: 'Your post is still uploading', body: 'Send it once it is up.', icon: 'cloud-upload-outline' }); return; }
                      router.push({ pathname: '/share', params: { kind: 'post', id: story.postId! } });
                    }}
                  />
                </View>
              ) : null}
            </View>

            {/* The controls, at the bottom in thumb's reach. */}
            <View style={[styles.bottom, { paddingBottom: insets.bottom + spacing.lg }]}>
              {addScore ? <AddScore sessionId={addScore} /> : null}
              {/* Send and the ways to share take each other's place with a fade. */}
              <PaneFade of={sendPicked ? 'send' : 'share'}>
              {sendPicked ? (
                // Someone ticked in the row: Send in the buttons' place, as on the Send sheet (Instagram never shows a dead Send).
                <View style={[styles.sendBar, { minHeight: actionsH }]}>
                  <Button
                    label={sendTo.selected.length > 1 ? `Send separately · ${sendTo.selected.length}` : 'Send'}
                    onPress={() => { const sent = sendTo.send({ quiet: posted }); if (sent) { sentAt.current = Date.now(); if (posted) { setSentTo(sent); void sent.missed.then((some) => { if (some) setSentTo((now) => (now === sent ? null : now)); }); } noteShared(); } }}
                    full
                  />
                </View>
              ) : (
              <View onLayout={(e) => { const h = Math.round(e.nativeEvent.layout.height); if (h !== actionsH) setActionsH(h); }}>
              <ShareActions
                busy={busy}
                // A double tap on Send: its second tap lands on these buttons, back in Send's place; it is let go.
                onRun={(a) => { if (Date.now() - sentAt.current < SEND_GUARD_MS) return; void run(a); }}
                steps={steps}
                // Send it to someone on CourtSide, as the post's share arrow did before it came here (Oct 15).
                // Straight after posting, once the post is up: still going up, there is nothing yet for a chat to open.
                // With the round 2 "Send to" row, the row does this instead.
                onSend={story.postId && !postGone && !sendToRow ? () => {
                  noteShared();
                  if (!posts.some((p) => p.id === story.postId)) { showToast({ title: 'Your post is still uploading', body: 'Send it once it is up.', icon: 'cloud-upload-outline' }); return; }
                  router.push({ pathname: '/share', params: { kind: 'post', id: story.postId! } });
                } : undefined}
              />
              </View>
              )}
              </PaneFade>
            </View>
          </View>
        </Screen>
      </View>
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  wait: { paddingTop: spacing.xxl, alignItems: 'center' },
  stage: { position: 'absolute', left: 0, top: 0 },
  page: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: colors.bg },
  body: { flex: 1 },
  top: { flex: 1, justifyContent: 'center', gap: spacing.md, minHeight: 0 },
  bottom: { gap: spacing.lg, paddingTop: spacing.md },
  pageSlot: { alignItems: 'center', justifyContent: 'center' },
  frame: { borderRadius: corner(18), overflow: 'hidden', boxShadow: '0px 8px 28px rgba(0, 0, 0, 0.22)' },
  // "Change photo": a small chip on the picture, in a 44-point corner that takes the tap.
  photoButton: { position: 'absolute', top: 0, right: 0, minHeight: 44, minWidth: 44, paddingTop: 4, paddingHorizontal: 6, alignItems: 'flex-end' },
  photoChip: { flexDirection: 'row', alignItems: 'center', gap: 5, height: CHIP_H - 4, paddingHorizontal: 8, borderRadius: radius.pill, backgroundColor: colors.overlay },
  // On the smallest pictures, small enough to end above their first line.
  photoButtonSmall: { paddingTop: 2, paddingHorizontal: 3 },
  photoChipSmall: { height: 18, paddingHorizontal: 6 },
  photoButtonText: { ...font('600'), fontSize: 12, color: colors.onMedia },
  pressed: { opacity: PRESS_DIM },
  // Done, straight after posting: the way out, in the brand's colour, level with the title (its line is
  // about 27 points tall) rather than halfway down to the line under it; its hitSlop makes the 44-point target.
  done: { alignSelf: 'flex-start', minHeight: 27, minWidth: 44, alignItems: 'flex-end', justifyContent: 'center' },
  doneText: { ...typography.bodyStrong, color: colors.brand },
  // "Sent to June ✓", in the line under the title (Screen's subtitle: its size, a step heavier, in the app's green).
  sent: { ...font('600'), color: colors.brand },
  designs: { flexDirection: 'row', alignSelf: 'center' },
  // Each name is a full 44-point target; the names keep their 16-point rhythm between them.
  design: { alignItems: 'center', justifyContent: 'center', gap: 5, minHeight: 44, paddingHorizontal: spacing.sm },
  designText: { ...font('600'), fontSize: 13, color: colors.textFaint },
  designTextOn: { color: colors.text },
  designDot: { width: 5, height: 5, borderRadius: 3, backgroundColor: 'transparent' },
  designDotOn: { backgroundColor: colors.brand },
  paints: { flexDirection: 'row', alignSelf: 'center', height: 44, marginTop: -spacing.sm },
  see: { flexDirection: 'row', alignItems: 'center', alignSelf: 'center', gap: spacing.sm, height: 40, marginTop: -spacing.xs },
  seeText: { ...typography.small, ...font('500'), color: colors.text },
  seeSwitch: { alignSelf: 'center' },
  // Round 2 "Send to" row: close under the colour dots; Send, when someone is ticked, centred in the buttons' room.
  sendTo: { marginTop: spacing.sm - spacing.md },
  sendBar: { justifyContent: 'center', paddingHorizontal: spacing.lg },
  // Each dot a full 44-point target; the one showing wears a thin ring in the page's ink.
  paint: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  paintRing: { width: 34, height: 34, borderRadius: 17, borderWidth: 2, borderColor: 'transparent', alignItems: 'center', justifyContent: 'center' },
  paintRingOn: { borderColor: colors.text },
  paintDot: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', borderWidth: StyleSheet.hairlineWidth, borderColor: colors.borderStrong },
  paintInner: { width: 9, height: 9, borderRadius: 5 },
  paintClear: { overflow: 'hidden' },
});
