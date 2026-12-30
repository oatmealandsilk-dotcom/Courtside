import { brandShadow } from '@/theme/fillMode';
import { PRESS_DIM } from '@/theme/press';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { TipBubble } from '@/components/TipBubble';
import { learned, useTip } from '@/features/tips/tips';
import { Wash } from '@/components/Wash';
import { PlayerName } from '@/components/PlayerName';
import React, { memo, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  FlatList,
  Keyboard,
  Modal,
  Platform,
  Animated,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
  type AccessibilityActionEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ViewStyle,
} from 'react-native';
import { Press } from '@/components/Press';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams, useNavigation } from 'expo-router';
import { useIsFocused } from '@/lib/useIsFocused';
import { useGoes } from '@/lib/useGoes';
import Ionicons from '@expo/vector-icons/Ionicons';
import Svg, { Path } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Gesture, GestureDetector, State } from 'react-native-gesture-handler';

import { Avatar, BrandWash, EmptyState } from '@/components/ui';
import { FaceLink } from '@/components/FaceLink';
import { useRestKey } from '@/components/ui/restMotion';
import { GROUP_CAP, GroupAvatar, chatPhoto, eventText, groupName, isGroupChat, isMuted, leaveGroupMessage, othersIn, sharesReceipts } from '@/features/messages/groups';
import { HitGlyph } from '@/components/HitGlyph';
import { useToday } from '@/components/tennis/month/useDays';
import { spotsWords } from '@/features/hits/audience';
import { hitWhenHere } from '@/features/hits/courtClock';
import { isFlexibleHit } from '@/features/hits/flexible';
import { goBack, isProfilePageOf, openOrReturn, useBrowserBack } from '@/lib/goBack';
import { wayOn } from '@/lib/wayOn';
import { CourtSpinner } from '@/components/CourtSpinner';
import { Bone } from '@/components/Skeleton';
import { ChatShape } from '@/features/inspo/ChatShape';
import { hasPicture } from '@/features/activity/feedLooks/ActivitiesList';
import { DEMO_CHAT_WAIT, useChatLoadLook } from '@/features/inspo/chatload';
import { usePerson } from '@/features/players/usePerson';
import { draftFor, keepDraft, keepRefused, keepReply, onRefused, replyFor } from '@/features/messages/drafts';
import { LiveBars, VoiceNote } from '@/components/VoiceNote';
import { EmojiKeyboard } from '@/components/EmojiKeyboard';
import { isDesktopBrowser } from '@/lib/browserDevice';
import { VOICE_LIMIT_MS, canRecordVoice, clock, useVoiceRecorder, type LiveLevels, type VoiceRecording } from '@/features/voice/useVoiceRecorder';
import { sayMicBlocked, useMicSwitch } from '@/features/voice/micSwitch';
import { openCourt } from '@/features/players/courtLink';
import { isOpenToHit } from '@/features/players/openToHit';
import { friendUp } from '@/features/players/friendUp';
import { useOpenClock } from '@/features/players/useOpenClock';
import { tillWords } from '@/features/places/courtTime';
import { agoLabel } from '@/components/map/markers';
import { COURT_CARD_W, CourtCard } from '@/features/messages/CourtCard';
import { CourtMapSnapshots } from '@/components/map/CourtMapThumb';
import { PHOTO_W, PhotoStack, PhotoTray, PhotoViewer, type TileRect, type TrayPhoto } from '@/features/messages/ChatPhotoViews';
import { MAX_CHAT_PHOTOS, useChatPhotosReady, useSendProgress } from '@/features/messages/chatPhotos';
import { pickPhotos, takePhoto } from '@/components/MediaPicker';
import { Tappable, useDoubleTap } from '@/components/Tappable';
import { TileCover } from '@/components/TileCover';
import { chatStamp, chatStampParts, chatTime } from '@/lib/format';
import { tileCropLayer } from '@/lib/crop';
import { firstLink } from '@/lib/links';
import { LINK_CARD_W, LinkCard, linkCardShows } from '@/features/messages/LinkCard';
import { useLinkPreview } from '@/features/messages/linkPreview';
import { gifMessage, readGifMessage } from '@/features/gifs/gifLink';
import { GifGlyph, GifView, gifSize } from '@/features/gifs/GifView';
import { GifSheet } from '@/features/gifs/GifSheet';
import { gifsOn } from '@/features/gifs/klipy';
import { cardOnlyLink, profileInLink, withoutLink } from '@/features/messages/profileLink';
import { PROFILE_CARD_W, ProfileCard } from '@/features/messages/ProfileCard';
import { useDragDownDismiss, useKeyboardLift } from '@/features/messages/keyboardLift';
import { useAndroidBack } from '@/lib/androidBack';
import { phoneSaysCopied } from '@/lib/copied';
import { copyLink } from '@/lib/shareOutside';
import { useModalOpenWhile, useStandsAside } from '@/lib/modalOpen';
import * as Notifications from 'expo-notifications';
import { clearChatPick, noteChatPick, takeRecoveredPick } from '@/features/messages/pendingPick';
import { chatCameToFront } from '@/features/messages/chatInFront';
import { GroupInviteCard } from '@/features/groups/GroupInviteCard';
import { readAskWhen, askOtherReactions, askWhenText } from '@/features/messages/askWhen';
import { AskWhenCard } from '@/features/messages/AskWhenCard';
import { AskWhenSheet } from '@/features/messages/AskWhenSheet';
import { ChatSheet } from '@/features/messages/ChatSheet';
import { GroupTile } from '@/features/groups/GroupTile';
import { NextHit } from '@/features/hits/NextHit';
import { ahead, hitEnds, nextHitIn } from '@/features/hits/nextHit';
import { usePassed, useWhen } from '@/features/hits/useWhen';
import { readGroupInvite } from '@/features/groups/inviteMessage';
import { Slide, TimeAnchor, TimeSwipeArea } from '@/features/messages/MessageTimes';
import { PageSwipeBack } from '@/components/PageSwipeBack';
import { lockPageSwipe } from '@/features/navigation/swipeLock';
import { SwipeReply } from '@/features/messages/SwipeReply';
import { buildRows, keepRows, type Gap, type ThreadRow } from '@/features/messages/threadRows';
import {
  Arrive, EmojiReactSheet, Flash, GrowRoom, LEAVE_MS, LeaveRow, MessageInfoSheet, NewMessagesButton, ReactionsSheet, ReplyBar, ReplyQuote, SeenFaces, sharedPostIcon, type ArriveMode,
} from '@/features/messages/ChatBits';
import { riseChat } from '@/features/messages/chatRise';
import { RichText } from '@/components/RichText';
import { useApp } from '@/store/AppContext';
import { MESSAGE_PAGE } from '@/data/remote';
import { MentionSuggestions } from '@/components/MentionSuggestions';
import { useMentionCandidates } from '@/features/mentions/useMentionCandidates';
import { activeMention, applyMention } from '@/lib/mentions';
import { show as showToast } from '@/lib/toast';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { afterMenu, confirm, confirmAfterMenu, confirmBlock, confirmReport } from '@/lib/confirm';
import { REPORT_THANKS } from '@/features/moderation/reportThanks';
import * as haptics from '@/lib/haptics';
import type { Conversation, HitRequest, ID, Message, Post, Question, User } from '@/data/types';
import Reanimated, { Easing, FadeIn, FadeInDown, FadeInUp, FadeOut, LayoutAnimationConfig, ZoomIn, cancelAnimation, runOnJS, useAnimatedProps, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withSpring, withTiming, type SharedValue } from 'react-native-reanimated';
import { EASE_IN, EASE_OUT } from '@/theme/motion';
import { BlurView } from 'expo-blur';
import { corner } from '@/theme/look';

/** The held message's blur, its strength moved on the animation thread (see the hold menu). */
const AnimatedBlurView = Reanimated.createAnimatedComponent(BlurView);
/** The hold menu open and still: after its animated styles, so they win at rest on a phone. */
const MENU_DIM_REST = { opacity: 1 } as const;
const MENU_POP_REST = { opacity: 1, transform: [{ translateY: 0 }, { scale: 1 }] };
import { colors, lift, pageIsDark, radius, spacing, typography, font, withAlpha } from '@/theme';
import { TextScale } from '@/theme/textScale';
import { SwipeArea } from '@/features/navigation/swipePress';
import { openPost } from '@/features/navigation/openPost';
import { postWord } from '@/features/posts/postWord';
import { MESSAGE_MAX } from '@/features/messages/groupRules';
import { shownName } from '@/features/people/shownName';

/** One line of words in the typing box, and how many it grows to before it scrolls inside. */
const INPUT_LINE = 21;
const INPUT_MAX_H = INPUT_LINE * 5;

/**
 * In a group, others' messages sit beside a small face (Instagram and
 * Messenger do this): the sender's picture by the last bubble of each run,
 * and an empty space of the same width by the rest, so the bubbles line up.
 */
const FACE = 28;

/**
 * Within this far of the newest message you are "at the bottom": a new
 * message is followed in (with a faint tick). Any further up, the round
 * "back down" button shows and counts what comes meanwhile. One number for
 * all three, so a message can never land out of sight with no sign of it.
 */
const NEAR_PX = 80;

/** Held this long, the mic records while held and sends on letting go; a quicker tap records until Send (or the bin). */
const HOLD_MS = 350;
/** The mic tip's pointer from the box's right edge: the box's 3 pt of padding, then half the mic's 40 pt slot, less half the
 * pointer (sweep Dec 22: it sat at the box's very edge, past the mic it names). */
const MIC_POINTER = 3 + 20 - 6;
/** An older page of a chat: one came (or may still), there is nothing older (or nothing to ask), or it didn't come. */
type OlderPage = 'more' | 'end' | 'failed';
/** How long until a reply's original that could not be loaded is asked for again. */
const QUOTE_AGAIN_MS = 8000;
/** How many older pages (40 messages each) a reply's quote may load looking for its original: high, only so it can never run on. */
const JUMP_PAGES_MAX = 60;
/** Slid this far to the left while holding the mic: the recording is thrown away. */
const CANCEL_AT = 110;
/*
 * Touch areas grown round small buttons, with nothing moving (Dec 15 sweep): hitSlop on a phone, and on the website
 * (which ignores hitSlop) padding taken back by an equal negative margin, side by side.
 */
const webArea = (slop: { top: number; bottom: number; left: number; right: number }, marginLeft = 0): ViewStyle | null => (Platform.OS === 'web' ? {
  paddingTop: slop.top, marginTop: -slop.top, paddingBottom: slop.bottom, marginBottom: -slop.bottom,
  paddingLeft: slop.left, marginLeft: marginLeft - slop.left, paddingRight: slop.right, marginRight: -slop.right,
} : null);
/** The hold menu's "+": into the gap beside the last emoji (never over it), and past the bar's end. */
const MORE_SLOP = { top: 6, bottom: 6, left: 3, right: 9 };
const MORE_AREA = webArea(MORE_SLOP, 3);
/** A reaction chip: wider, and down into the room under it; barely up into the bubble it sits on, whose hold is its own. */
const CHIP_SLOP = { top: 4, bottom: 8, left: 6, right: 6 };
const CHIP_AREA = webArea(CHIP_SLOP);
/**
 * A pill drawn shorter than a finger (Say hi, Send a court and Add people at 38, the "+" row's Photos and Court at 36,
 * a hit's Send a court and Set court at 34): grown up and down to 44, never sideways into the pill beside it
 * (Dec 22 polish).
 */
const tallTo44 = (drawn: number) => { const v = Math.ceil((44 - drawn) / 2); return { top: v, bottom: v, left: 0, right: 0 }; };
const HELLO_SLOP = tallTo44(38);
const HELLO_AREA = webArea(HELLO_SLOP);
const NO_COURT_SLOP = tallTo44(34);
const NO_COURT_AREA = webArea(NO_COURT_SLOP);

type Styles = typeof styleDefinitions;

/**
 * What the rows and the message box call. Made once for the life of the
 * chat and pointed at the screen's latest code each time it draws, so a row
 * (drawn again only when something of its own changes) never holds an old one.
 */
interface Calls {
  openMenu: (target: MenuTarget) => void;
  startReply: (message: Message) => void;
  react: (messageId: ID, emoji?: string) => void;
  anyEmoji: (message: Message) => void;
  copy: (text: string) => void;
  retry: (messageId: ID) => void;
  openReactions: (message: Message) => void;
  jumpTo: (messageId: ID) => void;
  showFolded: (ids: ID[]) => void;
  /** Report or block from under a message your Hidden words hid, once shown. */
  reportMessage: (message: Message) => void;
  blockSender: (userId: ID) => void;
  openPhoto: (message: Message, index: number, rects: (TileRect | undefined)[]) => void;
  /** A shared post or thread this phone hasn't loaded: fetched, so its card can show it. */
  loadShared: (kind: 'post' | 'question', id: ID) => Promise<Fetched>;
  // The message box.
  send: (text: string) => void;
  sendVoice: (recording: VoiceRecording) => void;
  recording: (on: boolean) => void;
  typed: (text: string) => void;
  focused: (on: boolean) => void;
  toggleEmoji: () => void;
  plusToggled: () => void;
  camera: () => void;
  photos: () => void;
  gif: () => void;
  court: () => void;
  setUpHit: () => void;
  /** The hit sheet on a time the chat has voted for. */
  setUpHitAt: (at: Date) => void;
  askWhen: () => void;
  photo: () => void;
  escape: () => void;
}
const CALL_NAMES: (keyof Calls)[] = [
  'openMenu', 'startReply', 'react', 'anyEmoji', 'copy', 'retry', 'openReactions', 'jumpTo', 'showFolded', 'reportMessage', 'blockSender', 'openPhoto', 'loadShared',
  'send', 'sendVoice', 'recording', 'typed', 'focused', 'toggleEmoji', 'plusToggled', 'camera', 'photos', 'gif', 'court', 'setUpHit', 'setUpHitAt', 'askWhen', 'photo', 'escape',
];

/** What every row shares: the chat's look and people, and the calls. Changes only when one of those does. */
interface RowCtx {
  styles: Styles;
  me: ID | null;
  group: boolean;
  defaultReaction: string;
  users: User[];
  posts: Post[];
  questions: Question[];
  hitRequests: HitRequest[];
  /** Where you are, for a court card's distance. */
  from: { lat: number; lng: number } | null;
  winW: number;
  faceOf: (uid: ID) => User | undefined;
  nameOf: (uid: ID) => string;
  arrivalOf: (m: Message) => ArriveMode;
  call: Calls;
}

const firstName = (u?: User) => u?.name.trim().split(/\s+/)[0] ?? 'Someone';

/** How asking for a shared post or thread went: here now; gone (deleted, or not for you to see); or no answer, so it may be asked again. */
type Fetched = 'here' | 'gone' | 'failed';
/** Shared posts and threads already asked for in this chat (see Calls.loadShared), with the answer; forgotten on leaving it, as a private account may have let you in since. */
const askedPosts = new Map<string, Promise<Fetched>>();

/**
 * One conversation: bubbles, shared-item cards and a message box.
 *
 * The messages are an upside-down list (the standard chat build): its start
 * is the newest message, at the bottom, so the chat opens already there
 * with nothing to scroll, the keyboard lifts the newest message with the
 * box by itself, older pages load at its far end (the top) without moving
 * anything, and only the rows on screen are drawn. Each row is drawn again
 * only when something of its own changes (Messages' and WhatsApp's way):
 * typing redraws only the box, and a new message only its own row and the
 * one it joins.
 *
 * A drag to the right from anywhere but a message closes the chat, as
 * Instagram's does (Dec 28, Robert; PageSwipeBack): on a message it answers
 * it (SwipeReply), and on the box at the bottom it stays the box's.
 */
export default function Thread() {
  // A menu or a photo is open over the chat: the page leaves every drag alone.
  const stand = useSharedValue(false);
  return (
    <PageSwipeBack onBack={() => goBack('/messages')} standDown={stand}>
      <ThreadBody stand={stand} />
    </PageSwipeBack>
  );
}

/** How many of the newest messages come first as a chat opens on the website; the ones above them follow a few at a time. */
const FIRST_ROWS = 4;
/** On a phone, which slides the whole page in: as many as fill the screen, by the least room each can take, and never more than this. */
const FIRST_ROWS_MOST = 16;
function rowsToFill(data: ThreadRow[], screen: number): number {
  let room = screen;
  let n = 0;
  while (n < data.length && n < FIRST_ROWS_MOST && room > 0) {
    const m = data[n].message;
    room -= m.photos?.length || (m.kind !== 'text' && m.kind !== 'system' && m.kind !== 'voice') ? 110 : 28 + 20 * Math.ceil((m.body?.length || 1) / 46);
    n += 1;
  }
  return Math.min(n + 1, FIRST_ROWS_MOST);
}

