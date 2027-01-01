import React, { createContext, forwardRef, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { GroupWeekCard } from '@/features/groupWeek/GroupWeekCard';
import { ActivityIndicator, Animated, AppState, FlatList, Platform, Pressable, RefreshControl, StyleSheet, Text, useWindowDimensions, View, type AccessibilityActionEvent, type NativeScrollEvent, type NativeSyntheticEvent, type ViewStyle, type ViewToken } from 'react-native';
import { HoldFace } from '@/components/HoldFace';
import { PickBox } from '@/components/PickEase';
import Reanimated, { Easing as REasing, FadeIn, FadeOut, runOnJS, useAnimatedStyle, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Image as ExpoImage } from 'expo-image';
import { VideoView, type VideoPlayer } from 'expo-video';
import Ionicons from '@expo/vector-icons/Ionicons';
import { SaveMark } from '@/components/SaveMark';
import { router, useFocusEffect } from 'expo-router';
import { Press } from '@/components/Press';
import { openCourt } from '@/features/players/courtLink';

import type { ID, MediaCrop, Post, SessionDetail, SessionWith, User } from '@/data/types';
import { Avatar, EmptyState } from '@/components/ui';
import { StillComing } from '@/components/StillComing';
import { useStillLoading } from '@/lib/useStillLoading';
import { PICTURE_BUTTON, asSentence } from '@/lib/spoken';
import { FaceLink } from '@/components/FaceLink';
import { MediaPlaceholder } from '@/components/MediaPlaceholder';
import { PhotoArrows } from '@/components/PhotoCarousel';
import { ActivitiesStart, NearYouTag } from '@/components/ActivitiesStart';
import { Heart } from '@/components/Heart';
import { HeldScroller, HoldsSwipe } from '@/components/HoldsSwipe';
import { PushedDownTag } from '@/components/PushedDownTag';
import { PostGap } from '@/features/posts/PostGap';
import { postGapOn } from '@/features/posts/postGapLook';
import { agoInWords, compactNumber, duration } from '@/lib/format';
import { useActions, useApp, useBlockedIds, useSavedPostIds, useUsers } from '@/store/AppContext';
import { byId } from '@/store/byId';
import { useScoreLook } from '@/features/inspo/score';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { colors, font, spacing, typography } from '@/theme';
import { TextScale } from '@/theme/textScale';
import { PRESS_DIM } from '@/theme/press';
import { useBarInset } from '@/features/navigation/barInset';
import { TOP_BAND_HEIGHT, TOP_BAND_TOP } from '@/features/feed/topBand';
import { ROW_TRAVEL, showRow } from '@/features/feed/topRowScroll';
import { hasSessionStats, headSource, resultWord, scoreLine, whatWord } from '@/features/activity/format';
import { postHeadline, postWords } from '@/features/activity/postTitle';
import { localDay, previous } from '@/features/practice/stats';
import { cardCropLayer, cardShape, clipIn, cropped, inWideBox, wideBoxIn } from '@/lib/crop';
import { isSupabaseConfigured } from '@/lib/supabase';
import { SIM_DRIVER, simAction, simLog } from '@/lib/simDriver';
import { markSeen } from '@/features/feed/seenPosts';
import { demotedPosts } from '@/features/feed/demoted';
import { useIsFocused } from '@/lib/useIsFocused';
import { useAhead } from '@/lib/useAhead';
import { useTourOpen } from '@/features/tour/tourStore';
import { useHoldTour } from '@/features/tour/tourHold';
import { Fold } from '@/components/ui/Fold';
import { useRestKey } from '@/components/ui/restMotion';
import { useReducedMotion as useAppReducedMotion } from '@/lib/useReducedMotion';
import { webHitArea } from '@/lib/webHitArea';
import { PhotoViewer, type TileRect } from '@/features/messages/ChatPhotoViews';
import { warmOpenOutside } from '@/features/share/openOutside';
import { photosOf, slidesOf } from '@/features/compose/carousel';
import { openPost } from '@/features/navigation/openPost';
import { openPlayer } from '@/features/navigation/openPlayer';
import { lockPageSwipe } from '@/features/navigation/swipeLock';
import { TaggedLine } from '@/components/TaggedLine';
import { RemovedNote } from '@/features/moderation/RemovedNote';
import { sessionPeople } from '@/features/activity/sessionTags';
import { tagsNotInCaption } from '@/features/feed/tags';
import { shareLabel, sharePost } from '@/features/share/sharePost';
import * as haptics from '@/lib/haptics';
import { FEW_FOLLOWS, SPACE_EVERY, WEEK_LEAST, WEEK_MORE_TIMES } from '@/features/community/headingTweaks';
import { weekStart } from '@/features/records/records';
import { lastWeekStart, weekRange } from '@/features/recap/recap';
import { ClipVideo, type ClipVideoHandle } from '@/components/ClipVideo';
import { CARRY_MS, noteLeft } from '@/features/feed/clipResume';
import { handReelIds, onClipCovered, onClipPlaying, onReelOpenChange, reelCovers, type ReelBridge } from '@/features/feed/reelHandOver';
import { INSTANT_VIDEO, MOVE_IN_PARAM, ZOOM_CAPABLE, ZoomPress, useClipZoom } from '@/features/motion/moveIn';
import { useClipsPlay } from '@/features/feed/clipsPlay';
import { useCardSoundMuted } from '@/features/feed/sound';
import { POST_VIDEOS_ON } from '@/features/feed/postVideos';
import { startPicture } from '@/features/feed/startPicture';
import type { PaneMotion } from '@/components/ui/PaneScroller';
import { linkState } from '@/lib/netSpeed';
import { primeClip } from '@/features/feed/clipPrimer';
import { CLIPS_TAKE_TURNS } from '@/features/feed/clipRoom';
import { PRIME_LIMITS } from '@/features/feed/preloadMore';
import { noteOpeningCached, openingCached } from '@/features/feed/quickStart';
import { useCardWatch, type CardWatch } from './cardWatch';
import { placeExtras, runsOf, type SpacedExtra } from './photoSpacing';
import { WebCardClip, type WebClipHandle } from './WebCardClip';
import type { VideoFrom } from '@/features/messages/ViewerVideo';
import { shownName } from '@/features/people/shownName';
import { CardFollow } from '@/features/people/CardFollow';
import { discoverPeopleFor } from '@/features/people/discoverPeople';
import type { FollowShown } from '@/components/FollowPill';
import { TILE_GAP, usePostWide } from '@/features/feed/postWide';
import { SpreadComments } from '@/features/feed/SpreadComments';

/** On screen this long before a row counts as seen (Home's GLANCE_MS): one flown past mid-fling never does. */
const GLANCE_MS = 300;

/*
 * Activities as a gallery (Nov 28, owner: "1 gallery is better", then "Gallaty+ friends played"; the look is
 * ACTIVITIES_LOOK in ./activitiesLook, 'gallery' or 'gallery-rollup').
 * One continuous list, no snapping, that you flick through at any speed and that asks for older posts as you near
 * its end. The Feed hands over exactly the posts Activities may show: sessions only (Nov 28, owner: "why are non
 * activity stuff showing up on activity"; Apple Health and WHOOP auto-logs are sessions too), yours, the people you
 * follow's, and a new player's "near you" players'; blocked, muted, unfollowed private, taken down, group-only,
 * archived and unfinished ones already left out; an admin's pushed-down ones last. A plain photo, video or text post
 * stays in For you, groups and profiles. Here:
 *  - other people's sessions show as cards only with a photo or clip: a card with a 4:5 portrait picture (Nov 28,
 *    owner: "it should be portrait not square");
 *  - 'gallery-rollup': the sessions without one by people you follow, one day's together, as ONE quiet "who played"
 *    row in the feed's time order ("Tomás and Nadia played today"), opened in place with a tap, its sessions folding
 *    open under it (the app's Fold) as the chevron turns;
 *  - your own sessions without one show to you alone, as a thin row ('gallery': marked "Not in friends' feeds");
 *  - a tap on a session in the "who played" row, on your own row, or on a card's title and numbers opens the
 *    session's stats straight away (the post, when it has none to show);
 *  - a clip opens the full-screen reel at once, already playing (the feed's clips from that one down, videos only);
 *    back lands here, where you were. A photo opens full screen on a single tap (after the double-tap window, as
 *    Instagram's); a double tap likes it.
 * The card says little: name, "when · where", one title line, at most two numbers, a caption, like + comment on the
 * left and save + ••• on the right. Spacing comes off the theme's 4pt ladder; a 6pt band of the page's second
 * ground parts two cards.
 */

/** A carousel opened full screen: where its video on show stood, and the way to send the card's own on to where the viewer left it. */
type OpenedVideo = { from?: VideoFrom; resume: (index: number, at: number) => void };
/** A card's side of that. */
type SlideHere = { from: () => VideoFrom | undefined; resume: (index: number, at: number) => void };

type CardProps = {
  /** The New post page's improved preview (features/compose/newPostPage): the picture alone, its words drawn by the page. */
  pictureOnly?: boolean;
  post: Post;
  author: User;
  /** How long ago it was posted, worked out as the list is drawn: the card itself is drawn again only when something on it changed. */
  ago?: string;
  me: string | null;
  /** The column's width: on a phone the picture runs edge to edge of it. */
  width: number;
  /** A computer's column: the picture is as tall as the square one was there, 4:5 and centred (pictureSize). */
  computer: boolean;
  /** A clip tapped: the full-screen reel of the feed's clips (videos only). */
  onOpenClip: (postId: string) => void;
  /**
   * A clip tapped, moving in (features/motion/moveIn): the once-per-tap guard and the reel's clips handed over; false
   * when refused (a second quick tap). `zoom`: the card's Link opens the reel (Apple's zoom); otherwise this opens it
   * itself (`on`: this person moves in, on an iPhone without the zoom: a quick fade).
   */
  onTapClip: (postId: string, zoom: boolean, on: boolean, carry: () => ReelBridge | null) => boolean;
  /**
   * A photo tapped once: full screen, on the photo on show, growing out of where the picture sits (`home`). `turnTo`
   * turns the card's own photos to the one the viewer shows, so the one put back lands on itself.
   */
  onOpenPhoto: (post: Post, at: number, home: TileRect | undefined, turnTo?: (i: number) => void, video?: OpenedVideo) => void;
  /** A "near you" player you don't follow yet: the "Near you" line with Follow under the name, as before. */
  near?: boolean;
  /**
   * A Follow at the end of the name row (discoverPeople's CARD_FOLLOW): what the app says for its author now (following,
   * asked to, or neither), handed in only when one may show (CardFollow decides from it). Unset: no Follow, as before.
   */
  follow?: FollowShown;
  /** The list's first card right under a page's own row (Discover's Posts): no band above it. */
  flush?: boolean;
  /**
   * The iPhone Community's first activity, right under Open to hit (headingTweaks 2D): its picture first, then the face,
   * name, title and numbers under it, so what shows above the bar on the first screen is the picture, never cut words.
   */
  pictureFirst?: boolean;
  /**
   * Discover's Posts (features/discover, Nov 28), Instagram's order and calm (design critic, Nov 28): the name as
   * the reel shows it (their real name, Dec 15), the picture under the header, the actions right under the picture, then a session's title and
   * numbers and the caption; air between posts, never the grey band; a clip's play mark a bare glyph, never a plate.
   */
  ig?: boolean;
  /**
   * A person's posts as a page of their own (features/posts/PostsPage, Dec 1, owner: "Screens like these should be
   * completely gone from the app and web now"): with `ig`, the card brings back what the old post page could do and
   * Discover's card leaves out: the share arrow, who liked it (the count, or holding the heart), who was with them,
   * who is tagged, the #tags the caption does not say, "Edited", and, for something taken down, its notice above.
   */
  page?: boolean;
  /** The New post page's preview (GalleryCardPreview): where the picture sits in the card, for its tools over it. */
  onPictureLayout?: (frame: { y: number; h: number }) => void;
  /**
   * The website's wide looks on a computer (features/feed/postWide): 'tile', posts side by side, its picture the card's
   * width at 4:5; 'spread', the picture large on the left (`spreadH` tall, 4:5) and who, the numbers, the words and the
   * buttons beside it, with `aside` (its first comments) under them. Unset: as before.
   */
  wide?: 'tile' | 'spread';
  spreadH?: number;
  aside?: React.ReactNode;
  /** With 'spread': under the buttons (a post's own page: the box to comment in). */
  foot?: React.ReactNode;
  /**
   * "Score before the photo" (features/inspo/score, off until the owner's yes): a session with a picture leads with who,
   * the title, its numbers stacked and who they played, then the picture, the buttons and the caption.
   */
  scoreFirst?: boolean;
};

export const GALLERY = {
  band: 6,
  /** Over the header, whose tap area (44) already holds 4pt of air above its 36pt face: 16 to the eye. */
  padTop: spacing.md,
  /** The header's least height: a finger's (its face is 36); it grows with larger text. */
  head: 44,
  /** Header to title. */
  gap: spacing.md,
  /** Title to numbers. */
  statsGap: 6,
  /** To the caption. */
  lineGap: 10,
  /** The actions row: a finger's height. */
  actions: 44,
  /** Your own photo-less session as a row: two lines inside 13pt of air above and below. */
  rowPad: 13,
  /** 'gallery-rollup': the "who played" row, and each of its sessions opened under it (at least; larger text grows them). */
  who: 56,
  whoItem: 56,
  /** The column on a computer: a phone's width, so a whole picture card, actions too, fits under the top row. On a
   * phone (narrower than `phoneUnder`) the column is the screen, whatever its width, so pictures run edge to edge. */
  column: 390,
  phoneUnder: 600,
  /** A picture's height for its width: 4:5 portrait, Instagram's (Nov 28, owner: "it should be portrait not square"). */
  portrait: 5 / 4,
  /** On a computer a picture is as tall as the square one was (the column's 390), so a card still fits a laptop's
   * screen and a photo is never giant: 312 wide at 4:5, centred in the column. */
  computerHeight: 390,
  /** The double-tap window: a single tap on a photo waits this long before opening it full screen. */
  doubleTap: 280,
  /** "Score before the photo": the header's face, a size up (the picture's 42). */
  scoreFace: 42,
};

/** A landscape picture's height for its width: 16:9, as the photo editor cuts it. */
const WIDE = 9 / 16;
/**
 * Whether a post's picture is drawn wide (Dec 26, owner: "I set this as landscape why is it not displayed in landscape"):
 * its author's own Portrait or Landscape in the photo editor. Several photos all take the first one's shape, Instagram's
 * way, and as the post's own page has it (MediaPostPage).
 */
const isWide = (p: Post) => p.orientation === 'landscape';
/** The website's spread (postWide): the picture `height` tall at 4:5 (or 16:9), never more than half the card's width. */
export const spreadFrame = (width: number, height?: number, landscape = false) => {
  if (landscape) return { width: Math.round(width / 2), height: Math.round((width / 2) * WIDE) };
  const tall = Math.min(height ?? 640, Math.round((width / 2) * GALLERY.portrait));
  return { width: Math.round(tall / GALLERY.portrait), height: tall };
};
/** A picture's frame for the column's width: 4:5, or 16:9 for a landscape one, whole points. */
export const pictureHeight = (width: number, landscape = false) => Math.round(width * (landscape ? WIDE : GALLERY.portrait));
/** The picture's frame in a card: on a phone the column's full width at 4:5; on a computer as tall as the square one was, at 4:5. A landscape one: the column's full width at 16:9 on both. */
export const pictureSize = (column: number, computer: boolean, landscape = false) => (computer && !landscape
  ? { width: Math.round(GALLERY.computerHeight / GALLERY.portrait), height: GALLERY.computerHeight }
  : { width: column, height: pictureHeight(column, landscape) });

/** The photos a post's picture shows (several, or one; a cover when that is all there is), for full screen. */
const photoUrls = (p: Post): string[] => {
  const list = photosOf(p);
  return list.length ? list : p.thumbnailUrl ? [p.thumbnailUrl] : [];
};

/* ------------------------------------------------------------------ what a post is */

/**
 * Whether a post shows a picture here. Real media only (a photo, several, a clip or its cover), the fields the
 * server fills (remote.ts toPost: image_url, image_urls, video_url, thumbnail_url): a session whose upload never
 * landed still carries its media label and must not show friends a big empty card. The demo has no pictures, so
 * there the label alone stands for one (its tinted court card).
 */
export const hasPicture = (p: Post) => !!(p.imageUrl || p.imageUrls?.length || p.videoUrl || p.thumbnailUrl) || (!isSupabaseConfigured && !!p.mediaLabel);
const isClip = (p: Post) => p.kind === 'clip' || !!p.videoUrl;
/**
 * The video a card plays by itself: a clip's own, or, in a carousel (Dec 26, owner: "Videos should auto play with volume
 * feature like instagram"), the one on the page (`at`) on show; none on a photo's page.
 */
function videoOf(p: Post, at: number): { uri: string; from: number } | null {
  if (isClip(p)) return p.videoUrl ? { uri: p.videoUrl, from: p.trimStart ?? 0 } : null;
  const uri = slidesOf(p)[at]?.video;
  return uri ? { uri, from: 0 } : null;
}

/** Where it was, never for a teen's post (teen rules). */
const placeOf = (post: Post, author: User) => (author.ageGroup === 'teen' ? '' : post.court?.name ?? post.location ?? '');

/** The title a session post's card leads with: the one its player gave it, else "Evening match" (postTitle). */
const titleOf = (post: Post, _s: SessionDetail) => postWords(post).title ?? '';
/** A session post's title as its card shows it ("Afternoon practice"); null for any other post. (Community's "Friends' activity" heading.) */
export const galleryTitleOf = (post: Post): string | null => (post.session ? titleOf(post, post.session) : null);

/** "0:14", when the clip's trimmed length is known (a post carries no length of its own otherwise). */
function clipLength(p: Post): string | null {
  if (p.trimEnd === undefined || p.trimEnd <= (p.trimStart ?? 0)) return null;
  const secs = Math.round((p.trimEnd - (p.trimStart ?? 0)) / (p.speed || 1));
  return `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`;
}

/** A little more room between sets than inside one ("6–3  7–5"), so the sets read apart at a glance. */
const roomySets = (score: string) => score.replace(/ /g, ' ');

/** The two numbers a plain card shows: the hero (a match's score, else the time), then the time (a match) or the average heart rate. */
function twoStats(s: SessionDetail): { label: string; value: string; unit?: string }[] {
  const score = scoreLine(s);
  const time = { label: s.kind === 'fitness' ? 'Active' : 'On court', value: duration(s.minutes) };
  if (score) return [{ label: resultWord(s) ?? 'Score', value: roomySets(score) }, time];
  const second = s.avgHr ? { label: 'Avg heart rate', value: String(s.avgHr), unit: 'bpm' }
    : s.kcal ? { label: 'Calories', value: String(Math.round(s.kcal)), unit: 'Cal' } : null;
  return second ? [time, second] : [time];
}

/** "Score before the photo": the two numbers and a third beside them when there is one (a match's score, the time, then the average heart rate or calories). */
function threeStats(s: SessionDetail): { label: string; value: string; unit?: string }[] {
  // The sets a plain space apart, as the picture has them, so three fit across a phone.
  const score = scoreLine(s);
  if (!score) return twoStats(s);
  const two = twoStats(s).map((x, i) => (i === 0 ? { ...x, value: score } : x));
  const third = s.avgHr ? { label: 'Avg heart rate', value: String(s.avgHr), unit: 'bpm' }
    : s.kcal ? { label: 'Calories', value: String(Math.round(s.kcal)), unit: 'Cal' } : null;
  return third ? [...two, third] : two;
}

/**
 * The same two numbers as one line, Hevy's way: figures, and the words around them quieter.
 * "Won 6–3 7–5 · 1h 28m", "55m on court · 128 bpm". Each piece says whether it is a figure.
 * A Garmin session's line starts with its name (headSource): it sits right under the title and is never the part cut off.
 */
function inlineStats(s: SessionDetail): { text: string; figure: boolean }[] {
  const named = headSource(s);
  return [...(named ? [{ text: `${named} · `, figure: false }] : []), ...inlineNumbers(s)];
}
function inlineNumbers(s: SessionDetail): { text: string; figure: boolean }[] {
  const score = scoreLine(s);
  const time = duration(s.minutes);
  if (score) {
    const word = resultWord(s);
    return [...(word ? [{ text: `${word} `, figure: false }] : []), { text: roomySets(score), figure: true }, { text: ' · ', figure: false }, { text: time, figure: true }];
  }
  const out = [{ text: time, figure: true }, { text: s.kind === 'fitness' ? ' active' : ' on court', figure: false }];
  if (s.avgHr) out.push({ text: ' · ', figure: false }, { text: String(s.avgHr), figure: true }, { text: ' bpm', figure: false });
  else if (s.kcal) out.push({ text: ' · ', figure: false }, { text: String(Math.round(s.kcal)), figure: true }, { text: ' Cal', figure: false });
  return out;
}
const inlineWords = (s: SessionDetail) => inlineStats(s).map((x) => x.text).join('').replace(/ /g, ' ');

const openStats = (post: Post) => (post.session && hasSessionStats(post.session) ? () => router.push({ pathname: '/session-stats', params: { kind: 'post', id: post.id } }) : undefined);
const openComments = (post: Post) => router.push({ pathname: '/comments', params: { kind: 'post', id: post.id } });
const openMenu = (post: Post) => router.push({ pathname: '/post-menu', params: { id: post.id } });
const openLikes = (post: Post) => router.push({ pathname: '/likes', params: { id: post.id } });

/** Drawn, but left out of what a screen reader says (iPhone, Android and the website). */
const UNSPOKEN = { 'aria-hidden': true, accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants' } as const;

/** A caption read out with what its tap does, one stop between them: "Great match! Open comments", not "Great match!. Open comments". */
const openCommentsWords = (words: string) => `${asSentence(words)} Open comments`;

/* ------------------------------------------------------------------ the picture */

/**
 * A post's several photos, swiped sideways in the picture, as Instagram's; `onPage` hears which one is on show.
 * `turnRef` is handed a way to turn them to one: at once, unseen (the full-screen viewer over them closing on another), or
 * gliding there (`glide`: the arrows over them on a computer, PhotoArrows).
 * `initial` is the photo they open on (step 2's preview, back from editing that photo).
 */
function Photos({ urls, label, onPage, onTap, turnRef, initial = 0, videos, slides }: { urls: string[]; label: string; onPage: (i: number) => void; turnRef?: TurnRef; initial?: number;
  /**
   * On a phone: what a tap on a photo does, the card's own (GalleryCard's tapPicture), taken by the photo itself. With
   * the tap on the card round the photos instead, an iPhone holds the photos still once the card has the finger, so a
   * swipe often turned nothing and opened the photo as a tap (Dec 28). A photo inside its scroller never holds it still.
   */
  onTap?: () => void;
  /** A mixed carousel's videos by page, '' for a photo (Dec 22). */
  videos?: string[];
  /** Its videos on their pages (GalleryCard). */
  slides?: VideoSlides }) {
  const styles = useThemedStyles(styleDefinitions);
  const [box, setBox] = useState({ w: 0, h: 0 });
  const opensOn = useRef(initial > 0 && initial < urls.length ? initial : 0).current;
  const atRef = useRef(opensOn);
  const listRef = useRef<FlatList<string>>(null);
  // The page they came to rest on: a video's player is made only then, never under the moving finger.
  const autoRest = useRef(slides?.onRest);
  autoRest.current = slides?.onRest;
  const restTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // An arrow's glide under way: the photos it passes are not the one on show.
  const gliding = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (restTimer.current) clearTimeout(restTimer.current); if (gliding.current) clearTimeout(gliding.current); }, []);
  // On a phone, a finger on the photos is theirs: without this a swipe to the next photo turned the page to Discussions
  // instead (Dec 28, Robert). HoldsSwipe keeps the sections' and the tabs' swipes off it; this, the page's back swipe
  // (PageSwipeBack). Let go too if the photos leave the list under a finger, so that swipe is never left off.
  const held = useRef(false);
  const hold = useRef((on: boolean) => { if (held.current !== on) { held.current = on; lockPageSwipe(on); } }).current;
  useEffect(() => () => hold(false), [hold]);
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (!box.w) return;
    const i = Math.max(0, Math.min(urls.length - 1, Math.round(e.nativeEvent.contentOffset.x / box.w)));
    if (!gliding.current && i !== atRef.current) { atRef.current = i; onPage(i); }
    if (restTimer.current) clearTimeout(restTimer.current);
    restTimer.current = setTimeout(() => autoRest.current?.(atRef.current), PAGE_REST_MS);
  };
  useEffect(() => {
    if (!turnRef) return undefined;
    turnRef.current = (to: number, glide = false) => {
      const i = Math.max(0, Math.min(urls.length - 1, to));
      if (i === atRef.current || !box.w) return;
      atRef.current = i;
      listRef.current?.scrollToOffset({ offset: i * box.w, animated: glide });
      onPage(i);
      if (!glide) { autoRest.current?.(i); return; }
      if (gliding.current) clearTimeout(gliding.current);
      // There by now, or put there (a busy browser may never finish the glide): as PhotoCarousel's.
      gliding.current = setTimeout(() => { gliding.current = null; listRef.current?.scrollToOffset({ offset: i * box.w, animated: false }); }, GLIDE_MS);
    };
    return () => { turnRef.current = null; };
  }, [turnRef, urls.length, box.w, onPage]);
  return (
    // In a browser the page's own sideways swipe leaves the photos alone, as it does PhotoCarousel's (SwipeSurface.web):
    // without this a flick moved the page a little and put the photo back where it was.
    <HoldsSwipe>
    <View
      {...(Platform.OS === 'web' ? ({ dataSet: { swipeIgnore: 'true' } } as object)
        : { onTouchStart: () => hold(true), onTouchEnd: () => hold(false), onTouchCancel: () => hold(false) })}
      style={StyleSheet.absoluteFill}
      onLayout={(e) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
    >
      {box.w ? (
        <HeldScroller>
        <FlatList
          ref={listRef}
          horizontal
          pagingEnabled
          data={urls}
          keyExtractor={(_, i) => `${i}`}
          extraData={slides}
          renderItem={({ item, index }) => videos?.[index] && slides ? (
            <Pressable accessibilityRole="button" accessibilityLabel={`${label}, video ${index + 1} of ${urls.length}`} accessibilityHint={slides.plays ? 'Turns its sound on or off' : 'Plays it full screen'} accessibilityActions={LIKE_ACTION} onAccessibilityAction={slides.onAction} onPress={slides.onTap} style={{ width: box.w, height: box.h }}>
              <ExpoImage source={{ uri: item }} contentFit="cover" style={StyleSheet.absoluteFill} accessible={false} />
              {slides.at === index ? slides.player : null}
              {slides.plays ? null : <View pointerEvents="none" style={styles.pagePlay}><Ionicons name="play" size={26} color={colors.onMedia} /></View>}
            </Pressable>
          ) : onTap ? (
            // (The card round it is what a screen reader hears and presses, as before.)
            <Pressable accessible={false} onPress={onTap} style={{ width: box.w, height: box.h }}>
              <ExpoImage source={{ uri: item }} contentFit="cover" style={StyleSheet.absoluteFill} accessible={false} />
            </Pressable>
          ) : <ExpoImage source={{ uri: item }} contentFit="cover" style={{ width: box.w, height: box.h }} accessibilityLabel={`${label}, photo ${index + 1} of ${urls.length}`} />}
          getItemLayout={(_, index) => ({ length: box.w, offset: box.w * index, index })}
          initialScrollIndex={opensOn || undefined}
          onScroll={onScroll}
          scrollEventThrottle={16}
          showsHorizontalScrollIndicator={false}
          nestedScrollEnabled
          style={StyleSheet.absoluteFill}
        />
        </HeldScroller>
      ) : null}
    </View>
    </HoldsSwipe>
  );
}

/** A carousel's videos: whether they play by themselves (else a play mark), the page whose player is up and that player, and what a tap on a video does. */
interface VideoSlides { plays: boolean; at: number; player: React.ReactNode; onRest: (i: number) => void; onTap: () => void; onAction: (e: AccessibilityActionEvent) => void }
/** Turns a card's photos to one, at once or gliding there (see Photos). */
type TurnRef = React.MutableRefObject<((i: number, glide?: boolean) => void) | null>;
/** An arrow's glide has long finished by now. */
const GLIDE_MS = 700;
/** The pages still for this long: at rest. */
const PAGE_REST_MS = 100;
const LIKE_ACTION = [{ name: 'activate' }, { name: 'like', label: 'Like' }];

/** Instagram's small dots under a carousel: which photo is on show. */
/** At most this many dots between a posts page's buttons; more photos slide the dots along with the photo (Instagram's way). */
const INLINE_DOTS = 7;

/**
 * `inline` (a person's posts page, where the share arrow and its count are in the row too): the dots in the room left
 * between the buttons and the bookmark, never across the whole row, so on a narrow phone they never sit on a count.
 */
function Dots({ n, at, inline = false }: { n: number; at: number; inline?: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  const shown = inline ? Math.min(n, INLINE_DOTS) : n;
  const from = inline && n > INLINE_DOTS ? Math.max(0, Math.min(n - INLINE_DOTS, at - Math.floor(INLINE_DOTS / 2))) : 0;
  return (
    <View pointerEvents="none" style={inline ? styles.dotsInline : styles.dots} accessible accessibilityLabel={`Photo ${at + 1} of ${n}`}>
      {Array.from({ length: shown }, (_, i) => <PickBox key={from + i} style={[styles.dot, from + i === at && styles.dotOn]} />)}
    </View>
  );
}

/** The picture, a clip's first frame (startPicture), or (demo, or none yet) the tinted court card; several photos swipe sideways. */
function Media({ post, stand, onPage, onTap, turnRef, slides, bare = false, plays = false, onAspect }: { post: Post; stand?: string; /** A carousel's videos. */ slides?: VideoSlides; onPage?: (i: number) => void; /** A tap on one of several photos, on a phone (Photos). */ onTap?: () => void; turnRef?: TurnRef; /** Discover's Posts: the play mark a bare white glyph with a soft shadow, no plate. */ bare?: boolean;
  /** A clip that plays by itself here (useClipsPlay): no play mark, nothing to press. */ plays?: boolean;
  /** A clip's cover in: its own width over height (the clip's shape), for where the reel's picture lines up with it as it moves in. */ onAspect?: (aspect: number) => void }) {
  const styles = useThemedStyles(styleDefinitions);
  const clip = isClip(post);
  // A clip's first frame; a photo post's own photo first (as MediaPostPage), never its smaller thumbnail.
  const uri = clip ? startPicture(post) : (post.imageUrl ?? post.thumbnailUrl);
  const length = clipLength(post);
  const many = !clip && post.imageUrls && post.imageUrls.length > 1 ? post.imageUrls : null;
  if (many && onPage) return <View style={styles.media}><Photos urls={many} label={post.mediaLabel ?? 'Photo'} onPage={onPage} onTap={onTap} turnRef={turnRef} videos={slidesOf(post).some((p) => p.video) ? slidesOf(post).map((p) => p.video ?? '') : undefined} slides={slides} /></View>;
  // Not swiped (a grid, the New post page's preview): a mixed carousel whose cover is a video says so with its mark.
  const coverIsVideo = !clip && !!post.slideVideos?.[0];
  const label = post.mediaLabel ?? stand ?? 'Session';
  return (
    <View style={styles.media}>
      {/* Moving in (onAspect): kept in memory too, so the reel's bridge (reelHandOver) draws this cover in its first frame. */}
      {/* A clip's, with its author's crop, as it plays. (A photo was cut before it went up: it has none.) */}
      {uri ? <ExpoImage source={{ uri }} contentFit="cover" style={clip ? cardCropLayer(post) : StyleSheet.absoluteFill} accessible={false} cachePolicy={onAspect ? 'memory-disk' : undefined} onLoad={onAspect ? (e) => { const { width, height } = e.source; if (width > 0 && height > 0) onAspect(width / height); } : undefined} />
        : <MediaPlaceholder fill label={label} seed={post.id} />}
      {/* A clip's small play mark and length, where it waits for a tap; the demo's court card with a length in its label already carries one. */}
      {coverIsVideo ? <View pointerEvents="none" style={styles.pagePlay}><Ionicons name="play" size={26} color={colors.onMedia} /></View> : null}
      {clip && !plays && (uri || !/·\s*\d+:\d+/.test(label)) ? (
        <View pointerEvents="none" style={bare ? styles.clipBare : styles.clipMark}>
          <Ionicons name="play" size={bare ? 22 : 11} color={colors.onMedia} style={bare ? styles.clipBareGlyph : undefined} />
          {length ? <Text maxFontSizeMultiplier={TextScale.CHROME} style={[styles.clipMarkText, bare && styles.clipBareText]}>{length}</Text> : null}
        </View>
      ) : null}
    </View>
  );
}

/**
 * The heart that blooms on a double tap, as Instagram's; keyed on a counter so a second double tap plays it again. Reduce
 * Motion: it shows, then goes, without growing (lib/useReducedMotion: since Oct 5 every phone gets the same motion).
 */
function Bloom({ token }: { token: number }) {
  const still = useAppReducedMotion();
  const scale = useRef(new Animated.Value(0)).current;
  const shown = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!token) return;
    scale.setValue(still ? 1 : 0.5);
    shown.setValue(1);
    Animated.parallel([
      ...(still ? [] : [Animated.spring(scale, { toValue: 1, useNativeDriver: true, speed: 60, bounciness: 0 })]),
      Animated.sequence([Animated.delay(still ? 400 : 220), Animated.timing(shown, { toValue: 0, duration: 160, useNativeDriver: true })]),
    ]).start();
  }, [token, scale, shown, still]);
  if (!token) return null;
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]}>
      <Animated.View style={{ opacity: shown, transform: [{ scale }] }}>
        <Ionicons name="heart" size={96} color={colors.onMedia} />
      </Animated.View>
    </View>
  );
}

