import { useCallback, useEffect, useMemo, useState } from 'react';
import { AppState } from 'react-native';

import type { DetectedActivity, ID, Post, PracticeSession, SessionTag, User } from '@/data/types';
import { sourceOn } from '@/features/activity/recent';
import { firstName, isActive, peopleWords, tagsOnSession } from '@/features/activity/sessionTags';
import { useTennisFlags } from '@/features/activity/useTennisFlags';
import { dayThings, lookOf, photoOfDay, pictureOf, postsBySession, waits, type DayThings, type SessionPosts } from '@/features/players/month/month';
import { daySpoken, monthShort, sessionTitle, whoFrom, type Who } from '@/features/players/month/words';
import { localDay } from '@/features/practice/stats';
import { useApp } from '@/store/AppContext';
import type { DayView } from './DayCell';

/** Today on this phone's clock, moved on when the app comes back after midnight or midnight passes with the page open. */
export function useToday(): string {
  const [today, setToday] = useState(() => localDay(new Date()));
  useEffect(() => {
    const look = () => setToday(localDay(new Date()));
    const heard = AppState.addEventListener('change', (state) => { if (state === 'active') look(); });
    const midnight = new Date();
    midnight.setHours(24, 0, 2, 0);
    const timer = setTimeout(look, midnight.getTime() - Date.now());
    return () => { heard.remove(); clearTimeout(timer); };
  }, [today]);
  return today;
}

/** Whose posts have been asked for fresh since the app opened: the page then says "Post it" from its first frame. */
let askedFor: ID | null = null;

/**
 * Whether your posts with a session have been asked for fresh. Until they have, the app may hold only the newest few,
 * and a session already on a post must never offer a second one (as Your sessions). Asked each time the page opens.
 */
export function usePostsChecked(me: ID): boolean {
  const { actions } = useApp();
  const { loadMySessionPosts } = actions;
  const [checked, setChecked] = useState(askedFor === me);
  useEffect(() => {
    let on = true;
    void loadMySessionPosts().catch(() => false).then((ok) => {
      if (ok) askedFor = me;
      // They could not be read: the posts the app holds are all there is to go on.
      if (on) setChecked(true);
    });
    return () => { on = false; };
  }, [me, loadMySessionPosts]);
  return checked;
}

/** A session of yours as your log tells it: who was there, its posts, and the tag it came from when it is a copy of someone's. */
export interface Told {
  session: PracticeSession;
  who: Who;
  posts: SessionPosts;
  /** Accepted into your log from this tag: a tap opens it. */
  from?: SessionTag;
  /** The players in it who are on CourtSide, whoever was across the net first. */
  people: User[];
  /** Its tracker's own record, while the phone has it and the source is switched on. */
  activity?: DetectedActivity;
}

export interface Days {
  things: Map<string, DayThings>;
  /** Each session on a day, the latest first. */
  told: (d: DayThings | undefined) => Told[];
  view: (day: string, opts?: { next?: boolean; month?: boolean }) => DayView;
  usersById: Map<ID, User>;
}

/** Your days: everything the calendar and the day under it say, read from your log, your tags, your tracker and your posts. */
export function useDays(me: ID, today: string): Days {
  const { sessions, sessionTags, users, detectedActivities, posts } = useApp();
  const flags = useTennisFlags();
  const usersById = useMemo(() => new Map(users.map((u) => [u.id, u])), [users]);
  // Tags of you still to answer, only from players still here (as Your sessions lists them).
  const asking = useMemo(() => sessionTags.filter((t) => t.taggedId === me && t.status === 'pending' && !t.dropped && usersById.has(t.taggerId)), [sessionTags, me, usersById]);
  const waiting = useMemo(() => detectedActivities.filter((a) => a.userId === me && a.status === 'new' && sourceOn(a, flags)), [detectedActivities, me, flags]);
  const things = useMemo(() => dayThings({ me, sessions, tags: asking, waiting }), [me, sessions, asking, waiting]);
  const postsOf = useMemo(() => postsBySession(posts, me), [posts, me]);

  const told = useCallback((d: DayThings | undefined): Told[] => (d?.sessions ?? []).map((session) => {
    // A copy from someone's tag reads as yours, with them in it, and opens that tag.
    const from = session.fromSessionId ? sessionTags.find((t) => t.taggedId === me && (t.mirroredSessionId === session.id || t.sessionId === session.fromSessionId)) : undefined;
    const tagger = from ? usersById.get(from.taggerId) : undefined;
    const first = tagger ? firstName(tagger.name) : '';
    const across = session.kind === 'match' && from?.role === 'opponent';
    const found = session.activityId ? detectedActivities.find((a) => a.id === session.activityId) : undefined;
    return {
      session,
      from,
      people: tagger ? [tagger] : tagsOnSession(sessionTags, session.id, me).filter(isActive).sort((a, b) => Number(b.role === 'opponent') - Number(a.role === 'opponent')).flatMap((t) => usersById.get(t.taggedId) ?? []),
      who: first ? { vs: across ? [first] : [], with: across ? [] : [first] } : whoFrom(peopleWords(session, sessionTags, users)),
      posts: postsOf(session),
      activity: found && sourceOn(found, flags) ? found : undefined,
    };
  }), [sessionTags, me, usersById, detectedActivities, flags, users, postsOf]);

  const view = useCallback((day: string, opts?: { next?: boolean; month?: boolean }): DayView => {
    const d = opts?.next ? undefined : things.get(day);
    const pictured = photoOfDay(d, (s) => postsOf(s).post);
    const photo = pictured && pictureOf(pictured);
    return {
      day,
      look: lookOf(d),
      photo,
      crop: pictured?.crop,
      dot: waits(d),
      today: day === today,
      next: !!opts?.next,
      full: !!d,
      month: opts?.month ? monthShort(day) : undefined,
      spoken: opts?.next ? '' : daySpoken({ day, today, things: d, photo: !!photo, titles: told(d).map((t) => sessionTitle(t.session, t.who)) }),
    };
  }, [things, postsOf, told, today]);

  return useMemo(() => ({ things, told, view, usersById }), [things, told, view, usersById]);
}
