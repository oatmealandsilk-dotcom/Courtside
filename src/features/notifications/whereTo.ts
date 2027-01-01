import type {
  Answer, CoachReply, Comment, Conversation, DetectedActivity, HitRequest, ID, Message, Notification, NotificationKind, NotificationTarget, Post, Story, User,
} from '@/data/types';
import { cutLetters } from '@/lib/cutWords';

/*
 * Where every notification takes you (owner, Dec 14: "notifications on the
 * app should route you. If you click something it should take you somewhere
 * wherever makes sense. Like if u made a post if you rather notification it
 * will take you to the post etc").
 *
 * One plain list of answers for everything that tells you something happened,
 * so the four of them can never disagree:
 *   - the Notifications page (whereRow),
 *   - the phone's own alerts (whereAlert: it reads the alert's address and
 *     words into the same kind of row, and asks whereRow),
 *   - the small pop-ups and the posting strip (popUp),
 *   - the message card at the top (popUp.message).
 * Nothing here opens anything or touches the screen: goTo.ts does that, and
 * scripts/where-check.mjs tries every kind (npm run where-check).
 *
 * The rules:
 *   - It opens the thing it is about. About a comment or a reply: the
 *     comments, or the thread, at that very one.
 *   - People are off every map (features/players/mapPeople), so an alert about
 *     a person opens their profile.
 *   - Something that has gone opens the page that says so, never a blank one.
 *   - The server's addresses are kept for older phones; this version turns an
 *     old one into the better page here, so no database change is needed.
 */

// ------------------------------------------------------------ what it needs

/** What the app holds right now. All of it is optional: a tap that opened the app has only the alert's own words to go by. */
export interface Facts {
  currentUserId?: ID | null;
  users?: Pick<User, 'id' | 'name' | 'handle'>[];
  posts?: Pick<Post, 'id' | 'authorId' | 'body' | 'session' | 'autoLogged'>[];
  stories?: Pick<Story, 'id' | 'authorId' | 'caption'>[];
  comments?: Pick<Comment, 'id' | 'postId' | 'authorId' | 'body' | 'createdAt' | 'removed'>[];
  answers?: Pick<Answer, 'id' | 'questionId' | 'authorId' | 'body' | 'createdAt' | 'removed'>[];
  coachReplies?: Pick<CoachReply, 'id' | 'questionId' | 'coachUserId' | 'body' | 'createdAt' | 'removed'>[];
  notifications?: Pick<Notification, 'kind' | 'targetId' | 'targetKind' | 'createdAt' | 'preview' | 'userId'>[];
  hitRequests?: Pick<HitRequest, 'id' | 'authorId' | 'startsAt' | 'place' | 'cancelled' | 'conversationId'>[];
  conversations?: Pick<Conversation, 'id'>[];
  messages?: Pick<Message, 'conversationId' | 'event'>[];
  detectedActivities?: Pick<DetectedActivity, 'id' | 'status' | 'sessionId'>[];
  followedCourts?: { courtId: ID; name?: string }[] | null;
  mutedIds?: ID[];
  /** Whether other players are on the map (features/players/mapPeople): off for now. */
  peopleOnMap?: boolean;
}

/** One comment or reply on a page, when the app does not hold it yet: how the page finds it once it has loaded (lookFor.ts). */
export interface LookFor {
  /** Who wrote it. */
  by?: ID[];
  /** Or their name, as a phone alert gives it. */
  byName?: string;
  /** What it says, as the alert keeps it: on one line, cut at 80 letters. */
  said?: string;
  /** When it happened (ms). */
  when?: number;
  /** Only those exact words will do, never the nearest in time. */
  exact?: boolean;
  /** One of yours that CourtSide took down. */
  removed?: boolean;
}

/** Somewhere in the app. */
export interface Place {
  /** The page's address. Only ever one the whole app has (scripts/where-check.mjs looks for its file). */
  href: string;
  /** One thing on that page it is about, not here yet. */
  look?: LookFor;
  /** A court, to show on the map: where it is may have to be asked first. Not found: `href`. */
  court?: { id: ID; name?: string };
}

/** A notification, from the list or read out of a phone alert. */
export interface Row {
  kind: NotificationKind | (string & {});
  targetId: ID;
  targetKind?: NotificationTarget | (string & {});
  /** Who did it (the newest, when several did). */
  actorId?: ID;
  /** Their name instead, from a phone alert. */
  actorName?: string;
  /** Its words, as the server keeps them. */
  preview?: string;
  createdAt?: string | number;
  /** Several workouts found at once, in one row. */
  found?: ID[];
}

// ------------------------------------------------------------ the pages

