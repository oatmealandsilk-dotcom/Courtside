import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Button, Field, Screen } from '@/components/ui';
import { catchSecondTap } from '@/components/ConfirmHost';
import { AskBeforeLeaving, goBack } from '@/lib/goBack';
import { looksEmpty } from '@/lib/looksEmpty';
import { useApp } from '@/store/AppContext';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { colors, spacing, typography } from '@/theme';
import { cutWords } from '@/lib/cutWords';

/** Your gear bag, part of your Tennis profile: whatever you fill in shows there; leave the rest blank. */
export default function EditGear() {
  const styles = useThemedStyles(styleDefinitions);
  const { currentUser, actions } = useApp();
  const gear = currentUser?.profile.gear;
  const [racket, setRacket] = useState(gear?.racket ?? '');
  const [strings, setStrings] = useState(gear?.strings ?? '');
  const [tension, setTension] = useState(gear?.tension ?? '');
  const [shoes, setShoes] = useState(gear?.shoes ?? '');
  // Opened before the account has arrived, it fills in once it does — once, so typing is never overwritten.
  const filled = useRef(!!currentUser);
  useEffect(() => {
    if (filled.current || !currentUser) return;
    filled.current = true;
    const g = currentUser.profile.gear;
    setRacket(g?.racket ?? ''); setStrings(g?.strings ?? ''); setTension(g?.tension ?? ''); setShoes(g?.shoes ?? '');
  }, [currentUser]);
  // Newer gear coming in (changed on another device) fills the boxes not typed in, so Save never puts the old back.
  const seen = useRef(gear);
  useEffect(() => {
    const was = seen.current;
    seen.current = gear;
    if (was === gear || !filled.current) return;
    const fresh = (key: keyof NonNullable<typeof gear>, now: string, set: (v: string) => void) => { if (now === (was?.[key] ?? '')) set(gear?.[key] ?? ''); };
    fresh('racket', racket, setRacket); fresh('strings', strings, setStrings); fresh('tension', tension, setTension); fresh('shoes', shoes, setShoes);
  }, [gear]); // eslint-disable-line react-hooks/exhaustive-deps
  const tidy = (v: string) => (looksEmpty(v) ? undefined : cutWords(v.trim(), 80));
  // Typed and not saved: going back asks first (AskBeforeLeaving), except as Save itself goes back.
  const leaving = useRef(false);
  const unsaved = !!currentUser && filled.current && ([[racket, gear?.racket], [strings, gear?.strings], [tension, gear?.tension], [shoes, gear?.shoes]] as const)
    .some(([now, was]) => (tidy(now) ?? '') !== (tidy(was ?? '') ?? ''));
  const save = () => {
    leaving.current = true;
    actions.updateProfile({ gear: { racket: tidy(racket), strings: tidy(strings), tension: tidy(tension), shoes: tidy(shoes) } });
    goBack('/profile-details');
    // A double tap on Save: the second one never opens what is under it on the page it goes back to.
    catchSecondTap();
  };
  return (
    <Screen title="Gear bag" compactTitle onBack={() => goBack('/profile-details')}>
      <View style={styles.body}>
        {unsaved ? <AskBeforeLeaving saved={leaving} /> : null}
        <Text style={styles.lead}>Shows on your Tennis profile. Fill in what you like; blanks stay hidden.</Text>
        <Field label="Racket" value={racket} onChangeText={setRacket} autoCapitalize="words" />
        <View style={styles.pair}>
          <View style={{ flex: 1 }}><Field label="Strings" value={strings} onChangeText={setStrings} autoCapitalize="words" /></View>
          <View style={{ width: 110 }}><Field label="Tension" value={tension} onChangeText={setTension} placeholder="lbs" /></View>
        </View>
        <Field label="Shoes" value={shoes} onChangeText={setShoes} autoCapitalize="words" />
        <View style={styles.save}><Button label="Save" onPress={save} full /></View>
      </View>
    </Screen>
  );
}

const styleDefinitions = StyleSheet.create({
  body: { gap: spacing.lg, paddingBottom: spacing.xxl },
  lead: { ...typography.body, color: colors.textMuted, lineHeight: 22 },
  pair: { flexDirection: 'row', gap: spacing.md },
  // Dec 22 polish: the action a step apart from the fields (24 above it, not the fields' own 16).
  save: { marginTop: spacing.sm },
});