function ThreadBody({ stand }: { stand: SharedValue<boolean> }) {
  const styles = useThemedStyles(styleDefinitions);
  const { id: routeId } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  /** How far the header steps in on each side to sit in the messages' column (a computer only). */
  const [headerSide, setHeaderSide] = useState(0);
  const { width: winW, height: winH } = useWindowDimensions();
  const { conversations, messages, users, posts, questions, hitRequests, currentUserId, currentUser, detectedCoords, defaultReaction, actions, blockedIds, followingIds, lastSeen, remoteLoaded, feedGroups } = useApp();
  // A new chat opened here that took the server's id with its first message
  // (the server already had one with them): followed to that id, and the
  // address changed to match, so a reload or a link opens the same chat.
  const id = routeId ? actions.resolveChatId(routeId) : routeId;
  // This screen's own address: the chat may be under another page by then.
  const navigation = useNavigation();
  useEffect(() => { if (routeId && id && id !== routeId) navigation.setParams({ id } as never); }, [routeId, id, navigation]);
  // The message box keeps its own words, cursor and recording (Composer, below):
  // a key typed redraws the box alone, never the chat above it.
  const composer = useRef<ComposerHandle>(null);
  // Photos picked from the camera roll, waiting above the box for Send (the box becomes their caption).
  const [picked, setPicked] = useState<TrayPhoto[]>([]);
  // A photo opened full screen: which message, which of its photos, and where it sits in the chat.
  const [viewing, setViewing] = useState<{ message: Message; index: number; rects: (TileRect | undefined)[] } | null>(null);
  // The photo button only shows once the server can keep chat photos (migration 61).
  const photosOn = useChatPhotosReady();
  // Holding a message opens its menu over the chat; Edit puts its words back in the box.
  const [menu, setMenu] = useState<MenuTarget | null>(null);
  const covered = !!menu || !!viewing;
  useEffect(() => { stand.value = covered; }, [stand, covered]);
  // Left with a finger still on the box: its hold on the page's swipe goes too.
  useEffect(() => () => lockPageSwipe(false), []);
  useEffect(() => () => askedPosts.clear(), []);
  const [editing, setEditing] = useState<Message | null>(null);
  // What was in the box when Edit filled it with a message's words: it comes back when the edit ends.
  const draftBeforeEdit = useRef<string | null>(null);
  // The same, and the photos picked, read the moment words sent from here are refused (see send).
  const editingNow = useRef(editing);
  editingNow.current = editing;
  const pickedNow = useRef(picked);
  pickedNow.current = picked;
  // The message being answered: "Replying to …" over the box, and quoted above what is sent. Left half-written, it is
  // here again with its words (messages/drafts), unless that message has gone meanwhile.
  const keptReply = () => { const to = id && currentUserId ? replyFor(currentUserId, id) : undefined; return (to && messages.find((m) => m.id === to)) || null; };
  const [replyTo, setReplyTo] = useState<Message | null>(keptReply);
  useEffect(() => { if (id && currentUserId) keepReply(currentUserId, id, replyTo?.id); }, [replyTo]); // eslint-disable-line react-hooks/exhaustive-deps
  // The sheets a held message or a reaction chip opens.
  const [reactionsOf, setReactionsOf] = useState<Message | null>(null);
  const [infoOf, setInfoOf] = useState<Message | null>(null);
  const [anyEmojiFor, setAnyEmojiFor] = useState<Message | null>(null);
  // Going to the message a reply answers: it lights up.
  const [flash, setFlash] = useState<{ id: string; n: number } | null>(null);
  const [emojiOpen, setEmojiOpen] = useState(false);
  // The emoji keyboard stays drawn a moment after it closes, so it can slide away with the bar rather than vanish.
  const [emojiDrawn, setEmojiDrawn] = useState(false);
  useEffect(() => {
    if (emojiOpen) { setEmojiDrawn(true); return undefined; }
    const t = setTimeout(() => setEmojiDrawn(false), 320);
    return () => clearTimeout(t);
  }, [emojiOpen]);
  // Messages on their way out (unsent, deleted for you): each folds shut before it is gone (see LeaveRow).
  const [leaving, setLeaving] = useState<ReadonlySet<string>>(() => new Set());
  const leaveThen = useCallback((messageId: string, run: () => void) => {
    setLeaving((now) => new Set(now).add(messageId));
    setTimeout(() => {
      run();
      setLeaving((now) => { if (!now.has(messageId)) return now; const next = new Set(now); next.delete(messageId); return next; });
    }, LEAVE_MS);
  }, []);
  // A voice note recording in the box: the emoji keyboard steps aside.
  const [recording, setRecording] = useState(false);
  const listRef = useRef<FlatList<ThreadRow>>(null);
  const [typingFocus, setTypingFocus] = useState(false);
  const focused = useIsFocused();
  // The room under the typing bar: a little above the home indicator with the
  // keyboard down, right on the keyboard with it up, riding on it frame by
  // frame on an iPhone. See keyboardLift.ts.
  const emojiHeight = EMOJI_PANEL_HEIGHT + insets.bottom;
  const emojiRoom = emojiOpen ? emojiHeight : 0;
  const room = useKeyboardLift({ rest: Math.max(insets.bottom, 12) + 2, focused, typing: typingFocus, emojiRoom, emojiHeight });
  // Dragging the messages down puts the keyboard away (on an iPhone, following the finger).
  const dragDown = useDragDownDismiss(() => { composer.current?.blur(); Keyboard.dismiss(); setEmojiOpen(false); });

  const liveConversation = conversations.find((c) => c.id === id);
  // Someone took you out of this group (found out while it was open, or on
  // opening it): it stays readable as it last stood, with a note in place of
  // the box, the way Instagram and WhatsApp keep it, instead of vanishing.
  const removedFrom = !liveConversation && id ? actions.removedChat(id) : undefined;
  const removed = !!removedFrom;
  // Left from here: the chat stays as it was while it slides away, not "This chat is gone" on the way out.
  const leftHere = useRef<{ conversation: Conversation; messages: Message[] } | null>(null);
  const heldFrom = removedFrom ?? (!liveConversation && leftHere.current?.conversation.id === id ? leftHere.current : undefined);
  const conversation = liveConversation ?? heldFrom?.conversation;
  // Which chat is open now: refused words only come back to the chat they were written in.
  const chatNow = useRef(conversation?.id);
  chatNow.current = conversation?.id;
  const other = users.find(
    (u) => u.id === conversation?.participantIds.find((p) => p !== currentUserId),
  );
  const group = !!conversation && isGroupChat(conversation);
  const people = useMemo(() => (conversation ? othersIn(conversation, users, currentUserId) : []), [conversation, users, currentUserId]);
  // Someone you blocked who is in this group with you. Instagram's way: you
  // both stay and can both still write; their messages fold away on your
  // side, and a line over the box says they are here.
  const blockedInGroup = group ? people.filter((u) => blockedIds.includes(u.id)) : [];
  // Folded messages you chose to see, by id, for as long as the chat is open.
  const [shownIds, setShownIds] = useState<string[]>([]);
  useEffect(() => {
    // Each stays as it is when there is nothing to clear: a chat just opened was drawn a second time for it, before it could show.
    setShownIds((now) => (now.length ? [] : now)); setViewing(null); setReplyTo(keptReply()); setFlash(null);
    // An edit belongs to the chat it was opened in (the box takes this chat's own words: Composer).
    if (id && editingNow.current && actions.resolveChatId(editingNow.current.conversationId) !== id) { setEditing(null); draftBeforeEdit.current = null; }
    // Android: photos taken or chosen here just before the phone closed the app come back to the tray (see pendingPick).
    const recovered = id ? takeRecoveredPick(id) : null;
    setPicked((now) => (recovered ? recovered.slice(0, MAX_CHAT_PHOTOS) : now.length ? [] : now));
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  // While this chat is the page in front, a tapped alert about it leaves it be (see chatInFront).
  useEffect(() => (focused && id ? chatCameToFront(id) : undefined), [focused, id]);
  // Opening a chat fetches it fresh, so it never sits on an old copy waiting for the next refresh. What the server
  // says of a chat not here yet (an alert tapped for a first message, or a group you were just added to) decides
  // what the page says below: asked again once you are signed in, once the first load is in, and by Try again.
  const everHere = useRef<string | undefined>(undefined);
  if (conversation) everHere.current = id;
  const [synced, setSynced] = useState<{ id: string; got: 'ok' | 'gone' | null } | null>(null);
  const [syncTries, setSyncTries] = useState(0);
  const lateAsk = remoteLoaded && !conversation && everHere.current !== id;
  useEffect(() => {
    if (!id || !currentUserId) return undefined;
    let on = true;
    void actions.syncConversation(id).catch(() => null).then((got) => { if (on && everHere.current !== id) setSynced({ id, got }); });
    return () => { on = false; };
  }, [id, actions, currentUserId, lateAsk, syncTries]);
  // The other person may be new to this phone too (they joined since it last loaded).
  const person = usePerson(conversation && !group ? conversation.participantIds.find((p) => p !== currentUserId) : null);
  // Android: this chat's alerts leave the notification shade once it is open and read
  // (they stayed, stacking up, after being read here). An iPhone is left as it was.
  useEffect(() => {
    if (Platform.OS !== 'android' || !focused || !id) return;
    const here = `/messages/${id}`;
    void Notifications.getPresentedNotificationsAsync()
      .then((shown) => Promise.all(shown
        .filter((n) => n.request.content.data?.href === here)
        .map((n) => Notifications.dismissNotificationAsync(n.request.identifier))))
      .catch(() => undefined);
  }, [focused, id]);

  // Read only while you can see it: in a browser, the tab in front; on a
  // phone, the app in front (not in the background, nor half-hidden behind
  // the app switcher or Notification Center), and read again on coming back.
  useEffect(() => {
    const seen = () => (typeof document === 'undefined' ? AppState.currentState === 'active' : document.visibilityState === 'visible');
    const mark = () => {
      if (focused && liveConversation && seen()) actions.markConversationRead(liveConversation.id);
    };
    mark();
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', mark);
      return () => document.removeEventListener('visibilitychange', mark);
    }
    const sub = AppState.addEventListener('change', (now) => { if (now === 'active') mark(); });
    return () => sub.remove();
  }, [focused, liveConversation?.id, messages, currentUserId, actions]);

  // A group you were taken out of shows the messages it had when you were.
  const pool = heldFrom ? heldFrom.messages : messages;
  // Every message by its id, once: the chat, and the messages its replies answer, are looked up here.
  const byId = useMemo(() => new Map(pool.map((m) => [m.id, m])), [pool]);
  const byIdNow = useRef(byId);
  byIdNow.current = byId;
  // One taken back meanwhile (unsent) takes its full-screen photo with it, and the reply to it being written (the words
  // typed stay): the photo could still be passed on, and the reply went out as one to a message that is gone.
  useEffect(() => {
    if (viewing && !byId.has(viewing.message.id)) setViewing(null);
    if (replyTo && !byId.has(replyTo.id)) setReplyTo(null);
    // The one being edited: the edit is over, and its new words stay in the box, to go as a new message (the tick threw them
    // away, sweep Dec 30). Not changed yet, they go with it; either way what was being written before comes back.
    if (editing && !byId.has(editing.id)) {
      const words = composer.current?.getText() ?? '';
      const before = draftBeforeEdit.current ?? '';
      const changed = !!words.trim() && words.trim() !== editing.body.trim();
      setEditing(null);
      draftBeforeEdit.current = null;
      if (!changed) composer.current?.setText(before);
      else if (before.trim()) composer.current?.setText(`${words}\n${before}`);
    }
  }, [byId, viewing, replyTo, editing]);
  // A chat you deleted from your inbox shows only what came after.
  const hiddenAt = conversation?.hiddenAt;
  const thread = useMemo(
    () => (conversation?.messageIds ?? [])
      .map((mid) => byId.get(mid))
      .filter((m): m is Message => !!m && (!hiddenAt || m.createdAt > hiddenAt)),
    [conversation?.messageIds, byId, hiddenAt],
  );
  // A new chat's hello is drawn in place when the chat opens with it, so the page slides in whole
  // (owner, Oct 22: nothing framing in); it fades in only when it comes later, a chat emptied say (sweep, Nov 30).
  const helloAtOpen = useRef(!thread.length);
  useEffect(() => { if (thread.length) helloAtOpen.current = false; }, [thread.length]);

  // "Typing…": who else in this chat is typing right now. Heard straight from
  // their phone (nothing is stored). It holds steady for as long as they have
  // a message on the go (their phone keeps saying so every couple of
  // seconds), goes at once when they send, clear it or leave, and lapses 7
  // seconds after the last word of it if their phone goes quiet.
  const [typing, setTyping] = useState<Record<string, number>>({});
  const typingLink = useRef<{ ping: () => void; stop: () => void; off: () => void } | null>(null);
  // A new chat is only on the server once its first message lands (startChat),
  // and its private typing channel refuses anyone not yet in it: joined again then.
  const onServer = thread.some((m) => m.kind !== 'system' && !m.sending && !m.failed);
  useEffect(() => {
    if (!id || removed) return;
    setTyping((now) => (Object.keys(now).length ? {} : now));
    const link = actions.watchTyping(id, (uid, stopped) => setTyping((t) => {
      if (!stopped) return { ...t, [uid]: Date.now() };
      if (!t[uid]) return t;
      const next = { ...t }; delete next[uid]; return next;
    }));
    typingLink.current = link;
    return () => { if (draftNow.current.trim()) link.stop(); link.off(); typingLink.current = null; };
  }, [id, actions, removed, onServer]);
  useEffect(() => {
    if (!Object.keys(typing).length) return;
    const t = setInterval(() => setTyping((cur) => {
      const now = Date.now();
      const next = Object.fromEntries(Object.entries(cur).filter(([, at]) => now - at < 7000));
      return Object.keys(next).length === Object.keys(cur).length ? cur : next;
    }), 1000);
    return () => clearInterval(t);
  }, [typing]);
  const lastMessage = thread[thread.length - 1];
  // Your newest message's photos still going up: its line says "Sending…", not "Sent".
  // A message folding away (unsend, delete for you) no longer counts as the newest: the receipt moves up as it folds, not after.
  const lastReal = useMemo(() => [...thread].reverse().find((m) => m.kind !== 'system' && !leaving.has(m.id)), [thread, leaving]);
  const lastAny = useMemo(() => [...thread].reverse().find((m) => m.kind !== 'system'), [thread]);
  const lastSending = useSendProgress(lastReal?.id ?? '') !== null;
  useEffect(() => {
    if (!lastMessage) return;
    setTyping((cur) => { if (!cur[lastMessage.senderId]) return cur; const next = { ...cur }; delete next[lastMessage.senderId]; return next; });
  }, [lastMessage?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const typers = Object.keys(typing).filter((uid) => uid !== currentUserId && !blockedIds.includes(uid));
  // While you type, the others hear it every couple of seconds, never on every key.
  const lastPing = useRef(0);
  // What is in your box now and when you last typed in it, for the steady "typing…" the others see.
  const draftNow = useRef('');
  const lastKey = useRef(0);
  // A court (or anything else) sent from elsewhere as the answer to the message being replied to: the strip has done its job.
  // Only for one that has just come in. As the chat opens, or once a later one was taken back out (refused), the newest is an
  // answer given before, and the strip is for the words in the box (they went out answering nothing, sweep Dec 30).
  // (Everything here as the chat opens counts as seen: with only the newest noted, one refused just after that left an older
  // answer as the newest, and the strip went with it.)
  const newestOnce = useRef<Set<ID> | null>(null);
  useEffect(() => {
    if (!lastReal || newestOnce.current?.has(lastReal.id)) return;
    if (!newestOnce.current) { newestOnce.current = new Set(thread.map((m) => m.id)); return; }
    newestOnce.current.add(lastReal.id);
    if (replyTo && lastReal.senderId === currentUserId && lastReal.replyToId === replyTo.id) setReplyTo(null);
  }, [lastReal?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  // Words sent from here that were refused after this chat was left, and it is open again by then: back in its empty box.
  useEffect(() => onRefused((who, chatId) => {
    if (who !== currentUserId || chatId !== id || !composer.current || composer.current.getText().trim() || editingNow.current) return;
    composer.current.setText(draftFor(who, chatId, actions.resolveChatId));
    const to = replyFor(who, chatId);
    if (to) setReplyTo((now) => now ?? byIdNow.current.get(to) ?? null);
  }), [id, currentUserId, actions]);

  // A one-to-one chat with someone you are blocked with (either of you
  // blocked the other) can still be read, but not written in: the box gives
  // way to a note. A group stays open to both (the server agrees from
  // migration 54); before that, the server may still lock one, and the note
  // says so in a group's words.
  // Ask when, and the Photo tool's two ways in.
  const [asking, setAsking] = useState(false);
  const [photoMenu, setPhotoMenu] = useState(false);
  const [gifOpen, setGifOpen] = useState(false);
  const [chatBlocked, setChatBlocked] = useState(false);
  const checkBlocked = actions.isChatBlocked;
  useEffect(() => {
    let on = true;
    if (conversation?.id && !removed) void checkBlocked(conversation.id).then((b) => { if (on) setChatBlocked(b); });
    return () => { on = false; };
  }, [conversation?.id, checkBlocked, blockedIds, removed]);
  const blockedHere = chatBlocked || (!group && !!other && blockedIds.includes(other.id));
  // Nothing can be written here (nor reacted with): the box gives way to a note.
  const canWrite = !removed && !blockedHere;
  // A hit's chat whose hit has no court yet (Flexible, features/hits/flexible), still ahead and not called off:
  // one line at the top says so, with Send a court, the way it gets picked.
  // (Both are looked for again as the one on show ends, not only when something changes: a chat can stay open past it.)
  const [hitTurn, setHitTurn] = useState(0);
  const flexHit = useMemo(() => (conversation?.id ? hitRequests.find((h) => h.conversationId === conversation.id && isFlexibleHit(h) && ahead(h)) : undefined), [hitRequests, conversation?.id, hitTurn]); // eslint-disable-line react-hooks/exhaustive-deps
  const noCourtYet = !!flexHit;
  // The next hit, pinned under the header: the one this chat is for, until an hour after it starts (Dec 15 sweep loop, #3:
  // after I'm in, the chat never said when or where the hit is), else the soonest one sent here (Dec 28, groups first).
  // (Drawn while the chat is on its way too, so nothing under it moves when the chat arrives.)
  const pinnedHit = useMemo(() => (conversation ? nextHitIn(conversation, thread.filter((m) => !blockedIds.includes(m.senderId)), hitRequests) : undefined), [hitRequests, conversation, thread, blockedIds, hitTurn]); // eslint-disable-line react-hooks/exhaustive-deps
  const hitsShown = [flexHit, pinnedHit].filter((h) => !!h).map(hitEnds);
  useWhen(hitsShown.length ? Math.min(...hitsShown) : undefined, () => setHitTurn((n) => n + 1));
  const hitLine = pinnedHit && canWrite ? (
    <View style={[styles.hitLine, headerSide > 0 && { paddingLeft: spacing.lg + headerSide, paddingRight: spacing.lg + headerSide }]}>
      <NextHit hit={pinnedHit} chatId={conversation?.id} onLeft={() => goBack('/messages')} />
    </View>
  ) : null;
  // Its poster also has Set court there (Oct 25): once it's agreed in the chat, the hit is at that court.
  const setCourtId = flexHit && flexHit.authorId === currentUserId ? flexHit.id : undefined;

  // Reaching the top of the list loads the page of messages before the
  // oldest here, like Instagram. The list is upside down, so they go in at
  // its far end and nothing on screen moves. A small spinner shows at the top while it loads.
  const [olderLoading, setOlderLoading] = useState(false);
  // The page on its way: asked again meanwhile (a reply's quote tapped as you scroll up), the answer is that same page.
  const loadingOlder = useRef<Promise<OlderPage> | null>(null);
  const noMoreOlder = useRef(false);
  useEffect(() => { noMoreOlder.current = false; }, [id]);
  // A full load brings only the newest page: when the oldest message here has gone with it, there are older ones to ask for again.
  // Done while drawing, not after: the list asks for more as soon as it is drawn.
  const oldestAt = thread[0]?.createdAt;
  const oldestWas = useRef(oldestAt);
  if (oldestAt !== oldestWas.current) {
    if (oldestAt && oldestWas.current && oldestAt > oldestWas.current) noMoreOlder.current = false;
    oldestWas.current = oldestAt;
  }
  const loadOlder = useCallback((): Promise<OlderPage> => {
    if (loadingOlder.current) return loadingOlder.current;
    if (noMoreOlder.current || !conversation || removed) return Promise.resolve('end');
    setOlderLoading(true);
    const chatId = conversation.id;
    const run = (async (): Promise<OlderPage> => {
      try {
        // The end only when the server says so: a page can come short because of messages you deleted for yourself.
        const { more } = await actions.loadOlderMessages(chatId);
        if (more === false) { noMoreOlder.current = true; return 'end'; }
        // No answer at all (no connection): nothing is known either way.
        return more === null ? 'failed' : 'more';
      } catch { return 'failed'; } finally {
        loadingOlder.current = null;
        setOlderLoading(false);
      }
    })();
    loadingOlder.current = run;
    return run;
  }, [conversation, removed, actions]);

  // In a group, whose read position is shown as faces: the others who let read receipts show here (never someone you blocked).
  const receiptsOff = conversation?.receiptsOffIds;
  const readers = useMemo(() => (group ? people.filter((u) => sharesReceipts(u, { receiptsOffIds: receiptsOff }) && !blockedIds.includes(u.id)) : []), [group, people, blockedIds, receiptsOff]);
  // The rows, each kept as the same object while nothing about it changes, so its row is not drawn again.
  const rowCache = useRef(new Map<string, ThreadRow>());
  // While messages fold away, every other row is already worked out without them (runs, corners, faces), so
  // nothing moves again once they are gone; the leaving rows keep their own look as they fold.
  const rows = useMemo(() => {
    const opts = { me: currentUserId, group, blockedIds, shownIds, readers };
    const all = buildRows(thread, opts);
    if (!leaving.size) return keepRows(rowCache.current, all);
    const live = new Map(buildRows(thread.filter((m) => !leaving.has(m.id)), opts).map((r) => [r.key, r]));
    return keepRows(rowCache.current, all.map((r) => (leaving.has(r.message.id) ? r : live.get(r.key) ?? r)));
  }, [thread, currentUserId, group, blockedIds, shownIds, readers, leaving]);
  // The list is upside down: its first row is the newest message.
  const data = useMemo(() => [...rows].reverse(), [rows]);
  const dataRef = useRef(data);
  dataRef.current = data;
  // The website opens the page with its header and the message box; the newest messages come just after, the ones above
  // them a few at a time, and who the chat is with (above the first of them) last (useGoes).
  const goes = useGoes(2, Platform.OS === 'web');
  const firstRows = useRef(0);
  if (!firstRows.current && data.length) firstRows.current = Platform.OS === 'web' ? FIRST_ROWS : rowsToFill(data, winH);

  // Scrolled up to read: the "back down" button, and how many came meanwhile.
  const [away, setAway] = useState(false);
  const awayRef = useRef(false);
  // Resting at the newest message (within NEAR_PX of it): a new one is followed in, with a faint tick.
  const atBottom = useRef(true);
  const [unseen, setUnseen] = useState(0);
  const toNewest = useCallback((animated = true) => {
    listRef.current?.scrollToOffset({ offset: 0, animated });
    setUnseen(0);
  }, []);

  /*
   * Which messages arrived while the chat was open, and so come in moving
   * (yours rising out of the box, theirs fading up); everything there when it
   * opened, and older pages, simply appear. Noticed as the list draws, and
   * written down just after, so a row drawn again never moves twice.
   */
  const known = useRef<Set<string> | null>(null);
  const arrivedAt = useRef(new Map<string, number>());
  const arrivalOf = useCallback((m: Message): ArriveMode => {
    const at = arrivedAt.current.get(m.id);
    const fresh = at !== undefined ? Date.now() - at < 900 : !!known.current && !known.current.has(m.id) && Date.now() - Date.parse(m.createdAt) < 60_000;
    return !fresh ? 'none' : m.senderId === currentUserId ? 'sent' : 'received';
  }, [currentUserId]);
  useEffect(() => {
    const first = !known.current;
    const seen = known.current ?? new Set<string>();
    const isTheirs = (m: Message) => m.senderId !== currentUserId && m.kind !== 'system';
    // For the count: all that come after the newest one here before, however long ago they were sent. What comes while the
    // phone or the tab sleeps is older than a minute once it is fetched, and was left out (sweep Dec 30). Older pages go in before it.
    let newest = -1;
    thread.forEach((m, i) => { if (seen.has(m.id)) newest = i; });
    const missed = seen.size ? thread.slice(newest + 1).filter(isTheirs).length : 0;
    const came: Message[] = [];
    for (const m of thread) {
      if (seen.has(m.id)) continue;
      seen.add(m.id);
      if (!first && Date.now() - Date.parse(m.createdAt) < 60_000) { came.push(m); arrivedAt.current.set(m.id, Date.now()); }
    }
    known.current = seen;
    if (!came.length && !missed) return;
    // Reading further up: counted on the "back down" button. At the bottom: the faintest tick as it lands.
    if (!atBottom.current) { if (missed) setUnseen((n) => n + missed); } else if (came.some(isTheirs)) haptics.untap();
    // A browser has no "keep my place" for the list: at the bottom, it stays at the very bottom as one lands.
    if (Platform.OS === 'web' && atBottom.current) requestAnimationFrame(() => listRef.current?.scrollToOffset({ offset: 0, animated: false }));
  }, [thread, currentUserId]);
  // ...and it rises there, rather than stepping up by the new message's height in one frame. (A phone's list does it by itself.)
  const newestKey = useRef<string | undefined>(undefined);
  useLayoutEffect(() => {
    const was = newestKey.current;
    newestKey.current = data[0]?.key;
    if (Platform.OS !== 'web' || !was || was === newestKey.current || !atBottom.current) return;
    riseChat(listRef.current, data.findIndex((row) => row.key === was));
  }, [data]);

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const y = e.nativeEvent.contentOffset.y;
    atBottom.current = y < NEAR_PX;
    const isAway = !atBottom.current;
    if (isAway !== awayRef.current) {
      awayRef.current = isAway;
      setAway(isAway);
    }
    if (atBottom.current) setUnseen((n) => (n ? 0 : n));
    dragDown.onScrollY(y);
  };

  // A reply's original from further back than this chat has loaded: fetched, so its quote can show. One the server says
  // is gone is not asked for again; with no answer, it is, a little later, for as long as the chat is open.
  const askedFor = useRef(new Set<string>());
  const [goneIds, setGoneIds] = useState<ReadonlySet<string>>(() => new Set());
  const [quoteTries, setQuoteTries] = useState(0);
  const quoteTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (quoteTimer.current) clearTimeout(quoteTimer.current); }, []);
  useEffect(() => {
    for (const m of thread) {
      const want = m.replyToId;
      if (!want || byId.has(want) || goneIds.has(want) || askedFor.current.has(want)) continue;
      askedFor.current.add(want);
      void actions.loadMessage(want).catch(() => 'failed' as const).then((got) => {
        askedFor.current.delete(want);
        if (got === 'gone') setGoneIds((now) => new Set(now).add(want));
        else if (got === 'failed' && !quoteTimer.current) quoteTimer.current = setTimeout(() => { quoteTimer.current = null; setQuoteTries((n) => n + 1); }, QUOTE_AGAIN_MS);
      });
    }
  }, [thread, byId, actions, goneIds, quoteTries]);

  /**
   * Goes to the message a reply answers (loading older pages for it if need be: page after page until it is here or
   * the server says there is nothing older) and lights it up. Only then is it "no longer here"; a page that didn't
   * come says so instead.
   */
  const jumpTo = async (messageId: string) => {
    const find = () => dataRef.current.findIndex((r) => r.message.id === messageId || !!r.folded?.includes(messageId));
    let index = find();
    for (let pages = 0; index < 0 && pages < JUMP_PAGES_MAX; pages += 1) {
      const got = await loadOlder();
      if (got === 'failed') { showToast({ title: 'Couldn’t load that message', body: 'Check your connection and try again.', icon: 'cloud-offline-outline' }); return; }
      await new Promise((r) => setTimeout(r, 80));
      index = find();
      if (got === 'end') break;
    }
    if (index < 0) { showToast({ title: 'That message is no longer here', icon: 'chatbubble-outline' }); return; }
    listRef.current?.scrollToIndex({ index, viewPosition: 0.5, animated: true });
    setFlash({ id: messageId, n: Date.now() });
  };

  // In a group, its own people come first in "@" suggestions: they are who you are talking to.
  const memberKey = conversation?.participantIds.join(',') ?? '';
  const memberIds = useMemo(() => (memberKey ? memberKey.split(',').filter((p) => p !== currentUserId) : []), [memberKey, currentUserId]);

  const faceOf = useCallback((uid: ID) => users.find((u) => u.id === uid), [users]);
  const nameOf = useCallback((uid: ID) => (uid === currentUserId ? 'You' : firstName(faceOf(uid))), [currentUserId, faceOf]);

  // The read line under your newest message (event lines aside), small and at
  // its right edge, like iMessage's "Delivered" and "Read": "Sending…" until
  // the server has it, then "Seen" or "Sent" in a one-to-one chat (Seen only
  // when they let read receipts show). In a group, faces show who has read
  // up to where; "Sent" until anyone has.
  const readLineOf = (m: Message | undefined) => (!typers.length && m && m.senderId === currentUserId && !m.failed
    ? (m.id === lastReal?.id && lastSending) || m.sending ? 'Sending…' : group
      ? (rows.some((r) => r.seenBy?.length && r.message.id === m.id) ? null : 'Sent')
      : other && sharesReceipts(other, conversation) && m.readAtBy?.[other.id] ? 'Seen' : 'Sent'
    : null);
  const readLine = readLineOf(lastReal);
  // The newest message folding away keeps its own line as it goes; the one before it grows its line over the same fold.
  const lastAnyId = lastAny?.id;
  const leavingLast = !!lastAnyId && lastAnyId !== lastReal?.id && leaving.has(lastAnyId);
  const leavingLine = leavingLast ? readLineOf(lastAny) : null;

  // The calls the rows and the box make, made once (see Calls).
  const live = useRef<Calls | null>(null);
  const calls = useMemo(() => Object.fromEntries(CALL_NAMES.map((name) => [
    name, (...args: unknown[]) => (live.current?.[name] as ((...a: unknown[]) => void) | undefined)?.(...args),
  ])) as unknown as Calls, []);

  // Where you are, for court cards' distances: the same object while you have not moved.
  const fromRaw = detectedCoords ?? currentUser?.cityAt ?? null;
  const fromKey = fromRaw ? `${fromRaw.lat},${fromRaw.lng}` : '';
  const from = useMemo(() => fromRaw, [fromKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const rowCtx = useMemo<RowCtx>(() => ({
    styles, me: currentUserId, group, defaultReaction, users, posts, questions, hitRequests, from, winW, faceOf, nameOf, arrivalOf, call: calls,
  }), [styles, currentUserId, group, defaultReaction, users, posts, questions, hitRequests, from, winW, faceOf, nameOf, arrivalOf, calls]);

  // One row of the list. What changes for only some rows goes in as small
  // values of their own (held, lit up, the read line), so only those rows draw again.
  const menuId = menu?.message.id;
  const typingNow = typers.length > 0;
  const lastRealId = lastReal?.id;
  const renderRow = useCallback(({ item }: { item: ThreadRow }) => {
    const m = item.message;
    const got = m.replyToId ? byId.get(m.replyToId) : undefined;
    const original = got && (!hiddenAt || got.createdAt > hiddenAt) ? got : undefined;
    return (
      <LeaveRow leaving={leaving.has(m.id)}>
      <MessageRow
        item={item}
        ctx={rowCtx}
        original={original}
        // From before you deleted this chat, or the server says it is gone: it will not come.
        originalGone={!original && !!m.replyToId && (!!got || goneIds.has(m.replyToId))}
        // Answering someone you blocked, whose words are folded away here: the quote keeps them hidden too.
        originalBlocked={!!original && group && original.senderId !== currentUserId && blockedIds.includes(original.senderId) && !shownIds.includes(original.id)}
        originalHidden={!!original && !!original.hiddenByWords && original.senderId !== currentUserId && !shownIds.includes(original.id)}
        senderBlocked={m.senderId !== currentUserId && blockedIds.includes(m.senderId)}
        held={menuId === m.id}
        flashKey={flash?.id === m.id ? flash.n : undefined}
        readLine={m.id === lastRealId ? readLine : leavingLast && m.id === lastAnyId ? leavingLine : null}
        readGrow={leavingLast && m.id === lastRealId}
        seenHidden={!!item.seenBy?.length && typingNow}
        canWrite={canWrite}
      />
      </LeaveRow>
    );
  }, [rowCtx, byId, goneIds, hiddenAt, group, currentUserId, blockedIds, shownIds, menuId, flash, lastRealId, readLine, typingNow, canWrite, leaving, leavingLast, lastAnyId, leavingLine]);

  // Android's Back closes what is open over the typing bar before it leaves
  // the chat: the emoji, the "+" tray, then an edit or a reply (as
  // Escape does on a computer). With none of them open, the chat closes.
  // The browser's Back does the same on the website.
  // Every hook stays above the "This chat is gone" page below: the chat
  // can go while this screen is open (you block them, leave the group) or
  // arrive after it opened (an alert tapped at launch), and React needs the
  // same hooks on every draw, or the whole app falls over.
  const stepBack = () => {
    if (emojiOpen) { setEmojiOpen(false); return true; }
    if (composer.current?.plusIsOpen()) { composer.current.closePlus(); return true; }
    // The edit called off (endEditing's steps, written out: that is made further down).
    if (editing) { setEditing(null); composer.current?.setText(draftBeforeEdit.current ?? ''); draftBeforeEdit.current = null; return true; }
    if (replyTo) { setReplyTo(null); return true; }
    return false;
  };
  useAndroidBack(stepBack);
  useBrowserBack(stepBack);
  // While a message is on the go, keep saying so, even with the keyboard put
  // away, so the dots hold steady instead of blinking off in a pause. A
  // message left sitting stops counting a minute after the last key.
  useEffect(() => {
    const beat = setInterval(() => {
      const now = Date.now();
      if (draftNow.current.trim() && now - lastKey.current < 60_000 && now - lastPing.current > 2500) { lastPing.current = now; typingLink.current?.ping(); }
    }, 1000);
    return () => clearInterval(beat);
  }, []);

  // A friend's "here till 1:59pm" under their name goes by itself at 1:59pm, the chat still open (the line below).
  useOpenClock([other ? lastSeen[other.id]?.hereUntil : undefined]);
  // A chat still on its way shows its own shape instead of a spinner, where that look is on (features/inspo/chatload).
  const shapeLook = useChatLoadLook();
  // Demo website only (&r1slow=1): every chat takes a moment to come in, so its loading page can be seen.
  const [demoWait, setDemoWait] = useState(DEMO_CHAT_WAIT > 0);
  useEffect(() => {
    if (!DEMO_CHAT_WAIT) return undefined;
    setDemoWait(true);
    const t = setTimeout(() => setDemoWait(false), DEMO_CHAT_WAIT);
    return () => clearTimeout(t);
  }, [id]);

  // A group opens even with nobody else left in it (or nobody else loaded yet).
  if (!conversation || (!group && !other) || demoWait) {
    const answer = synced?.id === id ? synced.got : undefined;
    // Gone only when the server says so (or it went while it was open: you blocked them, say); until it answers, the
    // spinner; and when it could not be asked, that, with Try again.
    const gone = !demoWait && (conversation ? person.state === 'none' || person.state === 'here' : everHere.current === id || answer === 'gone' || answer === 'ok');
    const failed = !gone && !demoWait && (conversation ? person.state === 'failed' : answer === null);
    if (shapeLook && !gone && !failed) {
      // On its way: the chat's own shape at once. The name and face when the app already knows them (a group, or a
      // person it has), grey shapes in their place when it does not; Back is the only thing to tap.
      const knownName = conversation ? (group ? groupName(conversation, users, currentUserId) : other?.name) : undefined;
      return (
        <View style={[styles.root, { paddingTop: insets.top }]}>
          <Wash height={340} strength={0.75} />
          <View style={[styles.header, headerSide > 0 && { paddingLeft: spacing.sm + headerSide, paddingRight: spacing.md + headerSide }]} onLayout={(e) => { const side = Math.max(0, Math.floor((e.nativeEvent.layout.width - CHAT_COLUMN) / 2)); if (side !== headerSide) setHeaderSide(side); }}>
            <Pressable onPress={() => goBack('/messages')} accessibilityRole="button" accessibilityLabel="Back" hitSlop={10} style={({ pressed }) => [styles.back, pressed && styles.pressedDim]}>
              <Ionicons name="chevron-back" size={26} color={colors.text} />
            </Pressable>
            <View style={styles.headerUser}>
              {conversation && group
                ? <GroupAvatar people={people} size={32} photoUrl={conversation.photoUrl} name={knownName ?? ''} />
                // Their picture opens their profile even while the chat is on its way (owner, Dec 19: "Anytime your click on someone's pfp it should take u to their profiel").
                : other ? <FaceLink userId={other.id} name={other.name}><Avatar name={other.name} seed={other.avatarSeed} uri={other.avatarUrl} size={32} /></FaceLink>
                : <Bone w={32} h={32} r={16} />}
              <View style={styles.headerWords}>
                {knownName
                  ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.headerName} numberOfLines={1}>{knownName}</Text>
                  : <View style={styles.shapeNameLine}><Bone w={120} h={14} r={7} /></View>}
                <View style={styles.shapeStatusLine}><Bone w={92} h={11} r={6} /></View>
              </View>
            </View>
          </View>
          {hitLine}
          <ChatShape bottom={Math.max(insets.bottom, 12) + 2} />
        </View>
      );
    }
    return (
      <View style={[styles.root, { paddingTop: insets.top }]}>
        <Wash height={320} strength={0.7} />
        {/* A way back, even from a chat that is gone: the arrow where an open chat has it. */}
        <View style={[styles.header, headerSide > 0 && { paddingLeft: spacing.sm + headerSide, paddingRight: spacing.md + headerSide }]} onLayout={(e) => { const side = Math.max(0, Math.floor((e.nativeEvent.layout.width - CHAT_COLUMN) / 2)); if (side !== headerSide) setHeaderSide(side); }}>
          <Pressable onPress={() => goBack('/messages')} accessibilityRole="button" accessibilityLabel="Back" hitSlop={10} style={({ pressed }) => [styles.back, pressed && styles.pressedDim]}>
            <Ionicons name="chevron-back" size={26} color={colors.text} />
          </Pressable>
        </View>
        {gone ? <EmptyState inset icon="chatbubbles-outline" title="This chat is gone" body={conversation && !group ? 'They may have deleted their account.' : 'You may have left it, or it was removed.'} action={wayOn.toMessages} />
          : failed ? <EmptyState inset icon="cloud-offline-outline" title="This chat didn’t load" body="Check your connection and try again." action={{ label: 'Try again', onPress: () => { if (conversation) { person.retry(); return; } setSynced(null); setSyncTries((n) => n + 1); } }} />
          : <View style={styles.coming}><CourtSpinner /></View>}
      </View>
    );
  }
  const feedGroup = conversation.feedGroupId ? feedGroups.find((g) => g.id === conversation.feedGroupId) : undefined;
  const title = group ? groupName(conversation, users, currentUserId) : other ? shownName(other) : '';
  const muted = isMuted(conversation);
  const members = conversation.participantIds.length;
  // The group's page, or a one-to-one chat's details (mute, block, report).
  const feedGroupId = conversation.feedGroupId;
  const openDetails = () => (feedGroupId ? router.push(`/g/${feedGroupId}`) : router.push({ pathname: '/messages/group', params: { id: conversation.id } }));
  // The add-people page for a group (Add, then back here).
  const openAddPeople = () => (feedGroupId ? router.push({ pathname: '/group-invite', params: { id: feedGroupId } }) : router.push({ pathname: '/messages/group', params: { id: conversation.id, add: '1' } }));
  // Holding a message opens its menu; a group you were taken out of offers none.
  // A court card of yours on its way has nothing to offer until it lands (see onItsWay).
  const openMenu = (target: MenuTarget) => { if (!removed && !(target.message.kind === 'court' && onItsWay(target))) setMenu(target); };
  const leaveGroup = () => confirm({
    title: 'Leave this group?',
    message: feedGroupId ? 'You stay in the group, and can join its chat again from the group’s page.' : leaveGroupMessage(conversation, hitRequests, currentUserId),
    confirmLabel: 'Leave',
    destructive: true,
    onConfirm: () => { leftHere.current = { conversation, messages }; actions.leaveGroup(conversation.id); router.dismissTo('/messages'); },
  });
  // Under the name in the header, something worth knowing: who is typing; in
  // a one-to-one chat, the court they are at, or that they are up to hit
  // today; else nothing (their real name is the only name, Dec 15: the
  // @handle is on their profile). A group shows how many are in it.
  const typingLine = typers.length ? (group ? `${firstName(faceOf(typers[0]))} is typing…` : 'typing…') : null;
  const seenThere = other ? lastSeen[other.id] : undefined;
  const atCourt = !group && seenThere?.place === 'court' && seenThere.courtName && (!seenThere.seenAt || Date.now() - Date.parse(seenThere.seenAt) < 3 * 3_600_000) ? seenThere.courtName : null;
  // At a court, the map card's own words (MapChrome PlayerSheet): until when they're playing there, as they chose
  // ("At Alder Park · here till 1:59pm", migration 204), else how long ago ("At Alder Park · 40m ago"). Dec 15, fix 5.
  const hereTill = atCourt ? tillWords(seenThere?.hereUntil) : null;
  const atCourtWhen = hereTill ? ` · here ${hereTill}` : atCourt && seenThere?.seenAt ? ` · ${agoLabel(seenThere.seenAt)}` : '';
  const isUp = (u: User) => isOpenToHit(u) || (!!lastSeen[u.id]?.openUntil && Date.parse(lastSeen[u.id].openUntil!) > Date.now()) || friendUp(lastSeen[u.id], followingIds);
  const upToHit = !group && !!other && isUp(other);
  const upHere = group && !removed ? people.filter((u) => !blockedIds.includes(u.id) && isUp(u)) : [];
  const statusLine = typingLine
    ?? (group ? (removed ? null : upHere.length ? `${firstName(upHere[0])}${upHere.length > 1 ? ` and ${upHere.length - 1} more are` : ' is'} up to hit` : members === 1 ? 'Just you' : `${members} members`)
      : atCourt ? `At ${atCourt}${atCourtWhen}` : upToHit ? 'Up to hit today' : null);
  const statusLive = !typingLine && (!!atCourt || upToHit || upHere.length > 0);
  // Every message of the chat is here (nothing older left to load): its start, with who it is with, can show above the first.
  const wholeHistory = noMoreOlder.current || thread.length < MESSAGE_PAGE;
  /*
   * The emoji button. On an iPhone or Android phone it brings up the phone's
   * own keyboard, with its emoji key (owner, Oct 22: "clicking emoji should
   * open the iPhone's emoji thing", the way Instagram and iMessage do); with
   * the keyboard already up it changes nothing. In a browser, which has no
   * emoji keyboard to call on, it swaps the app's own emoji keyboard in and
   * out.
   */
  const toggleEmoji = () => {
    composer.current?.closePlus();
    if (PHONE_EMOJI) {
      // Android can close the keyboard (Back, or the gesture) while the box
      // keeps focus, and focusing an already focused box does nothing. So let
      // go first, then take it again, and the keyboard comes back.
      if (Platform.OS === 'android' && !Keyboard.isVisible()) {
        composer.current?.blur();
        setTimeout(() => composer.current?.focus(), 50);
        return;
      }
      composer.current?.focus();
      return;
    }
    if (emojiOpen) { setEmojiOpen(false); composer.current?.focus(); return; }
    Keyboard.dismiss();
    setEmojiOpen(true);
  };

  /*
   * The court, photo and camera buttons. Each lets go of the box first, so
   * the keyboard goes down behind the sheet or picker as it rises, and stays
   * down when it closes. (Left focused, the phone put the keyboard back on
   * the way out, and the whole bar dropped and rose again.) The emoji
   * keyboard (browser only), being part of the page, simply stays open underneath: taking
   * it away would drop the bar in one jump.
   */
  const letGo = () => { composer.current?.blur(); Keyboard.dismiss(); };
  // Picked while answering a message: the court goes as the answer.
  const openCourtPicker = () => openSheet(() => router.push({ pathname: '/pick-court', params: { conversation: conversation.id, ...(replyTo && canWrite ? { reply: replyTo.id } : null) } }));
  // Set up a hit: for the people in this chat, and its card lands here. With one person it is the same as Ask to hit.
  const setUpHit = (at?: Date) => openSheet(() => router.push({
    pathname: '/hit-request/new',
    params: { ...(group || !other ? { chat: conversation.id, ...(members > 3 ? { format: 'doubles' } : null) } : { ask: other.id, audience: 'invite_only' }), ...(at ? { at: at.toISOString() } : null) },
  }));
  // Set court (the hit's poster): the same way up as Send a court.
  const openSetCourt = (hitId: ID) => openSheet(() => router.push({ pathname: '/set-court', params: { id: hitId } }));
  const openSheet = (go: () => void) => {
    composer.current?.closePlus();
    if (Platform.OS === 'ios' && Keyboard.isVisible()) {
      // The sheet opens the moment the keyboard starts down, the bar riding
      // down on it (keyboardLift.ts; once the sheet is in front, the bar only
      // ever goes down, so the sheet's own keyboard never lifts it). Opened
      // any sooner, the bar fell in one jump behind the sheet.
      let done = false;
      const run = () => { if (done) return; done = true; sub.remove(); clearTimeout(timer); go(); };
      const sub = Keyboard.addListener('keyboardWillHide', run);
      const timer = setTimeout(run, 400);
      letGo();
      return;
    }
    letGo();
    go();
  };
  const choosePhotos = () => {
    composer.current?.closePlus();
    const left = MAX_CHAT_PHOTOS - picked.length;
    if (left <= 0) { showToast({ title: `Up to ${MAX_CHAT_PHOTOS} photos at a time`, icon: 'images-outline' }); return; }
    letGo();
    if (id) noteChatPick(id);
    // Straight from the tap: a browser only opens its file box from one.
    pickPhotos(left)
      .then((got) => { if (got?.length) setPicked((now) => [...now, ...got].slice(0, MAX_CHAT_PHOTOS)); })
      .catch((e: unknown) => showToast({ title: 'Couldn’t open your photos', body: e instanceof Error ? e.message : undefined, icon: 'alert-circle-outline' }))
      .finally(clearChatPick);
  };
  // The camera button (Instagram's, at the start of the box): one photo, straight into the tray to send.
  const openCamera = () => {
    composer.current?.closePlus();
    if (picked.length >= MAX_CHAT_PHOTOS) { showToast({ title: `Up to ${MAX_CHAT_PHOTOS} photos at a time`, icon: 'images-outline' }); return; }
    letGo();
    if (id) noteChatPick(id);
    takePhoto()
      .then((got) => {
        if (got === 'denied') showToast({ title: 'Camera is off for CourtSide', body: 'Turn it on in your phone’s Settings to take photos here.', icon: 'camera-outline' });
        else if (got) setPicked((now) => [...now, got].slice(0, MAX_CHAT_PHOTOS));
      })
      .catch((e: unknown) => showToast({ title: 'Couldn’t open the camera', body: e instanceof Error ? e.message : undefined, icon: 'alert-circle-outline' }))
      .finally(clearChatPick);
  };

  // Editing a message of yours: its words go in the box, and whatever you were writing waits for the edit to end, with
  // what it answers (the words came back without their "Replying to" strip, and went as no answer, sweep Dec 29). An
  // answer with nothing written yet is not one (messages/drafts), so its strip goes.
  const startEditing = (message: Message) => {
    if (!editingNow.current) draftBeforeEdit.current = composer.current?.getText() ?? '';
    if (!draftBeforeEdit.current?.trim() && !picked.length) setReplyTo(null);
    setEditing(message);
    composer.current?.setText(message.body);
    setTimeout(() => composer.current?.focus(), 60);
  };
  // The edit saved, called off, or given up for a reply: what you were writing comes back.
  const endEditing = () => {
    setEditing(null);
    composer.current?.setText(draftBeforeEdit.current ?? '');
    draftBeforeEdit.current = null;
  };

  const send = (text: string) => {
    // More than the server takes would never go: said now, with the words left in the box to shorten.
    const long = [...text.trim()].length;
    if (long > MESSAGE_MAX) {
      haptics.reject();
      showToast({ title: 'That message is too long', body: `Keep it under ${MESSAGE_MAX.toLocaleString('en-US')} letters. It has ${long.toLocaleString('en-US')} now.`, icon: 'alert-circle-outline', long: true });
      return;
    }
    if (draftNow.current.trim()) { draftNow.current = ''; lastPing.current = 0; typingLink.current?.stop(); }
    const body = text.trim();
    const answering = replyTo?.id;
    const chatId = conversation.id;
    const stillHere = () => chatNow.current === chatId;
    // Words that come back (refused) answer the same message again, unless it has been unsent since, or another is being
    // answered by now: without this they went out answering nothing (sweep Dec 30).
    const answerAgain = () => { const to = answering ? byIdNow.current.get(answering) : undefined; if (to) setReplyTo((now) => now ?? to); };
    // The box they were written in is gone by then (the chat was left, or another is open here): kept for coming back.
    const boxGone = () => !stillHere() || !composer.current;
    const keepBack = () => { if (currentUserId) keepRefused(currentUserId, actions.resolveChatId(chatId), body, answering); };
    // Picked photos go with whatever is in the box as their caption.
    if (picked.length && !editing) {
      const photos = picked;
      // Caption refused for its words (migration 117): the toast says why, and
      // the photos and the words come back, unless something else is in the box.
      void actions.sendPhotos(chatId, photos, body, answering).then((result) => {
        if (result === 'blocked' && boxGone()) keepBack();
        if (result !== 'blocked' || boxGone() || composer.current?.getText().trim() || pickedNow.current.length || editingNow.current) return;
        setPicked(photos);
        composer.current?.setText(body);
        answerAgain();
      });
      setPicked([]);
      composer.current?.setText('');
      setReplyTo(null);
      toNewest(awayRef.current);
      return;
    }
    if (!body) return;
    if (editing) {
      const edited = editing;
      // Refused for its words (migration 117), or not saved: the message goes
      // back to what it said, the toast says why, and the edit opens again with
      // your new words (what you were writing waits, as for any edit).
      void actions.editMessage(edited.id, body).then((result) => {
        if (!result || !stillHere() || editingNow.current || !byIdNow.current.has(edited.id)) return;
        startEditing(edited);
        composer.current?.setText(body);
      });
      endEditing();
      return;
    }
    // Refused for its words (migration 117): it comes back out of the chat, and the words back into an empty box.
    void actions.sendMessage(chatId, body, answering).then((result) => {
      if (result === 'blocked' && boxGone()) keepBack();
      if (result !== 'blocked' || boxGone() || composer.current?.getText().trim()) return;
      composer.current?.setText(body);
      // (Not over an edit begun meanwhile: its strip is the one up.)
      if (!editingNow.current) answerAgain();
    });
    composer.current?.setText('');
    setReplyTo(null);
    // Stay in the box so the next message can be typed straight away.
    composer.current?.focus();
    // In a browser the tap on Send then hands focus to the button as it lets go, which closed the keyboard: back to the box.
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      const back = (e: FocusEvent) => { if ((e.target as HTMLElement | null)?.closest?.('[role="button"],button')) composer.current?.focus(); };
      const done = () => { document.removeEventListener('focusin', back); document.removeEventListener('pointerdown', pressed, true); };
      // A mouse going down again is a press of its own: taking the focus from its button ended it, and a second Send that
      // soon did nothing (sweep Dec 30). (A finger's own press is over before the focus moves, so its keyboard stays up.)
      const pressed = (e: PointerEvent) => { if (e.pointerType === 'mouse') done(); };
      document.addEventListener('focusin', back);
      document.addEventListener('pointerdown', pressed, true);
      setTimeout(done, 800);
    }
    // Your own message always shows: from further up, the list glides down to it.
    toNewest(awayRef.current);
  };
  // A new chat's first hello, one tap from the empty chat (Instagram's wave).
  const sayHi = () => { void actions.sendMessage(conversation.id, 'Hi'); };
  // Answering a message: the strip over the box, and the keyboard up to type.
  // Not one still on its way (or not sent): the server would drop the quote.
  const startReply = (message: Message) => {
    if (!canWrite || message.kind === 'system' || message.sending || message.failed) return;
    if (editing) endEditing();
    setReplyTo(message);
    if (!emojiOpen) setTimeout(() => composer.current?.focus(), 40);
  };
  // Reacting: never where nothing can be written, nor to a message the server does not have yet.
  const react = (messageId: ID, emoji?: string) => {
    if (!canWrite) return;
    const m = byId.get(messageId);
    if (!m || m.sending || m.failed) return;
    actions.reactToMessage(messageId, emoji);
  };
  const sendVoiceNote = (got: VoiceRecording) => {
    actions.sendVoice(conversation.id, got, replyTo?.id);
    setReplyTo(null);
    toNewest(awayRef.current);
  };
  // While you type, the others hear it every couple of seconds, never on every key.
  const pingTyping = (text: string) => {
    const had = draftNow.current.trim();
    draftNow.current = text;
    if (!text.trim()) { if (had) { lastPing.current = 0; typingLink.current?.stop(); } return; }
    const now = Date.now();
    lastKey.current = now;
    if (now - lastPing.current > 2000) { lastPing.current = now; typingLink.current?.ping(); }
  };
  // Tapping into the words brings the phone keyboard back in the emoji keyboard's place (browser only).
  const boxFocused = (on: boolean) => {
    setTypingFocus(on);
    if (on && emojiOpen && !desktopWeb) setEmojiOpen(false);
  };
  /** Copies a message or a link, and says so only when it was (a browser can refuse). */
  const copyOut = async (words: string, said: 'Copied' | 'Link copied') => {
    if (!(await copyLink(words))) { showToast({ title: 'Your browser didn’t copy it', icon: 'alert-circle-outline' }); return; }
    haptics.tap();
    if (!phoneSaysCopied) showToast({ title: said, icon: said === 'Copied' ? 'copy-outline' : 'link-outline' });
  };
  live.current = {
    openMenu,
    startReply,
    react,
    anyEmoji: (m) => setAnyEmojiFor(m),
    copy: (text) => { void copyOut(text, 'Copied'); },
    retry: (messageId) => actions.retryMessage(messageId),
    openReactions: (m) => setReactionsOf(m),
    jumpTo: (messageId) => { void jumpTo(messageId); },
    showFolded: (ids) => setShownIds((s) => [...s, ...ids]),
    // Asked first, then thanks, as the message menu's Report.
    reportMessage: (m) => {
      if (!conversation) return;
      const chatId = conversation.id;
      confirmReport('message', () => {
        void actions.reportChat(chatId, 'message', m.senderId, m.id).then((filed) => showToast(filed ? { title: REPORT_THANKS, icon: 'flag-outline' } : { title: 'Your report didn’t send', body: 'Check your connection and try again.', icon: 'alert-circle-outline' }));
      });
    },
    // Blocking is a toggle underneath: someone already blocked is never sent
    // through it (that would unblock them). Their row offers no Block, and
    // this is checked again here, and again on yes.
    blockSender: (userId) => {
      if (blockedIds.includes(userId)) return;
      const who = users.find((u) => u.id === userId);
      if (!who) return;
      confirmBlock(who, () => { if (!actions.isBlocked(userId)) actions.toggleBlock(userId); });
    },
    openPhoto: (m, index, rects) => { Keyboard.dismiss(); setViewing({ message: m, index, rects }); },
    // Asked once each while the app is open: one gone for good is not asked about on every draw.
    loadShared: (kind, sharedId) => {
      const asked = askedPosts.get(sharedId);
      if (asked) return asked;
      // (A thread the app still does not hold once it has been asked for is gone: its card looks for it again by then.)
      const ask = (kind === 'post' ? actions.loadPost(sharedId) : actions.loadThread(sharedId).then(() => false))
        .then((got) => (got ? 'here' as const : 'gone' as const), () => { askedPosts.delete(sharedId); return 'failed' as const; });
      askedPosts.set(sharedId, ask);
      return ask;
    },
    send,
    sendVoice: sendVoiceNote,
    recording: setRecording,
    typed: pingTyping,
    focused: boxFocused,
    toggleEmoji,
    plusToggled: () => { if (emojiOpen) setEmojiOpen(false); },
    camera: openCamera,
    photos: choosePhotos,
    gif: () => { composer.current?.closePlus(); Keyboard.dismiss(); setGifOpen(true); },
    court: openCourtPicker,
    setUpHit: () => setUpHit(),
    setUpHitAt: (at) => setUpHit(at),
    askWhen: () => { composer.current?.closePlus(); Keyboard.dismiss(); setAsking(true); },
    photo: () => { composer.current?.closePlus(); if (Platform.OS === 'web') choosePhotos(); else { Keyboard.dismiss(); setPhotoMenu(true); } },
    escape: () => { if (editing) endEditing(); else if (replyTo) setReplyTo(null); },
  };

  // Who could have read a message, with when, for its Info sheet; who keeps read receipts off, as that.
  const readersOf = (m: Message) => (group ? people : other ? [other] : [])
    .filter((u) => u.id !== m.senderId && !blockedIds.includes(u.id))
    .map((u) => ({ user: u, at: sharesReceipts(u, conversation) ? m.readAtBy?.[u.id] : undefined, off: !sharesReceipts(u, conversation) }));

  const listHeader = (
    // The list is upside down: its header is the bottom of the chat. Someone typing shows there, under the newest message.
    <View style={styles.listBottom}>
      {/* The dots' room grows and shrinks smoothly, so the chat glides up for them and back down (Oct 22 sweep). */}
      <GrowRoom>
      {typers.length ? (
        <TypingBubble
          styles={styles}
          label={group ? `${typers.map((uid) => firstName(faceOf(uid))).join(', ')} ${typers.length === 1 ? 'is' : 'are'} typing` : undefined}
          // In a group, the first typer's face sits in the same place as a sender's.
          leading={group ? (() => {
            const u = faceOf(typers[0]);
            return u ? <FaceLink userId={u.id} name={u.name}><Avatar name={u.name} seed={u.avatarSeed} uri={u.avatarUrl} size={FACE} /></FaceLink> : <View style={styles.faceSpace} />;
          })() : undefined}
        />
      ) : null}
      </GrowRoom>
    </View>
  );
  // A group's photo, else its people's faces. A group's own chat takes the group's photo, and its tile while nobody else is in it.
  const groupFace = (size: number) => (feedGroup && !feedGroup.look?.photoUrl && !people.length
    ? <GroupTile name={title} look={feedGroup.look} size={size} />
    : <GroupAvatar people={people} size={size} photoUrl={chatPhoto(conversation, feedGroups)} name={title} />);
  const listFooter = (
    // ...and its footer the top: a spinner while older messages load, and, once every message is here, who the chat is with.
    <View style={styles.listTop}>
      {olderLoading ? <View style={styles.olderSpinner}><ActivityIndicator size="small" color={colors.textMuted} /></View> : null}
      {wholeHistory && !olderLoading && (goes > 1 || data.length <= FIRST_ROWS) ? (
        <View style={styles.intro}>
          {group || !other
            ? groupFace(72)
            : <FaceLink userId={other.id} name={other.name}><Avatar name={other.name} seed={other.avatarSeed} uri={other.avatarUrl} size={72} /></FaceLink>}
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.helloName} numberOfLines={2}>{title}</Text>
          {/* A group's count; one person is their name alone (the @handle is on their profile, View profile under it). */}
          {group || !other ? (
            <Text style={styles.helloLine} numberOfLines={1}>{members === 1 ? 'Just you so far' : `${members} members`}</Text>
          ) : null}
          {feedGroupId ? (
            // Said where the chat starts: who can read it.
            <Text style={styles.helloLine}>Anyone who joins the group can read all of this chat.</Text>
          ) : null}
          {!group && other ? (
            <Pressable accessibilityRole="link" onPress={() => openOrReturn(`/user/${other.id}`, isProfilePageOf(other.id))} hitSlop={8} style={({ pressed }) => [styles.helloProfile, pressed && styles.pressedDim]}>
              <Text maxFontSizeMultiplier={TextScale.BODY} style={styles.helloProfileText}>View profile</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </View>
  );

  const menuMessage = menu?.message;
  // Not on the server yet (on its way, or not sent): its menu offers only what cannot go wrong.
  const menuPending = !!(menuMessage?.sending || menuMessage?.failed);

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      {/* First, so everything else covers it: where the court cards' little maps are drawn. */}
      <CourtMapSnapshots />
      <Wash height={340} strength={0.75} />
      {/* On a computer the back arrow, name and info sit in the messages' own 700-wide column, the line under them still
          the window's full width (Nov 27). A phone is narrower than the column: nothing changes there. */}
      <View style={[styles.header, headerSide > 0 && { paddingLeft: spacing.sm + headerSide, paddingRight: spacing.md + headerSide }]} onLayout={(e) => { const side = Math.max(0, Math.floor((e.nativeEvent.layout.width - CHAT_COLUMN) / 2)); if (side !== headerSide) setHeaderSide(side); }}>
        {/* Back to the inbox even when this chat was the first page opened (a link, a reload). */}
        <Pressable onPress={() => goBack('/messages')} accessibilityRole="button" accessibilityLabel="Back" hitSlop={10} style={({ pressed }) => [styles.back, pressed && styles.pressedDim]}>
          <Ionicons name="chevron-back" size={26} color={colors.text} />
        </Pressable>
        {group || !other ? (
          // A group: its photo (or faces), its name and how many are in it; tapping opens its page.
          <Pressable style={({ pressed }) => [styles.headerUser, pressed && !removed && styles.pressedDim]} accessibilityRole={removed ? undefined : 'button'} accessibilityLabel={removed ? title : `${title}, ${members} members. Group details`} disabled={removed} onPress={openDetails}>
            {groupFace(36)}
            <View style={styles.headerWords}>
              <View style={styles.headerNameRow}>
                <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.headerName, styles.headerNameShrink]} numberOfLines={1}>{title}</Text>
                {muted ? <Ionicons name="notifications-off-outline" size={13} color={colors.textFaint} accessibilityLabel="Muted" /> : null}
              </View>
              {/* Taken out of it: the count is no longer yours to see (the note at the bottom says why). */}
              {statusLine ? (
                <View style={styles.headerStatusRow}>
                  {statusLive ? <View style={styles.liveDot} /> : null}
                  <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.headerStatus, typingLine ? styles.headerTyping : statusLive ? styles.headerLive : null]} numberOfLines={1} accessibilityLiveRegion="polite">{statusLine}</Text>
                </View>
              ) : null}
            </View>
          </Pressable>
        ) : (
          <Pressable style={({ pressed }) => [styles.headerUser, pressed && styles.pressedDim]} accessibilityRole="link" accessibilityLabel={`${other.name}'s profile`} onPress={() => openOrReturn(`/user/${other.id}`, isProfilePageOf(other.id))}>
            <Avatar name={other.name} seed={other.avatarSeed} uri={other.avatarUrl} size={32} />
            <View style={styles.headerWords}>
              <View style={styles.headerNameRow}>
                <PlayerName style={[styles.headerName, styles.headerNameShrink]} numberOfLines={1}>{title}</PlayerName>
                {muted ? <Ionicons name="notifications-off-outline" size={13} color={colors.textFaint} accessibilityLabel="Muted" /> : null}
              </View>
              {statusLine ? (
                <View style={styles.headerStatusRow}>
                  {statusLive ? <View style={styles.liveDot} /> : null}
                  <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.headerStatus, typingLine ? styles.headerTyping : statusLive ? styles.headerLive : null]} numberOfLines={1} accessibilityLiveRegion="polite">{statusLine}</Text>
                </View>
              ) : null}
            </View>
          </Pressable>
        )}
        {!removed ? (
          <Pressable onPress={openDetails} accessibilityRole="button" accessibilityLabel={group ? 'Group details' : 'Chat details'} hitSlop={10} style={({ pressed }) => [styles.headerIcon, pressed && styles.pressedDim]}>
            <Ionicons name="ellipsis-horizontal" size={22} color={colors.text} />
          </Pressable>
        ) : null}
      </View>

      <View style={styles.listArea}>
        {hitLine}
        {noCourtYet && canWrite && thread.length ? (
          <View style={styles.noCourt}>
            <Ionicons name="chatbubbles-outline" size={16} color={colors.brand} />
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.noCourtText} numberOfLines={2}>No court picked yet.</Text>
            <Tappable accessibilityLabel="Send a court to pick it together" onPress={openCourtPicker} hitSlop={NO_COURT_SLOP} areaStyle={NO_COURT_AREA} style={styles.noCourtChip}>
              <Ionicons name="location-outline" size={15} color={colors.text} />
              <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.helloChipText}>Send a court</Text>
            </Tappable>
            {setCourtId ? (
              <Tappable accessibilityLabel="Set court. Pick the court for this hit" onPress={() => openSetCourt(setCourtId)} hitSlop={NO_COURT_SLOP} areaStyle={NO_COURT_AREA} style={styles.noCourtChip}>
                <Ionicons name="checkmark-circle-outline" size={15} color={colors.text} />
                <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.helloChipText}>Set court</Text>
              </Tappable>
            ) : null}
          </View>
        ) : null}
        {!thread.length && !olderLoading ? (
          // A new chat with nobody's words in it yet: who it is with, and a first hello one tap away (Instagram's wave).
          <Reanimated.View entering={helloAtOpen.current ? undefined : FadeIn.duration(280)} style={styles.hello}>
            {group || !other
              ? groupFace(84)
              : <FaceLink userId={other.id} name={other.name}><Avatar name={other.name} seed={other.avatarSeed} uri={other.avatarUrl} size={84} /></FaceLink>}
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.helloName} numberOfLines={2}>{title}</Text>
            {/* A group's count; one person is their name alone (the @handle is on their profile, View profile under it). */}
            {group || !other ? (
              <Text style={styles.helloLine} numberOfLines={1}>{members === 1 ? 'Just you so far' : `${members} members`}</Text>
            ) : null}
            {!group && other ? (
              <Pressable accessibilityRole="link" onPress={() => openOrReturn(`/user/${other.id}`, isProfilePageOf(other.id))} hitSlop={8} style={({ pressed }) => [styles.helloProfile, pressed && styles.pressedDim]}>
                <Text maxFontSizeMultiplier={TextScale.BODY} style={styles.helloProfileText}>View profile</Text>
              </Pressable>
            ) : null}
            {canWrite ? (
              <View style={styles.helloActions}>
                <Tappable accessibilityLabel="Say hi" onPress={sayHi} hitSlop={HELLO_SLOP} areaStyle={HELLO_AREA} style={styles.helloChip}>
                  <Ionicons name="chatbubble-outline" size={15} color={colors.text} />
                  <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.helloChipText}>Say hi</Text>
                </Tappable>
                <Tappable accessibilityLabel="Send a court" onPress={openCourtPicker} hitSlop={HELLO_SLOP} areaStyle={HELLO_AREA} style={styles.helloChip}>
                  <Ionicons name="location-outline" size={16} color={colors.text} />
                  <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.helloChipText}>Send a court</Text>
                </Tappable>
                {group && !removed && members < GROUP_CAP ? (
                  <Tappable accessibilityLabel="Add people" onPress={openAddPeople} hitSlop={HELLO_SLOP} areaStyle={HELLO_AREA} style={styles.helloChip}>
                    <Ionicons name="person-add-outline" size={15} color={colors.text} />
                    <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.helloChipText}>Add people</Text>
                  </Tappable>
                ) : null}
              </View>
            ) : null}
          </Reanimated.View>
        ) : (
          // Swiping the messages to the left shows when each was sent (iMessage's way); see MessageTimes.
          // Not while a message's menu or a photo is open over the chat.
          <TimeSwipeArea enabled={!menu && !viewing}>
            {!goes ? <View style={styles.scroll} /> : <FlatList
              ref={listRef}
              inverted
              data={data}
              keyExtractor={(row) => row.key}
              // Each row draws again only when something of its own changes (see renderRow).
              renderItem={renderRow}
              style={styles.scroll}
              contentContainerStyle={styles.scrollContent}
              ListHeaderComponent={listHeader}
              ListFooterComponent={listFooter}
              onEndReached={() => { void loadOlder(); }}
              onEndReachedThreshold={0.6}
              // A new message while you read further up leaves you where you were (the button counts it);
              // at the bottom, the list follows it in.
              maintainVisibleContentPosition={{ minIndexForVisible: 0, autoscrollToTopThreshold: NEAR_PX }}
              // The newest, then the rest in small batches: all sixteen at once held up the tap that opened the chat.
              initialNumToRender={firstRows.current || FIRST_ROWS}
              maxToRenderPerBatch={5}
              windowSize={13}
              onScroll={onScroll}
              scrollEventThrottle={32}
              onScrollToIndexFailed={({ index, averageItemLength }) => {
                listRef.current?.scrollToOffset({ offset: Math.max(0, averageItemLength * index - 200), animated: false });
                setTimeout(() => listRef.current?.scrollToIndex({ index, viewPosition: 0.5, animated: true }), 90);
              }}
              keyboardShouldPersistTaps="handled"
              {...dragDown.props}
            />}
          </TimeSwipeArea>
        )}
        <NewMessagesButton visible={(away || unseen > 0) && !menu} count={unseen} onPress={() => toNewest(true)} />
      </View>

      {menu && menuMessage ? (
        <MessageMenu
          target={menu}
          me={currentUserId}
          styles={styles}
          canReply={canWrite}
          // On an Ask when your reaction is your vote, so the menu offers no other.
          canReact={canWrite && !menuPending && !readAskWhen(menuMessage.body)}
          pending={menuPending}
          canDelete={!onItsWay(menu)}
          onClose={() => setMenu(null)}
          onReact={(emoji) => react(menuMessage.id, emoji)}
          onMoreEmoji={() => { const m = menuMessage; afterMenu(() => setAnyEmojiFor(m)); }}
          onReply={() => startReply(menuMessage)}
          onInfo={() => { const m = menuMessage; afterMenu(() => setInfoOf(m)); }}
          onCopy={() => { void copyOut(menuMessage.body, 'Copied'); }}
          onCopyLink={(url) => { void copyOut(url, 'Link copied'); }}
          onEdit={() => startEditing(menuMessage)}
          // Both ask first; the card comes over the closing menu.
          onUnsend={() => { const messageId = menuMessage.id; confirmAfterMenu({ title: 'Unsend message?', message: "It’s removed for everyone in the chat.", confirmLabel: 'Unsend', destructive: true, onConfirm: () => leaveThen(messageId, () => actions.unsendMessage(messageId)) }); }}
          // Someone else's message: reported as the chat, naming them and pointing at this one message,
          // so an admin can read it in place and act on it (App Review 1.2, Oct 5).
          onReport={conversation ? () => { const m = menuMessage; const chatId = conversation.id; confirmReport('message', () => { void actions.reportChat(chatId, 'message', m.senderId, m.id).then((filed) => showToast(filed ? { title: REPORT_THANKS, icon: 'flag-outline' } : { title: 'Your report didn’t send', body: 'Check your connection and try again.', icon: 'alert-circle-outline' })); }, true); } : undefined}
          onDelete={() => { const messageId = menuMessage.id; confirmAfterMenu({ title: 'Delete message?', message: menuPending ? 'It hasn’t been sent, so it’s simply removed.' : menu.mine ? "It’s removed for you. Others in the chat still see it." : "It’s removed for you only.", confirmLabel: 'Delete', destructive: true, onConfirm: () => leaveThen(messageId, () => actions.deleteMessageForMe(messageId)) }); }}
          // The Send-to sheet, once the menu has gone: pick chats (groups too) and it goes to each as it is.
          onForward={() => { const messageId = menuMessage.id; afterMenu(() => router.push({ pathname: '/share', params: { kind: 'message', id: messageId } })); }}
          doubleTap={defaultReaction}
          onDoubleTap={(emoji) => { actions.setDefaultReaction(emoji); showToast({ title: `Double tap now leaves ${emoji}`, ...(emoji === '❤️' ? { icon: 'heart-outline' } : null) }); }}
        />
      ) : null}

      <ReactionsSheet
        message={reactionsOf ? byId.get(reactionsOf.id) ?? null : null}
        users={users}
        me={currentUserId}
        onRemove={(emoji) => { if (reactionsOf) actions.reactToMessage(reactionsOf.id, emoji); }}
        onClose={() => setReactionsOf(null)}
      />
      <EmojiReactSheet visible={!!anyEmojiFor} onPick={(emoji) => { if (anyEmojiFor) react(anyEmojiFor.id, emoji); }} onClose={() => setAnyEmojiFor(null)} />
      <MessageInfoSheet
        message={infoOf ? byId.get(infoOf.id) ?? null : null}
        readers={infoOf ? readersOf(infoOf) : []}
        sender={infoOf ? faceOf(infoOf.senderId) : undefined}
        mine={infoOf?.senderId === currentUserId}
        onClose={() => setInfoOf(null)}
      />

      <AskWhenSheet visible={asking} onClose={() => setAsking(false)} onSend={(times) => { void actions.sendMessage(conversation.id, askWhenText(times)); toNewest(awayRef.current); }} />
      {/* A GIF goes the moment it is picked, as in every chat app; it answers whatever the box was answering. */}
      {gifsOn ? <GifSheet visible={gifOpen} onClose={() => setGifOpen(false)} onPick={(address) => { void actions.sendMessage(conversation.id, gifMessage(address), replyTo?.id); setReplyTo(null); toNewest(awayRef.current); }} /> : null}
      <ChatSheet
        visible={photoMenu}
        title="Photo"
        onClose={() => setPhotoMenu(false)}
        options={[
          { key: 'take', label: 'Take a photo', icon: 'camera-outline', onPress: () => afterMenu(openCamera) },
          { key: 'pick', label: 'Choose photos', icon: 'images-outline', onPress: () => afterMenu(choosePhotos) },
        ]}
      />
      {viewing ? (
        <PhotoViewer
          photos={viewing.message.photos ?? []}
          start={viewing.index}
          homes={viewing.rects}
          caption={viewing.message.body || undefined}
          who={`${viewing.message.senderId === currentUserId ? 'You' : firstName(faceOf(viewing.message.senderId))} · ${chatStamp(viewing.message.createdAt)}`}
          onClose={() => setViewing(null)}
        />
      ) : null}

      {/* The bar and what sits on it. The messages soften away behind it rather than ending at a hard line. */}
      <View style={styles.dock} onTouchStart={() => lockPageSwipe(true)} onTouchEnd={() => lockPageSwipe(false)} onTouchCancel={() => lockPageSwipe(false)}>
        <LinearGradient pointerEvents="none" colors={[withAlpha(colors.bg, 0), colors.bg]} style={styles.dockFade} />
        {/* What opens over the box makes its room smoothly, so the chat above glides up for it instead of jumping. */}
        <GrowRoom>
        {editing ? (
          // In and out softly, as the Replying bar does (Oct 22 sweep).
          <Reanimated.View entering={FadeIn.duration(140)} exiting={FadeOut.duration(100)} style={styles.editBar}>
            <Ionicons name="create-outline" size={16} color={colors.brand} />
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.editLabel} numberOfLines={1}>Editing message</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Stop editing" hitSlop={10} onPress={endEditing} style={({ pressed }) => pressed && styles.pressedDim}>
              <Ionicons name="close" size={20} color={colors.textMuted} />
            </Pressable>
          </Reanimated.View>
        ) : null}
        {replyTo && !editing && canWrite ? (
          <ReplyBar to={byId.get(replyTo.id) ?? replyTo} post={replyTo.kind === 'post' ? posts.find((p) => p.id === replyTo.sharedId) : undefined} who={replyTo.senderId === currentUserId ? 'yourself' : nameOf(replyTo.senderId)} onClose={() => setReplyTo(null)} />
        ) : null}
        </GrowRoom>
        {blockedInGroup.length && !blockedHere && !removed ? (
          // Someone you blocked is in this group: you both stay, their messages fold away, and leaving is one tap.
          <View style={styles.blockedBanner}>
            <Ionicons name="ban-outline" size={15} color={colors.textMuted} />
            <Text maxFontSizeMultiplier={TextScale.BODY} style={styles.blockedBannerText} numberOfLines={2}>
              You blocked {listNames(blockedInGroup.map((u) => firstName(u)))}. They’re still in this group.
            </Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Leave this group" hitSlop={8} onPress={leaveGroup} style={({ pressed }) => pressed && { opacity: PRESS_DIM }}>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.blockedBannerLink}>Leave</Text>
            </Pressable>
          </View>
        ) : null}
        {removed ? (
          // Taken out of this group: what was said stays readable, and nothing more can be sent.
          <View style={styles.blockedNote}>
            <Ionicons name="people-outline" size={15} color={colors.textMuted} />
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.blockedNoteText}>You’re no longer in this group</Text>
          </View>
        ) : !group && other && blockedIds.includes(other.id) ? (
          // Someone you blocked: said as what it is, with the way back.
          <View style={styles.blockedNote}>
            <Ionicons name="ban-outline" size={15} color={colors.textMuted} />
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.blockedNoteText} numberOfLines={1}>You blocked {firstName(other)}.</Text>
            <Pressable accessibilityRole="button" accessibilityLabel={`Unblock ${firstName(other)}`} hitSlop={10} onPress={() => actions.toggleBlock(other.id)} style={({ pressed }) => pressed && { opacity: PRESS_DIM }}>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.blockedBannerLink, { color: colors.text }]}>Unblock</Text>
            </Pressable>
          </View>
        ) : blockedHere ? (
          <View style={styles.blockedNote}>
            <Ionicons name="lock-closed-outline" size={15} color={colors.textMuted} />
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.blockedNoteText}>{group ? 'You can’t send messages in this group.' : "You can’t message this account."}</Text>
          </View>
        ) : (
          <>
            <GrowRoom>
            {picked.length ? (
              <Reanimated.View entering={FadeIn.duration(160)} exiting={FadeOut.duration(110)} style={styles.trayWrap}>
                <PhotoTray photos={picked} max={MAX_CHAT_PHOTOS} onRemove={(i) => setPicked((now) => now.filter((_, j) => j !== i))} onAdd={choosePhotos} />
              </Reanimated.View>
            ) : null}
            </GrowRoom>
            <Composer
              ref={composer}
              styles={styles}
              pickedCount={picked.length}
              editingBody={editing ? editing.body : null}
              replyName={replyTo && !editing ? nameOf(replyTo.senderId) : null}
              photosOn={photosOn}
              emojiOpen={emojiOpen}
              mentionIds={group ? memberIds : undefined}
              me={currentUserId ?? ''}
              chatId={conversation.id}
              resolve={actions.resolveChatId}
              call={calls}
            />
          </>
        )}
      </View>
      {/* The room under the bar: above the home indicator, or the keyboard's height while it is up. */}
      <Reanimated.View pointerEvents="none" style={room.spacer} />
      {(emojiOpen || emojiDrawn) && canWrite && !recording ? (
        // In a browser only (a phone uses its own emoji keyboard): laid over the room under the bar, sliding
        // up and away together with the bar (room.panel, Oct 22 sweep), or taking a phone browser's keyboard's place.
        <Reanimated.View pointerEvents={emojiOpen ? 'auto' : 'none'} style={[styles.emojiLayer, room.panel]}>
          <EmojiKeyboard height={EMOJI_PANEL_HEIGHT} bottomInset={insets.bottom} onPick={(emoji) => composer.current?.insert(emoji)} onDelete={() => composer.current?.deleteBack()} />
        </Reanimated.View>
      ) : null}
    </View>
  );
}