/**
 * The simulator proof harness only (simDriver: a demo build bundled with EXPO_PUBLIC_SIM_DRIVER; never a store build,
 * an update or the website): each picture card on screen leaves its double-tap here, so "actlike" can play one.
 */
const simLikes = new Map<string, () => void>();

/* ------------------------------------------------------------------ a card's pieces */

function GalleryHead({ post, author, ago, edited = false, menu = false, follow }: { post: Post; author: User; /** How long ago, as the list last worked it out. */ ago?: string;
  /** A person's posts page: " · Edited" after when, as the old post page said it. */ edited?: boolean;
  /** "Score before the photo": the ••• at the end of this row (not of the buttons), the face and name a size up. */ menu?: boolean;
  /** A Follow at the end of the row, before any •••, for someone you can follow (CardFollow; CardProps' `follow`). */ follow?: FollowShown }) {
  const styles = useThemedStyles(styleDefinitions);
  // On the narrowest phones a Follow leaves room for a letter or two of the place ("· A"): left out there.
  const { width: screenW } = useWindowDimensions();
  const place = follow && screenW < 350 ? '' : placeOf(post, author);
  const when = `${ago ?? agoInWords(post.createdAt)}${edited && post.editedAt ? ' · Edited' : ''}`;
  // The court's name opens its page (Dec 17, owner: "Also the this button should take you to the location courts etc.
  // or smth"): only a court on the map (its id); a place typed in stays words. The rest of the row opens their profile.
  const court = place && post.court?.id ? post.court : undefined;
  const toProfile = () => router.push(`/user/${author.id}`);
  const toCourt = (e?: { stopPropagation?: () => void }) => { e?.stopPropagation?.(); if (court) openCourt(court); };
  // A screen reader hears the row as one link; the court is its second action ("Open …").
  const courtAction = court ? {
    accessibilityActions: [{ name: 'activate' }, { name: 'court', label: `Open ${court.name}` }],
    onAccessibilityAction: (e: AccessibilityActionEvent) => { if (e.nativeEvent.actionName === 'court') toCourt(); else toProfile(); },
  } : {};
  return (
    <View style={styles.head}>
      {/* Their real name, on every card (Dec 15, owner: one name everywhere, the @handle on their profile): the card and
          its reel read as one person, and the words on screen are the words a screen reader says. */}
      <Press onPress={toProfile} accessibilityRole="link" accessibilityLabel={`${shownName(author)}, ${when}${place ? `, ${place}` : ''}`} accessibilityHint="Opens their profile" {...courtAction} style={[styles.who, menu && styles.whoScore]}>
        <HoldFace nested onPress={toProfile}><Avatar name={author.name} seed={author.avatarSeed} uri={author.avatarUrl} size={menu ? GALLERY.scoreFace : 36} /></HoldFace>
        <View style={styles.whoWords}>
          <View style={styles.nameRow}>
            <Text numberOfLines={1} maxFontSizeMultiplier={TextScale.CARD} style={[styles.name, menu && styles.nameScore]}>{shownName(author)}</Text>
            <PushedDownTag post={post} />
          </View>
          {court ? (
            <View style={styles.metaRow}>
              <Text numberOfLines={1} maxFontSizeMultiplier={TextScale.CARD} style={[styles.meta, menu && styles.metaScore, styles.metaWhen]}>{`${when} ·\u00A0`}</Text>
              <Pressable accessibilityRole="link" accessibilityLabel={`Open ${court.name}`} hitSlop={PLACE_SLOP} onPress={toCourt} style={({ pressed }) => [styles.metaPlace, pressed && DIMMED]}>
                <Text numberOfLines={1} maxFontSizeMultiplier={TextScale.CARD} style={[styles.meta, menu && styles.metaScore]}>{place}</Text>
              </Pressable>
            </View>
          ) : (
            <Text numberOfLines={1} maxFontSizeMultiplier={TextScale.CARD} style={[styles.meta, menu && styles.metaScore]}>{when}{place ? ` · ${place}` : ''}</Text>
          )}
        </View>
      </Press>
      {follow ? <CardFollow user={author} shown={follow} /> : null}
      {menu ? (
        <Pressable onPress={() => openMenu(post)} hitSlop={{ top: 4, bottom: 4 }} style={({ pressed }) => [styles.headMore, pressed && DIMMED]} accessibilityRole="button" accessibilityLabel="More options">
          <Ionicons name="ellipsis-horizontal" size={20} color={colors.text} />
        </Pressable>
      ) : null}
    </View>
  );
}

/** The title and the numbers, straight on the card; a tap opens the session's stats when it has them. `inline`: a picture card's one line. */
function GalleryStats({ post, inline = false, three = false }: { post: Post; inline?: boolean; /** "Score before the photo": up to three numbers, a size up, wrapping under larger text. */ three?: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  const s = post.session!;
  const stats = three ? threeStats(s) : twoStats(s);
  const open = openStats(post);
  const title = titleOf(post, s);
  const named = headSource(s);
  return (
    <Pressable onPress={open} disabled={!open} accessibilityRole={open ? 'button' : 'text'} accessibilityLabel={`${title}. ${inline ? inlineWords(s) : `${named ? `${named}, ` : ''}${stats.map((x) => `${x.label} ${x.value.replace(/ /g, ' ')}${x.unit ? ` ${x.unit}` : ''}`).join(', ')}`}`} accessibilityHint={open ? 'Opens the session stats' : undefined} style={[styles.block, three && styles.blockScore]}>
      <Text numberOfLines={2} maxFontSizeMultiplier={TextScale.CARD} style={styles.title}>{title}</Text>
      {named && !inline ? <Text numberOfLines={1} maxFontSizeMultiplier={TextScale.CARD} style={styles.inline}>{named}</Text> : null}
      {inline ? (
        <Text numberOfLines={1} maxFontSizeMultiplier={TextScale.CARD} style={styles.inline}>
          {inlineStats(s).map((x, i) => <Text key={i} style={x.figure ? styles.inlineFigure : null}>{x.text}</Text>)}
        </Text>
      ) : (
        <View style={[styles.stats, three && styles.statsScore]}>
          {stats.map((x) => (
            <View key={x.label} style={styles.stat}>
              <Text numberOfLines={1} maxFontSizeMultiplier={TextScale.CARD} style={styles.label}>{x.label}</Text>
              <Text numberOfLines={1} maxFontSizeMultiplier={TextScale.CARD} style={styles.value}>
                {x.value}{x.unit ? <Text style={styles.unit}> {x.unit}</Text> : null}
              </Text>
            </View>
          ))}
        </View>
      )}
    </Pressable>
  );
}

interface CardLike { liked: boolean; likes: number; onLike: () => void }

/**
 * A card button's tap area on the website (webHitArea; sweep Dec 15: 28 wide to a finger there, which ignores hitSlop):
 * 8 more either side, inside the row's 16 gap, with the button's own 28 kept within it (minWidth), so nothing moves.
 * Nothing on a phone, which has hitSlop.
 */
const actHit = (pushedRight = false) => {
  const hit = webHitArea(0, 8, { pushedRight });
  return hit ? { ...hit, minWidth: 28 + 2 * 8 } : null;
};
const ACT_HIT = actHit();
/** The bookmark, pushed to the right by its marginLeft 'auto'. */
const SAVE_HIT = actHit(true);

/** Held, an icon dims (theme/press): comment, share, save and •••. The heart keeps its own bounce instead. */
const DIMMED = { opacity: PRESS_DIM };
/** A card head's court name: easy to tap, never into the name above it. */
const PLACE_SLOP = { top: 6, bottom: 10, left: 6, right: 12 };
/** A person's posts page: the heart and its count each reach 8 past their outer side and meet halfway across the 5 between them. */
const HEART_SLOP = { left: 8, right: 2.5 };
const COUNT_SLOP = { left: 2.5, right: 8 };
/** The same reach on the website, which ignores hitSlop: padding taken back by equal margins, so nothing moves (LikeButton's countHit). */
const webReach = (slop: { left: number; right: number }): ViewStyle | null => (Platform.OS === 'web'
  ? { paddingLeft: slop.left, marginLeft: -slop.left, paddingRight: slop.right, marginRight: -slop.right }
  : null);
const HEART_WEB = webReach(HEART_SLOP);
const COUNT_WEB = webReach(COUNT_SLOP);

/** Like and comment with their counts on the left, save and ••• on the right; nothing else. */
function GalleryActions({ post, me, like, pop, children, page = false, menu = true }: { post: Post; me: string | null; /** The card's heart (useAhead, in GalleryCard): the photo's double tap fills it too. */ like: CardLike; /** A double tap's like: the heart pops with it. */ pop?: number; children?: React.ReactNode;
  /** A person's posts page: the share arrow, and who liked it (the count, or holding the heart), as the old post page had. */ page?: boolean;
  /** The ••• at the end ("Score before the photo" has it on the header instead). */ menu?: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  // Only the actions and your saved posts, never the whole app: a like, a message or a page of posts elsewhere does not
  // redraw every card's buttons (sweep Dec 15).
  const actions = useActions();
  const savedPostIds = useSavedPostIds();
  // Drawn from the tap itself, the app's own redraw following behind (useAhead).
  const { liked, likes, onLike } = like;
  // A tap that likes pops the heart, as the reel's heart does (a reward keeps its own bounce, theme/press); taking a
  // like back only empties it, and signed out (or a preview's card) nothing is liked. Added to the photo's double-tap
  // count, so either one pops it.
  const [tapPop, setTapPop] = useState(0);
  const tapLike = () => {
    if (!liked && me) setTapPop((n) => n + 1);
    onLike();
  };
  const heartPop = (pop ?? 0) + tapPop;
  const n = post.commentIds.length;
  const save = useAhead(`s:${post.id}`, savedPostIds.includes(post.id));
  const saved = save.shown;
  return (
    <View style={styles.actions}>
      {page ? (
        // A tap likes; holding the heart, or a tap on the number, opens who liked it (the old post page's way).
        <View style={styles.act}>
          <Pressable onPress={tapLike} onLongPress={() => { haptics.commit(); openLikes(post); }} hitSlop={HEART_SLOP} style={[styles.actPart, HEART_WEB]} accessibilityRole="button" accessibilityLabel={liked ? 'Unlike. Hold to see who liked it' : 'Like. Hold to see who liked it'} accessibilityState={{ selected: liked }}>
            <Heart liked={liked} pop={heartPop} size={22} ink={colors.text} />
          </Pressable>
          {likes ? (
            <Press reach={false} onPress={() => openLikes(post)} hitSlop={COUNT_SLOP} style={[styles.actPart, COUNT_WEB]} accessibilityRole="button" accessibilityLabel={`${likes} ${likes === 1 ? 'like' : 'likes'}, see who`}>
              <Text maxFontSizeMultiplier={TextScale.CHROME} style={styles.count}>{compactNumber(likes)}</Text>
            </Press>
          ) : null}
        </View>
      ) : (
        // Liked or not is in its words (a browser drops accessibilityState), as the reel's and the posts page's heart say it.
        <Pressable onPress={tapLike} hitSlop={{ left: 8, right: 8 }} style={[styles.act, ACT_HIT]} accessibilityRole="button" accessibilityLabel={`${liked ? 'Unlike' : 'Like'}${likes ? `, ${likes}` : ''}`} accessibilityState={{ selected: liked }}>
          <Heart liked={liked} pop={heartPop} size={22} ink={colors.text} />
          {likes ? <Text maxFontSizeMultiplier={TextScale.CHROME} style={styles.count}>{compactNumber(likes)}</Text> : null}
        </Pressable>
      )}
      {/* Icons dim a little while held (theme/press), as every other icon button does. */}
      <Pressable onPress={() => openComments(post)} hitSlop={{ left: 8, right: 8 }} style={({ pressed }) => [styles.act, ACT_HIT, pressed && DIMMED]} accessibilityRole="button" accessibilityLabel={n ? `Comments, ${n}` : 'Comments'}>
        <Ionicons name="chatbubble-outline" size={20} color={colors.text} />
        {n ? <Text maxFontSizeMultiplier={TextScale.CHROME} style={styles.count}>{compactNumber(n)}</Text> : null}
      </Pressable>
      {/* Nobody else can open something taken down, so there is nothing to send (the old post page's rule). */}
      {page && !post.removed ? (
        <Pressable onPress={() => sharePost(post, me)} hitSlop={{ left: 8, right: 8 }} style={({ pressed }) => [styles.act, pressed && DIMMED]} accessibilityRole="button" accessibilityLabel={shareLabel(post, me)}>
          <Ionicons name="arrow-redo-outline" size={21} color={colors.text} />
          {post.shares ? <Text maxFontSizeMultiplier={TextScale.CHROME} style={styles.count}>{compactNumber(post.shares)}</Text> : null}
        </Pressable>
      ) : null}
      {children}
      <Pressable onPress={() => save.send((on) => !on, () => actions.toggleSavePost(post.id))} hitSlop={{ left: 8, right: 8 }} style={({ pressed }) => [styles.act, styles.save, SAVE_HIT, pressed && DIMMED]} accessibilityRole="button" accessibilityLabel={saved ? 'Remove from saved' : 'Save this post'} accessibilityState={{ selected: saved }}>
        <SaveMark saved={saved} size={20} color={colors.text} />
      </Pressable>
      {menu ? (
        <Pressable onPress={() => openMenu(post)} hitSlop={{ left: 8, right: 8 }} style={({ pressed }) => [styles.act, ACT_HIT, pressed && DIMMED]} accessibilityRole="button" accessibilityLabel="More options">
          <Ionicons name="ellipsis-horizontal" size={18} color={colors.text} />
        </Pressable>
      ) : null}
    </View>
  );
}

/**
 * Your own session with no photo, as one quiet row rather than a card (it is you, so no face or name): the title
 * ('gallery': with "Not in friends' feeds" beside it), "1h 15m · 128 bpm" under it, and •••. A tap opens the
 * session's stats straight away (Nov 28, owner: "it will just open the stats instead of taking to nother screen"),
 * or the post when the session has none to show.
 * Under another such row it sits on a hairline, not the band, so a run of auto-logs stays small. In 'gallery-rollup'
 * there is no note: the people who follow you see it in their "who played" row.
 */
function OwnRow({ post, joined, note, face }: { post: Post; joined: boolean; /** "Not in friends' feeds" beside the title ('gallery'). */ note: boolean;
  /** Between friends' posts on another page (the iPhone's Community map, HOME_LOOK 'map-feed'): your small face and "You ·", so the row reads as yours. */ face?: User }) {
  const styles = useThemedStyles(styleDefinitions);
  const s = post.session!;
  const title = titleOf(post, s);
  const line = inlineWords(s);
  const stats = openStats(post);
  const words = (
    <>
      <View style={styles.oTop}>
        <Text numberOfLines={1} maxFontSizeMultiplier={TextScale.CARD} style={styles.oTitle}>{title}</Text>
        {note ? <Text numberOfLines={1} maxFontSizeMultiplier={TextScale.CARD} style={styles.oNote}>{OWN_NOTE}</Text> : null}
      </View>
      <Text numberOfLines={1} maxFontSizeMultiplier={TextScale.CARD} style={styles.oLine}>{face ? `You · ${line}` : line}</Text>
    </>
  );
  return (
    <View testID="acts-own" style={[styles.oRow, joined ? styles.oJoined : styles.oBand]}>
      <Pressable onPress={stats ?? (() => openPost(post))} accessibilityRole="button" accessibilityLabel={`Your ${title}, ${agoInWords(post.createdAt)}. ${line}${note ? `. ${OWN_NOTE}` : ''}`} accessibilityHint={stats ? 'Opens the session stats' : 'Opens the post'} style={[styles.oPress, face && styles.oPressFace]}>
        {/* Your face opens your Profile tab (owner, Dec 19: "Anytime your click on someone's pfp it should take u to their profiel"); the rest of the row still opens the session. */}
        {face ? <FaceLink userId={face.id} name={face.name}><Avatar name={face.name} seed={face.avatarSeed} uri={face.avatarUrl} size={36} /></FaceLink> : null}
        {face ? <View style={styles.oWords}>{words}</View> : words}
      </Pressable>
      <Press onPress={() => openMenu(post)} style={styles.oMore} accessibilityRole="button" accessibilityLabel="More options">
        <Ionicons name="ellipsis-horizontal" size={18} color={colors.text} />
      </Press>
    </View>
  );
}
const OWN_NOTE = 'Not in friends’ feeds';

/* ------------------------------------------------------------------ a clip card playing by itself, and moving in */

/*
 * The feeds of cards (Discover's Posts, Community's friends' activity, every posts page; features/motion/moveIn's
 * FEED_AUTOPLAY, everyone's since Dec 14: features/feed/postVideos) play the main clip card on screen by itself (Nov 30,
 * owner: "they should just play straight up in the portrait screen"; Dec 14: "display first frame and immediately play"):
 * muted and looping, its first frame standing (startPicture) until its player draws that frame and moves. In a browser the
 * same chooser decides, told by the page's own watcher (cardWatch.web), with a small player of its own (WebCardClip.web). Once it plays, the person's music
 * stops, as every clip of ours stops it (ClipVideo; owner, Nov 30: "should stop like instagrams"); a card only showing
 * its cover never does. One at a time: of the cards at least PLAY_SHOWN% on screen for PLAY_SETTLE_MS (a card flown
 * past never starts), the topmost clip. It holds still at once when the list is not the one in front (another section
 * or tab, a page over it, the tutorial, the app away) and its player is let go after PLAY_REST_MS of that; it goes at
 * once when it stops being the main card. Nothing off screen loads ('today'; with INSTANT_VIDEO 'on', the next clip card's player is made ahead too, see below). Each clip is one full file (about 5 MB): a card
 * that starts may fetch all of it.
 */
export const PLAY_SHOWN = POST_VIDEOS_ON ? 50 : 70;
/*
 * INSTANT_VIDEO 'on' (Dec 1, owner: "videos should play immediatly, no pause"): the next clip card's player is made ahead
 * (CardPlayState's `ahead`: paused, silent, under its cover), only while the list is at rest, held still under a finger,
 * or coasting slowly, never while it flies; and the card that becomes the main one starts as soon as it has been
 * PLAY_SHOWN% on screen for PLAY_SETTLE_MS with the list not flying, rather than once it has fully stopped (iOS says a
 * coast is over only after most of a second of creeping by a point). Starting is then only play() on a player that has
 * its first frame. Two card players a list at most: the main one and the one ahead.
 * The one ahead is made only once the main card has played AHEAD_AFTER_MS (never with it, so the two never share the
 * link or the phone's start-up moment); with no main card (none on screen yet: the first clip peeking in, or below the
 * screen), once the list has been at rest AHEAD_AFTER_MS, so the first clip reached starts at once too; and only on a
 * quick link (a player made ahead may fetch its whole file while it waits); on a slow or not yet measured link only its
 * opening is fetched into the cache (primeClip, about a second, then freed), as the Feed's reels are. In Chrome it is made
 * on any link, and sooner: there it takes only what the one playing can spare (features/feed/clipRoom).
 */
const INSTANT = INSTANT_VIDEO === 'on';
export const PLAY_SETTLE_MS = INSTANT ? 100 : 200;
/** ...and the list at rest this long (the finger up, no coast) before a new one starts ('today'). */
const PLAY_REST_SETTLE_MS = 120;
/**
 * (INSTANT) A finger on the list that has said nothing for this long is holding it still (over twice its MOTION_EVERY_MS
 * reports and a JS-thread hold-up: a late report must never read as still).
 */
const PLAY_STILL_MS = 250;
/** (INSTANT) The card ahead waits until the main card has been playing this long (with none, the list at rest this long). */
const AHEAD_AFTER_MS = CLIPS_TAKE_TURNS ? 300 : 800;
/** (INSTANT) A coast slower than this (points a second: its last creeping moments) may have a new player made under it. */
const PLAY_MAKE_SPEED = 150;
/** (INSTANT) How many rows past those on screen a clip may be and still have its player made ahead. */
const AHEAD_ROWS = 2;
const PLAY_REST_MS = 2000;
/** A video put back from full screen stays over its card this long, while the card's own player gets to the same moment. */
const RESUME_MS = 120;
/** (INSTANT) An iPhone's card whose turn is over is held on its frame while this much of its row is on screen: less, and it is its words and an edge of picture, and the next clip's player takes its place. */
const KEPT_SHOWN = 25;
/** (INSTANT) A list not on show yet (another section, a tab behind) fetches its first clip's opening this long after its posts are in: the one in front goes first. */
const HIDDEN_FIRST_MS = 1500;
/** (INSTANT) A clip's opening in within this long says the link is quick, when nothing else has yet. */
const PRIMED_QUICK_MS = 1500;
const WEB = Platform.OS === 'web';
/** The card's own cover leaving once its clip's first frame is in (the reel's poster's fade). */
const CARD_COVER_OUT = FadeOut.duration(160);
/** ...and back over a card made ahead once the reel that grew out of it has gone (ReelBack's dissolve). */
const CARD_COVER_BACK = FadeIn.duration(200);

type CardPlayState = { id: string | null; live: boolean; ahead: string | null; kept: string | null };
const NO_CARD: CardPlayState = { id: null, live: false, ahead: null, kept: null };
/**
 * One list's playing card: which (null: none), whether it plays now or is held still, the card made ahead (INSTANT), and
 * the one that has just lost its turn and is still partly on screen (`kept`, Dec 14: held on its frame until it has gone
 * from sight, never put back to its first one under the reader's eye). Two players a list at most, all told.
 */
interface CardPlay {
  get: () => CardPlayState; set: (next: CardPlayState) => void; subscribe: (fn: () => void) => () => void;
  /** (INSTANT) The playing card's picture is up (its cover gone): the list may make the one ahead a moment later. */
  shown: (id: string) => void; onShown: (fn: ((id: string) => void) | null) => void;
  /** A clip whose player could not load it: its card has its play mark back until it does play (`shown`). */
  failed: (id: string) => void; hasFailed: (id: string) => boolean; onFailed: (fn: ((id: string) => void) | null) => void;
  /** A carousel's page has come to rest: its video, if it has one, is the card's from now on. `forget`: the card has gone. */
  turned: (id: string, at: number) => void; pageOf: (id: string) => number; forget: (id: string) => void; onTurned: (fn: ((id: string) => void) | null) => void;
  /** A tap on a carousel's video that waits its turn (another card is playing): this one plays instead. */
  ask: (id: string) => void; onAsk: (fn: ((id: string) => void) | null) => void;
  /** A browser's: each clip card hands its picture over to be watched (cardWatch.web). */
  watch: CardWatch | null;
}
function createCardPlay(watch: CardWatch | null): CardPlay {
  let state: CardPlayState = NO_CARD;
  const subs = new Set<() => void>();
  let shownFn: ((id: string) => void) | null = null;
  let failedFn: ((id: string) => void) | null = null;
  let turnedFn: ((id: string) => void) | null = null;
  let askFn: ((id: string) => void) | null = null;
  const broken = new Set<string>();
  const pages = new Map<string, number>();
  return {
    shown: (id) => { if (broken.delete(id)) subs.forEach((fn) => fn()); shownFn?.(id); },
    onShown: (fn) => { shownFn = fn; },
    failed: (id) => { if (!broken.has(id)) { broken.add(id); subs.forEach((fn) => fn()); } failedFn?.(id); },
    hasFailed: (id) => broken.has(id),
    onFailed: (fn) => { failedFn = fn; },
    turned: (id, at) => {
      if ((pages.get(id) ?? 0) === at) return;
      pages.set(id, at);
      // (Another page is another video: one that could not load says nothing about it.)
      if (broken.delete(id)) subs.forEach((fn) => fn());
      turnedFn?.(id);
    },
    pageOf: (id) => pages.get(id) ?? 0,
    forget: (id) => { pages.delete(id); },
    onTurned: (fn) => { turnedFn = fn; },
    ask: (id) => askFn?.(id),
    onAsk: (fn) => { askFn = fn; },
    watch,
    get: () => state,
    set: (next) => {
      if (next.id === state.id && next.live === state.live && next.ahead === state.ahead && next.kept === state.kept) return;
      state = next;
      subs.forEach((fn) => fn());
    },
    subscribe: (fn) => { subs.add(fn); return () => { subs.delete(fn); }; },
  };
}
const CardPlayContext = createContext<CardPlay | null>(null);
const noSubscribe = () => () => undefined;
/** This card's player: 0 none, 1 held still (the list not in front, or its turn just over), 2 playing, 3 made ahead (INSTANT). Only the card whose answer changed is drawn again. */
type CardPlayNow = 0 | 1 | 2 | 3;
function useCardPlay(postId: string): CardPlayNow {
  const play = useContext(CardPlayContext);
  const read = (): CardPlayNow => {
    if (!play || !postId) return 0;
    const now = play.get();
    return now.id === postId ? (now.live ? 2 : 1) : now.kept === postId ? 1 : now.ahead === postId ? 3 : 0;
  };
  return useSyncExternalStore(play ? play.subscribe : noSubscribe, read, read);
}
/** Whether this card's clip could not be loaded the last time it was tried. */
function useCardFailed(postId: string): boolean {
  const play = useContext(CardPlayContext);
  const read = () => !!play && !!postId && play.hasFailed(postId);
  return useSyncExternalStore(play ? play.subscribe : noSubscribe, read, read);
}

/**
 * The clip playing in its card: the app's own phone player (ClipVideo: one plays at a time, it holds still under a page
 * or another tab or with the app away), with its sound as Instagram's feed plays it (owner, Dec 19: "Videos that are
 * playing should have sound like Instagram"; Dec 26: "auto play with volume feature like instagram"): silent until the
 * sound is turned on once, then on for every one after it (features/feed/sound's useCardSoundMuted, CardSound's button
 * in the corner), the author's own level, silent if it was posted without sound; looping, stopping the person's
 * music as it plays (as every clip of ours does: ClipVideo), and if they start their music again over the card, muted
 * and playing on beside it (`yieldsToMusic`), as Instagram does, until they turn its sound back on; as the card frames it
 * (cover, from the middle, with its author's crop: as its cover and its own page show), with the cover over it until its
 * first frame is in.
 * `zooms`: its reel may grow out of it and shrink back into it here (Apple's zoom), so it keeps a view for that.
 */
const CardClip = forwardRef<ClipVideoHandle, { post: Post; live: boolean; ahead?: boolean; zooms?: boolean }>(function CardClip({ post, live, ahead = false, zooms = false }, ref) {
  // Once ready, always (as the reel: ClipPlayback): a wait for more of it, or a loop's jump back, must never put the
  // first frame back over a clip that has moved.
  const [ready, setReady] = useState(false);
  const noteReady = useCallback((ok: boolean) => setReady((was) => was || ok), []);
  const play = useContext(CardPlayContext);
  const [soundOff] = useCardSoundMuted();
  // Held under the reel it grew into (moving in): the frame that reel's clip stops on as it closes is this card's too, so
  // the reel shrinks back into the very picture it shows, and the card plays on from there once the reel has gone.
  const own = useRef<ClipVideoHandle | null>(null);
  const setRef = useCallback((h: ClipVideoHandle | null) => {
    own.current = h;
    if (typeof ref === 'function') ref(h); else if (ref) ref.current = h;
  }, [ref]);
  const liveNow = useRef(live);
  liveNow.current = live;
  // Under its reel (and while that reel shrinks back into it): held still where it stands, never "swiped away", so it
  // plays on from exactly the frame it shows once it is live again.
  const underReel = useSyncExternalStore(onReelOpenChange, () => reelCovers(post.id), () => false);
  // Under its reel, the reel's own player is shown here too, over this card's own (its back view), so the shrink back
  // lands on exactly the reel's frame: iOS takes this card's picture as the shrink starts, before any seek could show.
  // Until this card plays on again (its own player, sent to that frame as Back was pressed, plays on from it).
  const [backFrom, setBackFrom] = useState<VideoPlayer | null>(null);
  useEffect(() => onClipPlaying((uri, from) => {
    if (uri !== post.videoUrl || liveNow.current || !reelCovers(post.id) || from === own.current?.player) return;
    setBackFrom(from);
  }), [post.id, post.videoUrl]);
  useEffect(() => onClipCovered((uri, time, from) => {
    if (uri !== post.videoUrl || liveNow.current || !reelCovers(post.id)) return;
    try {
      const p = own.current?.player;
      if (!p || from === p || Math.abs(p.currentTime - time) <= 0.05) return;
      // (seek: it plays on from there, whatever the reel's own spot says: ClipVideo's `card`.)
      if (POST_VIDEOS_ON) own.current?.seek(time); else p.currentTime = time;
    } catch { /* let go */ }
  }), [post.id, post.videoUrl]);
  // Playing again; or, a card made ahead (tapped while it was not the playing one, still not it after Back), the reel gone
  // from over it: its cover again (dissolving in), before the reel's player is let go (RELEASE_LATER_MS), as ReelBack does.
  // (One held, its turn over: its own player, on that same frame by now, rather than a view of a player about to go.)
  const [backGone, setBackGone] = useState(false);
  useEffect(() => {
    if (!backFrom || (!live && underReel)) return;
    setBackFrom(null);
    if (!live && ahead) setBackGone(true);
  }, [live, ahead, underReel, backFrom]);
  useEffect(() => { if (live) setBackGone(false); }, [live]);
  const [framed, setFramed] = useState(false);
  // A player that never says its first frame is in: the cover goes a moment after it can play.
  const [late, setLate] = useState(false);
  // One that could not load says it is ready too (ClipVideo, so no page waits on it for good), with no picture at all: its
  // cover stays instead of an empty player, and a new player (a new key) tries again the next time this card is to play.
  const broke = useRef(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!ready) return undefined;
    const t = setTimeout(() => {
      let failed = false;
      try { failed = own.current?.player?.status === 'error'; } catch { /* let go */ }
      if (!failed) { setLate(true); return; }
      broke.current = true;
      // Nothing of this one to wait for: the card after it may be made ahead all the same.
      if (liveNow.current) play?.shown(post.id);
      play?.failed(post.id);
    }, 400);
    return () => clearTimeout(t);
  }, [ready]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!live || !broke.current) return;
    broke.current = false;
    setReady(false);
    setFramed(false);
    setAttempt((n) => n + 1);
  }, [live]);
  const cover = startPicture(post);
  // Made ahead (INSTANT): its cover stays over its first frame until it plays (or a reel grown out of it is up).
  const hidden = ahead && !underReel && !backFrom;
  const shown = ready && (framed || late) && !hidden;
  // One that has played, back under its first frame: its player goes back to it too, so it starts from what the card shows.
  const played = useRef(false);
  useEffect(() => {
    if (live) { played.current = true; return; }
    if (!POST_VIDEOS_ON || !hidden || !played.current) return;
    played.current = false;
    own.current?.seek(post.trimStart ?? 0);
  }, [live, hidden, post.trimStart]);
  useEffect(() => { if (shown && live) play?.shown(post.id); }, [shown, live, play, post.id]);
  if (!post.videoUrl) return null;
  return (
    // The crop's layer (the whole card without one): the clip, the reel's view of it and the cover all sit in it alike.
    <View pointerEvents="none" style={cardCropLayer(post)}>
      <ClipVideo key={attempt} ref={setRef} uri={post.videoUrl} active={live || underReel} paused={!live} muted={soundOff || !!post.muted || !live} fit="cover" trimStart={post.trimStart} trimEnd={post.trimEnd} speed={post.speed} volume={post.volume} yieldsToMusic startWhenShown={INSTANT} card={POST_VIDEOS_ON} onReady={noteReady} onFirstFrame={() => setFramed(true)} />
      {/* Where the reel grows out of the card: always there while the card has a player (empty, see-through, until Back from
          its reel hands it that reel's player): a view put in as the reel shrinks back stops Apple's shrink (simulator,
          Nov 30). Everyone else's card has the one video view. */}
      {zooms ? <VideoView player={backFrom} style={StyleSheet.absoluteFill} contentFit="cover" nativeControls={false} allowsPictureInPicture={false} /> : null}
      {!shown && cover ? (
        <Reanimated.View entering={backGone ? CARD_COVER_BACK : undefined} exiting={CARD_COVER_OUT} pointerEvents="none" style={StyleSheet.absoluteFill}>
          <ExpoImage source={{ uri: cover }} contentFit="cover" cachePolicy="memory-disk" style={StyleSheet.absoluteFill} accessible={false} />
        </Reanimated.View>
      ) : null}
    </View>
  );
});

