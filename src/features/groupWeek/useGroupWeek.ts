import { useEffect, useMemo, useState } from 'react';
import { Image } from 'react-native';

import type { FeedGroup, PracticeGroup } from '@/data/types';
import { useMemories } from '@/features/practiceGroup/useMemories';
import { useGroupHours, usePracticeGroup } from '@/features/practiceGroup/usePracticeGroup';
import { useApp } from '@/store/AppContext';
import { groupWeek, type GroupWeekData } from './groupWeek';

/** Your practice group and the group it is, once both are here. */
export function useMyGroup(on = true): { practice: PracticeGroup; group: FeedGroup } | null | undefined {
  const { feedGroups, feedGroupsOn } = useApp();
  const practice = usePracticeGroup(on);
  if (practice === undefined || (practice && practice !== 'off' && feedGroupsOn === null)) return undefined;
  const group = practice && practice !== 'off' ? feedGroups.find((g) => g.id === practice.groupId) : undefined;
  return practice && practice !== 'off' && group ? { practice, group } : null;
}

/** Last week of the group you are in now. Undefined until its photos and hours are read. */
export function useGroupWeek({ practice, group }: { practice: PracticeGroup; group: FeedGroup }): GroupWeekData | undefined {
  const { memories, ready } = useMemories(group.id);
  const hours = useGroupHours();
  return useMemo(() => (ready && hours !== undefined ? groupWeek(group, practice, memories, hours) : undefined), [ready, hours, group, practice, memories]);
}

/** Long enough for a photo's shape on a weak signal; after that it is taken for an upright one. */
const WAIT_MS = 2500;
const UPRIGHT = 4 / 5;

/** How wide each photo is for its height, read before the first one shows, so nothing changes shape on screen. */
export function useShapes(uris: string[] | undefined): number[] | null {
  const key = uris?.join('\n');
  const [got, setGot] = useState<{ key: string; shapes: number[] } | null>(null);
  useEffect(() => {
    if (!uris || key === undefined) return undefined;
    let live = true;
    const one = (uri: string) => new Promise<number>((done) => {
      const late = setTimeout(() => done(UPRIGHT), WAIT_MS);
      Image.getSize(uri, (w, h) => { clearTimeout(late); done(w > 0 && h > 0 ? Math.min(2.4, Math.max(0.5, w / h)) : UPRIGHT); }, () => { clearTimeout(late); done(UPRIGHT); });
    });
    void Promise.all(uris.map(one)).then((shapes) => { if (live) setGot({ key, shapes }); });
    return () => { live = false; };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return got && got.key === key ? got.shapes : null;
}
