import { useMemo } from 'react';
import { useWindowDimensions } from 'react-native';

import type { User } from '@/data/types';
import { statusLabel } from '@/features/coaching/bookings';
import { relativeTime } from '@/lib/format';
import { LAYOUT, useResponsive } from '@/lib/useResponsive';
import { useStillLoading } from '@/lib/useStillLoading';
import { useApp } from '@/store/AppContext';
import { spacing } from '@/theme';
import { TextScale } from '@/theme/textScale';
import { allQuestions, bookingItem, tabQuestions, type Booking } from './model';
import { heldQuestions, useOpenedQuestions } from './seen';

const when = (iso: string) => relativeTime(iso);

/** How wide a line of the page is, and how much bigger the phone's Text Size makes its words (for cutting an answer to its lines). */
export function useLine(): { width: number; scale: number } {
  const { width } = useResponsive();
  const { fontScale } = useWindowDimensions();
  return { width: Math.min(width, LAYOUT.soloColumn) - spacing.lg * 2, scale: Math.min(Math.max(fontScale || 1, 0.5), TextScale.CARD) };
}

/**
 * Nothing of this account's is here yet (a first open, a browser that kept nothing). What the app holds meanwhile is
 * its own sample people, never to be shown as real coaches and questions.
 */
export function useNotHere(): boolean {
  const { snapshotShown, isGuest } = useApp();
  return useStillLoading() && !snapshotShown && !isGuest;
}

/** What both lists of questions are made from. */
function useLists() {
  const { coaches, users, coachQuestions, coachReplies, coachingRequests, currentUserId: me } = useApp();
  const opened = useOpenedQuestions();
  const held = heldQuestions(me);
  const byId = useMemo(() => new Map<string, User>(users.map((u) => [u.id, u])), [users]);
  // Your private bookings; one still at Stripe's pay page is not a booking yet.
  const bookings = useMemo(() => coachingRequests.filter((r) => r.userId === me && r.status !== 'awaiting-payment').map((r): Booking => {
    const coach = coaches.find((c) => c.id === r.coachId);
    return {
      item: bookingItem(r, { coach: byId.get(coach?.userId ?? r.coachUserId ?? ''), title: coach?.services.find((s) => s.id === r.serviceId)?.title, status: statusLabel(r), when }),
      at: r.createdAt,
      waiting: r.status === 'submitted' || r.status === 'in-review',
    };
  }), [coachingRequests, coaches, byId, me]);
  return useMemo(() => ({ questions: coachQuestions, replies: coachReplies, users: byId, bookings, me, opened, held, when }), [coachQuestions, coachReplies, byId, bookings, me, opened, held]);
}

/** The tab's few questions, and whether See all would show more than them. */
export function useTabQuestions() {
  const lists = useLists();
  const shown = useMemo(() => tabQuestions({ ...lists, now: Date.now() }), [lists]);
  const total = lists.questions.filter((q) => !q.removed).length + lists.bookings.length;
  return { shown, more: total > shown.length };
}

/** Every question, for See all. */
export function useAllQuestions() {
  const lists = useLists();
  return useMemo(() => allQuestions({ ...lists, now: Date.now() }), [lists]);
}
