import type { FeedGroup, GroupHours, ID, Post, PracticeGroup } from '@/data/types';
import { weekKey, weekStart } from '@/features/commit/week';
import { pictureOf } from '@/features/practiceGroup/useMemories';

/*
 * The group's week (Dec 30, owner: "like weekly recap with the group stuff like that ... super satisfying to watch"):
 * last week, Monday to Sunday, out of what your practice group's page already holds. Nothing here is new to the server:
 *
 *   - the photos are the group's memories (useMemories), by the day they were posted;
 *   - the hours are the group's number (migration 272), one total for the week: never a day's, never one person's;
 *   - "everyone played their days" is the group streak (268), said only once the week is closed. A week someone missed
 *     says nothing about it, as its row in Notifications doesn't.
 */

/** At most this many of the week's photos, and this many of them from one post. */
const PHOTOS_MAX = 10;
const PER_POST = 3;

export interface WeekPhoto {
  key: string;
  uri: string;
  /** 0 for Monday. */
  day: number;
  post: Post;
}

export interface GroupWeekData {
  /** Its Monday, "2026-12-21". */
  week: string;
  photos: WeekPhoto[];
  /** Minutes on court between you; null when the group has no number to show. */
  minutes: number | null;
  /** Minutes more than the week before; null when it isn't more. */
  more: number | null;
  people: number;
  /** Weeks in a row up to and with this one, everyone having played their days; 0 when someone didn't, or it isn't closed yet. */
  streak: number;
}

/** The Monday of last week. */
export function lastWeek(now = new Date()): { from: Date; to: Date; key: string } {
  const to = weekStart(now);
  const from = new Date(to);
  from.setDate(from.getDate() - 7);
  return { from, to, key: weekKey(from) };
}

/** The most liked first until there are enough, a day's first photo before any day's second, then in the order they were posted. */
function pick(memories: Post[], from: Date, to: Date): WeekPhoto[] {
  const all = memories
    .filter((p) => { const at = Date.parse(p.createdAt); return at >= from.getTime() && at < to.getTime(); })
    .flatMap((post) => {
      const day = (new Date(post.createdAt).getDay() + 6) % 7;
      const uris = post.videoUrl || !post.imageUrls?.length ? [pictureOf(post)!] : post.imageUrls.filter(Boolean).slice(0, PER_POST);
      return uris.map((uri, i) => ({ key: `${post.id}-${i}`, uri, day, post, i }));
    });
  const rank = new Map<string, number>();
  for (let d = 0; d < 7; d += 1) {
    all.filter((p) => p.day === d).sort((a, b) => a.i - b.i || b.post.likedBy.length - a.post.likedBy.length).forEach((p, n) => rank.set(p.key, n * 1000 - p.post.likedBy.length));
  }
  return all.sort((a, b) => rank.get(a.key)! - rank.get(b.key)!).slice(0, PHOTOS_MAX)
    .sort((a, b) => Date.parse(a.post.createdAt) - Date.parse(b.post.createdAt) || a.i - b.i)
    .map(({ key, uri, day, post }) => ({ key, uri, day, post }));
}

export function groupWeek(group: FeedGroup, practice: PracticeGroup, memories: Post[], hours: GroupHours | null | 'off' | undefined, now = new Date()): GroupWeekData {
  const { from, to, key } = lastWeek(now);
  const number = hours && hours !== 'off' && hours.groupId === group.id && hours.shown && hours.weeks.length > 1 ? hours : null;
  const at = number ? number.weeks.length - 2 : -1;
  const minutes = number?.weeks[at] || null;
  const past = number ? (at > 0 ? number.weeks[at - 1] : number.before ? number.before[number.before.length - 1] : 0) : 0;
  const streak = practice.lastWeekOpen ? 0 : practice.streak - (practice.thisWeekMade ? 1 : 0);
  return { week: key, photos: pick(memories, from, to), minutes, more: minutes && past && minutes > past ? minutes - past : null, people: number ? number.people : 0, streak: Math.max(0, streak) };
}

/** Whether there is a week to look back on. */
export const worthShowing = (w: GroupWeekData) => w.photos.length > 0 || (w.minutes ?? 0) > 0 || w.streak > 0;

/* ------------------------------ Where each photo goes ------------------------------ */

export interface Box { x: number; y: number; w: number; h: number }

/** One thing on screen at a time: a photo at its own shape, or two wide ones by the same person on the same day, one over the other. */
export interface Beat { photos: number[]; post: Post; day: number }

const WIDE = 1.15;

export function beatsOf(photos: WeekPhoto[], shapes: number[]): Beat[] {
  const beats: Beat[] = [];
  photos.forEach((p, i) => {
    const last = beats[beats.length - 1];
    const pair = last && last.photos.length === 1 && last.post.authorId === p.post.authorId && last.day === p.day && shapes[i] >= WIDE && shapes[last.photos[0]] >= WIDE;
    if (pair) last.photos.push(i);
    else beats.push({ photos: [i], post: p.post, day: p.day });
  });
  return beats;
}

/** Each whole, at its own shape, as big as the room allows. */
export function framed(shapes: number[], room: Box, gap = 8): Box[] {
  const tall = (room.h - gap * (shapes.length - 1)) / shapes.length;
  const sizes = shapes.map((s) => { const w = Math.min(room.w, tall * s); return { w, h: w / s }; });
  let y = room.y + (room.h - sizes.reduce((n, s) => n + s.h, 0) - gap * (shapes.length - 1)) / 2;
  return sizes.map((s) => { const b = { x: room.x + (room.w - s.w) / 2, y, ...s }; y += s.h + gap; return b; });
}

/** The photos as a tidy wall that fills a box: rows as close to their own shapes as it can be. */
export function wall(shapes: number[], box: Box, gap = 4): Box[] {
  if (!shapes.length) return [];
  let best: { off: number; rows: number[][] } | null = null;
  for (let count = 1; count <= Math.min(4, shapes.length); count += 1) {
    // Shared out so that every row is about as wide as the next.
    const total = shapes.reduce((n, s) => n + s, 0);
    const rows: number[][] = [];
    let seen = 0;
    shapes.forEach((s, i) => {
      const r = Math.min(count - 1, Math.floor(((seen + s / 2) / total) * count));
      (rows[r] ??= []).push(i);
      seen += s;
    });
    const real = rows.filter(Boolean);
    const high = real.reduce((n, row) => n + box.w / row.reduce((a, i) => a + shapes[i], 0), 0);
    const off = Math.abs(Math.log(high / box.h));
    if (!best || off < best.off) best = { off, rows: real };
  }
  const { rows } = best!;
  const natural = rows.map((row) => box.w / row.reduce((a, i) => a + shapes[i], 0));
  const k = (box.h - gap * (rows.length - 1)) / natural.reduce((a, b) => a + b, 0);
  const out: Box[] = [];
  let y = box.y;
  rows.forEach((row, r) => {
    const h = natural[r] * k;
    const across = row.reduce((a, i) => a + shapes[i], 0);
    let x = box.x;
    row.forEach((i) => { const w = ((box.w - gap * (row.length - 1)) * shapes[i]) / across; out[i] = { x, y, w, h }; x += w + gap; });
    y += h + gap;
  });
  return out;
}
