import { pickPostMedia } from '@/components/MediaPicker';
import type { BankPhoto } from '@/data/types';
import { show as showToast } from '@/lib/toast';

import { addToBank } from './bank';

/** The phone's own photo picker, and what was picked into the bank. From the tap itself, as a browser opens its box only then. */
export async function addFromPhone(most = 10): Promise<BankPhoto[]> {
  try {
    const list = await pickPostMedia(most, { photosOnly: true });
    const uris = (list ?? []).filter((m) => m.kind === 'photo').flatMap((m) => (m.uri ? [m.uri] : []));
    if (!uris.length) return [];
    const { added, problem } = await addToBank(uris);
    if (problem) showToast({ title: added.length ? `${added.length} of ${uris.length} photos added` : 'Couldn’t add that photo', body: problem, icon: 'alert-circle-outline' });
    return added;
  } catch (e) {
    showToast({ title: 'Your photos couldn’t be opened', body: e instanceof Error ? e.message : undefined, icon: 'alert-circle-outline' });
    return [];
  }
}
