import { useSyncExternalStore } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

import type { ID, Post, SessionDetail, SessionWith } from '@/data/types';
import { spokenDuration, whatWord } from '@/features/activity/format';
import { scoreText } from '@/features/activity/score';
import { firstName, sessionPeople } from '@/features/activity/sessionTags';
import { shownName } from '@/features/people/shownName';
import { localDay } from '@/features/practice/stats';
import { duration } from '@/lib/format';
import { isoOrder } from '@/lib/isoOrder';

/**
 * A profile's Activity (owner, Dec 28, of the five pictures: "E. All three, with a switch"): the same sessions as a
 * list, a calendar or photos first, picked with the small switch beside the month. What the three decide is here; how
 * they look is in components/profile/ActivityPane.
 */
export type ActivityView = 'list' | 'calendar' | 'photos';

const KEY = 'courtside-activity-view';
let view: ActivityView = 'list';
let read = false;
const listeners = new Set<() => void>();
const put = (next: ActivityView) => { view = next; listeners.forEach((l) => l()); };

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (!read) {
    read = true;
    void AsyncStorage.getItem(KEY).then((was) => { if (was === 'calendar' || was === 'photos') put(was); }).catch(() => undefined);
  }
  return () => { listeners.delete(listener); };
}

/** The layout last picked on this phone, the same on every profile. */
export function useActivityView(): [ActivityView, (next: ActivityView) => void] {
  const now = useSyncExternalStore(subscribe, () => view, () => view);
  return [now, pickView];
}

function pickView(next: ActivityView) {
  read = true;
  put(next);
  void AsyncStorage.setItem(KEY, next).catch(() => undefined);
}

/** One session on a profile: its post, and the words and numbers every layout uses. */
export interface ActivityItem {
  post: Post;
  session: SessionDetail;
  /** The day it was played, 'YYYY-MM-DD'; the day it was posted when the post does not say. */
  day: string;
  title: string;
  place: string;
  picture?: string;
}

export interface ActivityMonth {
  /** 'YYYY-MM'. */
  key: string;
  /** "December", with its year when that is not this one. */
  name: string;
  /** "12 sessions, 14h 28m". */
  line: string;
  items: ActivityItem[];
}

const first = (w: SessionWith) => (w.name?.trim() ? firstName(w.name) : shownName(w));
const names = (list: SessionWith[]) => (list.length > 2 ? `${first(list[0])} and ${list.length - 1} others` : list.map(first).join(' and '));

/** "Beat Mira 6–4 3–6 7–5", "Lost to Leo 4–6 6–7", "Practice with Dev", "Run". Anyone the viewer blocked is left out. */
export function activityTitleOf(s: SessionDetail, hidden: ID[] = []): string {
  const { opponents, partners } = sessionPeople(s, hidden);
  const score = scoreText(s.sets);
  const vs = names(opponents);
  const beside = partners.length ? ` with ${names(partners)}` : '';
  const decided = s.kind === 'match' && s.won !== undefined && s.ended?.how !== 'stopped';
  const what = decided
    ? vs ? `${s.won ? 'Beat' : 'Lost to'} ${vs}` : `${s.won ? 'Won' : 'Lost'}${beside}`
    : `${s.kind === 'match' && s.ended?.how === 'stopped' ? 'Unfinished match' : whatWord(s)}${vs ? ` against ${vs}` : beside}`;
  return score ? `${what} ${score}` : what;
}

/** "1h 46m at Alder Park", "43 min". */
export const activityLineOf = (item: ActivityItem): string => {
  const time = duration(Math.round(item.session.minutes));
  return !item.place ? time : item.post.court ? `${time} at ${item.place}` : `${time}, ${item.place}`;
};

const noon = (day: string) => new Date(`${day}T12:00:00`);
export const dayNumber = (day: string) => Number(day.slice(8));
export const shortWeekday = (day: string) => noon(day).toLocaleDateString(undefined, { weekday: 'short' });
/** "Sun, Dec 27". */
export const weekdayAndDate = (day: string) => noon(day).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
/** "Sunday, December 27". */
export const longDay = (day: string) => noon(day).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });

/** What a screen reader says for a session, in any layout. */
export const spokenActivity = (item: ActivityItem) =>
  `Open ${item.title}, ${longDay(item.day)}, ${spokenDuration(item.session.minutes)}${item.place ? `, ${item.place}` : ''}`;

/** The sessions by month, newest day first: by the day played, so a pinned or late post sits where it was played. */
export function activityMonths(posts: Post[], hidden: ID[] = [], now = new Date()): ActivityMonth[] {
  const items = posts.flatMap((post): ActivityItem[] => (post.session ? [{
    post,
    session: post.session,
    day: post.session.day ?? localDay(post.createdAt),
    title: activityTitleOf(post.session, hidden),
    place: post.court?.name ?? post.location?.trim() ?? '',
    picture: post.thumbnailUrl ?? post.imageUrl,
  }] : []));
  items.sort((a, b) => isoOrder(b.day, a.day) || Date.parse(b.post.createdAt) - Date.parse(a.post.createdAt));
  const months = new Map<string, ActivityItem[]>();
  for (const item of items) {
    const key = item.day.slice(0, 7);
    const list = months.get(key);
    if (list) list.push(item); else months.set(key, [item]);
  }
  return [...months].map(([key, list]) => {
    const minutes = Math.round(list.reduce((n, i) => n + i.session.minutes, 0));
    const thisYear = key.slice(0, 4) === String(now.getFullYear());
    return {
      key,
      name: noon(`${key}-01`).toLocaleDateString(undefined, thisYear ? { month: 'long' } : { month: 'long', year: 'numeric' }),
      line: `${list.length} ${list.length === 1 ? 'session' : 'sessions'}, ${duration(minutes)}`,
      items: list,
    };
  });
}

/** A month's squares, Sunday first: null before the 1st, then each day. */
export function monthDays(key: string): (string | null)[] {
  const [y, m] = key.split('-').map(Number);
  const lead = new Date(y, m - 1, 1).getDay();
  const days = new Date(y, m, 0).getDate();
  return [...Array<null>(lead).fill(null), ...Array.from({ length: days }, (_, i) => `${key}-${String(i + 1).padStart(2, '0')}`)];
}

/** The photo diary's rows: a photo on its own, two side by side, or a session with no photo as a slim line. */
export type DiaryRow = { kind: 'big' | 'wide' | 'line'; item: ActivityItem } | { kind: 'pair'; items: [ActivityItem, ActivityItem] };

/** Photos in a run go big, then two and two; one left over runs wide, so no row is ever half empty. */
export function diaryRows(items: ActivityItem[]): DiaryRow[] {
  const rows: DiaryRow[] = [];
  let run: ActivityItem[] = [];
  const flush = () => {
    run.forEach((item, i) => {
      if (i === 0) rows.push({ kind: 'big', item });
      else if (i % 2 === 1) rows.push(i + 1 < run.length ? { kind: 'pair', items: [item, run[i + 1]] } : { kind: 'wide', item });
    });
    run = [];
  };
  for (const item of items) {
    if (item.picture) run.push(item);
    else { flush(); rows.push({ kind: 'line', item }); }
  }
  flush();
  return rows;
}
