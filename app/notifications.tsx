import { PRESS_DIM, PRESS_SHRINK } from '@/theme/press';
import { LESS_AI, LESS_AI_ROUND2 } from '@/theme/look';
import Animated, { Easing, FadeOut, LayoutAnimationConfig, LinearTransition } from 'react-native-reanimated';
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Platform, Pressable, StyleSheet, Text, View, useWindowDimensions, type StyleProp, type TextStyle } from 'react-native';
import { show as showToast } from '@/lib/toast';
import { requestSection } from '@/features/navigation/swipeOrder';
import { goToTab } from '@/features/navigation/startTab';
import { goBack, useStillInFront } from '@/lib/goBack';
import Ionicons from '@expo/vector-icons/Ionicons';

import { Press } from '@/components/Press';
import { Avatar, Button, EmptyState, Screen } from '@/components/ui';
import { reduceMotionNow } from '@/lib/useReducedMotion';
import { FaceLink } from '@/components/FaceLink';
import { FollowPill } from '@/components/FollowPill';
import { TileCover } from '@/components/TileCover';
import { BrandMark } from '@/components/BrandMark';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { dayThen, duration, relativeTime, tightTimes } from '@/lib/format';
import { fromWho, shortDay } from '@/features/activity/format';
import { allTennis, foundBursts, foundLine, foundTitle } from '@/features/activity/found';
import { tagState, yourResult } from '@/features/activity/sessionTags';
import { PracticeAsk } from '@/features/teamPractice/PracticeAsk';
import { useTeamPractices } from '@/features/teamPractice/useTeamPractices';
import { practiceKey, practiceWaits } from '@/features/teamPractice/words';
import { FIRST_NOTES } from '@/data/remote';
import { AppStateLater, useApp } from '@/store/AppContext';
import { useIsFocused } from '@/lib/useIsFocused';
import { confirmUnfollow } from '@/lib/confirm';
import { tileCropLayer } from '@/lib/crop';
import type { DetectedActivity, MediaCrop, Notification, NotificationKind, Post, PostKind, User } from '@/data/types';
import { isTennisActivity } from '@/features/activity/workouts';
import { isOwnAutoPostOf, seenByLine, shownTo, unsureWaiting } from '@/features/activity/autoLogSharing';
import { fitbitTipAfterYes } from '@/features/activity/watchTip';
import { useTrackerHelp } from '@/features/activity/trackerHelp';
import { TextScale, colors, radius, spacing, surfaceColorFor, typography, buttonShape } from '@/theme';
import { CourtGlyph } from '@/components/map/CourtGlyph';
import { useToday } from '@/components/tennis/month/useDays';
import { localDay } from '@/features/practice/stats';
import Svg, { Line, Rect } from 'react-native-svg';
import { HitGlyph } from '@/components/HitGlyph';
import { isSupabaseConfigured } from '@/lib/supabase';
import { isDesktopBrowser } from '@/lib/browserDevice';
import { notKnownAdult } from '@/features/players/age';
import { useWelcomeNote } from '@/features/welcome/welcomeNote';
import { useMapLead } from '@/features/tour/mapLead';
import { FRIENDS_LINE } from '@/features/invite/friendsWords';
import { reasonFromLabel } from '@/features/moderation/reasons';
import { openRules } from '@/features/moderation/RemovedNote';
import { useInstantsOn, withoutInstantRows } from '@/features/stories/instantsSwitch';
import { lastWords } from '@/features/notifications/lastWord';
import { useArrived } from '@/lib/useArrived';
import { useGoes } from '@/lib/useGoes';
import { useStillLoading } from '@/lib/useStillLoading';
import { toastForJoin } from '@/features/groups/GroupInvitesSection';
import { goTo } from '@/features/notifications/goTo';
import { held } from '@/features/notifications/held';
import { isCommentLike, isInstantUp, popUp, whereRow, type Facts } from '@/features/notifications/whereTo';
import { GroupTile } from '@/features/groups/GroupTile';
import { INVITE_LINE, isSpecial, specialRank } from '@/features/notifications/special';
import { SpecialTint } from '@/components/SpecialTint';
import { useAlertsLook } from '@/features/inspo/alerts';
import { pickPhotosFor } from '@/features/posts/addPhotos';
import { canAddPhotos, hasMedia } from '@/features/posts/postMedia';
import { shownName } from '@/features/people/shownName';
import { useDiscoverPeople } from '@/features/people/discoverPeople';
import { mapPeopleOn } from '@/features/players/mapPeople';

/**
 * One row per thing that happened to you, the way Instagram does it.
 *
 * A like you have not seen yet gets its own row, so each new one is noticed.
 * Once seen, likes on the same thing fold into one line — "Sam, Alex and 12
 * others liked your clip" — and so do comments and the rest. Rows sit under
 * New, Today, This week, This month and Earlier. Opening the screen marks
 * everything read, but a row that was unread keeps its tint until you leave,
 * so you can still see what was new.
 */

// 'hit' is the app's own hit mark (HitGlyph), the one the map, the hit cards and Settings use.
const ICON: Record<NotificationKind, { name: keyof typeof Ionicons.glyphMap | 'hit'; tint: keyof typeof colors }> = {
  like: { name: 'heart', tint: 'danger' },
  comment: { name: 'chatbubble', tint: 'info' },
  'comment-reply': { name: 'chatbubble-ellipses', tint: 'info' },
  answer: { name: 'chatbubbles', tint: 'info' },
  'coach-reply': { name: 'shield-checkmark', tint: 'brand' },
  helpful: { name: 'ribbon', tint: 'warning' },
  share: { name: 'arrow-redo', tint: 'court' },
  follow: { name: 'person-add', tint: 'brand' },
  tag: { name: 'pricetag', tint: 'court' },
  'follow-request': { name: 'lock-closed', tint: 'brand' },
  'follow-accepted': { name: 'checkmark-done', tint: 'success' },
  posted: { name: 'checkmark', tint: 'success' },
  'coach-application': { name: 'ribbon', tint: 'brand' },
  report: { name: 'flag', tint: 'warning' },
  removed: { name: 'eye-off', tint: 'danger' },
  // How an ask for a review went, and (admins) a new ask: "look again".
  review: { name: 'refresh', tint: 'brand' },
  'review-request': { name: 'refresh', tint: 'warning' },
  booking: { name: 'calendar', tint: 'brand' },
  'coach-answer': { name: 'shield-checkmark', tint: 'brand' },
  refund: { name: 'return-down-back', tint: 'success' },
  upvote: { name: 'arrow-up', tint: 'brand' },
  'upvote-reply': { name: 'arrow-up', tint: 'brand' },
  milestone: { name: 'flame', tint: 'warning' },
  joined: { name: 'hand-right', tint: 'court' },
  'hit-join': { name: 'hit', tint: 'brand' },
  'hit-match': { name: 'hit', tint: 'brand' },
  'hit-invite': { name: 'hit', tint: 'brand' },
  // A hit you were in, called off; someone in yours who can't make it (migration 151).
  'hit-called-off': { name: 'close', tint: 'danger' },
  'hit-left': { name: 'person-remove', tint: 'warning' },
  'hit-changed': { name: 'pencil', tint: 'brand' },
  // The outline: filled, the dial closes up at badge size.
  activity: { name: 'stopwatch-outline', tint: 'court' },
  'map-friend-hit': { name: 'hit', tint: 'brand' },
  // A friend playing at a court (migration 208): the map's pin.
  'friend-court': { name: 'location', tint: 'brand' },
  'map-new-hit': { name: 'navigate', tint: 'brand' },
  'map-new-player': { name: 'location', tint: 'court' },
  // The court's own heart: the one you tapped to follow it.
  'court-activity': { name: 'heart', tint: 'court' },
  'session-tag': { name: 'pricetag', tint: 'court' },
  // Your week on court (migration 130): the recap's bars.
  'weekly-recap': { name: 'stats-chart', tint: 'brand' },
  // Your group's week (migration 275).
  'group-recap': { name: 'people', tint: 'brand' },
  // Invited to a group (migration 181): the groups mark.
  'group-invite': { name: 'people', tint: 'brand' },
  // Referral claims (migration 263): someone says they brought you; they were confirmed; an affiliate flagged.
  'referral-claim': { name: 'person-add', tint: 'brand' },
  'referral-accepted': { name: 'checkmark-circle', tint: 'brand' },
  'referral-flag': { name: 'flag', tint: 'danger' },
};
// The hit mark fills the badge's inside (19 less its 2pt rim on each side), drawn bold for that size.
const HIT_BADGE = 14;

const VERB: Record<NotificationKind, string> = {
  like: 'liked your post',
  comment: 'commented on your post',
  'comment-reply': 'replied to your comment',
  answer: 'answered your question',
  'coach-reply': 'replied to your question',
  helpful: 'found your reply helpful',
  share: 'shared your post',
  follow: 'started following you',
  tag: 'tagged you in a post',
  'follow-request': 'asked to follow you',
  'follow-accepted': 'accepted your follow request',
  posted: 'is live',
  'coach-application': 'updated your coach application',
  report: 'sent a report',
  // The words come from the row's preview (migration 108); see verbFor.
  removed: 'removed something of yours',
  // The words come from the row's preview (migration 20261006000139); see verbFor.
  review: 'looked again at something of yours',
  'review-request': 'asked for a review',
  booking: 'booked you',
  'coach-answer': 'answered your booking',
  refund: 'refunded a booking',
  upvote: 'upvoted your thread',
  'upvote-reply': 'upvoted your reply',
  milestone: 'just passed',
  // Their town, never how near (Oct 27 audit #8): the row's preview is the town on their profile.
  joined: 'just joined CourtSide in your town',
  'hit-join': 'is in for your hit',
  'hit-match': 'is also looking for a hit',
  'hit-invite': 'invited you to hit',
  // When and where (or when, and the room now) come from the row's preview, on the line under it.
  'hit-called-off': 'called off the hit',
  'hit-left': 'can’t make it',
  'hit-changed': 'changed the hit',
  activity: LESS_AI ? '' : 'Tap to log it.',
  'map-friend-hit': 'is up for a hit today',
  // The court's name comes from the row's preview; see verbFor.
  'friend-court': 'is playing at a court',
  'map-new-hit': 'posted an open hit near you',
  // Never how near (Oct 27 audit #8); the owner's word for the button (Oct 28: "Up to hit").
  'map-new-player': 'is new to CourtSide and up to hit',
  'court-activity': 'posted at a court you follow',
  // "in a match" or "in a practice" comes from the row's preview (migration 62); see verbFor.
  'session-tag': 'tagged you in a session',
  // The whole line comes from the row's preview (migration 130); see verbFor.
  'weekly-recap': 'is ready',
  // Its line is the row's preview (migration 275), under the group's name.
  'group-recap': '',
  // The group's name comes from the row's preview; see verbFor.
  'group-invite': 'invited you to a group',
  'referral-claim': 'says they invited you to CourtSide. Did they?',
  'referral-accepted': 'confirmed you invited them. They count for you.',
  'referral-flag': 'has had 5 people say they didn’t invite them',
};

interface Group {
  key: string;
  section: string;
  kind: NotificationKind;
  targetId: string;
  targetKind: Notification['targetKind'];
  actorIds: string[];
  createdAt: string;
  preview?: string;
  unread: boolean;
  /** Likes on a comment of yours, not on the post (or Instant) it is under. */
  onComment?: boolean;
  /**
   * More than three workouts found in one go (a watch or a strap catching
   * up): one row for them all, "4 workouts found. Tap to log.", opening
   * their list (features/activity/found). Each workout once, newest first.
   */
  found?: { activityIds: string[]; previews: (string | undefined)[] };
}

/**
 * The server's notice for something of yours taken down (migration 108),
 * "Your clip was removed for breaking CourtSide's rules: Violence or
 * weapons.", in its two parts: what it was, and the reason (none for
 * "something else").
 */
function removedNotice(preview: string | undefined): { thing: string; reason?: string } {
  const m = /^Your (.+?) was removed for breaking CourtSide.s rules(?:: (.+?))?\.?$/.exec((preview ?? '').trim());
  return m ? { thing: m[1], reason: m[2] } : { thing: 'post' };
}

/**
 * The server's notice about an ask for a review (migration
 * 20261006000139): "Your post was restored." or "We looked again and your
 * clip stays removed: Spam or scams.", in its parts.
 */
function reviewNotice(preview: string | undefined): { restored: boolean; thing: string; reason?: string } {
  const words = (preview ?? '').trim();
  const back = /^Your (.+?) was restored\.?$/.exec(words);
  if (back) return { restored: true, thing: back[1] };
  const kept = /^We looked again and your (.+?) stays removed(?:: (.+?))?\.?$/.exec(words);
  return kept ? { restored: false, thing: kept[1], reason: kept[2] } : { restored: false, thing: 'post' };
}

/** An admin's notice of a new ask: "@sam wants their post looked at again.", as who and what. */
function reviewAsk(preview: string | undefined): { who: string; thing: string } {
  const m = /^(.+?) wants their (.+?) looked at again\.?$/.exec((preview ?? '').trim());
  return m ? { who: m[1], thing: m[2] } : { who: 'Someone', thing: 'post' };
}

