import { useEffect, useState } from 'react';

import { auth } from '@/data/remote';
import { isSupabaseConfigured } from '@/lib/supabase';
import { useApp } from '@/store/AppContext';

/**
 * Whether setup asks for a username (app/(auth)/username): yes for someone it was made up for from their email (joined
 * with Google or Apple), or given another than the one they typed because that was gone. Not for someone who has just
 * typed theirs on the sign-up form, nor anyone who has changed it already. Undefined until this phone's login is read.
 */
export function useAsksUsername(): boolean | undefined {
  const { currentUser } = useApp();
  // Null: nothing typed. Undefined: not read yet.
  const [typed, setTyped] = useState<string | null | undefined>(isSupabaseConfigured ? undefined : null);
  const id = currentUser?.id;
  useEffect(() => {
    if (!isSupabaseConfigured || !id) return undefined;
    let live = true;
    auth.typedHandle().catch(() => null).then((said) => { if (live) setTyped(said); });
    return () => { live = false; };
  }, [id]);
  if (!currentUser || typed === undefined) return undefined;
  return !currentUser.handleChangedAt && typed !== currentUser.handle.toLowerCase();
}