/**
 * Instagram's sound button on a feed video, in its bottom corner while it plays: the speaker, or the speaker crossed out
 * when the sound is off. It is the one switch every clip shares (features/feed/sound), so the next video plays with sound or
 * without as it was left, until the app is closed; cards start silent until it (or a volume button) is first used. Beside the card's own tap (which
 * still opens the reel), never part of it. A video posted without sound has none.
 */
function CardSound() {
  const styles = useThemedStyles(styleDefinitions);
  const [soundOff, setSoundOff] = useCardSoundMuted();
  return (
    <Press accessibilityRole="button" accessibilityLabel={soundOff ? 'Unmute video' : 'Mute video'} hitSlop={10} onPress={() => setSoundOff((v) => !v)} style={styles.cardSound}>
      <Ionicons name={soundOff ? 'volume-mute' : 'volume-high'} size={14} color={colors.onMedia} />
    </Press>
  );
}

/** A carousel's video full screen: beside its sound button, since a tap on the video itself is the sound's (as on Instagram). */
function CardFull({ onPress }: { onPress: () => void }) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <Press accessibilityRole="button" accessibilityLabel="Watch full screen" hitSlop={{ top: 10, bottom: 10, left: 10, right: 4 }} onPress={onPress} style={[styles.cardSound, styles.cardFull]}>
      <Ionicons name="expand" size={14} color={colors.onMedia} />
    </Press>
  );
}

/** A card that was not playing, back on show after the reel it grew into: the reel's frame dissolves into its cover. */
const REEL_BACK_OUT = FadeOut.duration(200);
/** ...and one whose reel never opened lets go of this after this long. */
const REEL_BACK_UNUSED_MS = 3000;

/**
 * A clip card that was not playing when it was tapped (autoplay off, not the main card, or tapped before it started),
 * while the reel it grew into is up: the reel's own player shown in it (as CardClip's back view, with no player of its
 * own: nothing more is loaded), so the shrink back lands on exactly the reel's frame, never the card's cover (the clip's
 * first moment) and then a jump (review, Nov 30). Put in at the tap, with the reel's opening (a view put in as the reel
 * shrinks back stops Apple's shrink); once the reel has landed back in the card, it dissolves into the cover, well before
 * the reel's player is let go (RELEASE_LATER_MS).
 */
function ReelBack({ post, onGone }: { post: Post; onGone: () => void }) {
  const [from, setFrom] = useState<VideoPlayer | null>(null);
  useEffect(() => onClipPlaying((uri, p) => { if (uri === post.videoUrl && reelCovers(post.id)) setFrom(p); }), [post.id, post.videoUrl]);
  const covers = useSyncExternalStore(onReelOpenChange, () => reelCovers(post.id), () => false);
  const seen = useRef(false);
  useEffect(() => {
    if (covers) { seen.current = true; return undefined; }
    if (seen.current) { onGone(); return undefined; }
    const t = setTimeout(onGone, REEL_BACK_UNUSED_MS);
    return () => clearTimeout(t);
  }, [covers]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Reanimated.View exiting={REEL_BACK_OUT} pointerEvents="none" style={StyleSheet.absoluteFill}>
      <View style={cardCropLayer(post)}><VideoView player={from} style={StyleSheet.absoluteFill} contentFit="cover" nativeControls={false} allowsPictureInPicture={false} /></View>
    </Reanimated.View>
  );
}

/**
 * Where, on the reel's screen (W x H), the part of the clip a card shows lies: the clip as the reel draws it (filling the
 * screen, or a landscape clip's band across it; the author's crop on top), then the card's window on it (4:5, or 16:9 for a
 * landscape clip): from the clip's middle, as the card's cover crops it, or, with a crop, where the crop's layer puts it
 * (cardCropLayer). Apple's zoom lines this up with the card, so the clip grows out of the card with no jump.
 * `aspect`: the clip's width over its height (its cover's, once in; else its orientation's).
 */
export function reelPictureRect(W: number, H: number, aspect: number, landscape: boolean, crop?: MediaCrop): { x: number; y: number; width: number; height: number } {
  // An upright clip given the wide frame, or a wide one zoomed: the reel shows it in that same 16:9 box (ClipPlayback), the card's own window.
  if (landscape && inWideBox(aspect, crop)) {
    const box = wideBoxIn({ w: W, h: H });
    return { x: box.left, y: box.top, width: box.width, height: box.height };
  }
  const a = crop?.aspect || (aspect > 0 ? aspect : landscape ? 16 / 9 : 9 / 16);
  const card = cardShape(landscape ? 'landscape' : 'portrait');
  if (crop && cropped(crop)) {
    // The whole clip as each of the two draws it (clipIn; one whose crop does not say its shape fills its layer from the
    // middle): how wide, and where its middle is. The zoom is the same in both, so it changes nothing here.
    const whole = (w: number, h: number) => {
      const at = clipIn(crop, w / h);
      return { wide: Math.max(at.width * w, at.height * h * a), x: (at.left + at.width / 2) * w, y: (at.top + at.height / 2) * h };
    };
    const reel = whole(W, H);
    const small = whole(1, 1 / card);
    const width = reel.wide / small.wide;
    return { x: reel.x - small.x * width, y: reel.y - small.y * width, width, height: width / card };
  }
  // The clip's height, filling the screen ('cover') or across it ('contain', a landscape clip).
  const k = landscape ? Math.min(W / a, H) : Math.max(W / a, H);
  const width = k / Math.max(1 / a, 1 / card);
  const height = width / card;
  return { x: (W - width) / 2, y: (H - height) / 2, width, height };
}

/**
 * A person's posts page (`page`): under the caption, as plain lines (no boxes), who was on court with them ("with
 * Mira Okafor", "vs Dev Sharma", by real name since Dec 15; a tap opens that player), who is tagged (TaggedLine), and the #tags the caption does not already say
 * (a tap searches the tag). Everything the old post page showed under its picture, in the card's quiet type.
 */
function PageLines({ post, withPeople = true }: { post: Post; /** Who was on court ("Score before the photo" names them above the picture, ScoreWho). */ withPeople?: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  // Only who you blocked, never the whole app: a like elsewhere does not redraw these lines.
  const blockedIds = useBlockedIds();
  const sides = withPeople ? courtSides(post, blockedIds) : [];
  const tags = tagsNotInCaption(post.body, post.tags ?? []);
  const tagged = !!post.taggedUserIds?.some((id) => !blockedIds.includes(id));
  if (!sides.length && !tags.length && !tagged) return null;
  return (
    <View style={styles.pageLines}>
      {sides.length ? (
        // Both sides of a doubles match, "with June Park vs Mira Okafor, Dev Sharma"; each name opens its player.
        <Text numberOfLines={2} maxFontSizeMultiplier={TextScale.CARD} style={styles.pageLine}>
          {sides.map((side, s) => (
            <Text key={side.word}>
              {`${s ? ' ' : ''}${side.word} `}
              {side.list.map((w, i) => (
                <Text key={w.id}>
                  {i ? ', ' : ''}
                  <Text accessibilityRole="link" onPress={() => router.push(`/user/${w.id}`)} style={styles.pageLineName}>{shownName(w)}</Text>
                </Text>
              ))}
            </Text>
          ))}
        </Text>
      ) : null}
      {tagged ? <TaggedLine post={post} /> : null}
      {tags.length ? (
        <Text numberOfLines={2} maxFontSizeMultiplier={TextScale.CARD} style={styles.pageLine}>
          {tags.map((tag, i) => (
            <Text key={tag}>
              {i ? '  ' : ''}
              <Text accessibilityRole="link" onPress={() => router.push({ pathname: '/search', params: { q: `#${tag}` } })} style={styles.pageTag}>#{tag}</Text>
            </Text>
          ))}
        </Text>
      ) : null}
    </View>
  );
}

/** One side of who was on court: the word before them and who they were. */
interface CourtSide { word: 'with' | 'vs'; list: SessionWith[] }

/**
 * Who was on court, both sides of it (sweep Dec 15: a doubles match showed "vs" alone, its partner left out): "with" the
 * partners (everyone, on a practice), then "vs" the other side, as the stats line has both (format.ts statsChunks).
 */
function courtSides(post: Post, blockedIds: ID[]): CourtSide[] {
  const { opponents, partners } = sessionPeople(post.session, blockedIds);
  const sides: CourtSide[] = [];
  if (partners.length) sides.push({ word: 'with', list: partners });
  if (opponents.length) sides.push({ word: 'vs', list: opponents });
  return sides;
}

/**
 * "Score before the photo": who they played, over the picture, as Strava names a run's company: "vs", the first one's
 * face and everyone's name ("vs Mira Okafor"; "with" on a practice or for a partner); a tap opens that player.
 * A doubles match names both sides, "with June Park vs Mira Okafor, Dev Sharma", each name its own link: on one line
 * where it fits, the other side on a line of its own under it where it doesn't, never cut.
 */
function ScoreWho({ post }: { post: Post }) {
  const styles = useThemedStyles(styleDefinitions);
  // Only who you blocked, never the whole app: a like elsewhere does not redraw the line.
  const blockedIds = useBlockedIds();
  const users = useUsers();
  const [people, other] = courtSides(post, blockedIds);
  if (!people) return null;
  const lead = people.list[0];
  const several = people.list.length > 1;
  const face = byId(users).get(lead.id);
  const nameOf = shownName;
  const names = (side: CourtSide) => side.list.map((w, i) => (
    <Text key={w.id}>
      {i ? <Text {...UNSPOKEN}>, </Text> : null}
      <Text accessibilityRole="link" accessibilityLabel={`${side.word} ${nameOf(w)}`} accessibilityHint="Opens their profile" onPress={() => router.push(`/user/${w.id}`)}>{nameOf(w)}</Text>
    </Text>
  ));
  const first = (
    <>
      {/* Each name's own label already starts with the word ("vs Mira Okafor"): a screen reader skips the drawn one. */}
      <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.scoreWhoWord} {...UNSPOKEN}>{people.word}</Text>
      {/* One person: the whole line is their link. Several: each name opens its own player (a name's own tap wins over
          the line's, on both iPhone and the website), and the face and the space around still open the first. */}
      <Press onPress={() => router.push(`/user/${lead.id}`)} accessible={!several} accessibilityRole={several ? undefined : 'link'} accessibilityLabel={several ? undefined : `${people.word} ${nameOf(lead)}`} accessibilityHint={several ? undefined : 'Opens their profile'} style={styles.scoreWhoTap}>
        {/* The face's letters are not read out: the names say who. */}
        <View {...UNSPOKEN}><Avatar name={lead.name || lead.handle} seed={face?.avatarSeed ?? lead.id} uri={face?.avatarUrl} size={20} /></View>
        <Text numberOfLines={1} maxFontSizeMultiplier={TextScale.CARD} style={styles.scoreWhoName}>
          {several ? names(people) : nameOf(lead)}
        </Text>
      </Press>
    </>
  );
  if (!other) return <View style={styles.scoreWho}>{first}</View>;
  // Both sides: the first kept together, the other after it on the line, or under it when the two don't fit.
  return (
    <View style={styles.scoreWhoSides}>
      <View style={styles.scoreWhoSide}>{first}</View>
      <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.scoreWhoName}>
        <Text style={styles.scoreWhoWord} {...UNSPOKEN}>{`${other.word} `}</Text>
        {names(other)}
      </Text>
    </View>
  );
}

/** A person's posts page: something taken down says so above its card (its author also gets "Why? · Ask for a review"). */
function PageRemoved({ post }: { post: Post }) {
  const styles = useThemedStyles(styleDefinitions);
  if (!post.removed) return null;
  return (
    <View style={styles.pageRemoved}>
      <RemovedNote removed={post.removed} item={{ kind: 'post', id: post.id, authorId: post.authorId, clip: post.kind === 'clip' }} align="start" />
    </View>
  );
}

/** One card: a session with a photo or clip (Activities holds sessions only; a plain one falls back to its numbers). */
const GalleryCard = React.memo(function GalleryCard({ post, author, ago, me, onOpenClip, onTapClip, onOpenPhoto, near = false, follow, width, computer, flush = false, ig = false, pictureFirst = false, page = false, onPictureLayout, pictureOnly = false, scoreFirst = false, wide, spreadH, aside, foot }: CardProps) {
  const styles = useThemedStyles(styleDefinitions);
  // Only the actions, never the whole app: a card is drawn again when its own post changes, not on every change anywhere.
  const actions = useActions();
  const inStore = !!me && post.likedBy.includes(me);
  const like = useAhead(`p:${post.id}`, inStore);
  const liked = like.shown;
  // (No direction handed over: the store goes by the last tap, so two quick ones end where the last one said.)
  const cardLike: CardLike = { liked, likes: post.likedBy.length + (liked === inStore ? 0 : liked ? 1 : -1), onLike: () => like.send((on) => !on, () => actions.toggleLike(post.id)) };
  const media = hasPicture(post);
  const clip = isClip(post);
  const s = post.session;
  const stand = s ? [whatWord(s), scoreLine(s)].filter(Boolean).join(' · ') : undefined;
  const photos = !clip && post.imageUrls && post.imageUrls.length > 1 ? post.imageUrls.length : 0;
  const [photoAt, setPage] = useState(0);
  const pageNow = useRef(0);
  pageNow.current = photoAt;
  // A double tap on a picture likes it (never takes a like away); a single tap opens the photo full screen, once the
  // double-tap window has passed with no second tap (Nov 28, owner: "you should be able to tap into photos too which
  // will show a full screen version on activities"). The demo's drawn court cards have no photo to open.
  const canOpen = !clip && photoUrls(post).length > 0;
  const [bloom, setBloom] = useState(0);
  const lastTap = useRef(0);
  const pendingOpen = useRef<ReturnType<typeof setTimeout> | null>(null);
  const frameRef = useRef<View>(null);
  // The full-screen viewer turns this card's photos with it, so closing on the third puts it back on the third.
  const turnRef: TurnRef = useRef(null);
  const turnTo = useCallback((i: number) => turnRef.current?.(i), []);
  const likedNow = useRef(liked);
  likedNow.current = liked;
  const sendLike = like.send;
  const likeIt = useCallback(() => {
    if (!likedNow.current) sendLike(() => true, () => actions.toggleLike(post.id, true));
    setBloom((b) => b + 1);
  }, [actions, post.id, sendLike]);
  const slideHere = useRef<SlideHere | null>(null);
  const slideClip = useRef<ClipVideoHandle>(null);
  const webClip = useRef<WebClipHandle | null>(null);
  const openPhoto = useCallback(() => {
    const at = pageNow.current;
    const node = frameRef.current;
    const turn = photos ? turnTo : undefined;
    // On a video: where it stands, and the way to send it on to where the viewer leaves it.
    const open = (home?: TileRect) => {
      const here = slideHere.current;
      onOpenPhoto(post, at, home, turn, here ? { from: slidesOf(post)[at]?.video ? here.from() : undefined, resume: (i, to) => slideHere.current?.resume(i, to) } : undefined);
    };
    if (!node) { open(); return; }
    node.measureInWindow((x, y, w, h) => open(w > 0 && h > 0 ? { x, y, w, h } : undefined));
  }, [onOpenPhoto, post, photos, turnTo]);
  const tapPicture = () => {
    const now = Date.now();
    if (now - lastTap.current < GALLERY.doubleTap) {
      lastTap.current = 0;
      if (pendingOpen.current) { clearTimeout(pendingOpen.current); pendingOpen.current = null; }
      likeIt();
      return;
    }
    lastTap.current = now;
    if (!canOpen) return;
    if (pendingOpen.current) clearTimeout(pendingOpen.current);
    pendingOpen.current = setTimeout(() => { pendingOpen.current = null; openPhoto(); }, GALLERY.doubleTap);
  };
  useEffect(() => () => { if (pendingOpen.current) clearTimeout(pendingOpen.current); }, []);
  useEffect(() => {
    if (!SIM_DRIVER || !media || clip) return;
    simLikes.set(post.id, likeIt);
    return () => { if (simLikes.get(post.id) === likeIt) simLikes.delete(post.id); };
  }, [media, clip, post.id, likeIt]);
  // VoiceOver's own double tap is one tap to the app: liking a picture is its "Like" action instead.
  const onPictureAction = (e: AccessibilityActionEvent) => { if (e.nativeEvent.actionName === 'like') likeIt(); };
  // A clip: moving in to the reel (Apple's zoom from this picture, features/motion/moveIn), and playing by itself here
  // (the list's chooser, CardPlayContext). Its link is the same object for the card's whole life (the clips the reel
  // shows are handed over at the tap: reelHandOver), so a like never draws the card again for it.
  const zoom = useClipZoom();
  // Simulator proof: whether this clip card is drawn as the plain pressable (0) or the Link that moves in (1).
  useEffect(() => { if (SIM_DRIVER && clip) simLog(`[card] link ${zoom ? 1 : 0} ${post.id}`); }, [clip, zoom, post.id]);
  // (A carousel with videos in it plays them by itself too, the one on show: `slides`.)
  const slides = useMemo(() => (!clip && post.slideVideos ? slidesOf(post) : []), [clip, post]);
  const playable = clip ? !!post.videoUrl : slides.some((x) => x.video);
  const play = useCardPlay(clip || playable ? post.id : '');
  const playNow = useRef(play);
  playNow.current = play;
  // Whether it plays by itself here at all (in a list that chooses one, with a clip to play): then it has no play mark.
  const cardPlay = useContext(CardPlayContext);
  const clipsPlay = useClipsPlay();
  const failed = useCardFailed(playable ? post.id : '');
  const plays = POST_VIDEOS_ON && clipsPlay && !!cardPlay && playable && !failed;
  // A browser: its picture handed to the list's watcher while it is on the page.
  const watched = playable ? cardPlay?.watch : undefined;
  useEffect(() => (watched && frameRef.current ? watched(post.id, frameRef.current) : undefined), [watched, post.id]);
  // The carousel's page at rest, told to the chooser; its player stays on the last video's page, held, while a photo is on show.
  const [restAt, setRestAt] = useState(0);
  const slideCard = !clip && playable;
  useEffect(() => { if (slideCard) cardPlay?.turned(post.id, restAt); }, [slideCard, cardPlay, post.id, restAt]);
  useEffect(() => (slideCard ? () => cardPlay?.forget(post.id) : undefined), [slideCard, cardPlay, post.id]);
  const lastVideo = useRef(0);
  if (slides[restAt]?.video) lastVideo.current = restAt;
  const slideAt = lastVideo.current;
  const slide = slides[slideAt];
  // That page as a clip of its own, for the players every clip card has: whole, with its still over it until it moves.
  const slidePost = useMemo<Post | null>(() => (slide?.video ? {
    ...post, videoUrl: slide.video, thumbnailUrl: slide.picture, firstFrameUrl: undefined,
    trimStart: undefined, trimEnd: undefined, speed: undefined, volume: undefined, muted: undefined, crop: undefined,
  } : null), [post, slide?.video, slide?.picture]);
  // Instagram's (Dec 31, owner: "Everything exactly like Instagram"): a tap turns the sound on or off (two quick ones like
  // it, and leave the sound as it was); on a video waiting its turn, a tap plays it. One that does not play by itself here
  // (autoplay off) opens full screen, where it plays.
  const [, setSoundOff] = useCardSoundMuted();
  const lastSlideTap = useRef(0);
  const tapSlide = () => {
    if (!plays) { tapPicture(); return; }
    const now = Date.now();
    const second = now - lastSlideTap.current < GALLERY.doubleTap;
    lastSlideTap.current = second ? 0 : now;
    if (second) likeIt();
    if (playNow.current === 2) setSoundOff((v) => !v);
    else if (!second) { lastSlideTap.current = 0; cardPlay?.ask(post.id); }
  };
  // Full screen is the button beside the speaker (CardFull; owner, the same day: "Should be a way to view this in full
  // screen without muting the clip"): it plays on there from here, with its sound as it is.
  slideHere.current = !slideCard ? null : {
    from: () => {
      if (!slide?.video || (playNow.current !== 2 && playNow.current !== 1)) return undefined;
      const player = slideClip.current?.player ?? null;
      let at = webClip.current?.time() ?? 0;
      try { if (player) { player.pause(); at = player.currentTime; } } catch { return undefined; }
      noteLeft(slide.video, at, CARRY_MS);
      return { at, player };
    },
    resume: (index, at) => { if (index === lastVideo.current) { slideClip.current?.seek(at); webClip.current?.seek(at); } },
  };
  const videoSlides: VideoSlides | undefined = slideCard ? {
    plays,
    at: slideAt,
    player: !play || !slidePost ? null
      : WEB ? <WebCardClip key={slideAt} handle={webClip} post={slidePost} live={play === 2} ahead={play === 3} onShown={() => cardPlay?.shown(post.id)} onFailed={() => cardPlay?.failed(post.id)} />
        : <CardClip key={slideAt} ref={slideClip} post={slidePost} live={play === 2} ahead={play === 3} />,
    onRest: setRestAt,
    onTap: tapSlide,
    onAction: (e) => { if (e.nativeEvent.actionName === 'like') likeIt(); else tapSlide(); },
  } : undefined;
  const clipRef = useRef<ClipVideoHandle>(null);
  const [aspect, setAspect] = useState(0);
  const { width: screenW, height: screenH } = useWindowDimensions();
  const reelHref = useMemo(() => ({ pathname: '/reel' as const, params: { start: post.id, [MOVE_IN_PARAM]: '1' } }), [post.id]);
  const landscape = post.orientation === 'landscape';
  const align = useMemo(() => (clip ? reelPictureRect(screenW, screenH, aspect, landscape, post.crop) : undefined), [clip, screenW, screenH, aspect, landscape, post.crop]);
  const openClipHere = (zoomNow: boolean) => {
    // Playing here: the reel carries on from this very moment (clipResume), once its player has it.
    const carry = (): ReelBridge | null => {
      const uri = post.videoUrl;
      if (!uri) return null;
      const bridge: ReelBridge = { uri, player: null, cover: startPicture(post) ?? null, landscape, boxed: landscape && inWideBox(aspect, post.crop), crop: post.crop };
      // (Or one that has just lost its turn, still on the frame it stopped on.)
      if (playNow.current !== 2 && !(POST_VIDEOS_ON && playNow.current === 1)) return bridge;
      // Held on the very frame on show: the reel grows out of it (its bridge shows this player) and carries on from it.
      let at: number | undefined;
      const player = clipRef.current?.player ?? null;
      try { player?.pause(); at = player?.currentTime; } catch { at = undefined; }
      if (at !== undefined && at > 0) noteLeft(uri, at, CARRY_MS);
      return { ...bridge, player };
    };
    // Not moving in for this person: the reel opens exactly as before, from the clip's first frame (its poster's, so
    // nothing jumps; and with its sound, which the card did not have).
    if (!zoomNow && !zoom) { if (!POST_VIDEOS_ON) carry(); onOpenClip(post.id); return true; }
    const ok = onTapClip(post.id, zoomNow, zoom, carry);
    // Moving in from a card with no player of its own: it shows the reel's, for the shrink back (ReelBack).
    if (ok && zoomNow && playNow.current === 0 && Platform.OS === 'ios') setReelBack(true);
    return ok;
  };
  const [reelBack, setReelBack] = useState(false);
  const reelBackGone = useCallback(() => setReelBack(false), []);
  // A session post's description under its title, never the title again (Dec 9, owner); any other post's caption.
  const caption = postWords(post).description.replace(/\s+/g, ' ');
  // A new player's "Near you" and its Follow: followed, it folds shut as the follow block does (START_FOLD_MS), its
  // "✓ Following" still on it, so the card glides up rather than jumping 42 points in one frame (sweep Dec 15).
  // Never near, nothing is drawn (a shut Fold draws nothing).
  const nearLine = <Fold open={near} duration={START_FOLD_MS}><View style={styles.near}><NearYouTag user={author} /></View></Fold>;
  // A session's description sits right under its title and numbers, one block (Dec 9, owner: "the title and description
  // i feel should be on the same place"): the numbers' own small gap, three lines at most (the comments hold all of
  // it). Any other post's caption stays where it was, two lines.
  const captionView = (lines = s ? 3 : 2) => caption ? (
    <Pressable onPress={() => openComments(post)} accessibilityRole="button" accessibilityLabel={openCommentsWords(caption)} style={s ? styles.description : styles.caption}>
      <Text numberOfLines={lines} maxFontSizeMultiplier={TextScale.BODY} style={styles.captionText}>{caption}</Text>
    </Pressable>
  ) : null;

  if (!media) {
    return (
      <View testID="acts-plain" style={[styles.card, ig && styles.cardIg, flush && styles.cardFlush]}>
        {page ? <PageRemoved post={post} /> : null}
        <GalleryHead post={post} author={author} ago={ago} edited={page} follow={follow} />
        {nearLine}
        {s ? <GalleryStats post={post} /> : (
          // A text post: its words in the title's and numbers' place, three lines at most.
          <Pressable onPress={() => openComments(post)} accessibilityRole="button" accessibilityLabel={openCommentsWords(post.body)} style={styles.block}>
            <Text numberOfLines={3} maxFontSizeMultiplier={TextScale.BODY} style={styles.words}>{post.body}</Text>
          </Pressable>
        )}
        {s ? captionView() : null}
        {page ? <PageLines post={post} /> : null}
        <GalleryActions post={post} me={me} like={cardLike} page={page} />
      </View>
    );
  }

  // "Score before the photo" (features/inspo/score): a session's card, but never Community's lead card with its picture
  // first (headingTweaks 2D, the owner's pick) or the New post page's preview.
  const scoreLed = scoreFirst && !!s && !pictureOnly && !(pictureFirst && !ig);
  // The picture: square cornered, 4:5 portrait (Instagram's) or 16:9 when posted as landscape, cover-cropped from the centre; on a phone the column's
  // full width, on a computer as tall as the square one was, centred.
  const who = author.name?.trim().split(/\s+/)[0] || author.handle;
  const spread = wide === 'spread' && !pictureOnly;
  const frame = spread ? spreadFrame(width, spreadH, isWide(post)) : wide === 'tile' ? { width, height: pictureHeight(width, isWide(post)) } : pictureSize(width, computer, isWide(post));
  const picture = (
    <View ref={frameRef} collapsable={false} onLayout={onPictureLayout ? (e) => onPictureLayout({ y: e.nativeEvent.layout.y, h: e.nativeEvent.layout.height }) : undefined} style={[styles.photo, (!s || ig) && styles.photoUnderHead, pictureFirst && !ig && styles.photoFirst, scoreLed && styles.photoScore, frame, computer && !wide && styles.photoCentred, spread && styles.photoSpread, wide === 'tile' && styles.photoTile]}>
      {clip ? (
        <ZoomPress kind="clip" on={zoom} href={reelHref} alignmentRect={align} open={openClipHere}>
          <Pressable accessibilityRole="button" accessibilityLabel={`${who}'s clip${post.mediaLabel ? `, ${post.mediaLabel}` : ''}`} accessibilityHint="Plays it full screen" style={cropped(post.crop) ? styles.cutPicture : StyleSheet.absoluteFill}>
            <Media post={post} stand={stand} bare={ig} plays={plays} onAspect={zoom ? setAspect : undefined} />
            {play && WEB ? <WebCardClip post={post} live={play === 2} ahead={play === 3} onShown={() => cardPlay?.shown(post.id)} onFailed={() => cardPlay?.failed(post.id)} />
              : play ? <CardClip ref={clipRef} post={post} live={play === 2} ahead={play === 3} zooms={zoom && ZOOM_CAPABLE} /> : reelBack ? <ReelBack post={post} onGone={reelBackGone} /> : null}
          </Pressable>
        </ZoomPress>
      ) : null}
      {clip && play === 2 && !post.muted ? <CardSound /> : null}
      {clip ? null : (
        <Pressable
          onPress={tapPicture}
          // A picture that can't open is no stop for the website's Tab key: there is nothing for a key to do on it.
          tabIndex={WEB && !canOpen ? -1 : undefined}
          accessibilityRole={canOpen ? PICTURE_BUTTON : 'image'}
          accessibilityLabel={`${who}'s photo${post.mediaLabel ? `, ${post.mediaLabel}` : ''}${photos ? `, ${photos} photos` : ''}`}
          accessibilityHint={canOpen ? 'Opens the photo full screen' : undefined}
          accessibilityActions={[{ name: 'like', label: 'Like' }]}
          onAccessibilityAction={onPictureAction}
          style={StyleSheet.absoluteFill}
        >
          {/* (The New post page's preview is never swiped: there the cover stays one still picture, so it does not blink as photos are added.) */}
          <Media post={post} stand={stand} onPage={photos && !onPictureLayout ? setPage : undefined} onTap={WEB ? undefined : tapPicture} turnRef={photos ? turnRef : undefined} slides={videoSlides} />
          <Bloom token={bloom} />
        </Pressable>
      )}
      {photos && !onPictureLayout ? <PhotoArrows index={photoAt} count={photos} onTurn={(i) => turnRef.current?.(i, true)} /> : null}
      {videoSlides && play === 2 && slides[photoAt]?.video ? <><CardFull onPress={openPhoto} /><CardSound /></> : null}
    </View>
  );
  // Discover (ig): Instagram's order, the picture right under the header so every picture starts at the same height,
  // the actions right under it, then a session's title and numbers beside the caption.
  // headingTweaks 2D: the picture first (the band above it as on every card), then who, the title and numbers, the
  // caption and the actions, in the usual order.
  if (pictureOnly) return <View style={[styles.card, styles.cardFlush, styles.cardPictureOnly]}>{picture}</View>;
  // The website's spread (postWide): the picture on the left, the rest of the card beside it, its buttons at the foot.
  if (spread) {
    return (
      <View testID="acts-photo" style={[styles.card, flush && styles.cardFlush, styles.cardSpread]}>
        {picture}
        <View style={[styles.spreadSide, { minHeight: frame.height }]}>
          {page ? <PageRemoved post={post} /> : null}
          <GalleryHead post={post} author={author} ago={ago} edited={page} menu follow={follow} />
          {nearLine}
          {s ? <View style={styles.spreadStats}><GalleryStats post={post} three /></View> : null}
          {s ? <ScoreWho post={post} /> : null}
          {caption ? (
            <Pressable onPress={() => openComments(post)} accessibilityRole="button" accessibilityLabel={openCommentsWords(caption)} style={styles.spreadWords}>
              <Text numberOfLines={aside ? 12 : 6} maxFontSizeMultiplier={TextScale.BODY} style={[styles.captionText, styles.spreadCaption]}>{caption}</Text>
            </Pressable>
          ) : null}
          {page ? <PageLines post={post} /> : null}
          {aside === undefined ? <SpreadComments postId={post.id} max={3} /> : aside}
          <View style={styles.spreadFoot}>
            <GalleryActions post={post} me={me} like={cardLike} pop={bloom} page={page} menu={false}>{photos ? <Dots n={photos} at={photoAt} inline /> : null}</GalleryActions>
            {foot}
          </View>
        </View>
      </View>
    );
  }
  // The website's two across (postWide; owner, Dec 17: "Two across is good, will comments show under the activity like
  // heart rates etc"): the picture first, the tile's width, so a pair's pictures and the words under them start level;
  // then who, the title and numbers, who they played, two lines of words, the newest comments and the buttons. A tile
  // with less on it just ends sooner.
  if (wide === 'tile') {
    return (
      <View testID="acts-photo" style={[styles.card, styles.cardTile]}>
        {page ? <PageRemoved post={post} /> : null}
        {picture}
        <View style={styles.tileHead}><GalleryHead post={post} author={author} ago={ago} edited={page} menu follow={follow} /></View>
        {nearLine}
        {s ? <GalleryStats post={post} /> : null}
        {s ? <ScoreWho post={post} /> : null}
        {captionView(2)}
        <SpreadComments postId={post.id} max={2} compact />
        <GalleryActions post={post} me={me} like={cardLike} pop={bloom} page={page} menu={false}>{photos ? <Dots n={photos} at={photoAt} inline /> : null}</GalleryActions>
      </View>
    );
  }
  // "Score before the photo": who and when (the ••• beside them), the title, the numbers stacked, who they played; then
  // the picture, the buttons right under it, and the caption. Discover and the posts pages keep their air between posts.
  if (scoreLed) {
    return (
      <View testID="acts-photo" style={[styles.card, ig && styles.cardIg, flush && styles.cardFlush, ig && postGapOn ? styles.cardIgWords : null]}>
        {page ? <PageRemoved post={post} /> : null}
        <GalleryHead post={post} author={author} ago={ago} edited={page} menu follow={follow} />
        {nearLine}
        <GalleryStats post={post} three />
        <ScoreWho post={post} />
        {picture}
        <GalleryActions post={post} me={me} like={cardLike} pop={bloom} page={page} menu={false}>{photos ? <Dots n={photos} at={photoAt} inline={page} /> : null}</GalleryActions>
        {caption ? (
          <Pressable onPress={() => openComments(post)} accessibilityRole="button" accessibilityLabel={openCommentsWords(caption)} style={styles.captionScore}>
            <Text numberOfLines={3} maxFontSizeMultiplier={TextScale.BODY} style={[styles.captionText, styles.captionTextScore]}>{caption}</Text>
          </Pressable>
        ) : null}
        {page ? <PageLines post={post} withPeople={false} /> : null}
      </View>
    );
  }
  if (pictureFirst && !ig) {
    return (
      <View testID="acts-photo" style={[styles.card, styles.cardPictureFirst]}>
        {picture}
        <View style={styles.pictureFirstHead}><GalleryHead post={post} author={author} ago={ago} follow={follow} /></View>
        {nearLine}
        {s ? <GalleryStats post={post} inline /> : null}
        {captionView()}
        <GalleryActions post={post} me={me} like={cardLike} pop={bloom}>{photos ? <Dots n={photos} at={photoAt} /> : null}</GalleryActions>
      </View>
    );
  }
  if (ig) {
    return (
      <View testID="acts-photo" style={[styles.card, styles.cardIg, flush && styles.cardFlush, postGapOn && (s || caption) ? styles.cardIgWords : null]}>
        {page ? <PageRemoved post={post} /> : null}
        <GalleryHead post={post} author={author} ago={ago} edited={page} follow={follow} />
        {nearLine}
        {picture}
        <GalleryActions post={post} me={me} like={cardLike} pop={bloom} page={page}>{photos ? <Dots n={photos} at={photoAt} inline={page} /> : null}</GalleryActions>
        {s ? <View style={styles.igStats}><GalleryStats post={post} inline /></View> : null}
        {captionView()}
        {page ? <PageLines post={post} /> : null}
      </View>
    );
  }
  return (
    <View testID="acts-photo" style={[styles.card, flush && styles.cardFlush]}>
      <GalleryHead post={post} author={author} ago={ago} follow={follow} />
      {nearLine}
      {s ? <GalleryStats post={post} inline /> : null}
      {s ? captionView() : null}
      {picture}
      {s ? null : captionView()}
      <GalleryActions post={post} me={me} like={cardLike} pop={bloom}>{photos ? <Dots n={photos} at={photoAt} /> : null}</GalleryActions>
    </View>
  );
});

