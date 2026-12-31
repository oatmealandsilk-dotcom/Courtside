import type {
  Answer, CoachQuestion, CoachReply, Comment, Conversation, DetectedActivity, HitRequest, ID, Message, Notification, Post, PracticeSession, Question, Story, Tip, User,
} from '@/data/types';

/**
 * A refresh never undoes what was just done on this phone (Dec 14 sweep).
 *
 * A load reads the server, then lands a second or more later (much longer on
 * a weak signal). Whatever happened on this phone in between is not in its
 * answer: a message still sending, a heart, a follow, a session just logged,
 * a post just deleted. These few rules lay that back over the answer. They
 * are the only exceptions: everything else is the server's, so what someone
 * else deleted still goes.
 *
 * All of it is pure and matches by id, so nothing can show twice: anything
 * the server's answer holds is the server's copy.
 */

/** The lists a load replaces that someone can change here meanwhile. */
export interface HereState {
  users: User[];
  posts: Post[];
  comments: Comment[];
  stories: Story[];
  questions: Question[];
  answers: Answer[];
  tips: Tip[];
  coachQuestions: CoachQuestion[];
  coachReplies: CoachReply[];
  conversations: Conversation[];
  messages: Message[];
  sessions: PracticeSession[];
  hitRequests: HitRequest[];
  detectedActivities: DetectedActivity[];
  notifications: Notification[];
  followingIds: ID[];
  followEdges: { followerId: ID; followingId: ID }[];
  followRequests: { fromId: ID; toId: ID; createdAt: string }[];
  saved: { postIds: ID[]; questionIds: ID[] };
}

/** How long a save with no answer still counts as on its way. Past it (a dead connection), the server's word stands. */
const ON_ITS_WAY_MS = 2 * 60_000;

/** How long something whose save had no clear answer goes again under the same id (AppContext's sendAs). */
export const SENT_AGAIN_MS = 60 * 60_000;

/**
 * The saves of hearts, follows, votes, deletes and the like, by what they
 * are about ("like:<post id>"): which are on their way right now, and when
 * each last went through. One that failed leaves no mark: its own failure
 * has put the screen back.
 */
export class Doing {
  private notes = new Map<string, { open: number; started: number; done: number }>();

  constructor(private clock: () => number = Date.now) {}

  /** A save sets off. Call what it gives back once, with whether it went through. */
  start(key: string): (ok: boolean) => void {
    const note = this.notes.get(key) ?? { open: 0, started: 0, done: 0 };
    note.open += 1;
    note.started = this.clock();
    this.notes.set(key, note);
    let over = false;
    return (ok) => {
      if (over) return;
      over = true;
      note.open -= 1;
      if (ok) note.done = this.clock();
      if (!note.open && !note.done) this.notes.delete(key);
    };
  }

  /** The same around a promise, which comes back as it is. `went` reads its answer (anything but false, unless told). */
  follow<T>(key: string, run: Promise<T>, went: (answer: T) => boolean = (answer) => answer !== false): Promise<T> {
    const over = this.start(key);
    run.then((answer) => over(went(answer)), () => over(false));
    return run;
  }

  /** What a load that set off at `since` may have read too early: still on its way now, or gone through since. */
  touched(since: number): Set<string> {
    const now = this.clock();
    const out = new Set<string>();
    for (const [key, note] of this.notes) {
      if ((note.open > 0 && now - note.started < ON_ITS_WAY_MS) || (note.done && note.done >= since)) out.add(key);
      // Done long ago: no load still running set off before it, and nothing goes again under its id (SENT_AGAIN_MS).
      else if (note.open <= 0 && now - note.done > SENT_AGAIN_MS + 60_000) this.notes.delete(key);
    }
    return out;
  }

  /** The ids of one kind ("gone", "add") on their way right now. */
  open(kind: string): Set<ID> {
    const now = this.clock();
    const out = new Set<ID>();
    for (const [key, note] of this.notes) if (note.open > 0 && now - note.started < ON_ITS_WAY_MS && key.startsWith(`${kind}:`)) out.add(key.slice(kind.length + 1));
    return out;
  }

