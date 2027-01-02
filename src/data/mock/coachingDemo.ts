import { Platform } from 'react-native';

import { isSupabaseConfigured } from '@/lib/supabase';
import type { Coach, CoachApplication, CoachQuestion, CoachReply, CoachSpecialty, ID, Notification, User } from '../types';
import { CURRENT_USER_ID } from './users';

/*
 * The states the Coaching tab can be in, for the auto-tester and for its pictures: the demo website with ?coaching=
 * and one of these (read as the app opens, kept for that browser tab). Never with a server.
 *
 *   answered   a coach has just answered a question of yours, another still waits
 *   first      you have never asked
 *   none       no coach is listed yet; two questions of yours wait
 *   bare       no coach and no question at all
 *   many       thirty coaches, some with long names, and a hundred questions
 *   applied    you have applied to be a coach
 *   coach      you are a listed coach nobody has rated yet
 *   starting   you were approved as a coach a moment ago: an empty page, no lesson hours, not listed
 *
 * &clip=1: the question with a clip has a picture saved beside it.
 */
type Demo = { users: User[]; coaches: Coach[]; coachQuestions: CoachQuestion[]; coachReplies: CoachReply[]; coachApplications: CoachApplication[]; coachingRequests: unknown[]; notifications: Notification[] };

const KEPT = 'courtside-demo-coaching';
function asked(): string {
  if (isSupabaseConfigured || Platform.OS !== 'web') return '';
  try {
    const search = new URLSearchParams(window.location.search);
    const state = search.get('coaching');
    if (state) window.sessionStorage.setItem(KEPT, `${state}${search.get('clip') ? '+clip' : ''}`);
    return window.sessionStorage.getItem(KEPT) ?? '';
  } catch { return ''; }
}
// While the address still says it (signing in moves to another page).
asked();

const hoursAgo = (h: number) => new Date(Date.now() - h * 3_600_000).toISOString();
const ask = (id: ID, authorId: ID, hours: number, title: string, replyIds: ID[] = [], specialty: CoachSpecialty = 'serve'): CoachQuestion => ({ id, authorId, title, body: '', specialty, createdAt: hoursAgo(hours), replyIds, resolved: false });
const say = (id: ID, questionId: ID, coachUserId: ID, hours: number, body: string): CoachReply => ({ id, questionId, coachUserId, body, createdAt: hoursAgo(hours), helpfulBy: [] });
/** The address of a clip that says a picture was saved beside it (lib/clipStill). Nothing is there: the pictures answer it themselves. */
const CLIP = 'https://clip.invalid/storage/v1/object/public/media/demo/mux1abc2-k3j9qz-still41.mp4';

const BIG = ask('cq-big', 'u-dev', 30, 'How do you actually practice returning a big serve when nobody you play has one?', ['cr-big']);
const BIG_SAID = say('cr-big', 'cq-big', 'u-mira', 28, 'Move up. Seriously. Stand two feet inside where you normally return and have your practice partner serve from the service line. The ball reaches you in the same time a big serve would.');

const OLD = ask('cq-old', 'u-june', 190, 'My toss drifts left when I am tired. How do I stop it?', ['cr-old']);
const OLD_SAID = say('cr-old', 'cq-old', 'u-nadia', 186, 'Let go of the ball later, at eye height, with a straight arm. Ten tosses before every practice, no swing.');

const NAMES = ['Bartholomew Featherstonehaugh', 'Anastasia Papadopoulou-Konstantinidis', 'Li Wei', 'Jo', 'María de los Ángeles Fernández', 'Christopher Vandenberg'];
const TOPICS: CoachSpecialty[] = ['serve', 'footwork', 'mental', 'volleys', 'juniors', 'backhand'];