/** The kinds whose words hold a hit's day and time. */
const SAYS_WHEN: NotificationKind[] = ['hit-called-off', 'hit-left', 'hit-changed', 'hit-match', 'hit-invite', 'court-activity', 'map-new-hit'];
/**
 * The server says when a hit is the way a sentence does ("today at 8:00 AM ·
 * Alder Park", hit_when), for the phone alert, where it follows the verb. On
 * its own line under the verb here, it starts with a capital. "today" and
 * "tomorrow" are as of `at`, when it was said.
 */
function hitWords(kind: NotificationKind, preview: string | undefined, at: string): string | undefined {
  if (!preview || !SAYS_WHEN.includes(kind)) return preview;
  const words = dayThen(preview, at);
  return tightTimes(words.charAt(0).toUpperCase() + words.slice(1));
}

/** Which heading a row sits under: new ones first, then by how long ago. */
function sectionFor(unread: boolean, at: string): string {
  if (unread) return 'New';
  const now = new Date();
  const then = new Date(at);
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  if (then.getTime() >= startOfToday) return 'Today';
  const days = (now.getTime() - then.getTime()) / 86_400_000;
  if (days < 7) return 'This week';
  if (days < 31) return 'This month';
  return 'Earlier';
}
const SECTIONS = ['New', 'Today', 'This week', 'This month', 'Earlier'];
/** How many of your group's faces sit on its week's row. */
const CREW_FACES = 4;
/** Rows drawn with the page, a screenful and a half; the rest once it has slid in (see useArrived). */
const FIRST_ROWS = 18;
/** Of those, the ones in the page's first go on the website (useGoes; a phone, which slides the whole page in, opens with the screen full), and the least room a row can take, for how many fill the screen. */
const ROWS_AT_ONCE = 3;
const SHORTEST_ROW = 64;

/**
 * The server writes a session's length the long way ("1 hr 24 min · from
 * your WHOOP", migration 58, also the lock-screen alert's words); the row
 * says it the way the rest of the app does now ("1h 24m · from your WHOOP",
 * "32 min" under an hour, as Your sessions and Past workouts say it).
 * Since migration 107 the length can come after a workout's name or a day
 * ("Run · 32 min · …", "Tue · 1 hr 24 min · …"), so it is found anywhere.
 */
function shortLength(preview: string): string {
  return preview
    .replace(/\b(\d+) hr (\d+) min\b/, '$1h $2m')
    .replace(/\b(\d+) hr\b/, '$1h');
}

/**
 * A logged session's row with Add photo (or its photo) at its right, in two short lines (Dec 18, owner: "think the ui
 * or box sizing something seems off"): "Tennis logged · 1h 2m", then "Apple Watch · Dec 16" in grey. Who can see it is
 * left to its post: this page is yours alone.
 */
function sessionPhotoWords(a: DetectedActivity, posted: boolean): { who: string; verb: string; preview: string } {
  const m = Math.max(1, Math.round(a.minutes));
  const length = m < 60 ? `${m} min` : `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ''}`;
  return { who: `${a.sport === 'tennis' || !a.sport ? 'Tennis' : 'Activity'} ${posted ? 'posted' : 'logged'}`, verb: `· ${length}`, preview: fromWho(a).replace(/^your /, '') };
}

/**
 * "Tennis detected." or "Activity detected." (owner, Oct 5) for a row about a
 * session a tracker picked up. The session itself says, when the app holds it;
 * otherwise the row's own words do: a workout's start with its name ("Run ·
 * 32 min · …", migration 107), tennis's with its length or a weekday.
 */
function detectedWho(preview: string | undefined, sport: string | undefined): string {
  if (sport) return sport === 'tennis' ? 'Tennis detected.' : 'Activity detected.';
  const first = (preview ?? '').split(' · ')[0]?.trim() ?? '';
  if (!first || /^\d/.test(first) || /^(Mon|Tue|Wed|Thu|Fri|Sat|Sun)$/.test(first)) return 'Tennis detected.';
  return 'Activity detected.';
}

/**
 * A tracker's session the app holds, by how it stands now: logged ("Activity
 * logged." and "Tap to post it."), hidden ("Activity detected." and "You hid
 * it.") or gone from the tracker, which open Past workouts, where the hidden
 * ones are kept (whereTo). The heading keeps the owner's words (Oct 5): "Tennis" or
 * "Activity", never the workout's own name, which the line under it already
 * gives ("Run · 32 min · …"), so it is said once. Undefined while it is still
 * waiting, or not held here: the row reads as the alert did.
 */
function activityNow(a: DetectedActivity | undefined, auto = false, seen = 'Only you can see it', posted = false): { who: string; verb: string } | undefined {
  if (!a) return undefined;
  const what = isTennisActivity(a) ? 'Tennis' : 'Activity';
  // Posted by you since (the tap already opens that post, whereTo's workout()): never "Tap to post it" under "Your post is live".
  if (a.status === 'logged' && posted) return { who: `${what} posted.`, verb: 'Tap to see it.' };
  // Logged for you by the server (migration 185), seen by whoever you chose (migration 193): the tap opens its post page.
  if (a.status === 'logged' && auto) return { who: 'Tennis logged.', verb: `${seen}. Tap to add a photo or the score.` };
  if (a.status === 'logged') return { who: `${what} logged.`, verb: 'Tap to post it.' };
  // The tracker only said "Sport" (Fitbit, migration 185).
  if (a.status === 'new' && a.unsure) return { who: 'Was this tennis?', verb: LESS_AI ? '' : 'Tap to log it.' };
  if (a.status === 'dismissed') return { who: `${what} detected.`, verb: 'You hid it.' };
  if (a.status === 'withdrawn') return { who: `${what} detected.`, verb: 'No longer on your tracker.' };
  return undefined;
}

/** "6h" from the weekly recap's line ("Your week on court 6h 15m, 4 sessions…"); null when it gives no hours. */
function recapHours(preview: string | undefined | null): string | null {
  const m = preview?.match(/(\d+)h\b/) ?? preview?.match(/(\d+)\s?m(?:in)?\b/);
  if (!m) return null;
  return m[0].includes('h') ? `${m[1]}h` : `${m[1]}m`;
}

/**
 * Measures, out of sight and out of a screen reader's reach, whether a row's preview with its time after it ("… · 8h")
 * still fits in the preview's `lines`: drawn once clamped and once whole, at the preview's own width, style and text
 * size. When the whole is taller, the time would be cut off with the last words (`onFit(false)`).
 */
function FitsWithTime({ words, after, lines, style, onFit }: { words: string; after: string; lines: number; style: StyleProp<TextStyle>; onFit: (fits: boolean) => void }) {
  const [h, setH] = useState<{ clamped?: number; whole?: number }>({});
  const latest = useRef(onFit);
  latest.current = onFit;
  useEffect(() => {
    if (h.clamped === undefined || h.whole === undefined) return;
    latest.current(h.whole <= h.clamped + 1);
  }, [h.clamped, h.whole]);
  return (
    <View pointerEvents="none" aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={fitStyles.probe}>
      <Text maxFontSizeMultiplier={TextScale.BODY} style={[style, fitStyles.text]} numberOfLines={lines} onLayout={(e) => { const v = Math.round(e.nativeEvent.layout.height); setH((was) => (was.clamped === v ? was : { ...was, clamped: v })); }}>{words}{after}</Text>
      <Text maxFontSizeMultiplier={TextScale.BODY} style={[style, fitStyles.text]} onLayout={(e) => { const v = Math.round(e.nativeEvent.layout.height); setH((was) => (was.whole === v ? was : { ...was, whole: v })); }}>{words}{after}</Text>
    </View>
  );
}

const fitStyles = StyleSheet.create({
  // No room of its own and nothing drawn: it only lays the words out at the preview's width.
  probe: { position: 'absolute', left: 0, right: 0, top: 0, height: 0, overflow: 'hidden', opacity: 0 },
  text: { flexShrink: 0 },
});

/**
 * Under a page opened from here, the list keeps up as background work, as the tabs do (AppStateLater): what that page
 * loads used to redraw every row here while it slid in. On top again, it reads the app as it is. The page is one lasting
 * element, so being covered or uncovered does not itself redraw it.
 */
export default function Notifications() {
  const focused = useIsFocused();
  return (
    <>
      <SeenWhileOpen on={focused} />
      <AppStateLater hidden={!focused}>{BODY}</AppStateLater>
    </>
  );
}
const BODY = <NotificationsBody />;

/** A new row this long on the open page has been seen. */
const SEEN_MS = 1500;

/**
 * A row that comes in while the page is open (a like as you read it, or one from while you were in another app) is seen on
 * it, like those that were there as it opened: read after a moment, its tint kept until you leave (newWhileOpen). It used
 * to stay unread, the bell with it, until the page was opened again (sweep Dec 29). Never while another page covers this
 * one, or the app or its browser tab is away. A part of its own, so no row is drawn again for it.
 */
function SeenWhileOpen({ on }: { on: boolean }) {
  const { notifications, currentUserId, actions } = useApp();
  const unread = notifications.reduce((n, row) => n + (!row.read && row.userId === currentUserId ? 1 : 0), 0);
  const [here, setHere] = useState(() => AppState.currentState !== 'background');
  useEffect(() => {
    const heard = AppState.addEventListener('change', (state) => setHere(state === 'active'));
    return () => heard.remove();
  }, []);
  useEffect(() => {
    if (!on || !here || !unread) return undefined;
    const t = setTimeout(() => actions.markNotificationsRead(), SEEN_MS);
    return () => clearTimeout(t);
  }, [on, here, unread, actions]);
  return null;
}

