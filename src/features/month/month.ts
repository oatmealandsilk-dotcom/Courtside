import type { HitRequest, ID, Post, PracticeSession, SessionTag, Story } from '@/data/types';
import { ownPhotos, type OwnPhoto } from '@/features/posts/ownPhoto';
import { localDay } from '@/features/practice/stats';
import { yearInTennis } from '@/features/wrapped/yearInTennis';
import { inWords } from '@/features/streak/streak';

/** The mark has six places. */
export const PLACES = 6;
/** For this many days a new month with no photo yet still shows the last one, to look at and share. */
const LINGERS = 7;
/** A month that ended with fewer photos than this is not worth a picture. */
export const ENOUGH = 3;

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/** "2027-01" as "January". */
export const monthName = (month: string) => MONTHS[Number(month.slice(5, 7)) - 1];

/** The photos in the mark: that month's, the six most liked once there are more, in the order they went up. The one place that picks them. */
export function monthPhotos(me: ID, posts: Post[], month: string): OwnPhoto[] {
  const all = ownPhotos(me, posts).filter((p) => p.day.startsWith(month)).reverse();
  const best = [...all].sort((a, b) => b.post.likedBy.length - a.post.likedBy.length).slice(0, PLACES);
  return all.filter((p) => best.includes(p));
}

/** The month to show: this one, or last month's for its first week while this one has no photo. */
export function monthToShow(me: ID, posts: Post[], now = new Date()): string {
  const month = localDay(now).slice(0, 7);
  const last = localDay(new Date(now.getFullYear(), now.getMonth(), 0, 12)).slice(0, 7);
  return now.getDate() <= LINGERS && !monthPhotos(me, posts, month).length && monthPhotos(me, posts, last).length >= ENOUGH ? last : month;
}

/** The days on court in a month, and who most of them were with (more than half of them, and more than one). */
export function monthDays(me: ID, month: string, data: { sessions: PracticeSession[]; posts: Post[]; stories: Story[]; hitRequests: HitRequest[]; sessionTags: SessionTag[]; leaveOut: ID[] }): { days: number; mostly?: ID } {
  const on = (at: string) => localDay(at).startsWith(month);
  const year = yearInTennis(me, Number(month.slice(0, 4)), {
    sessions: data.sessions.filter((s) => s.day.startsWith(month)),
    posts: data.posts.filter((p) => on(p.createdAt)),
    stories: data.stories.filter((s) => on(s.createdAt)),
    hitRequests: data.hitRequests.filter((h) => on(h.startsAt)),
    sessionTags: data.sessionTags.filter((t) => t.day.startsWith(month)),
    leaveOut: data.leaveOut,
  });
  const top = year.partners[0];
  return { days: year.days, mostly: top && top.days > 1 && top.days * 2 > year.days ? top.id : undefined };
}

/** "Six photos finish it. Three to go." */
export const toGo = (have: number) => (have ? `Six photos finish it. ${inWords(PLACES - have)} to go.` : 'Six photos finish it. Post your first.');