  /** Another account: none of this is theirs. */
  clear() { this.notes.clear(); }
}

/** What this phone held, and had sent for good, when a load set off. */
export interface Held {
  at: number;
  posts: Set<ID>;
  comments: Set<ID>;
  stories: Set<ID>;
  questions: Set<ID>;
  answers: Set<ID>;
  tips: Set<ID>;
  coachQuestions: Set<ID>;
  coachReplies: Set<ID>;
  sessions: Set<ID>;
  hits: Set<ID>;
  messages: Set<ID>;
  chats: Set<ID>;
  /** Your notifications that came from the server (never one this phone filed by itself, see filedHere). */
  notifications: Set<ID>;
  /** Tracked workouts, each as it stood. */
  activities: Map<ID, string>;
  /** Being deleted just then: the load may still bring them. */
  leaving: Set<ID>;
}

/** The notifications this phone filed by itself this run ("Your post is up", an ask found by the load): the server never had them, so its not naming one says nothing of it. */
export const filedHere = new Set<ID>();

const standing = (a: DetectedActivity) => `${a.status}|${a.sessionId ?? ''}`;

export function heldNow(s: HereState, doing: Doing, drafts: ReadonlyMap<ID, unknown>, at: number): Held {
  // Something whose own save is still on its way is not on the server yet, so it counts as added since.
  const adding = doing.open('add');
  const ids = (list: { id: ID }[]) => new Set(list.filter((x) => !adding.has(x.id)).map((x) => x.id));
  return {
    at,
    posts: ids(s.posts), comments: ids(s.comments), stories: ids(s.stories), questions: ids(s.questions), answers: ids(s.answers), tips: ids(s.tips),
    coachQuestions: ids(s.coachQuestions), coachReplies: ids(s.coachReplies),
    sessions: ids(s.sessions), hits: ids(s.hitRequests),
    messages: new Set(s.messages.filter((m) => !m.sending && !m.failed).map((m) => m.id)),
    chats: new Set(s.conversations.filter((c) => !drafts.has(c.id)).map((c) => c.id)),
    notifications: new Set(s.notifications.filter((n) => !filedHere.has(n.id)).map((n) => n.id)),
    activities: new Map(s.detectedActivities.map((a) => [a.id, standing(a)])),
    leaving: doing.open('gone'),
  };
}

const withId = (ids: ID[], id: ID, on: boolean): ID[] => (on ? (ids.includes(id) ? ids : [...ids, id]) : ids.includes(id) ? ids.filter((x) => x !== id) : ids);

/**
 * The chats and messages of a load, with what this phone has that the load
 * could not know: your own messages still sending or not sent; anything sent
 * or received since it set off; and the chats they are in, when those are
 * not on the server yet (`drafts`) or began since. Nothing else is kept, so
 * a message its sender took back goes. A chat read since (`read`) counts only
 * what has not been opened here.
 */
