import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { challengeFor, type Challenge } from '@/features/challenge/weekly';

/** This week's challenge, on a page left open as well: the next one takes its place as the week ends, or when the app is back in front after it. */
export function useChallenge(): Challenge {
  const [challenge, setChallenge] = useState(() => challengeFor());
  useEffect(() => {
    // The same one is kept as it is, so a page is only drawn again for a new week.
    const look = () => setChallenge((was) => { const now = challengeFor(); return now.startsAt === was.startsAt ? was : now; });
    look();
    const timer = setTimeout(look, Math.max(0, challenge.endsAt - Date.now()) + 1000);
    const sub = AppState.addEventListener('change', (state) => { if (state === 'active') look(); });
    return () => { clearTimeout(timer); sub.remove(); };
  }, [challenge]);
  return challenge;
}
