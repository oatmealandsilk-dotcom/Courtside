import type { Answer, Notification, Post, Question } from '@/data/types';

/* The simulator's proof only (simSeed.ts): the website has none of it. */
export function simLongThread(): { questions: Question[]; answers: Answer[] } { return { questions: [], answers: [] }; }
export function simClips(): Post[] { return []; }
export function simNotifications(): Notification[] { return []; }
export function simFaceFor(_id: string): string | undefined { return undefined; }