function keepChats(next: HereState, prev: HereState, me: ID, held: Held, hidden: ReadonlySet<ID>, read: ReadonlySet<ID>, drafts: ReadonlyMap<ID, unknown>): Pick<HereState, 'conversations' | 'messages'> {
  const hereMessages = new Set(prev.messages.map((m) => m.id));
  const hereChats = new Map(prev.conversations.map((c) => [c.id, c]));
  const goneSince = (id: ID, was: Set<ID>, here: { has: (id: ID) => boolean }) => (was.has(id) || held.leaving.has(id)) && !here.has(id);
  /** When you opened each message of the chats read here since. */
  const opened = new Map(read.size ? prev.messages.flatMap((m) => (read.has(m.conversationId) && m.openedAtBy?.[me] ? [[m.id, m.openedAtBy[me]] as const] : [])) : []);
  const chats = next.conversations.filter((c) => !goneSince(c.id, held.chats, hereChats)).map((c) => {
    // Deleted from your inbox since: it stays out of it.
    const was = hidden.has(c.id) ? hereChats.get(c.id) : undefined;
    if (was) return { ...c, hiddenAt: was.hiddenAt, pinnedAt: was.pinnedAt, markedUnread: was.markedUnread, unreadCount: was.unreadCount };
    if (!read.has(c.id) || !hereChats.has(c.id)) return c;
    const unopened = next.messages.filter((m) => m.conversationId === c.id && m.senderId !== me && m.kind !== 'system' && !m.hiddenByWords && !m.openedAtBy?.[me] && !opened.has(m.id)).length;
    return { ...c, markedUnread: hereChats.get(c.id)!.markedUnread, unreadCount: Math.min(c.unreadCount, unopened) };
  });
  const left = next.messages.filter((m) => !goneSince(m.id, held.messages, hereMessages));
  const brought = opened.size ? left.map((m) => (opened.has(m.id) && !m.openedAtBy?.[me] ? { ...m, openedAtBy: { ...m.openedAtBy, [me]: opened.get(m.id)! } } : m)) : left;
  const haveChat = new Set(chats.map((c) => c.id));
  // After the server's own, so a chat it has with someone is the one that is found first.
  const extra = prev.conversations.filter((c) => !haveChat.has(c.id) && c.participantIds.includes(me) && !held.leaving.has(c.id) && (drafts.has(c.id) || !held.chats.has(c.id)));
  for (const c of extra) haveChat.add(c.id);
  const have = new Set(brought.map((m) => m.id));
  // (One still to send that is not yours is another account's on this phone: never shown to this one.)
  const kept = prev.messages.filter((m) => !have.has(m.id) && haveChat.has(m.conversationId) && !held.leaving.has(m.id)
    && (m.sending || m.failed ? m.senderId === me : !held.messages.has(m.id)));
  if (!kept.length && !extra.length && !hidden.size && !read.size && chats.length === next.conversations.length && brought.length === next.messages.length) return { conversations: next.conversations, messages: next.messages };
  const messages = kept.length || opened.size || brought.length !== next.messages.length ? [...brought, ...kept] : next.messages;
  const byId = new Map(messages.map((m) => [m.id, m]));
  const keptIn = new Map<ID, Message[]>();
  for (const m of kept) keptIn.set(m.conversationId, [...(keptIn.get(m.conversationId) ?? []), m]);
  const put = (c: Conversation): Conversation => {
    // Only ones the chat itself had: one here for a reply's quote stays out of its run.
    const own = new Set(hereChats.get(c.id)?.messageIds ?? []);
    const add = (keptIn.get(c.id) ?? []).filter((m) => own.has(m.id));
    const messageIds = c.messageIds.filter((id) => !goneSince(id, held.messages, hereMessages));
    if (!add.length) return messageIds.length === c.messageIds.length ? c : { ...c, messageIds };
    const run = [...new Set([...messageIds, ...add.map((m) => m.id)])].map((id) => byId.get(id)).filter((m): m is Message => !!m)
      .sort((a, b) => (a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : 0));
    const updatedAt = add.reduce((at, m) => (!m.hiddenByWords && m.createdAt > at ? m.createdAt : at), c.updatedAt);
    // One that came in meanwhile and is not opened yet still counts.
    const unread = add.filter((m) => m.senderId !== me && m.kind !== 'system' && !m.hiddenByWords && !m.openedAtBy?.[me]).length;
    return { ...c, messageIds: run.map((m) => m.id), updatedAt, unreadCount: c.unreadCount + unread };
  };
  // A chat only this phone has carries its own count and its own messages already.
  return { conversations: [...chats.map(put), ...extra.map((c) => ({ ...c, messageIds: c.messageIds.filter((id) => byId.has(id)) }))], messages };
}

/**
 * A load's answer (`next`, already laid over `prev`) with what was done here
 * since it set off put back on top. `touched`: the hearts, follows and votes
 * pressed since (Doing.touched); their value is the one on screen, `prev`.
 */