/** What the screen can do to the message box from outside it. */
interface ComposerHandle {
  focus: () => void;
  blur: () => void;
  getText: () => string;
  setText: (text: string) => void;
  /** An emoji from the emoji keyboard, where the cursor is. */
  insert: (emoji: string) => void;
  /** The emoji keyboard's delete key: the last character before the cursor (a whole emoji). */
  deleteBack: () => void;
  closePlus: () => void;
  /** Whether the "+" tray (photos and courts) is open. */
  plusIsOpen: () => boolean;
}

/**
 * The message box: one soft rounded box with the camera, the words (growing
 * with them), the emoji key, the "+" while it is empty, and the mic, which
 * turns into Send once there is something to send; "@" suggestions and the
 * "+" row sit over it. It keeps its own words, cursor and recording, so a
 * key typed (or a recording's clock ticking) redraws only this, never the
 * chat above it. The screen reaches in through `ref` (focus, set the words,
 * an emoji) and hears back through `call`.
 */
const Composer = memo(function Composer({ ref, styles, pickedCount, editingBody, replyName, photosOn, emojiOpen, mentionIds, me, chatId, resolve, call }: {
  ref?: React.Ref<ComposerHandle>;
  styles: Styles;
  pickedCount: number;
  /** Editing a message of yours: its words as they were (Send stays dim until they change). */
  editingBody: string | null;
  /** Answering someone: their first name ("You" for your own). */
  replyName: string | null;
  photosOn: 'on' | 'off' | 'unknown';
  emojiOpen: boolean;
  /** In a group, its people, who come first in "@" suggestions. */
  mentionIds?: string[];
  /** Whose box, and in which chat: the words left here last time come back, and are kept as they change (messages/drafts). */
  me: ID;
  chatId: ID;
  resolve: (id: ID) => ID;
  call: Calls;
}) {
  const [draft, setDraft] = useState(() => draftFor(me, chatId, resolve));
  const [caret, setCaret] = useState(draft.length);
  // The "+": photos and courts, one tap away.
  const [plusOpen, setPlusOpen] = useState(false);
  const plusNow = useRef(plusOpen);
  plusNow.current = plusOpen;
  const now = useRef({ draft, caret });
  now.current = { draft, caret };
  const inputRef = useRef<TextInput>(null);
  // "@" in a message offers people, following first, the same as a comment.
  const candidatesFor = useMentionCandidates(mentionIds);
  // On a computer's keyboard: opened, the tray has the focus (it stands before the + in the page, and the next stop, the
  // message box, shuts it); Escape shuts it, or the emoji panel, and puts you back in the box.
  const firstTool = useRef<View>(null);
  useEffect(() => {
    if (!plusOpen || !desktopWeb) return undefined;
    // (Once it has come in: nothing takes the focus while it is still on its way.)
    const t = setTimeout(() => firstTool.current?.focus(), 180);
    return () => clearTimeout(t);
  }, [plusOpen]);
  useEffect(() => {
    if (!desktopWeb || (!plusOpen && !emojiOpen)) return undefined;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      if (plusOpen) { setPlusOpen(false); inputRef.current?.focus(); } else call.toggleEmoji();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [plusOpen, emojiOpen, call]);
  // Voice notes: the mic sits where Send is while the box is empty. A tap
  // records until Send or the bin; held, it records while held, sends on
  // letting go, and a slide to the left throws it away (WhatsApp's).
  const voice = useVoiceRecorder();
  const mic = useMicSwitch();
  const [recMode, setRecMode] = useState<'hold' | 'locked'>('locked');
  const recSlide = useSharedValue(0);

  // An emoji goes in where the cursor is, and the cursor moves past it.
  const placeCaret = (at: number) => { setCaret(at); setTimeout(() => inputRef.current?.setNativeProps?.({ selection: { start: at, end: at } }), 0); };
  useImperativeHandle(ref, () => ({
    focus: () => inputRef.current?.focus(),
    blur: () => inputRef.current?.blur(),
    getText: () => now.current.draft,
    // Words put there by the app are not you typing: the others' "typing…" goes until the next key.
    setText: (text) => { setDraft(text); placeCaret(text.length); call.typed(''); },
    insert: (emoji) => {
      const { draft: d, caret: c } = now.current;
      const at = Math.min(c, d.length);
      setDraft(d.slice(0, at) + emoji + d.slice(at));
      placeCaret(at + emoji.length);
    },
    deleteBack: () => {
      const { draft: d, caret: c } = now.current;
      const at = Math.min(c, d.length);
      if (at === 0) return;
      const before = dropLastCharacter(d.slice(0, at));
      setDraft(before + d.slice(at));
      placeCaret(before.length);
      if (!(before + d.slice(at)).trim()) call.typed('');
    },
    closePlus: () => setPlusOpen(false),
    plusIsOpen: () => plusNow.current,
  }), []);

  const sendRecording = async () => {
    const got = await voice.finish();
    setRecMode('locked');
    if (got) call.sendVoice(got);
  };
  const throwRecording = () => { haptics.untap(); setRecMode('locked'); void voice.finish(); };
  // The mic turned off mid-recording (here, or from another chat over this one): it stops, and nothing is sent.
  useEffect(() => { if (!mic.on && voice.recording) throwRecording(); }, [mic.on, voice.recording]); // eslint-disable-line react-hooks/exhaustive-deps
  // The very first voice note: the phone's microphone question ends the hold by itself. Let go meanwhile, it records
  // nothing and says nothing until the question is answered; Allow, and the usual "Hold to record" note says how.
  const endedWhileAsking = useRef(false);
  const startRecording = async () => {
    endedWhileAsking.current = false;
    const result = await voice.start();
    const askedThrough = endedWhileAsking.current;
    endedWhileAsking.current = false;
    if (result === 'denied') { mic.recheck(); sayMicBlocked(); }
    else if (result === 'failed') showToast({ title: 'Couldn’t start recording', body: 'Try again in a moment.', icon: 'alert-circle-outline' });
    else if (result === 'cancelled' && askedThrough) showToast({ title: 'Hold to record', body: 'Keep holding the mic, then let go to send.', icon: 'mic-outline' });
  };
  useEffect(() => { if (voice.recording && voice.elapsed >= VOICE_LIMIT_MS) void sendRecording(); }, [voice.elapsed]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { call.recording(voice.recording); }, [voice.recording, call]);
  // The box going away mid-recording (the chat locked under it): the screen stops waiting on it.
  useEffect(() => () => call.recording(false), [call]);
  // In a browser the box grows with the words as a phone's does (up to a few lines, then it scrolls), and shrinks back once they are sent.
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const box = inputRef.current as unknown as HTMLTextAreaElement | null;
    if (!box?.style) return;
    box.style.height = 'auto';
    box.style.height = `${Math.min(INPUT_MAX_H, box.scrollHeight)}px`;
  }, [draft]);

  const editing = editingBody !== null;
  // Kept for when you come back: what you are writing, never an edit's words (what you were writing before it stays kept).
  const draftAt = useRef({ me, chatId });
  useEffect(() => {
    const was = draftAt.current;
    draftAt.current = { me, chatId };
    if (was.me !== me || (was.chatId !== chatId && resolve(was.chatId) !== chatId)) {
      // The page moved to another chat in place: that chat's own words, not these.
      const theirs = draftFor(me, chatId, resolve);
      if (theirs !== now.current.draft) { setDraft(theirs); setCaret(theirs.length); return; }
    } else if (was.chatId !== chatId) keepDraft(me, was.chatId, '');
    if (!editing) keepDraft(me, chatId, draft);
  }, [draft, editing, me, chatId, resolve]);
  const words = draft.trim();
  // The photo and court buttons step aside while there are words (or photos) to send, as Instagram's do, and the box takes the room.
  const tools = !words && !editing && !pickedCount;
  // A browser that can't record a voice note every phone can play offers no mic: the Send arrow stays, dim until there is something to send.
  const showSend = !!words || !!pickedCount || editing || !canRecordVoice;
  const sendReady = (!!pickedCount && !editing) || (!!words && (!editing || words !== editingBody));
  // (Not over the + tray or the emoji panel: it lay across the very buttons just asked for.)
  const micTipFits = mic.on && !showSend && !voice.recording && !editing && !plusOpen && !emojiOpen;
  const micTip = useTip('hold-to-record', micTipFits);
  const cameraOn = photosOn === 'on';
  const mention = activeMention(draft, caret);
  const mentionRows = mention ? candidatesFor(mention.query, 5) : [];
  const pickMention = (handle: string) => {
    if (!mention) return;
    const next = applyMention(draft, mention.start, caret, handle);
    setDraft(next.text);
    placeCaret(next.caret);
  };
  const submit = () => { setPlusOpen(false); call.send(now.current.draft); };

  return (
    <>
      <GrowRoom>
      {mention && mentionRows.length ? (
        <Reanimated.View entering={FadeIn.duration(140)} exiting={FadeOut.duration(100)} style={styles.mentionTray}>
          <MentionSuggestions candidates={mentionRows} onPick={pickMention} />
        </Reanimated.View>
      ) : null}
      {plusOpen && tools && !voice.recording ? (
        // The "+": what else can go in the chat, each with its name (Dec 28).
        <Reanimated.View entering={FadeInDown.duration(160).easing(EASE_OUT)} exiting={FadeOut.duration(100)} style={styles.plusRow}>
          {([
            { label: 'Set up a hit', icon: null, go: call.setUpHit },
            { label: 'Ask when', icon: 'calendar-outline', go: call.askWhen },
            { label: 'Court', icon: 'location-outline', go: call.court },
            ...(cameraOn ? [{ label: 'Photo', icon: 'image-outline', go: call.photo } as const] : []),
            ...(gifsOn ? [{ label: 'GIF', icon: null, go: call.gif } as const] : []),
            // The mic's switch, one tap each way (features/voice/micSwitch).
            ...(canRecordVoice ? [{ label: mic.on ? 'Mic on' : 'Mic off', icon: mic.on ? 'mic-outline' : 'mic-off-outline', go: mic.toggle } as const] : []),
          ] as const).map((t, i) => (
            <Pressable key={t.label} ref={i === 0 ? firstTool : undefined} accessibilityRole="button" accessibilityLabel={t.label === 'Court' ? 'Send a court' : t.label === 'Photo' ? 'Send photos' : t.label === 'GIF' ? 'Send a GIF' : t.label === 'Mic on' ? 'Turn the microphone off' : t.label === 'Mic off' ? 'Turn the microphone on' : t.label} onPress={t.go} style={({ pressed }) => [styles.plusTool, pressed && styles.pressedDim]}>
              <View style={styles.plusIcon}>{t.icon ? <Ionicons name={t.icon} size={23} color={colors.text} /> : t.label === 'GIF' ? <GifGlyph size={23} color={colors.text} /> : <HitGlyph size={23} color={colors.text} />}</View>
              <Text maxFontSizeMultiplier={TextScale.CHROME} style={styles.plusWord} numberOfLines={2}>{t.label}</Text>
            </Pressable>
          ))}
        </Reanimated.View>
      ) : null}
      </GrowRoom>
      <View style={styles.composer}>
        <View style={styles.field}>
          {/* The "+" is simply there as the chat opens: its own fade began only once the messages were built, well after the box. */}
          <LayoutAnimationConfig skipEntering>
          {voice.recording ? (
            <RecordingStrip mode={recMode} elapsed={voice.elapsed} levels={voice.levels} onThrow={throwRecording} styles={styles} />
          ) : (
            <>
              {tools ? (
                <Reanimated.View entering={FadeIn.duration(160)} exiting={FadeOut.duration(90)} style={styles.plusSpot}>
                  <ComposerTool label={plusOpen ? 'Close' : 'More: set up a hit, ask when, court, photo, GIF, microphone'} onPress={() => { setPlusOpen((o) => !o); call.plusToggled(); }} styles={styles}>
                    <PlusGlyph open={plusOpen} />
                  </ComposerTool>
                </Reanimated.View>
              ) : <View style={styles.fieldStart} />}
              {/* The box's room above and below the words stays put while they scroll inside it (iMessage's way);
                  a tap anywhere in it, padding included, puts the cursor in. */}
              <Pressable accessible={false} tabIndex={-1} onPress={() => inputRef.current?.focus()} style={styles.inputWrap}>
                <TextInput maxFontSizeMultiplier={TextScale.BODY}
                  ref={inputRef}
                  value={draft}
                  multiline
                  // A browser's box starts one line tall (it grows with the words in the effect above).
                  {...(Platform.OS === 'web' ? ({ rows: 1 } as object) : null)}
                  onChangeText={(text) => {
                    setCaret((c) => c + (text.length - now.current.draft.length));
                    setDraft(text);
                    call.typed(text);
                    if (text) setPlusOpen(false);
                  }}
                  onSelectionChange={(e) => setCaret(e.nativeEvent.selection.end)}
                  onFocus={() => { setPlusOpen(false); call.focused(true); }}
                  onBlur={() => call.focused(false)}
                  placeholder={pickedCount ? 'Add a caption…' : replyName ? 'Reply…' : 'Message…'}
                  placeholderTextColor={colors.textFaint}
                  style={styles.input}
                  onSubmitEditing={submit}
                  // Return sends (as it always has here); the box still wraps and grows with long messages.
                  submitBehavior="submit"
                  // In a browser a multi-line box would put a new line in: Return sends, Shift+Return is a new line.
                  onKeyPress={Platform.OS === 'web' ? (e) => {
                    const key = e.nativeEvent as unknown as { key: string; keyCode?: number; shiftKey?: boolean; isComposing?: boolean };
                    // Not the Enter that picks a Chinese, Japanese or Korean word (Safari marks that one only by 229).
                    if (key.key === 'Enter' && !key.shiftKey && !key.isComposing && key.keyCode !== 229) { (e as unknown as { preventDefault: () => void }).preventDefault(); submit(); }
                    if (key.key === 'Escape') call.escape();
                  } : undefined}
                  returnKeyType="send"
                  enterKeyHint="send"
                  accessibilityLabel={replyName ? `Reply to ${replyName}` : editing ? 'Edit your message' : 'Message text'}
                />
              </Pressable>
              <ComposerTool label={emojiOpen ? 'Show the keyboard' : 'Add an emoji'} onPress={call.toggleEmoji} styles={styles}>
                {emojiOpen && !desktopWeb
                  ? <KeyboardGlyph size={23} color={colors.textMuted} />
                  : <Ionicons name={emojiOpen ? 'happy' : 'happy-outline'} size={23} color={emojiOpen ? colors.brand : colors.textMuted} />}
              </ComposerTool>
            </>
          )}
          </LayoutAnimationConfig>
          {/* Tip (features/tips): the mic records only while held. Drawn only while the mic is there to point at
              (Send takes its place as soon as there are words). */}
          <TipBubble tip="hold-to-record" shown={micTip.shown && micTipFits} onClose={micTip.close} pointer="down" pointerRight={MIC_POINTER} on="page" style={{ bottom: '100%', right: 0, marginBottom: 8, alignItems: 'flex-end' }} />
          {voice.recording && recMode === 'hold' ? <SlideHint slide={recSlide} styles={styles} /> : null}
          <SendOrMic
            showSend={showSend || (voice.recording && recMode === 'locked')}
            ready={voice.recording ? true : sendReady}
            editing={editing}
            micOn={mic.on}
            onTurnMicOn={mic.toggle}
            levels={voice.levels}
            recording={voice.recording}
            holding={voice.recording && recMode === 'hold'}
            slide={recSlide}
            onSend={voice.recording ? () => { void sendRecording(); } : submit}
            onMicDown={() => { learned('hold-to-record'); if (voice.recording) return; setPlusOpen(false); setRecMode('hold'); void startRecording(); }}
            onMicUp={(heldMs, locked) => {
              // Hold to record, let go to send (owner, Oct 3). A quick tap records nothing and says how;
              // a screen reader's tap (which cannot hold) still records until Send or the bin.
              if (locked) { setRecMode('locked'); return; }
              // Ended by the phone's microphone question (the first time): called off quietly, and startRecording
              // says how once it is answered.
              if (voice.isAsking()) { endedWhileAsking.current = true; setRecMode('locked'); void voice.finish(); return; }
              if (heldMs < HOLD_MS || !voice.recording) {
                throwRecording();
                showToast({ title: 'Hold to record', body: 'Keep holding the mic, then let go to send.', icon: 'mic-outline' });
                return;
              }
              void sendRecording();
            }}
            onMicCancel={throwRecording}
            styles={styles}
          />
        </View>
      </View>
    </>
  );
});

