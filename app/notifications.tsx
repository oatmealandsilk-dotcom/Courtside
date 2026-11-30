import { PRESS_DIM, PRESS_SHRINK } from '@/theme/press';
import { LESS_AI, LESS_AI_ROUND2 } from '@/theme/look';
import Animated, { Easing, FadeOut, LayoutAnimationConfig, LinearTransition } from 'react-native-reanimated';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { requestScrollToTop, revealPost } from '@/features/navigation/scrollToTop';
import { DISCOVER } from '@/features/community/communityMapLook';
import { router } from 'expo-router';
// The navigation library's own focus hook, as the router's is underneath, minus the router's wait of one draw for the
// navigation to load (for a redirect before it exists): a page always has its navigation, and the wait drew it twice as it opened.
import { useFocusEffect } from 'expo-router/build/react-navigation/core/useFocusEffect';
import { show as showToast } from '@/lib/toast';
import { requestSection } from '@/features/navigation/swipeOrder';
import { goToTab } from '@/features/navigation/startTab';
import { goBack, goHome } from '@/lib/goBack';
import Ionicons from '@expo/vector-icons/Ionicons';

import { Avatar, EmptyState, Screen } from '@/components/ui';
import { FollowPill } from '@/components/FollowPill';
import { TileCover } from '@/components/TileCover';
import { BrandMark } from '@/components/BrandMark';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { agoInWords, duration, relativeTime } from '@/lib/format';
import { shortDay } from '@/features/activity/format';
import { allTennis, foundBursts, foundHref, foundLine, foundTitle } from '@/features/activity/found';
import { tagState, yourResult } from '@/features/activity/sessionTags';
import { useApp } from '@/store/AppContext';
import { confirmUnfollow } from '@/lib/confirm';
import type { DetectedActivity, HitRequest, Notification, NotificationKind, Post, PostKind, User } from '@/data/types';
import { hitSpot } from '@/features/hits/visible';
import { isTennisActivity } from '@/features/activity/workouts';
import { isOwnAutoPostOf, seenByLine, shownTo, unsureWaiting } from '@/features/activity/autoLogSharing';
import { fitbitTipAfterYes } from '@/features/activity/watchTip';
import { TextScale, colors, radius, spacing, surfaceColorFor, typography, buttonShape } from '@/theme';
import { CourtGlyph } from '@/components/map/CourtGlyph';
import { HitGlyph } from '@/components/HitGlyph';
import { showCourtOnMap } from '@/features/players/courtLink';
import { remote } from '@/data/remote';
import { isSupabaseConfigured } from '@/lib/supabase';
import { isDesktopBrowser } from '@/lib/browserDevice';
import { notKnownAdult } from '@/features/players/age';
import { useWelcomeNote } from '@/features/welcome/welcomeNote';
import { useMapLead } from '@/features/tour/mapLead';
import { FRIENDS_LINE } from '@/features/invite/friendsWords';
import { reasonFromLabel } from '@/features/moderation/reasons';
import { openRules } from '@/features/moderation/RemovedNote';
import { useInstantsOn, withoutInstantRows } from '@/features/stories/instantsSwitch';
import { useArrived } from '@/lib/useArrived';
import { joinResult, toastForJoin } from '@/features/groups/GroupInvitesSection';
import { openPost } from '@/features/navigation/openPost';
import { NOTIFS_LOOK, recapWords } from '@/features/notifications/look';
import { PlainAsks, PlainButton, PlainFollow, PlainHeading, PlainNote, PlainRow, PlainThumb, type Face, type Join, type PlainLook, type Thumb } from '@/features/notifications/PlainRow';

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

/**
 * How the page is drawn (features/notifications/look): 'today', or one of the two new looks he is choosing between,
 * 'A' (Instagram's Activity page) and 'B' (an iPhone list). What a row says and where a tap goes are the same in all three.
 */
const LOOK = NOTIFS_LOOK;
const PLAIN: PlainLook | null = LOOK === 'today' ? null : LOOK;
/** Rows whose server words are someone's own (a comment, a reply): said after a colon in the new looks. */
const THEIR_WORDS: ReadonlySet<NotificationKind> = new Set(['comment', 'comment-reply', 'answer', 'coach-reply', 'coach-answer']);
/** Rows from CourtSide itself: the app's one face in the new looks, never a person's. */
const FROM_COURTSIDE: ReadonlySet<NotificationKind> = new Set(['coach-application', 'refund', 'activity', 'removed', 'review', 'review-request', 'weekly-recap']);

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
  // Invited to a group (migration 181): the groups mark.
  'group-invite': { name: 'people', tint: 'brand' },
};
// The hit mark fills the badge's inside (19 less its 2pt rim on each side), drawn bold for that size.
const HIT_BADGE = 14;

/** The line the server puts on the follow an invite makes (migration 68): said in the verb, not again under it. */
const INVITE_LINE = 'Joined CourtSide from your link';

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
  // The new looks drop it too (features/notifications/look): telling someone to tap is filler; a screen reader still hears "Log it".
  activity: LESS_AI || PLAIN ? '' : 'Tap to log it.',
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
  // The group's name comes from the row's preview; see verbFor.
  'group-invite': 'invited you to a group',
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
  /**
   * More than three workouts found in one go (a watch or a strap catching
   * up): one row for them all, "4 workouts found. Tap to log.", opening
   * their list (features/activity/found). Each workout once, newest first.
   */
  found?: { activityIds: string[]; previews: (string | undefined)[] };
}

