import type { HitRequest, Post, Question, User } from '@/data/types';
import { spotsFor } from '@/features/hits/audience';
import { hitWhenThere } from '@/features/hits/courtClock';
import { isFlexibleHit } from '@/features/hits/flexible';

/*
 * The line that goes with a link shared outside the app: short, about the
 * person or the court rather than the app, and ending on something to do.
 * The link itself does the explaining once it is opened.
 */

const first = (u?: User | null) => u?.name.trim().split(/\s+/)[0] || (u ? `@${u.handle}` : 'A player');
const clip = (s: string, n: number) => { const t = s.replace(/\s+/g, ' ').trim(); return t.length > n ? `${t.slice(0, n - 1).trimEnd()}…` : t; };

export function postShareText(post: Post, author: User | undefined, me: string | null): string {
  // A group post's words stay in the group: the message goes to people who may not be in it.
  if (post.groupId) return 'A post in a CourtSide group';
  const words = clip(post.body, 70);
  const what = post.kind === 'clip' || post.videoUrl ? 'clip' : post.imageUrl ? 'photo' : 'post';
  const where = post.court?.name ? ` at ${post.court.name}` : '';
  if (author?.id === me) return words ? `“${words}” · my ${what}${where} on CourtSide` : `My latest ${what}${where}, on CourtSide`;
  return words ? `“${words}” · ${first(author)} on CourtSide` : `${first(author)}'s ${what}${where}, on CourtSide`;
}

export function hitShareText(hit: HitRequest, author: User | undefined, me: string | null): string {
  const left = spotsFor(hit, me);
  const need = left > 1 ? `${left} players` : 'a hitting partner';
  // On the court's clock: it goes to people who play there, whatever clock the sender is on.
  const when = hitWhenThere(hit);
  // No court yet (Flexible): "Today 6pm near Cary, court flexible".
  const where = isFlexibleHit(hit) ? `${hit.place.near ? ` near ${hit.place.near}` : ''}, court flexible` : ` at ${hit.place.name}`;
  // Full: when and where alone, as there is no spot to ask anyone into.
  if (!left) return `${author?.id === me ? 'My' : `${first(author)}’s`} hit: ${when}${where}`;
  return author?.id === me
    ? `Need ${need}: ${when}${where}. You in?`
    : `${first(author)} needs ${need}: ${when}${where}. You in?`;
}

export function profileShareText(user: User, me: string | null): string {
  return user.id === me ? 'Come hit with me on CourtSide' : `Play with ${first(user)} (@${user.handle}) on CourtSide`;
}

export function questionShareText(question: Question): string {
  return `“${clip(question.title, 80)}” · players are answering on CourtSide`;
}

export function courtShareText(name: string): string {
  return `Who’s playing at ${name}? See on CourtSide`;
}
