import React from 'react';

import { EmptyState, Screen } from '@/components/ui';
import { goBack } from '@/lib/goBack';
import { wayOn } from '@/lib/wayOn';

/** An admin page opened by someone who isn't one (an old link, an address typed by hand): said the same way on each, with somewhere to go. */
export function AdminsOnly({ title }: { title: string }) {
  return (
    <Screen title={title} compactTitle onBack={() => goBack()}>
      <EmptyState icon="lock-closed-outline" title="This page is for admins" action={wayOn.community} />
    </Screen>
  );
}