function routeFor(group: Group, hits: HitRequest[]): string {
  // Several workouts found at once: their list, each with its own Log it.
  if (group.found) return foundHref(group.found.activityIds);
  // The map's alerts open the map: on the player, or on the hit with its card up.
  // (A friend playing at a court opens that court: openFriendCourt, below.)
  if (group.kind === 'map-friend-hit' || group.kind === 'map-new-player' || group.kind === 'friend-court') return `/map?user=${group.actorIds[0]}`;
  // A hit with no spot to show (Flexible: no court yet, features/hits/flexible) opens its own page instead.
  if (group.kind === 'map-new-hit') {
    const hit = hits.find((h) => h.id === group.targetId);
    return hit && !hitSpot(hit) ? `/hit-request/${group.targetId}` : `/map?hit=${group.targetId}`;
  }
  // A tennis session a tracker picked up opens a new post with it on: post it, or just log it.
  if (group.kind === 'activity') return `/compose?activity=${group.targetId}`;
  // Your week on court: the recap card for that week (its target is the week's Monday).
  if (group.kind === 'weekly-recap') return `/weekly-recap?week=${encodeURIComponent(group.targetId)}`;
  // Tagged in someone's session: the tag's sheet (its target is their session).
  if (group.kind === 'session-tag') return `/session-tag?session=${group.targetId}`;
  // Invited to a group: its page, where Join waits too.
  if (group.kind === 'group-invite') return `/g/${group.targetId}`;
  // A coach application update opens the application, which shows where it stands.
  if (group.kind === 'coach-application') return '/coach-apply';
  // Anything about a booking opens the booking.
  if (group.targetKind === 'coaching-request') return `/coach-request/${group.targetId}`;
  // A report opens the admin's Reports screen.
  if (group.kind === 'report') return '/admin-reports';
  // An ask for a review opens the admins' Removed page, where it waits with Restore and Keep removed.
  if (group.kind === 'review-request') return '/admin-removed';
  // Your own "it's up" note takes you to the feed, where the new thing sits first.
  if (group.kind === 'posted') return group.targetKind === 'question' ? `/question/${group.targetId}` : '/';
  // A follow of any kind opens the person, not a post.
  if (group.kind === 'follow' || group.kind === 'follow-request' || group.kind === 'follow-accepted' || group.kind === 'joined') return `/user/${group.actorIds[0]}`;
  if (group.targetKind === 'post') return `/post/${group.targetId}`;
  if (group.targetKind === 'hit') return `/hits/${group.targetId}`;
  if (group.targetKind === 'hit-request') return `/hit-request/${group.targetId}`;
  if (group.targetKind === 'question') return `/question/${group.targetId}`;
  return `/coach-question/${group.targetId}`;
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

/**
 * The server says when a hit is the way a sentence does ("today at 8:00 AM ·
 * Alder Park", hit_when), for the phone alert, where it follows the verb. On
 * its own line under the verb here, it starts with a capital.
 */
function hitWords(kind: NotificationKind, preview: string | undefined): string | undefined {
  if (!preview || (kind !== 'hit-called-off' && kind !== 'hit-left')) return preview;
  return preview.charAt(0).toUpperCase() + preview.slice(1);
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
/** Rows drawn with the page, a screenful and a half; the rest once it has slid in (see useArrived). */
const FIRST_ROWS = 18;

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
 * it.") or gone from the tracker, which open nothing (there is nothing left
 * to log). The heading keeps the owner's words (Oct 5): "Tennis" or
 * "Activity", never the workout's own name, which the line under it already
 * gives ("Run · 32 min · …"), so it is said once. Undefined while it is still
 * waiting, or not held here: the row reads as the alert did.
 */
function activityNow(a: DetectedActivity | undefined, auto = false, seen = 'Only you can see it'): { who: string; verb: string; opens: boolean } | undefined {
  if (!a) return undefined;
  const what = isTennisActivity(a) ? 'Tennis' : 'Activity';
  // Logged for you by the server (migration 185), seen by whoever you chose (migration 193): the tap opens its post page.
  if (a.status === 'logged' && auto) return { who: 'Tennis logged.', verb: `${seen}. Tap to add the score or post it.`, opens: true };
  if (a.status === 'logged') return { who: `${what} logged.`, verb: 'Tap to post it.', opens: true };
  // The tracker only said "Sport" (Fitbit, migration 185).
  if (a.status === 'new' && a.unsure) return { who: 'Was this tennis?', verb: LESS_AI || PLAIN ? '' : 'Tap to log it.', opens: true };
  if (a.status === 'dismissed') return { who: `${what} detected.`, verb: 'You hid it.', opens: false };
  if (a.status === 'withdrawn') return { who: `${what} detected.`, verb: 'No longer on your tracker.', opens: false };
  return undefined;
}

/** "6h" from the weekly recap's line ("Your week on court 6h 15m, 4 sessions…"); null when it gives no hours. */
function recapHours(preview: string | undefined | null): string | null {
  const m = preview?.match(/(\d+)h\b/) ?? preview?.match(/(\d+)\s?m(?:in)?\b/);
  if (!m) return null;
  return m[0].includes('h') ? `${m[1]}h` : `${m[1]}m`;
}

export default function Notifications() {
  const styles = useThemedStyles(styleDefinitions);
  const { notifications, users, posts, stories, comments, hitRequests, conversations, messages, questions, currentUserId, currentUser, followRequests, followingIds, followedCourts, courtRings, sessionTags, detectedActivities, feedGroupInvites, actions, blockedIds, sessions, autoLogSharing } = useApp();
  // Tracker sessions the server logged for you (migration 185), by the tracker session's id.
  const autoLogged = useMemo(() => new Set(sessions.filter((x) => x.autoLogged && x.activityId).map((x) => x.activityId!)), [sessions]);
  // Held back by the server until you choose (Post.autoHeld, migration 193), by the tracker session's id.
  const autoHeld = useMemo(() => new Set(posts.filter((p) => p.autoHeld && isOwnAutoPostOf(p, currentUserId, p.session?.activityId)).map((p) => p.session!.activityId!)), [posts, currentUserId]);
  const nowOf = (a: DetectedActivity | undefined) => activityNow(a, !!a && autoLogged.has(a.id), a ? seenByLine(shownTo(autoLogSharing, a.source, currentUser, autoHeld.has(a.id))) : undefined);
  // Fitbit's "Sport" sessions still asking "Was this tennis?" (migration 193): one tap logs them all.
  const unsure = useMemo(() => unsureWaiting(detectedActivities.filter((a) => a.userId === currentUserId)), [detectedActivities, currentUserId]);
  const [unsureBusy, setUnsureBusy] = useState(false);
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
    if (!r.logged) { showToast({ title: 'Already in Your sessions', body: r.learned ? 'From now on, Sport from your Fitbit logs itself as tennis.' : 'You logged these yourself.', icon: 'checkmark-circle-outline', ...(tip ? { onClosed: tip } : {}) }); return; }
    showToast({
      title: r.logged === 1 ? 'Tennis logged' : `${r.logged} tennis sessions logged`,
      body: r.learned ? 'From now on, Sport from your Fitbit logs itself as tennis.' : 'In Your sessions.',
      icon: 'checkmark-circle-outline',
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
      ? { line: 'Bring the people you play with.', label: 'Invite', go: () => router.push('/invite') }
      : { line: 'See who plays in your town.', label: 'Find players', go: findPlayers };
  // "New hit at Alder Park" opens the map on that court: where it is comes from the courts you follow.
  const courtRows = notifications.some((n) => n.kind === 'court-activity');
  useEffect(() => { if (courtRows && followedCourts === null) void actions.loadFollowedCourts(); }, [courtRows, followedCourts, actions]);
  const openFollowedCourt = (courtId: string) => {
    const c = followedCourts?.find((x) => x.courtId === courtId);
    if (c) showCourtOnMap({ id: c.courtId, name: c.name ?? 'Tennis courts', lat: c.lat, lng: c.lng });
    else router.push('/map');
  };
  // A friend playing at a court: the map on that court with its card up, as the phone's alert opens it (migration 208's
  // court_link). The friend often has no pin of their own (I'm playing here without Up to hit), so the map on them showed
  // nothing. The court's spot from courts already loaded, else the map's courts; not found, the map on the friend as before.
  // One at a time (Nov 3): a second tap while the court is read, or while the map opens, opened it twice.
  // Each tap has its own number, and leaving the page (back, another tab) moves the number on: a read whose
  // tap is no longer the latest never opens the map, so it can't open late on top of where you went, even
  // if you came back meanwhile. A read that never answers frees the taps after 8 s.
  const friendCourtBusy = useRef(false);
  const friendCourtTap = useRef(0);
  useFocusEffect(useCallback(() => {
    friendCourtBusy.current = false;
    return () => { friendCourtTap.current += 1; };
  }, []));
  const openFriendCourt = async (group: Group) => {
    if (friendCourtBusy.current) return;
    friendCourtBusy.current = true;
    const tap = ++friendCourtTap.current;
    // Taps work again after a while, but only if no later tap (or a visit away and back) has taken over.
    const freeAfter = (ms: number) => setTimeout(() => { if (friendCourtTap.current === tap) friendCourtBusy.current = false; }, ms);
    const id = group.targetId;
    const name = group.preview?.trim() || 'Tennis courts';
    const known = followedCourts?.find((x) => x.courtId === id) ?? courtRings.find((x) => x.courtId === id);
    if (known) { showCourtOnMap({ id, name: known.name ?? name, lat: known.lat, lng: known.lng }); freeAfter(1200); return; }
    const hung = freeAfter(8000);
    const spot = isSupabaseConfigured ? await remote.fetchCourtSpot(id).catch(() => null) : null;
    clearTimeout(hung);
    if (friendCourtTap.current !== tap) return;
    if (spot) showCourtOnMap({ id, name: spot.name ?? name, lat: spot.lat, lng: spot.lng });
    else router.push(`/map?user=${group.actorIds[0]}`);
    freeAfter(1200);
  };
  // A tag of you, for an alert about one: what it was, from your side, and whether you have answered.
  const tagFor = (group: Group) => (group.kind === 'session-tag' ? sessionTags.find((t) => t.taggedId === currentUserId && t.sessionId === group.targetId) : undefined);
  // Rows glide and fade only around a row you answer yourself (a follow request, a tag, a group invite). On the phone a glide
  // started by anything else (rows coming in or put together again, a refresh, the page covered or left mid-move)
  // could leave rows drawn over each other with a gap below them, and a row that went drawn on over its
  // replacement (owner, Nov 4: "Fix this"), so there rows simply take their new places. The website glides as before.
  const [closing, setClosing] = useState(false);
  const closingEnd = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (closingEnd.current) clearTimeout(closingEnd.current); }, []);
  // The new looks: A never glides (a row changes in place, one that goes simply goes and the rest close up at once);
  // B only around a row you answer, the way an iPhone list deletes a row, on the website as on the phone.
  const glide = LOOK === 'A' ? false : LOOK === 'B' ? closing : Platform.OS === 'web' || closing;
  // Where takeAway and its two helpers below hand out no glide at all.
  const noGlide = LOOK === 'A' || (LOOK === 'today' && Platform.OS === 'web');
  const takeAway = (go: () => void) => {
    if (noGlide) { go(); return; }
    // The rows are handed their glide with this draw; the row goes a frame later, once they have it.
    setClosing(true);
    requestAnimationFrame(go);
    if (closingEnd.current) clearTimeout(closingEnd.current);
    closingEnd.current = setTimeout(() => setClosing(false), 700);
  };
  // The same for an answer that waits on the server (a tag, a group invite): the glide is handed out a frame before
  // the answer goes, held while it is out, and ends 700 ms after it is back, so its row closes up as smoothly as today.
  const holdGlide = async () => {
    if (noGlide) return;
    if (closingEnd.current) clearTimeout(closingEnd.current);
    setClosing(true);
    await new Promise<void>((done) => requestAnimationFrame(() => done()));
  };
  const releaseGlide = () => {
    if (noGlide) return;
    if (closingEnd.current) clearTimeout(closingEnd.current);
    closingEnd.current = setTimeout(() => setClosing(false), 700);
  };
  // Which tag is being answered, and which way, so only that button spins.
  const [answering, setAnswering] = useState<{ id: string; accept: boolean } | null>(null);
  const answerTag = async (tagId: string, accept: boolean) => {
    if (answering) return;
    setAnswering({ id: tagId, accept });
    await holdGlide();
    try {
      await actions.respondSessionTag(tagId, accept);
      // The new looks say it in the row itself ("Accepted · …", tagState), not in a note dropping in.
      if (!PLAIN) showToast(accept ? { title: 'Tag accepted', body: 'It’s in your sessions too.', icon: 'checkmark-circle-outline' } : { title: 'Tag declined', body: 'Your name stays off their posts.', icon: 'close-circle-outline' });
    } catch (e) {
      showToast({ title: 'That didn’t go through', body: e instanceof Error ? e.message : undefined, icon: 'alert-circle-outline' });
    }
    setAnswering(null);
    releaseGlide();
  };
  // Join / Not now on an invite to a group, while it is still open (migration 181).
  const inviteFor = (group: Group) => (group.kind === 'group-invite' ? feedGroupInvites.find((i) => i.groupId === group.targetId) : undefined);
  const [answeringInvite, setAnsweringInvite] = useState<{ id: string; accept: boolean } | null>(null);
  // The new looks: what a Join did, said in its row ("You’re in Silver Lake sunrise. …") for as long as the page is open.
  const [joined, setJoined] = useState<Record<string, string>>({});
  const answerInvite = async (groupId: string, name: string, accept: boolean) => {
    if (answeringInvite) return;
    setAnsweringInvite({ id: groupId, accept });
    await holdGlide();
    const out = await actions.answerFeedGroupInvite(groupId, accept);
    setAnsweringInvite(null);
    releaseGlide();
    if (out.ok && PLAIN) {
      const said = joinResult(out.outcome, name);
      if (said) setJoined((was) => ({ ...was, [groupId]: `${said.title}. ${said.body}` }));
    } else if (out.ok) toastForJoin(out.outcome, name);
    else showToast({ title: out.error, icon: out.word === 'group_limit' ? 'people-outline' : 'alert-circle-outline', long: out.word === 'group_limit' });
  };
  // "Replied to your comment" opens the comments at that reply, its thread
  // unfolded. The reply is the one by that person on that post with the same
  // words (the notification keeps them), else the nearest in time. A post or
  // Instant not loaded here opens on its own page instead, which fetches it.
  const replyAt = (group: Group): { kind: 'post' | 'hit'; id: string; at?: string } | null => {
    if (group.kind !== 'comment-reply') return null;
    const kind = group.targetKind === 'hit' ? 'hit' : 'post';
    if (!(kind === 'hit' ? stories.some((st) => st.id === group.targetId) : posts.some((p) => p.id === group.targetId))) return null;
    const flat = (text: string) => { const f = text.replace(/\s+/g, ' ').trim(); return f.length > 80 ? `${f.slice(0, 79)}…` : f; };
    const when = Date.parse(group.createdAt);
    const theirs = comments.filter((c) => c.postId === group.targetId && c.authorId === group.actorIds[0] && c.parentId);
    const reply = theirs.find((c) => group.preview !== undefined && flat(c.body) === group.preview)
      ?? [...theirs].sort((a, b) => Math.abs(Date.parse(a.createdAt) - when) - Math.abs(Date.parse(b.createdAt) - when))[0];
    return { kind, id: group.targetId, ...(reply ? { at: reply.id } : {}) };
  };
  // Someone is in for your hit: the hit's group chat, when it is here to open.
  const hitChatFor = (group: Group): string | undefined => {
    if (group.kind !== 'hit-join') return undefined;
    const chat = hitRequests.find((h) => h.id === group.targetId)?.conversationId;
    return chat && conversations.some((c) => c.id === chat) ? chat : undefined;
  };
  // A hit you were in, called off: its chat, where the line about it is and a new time can be
  // found (the phone alert opens it too). The hit itself has left the lists, so the chat is
  // found by that line. Not here (you left it since): the hit's page, which says it was called off.
  const calledOffChatFor = (group: Group): string | undefined => {
    if (group.kind !== 'hit-called-off') return undefined;
    const chat = hitRequests.find((h) => h.id === group.targetId)?.conversationId
      ?? messages.find((m) => m.event?.type === 'called-off' && m.event.hitId === group.targetId)?.conversationId;
    return chat && conversations.some((c) => c.id === chat) ? chat : undefined;
  };
  // "liked your clip", "liked your photo": the verb names what was liked, not just "post".
  const verbFor = (group: Group) => {
    // Several found at once: "Tap to log.", until none is waiting any more.
    if (group.found) {
      const statuses = group.found.activityIds.map((id) => detectedActivities.find((a) => a.id === id)?.status);
      if (statuses.every((st) => st === 'logged')) return 'All logged.';
      return statuses.every((st) => st === 'logged' || st === 'dismissed') ? 'Nothing left to log.' : PLAIN ? '' : 'Tap to log.';
    }
    if (group.kind === 'milestone') return `just passed ${group.preview ?? 'a milestone'}`;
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
    // "Robert is playing at Rowena Courts", "Robert and Sam are playing at …" (the court is the row's preview).
    if (group.kind === 'friend-court') return `${group.actorIds.length > 1 ? 'are' : 'is'} playing at ${group.preview ?? 'a court'}`;
    // A workout you have since logged (the tap opens the post for it), hidden or gone: no longer "Tap to log it".
    if (group.kind === 'activity') {
      const now = nowOf(detectedActivities.find((a) => a.id === group.targetId));
      if (now) return now.verb;
    }
    // "Your week on court 6h 15m, 4 sessions — up 2h. Best streak yet.": the server's line, as the phone alert said it.
    // The new looks: "9h 38m, 8 sessions. Up 6h 38m." (no dash, no cheer; recapWords).
    if (group.kind === 'weekly-recap') return (PLAIN && group.preview ? recapWords(group.preview) : LESS_AI && group.preview ? group.preview.replace(/\.\s.*$/, '.') : group.preview) ?? 'is ready';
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
    // A kind this build does not know yet (a newer server) still reads as a sentence.
    if (group.kind !== 'like' && group.kind !== 'comment' && group.kind !== 'share') return VERB[group.kind] ?? 'updated';
    const act = group.kind === 'like' ? 'liked' : group.kind === 'comment' ? 'commented on' : 'shared';
    if (group.targetKind === 'hit') return `${act} your Instant`;
    if (group.targetKind === 'question') return `${act} your thread`;
    const post = postsById.get(group.targetId);
    const thing = !post ? 'post' : post.kind === 'clip' ? 'clip' : post.videoUrl ? 'video' : post.imageUrl ? 'photo' : 'post';
    return `${act} your ${thing}`;
  };

  // Nothing from someone you blocked: their likes, follows and comments go with them.
  // Nothing about an Instant while Instants are hidden (features/stories/instantsSwitch): the row would open nothing.
  const instantsOn = useInstantsOn();
  const mine = useMemo(
    () => withoutInstantRows(notifications.filter((n) => n.userId === currentUserId && !blockedIds.includes(n.actorId)), instantsOn),
    [notifications, currentUserId, blockedIds, instantsOn],
  );

  // Every row that was new while this page has been open keeps its tint until you leave, however
  // often the rows are put together again (more rows coming in, or your sessions loading after them).
  const newWhileOpen = useRef(new Set<string>());
  // A hit-match Message waits on a server check; a second tap meanwhile must not open the chat twice.
  const openingChat = useRef(false);
  for (const n of mine) if (!n.read) newWhileOpen.current.add(n.id);
  const fresh = (n: Notification) => !n.read || newWhileOpen.current.has(n.id);

  // Snapshot on first render so rows do not lose their tint as we mark them read.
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
            // The iPhone list (B) has no New: rows sit by time, an unread one keeps Mail's dot instead.
            section: sectionFor(LOOK !== 'B' && unread, burst.createdAt),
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
      const key = n.kind === 'follow' || n.kind === 'follow-request' || n.kind === 'follow-accepted'
        ? `${n.kind}:${n.actorId}`
        : n.kind === 'like' || n.kind === 'upvote' || n.kind === 'share' || n.kind === 'helpful'
          ? (fresh(n) ? `${n.kind}-new:${n.targetKind}:${n.targetId}:${day}` : `${n.kind}:${n.targetKind}:${n.targetId}:${day}`)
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
        section: sectionFor(LOOK !== 'B' && fresh(n), n.createdAt),
        kind: n.kind,
        targetId: n.targetId,
        targetKind: n.targetKind,
        actorIds: [n.actorId],
        createdAt: n.createdAt,
        // The server's stand-in for an Instant with no caption; the row already says what it was.
        preview: n.preview === 'your hit' ? undefined : n.kind === 'activity' && n.preview ? shortLength(n.preview) : hitWords(n.kind, n.preview),
        unread: fresh(n),
      });
    }
    return [...byTarget.values()].sort((a, b) => SECTIONS.indexOf(a.section) - SECTIONS.indexOf(b.section) || Date.parse(b.createdAt) - Date.parse(a.createdAt));
    // Deliberately keyed on length only: re-grouping on every row marked read is
    // not needed (the tint is kept above either way).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mine.length, followRequests.length, detectedActivities.length]);

  // The post each row is about, small on the right the way Instagram's inbox
  // shows it, so "liked your clip" says which clip. Posts the app hasn't
  // loaded (older ones) are asked for once, just their picture.
  // null: asked, and the post is gone (deleted, or never there), so the row shows no picture.
  const [thumbs, setThumbs] = useState<Record<string, { thumb?: string; kind: PostKind } | null>>({});
  useEffect(() => {
    const missing = [...new Set(groups.filter((g) => g.targetKind === 'post' && !postsById.has(g.targetId) && !(g.targetId in thumbs)).map((g) => g.targetId))];
    if (!missing.length) return;
    let on = true;
    void actions.loadPostThumbs(missing).then((found) => {
      if (on) setThumbs((t) => ({ ...t, ...Object.fromEntries(missing.map((id) => [id, found[id] ?? null])) }));
    });
    return () => { on = false; };
  }, [groups, posts, actions]); // eslint-disable-line react-hooks/exhaustive-deps
  const thumbFor = (group: Group): { uri?: string; clip: boolean; words: boolean; seed: string; pending?: boolean } | null => {
    const seed = group.targetId;
    if (group.targetKind === 'post') {
      const p = postsById.get(group.targetId);
      if (p) return { uri: p.thumbnailUrl ?? p.imageUrl, clip: p.kind === 'clip', words: p.kind === 'note' && !p.imageUrl && !p.videoUrl, seed };
      // Still being asked for: its slot is kept, plain, so the row's words don't rewrap when the picture lands (sweep, Nov 30).
      // (A demo build asks nothing: its answer is always none, so it keeps no slot.)
      if (isSupabaseConfigured && !(group.targetId in thumbs)) return { clip: false, words: false, seed, pending: true };
      const t = thumbs[group.targetId];
      return t ? { uri: t.thumb, clip: t.kind === 'clip', words: t.kind === 'note' && !t.thumb, seed } : null;
    }
    if (group.targetKind === 'hit') {
      const st = stories.find((x) => x.id === group.targetId);
      return st ? { uri: st.thumbnailUrl ?? st.imageUrl, clip: !!st.videoUrl, words: false, seed } : null;
    }
    return null;
  };

  // Anything that came in since the app last asked shows first (as new), then all of it counts as seen.
  // A slow connection never holds up the badge: after a moment it is all marked seen anyway, and again once the ask lands.
  useEffect(() => {
    const t = setTimeout(() => actions.markNotificationsRead(), 1500);
    void actions.catchUpNotifications().finally(() => { clearTimeout(t); actions.markNotificationsRead(); });
    return () => clearTimeout(t);
  }, [actions]);

  const nameOf = (id: string) => usersById.get(id)?.name ?? 'Someone';
  const photoOf = (id: string) => usersById.get(id)?.avatarUrl;
  // The face's colours, the same as on their profile and in every sheet they open.
  const seedOf = (id: string) => usersById.get(id)?.avatarSeed ?? id;
  // The first screenful with the page, every row once it has slid in (see useArrived). The headings
  // still look one row back in `groups`: the rows drawn are always its first ones.
  const arrived = useArrived();
  const shownGroups = arrived ? groups : groups.slice(0, FIRST_ROWS);
  // A take-down's or a kept review's reason and thing, from the row's own words.
  const reasonOf = (group: Group) => (group.kind === 'removed' ? removedNotice(group.preview).reason : reviewNotice(group.preview).reason);
  const thingOf = (group: Group) => (group.kind === 'removed' ? removedNotice(group.preview).thing : reviewNotice(group.preview).thing);
  // Who asked for a review, by the handle in its words (an admin's row is filed "from" the admin).
  const askerOf = (group: Group) => {
    const handle = reviewAsk(group.preview).who.replace(/^@/, '').toLowerCase();
    return users.find((u) => u.handle.toLowerCase() === handle);
  };
  // Where a row's tap goes (every look).
  const openRow = (group: Group) => {
    const reply = replyAt(group);
    if (reply) { router.push({ pathname: '/comments', params: reply }); return; }
    if (group.kind === 'court-activity') { openFollowedCourt(group.targetId); return; }
    if (group.kind === 'friend-court') { void openFriendCourt(group); return; }
    const calledOff = calledOffChatFor(group);
    if (calledOff) { router.push(`/messages/${calledOff}`); return; }
    const to = routeFor(group, hitRequests);
    // "Clip posted" and the like open Home: goHome closes this page down to the
    // tabs. Never '/', the splash screen's address too, which opened a second app on top.
    // (Discover in the Feed's place, DISCOVER: your post brought to the top of Posts, or where it does show: revealPost.)
    if (to === '/' && DISCOVER && group.kind === 'posted') { goHome(); revealPost(group.targetId); }
    else if (to === '/') { goHome(); requestScrollToTop('/'); }
    // A post: straight to its author's feed when it is here (openPost), so no empty page slides in first.
    else if (group.targetKind === 'post' && to === `/post/${group.targetId}`) openPost(posts.find((p) => p.id === group.targetId), group.targetId);
    else router.push(to);
  };
  // Message, on someone after the same game (hit-match), every look.
  const messageFrom = async (who: string) => {
    // Locked (checked with the server first), it says why in a note that stays to be read.
    if (openingChat.current) return;
    openingChat.current = true;
    try {
      const lock = await actions.messageLock(who);
      if (lock) { showToast({ title: lock, icon: 'lock-closed-outline', long: true }); return; }
      router.push(`/messages/${actions.openConversationWith(who)}`);
    } finally { openingChat.current = false; }
  };
  // The new looks (PLAIN): a person's face, by id.
  const personOf = (id: string) => ({ name: nameOf(id), seed: seedOf(id), uri: photoOf(id) });
  // The new looks: the post's picture, with no stand-in tile (no court glyph, no speech mark) and no fade. A post this
  // phone has not loaded keeps its room, empty, from the first frame, and keeps it once asked (picture or not), so the
  // row's words never re-wrap when the answer lands. A post known to have no picture has none.
  const plainThumbFor = (group: Group): Thumb | null => {
    if (group.targetKind === 'post') {
      const p = postsById.get(group.targetId);
      if (p) { const uri = p.thumbnailUrl ?? p.imageUrl; return uri ? { uri, clip: p.kind === 'clip' } : null; }
      if (isSupabaseConfigured && !(group.targetId in thumbs)) return { clip: false };
      const t = thumbs[group.targetId];
      if (t === undefined) return null;
      return t?.thumb ? { uri: t.thumb, clip: t.kind === 'clip' } : { clip: false };
    }
    if (group.targetKind === 'hit') {
      const st = stories.find((x) => x.id === group.targetId);
      const uri = st?.thumbnailUrl ?? st?.imageUrl;
      return st && uri ? { uri, clip: !!st.videoUrl } : null;
    }
    return null;
  };
  // The new looks: what the row is about, in the server's words, after its verb: the same words today's row has on
  // its line under the verb (a take-down's way to the rules goes under the sentence, see below).
  const plainDetail = (group: Group, tag: ReturnType<typeof tagFor>): string | null => {
    if (group.kind === 'session-tag') return tag ? [tagState(tag), yourResult(tag), shortDay(tag.day), duration(tag.minutes)].filter(Boolean).join(' · ') : null;
    if (group.found) return foundLine(group.found.activityIds, group.found.previews, detectedActivities);
    if (group.kind === 'removed' || (group.kind === 'review' && !reviewNotice(group.preview).restored)) return reasonOf(group) ? `Reason: ${reasonOf(group)}` : null;
    if (group.kind === 'review') return 'Thanks for asking. It’s back where it was.';
    if (group.kind === 'review-request' || group.kind === 'group-invite' || group.kind === 'friend-court') return null;
    return group.preview && group.kind !== 'milestone' && group.kind !== 'weekly-recap' && group.preview !== INVITE_LINE ? group.preview : null;
  };

  return (
    // The new looks: the phone's own pull to refresh (Screen systemRefresh; none in a browser) and no colour wash behind the top.
    <Screen title="Notifications" compactTitle onBack={() => goBack()} onRefresh={PLAIN || !isDesktopBrowser() ? actions.refresh : undefined} systemRefresh={!!PLAIN} wash={PLAIN ? false : undefined}>
      {PLAIN && welcome.shown && currentUser ? (
        // The welcome in the new looks: CourtSide's one face, the same words and the same one next step.
        <View style={groups.length ? styles.welcomeGap : null}>
          <PlainRow
            look={PLAIN}
            face={{ kind: 'app' }}
            who={`Welcome, ${currentUser.name.split(' ')[0]}.`}
            verb=""
            detail={welcomeStep.line}
            join=". "
            time=""
            unread={welcomeTint}
            first
            label={`Welcome, ${currentUser.name.split(' ')[0]}. ${welcomeStep.line}`}
            trailing={<PlainButton look={PLAIN} ask={{ label: welcomeStep.label, a11y: welcomeStep.label, onPress: welcomeStep.go }} main />}
          />
        </View>
      ) : null}
      {PLAIN && unsure.length && autoLogSharing !== undefined ? (
        <View style={styles.welcomeGap}>
          <PlainRow
            look={PLAIN}
            face={{ kind: 'app' }}
            who="Was this tennis?"
            verb=""
            detail={`${unsure.length === 1 ? '1 session' : `${unsure.length} sessions`} from your ${unsure.every((a) => a.source === 'fitbit') ? 'Fitbit' : 'tracker'}, filed as Sport.`}
            join=". "
            time=""
            unread
            first
            label={`Was this tennis? ${unsure.length === 1 ? '1 session' : `${unsure.length} sessions`} filed as Sport.`}
            trailing={<PlainButton look={PLAIN} ask={{ label: unsure.length === 1 ? 'Yes' : `Yes, all ${unsure.length}`, a11y: unsure.length === 1 ? 'Yes, this was tennis' : `Yes, these ${unsure.length} were tennis`, busy: unsureBusy, disabled: unsureBusy, onPress: () => { void yesAll(); } }} main />}
          />
        </View>
      ) : null}
      {!PLAIN && welcome.shown && currentUser ? (
        // From CourtSide itself: who it is to, and one next step, the same one
        // the map leads with. A teen's friends (on Find Players, where their
        // friends card is; never the invite sheet's poster), the invite sheet
        // where nobody near an adult is on the map yet, else Find Players.
        <View style={[styles.row, welcomeTint && styles.rowUnread, groups.length ? styles.welcomeGap : null]}>
          <View style={[styles.brandFace, welcomeTint && styles.brandFaceOnTint]}><BrandMark size={24} /></View>
          <View style={styles.body}>
            <Text style={styles.who}>Welcome, {currentUser.name.split(' ')[0]}.</Text>
            <Text maxFontSizeMultiplier={TextScale.BODY} style={styles.preview} numberOfLines={2}>{welcomeStep.line}</Text>
          </View>
          {/* 32 drawn, 44 to the finger. */}
          <Pressable accessibilityRole="button" accessibilityLabel={welcomeStep.label} hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }} onPress={welcomeStep.go} style={({ pressed }) => [styles.accept, pressed && { opacity: PRESS_DIM }]}>
            <Text style={styles.acceptText}>{welcomeStep.label}</Text>
          </Pressable>
        </View>
      ) : null}
      {!PLAIN && unsure.length && autoLogSharing !== undefined ? (
        // Fitbit files tennis as "Sport" (migration 185); a yes logs every one waiting, and after two yeses
        // its Sport sessions log themselves as tennis (migration 193; owner, Oct 27: "mutuals default auto log fitbit.").
        // Only once the database has 193 (its settings row says so), so the button never says "Couldn't".
        <View style={[styles.row, styles.rowUnread, styles.welcomeGap]}>
          <View style={[styles.brandFace, styles.brandFaceOnTint]}><BrandMark size={24} /></View>
          <View style={styles.body}>
            <Text style={styles.who}>Was this tennis?</Text>
            <Text maxFontSizeMultiplier={TextScale.BODY} style={styles.preview} numberOfLines={2}>{`${unsure.length === 1 ? '1 session' : `${unsure.length} sessions`} from your ${unsure.every((a) => a.source === 'fitbit') ? 'Fitbit' : 'tracker'}, filed as Sport.`}</Text>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel={unsure.length === 1 ? 'Yes, this was tennis' : `Yes, these ${unsure.length} were tennis`} accessibilityState={{ busy: unsureBusy }} disabled={unsureBusy} hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }} onPress={() => { void yesAll(); }} style={({ pressed }) => [styles.accept, pressed && { opacity: PRESS_DIM }]}>
            {unsureBusy ? <ActivityIndicator size="small" color={colors.brandInk} /> : <Text style={styles.acceptText}>{unsure.length === 1 ? 'Yes' : `Yes, all ${unsure.length}`}</Text>}
          </Pressable>
        </View>
      ) : null}
      {groups.length === 0 && PLAIN ? (
        // The new looks: simply there, no fade in; one sentence, the way on kept.
        <EmptyState
          still
          icon="notifications-outline"
          title={welcome.shown ? 'Nothing else yet' : 'Nothing yet'}
          body="Likes, comments and follows show up here."
          action={welcome.shown ? undefined : { label: 'Find players', onPress: findPlayers }}
        />
      ) : groups.length === 0 ? (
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
            const who =
              group.kind === 'milestone'
                ? (postsById.get(group.targetId)?.kind === 'clip' ? 'Your clip' : 'Your post')
                : group.kind === 'posted'
                ? (group.preview?.startsWith('Instant') || group.preview?.startsWith('Hit')) ? 'Your Instant' : group.targetKind === 'question' ? 'Your question' : 'Your post'
                : group.kind === 'coach-application' || group.kind === 'refund' || group.kind === 'removed' || group.kind === 'review' ? 'CourtSide'
                : group.kind === 'review-request' ? reviewAsk(group.preview).who
                : group.kind === 'weekly-recap' ? 'Your week on court'
                : group.found ? `${foundTitle(group.found.activityIds.length, allTennis(group.found.activityIds, group.found.previews, detectedActivities))}.`
                : group.kind === 'activity' ? (nowOf(activity)?.who ?? detectedWho(group.preview, activity?.sport))
                : rest.length === 0
                ? nameOf(first)
                : rest.length === 1
                  ? `${nameOf(first)} and ${nameOf(rest[0])}`
                  : `${nameOf(first)}, ${nameOf(rest[0])} and ${rest.length - 1} ${rest.length - 1 === 1 ? 'other' : 'others'}`;
            const heading = index === 0 || groups[index - 1].section !== group.section ? group.section : null;
            // A hidden session (or one gone from the tracker) has nothing to open: the row stays, as a record of the alert.
            const dead = group.kind === 'activity' && nowOf(activity)?.opens === false;
            const thumb = thumbFor(group);
            const hitChat = hitChatFor(group);
            const tag = tagFor(group);
            const groupInvite = inviteFor(group);
            const verb = verbFor(group);

            if (PLAIN) {
              // The new looks (features/notifications/PlainRow): the same row, said and drawn plainly.
              const detail = plainDetail(group, tag);
              const join: Join = THEIR_WORDS.has(group.kind) ? ': ' : '. ';
              const asker = group.kind === 'review-request' ? askerOf(group) : undefined;
              const face: Face = asker ? { kind: 'person', who: { name: asker.name, seed: asker.avatarSeed, uri: asker.avatarUrl } }
                : FROM_COURTSIDE.has(group.kind) ? { kind: 'app' }
                : rest.length ? { kind: 'pair', front: personOf(first), back: personOf(rest[0]) }
                : { kind: 'person', who: personOf(first) };
              const plainThumb = plainThumbFor(group);
              const trailing = group.kind === 'hit-match' && first && first !== currentUserId
                ? <PlainButton look={PLAIN} main={PLAIN === 'B'} ask={{ label: 'Message', a11y: `Message ${nameOf(first)}`, onPress: () => { void messageFrom(first); } }} />
                : hitChat
                  ? <PlainButton look={PLAIN} main={PLAIN === 'B'} ask={{ label: 'Chat', a11y: 'Open the hit\'s chat', onPress: () => router.push(`/messages/${hitChat}`) }} />
                  : (group.kind === 'follow' || group.kind === 'joined' || group.kind === 'map-new-player') && first && first !== currentUserId
                    ? <PlainFollow look={PLAIN} following={followingIds.includes(first)} userId={first} name={nameOf(first).split(' ')[0]} onPress={() => { const u = users.find((x) => x.id === first); if (u && followingIds.includes(first)) confirmUnfollow(u, () => actions.toggleFollow(first)); else actions.toggleFollow(first); }} />
                    : plainThumb ? <PlainThumb look={PLAIN} thumb={plainThumb} /> : null;
              const ruled = group.kind === 'removed' || (group.kind === 'review' && !reviewNotice(group.preview).restored);
              // What a screen reader hears: the sentence, then how long ago ("Tennis detected. 1h 24m · from your WHOOP. 1 hour ago").
              const head = [who, verb].filter(Boolean).join(' ');
              const said = (detail ? `${head}${/[.?!:…]$/.test(head) ? '' : join === ': ' ? ':' : '.'} ${detail}` : head).replace(/[.\s]+$/, '');
              const below = (
                <>
                  {ruled ? (
                    <View style={styles.whyRow}>
                      <Text maxFontSizeMultiplier={TextScale.BODY} style={styles.plainWhy}>Why? </Text>
                      <Pressable accessibilityRole="link" accessibilityLabel="Why? See the rules" hitSlop={{ top: 12, bottom: 12, left: 4, right: 8 }} onPress={() => openRules(reasonFromLabel(reasonOf(group)), thingOf(group))} style={({ pressed }) => pressed && { opacity: PRESS_DIM }}>
                        <Text maxFontSizeMultiplier={TextScale.BODY} style={styles.plainWhyLink}>See the rules</Text>
                      </Pressable>
                    </View>
                  ) : null}
                  {group.kind === 'group-invite' && joined[group.targetId] ? <PlainNote words={joined[group.targetId]} /> : null}
                  {tag?.status === 'pending' && !tag.dropped ? (
                    <Animated.View exiting={glide ? ROW_OUT : undefined}>
                      <PlainAsks
                        look={PLAIN}
                        yes={{ label: 'Accept', a11y: `Accept ${nameOf(first)}’s tag`, busy: answering?.id === tag.id && answering.accept, disabled: !!answering, onPress: () => { void answerTag(tag.id, true); } }}
                        no={{ label: 'Decline', a11y: `Decline ${nameOf(first)}’s tag`, busy: answering?.id === tag.id && !answering.accept, disabled: !!answering, onPress: () => { void answerTag(tag.id, false); } }}
                      />
                    </Animated.View>
                  ) : null}
                  {groupInvite ? (
                    <Animated.View exiting={glide ? ROW_OUT : undefined}>
                      <PlainAsks
                        look={PLAIN}
                        yes={{ label: 'Join', a11y: `Join ${groupInvite.name}`, busy: answeringInvite?.id === groupInvite.groupId && answeringInvite.accept, disabled: !!answeringInvite, onPress: () => { void answerInvite(groupInvite.groupId, groupInvite.name, true); } }}
                        no={{ label: 'Not now', a11y: `Not now, ${groupInvite.name}`, busy: answeringInvite?.id === groupInvite.groupId && !answeringInvite.accept, disabled: !!answeringInvite, onPress: () => { void answerInvite(groupInvite.groupId, groupInvite.name, false); } }}
                      />
                    </Animated.View>
                  ) : null}
                  {group.kind === 'follow-request' && followRequests.some((r) => r.fromId === first && r.toId === currentUserId) ? (
                    <Animated.View exiting={glide ? ROW_OUT : undefined}>
                      <PlainAsks
                        look={PLAIN}
                        yes={{ label: 'Accept', a11y: `Accept ${nameOf(first)}`, onPress: () => takeAway(() => actions.acceptFollowRequest(first)) }}
                        no={{ label: 'Decline', a11y: `Decline ${nameOf(first)}`, onPress: () => takeAway(() => actions.declineFollowRequest(first)) }}
                      />
                    </Animated.View>
                  ) : null}
                </>
              );
              return [
                heading ? (
                  <Animated.View key={`heading:${heading}`} layout={glide ? ROW_GLIDE : undefined} exiting={glide ? ROW_OUT : undefined}>
                    <PlainHeading look={PLAIN} words={heading} first={index === 0} />
                  </Animated.View>
                ) : null,
                <Animated.View key={group.key} layout={glide ? ROW_GLIDE : undefined} exiting={glide ? ROW_OUT : undefined}>
                  <PlainRow
                    look={PLAIN}
                    face={face}
                    who={who}
                    verb={verb}
                    detail={detail}
                    join={join}
                    time={relativeTime(group.createdAt)}
                    unread={group.unread}
                    first={!!heading}
                    dead={dead}
                    onPress={() => openRow(group)}
                    label={`${group.unread ? 'New. ' : ''}${said}. ${agoInWords(group.createdAt)}`}
                    // With no "Tap to log it.", a screen reader still hears what the tap does.
                    hint={group.kind === 'activity' && !dead && !verb ? (group.found ? 'Log them' : 'Log it') : undefined}
                    trailing={trailing}
                    below={below}
                  />
                </Animated.View>,
              ];
            }

            // The heading is its own piece, keyed by its words: when the row under it goes, the next row
            // takes it over without it fading out and jumping back in.
            return [
              heading ? (
                <Animated.View key={`heading:${heading}`} layout={glide ? ROW_GLIDE : undefined} exiting={glide ? ROW_OUT : undefined}>
                  <Text style={[styles.heading, index > 0 && { marginTop: spacing.lg }]}>{heading}</Text>
                </Animated.View>
              ) : null,
              <Animated.View key={group.key} layout={glide ? ROW_GLIDE : undefined} exiting={glide ? ROW_OUT : undefined}>
              <Pressable
                accessibilityRole={dead ? 'text' : 'link'}
                accessibilityLabel={`${who} ${verb}`}
                // The hand-made look drops "Tap to log it." from a found workout's row: a screen reader still hears what the tap does.
                accessibilityHint={LESS_AI && group.kind === 'activity' && !dead && !verb ? 'Log it' : undefined}
                disabled={dead}
                onPress={() => openRow(group)}
                style={({ pressed }) => [styles.row, !heading && index > 0 && styles.rowLine, group.unread && styles.rowUnread, pressed && !dead && styles.rowPressed]}
              >
                <View>
                  {/* Two faces, overlapped, when more than one person did it. */}
                  {group.kind === 'weekly-recap' ? (
                    // Your own week: its bars in a brand disc, no badge.
                    LESS_AI && recapHours(group.preview) ? (
                      // The week's real hours where the chart was (Oct 24).
                      <View style={styles.brandFace}><Text maxFontSizeMultiplier={1.2} style={styles.recapHours}>{recapHours(group.preview)}</Text></View>
                    ) : <View style={[styles.brandFace, styles.recapFace]}><Ionicons name="stats-chart" size={20} color={colors.brandInk} /></View>
                  ) : group.kind === 'review-request' && askerOf(group) ? (
                    // The player who asked, when this phone knows them by their handle.
                    <Avatar name={askerOf(group)!.name} seed={askerOf(group)!.avatarSeed} uri={askerOf(group)!.avatarUrl} size={44} />
                  ) : group.kind === 'coach-application' || group.kind === 'refund' || group.kind === 'activity' || group.kind === 'removed' || group.kind === 'review' || group.kind === 'review-request' ? (
                    // From CourtSide itself: the mark, not a person's face.
                    // On an unread row the tint is the disc's own colour: the disc steps up to the card's surface so it still reads as one.
                    <View style={[styles.brandFace, group.unread && styles.brandFaceOnTint]}><BrandMark size={24} /></View>
                  ) : rest.length ? (
                    <View style={styles.pair}>
                      <View style={styles.pairBack}><Avatar name={nameOf(rest[0])} seed={seedOf(rest[0])} uri={photoOf(rest[0])} size={32} /></View>
                      <View style={styles.pairFront}><Avatar name={nameOf(first)} seed={seedOf(first)} uri={photoOf(first)} size={32} /></View>
                    </View>
                  ) : <Avatar name={nameOf(first)} seed={seedOf(first)} uri={photoOf(first)} size={44} />}
                  {group.kind === 'weekly-recap' || (LESS_AI_ROUND2 && group.kind !== 'hit-called-off') ? null : (
                    <View style={[styles.badge, { backgroundColor: colors[icon.tint] }]}>
                      {icon.name === 'hit'
                        ? <HitGlyph size={HIT_BADGE} color={colors.brandInk} rim={colors[icon.tint]} />
                        : <Ionicons name={icon.name} size={11} color={colors.brandInk} />}
                    </View>
                  )}
                </View>

                <View style={styles.body}>
                  <Text style={styles.text}>
                    <Text style={styles.who}>{who}</Text>
                    <Text> {verb}</Text>
                  </Text>
                  {group.kind === 'session-tag' ? (
                    // Where the tag stands first (the one thing that changes), then what it was from your side: "Declined · You won · Sep 30 · 1h 15m".
                    tag ? (
                      <Text maxFontSizeMultiplier={TextScale.BODY} style={styles.preview} numberOfLines={1}>
                        {[tagState(tag), yourResult(tag), shortDay(tag.day), duration(tag.minutes)].filter(Boolean).join(' · ')}
                      </Text>
                    ) : null
                  ) : group.found ? (
                    // What they were, newest first, and where from: "Run, Tennis, Walk and 2 more · from your Apple Watch".
                    <Text maxFontSizeMultiplier={TextScale.BODY} style={styles.preview} numberOfLines={2}>{foundLine(group.found.activityIds, group.found.previews, detectedActivities)}</Text>
                  ) : group.kind === 'removed' || (group.kind === 'review' && !reviewNotice(group.preview).restored) ? (
                    // The reason (the whole sentence is already the row's words), then the way to the rule
                    // it broke: "Something else" opens the rules at the top, where a plain removal is explained.
                    <>
                      {reasonOf(group) ? <Text maxFontSizeMultiplier={TextScale.BODY} style={styles.preview} numberOfLines={2}>Reason: {reasonOf(group)}</Text> : null}
                      <View style={styles.whyRow}>
                        <Text maxFontSizeMultiplier={TextScale.BODY} style={styles.preview}>Why? </Text>
                        <Pressable accessibilityRole="link" accessibilityLabel="Why? See the rules" hitSlop={{ top: 8, bottom: 8, left: 4, right: 8 }} onPress={() => openRules(reasonFromLabel(reasonOf(group)), thingOf(group))} style={({ pressed }) => pressed && { opacity: PRESS_DIM }}>
                          <Text style={styles.whyLink}>See the rules</Text>
                        </Pressable>
                      </View>
                    </>
                  ) : group.kind === 'review' ? (
                    <Text maxFontSizeMultiplier={TextScale.BODY} style={styles.preview} numberOfLines={2}>Thanks for asking. It’s back where it was.</Text>
                  ) : group.kind === 'review-request' || group.kind === 'group-invite' || group.kind === 'friend-court' ? null : group.preview && group.kind !== 'milestone' && group.kind !== 'weekly-recap' && group.preview !== INVITE_LINE ? (
                    <Text maxFontSizeMultiplier={TextScale.BODY} style={styles.preview} numberOfLines={1}>
                      {group.preview}
                    </Text>
                  ) : null}
                  <Text style={styles.time}>{relativeTime(group.createdAt)}</Text>
                  {tag?.status === 'pending' && !tag.dropped ? (
                    <View style={styles.askRow}>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Accept ${nameOf(first)}’s tag`}
                        accessibilityState={{ busy: answering?.id === tag.id && answering.accept, disabled: !!answering }}
                        disabled={!!answering}
                        onPress={() => { void answerTag(tag.id, true); }}
                        style={({ pressed }) => [styles.accept, styles.answerBox, (pressed || (!!answering && !(answering.id === tag.id && answering.accept))) && styles.answerDim]}
                      >
                        {answering?.id === tag.id && answering.accept ? <ActivityIndicator size="small" color={colors.brandInk} /> : <Text style={styles.acceptText}>Accept</Text>}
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
                  {groupInvite ? (
                    <View style={styles.askRow}>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Join ${groupInvite.name}`}
                        accessibilityState={{ busy: answeringInvite?.id === groupInvite.groupId && answeringInvite.accept, disabled: !!answeringInvite }}
                        disabled={!!answeringInvite}
                        onPress={() => { void answerInvite(groupInvite.groupId, groupInvite.name, true); }}
                        style={({ pressed }) => [styles.accept, styles.answerBox, (pressed || (!!answeringInvite && !(answeringInvite.id === groupInvite.groupId && answeringInvite.accept))) && styles.answerDim]}
                      >
                        {answeringInvite?.id === groupInvite.groupId && answeringInvite.accept ? <ActivityIndicator size="small" color={colors.brandInk} /> : <Text style={styles.acceptText}>Join</Text>}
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
                  {group.kind === 'follow-request' && followRequests.some((r) => r.fromId === first && r.toId === currentUserId) ? (
                    <Animated.View exiting={glide ? ROW_OUT : undefined} style={styles.askRow}>
                      <Pressable accessibilityRole="button" accessibilityLabel={`Accept ${nameOf(first)}`} onPress={() => takeAway(() => actions.acceptFollowRequest(first))} style={({ pressed }) => [styles.accept, pressed && styles.buttonPressed]}><Text style={styles.acceptText}>Accept</Text></Pressable>
                      <Pressable accessibilityRole="button" accessibilityLabel={`Decline ${nameOf(first)}`} onPress={() => takeAway(() => actions.declineFollowRequest(first))} style={({ pressed }) => [styles.decline, pressed && styles.buttonPressed]}><Text style={styles.declineText}>Decline</Text></Pressable>
                    </Animated.View>
                  ) : null}
                </View>

                {/* Follow back, right from the row, the way Instagram's inbox does it. */}
                {group.kind === 'hit-match' && first && first !== currentUserId ? (
                  // Someone after the same game: the message is one tap away.
                  <Pressable accessibilityRole="button" accessibilityLabel={`Message ${nameOf(first)}`} onPress={() => { void messageFrom(first); }} style={({ pressed }) => [styles.accept, pressed && styles.buttonPressed]}><Text style={styles.acceptText}>Message</Text></Pressable>
                ) : hitChat ? (
                  // In for your hit: straight to the hit's group chat, where the details get sorted.
                  <Pressable accessibilityRole="button" accessibilityLabel="Open the hit's chat" onPress={() => router.push(`/messages/${hitChat}`)} style={({ pressed }) => [styles.accept, pressed && styles.buttonPressed]}><Text style={styles.acceptText}>Chat</Text></Pressable>
                ) : (group.kind === 'follow' || group.kind === 'joined' || group.kind === 'map-new-player') && first && first !== currentUserId ? (
                  <FollowPill small soft={LESS_AI_ROUND2} following={followingIds.includes(first)} userId={first} onPress={() => { const who = users.find((u) => u.id === first); if (who && followingIds.includes(first)) confirmUnfollow(who, () => actions.toggleFollow(first)); else actions.toggleFollow(first); }} name={nameOf(first).split(' ')[0]} />
                ) : thumb ? (
                  <View style={[styles.thumb, !thumb.uri && !thumb.words && !thumb.pending && { backgroundColor: surfaceColorFor(thumb.seed) }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                    {thumb.uri ? <TileCover uri={thumb.uri} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" transition={120} />
                      // A post that is only words: a speech mark where a picture would be.
                      : thumb.words ? <Ionicons name="chatbubble-ellipses-outline" size={18} color={colors.textMuted} />
                      : thumb.pending ? null
                      // A photo or clip with no picture yet: the tinted court tile the app uses everywhere for that.
                      : <CourtGlyph size={14} color={colors.brandInk} />}
                    {thumb.clip ? <View style={styles.thumbPlay}><Ionicons name="play" size={8} color="#fff" /></View> : null}
                  </View>
                ) : group.unread ? <View style={styles.dot} /> : null}
              </Pressable>
              </Animated.View>,
            ];
          })}
        </View>
        </LayoutAnimationConfig>
      )}
    </Screen>
  );
}