export function coachingDemo<T extends Demo>(all: T): T {
  const [state, clip] = asked().split('+');
  if (!state) return all;
  // Nobody can book until paid lessons open, so a player has no private bookings.
  const base: T = { ...all, coachingRequests: [], notifications: all.notifications };
  const questions = [...base.coachQuestions, BIG, OLD].map((q) => (q.id === 'cq-2' && clip ? { ...q, videoUrl: CLIP } : q));
  const replies = [...base.coachReplies, BIG_SAID, OLD_SAID];
  const mine = questions.map((q) => (q.id === 'cq-2' ? { ...q, authorId: CURRENT_USER_ID, resolved: false } : q));
  switch (state) {
    case 'answered': {
      const back = replies.map((r) => (r.id === 'cr-3' ? { ...r, createdAt: hoursAgo(2) } : r));
      const alert: Notification = { id: 'n-cr-3', userId: CURRENT_USER_ID, actorId: 'u-tomas', kind: 'coach-reply', targetId: 'cq-2', targetKind: 'coach-question', createdAt: hoursAgo(2), read: false };
      return { ...base, coachQuestions: mine, coachReplies: back, notifications: [alert, ...base.notifications] };
    }
    case 'first': return { ...base, coachQuestions: questions.filter((q) => q.authorId !== CURRENT_USER_ID), coachReplies: replies };
    case 'none': return { ...base, coaches: [], coachReplies: [], coachQuestions: mine.filter((q) => q.authorId === CURRENT_USER_ID).map((q) => ({ ...q, replyIds: [] })) };
    case 'bare': return { ...base, coaches: [], coachReplies: [], coachQuestions: [] };
    case 'applied': return { ...base, coachApplications: [{ userId: CURRENT_USER_ID, id: 'ca-1', status: 'in-review', createdAt: hoursAgo(20), specialties: ['serve'] } as unknown as CoachApplication] };
    case 'starting': return {
      ...base,
      users: base.users.map((u) => (u.id === CURRENT_USER_ID ? { ...u, isCoach: true } : u)),
      coachApplications: [{ userId: CURRENT_USER_ID, id: 'ca-1', status: 'approved', createdAt: hoursAgo(50), specialties: ['serve'] } as unknown as CoachApplication],
      coaches: [...base.coaches, { ...base.coaches[0], id: 'co-you', userId: CURRENT_USER_ID, headline: '', credentials: [], specialties: [], services: [], yearsCoaching: 0, ratingAvg: 0, ratingCount: 0, responseTimeHours: 48, listed: false, payoutsReady: false }],
    };
    case 'coach': return {
      ...base,
      users: base.users.map((u) => (u.id === CURRENT_USER_ID ? { ...u, isCoach: true } : u)),
      coaches: [...base.coaches, { ...base.coaches[0], id: 'co-you', userId: CURRENT_USER_ID, headline: 'Backhands and match plans', credentials: ['PTR Professional'], specialties: ['backhand', 'strategy'], yearsCoaching: 6, ratingAvg: 0, ratingCount: 0, responseTimeHours: 24 }],
    };
    case 'many': {
      const people = Array.from({ length: 30 }, (_, i): User => ({ ...base.users[0], id: `u-many${i}`, handle: `coach${i}`, name: i < NAMES.length ? NAMES[i] : `Coach${i} Lastname`, avatarSeed: `many-${i}`, avatarUrl: undefined, isCoach: true, isAdmin: undefined }));
      return {
        ...base,
        users: [...base.users, ...people],
        coaches: [...people.map((u, i): Coach => ({ ...base.coaches[i % base.coaches.length], id: `co-many${i}`, userId: u.id, specialties: [TOPICS[i % TOPICS.length]], ratingCount: i % 3 ? 12 : 0, verified: i % 2 === 0 })), ...base.coaches],
        coachQuestions: [...mine, ...Array.from({ length: 100 }, (_, i) => ask(`cq-many${i}`, i % 4 ? 'u-dev' : CURRENT_USER_ID, 50 + i * 9, `Question ${i + 1}, about something that keeps going wrong on ${i % 2 ? 'the backhand side when the ball is high and I am already late getting there' : 'my serve'}`, i % 3 ? [`cr-many${i}`] : []))],
        coachReplies: [...replies, ...Array.from({ length: 100 }, (_, i) => i).filter((i) => i % 3).map((i) => say(`cr-many${i}`, `cq-many${i}`, `u-many${i % 30}`, 40 + i * 9, 'Start earlier than feels right. Turn as the ball leaves their strings, and let the racket head get above the ball before it bounces on your side.'))],
      };
    }
    default: return base;
  }
}
