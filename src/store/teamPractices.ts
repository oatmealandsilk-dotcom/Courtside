import { useCallback, useMemo } from 'react';

import { remote } from '@/data/remote';
import type { FeedGroup, ID, TeamPractice, TeamPracticePlan } from '@/data/types';
import { BLOCKED_WORDS_NOTE } from '@/features/hiddenWords/hiddenWords';
import { demoPractices, demoSessions } from '@/features/teamPractice/demo';
import * as haptics from '@/lib/haptics';

/*
 * Practices a coach sets for a group (migration 289), part of the groups' slice (store/feedGroups). Every rule is the
 * server's: who can set one, who sees which part of it. An answer shows at once and is put back when it didn't go through.
 */

export interface TeamPracticesActions {
  /** Practices in your groups, read again. False when they could not be (what was there stays). */
  loadTeamPractices: () => Promise<boolean>;
  /** Sets a practice, or changes one (`plan.id`); its id. This and every action below throws a plain sentence when it cannot. */
  setTeamPractice: (plan: TeamPracticePlan) => Promise<ID>;
  /** Coming or not, with why for the coach alone. */
  answerTeamPractice: (id: ID, day: string, yes: boolean, why?: string) => Promise<void>;
  /** The coach answers for a player. */
  markTeamPractice: (id: ID, day: string, who: ID, yes: boolean) => Promise<void>;
  /** An alert to whoever hasn't answered; how many. */
  remindTeamPractice: (id: ID, day: string) => Promise<number>;
  /** Who was there. */
  saveTeamPractice: (id: ID, day: string, here: ID[]) => Promise<void>;
  /** One day is off. */
  callOffTeamPractice: (id: ID, day: string) => Promise<void>;
  /** No more of them. */
  stopTeamPractice: (id: ID) => Promise<void>;
}

function practiceSentence(word: string): string {
  switch (word) {
    case 'not_admin': return 'Only the group’s admin can schedule practices.';
    case 'adults_only': return 'Only someone 18 or over can schedule practices. If that’s you, add your birthday in Settings.';
    case 'blocked_words': return BLOCKED_WORDS_NOTE;
    case 'bad_practice': return 'Check the days, the time and the dates, then try again.';
    case 'too_many': return 'This group has 10 practices already. End one first.';
    case 'slow_down': return 'That’s a lot of practices for one day. Try again tomorrow.';
    case 'not_found': return 'This practice isn’t there anymore.';
    case 'practice_over': return 'It’s too late to change this one.';
    case 'practice_full': return 'This practice is full. Tell your coach if you still want to come.';
    case 'too_soon': return 'You reminded them less than 6 hours ago. Try again later.';
    case 'suspended': return 'Your account is suspended, so you can’t do that right now.';
    case 'not_ready': return 'Practices aren’t switched on yet. Try again soon.';
    default: return 'That didn’t go through. Check your connection and try again.';
  }
}

interface Reads { teamPractices: TeamPractice[] | 'off' | undefined; feedGroups: FeedGroup[]; currentUserId: ID | null }

