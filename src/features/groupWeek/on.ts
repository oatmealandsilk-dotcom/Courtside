import { isSupabaseConfigured } from '@/lib/supabase';

/**
 * The group's week (/group-week): built and tested, it waits for the owner's word (Dec 30), so on the live app nothing leads
 * to it yet. The demo keeps it, and the auto-tester with it. To turn it on: `true`, and the 'group-recap' row in
 * features/notifications/whereTo (and scripts/where-check.mjs) goes to '/group-week'.
 */
export const GROUP_WEEK_ON: boolean = !isSupabaseConfigured;