/**
 * The keyboard key that swaps the emoji keyboard back for the typing one:
 * Material Design's "keyboard-outline", drawn from its own outline. As a
 * glyph from that icon font it put the whole set's list of names (about 50 KB
 * zipped) into the app's first download, and in a browser it fetched a
 * 1.3 MB font for this one picture.
 */
function KeyboardGlyph({ size, color }: { size: number; color: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path fill={color} d="M4,5A2,2 0 0,0 2,7V17A2,2 0 0,0 4,19H20A2,2 0 0,0 22,17V7A2,2 0 0,0 20,5H4M4,7H20V17H4V7M5,8V10H7V8H5M8,8V10H10V8H8M11,8V10H13V8H11M14,8V10H16V8H14M17,8V10H19V8H17M5,11V13H7V11H5M8,11V13H10V11H8M11,11V13H13V11H11M14,11V13H16V11H14M17,11V13H19V11H17M8,14V16H16V14H8Z" />
    </Svg>
  );
}

/** The "+" in the box, turning a quarter into a cross while what it holds is open. */
function PlusGlyph({ open }: { open: boolean }) {
  const turn = useSharedValue(open ? 1 : 0);
  useEffect(() => { turn.value = withSpring(open ? 1 : 0, { damping: 33, stiffness: 260, mass: 1 }); }, [open, turn]);
  const look = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.value * 45}deg` }] }));
  return (
    <Reanimated.View style={look}>
      <Ionicons name="add-circle-outline" size={25} color={open ? colors.brand : colors.textMuted} />
    </Reanimated.View>
  );
}

/** "Dev", "Dev and June", "Dev, June and Mira", "Dev, June and 2 others". */
function listNames(names: string[]): string {
  if (names.length <= 1) return names[0] ?? '';
  if (names.length <= 3) return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
  return `${names[0]}, ${names[1]} and ${names.length - 2} others`;
}


type RowLook = {
  mine: boolean; gap: Gap; leading?: React.ReactNode; styles: Styles; time?: string;
  /** Swiping it to the right answers it (none where nothing can be sent, or it is not sent yet). */
  onReply?: () => void;
  /** Going to it from a reply: it lights up (a fresh number each time). */
  flash?: number;
};

const noop = () => {};

/**
 * One row of the chat: a message (with its time line, sender's name and
 * read line), an event line, or a folded run. Drawn again only when one of
 * its own values changes (see Thread's renderRow).
 */
const MessageRow = memo(function MessageRow({ item, ctx, original, originalGone, originalBlocked, originalHidden = false, senderBlocked = false, held, flashKey, readLine, readGrow = false, seenHidden, canWrite }: {
  item: ThreadRow;
  ctx: RowCtx;
  /** The message it answers, when it is here (undefined: gone, or not loaded yet). */
  original?: Message;
  originalGone: boolean;
  /** That message is from someone you blocked, folded away here. */
  originalBlocked: boolean;
  /** That message is hidden here by your Hidden words (migration 117): the quote keeps its words hidden too. */
  originalHidden?: boolean;
  /** Whoever sent it is someone you blocked: no Block under it (it would unblock them). */
  senderBlocked?: boolean;
  /** Its menu is open: the lifted copy stands in for it. */
  held: boolean;
  flashKey?: number;
  /** Under your newest message: "Sending…", "Sent" or "Seen". */
  readLine: string | null;
  /** The message under it is folding away: its line grows in over the fold rather than arriving after it. */
  readGrow?: boolean;
  /** Someone is typing: the seen faces give way to the dots. */
  seenHidden: boolean;
  canWrite: boolean;
}) {
  const { styles, me, group, call } = ctx;
  const { message } = item;
  // Whether it comes in moving: settled the first time it is drawn.
  const [arrive] = useState(() => ctx.arrivalOf(message));
  // Once its read line has grown in (the message under it leaving), the line stays in that room while it
  // shows, so it is never rebuilt when the leaving message is gone (its fade-in would play a second time).
  const grew = useRef(false);
  if (!readLine) grew.current = false;
  else if (readGrow) grew.current = true;
  // A hit sent into the chat, until it is called off or over (by the clock too: a chat can stay open past it).
  const sentHit = message.kind === 'hit-request' ? ctx.hitRequests.find((h) => h.id === message.sharedId && !h.cancelled) : undefined;
  const sentHitOver = usePassed(sentHit ? hitEnds(sentHit) : undefined);
  const mine = message.senderId === me;
  const stamp = item.stamp ? <DayLine iso={message.createdAt} styles={styles} /> : null;
  // An event line ("Mira added Dev", "You named the group…"): a quiet
  // centred sentence, worded for whoever reads it. Nobody sent it, so
  // it takes no reactions and no menu.
  if (message.kind === 'system') {
    return (
      <View>
        {stamp}
        <Text style={styles.event}>{eventText(message, ctx.users, me)}</Text>
      </View>
    );
  }
  const gutter = group && !mine;
  // In a group, the faces of who has read up to here: under a folded or hidden line too (Dec 15 sweep).
  const seen = item.seenBy?.length && !seenHidden ? (
    <Slide mine={mine}>
      <SeenFaces people={item.seenBy.map((uid) => ctx.faceOf(uid)).filter((u): u is User => !!u)} align="right" />
    </Slide>
  ) : null;
  // From someone you blocked: folded to one quiet line per run, until you choose to see it.
  if (item.folded) {
    const run = item.folded;
    return (
      <View>
        {stamp}
        <Row mine={false} gap="plain" leading={<View style={styles.faceSpace} />} styles={styles}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${run.length === 1 ? 'A message' : `${run.length} messages`} from someone you blocked. Show`}
            onPress={() => call.showFolded(run)}
            hitSlop={{ top: 4, bottom: 4 }}
            style={({ pressed }) => [styles.folded, pressed && { opacity: PRESS_DIM }]}
          >
            <Ionicons name="eye-off-outline" size={14} color={colors.textFaint} />
            <Text maxFontSizeMultiplier={TextScale.BODY} style={styles.foldedText}>
              {run.length === 1 ? 'Message' : `${run.length} messages`} from someone you blocked · <Text style={styles.foldedShow}>Show</Text>
            </Text>
          </Pressable>
        </Row>
        {seen}
      </View>
    );
  }

  // Hidden by your Hidden words (migration 117): someone you don't follow
  // wrote words your filters hide. One quiet line, the way a blocked
  // person's messages fold, until you tap to see it.
  if (item.wordsHidden) {
    return (
      <View>
        {stamp}
        <Row mine={false} gap="plain" leading={gutter ? <View style={styles.faceSpace} /> : undefined} styles={styles}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Hidden message. Show"
            onPress={() => call.showFolded([message.id])}
            hitSlop={{ top: 4, bottom: 4 }}
            style={({ pressed }) => [styles.folded, pressed && { opacity: PRESS_DIM }]}
          >
            <Ionicons name="eye-off-outline" size={14} color={colors.textFaint} />
            <Text maxFontSizeMultiplier={TextScale.BODY} style={styles.foldedText}>
              Hidden message · <Text style={styles.foldedShow}>Show</Text>
            </Text>
          </Pressable>
        </Row>
        {seen}
      </View>
    );
  }

  // In a group, others' messages carry who sent them: a face by the
  // last bubble of each run, a name over the first. Both open their profile.
  const sender = gutter ? ctx.faceOf(message.senderId) : undefined;
  const leading = !gutter ? undefined : item.face && sender ? (
    <Pressable accessibilityRole="link" accessibilityLabel={`${sender.name}'s profile`} hitSlop={8} onPress={() => router.push(`/user/${sender.id}`)} style={({ pressed }) => pressed && { opacity: PRESS_DIM }}>
      <Avatar name={sender.name} seed={sender.avatarSeed} uri={sender.avatarUrl} size={FACE} />
    </Pressable>
  ) : <View style={styles.faceSpace} />;
  const who = item.name ? (
    <View style={styles.senderLink}>
      <Pressable accessibilityRole="link" disabled={!sender} hitSlop={{ top: 8, bottom: 8 }} onPress={() => sender && router.push(`/user/${sender.id}`)} style={({ pressed }) => pressed && { opacity: PRESS_DIM }}>
        <Text style={[styles.sender, styles.senderBeside]}>{firstName(sender)}</Text>
      </Pressable>
    </View>
  ) : null;
  const gap: Gap = item.gap;
  // When it was sent: shown at the right edge when the chat is swiped to the left.
  const sentAt = chatTime(message.createdAt);
  // Not on the server yet (on its way, or not sent): nothing can answer it or
  // react to it until it is, or the answer would land without it.
  const pending = !!(message.sending || message.failed);
  const canReact = canWrite && !pending;
  // Swiping it to the right answers it.
  const onReply = canWrite && !pending ? () => call.startReply(message) : undefined;
  const openMenu = (target: MenuTarget) => call.openMenu(target);
  // The message it answers, quoted: inside a bubble of words, on its own over a photo, a court or a voice note.
  // Inside a bubble it takes the bubble's hold (`hold`), so holding it opens the menu as holding the words does.
  const quote = (standalone: boolean, hold?: () => void) => (message.replyToId ? (
    <ReplyQuote
      original={original}
      gone={originalGone}
      post={original?.kind === 'post' ? ctx.posts.find((p) => p.id === original.sharedId) : undefined}
      blocked={originalBlocked}
      hidden={originalHidden}
      who={original ? ctx.nameOf(original.senderId) : ''}
      mine={mine}
      standalone={standalone}
      onPress={original ? () => call.jumpTo(original.id) : undefined}
      onLongPress={hold}
    />
  ) : null);
  const quoteAbove = message.replyToId ? <View style={[styles.quoteAbove, mine ? styles.mineAlign : styles.theirsAlign, gutter && styles.quoteBeside]}>{quote(true)}</View> : null;
  const failedMark = mine && message.failed ? (
    <Pressable accessibilityRole="button" accessibilityLabel="Not sent. Tap to try again" hitSlop={11} onPress={() => call.retry(message.id)} style={({ pressed }) => [styles.failedMark, pressed && { opacity: PRESS_DIM }]}>
      <Ionicons name="alert-circle" size={22} color={colors.danger} />
    </Pressable>
  ) : null;
  const rowProps: RowLook = { mine, gap, leading, styles, time: sentAt, onReply, flash: flashKey };
  // On a computer: React, Reply and More beside a message while the pointer is over it (Messenger's).
  const hover: HoverTools | undefined = desktopWeb ? { mine, styles, reaction: ctx.defaultReaction, onReact: canReact ? () => call.react(message.id) : undefined, onReply } : undefined;
  // How far a court card or photos may reach across the chat: most of its
  // width (less the face beside others' messages in a group), so they never
  // run off the side of a small phone.
  const reach = (beside: boolean) => Math.floor((Math.min(700, ctx.winW) - spacing.lg * 2 - (beside ? FACE + spacing.sm : 0)) * 0.84);
  const notSent = message.failed ? (
    <Press accessibilityRole="button" accessibilityLabel="Not sent. Tap to try again" onPress={() => call.retry(message.id)} hitSlop={8} style={styles.notSentWrap}>
      <Text style={[styles.edited, styles.notSent]}>Not sent · Tap to retry</Text>
    </Press>
  ) : null;

  // A group invite is a plain message (its words and the group's link), drawn as the group's card.
  const invite = message.kind === 'text' ? readGroupInvite(message.body) : null;
  const gif = message.kind === 'text' ? readGifMessage(message.body) : null;
  const askTimes = message.kind === 'text' ? readAskWhen(message.body) : null;

  let body: React.ReactNode;
  if (message.kind === 'voice' && message.audio) {
    const audio = message.audio;
    body = (
      <>
        {quoteAbove}
        <Row {...rowProps}>
          <HoldArea hover={hover} onHold={(rect) => openMenu({ message, mine, rect, copy: <VoiceNote url={audio.url} ms={audio.ms} levels={audio.levels} mine={mine} /> })} style={held && styles.heldAway}>
            {(hold) => (
              <>
                {/* Not sent: the note is dimmed, never the red mark beside it. */}
                <View style={{ opacity: message.failed ? 0.5 : message.sending ? 0.82 : 1 }}>
                  <VoiceNote url={audio.url} ms={audio.ms} levels={audio.levels} mine={mine} sentAt={sentAt} onLongPress={hold} />
                </View>
                {failedMark}
              </>
            )}
          </HoldArea>
          {notSent}
          <Reactions message={message} me={me} mine={mine} styles={styles} onOpen={call.openReactions} inline />
        </Row>
      </>
    );
  } else if (message.kind === 'court' && message.place) {
    // A court: a still map of the spot, its name and where it is; the whole card opens the court's page.
    const place = message.place;
    const card = { place, width: Math.min(item.besidePhoto ? PHOTO_W : COURT_CARD_W, reach(gutter)), mine, tail: item.joinBelow, joinTop: gap === 'run', from: ctx.from, sentAt };
    body = (
      <>
        {quoteAbove}
        <Row {...rowProps}>
          {/* Held, the menu draws it lifted and bright above the dimmed chat, so this one steps out of sight. */}
          <HoldArea hover={hover} onHold={(rect) => openMenu({ message, mine, rect, copy: <CourtCard {...card} onPress={() => {}} /> })} style={[styles.cardArea, { opacity: message.sending ? 0.82 : 1 }, held && styles.heldAway]}>
            {(hold) => (
              <>
                <CourtCard
                  {...card}
                  onPress={() => openCourt({ id: place.id, name: place.name, lat: place.lat, lng: place.lng })}
                  onLongPress={hold}
                />
                {failedMark}
              </>
            )}
          </HoldArea>
          {notSent}
          <Reactions message={message} me={me} mine={mine} styles={styles} onOpen={call.openReactions} inline />
        </Row>
      </>
    );
  } else if (message.kind === 'photo' && message.photos?.length) {
    body = (
      <>
        {quoteAbove}
        <PhotoMessage
          message={message}
          rowProps={rowProps}
          joinBottom={item.joinBelow}
          ctx={ctx}
          width={Math.min(PHOTO_W, reach(gutter))}
          held={held}
          canReact={canReact}
          hover={hover}
          onHold={(rect, copy) => openMenu({ message, mine, rect, copy })}
        />
      </>
    );
  } else if (message.kind === 'hit-request') {
    // A "Looking for a hit" post sent into the chat: when, where, how
    // many spots are left; it opens the hit. Once it is gone (called
    // off, or over), the card says so.
    const hit = sentHitOver ? undefined : sentHit;
    // Held, the menu draws a copy lifted and bright above the dimmed chat, so this one steps out of sight.
    const hitCard = (onLongPress?: () => void) => (
      <Tappable
        accessibilityRole="link"
        accessibilityLabel={`${hit ? `Looking for a hit, ${hit.title ? `${hit.title}, ` : ''}${hitWhenHere(hit)}, ${hit.place.name}` : 'This hit isn’t available'}, sent ${sentAt}`}
        scaleTo={0.97}
        onLongPress={onLongPress}
        onPress={() => (hit ? router.push(`/hit-request/${hit.id}`) : undefined)}
        style={[styles.sharedCard, styles.courtCard]}
      >
        <View style={styles.sharedHead}>
          <HitGlyph size={16} color={hit ? colors.brand : colors.textFaint} />
          <Text style={[styles.sharedKind, !hit && styles.sharedKindOver]}>{hit ? 'Looking for a hit' : 'Hit'}</Text>
        </View>
        {hit ? (
          <>
            <Text maxFontSizeMultiplier={TextScale.CARD} numberOfLines={hit.title ? 2 : 1} style={styles.courtName}>{hit.title ?? hitWhenHere(hit)}</Text>
            <Text maxFontSizeMultiplier={TextScale.BODY} numberOfLines={hit.title ? 3 : 2} style={styles.sharedBody}>{hit.title ? `${hitWhenHere(hit)} · ` : ''}{hit.place.name} · {spotsWords(hit, ctx.me)}</Text>
          </>
        ) : (
          // Gone (played or called off), or only for the people invited: a quiet card that says so, not a live-looking one.
          <>
            <Text maxFontSizeMultiplier={TextScale.CARD} numberOfLines={1} style={[styles.courtName, styles.overTitle]}>This hit isn’t available</Text>
            <Text maxFontSizeMultiplier={TextScale.BODY} style={styles.overBody}>It’s over, or it’s only for the people invited.</Text>
          </>
        )}
      </Tappable>
    );
    body = (
      <Row {...rowProps}>
        <HoldArea hover={hover} onHold={(rect) => openMenu({ message, mine, rect, copy: hitCard() })} style={[styles.sharedCardArea, held && styles.heldAway]}>
          {(hold) => (
            <>
              {hitCard(hold)}
              {failedMark}
            </>
          )}
        </HoldArea>
        {notSent}
        <Reactions message={message} me={me} mine={mine} styles={styles} onOpen={call.openReactions} inline />
      </Row>
    );
  } else if (askTimes) {
    // Ask when: a plain message (its times, numbered) drawn as a card to vote on; a vote is a reaction with its number.
    const card = (onLongPress?: () => void) => (
      <AskWhenCard message={message} times={askTimes} me={me} faceOf={ctx.faceOf} canVote={canReact} onVote={(mark) => call.react(message.id, mark)} onHit={canReact ? call.setUpHitAt : undefined} onLongPress={onLongPress} />
    );
    body = (
      <>
        {quoteAbove}
        <Row {...rowProps}>
          <HoldArea hover={hover ? { ...hover, onReact: undefined } : undefined} onHold={(rect) => openMenu({ message, mine, rect, copy: card() })} style={[styles.sharedCardArea, held && styles.heldAway]}>
            {(hold) => (
              <>
                {card(hold)}
                {failedMark}
              </>
            )}
          </HoldArea>
          {notSent}
          <Reactions message={askOtherReactions(message)} me={me} mine={mine} styles={styles} onOpen={call.openReactions} inline />
        </Row>
      </>
    );
  } else if (gif) {
    const size = gifSize(gif.ratio, Math.min(240, reach(gutter)));
    const picture = <GifView gif={gif} style={[size, styles.gif]} />;
    body = (
      <>
        {quoteAbove}
        <Row {...rowProps}>
          <HoldArea hover={hover} onHold={(rect) => openMenu({ message, mine, rect, copy: picture })} style={[styles.cardArea, { opacity: message.sending ? 0.82 : 1 }, held && styles.heldAway]}>
            {(hold) => (
              <>
                <GifMessage label={`GIF, sent by ${mine ? 'you' : ctx.nameOf(message.senderId)}${sentAt ? `, ${sentAt}` : ''}`} onReact={canReact ? () => { haptics.tap(); call.react(message.id); } : undefined} onHold={hold}>{picture}</GifMessage>
                {failedMark}
              </>
            )}
          </HoldArea>
          {notSent}
          <Reactions message={message} me={me} mine={mine} styles={styles} onOpen={call.openReactions} inline />
        </Row>
      </>
    );
  } else if (invite) {
    // A group invite (Start a group's last step, or Invite on its page): a plain message (its words and the
    // group's link) drawn as the group's card, with the group's face and name; it opens the group's page.
    body = (
      <>
        {quoteAbove}
        <Row {...rowProps}>
          <HoldArea hover={hover} onHold={(rect) => openMenu({ message, mine, rect, copy: <GroupInviteCard groupId={invite.id} name={invite.name} sentAt={sentAt} onLongPress={() => {}} /> })} style={[styles.sharedCardArea, held && styles.heldAway]}>
            {(hold) => (
              <>
                <GroupInviteCard groupId={invite.id} name={invite.name} sentAt={sentAt} onLongPress={hold} />
                {failedMark}
              </>
            )}
          </HoldArea>
          {notSent}
          <Reactions message={message} me={me} mine={mine} styles={styles} onOpen={call.openReactions} inline />
        </Row>
      </>
    );
  } else if (message.kind === 'profile' && message.sharedId) {
    const card = { userId: message.sharedId, mine, width: Math.min(PROFILE_CARD_W, reach(gutter)), sentAt };
    body = (
      <Row {...rowProps}>
        <HoldArea hover={hover} onHold={(rect) => openMenu({ message, mine, rect, copy: <ProfileCard {...card} still /> })} style={[styles.cardArea, { opacity: message.sending ? 0.82 : 1 }, held && styles.heldAway]}>
          {(hold) => (
            <>
              <ProfileCard {...card} onLongPress={hold} />
              {failedMark}
            </>
          )}
        </HoldArea>
        {notSent}
        <Reactions message={message} me={me} mine={mine} styles={styles} onOpen={call.openReactions} inline />
      </Row>
    );
  } else if (message.kind !== 'text' && message.sharedId) {
    body = (
      <Row {...rowProps}>
        <HoldArea hover={hover} onHold={(rect) => openMenu({ message, mine, rect, copy: <SharedCard message={message} posts={ctx.posts} questions={ctx.questions} sentAt={sentAt} onLongPress={() => {}} onMissing={ctx.call.loadShared} styles={styles} /> })} style={[styles.sharedCardArea, held && styles.heldAway]}>
          {(hold) => (
            <>
              <SharedCard message={message} posts={ctx.posts} questions={ctx.questions} sentAt={sentAt} onLongPress={hold} onMissing={ctx.call.loadShared} styles={styles} />
              {failedMark}
            </>
          )}
        </HoldArea>
        {notSent}
        <Reactions message={message} me={me} mine={mine} styles={styles} onOpen={call.openReactions} inline />
      </Row>
    );
  } else {
    body = (
      <Bubble
        message={message}
        rowProps={rowProps}
        joinBottom={item.joinBelow}
        ctx={ctx}
        cardWidth={Math.min(item.besidePhoto ? PHOTO_W : LINK_CARD_W, reach(gutter))}
        held={held}
        quote={(hold) => quote(false, hold)}
        failedMark={failedMark}
        canReact={canReact}
        hover={hover}
        onHold={(rect, copy) => openMenu({ message, mine, rect, copy })}
      />
    );
  }

  // Under your newest message, at its right edge: "Sending…", "Sent" or "Seen". In a group, the faces of who has read up to here.
  const readLineView = readLine ? (
    <Reanimated.View entering={arrive !== 'none' ? FadeIn.delay(110).duration(260).easing(EASE_OUT) : undefined}>
      <Slide mine><Text accessibilityLiveRegion="polite" style={styles.readLine}>{readLine}</Text></Slide>
    </Reanimated.View>
  ) : null;
  const readUnder = readLineView && grew.current ? <GrowRoom from="top" growIn>{readLineView}</GrowRoom> : readLineView;
  // Shown after your Hidden words hid it: why it was hidden, and Report or
  // Block right there, under it. From someone you already blocked (a group
  // you are both in, or your old chat with them), only Report: they are
  // blocked already, and a Block here would have unblocked them.
  const wordsShown = !mine && message.hiddenByWords ? (
    <Slide mine={false}>
      <View style={[styles.wordsShown, gutter && styles.wordsShownBeside]}>
        <Text maxFontSizeMultiplier={TextScale.BODY} style={styles.wordsShownText}>Hidden by your Hidden words</Text>
        <Text maxFontSizeMultiplier={TextScale.CHROME} style={styles.wordsShownDot}>·</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Report this message" hitSlop={{ top: 12, bottom: 12, left: 6, right: senderBlocked ? 12 : 6 }} onPress={() => call.reportMessage(message)} style={({ pressed }) => pressed && { opacity: PRESS_DIM }}>
          <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.wordsShownAction}>Report</Text>
        </Pressable>
        {senderBlocked ? null : (
          <>
            <Text maxFontSizeMultiplier={TextScale.CHROME} style={styles.wordsShownDot}>·</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Block whoever sent it" hitSlop={{ top: 12, bottom: 12, left: 6, right: 12 }} onPress={() => call.blockSender(message.senderId)} style={({ pressed }) => pressed && { opacity: PRESS_DIM }}>
              <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.wordsShownAction}>Block</Text>
            </Pressable>
          </>
        )}
      </View>
    </Slide>
  ) : null;

  return (
    <View>
      {stamp}
      {who}
      <Arrive mode={arrive} mine={mine}>{body}</Arrive>
      {wordsShown}
      {readUnder}
      {seen}
    </View>
  );
});

