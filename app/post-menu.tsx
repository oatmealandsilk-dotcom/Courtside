import { PRESS_DIM } from '@/theme/press';
import { PRESS_SHRINK } from '@/theme/press';
import { useThemedStyles } from '@/theme/ThemeProvider';
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Dimensions, Easing, PanResponder, Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { router, useLocalSearchParams, useNavigation } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Press } from '@/components/Press';
import { SheetBackdrop } from '@/components/SheetBackdrop';
import { SHEET_CLOSE_CURVE, SHEET_CLOSE_MS, SHEET_DIM_OUT_MS, SHEET_SPRING } from '@/theme/motion';
import { useApp } from '@/store/AppContext';
import { shareOutside } from '@/lib/shareOutside';
import { downloadMedia } from '@/lib/downloadMedia';
import { goBack, homeInstead, useOnceInFront } from '@/lib/goBack';
import { isDesktopBrowser } from '@/lib/browserDevice';
import { usePopUpFocus } from '@/lib/popUpFocus';
import { colors, font, pageIsDark, radius, spacing, typography, buttonShape } from '@/theme';
import { shareLink } from '@/lib/shareLink';
import { postShareText } from '@/features/share/shareText';
import { REPORT_THANKS, blockQuestion, reportQuestion, useScopedConfirm } from '@/lib/confirm';
import { show as showToast } from '@/lib/toast';
import { notKnownAdult } from '@/features/players/age';
import { seenByLine, shownTo } from '@/features/activity/autoLogSharing';
import { CourtGlyph } from '@/components/map/CourtGlyph';
import { removedLine, thingWord } from '@/features/moderation/reasons';
import { useReviewOf } from '@/features/moderation/RemovedNote';
import { REPORT_NOT_SENT, reportNotSent, thankForReport } from '@/features/moderation/reportThanks';
import { canShareMediaStory, shareMediaToStory, type StoryMediaKind } from '@/features/share/mediaStory';
import { stageSize } from '@/features/share/storyImage';
import { StoryOverlayCanvas } from '@/components/share/StoryOverlay';
import { CourtSpinner } from '@/components/CourtSpinner';
import { HeightGlide } from '@/components/ui/HeightGlide';
import Reanimated, { FadeIn } from 'react-native-reanimated';
import { useOpenOutside } from '@/features/share/openOutside';
import { useAndroidBack } from '@/lib/androidBack';
import { useDemotedPosts } from '@/features/feed/demoted';
import type { Post, Story } from '@/data/types';
import { autoLogPage } from '@/features/activity/autoLogPage';
import { addPhotoPage } from '@/features/posts/addPhotos';
import { canAddPhotos } from '@/features/posts/postMedia';
import { reelIdsOf } from '@/features/feed/reelHandOver';
import { corner } from '@/theme/look';
import { InkButton, PlainActions, TextAction, plainFoot, plainText } from '@/components/plain/Plain';
import { noBoxes } from '@/features/noBoxes/noBoxes';
import { shownName } from '@/features/people/shownName';

/** No boxes (features/noBoxes): what happened in plain words at the left, the way on at the right. */
const PLAIN = noBoxes(33);

type IconName = React.ComponentProps<typeof Ionicons>['name'];

/** One of the round buttons across the top: the ways to share. */
type Tile = {
  key: string;
  icon: IconName;
  /** One short word under the circle. */
  label: string;
  /** What a screen reader says: the whole action. */
  spoken: string;
  /** Still asking the server whether it may (a spinner in the circle, not tappable yet). */
  waiting?: boolean;
  /** Working on it (a spinner in the circle). */
  busy?: boolean;
  /** The one that stands out, in the brand's colour. */
  lead?: boolean;
  onPress: () => void | Promise<void>;
};

/** One line of the list under them. */
type Row = {
  key: string;
  /** An Ionicon, or 'court' for the court drawn the app's way. */
  icon: IconName | 'court';
  label: string;
  /** A few words under the label, only where the label alone would not say what happens. */
  note?: string;
  danger?: boolean;
  /** Not a thing to tap yet, or only a status (a review asked): dimmed. */
  waiting?: boolean;
  onPress: () => void | Promise<void>;
};

/** What the sheet says once something has happened: a tick when it went, a warning (and Try again) when it did not. */
type Done = { text: string; ok: boolean; retry?: () => void };

/**
 * The sheet's widest: a phone's full width, and on a computer a column about
 * as wide as the post it is about, centred, rather than a strip across the
 * whole window with its buttons at the far left (Oct 6 review).
 */
const SHEET_MAX_W = 480;

/** The narrowest window it is a card on, not a sheet (DragSheet's web twin). */
const CARD_FROM_W = 700;

/** How far down a drag must carry the sheet (or how fast) before letting go closes it. */
const DRAG_CLOSE_PX = 90;
const DRAG_CLOSE_SPEED = 0.9;
/**
 * A tap this soon after the menu opened is the second half of a quick double tap on •••, not a choice: the sheet is
 * most of the way up by then (SHEET_SPRING), so it landed on Archive, Mute or Report, or on the dim and shut the menu
 * (sweep Dec 15). Rows, round buttons and the dim wait this long before they answer.
 */
const OPEN_TAP_GUARD_MS = 350;

/**
 * The "…" menu on a post or an Instant: a short sheet that slides up from the
 * bottom, shaped the way Instagram's is (Oct 5 polish). Across the top, a row
 * of round buttons for the ways to share a post (Send, Story or Instagram, Link, Image,
 * Download); under them a short list, what can't be undone last, after a
 * hairline. Your own post can be edited, pinned, archived or deleted; anyone
 * else's can be reported, and its author muted or blocked. Admins also get
 * "Take down" (or "Restore" once it is down) and, on a post, "Push to bottom"
 * (or "Undo push to bottom"; migration 152); nobody else ever sees any of them.
 * Save is not here: the bookmark sits right beside the ••• everywhere it opens.
 *
 * A post shared to a group only never leaves the group: no picture of it, no
 * link (the server locks both, share_preview in migration 68). Someone
 * else's post is a picture only when the server would show it to a stranger
 * (useOpenOutside, asked ahead as the post comes on screen, so the Image
 * button is settled before the sheet rises).
 */
