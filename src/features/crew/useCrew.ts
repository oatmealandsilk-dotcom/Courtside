import { useEffect, useMemo, useState } from 'react';

import type { FeedGroup, ID, User } from '@/data/types';
import { weekKey } from '@/features/commit/week';
import { isSupabaseConfigured } from '@/lib/supabase';
import { useApp } from '@/store/AppContext';
import { CREW_MIN_OTHERS, clampGoal, crewStreak, useMyCrewSaved, type CrewRow, type MyCrew } from './crew';

/*
 * Your crew, read together: the group, who is in it, everyone's week and the crew's streak (see ./crew).
 *
 * The demo plays the other side: people invited by link "join" a few seconds after the link is sent
 * (demoInviteSent), so the waiting page can be seen filling up, and their weeks are made up from their ids.
 * A real account reads its own sessions and, until migration 265 runs, nobody else's ("not counted yet").
 */

/** People who joined a demo crew after its link went out, by group. */
const demoJoined = new Map<ID, ID[]>();
const joinListeners = new Set<() => void>();
const DEMO_JOINERS: ID[] = ['u-mira', 'u-dev', 'u-june'];

/** The demo's stand-in for friends opening the link: two of them join, a few seconds apart. */
export function demoInviteSent(groupId: ID, already: ID[]) {
  if (isSupabaseConfigured) return;
  const next = DEMO_JOINERS.filter((id) => !already.includes(id) && !(demoJoined.get(groupId) ?? []).includes(id)).slice(0, 2);
  next.forEach((id, i) => {
    setTimeout(() => {
      demoJoined.set(groupId, [...new Set([...(demoJoined.get(groupId) ?? []), id])]);
      joinListeners.forEach((l) => l());
    }, 3500 + i * 4500);
  });
}

function useDemoJoined(groupId: ID | undefined): ID[] {
  const [, bump] = useState(0);
  useEffect(() => {
    const l = () => bump((n) => n + 1);
    joinListeners.add(l);
    return () => { joinListeners.delete(l); };
  }, []);
  return groupId ? demoJoined.get(groupId) ?? [] : [];
}

/** A calendar day ("2026-12-23") as a moment on this phone's own clock, not UTC's. */
function localDay(day: string): Date {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 12);
}

/** A small, steady number from an id and a week, for the demo's made-up counts. */
function seeded(s: string): number {
  let h = 7;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
}

export interface CrewView {
  saved: MyCrew;
  group: FeedGroup;
  /** Everyone in it, you first. */
  members: User[];
  /** How many besides you. */
  others: number;
  /** Whether the crew is big enough for the app to open up (when the lock is on). */
  full: boolean;
  /** Who still has to join for that. */
  needed: number;
  rows: CrewRow[];
  streak: { weeks: number; thisWeekDone: boolean };
}

/**
 * Your crew, or null when you have none (or it was left or removed), or undefined while it is being read.
 */
export function useCrew(): CrewView | null | undefined {
  const { currentUserId, currentUser, feedGroups, feedGroupsOn, sessions, users } = useApp();
  const saved = useMyCrewSaved(currentUserId);
  const group = saved ? feedGroups.find((g) => g.id === saved.groupId) : undefined;
  const joined = useDemoJoined(group?.id);

  return useMemo(() => {
    if (saved === undefined) return undefined;
    // The groups not read yet: not known whether the crew is still there.
    if (saved && !group && feedGroupsOn !== true) return undefined;
    if (!saved || !group || !currentUserId) return null;
    const ids = [...new Set([currentUserId, ...group.members.map((m) => m.id), ...joined])];
    const byId = new Map(users.map((u) => [u.id, u] as const));
    if (currentUser) byId.set(currentUser.id, currentUser);
    const members = ids.map((id) => byId.get(id)).filter((u): u is User => !!u);
    const now = new Date();
    const thisWeek = weekKey(now);
    const mineThisWeek = sessions.filter((s) => s.userId === currentUserId && weekKey(localDay(s.day)) === thisWeek).length;
    const rows: CrewRow[] = members.map((u) => {
      if (u.id === currentUserId) return { id: u.id, done: mineThisWeek, goal: saved.goal };
      if (isSupabaseConfigured) return { id: u.id, done: 0, goal: clampGoal(u.profile?.sessionsPerWeek ?? 3), unknown: true };
      const goal = clampGoal(Math.min(4, u.profile?.sessionsPerWeek ?? 3));
      return { id: u.id, done: seeded(u.id + thisWeek) % (goal + 1), goal };
    });
    const weeks = new Map<string, CrewRow[]>([[thisWeek, rows]]);
    const others = ids.length - 1;
    return {
      saved, group, members, others,
      full: others >= CREW_MIN_OTHERS,
      needed: Math.max(0, CREW_MIN_OTHERS - others),
      rows,
      streak: crewStreak(weeks, saved.since, now),
    };
  }, [saved, group, feedGroupsOn, joined, currentUserId, currentUser, users, sessions]);
}