export function keepDoneHere<S extends HereState>(next: S, prev: HereState, me: ID, held: Held, touched: ReadonlySet<string>, drafts: ReadonlyMap<ID, unknown>): S {
  const here = (list: { id: ID }[]) => new Set(list.map((x) => x.id));
  const pressed = (kind: string) => {
    const at = `${kind}:`;
    return new Set([...touched].filter((k) => k.startsWith(at)).map((k) => k.slice(at.length)));
  };
  // Deleted on this phone since the load set off, or being deleted just then. Only ones truly deleted, never ones that are
  // merely not here any more: a list can be shortened for other reasons, and its rows are then the server's to give back.
  const gone = new Set([...pressed('gone'), ...held.leaving]);
  if (gone.size) {
    // What goes with them: a comment's replies, and the post the app made by itself of a session or workout.
    const still = here(prev.comments);
    for (const c of next.comments) if (c.parentId && gone.has(c.parentId) && !still.has(c.parentId)) gone.add(c.id);
    for (const p of next.posts) if (p.autoLogged && p.authorId === me && ((p.session?.sessionId && gone.has(p.session.sessionId)) || (p.session?.activityId && gone.has(p.session.activityId)))) gone.add(p.id);
  }
  /** The answer without what was deleted here since (a delete that failed is back on screen, and stays). */
  const stillHere = <T extends { id: ID }>(list: T[], now: Set<ID>): T[] => {
    const left = gone.size ? list.filter((x) => now.has(x.id) || !gone.has(x.id)) : list;
    return left.length === list.length ? list : left;
  };

  // Comments and replies first: their posts, Instants and threads list them by id.
  const hereComments = here(prev.comments);
  const hereAnswers = here(prev.answers);
  const comments0 = stillHere(next.comments, hereComments);
  const answers0 = stillHere(next.answers, hereAnswers);
  const goneChild = (id: ID) => gone.has(id) && !hereComments.has(id) && !hereAnswers.has(id);
  const children = (theirs: ID[], mine: ID[] | undefined, was: Set<ID>, now: Set<ID>): ID[] => {
    const left = theirs.some(goneChild) ? theirs.filter((id) => !goneChild(id)) : theirs;
    const add = (mine ?? []).filter((id) => now.has(id) && !was.has(id) && !left.includes(id));
    return add.length ? [...left, ...add] : left;
  };

  const likes = { post: pressed('like'), story: pressed('hit'), comment: pressed('clike') };
  const saves = pressed('save');
  // Your own post (or thread) changed here since: its words or photos, put away or brought back, pinned.
  const edits = pressed('edit');
  const archives = pressed('archive');
  const pins = pressed('pin');
  const votes = pressed('vote');
  const polls = pressed('poll');
  const joins = pressed('join');
  // Sessions whose day or length was set here since: theirs, and your posts of them, as they stand here.
  const times = pressed('time');
  const prevPosts = new Map(prev.posts.map((p) => [p.id, p]));
  const prevStories = new Map(prev.stories.map((x) => [x.id, x]));
  const prevQuestions = new Map(prev.questions.map((x) => [x.id, x]));
  const savedHere = new Set(prev.saved.postIds);

  const posts = stillHere(next.posts, here(prev.posts)).map((p) => {
    const was = prevPosts.get(p.id);
    if (!was || was === p) return p;
    // As it stands here, with what others do to it from the server.
    let q = edits.has(p.id) ? { ...was, likedBy: p.likedBy, savedBy: p.savedBy, commentIds: p.commentIds, views: p.views, shares: p.shares, removed: p.removed, archived: p.archived, pinned: p.pinned } : p;
    if (archives.has(p.id)) q = { ...q, archived: was.archived };
    if (pins.has(p.id)) q = { ...q, pinned: was.pinned };
    if (likes.post.has(p.id)) q = { ...q, likedBy: withId(q.likedBy, me, was.likedBy.includes(me)) };
    if (saves.has(p.id)) q = { ...q, savedBy: withId(q.savedBy ?? [], me, savedHere.has(p.id)) };
    if (was.session?.sessionId && times.has(was.session.sessionId)) q = { ...q, session: was.session };
    const commentIds = children(p.commentIds, was.commentIds, held.comments, hereComments);
    return commentIds === p.commentIds ? q : { ...q, commentIds };
  });
  const stories = stillHere(next.stories, here(prev.stories)).map((p) => {
    const was = prevStories.get(p.id);
    if (!was || was === p) return p;
    const commentIds = children(p.commentIds, was.commentIds, held.comments, hereComments);
    const q = commentIds === p.commentIds ? p : { ...p, commentIds };
    return likes.story.has(p.id) ? { ...q, likedBy: withId(q.likedBy, me, was.likedBy.includes(me)) } : q;
  });
  const comments = likes.comment.size
    ? comments0.map((c) => { const was = likes.comment.has(c.id) ? prev.comments.find((x) => x.id === c.id) : undefined; return was && was !== c ? { ...c, likedBy: withId(c.likedBy, me, was.likedBy.includes(me)) } : c; })
    : comments0;

  /** Your vote as it stands here, the count moved by the difference alone. */
  const voted = <T extends { id: ID; votes: number; votedBy: Record<ID, 1 | -1> }>(list: T[], mine: T[]): T[] => (votes.size ? list.map((x) => {
    const was = votes.has(x.id) ? mine.find((m) => m.id === x.id) : undefined;
    if (!was || was === x) return x;
    const now: 1 | -1 | undefined = was.votedBy[me];
    const theirs: 1 | -1 | undefined = x.votedBy[me];
    if (now === theirs) return x;
    const { [me]: _mine, ...others } = x.votedBy;
    return { ...x, votes: x.votes - (theirs ?? 0) + (now ?? 0), votedBy: now ? { ...others, [me]: now } : others };
  }) : list);
  const questions = voted(stillHere(next.questions, here(prev.questions)), prev.questions).map((q) => {
    const was = prevQuestions.get(q.id);
    if (!was || was === q) return q;
    const answerIds = children(q.answerIds, was.answerIds, held.answers, hereAnswers);
    // (Your own thread's words, edited here since: as a post's, above.)
    const words = edits.has(q.id) ? { title: was.title, body: was.body, tags: was.tags, editedAt: was.editedAt } : null;
    const withKids = answerIds === q.answerIds && !words ? q : { ...q, ...words, answerIds };
    return polls.has(q.id) && was.poll ? { ...withKids, poll: was.poll } : withKids;
  });
  const answers = voted(answers0, prev.answers);
  const tips = voted(stillHere(next.tips, here(prev.tips)), prev.tips);

  // Follows: who you follow first, then both counts, only where that changed something.
  let { followingIds, followEdges, followRequests, users } = next;
  const edge = (a: ID, b: ID) => (e: { followerId: ID; followingId: ID }) => e.followerId === a && e.followingId === b;
  const count = (id: ID, key: 'followers' | 'following', by: number) => { users = users.map((u) => (u.id === id ? { ...u, [key]: Math.max(0, u[key] + by) } : u)); };
  const setEdge = (a: ID, b: ID, on: boolean) => {
    if (followEdges.some(edge(a, b)) === on) return;
    followEdges = on ? [...followEdges, { followerId: a, followingId: b }] : followEdges.filter((e) => !edge(a, b)(e));
    count(a, 'following', on ? 1 : -1);
    count(b, 'followers', on ? 1 : -1);
  };
  for (const id of pressed('follow')) {
    const on = prev.followingIds.includes(id);
    if (followingIds.includes(id) !== on) followingIds = on ? [...followingIds, id] : followingIds.filter((x) => x !== id);
    setEdge(me, id, on);
  }
  // An ask to follow a private account, made or taken back; and an answer to one of theirs.
  for (const id of pressed('ask')) {
    const mine = prev.followRequests.find((r) => r.fromId === me && r.toId === id);
    const there = followRequests.some((r) => r.fromId === me && r.toId === id);
    if (mine && !there && !followingIds.includes(id)) followRequests = [...followRequests, mine];
    if (!mine && there) followRequests = followRequests.filter((r) => !(r.fromId === me && r.toId === id));
  }
  for (const id of pressed('answer')) {
    if (prev.followRequests.some((r) => r.fromId === id && r.toId === me)) continue;
    followRequests = followRequests.filter((r) => !(r.fromId === id && r.toId === me));
    if (prev.followEdges.some(edge(id, me))) setEdge(id, me, true);
  }

  let postIds = next.saved.postIds;
  // Newest first, as a save puts it.
  for (const id of saves) postIds = savedHere.has(id) ? (postIds.includes(id) ? postIds : [id, ...postIds]) : withId(postIds, id, false);

  // Your log: one added since stays, one deleted since stays gone, and the tracked workout each came from goes with it.
  const hereSessions = here(prev.sessions);
  const theirSessions = new Set(next.sessions.map((x) => x.id));
  const loggedSince = prev.sessions.filter((x) => x.userId === me && !theirSessions.has(x.id) && !held.sessions.has(x.id) && !held.leaving.has(x.id));
  const sessionsLeft = stillHere(next.sessions, hereSessions);
  const sessionsGone = new Set(sessionsLeft === next.sessions ? [] : next.sessions.filter((x) => !sessionsLeft.includes(x)).map((x) => x.id));
  const sessionsNow = loggedSince.length ? [...loggedSince, ...sessionsLeft] : sessionsLeft;
  const sessions = !times.size ? sessionsNow : sessionsNow.map((x) => {
    const was = times.has(x.id) ? prev.sessions.find((s) => s.id === x.id) : undefined;
    return was && was !== x ? { ...x, day: was.day, minutes: was.minutes, ...(was.trackerMinutes !== undefined ? { trackerMinutes: was.trackerMinutes } : {}) } : x;
  });
  const logs = new Set(loggedSince.map((x) => x.activityId).filter((id): id is ID => !!id));
  const prevActivities = new Map(prev.detectedActivities.map((a) => [a.id, a]));
  const theirActivities = new Set(next.detectedActivities.map((a) => a.id));
  const activities = next.detectedActivities.map((a) => {
    const was = prevActivities.get(a.id);
    if (!was || was === a || standing(was) === standing(a)) return a;
    const before = held.activities.get(a.id);
    const changedSince = before !== undefined && before !== standing(was);
    return changedSince || logs.has(a.id) || (!!a.sessionId && sessionsGone.has(a.sessionId)) ? { ...a, status: was.status, sessionId: was.sessionId } : a;
  });
  const foundSince = prev.detectedActivities.filter((a) => a.userId === me && !theirActivities.has(a.id) && !held.activities.has(a.id));

  // Open hits: one posted or called off since, and your "I'm in".
  const theirHits = new Set(next.hitRequests.map((h) => h.id));
  const postedSince = prev.hitRequests.filter((h) => !theirHits.has(h.id) && !held.hits.has(h.id));
  let hitRequests = stillHere(next.hitRequests, here(prev.hitRequests));
  if (joins.size) hitRequests = hitRequests.map((h) => {
    const was = joins.has(h.id) ? prev.hitRequests.find((x) => x.id === h.id) : undefined;
    return was && was !== h ? { ...h, joinedIds: withId(h.joinedIds, me, was.joinedIds.includes(me)), conversationId: h.conversationId ?? was.conversationId } : h;
  });
  if (postedSince.length) hitRequests = [...hitRequests, ...postedSince].sort((a, b) => a.startsAt.localeCompare(b.startsAt));

  // Notifications: one read here since stays read, as long as it still says what it said then (filed anew, it has another time).
  const readNotes = new Map(touched.has('seen:notes') ? prev.notifications.filter((n) => n.read).map((n) => [n.id, n.createdAt]) : []);
  const notifications = readNotes.size ? next.notifications.map((n) => (!n.read && readNotes.get(n.id) === n.createdAt ? { ...n, read: true } : n)) : next.notifications;

  return {
    ...next,
    users, posts, stories, comments, questions, answers, tips,
    coachQuestions: stillHere(next.coachQuestions, here(prev.coachQuestions)),
    coachReplies: stillHere(next.coachReplies, here(prev.coachReplies)),
    followingIds, followEdges, followRequests,
    ...keepChats(next, prev, me, held, pressed('hide'), pressed('read'), drafts),
    notifications,
    sessions,
    detectedActivities: foundSince.length ? [...foundSince, ...activities] : activities,
    hitRequests,
    saved: postIds === next.saved.postIds ? next.saved : { ...next.saved, postIds },
  };
}