export default function PostMenu() {
  const styles = useThemedStyles(styleDefinitions);
  const insets = useSafeAreaInsets();
  const { id = '', kind: rawKind } = useLocalSearchParams<{ id?: string; kind?: string }>();
  const { posts, stories, users, currentUserId, currentUser, mutedIds, blockedIds, actions, autoLogSharing, sessions, detectedActivities } = useApp();
  const isHit = rawKind === 'hit';
  const ask = useScopedConfirm();
  // Reporting takes the post or Instant out of every list at once; the menu
  // holds on to it so its "Thanks" note still shows until you close it.
  const reported = useRef<{ post?: Post; story?: Story } | null>(null);
  const story = (isHit ? stories.find((st) => st.id === id) : undefined) ?? reported.current?.story;
  const post = (isHit ? undefined : posts.find((p) => p.id === id)) ?? reported.current?.post;
  const item = post ?? story;
  const author = users.find((u) => u.id === item?.authorId);
  const mine = !!item && item.authorId === currentUserId;
  const [done, setDone] = useState<Done | null>(null);
  // Reported from here: the note thanks you and offers to block them too (Instagram's way).
  const [reportedNow, setReportedNow] = useState(false);
  const navigation = useNavigation();
  // Your own, taken down: why (the rules) and "Ask for a review", once per take-down.
  const { mine: ownRemoved, review, known: reviewKnown, off: reviewsOff } = useReviewOf(item ? { kind: isHit ? 'hit' : 'post', id: item.id, authorId: item.authorId } : undefined, item?.removed);
  // Share to Instagram Story: on its way (the file coming down), and the overlay photographed for it:
  // on a see-through story-sized canvas for a clip's sticker, or drawn onto a photo (`baking`, its address).
  const [working, setWorking] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const sticker = useRef<View>(null);
  const baked = useRef<View>(null);
  const [baking, setBaking] = useState<string | null>(null);
  const photoDrawn = useRef<((ok: boolean) => void) | null>(null);
  // Each tap on Story is its own run; Cancel (or a second run) leaves the one before behind.
  const storyRun = useRef(0);
  const stage = stageSize();
  // Gone: the menu has left the screen (the back button or a swipe, not only close()), so a share
  // still on its way stops before it opens Instagram. Set false again on mount for React's dev double-mount.
  const gone = useRef(false);
  useEffect(() => {
    gone.current = false;
    return () => { gone.current = true; };
  }, []);
  const openOutside = useOpenOutside(post, currentUserId);
  // A long menu (an admin's own post, bigger text on a small phone) scrolls
  // rather than running off the top of the screen.
  const { height: windowHeight, width: windowWidth } = useWindowDimensions();
  // On a computer it is a card in the middle, as every other sheet is there (DragSheet's DialogBox): no grabber, and it
  // fades and settles in rather than rising from the window's foot.
  const [card] = useState(() => Platform.OS === 'web' && isDesktopBrowser() && windowWidth >= CARD_FROM_W);

  // When the menu opened: a tap in its first moment is the rest of the double tap that opened it (OPEN_TAP_GUARD_MS).
  const openedAt = useRef(Date.now());
  const justOpened = () => Date.now() - openedAt.current < OPEN_TAP_GUARD_MS;
  // The same rise and fall as every other sheet (Oct 20 sweep): the sheet spring up, a quick ease-in down.
  const rise = useRef(new Animated.Value(1)).current;
  // How far a finger has pulled the sheet down from where it sits.
  const drag = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (card) Animated.timing(rise, { toValue: 0, duration: 240, easing: Easing.bezier(0.22, 0.61, 0.36, 1), useNativeDriver: true }).start();
    else Animated.spring(rise, { toValue: 0, ...SHEET_SPRING, useNativeDriver: true }).start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rise]);
  // How far the sheet travels: its own height, so it leaves the screen
  // entirely. A fixed 420 left most of a tall menu on screen until the very
  // end, when it vanished at once, which read as a lag after the tap.
  const [sheetH, setSheetH] = useState(Dimensions.get('window').height);
  const [leaving, setLeaving] = useState(false);
  const closing = useRef(false);
  // Deleted from here: by the time the sheet goes, the post has left the app, so it is noted as it happens.
  const deleted = useRef(false);
  // Blocked from here: their posts leave the app at once, as a report's do, so the pages that only showed them go too.
  const blockedHere = useRef(false);
  // The step back at the end is this menu's own: with a page opened over it by then, it closed that page and stayed behind,
  // unseen, taking every click (sweep Dec 30). So it waits until the menu is in front again.
  const lastStep = useRef<() => void>(() => goBack('/'));
  const leaveOnce = useOnceInFront(() => lastStep.current());
  const close = () => {
    if (closing.current) return;
    closing.current = true;
    // Moves on the tap itself with the dim fading alongside, on every sheet's close.
    setLeaving(true);
    // Reported or blocked from the author's own feed of posts (a post's page): that feed would
    // only move on to their next post, or say "No posts yet", so it closes too, back to where you came from.
    const routes = navigation.getState()?.routes ?? [];
    const under = routes[routes.length - 2];
    const takenAway = reportedNow || blockedHere.current;
    const leaveTheirFeed = takenAway && !!author && under?.name === 'posts/[userId]' && (under.params as { userId?: string } | undefined)?.userId === author.id && router.canDismiss();
    // The post's own page (from a notification or a link), and the post just deleted, reported or its author blocked:
    // nothing is left on it but "not available", so it goes too. Opened cold, with no page under that one, Home instead.
    // Its author blocked from another of their posts, further down that page: the same.
    const pageOf = under?.name === 'post/[id]' ? (under.params as { id?: string } | undefined)?.id : undefined;
    const itsPage = !isHit && !!pageOf && (((deleted.current || takenAway) && pageOf === id) || (blockedHere.current && !!author && posts.find((p) => p.id === pageOf)?.authorId === author.id));
    // The full-screen clips, when the one taken away was the last of them: only an empty page is left, so it goes the same way.
    const reel = !isHit && (deleted.current || takenAway) && under?.name === 'reel' ? reelIdsOf(under.key) : undefined;
    const reelEmpty = !!reel && !posts.some((p) => p.id !== id && reel.includes(p.id) && !(blockedHere.current && p.authorId === author?.id));
    const itGoes = itsPage || reelEmpty;
    lastStep.current = itGoes && routes.length < 3 ? homeInstead : itGoes || leaveTheirFeed ? () => router.dismiss(2) : () => goBack('/');
    const away = Animated.timing(rise, { toValue: 1, duration: card ? 150 : SHEET_CLOSE_MS, easing: Easing.bezier(...SHEET_CLOSE_CURVE), useNativeDriver: true });
    // The card goes a little before the dim behind it: the page waits for both.
    (card ? Animated.parallel([away, Animated.delay(SHEET_DIM_OUT_MS)]) : away).start(leaveOnce);
  };
  const closeRef = useRef(close);
  closeRef.current = close;
  // For what closes it once an answer is in (a download, a share): with another page over it by then, it waits and slides
  // away on the way back, as every other sheet does (DragSheet).
  const closeOnce = useOnceInFront(() => closeRef.current());
  // Android's Back: the same slide down as a tap outside or a pull on the grabber, rather than the
  // menu vanishing in one frame (as every other sheet does, DragSheet).
  useAndroidBack(() => { closeRef.current(); return true; });
  // A keyboard on a computer: Tab stays in the card, and the focus goes back to the "…" that opened it.
  const sheetEl = useRef<unknown>(null);
  usePopUpFocus(sheetEl, { into: card, keep: card });
  // Escape in a browser: the same close, seen, rather than the shell's plain step back (as DragSheet's web twin).
  useEffect(() => {
    if (Platform.OS !== 'web') return undefined;
    const onKey = (e: KeyboardEvent) => {
      // With a page opened over the menu (a message's banner tapped), Escape is that page's.
      if (e.key !== 'Escape' || !navigation.isFocused()) return;
      e.preventDefault();
      e.stopPropagation();
      closeRef.current();
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [navigation]);

  // The grabber does what it says: pull the sheet down and let go to close it, or it settles back.
  // From the grabber's strip anywhere; on a phone from anywhere on the sheet too, while its list is at the top.
  const listTop = useRef(true);
  const pullDown = (dy: number, dx: number) => dy > 8 && dy > Math.abs(dx) * 1.4;
  const release = (dy: number, vy: number) => {
    if (dy > DRAG_CLOSE_PX || vy > DRAG_CLOSE_SPEED) { closeRef.current(); return; }
    Animated.spring(drag, { toValue: 0, ...SHEET_SPRING, overshootClamping: true, useNativeDriver: true }).start();
  };
  const handlers = {
    onPanResponderMove: (_: unknown, g: { dy: number }) => drag.setValue(Math.max(0, g.dy)),
    onPanResponderRelease: (_: unknown, g: { dy: number; vy: number }) => release(g.dy, g.vy),
    onPanResponderTerminate: () => release(0, 0),
  };
  const grabberPan = useRef(PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: (_, g) => pullDown(g.dy, g.dx),
    ...handlers,
  })).current;
  const sheetPan = useRef(PanResponder.create({
    onMoveShouldSetPanResponderCapture: (_, g) => Platform.OS !== 'web' && listTop.current && pullDown(g.dy, g.dx),
    ...handlers,
  })).current;

  const say = (text: string, ok: boolean, retry?: () => void) => { if (!gone.current) setDone({ text, ok, retry }); };

  const url = item ? shareLink('post', item.id, currentUser?.handle) : '';
  // Taken down by an admin (migration 108): only its author and admins see
  // it, so there is nothing to save, send, share or edit; deleting and
  // archiving still work.
  const removed = item?.removed;
  const admin = !!currentUser?.isAdmin;
  // Pushed to the bottom of feeds by an admin (migration 152): only admins ever learn it, and never about their own.
  const demoted = useDemotedPosts();
  const pushedDown = admin && !!post && !mine && demoted.has(post.id);
  // Your own clip or photo, straight into Instagram's story editor with a CourtSide sticker (Oct 5;
  // builds with react-native-share only, never in a browser: see mediaStory.ts). A session post with
  // a photo already goes there as the session's picture (its Photo design), so there it is the clip only.
  const storyMedia: { url: string; kind: StoryMediaKind } | null = post && mine && !removed && currentUser && canShareMediaStory()
    ? (post.videoUrl ? { url: post.videoUrl, kind: 'video' } : post.imageUrl && !post.session ? { url: post.imageUrl, kind: 'photo' } : null)
    : null;
  // A photo with the overlay drawn onto it, out of sight: answers with the picture once the photo
  // has drawn (two frames later, so it is on screen), or null if it will not load within 8 seconds.
  const bake = (photo: string) => new Promise<View | null>((resolve) => {
    let settled = false;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      photoDrawn.current = null;
      if (!ok) { resolve(null); return; }
      requestAnimationFrame(() => requestAnimationFrame(() => resolve(baked.current)));
    };
    const timer = setTimeout(() => finish(false), 8000);
    photoDrawn.current = finish;
    setBaking(photo);
  });
  const toStory = async () => {
    if (!post || !storyMedia || working) return;
    const run = ++storyRun.current;
    // Closing the menu (a tap above it, the back button) or Cancel while the file is still coming
    // down cancels the share: Instagram does not open on its own a moment later.
    const cancelled = () => closing.current || gone.current || storyRun.current !== run;
    setDone(null);
    setWorking(true);
    try {
      const said = await shareMediaToStory({
        url: storyMedia.url, kind: storyMedia.kind, id: post.id, sticker: sticker.current, cancelled,
        ...(storyMedia.kind === 'photo' ? { bake: () => bake(storyMedia.url) } : {}),
      });
      if (cancelled()) return;
      if (said) say(said, false, () => { void toStory(); });
      else closeOnce();
    } catch (err) {
      if (cancelled()) return;
      say(err instanceof Error && err.message ? err.message : 'Instagram couldn’t be opened. Try again.', false, () => { void toStory(); });
    } finally {
      if (!gone.current && storyRun.current === run) { setWorking(false); setBaking(null); }
    }
  };
  const cancelStory = () => {
    storyRun.current += 1;
    setWorking(false);
    setBaking(null);
  };
  // What Instagram gets is the file as uploaded (mediaStory.ts): "posted without sound" and a trim
  // are applied by CourtSide's player, not cut into it, so the wait says so rather than surprise anyone.
  const trimmed = !!post && (post.trimStart != null || post.trimEnd != null);
  const asIs = !!post && storyMedia?.kind === 'video' && (!!post.muted || trimmed);
  const asIsNote = !asIs ? undefined
    : post?.muted ? (trimmed ? 'Instagram gets the whole clip, with its sound. Trim and mute it there.' : 'Instagram gets the clip with its sound. Mute it there.')
    : 'Instagram gets the whole clip, before your trim. Trim it there.';

  const download = async () => {
    if (!post || downloading) return;
    setDone(null);
    setDownloading(true);
    try {
      await downloadMedia(post.videoUrl ?? post.imageUrl!, post.id.slice(0, 8));
      closeOnce();
    } catch (err) {
      // The menu closed meanwhile: said as a note at the top, as a report is.
      if (gone.current || closing.current) { showToast({ title: 'That didn’t download', body: 'Check your connection and try again.', icon: 'alert-circle-outline' }); return; }
      say(err instanceof Error && err.message ? err.message : 'It couldn’t be downloaded. Check your connection and try again.', false, () => { void download(); });
    } finally {
      if (!gone.current) setDownloading(false);
    }
  };
  const shareTheLink = async () => {
    if (!post) return;
    try {
      const note = await shareOutside(postShareText(post, users.find((u) => u.id === post.authorId), currentUserId), url);
      if (note) say(note, true);
      else closeOnce();
    } catch {
      say(`Share this link: ${url}`, true);
    }
  };

  // The ways to share, as round buttons. A hit is a moment, not a keepsake: an Instant has none.
  const tiles: Tile[] = [];
  if (post && !removed) {
    // Your own post with a session on it: Share, first and in the brand's colour, opens the page with every way to
    // share it (share-session, whose first button is Instagram). It was "Image", fourth in the row, and nobody found
    // it: "in a activity you have to tap the activity then share which is not very intuitive" (Jan 2, 2027, owner).
    // Story beside it is the quick way, a clip or photo straight into Instagram's story editor.
    const sessionShare = mine && !!post.session;
    if (sessionShare) tiles.push({ key: 'share', icon: 'arrow-redo-outline', label: 'Share', lead: true, spoken: 'Share your session', onPress: () => router.replace({ pathname: '/share-session', params: { post: post.id } }) });
    // A group-only post goes only to people in that group (the Send sheet lists no one else).
    tiles.push({ key: 'send', icon: 'paper-plane-outline', label: 'Send', spoken: 'Send to someone on CourtSide', onPress: () => router.replace({ pathname: '/share', params: { kind: 'post', id: post.id } }) });
    if (storyMedia) tiles.push({ key: 'story', icon: 'logo-instagram', label: 'Story', spoken: storyMedia.kind === 'video' ? 'Share your clip to your Instagram story' : 'Share your photo to your Instagram story', busy: working, onPress: toStory });
    // A group-only post stays in its group: no link to it goes outside.
    if (!post.groupId) tiles.push({ key: 'link', icon: 'link-outline', label: 'Link', spoken: 'Share a link to this post', onPress: shareTheLink });
    // Any post without your session on it shares as its own card. Settled before the
    // sheet rises (openOutside.ts); still asking, it waits at the end of the row, so nothing moves if the answer is no.
    if (!sessionShare && openOutside !== false) tiles.push({ key: 'image', icon: 'image-outline', label: 'Image', spoken: 'Share this post as a picture', waiting: openOutside === null, onPress: () => router.replace({ pathname: '/share-card', params: { id: post.id } }) });
    // The original file, for the owner and for CourtSide's own channels (an admin): one tap to the camera roll, then Instagram.
    // Android's share sheet has no "Save to gallery" (a real save needs a new build: docs/android-setup.md), so there it says what it does.
    // Not one pushed to the bottom: it is no candidate for featuring.
    if ((post.videoUrl || post.imageUrl) && (mine || (admin && post.featureOk !== false && !pushedDown))) {
      tiles.push({ key: 'download', icon: 'download-outline', label: Platform.OS === 'android' ? 'Original' : 'Download', spoken: Platform.OS === 'android' ? 'Share the original file' : 'Download the original', busy: downloading, onPress: download });
    }
  }

  // The list: what you can do to it, then (after a hairline) what can't be taken back or reports it.
  const rows: Row[] = [];
  const dangerRows: Row[] = [];
  // Your own, taken down: the rule it broke, and asking us to look again (or where that stands).
  if (removed && ownRemoved && item) {
    const what = isHit ? 'hit' as const : 'post' as const;
    const thing = thingWord(what, post?.kind === 'clip');
    rows.push({ key: 'rules', icon: 'book-outline', label: 'See the rules', note: `Why your ${thing} was removed.`, onPress: () => router.replace({ pathname: '/guidelines', params: { rule: removed.reason, what: thing } }) });
    // No ask to offer before reviews are on this database (migration 20261006000139).
    if (!reviewsOff) rows.push(
      review?.status === 'open'
        ? { key: 'review', icon: 'time-outline', label: 'Review asked', note: 'We’ll let you know.', waiting: true, onPress: () => undefined }
        : review?.status === 'kept'
          ? { key: 'review', icon: 'checkmark-done-outline', label: 'Reviewed', note: 'We looked again, and it stays removed.', waiting: true, onPress: () => undefined }
          : { key: 'review', icon: 'refresh-outline', label: 'Ask for a review', note: 'Someone on our team looks at it again.', waiting: !reviewKnown, onPress: () => router.replace({ pathname: '/review-request', params: { kind: what, id: item.id } }) },
    );
  }
  if (mine && story) {
    // Archive only while it is still up: an expired Instant is already in your archive for good.
    const stillUp = !story.removed && Date.parse(story.expiresAt) > Date.now();
    if (stillUp) rows.push({ key: 'archive', icon: 'archive-outline', label: story.archived ? 'Unarchive' : 'Archive', note: story.archived ? undefined : 'Only you can see it', onPress: () => { actions.toggleArchiveStory(story.id); close(); } });
    dangerRows.push({ key: 'delete', icon: 'trash-outline', label: 'Delete', danger: true, onPress: () => ask({ title: 'Delete Instant?', message: 'Its likes and comments go with it. This can’t be undone.', confirmLabel: 'Delete', destructive: true, onConfirm: () => { void actions.deleteStory(story.id); close(); } }) });
  }
  if (mine && post) {
    // "Add photo" (Dec 18, owner: "Ppl should be able to have a routine with it like they know exactly where to go"):
    // the first thing in your own session's •••, wherever that session shows (its page, its card, its row in the feed),
    // while it has no photo or clip. Never a box on the post itself: a post without a photo is complete as it is.
    // It opens the photo picker on the same post (its photos page, as the push does: addPhotoPage).
    const addTo = !removed && canAddPhotos(post, currentUserId) ? addPhotoPage(post, sessions, detectedActivities) : null;
    if (addTo) rows.push({ key: 'add-photo', icon: 'camera-outline', label: 'Add photo', onPress: () => router.replace(addTo) });
    if (!removed && post.autoLogged) {
      // Your session that logged itself (migration 193): the server's card, seen by whoever you chose. A caption,
      // photo, score, tags or the court go on by posting it, from its own page, as from "Tennis logged". Past the
      // 30 days the tracker's own record is kept, the session in your log opens instead; not there either, no row.
      const open = autoLogPage(post, sessions, detectedActivities);
      const note = seenByLine(shownTo(autoLogSharing, post.session?.source, currentUser, !!post.autoHeld));
      if (open === 'list') rows.push({ key: 'edit', icon: 'create-outline', label: 'Add the score or post it', note, onPress: () => router.replace('/your-sessions') });
      // (Add photo is the row above it.)
      else if (open) rows.push({ key: 'edit', icon: addTo ? 'create-outline' : 'camera-outline', label: addTo ? 'Add the score or post it' : 'Add a photo or score, and post it', note, onPress: () => router.replace(open) });
      rows.push({ key: 'pin', icon: 'pin-outline', label: post.pinned ? 'Unpin from profile' : 'Pin to profile', onPress: () => { actions.togglePinPost(post.id); close(); } });
    } else if (!removed) {
      rows.push({ key: 'edit', icon: 'create-outline', label: 'Edit', onPress: () => router.replace({ pathname: '/edit-post', params: { id: post.id, kind: 'post' } }) });
      // A place only typed, with no court: one tap to pick the court, so the post shows on its page.
      // Known adults only: a court tag says where a minor regularly plays.
      // Never on a group-only post: the server keeps those off every court's page.
      if (post.location && !post.court && !post.groupId && currentUser && !notKnownAdult(currentUser)) {
        rows.push({ key: 'court', icon: 'court', label: 'Add the court', note: 'Shows it on the court’s page', onPress: () => router.replace({ pathname: '/edit-post', params: { id: post.id, kind: 'post', pickPlace: '1' } }) });
      }
      // Never on a post shared to one group only: it isn't on your profile, so there is nothing to pin (sweep Dec 29).
      if (!post.groupId) rows.push({ key: 'pin', icon: 'pin-outline', label: post.pinned ? 'Unpin from profile' : 'Pin to profile', onPress: () => { actions.togglePinPost(post.id); close(); } });
    }
    rows.push({ key: 'archive', icon: 'archive-outline', label: post.archived ? 'Unarchive' : 'Archive', note: post.archived ? undefined : 'Only you can see it', onPress: () => { actions.toggleArchivePost(post.id); close(); } });
    // Asked once, the way other apps ask; the menu stays up behind the question, so Cancel leaves you on it.
    dangerRows.push({ key: 'delete', icon: 'trash-outline', label: 'Delete', danger: true, onPress: () => ask({ title: 'Delete post?', message: 'Its likes and comments go with it. This can’t be undone.', confirmLabel: 'Delete', destructive: true, onConfirm: () => { deleted.current = true; actions.deletePost(post.id); close(); } }) });
  } else if (item && author && !mine) {
    const muted = mutedIds.includes(author.id);
    const blocked = blockedIds.includes(author.id);
    rows.push({ key: 'mute', icon: muted ? 'volume-high-outline' : 'volume-mute-outline', label: muted ? `Unmute ${shownName(author)}` : `Mute ${shownName(author)}`, note: muted ? undefined : 'You won’t see their posts. They aren’t told.', onPress: () => { actions.toggleMute(author.id); close(); } });
    // Asked first, as a comment's report is; the menu stays up behind the question and says thanks after.
    // The thanks only once it is in; if it didn't send, the note says so, with Try again.
    const sendReport = () => {
      reported.current = { post, story };
      void actions.reportUser(author.id, `${isHit ? 'hit' : 'post'}:${item.id}`).then((filed) => {
        if (filed) { setReportedNow(true); if (gone.current || closing.current) thankForReport(author, actions); else say(REPORT_THANKS, true); return; }
        // The menu closed meanwhile: said as a note at the top, as every other report is (it was not said at all, sweep Dec 30).
        if (gone.current || closing.current) { reportNotSent(); return; }
        say(`${REPORT_NOT_SENT.title}. ${REPORT_NOT_SENT.body}`, false, sendReport);
      });
    };
    dangerRows.push({ key: 'report', icon: 'flag-outline', label: 'Report', danger: true, onPress: () => ask(reportQuestion(isHit ? 'Instant' : post?.kind === 'clip' ? 'clip' : 'post', sendReport)) });
    // Unblocking is one tap; blocking asks first and says what it does.
    dangerRows.push({ key: 'block', icon: 'ban-outline', label: blocked ? `Unblock ${shownName(author)}` : `Block ${shownName(author)}`, danger: !blocked, onPress: () => {
      if (blocked) { actions.toggleBlock(author.id); close(); return; }
      ask(blockQuestion(author, () => { if (!actions.isBlocked(author.id)) actions.toggleBlock(author.id); blockedHere.current = true; close(); }));
    } });
  }
  // Admins only (the database refuses anyone else): push a post to the very bottom of everyone's feeds,
  // or undo that. A shadow, not a take-down: it stays on its author's profile and opens from a link,
  // and its author is never told. Asked first; undoing is one tap.
  if (admin && post && !mine && !removed) {
    dangerRows.push(pushedDown
      ? { key: 'demote', icon: 'arrow-up-circle-outline', label: 'Undo push to bottom', note: 'Back to its usual place in feeds', onPress: () => { void actions.setPostDemoted(post.id, false); close(); } }
      : { key: 'demote', icon: 'arrow-down-circle-outline', label: 'Push to bottom', note: 'Last in everyone’s feeds. Its author isn’t told.', onPress: () => ask({
        title: 'Push to the bottom?',
        message: 'It moves to the very bottom of every feed. Only you and the other admin can see this. The author isn’t told.',
        confirmLabel: 'Push to bottom',
        onConfirm: () => { void actions.setPostDemoted(post.id, true); close(); },
      }) });
  }
  // Admins only (the database refuses anyone else): take it down, with a
  // reason, on its own page; or, once down, put it back. Never on your own:
  // Delete and Archive are there for that.
  if (admin && item && !mine) {
    const what = isHit ? 'hit' as const : 'post' as const;
    dangerRows.push(removed
      ? { key: 'restore', icon: 'eye-outline', label: 'Restore', note: 'Everyone who could see it sees it again', onPress: () => { void actions.restoreContent(what, item.id); close(); } }
      : { key: 'takedown', icon: 'eye-off-outline', label: 'Take down', note: 'Breaks CourtSide’s rules. Its author is told why.', danger: true, onPress: () => router.replace({ pathname: '/take-down', params: { kind: what, id: item.id } }) });
  }

  // Each button's width: 72 where the row has room, narrower so five still fit a small phone.
  const tileW = Math.min(72, Math.floor((Math.min(windowWidth, SHEET_MAX_W) - spacing.md * 2) / Math.max(4, tiles.length)));

  const listRow = (row: Row) => (
    <Pressable
      key={row.key}
      accessibilityRole="button"
      accessibilityLabel={row.label}
      accessibilityHint={row.note}
      accessibilityState={{ disabled: !!row.waiting }}
      disabled={!!row.waiting}
      onPress={() => { if (!justOpened()) void row.onPress(); }}
      style={({ pressed }) => [styles.row, pressed && styles.rowPressed, row.waiting && styles.dimmed]}
    >
      {row.icon === 'court'
        ? <View style={styles.glyph}><CourtGlyph size={17} color={row.danger ? colors.danger : colors.text} /></View>
        : <Ionicons name={row.icon} size={22} color={row.danger ? colors.danger : colors.text} />}
      <View style={styles.rowWords}>
        <Text style={[styles.label, row.danger && styles.labelDanger]}>{row.label}</Text>
        {row.note ? <Text style={styles.note}>{row.note}</Text> : null}
      </View>
    </Pressable>
  );

  // The foot under a plain panel's answers: the sheet rule's (plainFoot) less what the sheet already keeps there.
  const plainPanelFoot = { paddingBottom: Math.max(0, plainFoot(insets.bottom) - insets.bottom - spacing.md) };
  const body = PLAIN && !item ? (
    <View style={[styles.plainPanel, plainPanelFoot]} accessibilityLiveRegion="polite">
      <Text style={styles.plainText}>{isHit ? 'This Instant isn’t available. It may have ended or been deleted.' : 'This post isn’t available. It may have been deleted.'}</Text>
      <PlainActions style={styles.plainActions}><InkButton label="Close" onPress={close} /></PlainActions>
    </View>
  ) : PLAIN && done ? (
    <View style={[styles.plainPanel, plainPanelFoot]} accessibilityLiveRegion="polite" {...(Platform.OS === 'web' ? { role: 'status', 'aria-live': 'polite' } : {})}>
      <Text style={[styles.plainText, !done.ok && styles.labelDanger]}>{done.text}</Text>
      <PlainActions style={styles.plainActions}>
        {done.retry ? <TextAction label="Try again" onPress={() => { const again = done.retry; setDone(null); again?.(); }} /> : null}
        {reportedNow && author && !blockedIds.includes(author.id) ? (
          <TextAction tone="danger" label={`Block ${shownName(author)}`} accessibilityLabel={`Block ${shownName(author)}`} onPress={() => ask(blockQuestion(author, () => { if (!actions.isBlocked(author.id)) actions.toggleBlock(author.id); blockedHere.current = true; close(); }))} />
        ) : null}
        <InkButton label="Done" onPress={close} />
      </PlainActions>
    </View>
  ) : PLAIN && working ? (
    <View style={[styles.plainPanel, plainPanelFoot]} accessibilityLiveRegion="polite" {...(Platform.OS === 'web' ? { role: 'status', 'aria-live': 'polite' } : {})}>
      <Text style={styles.plainText}>{storyMedia?.kind === 'photo' ? 'Getting your photo ready for Instagram…' : 'Getting your clip ready for Instagram…'}</Text>
      {asIsNote ? <Text style={[styles.panelNote, styles.plainNote]}>{asIsNote}</Text> : null}
      <PlainActions style={styles.plainActions}><CourtSpinner size={20} /><TextAction label="Cancel" tone="muted" onPress={cancelStory} /></PlainActions>
    </View>
  ) : !item ? (
    // Opened for something no longer loaded (an Instant that ran out, a post deleted, an old link).
    <View style={styles.panel} accessibilityLiveRegion="polite">
      <Ionicons name="time-outline" size={26} color={colors.textMuted} />
      <Text style={styles.panelText}>{isHit ? 'This Instant isn’t available. It may have ended or been deleted.' : 'This post isn’t available. It may have been deleted.'}</Text>
      <View style={styles.panelButtons}>
        <Pressable accessibilityRole="button" onPress={close} style={({ pressed }) => [styles.primary, pressed && styles.pressedButton]}><Text style={styles.primaryText}>Done</Text></Pressable>
      </View>
    </View>
  ) : done ? (
    <View style={styles.panel} accessibilityLiveRegion="polite" {...(Platform.OS === 'web' ? { role: 'status', 'aria-live': 'polite' } : {})}>
      <Ionicons name={done.ok ? 'checkmark-circle' : 'alert-circle'} size={26} color={done.ok ? colors.brand : colors.danger} />
      <Text style={styles.panelText}>{done.text}</Text>
      <View style={styles.panelButtons}>
        {done.retry ? (
          <Pressable accessibilityRole="button" onPress={() => { const again = done.retry; setDone(null); again?.(); }} style={({ pressed }) => [styles.secondary, pressed && styles.pressedButton]}><Text style={styles.secondaryText}>Try again</Text></Pressable>
        ) : null}
        {/* Instagram's next step after a report: block them too (asked first, as blocking always is). */}
        {reportedNow && author && !blockedIds.includes(author.id) ? (
          <Pressable accessibilityRole="button" accessibilityLabel={`Block ${shownName(author)}`} onPress={() => ask(blockQuestion(author, () => { if (!actions.isBlocked(author.id)) actions.toggleBlock(author.id); blockedHere.current = true; close(); }))} style={({ pressed }) => [styles.secondary, styles.blockButton, pressed && styles.pressedButton]}>
            <Text style={[styles.secondaryText, styles.blockText]} numberOfLines={1}>Block {shownName(author)}</Text>
          </Pressable>
        ) : null}
        <Pressable accessibilityRole="button" onPress={close} style={({ pressed }) => [styles.primary, pressed && styles.pressedButton]}><Text style={styles.primaryText}>Done</Text></Pressable>
      </View>
    </View>
  ) : working ? (
    // The clip coming down for Instagram (it can take a while): what is happening, what Instagram gets, and a way out.
    <View style={styles.panel} accessibilityLiveRegion="polite" {...(Platform.OS === 'web' ? { role: 'status', 'aria-live': 'polite' } : {})}>
      <CourtSpinner size={26} />
      <Text style={styles.panelText}>{storyMedia?.kind === 'photo' ? 'Getting your photo ready for Instagram…' : 'Getting your clip ready for Instagram…'}</Text>
      {asIsNote ? <Text style={styles.panelNote}>{asIsNote}</Text> : null}
      <View style={styles.panelButtons}>
        <Pressable accessibilityRole="button" onPress={cancelStory} style={({ pressed }) => [styles.secondary, pressed && styles.pressedButton]}><Text style={styles.secondaryText}>Cancel</Text></Pressable>
      </View>
    </View>
  ) : (
    <ScrollView
      style={{ maxHeight: Math.max(240, windowHeight - insets.top - insets.bottom - 64) }}
      contentContainerStyle={styles.list}
      bounces={false}
      showsVerticalScrollIndicator={false}
      scrollEventThrottle={32}
      onScroll={(e) => { listTop.current = e.nativeEvent.contentOffset.y <= 0; }}
    >
      {removed ? (
        // Why it is down, in the words its author was given; who did it is never shown.
        <View style={styles.removedBox} accessibilityRole="text">
          <Ionicons name="eye-off-outline" size={20} color={colors.danger} />
          <View style={{ flex: 1 }}>
            <Text style={styles.removedTitle}>{removedLine(removed)}</Text>
            <Text style={styles.note}>{mine ? 'Only you and CourtSide’s admins can see it.' : 'Only its author and admins can see it.'}</Text>
          </View>
        </View>
      ) : null}
      {tiles.length ? (
        <View style={styles.tiles}>
          {tiles.map((tile) => {
            const still = tile.waiting || tile.busy;
            return (
              <Press
                key={tile.key}
                accessibilityRole="button"
                accessibilityLabel={tile.spoken}
                accessibilityState={{ disabled: !!still, busy: !!tile.busy }}
                disabled={!!still}
                onPress={() => { if (!justOpened()) void tile.onPress(); }}
                style={[styles.tile, { width: tileW }]}
              >
                {({ pressed }) => (
                  <>
                    <View style={[styles.tileCircle, tile.lead && styles.tileLead, pressed && (tile.lead ? styles.tileLeadPressed : styles.tileCirclePressed), tile.waiting && styles.dimmed]}>
                      {still ? <CourtSpinner size={20} ink={colors.textMuted} /> : <Ionicons name={tile.icon} size={23} color={tile.lead ? colors.brandInk : colors.text} />}
                    </View>
                    <Text style={[styles.tileLabel, tile.waiting && styles.dimmed]} numberOfLines={1}>{tile.label}</Text>
                  </>
                )}
              </Press>
            );
          })}
        </View>
      ) : null}
      {tiles.length && (rows.length || dangerRows.length) ? <View style={styles.rule} /> : null}
      {rows.map(listRow)}
      {rows.length && dangerRows.length ? <View style={styles.rule} /> : null}
      {dangerRows.map(listRow)}
    </ScrollView>
  );

  // Which panel the sheet shows; once it has changed, each new one fades in. On its way out it keeps the one it had: the
  // post deleted (or its author blocked) here is out of the app at once, and the menu slid away saying "This post isn’t
  // available", or with Pin turned to Unpin.
  const nowKey = !item ? 'gone' : done ? 'done' : working ? 'working' : 'list';
  const shown = useRef({ key: nowKey, body });
  if (!leaving && !deleted.current && !blockedHere.current) shown.current = { key: nowKey, body };
  const bodyKey = shown.current.key;
  const firstBody = useRef(bodyKey);
  const bodyChanged = useRef(false);
  if (bodyKey !== firstBody.current) bodyChanged.current = true;

  return (
    <View style={[styles.backdrop, card && styles.backdropCard]}>
      <SheetBackdrop leaving={leaving} />
      {/* onPress too: a browser runs onPressIn for a quick tap only when there is one (as in Tappable). close() runs once. */}
      <Pressable accessibilityRole="button" accessibilityLabel="Close menu" onPressIn={() => { if (!justOpened()) close(); }} onPress={() => { if (!justOpened()) close(); }} style={StyleSheet.absoluteFill} />
      <Animated.View
        ref={sheetEl as never}
        {...sheetPan.panHandlers}
        onLayout={(e) => { const h = Math.ceil(e.nativeEvent.layout.height); if (h > 0) setSheetH((was) => (Math.abs(was - (h + 24)) > 32 ? h + 24 : was)); }}
        style={[
          styles.sheet,
          // On a dark court the page behind is dimmed to almost the sheet's own colour: a step lighter keeps its edge.
          pageIsDark() && { backgroundColor: colors.bgElevated },
          card
            ? [styles.card, { opacity: rise.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }), transform: [{ translateY: rise.interpolate({ inputRange: [0, 1], outputRange: [0, 10] }) }, { scale: rise.interpolate({ inputRange: [0, 1], outputRange: [1, 0.97] }) }] }]
            : { paddingBottom: insets.bottom + spacing.md, transform: [{ translateY: Animated.add(rise.interpolate({ inputRange: [0, 1], outputRange: [0, sheetH] }), drag) }] },
        ]}
      >
        {storyMedia && currentUser ? (
          <>
            {/* The overlay for Share to Instagram Story, drawn story-sized (1080 × 1920 on this screen) out of sight under the
                sheet's own colour and photographed when tapped (mediaStory.ts). Its bottom sits on the sheet's bottom, so the
                overlay itself (in the story's lower part) is on screen under the cover; the sheet clips the rest, so a photo
                being drawn on never shows above the sheet. */}
            <View pointerEvents="none" aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.stickerClip}>
              <View style={[styles.stickerStage, stage]}>
                <View ref={sticker} collapsable={false} style={stage}>
                  <StoryOverlayCanvas width={stage.width} handle={currentUser.handle} />
                </View>
                {baking ? (
                  <View ref={baked} collapsable={false} style={[StyleSheet.absoluteFill, stage]}>
                    <StoryOverlayCanvas width={stage.width} handle={currentUser.handle} photo={baking} onPhotoLoad={(ok) => photoDrawn.current?.(ok)} />
                  </View>
                ) : null}
              </View>
            </View>
            <View pointerEvents="none" style={[styles.stickerCover, pageIsDark() && { backgroundColor: colors.bgElevated }]} />
          </>
        ) : null}
        {/* The grabber, in a strip tall enough to take hold of. */}
        {card ? null : (
          <View {...grabberPan.panHandlers} style={styles.grabberStrip}>
            <View style={styles.grabber} />
          </View>
        )}
        {/* Report → Thanks, or Story → "Getting your clip ready": the new panel fades in as the
            sheet's top edge glides to its new height, instead of both changing in one frame (Oct 22). */}
        <HeightGlide duration={260}>
          <Reanimated.View key={bodyKey} entering={bodyChanged.current ? FadeIn.duration(200) : undefined}>
            {shown.current.body}
          </Reanimated.View>
        </HeightGlide>
      </Animated.View>
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'transparent', justifyContent: 'flex-end' },
  // A drag with a mouse moves the sheet rather than selecting its words.
  // A drag moves the whole sheet (its transform), centred and capped on a wide window, so pulling it down still closes it there.
  sheet: { width: '100%', maxWidth: SHEET_MAX_W, alignSelf: 'center', backgroundColor: colors.bg, borderTopLeftRadius: corner(24), borderTopRightRadius: corner(24), paddingHorizontal: spacing.md, userSelect: 'none' },
  // On a computer: DialogBox's place, corners and shadow.
  backdropCard: { justifyContent: 'center' },
  card: { borderRadius: corner(22), paddingTop: spacing.lg, paddingBottom: spacing.md, boxShadow: '0 24px 60px rgba(0,0,0,0.28), 0 4px 14px rgba(0,0,0,0.12)' },
  // The same grabber as the comments sheet's, in a strip a finger can find.
  grabberStrip: { height: 24, alignItems: 'center', justifyContent: 'center', marginBottom: 2 },
  grabber: { width: 40, height: 4, borderRadius: 2, backgroundColor: colors.borderStrong },
  list: { gap: 2, paddingBottom: 2 },
  // The round buttons: one fixed width each, from the left, so a button settling late at the end moves nothing.
  // The first circle's edge lines up with the list's icons below it.
  tiles: { flexDirection: 'row', paddingTop: 4, paddingBottom: spacing.md },
  tile: { alignItems: 'center', gap: 7, paddingVertical: 2 },
  tileCircle: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  tileCirclePressed: { backgroundColor: colors.surfaceAlt },
  tileLead: { backgroundColor: colors.brand, borderColor: colors.brand },
  tileLeadPressed: { opacity: PRESS_DIM },
  tileLabel: { ...font('500'), fontSize: 12.5, color: colors.text },
  dimmed: { opacity: 0.45 },
  rule: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginHorizontal: spacing.sm, marginVertical: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 50, paddingVertical: 11, paddingHorizontal: spacing.sm, borderRadius: radius.md },
  rowWords: { flex: 1, gap: 2 },
  // The court glyph is narrower than an icon: as wide as one, so the labels line up.
  glyph: { width: 22, alignItems: 'center' },
  rowPressed: { backgroundColor: colors.surfaceAlt },
  // The Instagram overlay's hidden copy, clipped to the sheet, and the sheet-coloured cover over it (the rows draw on top).
  stickerClip: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, overflow: 'hidden', borderTopLeftRadius: corner(24), borderTopRightRadius: corner(24) },
  stickerStage: { position: 'absolute', left: 0, bottom: 0 },
  stickerCover: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: colors.bg, borderTopLeftRadius: corner(24), borderTopRightRadius: corner(24) },
  label: { ...font('500'), fontSize: 16, letterSpacing: -0.1, color: colors.text },
  labelDanger: { color: colors.danger },
  note: { ...typography.small, color: colors.textMuted },
  removedBox: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12, paddingHorizontal: spacing.md, marginBottom: spacing.sm, borderRadius: radius.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  removedTitle: { ...typography.body, ...font('600'), color: colors.danger },
  // What happened, in the sheet's place: an icon, a line or two, and the way on.
  // The sheet rule (Plain): words 24 in from the sheet's edge (the sheet's own 12 and 12 more), under the grabber.
  plainPanel: { paddingTop: spacing.xs, paddingHorizontal: spacing.md },
  // What happened is the sheet's headline: a sheet's headline size.
  plainText: { ...plainText.titleLg },
  plainNote: { textAlign: 'left', marginTop: spacing.sm },
  plainActions: { marginTop: spacing.xl },
  panel: { alignItems: 'center', gap: spacing.sm, paddingTop: spacing.md, paddingBottom: spacing.lg, paddingHorizontal: spacing.lg },
  panelText: { ...typography.body, ...font('500'), color: colors.text, textAlign: 'center', lineHeight: 21 },
  panelNote: { ...typography.small, color: colors.textMuted, textAlign: 'center', lineHeight: 18 },
  panelButtons: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm },
  primary: { minHeight: 44, minWidth: 112, paddingHorizontal: spacing.xl, borderRadius: buttonShape.radius, ...buttonShape.curve, backgroundColor: colors.text, alignItems: 'center', justifyContent: 'center' },
  primaryText: { ...typography.bodyStrong, color: colors.bg },
  secondary: { minHeight: 44, minWidth: 112, paddingHorizontal: spacing.xl, borderRadius: buttonShape.radius, ...buttonShape.curve, backgroundColor: colors.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.borderStrong, alignItems: 'center', justifyContent: 'center' },
  secondaryText: { ...typography.bodyStrong, color: colors.text },
  pressedButton: { transform: [{ scale: PRESS_SHRINK }] },
  blockButton: { maxWidth: 220, borderColor: colors.danger },
  blockText: { color: colors.danger },
});