/**
 * One message's line across the chat: yours on the right, theirs on the
 * left. In a group, theirs carries `leading` (the sender's face, or an empty
 * space the same size) beside the message, the face lined up with its bottom.
 * The line slides left when the chat is swiped for its times (and `time`
 * comes into view at the right edge as it does), and right to answer it.
 * (The swipe's wrapper stays whether or not it can answer, so a message
 * that goes from "Sending…" to sent keeps everything inside it as it was.)
 */
function Row({ mine, gap, leading, styles, time, onReply, flash, children }: RowLook & { children: React.ReactNode }) {
  const inner = (
    <Slide time={time} mine={mine} style={[styles.row, mine ? styles.rowMine : styles.rowTheirs, leading !== undefined && styles.rowFace]}>
      {leading !== undefined ? (
        <>
          {leading}
          <View style={styles.faceColumn}>{children}</View>
        </>
      ) : children}
    </Slide>
  );
  return (
    <View style={[styles.row, gap === 'run' ? styles.inRun : gap === 'turn' ? styles.newTurn : styles.plainGap]}>
      {flash ? <Flash key={flash} /> : null}
      <SwipeReply enabled={!!onReply} onReply={onReply ?? noop}>{inner}</SwipeReply>
    </View>
  );
}

/**
 * The reactions under a message, one chip per emoji with a count. Tucked
 * over the bottom corner that faces the other person (Instagram's place)
 * on a bubble; under a card or a voice note (`inline`), a small row of
 * their own. A tap shows who reacted (yours can be taken off there).
 */
