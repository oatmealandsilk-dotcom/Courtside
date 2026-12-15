import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

import type { TrainingPlan } from '@/data/types';

/*
 * The last week the coach wrote, kept on this phone for each account (sweep Dec 15, round 2): the AI coach used to ask
 * the server on every open, so its Today card (and This week) only came after that round trip, and the page moved
 * under your thumb each visit. Kept with the profile key the server keeps it by (planKey) and the week's Monday, so a
 * changed profile or a new week never shows an old plan. One week per account, nothing else.
 */
const KEY = 'courtside-ai-week:';
interface Kept { planHash: string; weekOf: string; plan: TrainingPlan }
const memory = new Map<string, Kept>();

/** This week's Monday, as both the coach's week and the stand-in have it (fetchAiPlan, generatePlan). */
export function thisMonday(): string {
  const monday = new Date();
  monday.setHours(0, 0, 0, 0);
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  return monday.toISOString();
}

const fits = (kept: Kept | undefined, planHash: string): TrainingPlan | undefined =>
  kept && kept.planHash === planHash && kept.weekOf === thisMonday() && kept.plan?.days?.length ? kept.plan : undefined;

const parse = (raw: string | null): Kept | undefined => {
  if (!raw) return undefined;
  try { return JSON.parse(raw) as Kept; } catch { return undefined; }
};

/** The kept week, at once (this visit's copy, or the browser's storage), or undefined. */
export function keptWeekNow(userId: string, planHash: string): TrainingPlan | undefined {
  if (!userId || !planHash) return undefined;
  let kept = memory.get(userId);
  if (!kept && Platform.OS === 'web') {
    try { kept = parse(window.localStorage.getItem(KEY + userId)); } catch { /* none */ }
    if (kept) memory.set(userId, kept);
  }
  return fits(kept, planHash);
}

/** The kept week from the phone's storage (it only answers later), or undefined. */
export async function keptWeek(userId: string, planHash: string): Promise<TrainingPlan | undefined> {
  const now = keptWeekNow(userId, planHash);
  if (now || Platform.OS === 'web' || !userId || !planHash) return now;
  const kept = parse(await AsyncStorage.getItem(KEY + userId).catch(() => null));
  if (kept && !memory.has(userId)) memory.set(userId, kept);
  return fits(kept, planHash);
}

/** Keeps the week the coach just wrote, for the next open. */
export function keepWeek(userId: string, planHash: string, plan: TrainingPlan): void {
  if (!userId || !planHash) return;
  const kept: Kept = { planHash, weekOf: plan.weekOf, plan };
  memory.set(userId, kept);
  const raw = JSON.stringify(kept);
  if (Platform.OS === 'web') { try { window.localStorage.setItem(KEY + userId, raw); } catch { /* private mode: this visit only */ } return; }
  void AsyncStorage.setItem(KEY + userId, raw).catch(() => undefined);
}