const q = encodeURIComponent;

export const toPost = (id: ID) => `/post/${q(id)}`;
/** An Instant ('hit' in the code's own words). */
export const toInstant = (id: ID) => `/hits/${q(id)}`;
/** The comments under a post or an Instant, at one of them. */
export const toComments = (on: 'post' | 'hit', id: ID, at?: ID) => `/comments?kind=${on}&id=${q(id)}${at ? `&at=${q(at)}` : ''}`;
/** A thread in Discussions, at one of its replies. */
export const toThread = (id: ID, at?: ID) => `/question/${q(id)}${at ? `?at=${q(at)}` : ''}`;
/** A question to the coaches, at one of its answers. */
export const toCoachQuestion = (id: ID, at?: ID) => `/coach-question/${q(id)}${at ? `?at=${q(at)}` : ''}`;
export const toPerson = (id: ID) => `/user/${q(id)}`;
export const toChat = (id: ID) => `/messages/${q(id)}`;
export const MESSAGES = '/messages';
/** An open hit: who, when, where, who is in. It says so itself once the hit is over. */
export const toHit = (id: ID) => `/hit-request/${q(id)}`;
export const toHitOnMap = (id: ID) => `/map?hit=${q(id)}`;
/** The map on a court, its card up (courtLink's address, so a map already open on it is gone back to). */
export const toCourt = (court: { id?: ID; name: string; lat: number; lng: number }) => `/map?court=${q(court.id || 'near')}&lat=${court.lat}&lng=${court.lng}&name=${q(court.name)}`;
export const MAP = '/map';
/** Community's Find Players: who is up to hit, and the open hits near you. */
export const FIND_PLAYERS = '/discuss';
export const toGroup = (id: ID) => `/g/${q(id)}`;
export const YOUR_SESSIONS = '/your-sessions';
/** Your sessions, at one of them (or at your copy of someone else's). */
export const toSession = (id: ID) => `/your-sessions?session=${q(id)}`;
/** A tag of you, to accept or decline: by the session it is on. */
export const toTag = (sessionId: ID) => `/session-tag?session=${q(sessionId)}`;
/** The same, by the tag itself. */
export const toOneTag = (tagId: ID) => `/session-tag?tag=${q(tagId)}`;
/** A new post with a workout on it: post it, or just log it. */
export const toNewPost = (activityId: ID) => `/compose?activity=${q(activityId)}`;
/** Every workout of the last 30 days, the ones you hid too. */
export const PAST_WORKOUTS = '/workouts';
/** Several workouts found at once: their list. */
export const toFound = (ids: ID[]) => (ids.length ? `/workouts-found?ids=${ids.map(q).join(',')}` : '/workouts-found');
export const LOG_A_SESSION = '/log-session';
export const toRecap = (monday: string) => `/weekly-recap?week=${q(monday)}`;
export const toBooking = (id: ID) => `/coach-request/${q(id)}`;
export const NOTIFICATIONS = '/notifications';
/** Where a watch or Apple Health is connected. */
export const HEALTH = '/health';
export const toFlyby = (court: string, name: string, day: string) => `/flyby?court=${q(court)}&name=${q(name)}&day=${q(day)}`;
export const toAsk = (topic: string) => `/ask?topic=${q(topic)}`;

// ------------------------------------------------------------ the small pop-ups

/**
 * Every small pop-up that tells you something happened, and where a tap on
 * its words goes (its own buttons do what they say). One that only confirms
 * something on the page you are looking at ("Copied", "Tips are off"), says to
 * try again, or names a limit has no place here, on purpose: a tap that moved
 * you away from what you are doing would be worse than none.
 */