function Reactions({ message, me, mine, styles, onOpen, inline = false }: { message: Message; me: string | null; mine: boolean; styles: Styles; onOpen: (m: Message) => void; inline?: boolean }) {
  const reactions = message.reactions ?? {};
  const tally = Object.values(reactions).reduce<Record<string, number>>((acc, emoji) => { acc[emoji] = (acc[emoji] ?? 0) + 1; return acc; }, {});
  // Which emoji were already here: only one that lands while this is on screen springs in
  // (never every chip when a chat opens, or a row scrolled back into view).
  const seen = useRef<Set<string> | null>(null);
  useEffect(() => { seen.current = new Set(Object.keys(tally)); });
  if (!Object.keys(tally).length) return null;
  const mark = me ? reactions[me] : undefined;
  return (
    <View style={inline ? [styles.reactionsInline, mine ? styles.mineAlign : styles.theirsAlign] : [styles.reactions, mine ? styles.reactionsMine : styles.reactionsTheirs]}>
      {Object.entries(tally).map(([emoji, count]) => (
        <ReactionChip key={emoji} fresh={seen.current !== null && !seen.current.has(emoji)} emoji={emoji} count={count} mine={mark === emoji} onPress={() => onOpen(message)} style={[styles.chip, mark === emoji && styles.chipMine]} />
      ))}
    </View>
  );
}

/** A shared clip or thread: a small card that opens it (a clip with its picture). A profile is ProfileCard's. */
function SharedCard({ message, posts, questions, sentAt, onLongPress, onMissing, styles }: {
  message: Message; posts: Post[]; questions: Question[]; sentAt: string; onLongPress: () => void;
  /** Asks for a post or a thread this phone doesn't have yet, and says what came of it. */
  onMissing: Calls['loadShared']; styles: any;
}) {
  const post = message.kind === 'post' ? posts.find((p) => p.id === message.sharedId) : undefined;
  const question = message.kind === 'question' ? questions.find((q) => q.id === message.sharedId) : undefined;
  const there = post ?? question;
  // A clip or thread this phone hasn't loaded (an older one, say) is very likely
  // still there: its page fetches it, so the card opens it, and it is
  // fetched here too so its card can show it.
  const opens = !!there || ((message.kind === 'post' || message.kind === 'question') && !!message.sharedId);
  const [gone, setGone] = useState(false);
  useEffect(() => {
    if ((message.kind !== 'post' && message.kind !== 'question') || there || !message.sharedId) return undefined;
    let on = true;
    void onMissing(message.kind, message.sharedId).then((got) => { if (on) setGone(got === 'gone'); });
    return () => { on = false; };
  }, [message.kind, message.sharedId, there, onMissing]);
  // A post is named for what it is (a session sent from "Send to" is a session, never a "Clip"): postWord. One not
  // loaded yet is only "Post" until it arrives.
  const what = post ? postWord(post) : 'Post';
  // Deleted, or not for you to see: said as a hit's card says it, never as a post still there. Its page is a tap away all the same.
  // (A thread the same: sweep Dec 29, one deleted since still read "A discussion", in green.)
  const missing = gone && !there;
  const label = missing ? (message.kind === 'question' ? 'This thread isn’t available' : 'This post isn’t available') : question ? question.title : post ? (post.body || `A ${what.toLowerCase()}`)
    : message.kind === 'post' ? 'A post' : message.kind === 'question' ? 'A thread' : 'This item was removed';
  const kindWord = message.kind === 'post' ? what : 'Thread';
  const thumb = post ? clipPicture(post) : undefined;
  // Only a post with a picture has the square: a session posted with none is words only, as its card in the feed is
  // (Dec 15 sweep loop, #6: an empty green-blue square looked like a photo that failed to load).
  const pictured = !!post && (!!thumb || hasPicture(post));
  return (
    <Tappable
      accessibilityRole="link"
      accessibilityLabel={`${kindWord}: ${label}, sent ${sentAt}`}
      scaleTo={0.97}
      onLongPress={onLongPress}
      onPress={() => (!opens ? undefined : message.kind === 'post' ? openPost(post, message.sharedId) : router.push(`/question/${message.sharedId}`))}
      style={[styles.sharedCard, pictured && styles.sharedCardClip]}
    >
      {pictured ? (
        // A post shows its picture (or a court-coloured stand-in while it has no cover, a clip's, or a demo post's, which
        // has no picture files); only a clip has a play mark over it.
        <View style={styles.clipThumb}>
          {thumb ? <TileCover uri={thumb} contentFit="cover" style={tileCropLayer(post)} /> : <LinearGradient colors={[colors.court, colors.hard]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />}
          {what === 'Clip' ? <View style={styles.clipPlay}><Ionicons name="play" size={14} color={colors.onMedia} /></View> : null}
        </View>
      ) : null}
      <View style={styles.sharedWords}>
        <View style={styles.sharedHead}>
          <Ionicons name={message.kind === 'post' ? sharedPostIcon(post) : 'chatbubbles-outline'} size={16} color={missing ? colors.textFaint : colors.brand} />
          <Text style={[styles.sharedKind, missing && styles.sharedKindOver]}>{kindWord}</Text>
        </View>
        <Text maxFontSizeMultiplier={TextScale.BODY} numberOfLines={3} style={[styles.sharedBody, missing && styles.overTitle]}>{label}</Text>
      </View>
    </Tappable>
  );
}

/** A clip's picture for its card in a chat: its cover, or its photo; none for a demo clip (no picture files ship). */
function clipPicture(post: Post): string | undefined {
  const pic = post.thumbnailUrl ?? post.imageUrl;
  return pic && /^(https?:|file:|blob:|data:)/.test(pic) ? pic : undefined;
}

/**
 * What a screen reader offers on a message, in place of the double tap and
 * the hold it cannot make: activating it leaves your reaction (VoiceOver's
 * double tap is a single press here, which never made a double tap), and
 * Reply, another emoji, Copy and the rest of the menu are its actions.
 */
function messageA11y({ who, words, time, reaction, canReact, react, reply, anyEmoji, copy, more }: {
  who: string; words: string; time?: string; reaction: string; canReact: boolean;
  react: () => void; reply?: () => void; anyEmoji: () => void; copy?: () => void; more: () => void;
}) {
  const actionList = [
    ...(canReact ? [{ name: 'activate', label: `React with ${reaction}` }] : []),
    ...(reply ? [{ name: 'reply', label: 'Reply' }] : []),
    ...(canReact ? [{ name: 'react', label: 'React with another emoji' }] : []),
    ...(copy ? [{ name: 'copy', label: 'Copy' }] : []),
    { name: 'more', label: 'More options' },
  ];
  return {
    accessibilityLabel: `${who}: ${words}${time ? `, sent ${time}` : ''}`,
    accessibilityHint: canReact ? `Double tap to react with ${reaction}. More in actions.` : 'More in actions.',
    accessibilityActions: actionList,
    onAccessibilityAction: (e: AccessibilityActionEvent) => {
      switch (e.nativeEvent.actionName) {
        case 'activate': if (canReact) react(); break;
        case 'reply': reply?.(); break;
        case 'react': if (canReact) anyEmoji(); break;
        case 'copy': copy?.(); break;
        case 'more': more(); break;
        default: break;
      }
    },
  };
}

/**
 * One text message.
 *
 * Double tap leaves your default reaction (its chip pops in under the
 * bubble); a long press opens the menu. A reply carries a
 * small quote of what it answers at its top. Links in it light up and open
 * in the in-app browser. A message that is only a link is just its card, as
 * iMessage shows one; words with a link show the card under them once there
 * is something to show on it (a picture or a title).
 */
function Bubble({ message, rowProps, joinBottom, ctx, cardWidth, held = false, quote, failedMark, canReact, hover, onHold }: {
  message: Message; rowProps: RowLook; ctx: RowCtx;
  /** The next message is the same person's, moments later: the corner below on the sender's side is small. */
  joinBottom: boolean;
  /** How wide a link's card may be here. */
  cardWidth: number;
  /** Its menu is open: the lifted copy stands in for it, so it steps out of sight. */
  held?: boolean;
  /** What it answers, quoted at its top (given the bubble's hold, when it is the bubble's own; none in a copy). */
  quote: (hold?: () => void) => React.ReactNode;
  /** Yours, not sent: the red mark beside it (iMessage's). */
  failedMark: React.ReactNode;
  /** A reaction can be left (it is on the server, and the chat can be written in). */
  canReact: boolean;
  hover?: HoverTools;
  /** A hold: where it sits, and (a message with a link's card) the copy the menu lifts in its place. */
  onHold: (rect: Rect, copy?: React.ReactNode) => void;
}) {
  const styles = rowProps.styles;
  const { mine, gap, time, onReply } = rowProps;
  const { me, defaultReaction, call } = ctx;
  // Double tap leaves the reaction quietly: its chip pops in under the bubble, no big heart over it (Oct 4, owner).
  const react = () => {
    if (!canReact) return;
    haptics.tap();
    call.react(message.id);
  };
  const tap = useDoubleTap(react);
  const reactions = message.reactions ?? {};
  const only = useMemo(() => (message.replyToId ? null : cardOnlyLink(message.body)), [message.body, message.replyToId]);
  const link = useMemo(() => only ?? firstLink(message.body), [only, message.body]);
  // Words with a link: its card only once it has something to show (read from the same store the card reads).
  const preview = useLinkPreview(link && !only && !profileInLink(link.url) ? link.url : null);
  // A CourtSide profile's link is that player's card, never a web page's.
  const profileId = link ? profileInLink(link.url) : null;
  const showCard = !!link && (!!only || !!profileId || linkCardShows(link.url, preview));
  const reacted = Object.keys(reactions).length > 0;
  const joinTop = gap === 'run';
  // Corners: small on the sender's side where it joins the message above or below (or its own card under it).
  const corners = [mine ? styles.mine : styles.theirs, joinTop && (mine ? styles.joinMine : styles.joinTheirs), (joinBottom || showCard) && (mine ? styles.joinBelowMine : styles.joinBelowTheirs)];
  // The player's card stands in for their link's address, so the words go without it.
  const said = profileId && link ? withoutLink(message.body, link) : message.body;
  const words = (hold?: () => void) => (
    <RichText
      style={[styles.bubbleText, mine && { color: colors.brandInk }]}
      mentionStyle={mine ? { color: colors.brandInk, textDecorationLine: 'underline' } : undefined}
      links={{ style: mine ? styles.linkMine : styles.linkTheirs, onLongPress: hold }}
    >
      {said}
    </RichText>
  );
  const card = (still: boolean, hold?: () => void) => (profileId ? (
    <ProfileCard userId={profileId} mine={mine} width={Math.min(cardWidth, PROFILE_CARD_W)} sentAt={time} onLongPress={hold} onReact={canReact ? react : undefined} still={still} />
  ) : link ? (
    <LinkCard url={link.url} mine={mine} width={cardWidth} joinTop={!only || joinTop} joinBottom={joinBottom} sentAt={time ?? ''} onLongPress={hold} onReact={canReact ? react : undefined} still={still} />
  ) : null);
  // What the menu lifts while a message with a card (or a quote) is held: the same thing, bright, taking no taps.
  const copy = showCard ? (
    <View style={mine ? styles.mineAlign : styles.theirsAlign}>
      {!only ? <View style={[styles.bubble, ...corners, styles.textInCard, mine ? styles.mineAlign : styles.theirsAlign]}>{quote()}{words()}</View> : null}
      <View style={[!only && styles.cardUnder, mine ? styles.mineAlign : styles.theirsAlign]}>{card(true)}</View>
    </View>
  ) : message.replyToId ? (
    <View style={[styles.bubble, ...corners, mine ? styles.mineAlign : styles.theirsAlign]}>{quote()}{words()}</View>
  ) : undefined;
  const chips = <Reactions message={message} me={me} mine={mine} styles={styles} onOpen={call.openReactions} />;
  const bubbleHover = hover ? { ...hover, onReact: canReact ? react : undefined } : undefined;

  return (
    // The row spans the chat, so the bubble's width limit is a share of the
    // chat itself. (A row that shrank to fit its text made that limit a share
    // of the text's own width, and short messages broke onto a second line.)
    <Row {...rowProps}>
      <HoldArea hover={bubbleHover} onHold={(rect) => onHold(rect, copy)} style={[showCard ? styles.linkWrap : styles.bubbleWrap, showCard && (mine ? styles.mineAlign : styles.theirsAlign), reacted && styles.bubbleWrapReacted, held && { opacity: 0 }]}>
        {(hold) => (
          <>
            {only ? null : (
              <Pressable
                onPress={tap}
                onLongPress={hold}
                delayLongPress={320}
                accessibilityRole="button"
                {...messageA11y({
                  who: mine ? 'You' : ctx.nameOf(message.senderId),
                  words: message.body,
                  time,
                  reaction: defaultReaction,
                  canReact,
                  react,
                  reply: onReply,
                  anyEmoji: () => call.anyEmoji(message),
                  copy: () => call.copy(message.body),
                  more: hold,
                })}
                // Beside a card the words keep a plain bubble's width, so a run's bubbles line up.
                style={[styles.bubble, ...corners, showCard && styles.textInCard, showCard && (mine ? styles.mineAlign : styles.theirsAlign), message.sending && styles.bubbleSending]}
              >
                {quote(hold)}
                {words(hold)}
              </Pressable>
            )}
            {showCard ? (
              <View style={[!only && styles.cardUnder, mine ? styles.mineAlign : styles.theirsAlign]}>
                {card(false, hold)}
                {chips}
              </View>
            ) : chips}
            {failedMark}
          </>
        )}
      </HoldArea>
      {message.editedAt ? <Text style={styles.edited}>Edited</Text> : null}
      {message.failed ? (
        <Press accessibilityRole="button" accessibilityLabel="Not sent. Tap to try again" onPress={() => call.retry(message.id)} hitSlop={8}>
          <Text style={[styles.edited, styles.notSent]}>Not sent · Tap to retry</Text>
        </Press>
      ) : null}
    </Row>
  );
}

/**
 * A photo message: the photos (one at its own shape, several in a grid),
 * then the caption in a bubble of its own under them, as iMessage does. A
 * tap opens a photo full screen; a double tap leaves your reaction (it
 * bursts over the photos), as on a message; a hold opens the menu. While the
 * photos go up, a ring fills over them; one that did not go offers a retry.
 * Its reactions sit on the caption's corner when it has one (on the photos'
 * own when it has none), so a chip never hangs in the air beside a short caption.
 */
function PhotoMessage({ message, rowProps, joinBottom, ctx, width, held = false, canReact, hover, onHold }: {
  message: Message; rowProps: RowLook; ctx: RowCtx;
  /** The next message is the same person's, moments later: the corner below on the sender's side is small. */
  joinBottom: boolean;
  /** How wide the photos sit (narrower on a small phone, and beside a face in a group). */
  width: number;
  /** Its menu is open: the lifted copy stands in for it, so it steps out of sight. */
  held?: boolean;
  canReact: boolean;
  hover?: HoverTools;
  /** A hold: where it sits, and the copy the menu lifts above the dimmed chat. */
  onHold: (rect: Rect, copy: React.ReactNode) => void;
}) {
  const styles = rowProps.styles;
  const { mine, gap, time, onReply } = rowProps;
  const { me, defaultReaction, call } = ctx;
  const progress = useSendProgress(message.id);
  const react = () => { if (!canReact) return; haptics.tap(); call.react(message.id); };
  // A single tap waits out the double-tap window, so a double tap never opens the photo too.
  const tapped = useRef<{ index: number; rects: (TileRect | undefined)[] }>({ index: 0, rects: [] });
  const tap = useDoubleTap(react, () => call.openPhoto(message, tapped.current.index, tapped.current.rects));
  // The caption answers like any message: a double tap leaves your reaction.
  const captionTap = useDoubleTap(react);
  const reacted = Object.keys(message.reactions ?? {}).length > 0;
  const caption = message.body.trim();
  const photos = message.photos ?? [];
  const joinTop = gap === 'run';
  // The caption joins the photos above it, as a run's bubbles join (and the next message below, in a run).
  // With reactions, a little more room under its words, so the chip on its corner never covers the last one.
  const captionStyle = [styles.bubble, mine ? styles.mine : styles.theirs, mine ? styles.joinMine : styles.joinTheirs, joinBottom && (mine ? styles.joinBelowMine : styles.joinBelowTheirs), styles.caption, reacted && styles.captionReacted];
  const captionText = (hold?: () => void) => (
    <RichText style={[styles.bubbleText, mine && { color: colors.brandInk }]} mentionStyle={mine ? { color: colors.brandInk, textDecorationLine: 'underline' } : undefined} links={{ style: mine ? styles.linkMine : styles.linkTheirs, onLongPress: hold }}>{caption}</RichText>
  );
  // What the menu lifts while it is held: the same photos and caption, bright, taking no taps.
  const copy = (
    <View style={mine ? styles.mineAlign : styles.theirsAlign}>
      <PhotoStack photos={photos} width={width} mine={mine} tail={!!caption || joinBottom} joinTop={joinTop} progress={null} idKey={message.id} onTile={() => {}} />
      {caption ? <View style={captionStyle}>{captionText()}</View> : null}
    </View>
  );
  const chips = <Reactions message={message} me={me} mine={mine} styles={styles} onOpen={call.openReactions} />;
  return (
    <Row {...rowProps}>
      <HoldArea hover={hover ? { ...hover, onReact: canReact ? react : undefined } : undefined} onHold={(rect) => onHold(rect, copy)} style={[styles.photoWrap, mine ? styles.mineAlign : styles.theirsAlign, reacted && styles.bubbleWrapReacted, held && styles.heldAway]}>
        {(hold) => (
          <>
            <PhotoStack
              photos={photos}
              width={width}
              mine={mine}
              tail={!!caption || joinBottom}
              joinTop={joinTop}
              progress={progress}
              failed={message.failed}
              idKey={message.id}
              sentAt={time}
              onTile={(index, rects) => { tapped.current = { index, rects }; tap(); }}
              onHold={hold}
            />
            {caption ? (
              <View style={[styles.captionWrap, mine ? styles.mineAlign : styles.theirsAlign]}>
                <Pressable
                  onPress={captionTap}
                  onLongPress={hold}
                  delayLongPress={320}
                  accessibilityRole="button"
                  {...messageA11y({
                    who: mine ? 'You' : ctx.nameOf(message.senderId),
                    words: `Photo, ${caption}`,
                    time,
                    reaction: defaultReaction,
                    canReact,
                    react,
                    reply: onReply,
                    anyEmoji: () => call.anyEmoji(message),
                    copy: () => call.copy(caption),
                    more: hold,
                  })}
                  style={captionStyle}
                >
                  {captionText(hold)}
                </Pressable>
                {chips}
              </View>
            ) : chips}
          </>
        )}
      </HoldArea>
      {message.editedAt ? <Text style={styles.edited}>Edited</Text> : null}
      {message.failed && progress === null ? (
        <Press accessibilityRole="button" accessibilityLabel="Not sent. Tap to try again" onPress={() => call.retry(message.id)} hitSlop={8}>
          <Text style={[styles.edited, styles.notSent]}>Not sent · Tap to retry</Text>
        </Press>
      ) : null}
    </Row>
  );
}

/**
 * A tool beside the message box (emoji, "+"). A press only dims it, the way
 * iOS's own bar buttons answer: no dip, no spring, so the bar stays
 * perfectly still while a sheet or the photo picker opens over it.
 */
function ComposerTool({ label, onPress, disabled = false, styles, children }: { label: string; onPress: () => void; disabled?: boolean; styles: Styles; children: React.ReactNode }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={4}
      style={(state) => [styles.tool, (state as { hovered?: boolean }).hovered && !disabled && styles.toolHover, state.pressed && styles.toolPressed, disabled && styles.toolOff]}
    >
      {children}
    </Pressable>
  );
}

interface Rect { x: number; y: number; w: number; h: number }
/** A held message: where it sits, and (for photos and court cards) the copy the menu lifts in its place. */
interface MenuTarget { message: Message; mine: boolean; rect: Rect; copy?: React.ReactNode }
/**
 * Your words or court card still "Sending…": its save is already on its way
 * and lands whatever happens here, with an alert on the other phone, so it
 * can't be deleted unseen. Delete comes back if it is not sent.
 */
const onItsWay = ({ message, mine }: MenuTarget) => mine && !!message.sending && !message.failed && (message.kind === 'text' || message.kind === 'court');
/** On a computer, the small bar beside a message under the pointer: React (your double-tap reaction), Reply, More. */
interface HoverTools { mine: boolean; styles: Styles; reaction: string; onReact?: () => void; onReply?: () => void }

/**
 * Wraps a message so a hold can tell the menu exactly where the message sits
 * on screen (and its row where to line up the time a swipe shows). On a
 * computer, a right click opens the same menu, and while the pointer is over
 * the message a small bar beside it offers React, Reply and More, as
 * Messenger's and WhatsApp's do on the web (there is no hold with a mouse). The bar is there too while a keyboard is on
 * the message, so Tab reaches it.
 */
