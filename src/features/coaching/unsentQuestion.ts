import AsyncStorage from '@react-native-async-storage/async-storage';

import type { CoachSpecialty, ID } from '@/data/types';
import { keepsUnsent } from '@/features/navigation/writing';

/**
 * Questions to the coaches kept on this phone, so Ask a coach opens with one already typed instead of empty: one that
 * didn't post (no connection, say), or one left half-written. Each stays only until Ask a coach has opened with it. A
 * clip isn't kept: it is picked again.
 */
export interface UnsentCoachQuestion { title: string; body: string; specialty: CoachSpecialty }
/** `draft`: left half-written, never posted. */
type Kept = UnsentCoachQuestion & { who?: ID; draft: boolean };

// The last one kept comes first. A list, so one that fails to post never takes the place of one half-written, nor the other way round.
let kept: Kept[] = [];
keepsUnsent(() => kept.length > 0, (me) => { kept = kept.filter((k) => k.who !== me); });

/** This account's next one (another account on the phone, or a visitor with nobody signed in, never sees it): one that didn't post before one half-written. */
function nextFor(me?: ID | null): Kept | undefined {
  const mine = kept.filter((k) => !k.who || k.who === me);
  return mine.find((k) => !k.draft) ?? mine[0];
}

export function keepUnsentCoachQuestion(question: UnsentCoachQuestion, who?: ID, draft = false) {
  kept = [{ title: question.title, body: question.body, specialty: question.specialty, who, draft }, ...kept];
}
/** The kept question Ask a coach opens with. */
export function peekUnsentCoachQuestion(me?: ID | null): (UnsentCoachQuestion & { draft: boolean }) | null {
  const next = nextFor(me);
  return next ? { title: next.title, body: next.body, specialty: next.specialty, draft: next.draft } : null;
}
/** Ask a coach has opened with the kept question (the one peek showed): it goes, and any other waits its turn. */
export function clearUnsentCoachQuestion(me?: ID | null) {
  const next = nextFor(me);
  kept = kept.filter((k) => k !== next);
}

/**
 * A coach's answer still being written, by whose it is and which question: kept while the app is open, so leaving the
 * question to look at something, or an answer that did not send, never loses the words.
 */
const answers = new Map<string, string>();
keepsUnsent(() => answers.size > 0, (me) => { for (const key of [...answers.keys()]) if (key.startsWith(`${me}:`)) answers.delete(key); });
export function keepCoachAnswer(who: ID | null, questionId: ID, text: string) {
  if (!who) return;
  if (text.trim()) answers.set(`${who}:${questionId}`, text);
  else answers.delete(`${who}:${questionId}`);
}
export function peekCoachAnswer(who: ID | null, questionId: ID): string { return (who && answers.get(`${who}:${questionId}`)) || ''; }

/**
 * The questions posted from this phone since the app opened. Their page opens before the server has them: should one
 * then come off it, it never posted, where any other question that goes was deleted.
 */
const askedHere = new Set<ID>();
export function noteCoachQuestionAsked(id: ID) { if (id) askedHere.add(id); }
export function coachQuestionAskedHere(id: ID) { return askedHere.has(id); }

/*
 * A question with a clip is saved only once the clip has uploaded (Nov 3). Its
 * words are written on the phone while the clip goes up, so an app closed in
 * that time doesn't lose them: the next time the app opens they are the kept
 * question above, and Ask a coach opens with them typed.
 */
const KEY = 'courtside-coach-question-uploading';
// This run of the app: a note left by a run before it is one whose upload never finished.
const RUN = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
interface Uploading extends UnsentCoachQuestion { id: ID; who: ID; run: string }

/** Notes the words of a question whose clip is uploading. */
export function holdCoachQuestionWhileUploading(id: ID, who: ID, question: UnsentCoachQuestion) {
  const note: Uploading = { id, who, run: RUN, title: question.title, body: question.body, specialty: question.specialty };
  void AsyncStorage.setItem(KEY, JSON.stringify(note)).catch(() => undefined);
}

/** The question's upload is over (saved, refused, deleted or kept in memory): its note goes. */
export function releaseCoachQuestion(id: ID) {
  void AsyncStorage.getItem(KEY)
    .then((raw) => {
      const note = raw ? (JSON.parse(raw) as Partial<Uploading>) : null;
      if (note?.id === id) return AsyncStorage.removeItem(KEY);
      return undefined;
    })
    .catch(() => undefined);
}

// At open: a note from a run that closed mid-upload becomes the kept question.
try {
  void AsyncStorage.getItem(KEY)
    .then((raw) => {
      if (!raw) return;
      const note = JSON.parse(raw) as Partial<Uploading>;
      if (note.run === RUN) return; // this run's own upload, still going
      void AsyncStorage.removeItem(KEY).catch(() => undefined);
      if (typeof note.title !== 'string' || typeof note.body !== 'string' || !note.specialty) return;
      keepUnsentCoachQuestion({ title: note.title, body: note.body, specialty: note.specialty }, note.who);
    })
    .catch(() => undefined);
} catch {
  // No storage here (the web build being drawn ahead of time): nothing to bring back.
}
