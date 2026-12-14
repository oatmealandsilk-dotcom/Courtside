/**
 * The Coaching tab with the coaches first, and a coach's page to match (Dec 14, owner picked it from the pictures:
 * "coaching-C"). One switch for everything in this folder:
 *
 *   'off'       today's Coaching tab, coach's page and question page, exactly as they were
 *   'admins'    the new ones for admins only
 *   'everyone'  the new ones for everyone
 *
 * Back to today's: 'off', then an update. Nothing of today's is removed: app/(tabs)/coaches.tsx and app/coach/[id].tsx
 * still hold it.
 */
export type Reach = 'off' | 'admins' | 'everyone';
export const COACHES_FIRST = 'everyone' as Reach;