function HoldArea({ onHold, style, hover, children }: { onHold: (rect: Rect) => void; style?: any; hover?: HoverTools; children: (hold: () => void) => React.ReactNode }) {
  const ref = useRef<View>(null);
  const hold = () => {
    haptics.tap();
    ref.current?.measureInWindow((x, y, w, h) => onHold({ x, y, w, h }));
  };
  const holdNow = useRef(hold);
  holdNow.current = hold;
  const [over, setOver] = useState(false);
  useEffect(() => {
    if (!desktopWeb) return undefined;
    const el = ref.current as unknown as HTMLElement | null;
    if (!el?.addEventListener) return undefined;
    const onKeys = () => { const at = document.activeElement; return !!at && el.contains(at) && at.matches(':focus-visible'); };
    const enter = () => setOver(true);
    const leave = () => setOver(onKeys());
    const focusIn = () => { if (onKeys()) setOver(true); };
    const focusOut = (e: FocusEvent) => { if (!el.contains(e.relatedTarget as Node | null)) setOver(el.matches(':hover')); };
    const menu = (e: MouseEvent) => {
      // A link keeps the browser's own menu (copy its address, open it in a new tab).
      if ((e.target as HTMLElement | null)?.closest?.('a[href]')) return;
      e.preventDefault();
      setOver(false);
      holdNow.current();
    };
    el.addEventListener('mouseenter', enter);
    el.addEventListener('mouseleave', leave);
    el.addEventListener('contextmenu', menu);
    el.addEventListener('focusin', focusIn);
    el.addEventListener('focusout', focusOut);
    return () => {
      el.removeEventListener('mouseenter', enter);
      el.removeEventListener('mouseleave', leave);
      el.removeEventListener('contextmenu', menu);
      el.removeEventListener('focusin', focusIn);
      el.removeEventListener('focusout', focusOut);
    };
  }, []);
  return (
    <TimeAnchor ref={ref} style={style}>
      {children(hold)}
      {hover && over ? <HoverBar tools={hover} onMore={() => { setOver(false); hold(); }} /> : null}
    </TimeAnchor>
  );
}

function HoverBar({ tools, onMore }: { tools: HoverTools; onMore: () => void }) {
  const { styles, mine, reaction, onReact, onReply } = tools;
  const button = (label: string, icon: keyof typeof Ionicons.glyphMap, run: () => void) => (
    <Pressable
      key={label}
      accessibilityRole="button"
      accessibilityLabel={label}
      // The browser's own little label on the pointer, as every desktop chat has.
      {...({ title: label } as object)}
      onPress={run}
      style={(state) => [styles.hoverTool, (state as { hovered?: boolean }).hovered && styles.hoverToolOn]}
    >
      <Ionicons name={icon} size={17} color={colors.textMuted} />
    </Pressable>
  );
  return (
    // Beside the message on the side away from its sender's edge, the reaction button nearest it.
    <View style={[styles.hoverBar, mine ? styles.hoverBarMine : styles.hoverBarTheirs]}>
      {onReact ? button(`React with ${reaction}`, 'happy-outline', onReact) : null}
      {onReply ? button('Reply', 'arrow-undo-outline', onReply) : null}
      {button('More', 'ellipsis-horizontal', onMore)}
    </View>
  );
}

/**
 * The hold menu's blur, its own component so each rebuild at rest (a new key)
 * works out its first-frame strength from where the menu is now (full), never
 * from the menu's first frame (none) (Oct 23).
 */
function MenuBlur({ p }: { p: SharedValue<number> }) {
  const props = useAnimatedProps(() => ({ intensity: 14 * Math.max(0, Math.min(1, p.value)) }));
  return <AnimatedBlurView pointerEvents="none" animatedProps={props} tint="dark" style={StyleSheet.absoluteFill} />;
}

/**
 * What a held message offers, the way iMessage and Instagram show it: the
 * chat dims, the message stays lifted where it was, the reactions sit above
 * it (with a "+" for any emoji) and the actions below. Reply comes first.
 * Your own message: Reply, Copy, Edit, Forward, Info, Unsend, Delete.
 * Theirs: Reply, Copy, Forward, Info, Report and Delete. Delete only takes it out of
 * your own view; Forward opens the Send-to sheet. One not on the server yet
 * (`pending`: on its way, or not sent) offers only Copy and Delete, and no
 * reactions: an answer, an edit or an unsend could otherwise reach the
 * server before it and be lost.
 */
function MessageMenu({ target, me, styles, canReply, canReact, pending, canDelete, onClose, onReact, onMoreEmoji, onReply, onInfo, onCopy, onCopyLink, onEdit, onForward, onUnsend, onReport, onDelete, doubleTap, onDoubleTap }: {
  target: MenuTarget; me: string | null; styles: Styles; canReply: boolean; canReact: boolean; pending: boolean; canDelete: boolean;
  onClose: () => void; onReact: (emoji: string) => void; onMoreEmoji: () => void; onReply: () => void; onInfo: () => void; onCopy: () => void; onCopyLink: (url: string) => void; onEdit: () => void; onForward: () => void; onUnsend: () => void; onDelete: () => void;
  /** Someone else's message, sent: report it. */
  onReport?: () => void;
  /** The reaction a double tap leaves, and how to change it: the last row turns the reactions above into that choice. */
  doubleTap: string; onDoubleTap: (emoji: string) => void;
}) {
  // A Modal: on Android the message banner stands aside while it is up (see modalOpen).
  useModalOpenWhile(true);
  const [choosing, setChoosing] = useState(false);
  const { width: W, height: H } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { message, mine, rect } = target;
  // The way it opens (iMessage's): the chat dims and softens, the message
  // lifts a touch with a little give, the reactions grow out of its corner
  // one by one and the actions unfold under it, all on one spring. Closing
  // folds it all back quickly before anything else happens.
  const still = useReducedMotion();
  const p = useSharedValue(still ? 1 : 0);
  const lift = useSharedValue(1);
  // Open and still (Oct 23): on a phone the dim, the reactions and the actions then rest in plain styles
  // as well, and the blur is built afresh at its full strength, so an iPhone that drops a settled
  // animation value can never leave the menu clear (its first frame) on a later re-render while it is up.
  const [menuRest, setMenuRest] = useState(still);
  const [blurKey, blurLanded] = useRestKey();
  const landed = useCallback(() => { setMenuRest(true); blurLanded(); }, [blurLanded]);
  useEffect(() => {
    if (still) return;
    p.value = withSpring(1, { damping: 31, stiffness: 340, mass: 0.7 }, (done) => { 'worklet'; if (done) runOnJS(landed)(); });
    lift.value = withSequence(withTiming(1.055, { duration: 120, easing: Easing.out(Easing.quad) }), withSpring(1.03, { damping: 34, stiffness: 280, mass: 1 }));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const leaving = useRef(false);
  const leave = (after: () => void) => {
    if (leaving.current) return;
    leaving.current = true;
    if (still) { after(); return; }
    lift.value = withTiming(1, { duration: 130, easing: Easing.out(Easing.quad) });
    p.value = withTiming(0, { duration: 130, easing: Easing.in(Easing.quad) }, (done) => { if (done) runOnJS(after)(); });
  };
  // An alert tapped with the menu up: it folds away, and what the alert opens is seen.
  useStandsAside(true, () => leave(onClose));
  const dimLook = useAnimatedStyle(() => ({ opacity: Math.min(1, p.value) }));
  const liftLook = useAnimatedStyle(() => ({ transform: [{ scale: lift.value }] }));
  const barLook = useAnimatedStyle(() => ({ opacity: Math.min(1, p.value * 1.4), transform: [{ translateY: (1 - p.value) * 10 }, { scale: 0.55 + 0.45 * p.value }] }));
  const cardLook = useAnimatedStyle(() => ({ opacity: Math.min(1, p.value * 1.4), transform: [{ translateY: (1 - p.value) * -8 }, { scale: 0.82 + 0.18 * p.value }] }));
  // Kept through the close (its own values win over these as they run); the menu is gone once it has closed.
  const menuAtRest = menuRest && Platform.OS !== 'web';
  const text = message.kind === 'text';
  // A photo's caption can be copied like any message's words.
  const caption = message.kind === 'photo' && !!message.body.trim();
  // A message with a link offers its address on its own; one that is only a link offers just that.
  // (A GIF is a picture here: its address is not offered, nor its words to copy or edit.)
  const isGif = text && !!readGifMessage(message.body);
  const link = (text || caption) && !isGif ? firstLink(message.body) : null;
  const onlyLink = text && !!cardOnlyLink(message.body);
  const actionRows = [
    ...(canReply && !pending && message.kind !== 'system' ? [{ key: 'reply', label: 'Reply', icon: 'arrow-undo-outline' as const, run: onReply }] : []),
    ...((text || caption) && !onlyLink && !isGif ? [{ key: 'copy', label: caption ? 'Copy caption' : 'Copy', icon: 'copy-outline' as const, run: onCopy }] : []),
    ...(link ? [{ key: 'copy-link', label: 'Copy link', icon: 'link-outline' as const, run: () => onCopyLink(link.url) }] : []),
    ...(!pending && mine && text && !isGif && !readAskWhen(target.message.body) ? [{ key: 'edit', label: 'Edit', icon: 'create-outline' as const, run: onEdit }] : []),
    // Anything anyone sent can go on to other chats; an event line ("Mira added Dev") is not a message,
    // and photos stay on their own chat's private shelf.
    ...(!pending && message.kind !== 'system' && message.kind !== 'photo' ? [{ key: 'forward', label: 'Forward', icon: 'arrow-redo-outline' as const, run: onForward }] : []),
    ...(!pending ? [{ key: 'info', label: 'Info', icon: 'information-circle-outline' as const, run: onInfo }] : []),
    ...(!pending && mine ? [{ key: 'unsend', label: 'Unsend', icon: 'arrow-undo-circle-outline' as const, run: onUnsend }] : []),
    ...(!pending && !mine && message.kind !== 'system' && onReport ? [{ key: 'report', label: 'Report', icon: 'flag-outline' as const, run: onReport, danger: true }] : []),
    ...(canDelete ? [{ key: 'delete', label: mine && !pending ? 'Delete for you' : 'Delete', icon: 'trash-outline' as const, run: onDelete, danger: true }] : []),
  ];
  // The "Double tap" row only where a reaction can be left.
  const rows = actionRows.length + (canReact ? 1 : 0);
  const ROW = 44, CARD_W = 220, GAP = 8;
  // No reaction bar where none can be left.
  const BAR_H = canReact ? 46 : 0;
  // Each reaction's place: 38, or less on a small phone, so the bar and its "+" never run off the side.
  const SPOT = Math.min(38, Math.floor((W - 24 - 12) / (REACTIONS.length + 1)));
  const BAR_W = (REACTIONS.length + (choosing ? 0 : 1)) * SPOT + 12;
  const cardH = rows * ROW;
  const floor = H - insets.bottom - 12;
  const ceiling = insets.top + 12;
  // A tall message (a video's card, several photos) on a small phone: its lifted copy is drawn
  // smaller, so the reactions, the message and every action still fit on the screen.
  const room = floor - ceiling - BAR_H - GAP * 2 - cardH;
  const scale = rect.h > room && room > 80 ? room / rect.h : 1;
  const shown = { x: mine ? rect.x + rect.w * (1 - scale) : rect.x, y: rect.y, w: rect.w * scale, h: rect.h * scale };
  // Reactions above, the message, the actions below; the group slides up or
  // down as one if it would run off the screen, the way iMessage does.
  const top = shown.y - BAR_H - (BAR_H ? GAP : 0);
  const bottom = shown.y + shown.h + GAP + cardH;
  let shift = 0;
  if (bottom > floor) shift = bottom - floor;
  if (top - shift < ceiling) shift = top - ceiling;
  const side = (w: number) => (mine ? { left: Math.max(12, Math.min(W - w - 12, shown.x + shown.w - w)) } : { left: Math.max(12, Math.min(W - w - 12, shown.x)) });
  const mark = me ? message.reactions?.[me] : undefined;
  // In a browser, letting go of a long press lands a click on whatever the menu put under the finger
  // ("Copy link", often): nothing in the menu answers until a moment after it opened.
  // The time alone was too short for a normal hold, so it also waits for a new touch, click or key.
  const openedAt = useRef(Date.now());
  const armed = useRef(Platform.OS !== 'web');
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const arm = () => { armed.current = true; };
    // A click with no press behind it (detail 0) comes from a screen reader or the keyboard, never a lifted finger.
    const armClick = (e: MouseEvent) => { if (e.detail === 0) armed.current = true; };
    window.addEventListener('pointerdown', arm, true);
    window.addEventListener('keydown', arm, true);
    window.addEventListener('click', armClick, true);
    return () => {
      window.removeEventListener('pointerdown', arm, true);
      window.removeEventListener('keydown', arm, true);
      window.removeEventListener('click', armClick, true);
    };
  }, []);
  const settledMenu = () => armed.current && Date.now() - openedAt.current > 350;
  const close = () => { if (settledMenu()) leave(onClose); };
  const pick = (run: () => void) => { if (!settledMenu()) return; leave(() => { onClose(); run(); }); };
  // The rows that ask first (Unsend, Report, Delete): the question comes as the menu starts to close, the two crossing
  // over (lib/confirm's confirmAfterMenu), rather than the dim going off and coming back between them (Dec 15 sweep).
  const ask = (run: () => void) => { if (!settledMenu() || leaving.current) return; run(); leave(onClose); };
  return (
    <Modal visible transparent animationType="none" statusBarTranslucent onRequestClose={() => leave(onClose)}><SwipeArea on={false}>
      <View style={StyleSheet.absoluteFill}>
        {/* The blur comes and goes by its own strength, never under a fade: blur under a fading parent
            can turn see-through on the iPhone (Oct 17; Oct 22 sweep, item 5). Only the dim fades. */}
        {Platform.OS === 'ios' ? <MenuBlur key={blurKey} p={p} /> : null}
        <Reanimated.View pointerEvents="none" style={[StyleSheet.absoluteFill, dimLook, menuAtRest && MENU_DIM_REST]}>
          <View style={[StyleSheet.absoluteFill, styles.menuBackdrop]} />
        </Reanimated.View>
        <Pressable accessibilityRole="button" accessibilityLabel="Close menu" onPress={close} style={StyleSheet.absoluteFill} />
        {target.copy ? (
          // Photos and court cards stay bright above the dimmed chat, lifted where they were, as iMessage keeps a held photo.
          // Drawn smaller (from its top corner on the sender's side) when the screen is too short for it and the menu.
          <Reanimated.View
            pointerEvents="none"
            style={[
              { position: 'absolute', left: rect.x, top: rect.y - shift, width: rect.w },
              scale < 1 ? { transformOrigin: mine ? 'right top' : 'left top', transform: [{ scale }] } : liftLook,
            ]}
          >
            {target.copy}
          </Reanimated.View>
        ) : message.kind === 'text' ? (
          // A long message is drawn smaller the same way, so it never runs under the actions or off the screen.
          <Reanimated.View pointerEvents="none" style={[styles.bubble, mine ? styles.mine : styles.theirs, styles.lifted, { position: 'absolute', left: rect.x, top: rect.y - shift, width: rect.w, alignSelf: 'auto' }, scale < 1 ? { transformOrigin: mine ? 'right top' : 'left top', transform: [{ scale }] } : liftLook]}>
            <RichText style={[styles.bubbleText, mine && { color: colors.brandInk }]}>{message.body}</RichText>
          </Reanimated.View>
        ) : null}
        {canReact ? (
          <Reanimated.View style={[styles.menuReactions, { top: top - shift, height: BAR_H, transformOrigin: mine ? 'right bottom' : 'left bottom' }, side(BAR_W), barLook, menuAtRest && MENU_POP_REST]}>
            {REACTIONS.map((emoji, i) => (
              <Reanimated.View key={emoji} entering={still ? undefined : ZoomIn.delay(40 + i * 28).springify().damping(33).stiffness(260).mass(1)}>
              <Press
                key={emoji}
                accessibilityRole="button"
                accessibilityLabel={choosing ? `Double tap leaves ${emoji}` : `React with ${emoji}`}
                onPress={() => pick(() => (choosing ? onDoubleTap(emoji) : onReact(emoji)))}
                style={[styles.menuReaction, SPOT < 38 && { width: SPOT, height: SPOT }, (choosing ? doubleTap === emoji : mark === emoji) && styles.menuReactionOn]}
              >
                <Text style={{ fontSize: 22 }}>{emoji}</Text>
              </Press>
              </Reanimated.View>
            ))}
            {!choosing ? (
              // Any emoji at all, from the whole emoji keyboard (Instagram's "+").
              <Reanimated.View entering={still ? undefined : ZoomIn.delay(40 + REACTIONS.length * 28).springify().damping(33).stiffness(260).mass(1)}>
              <Press reach={false} accessibilityRole="button" accessibilityLabel="React with another emoji" onPress={() => pick(onMoreEmoji)} hitSlop={MORE_SLOP} style={[styles.menuReactionMoreArea, MORE_AREA]}>
                <View style={[styles.menuReaction, styles.menuReactionMore, { width: Math.min(32, SPOT - 3), height: Math.min(32, SPOT - 3) }]}>
                  <Ionicons name="add" size={22} color={colors.textMuted} />
                </View>
              </Press>
              </Reanimated.View>
            ) : null}
          </Reanimated.View>
        ) : null}
        {choosing && canReact ? (
          <Reanimated.View entering={FadeIn.duration(140)} pointerEvents="none" style={[styles.menuHint, { top: top - shift - 30 }, side(BAR_W)]}>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.menuHintText, { color: colors.onMedia }]}>Pick what a double tap leaves</Text>
          </Reanimated.View>
        ) : null}
        <Reanimated.View style={[styles.menuCard, { top: shown.y + shown.h + GAP - shift, width: CARD_W, transformOrigin: mine ? 'right top' : 'left top' }, side(CARD_W), cardLook, menuAtRest && MENU_POP_REST]}>
          {actionRows.map((a, i) => (
            <Pressable key={a.key} accessibilityRole="button" onPress={() => (ASKS_FIRST.has(a.key) ? ask : pick)(a.run)} style={({ pressed }) => [styles.menuRow, i > 0 && styles.menuRowRule, pressed && styles.menuRowPressed]}>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.menuLabel, a.danger && { color: colors.danger }]}>{a.label}</Text>
              <Ionicons name={a.icon} size={19} color={a.danger ? colors.danger : colors.text} />
            </Pressable>
          ))}
          {canReact ? (
            <Pressable accessibilityRole="button" accessibilityLabel={`Double tap leaves ${doubleTap}. Change it`} accessibilityState={{ selected: choosing }} onPress={() => { if (!settledMenu()) return; haptics.tap(); setChoosing((c) => !c); }} style={({ pressed }) => [styles.menuRow, styles.menuRowRule, (pressed || choosing) && styles.menuRowPressed]}>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.menuLabel}>Double tap</Text>
              <Text style={{ fontSize: 19 }}>{doubleTap}</Text>
            </Pressable>
          ) : null}
        </Reanimated.View>
      </View>
    </SwipeArea></Modal>
  );
}

const desktopWeb = Platform.OS === 'web' && isDesktopBrowser();
/** On a phone the emoji button brings up the phone's own keyboard (and its emoji key); the app's emoji keyboard is for browsers. */
const PHONE_EMOJI = Platform.OS !== 'web';
/** The app's own emoji keyboard's height (browsers only), the bottom inset aside. */
const EMOJI_PANEL_HEIGHT = 260;

/**
 * The text with its last visible character taken off: an emoji can be several
 * code points (a heart and its colour mark, a thumb and its skin tone, a
 * family joined up), and deleting half of one leaves a broken glyph.
 */
function dropLastCharacter(text: string): string {
  const chars = Array.from(text);
  while (chars.length) {
    const cp = chars.pop()!.codePointAt(0) ?? 0;
    const glued = cp === 0xfe0f || cp === 0x200d || cp === 0x20e3 || (cp >= 0x1f3fb && cp <= 0x1f3ff);
    if (glued) continue;
    if (chars.length && chars[chars.length - 1] === '‍') { chars.pop(); continue; }
    break;
  }
  return chars.join('');
}

/** Offered on a long press. Small on purpose — a wall of emoji slows the choice (the "+" has the rest). */
const REACTIONS = ['❤️', '😂', '🔥', '👏', '😮', '😢', '👍', '🎾'];
/** The hold menu's rows that ask a question before they do anything (MessageMenu's ask). */
const ASKS_FIRST = new Set(['unsend', 'report', 'delete']);

/**
 * While a voice note records: the time and bars that rise with your voice.
 * Held, "Slide to cancel" sits over the box (SlideHint), so the bars have all
 * of it; tapped, the bin, with Send at the end of the box.
 */
function RecordingStrip({ mode, elapsed, levels, onThrow, styles }: { mode: 'hold' | 'locked'; elapsed: number; levels: LiveLevels; onThrow: () => void; styles: any }) {
  const still = useReducedMotion();
  const pulse = useSharedValue(1);
  useEffect(() => {
    if (still) return;
    pulse.value = withRepeat(withSequence(withTiming(0.35, { duration: 520 }), withTiming(1, { duration: 520 })), -1);
    return () => cancelAnimation(pulse);
  }, [still, pulse]);
  const dot = useAnimatedStyle(() => ({ opacity: pulse.value }));
  return (
    <Reanimated.View entering={FadeIn.duration(140)} exiting={FadeOut.duration(100)} style={styles.recording}>
      {mode === 'locked' ? (
        <ComposerTool label="Throw the recording away" onPress={onThrow} styles={styles}>
          <Ionicons name="trash-outline" size={21} color={colors.danger} />
        </ComposerTool>
      ) : <View style={styles.recLead} />}
      <Reanimated.View style={[styles.recDot, dot]} />
      <Text maxFontSizeMultiplier={TextScale.BODY} style={styles.recText}>{clock(elapsed)}</Text>
      <LiveBars levels={levels} />
    </Reanimated.View>
  );
}

/** Over the box while the mic is held: the words follow the finger, and fade as it nears throwing the recording away. */
function SlideHint({ slide, styles }: { slide: SharedValue<number>; styles: any }) {
  const look = useAnimatedStyle(() => ({ opacity: 1 - Math.min(1, -slide.value / CANCEL_AT) * 0.8, transform: [{ translateX: slide.value * 0.7 }] }));
  return (
    <Reanimated.View entering={FadeIn.duration(140)} exiting={FadeOut.duration(100)} style={styles.recHintSpot}>
      <Reanimated.View style={[styles.recHint, look]}>
        <Ionicons name="chevron-back" size={14} color={colors.textMuted} />
        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.recHintText}>Slide to cancel</Text>
      </Reanimated.View>
    </Reanimated.View>
  );
}

/**
 * The end of the typing box: a quiet mic while it is empty, turning into the
 * Send arrow in its brand circle the moment there is something to send, as
 * iMessage's does. The arrow springs in; the mic shrinks away under it. Dim
 * while an edit has not changed.
 *
 * The mic answers a tap (it records until Send or the bin) and a hold (it
 * records while held, grows a little in its own circle, sends on letting
 * go, and a slide to the left throws it away), WhatsApp's and Telegram's
 * way. It stays the same button throughout, so the finger never loses it.
 */
function SendOrMic({ showSend, ready, editing, micOn: micAllowed, onTurnMicOn, levels, recording, holding, slide, onSend, onMicDown, onMicUp, onMicCancel, styles }: {
  showSend: boolean; ready: boolean; editing: boolean; /** Off (features/voice/micSwitch): drawn crossed out, and a tap turns it on instead of recording. */ micOn: boolean; onTurnMicOn: () => void; levels: LiveLevels; recording: boolean; holding: boolean; slide: SharedValue<number>;
  onSend: () => void; onMicDown: () => void; onMicUp: (heldMs: number, locked?: boolean) => void; onMicCancel: () => void; styles: any;
}) {
  const shown = useSharedValue(showSend ? 1 : 0);
  const live = useSharedValue(ready ? 1 : 0);
  const grow = useSharedValue(0);
  useEffect(() => {
    shown.value = showSend ? withSpring(1, { damping: 31, stiffness: 300, mass: 0.8 }) : withTiming(0, { duration: 140, easing: Easing.out(Easing.quad) });
  }, [showSend, shown]);
  useEffect(() => { live.value = withTiming(ready ? 1 : 0, { duration: 140 }); }, [ready, live]);
  useEffect(() => { grow.value = holding ? withSpring(1, { damping: 32, stiffness: 260, mass: 1 }) : withTiming(0, { duration: 160 }); }, [holding, grow]);
  // A soft ring round the held mic that swells with your voice.
  const still = useReducedMotion();
  const loud = useSharedValue(0);
  useEffect(() => {
    if (!holding || still) return undefined;
    const stop = levels.watch(() => { loud.value = withTiming(levels.now().at(-1) ?? 0, { duration: 110 }); });
    return () => { stop(); loud.value = withTiming(0, { duration: 160 }); };
  }, [holding, still, levels, loud]);
  const ring = useAnimatedStyle(() => ({ opacity: 0.22 * grow.value, transform: [{ translateX: Math.max(-40, slide.value * 0.25) }, { scale: 1 + 0.7 * loud.value }] }));
  const micLook = useAnimatedStyle(() => ({ opacity: 1 - shown.value, transform: [{ translateX: Math.max(-40, slide.value * 0.25) }, { scale: (1 - 0.4 * shown.value) * (1 + 0.22 * grow.value) }] }));
  const holdDisc = useAnimatedStyle(() => ({ opacity: grow.value, transform: [{ translateX: Math.max(-40, slide.value * 0.25) }, { scale: 0.6 + 0.5 * grow.value }] }));
  const waitingLook = useAnimatedStyle(() => ({ opacity: 1 - live.value }));
  const sendLook = useAnimatedStyle(() => ({ opacity: Math.min(1, shown.value), transform: [{ scale: 0.4 + 0.6 * shown.value }] }));
  // The latest handlers, so the gesture (made once) always calls the current ones.
  const latest = useRef({ onMicDown, onMicUp, onMicCancel, micAllowed, onTurnMicOn });
  latest.current = { onMicDown, onMicUp, onMicCancel, micAllowed, onTurnMicOn };
  // A finger's tap on Send in a browser: as it lifts, the browser moves the focus to what is under it by then, which is
  // nothing (the arrow has gone), so a phone's keyboard closed after every message. The tap has done its work by then
  // (immediate), so the end of the touch does nothing more and the box keeps the focus (sweep Dec 30).
  const sendSpot = useRef<View>(null);
  useEffect(() => {
    const spot = Platform.OS === 'web' ? sendSpot.current as unknown as HTMLElement | null : null;
    if (!spot) return undefined;
    const over = (e: TouchEvent) => { if (e.cancelable) e.preventDefault(); };
    spot.addEventListener('touchend', over, { passive: false });
    return () => spot.removeEventListener('touchend', over);
  }, []);
  const downAt = useRef(0);
  const thrown = useRef(false);
  // This press only turns the mic on: nothing records, however long it is held.
  const turningOn = useRef(false);
  const micOn = !showSend;
  const press = useMemo(() => Gesture.Pan()
    .runOnJS(true)
    .enabled(micOn)
    .minDistance(0)
    .shouldCancelWhenOutside(false)
    .onBegin(() => { downAt.current = Date.now(); thrown.current = false; turningOn.current = !latest.current.micAllowed; if (!turningOn.current) latest.current.onMicDown(); })
    .onUpdate((e) => {
      if (turningOn.current) return;
      const dx = Math.min(0, e.translationX);
      slide.value = dx;
      if (dx < -CANCEL_AT && !thrown.current) { thrown.current = true; latest.current.onMicCancel(); }
    })
    .onFinalize((e) => {
      if (turningOn.current) {
        turningOn.current = false;
        // A real tap only: not a finger that slid away, or a touch the phone interrupted. (An iPhone calls a
        // perfectly still tap FAILED, not END.)
        if (e.state !== State.CANCELLED && Math.abs(e.translationX) < 24 && Math.abs(e.translationY) < 24) latest.current.onTurnMicOn();
        return;
      }
      slide.value = withSpring(0, { damping: 33, stiffness: 260, mass: 1 });
      if (thrown.current) return;
      latest.current.onMicUp(Date.now() - downAt.current);
    }), [micOn, slide]);
  return (
    <View style={styles.endSlot}>
      <Reanimated.View style={[styles.holdDisc, { pointerEvents: 'none' }, ring]} />
      <Reanimated.View style={[styles.holdDisc, { pointerEvents: 'none' }, holdDisc]}><BrandWash /></Reanimated.View>
      <GestureDetector gesture={press}>
        <Reanimated.View
          aria-hidden={showSend}
          tabIndex={showSend ? -1 : undefined}
          accessible
          accessibilityRole="button"
          accessibilityLabel={recording ? 'Recording. Let go to send' : micAllowed ? 'Record a voice note' : 'Microphone is off. Turn it on'}
          accessibilityHint={micAllowed ? 'Hold to record, let go to send' : undefined}
          onAccessibilityTap={() => { if (!latest.current.micAllowed) { latest.current.onTurnMicOn(); return; } latest.current.onMicDown(); latest.current.onMicUp(0, true); }}
          // A keyboard's way to it in a browser: Enter or Space held down records, let go sends, as a mouse does (the gesture hears those keys itself).
          {...(Platform.OS === 'web' ? { tabIndex: showSend ? -1 : 0 } as object : null)}
          // Only the layer in front takes touches, and it is drawn in front: in a browser the hidden layer's
          // own insides still caught them through "none" on the layer.
          style={[styles.endLayer, { pointerEvents: showSend ? 'none' : 'auto', zIndex: showSend ? 1 : 2 }, micLook]}
        >
          <Ionicons name={holding ? 'mic' : micAllowed ? 'mic-outline' : 'mic-off-outline'} size={22} color={holding ? colors.brandInk : colors.textMuted} />
        </Reanimated.View>
      </GestureDetector>
      <Reanimated.View aria-hidden={!showSend} style={[styles.endLayer, { pointerEvents: showSend ? 'auto' : 'none', zIndex: showSend ? 2 : 1 }, sendLook]}>
        <View ref={sendSpot} collapsable={false}>
        <Tappable immediate onPress={onSend} disabled={!ready} accessibilityLabel={recording ? 'Send voice note' : editing ? 'Save edit' : 'Send message'} style={[styles.sendCircle, pageIsDark() && styles.sendCircleDark]}>
          <BrandWash />
          <Ionicons name={editing ? 'checkmark' : 'arrow-up'} size={18} color={colors.brandInk} />
          {/* Nothing to send yet: the quiet grey every waiting button wears, melting away as there is. */}
          <Reanimated.View style={[styles.sendWaiting, waitingLook]}>
            <Ionicons name={editing ? 'checkmark' : 'arrow-up'} size={18} color={colors.textFaint} />
          </Reanimated.View>
        </Tappable>
        </View>
      </Reanimated.View>
    </View>
  );
}