/**
 * A post's own page on the website in the wide looks (features/feed/postWide): the one post as the spread, its picture
 * `height` tall, its comments (`aside`) beside it under the words. A clip opens the reel; a photo is already as large as
 * the window allows (a double tap still likes it).
 */
export function GalleryCardSpread({ post, author, width, height, aside, foot }: { post: Post; author: User; width: number; height: number; aside: React.ReactNode; foot?: React.ReactNode }) {
  const { currentUserId } = useApp();
  const openClip = useCallback((id: string) => router.push({ pathname: '/reel', params: { start: id } }), []);
  const tapClip = useCallback(() => false, []);
  const openPhoto = useCallback(() => undefined, []);
  return <GalleryCard post={post} author={author} ago={agoInWords(post.createdAt)} me={currentUserId} onOpenClip={openClip} onTapClip={tapClip} onOpenPhoto={openPhoto} width={width} computer flush page wide="spread" spreadH={height} aside={aside} foot={foot} />;
}

/**
 * The New post page's preview (Dec 9, owner: "This page needs to be updated for newer ui"): the post exactly as
 * Community's card will show it, at the page's full width, title and description as typed. Nothing on it answers a
 * tap (it is not posted yet) but `tools`, laid over the picture (the editor and the ×).
 */
export function GalleryCardPreview({ post, author, width, tools, writing }: { post: Post; author: User; width: number; tools?: React.ReactNode;
  /**
   * The improved New post page (features/compose/newPostPage): the title and description written in place, between
   * who posts it and the session's numbers, where the card will show them. The card's own words are left out.
   */
  writing?: React.ReactNode }) {
  const styles = useThemedStyles(styleDefinitions);
  const [frame, setFrame] = useState<{ y: number; h: number } | null>(null);
  const computer = width >= GALLERY.phoneUnder;
  if (writing) {
    const s = post.session;
    return (
      <View>
        <View style={[styles.card, styles.cardFlush, styles.cardWriting]}>
          <View pointerEvents="none"><GalleryHead post={post} author={author} /></View>
          {writing}
          {s ? (
            <View pointerEvents="none" accessible accessibilityLabel={inlineWords(s)}>
              <Text numberOfLines={1} maxFontSizeMultiplier={TextScale.CARD} style={styles.inline}>
                {inlineStats(s).map((x, i) => <Text key={i} style={x.figure ? styles.inlineFigure : null}>{x.text}</Text>)}
              </Text>
            </View>
          ) : null}
        </View>
        <View>
          <View pointerEvents="none">
            <GalleryCard post={post} author={author} me={null} onOpenClip={noPreviewTap} onTapClip={noPreviewClip} onOpenPhoto={noPreviewTap} width={computer ? GALLERY.column : width} computer={computer} flush pictureOnly onPictureLayout={setFrame} />
          </View>
          {tools && frame ? <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, top: frame.y, height: frame.h }}>{tools}</View> : null}
        </View>
      </View>
    );
  }
  return (
    <View>
      <View pointerEvents="none" accessible accessibilityLabel={`Preview of your post. ${[postHeadline(post), postWords(post).title ? postWords(post).description : ''].filter(Boolean).join('. ')}`}>
        <GalleryCard post={post} author={author} me={null} onOpenClip={noPreviewTap} onTapClip={noPreviewClip} onOpenPhoto={noPreviewTap} width={computer ? GALLERY.column : width} computer={computer} flush onPictureLayout={setFrame} />
      </View>
      {tools && frame ? <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, top: frame.y, height: frame.h }}>{tools}</View> : null}
    </View>
  );
}
const noPreviewTap = () => undefined;
const noPreviewClip = () => false;

/**
 * Posting as steps, step 2 (features/compose/postFlow; owner, Dec 14 round 2: "make the post so that it looks like the
 * real post how it would"): the post drawn by the feed card's own parts, in the order of the feed it lands in, at the
 * page's full width. A session (Activities): who posts it, its title, numbers and description, the picture, the
 * actions. Any other post (Posts, Instagram's order): who posts it by name, the picture, the actions with the dots,
 * the caption. `writing` stands where the card's words stand (PostWriting's card look, the numbers inside it as
 * StepNumbers), so they are typed in place. Several photos swipe sideways as the card's do, with its dots. A session
 * with no picture yet is the card its friends see, words and numbers only. Nothing on it answers a tap but the swipe
 * and `onEdit` (a small Edit on the picture: back to step 1 on that photo).
 * Where the feed draws a session's picture card as "Score before the photo" (features/inspo/score), step 2 is drawn in
 * that card's order too (Dec 15 sweep loop, #1: "step 2 is not laid out like the post it becomes"): the ••• beside who
 * posts it, the title, the numbers stacked, the picture, the buttons right under it, then the description, typed in
 * place. For that, a session's `writing` is a maker that takes the picture and its buttons, to put between its numbers
 * and its description (PostWriting's `middle`).
 * `empty` (the new places to add a photo, features/compose/sessionPhotoLook): with no picture yet, laid in the picture's
 * own frame, where the photo will show; left out, a post with no picture has no frame, as before. `emptyHeight`: that
 * frame drawn shorter than the picture will be (look A on a screen too short for it and the line under it, app/compose).
 * In the "Score before the photo" order the frame stands where the photo will, so nothing moves when the photo lands.
 */
/** The website: a part of step 2's preview the Tab key passes over (`inert`; a phone has no Tab order to leave). */
function stepQuiet(node: View | null) {
  if (Platform.OS !== 'web' || !node) return;
  (node as unknown as HTMLElement).setAttribute?.('inert', '');
}

/** Step 2's words: drawn as they are, or made with what goes between a session's numbers and its description. */
export type StepWriting = React.ReactNode | ((middle?: React.ReactNode) => React.ReactNode);

