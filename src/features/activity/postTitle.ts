import type { Post, SessionDetail } from '@/data/types';
import { localDay } from '@/features/practice/stats';
import { isSupabaseConfigured } from '@/lib/supabase';
import { sessionTitle, whatWord } from './format';
import { cutWords } from '@/lib/cutWords';

/*
 * A session post's words, Strava's way (Dec 9, owner: "Let's do a title and
 * then an optional decoration", i.e. description): a TITLE, "Morning practice"
 * unless the player renames it, and under it an optional DESCRIPTION. Never
 * two lines saying the same thing (owner, Dec 9: "I don't like how there are
 * two captions like this").
 *
 * No new column: both live in the post's words (`body`), the title on the
 * first line and the description after it ("Morning practice\nGreat hit").
 * Older app builds and every plain place that shows a post's words (grids,
 * search, alerts) simply show both lines.
 *
 * Posts from before TITLE_FROM were written with one caption box: their words
 * are the caption, under the title the card works out (autoTitleOf), as they
 * always showed, except that a caption which only repeats a title is no
 * longer shown twice.
 */

/** The most a title holds (one line on a card). */
export const TITLE_MAX = 60;

/**
 * Posts made from this moment have a title line (the New post page's Title field). Older ones keep their caption
 * under the worked-out title. In the demo (no server) its seed posts stand for those older posts, and what is posted
 * while it runs is new.
 */
export const TITLE_FROM = isSupabaseConfigured ? Date.parse('2026-12-09T00:00:00Z') : Date.now();

/** "Evening match": what it was and when it was posted, the title a card gave every session post before titles. */
export const autoTitleOf = (post: Pick<Post, 'createdAt'>, s: SessionDetail) =>
  sessionTitle(whatWord(s), { day: s.day ?? localDay(post.createdAt), startHour: new Date(post.createdAt).getHours() });

const plain = (text: string) => text.toLowerCase().replace(/\s+/g, ' ').trim();

/** "Morning practice", "Thursday match", "Evening strength training": only the title the app makes, case and spacing aside. */
const AUTO = /^(morning|afternoon|evening|(mon|tues|wednes|thurs|fri|satur|sun)day) [a-z][a-z -]{1,29}$/;
export const isAutoTitle = (text: string) => AUTO.test(plain(text));

/** Whether a post's first line is its title (made with the Title field), rather than all of it a caption. */
const titledPost = (post: Pick<Post, 'createdAt'>) => {
  const at = Date.parse(post.createdAt);
  return !Number.isFinite(at) || at >= TITLE_FROM;
};

/**
 * A post's headline and the line under it. A post with no session has no
 * title: its words are its caption, as ever. The description is empty when
 * there is none, or when it only says the title again (or is only an app-made
 * title, e.g. an older post whose caption was left as "Morning practice").
 */
export function postWords(post: Pick<Post, 'body' | 'createdAt' | 'session'>): { title: string | null; description: string } {
  const body = (post.body ?? '').trim();
  const s = post.session;
  if (!s) return { title: null, description: body };
  let title = autoTitleOf(post, s);
  let description = body;
  if (titledPost(post)) {
    const cut = body.indexOf('\n');
    const first = (cut < 0 ? body : body.slice(0, cut)).trim();
    if (first && first.length <= TITLE_MAX) {
      title = first;
      description = cut < 0 ? '' : body.slice(cut + 1).trim();
    }
  }
  if (description && (plain(description) === plain(title) || isAutoTitle(description))) description = '';
  return { title, description };
}

/** A post's headline: its title, or for a post with no session its words. */
export const postHeadline = (post: Pick<Post, 'body' | 'createdAt' | 'session'>) => {
  const w = postWords(post);
  return w.title ?? w.description;
};

/** The words a titled post is sent with: the title (the app-made one when left empty), then the description on the lines after. */
export function titledBody(title: string, description: string, fallback: string): string {
  const head = cutWords(title.replace(/\s+/g, ' ').trim(), TITLE_MAX) || fallback;
  const rest = description.trim();
  return rest ? `${head}\n${rest}` : head;
}

/** Whether a post is edited as a title and a description (a session post made with titles), or as one caption. */
export const editsAsTitle = (post: Pick<Post, 'createdAt' | 'session'>) => !!post.session && titledPost(post);
