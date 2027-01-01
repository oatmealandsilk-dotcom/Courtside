import { useState } from 'react';

import type { User } from '@/data/types';
import { isChatOf, openOrReturn } from '@/lib/goBack';
import { show as showToast } from '@/lib/toast';
import { useApp } from '@/store/AppContext';

/** "Message Tomás" on a lesson's sheet: the sheet goes first (`close`), then the chat opens. */
export function useMessage(user: User | undefined, close: (then: () => void) => void): { messaging: boolean; message: () => Promise<void> } {
  const { actions } = useApp();
  const [messaging, setMessaging] = useState(false);
  const message = async () => {
    if (messaging || !user) return;
    setMessaging(true);
    try {
      const lock = await actions.messageLock(user.id);
      if (lock) { showToast({ title: lock, icon: 'lock-closed-outline', long: true }); return; }
      const chat = actions.openConversationWith(user.id);
      close(() => openOrReturn(`/messages/${chat}`, isChatOf(chat)));
    } finally { setMessaging(false); }
  };
  return { messaging, message };
}
