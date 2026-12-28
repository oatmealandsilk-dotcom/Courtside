import React, { useCallback, useEffect, useRef, useState } from 'react';
import Ionicons from '@expo/vector-icons/Ionicons';

import { DrawnTick } from '@/components/session/DrawnTick';

/** How long a Copy button says Copied: long enough to be seen, short enough to copy again. */
const COPIED_MS = 1600;

/**
 * Which Copy button was just tapped, for a page with several (an admin's links): `copied` is its name for a moment, so
 * the answer shows on the button itself, where you are looking. Tapped again, it stays its full time from that tap.
 */
export function useCopied() {
  const [copied, setCopied] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const say = useCallback((name: string) => {
    setCopied(name);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(null), COPIED_MS);
  }, []);
  return { copied, say };
}

/** The mark on a Copy button: its own icon, then a tick that draws itself for as long as it says Copied. */
export function CopyMark({ done, icon = 'copy-outline', size = 14, color }: { done: boolean; icon?: keyof typeof Ionicons.glyphMap; size?: number; color: string }) {
  return done ? <DrawnTick size={size} color={color} duration={220} /> : <Ionicons name={icon} size={size} color={color} />;
}