/**
 * A page of posts just read (a group's feed) over the copies here, by the rules of a whole load: the server's words, likes
 * and comments take the place of the ones held, a comment it no longer has goes (one of yours too: whoever posted may take it
 * off), and what was done on this phone since the page was asked for (`held`, `touched`) stays done. Your saves among them
 * show as saved, and one you took out of Saved on another phone shows as not. It only knows the posts it brought: no other
 * post moves or goes. Everything as it was already: the very same state, so nothing redraws.
 */
export function postsOver<S extends HereState>(prev: S, got: { posts: Post[]; comments: Comment[] }, me: ID, held: Held, touched: ReadonlySet<string>): S {
  if (!got.posts.length) return prev;
  const fresh = new Map(got.posts.map((p) => [p.id, p]));
  const was = new Map(prev.posts.map((p) => [p.id, p]));
  const theirs = new Map(got.comments.map((c) => [c.id, c]));
  const wasComment = new Map(prev.comments.map((c) => [c.id, c]));
  const runs = new Map(got.posts.map((p) => [p.id, [] as Comment[]]));
  for (const c of got.comments) runs.get(c.postId)?.push(c);
  // A very busy post brings its newest 100 comments: an older one here is simply not among them. One of yours still on its
  // way is not in `held` (heldNow), so it stays by that; any other of yours stayed for good when the post's author took it
  // off, under a post that said it had none (sweep Dec 30).
  const stays = (c: Comment) => {
    const run = runs.get(c.postId);
    return !run || theirs.has(c.id) || !held.comments.has(c.id)
      || (run.length >= 100 && run.every((x) => c.createdAt <= x.createdAt));
  };
  const mine = got.posts.filter((p) => p.savedBy?.includes(me) && !prev.saved.postIds.includes(p.id)).map((p) => p.id);
  // Taken out of Saved on another phone: the server's word, as on the app's own refresh. Not one saved here just now, whose
  // save this page may have missed.
  const notMine = new Set(got.posts.filter((p) => p.savedBy && !p.savedBy.includes(me) && !touched.has(`save:${p.id}`)).map((p) => p.id));
  const stillMine = prev.saved.postIds.filter((id) => !notMine.has(id));
  const laid = keepDoneHere({
    ...prev,
    posts: [...prev.posts.map((p) => fresh.get(p.id) ?? p), ...got.posts.filter((p) => !was.has(p.id))],
    comments: [...prev.comments.filter(stays).map((c) => theirs.get(c.id) ?? c), ...got.comments.filter((c) => !wasComment.has(c.id))],
    saved: mine.length || stillMine.length < prev.saved.postIds.length ? { ...prev.saved, postIds: [...stillMine, ...mine] } : prev.saved,
  }, prev, me, held, touched, new Map());
  const asWas = <T,>(now: T, before: T | undefined): T => (before && before !== now && JSON.stringify(now) === JSON.stringify(before) ? before : now);
  const posts = laid.posts.map((p) => asWas(p, was.get(p.id)));
  const comments = laid.comments.map((c) => asWas(c, wasComment.get(c.id)));
  const same = (a: unknown[], b: unknown[]) => a.length === b.length && a.every((x, i) => x === b[i]);
  if (same(posts, prev.posts) && same(comments, prev.comments) && same(laid.saved.postIds, prev.saved.postIds)) return prev;
  return { ...prev, posts, comments, saved: laid.saved };
}