export const popUp = {
  /** The message card at the top: its chat, or all of them when several chats have news. */
  message: (chatId?: ID) => (chatId ? toChat(chatId) : MESSAGES),

  // Something of yours went up.
  /** The posting strip, once it says "Posted": the very thing that went up. */
  strip: (job: { id: ID; what?: 'instant' | 'coach-question' | 'photos' | 'thread' }) => (job.what === 'instant' ? toInstant(job.id) : job.what === 'coach-question' ? toCoachQuestion(job.id) : job.what === 'thread' ? toThread(job.id) : toPost(job.id)),
  posted: toPost,
  instantPosted: toInstant,
  threadPosted: (id: ID) => toThread(id),
  coachQuestionPosted: (id: ID) => toCoachQuestion(id),

  // Your tennis.
  /** "Logged", "Saved", "Logged without the score": the session it is about. */
  sessionSaved: toSession,
  /** "Tag accepted": in your sessions, or the tag when it was not added to them. */
  tagAccepted: (tag: { id: ID; sessionId: ID }, inMySessions: boolean) => (inMySessions ? toSession(tag.sessionId) : toOneTag(tag.id)),
  /** "2 tennis sessions logged", "Already in Your sessions". */
  sessionsLogged: () => YOUR_SESSIONS,
  /** A workout just picked up (or logged for you), and several at once. */
  workoutFound: toNewPost,
  workoutsFound: toFound,
  /** "WHOOP connected. Your past week's workouts show up in Notifications". */
  trackerConnected: () => NOTIFICATIONS,
  /** "Want this to log itself next time?": what its Connect button opens. */
  connectTracker: () => HEALTH,
  /** "3 others were at Alder Park today": what its See button opens. */
  flyby: toFlyby,
  /** "Something come up today?": what its Ask button opens. */
  askAbout: toAsk,

  // Hits.
  hitUp: toHit,
  /** "You're in": the hit; with its chat known ("Say hi in the hit's chat"), that. */
  inHit: (hitId: ID, chatId?: ID) => (chatId ? toChat(chatId) : toHit(hitId)),

  // Chats, groups, people, courts.
  /** "Sent to Mira": that chat; sent to several, Messages. */
  sent: (chatId?: ID) => (chatId ? toChat(chatId) : MESSAGES),
  /** "You're no longer in Saturday hitters". */
  leftChat: () => MESSAGES,
  group: toGroup,
  /** "You're following @sam. They invited you." */
  person: toPerson,
  /** "Following Alder Park". */
  court: toCourt,
} as const;

// ------------------------------------------------------------ finding the words

/**
 * An alert's words, ready to be told from others: on one line, their first 60 letters. The server keeps 80 at most
 * (file_notification: the first 79 and "…"), and the app's own may end a little sooner, so as never to cut an emoji in two
 * (cutWords): the starts are the same, the ends need not be.
 */
export const flat = (words: string | null | undefined): string => cutLetters((words ?? '').replace(/\s+/g, ' ').trim(), 60);

/** Something somebody wrote on a page. */
export interface Said { id: ID; authorId: ID; body: string; createdAt: string; removed?: { at: string } }

/** The server files the alert as the comment is saved: the same moment, give or take a clock. */
const SAME_MOMENT_MS = 5_000;
/** How far off the nearest one may be once everything has loaded: a phone alert's own time is when it arrived. */
const NEAR_MS = 10 * 60_000;

/** Whoever goes by that name, by the name on their profile or their handle. */
const named = (name: string, users: Facts['users']): ID[] => (users ?? []).filter((u) => u.name === name || u.handle === name).map((u) => u.id);

/**
 * The one it is about: by that person with those very words (said twice, the
 * one nearest in time), else the nearest in time. `late`: everything has
 * loaded, so the nearest one will do even when it is minutes off; before
 * that, only one from the very same moment, as the right one may still come.
 */
export function findSaid(items: Said[], look: LookFor, users?: Facts['users'], late = false): ID | undefined {
  const when = look.when;
  const gap = (at: string) => (when === undefined ? 0 : Math.abs(Date.parse(at) - when));
  const nearest = (list: Said[], at: (x: Said) => string) => [...list].sort((a, b) => gap(at(a)) - gap(at(b)) || Date.parse(at(b)) - Date.parse(at(a)))[0];
  const by = look.by ?? (look.byName ? named(look.byName, users) : []);
  const known = by.length > 0;
  const theirs = known ? items.filter((x) => by.includes(x.authorId)) : items;
  // Yours, taken down: the notice comes as it is taken down; "stays removed" comes days after it.
  if (look.removed) {
    const down = theirs.filter((x) => x.removed);
    const before = when === undefined ? down : down.filter((x) => Date.parse(x.removed!.at) <= when + SAME_MOMENT_MS);
    return nearest(before, (x) => x.removed!.at)?.id;
  }
  const words = flat(look.said);
  const exact = words ? theirs.filter((x) => flat(x.body) === words) : [];
  if (exact.length) return nearest(exact, (x) => x.createdAt).id;
  if (look.exact || !known || when === undefined) return undefined;
  const near = nearest(theirs, (x) => x.createdAt);
  return near && gap(near.createdAt) <= (late ? NEAR_MS : SAME_MOMENT_MS) ? near.id : undefined;
}

/**
 * Whether one that is not found can be said to have been deleted: whoever wrote it is known here, and it was not looked for
 * by its very words alone (one edited since has others, and a mention can be in the thread's own words).
 */
export const canMiss = (look: LookFor, users?: Facts['users']): boolean => !look.exact && (look.by ?? (look.byName ? named(look.byName, users) : [])).length > 0;

