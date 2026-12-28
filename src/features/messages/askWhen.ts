import type { ID, Message } from '@/data/types';

/*
 * "Ask when" in a chat: a few times to pick from, sent as a plain message ("When works?" and a numbered line each), the
 * way a group invite is (features/groups/inviteMessage). This app draws it as a card with a bar per time; an older one,
 * and the phone's alert, show the words as they are. A vote is a reaction with that line's number, so everyone has one,
 * it can be changed or taken back, and nothing new is kept anywhere.
 */

export const ASK_MARKS = ['1️⃣', '2️⃣', '3️⃣', '4️⃣'] as const;
export const ASK_MIN = 2;
export const ASK_MAX = ASK_MARKS.length;
const LEAD = 'When works?';

// Always these words, whatever the phone's language: the message is read back by everyone else's phone.
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "Tue Dec 30, 6pm". */
export function askTime(d: Date): string {
  const h = d.getHours() % 12 || 12;
  const m = d.getMinutes();
  return `${DAYS[d.getDay()]} ${MONTHS[d.getMonth()]} ${d.getDate()}, ${h}${m ? `:${String(m).padStart(2, '0')}` : ''}${d.getHours() < 12 ? 'am' : 'pm'}`;
}

export const askWhenText = (times: Date[]) =>
  [LEAD, ...[...times].sort((a, b) => a.getTime() - b.getTime()).slice(0, ASK_MAX).map((t, i) => `${ASK_MARKS[i]} ${askTime(t)}`)].join('\n');

const TIME_RE = /^(?:Sun|Mon|Tue|Wed|Thu|Fri|Sat) (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) (\d{1,2}), (\d{1,2})(?::(\d{2}))?(am|pm)$/;

/** The times a message asks about, when it is exactly an Ask when; otherwise null. */
export function readAskWhen(body: string | undefined): string[] | null {
  if (!body?.startsWith(LEAD)) return null;
  const [lead, ...lines] = body.trim().split('\n');
  if (lead !== LEAD || lines.length < ASK_MIN || lines.length > ASK_MAX) return null;
  const times = lines.map((line, i) => (line.startsWith(`${ASK_MARKS[i]} `) ? line.slice(ASK_MARKS[i].length + 1) : ''));
  return times.every((t) => TIME_RE.test(t)) ? times : null;
}

/** When one of those times is, on this phone's clock: the first one on or after the day it was asked. */
export function askDate(time: string, askedAt: string): Date | null {
  const m = TIME_RE.exec(time);
  if (!m) return null;
  const from = new Date(askedAt); from.setHours(0, 0, 0, 0);
  const hour = (Number(m[3]) % 12) + (m[5] === 'pm' ? 12 : 0);
  const on = (year: number) => new Date(year, MONTHS.indexOf(m[1]), Number(m[2]), hour, Number(m[4] ?? 0));
  const d = on(from.getFullYear());
  return d < from ? on(from.getFullYear() + 1) : d;
}

/** Who picked each time. */
export const askVotes = (message: Pick<Message, 'reactions'>, count: number): ID[][] =>
  ASK_MARKS.slice(0, count).map((mark) => Object.entries(message.reactions ?? {}).filter(([, r]) => r === mark).map(([id]) => id));

/** Its reactions that are not votes (left from an older app), for the chips under it. */
export const askOtherReactions = (message: Message): Message => {
  const rest = Object.entries(message.reactions ?? {}).filter(([, r]) => !(ASK_MARKS as readonly string[]).includes(r));
  return { ...message, reactions: rest.length ? Object.fromEntries(rest) : undefined };
};