/**
 * One coach question and its answers as just read (`got`, asked for at `at`), over what is here. The server's word, but for
 * what was done on this phone since: an answer of yours still being saved or written since stays (`saving`), one marked
 * helpful, or the question marked answered, stays as marked, and a question deleted here never comes back (`touched`).
 * Everything as it was already: the very same state, so nothing on screen redraws.
 */
export function coachThreadOver<S extends Pick<HereState, 'coachQuestions' | 'coachReplies'>>(
  prev: S, got: { question: CoachQuestion; replies: CoachReply[]; whole: boolean }, me: ID, at: number, touched: ReadonlySet<string>, saving: { has: (id: ID) => boolean },
): S {
  const id = got.question.id;
  const was = prev.coachQuestions.find((q) => q.id === id);
  if (!was && touched.has(`gone:${id}`)) return prev;
  const asWas = <T>(now: T, before: T): T => (JSON.stringify(now) === JSON.stringify(before) ? before : now);
  const fresh = new Map(got.replies.map((r) => [r.id, r]));
  const known = new Set<ID>();
  let same = true;
  const kept = prev.coachReplies.flatMap((r) => {
    if (r.questionId !== id) return [r];
    const now = fresh.get(r.id);
    if (!now) {
      if (!got.whole || saving.has(r.id) || Date.parse(r.createdAt) >= at) return [r];
      same = false;
      return [];
    }
    known.add(r.id);
    const next = asWas(touched.has(`helpful:${r.id}`) ? { ...now, helpfulBy: withId(now.helpfulBy, me, r.helpfulBy.includes(me)) } : now, r);
    if (next !== r) same = false;
    return [next];
  });
  const added = got.replies.filter((r) => !known.has(r.id));
  const coachReplies = added.length ? [...kept, ...added] : kept;
  // One the asker's Hidden words hid is not counted for them (it is under "Hidden replies").
  const replyIds = coachReplies.filter((r) => r.questionId === id && !r.hiddenByWords)
    .sort((a, b) => (a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : 0)).map((r) => r.id);
  const asked: CoachQuestion = { ...got.question, replyIds, resolved: was && touched.has(`resolve:${id}`) ? was.resolved : got.question.resolved };
  const question = was ? asWas(asked, was) : asked;
  if (same && !added.length && question === was) return prev;
  const coachQuestions = was ? prev.coachQuestions.map((q) => (q.id === id ? question : q)) : [...prev.coachQuestions];
  // Not here before (older than the opening load brings, or asked since): in its place, newest first.
  if (!was) {
    const before = coachQuestions.findIndex((q) => q.createdAt < question.createdAt);
    coachQuestions.splice(before < 0 ? coachQuestions.length : before, 0, question);
  }
  return { ...prev, coachQuestions, coachReplies: same && !added.length ? prev.coachReplies : coachReplies };
}