export const commentsOn = (f: Pick<Facts, 'comments'>, id: ID): Said[] => (f.comments ?? []).filter((c) => c.postId === id);
export const repliesIn = (f: Pick<Facts, 'answers'>, id: ID): Said[] => (f.answers ?? []).filter((a) => a.questionId === id);
export const coachRepliesTo = (f: Pick<Facts, 'coachReplies'>, id: ID): Said[] => (f.coachReplies ?? []).filter((r) => r.questionId === id).map((r) => ({ id: r.id, authorId: r.coachUserId, body: r.body, createdAt: r.createdAt, removed: r.removed }));

// ------------------------------------------------------------ each kind

type On = 'post' | 'hit';
const isPostLike = (on: Row['targetKind']): on is On => on === 'post' || on === 'hit';

/** The comments at one of them. An Instant that is not here opens on its own page, which says what became of it. */
function atComment(on: On, id: ID, look: LookFor, f: Facts): Place {
  const at = findSaid(commentsOn(f, id), look, f.users);
  if (at) return { href: toComments(on, id, at) };
  if (on === 'hit' && !f.stories?.some((s) => s.id === id)) return { href: toInstant(id) };
  return { href: toComments(on, id), look };
}

function atReply(id: ID, look: LookFor, f: Facts): Place {
  const at = findSaid(repliesIn(f, id), look, f.users);
  return at ? { href: toThread(id, at) } : { href: toThread(id), look };
}

function atCoachReply(id: ID, look: LookFor, f: Facts): Place {
  const at = findSaid(coachRepliesTo(f, id), look, f.users);
  return at ? { href: toCoachQuestion(id, at) } : { href: toCoachQuestion(id), look };
}

/**
 * A like on your comment is filed the way a like on your post is, with the
 * comment's words under it: told apart by those words, and by whose post it
 * is. Null: the like is on the post itself, as far as this phone can say.
 */
function likedComment(on: On, id: ID, said: string | undefined, f: Facts): Place | null {
  const me = f.currentUserId;
  if (!me) return null;
  const words = flat(said);
  const post = on === 'post' ? f.posts?.find((p) => p.id === id) : undefined;
  const story = on === 'hit' ? f.stories?.find((s) => s.id === id) : undefined;
  const author = post?.authorId ?? story?.authorId;
  if (author === me && (!words || flat(post ? post.body : story?.caption) === words)) return null;
  const look: LookFor = { by: [me], said, exact: true };
  const at = words ? findSaid(commentsOn(f, id), look) : undefined;
  if (at) return { href: toComments(on, id, at) };
  // Somebody else's post: only a comment of yours there can have been liked.
  return author && author !== me ? { href: toComments(on, id), ...(words ? { look } : {}) } : null;
}

/** Whether a like in the list is on a comment of yours, as far as this phone can say: its row's words go by it, as its tap does. */
export function isCommentLike(row: Pick<Row, 'kind' | 'targetId' | 'targetKind' | 'preview'>, f: Pick<Facts, 'currentUserId' | 'posts' | 'stories' | 'comments'>): boolean {
  return row.kind === 'like' && isPostLike(row.targetKind) && !!likedComment(row.targetKind, row.targetId, row.preview, f);
}

/** What a notice from CourtSide is about, from its words: "Your comment was removed for…", "We looked again and your reply stays removed…", "Your clip was restored." */
function noticeNoun(words: string | undefined): { noun: string; back: boolean } | null {
  const line = (words ?? '').trim();
  const back = /^Your (.+?) was restored\b/.exec(line);
  if (back) return { noun: back[1], back: true };
  const m = /^Your (.+?) was removed\b/.exec(line) ?? /^We looked again and your (.+?) stays removed\b/.exec(line);
  return m ? { noun: m[1], back: false } : null;
}

/**
 * Whether an "it's up" row is about an Instant: those are filed the way a post's are, so only their words tell them
 * apart. An Instant's are "Instant" or "Instant · Golden hour" (long ago "Hit"); a post's are its own first words,
 * which can start the same way ("Hit with Theo at Alder Park"), so what the app holds is asked first.
 */
export function isInstantUp(row: Pick<Row, 'targetId' | 'targetKind' | 'preview'>, f: Pick<Facts, 'posts' | 'stories'>): boolean {
  if (row.targetKind === 'question') return false;
  if (row.targetKind === 'hit' || f.stories?.some((s) => s.id === row.targetId)) return true;
  return !f.posts?.some((p) => p.id === row.targetId) && /^(?:Instant|Hit)(?: · |$)/.test(row.preview ?? '');
}

