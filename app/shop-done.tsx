import React, { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';

import { CourtSpinner } from '@/components/CourtSpinner';
import { InkButton, PLAIN_CENTER_MEASURE, PlainActions, PlainPage, plainText } from '@/components/plain/Plain';
import { Screen } from '@/components/ui';
import { confirmOrder } from '@/features/merch/codes';
import { goBack } from '@/lib/goBack';
import { useApp } from '@/store/AppContext';
import { colors, spacing } from '@/theme';
import { useThemedStyles } from '@/theme/ThemeProvider';

/**
 * Where a Shop order paid with a code ends (features/merch/codes): Stripe itself is asked whether the money went
 * through, a few times if it is slow to say, then the page says what happens next.
 */
export default function ShopDone() {
  const styles = useThemedStyles(styleDefinitions);
  const { order, cancelled } = useLocalSearchParams<{ order?: string; cancelled?: string }>();
  const { ready } = useApp();
  const [state, setState] = useState<'checking' | 'paid' | 'unpaid' | 'unknown' | 'cancelled'>(cancelled === '1' ? 'cancelled' : order ? 'checking' : 'unpaid');
  const asked = useRef(false);
  const ask = useCallback(async () => {
    setState('checking');
    let last: boolean | null = null;
    for (let i = 0; i < 4; i++) {
      last = await confirmOrder(String(order));
      if (last) { setState('paid'); return; }
      await new Promise((r) => setTimeout(r, 1500));
    }
    setState(last === null ? 'unknown' : 'unpaid');
  }, [order]);
  useEffect(() => {
    if (!ready || asked.current || !order || cancelled === '1') return;
    asked.current = true;
    void ask();
  }, [ready, order, cancelled, ask]);

  const toShop = () => { if (router.canDismiss()) router.dismissTo('/shop'); else router.replace('/shop'); };
  const title = { checking: 'Checking your payment', paid: 'Order placed', unpaid: 'Not paid yet', unknown: 'Couldn’t check your payment', cancelled: 'Payment cancelled' }[state];
  const line = {
    checking: 'This takes a second or two.',
    paid: 'Thank you. It’s made to order, then shipped to you. Your receipt is on its way by email. Questions? Write to support@courtsidebase.com.',
    unpaid: 'Stripe hasn’t confirmed a payment. If your card was charged, write to support@courtsidebase.com and we’ll sort it out.',
    unknown: 'It may have gone through, so don’t pay again yet. Check your connection and try again.',
    cancelled: 'Nothing was charged.',
  }[state];
  return (
    <Screen title="Shop" compactTitle onBack={() => goBack('/shop')} fill>
      <PlainPage center>
        {state === 'checking' ? <CourtSpinner size={32} /> : (
          <View style={[styles.mark, state !== 'paid' && styles.markQuiet]}>
            <Ionicons name={state === 'paid' ? 'checkmark' : state === 'unknown' ? 'cloud-offline-outline' : 'close'} size={30} color={state === 'paid' ? colors.brandInk : colors.textMuted} />
          </View>
        )}
        <Text accessibilityRole="header" style={styles.title}>{title}</Text>
        <Text style={styles.lead}>{line}</Text>
        {state === 'checking' ? null : <PlainActions align="center" style={styles.actions}>{state === 'unknown' ? <InkButton label="Try again" onPress={() => void ask()} /> : <InkButton label="Back to the Shop" onPress={toShop} />}</PlainActions>}
      </PlainPage>
    </Screen>
  );
}

const styleDefinitions = StyleSheet.create({
  mark: { width: 64, height: 64, borderRadius: 32, backgroundColor: colors.brand, alignItems: 'center', justifyContent: 'center' },
  markQuiet: { backgroundColor: colors.surfaceAlt },
  title: { ...plainText.titleXl, textAlign: 'center', marginTop: spacing.lg },
  lead: { ...plainText.bodyLg, textAlign: 'center', maxWidth: PLAIN_CENTER_MEASURE },
  actions: { marginTop: spacing.xl },
});
