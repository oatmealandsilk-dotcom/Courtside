import type { HeadToHead, ID, MatchSet, PracticeSession, SessionPlayer, SessionTag } from '@/data/types';
import { setsWinner } from '@/features/activity/score';

/*
 * The head to head that shows each time you log a match against someone (Jan 1, 2027, Robert: "Everytime you log a match
 * against someone it will show up a head to head"; app/head-to-head draws it). When it opens, and the record on it.
 * Plain functions: no screen, no server.
 */

/** Someone typed in who isn't on CourtSide ("Dev", "Dev and Sam"), as names. */
export const typedNames = (text: string | undefined): string[] =>
  (text ?? '').split(/\s*(?:,|&|\+|\/|\band\b)\s*/i).map((n) => n.trim()).filter(Boolean).slice(0, 3);

/** Sessions it has been shown for in this run of the app, so logging and then posting one match shows it once. */
const shown = new Set<ID>();
/** The session it is open for now: adding the score from it comes back to it, never to a second one. */
let openFor: ID | null = null;
export const headToHeadOpen = (sessionId: ID | null) => { openFor = sessionId; };

/** What Continue goes on to: the session's own post page, the Share session screen of a post just made, or back. */
export type After = { to: 'post'; /** The hit it came from, whose page it also is. */ hit?: ID } | { to: 'share'; post: ID } | { to: 'back' };

/** The page for a match just logged, or null when it has none: not a match, nobody was across the net, or it has been shown. */
export function headToHeadAfter({ sessionId, kind, players, text, after }: { sessionId: ID | undefined; kind: PracticeSession['kind'] | undefined; players: SessionPlayer[]; text?: string; after: After }) {
  if (!sessionId || kind !== 'match' || openFor === sessionId || shown.has(sessionId)) return null;
  const across = players.filter((p) => p.role === 'opponent');
  const names = typedNames(text);
  if (!across.length && !names.length) return null;
  shown.add(sessionId);
  return {
    pathname: '/head-to-head' as const,
    params: {
      session: sessionId, next: after.to, ...(after.to === 'share' ? { post: after.post } : {}), ...(after.to === 'post' && after.hit ? { hit: after.hit } : {}),
      // Who it was goes along: the tags are still on their way to the server when the page opens.
      ...(across.length ? { across: across.map((p) => p.id).join(',') } : {}),
      ...(players.some((p) => p.role === 'partner') ? { beside: players.filter((p) => p.role === 'partner').map((p) => p.id).join(',') } : {}),
      ...(names.length ? { names: names.join(',') } : {}),
    },
  };
}

export interface RecordNow {
  wins: number;
  losses: number;
  /** The same without this match: what the number was before it. */
  was: { wins: number; losses: number };
  /** This match waits for them to confirm it. */
  waiting: boolean;
}

type Scored = PracticeSession & { sets: MatchSet[]; won: boolean };
/** A match of your own log that counts: a score, and someone who won it (the server's rule, head_to_head). */
export const counts = (s: PracticeSession | undefined): s is Scored => !!s && s.kind === 'match' && !s.fromSessionId && !!s.sets?.length && (setsWinner(s.sets) ?? s.won) !== undefined;
const wonIt = (s: Scored): boolean => setsWinner(s.sets) ?? s.won;

const sum = (base: { wins: number; losses: number }, list: Scored[]) => ({
  wins: base.wins + list.filter(wonIt).length, losses: base.losses + list.filter((s) => !wonIt(s)).length,
});

/**
 * Your record against one player with this match in it. The server counts only matches they have confirmed (`known`); the
 * ones you logged that still wait for them are added here, this one among them, so three matches in a row never each say
 * "1–0". One they said no to is never counted.
 */
export function recordAgainst({ known, me, other, sessions, tags, session }: { known: Pick<HeadToHead, 'wins' | 'losses' | 'last'>; me: ID; other: ID; sessions: PracticeSession[]; tags: SessionTag[]; session?: PracticeSession }): RecordNow {
  const tagOf = (id: ID) => tags.find((t) => t.sessionId === id && t.taggerId === me && t.taggedId === other);
  // They logged the same match themselves and you confirmed it: it is in the server's count already.
  // Never one of your own: two matches in a day can end 6–4 both. Games only, as one of you may have left a tiebreak's points out.
  const games = (sets: MatchSet[] | undefined) => JSON.stringify((sets ?? []).map(([a, b]) => [a, b]));
  const last = known.last && !sessions.some((s) => s.id === known.last!.sessionId && s.userId === me) ? known.last : undefined;
  const theirs = (s: PracticeSession) => !!last && last.day === s.day && games(last.sets) === games(s.sets);
  const waits = (s: PracticeSession) => {
    const tag = tagOf(s.id);
    return tag ? tag.status === 'pending' && !tag.dropped && tag.role === 'opponent' : s.id === session?.id;
  };
  const mine = [...(session && !sessions.some((s) => s.id === session.id) ? [session] : []), ...sessions];
  const waiting = mine.filter((s) => s.userId === me && waits(s) && !theirs(s)).filter(counts);
  const now = sum(known, waiting);
  const self = counts(session) ? session : undefined;
  const isWaiting = !!self && waiting.some((s) => s.id === self.id);
  const inCount = isWaiting || (!!self && (tagOf(self.id)?.status === 'accepted' || theirs(self)));
  const was = self && inCount ? { wins: now.wins - (wonIt(self) ? 1 : 0), losses: now.losses - (wonIt(self) ? 0 : 1) } : now;
  // The server's count can be a moment behind an accepted match: never below nothing.
  return { ...now, was: { wins: Math.max(0, was.wins), losses: Math.max(0, was.losses) }, waiting: isWaiting };
}

/** The same for someone who isn't on CourtSide: every scored match in your own log against that name. */
export function recordAgainstName({ me, name, sessions, session }: { me: ID; name: string; sessions: PracticeSession[]; session?: PracticeSession }): RecordNow {
  const is = (s: PracticeSession) => { const n = typedNames(s.opponent); return n.length === 1 && n[0].toLowerCase() === name.toLowerCase(); };
  const list = sessions.filter((s) => s.userId === me && is(s)).filter(counts);
  const was = list.filter((s) => s.id !== session?.id);
  return { ...sum({ wins: 0, losses: 0 }, list), was: sum({ wins: 0, losses: 0 }, was), waiting: false };
}