/**
 * The saved copy's messages as they can be true now: nothing in this run of
 * the app is sending one that was still on its way when the copy was kept,
 * so it says "Not sent" and can be tapped again, never "Sending…" for ever.
 */
export function settleCopied(messages: Message[]): Message[] {
  return messages.some((m) => m.sending) ? messages.map((m) => (m.sending ? { ...m, sending: undefined, failed: true } : m)) : messages;
}

/**
 * Chats in the saved copy that began on this phone and never reached the
 * server: one-to-one, and every message in them is yours and unsent. Each
 * with who it is with. (Asking the server to start one it already has gives
 * that one back, so a wrong guess costs nothing.)
 */
export function copiedDrafts(conversations: Conversation[], messages: Message[], me: ID): [ID, ID][] {
  const byChat = new Map<ID, Message[]>();
  for (const m of messages) byChat.set(m.conversationId, [...(byChat.get(m.conversationId) ?? []), m]);
  return conversations.flatMap((c): [ID, ID][] => {
    const other = c.participantIds.find((id) => id !== me);
    const own = byChat.get(c.id) ?? [];
    if (c.isGroup || c.participantIds.length !== 2 || !other || !own.length) return [];
    return own.every((m) => m.senderId === me && (!!m.sending || !!m.failed)) ? [[c.id, other]] : [];
  });
}