function NotificationsBody() {
  const styles = useThemedStyles(styleDefinitions);
  // Join, Accept and Log it at the right of the alert, with a small x (features/inspo/alerts; 'off' is today).
  const onRow = useAlertsLook();
  const { notifications, users, posts, stories, comments, hitRequests, conversations, questions, currentUserId, currentUser, followRequests, followingIds, followedCourts, sessionTags, detectedActivities, feedGroups, feedGroupsOn, feedGroupInvites, actions, blockedIds, sessions, autoLogSharing, ready } = useApp();
  // Tracker sessions the server logged for you (migration 185), by the tracker session's id.
  const autoLogged = useMemo(() => new Set(sessions.filter((x) => x.autoLogged && x.activityId).map((x) => x.activityId!)), [sessions]);
  // Held back by the server until you choose (Post.autoHeld, migration 193), by the tracker session's id.
  const autoHeld = useMemo(() => new Set(posts.filter((p) => p.autoHeld && isOwnAutoPostOf(p, currentUserId, p.session?.activityId)).map((p) => p.session!.activityId!)), [posts, currentUserId]);
  // Tracker sessions you have posted yourself (not the server's own post of one that logged itself), by the tracker
  // session's id and by the session's id: the same test as the tap's (whereTo's workout()).
  const postedOf = useMemo(() => {
    const ids = new Set<string>();
    for (const p of posts) {
      if (p.authorId !== currentUserId || p.autoLogged || !p.session) continue;
      if (p.session.activityId) ids.add(`a:${p.session.activityId}`);
      if (p.session.sessionId) ids.add(`s:${p.session.sessionId}`);
    }
    return ids;
  }, [posts, currentUserId]);
  const nowOf = (a: DetectedActivity | undefined) => activityNow(a, !!a && autoLogged.has(a.id), a ? seenByLine(shownTo(autoLogSharing, a.source, currentUser, autoHeld.has(a.id))) : undefined,
    !!a && (postedOf.has(`a:${a.id}`) || (!!a.sessionId && postedOf.has(`s:${a.sessionId}`))));
  // "Add photo" at the right of a session your watch logged (Dec 18, owner: "if a session is auto logged you'll get a
  // notification and the right side there will be a button to say ad picture"): the row the server filed for that session
  // (migration 185's "Tennis logged", the same event as its phone alert; nothing new is filed), so one row a session. Its
  // post: yours of it if you posted it since, else the one it logged itself. Once it has a photo, that photo sits there
  // instead, as a post's picture does on its rows. Gone for a session not logged, or not held here.
  const sessionPhotoOf = (a: DetectedActivity | undefined): { post?: Post; auto: boolean } | undefined => {
    if (!a || a.status !== 'logged' || a.userId !== currentUserId) return undefined;
    const auto = autoLogged.has(a.id);
    const own = posts.filter((p) => p.authorId === currentUserId && !p.removed && !!p.session
      && (p.session.activityId === a.id || (!!a.sessionId && p.session.sessionId === a.sessionId)));
    const post = own.find((p) => !p.autoLogged) ?? own.find((p) => p.autoLogged);
    return post || auto ? { post, auto } : undefined;
  };
  const [photoBusy, setPhotoBusy] = useState<string | null>(null);
  const addPhoto = (key: string, a: DetectedActivity, post: Post | undefined) => {
    if (photoBusy) return;
    if (post) pickPhotosFor(post, { sessions, activities: detectedActivities }, (on) => setPhotoBusy(on ? key : null));
    // Its post not here (yet): its New post page, the picker opening by itself, as the post's own way goes.
    else goTo(`/compose?activity=${encodeURIComponent(a.id)}&photo=1`);
  };
  // Fitbit's "Sport" sessions still asking "Was this tennis?" (migration 193): one tap logs them all.
  const unsure = useMemo(() => unsureWaiting(detectedActivities.filter((a) => a.userId === currentUserId)), [detectedActivities, currentUserId]);
  const [unsureBusy, setUnsureBusy] = useState(false);
  // A tracker reminder (features/activity/trackerHelp): nothing connected, Apple Health with no workouts, or a tracker
  // that stopped sending sessions. One at a time, on two days at most; counted once it is on screen here.
  const tracker = useTrackerHelp();
  const trackerKey = tracker.help?.key;
  const { noteShown: noteTrackerShown } = tracker;
  useEffect(() => { if (trackerKey) noteTrackerShown(); }, [trackerKey, noteTrackerShown]);
  // (Nothing while its Yes is being saved: on the iPhone a button switched off lets a second quick tap through to its row.)
  const openUnsure = () => { if (!unsureBusy) goTo(whereRow({ kind: 'activity', targetId: unsure[0].id, targetKind: 'activity', found: unsure.length > 1 ? unsure.map((a) => a.id) : undefined }, held())); };
  const yesAll = async () => {
    if (unsureBusy) return;
    const fromFitbit = unsure.some((a) => a.source === 'fitbit');
    setUnsureBusy(true);
    const r = await actions.confirmUnsureTennis();
    setUnsureBusy(false);
    if (!r) { showToast({ title: 'Couldn’t log them', body: 'Try again in a moment.', icon: 'alert-circle-outline' }); return; }
    // After the first yes ever (on this phone), Fitbit's watch tip follows the note (approved Oct 27; watchTip). Not when
    // the note says Sport from the Fitbit logs itself as tennis from now on: the tip would read against it (review, Oct 28).
    const tip = fromFitbit && !r.learned ? fitbitTipAfterYes(currentUserId) : undefined;
    // Every one was already logged by hand: filed as that, nothing logged twice (migration 193).
    if (!r.logged) { showToast({ title: 'Already in Your sessions', body: r.learned ? 'From now on, Sport from your Fitbit logs itself as tennis.' : 'You logged these yourself.', icon: 'checkmark-circle-outline', href: popUp.sessionsLogged(), ...(tip ? { onClosed: tip } : {}) }); return; }
    showToast({
      title: r.logged === 1 ? 'Tennis logged' : `${r.logged} tennis sessions logged`,
      body: r.learned ? 'From now on, Sport from your Fitbit logs itself as tennis.' : 'In Your sessions.',
      icon: 'checkmark-circle-outline',
      href: popUp.sessionsLogged(),
      ...(tip ? { onClosed: tip } : {}),
    });
  };
  // Each person and post by id, once: every row looks its people and its post up several times, and
  // searching the whole list each time was slow to open (Oct 10, owner: "the buttons like the settings.
  // msg notifications, etc respond too slow"). The first of any id wins, as searching found it.
  const usersById = useMemo(() => {
    const byId = new Map<string, User>();
    for (const u of users) if (!byId.has(u.id)) byId.set(u.id, u);
    return byId;
  }, [users]);
  const postsById = useMemo(() => {
    const byId = new Map<string, Post>();
    for (const p of posts) if (!byId.has(p.id)) byId.set(p.id, p);
    return byId;
  }, [posts]);
  // CourtSide's own welcome, for a new player (welcomeNote): seen once this page opens, though its tint stays until you leave.
  const welcome = useWelcomeNote(currentUser);
  const [welcomeTint] = useState(welcome.unread);
  const { markSeen: markWelcomeSeen } = welcome;
  useEffect(() => { if (welcome.shown) markWelcomeSeen(); }, [welcome.shown]); // eslint-disable-line react-hooks/exhaustive-deps
  // The welcome's one next step: what the map page leads with right now (mapLead.ts).
  const mapLead = useMapLead();
  const findPlayers = () => { requestSection('/discuss', 'players'); goToTab('/discuss'); };
  // A teen's line is the same sentence as their friends card (friendsWords); the button is the
  // short verb, so that sentence fits on two lines beside it.
  const welcomeStep = currentUser && notKnownAdult(currentUser)
    ? { line: FRIENDS_LINE, label: 'Add friends', go: findPlayers }
    : mapLead === 'invite'
      ? { line: 'Bring the people you play with.', label: 'Invite', go: () => goTo('/invite') }
      : { line: 'See who plays in your town.', label: 'Find players', go: findPlayers };
  // "New hit at Alder Park" opens the map on that court: where it is comes from the courts you follow.
  const courtRows = notifications.some((n) => n.kind === 'court-activity');
  useEffect(() => { if (courtRows && followedCourts === null) void actions.loadFollowedCourts(); }, [courtRows, followedCourts, actions]);
  const narrow = useWindowDimensions().width < 360;
  // Your group's week says its name and shows its people, from your groups: asked for once when they are not here yet.
  const recapRows = notifications.some((n) => n.kind === 'group-recap');
  useEffect(() => { if (currentUserId && recapRows && feedGroupsOn === null) void actions.loadFeedGroups(); }, [currentUserId, recapRows, feedGroupsOn, actions]);
  // Its people this phone has not met yet, so their faces are there too.
  const recapPeople = feedGroups.filter((g) => notifications.some((n) => n.kind === 'group-recap' && n.targetId === g.id))
    .flatMap((g) => g.members.slice(0, CREW_FACES).map((m) => m.id)).filter((id) => !users.some((u) => u.id === id)).join();
  useEffect(() => { if (recapPeople) void actions.loadPeople(recapPeople.split(',')); }, [recapPeople, actions]);
  // Where a row takes you: the very thing it is about, worked out at the tap with what the app holds then
  // (features/notifications/whereTo, the same answer the phone's alerts and the pop-ups give; goTo opens it).
  // Nothing while the row's own answer is being saved, for the same reason as openUnsure: Accept tapped twice opened the tag.
  const { tappableFaces } = useDiscoverPeople();
  const open = (group: Group) => {
    if (answeringInvite?.id === group.targetId || answeringClaim?.id === group.targetId || (answering && answering.id === tagFor(group)?.id)) return;
    // Several friends playing at a court, while people are off the map: the list of all of them, not only the first
    // (discoverPeople's TAPPABLE_FACES). The same people the row names; one friend still opens their profile. Never the
    // court in the page's address (a website's address can be sent on, and with it where friends are): the row says it.
    if (tappableFaces && group.kind === 'friend-court' && group.actorIds.length > 1 && !mapPeopleOn) {
      goTo(`/people?ids=${encodeURIComponent(group.actorIds.join(','))}&title=${encodeURIComponent('Friends playing')}`);
      return;
    }
    // A comment of yours under a post the app doesn't hold: whose post it is came with its picture.
    const facts: Facts = held();
    const by = group.onComment && !facts.posts?.some((p) => p.id === group.targetId) ? thumbs[group.targetId]?.by : undefined;
    goTo(whereRow({
      kind: group.kind,
      targetId: group.targetId,
      targetKind: group.targetKind,
      actorId: group.actorIds[0],
      preview: group.preview,
      createdAt: group.createdAt,
      found: group.found?.activityIds,
    }, by ? { ...facts, posts: [...(facts.posts ?? []), { id: group.targetId, authorId: by, body: '' }] } : facts));
  };
  // A tag of you, for an alert about one: what it was, from your side, and whether you have answered.
  const tagFor = (group: Group) => (group.kind === 'session-tag' ? sessionTags.find((t) => t.taggedId === currentUserId && t.sessionId === group.targetId) : undefined);
  // Rows glide and fade only around a row you answer yourself (a follow request, a tag, a group invite). On the phone a glide
  // started by anything else (rows coming in or put together again, a refresh, the page covered or left mid-move)
  // could leave rows drawn over each other with a gap below them, and a row that went drawn on over its
  // replacement (owner, Nov 4: "Fix this"), so there rows simply take their new places. The website
  // glides once the page has slid in: before that, rows finding their own height as they are drawn (noteTimeFit) each
  // started a glide of their own, under the page's slide, and held the tap up (Dec 28).
  const arrived = useArrived();
  const [closing, setClosing] = useState(false);
  const closingEnd = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (closingEnd.current) clearTimeout(closingEnd.current); }, []);
  const glide = Platform.OS === 'web' ? arrived : closing;
  const takeAway = (go: () => void) => {
    if (Platform.OS === 'web') { go(); return; }
    // The rows are handed their glide with this draw; the row goes a frame later, once they have it.
    setClosing(true);
    requestAnimationFrame(go);
    if (closingEnd.current) clearTimeout(closingEnd.current);
    closingEnd.current = setTimeout(() => setClosing(false), 700);
  };
  // The same for an answer that waits on the server (a tag, a group invite): the glide is handed out a frame before
  // the answer goes, held while it is out, and ends 700 ms after it is back, so its row closes up as smoothly as today.
  const holdGlide = async () => {
    if (Platform.OS === 'web') return;
    if (closingEnd.current) clearTimeout(closingEnd.current);
    setClosing(true);
    await new Promise<void>((done) => requestAnimationFrame(() => done()));
  };
  const releaseGlide = () => {
    if (Platform.OS === 'web') return;
    if (closingEnd.current) clearTimeout(closingEnd.current);
    closingEnd.current = setTimeout(() => setClosing(false), 700);
  };
  // Which tag is being answered, and which way, so only that button spins.
  const [answering, setAnswering] = useState<{ id: string; accept: boolean } | null>(null);
  const answerTag = async (tagId: string, accept: boolean) => {
    if (answering) return;
    setAnswering({ id: tagId, accept });
    await holdGlide();
    const tag = sessionTags.find((t) => t.id === tagId);
    try {
      const asked = actions.respondSessionTag(tagId, accept);
      // Its row has its answer already (the action shows it at once): the next one can be tapped while this is sent.
      setAnswering(null);
      await asked;
      showToast(accept ? { title: 'Tag accepted', body: 'It’s in your sessions too.', icon: 'checkmark-circle-outline', href: tag ? popUp.tagAccepted(tag, true) : popUp.sessionsLogged() } : { title: 'Tag declined', body: 'Your name stays off their posts.', icon: 'close-circle-outline' });
    } catch (e) {
      showToast({ title: 'That didn’t go through', body: e instanceof Error ? e.message : undefined, icon: 'alert-circle-outline' });
    }
    releaseGlide();
  };
  // Join / Not now on an invite to a group, while it is still open (migration 181).
  const inviteFor = (group: Group) => (group.kind === 'group-invite' ? feedGroupInvites.find((i) => i.groupId === group.targetId) : undefined);
  const [answeringInvite, setAnsweringInvite] = useState<{ id: string; accept: boolean } | null>(null);
  const answerInvite = async (groupId: string, name: string, accept: boolean) => {
    if (answeringInvite) return;
    setAnsweringInvite({ id: groupId, accept });
    await holdGlide();
    const sent = actions.answerFeedGroupInvite(groupId, accept);
    // Not now is done on the tap; only Join waits for the server's word.
    if (!accept) setAnsweringInvite(null);
    const out = await sent;
    if (accept) setAnsweringInvite(null);
    releaseGlide();
    if (out.ok) toastForJoin(out.outcome, name, groupId);
    else showToast({ title: out.error, icon: out.word === 'group_limit' ? 'people-outline' : 'alert-circle-outline', long: out.word === 'group_limit' });
  };
  // (Migration 263) "Gabe says he invited you": Yes / No on the row while the claim is still open. How each claim
  // stands comes from the server when there is one to show; an answer here updates it at once.
  const hasClaims = notifications.some((n) => n.kind === 'referral-claim');
  const [claimStates, setClaimStates] = useState<Record<string, string>>({});
  // Asked once the rows are here and you are signed in; an answer from an earlier ask never wipes a newer one.
  const claimsAsked = useRef(0);
  useEffect(() => {
    if (!hasClaims || !currentUserId) return;
    const mine = ++claimsAsked.current;
    void actions.fetchReferralClaimsForMe().then((rows) => {
      if (mine !== claimsAsked.current) return;
      setClaimStates((m) => ({ ...Object.fromEntries(rows.map((r) => [r.id, r.status])), ...Object.fromEntries(Object.entries(m).filter(([, v]) => v !== 'pending')) }));
    });
  }, [hasClaims, currentUserId]); // eslint-disable-line react-hooks/exhaustive-deps
  const claimFor = (group: Group) => (group.kind === 'referral-claim' && claimStates[group.targetId] === 'pending' ? group.targetId : undefined);
  const [answeringClaim, setAnsweringClaim] = useState<{ id: string; accept: boolean } | null>(null);
  const answerClaim = async (claimId: string, name: string, yes: boolean) => {
    if (answeringClaim) return;
    setAnsweringClaim({ id: claimId, accept: yes });
    await holdGlide();
    const out = await actions.answerReferralClaim(claimId, yes);
    setAnsweringClaim(null);
    releaseGlide();
    if (out === 'offline') { showToast({ title: 'That didn’t go through', body: 'Check your connection and try again.', icon: 'alert-circle-outline' }); return; }
    setClaimStates((m) => ({ ...m, [claimId]: out === 'already' ? 'closed' : out === 'gone' ? 'closed' : out }));
    if (out === 'accepted') showToast({ title: `Saved: ${name} invited you`, body: 'They get the credit for bringing you.', icon: 'checkmark-circle-outline' });
    else if (out === 'declined') showToast({ title: 'Got it', body: `${name} can’t ask you again.`, icon: 'close-circle-outline' });
    else showToast({ title: 'Someone is already saved as who invited you', icon: 'information-circle-outline' });
  };

  // Someone is in for your hit: the hit's group chat, when it is here to open.
  const hitChatFor = (group: Group): string | undefined => {
    if (group.kind !== 'hit-join') return undefined;
    const chat = hitRequests.find((h) => h.id === group.targetId)?.conversationId;
    return chat && conversations.some((c) => c.id === chat) ? chat : undefined;
  };
  // "liked your clip", "liked your photo": the verb names what was liked, not just "post".
  const verbFor = (group: Group) => {
    // Several found at once: "Tap to log.", until none is waiting any more.
    if (group.found) {
      const statuses = group.found.activityIds.map((id) => detectedActivities.find((a) => a.id === id)?.status);
      if (statuses.every((st) => st === 'logged')) return 'All logged.';
      return statuses.every((st) => st === 'logged' || st === 'dismissed') ? 'Nothing left to log.' : 'Tap to log.';
    }
    // A private lesson (migration 290): its day and time are on the line under it.
    if (group.targetKind === 'lesson' && group.actorIds[0] === currentUserId) return 'is off';
    if (group.targetKind === 'lesson') return group.kind === 'booking' ? 'booked a lesson' : 'cancelled your lesson';
    if (group.kind === 'milestone') return `just passed ${group.preview ?? 'a milestone'}`;
    if (group.kind === 'referral-flag') return `has had ${group.preview || 5} people say they didn’t invite them`;
    if (group.kind === 'referral-claim') {
      const st = claimStates[group.targetId];
      if (st === 'accepted') return 'invited you to CourtSide';
      if (st === 'declined') return 'said they invited you. You said no.';
      if (st === 'closed') return 'said they invited you';
    }
    // From CourtSide: "removed your clip for breaking its rules"; the reason goes on the line under it.
    if (group.kind === 'removed') return `removed your ${removedNotice(group.preview).thing} for breaking its rules`;
    // From CourtSide: "restored your post", or "looked again: your clip stays removed".
    if (group.kind === 'review') {
      const r = reviewNotice(group.preview);
      return r.restored ? `restored your ${r.thing}` : `looked again: your ${r.thing} stays removed`;
    }
    if (group.kind === 'review-request') return `asked for a review of their ${reviewAsk(group.preview).thing}`;
    if (group.kind === 'session-tag') return `tagged you in a ${group.preview === 'match' ? 'match' : 'practice'}`;
    // "Mira invited you to Silver Lake sunrise" (the name is the row's preview).
    if (group.kind === 'group-invite') return group.preview ? `invited you to ${group.preview}` : VERB['group-invite'];
    // Up to hit is for one day, the row's own: once that is over (on your clock) they were, no longer "today" (sweep Dec 29).
    if (group.kind === 'map-friend-hit' && localDay(new Date(group.createdAt)) !== today) return 'was up for a hit';
    if (group.kind === 'map-new-player' && localDay(new Date(group.createdAt)) !== today) return 'is new to CourtSide';
    // "Robert is playing at Rowena Courts", "Robert and Sam are playing at …" (the court is the row's preview).
    if (group.kind === 'friend-court') return `${group.actorIds.length > 1 ? 'are' : 'is'} playing at ${group.preview ?? 'a court'}`;
    // A workout you have since logged (the tap opens the post for it), hidden or gone: no longer "Tap to log it".
    if (group.kind === 'activity') {
      const now = nowOf(detectedActivities.find((a) => a.id === group.targetId));
      if (now) return now.verb;
    }
    // "Your week on court 6h 15m, 4 sessions — up 2h. Best streak yet.": the server's line, as the phone alert said it.
    if (group.kind === 'weekly-recap') return (LESS_AI && group.preview ? group.preview.replace(/\.\s.*$/, '.') : group.preview)?.replace(' — ', ', ') ?? 'is ready';
    // Someone who joined through a link you shared (migration 68).
    if (group.kind === 'follow' && group.preview === INVITE_LINE) return 'joined CourtSide from your link';
    if (group.kind === 'follow-request' && group.preview === INVITE_LINE) return 'joined CourtSide from your link and asked to follow you';
    // A tag in a thread reply is a mention in a thread, not in a post.
    if (group.kind === 'tag' && group.targetKind === 'question') return 'mentioned you in a thread';
    // An answer in someone else's thread was a reply to your reply there, not to your question.
    if (group.kind === 'answer') {
      const thread = questions.find((q) => q.id === group.targetId);
      if (thread && thread.authorId !== currentUserId) return 'replied to your reply';
    }
    if (group.onComment) return 'liked your comment';
    // A kind this build does not know yet (a newer server) still reads as a sentence.
    if (group.kind !== 'like' && group.kind !== 'comment' && group.kind !== 'share') return VERB[group.kind] ?? 'updated';
    const act = group.kind === 'like' ? 'liked' : group.kind === 'comment' ? 'commented on' : 'shared';
    if (group.targetKind === 'hit') return `${act} your Instant`;
    if (group.targetKind === 'question') return `${act} your thread`;
    const post = postsById.get(group.targetId);
    // The post has gone, and nobody can say anymore whether it was yours or a comment of yours on it that was liked.
    if (group.kind === 'like' && !post && thumbs[group.targetId] === null) return 'liked something of yours';
    const thing = !post ? 'post' : post.kind === 'clip' ? 'clip' : post.videoUrl ? 'video' : post.imageUrl ? 'photo' : 'post';
    return `${act} your ${thing}`;
  };

  const { practices } = useTeamPractices();
  const asks = Array.isArray(practices) ? practices.filter((p) => practiceWaits(p)).slice(0, 3) : [];
  // Nothing from someone you blocked: their likes, follows and comments go with them.
  // Nothing about an Instant while Instants are hidden (features/stories/instantsSwitch): the row would open nothing.
  const instantsOn = useInstantsOn();
  // Someone in for your hit and then out of it: one row, their last word.
  const mine = useMemo(
    () => lastWords(withoutInstantRows(notifications.filter((n) => n.userId === currentUserId && !blockedIds.includes(n.actorId)), instantsOn)),
    [notifications, currentUserId, blockedIds, instantsOn],
  );
  // What the rows say, but not whether they are read: one can go, or change where it stands, with as many of them as before.
  const rowsSay = useMemo(() => mine.map((n) => `${n.id} ${n.kind} ${n.createdAt} ${n.preview ?? ''}`).join('\n'), [mine]);

  // Every row that was new while this page has been open keeps its tint until you leave, however
  // often the rows are put together again (more rows coming in, or your sessions loading after them).
  const newWhileOpen = useRef(new Set<string>());
  // A hit-match Message waits on a server check; a second tap meanwhile must not open the chat twice.
  const openingChat = useRef(false);
  const inFront = useStillInFront();
  for (const n of mine) if (!n.read) newWhileOpen.current.add(n.id);
  const fresh = (n: Notification) => !n.read || newWhileOpen.current.has(n.id);

  // (Answers on the row) A session your tracker found that is still waiting to be logged: its row carries Log it.
  // Fitbit's "Sport" ones ask "Was this tennis?" in their own row above, so not here.
  const logWaits = (a: DetectedActivity | undefined): a is DetectedActivity => !!a && a.status === 'new' && !a.unsure;
  // (Answers on the row) A row still waiting on your answer: an open invite to a group, a tag, a follow request, a session
  // to log. These lead the New section, so a yes is the first thing you see.
  const waitsOnYou = (g: Group): boolean => {
    if (g.kind === 'group-invite') return feedGroupInvites.some((i) => i.groupId === g.targetId);
    if (g.kind === 'referral-claim') return claimStates[g.targetId] === 'pending';
    if (g.kind === 'session-tag') return sessionTags.some((t) => t.taggedId === currentUserId && t.sessionId === g.targetId && t.status === 'pending' && !t.dropped);
    if (g.kind === 'follow-request') return followRequests.some((r) => r.fromId === g.actorIds[0] && r.toId === currentUserId);
    if (g.kind === 'activity' && !g.found) return logWaits(detectedActivities.find((a) => a.id === g.targetId));
    return false;
  };

  // The post each row is about, small on the right (asked for below), and who posted it.
  // null: asked, and the post is gone (deleted, or never there), so the row shows no picture. undefined: it could not be asked.
  const [thumbs, setThumbs] = useState<Record<string, { thumb?: string; kind: PostKind; crop?: MediaCrop; by?: string } | null | undefined>>({});
  // A like on a comment of yours is filed the way a like on the post is, only with the comment's words (whereTo's
  // likedComment). The two were one row, "Cat and 1 other liked your post" over the comment's words (sweep Dec 29).
  const commentLikes = useMemo(() => {
    const yours = comments.filter((c) => c.authorId === currentUserId);
    const postOf = (id: string) => { const post = postsById.get(id); const by = thumbs[id]?.by; return post ? [post] : by ? [{ id, authorId: by, body: '' }] : []; };
    return new Set(mine.filter((n) => n.kind === 'like' && isCommentLike(n, { currentUserId, posts: n.targetKind === 'post' ? postOf(n.targetId) : [], stories, comments: yours })).map((n) => n.id));
  }, [mine, comments, stories, postsById, thumbs, currentUserId]);
  const commentLikeIds = [...commentLikes].join();

  // Snapshot on first render so rows do not lose their tint as we mark them read.
  const today = useToday();
  const groups = useMemo<Group[]>(() => {
    const byTarget = new Map<string, Group>();
    // More than three workouts found in one go: one row for them all (features/activity/found).
    // Put together again once your sessions load: a copy of one folds into it, one WHOOP took back is left out.
    const bursts = foundBursts(mine, detectedActivities);
    const burstOf = new Map(bursts.flatMap((b) => b.rowIds.map((id) => [id, b] as const)));
    for (const n of [...mine].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    )) {
      const burst = burstOf.get(n.id);
      if (burst) {
        if (!byTarget.has(burst.key)) {
          const unread = burst.unread || burst.rowIds.some((id) => newWhileOpen.current.has(id));
          byTarget.set(burst.key, {
            key: burst.key,
            section: sectionFor(unread, burst.createdAt),
            kind: 'activity',
            targetId: burst.activityIds[0],
            targetKind: 'activity',
            actorIds: [n.actorId],
            createdAt: burst.createdAt,
            unread,
            found: { activityIds: burst.activityIds, previews: burst.previews },
          });
        }
        continue;
      }
      // Follows are one row per person, never bundled. A like not yet seen is
      // its own row too; once seen it folds in with the other likes on that thing.
      // The way Instagram's inbox reads: every comment, reply, mention and
      // answer is its own row, with its words; likes (and upvotes and views)
      // on one thing fold together, but only within the same day, so a post
      // still getting likes keeps turning up fresh.
      const day = new Date(n.createdAt).toDateString();
      const onComment = commentLikes.has(n.id);
      // (An upvote on your reply names the thread it is in: two replies of yours there are told apart by their words too.)
      const about = `${n.targetKind}:${n.targetId}${onComment || n.kind === 'upvote-reply' ? `:comment:${n.preview ?? ''}` : ''}`;
      const key = n.kind === 'follow' || n.kind === 'follow-request' || n.kind === 'follow-accepted'
        ? `${n.kind}:${n.actorId}`
        : n.kind === 'like' || n.kind === 'upvote' || n.kind === 'upvote-reply' || n.kind === 'share' || n.kind === 'helpful'
          ? (fresh(n) ? `${n.kind}-new:${about}:${day}` : `${n.kind}:${about}:${day}`)
          // Friends playing at one court that day: one row, "Robert and Sam are playing at …" (migration 208).
          : n.kind === 'friend-court'
            ? `${n.kind}:${n.targetId}:${day}`
            : `one:${n.id}`;
      const existing = byTarget.get(key);
      if (existing) {
        if (!existing.actorIds.includes(n.actorId)) existing.actorIds.push(n.actorId);
        existing.unread = existing.unread || fresh(n);
        continue;
      }
      byTarget.set(key, {
        key,
        section: sectionFor(fresh(n), n.createdAt),
        kind: n.kind,
        targetId: n.targetId,
        targetKind: n.targetKind,
        actorIds: [n.actorId],
        createdAt: n.createdAt,
        // The server's stand-in for an Instant with no caption; the row already says what it was.
        preview: n.preview === 'your hit' ? undefined : n.kind === 'activity' && n.preview ? shortLength(n.preview) : hitWords(n.kind, n.preview, n.createdAt),
        unread: fresh(n),
        ...(onComment ? { onComment } : {}),
      });
    }
    // Worked out once here, so a row you answer stays where it is.
    const waiting = onRow ? new Set([...byTarget.values()].filter((g) => g.section === 'New' && waitsOnYou(g)).map((g) => g.key)) : null;
    // New special ones (the soft tint) lead even those: they are few, and the page's best news.
    const special = (g: Group) => (g.section === 'New' ? specialRank(g.kind, g.preview) : 0);
    return [...byTarget.values()].sort((a, b) => SECTIONS.indexOf(a.section) - SECTIONS.indexOf(b.section)
      || special(b) - special(a)
      || (waiting ? Number(waiting.has(b.key)) - Number(waiting.has(a.key)) : 0)
      || Date.parse(b.createdAt) - Date.parse(a.createdAt));
    // Deliberately keyed on what the rows say only: re-grouping on every row marked read is
    // not needed (the tint is kept above either way). And on the day: "Today" is yesterday's after midnight. And on which
    // likes are on comments, known once their posts are here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rowsSay, followRequests.length, detectedActivities.length, onRow, today, commentLikeIds]);

  // The post each row is about, small on the right the way Instagram's inbox
  // shows it, so "liked your clip" says which clip. Posts the app hasn't
  // loaded (older ones) are asked for once, just their picture.
  useEffect(() => {
    const missing = [...new Set(groups.filter((g) => g.targetKind === 'post' && !postsById.has(g.targetId) && !(g.targetId in thumbs)).map((g) => g.targetId))];
    if (!missing.length) return;
    let on = true;
    void actions.loadPostThumbs(missing).then((found) => {
      if (on) setThumbs((t) => ({ ...t, ...Object.fromEntries(missing.map((id) => [id, found ? found[id] ?? null : undefined])) }));
    });
    return () => { on = false; };
  }, [groups, posts, actions]); // eslint-disable-line react-hooks/exhaustive-deps
  const thumbFor = (group: Group): { uri?: string; clip: boolean; words: boolean; seed: string; pending?: boolean; crop?: MediaCrop } | null => {
    const seed = group.targetId;
    if (group.targetKind === 'post') {
      const p = postsById.get(group.targetId);
      if (p) return { uri: p.thumbnailUrl ?? p.imageUrl, clip: p.kind === 'clip', words: p.kind === 'note' && !p.imageUrl && !p.videoUrl, seed, crop: p.crop };
      // Still being asked for: its slot is kept, plain, so the row's words don't rewrap when the picture lands (sweep, Nov 30).
      // (A demo build asks nothing: its answer is always none, so it keeps no slot.)
      if (isSupabaseConfigured && !(group.targetId in thumbs)) return { clip: false, words: false, seed, pending: true };
      const t = thumbs[group.targetId];
      return t ? { uri: t.thumb, clip: t.kind === 'clip', words: t.kind === 'note' && !t.thumb, seed, crop: t.crop } : null;
    }
    if (group.targetKind === 'hit') {
      const st = stories.find((x) => x.id === group.targetId);
      return st ? { uri: st.thumbnailUrl ?? st.imageUrl, clip: !!st.videoUrl, words: false, seed } : null;
    }
    return null;
  };

  // Anything that came in since the app last asked shows first (as new), then all of it counts as seen.
  // A slow connection never holds up the badge: after a moment it is all marked seen anyway, and again once the ask lands.
  // Opened by its address, it does the same again once the account is in (`coming`): before that there is nothing to mark.
  const coming = useStillLoading();
  useEffect(() => {
    // Nobody is in yet: asked for now, what comes in a moment later was marked as seen before this page had shown it.
    if (!ready) return undefined;
    const t = setTimeout(() => actions.markNotificationsRead(), 1500);
    void actions.catchUpNotifications().finally(() => { clearTimeout(t); actions.markNotificationsRead(); });
    return () => clearTimeout(t);
  }, [actions, coming, ready]);

  // Their real name; their @handle when they have none (Dec 15).
  const nameOf = (id: string) => { const u = usersById.get(id); return u ? shownName(u) : 'Someone'; };
  const photoOf = (id: string) => usersById.get(id)?.avatarUrl;
  // The face's colours, the same as on their profile and in every sheet they open.
  const seedOf = (id: string) => usersById.get(id)?.avatarSeed ?? id;
  // Whose profile a face opens: only someone this phone knows (a "Someone" face stays just a picture).
  const faceIdOf = (id: string | undefined) => (id && usersById.has(id) ? id : undefined);
  // The first screenful with the page, every row once it has slid in (`arrived`). The headings
  // still look one row back in `groups`: the rows drawn are always its first ones.
  // Rows whose preview and time no longer fit the preview's lines together (FitsWithTime): their time has its own line.
  const [cutTimes, setCutTimes] = useState<Record<string, boolean>>({});
  const noteTimeFit = (key: string, fits: boolean) => setCutTimes((was) => (!!was[key] === !fits ? was : { ...was, [key]: !fits }));
  const goes = useGoes();
  const { height: screenHeight } = useWindowDimensions();
  const shownGroups = arrived ? groups : groups.slice(0, goes || Platform.OS !== 'web' ? Math.min(FIRST_ROWS, Math.ceil(screenHeight / SHORTEST_ROW)) : ROWS_AT_ONCE);
  // The app opens with the newest FIRST_NOTES of the month: past those, older ones come a page a tap.
  const [olderEnded, setOlderEnded] = useState(false);
  const [olderBusy, setOlderBusy] = useState(false);
  // (A few of a full page can have gone since, a deleted comment's row, so just short of one still counts.)
  const olderLeft = !olderEnded && notifications.length >= FIRST_NOTES - 20;
  const showOlder = async () => {
    if (olderBusy) return;
    setOlderBusy(true);
    const more = await actions.loadOlderNotifications();
    setOlderBusy(false);
    if (more === null) showToast({ title: 'Couldn’t load older ones', body: 'Check your connection and try again.', icon: 'cloud-offline-outline' });
    else if (!more) setOlderEnded(true);
  };
  // A take-down's or a kept review's reason and thing, from the row's own words.
  const reasonOf = (group: Group) => (group.kind === 'removed' ? removedNotice(group.preview).reason : reviewNotice(group.preview).reason);
  const thingOf = (group: Group) => (group.kind === 'removed' ? removedNotice(group.preview).thing : reviewNotice(group.preview).thing);
  // Who asked for a review, by the handle in its words (an admin's row is filed "from" the admin).
  const askerOf = (group: Group) => {
    const handle = reviewAsk(group.preview).who.replace(/^@/, '').toLowerCase();
    return users.find((u) => u.handle.toLowerCase() === handle);
  };

  // (Answers on the row) The green answer at the right of a row, the same size whatever it says while it spins.
  const sideYes = (word: string, label: string, onPress: () => void, busy = false, dim = false, disabled = false) => (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ busy, disabled }} disabled={disabled} hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }} onPress={onPress} style={({ pressed }) => [styles.yesOn, pressed && styles.buttonPressed, dim && styles.answerDim]}>
      <Text maxFontSizeMultiplier={TextScale.TITLE} style={[styles.yesOnText, busy && styles.hidden]}>{word}</Text>
      {busy ? <View style={styles.spinOver}><ActivityIndicator size="small" color={colors.text} /></View> : null}
    </Pressable>
  );
  // Its small x: Not now, or Decline. 32 drawn, 44 to the finger.
  const sideNo = (label: string, onPress: () => void, busy = false, dim = false, disabled = false) => (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ busy, disabled }} disabled={disabled} hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }} onPress={onPress} style={({ pressed }) => [styles.noOn, (pressed || dim) && styles.answerDim]}>
      {busy ? <ActivityIndicator size="small" color={colors.textMuted} /> : <Ionicons name="close" size={20} color={colors.text} />}
    </Pressable>
  );

  return (
    <Screen title="Notifications" compactTitle onBack={() => goBack()} onRefresh={isDesktopBrowser() ? undefined : actions.refresh}>
      {welcome.shown && currentUser ? (
        // From CourtSide itself: who it is to, and one next step, the same one
        // the map leads with. A teen's friends (on Find Players, where their
        // friends card is; never the invite sheet's poster), the invite sheet
        // where nobody near an adult is on the map yet, else Find Players.
        // A tap anywhere on it does what its button does; a screen reader finds its words and that button, as before.
        <Pressable accessible={false} focusable={false} tabIndex={-1} onPress={welcomeStep.go} style={({ pressed }) => [styles.row, welcomeTint && styles.rowUnread, groups.length ? styles.welcomeGap : null, pressed && styles.rowPressed]}>
          <View style={[styles.brandFace, welcomeTint && styles.brandFaceOnTint]}><BrandMark size={24} /></View>
          <View style={styles.body}>
            <Text style={onRow ? styles.whoOn : styles.who}>Welcome, {currentUser.name.split(' ')[0]}.</Text>
            <Text maxFontSizeMultiplier={TextScale.BODY} style={onRow ? styles.previewOn : styles.preview} numberOfLines={3}>{welcomeStep.line}</Text>
          </View>
          {/* 32 drawn, 44 to the finger. */}
          <Press accessibilityRole="button" accessibilityLabel={welcomeStep.label} hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }} onPress={welcomeStep.go} style={styles.accept}>
            <Text style={styles.acceptText}>{welcomeStep.label}</Text>
          </Press>
        </Pressable>
      ) : null}
      {asks.map((p) => (
        // A practice its coach is waiting on (migration 289): here until it is answered, both answers on the row.
        <PracticeAsk key={practiceKey(p)} practice={p} group={feedGroups.find((g) => g.id === p.groupId)} />
      ))}
      {unsure.length && autoLogSharing !== undefined ? (
        // Fitbit files tennis as "Sport" (migration 185); a yes logs every one waiting, and after two yeses
        // its Sport sessions log themselves as tennis (migration 193; owner, Oct 27: "mutuals default auto log fitbit.").
        // Only once the database has 193 (its settings row says so), so the button never says "Couldn't".
        // A tap on the row itself opens what they are: the one session, or their list.
        <Pressable accessible={false} focusable={false} tabIndex={-1} onPress={openUnsure} style={({ pressed }) => [styles.row, styles.rowUnread, styles.welcomeGap, pressed && styles.rowPressed]}>
          <View style={[styles.brandFace, styles.brandFaceOnTint]}><BrandMark size={24} /></View>
          <View style={styles.body}>
            <Text style={onRow ? styles.whoOn : styles.who}>Was this tennis?</Text>
            <Text maxFontSizeMultiplier={TextScale.BODY} style={onRow ? styles.previewOn : styles.preview} numberOfLines={4}>{`${unsure.length === 1 ? '1 session' : `${unsure.length} sessions`} from your ${unsure.every((a) => a.source === 'fitbit') ? 'Fitbit' : 'tracker'}, filed as Sport.`}</Text>
          </View>
          <Press accessibilityRole="button" accessibilityLabel={unsure.length === 1 ? 'Yes, this was tennis' : `Yes, these ${unsure.length} were tennis`} accessibilityState={{ busy: unsureBusy }} disabled={unsureBusy} hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }} onPress={() => { void yesAll(); }} style={styles.accept}>
            {unsureBusy ? <ActivityIndicator size="small" color={colors.text} /> : <Text style={styles.acceptText}>{unsure.length === 1 ? 'Yes' : `Yes, all ${unsure.length}`}</Text>}
          </Press>
        </Pressable>
      ) : null}
      {tracker.help ? (
        // From CourtSide, as "Was this tennis?" above: what is missing, in a line, and the one way on, drawn as the
        // page's own Add photo; its x puts it away for good (never on an iPhone where the way on is Apple's Health sheet).
        <Pressable accessible={false} focusable={false} tabIndex={-1} onPress={tracker.act} style={({ pressed }) => [styles.row, styles.rowUnread, styles.welcomeGap, pressed && styles.rowPressed]}>
          <View style={[styles.brandFace, styles.brandFaceOnTint]}><BrandMark size={24} /></View>
          <View style={styles.body}>
            <Text style={onRow ? styles.whoOn : styles.who}>{tracker.help.title}</Text>
            <Text maxFontSizeMultiplier={TextScale.BODY} style={onRow ? styles.previewOn : styles.preview} numberOfLines={5}>{tracker.help.line}</Text>
          </View>
          <View testID="tracker-help-row" style={styles.sideOn}>
            {sideYes(tracker.help.button, `${tracker.help.button}. ${tracker.help.title}`, tracker.act, tracker.busy, false, tracker.busy)}
            {tracker.help.closable ? sideNo(`Not now, ${tracker.help.title}`, tracker.dismiss, false, false, tracker.busy) : null}
          </View>
        </Pressable>
      ) : null}
      {groups.length === 0 ? (
        <EmptyState
          icon="notifications-outline"
          title={welcome.shown ? 'Nothing else yet' : 'Nothing yet'}
          body="Likes, replies and shares on your posts land here. Following players is the quickest way to get some."
          // The welcome above already offers the way on.
          action={welcome.shown ? undefined : { label: 'Find players', onPress: () => { requestSection('/discuss', 'players'); goToTab('/discuss'); } }}
        />
      ) : (
        // The rows there on opening are simply there; one that goes (a request declined) fades out
        // and the rest close up smoothly (Oct 22 sweep). Only then on the phone (see takeAway).
        <LayoutAnimationConfig skipEntering>
        <View style={styles.list}>
          {shownGroups.flatMap((group, index) => {
            const icon = ICON[group.kind] ?? { name: 'notifications', tint: 'brand' };
            const [first, ...rest] = group.actorIds;
            // A tracker's session this row is about, when the app holds it (never for a row of several found at once).
            const activity = group.kind === 'activity' && !group.found ? detectedActivities.find((a) => a.id === group.targetId) : undefined;
            // A logged session's photo: Add photo while it has none, then the photo itself; its words in two short lines.
            const photoWay = sessionPhotoOf(activity);
            const photoOn = photoWay?.post && hasMedia(photoWay.post) ? photoWay.post : undefined;
            const photoAsk = activity && photoWay && !photoOn && (!photoWay.post || canAddPhotos(photoWay.post, currentUserId)) ? activity : undefined;
            const photoWords = activity && (photoAsk || photoOn) ? sessionPhotoWords(activity, !!photoWay?.post && !photoWay.post.autoLogged) : undefined;
            // The practice group a week's row is about.
            const weekOf = group.kind === 'group-recap' ? feedGroups.find((g) => g.id === group.targetId) : undefined;
            const who =
              group.kind === 'milestone'
                ? (postsById.get(group.targetId)?.kind === 'clip' ? 'Your clip' : 'Your post')
                : group.kind === 'posted'
                ? isInstantUp(group, { posts, stories }) ? 'Your Instant' : group.targetKind === 'question' ? 'Your question' : 'Your post'
                : group.kind === 'coach-application' || group.kind === 'refund' || group.kind === 'removed' || group.kind === 'review' ? 'CourtSide'
                : group.kind === 'review-request' ? reviewAsk(group.preview).who
                : group.kind === 'weekly-recap' ? 'Your week on court'
                : group.kind === 'group-recap' ? (weekOf ? `${weekOf.name}’s week` : 'Your group’s week')
                // One off without either side cancelling it (a block, an account gone) comes from yourself.
                : group.targetKind === 'lesson' && first === currentUserId ? 'Your lesson'
                : group.found ? `${foundTitle(group.found.activityIds.length, allTennis(group.found.activityIds, group.found.previews, detectedActivities))}.`
                : group.kind === 'activity' ? (photoWords?.who ?? nowOf(activity)?.who ?? detectedWho(group.preview, activity?.sport))
                : rest.length === 0
                ? nameOf(first)
                : rest.length === 1
                  ? `${nameOf(first)} and ${nameOf(rest[0])}`
                  : `${nameOf(first)}, ${nameOf(rest[0])} and ${rest.length - 1} ${rest.length - 1 === 1 ? 'other' : 'others'}`;
            const heading = index === 0 || groups[index - 1].section !== group.section ? group.section : null;
            const thumb = thumbFor(group);
            const hitChat = hitChatFor(group);
            const tag = tagFor(group);
            const groupInvite = inviteFor(group);
            const claimAsk = claimFor(group);
            const verb = photoWords ? photoWords.verb : verbFor(group);
            // (Answers on the row) What sits at the right of the row, what face it shows, and where its time goes.
            const tagAsk = tag?.status === 'pending' && !tag.dropped ? tag : undefined;
            const followAsk = group.kind === 'follow-request' && followRequests.some((r) => r.fromId === first && r.toId === currentUserId);
            const logIt = onRow && logWaits(activity) ? activity : undefined;
            const yours = onRow && !!currentUser && (group.kind === 'weekly-recap' || group.kind === 'activity');
            const courtTile = onRow && group.targetKind !== 'lesson' && (group.kind === 'hit-called-off' || group.kind === 'hit-left' || group.kind === 'hit-changed' || group.kind === 'friend-court');
            // "1 mi from you": never how near a person is (messages board, idea 2).
            const preview = photoWords ? photoWords.preview : onRow && group.kind === 'map-friend-hit' && / from you$/.test(group.preview ?? '') ? undefined : group.preview;
            const plainPreview = !!preview && group.kind !== 'milestone' && group.kind !== 'weekly-recap' && group.kind !== 'referral-flag' && preview !== INVITE_LINE;
            const when = relativeTime(group.createdAt);
            // The soft tint, while it is new: the next time the page opens it is a row like the rest.
            const special = group.unread && isSpecial(group.kind, group.preview);
            // Your week on the tint: its name, then its numbers on their own line.
            const weekTint = special && group.kind === 'weekly-recap';
            // Your group's week on the tint: words alone, set well in from the edge, and no picture before them.
            const crewTint = special && group.kind === 'group-recap';
            // Its people at the right (one fewer on a small phone, so its name keeps its room).
            const crew = special && weekOf ? weekOf.members.filter((m) => usersById.has(m.id)).slice(0, narrow ? CREW_FACES - 1 : CREW_FACES).map((m) => m.id) : [];
            // The time ends the line under the words ("You won · Dec 12 · 2h"), or the week's own sentence.
            const timeInline = onRow && !crewTint && (group.kind === 'weekly-recap'
              || (group.kind === 'session-tag' ? !!tag
                : !!group.found || (group.kind !== 'removed' && group.kind !== 'review' && group.kind !== 'review-request' && group.kind !== 'group-invite' && group.kind !== 'friend-court' && plainPreview)));
            // The time ends the preview only while both fit on one line (measured, below). Past that it left a line that began
            // with the dot ("· 1h"), so then it has its own line.
            // Never two dates in a row: once a tag's own time is a date (past a day), the day it was played is the one to say
            // ("Accepted · Practice · Dec 24").
            const saysWhen = !!tag && !/^(just now|\d+[mh])$/.test(when);
            const timeCut = timeInline && !saysWhen && !!cutTimes[group.key];
            const after = timeInline && !timeCut && !saysWhen && group.kind !== 'weekly-recap' ? ` · ${when}` : '';
            const probe = (words: string, lines: number) => (timeInline && !saysWhen && group.kind !== 'weekly-recap'
              ? <FitsWithTime words={words} after={` · ${when}`} lines={lines} style={onRow ? styles.previewOn : styles.preview} onFit={(fits) => noteTimeFit(group.key, fits)} />
              : null);
            // The answers drawn in the row (Accept or Decline a tag or a follow request, Join or Not now a group) are
            // buttons inside its link, which VoiceOver on iPhone never reaches: the row offers them as its own actions.
            const answers: { name: string; label: string; run: () => void }[] = tagAsk && tag ? [
              { name: 'accept', label: `Accept ${nameOf(first)}’s tag`, run: () => { if (!answering) void answerTag(tag.id, true); } },
              { name: 'decline', label: `Decline ${nameOf(first)}’s tag`, run: () => { if (!answering) void answerTag(tag.id, false); } },
            ] : groupInvite ? [
              { name: 'join', label: `Join ${groupInvite.name}`, run: () => { if (!answeringInvite) void answerInvite(groupInvite.groupId, groupInvite.name, true); } },
              { name: 'notNow', label: `Not now, ${groupInvite.name}`, run: () => { if (!answeringInvite) void answerInvite(groupInvite.groupId, groupInvite.name, false); } },
            ] : claimAsk ? [
              { name: 'yes', label: `Yes, ${nameOf(first)} invited me`, run: () => { if (!answeringClaim) void answerClaim(claimAsk, nameOf(first), true); } },
              { name: 'no', label: `No, ${nameOf(first)} didn’t invite me`, run: () => { if (!answeringClaim) void answerClaim(claimAsk, nameOf(first), false); } },
            ] : followAsk ? [
              { name: 'accept', label: `Accept ${nameOf(first)}`, run: () => takeAway(() => actions.acceptFollowRequest(first)) },
              { name: 'decline', label: `Decline ${nameOf(first)}`, run: () => takeAway(() => actions.declineFollowRequest(first)) },
            ] : [];

            // The heading is its own piece, keyed by its words: when the row under it goes, the next row
            // takes it over without it fading out and jumping back in.
            return [
              heading ? (
                <Animated.View key={`heading:${heading}`} layout={glide ? ROW_GLIDE : undefined} exiting={glide ? ROW_OUT : undefined}>
                  <Text maxFontSizeMultiplier={onRow ? TextScale.TITLE : undefined} style={[onRow ? styles.headingOn : styles.heading, index > 0 && { marginTop: spacing.lg }]}>{heading}</Text>
                </Animated.View>
              ) : null,
              <Animated.View key={group.key} layout={glide ? ROW_GLIDE : undefined} exiting={glide ? ROW_OUT : undefined}>
              <RowHeight still={!glide}>
              <Pressable
                accessibilityRole="link"
                accessibilityLabel={`${who} ${group.kind === 'group-recap' ? preview ?? '' : verb}`}
                // The hand-made look drops "Tap to log it." from a found workout's row: a screen reader still hears what the tap does.
                accessibilityHint={LESS_AI && group.kind === 'activity' && !verb ? 'Log it' : undefined}
                accessibilityActions={answers.length ? answers.map(({ name, label }) => ({ name, label })) : undefined}
                onAccessibilityAction={answers.length ? (e) => answers.find((a) => a.name === e.nativeEvent.actionName)?.run() : undefined}
                onPress={() => open(group)}
                style={({ pressed }) => [styles.row, onRow ? styles.rowOn : [!heading && index > 0 && styles.rowLine, group.unread && styles.rowUnread], special && styles.rowSpecial, pressed && styles.rowPressed]}
              >
                {special ? <SpecialTint /> : null}
                {crewTint ? null : <View>
                  {/* Two faces, overlapped, when more than one person did it. */}
                  {weekTint && recapHours(group.preview) ? (
                    // On the tint your week leads with its hours.
                    <View style={[styles.brandFace, styles.recapFace]}><Text maxFontSizeMultiplier={1.2} style={[styles.recapHours, styles.recapHoursOn]}>{recapHours(group.preview)}</Text></View>
                  ) : group.kind === 'group-recap' ? (
                    weekOf ? <GroupTile name={weekOf.name} size={44} look={weekOf.look} /> : <View style={styles.brandFace}><BrandMark size={24} /></View>
                  ) : yours && currentUser ? (
                    // (Answers on the row) Your week and a session your tracker found: your own face, with a small badge.
                    // A face opens that person's profile (yours, the Profile tab); the rest of the row still opens what it is about (owner, Dec 19: "Anytime your click on someone's pfp it should take u to their profiel").
                    <FaceLink userId={currentUser.id} name={currentUser.name}><Avatar name={currentUser.name} seed={currentUser.avatarSeed} uri={currentUser.avatarUrl} size={44} /></FaceLink>
                  ) : group.kind === 'weekly-recap' ? (
                    // Your own week: its bars in a brand disc, no badge.
                    LESS_AI && recapHours(group.preview) ? (
                      // The week's real hours where the chart was (Oct 24).
                      <View style={styles.brandFace}><Text maxFontSizeMultiplier={1.2} style={styles.recapHours}>{recapHours(group.preview)}</Text></View>
                    ) : <View style={[styles.brandFace, styles.recapFace]}><Ionicons name="stats-chart" size={20} color={colors.brandInk} /></View>
                  ) : group.kind === 'review-request' && askerOf(group) ? (
                    // The player who asked, when this phone knows them by their handle.
                    <FaceLink userId={askerOf(group)!.id} name={askerOf(group)!.name}><Avatar name={askerOf(group)!.name} seed={askerOf(group)!.avatarSeed} uri={askerOf(group)!.avatarUrl} size={44} /></FaceLink>
                  ) : group.kind === 'coach-application' || group.kind === 'refund' || group.kind === 'activity' || group.kind === 'removed' || group.kind === 'review' || group.kind === 'review-request' ? (
                    // From CourtSide itself: the mark, not a person's face.
                    // On an unread row the tint is the disc's own colour: the disc steps up to the card's surface so it still reads as one.
                    <View style={[styles.brandFace, group.unread && styles.brandFaceOnTint]}><BrandMark size={24} /></View>
                  ) : rest.length ? (
                    <View style={styles.pair}>
                      <View style={styles.pairBack}><FaceLink userId={faceIdOf(rest[0])} name={nameOf(rest[0])}><Avatar name={nameOf(rest[0])} seed={seedOf(rest[0])} uri={photoOf(rest[0])} size={32} /></FaceLink></View>
                      <View style={styles.pairFront}><FaceLink userId={faceIdOf(first)} name={nameOf(first)}><Avatar name={nameOf(first)} seed={seedOf(first)} uri={photoOf(first)} size={32} /></FaceLink></View>
                    </View>
                  ) : <FaceLink userId={faceIdOf(first)} name={nameOf(first)}><Avatar name={nameOf(first)} seed={seedOf(first)} uri={photoOf(first)} size={44} /></FaceLink>}
                  {weekTint || group.kind === 'group-recap' ? null : yours ? (
                    <View style={[styles.badge, { backgroundColor: group.kind === 'weekly-recap' ? colors.brand : colors.text }]}>
                      <Ionicons name={group.kind === 'weekly-recap' ? 'stats-chart' : 'watch-outline'} size={11} color={group.kind === 'weekly-recap' ? colors.brandInk : colors.bg} />
                    </View>
                  ) : group.kind === 'weekly-recap' || (LESS_AI_ROUND2 && group.kind !== 'hit-called-off') ? null : (
                    <View style={[styles.badge, { backgroundColor: colors[icon.tint] }]}>
                      {icon.name === 'hit'
                        ? <HitGlyph size={HIT_BADGE} color={colors.brandInk} rim={colors[icon.tint]} />
                        : <Ionicons name={icon.name} size={11} color={colors.brandInk} />}
                    </View>
                  )}
                </View>}

                <View style={[styles.body, crewTint && styles.bodyAlone]}>
                  <Text maxFontSizeMultiplier={onRow ? TextScale.BODY : undefined} style={onRow ? styles.textOn : styles.text}>
                    <Text style={onRow ? styles.whoOn : styles.who}>{onRow && group.kind === 'weekly-recap' && !weekTint ? `${who}:` : who}</Text>
                    {/* With Log it beside it, "Tap to log it." would say the button again. */}
                    {/* A length after its dot ("Tennis logged · 1h 2m"): on a small phone the line never begins with the dot. */}
                    {weekTint || (logIt && verb === VERB.activity) ? null : <Text>{verb.startsWith('·') ? '\u00a0' : ' '}{verb}</Text>}
                    {onRow && group.kind === 'weekly-recap' && !weekTint ? <Text style={styles.timeAfterOn}> {when}</Text> : null}
                  </Text>
                  {weekTint ? <Text maxFontSizeMultiplier={TextScale.BODY} style={onRow ? styles.previewOn : styles.preview}>{verb}</Text> : null}
                  {group.kind === 'session-tag' ? (
                    // Where the tag stands first (the one thing that changes), then what it was from your side: "Declined · You won · Sep 30 · 1h 15m".
                    tag ? (
                      <>
                      <Text maxFontSizeMultiplier={TextScale.BODY} style={onRow ? styles.previewOn : styles.preview} numberOfLines={onRow ? 2 : 1}>
                        {/* With the time after it, the session's length goes: "You won · Dec 12 · 2h", as the picture has it. */}
                        {timeInline ? <><Text>{[tagState(tag), yourResult(tag), shortDay(tag.day)].filter(Boolean).join(' · ')}</Text>{after}</> : [tagState(tag), yourResult(tag), shortDay(tag.day), onRow ? null : duration(tag.minutes)].filter(Boolean).join(' · ')}
                      </Text>
                      {probe([tagState(tag), yourResult(tag), shortDay(tag.day)].filter(Boolean).join(' · '), 1)}
                      </>
                    ) : null
                  ) : group.found ? (
                    // What they were, newest first, and where from: "Run, Tennis, Walk and 2 more · from your Apple Watch".
                    <>
                    <Text maxFontSizeMultiplier={TextScale.BODY} style={onRow ? styles.previewOn : styles.preview} numberOfLines={2}>{timeInline ? <><Text>{foundLine(group.found.activityIds, group.found.previews, detectedActivities)}</Text>{after}</> : foundLine(group.found.activityIds, group.found.previews, detectedActivities)}</Text>
                    {probe(foundLine(group.found.activityIds, group.found.previews, detectedActivities), 1)}
                    </>
                  ) : group.kind === 'removed' || (group.kind === 'review' && !reviewNotice(group.preview).restored) ? (
                    // The reason (the whole sentence is already the row's words), then the way to the rule
                    // it broke: "Something else" opens the rules at the top, where a plain removal is explained.
                    <>
                      {reasonOf(group) ? <Text maxFontSizeMultiplier={TextScale.BODY} style={onRow ? styles.previewOn : styles.preview} numberOfLines={2}>Reason: {reasonOf(group)}</Text> : null}
                      <View style={styles.whyRow}>
                        <Text maxFontSizeMultiplier={TextScale.BODY} style={onRow ? styles.previewOn : styles.preview}>Why? </Text>
                        <Pressable accessibilityRole="link" accessibilityLabel="Why? See the rules" hitSlop={{ top: 8, bottom: 8, left: 4, right: 8 }} onPress={() => openRules(reasonFromLabel(reasonOf(group)), thingOf(group))} style={({ pressed }) => pressed && { opacity: PRESS_DIM }}>
                          <Text style={onRow ? styles.whyLinkOn : styles.whyLink}>See the rules</Text>
                        </Pressable>
                      </View>
                    </>
                  ) : group.kind === 'review' ? (
                    <Text maxFontSizeMultiplier={TextScale.BODY} style={onRow ? styles.previewOn : styles.preview} numberOfLines={2}>Thanks for asking. It’s back where it was.</Text>
                  ) : group.kind === 'review-request' || group.kind === 'group-invite' || group.kind === 'friend-court' ? null : plainPreview ? (
                    <>
                    {/* A hit's time and court beside a button, on a small phone: two lines, or the time itself was cut ("Tomorrow at 10:…", sweep Dec 30). */}
                    <Text maxFontSizeMultiplier={TextScale.BODY} style={onRow ? styles.previewOn : styles.preview} numberOfLines={onRow || (narrow && SAYS_WHEN.includes(group.kind)) ? 2 : 1}>
                      {/* The words their own piece, the time after them, so the row's words are found as they are. */}
                      {timeInline ? <><Text>{preview}</Text>{after}</> : preview}
                    </Text>
                    {probe(preview ?? '', 1)}
                    </>
                  ) : null}
                  {/* No time on a week's tint: "9h" beside your hours on court would read as more of them. */}
                  {weekTint || crewTint || (timeInline && !timeCut) ? null : <Text maxFontSizeMultiplier={onRow ? TextScale.BODY : undefined} style={onRow ? styles.timeOn : styles.time}>{when}</Text>}
                  {tag?.status === 'pending' && !tag.dropped && !onRow ? (
                    <View style={styles.askRow}>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Accept ${nameOf(first)}’s tag`}
                        accessibilityState={{ busy: answering?.id === tag.id && answering.accept, disabled: !!answering }}
                        disabled={!!answering}
                        onPress={() => { void answerTag(tag.id, true); }}
                        style={({ pressed }) => [styles.accept, styles.answerBox, (pressed || (!!answering && !(answering.id === tag.id && answering.accept))) && styles.answerDim]}
                      >
                        {answering?.id === tag.id && answering.accept ? <ActivityIndicator size="small" color={colors.text} /> : <Text style={styles.acceptText}>Accept</Text>}
                      </Pressable>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Decline ${nameOf(first)}’s tag`}
                        accessibilityState={{ busy: answering?.id === tag.id && !answering.accept, disabled: !!answering }}
                        disabled={!!answering}
                        onPress={() => { void answerTag(tag.id, false); }}
                        style={({ pressed }) => [styles.decline, styles.answerBox, (pressed || (!!answering && !(answering.id === tag.id && !answering.accept))) && styles.answerDim]}
                      >
                        {answering?.id === tag.id && !answering.accept ? <ActivityIndicator size="small" color={colors.textMuted} /> : <Text style={styles.declineText}>Decline</Text>}
                      </Pressable>
                    </View>
                  ) : null}
                  {groupInvite && !onRow ? (
                    <View style={styles.askRow}>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Join ${groupInvite.name}`}
                        accessibilityState={{ busy: answeringInvite?.id === groupInvite.groupId && answeringInvite.accept, disabled: !!answeringInvite }}
                        disabled={!!answeringInvite}
                        onPress={() => { void answerInvite(groupInvite.groupId, groupInvite.name, true); }}
                        style={({ pressed }) => [styles.accept, styles.answerBox, (pressed || (!!answeringInvite && !(answeringInvite.id === groupInvite.groupId && answeringInvite.accept))) && styles.answerDim]}
                      >
                        {answeringInvite?.id === groupInvite.groupId && answeringInvite.accept ? <ActivityIndicator size="small" color={colors.text} /> : <Text style={styles.acceptText}>Join</Text>}
                      </Pressable>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Not now, ${groupInvite.name}`}
                        accessibilityState={{ busy: answeringInvite?.id === groupInvite.groupId && !answeringInvite.accept, disabled: !!answeringInvite }}
                        disabled={!!answeringInvite}
                        onPress={() => { void answerInvite(groupInvite.groupId, groupInvite.name, false); }}
                        style={({ pressed }) => [styles.decline, styles.answerBox, (pressed || (!!answeringInvite && !(answeringInvite.id === groupInvite.groupId && !answeringInvite.accept))) && styles.answerDim]}
                      >
                        {answeringInvite?.id === groupInvite.groupId && !answeringInvite.accept ? <ActivityIndicator size="small" color={colors.textMuted} /> : <Text style={styles.declineText}>Not now</Text>}
                      </Pressable>
                    </View>
                  ) : null}
                  {claimAsk && !onRow ? (
                    <View style={styles.askRow}>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Yes, ${nameOf(first)} invited me`}
                        accessibilityState={{ busy: answeringClaim?.id === claimAsk && answeringClaim.accept, disabled: !!answeringClaim }}
                        disabled={!!answeringClaim}
                        onPress={() => { void answerClaim(claimAsk, nameOf(first), true); }}
                        style={({ pressed }) => [styles.accept, styles.answerBox, (pressed || (!!answeringClaim && !(answeringClaim.id === claimAsk && answeringClaim.accept))) && styles.answerDim]}
                      >
                        {answeringClaim?.id === claimAsk && answeringClaim.accept ? <ActivityIndicator size="small" color={colors.text} /> : <Text style={styles.acceptText}>Yes</Text>}
                      </Pressable>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`No, ${nameOf(first)} didn’t invite me`}
                        accessibilityState={{ busy: answeringClaim?.id === claimAsk && !answeringClaim.accept, disabled: !!answeringClaim }}
                        disabled={!!answeringClaim}
                        onPress={() => { void answerClaim(claimAsk, nameOf(first), false); }}
                        style={({ pressed }) => [styles.decline, styles.answerBox, (pressed || (!!answeringClaim && !(answeringClaim.id === claimAsk && !answeringClaim.accept))) && styles.answerDim]}
                      >
                        {answeringClaim?.id === claimAsk && !answeringClaim.accept ? <ActivityIndicator size="small" color={colors.textMuted} /> : <Text style={styles.declineText}>No</Text>}
                      </Pressable>
                    </View>
                  ) : null}
                  {followAsk && !onRow ? (
                    <Animated.View exiting={glide ? ROW_OUT : undefined} style={styles.askRow}>
                      <Pressable accessibilityRole="button" accessibilityLabel={`Accept ${nameOf(first)}`} onPress={() => takeAway(() => actions.acceptFollowRequest(first))} hitSlop={PILL_SLOP} style={({ pressed }) => [styles.accept, pressed && styles.buttonPressed]}><Text style={styles.acceptText}>Accept</Text></Pressable>
                      <Pressable accessibilityRole="button" accessibilityLabel={`Decline ${nameOf(first)}`} onPress={() => takeAway(() => actions.declineFollowRequest(first))} hitSlop={PILL_SLOP} style={({ pressed }) => [styles.decline, pressed && styles.buttonPressed]}><Text style={styles.declineText}>Decline</Text></Pressable>
                    </Animated.View>
                  ) : null}
                </View>

                {/* Follow back, right from the row, the way Instagram's inbox does it. */}
                {onRow && tag && tagAsk ? (
                  // (Answers on the row) A tag: Accept, or the x to decline it.
                  <View style={styles.sideOn}>
                    {sideYes('Accept', `Accept ${nameOf(first)}’s tag`, () => { void answerTag(tag.id, true); }, answering?.id === tag.id && answering.accept, !!answering && !(answering.id === tag.id && answering.accept), !!answering)}
                    {sideNo(`Decline ${nameOf(first)}’s tag`, () => { void answerTag(tag.id, false); }, answering?.id === tag.id && !answering.accept, !!answering && !(answering.id === tag.id && !answering.accept), !!answering)}
                  </View>
                ) : onRow && groupInvite ? (
                  // An invite to a group: Join, or the x for Not now.
                  <View style={styles.sideOn}>
                    {sideYes('Join', `Join ${groupInvite.name}`, () => { void answerInvite(groupInvite.groupId, groupInvite.name, true); }, answeringInvite?.id === groupInvite.groupId && answeringInvite.accept, !!answeringInvite && !(answeringInvite.id === groupInvite.groupId && answeringInvite.accept), !!answeringInvite)}
                    {sideNo(`Not now, ${groupInvite.name}`, () => { void answerInvite(groupInvite.groupId, groupInvite.name, false); }, answeringInvite?.id === groupInvite.groupId && !answeringInvite.accept, !!answeringInvite && !(answeringInvite.id === groupInvite.groupId && !answeringInvite.accept), !!answeringInvite)}
                  </View>
                ) : onRow && claimAsk ? (
                  // Someone says they brought you: Yes, or the x for No (they can never ask again).
                  <View style={styles.sideOn}>
                    {sideYes('Yes', `Yes, ${nameOf(first)} invited me`, () => { void answerClaim(claimAsk, nameOf(first), true); }, answeringClaim?.id === claimAsk && answeringClaim.accept, !!answeringClaim && !(answeringClaim.id === claimAsk && answeringClaim.accept), !!answeringClaim)}
                    {sideNo(`No, ${nameOf(first)} didn’t invite me`, () => { void answerClaim(claimAsk, nameOf(first), false); }, answeringClaim?.id === claimAsk && !answeringClaim.accept, !!answeringClaim && !(answeringClaim.id === claimAsk && !answeringClaim.accept), !!answeringClaim)}
                  </View>
                ) : onRow && followAsk ? (
                  // Asked to follow you: Accept, or the x to decline.
                  <Animated.View exiting={glide ? ROW_OUT : undefined} style={styles.sideOn}>
                    {sideYes('Accept', `Accept ${nameOf(first)}`, () => takeAway(() => actions.acceptFollowRequest(first)))}
                    {sideNo(`Decline ${nameOf(first)}`, () => takeAway(() => actions.declineFollowRequest(first)))}
                  </Animated.View>
                ) : logIt ? (
                  // A session your tracker found: Log it opens the same New post page the row does.
                  sideYes('Log it', `Log it, ${who}`, () => open(group))
                ) : photoAsk ? (
                  // Logged with no photo: Add photo, the page's own pill (Log it, Join): its size, type and slop to 44pt.
                  sideYes('Add photo', `Add photo, ${who} ${verb}`, () => addPhoto(group.key, photoAsk, photoWay?.post), photoBusy === group.key, false, !!photoBusy)
                ) : photoOn ? (
                  <View style={styles.thumb} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                    {photoOn.thumbnailUrl ?? photoOn.imageUrl ?? photoOn.imageUrls?.[0]
                      ? <TileCover uri={(photoOn.thumbnailUrl ?? photoOn.imageUrl ?? photoOn.imageUrls?.[0])!} style={tileCropLayer(photoOn, 1)} contentFit="cover" cachePolicy="memory-disk" transition={120} />
                      : <View style={[StyleSheet.absoluteFill, styles.thumbTint, { backgroundColor: surfaceColorFor(photoOn.id) }]}><CourtGlyph size={14} color={colors.brandInk} /></View>}
                    {photoOn.videoUrl ? <View style={styles.thumbPlay}><Ionicons name="play" size={8} color={colors.onMedia} /></View> : null}
                  </View>
                ) : group.kind === 'hit-match' && first && first !== currentUserId ? (
                  // Someone after the same game: the message is one tap away.
                  <Pressable accessibilityRole="button" accessibilityLabel={`Message ${nameOf(first)}`} onPress={async () => {
                    // Locked (checked with the server first), it says why in a note that stays to be read.
                    if (openingChat.current) return;
                    openingChat.current = true;
                    try {
                      const lock = await actions.messageLock(first);
                      // Gone on to another page meanwhile: no chat opens over it.
                      if (!inFront()) return;
                      if (lock) { showToast({ title: lock, icon: 'lock-closed-outline', long: true }); return; }
                      goTo(popUp.message(actions.openConversationWith(first)));
                    } finally { openingChat.current = false; }
                  }} hitSlop={PILL_SLOP} style={({ pressed }) => [styles.accept, pressed && styles.buttonPressed]}><Text style={styles.acceptText}>Message</Text></Pressable>
                ) : hitChat ? (
                  // In for your hit: straight to the hit's group chat, where the details get sorted.
                  <Pressable accessibilityRole="button" accessibilityLabel="Open the hit’s chat" onPress={() => goTo(popUp.message(hitChat))} hitSlop={PILL_SLOP} style={({ pressed }) => [styles.accept, pressed && styles.buttonPressed]}><Text style={styles.acceptText}>Chat</Text></Pressable>
                ) : (group.kind === 'follow' || group.kind === 'joined' || group.kind === 'map-new-player') && first && first !== currentUserId ? (
                  <FollowPill small soft={LESS_AI_ROUND2} following={followingIds.includes(first)} userId={first} onPress={() => { const who = users.find((u) => u.id === first); if (who && followingIds.includes(first)) confirmUnfollow(who, () => actions.toggleFollow(first)); else actions.toggleFollow(first); }} name={nameOf(first).split(' ')[0]} />
                ) : thumb ? (
                  <View style={[styles.thumb, !thumb.uri && !thumb.words && !thumb.pending && { backgroundColor: surfaceColorFor(thumb.seed) }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                    {thumb.uri ? <TileCover uri={thumb.uri} style={tileCropLayer(thumb, 1)} contentFit="cover" cachePolicy="memory-disk" transition={120} />
                      // A post that is only words: a speech mark where a picture would be.
                      : thumb.words ? <Ionicons name="chatbubble-ellipses-outline" size={18} color={colors.textMuted} />
                      : thumb.pending ? null
                      // A photo or clip with no picture yet: the tinted court tile the app uses everywhere for that.
                      : <CourtGlyph size={14} color={colors.brandInk} />}
                    {thumb.clip ? <View style={styles.thumbPlay}><Ionicons name="play" size={8} color={colors.onMedia} /></View> : null}
                  </View>
                ) : courtTile ? (
                  // (Answers on the row) Where it is: the court's small tile, where a post's picture goes.
                  <View style={styles.thumb} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                    <CourtTile />
                  </View>
                ) : weekTint ? <Ionicons name="chevron-forward" size={18} color={colors.brand} />
                  : crew.length ? (
                    <View style={styles.crew} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                      {crew.map((id, i) => <View key={id} style={i > 0 && styles.crewNext}><Avatar name={nameOf(id)} seed={seedOf(id)} uri={photoOf(id)} size={28} /></View>)}
                    </View>
                  ) : group.unread && !onRow ? <View style={styles.dot} /> : null}
              </Pressable>
              </RowHeight>
              </Animated.View>,
            ];
          })}
        </View>
        </LayoutAnimationConfig>
      )}
      {olderLeft && arrived ? (
        <View style={styles.older}>
          <Button label="Show older" variant="secondary" size="sm" loading={olderBusy} onPress={() => { void showOlder(); }} />
        </View>
      ) : null}
    </Screen>
  );
}

/** (Answers on the row) A hard court from above, edge to edge in a row's picture slot: where the hit is. */
function CourtTile() {
  // Thin lines on the page's quiet grey, as the rows under Community's map draw theirs (RowCourtTile).
  return (
    <Svg width={44} height={44} viewBox="0 0 44 44">
      <Rect x={0} y={0} width={44} height={44} fill={colors.surfaceAlt} />
      <Rect x={4} y={9} width={36} height={26} fill="none" stroke={colors.textFaint} strokeWidth={1} />
      <Line x1={4} y1={13} x2={40} y2={13} stroke={colors.textFaint} strokeWidth={0.75} />
      <Line x1={4} y1={31} x2={40} y2={31} stroke={colors.textFaint} strokeWidth={0.75} />
      <Line x1={12} y1={13} x2={12} y2={31} stroke={colors.textFaint} strokeWidth={0.75} />
      <Line x1={32} y1={13} x2={32} y2={31} stroke={colors.textFaint} strokeWidth={0.75} />
      <Line x1={12} y1={22} x2={32} y2={22} stroke={colors.textFaint} strokeWidth={0.75} />
      <Line x1={22} y1={8} x2={22} y2={36} stroke={colors.textFaint} strokeWidth={1.5} />
    </Svg>
  );
}

/** A row changing place glides there; one that goes fades out. */
const ROW_GLIDE = LinearTransition.duration(240).easing(Easing.bezier(0.25, 0.8, 0.25, 1));
const ROW_OUT = FadeOut.duration(180);

/**
 * A row that gets shorter once answered (its buttons go, its words take fewer lines) glides to its new height. In a
 * browser ROW_GLIDE stretches a box that changes size, words and face and all; here the height itself glides, so the
 * words stay as they are and the rows below come up with it. `still`: the page is on its way in, and a row takes its
 * height at once. On a phone the row is as it was.
 */
function RowHeight({ still, children }: { still: boolean; children: React.ReactNode }) {
  const box = useRef<View>(null);
  const was = useRef(0);
  // Before the row's own ROW_GLIDE and the rows below look at where they are: they find nothing moved yet.
  useLayoutEffect(() => {
    if (Platform.OS !== 'web') return;
    const el = box.current as unknown as HTMLElement | null;
    const tall = (el?.firstElementChild as HTMLElement | null)?.offsetHeight ?? 0;
    const from = was.current;
    if (!el || tall === from) return;
    was.current = tall;
    if (still || !from || !tall || reduceMotionNow()) return;
    el.animate([{ height: `${from}px`, overflow: 'hidden' }, { height: `${tall}px`, overflow: 'hidden' }], { duration: 240, easing: 'cubic-bezier(0.25, 0.8, 0.25, 1)' });
  });
  return Platform.OS === 'web' ? <View ref={box}>{children}</View> : <>{children}</>;
}

/** Accept, Decline, Message and Chat are 31pt pills: the finger gets 44pt of room above and below them. */
const PILL_SLOP = { top: 7, bottom: 7, left: 4, right: 4 };

const styleDefinitions = StyleSheet.create({
  // One plain list (Oct 25, "D all for less ai", item 5): rows touch, a thin line between them.
  list: { gap: LESS_AI_ROUND2 ? 0 : 2 },
  brandFace: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.brandDim },
  brandFaceOnTint: LESS_AI_ROUND2 ? {} : { backgroundColor: colors.surface },
  recapFace: { backgroundColor: colors.brand },
  recapHoursOn: { color: colors.brandInk },
  recapHours: { ...typography.smallStrong, color: colors.brand },
  heading: { ...typography.smallStrong, color: colors.text, paddingHorizontal: spacing.sm, paddingBottom: spacing.xs },
  // Your group's faces, each a little over the last.
  crew: { flexDirection: 'row' },
  crewNext: { marginLeft: -6 },
  pair: { width: 44, height: 44 },
  pairBack: { position: 'absolute', right: 0, top: 0 },
  pairFront: { position: 'absolute', left: 0, bottom: 0, borderRadius: 18, borderWidth: 2, borderColor: colors.bg },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.md,
  },
  // Unread rows: the dot and the "New" heading already mark them, so no fill (Oct 25, item 5: "new ones keep only the dot").
  rowUnread: LESS_AI_ROUND2 ? {} : { backgroundColor: colors.brandDim },
  // On the soft tint (SpecialTint): its own rounded box, a little air under it.
  rowSpecial: { borderRadius: radius.md, borderTopWidth: 0, paddingVertical: spacing.md, marginBottom: spacing.sm },
  // The thin line between two rows of one section; square, so the lines run straight.
  rowLine: LESS_AI_ROUND2 ? { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border, borderRadius: 0 } : {},
  // Held: the list rows' tint (theme/press).
  rowPressed: { backgroundColor: colors.surfaceAlt },
  // A pill button held: it shrinks slightly (theme/press).
  buttonPressed: { transform: [{ scale: PRESS_SHRINK }] },
  // The welcome sits above the sections, with a little air before the first heading.
  welcomeGap: { marginBottom: spacing.md },
  badge: {
    position: 'absolute',
    right: -3,
    bottom: -3,
    width: 19,
    height: 19,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: colors.bg,
  },
  body: { flex: 1, gap: 2 },
  bodyAlone: { marginLeft: spacing.md },
  text: { ...typography.small, color: colors.text, lineHeight: 19 },
  who: { ...typography.smallStrong, color: colors.text },
  preview: { ...typography.small, color: colors.textMuted },
  whyRow: { flexDirection: 'row', alignItems: 'center' },
  whyLink: { ...typography.smallStrong, color: colors.text },
  time: { ...typography.caption, color: colors.textFaint },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.brand },
  // Square like Instagram's, rounded like everything else here.
  thumb: { width: 44, height: 44, borderRadius: 8, overflow: 'hidden', backgroundColor: colors.surfaceAlt, alignItems: 'center', justifyContent: 'center' },
  thumbTint: { alignItems: 'center', justifyContent: 'center' },
  thumbPlay: { position: 'absolute', right: 3, bottom: 3, width: 14, height: 14, borderRadius: 7, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center' },
  askRow: { flexDirection: 'row', gap: spacing.sm, paddingTop: spacing.xs },
  accept: { paddingHorizontal: spacing.lg, paddingVertical: 7, borderRadius: buttonShape.smallRadius, ...buttonShape.curve, backgroundColor: colors.surfaceAlt },
  acceptText: { ...typography.smallStrong, color: colors.text },
  decline: { paddingHorizontal: spacing.lg, paddingVertical: 7, borderRadius: buttonShape.smallRadius, ...buttonShape.curve, borderWidth: 1, borderColor: colors.border },
  // A tag's Accept and Decline keep their width while one spins, and dim while pressed or while the other is going through.
  answerBox: { minWidth: 84, minHeight: 32, alignItems: 'center', justifyContent: 'center' },
  answerDim: { opacity: 0.6 },
  declineText: { ...typography.smallStrong, color: colors.text },
  // Answers on the row (features/inspo/alerts): rows touch with no line, the words at body size, the answer at the right.
  rowOn: { paddingVertical: spacing.sm },
  headingOn: { ...typography.heading, color: colors.text, paddingHorizontal: spacing.sm, paddingBottom: spacing.xs },
  textOn: { ...typography.body, color: colors.text, lineHeight: 20 },
  whyLinkOn: { ...typography.bodyStrong, color: colors.text, lineHeight: 20 },
  whoOn: { ...typography.bodyStrong, color: colors.text },
  previewOn: { ...typography.body, color: colors.textMuted, lineHeight: 20 },
  timeOn: { ...typography.body, color: colors.textMuted },
  // The week's sentence ends in its time, a size down.
  timeAfterOn: { ...typography.small, color: colors.textMuted },
  sideOn: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  yesOn: { minWidth: 56, minHeight: buttonShape.smallHeight, paddingHorizontal: spacing.md, alignItems: 'center', justifyContent: 'center', borderRadius: buttonShape.smallRadius, ...buttonShape.curve, backgroundColor: colors.surfaceAlt },
  yesOnText: { ...typography.bodyStrong, fontSize: buttonShape.smallLabel, color: colors.text },
  older: { alignItems: 'center', paddingTop: spacing.lg },
  noOn: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  hidden: { opacity: 0 },
  spinOver: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center' },
});