/** Something of yours taken down (or put back): a comment or a reply at itself, where the reason and "Ask for a review" are; anything else, its own page. */
function takenDown(row: Row, when: number | undefined, f: Facts): Place {
  const about = noticeNoun(row.preview);
  const id = row.targetId;
  const me = f.currentUserId;
  const look: LookFor = { ...(me ? { by: [me] } : {}), removed: true, when };
  if (about?.noun === 'comment' && isPostLike(row.targetKind)) return about.back || !me ? { href: toComments(row.targetKind, id) } : atComment(row.targetKind, id, look, f);
  if (about?.noun === 'reply' && !about.back && me) {
    if (row.targetKind === 'question') return atReply(id, look, f);
    if (row.targetKind === 'coach-question') return atCoachReply(id, look, f);
  }
  return { href: theThing(row, f) };
}

/**
 * A workout a tracker found. Posted already: your post of it. Hidden, or gone
 * from the tracker: Past workouts, where hidden ones are kept (these two rows
 * opened nothing before). Otherwise a new post with it on: post it, or log it.
 */
function workout(id: ID, f: Facts): string {
  const a = f.detectedActivities?.find((x) => x.id === id);
  // The server's own post of a session that logged itself is not you posting it (compose's rule).
  const post = f.posts?.find((p) => p.authorId === f.currentUserId && !p.autoLogged && !!p.session
    && (p.session.activityId === id || (!!a?.sessionId && p.session.sessionId === a.sessionId)));
  if (post) return toPost(post.id);
  return a?.status === 'dismissed' || a?.status === 'withdrawn' ? PAST_WORKOUTS : toNewPost(id);
}

/** An hour after it starts a hit is off every list (features/hits/visible openHits). */
const HIT_OVER_MS = 3_600_000;

/**
 * "Posted an open hit near you": the map with its card up while it is on the
 * map; else the hit's own page, which says when it is over. (A map with
 * nothing to show said nothing at all.)
 */
function newHit(id: ID, f: Facts, now: number): string {
  const hit = f.hitRequests?.find((h) => h.id === id);
  if (!hit) return toHit(id);
  const onMap = !hit.cancelled && Date.parse(hit.startsAt) > now - HIT_OVER_MS
    && Number.isFinite(hit.place.lat) && Number.isFinite(hit.place.lng)
    && !f.mutedIds?.includes(hit.authorId) && !!f.users?.some((u) => u.id === hit.authorId);
  return onMap ? toHitOnMap(id) : toHit(id);
}

/** A hit that was called off: its chat, where the line about it is and a new time can be found; else its page, which says so. */
function calledOff(id: ID, f: Facts): string {
  const chat = f.hitRequests?.find((h) => h.id === id)?.conversationId
    ?? f.messages?.find((m) => m.event?.type === 'called-off' && m.event.hitId === id)?.conversationId;
  return chat && f.conversations?.some((c) => c.id === chat) ? toChat(chat) : toHit(id);
}

/** The thing itself, by what the row says it is about. A kind this version does not know yet (a newer server) still lands here. */
function theThing(row: Row, f: Facts): string {
  const id = row.targetId;
  switch (row.targetKind) {
    case 'post': return toPost(id);
    case 'hit': return toInstant(id);
    case 'question': return toThread(id);
    case 'coach-question': return toCoachQuestion(id);
    case 'coach-reply': {
      const on = f.coachReplies?.find((r) => r.id === id)?.questionId;
      return on ? toCoachQuestion(on, id) : toCoachQuestion(id);
    }
    case 'hit-request': return toHit(id);
    case 'coaching-request': return toBooking(id);
    case 'activity': return workout(id, f);
    case 'session-tag': return toTag(id);
    case 'recap': return toRecap(id);
    case 'group': return toGroup(id);
    case 'profile':
    case 'user': return toPerson(id);
    case 'referral': return '/invite';
    case 'coach-application': return '/coach-apply';
    case 'report': return '/admin-reports';
    default: return NOTIFICATIONS;
  }
}