/** A day line between messages, iMessage's way: the day a little stronger than the time ("Today 9:41 AM"). */
function DayLine({ iso, styles }: { iso: string; styles: any }) {
  // Drawn again when the day turns: a chat left open went on calling yesterday "Today" (sweep Dec 29).
  useToday();
  const { day, time } = chatStampParts(iso);
  return (
    <Text maxFontSizeMultiplier={TextScale.CHROME} style={styles.stamp} accessibilityRole="header">
      <Text maxFontSizeMultiplier={TextScale.CHROME} style={styles.stampDay}>{day}</Text>{'  '}{time}
    </Text>
  );
}

/** A reaction that springs in when it lands (`fresh`; still under Reduce Motion), then sits still. A tap shows who reacted. */
function ReactionChip({ emoji, count, mine, fresh, onPress, style }: {
  emoji: string; count: number; mine: boolean; fresh: boolean; onPress: () => void; style: any;
}) {
  const still = useReducedMotion();
  const springs = fresh && !still;
  const scale = useRef(new Animated.Value(springs ? 0 : 1)).current;
  useEffect(() => {
    if (springs) Animated.spring(scale, { toValue: 1, useNativeDriver: Platform.OS !== 'web', speed: 20, bounciness: 0 }).start();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Animated.View style={{ transform: [{ scale }] }}>
      <Press reach={false} onPress={onPress} accessibilityRole="button" hitSlop={CHIP_SLOP}
        accessibilityLabel={`${emoji} ${count}${mine ? ', yours' : ''}. Show who reacted`} style={CHIP_AREA}>
        <View style={style}>
          <Text style={{ ...font('500'), fontSize: 13, color: colors.text }}>{emoji}{count > 1 ? ` ${count}` : ''}</Text>
        </View>
      </Press>
    </Animated.View>
  );
}

/**
 * The other person typing: three dots in one of their bubbles, rising and
 * brightening one after another, the way iMessage shows it. Still dots under
 * Reduce Motion. In a group, who it is sits above it, and the first typer's
 * face sits beside it where a sender's face goes (`leading`).
 */
function TypingBubble({ styles, label, leading }: { styles: ReturnType<typeof useThemedStyles<typeof styleDefinitions>>; label?: string; leading?: React.ReactNode }) {
  const dots = (
    <View style={[styles.bubble, styles.theirs, styles.typingBubble]}>
      <TypingDot styles={styles} delay={0} />
      <TypingDot styles={styles} delay={160} />
      <TypingDot styles={styles} delay={320} />
    </View>
  );
  return (
    <Reanimated.View entering={FadeInDown.duration(260).easing(EASE_OUT)} exiting={FadeOut.duration(180).easing(EASE_IN)} style={styles.typingWrap} accessibilityLiveRegion="polite" accessibilityLabel={label ?? 'Typing'}>
      {label ? <Text style={[styles.typingWho, leading !== undefined && styles.typingWhoBeside]} numberOfLines={1}>{label}</Text> : null}
      {leading !== undefined ? <View style={styles.typingRow}>{leading}{dots}</View> : dots}
    </Reanimated.View>
  );
}

function TypingDot({ styles, delay }: { styles: ReturnType<typeof useThemedStyles<typeof styleDefinitions>>; delay: number }) {
  const still = useReducedMotion();
  const v = useSharedValue(0);
  useEffect(() => {
    if (still) return;
    v.value = withDelay(delay, withRepeat(withSequence(
      withTiming(1, { duration: 280, easing: Easing.out(Easing.quad) }),
      withTiming(0, { duration: 280, easing: Easing.in(Easing.quad) }),
      withTiming(0, { duration: 360 }),
    ), -1));
    return () => cancelAnimation(v);
  }, [still, delay, v]);
  const style = useAnimatedStyle(() => ({ opacity: 0.35 + 0.65 * v.value, transform: [{ translateY: -3 * v.value }] }));
  return <Reanimated.View style={[styles.typingDot, style]} />;
}

/** The messages' column, as wide as their list (scrollContent) and the bar under them. */
const CHAT_COLUMN = 700;

const styleDefinitions = StyleSheet.create({
  blockedNote: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingTop: spacing.md, paddingBottom: spacing.xs, maxWidth: 700, width: '100%', alignSelf: 'center' },
  blockedNoteText: { ...typography.small, color: colors.textMuted },
  olderSpinner: { alignItems: 'center', paddingVertical: spacing.md },
  root: { flex: 1, backgroundColor: colors.bg },
  // A chat on its way: the spinner a little above the middle, where its messages will be.
  coming: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingBottom: 120 },
  // The header sits on the page's wash; a faint line under it, no band.
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingLeft: spacing.sm,
    paddingRight: spacing.md,
    paddingVertical: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: `${colors.border}99`,
  },
  back: { width: 34, height: 40, alignItems: 'center', justifyContent: 'center' },
  pressedDim: { opacity: PRESS_DIM },
  headerUser: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1, minWidth: 0 },
  headerWords: { flex: 1, minWidth: 0, gap: 0 },
  headerNameRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, minWidth: 0 },
  headerName: { ...font('600'), fontSize: 16, lineHeight: 20, letterSpacing: -0.1, color: colors.text },
  headerNameShrink: { flexShrink: 1 },
  // A chat on its way (features/inspo/chatload): its name's and status line's grey shapes, on the lines the words take.
  shapeNameLine: { height: 20, justifyContent: 'center' },
  shapeStatusLine: { height: 16, justifyContent: 'center' },
  headerStatusRow: { flexDirection: 'row', alignItems: 'center', gap: 5, minWidth: 0 },
  headerStatus: { ...font('400'), fontSize: 12, lineHeight: 16, color: colors.textMuted, flexShrink: 1 },
  headerTyping: { ...font('500'), color: colors.brand },
  headerLive: { ...font('500'), color: colors.text },
  liveDot: { width: 7, height: 7, borderRadius: 3.5, backgroundColor: colors.open },
  headerIcon: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  // The messages and the "back down" button over them.
  listArea: { flex: 1, minHeight: 0 },
  scroll: { flex: 1 },
  scrollContent: {
    maxWidth: 700,
    width: '100%',
    alignSelf: 'center',
    paddingHorizontal: spacing.lg,
  },
  // The list is upside down: its header is the bottom of the chat (room for the bar's soft fade), its footer the top.
  listBottom: { paddingBottom: spacing.lg + 6 },
  listTop: { paddingTop: spacing.sm },
  // iMessage's measure: 18 round, 12 by 7 inside.
  bubble: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: corner(18),
  },
  // Yours in the court's colour (deepened where its ink needed it); theirs a shade deeper than the page,
  // with no outline. Round all over on their own; in a run (Instagram's rule) the corners on the sender's
  // side where they join are small: the first one's below, the middle ones' above and below, the last one's above.
  mine: { alignSelf: 'flex-end', backgroundColor: colors.bubbleMine },
  theirs: { alignSelf: 'flex-start', backgroundColor: colors.bubble },
  joinMine: { borderTopRightRadius: 5 },
  joinTheirs: { borderTopLeftRadius: 5 },
  joinBelowMine: { borderBottomRightRadius: 5 },
  joinBelowTheirs: { borderBottomLeftRadius: 5 },
  // Yours on its way: a touch lighter until the server has it.
  bubbleSending: { opacity: 0.82 },
  typingWrap: { alignSelf: 'flex-start', marginTop: 10, gap: 3 },
  typingWho: { ...typography.caption, letterSpacing: 0, color: colors.textFaint, paddingLeft: 4 },
  typingWhoBeside: { paddingLeft: FACE + spacing.sm + 4 },
  typingRow: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm },
  typingBubble: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingVertical: 13, paddingHorizontal: 15 },
  typingDot: { width: 7, height: 7, borderRadius: 3.5, backgroundColor: colors.textMuted },
  // A long address with nowhere to break still wraps inside the bubble in a browser.
  bubbleText: { ...typography.body, color: colors.text, lineHeight: 21, ...(Platform.OS === 'web' ? ({ wordBreak: 'break-word', overflowWrap: 'anywhere' } as object) : null) },
  // Links in the words: the court's link colour on theirs; on yours the bubble's own ink, a touch
  // stronger, with a soft underline in that ink so a link never reads as plain bold words.
  linkTheirs: { color: colors.link, ...font('500') },
  linkMine: { color: colors.brandInk, ...font('600'), textDecorationLine: 'underline', textDecorationColor: `${colors.brandInk}80` },
  bubbleWrap: { maxWidth: '75%' },
  // A message with a link's card reaches as far as a court card does.
  linkWrap: { maxWidth: '86%' },
  // The words over a card keep a plain bubble's reach: 75% of the chat, inside the 86% the card may take.
  textInCard: { maxWidth: `${(75 / 86) * 100}%` as `${number}%` },
  cardUnder: { marginTop: 3 },
  row: { width: '100%' },
  rowMine: { alignItems: 'flex-end' },
  rowTheirs: { alignItems: 'flex-start' },
  // Theirs in a group: the face, then the message beside it, both resting on the same bottom line.
  rowFace: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm },
  faceColumn: { flex: 1, minWidth: 0, alignItems: 'flex-start' },
  faceSpace: { width: FACE, height: FACE },
  gif: { borderRadius: radius.lg },
  sharedCardArea: { maxWidth: '78%' },
  edited: { ...typography.caption, color: colors.textFaint, letterSpacing: 0, marginTop: 3, marginHorizontal: 6 },
  menuBackdrop: { backgroundColor: colors.overlay },
  lifted: { shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 16, shadowOffset: { width: 0, height: 6 } },
  // A held photo or court card only lifts: a shadow on its see-through frame drew a box around it in a browser.
  liftedCopy: { transform: [{ scale: 1.03 }] },
  menuReactions: { position: 'absolute', flexDirection: 'row', alignItems: 'center', paddingHorizontal: 6, borderRadius: radius.pill, backgroundColor: colors.bgElevated, shadowColor: '#000', shadowOpacity: 0.16, shadowRadius: 14, shadowOffset: { width: 0, height: 4 } },
  menuReaction: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  menuReactionOn: { backgroundColor: colors.brandDim },
  menuReactionMore: { backgroundColor: colors.surfaceAlt, width: 32, height: 32, borderRadius: 16 },
  // Its touch area, round the circle drawn inside it (MORE_SLOP, MORE_AREA).
  menuReactionMoreArea: { marginLeft: 3 },
  menuHint: { position: 'absolute', alignItems: 'center' },
  // A dark pill over the dimmed chat; its words take the over-a-picture white when drawn (see menuHint).
  menuHintText: { ...typography.smallStrong, paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.pill, backgroundColor: colors.overlay, overflow: 'hidden' },
  // A CSS-style shadow: an iPhone cuts the older kind off with overflow: 'hidden' (as theme's lift says).
  menuCard: { position: 'absolute', borderRadius: radius.lg, backgroundColor: colors.bgElevated, overflow: 'hidden', boxShadow: '0px 6px 16px rgba(0, 0, 0, 0.18)' },
  menuRow: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: spacing.lg },
  menuRowRule: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  menuRowPressed: { backgroundColor: colors.surfaceAlt },
  menuLabel: { ...typography.body, color: colors.text },
  editBar: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.lg + 4, paddingTop: spacing.xs, paddingBottom: 2, maxWidth: 700, width: '100%', alignSelf: 'center' },
  editLabel: { ...typography.smallStrong, color: colors.brand, flex: 1 },
  // Leaves room for the chip that hangs off the bottom of the bubble: over its bottom edge, never over the last line's words.
  bubbleWrapReacted: { marginBottom: 17 },
  reactions: { position: 'absolute', bottom: -17, flexDirection: 'row', gap: 3, zIndex: 2 },
  reactionsMine: { left: 10 },
  reactionsTheirs: { right: 10 },
  // Under a card or a voice note: a small row of their own, tucked up against it.
  reactionsInline: { flexDirection: 'row', gap: 3, marginTop: -8, paddingHorizontal: 10, zIndex: 2 },
  chip: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    // Ringed in the page colour so it reads as sitting on top of the bubble.
    borderWidth: 2,
    borderColor: colors.bg,
  },
  chipMine: { backgroundColor: colors.brandDim },
  // The tools in the box: a fixed square each, so nothing around them ever shifts.
  tool: { width: 36, height: 44, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  toolHover: { backgroundColor: colors.surfaceAlt },
  toolPressed: { opacity: PRESS_DIM },
  toolOff: { opacity: 0.35 },
  // The camera at the start of the box: Instagram's filled circle, in the brand's colour.
  camera: { width: 34, height: 34, borderRadius: 17, marginLeft: 3, marginBottom: 5, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', backgroundColor: colors.brand },
  cameraSpace: { width: 37 },
  fieldStart: { width: 10 },
  // A court card or photos take the same reach as a shared card.
  cardArea: { maxWidth: '86%' },
  photoWrap: { maxWidth: '86%' },
  // A held photo or court card: the menu's lifted copy stands in for it.
  heldAway: { opacity: 0 },
  caption: { marginTop: 2 },
  // The caption and the reactions on its corner.
  captionWrap: { maxWidth: '100%' },
  // On a computer, the bar beside a message under the pointer: just past its edge, centred on it.
  hoverBar: { position: 'absolute', top: 0, bottom: 0, flexDirection: 'row', alignItems: 'center', gap: 2, zIndex: 3 },
  hoverBarMine: { right: '100%', paddingRight: 6, flexDirection: 'row-reverse' },
  hoverBarTheirs: { left: '100%', paddingLeft: 6 },
  hoverTool: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  hoverToolOn: { backgroundColor: colors.surfaceAlt },
  captionReacted: { paddingBottom: 11 },
  notSent: { color: colors.danger },
  notSentWrap: { alignSelf: 'flex-end' },
  // Yours, not sent: the red mark just outside the bubble's inner side.
  failedMark: { position: 'absolute', left: -30, top: 0, bottom: 0, justifyContent: 'center' },
  // A reply over a photo, court or voice note: its quote sits just above it.
  quoteAbove: { marginTop: 8, marginBottom: -4 },
  quoteBeside: { marginLeft: FACE + spacing.sm },
  // The photos picked to send, above the box.
  trayWrap: { maxWidth: 700, width: '100%', alignSelf: 'center' },
  mineAlign: { alignSelf: 'flex-end' },
  // Bubbles in one run sit 2 points apart; a new turn gets 10 (iMessage's measure); after a time line or a name, a little.
  inRun: { marginTop: 2 },
  newTurn: { marginTop: 10 },
  plainGap: { marginTop: 4 },
  theirsAlign: { alignSelf: 'flex-start' },
  sharedCard: {
    maxWidth: '100%',
    padding: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.bubble,
    gap: spacing.sm,
  },
  sharedCardClip: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: 8, paddingRight: spacing.md, minWidth: 230 },
  sharedWords: { flexShrink: 1, gap: 4 },
  clipThumb: { width: 54, height: 72, borderRadius: 10, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceAlt },
  clipPlay: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.overlay },
  sharedHead: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  sharedKind: { ...typography.caption, color: colors.brand },
  sharedKindOver: { color: colors.textFaint },
  overTitle: { color: colors.textMuted },
  overBody: { ...typography.small, color: colors.textFaint, lineHeight: 19 },
  sharedBody: { ...typography.small, color: colors.text, lineHeight: 19 },
  courtCard: { minWidth: 220 },
  courtName: { ...typography.bodyStrong, color: colors.text },
  sender: { ...typography.caption, letterSpacing: 0, color: colors.textMuted, marginLeft: spacing.lg, marginTop: spacing.sm, marginBottom: 2 },
  // A sender's name in a group: over their first bubble, past the face column, and it opens their profile.
  senderLink: { alignSelf: 'flex-start' },
  senderBeside: { marginLeft: FACE + spacing.sm + 6 },
  // An event line: small, muted and centred, between the messages rather than in a bubble.
  event: { ...typography.small, fontSize: 12, lineHeight: 17, color: colors.textMuted, textAlign: 'center', paddingHorizontal: spacing.xl, paddingVertical: spacing.xs, marginTop: 6 },
  // A message from someone you blocked, folded to one quiet line.
  folded: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border, borderStyle: 'dashed' },
  foldedText: { ...typography.small, color: colors.textFaint, flexShrink: 1 },
  foldedShow: { ...font('600'), color: colors.textMuted },
  // Under a message shown after your Hidden words hid it: why, then Report · Block.
  wordsShown: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4, paddingLeft: 6 },
  wordsShownBeside: { paddingLeft: FACE + spacing.sm + 6 },
  wordsShownText: { ...typography.caption, letterSpacing: 0, color: colors.textFaint },
  wordsShownDot: { ...typography.caption, letterSpacing: 0, color: colors.textFaint },
  wordsShownAction: { ...typography.caption, letterSpacing: 0, color: colors.textMuted },
  blockedBanner: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, maxWidth: 700, width: '100%', alignSelf: 'center' },
  blockedBannerText: { ...typography.small, color: colors.textMuted, flex: 1 },
  blockedBannerLink: { ...typography.smallStrong, color: colors.danger },
  // "Seen" / "Sent" under your newest message, small, at its right edge.
  readLine: { ...font('500'), fontSize: 11.5, lineHeight: 15, letterSpacing: 0.1, color: colors.textFaint, textAlign: 'right', marginTop: 3, paddingRight: 4 },
  // A day line: small and faint, the day a little stronger than the time, with room above it. (Faint is
  // as quiet as it gets at this size: any fainter fell under 4.5:1.)
  stamp: { ...font('400'), fontSize: 11, lineHeight: 14, color: colors.textFaint, textAlign: 'center', paddingTop: spacing.lg, paddingBottom: 6 },
  stampDay: { ...font('600'), color: colors.textFaint },
  mentionTray: { paddingHorizontal: spacing.md, paddingBottom: spacing.sm, maxWidth: 700, width: '100%', alignSelf: 'center' },
  // A new chat with nobody's words in it yet.
  hello: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: spacing.xxl, paddingHorizontal: spacing.lg, gap: 6 },
  // The same, at the start of a chat with words in it: above the first message, scrolling away with them.
  intro: { alignItems: 'center', paddingTop: spacing.xxl, paddingBottom: spacing.sm, paddingHorizontal: spacing.lg, gap: 4 },
  helloName: { ...typography.title, color: colors.text, textAlign: 'center', marginTop: spacing.md },
  helloLine: { ...typography.small, color: colors.textMuted, textAlign: 'center' },
  // A quiet link, so it never competes with the chips under it.
  helloProfile: { marginTop: 2, paddingHorizontal: spacing.sm, paddingVertical: 4 },
  helloProfileText: { ...typography.smallStrong, color: colors.brand },
  helloActions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: spacing.sm, marginTop: spacing.xl },
  helloChip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, minHeight: 38, borderRadius: radius.pill, backgroundColor: colors.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.borderStrong },
  helloChipText: { ...typography.smallStrong, color: colors.text },
  // A hit with no court yet: one quiet line under the header, its Send a court beside it.
  noCourt: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border, backgroundColor: colors.bg, maxWidth: 700, width: '100%', alignSelf: 'center' },
  // The hit's when and where, a grey band the chat's full width under its header (#3): no fixed height, so larger text grows it.
  hitLine: { paddingHorizontal: spacing.lg, backgroundColor: colors.bgElevated, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
    noCourtText: { ...typography.small, color: colors.textMuted, flex: 1, minWidth: 0 },
  noCourtChip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, minHeight: 34, borderRadius: radius.pill, backgroundColor: colors.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.borderStrong },
  // The bar: on the page's own colour, the messages fading into it above.
  dock: { backgroundColor: colors.bg },
  dockFade: { position: 'absolute', left: 0, right: 0, top: -22, height: 22 },
  // The "+" row: Photos and Court as two soft chips over the box.
  plusRow: { flexDirection: 'row', paddingHorizontal: spacing.md, paddingTop: spacing.sm, paddingBottom: spacing.xs, maxWidth: 700, width: '100%', alignSelf: 'center' },
  plusTool: { flex: 1, minWidth: 0, alignItems: 'center', gap: 6, paddingVertical: 4 },
  plusIcon: { width: '100%', maxWidth: 52, height: 52, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceAlt },
  plusWord: { ...typography.small, fontSize: 13, color: colors.text, textAlign: 'center' },
  plusSpot: { marginLeft: 3 },
  composer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingHorizontal: spacing.md,
    paddingTop: 6,
    paddingBottom: spacing.sm,
    maxWidth: 700,
    width: '100%',
    alignSelf: 'center',
  },
  // One soft rounded box, a little lifted like the floating tab bar.
  field: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'flex-end',
    minHeight: 46,
    borderRadius: corner(23),
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: `${colors.borderStrong}77`,
    paddingHorizontal: 3,
    ...lift,
  },
  // Around the words: the room above and below them, which never scrolls away.
  inputWrap: {
    flex: 1,
    // A browser's text box keeps a width of its own unless told it may shrink,
    // which pushed the mic off the edge of the smallest phones.
    minWidth: 0,
    minHeight: 44,
    justifyContent: 'center',
    paddingVertical: Platform.OS === 'ios' ? 11 : 10,
    paddingLeft: 4,
  },
  input: {
    minWidth: 0,
    maxHeight: INPUT_MAX_H + (Platform.OS === 'ios' ? 4 : 0),
    paddingHorizontal: 4,
    paddingTop: Platform.OS === 'ios' ? 2 : 0,
    paddingBottom: Platform.OS === 'ios' ? 2 : 0,
    color: colors.text,
    ...typography.body,
    fontSize: 16,
    ...(Platform.OS === 'web' ? ({ outlineStyle: 'none', resize: 'none', lineHeight: INPUT_LINE } as object) : null),
  },
  // The mic and the Send arrow share one spot at the end of the box.
  endSlot: { width: 40, height: 44, alignItems: 'center', justifyContent: 'center' },
  endLayer: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  // Holding the mic: it sits in a brand circle a little larger than Send.
  holdDisc: { position: 'absolute', width: 40, height: 40, borderRadius: 20, overflow: 'hidden', backgroundColor: colors.brand },
  sendWaiting: { position: 'absolute', left: -1, right: -1, top: -1, bottom: -1, borderRadius: radius.pill, backgroundColor: colors.surfaceAlt, alignItems: 'center', justifyContent: 'center' },
  sendCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.brand,
    alignItems: 'center',
    justifyContent: 'center',
    ...brandShadow,
  },
  // On a dark court the button's own colour as a shadow reads as a glow; the page's own dark shade just lifts it.
  sendCircleDark: { ...brandShadow },
  recording: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, height: 44, paddingRight: 14, overflow: 'hidden' },
  recLead: { width: 10 },
  recDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.danger },
  recText: { ...typography.body, ...font('600'), color: colors.text, fontVariant: ['tabular-nums'] },
  // On the page's own color, so it reads over the messages it lies on.
  recHintSpot: { position: 'absolute', right: 52, bottom: '100%', marginBottom: 1, pointerEvents: 'none' },
  recHint: { flexDirection: 'row', alignItems: 'center', gap: 2, paddingLeft: 8, paddingRight: 12, paddingVertical: 3, borderRadius: radius.pill, backgroundColor: colors.bg },
  recHintText: { ...typography.small, color: colors.textMuted },
  // The emoji keyboard, laid over the room under the bar.
  emojiLayer: { position: 'absolute', left: 0, right: 0, bottom: 0 },
});

/** A GIF in the chat: a double tap leaves your reaction, a hold opens the menu, as on any message. */
function GifMessage({ label, onReact, onHold, children }: { label: string; onReact?: () => void; onHold: () => void; children: React.ReactNode }) {
  const tap = useDoubleTap(() => onReact?.());
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityHint="Hold for more" onPress={tap} onLongPress={onHold} delayLongPress={320}>{children}</Pressable>;
}