/** A row changing place glides there; one that goes fades out. */
const ROW_GLIDE = LinearTransition.duration(240).easing(Easing.bezier(0.25, 0.8, 0.25, 1));
const ROW_OUT = FadeOut.duration(180);

const styleDefinitions = StyleSheet.create({
  // One plain list (Oct 25, "D all for less ai", item 5): rows touch, a thin line between them.
  list: { gap: LESS_AI_ROUND2 ? 0 : 2 },
  brandFace: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.brandDim },
  brandFaceOnTint: LESS_AI_ROUND2 ? {} : { backgroundColor: colors.surface },
  recapFace: { backgroundColor: colors.brand },
  recapHours: { ...typography.smallStrong, color: colors.brand },
  heading: { ...typography.smallStrong, color: colors.text, paddingHorizontal: spacing.sm, paddingBottom: spacing.xs },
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
  text: { ...typography.small, color: colors.text, lineHeight: 19 },
  who: { ...typography.smallStrong, color: colors.text },
  preview: { ...typography.small, color: colors.textMuted },
  whyRow: { flexDirection: 'row', alignItems: 'center' },
  whyLink: { ...typography.smallStrong, color: colors.text },
  // The new looks' way to the rules, at their 15pt.
  plainWhy: { ...typography.body, color: colors.textMuted },
  plainWhyLink: { ...typography.bodyStrong, color: colors.text },
  time: { ...typography.caption, color: colors.textFaint },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.brand },
  // Square like Instagram's, rounded like everything else here.
  thumb: { width: 44, height: 44, borderRadius: 8, overflow: 'hidden', backgroundColor: colors.surfaceAlt, alignItems: 'center', justifyContent: 'center' },
  thumbPlay: { position: 'absolute', right: 3, bottom: 3, width: 14, height: 14, borderRadius: 7, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center' },
  askRow: { flexDirection: 'row', gap: spacing.sm, paddingTop: spacing.xs },
  accept: { paddingHorizontal: spacing.lg, paddingVertical: 7, borderRadius: buttonShape.smallRadius, ...buttonShape.curve, backgroundColor: colors.brand },
  acceptText: { ...typography.smallStrong, color: colors.brandInk },
  decline: { paddingHorizontal: spacing.lg, paddingVertical: 7, borderRadius: buttonShape.smallRadius, ...buttonShape.curve, borderWidth: 1, borderColor: colors.border },
  // A tag's Accept and Decline keep their width while one spins, and dim while pressed or while the other is going through.
  answerBox: { minWidth: 84, minHeight: 32, alignItems: 'center', justifyContent: 'center' },
  answerDim: { opacity: 0.6 },
  declineText: { ...typography.smallStrong, color: colors.text },
});