/** Where a notification takes you: the Notifications page's rows, and (through whereAlert) the phone's alerts. */
export function whereRow(row: Row, f: Facts, now: number = Date.now()): Place {
  const id = row.targetId;
  const on = row.targetKind;
  const at = typeof row.createdAt === 'string' ? Date.parse(row.createdAt) : row.createdAt;
  const when = at !== undefined && Number.isFinite(at) ? at : undefined;
  const who: LookFor = { ...(row.actorId ? { by: [row.actorId] } : row.actorName ? { byName: row.actorName } : {}), said: row.preview, when };
  const person = row.actorId ?? (row.actorName ? named(row.actorName, f.users)[0] : undefined);
  const me: LookFor = { ...(f.currentUserId ? { by: [f.currentUserId] } : {}), said: row.preview, exact: true };
  // A private lesson, booked or cancelled (migration 290): the lesson itself, for its player and its coach alike.
  if (on === 'lesson') return { href: `/lesson?id=${q(id)}` };
  switch (row.kind) {
    // ---------------------------------------- comments, replies and likes
    case 'comment':
    case 'comment-reply':
      if (isPostLike(on)) return atComment(on, id, who, f);
      break;
    case 'like':
      if (isPostLike(on)) return likedComment(on, id, row.preview, f) ?? { href: theThing(row, f) };
      break;
    // A reply in your thread, or to your reply in somebody else's.
    case 'answer':
      if (on === 'question') return atReply(id, who, f);
      break;
    case 'upvote-reply':
      if (on === 'question') return atReply(id, me, f);
      break;
    case 'coach-reply':
      if (on === 'coach-question') return atCoachReply(id, who, f);
      break;
    case 'helpful':
      if (on === 'coach-question') return atCoachReply(id, me, f);
      break;
    case 'tag': {
      // In a thread: at the reply they wrote it in; the thread itself when it is in its own words.
      if (on === 'question') return atReply(id, { ...who, exact: true }, f);
      if (!isPostLike(on)) break;
      const post = on === 'post' ? f.posts?.find((p) => p.id === id) : undefined;
      const author = post?.authorId ?? (on === 'hit' ? f.stories?.find((s) => s.id === id)?.authorId : undefined);
      // In their own post's words: the post.
      if (post && author === person && (!row.preview || flat(post.body) === flat(row.preview))) break;
      const said = findSaid(commentsOn(f, id), { ...who, exact: true }, f.users);
      if (said) return { href: toComments(on, id, said) };
      // On somebody else's post, whoever tagged you did it in a comment.
      if (author && person && author !== person) return atComment(on, id, who, f);
      break;
    }
    // ---------------------------------------- your own things
    // "Your post is live", "Your Instant is live", "Your question is live".
    case 'posted':
      return { href: isInstantUp(row, f) ? toInstant(id) : on === 'question' ? toThread(id) : toPost(id) };
    case 'removed':
    case 'review':
      return takenDown(row, when, f);
    // ---------------------------------------- people
    case 'follow':
    case 'follow-request':
    case 'follow-accepted':
    case 'joined':
      return { href: person ? toPerson(person) : theThing(row, f) };
    // "Gabe says he invited you": who they are (the Yes / No is on the row itself). Said yes: your Invites page.
    case 'referral-claim':
      return { href: person ? toPerson(person) : NOTIFICATIONS };
    case 'referral-accepted':
      return { href: '/invite' };
    case 'referral-flag':
      return { href: '/admin-referrals' };
    // Up to hit today, new to CourtSide: on the map once people are on it again.
    case 'map-friend-hit':
    case 'map-new-player': {
      const them = person ?? id;
      return { href: f.peopleOnMap ? `/map?user=${q(them)}` : toPerson(them) };
    }
    // Playing at a court: their profile while people are off the map (a named friend and that court would place them on it).
    case 'friend-court':
      if (!f.peopleOnMap) return { href: person ? toPerson(person) : NOTIFICATIONS };
      return { href: person ? `/map?user=${q(person)}` : MAP, court: { id, name: row.preview?.trim() || undefined } };
    // ---------------------------------------- courts and hits
    // "New clip at Alder Park", a court you follow.
    case 'court-activity': {
      const name = f.followedCourts?.find((c) => c.courtId === id)?.name ?? / at (.+)$/.exec(row.preview ?? '')?.[1];
      return { href: MAP, court: { id, name } };
    }
    case 'map-new-hit': return { href: newHit(id, f, now) };
    case 'hit-called-off': return { href: calledOff(id, f) };
    // ---------------------------------------- your tennis
    case 'activity':
      return { href: row.found ? toFound(row.found) : workout(id, f) };
    case 'session-tag': return { href: toTag(id) };
    case 'weekly-recap': return { href: toRecap(id) };
    // ---------------------------------------- groups, coaching, CourtSide
    case 'group-invite': return { href: toGroup(id) };
    case 'group-recap': return { href: '/practice-group' }; // the one you are in now, never an old one to switch back to; '/group-week' once it is switched on (features/groupWeek/on)
    case 'coach-application': return { href: '/coach-apply' };
    case 'report': return { href: '/admin-reports' };
    case 'review-request': return { href: '/admin-removed' };
    default: break;
  }
  return { href: theThing(row, f) };
}

// ------------------------------------------------------------ the phone's alerts

