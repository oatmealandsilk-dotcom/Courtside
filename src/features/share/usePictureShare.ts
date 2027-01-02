import { useEffect, useRef, useState } from 'react';
import type { View } from 'react-native';

import * as haptics from '@/lib/haptics';
import { show as showToast } from '@/lib/toast';
import { shareCard, warmShareCard } from './shareCard';

/** Share for a picture drawn out of sight (`card`): its `photos` are waited for, though not for long. */
export function usePictureShare(photos: number, title: string) {
  const card = useRef<View>(null);
  const loaded = useRef(new Set<number>());
  const [busy, setBusy] = useState(false);
  // In a browser the picture's drawing kit comes down now, so Share is instant.
  useEffect(() => { warmShareCard(); }, []);
  const share = async () => {
    if (busy) return;
    setBusy(true);
    try {
      for (let waited = 0; waited < 5000 && loaded.current.size < photos; waited += 100) await new Promise((done) => { setTimeout(done, 100); });
      const said = await shareCard(card.current, title);
      if (said) showToast({ title: said });
      else haptics.commit();
    } catch (e) {
      showToast({ title: e instanceof Error && e.message ? e.message : 'The picture could not be made. Try again.', icon: 'alert-circle-outline' });
    } finally {
      setBusy(false);
    }
  };
  return { card, busy, share, onPhoto: (i: number) => { loaded.current.add(i); } };
}
