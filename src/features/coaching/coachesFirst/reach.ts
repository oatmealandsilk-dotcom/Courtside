import { useApp } from '@/store/AppContext';
import { COACHES_FIRST } from './switch';

/** Whether this person gets the new Coaching tab and coach's page (see ./switch). */
export function useCoachesFirst(): boolean {
  const { currentUser } = useApp();
  return COACHES_FIRST === 'everyone' || (COACHES_FIRST === 'admins' && !!currentUser?.isAdmin);
}
