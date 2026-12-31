import { demoGroups } from '@/data/mock/groups';
import { CURRENT_USER_ID } from '@/data/mock/users';
import type { ID, TeamPractice, TeamPracticePlan, TeamPracticePlayer } from '@/data/types';

/* The demo's practices: you coach the Wakefield crew's, and are a player in the JV team's. No database, nothing kept. */

const isoDay = (d: Date) => `${d.getFullYear()}-${`${d.getMonth() + 1}`.padStart(2, '0')}-${`${d.getDate()}`.padStart(2, '0')}`;
export const demoDay = (days: number) => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + days); return d; };
const isoWeekday = (d: Date) => ((d.getDay() + 6) % 7) + 1;

/** Every day of a plan from today to two weeks on, as my_practices reads them. */
export function demoSessions(plan: TeamPracticePlan & { id: ID }, coachId: ID, members: ID[]): TeamPractice[] {
  const team = members.filter((m) => m !== coachId);
  const yours = coachId === CURRENT_USER_ID;
  const out: TeamPractice[] = [];
  for (let i = 0; i <= 14; i++) {
    const d = demoDay(i);
    const day = isoDay(d);
    if (!plan.days.includes(isoWeekday(d)) || day < plan.from || day > plan.until) continue;
    d.setMinutes(plan.startMin);
    out.push({
      practiceId: plan.id, groupId: plan.groupId, day, startsAt: d.toISOString(), minutes: plan.minutes, place: plan.place, courts: plan.courts, maxPlayers: plan.maxPlayers,
      note: plan.note || null, coachId, days: plan.days, startMin: plan.startMin, tz: plan.tz, from: plan.from, until: plan.until, askDays: plan.askDays,
      calledOff: false, saved: false, remindedAt: null, yours, answer: null, why: null, team: team.length, coming: 0, names: [],
      players: yours ? team.map((id): TeamPracticePlayer => ({ id, coming: null, why: null, came: null })) : null,
    });
  }
  return out;
}

export function demoPractices(): TeamPractice[] {
  const members = (id: ID) => (demoGroups.find((g) => g.id === id)?.members ?? []).map((m) => m.id);
  const plan = (id: ID, groupId: ID, firstIn: number, note: string) => ({
    id, groupId, days: [isoWeekday(demoDay(firstIn)), isoWeekday(demoDay(firstIn + 2))].sort((a, b) => a - b), startMin: 16 * 60, minutes: 90, tz: 'America/Los_Angeles',
    from: isoDay(demoDay(firstIn)), until: isoDay(demoDay(60)), place: { name: 'Griffith Park Tennis Courts' }, courts: 3, maxPlayers: null, askDays: 2, note,
  });
  const yours = demoSessions(plan('tp-wakefield', 'g-wakefield', 1, 'Bring water and a jump rope'), CURRENT_USER_ID, members('g-wakefield'));
  if (yours[0]?.players) {
    const said: [boolean | null, string | null][] = [[true, null], [false, 'Dentist at 4'], [null, null]];
    yours[0].players = yours[0].players.map((p, i) => ({ ...p, coming: said[i % 3][0], why: said[i % 3][1] }));
    yours[0].coming = yours[0].players.filter((p) => p.coming).length;
  }
  const theirs = demoSessions(plan('tp-jv', 'g-jv', 2, 'Serves first, then sets'), 'u-sam', members('g-jv'));
  if (theirs[0]) { theirs[0].coming = 1; theirs[0].names = ['u-tomas']; }
  return [...yours, ...theirs].sort((a, b) => a.startsAt.localeCompare(b.startsAt));
}