/** A phone alert, as the tap hands it over. */
export interface Alert {
  /** The address the server (or a reminder set on the phone) put in it. */
  href?: unknown;
  title?: string | null;
  body?: string | null;
  /** The phone's name for it: a reminder set on the phone keeps its own. */
  identifier?: string | null;
  /** When it arrived (ms). */
  at?: number;
}

/** "Keep your 5-day streak": the reminder set on the phone (features/practice/reminder), which carried no address before. */
export const STREAK_REMINDER = 'courtside-streak-reminder';

/**
 * What an alert says happened, in the server's words (push_for_notification,
 * migration 201): "Sam commented on your post: nice serve". The earliest of
 * them in the line is the server's own; whatever comes after is what was said.
 */
const SENTENCE = new RegExp(`^(.+?) (${[
  'commented on your (?:post|instant)',
  'replied to your comment',
  'replied to your (?:thread|reply)',
  'liked your (?:post|instant|thread)',
  'upvoted your thread',
  'upvoted your reply',
  'tagged you in a post',
  'answered your question',
  'found your reply helpful',
  'shared your post',
].join('|')})(?:: ([\\s\\S]*))?$`);
const KIND_OF: [RegExp, NotificationKind][] = [
  [/^commented on/, 'comment'],
  [/^replied to your comment/, 'comment-reply'],
  [/^replied to your/, 'answer'],
  [/^liked/, 'like'],
  [/^upvoted your thread/, 'upvote'],
  [/^upvoted your reply/, 'upvote-reply'],
  [/^tagged/, 'tag'],
  [/^answered your question/, 'coach-reply'],
  [/^found/, 'helpful'],
  [/^shared/, 'share'],
];

/** An address in its parts. */
export function readHref(href: string): { path: string; params: Record<string, string> } {
  const [path, query = ''] = href.split('#')[0].split('?');
  const params: Record<string, string> = {};
  for (const pair of query.split('&')) {
    if (!pair) continue;
    const i = pair.indexOf('=');
    const read = (s: string) => { try { return decodeURIComponent(s.replace(/\+/g, ' ')); } catch { return s; } };
    params[read(i < 0 ? pair : pair.slice(0, i))] = i < 0 ? '' : read(pair.slice(i + 1));
  }
  return { path: path.length > 1 ? path.replace(/\/+$/, '') : path, params };
}

const TARGET_OF: Record<string, NotificationTarget> = { post: 'post', hits: 'hit', question: 'question', 'coach-question': 'coach-question' };

/** The coach question an alert with no address of its own is about ("answered your question", "found your reply helpful"): from its row in Notifications, else from the answers here. */
function coachQuestionOf(kind: NotificationKind, words: string | undefined, f: Facts): ID | undefined {
  const said = flat(words);
  const rows = (f.notifications ?? []).filter((n) => n.kind === kind && n.targetKind === 'coach-question' && n.userId === f.currentUserId && (!said || flat(n.preview) === said));
  const row = [...rows].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))[0];
  if (row) return row.targetId;
  return said ? f.coachReplies?.find((r) => flat(r.body) === said)?.questionId : undefined;
}