export function useTeamPractices<S extends Reads>(
  stateRef: { current: S },
  setState: (update: (prev: S) => S) => void,
  live: (...ids: (ID | null | undefined)[]) => boolean,
): TeamPracticesActions {
  const loadTeamPractices = useCallback(async (): Promise<boolean> => {
    const you = stateRef.current.currentUserId;
    if (!you) return false;
    if (!live(you)) {
      setState((prev) => (prev.teamPractices ? prev : { ...prev, teamPractices: demoPractices() }));
      return true;
    }
    try {
      const got = await remote.teamPractices();
      if (stateRef.current.currentUserId !== you) return false;
      // The same list as before stays the very same one, so nothing is drawn again for it.
      setState((prev) => (JSON.stringify(prev.teamPractices) === JSON.stringify(got) ? prev : { ...prev, teamPractices: got }));
      return true;
    } catch { return false; }
  }, [stateRef, setState, live]);

  /** Shows the change on that day (every day, with none given), sends it, and reads what is true again either way. */
  const change = useCallback(async <T,>(id: ID, day: string | null, patch: ((p: TeamPractice) => TeamPractice | null) | null, send: () => Promise<T>, demo: T): Promise<T> => {
    const you = stateRef.current.currentUserId;
    if (!you) throw new Error('Log in first.');
    const was = stateRef.current.teamPractices;
    if (patch) {
      setState((prev) => (Array.isArray(prev.teamPractices)
        ? { ...prev, teamPractices: prev.teamPractices.flatMap((p) => (p.practiceId === id && (day === null || p.day === day) ? patch(p) ?? [] : [p])) }
        : prev));
    }
    if (!live(you)) return demo;
    try {
      const out = await send();
      await loadTeamPractices();
      return out;
    } catch (e) {
      haptics.reject();
      if (stateRef.current.currentUserId === you && !(await loadTeamPractices()) && patch) setState((prev) => ({ ...prev, teamPractices: was }));
      throw new Error(practiceSentence(e instanceof Error ? e.message : ''));
    }
  }, [stateRef, setState, live, loadTeamPractices]);

  const setTeamPractice = useCallback(async (plan: TeamPracticePlan): Promise<ID> => {
    const you = stateRef.current.currentUserId;
    if (!you) throw new Error('Log in first.');
    if (!live(you)) {
      const id = plan.id ?? `tp-${Date.now().toString(36)}`;
      setState((prev) => {
        const all = Array.isArray(prev.teamPractices) ? prev.teamPractices : [];
        const members = prev.feedGroups.find((g) => g.id === plan.groupId)?.members.map((m) => m.id) ?? [];
        const days = demoSessions({ ...plan, id }, you, members).map((d) => {
          const old = all.find((p) => p.practiceId === id && p.day === d.day);
          return old ? { ...d, players: old.players, coming: old.coming, calledOff: old.calledOff } : d;
        });
        return {
          ...prev,
          feedGroups: prev.feedGroups.map((g) => (g.id === plan.groupId ? { ...g, ask: true } : g)),
          teamPractices: [...all.filter((p) => p.practiceId !== id), ...days].sort((a, b) => a.startsAt.localeCompare(b.startsAt)),
        };
      });
      return id;
    }
    try {
      const id = await remote.setTeamPractice(plan);
      // The group asks to join from now on (the server turned it on).
      setState((prev) => ({ ...prev, feedGroups: prev.feedGroups.map((g) => (g.id === plan.groupId ? { ...g, ask: true } : g)) }));
      await loadTeamPractices();
      return id;
    } catch (e) {
      haptics.reject();
      throw new Error(practiceSentence(e instanceof Error ? e.message : ''));
    }
  }, [stateRef, setState, live, loadTeamPractices]);

  const answerTeamPractice = useCallback((id: ID, day: string, yes: boolean, why?: string) => change(id, day,
    (p) => ({ ...p, answer: yes, why: yes ? null : why?.trim() || null, coming: p.coming + (yes ? 1 : 0) - (p.answer ? 1 : 0) }),
    () => remote.answerTeamPractice(id, day, yes, why), undefined), [change]);

  const markTeamPractice = useCallback((id: ID, day: string, who: ID, yes: boolean) => change(id, day,
    (p) => ({ ...p, players: p.players?.map((x) => (x.id === who ? { ...x, coming: yes, why: null } : x)) ?? null, coming: p.coming + (yes ? 1 : 0) - (p.players?.find((x) => x.id === who)?.coming ? 1 : 0) }),
    () => remote.markTeamPractice(id, day, who, yes), undefined), [change]);

  const remindTeamPractice = useCallback(async (id: ID, day: string) => {
    const now = new Date().toISOString();
    const all = stateRef.current.teamPractices;
    const waiting = Array.isArray(all) ? all.find((p) => p.practiceId === id && p.day === day)?.players?.filter((x) => x.coming === null).length ?? 0 : 0;
    return change(id, day, (p) => ({ ...p, remindedAt: now }), () => remote.remindTeamPractice(id, day), waiting);
  }, [stateRef, change]);

  const saveTeamPractice = useCallback((id: ID, day: string, here: ID[]) => change(id, day,
    (p) => ({ ...p, saved: true, players: p.players?.map((x) => ({ ...x, came: here.includes(x.id) })) ?? null }),
    () => remote.saveTeamPractice(id, day, here), undefined), [change]);

  const callOffTeamPractice = useCallback((id: ID, day: string) => change(id, day, (p) => ({ ...p, calledOff: true }), () => remote.callOffTeamPractice(id, day), undefined), [change]);
  const stopTeamPractice = useCallback((id: ID) => change(id, null, () => null, () => remote.stopTeamPractice(id), undefined), [change]);

  return useMemo(
    () => ({ loadTeamPractices, setTeamPractice, answerTeamPractice, markTeamPractice, remindTeamPractice, saveTeamPractice, callOffTeamPractice, stopTeamPractice }),
    [loadTeamPractices, setTeamPractice, answerTeamPractice, markTeamPractice, remindTeamPractice, saveTeamPractice, callOffTeamPractice, stopTeamPractice],
  );
}