export function GalleryStepPreview({ post, author, width, writing, onEdit, onRemove, empty, emptyHeight, startAt = 0 }: { post: Post; author: User; width: number; writing: StepWriting; onEdit?: (at: number) => void; onRemove?: (at: number) => void; empty?: React.ReactNode; emptyHeight?: number; startAt?: number }) {
  const styles = useThemedStyles(styleDefinitions);
  const computer = width >= GALLERY.phoneUnder;
  const column = computer ? GALLERY.column : width;
  const s = post.session;
  const media = hasPicture(post);
  const clip = isClip(post);
  const ig = !s;
  // "Score before the photo" draws a session's picture card in its own order (GalleryCard's scoreLed): step 2 follows it.
  const scoreLook = useScoreLook();
  const scoreLed = scoreLook && !!s && (media || !!empty) && typeof writing === 'function';
  const words = (middle?: React.ReactNode) => (typeof writing === 'function' ? writing(middle) : writing);
  const stand = s ? [whatWord(s), scoreLine(s)].filter(Boolean).join(' · ') : undefined;
  const many = !clip && post.imageUrls && post.imageUrls.length > 1 ? post.imageUrls : null;
  // Back from editing a photo, the preview opens on that photo, its dots and Edit with it.
  const [at, setAt] = useState(() => (many ? Math.max(0, Math.min(many.length - 1, startAt)) : 0));
  const shownAt = many ? Math.min(at, many.length - 1) : 0;
  const turnRef: TurnRef = useRef(null);
  const noLike: CardLike = { liked: false, likes: 0, onLike: noPreviewTap };
  const picture = media ? (
    <View style={[styles.photo, ig && styles.photoUnderHead, scoreLed && styles.photoScore, pictureSize(column, computer, isWide(post)), computer && styles.photoCentred]}>
      {many ? (
        <View style={styles.media}><Photos urls={many} label={post.mediaLabel ?? 'Photo'} onPage={setAt} initial={shownAt} turnRef={turnRef} /><PhotoArrows index={shownAt} count={many.length} onTurn={(i) => turnRef.current?.(i, true)} /></View>
      ) : (
        // A clip: no play mark (the feed plays it by itself, with none), so Edit has the corner.
        <View pointerEvents="none" style={StyleSheet.absoluteFill}><Media post={post} stand={stand} bare={ig} plays={clip} /></View>
      )}
      {/* Edit, and on a session's post a × beside it that takes the picture shown off (as the post's own top had). */}
      {onEdit || onRemove ? (
        <View style={styles.stepTools}>
          {onEdit ? (
            <Pressable accessibilityRole="button" accessibilityLabel={clip ? 'Edit the clip' : many ? `Edit photo ${shownAt + 1}` : 'Edit the photo'} hitSlop={8} onPress={() => onEdit(shownAt)} style={({ pressed }) => [styles.stepEdit, pressed && { opacity: PRESS_DIM }]}>
              <Ionicons name="crop" size={15} color={colors.onMedia} />
              <Text style={styles.stepEditText} numberOfLines={1} maxFontSizeMultiplier={TextScale.CARD}>Edit</Text>
            </Pressable>
          ) : null}
          {onRemove ? (
            <Pressable accessibilityRole="button" accessibilityLabel={clip ? 'Remove the clip' : many ? `Remove photo ${shownAt + 1}` : 'Remove the photo'} hitSlop={8} onPress={() => onRemove(shownAt)} style={({ pressed }) => [styles.stepRemove, pressed && { opacity: PRESS_DIM }]}>
              <Ionicons name="close" size={16} color={colors.onMedia} />
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </View>
  ) : empty ? (
    <View style={[styles.photo, ig && styles.photoUnderHead, scoreLed && styles.photoScore, pictureSize(column, computer), emptyHeight ? { height: emptyHeight } : null, computer && styles.photoCentred]}>{empty}</View>
  ) : null;
  // The preview's name row and buttons answer nothing: hidden from screen readers on iPhone, Android and the website, and
  // out of the website's Tab order, so neither reaches a Like on a post that is not up yet. The post is not up, so it
  // is "Just now" however long the words take, as it will be when it lands in the feed.
  // ("Score before the photo": the ••• is beside who posts it, so none at the end of the buttons.)
  const actions = (
    <View ref={stepQuiet} pointerEvents="none" aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <GalleryActions post={post} me={null} like={noLike} menu={!scoreLed}>{many ? <Dots n={many.length} at={shownAt} /> : null}</GalleryActions>
    </View>
  );
  const head = <View ref={stepQuiet} pointerEvents="none" aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants"><GalleryHead post={post} author={author} ago="Just now" menu={scoreLed} /></View>;
  if (ig) {
    return (
      <View style={[styles.card, styles.cardIg, styles.cardFlush, styles.cardWriting]}>
        {head}{picture}{actions}{words()}
      </View>
    );
  }
  if (scoreLed) {
    // Who they played (ScoreWho) under the numbers, as the card has it: its names are links there, so quiet here too.
    const who = <View ref={stepQuiet} pointerEvents="none" aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants"><ScoreWho post={post} /></View>;
    return (
      <View style={[styles.card, styles.cardFlush, styles.cardWriting]}>
        {head}{words(<>{who}{picture}{actions}</>)}
      </View>
    );
  }
  return (
    <View style={[styles.card, styles.cardFlush, styles.cardWriting]}>
      {head}{words()}{picture}{actions}
    </View>
  );
}

/**
 * A session's numbers as its feed card shows them, for step 2's words (PostWriting's `between`): one line under the title
 * on a card with a picture; with none, the card's two large figures. Where the feed draws a picture card as "Score before
 * the photo" (features/inspo/score), its numbers stacked, up to three, as that card has them.
 */
export function StepNumbers({ session, picture }: { session: SessionDetail; picture: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  const three = useScoreLook() && picture;
  if (picture && !three) {
    return (
      <View pointerEvents="none" accessible accessibilityLabel={inlineWords(session)}>
        <Text numberOfLines={1} maxFontSizeMultiplier={TextScale.CARD} style={styles.inline}>
          {inlineStats(session).map((x, i) => <Text key={i} style={x.figure ? styles.inlineFigure : null}>{x.text}</Text>)}
        </Text>
      </View>
    );
  }
  const stats = three ? threeStats(session) : twoStats(session);
  return (
    <View pointerEvents="none" style={[styles.stats, three && styles.statsScore]} accessible accessibilityLabel={stats.map((x) => `${x.label} ${x.value}${x.unit ? ` ${x.unit}` : ''}`).join(', ')}>
      {stats.map((x) => (
        <View key={x.label} style={styles.stat}>
          <Text numberOfLines={1} maxFontSizeMultiplier={TextScale.CARD} style={styles.label}>{x.label}</Text>
          <Text numberOfLines={1} maxFontSizeMultiplier={TextScale.CARD} style={styles.value}>
            {x.value}{x.unit ? <Text style={styles.unit}> {x.unit}</Text> : null}
          </Text>
        </View>
      ))}
    </View>
  );
}

/* ------------------------------------------------------------------ who played ('gallery-rollup') */

/** "today", "yesterday", "on Tuesday", "on Nov 20": when a day's sessions were, for the "who played" row. */
function dayWords(day: string): string {
  const now = new Date();
  if (day === localDay(now)) return 'today';
  if (day === previous(localDay(now))) return 'yesterday';
  const at = new Date(`${day}T12:00:00`);
  if (now.getTime() - at.getTime() < 6 * 86_400_000) return `on ${at.toLocaleDateString(undefined, { weekday: 'long' })}`;
  return `on ${at.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`;
}

/** Who ("Tomás and Nadia", "Tomás, Nadia and 2 others") and the rest (" played today"), so the people can read as people. */
function whoPlayedWords(names: string[], day: string): { who: string; rest: string } {
  const rest = ` played ${dayWords(day)}`;
  if (names.length <= 1) return { who: names[0] ?? 'Someone', rest };
  if (names.length === 2) return { who: `${names[0]} and ${names[1]}`, rest };
  if (names.length === 3) return { who: `${names[0]}, ${names[1]} and ${names[2]}`, rest };
  return { who: `${names[0]}, ${names[1]} and ${names.length - 2} others`, rest };
}

const firstName = (u: User) => u.name?.trim().split(/\s+/)[0] || `@${u.handle}`;

/**
 * The face on a drop-down's session row opens that person's profile (Dec 19, owner: "Tapping pfps here make it so you
 * can open their profile too"); yours opens your Profile tab (openPlayer, as a name or picture does elsewhere). The rest
 * of the row still opens the session, and your own keep their •••. The picture is unchanged: 28, with 8 more reach all
 * round, 44 to a finger (hitSlop on a phone; on the website, which ignores hitSlop, padding taken back by equal margins,
 * so nothing moves). Held, it dims, as FaceLink's faces do. The group's own stacked faces open their people too (FaceLink;
 * owner, Dec 19: "Anytime your click on someone's pfp it should take u to their profiel"); the rest of that row still
 * opens and closes it.
 */
const FACE_REACH = 8;
const FACE_WEB = webHitArea(FACE_REACH);
const faceWords = (u: User, me: string | null) => (u.id === me ? 'Open your profile' : `Open ${u.name?.trim() || firstName(u)}'s profile`);
function RowFace({ user: u, me }: { user: User; me: string | null }) {
  return (
    <HoldFace onPress={() => openPlayer(u.id, me)} hitSlop={FACE_REACH} accessibilityRole="link" accessibilityLabel={faceWords(u, me)} style={FACE_WEB}>
      <Avatar name={u.name} seed={u.avatarSeed} uri={u.avatarUrl} size={28} />
    </HoldFace>
  );
}
/** A screen reader on a phone hears a session row as one button, the face inside it not on its own: the face is its second action. */
const faceAction = (u: User, me: string | null, open: () => void) => ({
  accessibilityActions: [{ name: 'activate' }, { name: 'profile', label: faceWords(u, me) }],
  onAccessibilityAction: (e: AccessibilityActionEvent) => { if (e.nativeEvent.actionName === 'profile') openPlayer(u.id, me); else open(); },
});
/** People you may know folding shut (Not now): Instagram's "Suggested for you" pace, a quarter second or so (Fold shuts 50ms quicker than it opens: 250). */
const START_FOLD_MS = 300;
/** A week's drop-down's two lines shrink to fit down to this much of their size (the largest Text Size on a 375pt phone). */
const WEEK_WORDS_LEAST = 0.7;
/** Opened, at most this many sessions show before "Show all N". */
const WHO_FIRST = 5;

/** How long the "who played" row takes to open (and, a little quicker, to close): the app's Fold, its default. */
const WHO_OPEN_MS = 240;
const WHO_CLOSE_MS = 190;
/** The app's ease-out for things settling into place (Fold's, Collapse's, the folds' arrows). */
const SETTLE = REasing.bezier(0.22, 0.61, 0.36, 1);

/**
 * The row's chevron: it turns half round as the row opens and back as it closes, in step with the fold under it,
 * rather than swapping (the folds' arrows elsewhere turn the same way). Built afresh at each rest on a phone
 * (useRestKey), so a settled turn an iPhone drops can never point it the old way. Reduce Motion as the app's own
 * motion takes it (lib/useReducedMotion, the same answer Fold hears): with it, it simply points the new way.
 */
function TurningChevron({ open }: { open: boolean }) {
  const still = useAppReducedMotion();
  const turn = useSharedValue(open ? 1 : 0);
  const [restKey, landed] = useRestKey();
  const first = useRef(true);
  useEffect(() => {
    // First drawn: already pointing the right way, nothing to turn.
    if (first.current) { first.current = false; return; }
    if (still) { turn.value = open ? 1 : 0; landed(); return; }
    turn.value = withTiming(open ? 1 : 0, { duration: open ? WHO_OPEN_MS : WHO_CLOSE_MS, easing: SETTLE }, (done) => { 'worklet'; if (done) runOnJS(landed)(); });
  }, [open, turn, landed, still]);
  const style = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.value * 180}deg` }] }));
  return (
    <Reanimated.View key={restKey} style={style}>
      <Ionicons name="chevron-down" size={16} color={colors.textMuted} />
    </Reanimated.View>
  );
}

/**
 * 'gallery-rollup': the sessions without a photo by people you follow on one day, as ONE quiet row in the feed's
 * time order (their faces, then "Tomás and Nadia played today"). A tap opens their sessions in place, as small rows
 * inside the same surface on hairlines (a face, "Tomás · Evening practice", "48 min on court · 126 bpm"; never a
 * place); a tap on one opens that session's stats straight away (Nov 28, owner: "it will just open the stats instead
 * of taking to nother screen"). Another tap closes them. The band comes back after the group.
 * Opening and closing move the way the app's other in-place sections do (Nov 28, owner: "the animations when you
 * tapped like ethan played on oct 15 needs to be alot better and maych our current stuff"): the sessions fold open
 * under the row with a real height change and a fade (Fold, 240ms open, 190ms shut, the app's settle curve), so the
 * cards below glide rather than jump, and the chevron turns with them. Reduce Motion as everywhere in the app
 * (lib/useReducedMotion: since Oct 5 every phone gets the same motion, owner: "all animation should look like the one
 * on my phone"); were it honoured again, Fold's plain way: the height at once and a short fade.
 */
const WhoPlayed = React.memo(function WhoPlayed({ day, posts, users, me, open, onToggle }: { day: string; posts: Post[]; users: Map<string, User>; me: string | null; open: boolean; onToggle: (day: string) => void }) {
  const styles = useThemedStyles(styleDefinitions);
  const [all, setAll] = useState(false);
  const people = useMemo(() => [...new Set(posts.map((p) => p.authorId))].flatMap((id) => users.get(id) ?? []), [posts, users]);
  if (!people.length) return null;
  const words = whoPlayedWords(people.map(firstName), day);
  const first = posts.slice(0, WHO_FIRST);
  const rest = posts.slice(WHO_FIRST);
  const item = (p: Post) => {
    const u = users.get(p.authorId);
    if (!u || !p.session) return null;
    const title = titleOf(p, p.session);
    const line = inlineWords(p.session);
    const stats = openStats(p);
    const tap = stats ?? (() => openPost(p));
    return (
      <Pressable key={p.id} testID="who-item" onPress={tap} accessibilityRole="button" accessibilityLabel={`${u.name}, ${title}. ${line}`} accessibilityHint={stats ? 'Opens the session stats' : 'Opens the post'} {...faceAction(u, me, tap)} style={styles.wItem}>
        <RowFace user={u} me={me} />
        <View style={styles.wItemWords}>
          <Text numberOfLines={1} maxFontSizeMultiplier={TextScale.CARD} style={styles.wItemTitle}><Text style={styles.wWho}>{firstName(u)}</Text> · {title}</Text>
          <Text numberOfLines={1} maxFontSizeMultiplier={TextScale.CARD} style={styles.wItemLine}>{line}</Text>
        </View>
      </Pressable>
    );
  };
  return (
    <View testID="who-group" style={styles.wGroup}>
      <Pressable
        testID="who-played"
        onPress={() => onToggle(day)}
        accessibilityRole="button"
        accessibilityLabel={`${words.who}${words.rest}, ${open ? 'hide' : 'show'} sessions`}
        // aria-expanded rather than accessibilityState: the website reads only the aria form (VoiceOver on iPhone reads either).
        aria-expanded={open}
        style={styles.wRow}
      >
        <View style={styles.wFaces}>
          {people.slice(0, 3).map((u, i) => (
            // The first face on top, as Instagram's "liked by" faces, so no one's initials are cut.
            <View key={u.id} style={[styles.wFace, i > 0 && styles.wFaceOver, { zIndex: 3 - i }]}>
              <FaceLink userId={u.id} name={u.name}><Avatar name={u.name} seed={u.avatarSeed} uri={u.avatarUrl} size={28} /></FaceLink>
            </View>
          ))}
        </View>
        {/* Two lines at most: with larger text or several names the day ("played yesterday") wraps rather than being cut. */}
        <Text numberOfLines={2} maxFontSizeMultiplier={TextScale.CARD} style={styles.wText}>
          <Text style={styles.wWho}>{words.who}</Text>{words.rest}
        </Text>
        <TurningChevron open={open} />
      </Pressable>
      <Fold open={open} duration={WHO_OPEN_MS}>
        {first.map(item)}
        {rest.length ? (
          <>
            {/* "Show all N": the rest fold open under the first five as the button folds away. */}
            <Fold open={all} duration={WHO_OPEN_MS}>{rest.map(item)}</Fold>
            <Fold open={!all} duration={WHO_OPEN_MS}>
              <Press onPress={() => setAll(true)} accessibilityRole="button" accessibilityLabel={`Show all ${posts.length} sessions`} style={styles.wAll}>
                <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.wAllText}>Show all {posts.length}</Text>
              </Press>
            </Fold>
          </>
        ) : null}
      </Fold>
    </View>
  );
});

/* ------------------------------------------------------------------ a week's drop-down (headingTweaks 5B) */

/** The Monday ('YYYY-MM-DD') of the week a post was logged in, on this phone's clock (the app's weeks: records weekStart). */
const loggedWeek = (p: Post) => weekStart(localDay(p.createdAt));

/** "this week", "last week", "Nov 9 – 15" (the weekly recap's way). */
function weekWords(week: string): string {
  const now = new Date();
  if (week === weekStart(localDay(now))) return 'this week';
  if (week === lastWeekStart(now)) return 'last week';
  return weekRange(week);
}

/** When a session in a week's drop-down was played: "Today", "Yesterday", "Sat", or its date when outside that week ("Nov 22"). */
function playedWords(p: Post, week: string): string {
  const day = p.session?.day ?? localDay(p.createdAt);
  const now = new Date();
  if (day === localDay(now)) return 'Today';
  if (day === previous(localDay(now))) return 'Yesterday';
  const at = new Date(`${day}T12:00:00`);
  return weekStart(day) === week ? at.toLocaleDateString(undefined, { weekday: 'short' }) : at.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

/** "You", "You and Griffin", "You, Griffin and Sam", "You, Griffin and 3 others". */
function namesWords(names: string[]): string {
  if (names.length <= 1) return names[0] ?? 'Someone';
  if (names.length === 2) return `${names[0]} and ${names[1]}`;
  if (names.length === 3) return `${names[0]}, ${names[1]} and ${names[2]}`;
  return `${names[0]}, ${names[1]} and ${names.length - 2} others`;
}

/** An open week's drop-down: the sessions it showed when it was opened (kept until it is closed or the page pulled), and Show all. */
export interface WeekOpen { ids: ReadonlySet<string>; all: boolean }

/** The day a session was played, as the "who played" rows take it: its own day, unless that is still to come here (then the day it was posted). */
const playedDay = (p: Post, today: string) => {
  const day = p.session?.day;
  return day && day <= today ? day : localDay(p.createdAt);
};

/** A date as the weekly recap writes it: "Nov 9" (with `month` false, "9"). */
const shortDate = (day: string, month = true) => {
  const at = new Date(`${day}T12:00:00`);
  return month ? at.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : String(at.getDate());
};

/**
 * headingTweaks 7 'one': when a drop-down's sessions were played, for its second line: one day as the "who played" rows say
 * it ("today", "on Tuesday"), one week as the week drop-downs do ("this week", "last week", "Nov 9 – 15"), else "since Nov
 * 23" (up to today) or "Nov 2 – 15", "Oct 28 – Nov 3".
 */
function spanWords(posts: Post[]): string {
  const today = localDay(new Date());
  const days = posts.map((p) => playedDay(p, today)).sort();
  const first = days[0];
  const last = days[days.length - 1];
  if (!first || !last) return '';
  if (first === last) return dayWords(first);
  if (weekStart(first) === weekStart(last)) return weekWords(weekStart(first));
  if (last === today) return `since ${shortDate(first)}`;
  const sameMonth = first.slice(0, 7) === last.slice(0, 7);
  return `${shortDate(first)} – ${shortDate(last, !sameMonth)}`;
}

/** headingTweaks 7 'one': a session in a drop-down, the day it was played: "Today", "Yesterday", "Sat" within the week gone, else "Nov 22". */
function itemDay(p: Post): string {
  const today = localDay(new Date());
  const day = playedDay(p, today);
  if (day === today) return 'Today';
  if (day === previous(localDay(new Date()))) return 'Yesterday';
  const at = new Date(`${day}T12:00:00`);
  return Date.now() - at.getTime() < 6 * 86_400_000 ? at.toLocaleDateString(undefined, { weekday: 'short' }) : shortDate(day);
}

/**
 * headingTweaks 5B (Nov 30, owner: "bundle up in two weeks like Robert and Griffin logged 20 activities this week and I'll
 * be dropped off menu instead of each day"): one week's sessions without a photo or clip (yours and the people you
 * follow's) as ONE quiet row where that week's first such row was: the first three faces (yours first), then "You,
 * Griffin and 3 others" over "logged 20 activities this week", and the chevron. Each of its two lines is one line, so its
 * height never depends on what it holds: a later page adding to it changes the words in place, never the row. A tap
 * opens the week's sessions in place exactly as a "who played" row opens its day's (the same rows, five, then "Show all
 * 20"; the same Fold and turning chevron), each saying the day it was played ("Sat · 48m on court · 126 bpm"); a tap on
 * one opens its stats; your own keep their •••. Open, it lists what it held when opened (a page landing never grows it
 * under the thumb) until it is closed or the page pulled. "20+" while older posts of that week may still come.
 * `gap` (headingTweaks 7 'one'): the same row for the rows without a picture that sat together between two pictures
 * (`week` is then the row's key): "Tomás, Nadia and June" over "logged 4 activities this week" (spanWords: "today", "on
 * Tuesday", "since Nov 23"…), each session opened saying its day ("Sat · 48m on court").
 */
const WeekBundle = React.memo(function WeekBundle({ week, gap = false, posts, whole, users, me, open, onToggle, onAll }: {
  week: string; gap?: boolean; posts: Post[]; whole: boolean; users: Map<string, User>; me: string | null; open: WeekOpen | undefined;
  onToggle: (week: string) => void; onAll: (week: string) => void;
}) {
  const styles = useThemedStyles(styleDefinitions);
  const shown = useMemo(() => (open ? posts.filter((p) => open.ids.has(p.id)) : posts), [posts, open]);
  const people = useMemo(() => {
    const ids = [...new Set(shown.map((p) => p.authorId))];
    // You first, as he said it ("Robert and Griffin"); then the newest first, as the day rows do.
    const order = me && ids.includes(me) ? [me, ...ids.filter((id) => id !== me)] : ids;
    return order.flatMap((id) => users.get(id) ?? []);
  }, [shown, users, me]);
  if (!people.length) return null;
  const who = namesWords(people.map((u) => (u.id === me ? 'You' : firstName(u))));
  const n = shown.length;
  const count = whole ? `${n} ${n === 1 ? 'activity' : 'activities'}` : `${n}+ activities`;
  const line = `logged ${count} ${gap ? spanWords(shown) : weekWords(week)}`;
  const first = shown.slice(0, WHO_FIRST);
  const rest = shown.slice(WHO_FIRST);
  const all = !!open?.all;
  const item = (p: Post) => {
    const u = users.get(p.authorId);
    if (!u || !p.session) return null;
    const mine = p.authorId === me;
    const title = titleOf(p, p.session);
    const numbers = `${gap ? itemDay(p) : playedWords(p, week)} · ${inlineWords(p.session)}`;
    const stats = openStats(p);
    const tap = stats ?? (() => openPost(p));
    return (
      <View key={p.id} style={styles.kItem}>
        <Pressable testID={gap ? 'gap-item' : 'week-item'} onPress={tap} accessibilityRole="button" accessibilityLabel={`${mine ? 'Your' : `${u.name},`} ${title}. ${numbers}`} accessibilityHint={stats ? 'Opens the session stats' : 'Opens the post'} {...faceAction(u, me, tap)} style={styles.kItemTap}>
          <RowFace user={u} me={me} />
          <View style={styles.kItemWords}>
            <Text numberOfLines={1} maxFontSizeMultiplier={TextScale.CARD} style={styles.wItemTitle}><Text style={styles.wWho}>{mine ? 'You' : firstName(u)}</Text> · {title}</Text>
            <Text numberOfLines={1} maxFontSizeMultiplier={TextScale.CARD} style={styles.wItemLine}>{numbers}</Text>
          </View>
        </Pressable>
        {/* Your own keep their ••• (they had it as rows of their own). */}
        {mine ? (
          <Press onPress={() => openMenu(p)} style={styles.kMore} accessibilityRole="button" accessibilityLabel="More options">
            <Ionicons name="ellipsis-horizontal" size={18} color={colors.text} />
          </Press>
        ) : <View style={styles.kEnd} />}
        {/* The hairline starts at the words (DESIGN.md), as the day rows' do. */}
        <View pointerEvents="none" style={styles.kLine} />
      </View>
    );
  };
  return (
    <View testID={gap ? 'gap-group' : 'week-group'} style={styles.wGroup}>
      <Pressable
        testID={gap ? 'gap-row' : 'week-row'}
        onPress={() => onToggle(week)}
        accessibilityRole="button"
        accessibilityLabel={`${who} ${line}, ${open ? 'hide' : 'show'} sessions`}
        aria-expanded={!!open}
        style={[styles.wRow, styles.kRow]}
      >
        <View style={styles.wFaces}>
          {people.slice(0, 3).map((u, i) => (
            <View key={u.id} style={[styles.wFace, i > 0 && styles.wFaceOver, { zIndex: 3 - i }]}>
              <FaceLink userId={u.id} name={u.name}><Avatar name={u.name} seed={u.avatarSeed} uri={u.avatarUrl} size={28} /></FaceLink>
            </View>
          ))}
        </View>
        {/* One line each, so the row's height never changes with its words; at a large Text Size or on a narrow phone a
            line shrinks to fit rather than losing its end (the week's name: "last week", "Nov 9 – 15"). */}
        <View style={styles.kWords}>
          <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={WEEK_WORDS_LEAST} maxFontSizeMultiplier={TextScale.CARD} style={[styles.wText, styles.wWho]}>{who}</Text>
          <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={WEEK_WORDS_LEAST} maxFontSizeMultiplier={TextScale.CARD} style={styles.wText}>{line}</Text>
        </View>
        <TurningChevron open={!!open} />
      </Pressable>
      <Fold open={!!open} duration={WHO_OPEN_MS}>
        {first.map(item)}
        {rest.length ? (
          <>
            <Fold open={all} duration={WHO_OPEN_MS}>{rest.map(item)}</Fold>
            <Fold open={!all} duration={WHO_OPEN_MS}>
              <Press onPress={() => onAll(week)} accessibilityRole="button" accessibilityLabel={`Show all ${n} sessions`} style={styles.wAll}>
                <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.wAllText}>Show all {n}</Text>
              </Press>
            </Fold>
          </>
        ) : null}
      </Fold>
    </View>
  );
});

/* ------------------------------------------------------------------ the list */

/**
 * What the list draws: a post's card, your own photo-less session as a row, ('gallery-rollup') one "who played" row
 * per day for the sessions without a photo by people you follow, and the head of the list (connect, follow suggestions).
 */
type Row =
  | { key: string; kind: 'post'; post: Post }
  | { key: string; kind: 'own'; post: Post; joined: boolean }
  | { key: string; kind: 'rollup'; day: string; posts: Post[] }
  /** headingTweaks 5B: a week's sessions without a picture as one drop-down; `whole`: every post of that week is in. */
  | { key: string; kind: 'week'; week: string; posts: Post[]; whole: boolean }
  /**
   * headingTweaks 7 'one': the rows without a picture that sat together between two pictures (or past the last) as one
   * drop-down: their sessions, newest first, and the rows they were (`parts`).
   */
  | { key: string; kind: 'gap'; posts: Post[]; parts: Row[] }
  | { key: string; kind: 'start' };
/** headingTweaks 7 'one': the follow block, seated by the page among its own rows (one object, so it is never drawn again for nothing). */
const START_ROW: Row = { key: 'start', kind: 'start' };
/** The head of the list (follow suggestions and the rest) goes after this many items, when there are more: a gallery opens on pictures. */
const START_AFTER = 2;
/**
 * Pages asked for in a row while none of them makes the list longer: other people's plain sessions only ('gallery'),
 * or ('gallery-rollup') only more sessions for a day whose "who played" row is already there.
 */
const QUIET_PAGES = 8;

/** headingTweaks 5B: what galleryRows needs to fold weeks (useGalleryFeed works it out, and keeps it until a pull). */
export interface WeekFolds {
  /** The weeks (their Mondays) whose sessions without a picture are one drop-down. */
  fold: ReadonlySet<string>;
  /** Where each one goes: a time (ms) in the feed's order, that of its newest session when it was first placed. */
  at: ReadonlyMap<string, number>;
  /** Your own sessions logged after this (ms) keep their own rows until a pull (what you just logged is what you land on). */
  since: number;
  /** The weeks the feed's pages have wholly brought in (their drop-downs say "20", not "20+"). */
  whole: ReadonlySet<string>;
  /**
   * Sessions of a folded week that the reader had already had on screen on rows of their own (a "who played" row, your
   * own row) before their week was known to fold (it came in a page at a time): they stay on those rows, so nothing on
   * screen moves.
   */
  kept: ReadonlySet<string>;
}

/** headingTweaks 5B: a session that goes into its week's drop-down when that week folds. */
const weekMember = (post: Post, me: string | null | undefined, follows: ReadonlySet<string>, since: number) =>
  !!post.session && !hasPicture(post)
  && (post.authorId === me ? Date.parse(post.createdAt) <= since : follows.has(post.authorId) && hasSessionStats(post.session));

/**
 * headingTweaks 5B, from the posts loaded: for each week, whether it folds (its sessions without a photo or clip, the
 * people you follow's and your own, clearly outnumber those with one: at least WEEK_MORE_TIMES as many and at least
 * WEEK_LEAST of them), and the sessions that would fold into its drop-down (`members`, as the posts are ordered).
 * Judged only on what is loaded: useGalleryFeed keeps a "yes" at once but a "no" only once the week is wholly in.
 */
export function weekPlan(posts: Post[], me: string | null | undefined, follows: ReadonlySet<string>, since: number): { fold: Map<string, boolean>; members: Map<string, Post[]> } {
  const bare = new Map<string, number>();
  const pictures = new Map<string, number>();
  const members = new Map<string, Post[]>();
  for (const p of posts) {
    if (!p.session) continue;
    const week = loggedWeek(p);
    if (hasPicture(p)) { pictures.set(week, (pictures.get(week) ?? 0) + 1); continue; }
    if (p.authorId !== me && !(follows.has(p.authorId) && hasSessionStats(p.session))) continue;
    bare.set(week, (bare.get(week) ?? 0) + 1);
    if (!weekMember(p, me, follows, since)) continue;
    const of = members.get(week);
    if (of) of.push(p); else members.set(week, [p]);
  }
  const fold = new Map<string, boolean>();
  for (const week of new Set([...bare.keys(), ...pictures.keys()])) {
    const without = bare.get(week) ?? 0;
    fold.set(week, without >= WEEK_LEAST && without >= WEEK_MORE_TIMES * (pictures.get(week) ?? 0));
  }
  return { fold, members };
}

/** The next Monday (ms, this phone's midnight) after a week's Monday ('YYYY-MM-DD'). */
const weekEnd = (week: string) => {
  const d = new Date(`${week}T00:00:00`);
  d.setDate(d.getDate() + 7);
  return d.getTime();
};

/**
 * The rows: sessions only (anything else that slips in is left out); other people's as cards only with a picture,
 * yours without one as a row, the start block after the first two. `rollup` ('gallery-rollup'): other people's
 * without one, when you follow them and the session has
 * its numbers (as today's Activities pages take them), go into their day's one "who played" row, placed where the
 * day's newest of them falls in the feed's time order; a later page bringing more of that day adds to the same row.
 * The day is the one it was PLAYED (the session's own day), never the day it was posted: Saturday's match logged on
 * Monday is "played on Saturday", with Saturday's. Only a day still to come here (the player's clock a day ahead of
 * yours) falls back to the day it was posted. `startAt`: how many items go above the start block (START_AFTER, or the
 * iPhone Community's place under the first picture: headingTweaks 4A). `lead` (the iPhone Community's pictures first,
 * headingTweaks 3C): that post's card goes first, above the "who played" rows and your own sessions without one, and
 * above anything newer that came in after it was placed (a newer picture landing a second later goes under it, as
 * Instagram holds new posts until a pull); only your own sessions posted since it was placed (`since`) stay above it,
 * so what you just posted is what you land on (Instagram puts your new post on top). Every other row keeps its order,
 * and the start block counts from the lead (the rows of yours above it come on top of `startAt`).
 * `weekly` (the iPhone Community's weeks, headingTweaks 5B, with `rollup`): in each week it names, the sessions without a
 * picture (the people you follow's that a "who played" row would take, and yours logged before `since`) are ONE drop-down
 * row instead of their day rows and own rows, placed at the time it gives for that week (where its newest one was when
 * it was first placed); those it lists as `kept` (seen on rows of their own before their week was known to fold) stay
 * on those rows; everything else is exactly as without it.
 */
export function galleryRows(posts: Post[], me: string | null | undefined, showStart: boolean, rollup = false, follows: ReadonlySet<string> = new Set(), everything = false, startAt = START_AFTER, lead: { id: string; since: number } | null = null, weekly: WeekFolds | null = null): Row[] {
  const out: Row[] = [];
  // Discover's Posts (`everything`): every post as a card (a photo, a clip's cover, a text post), in the order given.
  if (everything) {
    for (const post of posts) out.push({ key: post.id, kind: 'post', post });
    if (showStart) out.splice(Math.min(START_AFTER, out.length), 0, { key: 'start', kind: 'start' });
    return out;
  }
  const days = new Map<string, Extract<Row, { kind: 'rollup' }>>();
  const today = localDay(new Date());
  // headingTweaks 5B: the folded weeks' drop-downs, gathered first so each can go in at its own time.
  const weeks = new Map<string, Extract<Row, { kind: 'week' }>>();
  const folds = (post: Post) => !!weekly && rollup && weekMember(post, me, follows, weekly.since) && weekly.fold.has(loggedWeek(post)) && !weekly.kept.has(post.id);
  if (weekly && rollup) {
    for (const post of posts) {
      if (!folds(post)) continue;
      const week = loggedWeek(post);
      let r = weeks.get(week);
      if (!r) { r = { key: `week:${week}`, kind: 'week', week, posts: [], whole: weekly.whole.has(week) }; weeks.set(week, r); }
      r.posts.push(post);
    }
  }
  const pending = [...weeks.values()]
    .map((r) => ({ r, at: weekly?.at.get(r.week) ?? Math.max(...r.posts.map((p) => Date.parse(p.createdAt))) }))
    .sort((a, b) => b.at - a.at);
  // A drop-down goes in just above the first row older than its time; past the time order (an admin's pushed-down
  // posts, last) every one still waiting goes in first.
  let lastAt = Infinity;
  let tail = false;
  const placeWeeks = (at: number) => { while (pending.length && (tail || pending[0].at > at)) out.push(pending.shift()!.r); };
  for (const post of posts) {
    if (!post.session) continue;
    // In its week's drop-down, never on a row of its own too (also once every drop-down is placed: the older sessions
    // of the last one placed come after it).
    const folded = weeks.size > 0 && folds(post);
    if (pending.length) {
      const at = Date.parse(post.createdAt);
      if (at > lastAt) tail = true;
      lastAt = at;
      if (!folded) placeWeeks(at);
    }
    if (folded) continue;
    if (hasPicture(post)) out.push({ key: post.id, kind: 'post', post });
    else if (post.authorId === me) out.push({ key: post.id, kind: 'own', post, joined: false });
    else if (rollup && follows.has(post.authorId) && hasSessionStats(post.session)) {
      const played = post.session.day;
      const day = played && played <= today ? played : localDay(post.createdAt);
      let r = days.get(day);
      if (!r) { r = { key: `day:${day}`, kind: 'rollup', day, posts: [] }; days.set(day, r); out.push(r); }
      r.posts.push(post);
    }
  }
  placeWeeks(-Infinity);
  let above = 0;
  if (lead) {
    const li = out.findIndex((r) => r.kind === 'post' && r.post.id === lead.id);
    if (li >= 0) {
      const [first] = out.splice(li, 1);
      const yoursSince = (r: Row) => (r.kind === 'own' || r.kind === 'post') && r.post.authorId === me && Date.parse(r.post.createdAt) > lead.since;
      const top = out.filter(yoursSince);
      out.splice(0, out.length, ...top, first, ...out.filter((r) => !yoursSince(r)));
      above = top.length;
    }
  }
  if (showStart) out.splice(Math.min(startAt + above, out.length), 0, { key: 'start', kind: 'start' });
  // Under another of your rows, a row sits on a hairline rather than the band (once the start block is placed).
  return out.map((r, i): Row => (r.kind === 'own' && out[i - 1]?.kind === 'own' ? { ...r, joined: true } : r));
}

interface GalleryFeedArgs {
  /** Exactly the posts Activities may show, newest first (galleryPosts). */
  posts: Post[];
  /** 'gallery-rollup': other people's sessions without a photo as one "who played" row per day. */
  rollup: boolean;
  /** A follow block after the first two items (ActivitiesStart's "Follow more players", or the page's own: `start`). */
  showStart: boolean;
  nearCount: number;
  /** "Near you" players (a new player's), whose posts carry the "Near you" line until followed. */
  near?: Set<string>;
  /** Not the page on show: nothing is marked seen. */
  paused: boolean;
  /** The follow block, when not Activities' own start (ActivitiesStart): the Community map's People you may know. */
  start?: React.ReactNode;
  /** On another page (under the Community map): the follow block always sits on the band, as every row there does. */
  inPage?: boolean;
  /** Discover's Posts: every kind of post as a card, not sessions only, in the order given. */
  everything?: boolean;
  /**
   * The iPhone's Community (headingTweaks 4A, Nov 30, owner: "ppl u may know should be shown at least under the first
   * activity with photo"): the follow block under the first item with a photo or clip, never above every picture.
   */
  startAfterPicture?: boolean;
  /** With `startAfterPicture`: the posts are in (the store's own), so the follow block's place can be kept. */
  postsIn?: boolean;
  /**
   * With `startAfterPicture` (headingTweaks 4B, Nov 30, owner: "do whatever Instagram kind would do"): following fewer
   * than FEW_FOLLOWS people, the follow block right under the first item (still never above the first picture).
   */
  fewFollowsFirst?: boolean;
  /**
   * The iPhone's Community (headingTweaks 3C, Nov 30, owner: "push the activity with the pictures up first"): the newest
   * item with a photo or clip first, above the "who played" rows and your own sessions without one. Which one leads is
   * kept from the first time it is drawn (a later page never moves anything under the thumb); a pull finds it again.
   */
  picturesFirst?: boolean;
  /**
   * With `picturesFirst`: everything that may still bring the first picture is in (the posts, and a starting player's
   * sessions near them), so having none to lead can be kept. Unset: as soon as the posts are in.
   */
  leadIn?: boolean;
  /** The first card, when it is a picture's, laid out picture first (the iPhone's Community, headingTweaks 2D). */
  leadPictureFirst?: boolean;
  /**
   * The iPhone's Community (headingTweaks 5B, Nov 30, owner: "Robert and Griffin logged 20 activities this week and I'll be
   * dropped off menu instead of each day"), with `rollup`: a week whose sessions without a picture clearly outnumber those
   * with one shows them as one drop-down (weekPlan). Which weeks, and where each goes, kept from when the posts are in
   * until a pull.
   */
  weekly?: boolean;
  /**
   * The follow block folding shut (People you may know's Not now, or its last person hidden): it closes in place, its
   * band too, everything under it gliding up, and `onStartGone` is called once it is shut (then it can go from the list
   * with nothing left to move).
   */
  startLeaving?: boolean;
  onStartGone?: () => void;
  /**
   * The follow block came in where a folded one went (a new player's own start after People you may know's Not now):
   * it unfolds in place rather than popping in, the first time only.
   */
  startCame?: { fresh: boolean };
  /**
   * The iPhone's Community (headingTweaks 7 'one', Nov 30, owner: "it should not be too many things between photos"), with
   * `rollup`: the rows without a picture that sit together between two pictures (or past the last) as one drop-down, and
   * the follow block left out of the rows (`startRow`: the page seats it with its own, useGalleryInPage).
   */
  spaced?: boolean;
  /** A person's posts page (features/posts/PostsPage): each card as GalleryCard's `page`, and each one looked at counts a view, as the old post page did. */
  page?: boolean;
  /**
   * Where older posts come from, when not the whole app's feed (AppContext loadMorePosts): `more`, whether there are
   * any; `load`, asks for the next page. A person's posts page has all its posts already (`more` false); a group's
   * feed asks the group's own pages.
   */
  paging?: GalleryPaging;
  /** The page's own empty note, shown only when it has no posts at all (with none, the gallery's own, about friends). */
  empty?: GalleryEmpty;
  /**
   * In a browser, its clip players only while its own tab is the one in front: none at all with another tab over it, not
   * even for the moment a list behind usually keeps them (the website's Community in the iPhone's order: the Feed's
   * own lists play behind it, and a browser keeps two players at most).
   */
  playsOnlyInFront?: boolean;
  /**
   * The page's own parts among the posts (its follow block here; useGalleryInPage's slots) as wide as this, the page's
   * column, rather than the cards' width: the website's Community in the iPhone's order, whose sections keep the page's
   * width as they had before, the posts keeping the width the website's Feed gives them, centred.
   */
  partsWidth?: number;
}

/** Where a gallery's older posts come from, when not the whole app's feed (useGalleryFeed's `paging`). */
export interface GalleryPaging { more: boolean; load: () => Promise<unknown> }
/** A gallery page's own empty note (useGalleryFeed's `empty`). */
export interface GalleryEmpty { icon?: React.ComponentProps<typeof Ionicons>['name']; title: string; body?: string }

/**
 * What the gallery draws and how it behaves, whichever list holds it (the Feed's own, ActivitiesList, or the Community
 * map's page in the iPhone app, useGalleryInPage): its rows, each row drawn, a clip opening the reel (once per tap),
 * older posts asked for as the end nears (with the quiet-page guard), what is on screen marked seen, the calm empty
 * note and the row at the end (a spinner, "Show older posts" or "You're all caught up").
 */
function useGalleryFeed({ posts, rollup, showStart, nearCount, near, paused, start, inPage = false, everything = false, startAfterPicture = false, postsIn = false, fewFollowsFirst = false, picturesFirst = false, leadIn = true, leadPictureFirst = false, weekly = false, startLeaving = false, onStartGone, startCame, spaced = false, page = false, paging, empty, playsOnlyInFront = false, partsWidth: partsAsked }: GalleryFeedArgs) {
  const styles = useThemedStyles(styleDefinitions);
  const scoreFirst = useScoreLook();
  const { users, currentUser, currentUserId, followingIds, actions, feed, isGuest, guestPostsFailed } = useApp();
  const usersById = useMemo(() => new Map(users.map((u) => [u.id, u])), [users]);
  const following = useMemo(() => new Set(followingIds), [followingIds]);
  // A Follow on the cards of people you don't follow (discoverPeople's CARD_FOLLOW, admins first), never on a person's
  // own posts page (their Follow is on their profile, a tap away). Whom you have asked to follow (a private account), and
  // who is blocked either way (the lists leave them out already; never a Follow for them should one slip through).
  const cardFollow = discoverPeopleFor(!!currentUser?.isAdmin).cardFollow && !page;
  const { followRequests, blockedIds, blockedMeIds } = useApp();
  const askedIds = useMemo(() => new Set(followRequests.filter((r) => r.fromId === currentUserId).map((r) => r.toId)), [followRequests, currentUserId]);
  const blockedEither = useMemo(() => new Set([...blockedIds, ...blockedMeIds]), [blockedIds, blockedMeIds]);
  // `startAfterPicture` (headingTweaks 4A): the follow block after the first item with a picture, or after the 2nd as
  // today when that picture comes sooner; with no picture among the items loaded, today's place. Kept once the posts are
  // in, so a later page never moves it under the reader's thumb; a pull (reopen) places it again.
  const startPlaced = useRef<number | null>(null);
  const [startEpoch, setStartEpoch] = useState(0);
  const pictureStart = startAfterPicture && showStart && !everything;
  // headingTweaks 3C (`picturesFirst`): the item with a picture that leads (its post id, null: none, and when it was
  // placed), kept until a pull.
  const leadPlaced = useRef<{ id: string | null; since: number } | undefined>(undefined);
  // When the first lead was placed (until a pull): your own sessions posted after it stay above whichever leads.
  const leadSince = useRef<number | null>(null);
  const leading = picturesFirst && !everything;
  // headingTweaks 4B (`fewFollowsFirst`): Instagram's suggestions come sooner for an account that follows few people.
  const fewFollows = fewFollowsFirst && following.size < FEW_FOLLOWS;
  // headingTweaks 5B (`weekly`): which weeks fold and where each drop-down goes. A week comes in a page at a time (each
  // page the next 40 posts of the whole app), so it is judged on what is in: a "yes" is kept from the first time it is
  // drawn (the phone's copy too, so a drop-down never comes apart into rows under the thumb), a "no" only once the
  // feed's pages have brought that whole week in (until then a later page may still tip it). When it tips, its sessions
  // on rows of their own that the reader has already had on screen (or scrolled past) stay on those rows (`weekKept`):
  // only the others go into its drop-down, under them, so nothing on screen moves (rows still below the screen fold
  // with it: nobody has seen them). Where each drop-down goes is kept from when it is first placed, and when the page
  // was first drawn (your own sessions logged since keep their rows). All found again on a pull.
  const weeksOn = weekly && rollup && !everything;
  const weekFold = useRef(new Map<string, boolean>());
  const weekAt = useRef(new Map<string, number>());
  const weekSince = useRef<number | null>(null);
  const weekKept = useRef(new Set<string>());
  // The rows the reader has had on screen since the last pull (their keys), and the rows as last drawn.
  const rowsSeen = useRef(new Set<string>());
  const lastRows = useRef<Row[]>([]);
  // headingTweaks 7 'one' (`spaced`): the rows without a picture that sit together between two pictures (or above the first,
  // or past the last) are drawn as one drop-down, worked out afresh from the rows each time: the rows above the reader
  // never change (a later page only brings older posts, under them; a week folding later keeps what was seen: weekKept),
  // and a drop-down keeps its key (its first row's) as a later page adds to it, so it changes its words in place. Your own
  // sessions logged since the page opened (`spacedSince`, or the lead's / the weeks' own) stay on their rows on top. A
  // day's row or a week's drop-down opened as it is (`alone`) stays on its own until a pull, so a page landing never
  // closes it into a new drop-down under the thumb.
  const oneBetween = spaced && rollup && !everything;
  const spacedSince = useRef<number | null>(null);
  const alone = useRef(new Set<string>());
  const { more: feedMore, cursor: feedCursor } = feed;
  const { rows, head } = useMemo((): { rows: Row[]; head: number } => {
    let weeks: WeekFolds | null = null;
    // The sessions on rows of their own (a "who played" row, your own row) the reader has had on screen, or has passed:
    // every row as last drawn down to the lowest one seen, and the one after it (it may be half on screen at the foot).
    const passedSessions = () => {
      const drawn = lastRows.current;
      let upTo = -1;
      drawn.forEach((r, i) => { if (rowsSeen.current.has(r.key)) upTo = i; });
      const out = new Set<string>();
      const add = (r: Row) => {
        if (r.kind === 'rollup') for (const p of r.posts) out.add(p.id);
        else if (r.kind === 'own') out.add(r.post.id);
        // (7 'one': a drop-down's rows of their own stay in it.)
        else if (r.kind === 'gap') r.parts.forEach(add);
      };
      drawn.slice(0, upTo + 2).forEach(add);
      return out;
    };
    if (weeksOn) {
      const since = weekSince.current ?? Date.now();
      weekSince.current = since;
      // How far back the feed's pages reach: every post logged after this is in (nothing older left: all of them).
      const reach = !feedMore ? -Infinity : feedCursor ? Date.parse(feedCursor) : Infinity;
      const plan = weekPlan(posts, currentUserId, following, since);
      const fold = new Set<string>();
      const at = new Map<string, number>();
      const whole = new Set<string>();
      for (const [week, yes] of plan.fold) {
        // Whole: the store's own posts are in (not only the phone's copy) and its pages reach past that Monday.
        if (postsIn && reach < Date.parse(`${week}T00:00:00`)) whole.add(week);
        // A week the pages have not reached yet (only some old posts of one player's, opened on their profile, say) is
        // judged once they reach it.
        const reached = reach < weekEnd(week);
        let kept = weekFold.current.get(week);
        const members = plan.members.get(week) ?? [];
        if (kept === undefined && reached && (yes || whole.has(week))) {
          kept = yes;
          weekFold.current.set(week, yes);
          if (yes) {
            const passed = passedSessions();
            for (const p of members) if (passed.has(p.id)) weekKept.current.add(p.id);
          }
        }
        if (!kept) continue;
        fold.add(week);
        let t = weekAt.current.get(week);
        if (t === undefined) {
          let newest = -Infinity;
          for (const p of members) if (!weekKept.current.has(p.id)) newest = Math.max(newest, Date.parse(p.createdAt));
          if (newest === -Infinity) continue;
          t = newest;
          weekAt.current.set(week, t);
        }
        at.set(week, t);
      }
      weeks = { fold, at, since, whole, kept: weekKept.current };
    }
    let lead: { id: string; since: number } | null = null;
    if (leading) {
      // (An admin's "Push to bottom" puts a post last for everyone: never the one that leads.)
      const down = demotedPosts();
      const kept = leadPlaced.current;
      // The lead is kept while it can still lead: in the list, with its picture, not pushed down. Gone (muted, blocked,
      // taken down, archived, deleted) or pushed down, the next newest picture leads (review, Nov 30: the "who played"
      // rows and People you may know would otherwise be back above every picture); the card that was there has gone or
      // moved anyway, so nothing moves that was not already moving.
      if (kept?.id && !posts.some((p) => p.id === kept.id && hasPicture(p) && !down.has(p.id))) leadPlaced.current = undefined;
      const held = leadPlaced.current;
      if (held !== undefined) lead = held.id ? { id: held.id, since: held.since } : null;
      else {
        const bare = galleryRows(posts, currentUserId, false, rollup, following, false, START_AFTER, null, weeks);
        const first = bare.find((r) => r.kind === 'post' && !down.has(r.post.id));
        const id = first && first.kind === 'post' ? first.post.id : null;
        const since = leadSince.current ?? Date.now();
        lead = id ? { id, since } : null;
        // A picture leads from the first time it is drawn, the phone's copy from last time too (review, Nov 30: kept
        // only once the store's posts were in, a newer picture landing a second after you opened the page took the top
        // of the first screen; now it goes under the lead until a pull). Having none is kept only once everything that
        // could bring one is in (a starting player's sessions near them too): until then the first picture may still lead.
        if (id || (postsIn && leadIn && bare.length)) {
          leadPlaced.current = { id, since };
          leadSince.current = since;
        }
      }
    }
    if (oneBetween) {
      const base = galleryRows(posts, currentUserId, false, rollup, following, false, START_AFTER, lead, weeks);
      if (spacedSince.current === null) spacedSince.current = Date.now();
      const since = lead?.since ?? weeks?.since ?? spacedSince.current;
      const yours = (r: Row) => (r.kind === 'own' || r.kind === 'post') && r.post.authorId === currentUserId && Date.parse(r.post.createdAt) > since;
      let top = 0;
      while (top < base.length && yours(base[top])) top += 1;
      // A row drawn on its own that the reader has had on screen, or has passed (the last one before a page lands, say),
      // stays on its own too: a later page's rows without a picture form their own drop-down under it rather than
      // folding it into a new one under the thumb.
      const drawn = lastRows.current;
      let upTo = -1;
      drawn.forEach((r, i) => { if (rowsSeen.current.has(r.key)) upTo = i; });
      // (Nothing seen yet, as right after a pull: nothing kept.)
      if (upTo >= 0) for (const r of drawn.slice(0, upTo + 2)) if (r.kind === 'rollup' || r.kind === 'own' || r.kind === 'week') alone.current.add(r.key);
      const runs = runsOf(base.map((r) => ({ key: r.key, photo: r.kind === 'post' })), top, alone.current);
      const out: Row[] = base.slice(0, top);
      let next = top;
      for (const [from, to] of runs) {
        for (; next < from; next += 1) out.push(base[next]);
        const parts = base.slice(from, to);
        if (parts.length === 1) out.push(parts[0]);
        else {
          const at = new Map<string, number>();
          const sessions = parts.flatMap((r) => (r.kind === 'rollup' || r.kind === 'week' ? r.posts : r.kind === 'own' ? [r.post] : []));
          sessions.forEach((p, i) => at.set(p.id, i));
          sessions.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt) || at.get(a.id)! - at.get(b.id)!);
          out.push({ key: `gap:${parts[0].key}`, kind: 'gap', posts: sessions, parts });
        }
        next = to;
      }
      for (; next < base.length; next += 1) out.push(base[next]);
      return { rows: out, head: top };
    }
    if (!pictureStart) return { rows: galleryRows(posts, currentUserId, showStart, rollup, following, everything, START_AFTER, lead, weeks), head: 0 };
    let at = startPlaced.current;
    if (at === null) {
      const bare = galleryRows(posts, currentUserId, false, rollup, following, false, START_AFTER, lead, weeks);
      // Counted from the lead (galleryRows puts the start block that many under it): the lead is the first picture.
      const first = lead ? 0 : bare.findIndex((r) => r.kind === 'post');
      // (Following few, it is under the first item even before any picture is in: there is no picture to stay under.)
      const least = fewFollows ? 1 : START_AFTER;
      at = first < 0 ? least : Math.max(least, first + 1);
      if (postsIn && bare.length) startPlaced.current = at;
    }
    return { rows: galleryRows(posts, currentUserId, true, rollup, following, false, at, lead, weeks), head: 0 };
  }, [posts, currentUserId, showStart, rollup, following, everything, pictureStart, postsIn, leadIn, startEpoch, leading, fewFollows, weeksOn, feedMore, feedCursor, oneBetween]); // eslint-disable-line react-hooks/exhaustive-deps
  /** headingTweaks 7 'one': the follow block, for the page to seat with its own rows (it is not among `rows` then). */
  const startRow = oneBetween && showStart ? START_ROW : null;
  /**
   * (7 'one') Its spot, as rows under the head it goes after: the one it has today (4B), counted on the rows as drawn
   * (a drop-down is one row). People you may know: after the 2nd row, never above the first picture; right under the
   * first row for someone following fewer than FEW_FOLLOWS, even before any picture is in. A new player's "Follow more
   * players": after the 2nd row.
   */
  const startAt = useMemo(() => {
    if (!startRow) return 0;
    if (!pictureStart) return START_AFTER;
    let first = -1;
    for (let i = head; i < rows.length; i++) if (rows[i].kind === 'post') { first = i - head; break; }
    const least = fewFollows ? 1 : START_AFTER;
    return first < 0 ? least : Math.max(least, first + 1);
  }, [startRow, pictureStart, rows, head, fewFollows]);
  // Anything from someone else on show (with none, the empty note says how friends' sessions show up here).
  const fromOthers = useMemo(() => rows.some((r) => r.kind === 'rollup' || ((r.kind === 'week' || r.kind === 'gap') && r.posts.some((p) => p.authorId !== currentUserId)) || (r.kind === 'post' && r.post.authorId !== currentUserId)), [rows, currentUserId]);
  // The "who played" rows opened, by day: a page arriving keeps them open (each day's row keeps its key).
  const [openDays, setOpenDays] = useState<ReadonlySet<string>>(() => new Set());
  const toggleDay = useCallback((day: string) => setOpenDays((was) => {
    const next = new Set(was);
    if (next.has(day)) next.delete(day); else { next.add(day); alone.current.add(`day:${day}`); }
    return next;
  }), []);
  const { width: screenW } = useWindowDimensions();
  const computer = screenW >= GALLERY.phoneUnder;
  // The website's wide looks (features/feed/postWide; 'today' everywhere else): every row the page's width (less its
  // margin), a post's card a spread across it, or a tile beside others (`renderRow`'s `tileW`); the page's parts the column's.
  const wideNow = usePostWide();
  const wideOn = computer && wideNow.look !== 'today';
  const cardW = wideOn ? wideNow.inner : computer ? GALLERY.column : screenW;
  const partsWidth = partsAsked ?? (wideOn ? wideNow.column : undefined);
  /** The rows that are not a post's card (who played, your own, the weeks): the page's width in the wide looks. */
  const rowW = wideOn ? partsWidth ?? cardW : cardW;

  // A clip tapped: the full-screen reel, that clip first, then the feed's clips below it, videos only.
  const postsRef = useRef(posts);
  postsRef.current = posts;
  // One push per tap: a quick double tap on a clip (Instagram habit) must not stack two reels.
  const opening = useRef(false);
  const openingReset = useRef<ReturnType<typeof setTimeout> | null>(null);
  // `zoom`: the card's own Link opens the reel, moving in (features/motion/moveIn): only the guard and the clips handed
  // over here. `on`: moving in for this person, on an iPhone without Apple's zoom (a quick fade, never the slide).
  // `carry`: the moment a card playing by itself was at, noted just before the reel opens, and what the card showed (the
  // reel's bridge: it grows out of that, never a blank page). False: refused (a second tap).
  const tapClip = useCallback((postId: string, zoom: boolean, on: boolean, carry?: () => ReelBridge | null) => {
    if (opening.current) return false;
    opening.current = true;
    if (openingReset.current) clearTimeout(openingReset.current);
    openingReset.current = setTimeout(() => { opening.current = false; }, 1000);
    const all = postsRef.current;
    const at = all.findIndex((p) => p.id === postId);
    const found = (at < 0 ? [] : all.slice(at)).filter(isClip).slice(0, 30).map((p) => p.id);
    const ids = found.length ? found : [postId];
    const bridge = carry?.() ?? null;
    if (SIM_DRIVER) simLog(`[move-in] clip tap ${postId} zoom=${zoom ? 1 : 0} on=${on ? 1 : 0} bridge=${bridge?.player ? 'player' : bridge?.cover ? 'cover' : 'none'}`);
    if (zoom || on) handReelIds(postId, ids, bridge);
    if (zoom) return true;
    router.push({ pathname: '/reel', params: { ids: ids.join(','), start: postId, ...(on ? { [MOVE_IN_PARAM]: '1' } : null) } });
    return true;
  }, []);
  const openClip = useCallback((postId: string) => { tapClip(postId, false, false); }, [tapClip]);
  // Back on show (from the reel, or any page over it): a clip can be opened again at once.
  useFocusEffect(useCallback(() => { opening.current = false; }, []));
  useEffect(() => () => { if (openingReset.current) clearTimeout(openingReset.current); }, []);

  // A photo tapped once: full screen over the list (the chats' viewer: black ground, the photo fitted, pinch to look
  // closer, swipe sideways through a post's photos, swipe down or × to put it back), opened on the photo on show and
  // growing out of where it sits. The list never moves under it, so closing lands exactly where you were. The viewer
  // is its own full-screen layer (a Modal): whichever list holds the gallery (the Feed's Activities, the iPhone's first
  // page) draws `viewerNode` anywhere in its page.
  // The card's tap waits out the double-tap window first: by then a quick tap elsewhere (the name above it, another
  // tab, For you) may have put another screen in front, and the viewer, drawn over the whole app, must not open on it:
  // `onShow` (this route in front, from its own focus) and `lookingRef` (below: this list the one in front) both say so.
  const onShow = useRef(true);
  useFocusEffect(useCallback(() => {
    onShow.current = true;
    return () => { onShow.current = false; };
  }, []));
  const [viewer, setViewer] = useState<{ post: Post; at: number; home?: TileRect; turnTo?: (i: number) => void; video?: OpenedVideo } | null>(null);
  useHoldTour(!!viewer);
  const openPhoto = useCallback((post: Post, at: number, home: TileRect | undefined, turnTo?: (i: number) => void, video?: OpenedVideo) => {
    if (!onShow.current || !lookingRef.current) return;
    if (photoUrls(post).length) setViewer({ post, at, home, turnTo, video });
  }, []);
  const closePhoto = useCallback(() => setViewer(null), []);
  const viewerNode = viewer ? (() => {
    const urls = photoUrls(viewer.post);
    const author = usersById.get(viewer.post.authorId);
    const caption = postHeadline(viewer.post)?.replace(/\s+/g, ' ');
    return (
      <PhotoViewer
        photos={urls.map((path) => ({ path, w: 4, h: 5 }))}
        start={viewer.at}
        // Every photo of a post sits in the same frame on the card, so each goes back into it, the card's photos
        // turned with the viewer's (onIndex) so the one put back is the one the frame shows. Without that only the
        // photo opened goes back; another drops away down the screen.
        homes={urls.map((_, i) => (i === viewer.at || viewer.turnTo ? viewer.home : undefined))}
        onIndex={viewer.turnTo}
        // A video among them plays there too, on from where the card's was; closed, the card's goes on from there.
        videos={viewer.post.slideVideos ? slidesOf(viewer.post).map((s) => s.video ?? '') : undefined}
        videoFrom={viewer.video?.from}
        homeRadius={0}
        caption={caption || undefined}
        who={author ? `${firstName(author)} · ${agoInWords(viewer.post.createdAt)}` : undefined}
        share={false}
        onClose={(left) => {
          if (!left || !viewer.video) { closePhoto(); return; }
          // The card's video sent to where this one is, and a moment for its frame to be up under the picture just put back.
          viewer.video.resume(left.index, left.at);
          setTimeout(closePhoto, RESUME_MS);
        }}
      />
    );
  })() : null;

  // Older posts as the end nears: the store's next page (AppContext loadMorePosts: 40 posts of the whole feed, by
  // time), with a quiet row while it is on its way. A page can bring nothing this list shows (posts from people you
  // don't follow, other people's plain sessions in 'gallery'), or ('gallery-rollup') only more sessions for a day
  // whose "who played" row is there already, so the list would not grow and would never ask again: when a page
  // lands and the list is no longer, ask again while the store has more, up to QUIET_PAGES pages in a row; past that
  // the list stops asking by itself (stalledRef: the end being reached again, as the footer or the empty note change
  // the list's length, must not start another run) and a plain "Show older posts" row asks on a tap. The run's count
  // starts over only when the list grew, on that tap, or on a pull. The store saying it has no more is the end.
  // (`paging`: a page's own source of older posts instead, its `load` kept fresh in a ref.)
  const pagedMore = paging ? paging.more : feed.more;
  const pagingRef = useRef(paging);
  pagingRef.current = paging;
  const moreRef = useRef(pagedMore);
  moreRef.current = pagedMore;
  const [loading, setLoading] = useState(false);
  const [ended, setEnded] = useState(!pagedMore);
  const [stalled, setStalled] = useState(false);
  const stalledRef = useRef(false);
  // The store's page could not be read (loadMorePosts said null: a weak signal): the run stops there and the row at the
  // end says so, with Try again; reaching the end again asks again by itself. (It was taken for a page with nothing
  // new: asked about eight times more, then "Show older posts", sweep Dec 15.)
  const [failed, setFailed] = useState(false);
  const asking = useRef(false);
  const lenRef = useRef(rows.length);
  lenRef.current = rows.length;
  // (5B) And the sessions the rows hold: a page whose sessions all go into a week's drop-down adds no row. (7 'one': only
  // the weeks' drop-downs count, in a drop-down of their own or inside one of the rows between pictures: a page that only
  // adds day rows to the drop-down past the last picture counts toward the quiet pages, so the list never asks page
  // after page for a picture that may not come.)
  const weekSessions = (r: Row): number => (r.kind === 'week' ? r.posts.length : r.kind === 'gap' ? r.parts.reduce((n, p) => n + weekSessions(p), 0) : 0);
  const sessionsIn = useMemo(() => rows.reduce((n, r) => n + (oneBetween ? weekSessions(r) : r.kind === 'start' ? 0 : r.kind === 'week' || r.kind === 'rollup' ? r.posts.length : 1), 0), [rows, oneBetween]); // eslint-disable-line react-hooks/exhaustive-deps
  const sessionsRef = useRef(sessionsIn);
  sessionsRef.current = sessionsIn;
  const askedSessions = useRef(0);
  const askedAt = useRef<number | null>(null);
  const tries = useRef(0);
  // The end reached again, in the rows of a page still held (`asking`): see onEnd.
  const endAgain = useRef(false);
  const [landed, setLanded] = useState(0);
  const loadMore = useCallback(() => {
    if (asking.current) return;
    if (!moreRef.current) { setEnded(true); return; }
    asking.current = true;
    askedAt.current = lenRef.current;
    askedSessions.current = sessionsRef.current;
    setLoading(true);
    setFailed(false);
    stalledRef.current = false;
    setStalled(false);
    const started = Date.now();
    void (async () => {
      let unread = false;
      try {
        const own = pagingRef.current;
        if (own) await own.load();
        else unread = (await actions.loadMorePosts()) === null;
      } catch { unread = true; /* the next reach of the end asks again */ }
      // Held a beat, so the row never flickers.
      const left = 600 - (Date.now() - started);
      if (left > 0) await new Promise((r) => setTimeout(r, left));
      asking.current = false;
      // Not read: no quiet page, nothing asked again now; the row says so (`failed`).
      if (unread) { askedAt.current = null; tries.current = 0; setLoading(false); setFailed(true); return; }
      setLanded((n) => n + 1);
    })();
  }, [actions]);
  // After a page lands (and the list has drawn with it): grew, done; didn't, and more is there, ask again.
  useEffect(() => {
    if (!landed || askedAt.current === null) return;
    const before = askedAt.current;
    askedAt.current = null;
    const again = endAgain.current;
    endAgain.current = false;
    if (rows.length > before) { tries.current = 0; setLoading(false); if (again) loadMore(); return; }
    if (!moreRef.current) { setEnded(true); setLoading(false); return; }
    // (5B, the iPhone's Community) Sessions came, all into a drop-down (a week's, or a day's row already there): the
    // list is no longer, so it asks on, but that was no quiet page: the run's count starts over. A week folded into one
    // row takes in seven days of pages, and "Show older posts" must not stop it halfway.
    if (weeksOn && sessionsIn > askedSessions.current) { tries.current = 0; loadMore(); return; }
    if (tries.current < QUIET_PAGES - 1) { tries.current += 1; loadMore(); return; }
    tries.current = 0;
    stalledRef.current = true;
    setLoading(false);
    setStalled(true);
  }, [landed]); // eslint-disable-line react-hooks/exhaustive-deps
  // A pull or a new page from elsewhere can bring more back.
  useEffect(() => { if (pagedMore) setEnded(false); else if (paging && !asking.current) setEnded(true); }, [pagedMore]); // eslint-disable-line react-hooks/exhaustive-deps
  /** The end of the list reached: the next page, unless a run of quiet pages stopped it (then the row's tap asks). */
  const onEnd = useCallback(() => {
    if (stalledRef.current) return;
    // Already past the page that is still being let go of: asked once it has, as the list says so once a length.
    if (asking.current && askedAt.current !== null && lenRef.current > askedAt.current) endAgain.current = true;
    loadMore();
  }, [loadMore]);
  /** A pull brought the newest again: the run's count starts over. */
  const reopen = useCallback(() => {
    tries.current = 0; stalledRef.current = false; setStalled(false); setFailed(false);
    // The follow block placed again from the fresh load (headingTweaks 4A only: kept nowhere else), and (3C) the item
    // with a picture that leads.
    // And (5B) the weeks that fold, where their drop-downs go, and your own sessions since: an open one lists what it
    // holds after the pull.
    const again = startPlaced.current !== null || leadPlaced.current !== undefined || weekSince.current !== null || spacedSince.current !== null;
    startPlaced.current = null;
    leadPlaced.current = undefined;
    leadSince.current = null;
    weekFold.current.clear();
    weekAt.current.clear();
    weekSince.current = null;
    weekKept.current = new Set();
    rowsSeen.current = new Set();
    // (7 'one': the drop-downs between the pictures worked out again from the fresh load.)
    spacedSince.current = null;
    alone.current = new Set();
    if (openWeeksRef.current.size || openGapsRef.current.size) resnap.current = true;
    if (again) setStartEpoch((x) => x + 1);
  }, []);
  const rowsRef = useRef(rows);
  rowsRef.current = rows;
  lastRows.current = rows;

  // headingTweaks 5B: the weeks' drop-downs opened, each with what it held when opened (a page landing, or a session
  // logged meanwhile, never grows one under the thumb) and whether Show all was tapped; a pull lists what each holds then.
  const [openWeeks, setOpenWeeks] = useState<ReadonlyMap<string, WeekOpen>>(() => new Map());
  const openWeeksRef = useRef(openWeeks);
  openWeeksRef.current = openWeeks;
  const resnap = useRef(false);
  const heldBy = (week: string) => {
    const r = rowsRef.current.find((x) => x.kind === 'week' && x.week === week);
    return new Set(r && r.kind === 'week' ? r.posts.map((p) => p.id) : []);
  };
  const toggleWeek = useCallback((week: string) => setOpenWeeks((was) => {
    const next = new Map(was);
    if (next.has(week)) next.delete(week);
    else { next.set(week, { ids: heldBy(week), all: false }); alone.current.add(`week:${week}`); }
    return next;
  }), []); // eslint-disable-line react-hooks/exhaustive-deps
  const showAllWeek = useCallback((week: string) => setOpenWeeks((was) => {
    const open = was.get(week);
    if (!open || open.all) return was;
    return new Map(was).set(week, { ...open, all: true });
  }), []);
  // headingTweaks 7 'one': the drop-downs between the pictures opened, by key, each the same way.
  const [openGaps, setOpenGaps] = useState<ReadonlyMap<string, WeekOpen>>(() => new Map());
  const openGapsRef = useRef(openGaps);
  openGapsRef.current = openGaps;
  const gapHeld = (key: string) => {
    const r = rowsRef.current.find((x) => x.key === key);
    return new Set(r && r.kind === 'gap' ? r.posts.map((p) => p.id) : []);
  };
  const toggleGap = useCallback((key: string) => setOpenGaps((was) => {
    const next = new Map(was);
    if (next.has(key)) next.delete(key); else next.set(key, { ids: gapHeld(key), all: false });
    return next;
  }), []); // eslint-disable-line react-hooks/exhaustive-deps
  const showAllGap = useCallback((key: string) => setOpenGaps((was) => {
    const open = was.get(key);
    if (!open || open.all) return was;
    return new Map(was).set(key, { ...open, all: true });
  }), []);
  useEffect(() => {
    if (!resnap.current) return;
    resnap.current = false;
    setOpenWeeks((was) => new Map([...was].map(([week, open]) => [week, { ...open, ids: heldBy(week) }])));
    // (A pull may leave a drop-down by another key: one that is no longer there closes.)
    setOpenGaps((was) => new Map([...was].flatMap(([key, open]) => (rowsRef.current.some((x) => x.key === key) ? [[key, { ...open, ids: gapHeld(key) }] as const] : []))));
  }, [rows]); // eslint-disable-line react-hooks/exhaustive-deps

  // Seen, as Home's pages are (Oct 7, owner: "don't keep seeing the same videos"): a card, your own row or a "who
  // played" row on screen for GLANCE_MS while this list is the one in front (its page on show, its route on top, no
  // tutorial over it, the app open) goes in this phone's seen list (features/feed/seenPosts), so the Feed's
  // Activities card stops counting it as new and For you deals it below what you have not seen yet. A "who played"
  // row counts for each session in it. As a card or your own row leaves the screen the server is told the same, with
  // how long it was there (noteFeedSignal, as Home's endViewing). A row flown past mid-fling is neither.
  const focused = useIsFocused();
  const touring = useTourOpen();
  const [appActive, setAppActive] = useState(AppState.currentState === 'active');
  useEffect(() => { const sub = AppState.addEventListener('change', (next) => setAppActive(next === 'active')); return () => sub.remove(); }, []);
  const looking = focused && !touring && !paused && appActive;
  const lookingRef = useRef(looking);
  lookingRef.current = looking;
  // A photo open full screen covers the list: nothing plays on, heard but unseen, under it.
  const viewing = !!viewer;
  const viewingRef = useRef(viewing);
  viewingRef.current = viewing;
  // ...and one of a carousel with videos keeps the card's player, held on its frame: the video goes on in it once closed.
  const viewingVideo = useRef(false);
  viewingVideo.current = !!viewer?.video;
  const meRef = useRef(currentUserId);
  meRef.current = currentUserId;
  const actionsRef = useRef(actions);
  actionsRef.current = actions;
  const pageRef = useRef(page);
  pageRef.current = page;
  // The rows on screen now (by key), and the ones being looked at since when.
  const onScreen = useRef<string[]>([]);
  const views = useRef(new Map<string, { since: number; glance: ReturnType<typeof setTimeout> | null }>());
  const startView = useCallback((key: string) => {
    if (views.current.has(key)) return;
    const view: { since: number; glance: ReturnType<typeof setTimeout> | null } = { since: Date.now(), glance: null };
    view.glance = setTimeout(() => {
      view.glance = null;
      const r = rowsRef.current.find((x) => x.key === key);
      const shown = !r || r.kind === 'start' ? [] : r.kind === 'rollup' || r.kind === 'week' || r.kind === 'gap' ? r.posts : [r.post];
      for (const p of shown) markSeen(meRef.current, `p:${p.id}`);
      // (A person's posts page: a view counted, as the old post page counted the page on show.)
      if (pageRef.current && r?.kind === 'post') actionsRef.current.recordView('post', r.post.id);
    }, GLANCE_MS);
    views.current.set(key, view);
  }, []);
  const endView = useCallback((key: string) => {
    const view = views.current.get(key);
    if (!view) return;
    views.current.delete(key);
    if (view.glance) { clearTimeout(view.glance); return; }
    const r = rowsRef.current.find((x) => x.key === key);
    if (!r || (r.kind !== 'post' && r.kind !== 'own')) return;
    const seconds = (Date.now() - view.since) / 1000;
    actionsRef.current.noteFeedSignal({ kind: 'post', id: r.post.id, seen: true, watched: seconds, skipped: seconds < 1.5 });
  }, []);
  /** The keys of the gallery's rows on screen now (the follow block never counts), from the list's viewability. */
  const onScreenNow = useCallback((now: string[]) => {
    // (5B: what the reader has had on screen keeps its row should its week fold later.)
    for (const key of now) rowsSeen.current.add(key);
    for (const key of onScreen.current) if (!now.includes(key)) endView(key);
    // A card coming on screen: whether its post may leave the app as a picture is asked now (one question, kept ten
    // minutes), so its ••• menu opens with the Image tile already there rather than a wheel (features/share/openOutside).
    for (const key of now) {
      if (onScreen.current.includes(key)) continue;
      const r = rowsRef.current.find((x) => x.key === key);
      if (r && (r.kind === 'post' || r.kind === 'own')) warmOpenOutside(r.post, meRef.current);
    }
    onScreen.current = now;
    if (lookingRef.current) now.forEach(startView);
  }, [startView, endView]);
  useEffect(() => {
    if (looking) onScreen.current.forEach(startView);
    else [...views.current.keys()].forEach(endView);
  }, [looking, startView, endView]);
  useEffect(() => () => { [...views.current.keys()].forEach(endView); }, [endView]);

  // The clip card playing by itself (FEED_AUTOPLAY; see CardClip): of the rows at least PLAY_SHOWN% on screen
  // for PLAY_SETTLE_MS (the list's second viewability pair, onPlayable), the topmost clip; only while this list is the one
  // in front (`looking`), held still at once when it is not and let go after PLAY_REST_MS of that.
  const autoplay = useClipsPlay();
  const autoplayRef = useRef(autoplay);
  autoplayRef.current = autoplay;
  const told = useRef({ onVisible: (_keys: string[]) => undefined as void, onPlayable: (_keys: string[]) => undefined as void, onMoving: (_now: boolean, _how?: PaneMotion) => undefined as void });
  // A browser's list: its clips watched by their own pictures (top first, as the phone's rows are; at the very end of the
  // list the last of them, which the one above would otherwise keep still for good in a tall window).
  const inOrder = (ids: string[]) => rowsRef.current.flatMap((r) => (r.kind === 'post' && ids.includes(r.key) ? [r.key] : []));
  const watch = useCardWatch(autoplay && looking, { shown: PLAY_SHOWN, settleMs: PLAY_SETTLE_MS }, {
    onVisible: (ids) => told.current.onVisible(inOrder(ids)),
    onPlayable: (ids, atEnd) => told.current.onPlayable(atEnd ? inOrder(ids).reverse() : inOrder(ids)),
    onMoving: (now, how) => told.current.onMoving(now, how),
  });
  const cardPlay = useMemo(() => createCardPlay(watch), [watch]);
  const candidate = useRef<string | null>(null);
  const asked = useRef<string | null>(null);
  const playableKeys = useRef<string[]>([]);
  // A browser's clips that could not be loaded: passed over, so the next one on screen plays instead. Tried again once off
  // screen and back, with this list back in front, or the browser back online. (A phone's card tries again by itself.)
  const passOver = useRef(new Set<string>());
  const restTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // A finger on the list, or the list coasting (PaneScroller's onMoving): a new card never starts then, only once it is at
  // rest (PLAY_REST_SETTLE_MS later): a player's first moments hold the phone, and the scroll under the finger stuttered
  // (simulator proof, Nov 30: a fifth of a second as a card started mid-drag). Stopping one never waits.
  const moving = useRef(false);
  const settleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // (INSTANT) How the list moves (PaneScroller's PaneMotion), when it last said, and the rows with any of them on screen.
  const motion = useRef<PaneMotion & { at: number }>({ speed: 0, down: true, finger: false, fast: false, at: 0 });
  const stillTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const visibleKeys = useRef<string[]>([]);
  const keepable = useRef<string[]>([]);
  // (INSTANT) Whether the list says how it moves (PaneScroller with `motionReports`): a list that only says "moving" and
  // "stopped" (the Posts page's FlatList) never tells a flying list from a still finger, so its cards keep the old rule
  // (a new one only at rest). Learned from its first "moving"; until then (at rest) either rule is the same.
  const reports = useRef(true);
  // (INSTANT) When the list last came to rest (or was first drawn): with no main card, the card ahead waits on this.
  const restAt = useRef(Date.now());
  /** (INSTANT) rest: not moving; still: a finger holding it still; slow; fast: flying. */
  const motionLevel = (): 'rest' | 'still' | 'slow' | 'fast' => {
    if (!moving.current) return 'rest';
    // Flying is never still, however late the next report is (the JS thread held up as rows mount); a coast never is.
    if (motion.current.fast) return 'fast';
    if (motion.current.finger && Date.now() - motion.current.at > PLAY_STILL_MS) return 'still';
    return 'slow';
  };
  // (INSTANT) When the playing card's picture came up, the timer for the card ahead, and the opening being fetched.
  const shownAt = useRef<{ id: string | null; at: number }>({ id: null, at: 0 });
  const aheadTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const priming = useRef<{ id: string; stop: () => void } | null>(null);
  const primed = useRef(new Set<string>());
  const primedQuick = useRef(false);
  const settleRef = useRef(() => undefined as void);
  /** The rows on screen: on a phone, any part of them (onVisible); in a browser the list says only those half on it, the watcher the clips. */
  const rowsSeenNow = () => (WEB ? [...onScreen.current, ...visibleKeys.current] : visibleKeys.current);
  /** (INSTANT) Fetches just the opening of a clip card's file into the player's cache (a slow or unmeasured link). */
  const primeAhead = (postId: string) => {
    if (priming.current?.id === postId || primed.current.has(postId)) return;
    // (Two lists may start with the same clip.)
    const known = rowsRef.current.find((x) => x.kind === 'post' && x.post.id === postId);
    const ofIt = known?.kind === 'post' ? videoOf(known.post, cardPlay.pageOf(postId)) : null;
    if (POST_VIDEOS_ON && ofIt && openingCached(ofIt.uri)) return;
    priming.current?.stop();
    if (!ofIt) { priming.current = null; return; }
    const { uri, from } = ofIt;
    primed.current.add(postId);
    if (SIM_DRIVER) simLog(`[card] prime ${postId} ${linkState()}`);
    const job = { id: postId, stop: () => undefined as void };
    const asked = Date.now();
    priming.current = job;
    job.stop = primeClip(uri, from, PRIME_LIMITS, (ok) => {
      if (ok) noteOpeningCached(uri); else primed.current.delete(postId);
      if (priming.current === job) priming.current = null;
      // In quickly, before any clip has said how quick the link is: quick enough for this one's player to wait ready too.
      if (ok && Date.now() - asked < PRIMED_QUICK_MS) { primedQuick.current = true; settleRef.current(); }
    });
  };
  /** The list's first clip, before any has played in it (Dec 14): fetched as soon as the posts are in, not a moment after. */
  const firstDue = () => POST_VIDEOS_ON && shownAt.current.id === null;
  /**
   * (INSTANT) The clip card to make ahead: the next clip past `from` the way the list is going (the first clip on screen,
   * with no main card), on screen or within AHEAD_ROWS rows of it.
   */
  const aheadOf = (from: string | null): string | null => {
    const rs = rowsRef.current;
    const at = (key: string) => rs.findIndex((r) => r.key === key);
    const seen = rowsSeenNow().map(at).filter((i) => i >= 0);
    // The posts just in, before the list has said what is on screen: it opens at its top (a posts page, on the tapped post).
    if (!seen.length && firstDue() && !pageRef.current) seen.push(0);
    if (!seen.length) return null;
    const first = Math.min(...seen);
    const last = Math.max(...seen);
    const clipAt = (i: number): string | null => {
      const r = rs[i];
      return r && r.kind === 'post' && r.post.id !== from && videoOf(r.post, cardPlay.pageOf(r.post.id)) && !passOver.current.has(r.post.id) ? r.post.id : null;
    };
    const fromAt = from ? rs.findIndex((r) => (r.kind === 'post' || r.kind === 'own') && r.post.id === from) : -1;
    if (fromAt < 0) {
      // No main card: the first clip on screen, else the first coming up below it.
      for (let i = first; i <= Math.min(rs.length - 1, last + AHEAD_ROWS); i++) { const id = clipAt(i); if (id) return id; }
      return null;
    }
    if (motion.current.down) {
      for (let i = fromAt + 1; i <= Math.min(rs.length - 1, last + AHEAD_ROWS); i++) { const id = clipAt(i); if (id) return id; }
    } else {
      for (let i = fromAt - 1; i >= Math.max(0, first - AHEAD_ROWS); i--) { const id = clipAt(i); if (id) return id; }
    }
    return null;
  };
  /** (INSTANT) A post's row is on screen or within AHEAD_ROWS rows of it. */
  const nearScreen = (postId: string): boolean => {
    const rs = rowsRef.current;
    const seen = rowsSeenNow().map((key) => rs.findIndex((r) => r.key === key)).filter((i) => i >= 0);
    if (!seen.length) return false;
    const at = rs.findIndex((r) => (r.kind === 'post' || r.kind === 'own') && r.post.id === postId);
    return at >= Math.min(...seen) - AHEAD_ROWS && at <= Math.max(...seen) + AHEAD_ROWS && at >= 0;
  };
  const settlePlay = useCallback(() => {
    const was = cardPlay.get();
    const stopRest = () => { if (restTimer.current) { clearTimeout(restTimer.current); restTimer.current = null; } };
    let next: CardPlayState;
    const inFront = lookingRef.current && !viewingRef.current;
    // A reel moved in out of the card playing here (or the one made ahead) is up (reelHandOver): the card is held on its
    // frame, its player kept, until that reel has gone, even with this list back in front (Back: the reel shrinking into it).
    const underReel = reelCovers(was.id) || reelCovers(was.ahead) || reelCovers(was.kept);
    if (!autoplayRef.current) { stopRest(); next = NO_CARD; }
    else if (inFront && !underReel && INSTANT && reports.current) {
      stopRest();
      const level = motionLevel();
      // A new player is made only with the list at rest, held still, or in a coast's last creep; never flying, never under a
      // moving finger (a player's first moments hold the phone: simulator, Nov 30). Starting one already made is only
      // play(), so it may happen under a slow finger too (the reel pager does the same).
      // (A browser makes its players off the page's own thread: there, only never while the list flies.)
      const canMake = WEB ? level !== 'fast' : level === 'rest' || level === 'still' || (level === 'slow' && !motion.current.finger && motion.current.speed < PLAY_MAKE_SPEED);
      const made = (x: string | null) => !!x && (x === was.id || x === was.ahead || x === was.kept);
      const c = candidate.current;
      const id = c === was.id ? c : c && level !== 'fast' && (made(c) || canMake) ? c : null;
      // The card that was playing, its turn over but part of it still on screen: held on its frame till it has gone.
      const last = was.id && was.id !== id ? was.id : was.kept;
      const kept = POST_VIDEOS_ON && last && last !== id && !passOver.current.has(last) && (WEB ? visibleKeys : keepable).current.includes(last) ? last : null;
      const want = aheadOf(id ?? kept);
      // Only once the main card has been playing AHEAD_AFTER_MS (never both made at once); with no main card, once the list
      // has been at rest that long (the first clip reached: peeking in at the foot of the screen, or just below it).
      const playingFor = id ? (shownAt.current.id === id ? Date.now() - shownAt.current.at : -1)
        : !was.id && level === 'rest' ? Date.now() - restAt.current : -1;
      // (Where it takes only what the one playing can spare, features/feed/clipRoom: with none playing, at once.)
      const aheadDue = playingFor >= AHEAD_AFTER_MS || (!id && !was.id && level === 'rest' && firstDue()) || (CLIPS_TAKE_TURNS && !id);
      if (aheadTimer.current) { clearTimeout(aheadTimer.current); aheadTimer.current = null; }
      if (want && !made(want) && !aheadDue && playingFor >= 0 && playingFor < AHEAD_AFTER_MS) {
        aheadTimer.current = setTimeout(() => { aheadTimer.current = null; settlePlay(); }, AHEAD_AFTER_MS - playingFor + 10);
      }
      let ahead: string | null = null;
      // No main card for a moment (between two, mid-scroll): the card made ahead stays the one ahead while it is still
      // near the screen (handing that place to the card that was playing let go of the very one coming up).
      const wasAhead = was.ahead && !passOver.current.has(was.ahead) ? was.ahead : null;
      if (!id && wasAhead && nearScreen(wasAhead)) ahead = wasAhead;
      else if (want && made(want)) ahead = want;
      else if (want && canMake && aheadDue) {
        // A whole player only on a quick link; otherwise just its opening, fetched and let go. (The list's first post, about
        // to be the one that plays: its player itself, made once rather than its opening fetched twice.)
        const atTop = firstDue() && rowsRef.current[0]?.key === want;
        const link = linkState();
        // (Two players at most: while the one before is still in sight, this one's opening is only fetched.)
        // (On any link where a clip waiting takes only what the one playing can spare, features/feed/clipRoom.)
        if (!(id && kept) && (CLIPS_TAKE_TURNS || link === 'quick' || (POST_VIDEOS_ON && link === 'unknown' && (atTop || primedQuick.current)))) ahead = want; else primeAhead(want);
      }
      // Flying or under a moving finger: the one already made ahead is kept (never let go mid-scroll for nothing).
      else if (!canMake && wasAhead && wasAhead !== id) ahead = wasAhead;
      next = { id, live: !!id, ahead: ahead === id || ahead === kept || (id && kept) ? null : ahead, kept };
      // Its own player fetches it from here on: never both at once.
      const fetching = priming.current;
      if (POST_VIDEOS_ON && fetching && (fetching.id === next.id || fetching.id === next.ahead)) { fetching.stop(); priming.current = null; primed.current.delete(fetching.id); }
    }
    else if (inFront && !underReel) {
      stopRest();
      // Moving: the card playing goes on (or stops, no longer the main one); a new one waits for rest.
      const id = moving.current && candidate.current !== was.id ? null : candidate.current;
      next = { ...NO_CARD, id, live: !!id };
    }
    else if (inFront) { stopRest(); next = { ...was, live: false }; }
    else {
      next = { ...was, live: false };
      if ((was.id || was.ahead || was.kept) && !restTimer.current) {
        restTimer.current = setTimeout(() => {
          restTimer.current = null;
          const now = cardPlay.get();
          if ((lookingRef.current && !viewingRef.current) || viewingVideo.current || reelCovers(now.id) || reelCovers(now.ahead) || reelCovers(now.kept)) return;
          if (SIM_DRIVER && now.id) simLog(`[card] stop ${now.id} rest`);
          if (SIM_DRIVER && now.ahead) simLog(`[card] unmade ${now.ahead} rest`);
          cardPlay.set(NO_CARD);
        }, PLAY_REST_MS);
      }
    }
    if (SIM_DRIVER && (next.id !== was.id || next.live !== was.live)) {
      if (was.id && was.id !== next.id) simLog(`[card] stop ${was.id} ${next.id ? 'next' : 'off'}`);
      if (next.id) simLog(`[card] ${next.live ? 'playing' : 'held'} ${next.id}${next.id === was.ahead ? ' made-ahead' : ''} ${motionLevel()}`);
    }
    if (SIM_DRIVER && next.ahead !== was.ahead) {
      if (next.ahead) simLog(`[card] ahead ${next.ahead} ${motionLevel()}`);
      else if (was.ahead && was.ahead !== next.id) simLog(`[card] unmade ${was.ahead}`);
    }
    cardPlay.set(next);
  }, [cardPlay]); // eslint-disable-line react-hooks/exhaustive-deps
  /** The keys of the rows PLAY_SHOWN% on screen for PLAY_SETTLE_MS, top first (the list's second viewability pair). */
  const onPlayable = useCallback((keys: string[], tapped = false) => {
    playableKeys.current = keys;
    const now = rowsRef.current;
    let id: string | null = null;
    // A video tapped to play (CardPlay's `ask`) goes first, for as long as it has enough of itself on screen.
    if (asked.current && !tapped && !keys.includes(asked.current)) asked.current = null;
    for (const key of asked.current ? [asked.current, ...keys] : keys) {
      const r = now.find((x) => x.key === key);
      if (r && r.kind === 'post' && videoOf(r.post, cardPlay.pageOf(r.post.id)) && !passOver.current.has(r.post.id)) { id = r.post.id; break; }
    }
    candidate.current = id;
    settlePlay();
  }, [settlePlay, cardPlay]);
  useEffect(() => { settlePlay(); }, [looking, viewing, autoplay, settlePlay]);
  useEffect(() => {
    cardPlay.onTurned((id) => { passOver.current.delete(id); onPlayable(playableKeys.current); });
    cardPlay.onAsk((id) => { asked.current = id; onPlayable(playableKeys.current, true); });
    return () => { cardPlay.onTurned(null); cardPlay.onAsk(null); };
  }, [cardPlay, onPlayable]);
  useEffect(() => {
    if (!WEB) return undefined;
    cardPlay.onFailed((id) => { if (passOver.current.has(id)) return; passOver.current.add(id); onPlayable(playableKeys.current); });
    const again = () => { if (!passOver.current.size) return; passOver.current.clear(); onPlayable(playableKeys.current); };
    if (looking) again();
    window.addEventListener('online', again);
    return () => { cardPlay.onFailed(null); window.removeEventListener('online', again); };
  }, [cardPlay, looking, onPlayable]);
  // The posts in: the list's first clip is got ready at once, so it moves as soon as it is seen (Dec 14). One not on show
  // yet fetches only its opening, a moment later.
  const firstClip = useMemo(() => {
    const r = POST_VIDEOS_ON && INSTANT && autoplay && inPage && !page ? rows.slice(0, 1 + AHEAD_ROWS).find((x) => x.kind === 'post' && !!videoOf(x.post, 0)) : undefined;
    return r && r.kind === 'post' ? r.post.id : null;
  }, [rows, autoplay, inPage, page]);
  useEffect(() => {
    if (!firstClip || !firstDue()) return undefined;
    if (looking) { settlePlay(); return undefined; }
    if (!appActive || touring) return undefined;
    const t = setTimeout(() => { if (linkState() !== 'slow') primeAhead(firstClip); }, HIDDEN_FIRST_MS);
    return () => clearTimeout(t);
  }, [firstClip, looking, appActive, touring, settlePlay]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    cardPlay.onShown((id) => {
      if (shownAt.current.id === id) return;
      shownAt.current = { id, at: Date.now() };
      settlePlay();
    });
    return () => cardPlay.onShown(null);
  }, [cardPlay, settlePlay]);
  useEffect(() => onReelOpenChange(settlePlay), [settlePlay]);
  const onMoving = useCallback((now: boolean, how?: PaneMotion) => {
    if (settleTimer.current) { clearTimeout(settleTimer.current); settleTimer.current = null; }
    if (now) reports.current = !!how;
    if (INSTANT && autoplayRef.current && reports.current) {
      // Every report weighs again (a coast slowing under the fast line starts the card); a finger that then says nothing
      // for PLAY_STILL_MS is holding the list still, weighed again then too.
      if (stillTimer.current) { clearTimeout(stillTimer.current); stillTimer.current = null; }
      if (!now && moving.current) restAt.current = Date.now();
      moving.current = now;
      if (now) {
        motion.current = { ...(how ?? { speed: 0, down: motion.current.down, finger: true, fast: false }), at: Date.now() };
        stillTimer.current = setTimeout(() => { stillTimer.current = null; settlePlay(); }, PLAY_STILL_MS + 10);
      }
      settlePlay();
      return;
    }
    if (now) { moving.current = true; return; }
    settleTimer.current = setTimeout(() => { settleTimer.current = null; moving.current = false; settlePlay(); }, PLAY_REST_SETTLE_MS);
  }, [settlePlay]);
  /** (INSTANT) The rows with any part on screen (the list's third viewability pair): where the card made ahead may be. */
  const onVisible = useCallback((keys: string[]) => {
    if (passOver.current.size) for (const key of visibleKeys.current) if (!keys.includes(key)) passOver.current.delete(key);
    visibleKeys.current = keys;
    // (Autoplay off: nothing to weigh; the pair stays only because FlatList takes its pairs once.)
    if (autoplayRef.current) settlePlay();
  }, [settlePlay]);
  /** (INSTANT, an iPhone) The rows KEPT_SHOWN% on screen (the list's fourth pair): a card whose turn is over is held while it is among them. */
  const onKeepable = useCallback((keys: string[]) => {
    keepable.current = keys;
    if (autoplayRef.current && cardPlay.get().kept) settlePlay();
  }, [cardPlay, settlePlay]);
  told.current = { onVisible, onPlayable, onMoving };
  settleRef.current = settlePlay;
  useEffect(() => () => {
    if (settleTimer.current) clearTimeout(settleTimer.current);
    if (stillTimer.current) clearTimeout(stillTimer.current);
    if (aheadTimer.current) clearTimeout(aheadTimer.current);
    priming.current?.stop();
  }, []);
  useEffect(() => () => { if (restTimer.current) clearTimeout(restTimer.current); }, []);

  /** One row; `gap`: what parts it from the row under it (postGapLook), when one is. */
  const renderRow = useCallback((r: Row, gap: React.ReactNode = null, joinedHere = true, tileW?: number) => {
    if (r.kind === 'start') {
      const block = (
        <View style={[styles.column, { maxWidth: partsWidth ?? cardW }, r === rows[0] && !inPage ? null : styles.startInList]}>
          {start !== undefined ? start : <ActivitiesStart inList topInset={0} bottomInset={spacing.lg} nearCount={nearCount} sessions={posts.length} shown={!paused} onTop />}
          {gap}
        </View>
      );
      // A follow block that can be put away (People you may know) folds shut in place, its band with it; one that came in
      // after it unfolds (once: drawn again later, after a scroll, it is simply there).
      if (onStartGone) return <Fold key="leaving" open={!startLeaving} duration={START_FOLD_MS} onClosed={onStartGone}>{block}</Fold>;
      if (startCame) return <Fold key="coming" open appear={startCame.fresh} duration={START_FOLD_MS}>{block}</Fold>;
      return block;
    }
    if (r.kind === 'week') return <View style={[styles.column, { maxWidth: rowW }]}><WeekBundle week={r.week} posts={r.posts} whole={r.whole} users={usersById} me={currentUserId} open={openWeeks.get(r.week)} onToggle={toggleWeek} onAll={showAllWeek} />{gap}</View>;
    if (r.kind === 'gap') return <View style={[styles.column, { maxWidth: rowW }]}><WeekBundle week={r.key} gap posts={r.posts} whole users={usersById} me={currentUserId} open={openGaps.get(r.key)} onToggle={toggleGap} onAll={showAllGap} />{gap}</View>;
    if (r.kind === 'own') return <View style={[styles.column, { maxWidth: rowW }]}><OwnRow post={r.post} joined={r.joined && joinedHere} note={!rollup} face={inPage ? usersById.get(r.post.authorId) : undefined} />{gap}</View>;
    if (r.kind === 'rollup') return <View style={[styles.column, { maxWidth: rowW }]}><WhoPlayed day={r.day} posts={r.posts} users={usersById} me={currentUserId} open={openDays.has(r.day)} onToggle={toggleDay} />{gap}</View>;
    const author = usersById.get(r.post.authorId);
    if (!author) return null;
    const nearOne = !!near?.has(author.id) && author.id !== currentUserId && !following.has(author.id);
    // (A "Near you" card has its Follow on its Near you line already: never a second one.)
    const follow: FollowShown | undefined = cardFollow && !nearOne && !!currentUserId && author.id !== currentUserId && !blockedEither.has(author.id)
      ? (following.has(author.id) ? 'following' : askedIds.has(author.id) ? 'requested' : 'none')
      : undefined;
    // (postWide) Side by side, a tile; otherwise a picture's card is a spread across the page.
    const wide = !wideOn ? undefined : tileW ? 'tile' as const : hasPicture(r.post) ? 'spread' as const : undefined;
    // (A post with no picture: a row across the page, as the "who played" rows are.)
    const plainW = wideOn && !wide ? rowW : undefined;
    return (
      <View style={[styles.column, { maxWidth: tileW ?? plainW ?? cardW }]}>
        <CardPlayContext.Provider value={playsOnlyInFront && WEB && !focused ? null : cardPlay}>
          <GalleryCard post={r.post} author={author} ago={agoInWords(r.post.createdAt)} me={currentUserId} onOpenClip={openClip} onTapClip={tapClip} onOpenPhoto={openPhoto} near={nearOne} follow={follow} width={tileW ?? cardW} computer={computer} flush={everything && r === rows[0]} ig={everything && !wide} pictureFirst={leadPictureFirst && r === rows[0] && !wide} page={page} scoreFirst={scoreFirst && !wide} wide={wide} />
        </CardPlayContext.Provider>
        {gap}
      </View>
    );
  }, [usersById, near, currentUserId, following, cardFollow, askedIds, blockedEither, openClip, tapClip, cardPlay, openPhoto, cardW, partsWidth, computer, styles, rows, nearCount, posts.length, paused, playsOnlyInFront, focused, rollup, openDays, toggleDay, start, inPage, everything, leadPictureFirst, openWeeks, toggleWeek, showAllWeek, openGaps, toggleGap, showAllGap, startLeaving, onStartGone, startCame, page, scoreFirst, wideOn, rowW]);

  // Nothing from anyone else yet, and nothing older to ask for (or many pages asked already): say why, calmly. A new
  // player (following fewer than five) has the start block, with its follow suggestions, instead.
  // (Both kept as they are between unrelated draws, so a list that draws them is not drawn again for nothing.)
  const settled = (ended || stalled) && !loading;
  const unread = useStillLoading();
  const anyRows = rows.length > 0;
  const quiet = useMemo(() => ((empty ? !anyRows && settled : !fromOthers && settled && !showStart) ? (
    // (Discover's Posts, `everything`, has no bands between its posts: none over its note either, right under its row.)
    <View style={[styles.column, { maxWidth: cardW }, (anyRows || inPage) && !everything && !postGapOn ? styles.emptyUnder : null]}>
      {unread ? (
        // The account is still on its way, or couldn't be read: never "No posts yet" about posts nobody has asked for.
        <StillComing />
      ) : empty ? (
        <EmptyState icon={empty.icon ?? 'images-outline'} title={empty.title} body={empty.body} />
      ) : everything && isGuest && guestPostsFailed ? (
        // A visitor whose posts never came (weak signal): said as that, with Discussions' own words, never as an empty community.
        <EmptyState icon="cloud-offline-outline" title="Couldn’t load posts" body="Check your connection and try again." action={{ label: 'Try again', onPress: () => { void actions.refresh(); } }} />
      ) : everything ? (
        <EmptyState icon="images-outline" title="No posts yet" body="Photos, clips and posts from players show up here." />
      ) : rollup ? (
        <EmptyState
          icon="images-outline"
          title="No sessions from friends yet"
          body="Sessions from players you follow show up here. Add a photo or clip to your next session and friends see it as a picture."
        />
      ) : (
        <EmptyState
          icon="images-outline"
          title="No photos from friends yet"
          body="Friends’ sessions show up here when they add a photo or a clip. Add one to your next session and they’ll see it too."
        />
      )}
    </View>
  ) : null), [unread, fromOthers, settled, showStart, styles, cardW, anyRows, inPage, rollup, everything, empty, isGuest, guestPostsFailed, actions]);
  // One fixed height whatever it holds, so swapping spinner, button and words never changes the list's length.
  const end = useMemo(() => (
    <View style={styles.end}>
      {loading ? <ActivityIndicator size="small" color={colors.textFaint} accessibilityLabel="Loading older posts" />
        // Not read (a weak signal), worded as the empty list's "Couldn't load posts": what happened, then the way on.
        : failed ? (
          <Press onPress={() => { tries.current = 0; loadMore(); }} accessibilityRole="button" accessibilityLabel="Couldn’t load older posts. Try again" style={styles.older}>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.olderText}><Text style={styles.olderWhy}>Couldn’t load older posts · </Text>Try again</Text>
          </Press>
        )
        : !anyRows ? null
        : stalled ? (
          <Press onPress={() => { tries.current = 0; loadMore(); }} accessibilityRole="button" style={styles.older}>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.olderText}>Show older posts</Text>
          </Press>
        ) : ended && fromOthers && !empty ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.endText}>You’re all caught up</Text> : null}
    </View>
  ), [styles, loading, failed, anyRows, stalled, loadMore, ended, fromOthers, empty]);
  return { rows, head, startRow, startAt, listEnded: ended || stalled, rowsRef, renderRow, openClip, openPhoto, toggleDay, toggleWeek, showAllWeek, toggleGap, viewerNode, onEnd, reopen, onScreenNow, onPlayable, onMoving, onVisible, onKeepable, quiet, end, cardW, autoplay, partsWidth, across: wideOn ? wideNow.across : 1 };
}

export function ActivitiesList({ posts, rollup = false, showStart, nearCount, near, paused, row }: {
  /** Exactly the posts Activities may show, newest first (the Feed's ActivitiesGallery). */
  posts: Post[];
  /** 'gallery-rollup': other people's sessions without a photo as one "who played" row per day. */
  rollup?: boolean;
  /** The "Follow more players" start (ActivitiesStart), after the first two items, at its own height. */
  showStart: boolean;
  nearCount: number;
  /** "Near you" players (a new player's), whose posts carry the "Near you" line until followed. */
  near?: Set<string>;
  /** Another feed is on show: this one leaves the top row alone. */
  paused: boolean;
  row?: SharedValue<number>;
}) {
  const styles = useThemedStyles(styleDefinitions);
  const actions = useActions();
  const insets = useSafeAreaInsets();
  const barInset = useBarInset();
  const { rows, rowsRef, renderRow, openClip, openPhoto, toggleDay, viewerNode, onEnd, reopen, onScreenNow, quiet, end } = useGalleryFeed({ posts, rollup, showStart, nearCount, near, paused });
  const top = insets.top + TOP_BAND_TOP + TOP_BAND_HEIGHT + 8;

  // The top row follows the list the way Instagram's header does: forward takes it out with the scroll, back brings it in.
  const liveRow = paused ? undefined : row;
  const lastY = useRef(0);
  // Where the list was while it was the page on show: back from the reel (or any page over it) it is put back
  // exactly there if it slipped while covered, so the feed never jumps or starts over.
  const listRef = useRef<FlatList<Row>>(null);
  const keptY = useRef(0);
  const onShow = useRef(true);
  useFocusEffect(useCallback(() => {
    onShow.current = true;
    const y = keptY.current;
    if (y > 0 && Math.abs(lastY.current - y) > 1) {
      listRef.current?.scrollToOffset({ offset: y, animated: false });
      lastY.current = y;
    }
    return () => { onShow.current = false; };
  }, []));
  const settle = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (settle.current) clearTimeout(settle.current); }, []);
  useEffect(() => { if (!paused) showRow(row); }, [paused, row]);
  const onScroll = useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const y = e.nativeEvent.contentOffset.y;
    const dy = y - lastY.current;
    lastY.current = y;
    if (onShow.current) keptY.current = y;
    if (!liveRow) return;
    liveRow.value = y <= 0 ? 0 : Math.min(1, Math.max(0, liveRow.value + dy / ROW_TRAVEL));
    if (settle.current) clearTimeout(settle.current);
    settle.current = setTimeout(() => { liveRow.value = withTiming(y > top && liveRow.value > 0.5 ? 1 : 0, { duration: 200 }); }, 140);
  }, [liveRow, top]);
  // The plain band behind the row, so cards never pass under its words; it rides up with the row.
  const band = useAnimatedStyle(() => ({ transform: [{ translateY: -(liveRow ? liveRow.value : 0) * top }] }));

  // The simulator proof harness only (simDriver; nothing at all elsewhere): "actscroll to=1200" or "actscroll by=600"
  // moves the list (glide=1: animated), "actclip" opens the first clip below the top of the screen as a tap would,
  // "actlike" double-taps the first photo below it, "actpos" says where the list is. Each says what it did in sim-log.
  useEffect(() => {
    if (!SIM_DRIVER) return;
    const firstBelow = (want: (p: Post) => boolean) => rowsRef.current.find((r): r is Extract<Row, { kind: 'post' }> => r.kind === 'post' && want(r.post))?.post;
    const off = [
      simAction('actscroll', (q) => {
        const to = q.to !== undefined ? Number(q.to) : lastY.current + (Number(q.by) || 0);
        listRef.current?.scrollToOffset({ offset: Math.max(0, to), animated: q.glide === '1' });
        simLog(`[acts] scroll to ${Math.round(to)}`);
      }),
      simAction('actclip', () => {
        const clipPost = firstBelow(isClip);
        simLog(`[acts] clip ${clipPost?.id ?? 'none'} at y ${Math.round(lastY.current)}`);
        if (clipPost) openClip(clipPost.id);
      }),
      simAction('actlike', () => {
        const id = rowsRef.current.flatMap((r) => (r.kind === 'post' && simLikes.has(r.post.id) ? [r.post.id] : []))[0];
        simLog(`[acts] doubletap ${id ?? 'none'}`);
        if (id) simLikes.get(id)?.();
      }),
      simAction('actpos', () => simLog(`[acts] at y ${Math.round(lastY.current)} kept ${Math.round(keptY.current)} rows ${rowsRef.current.length}`)),
      // "actwho" opens (or closes) the first "who played" row as its tap does; "actphoto" opens the first photo full screen.
      simAction('actwho', () => {
        const day = rowsRef.current.find((r): r is Extract<Row, { kind: 'rollup' }> => r.kind === 'rollup')?.day;
        simLog(`[acts] who ${day ?? 'none'}`);
        if (day) toggleDay(day);
      }),
      simAction('actphoto', () => {
        const photo = firstBelow((p) => !isClip(p) && photoUrls(p).length > 0);
        simLog(`[acts] photo ${photo?.id ?? 'none'}`);
        if (photo) openPhoto(photo, 0, undefined);
      }),
    ];
    return () => off.forEach((f) => f());
  }, [openClip, openPhoto, toggleDay, rowsRef]);
  useFocusEffect(useCallback(() => { if (SIM_DRIVER) simLog(`[acts] on show at y ${Math.round(lastY.current)} kept ${Math.round(keptY.current)}`); }, []));

  // FlatList takes one handler and one setting for the list's whole life.
  const viewability = useRef({ itemVisiblePercentThreshold: 50 }).current;
  const onViewable = useRef(({ viewableItems }: { viewableItems: ViewToken<Row>[] }) => {
    onScreenNow(viewableItems.flatMap((t) => (t.isViewable && t.item && t.item.kind !== 'start' ? [t.item.key] : [])));
  }).current;

  const [refreshing, setRefreshing] = useState(false);
  const refresh = useCallback(async () => {
    setRefreshing(true);
    showRow(liveRow);
    try { await actions.refresh(); } finally { setRefreshing(false); reopen(); }
  }, [actions, liveRow, reopen]);

  const renderItem = useCallback(({ item: r, index }: { item: Row; index: number }) => {
    if (!postGapOn) return renderRow(r);
    const next = rows[index + 1];
    return renderRow(r, (next ? !ownRun(r, next) : !!quiet) ? <PostGap /> : null);
  }, [renderRow, rows, quiet]);

  const footer = (
    <View style={{ paddingBottom: barInset + spacing.xxl }}>
      {quiet}
      {end}
    </View>
  );

  return (
    <View style={styles.screen}>
      <FlatList
        ref={listRef}
        data={rows}
        keyExtractor={(r) => r.key}
        renderItem={renderItem}
        ListHeaderComponent={<><View style={{ height: top }} /><GroupWeekCard shown={!paused} /></>}
        ListFooterComponent={footer}
        onEndReached={onEnd}
        onViewableItemsChanged={onViewable}
        viewabilityConfig={viewability}
        windowSize={7}
        initialNumToRender={4}
        maxToRenderPerBatch={4}
        onEndReachedThreshold={1.5}
        onScroll={onScroll}
        scrollEventThrottle={16}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.textFaint} progressViewOffset={top} />}
        showsVerticalScrollIndicator={false}
        style={styles.flex}
        accessibilityLabel="Activities"
      />
      <Reanimated.View pointerEvents="none" style={[styles.band, { height: top }, band]} />
      {viewerNode}
    </View>
  );
}

/* ------------------------------------------------------------------ the gallery on another page */

/** Something the page puts into the gallery between its items (the Community map's page: Open hits, courts, the city board…). */
export interface FeedSlot {
  key: string;
  /**
   * Goes after this many of the gallery's items (the follow block not counted). Past the items loaded so far: at the
   * end, in order, once the posts are in, and kept where it was first shown (a later page goes under it).
   */
  after: number;
  /**
   * The page's first row, above every item (the iPhone's Community: Open hits, OPEN_HITS_FIRST). With it gone, the first
   * item leads again. One that comes while the reader is further down takes its `after` place instead, till the next pull.
   */
  first?: boolean;
  node: React.ReactNode;
}

/** One row of the gallery in another page's list: a gallery row, one of the page's own rows, the calm empty note, or the row at the end. */
export type InPageRow =
  | { key: string; kind: 'feed'; row: Row }
  /** The website's posts side by side (postWide 'two' / 'three'): pictures next to each other in the list's order. */
  | { key: string; kind: 'tiles'; rows: Row[] }
  | { key: string; kind: 'slot'; node: React.ReactNode }
  | { key: string; kind: 'quiet' }
  | { key: string; kind: 'end' };

/**
 * The website's posts side by side (postWide 'two' / 'three'): each run of picture posts, in the list's order, put into
 * rows of `across` (left to right, then down). What is left of a run fills one row of its own (two halves); a picture
 * alone stays a post of its own, the spread across the page. Everything else keeps its place between them.
 */
function sideBySide(items: InPageRow[], across: number): InPageRow[] {
  const out: InPageRow[] = [];
  let run: Row[] = [];
  const flush = () => {
    for (let i = 0; i < run.length; i += across) {
      const part = run.slice(i, i + across);
      out.push(part.length === 1 ? feedItem(part[0]) : { key: `tiles:${part[0].key}`, kind: 'tiles', rows: part });
    }
    run = [];
  };
  for (const item of items) {
    if (item.kind === 'feed' && item.row.kind === 'post' && hasPicture(item.row.post)) { run.push(item.row); continue; }
    flush();
    out.push(item);
  }
  flush();
  return out;
}

/** Two of your own plain sessions in a row: one group, a hairline between them, never a separation (postGapLook). */
const ownRun = (a: Row, b: Row) => a.kind === 'own' && b.kind === 'own' && b.joined;
const NO_GAPS: ReadonlySet<string> = new Set();

/** The page's list keeps one row object per gallery row, so a row that did not change is never drawn again. */
const feedItems = new WeakMap<Row, InPageRow>();
const feedItem = (row: Row): InPageRow => {
  let item = feedItems.get(row);
  if (!item) { item = { key: row.key, kind: 'feed', row }; feedItems.set(row, item); }
  return item;
};

/**
 * The gallery under something else on a page, as that page's own list rows (the iPhone app's Community map, HOME_LOOK
 * 'map-feed': Find Players is one list, the search and the map its head, then these): the same rows, cards and
 * behaviour as the Feed's Activities (a clip opens the reel and back lands on the same spot, the page keeping its
 * place; double tap likes; •••; Save; the "who played" rows open in place; what is on screen marked seen; older posts
 * asked for as the list's end nears, with the quiet-page guard), the follow block after the first two items, and the
 * page's own rows between the items (`slots`). A page's row that would go past the items loaded so far shows at the
 * end as soon as the posts are in (`postsIn`), never waiting on older pages (a quiet feed would hide Open hits, the
 * courts and the rest for many pages, or for good), and stays where it was first shown: a page landing goes under it,
 * so nothing above the reader's thumb moves. A pull lets them all find their usual places again. Hand the result to
 * PaneScroller's `list`; `reopen` after a pull; `viewerNode` (a photo full screen, a Modal) anywhere in the page.
 */
export function useGalleryInPage({ posts, rollup, nearCount, near, paused, postsIn, start, slots, everything = false, startAfterPicture = false, fewFollowsFirst = false, picturesFirst = false, leadIn = true, leadPictureFirst = false, weekly = false, startLeaving = false, onStartGone, startCame, spaced = false, sim = 'homeclip', leadFlush, page = false, paging, empty, onShow, playsOnlyInFront = false, partsWidth }: {
  posts: Post[];
  rollup: boolean;
  nearCount: number;
  near?: Set<string>;
  /** The page is not on show (or is only a picture of it): nothing is marked seen, no pages are asked for. */
  paused: boolean;
  /** The posts are in (the store's own, not only the phone's copy from last time): the page's rows past them can show. */
  postsIn: boolean;
  /** The follow block (null: none). */
  start: React.ReactNode;
  slots: FeedSlot[];
  /** Discover's Posts: every kind of post as a card (galleryRows' `everything`). */
  everything?: boolean;
  /** The follow block under the first item with a picture (the iPhone's Community, headingTweaks 4A). */
  startAfterPicture?: boolean;
  /** With `startAfterPicture`: following few people, the follow block under the first item (headingTweaks 4B). */
  fewFollowsFirst?: boolean;
  /** The newest item with a picture first (the iPhone's Community, headingTweaks 3C). */
  picturesFirst?: boolean;
  /** With `picturesFirst`: a starting player's sessions near them are in too (useGalleryFeed's `leadIn`). */
  leadIn?: boolean;
  /** The first card, when it is a picture's, laid out picture first (the iPhone's Community, headingTweaks 2D). */
  leadPictureFirst?: boolean;
  /** A week's sessions without a picture as one drop-down, where they clearly outnumber those with one (headingTweaks 5B). */
  weekly?: boolean;
  /** The follow block folding shut, and told once it is (useGalleryFeed's `startLeaving` / `onStartGone`). */
  startLeaving?: boolean;
  onStartGone?: () => void;
  /** The follow block came in where a folded one went (useGalleryFeed's `startCame`). */
  startCame?: { fresh: boolean };
  /**
   * At most one row between two pictures (the iPhone's Community, headingTweaks 7 'one'): the rows without a picture there
   * as one drop-down (useGalleryFeed's `spaced`), the follow block in its own 4B spot (useGalleryFeed's `startAt`), and
   * the page's rows (`slots`) each in a place with nothing else between two pictures, spaced out (photoSpacing's
   * placeExtras): one every SPACE_EVERY pictures in their order; past the last picture, the next one (all that have no
   * place yet once the list has ended). A slot's `after` then only orders them.
   */
  spaced?: boolean;
  /** The simulator proof's command that opens this feed's first clip. */
  sim?: string;
  /**
   * The first row sits right under the page's own head with nothing between (the iPhone's Community, headingTweaks
   * OPEN_TO_HIT_POLISH: under Open to hit): no band above it, the head's own room standing for it, so the head's ground runs
   * straight into the first photo. Whatever that row is, its band (GALLERY.band, at its top) is left out of sight.
   * `false`: the head ends in blocks of its own, parted from the first row as two posts are (postGapLook); left out: no head.
   */
  leadFlush?: boolean;
  /** A person's posts page (useGalleryFeed's `page`, `paging` and `empty`). */
  page?: boolean;
  paging?: GalleryPaging;
  empty?: GalleryEmpty;
  /** Told which of the page's items are mostly on screen (their keys), each time that changes. */
  onShow?: (keys: string[]) => void;
  /** In a browser, clip players only while its tab is in front (useGalleryFeed's `playsOnlyInFront`: the website's Community). */
  playsOnlyInFront?: boolean;
  /** The page's parts (the slots, the follow block) as wide as this, the page's column (useGalleryFeed's `partsWidth`). */
  partsWidth?: number;
}) {
  const styles = useThemedStyles(styleDefinitions);
  const { rows, head, startRow, startAt, listEnded, renderRow, openClip, toggleDay, toggleWeek, showAllWeek, toggleGap, viewerNode, onEnd, reopen: reopenFeed, onScreenNow, onPlayable, onMoving: onMovingFeed, onVisible, onKeepable, quiet, end, cardW, autoplay, partsWidth: parts, across } = useGalleryFeed({ posts, rollup, showStart: !!start, nearCount, near, paused, start: start ?? undefined, inPage: true, everything, startAfterPicture, postsIn, fewFollowsFirst, picturesFirst, leadIn, leadPictureFirst, weekly, startLeaving, onStartGone, startCame, spaced, page, paging, empty, playsOnlyInFront, partsWidth });
  // Where each of the page's rows shown past the items stands: after the items there were when it was first shown.
  const placed = useRef(new Map<string, number>());
  const [placing, setPlacing] = useState(0);
  const hasQuiet = !!quiet;
  // headingTweaks 7 'one': the rows of the page's list the reader has had on screen (their keys), the list as last drawn,
  // and the page's rows kept where they were once the reader has had them on screen or scrolled past them (the key of the
  // gallery row just above each), so a later page, a slot coming or going, or the follow block put away never moves one
  // the reader has seen; until a pull.
  const itemsSeen = useRef(new Set<string>());
  const lastData = useRef<InPageRow[]>([]);
  const pinned = useRef(new Map<string, string>());
  // (And the order each was seated in, so one put away after it was seen keeps its room: placeExtras' `ghost`.)
  const extraRank = useRef(new Map<string, number>());
  const oneBetween = spaced && rollup && !everything;
  // The page's first rows (a slot's `first`): drawn once, they stay; one that comes while the reader is further down is
  // among the activity (its `after`) till the next pull, so nothing above their thumb moves.
  const firstDrawn = useRef(new Set<string>());
  const firstMissed = useRef(new Set<string>());
  const scrolledPast = useRef(false);
  const data = useMemo<InPageRow[]>(() => {
    if (oneBetween) {
      // Kept: every page row as last drawn down to the lowest row seen, and the one after it (half on screen at the foot).
      const last = lastData.current;
      let low = -1;
      last.forEach((item, i) => { if (itemsSeen.current.has(item.key)) low = i; });
      // (Under a drop-down: kept under the last row it holds, so it stays under whichever drop-down that row is in.)
      let above: string | null = null;
      for (const item of last.slice(0, low + 2)) {
        const extra = item.kind === 'slot' || (item.kind === 'feed' && item.row.kind === 'start');
        if (!extra) {
          if (item.kind === 'feed') above = item.row.kind === 'gap' ? item.row.parts[item.row.parts.length - 1].key : item.key;
          continue;
        }
        // (Nothing above a page's first row, so it is never kept under another.)
        if (above && !pinned.current.has(item.key)) pinned.current.set(item.key, above);
      }
      // The follow block in its own spot (useGalleryFeed's startAt: 4B's, the rows as drawn), its place taken; the page's
      // rows, in their order, every SPACE_EVERY pictures (the 4th place, the 7th…) in a free place. Past the last
      // picture: the follow block when there are fewer rows than its spot, the page's rows once the posts are in; while
      // more pages may come only one of them waits there (placeExtras' `final`).
      const extras: (SpacedExtra & { rank: number })[] = [];
      const extraItems = new Map<string, InPageRow>();
      if (startRow) {
        const i = head + startAt - 1;
        extras.push({ key: startRow.key, target: 1, tail: true, under: i < rows.length ? rows[i].key : null, rank: -1 });
        extraItems.set(startRow.key, feedItem(startRow));
      }
      const leading = slots.filter((slot) => {
        if (slot.first && !firstMissed.current.has(slot.key) && (firstDrawn.current.has(slot.key) || !scrolledPast.current)) { firstDrawn.current.add(slot.key); return true; }
        if (slot.first) firstMissed.current.add(slot.key);
        firstDrawn.current.delete(slot.key);
        return false;
      });
      slots.filter((slot) => !leading.includes(slot)).sort((a, b) => a.after - b.after).forEach((slot, i) => {
        const key = `slot:${slot.key}`;
        extras.push({ key, target: 1 + SPACE_EVERY * (i + 1), tail: postsIn, rank: slot.after });
        extraItems.set(key, { key, kind: 'slot', node: slot.node });
      });
      for (const e of extras) extraRank.current.set(e.key, e.rank);
      // One the reader had on screen and that has gone since (People you may know's Not now, say) keeps its room.
      for (const key of pinned.current.keys()) {
        if (extraItems.has(key)) continue;
        extras.push({ key, target: 1, tail: false, ghost: true, rank: extraRank.current.get(key) ?? -1 });
      }
      extras.sort((a, b) => a.rank - b.rank);
      const places = placeExtras(rows.map((r) => ({ key: r.key, photo: r.kind === 'post', parts: r.kind === 'gap' ? r.parts.map((x) => x.key) : undefined })), head, extras, pinned.current, listEnded);
      const out: InPageRow[] = [];
      const draw = (key: string) => { const item = extraItems.get(key); if (item) out.push(item); };
      for (const slot of leading) out.push({ key: `slot:${slot.key}`, kind: 'slot', node: slot.node });
      rows.forEach((row, i) => {
        out.push(feedItem(row));
        (places.after.get(i) ?? []).forEach(draw);
      });
      if (hasQuiet) out.push({ key: 'inpage:quiet', kind: 'quiet' });
      places.end.forEach(draw);
      out.push({ key: 'inpage:end', kind: 'end' });
      lastData.current = out;
      return out;
    }
    const items = rows.reduce((n, r) => (r.kind === 'start' ? n : n + 1), 0);
    // Each slot's place: its own, or (past the items) where it was first shown, never further down.
    const at = new Map<string, number>();
    for (const slot of slots) {
      const kept = placed.current.get(slot.key);
      if (kept !== undefined) at.set(slot.key, Math.min(kept, slot.after, items));
      else if (slot.after <= items) at.set(slot.key, slot.after);
      else if (postsIn) { placed.current.set(slot.key, items); at.set(slot.key, items); }
    }
    const out: InPageRow[] = [];
    const put = (n: number) => { for (const slot of slots) if (at.get(slot.key) === n) out.push({ key: `slot:${slot.key}`, kind: 'slot', node: slot.node }); };
    let n = 0;
    // headingTweaks 4A (`startAfterPicture`): People you may know right under the first picture, so a page row due at
    // the same place (Open hits after the 5th, say) comes under it rather than between the picture and it.
    let held: number | null = null;
    rows.forEach((row, i) => {
      if (row.kind !== 'start' && n === 0 && items > 0) put(0);
      out.push(feedItem(row));
      if (row.kind === 'start') {
        if (held !== null) put(held);
        held = null;
        return;
      }
      n += 1;
      if (n >= items) return;
      if (startAfterPicture && rows[i + 1]?.kind === 'start') held = n;
      else put(n);
    });
    // The calm empty note, then the page's rows at the end, then the spinner / "Show older posts" / "You're all caught
    // up", under which a page landing adds its items.
    if (hasQuiet) out.push({ key: 'inpage:quiet', kind: 'quiet' });
    put(items);
    out.push({ key: 'inpage:end', kind: 'end' });
    return across > 1 ? sideBySide(out, across) : out;
  }, [rows, slots, hasQuiet, postsIn, placing, startAfterPicture, oneBetween, head, startRow, startAt, listEnded, across]); // eslint-disable-line react-hooks/exhaustive-deps
  /** A pull: the run of quiet pages starts over, and the page's rows go back to their usual places (the reader is at the top). */
  const reopen = useCallback(() => {
    placed.current.clear();
    pinned.current.clear();
    scrolledPast.current = false;
    firstMissed.current.clear();
    itemsSeen.current = new Set();
    setPlacing((x) => x + 1);
    reopenFeed();
  }, [reopenFeed]);
  // What parts the rows (postGapLook): the rows with another right under them, by key (a person's posts page hands its list
  // a part of these rows first, so never by index). Not under the last, not between your own plain sessions in a row, and
  // Discover's "No posts yet" note sits right under your own, as before.
  const gaps = useMemo<ReadonlySet<string>>(() => {
    if (!postGapOn) return NO_GAPS;
    const keys = new Set<string>();
    data.forEach((item, i) => {
      const next = data[i + 1];
      if (!next || next.kind === 'end' || (next.kind === 'quiet' && everything)) return;
      if (item.kind === 'feed' && next.kind === 'feed' && ownRun(item.row, next.row)) return;
      keys.add(item.key);
    });
    return keys;
  }, [data, everything]);
  // Your own plain session is drawn as one of a run (on a hairline) only right under another of yours.
  const runs = useMemo<ReadonlySet<string>>(() => (postGapOn ? new Set(data.flatMap((item, i) => {
    const prev = data[i - 1];
    return item.kind === 'feed' && prev?.kind === 'feed' && ownRun(prev.row, item.row) ? [item.key] : [];
  })) : NO_GAPS), [data]);
  // The row just above Community's first card, whose picture comes first.
  const leadRow = rows[0]?.kind === 'post' && leadPictureFirst && !everything ? rows[0].key : null;
  const overPictureKey = postGapOn && leadRow ? data[data.findIndex((item) => item.key === leadRow) - 1]?.key ?? null : null;
  // The head's own blocks (Community with "You're early"… under Open to hit, so not flush) are parted from the first row.
  const headGapKey = postGapOn && leadFlush === false && data.length && data[0].kind !== 'end' ? data[0].key : null;
  // (postWide) Posts side by side: each tile the row's share of the page, left to right in the list's order.
  const tilesRow = useCallback((tiles: Row[], under: React.ReactNode) => {
    const tileW = Math.floor((cardW - TILE_GAP * (tiles.length - 1)) / tiles.length);
    return (
      <View style={[styles.column, { maxWidth: cardW }]}>
        <View style={styles.tiles}>{tiles.map((r) => <View key={r.key} style={{ width: tileW }}>{renderRow(r, null, true, tileW)}</View>)}</View>
        {under}
      </View>
    );
  }, [cardW, renderRow, styles]);
  const renderItem = useCallback(({ item, index }: { item: InPageRow; index: number }) => {
    if (item.kind === 'end') return end;
    const under = gaps.has(item.key) ? <PostGap overPicture={item.key === overPictureKey} /> : null;
    if (postGapOn) {
      return (
        <View>
          {item.key === headGapKey ? <View style={[styles.column, { maxWidth: cardW }]}><PostGap overPicture={item.key === leadRow} /></View> : null}
          {item.kind === 'feed' ? renderRow(item.row, under, runs.has(item.key)) : item.kind === 'tiles' ? tilesRow(item.rows, under) : (
            <View style={[styles.column, { maxWidth: item.kind === 'slot' ? parts ?? cardW : cardW }]}>
              {item.kind === 'slot' ? <View style={styles.slot}>{item.node}</View> : quiet}
              {under}
            </View>
          )}
        </View>
      );
    }
    // In the gallery's column, as its cards are (on a wide screen, a phone's width).
    const row = item.kind === 'feed' ? renderRow(item.row) : item.kind === 'tiles' ? tilesRow(item.rows, null) : item.kind === 'slot' ? <View style={[styles.column, { maxWidth: parts ?? cardW }, styles.slot]}>{item.node}</View> : quiet;
    // (leadFlush) The first row lifted by its band, which is clipped away: the head's ground runs straight into it. Every
    // row is held the same way (plain holders, flattened away), so a row becoming or ceasing to be the first is only
    // restyled, never built again.
    const lead = leadFlush && index === 0;
    return <View style={lead ? styles.leadClip : null}><View style={lead ? styles.leadLift : null}>{row}</View></View>;
  }, [renderRow, tilesRow, styles, quiet, end, cardW, parts, leadFlush, gaps, runs, headGapKey, leadRow, overPictureKey]);
  const keyExtractor = useCallback((item: InPageRow) => item.key, []);
  // The list's end reached while the page is not on show (Discussions in front, say) asks for nothing, but the list
  // never says it again for the same length: it is kept, and asked for as the page comes back on show.
  const missedEnd = useRef(false);
  const onEndReached = useCallback(() => { if (paused) missedEnd.current = true; else onEnd(); }, [paused, onEnd]);
  useEffect(() => { if (!paused && missedEnd.current) { missedEnd.current = false; onEnd(); } }, [paused, onEnd]);
  const showRef = useRef(onShow);
  showRef.current = onShow;
  // FlatList takes one handler and one setting for the list's whole life.
  const viewabilityConfig = useRef({ itemVisiblePercentThreshold: 50 }).current;
  const onViewableItemsChanged = useRef(({ viewableItems }: { viewableItems: ViewToken<InPageRow>[] }) => {
    // (7 'one': every row of the list on screen, the page's own too, so what the reader has seen keeps its place.)
    for (const t of viewableItems) if (t.isViewable && t.item) itemsSeen.current.add(t.item.key);
    if (viewableItems.length) scrolledPast.current = viewableItems.every((t) => (t.index ?? 0) > 0);
    const now = viewableItems.flatMap((t) => (!t.isViewable ? [] : t.item?.kind === 'tiles' ? t.item.rows.map((r) => r.key) : t.item?.kind === 'feed' && t.item.row.kind !== 'start' ? [t.item.key] : []));
    onScreenNow(now);
    showRef.current?.(now);
  }).current;
  // On an iPhone, a second pair beside it: the rows mostly on screen a moment, for the clip card that plays by itself
  // (FEED_AUTOPLAY; nothing happens with it off). FlatList takes the pairs once, for the list's whole life, and never
  // both forms at once: the page hands the list `viewabilityPairs` (with the first pair in it) when there are some.
  const playableRef = useRef(onPlayable);
  playableRef.current = onPlayable;
  const visibleRef = useRef(onVisible);
  visibleRef.current = onVisible;
  const keepableRef = useRef(onKeepable);
  keepableRef.current = onKeepable;
  const viewabilityPairs = useRef(Platform.OS === 'ios' ? [
    { viewabilityConfig, onViewableItemsChanged },
    {
      viewabilityConfig: { itemVisiblePercentThreshold: PLAY_SHOWN, minimumViewTime: PLAY_SETTLE_MS },
      onViewableItemsChanged: ({ viewableItems }: { viewableItems: ViewToken<InPageRow>[] }) => {
        playableRef.current(viewableItems.flatMap((t) => (t.isViewable && t.item?.kind === 'feed' ? [t.item.key] : [])));
      },
    },
    // (INSTANT) A third: every row with any of it on screen, for the card whose player is made ahead.
    ...(INSTANT ? [{
      viewabilityConfig: { itemVisiblePercentThreshold: 1 },
      onViewableItemsChanged: ({ viewableItems }: { viewableItems: ViewToken<InPageRow>[] }) => {
        visibleRef.current(viewableItems.flatMap((t) => (t.isViewable && t.item?.kind === 'feed' ? [t.item.key] : [])));
      },
    }] : []),
    // (Dec 14) A fourth: the rows still well on screen, for the card whose turn is over, held on its frame.
    ...(INSTANT && POST_VIDEOS_ON ? [{
      viewabilityConfig: { itemVisiblePercentThreshold: KEPT_SHOWN },
      onViewableItemsChanged: ({ viewableItems }: { viewableItems: ViewToken<InPageRow>[] }) => {
        keepableRef.current(viewableItems.flatMap((t) => (t.isViewable && t.item?.kind === 'feed' ? [t.item.key] : [])));
      },
    }] : []),
  ] : undefined).current;
  // The simulator proof harness only (simDriver: a demo build bundled with EXPO_PUBLIC_SIM_DRIVER; nothing at all
  // elsewhere): "homeclip" opens the first clip in this feed as a tap on it would, to check the reel and the way back.
  useEffect(() => {
    if (!SIM_DRIVER || paused) return undefined;
    return simAction(sim, (q) => {
      const clip = posts.find((p) => (q.id ? p.id === q.id : isClip(p) && hasPicture(p)));
      simLog(`[${sim}] clip ${clip?.id ?? 'none'}`);
      if (clip) openClip(clip.id);
    });
  }, [paused, posts, openClip, sim]);
  // (And for the weeks, headingTweaks 5B) "homewho" opens or closes the first week's drop-down (or, with none, the first
  // "who played" row) as its tap does, "homewho n=2" the second; "homeall" taps its Show all. Each row change is logged
  // ("[rows] lead week:2026-11-23(12) post post day:… start …") so a later page can be checked to only add.
  // (headingTweaks 7 'one') "homegap" opens or closes the first drop-down between the pictures, "homegap n=2" the second;
  // the list as drawn is logged too, a letter a row ("[spaced] P G5 P X:start P D P W12 P X:hits … | X:new"; P a picture,
  // G a drop-down between them, D a day row, O your own row, W a week's drop-down, X the page's own; "|" the end), so the
  // rows between two pictures can be counted on every screen.
  const rowsNow = useRef(rows);
  rowsNow.current = rows;
  useEffect(() => {
    if (!SIM_DRIVER || paused || sim !== 'homeclip') return undefined;
    const nth = (q: Record<string, string>) => {
      const weeks = rowsNow.current.filter((r): r is Extract<Row, { kind: 'week' }> => r.kind === 'week');
      return weeks[Math.max(0, (Number(q.n) || 1) - 1)];
    };
    const off = [
      simAction('homewho', (q) => {
        const week = nth(q);
        const day = rowsNow.current.find((r): r is Extract<Row, { kind: 'rollup' }> => r.kind === 'rollup')?.day;
        simLog(`[homewho] ${week ? `week ${week.week} (${week.posts.length})` : `day ${day ?? 'none'}`}`);
        if (week) toggleWeek(week.week); else if (day) toggleDay(day);
      }),
      simAction('homeall', (q) => { const week = nth(q); simLog(`[homeall] ${week?.week ?? 'none'}`); if (week) showAllWeek(week.week); }),
      simAction('homegap', (q) => {
        const gaps = rowsNow.current.filter((r): r is Extract<Row, { kind: 'gap' }> => r.kind === 'gap');
        const gap = gaps[Math.max(0, (Number(q.n) || 1) - 1)];
        simLog(`[homegap] ${gap ? `${gap.key} (${gap.posts.length})` : 'none'}`);
        if (gap) toggleGap(gap.key);
      }),
    ];
    return () => off.forEach((f) => f());
  }, [paused, sim, toggleWeek, toggleDay, showAllWeek, toggleGap]);
  useEffect(() => {
    if (!SIM_DRIVER || sim !== 'homeclip') return;
    simLog(`[rows] ${rows.map((r) => (r.kind === 'week' ? `${r.key}(${r.posts.length}${r.whole ? '' : '+'})` : r.kind === 'rollup' || r.kind === 'gap' ? `${r.key}(${r.posts.length})` : r.kind === 'post' ? `post:${r.post.id}` : r.kind === 'own' ? `own:${r.post.id}` : 'start')).join(' ')}`);
  }, [rows, sim]);
  useEffect(() => {
    if (!SIM_DRIVER || sim !== 'homeclip' || !oneBetween) return;
    const letter = (item: InPageRow) => {
      if (item.kind === 'slot') return `X:${item.key.slice(5)}`;
      if (item.kind === 'quiet') return 'Q';
      if (item.kind === 'end') return '|';
      if (item.kind === 'tiles') return `T${item.rows.length}`;
      const r = item.row;
      return r.kind === 'post' ? 'P' : r.kind === 'gap' ? `G${r.posts.length}` : r.kind === 'week' ? `W${r.posts.length}` : r.kind === 'rollup' ? 'D' : r.kind === 'own' ? 'O' : 'X:start';
    };
    simLog(`[spaced] head ${head} ${data.map(letter).join(' ')}`);
  }, [data, head, sim, oneBetween]);
  // The list's finger and coast (PaneScroller's onMoving), on an iPhone: the card that plays by itself starts only at rest.
  const onMoving = Platform.OS === 'ios' ? onMovingFeed : undefined;
  // How it moves as it moves (INSTANT), only for those whose cards play by themselves (everyone else: as before Dec 1).
  const motionReports = Platform.OS === 'ios' && INSTANT && autoplay;
  return { data, renderItem, keyExtractor, onEndReached, onViewableItemsChanged, viewabilityConfig, viewabilityPairs, onMoving, motionReports, reopen, viewerNode };
}

/** The band at the top of every row, gone once postGap parts them (it draws its own, under the row above). */
const ROW_BAND = postGapOn ? 0 : GALLERY.band;

const styleDefinitions = StyleSheet.create({
  // A video page's play mark in a carousel (Dec 22): centred on its still.
  pagePlay: { position: 'absolute', left: '50%', top: '50%', marginLeft: -28, marginTop: -28, width: 56, height: 56, borderRadius: 28, backgroundColor: colors.overlay, alignItems: 'center', justifyContent: 'center', paddingLeft: 3 },
  screen: { flex: 1, backgroundColor: colors.bg },
  flex: { flex: 1 },
  band: { position: 'absolute', top: 0, left: 0, right: 0, backgroundColor: colors.bg },
  column: { width: '100%', alignSelf: 'center' },
  end: { alignItems: 'center', justifyContent: 'center', paddingTop: spacing.xl, height: 68 },
  endText: { ...typography.small, color: colors.textFaint, textAlign: 'center' },
  older: { minHeight: 44, paddingHorizontal: spacing.lg, justifyContent: 'center' },
  olderText: { ...font('500'), fontSize: 14, color: colors.text },
  // "Couldn't load older posts · " before Try again: the quiet half of the line.
  olderWhy: { color: colors.textMuted },
  emptyUnder: { borderTopWidth: ROW_BAND, borderTopColor: colors.surfaceAlt },
  // useGalleryInPage's leadFlush: the first row's band lifted out of its holder's clip.
  leadClip: { overflow: 'hidden' },
  leadLift: { marginTop: -GALLERY.band },
  // A row of the page's own between the gallery's items (useGalleryInPage): the band above it, in the page's margins.
  slot: { borderTopWidth: ROW_BAND, borderTopColor: colors.surfaceAlt, paddingHorizontal: spacing.lg, paddingVertical: spacing.lg, backgroundColor: colors.bg },

  // A card: the column's full width, a band of the page's second ground above it, one left edge for all words.
  card: { borderTopWidth: ROW_BAND, borderTopColor: colors.surfaceAlt, paddingTop: GALLERY.padTop, paddingHorizontal: spacing.lg, backgroundColor: colors.bg, overflow: 'hidden' },
  cardFlush: { borderTopWidth: 0, paddingTop: GALLERY.padTop },
  // The improved New post page's preview (GalleryCardPreview's `writing`): its words above, its picture below.
  cardWriting: { overflow: 'visible' },
  cardPictureOnly: { paddingTop: 0 },
  // Posting as steps' preview (GalleryStepPreview): Edit on the picture, the caption under it.
  stepTools: { position: 'absolute', top: spacing.md, right: spacing.md, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  stepEdit: { height: 30, flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 11, borderRadius: 15, backgroundColor: colors.overlay },
  stepRemove: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.overlay },
  stepEditText: { ...font('600'), fontSize: 13, lineHeight: 17, color: colors.onMedia },
  // headingTweaks 2D: the lead card with its picture first (right under the band), the header a little under it.
  cardPictureFirst: { paddingTop: 0 },
  photoFirst: { marginTop: 0 },
  pictureFirstHead: { marginTop: spacing.xs },
  // Discover (ig): air between posts instead of the band, as Instagram's feed has.
  cardIg: { borderTopWidth: 0, paddingTop: spacing.lg, paddingBottom: spacing.sm },
  // Parted (postGapLook), one that ends in words keeps as much air under them as the next one has over its header.
  cardIgWords: { paddingBottom: 14 },
  // A session's title and numbers under the actions: the stats block's own top margin is for under a header.
  igStats: { marginTop: -4 },
  // Discover's play mark: a bare white glyph with a soft shadow, no plate (critic: the plate read as a video site's logo).
  clipBare: { position: 'absolute', top: spacing.md, right: spacing.md, flexDirection: 'row', alignItems: 'center', gap: 4 },
  clipBareGlyph: { textShadowColor: colors.overlay, textShadowRadius: 6, textShadowOffset: { width: 0, height: 1 } },
  clipBareText: { fontSize: 12, textShadowColor: colors.overlay, textShadowRadius: 6, textShadowOffset: { width: 0, height: 1 } },
  head: { minHeight: GALLERY.head, flexDirection: 'row', alignItems: 'center' },
  who: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minWidth: 0, minHeight: 44 },
  whoWords: { flex: 1, minWidth: 0, justifyContent: 'center', gap: 1 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6, minWidth: 0 },
  name: { ...font('500'), fontSize: 15, lineHeight: 19, letterSpacing: -0.1, color: colors.text, flexShrink: 1 },
  meta: { ...typography.small, lineHeight: 16, color: colors.textMuted },
  // When and the court, one line as before: the court's name gives way ("…") first.
  metaRow: { flexDirection: 'row', alignItems: 'center', minWidth: 0 },
  metaWhen: { flexShrink: 0 },
  metaPlace: { flexShrink: 1, minWidth: 0 },
  // "Score before the photo" (features/inspo/score): the header a size up, its ••• at the row's end.
  nameScore: { fontSize: 16, lineHeight: 20 },
  metaScore: { fontSize: 14, lineHeight: 18 },
  whoScore: { gap: spacing.md },
  headMore: { width: 44, minHeight: 44, marginRight: -12, alignItems: 'center', justifyContent: 'center' },
  blockScore: { marginTop: GALLERY.gap },
  statsScore: { flexWrap: 'wrap', columnGap: spacing.xxl - 4, rowGap: spacing.sm, marginTop: 9 },
  scoreWho: { flexDirection: 'row', alignItems: 'center', gap: 7, minHeight: 32, marginTop: 3 },
  // Both sides of a doubles match: the other side after the first on the line, or on a line of its own under it (no
  // gap between the lines: the first's 32 already leaves room under its names).
  scoreWhoSides: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 7, minHeight: 32, marginTop: 3 },
  scoreWhoSide: { flexDirection: 'row', alignItems: 'center', gap: 7, flexShrink: 1, minWidth: 0 },
  scoreWhoWord: { ...typography.small, lineHeight: 18, color: colors.textMuted },
  scoreWhoTap: { flexDirection: 'row', alignItems: 'center', gap: 7, flexShrink: 1, minWidth: 0, minHeight: 32 },
  scoreWhoName: { ...font('600'), fontSize: 14, lineHeight: 19, color: colors.text, flexShrink: 1 },
  photoScore: { marginTop: spacing.sm },
  captionScore: { marginTop: 0 },
  captionTextScore: { fontSize: 15, lineHeight: 21 },
  near: { minHeight: 28, justifyContent: 'center', marginTop: 2 },
  // Under the header's 4pt of tap air: 12 to the eye.
  block: { marginTop: GALLERY.gap - 4 },
  title: { ...typography.heading, lineHeight: 22, color: colors.text },
  // A long score goes to a line of its own on a small phone, rather than being cut short.
  stats: { flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.xxl, rowGap: spacing.sm, marginTop: GALLERY.statsGap },
  stat: { minWidth: 0, flexShrink: 1 },
  label: { ...typography.small, fontSize: 12, lineHeight: 16, color: colors.textMuted },
  value: { ...font('500'), fontSize: 22, lineHeight: 26, letterSpacing: -0.4, color: colors.text, fontVariant: ['tabular-nums'] },
  unit: { ...font('400'), fontSize: 13, letterSpacing: 0, color: colors.textMuted },
  // A picture card's numbers as one line: the words muted, the figures in the text colour.
  inline: { ...typography.body, lineHeight: 20, marginTop: 4, color: colors.textMuted },
  inlineFigure: { ...font('500'), color: colors.text, fontVariant: ['tabular-nums'] },
  words: { ...typography.body, fontSize: 16, lineHeight: 23, color: colors.text },
  // Full bleed: out past the card's gutter on both sides, square cornered.
  photo: { marginTop: spacing.md, marginHorizontal: -spacing.lg, overflow: 'hidden', backgroundColor: colors.surfaceAlt },
  photoUnderHead: { marginTop: spacing.sm },
  photoCentred: { marginHorizontal: 0, alignSelf: 'center' },
  // The website's spread (postWide): the card a row, the picture flush on its left, the words beside it.
  cardSpread: { flexDirection: 'row', alignItems: 'stretch', paddingTop: spacing.xl, paddingBottom: spacing.xl, paddingHorizontal: 0, gap: spacing.xxl },
  photoSpread: { marginTop: 0, marginHorizontal: 0 },
  spreadSide: { flex: 1, minWidth: 0, maxWidth: 520, paddingTop: spacing.xs },
  spreadStats: { marginTop: spacing.lg },
  spreadWords: { marginTop: spacing.lg },
  spreadCaption: { fontSize: typography.body.fontSize, lineHeight: 22 },
  spreadFoot: { marginTop: 'auto', paddingTop: spacing.lg },
  tiles: { flexDirection: 'row', alignItems: 'flex-start', gap: TILE_GAP, paddingTop: spacing.xl },
  // A tile (two across): no band or side padding of its own, the picture flush at its top, the words under it.
  cardTile: { borderTopWidth: 0, paddingTop: 0, paddingHorizontal: 0, paddingBottom: spacing.sm },
  photoTile: { marginTop: 0, marginHorizontal: 0 },
  tileHead: { marginTop: spacing.md },
  media: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, overflow: 'hidden', backgroundColor: colors.surfaceAlt },
  // A cropped clip's picture: what its author cut away reaches past the card, and never shows, also as it grows into its reel.
  cutPicture: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, overflow: 'hidden' },
  cardSound: { position: 'absolute', right: spacing.md, bottom: spacing.md, width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.overlay },
  cardFull: { right: spacing.md + 28 + spacing.sm },
  clipMark: { position: 'absolute', top: spacing.md, right: spacing.md, flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: colors.overlay, paddingHorizontal: 7, paddingVertical: 3, borderRadius: 4 },
  clipMarkText: { ...typography.caption, fontSize: 11, color: colors.onMedia, fontVariant: ['tabular-nums'] },
  caption: { marginTop: GALLERY.lineGap },
  // A session's description: part of the title's block, the numbers' gap under them (the picture's 16 sets the block apart).
  description: { marginTop: GALLERY.statsGap },
  captionText: { ...typography.body, fontSize: 14, lineHeight: 20, color: colors.text },
  actions: { minHeight: GALLERY.actions, flexDirection: 'row', alignItems: 'center', gap: spacing.lg, position: 'relative', marginTop: 2 },
  act: { flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 44, minWidth: 28 },
  save: { marginLeft: 'auto' },
  count: { ...typography.small, color: colors.textMuted, fontVariant: ['tabular-nums'] },
  // A person's posts page (`page`): the heart and its number as two taps side by side, one finger's height.
  actPart: { flexDirection: 'row', alignItems: 'center', minHeight: 44 },
  // Who with, who is tagged, the #tags: plain lines under the caption, the card's quiet type, no chips.
  pageLines: { marginTop: 6, gap: 4 },
  pageLine: { ...typography.small, lineHeight: 18, color: colors.textMuted },
  pageLineName: { ...font('600'), color: colors.text },
  pageTag: { color: colors.brand },
  // Something taken down: its notice above the card's header, at the words' left edge.
  pageRemoved: { marginBottom: spacing.sm, alignItems: 'flex-start' },
  dots: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4 },
  dotsInline: { flex: 1, minWidth: 0, overflow: 'hidden', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.border },
  dotOn: { backgroundColor: colors.brand },

  // Your own photo-less session: one row, the band above it, or a hairline from the words when under another.
  oRow: { flexDirection: 'row', alignItems: 'center', paddingLeft: spacing.lg, paddingRight: spacing.xs, backgroundColor: colors.bg },
  oBand: { borderTopWidth: ROW_BAND, borderTopColor: colors.surfaceAlt },
  // The hairline starts at the words, as every row on a hairline does (DESIGN.md).
  oJoined: { marginLeft: spacing.lg, paddingLeft: 0, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  oPress: { flex: 1, minWidth: 0, paddingVertical: GALLERY.rowPad, gap: 2 },
  // On another page (`face`): your face beside the two lines.
  oPressFace: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  oWords: { flex: 1, minWidth: 0, gap: 2 },
  oTop: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm },
  oTitle: { ...font('500'), fontSize: 15, lineHeight: 20, color: colors.text, flexShrink: 1 },
  oNote: { ...typography.small, fontSize: 12, color: colors.textMuted, flexShrink: 0 },
  oLine: { ...typography.small, lineHeight: 18, color: colors.textMuted, fontVariant: ['tabular-nums'] },
  oMore: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  // The head of the list (follow suggestions…) when it sits after the first items: the band above it.
  startInList: { borderTopWidth: ROW_BAND, borderTopColor: colors.surfaceAlt, paddingTop: spacing.lg, backgroundColor: colors.bg },

  // 'gallery-rollup''s "who played": a band above, the row, then (opened) its sessions on hairlines in the same surface.
  wGroup: { borderTopWidth: ROW_BAND, borderTopColor: colors.surfaceAlt, backgroundColor: colors.bg },
  wRow: { minHeight: GALLERY.who, flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.lg },
  wFaces: { flexDirection: 'row', alignItems: 'center' },
  wFace: { borderRadius: 16, borderWidth: 2, borderColor: colors.bg },
  wFaceOver: { marginLeft: -8 },
  wText: { ...typography.body, fontSize: 14, color: colors.textMuted, flex: 1, minWidth: 0 },
  wWho: { ...font('500'), color: colors.text },
  wItem: { minHeight: GALLERY.whoItem, flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingLeft: spacing.lg + 2, paddingRight: spacing.lg },
  // The hairline starts at the words (DESIGN.md), and the words grow the row with larger text.
  wItemWords: { flex: 1, minWidth: 0, alignSelf: 'stretch', justifyContent: 'center', paddingVertical: spacing.sm, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  wItemTitle: { ...typography.body, fontSize: 14, lineHeight: 19, color: colors.textMuted },
  wItemLine: { ...typography.small, lineHeight: 17, color: colors.textMuted, fontVariant: ['tabular-nums'] },
  wAll: { minHeight: 44, justifyContent: 'center', marginLeft: spacing.lg + 2 + 28 + spacing.md, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  // headingTweaks 5B's week row: the names over "logged 20 activities this week", one line each, so its height is fixed.
  kRow: { paddingVertical: spacing.sm },
  kWords: { flex: 1, minWidth: 0, gap: 1 },
  // A session in it: the day rows' own (a face, two lines on a hairline), and for your own a ••• at the end.
  kItem: { minHeight: GALLERY.whoItem, flexDirection: 'row', alignItems: 'stretch', paddingLeft: spacing.lg + 2 },
  kItemTap: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  kItemWords: { flex: 1, minWidth: 0, alignSelf: 'stretch', justifyContent: 'center', paddingVertical: spacing.sm },
  kEnd: { width: spacing.lg },
  kMore: { width: 44, marginRight: spacing.xs, alignItems: 'center', justifyContent: 'center' },
  kLine: { position: 'absolute', top: 0, left: spacing.lg + 2 + 28 + spacing.md, right: spacing.lg, height: StyleSheet.hairlineWidth, backgroundColor: colors.border },
  wAllText: { ...font('500'), fontSize: 14, color: colors.text },
});