/** Where a tap on a phone alert goes; null when it only opens the app. */
export function whereAlert(alert: Alert, f: Facts, now: number = Date.now()): Place | null {
  const href = typeof alert.href === 'string' && alert.href.startsWith('/') ? alert.href : null;
  if (!href) return alert.identifier === STREAK_REMINDER ? { href: LOG_A_SESSION } : null;
  const { path, params } = readHref(href);
  const [, page = '', id = ''] = path.split('/');
  const body = (alert.body ?? '').trim();
  const row = (kind: Row['kind'], targetId: ID, targetKind: NotificationTarget, more: Partial<Row> = {}): Place => whereRow({ kind, targetId, targetKind, createdAt: alert.at, ...more }, f, now);

  if (path === '/notifications') {
    // Several workouts in one alert, and "Want friends to see it?": sent with an address every version has; this version opens their own pages.
    if ('workouts' in params) return { href: toFound(params.workouts.split(',').filter(Boolean)) };
    if (params.ask === 'auto-log') return { href: '/auto-log-ask?from=alert' };
    // "Nice hit. Add a photo to your session." (migration 246): its photos page, which opens the picker (app/post-photos).
    if (params.add === 'photo' && params.post) return { href: `/post-photos?id=${encodeURIComponent(params.post)}` };
    const m = SENTENCE.exec(body);
    const kind = m && KIND_OF.find(([is]) => is.test(m[2]))?.[1];
    if (m && (kind === 'coach-reply' || kind === 'helpful')) {
      const on = coachQuestionOf(kind, m[3], f);
      if (on) return row(kind, on, 'coach-question', { actorName: m[1], preview: m[3] });
    }
    return { href };
  }
  if (path === '/map') {
    // A hit with its court keeps both (the map shows the court whatever became of the hit).
    if (params.hit && !params.court) return row('map-new-hit', params.hit, 'hit-request');
    if (params.court) return { href };
    if (params.user) return f.peopleOnMap ? { href } : { href: toPerson(params.user) };
    // "Sam and Mira are up for a hit today", "3 players near Raleigh are up for a hit": they are listed on Find Players.
    return f.peopleOnMap ? { href } : { href: FIND_PLAYERS };
  }
  // Tagged in a session: the tag itself, to accept or decline.
  if (path === '/your-sessions' && params.tag) return row('session-tag', params.tag, 'session-tag');
  // A workout: the new post with it on (or your post of it).
  if (path === '/log-session' && params.activity && !params.hit) return row('activity', params.activity, 'activity');

  const target = TARGET_OF[page];
  if (target && id) {
    const words = decode(id);
    // From CourtSide: "Your comment was removed…", "We looked again and your reply stays removed…".
    const notice = noticeNoun(body);
    if (notice) return row('removed', words, target, { preview: body });
    const m = SENTENCE.exec(body);
    const kind = m && KIND_OF.find(([is]) => is.test(m[2]))?.[1];
    if (m && kind) return row(kind, words, target, { actorName: m[1], preview: m[3] });
    // "Sam and 2 others liked your comment".
    if (isPostLike(target) && /^.+? liked your comment$/.test(body)) {
      const mine = commentsOn(f, words).filter((c) => c.authorId === f.currentUserId);
      return { href: toComments(target, words, mine.length === 1 ? mine[0].id : undefined) };
    }
  }
  return { href };
}

const decode = (s: string) => { try { return decodeURIComponent(s); } catch { return s; } };

// ------------------------------------------------------------ the tap that opened the app

/**
 * What opens first, under a page that leaves the one below it showing (the comments, a tag of you, the log). With the
 * app only just opened there is nothing below but the loading screen, and the comments hung over an empty page. Null:
 * a page that fills the screen, and opens by itself.
 */
export function underIt(href: string): string | null {
  const { path, params } = readHref(href);
  switch (path) {
    case '/comments': return params.id ? (params.kind === 'hit' ? toInstant(params.id) : toPost(params.id)) : null;
    case '/session-tag': case LOG_A_SESSION: case '/live-session': case '/hit-clock': return YOUR_SESSIONS;
    // "Want friends to see it?": the page the server's own address for it names.
    case '/auto-log-ask': return NOTIFICATIONS;
    default: return null;
  }
}

// ------------------------------------------------------------ the page already in front

/** The page in front: its address without what comes after "?", and what that says (lib/goBack pageInFront). */
export interface PageAt { path: string; params: Record<string, string> }

/** What in an address only says where on the page: a page already in front is moved there, never opened a second time. */
const WHERE_ON = (path: string) => (path === YOUR_SESSIONS ? ['session', 'tag'] : ['at', 'from']);

/**
 * Whether an address is the page already in front. Null: it is not, open it.
 * Otherwise what to tell that page (which comment, which session), if anything.
 */
export function onSamePage(front: PageAt | null, href: string): Record<string, string> | null {
  if (!front) return null;
  const to = readHref(href);
  if (front.path !== to.path) return null;
  // The comments of one post are one page, however they were opened.
  if (to.path === '/comments') return pageKey(href) === pageKey(`/comments?kind=${front.params.kind ?? ''}&id=${q(front.params.id ?? '')}`) ? (to.params.at && to.params.at !== front.params.at ? { at: to.params.at } : {}) : null;
  // Which map it is: its court, its hit or its player. The same court's own numbers and name can be written another way.
  if (to.path === MAP) return ['court', 'hit', 'user'].every((k) => (front.params[k] ?? '') === (to.params[k] ?? '')) ? {} : null;
  const spots = WHERE_ON(to.path);
  const tell: Record<string, string> = {};
  for (const [key, value] of Object.entries(to.params)) {
    if (spots.includes(key)) { if (front.params[key] !== value) tell[key] = value; } else if ((front.params[key] ?? '') !== value) return null;
  }
  return tell;
}

/** Which page's ask an address is (lookFor.ts): the same comments, or the same thread, however it was opened. */
export function pageKey(href: string): string {
  const { path, params } = readHref(href);
  return path === '/comments' ? `/comments:${params.kind === 'hit' ? 'hit' : 'post'}:${params.id ?? ''}` : path;
}
