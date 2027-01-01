import React, { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { catchSecondTap } from '@/components/ConfirmHost';
import { AskBeforeLeaving, goBack, useStillInFront } from '@/lib/goBack';
import { Press } from '@/components/Press';
import { ProfilePhotoPicker } from '@/components/ProfilePhotoPicker';
import { SELF_AVATAR_COLOR } from '@/theme/look';
import { CourtSpinner } from '@/components/CourtSpinner';
import { Button, Collapse, Field, Screen, SegmentedControl } from '@/components/ui';
import { SCALES, ratingBand, roundRating } from '@/features/players/ratingScales';
import { linkNeededFor, linkOnScale, proofLinkKept, proofLinkOk } from '@/features/players/ratingProof';
import { RatingProofField } from '@/components/RatingProofField';
import { BLOCKED_WORDS_NOTE } from '@/features/hiddenWords/hiddenWords';
import { refusedAsTyped } from '@/features/hiddenWords/refusedAsTyped';
import { finishTown, type CityHit } from '@/features/places/search';
import * as haptics from '@/lib/haptics';
import { NAME_NOT_EMAIL, badName, hasEmail } from '@/lib/shownName';
import { show as showToast } from '@/lib/toast';
import { LocationField } from '@/components/LocationField';
import { useApp } from '@/store/AppContext';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { buttonShape, colors, font, radius, spacing, typography } from '@/theme';
import { TextScale, oneLine } from '@/theme/textScale';
import { CapsLabel, setupLook } from '@/components/setup/SetupBits';
import { EDIT_PROFILE_V2 } from '@/features/profile/editProfileV2';
import { clearUnsavedWords, peekUnsavedWords } from '@/features/profile/unsavedWords';
import { isOfficial } from '@/features/players/official';

/** Your picture, name, bio and city. Opened before the app has your account, it waits and then fills in. */
export default function EditProfile() {
  const styles = useThemedStyles(styleDefinitions);
  const { currentUser, detectedCoords, actions } = useApp();
  // Your picture with no photo: 'today' keeps the picker's own fixed preview colour, as before SELF_AVATAR_COLOR; else your own seed.
  const photoSeed = (SELF_AVATAR_COLOR as string) === 'today' ? undefined : currentUser?.avatarSeed;
  const [avatarUrl, setAvatarUrl] = useState(currentUser?.avatarUrl);
  // Words of yours that did not save: the boxes open with them, still to save, as Ask a coach opens with a question that
  // didn't post (sweep Dec 29: a long bio was gone once the note about it was). From here on the page has them.
  const [unsent] = useState(() => peekUnsavedWords(currentUser?.id));
  useEffect(() => { if (unsent) clearUnsavedWords(currentUser?.id); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const [name, setName] = useState(unsent?.name ?? currentUser?.name ?? '');
  const [bio, setBio] = useState(unsent?.bio ?? currentUser?.bio ?? '');
  const [location, setLocation] = useState(unsent?.location ?? currentUser?.location ?? '');
  const [cityAt, setCityAt] = useState((unsent?.location === undefined ? currentUser?.cityAt : unsent.cityAt) ?? null);
  // Words CourtSide refuses (migration 117) are said before leaving, and what you wrote stays to change.
  const [checking, setChecking] = useState(false);
  // The first time your account is here, its details fill the fields — once, so typing is never overwritten.
  const filled = useRef(!!currentUser);
  useEffect(() => {
    if (filled.current || !currentUser) return;
    filled.current = true;
    setAvatarUrl(currentUser.avatarUrl);
    setName(currentUser.name);
    setBio(currentUser.bio);
    setLocation(currentUser.location);
    // The rating too: its boxes were set up before the account was here, empty.
    const p = currentUser.profile;
    if (p) {
      setSystem(p.skillSystem === 'UTR' ? 'UTR' : 'NTRP');
      setRatingText(p.rating && p.skillSystem !== 'ITF' ? p.rating.toFixed(1) : '');
    }
  }, [currentUser]);
  // Game details (EDIT_PROFILE_V2's row) opens the edit steps on Your game, and Back from
  // there reaches About you, which also has your name and city. Changed there, they show
  // here on the way back, so Save never puts the old ones back; anything you had typed
  // here yourself stays. (The old page has no link to those steps; this is harmless there.)
  // The bio and the picture too, when a newer account comes in (changed on another device).
  const seen = useRef({ name: currentUser?.name ?? '', location: currentUser?.location ?? '', bio: currentUser?.bio ?? '', avatarUrl: currentUser?.avatarUrl });
  useEffect(() => {
    if (!currentUser) return;
    const was = seen.current;
    seen.current = { name: currentUser.name, location: currentUser.location, bio: currentUser.bio, avatarUrl: currentUser.avatarUrl };
    if (currentUser.bio !== was.bio && bio === was.bio) setBio(currentUser.bio);
    if (currentUser.avatarUrl !== was.avatarUrl && avatarUrl === was.avatarUrl) setAvatarUrl(currentUser.avatarUrl);
    if (currentUser.name !== was.name && name === was.name) setName(currentUser.name);
    if (currentUser.location !== was.location && location === was.location) {
      setLocation(currentUser.location);
      setCityAt(currentUser.cityAt ?? null);
    }
  }, [currentUser?.name, currentUser?.location, currentUser?.bio, currentUser?.avatarUrl]); // eslint-disable-line react-hooks/exhaustive-deps
  // Your rating, edited right here (Oct 5, owner: no separate page for it). Saved with the rest by Save changes.
  const prof = currentUser?.profile;
  const hadRating = !!prof?.rating && prof.skillSystem !== 'ITF';
  const [system, setSystem] = useState<'NTRP' | 'UTR'>(prof?.skillSystem === 'UTR' ? 'UTR' : 'NTRP');
  const [ratingText, setRatingText] = useState(hadRating ? prof!.rating!.toFixed(1) : '');
  const scale = SCALES[system];
  const typed = Number(ratingText.replace(',', '.'));
  const ratingEmpty = ratingText.trim() === '';
  const ratingOk = !ratingEmpty && Number.isFinite(typed) && typed >= scale.min && typed <= scale.max;
  // A rating above the line needs a UTR or USTA profile link (Dec 16, owner; features/players/ratingProof): the box
  // shows right under the rating, starting with the link already sent for it. It is never
  // required (owner, Dec 28): without one the number is saved as not checked yet.
  const claim = prof?.ratingClaim;
  const [proofLink, setProofLink] = useState(claim?.status === 'pending' ? claim.link ?? '' : '');
  const proofShown = !!prof && ratingOk && linkNeededFor(prof, system, roundRating(typed, scale.decimals));
  const ratingNew = !!prof && ratingOk && (roundRating(typed, scale.decimals) !== prof.rating || system !== prof.skillSystem);
  const proofTyped = proofLink.trim() !== '';
  const proofOk = proofTyped && proofLinkOk(proofLink);
  const proofHolds = !proofShown || !proofTyped || proofOk;
  // A link typed for the number already waiting (the Profile card's ask, answered here): a change to save on its own.
  const proofNew = proofShown && proofOk && !ratingNew && proofLinkKept(proofLink) !== claim?.link;
  // Game details (EDIT_PROFILE_V2's row) can change the rating too (Back to About you): back here, the box shows the new one, so Save never
  // puts the old one back. A number you had typed here yourself stays.
  const shownFor = (p?: typeof prof) => ({ text: p?.rating && p.skillSystem !== 'ITF' ? p.rating.toFixed(1) : '', system: p?.skillSystem === 'UTR' ? 'UTR' as const : 'NTRP' as const });
  const seenRating = useRef(shownFor(prof));
  useEffect(() => {
    if (!prof) return;
    const was = seenRating.current;
    const now = shownFor(prof);
    seenRating.current = now;
    if ((now.text !== was.text || now.system !== was.system) && ratingText === was.text && system === was.system) {
      setSystem(now.system);
      setRatingText(now.text);
    }
  }, [prof?.rating, prof?.skillSystem]); // eslint-disable-line react-hooks/exhaustive-deps
  // What you typed on each scale, kept for coming back to it (sweep Dec 15: UTR and back to NTRP quietly made a saved
  // 4.0 into 3.5). Only a number that differs from the one saved on that scale: the saved one is always there to come
  // back to, and shows a change made in Game details meanwhile.
  const typedOn = useRef<Partial<Record<'NTRP' | 'UTR', string>>>({});
  const changeSystem = (next: 'NTRP' | 'UTR') => {
    if (next === system) return;
    haptics.tap();
    const saved = shownFor(prof);
    const savedOn = (s: 'NTRP' | 'UTR') => (saved.system === s && saved.text ? saved.text : undefined);
    if (ratingText.trim() && ratingText !== savedOn(system)) typedOn.current[system] = ratingText;
    else delete typedOn.current[system];
    setSystem(next);
    setProofLink((was) => linkOnScale(was, prof, next));
    // A number on one scale means nothing on the other: the new one shows what it last had, or its saved number, and
    // only with neither the middle of the scale. No rating yet stays empty: switching scale is not picking a level.
    setRatingText(typedOn.current[next] ?? savedOn(next) ?? (prof?.rating ? (next === 'UTR' ? 6 : 3.5).toFixed(1) : ''));
  };
  // Set as Save goes back, so it never asks about what it has just saved.
  const leaving = useRef(false);
  const inFront = useStillInFront();
  const gone = useRef(false);
  useEffect(() => { gone.current = false; return () => { gone.current = true; }; }, []);
  // Each letter typed takes the town's place off (LocationField). Typed back to the town that is saved, it has that one's
  // place again: Save sent it with none, and "near you" went by nothing (sweep Dec 30).
  const changeTown = (next: string, at: { lat: number; lng: number } | null) => {
    setLocation(next);
    setCityAt(at ?? (next.trim() && next.trim() === (currentUser?.location ?? '').trim() ? currentUser?.cityAt ?? null : null));
  };
  // The boxes as they are when the check is over (up to four seconds on a slow connection), not as they were at the tap.
  const boxes = useRef({ words: [name, bio, location], cannot: false, save: (_town: CityHit | null) => {} });
  const saveAll = () => {
    if (checking) return;
    setChecking(true);
    // Half a town's name and straight to Save is finished here, the way leaving its box finishes it (LocationField): that
    // came after the page had gone, and "Durh" was saved, with no place on the map (sweep Dec 29).
    const half = location;
    const town = currentUser && !cityAt && half.trim() && half.trim() !== (currentUser.location ?? '').trim() ? finishTown(half, detectedCoords) : null;
    void refusedAsTyped(async (words) => (await Promise.all([actions.wordsRefused(words), town]))[0], () => boxes.current.words).then(async (refused) => {
      const whole = await town;
      // The page went meanwhile (signed out, say): nothing is saved after it, and nothing closed.
      if (gone.current) return;
      setChecking(false);
      if (refused) {
        haptics.reject();
        showToast({ title: BLOCKED_WORDS_NOTE, body: 'Change them and save again.', icon: 'alert-circle-outline', long: true });
        return;
      }
      // Changed since the tap to something that can't be saved (the name taken out): it stays, with Save greyed.
      if (boxes.current.cannot) return;
      const at = whole && boxes.current.words[2] === half ? whole : null;
      if (at) { setLocation(at.name); setCityAt({ lat: at.lat, lng: at.lng }); }
      boxes.current.save(at);
      // Another page opened over this one meanwhile (Username, Game details): it is saved, and that page stays.
      if (!inFront()) return;
      leaving.current = true;
      // Opened from a link or after a reload there is no page behind it: the profile, then.
      goBack('/profile');
      // A double tap on Save: the second one never opens the menu that sits there on the profile.
      catchSecondTap();
    });
  };
  const saveRating = () => {
    if (!prof || !ratingOk || !proofHolds) return;
    const next = roundRating(typed, scale.decimals);
    if (next !== prof.rating || system !== prof.skillSystem) actions.completeOnboarding({ ...prof, skillSystem: system, rating: next }, proofShown && proofOk ? proofLink : undefined);
    else if (proofNew) actions.sendRatingLink(proofLink);
  };

  // The redraw (EDIT_PROFILE_V2). CourtSide's own account shows no rating anywhere, so it has no Tennis list here.
  const official = isOfficial(currentUser?.id);
  const showRating = !!prof && !official;
  const sameAt = (a?: { lat: number; lng: number } | null, b?: { lat: number; lng: number } | null) => (a?.lat ?? null) === (b?.lat ?? null) && (a?.lng ?? null) === (b?.lng ?? null);
  const ratingChanged = showRating && ratingOk && (roundRating(typed, scale.decimals) !== prof!.rating || system !== prof!.skillSystem);
  // Save waits until something is different from what is saved (the photo saves on its own).
  const changed = !!currentUser && (
    name.trim() !== currentUser.name.trim()
    || bio.trim() !== (currentUser.bio ?? '').trim()
    || location.trim() !== (currentUser.location ?? '').trim()
    || (!!location.trim() && !sameAt(cityAt, currentUser.cityAt))
    || ratingChanged
    || proofNew
  );
  // Something you typed that going back would lose: it asks first. Not the photo (saved already), nor your town's spot on
  // its own (a refresh can round it while the page is open); a rating that won't do yet was typed too.
  const shownRating = shownFor(prof);
  const unsaved = !!currentUser && filled.current && (
    name.trim() !== currentUser.name.trim()
    || bio.trim() !== (currentUser.bio ?? '').trim()
    || location.trim() !== (currentUser.location ?? '').trim()
    || (showRating && (ratingOk ? ratingChanged : ratingText.trim() !== shownRating.text))
    || proofNew
  );
  const cannot = badName(name) || (showRating && !ratingEmpty && !ratingOk) || (showRating && !proofHolds);
  const saveOff = cannot || !changed;
  boxes.current = {
    words: [name, bio, location],
    cannot,
    save: (town) => {
      actions.updateIdentity({ name: name.trim(), bio: bio.trim(), location: town?.name ?? location.trim(), cityAt: town ? { lat: town.lat, lng: town.lng } : location.trim() ? cityAt : null });
      if (!(EDIT_PROFILE_V2 && official)) saveRating();
    },
  };

  if (EDIT_PROFILE_V2) {
    return (
      <Screen
        title="Edit profile"
        compactTitle
        onBack={() => goBack('/profile')}
        // Save in the header, as an iPhone's own edit pages have it: never under the floating tab bar or the keyboard.
        right={currentUser ? (
          <Press
            accessibilityRole="button"
            accessibilityLabel="Save changes"
            accessibilityState={{ disabled: saveOff, busy: checking }}
            disabled={saveOff || checking}
            hitSlop={8}
            onPress={saveAll}
            style={[styles.save, saveOff && styles.saveOff]}
          >
            {checking ? <CourtSpinner size={14} ink={colors.bg} /> : <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.saveText, saveOff && styles.saveTextOff]}>Save</Text>}
          </Press>
        ) : undefined}
      >
        {!currentUser ? (
          <View style={{ paddingVertical: 60, alignItems: 'center' }}><CourtSpinner size={28} /></View>
        ) : (
          <View style={styles.page}>
            {unsaved || checking ? <AskBeforeLeaving saved={leaving} saving={checking} /> : null}
            {/* A chosen photo saves at once (Instagram's way, Oct 4); everything below waits for Save. */}
            <ProfilePhotoPicker name={name} seed={photoSeed} value={avatarUrl} label="Edit picture" accessibilityLabel="Change profile photo" onChange={(uri) => {
              setAvatarUrl(uri);
              actions.updateIdentity({ avatarUrl: uri });
            }} />
            <View style={styles.inset}>
              <View style={styles.row}>
                <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.rowLabel}>Name</Text>
                <View style={styles.rowBox}>
                  <Field row accessibilityLabel="Name" placeholder="Your name" value={name} onChangeText={setName} autoCapitalize="words" maxLength={60} />
                </View>
              </View>
              {hasEmail(name) ? <Text accessibilityLiveRegion="polite" maxFontSizeMultiplier={TextScale.CARD} style={[styles.level, styles.ratingBad, { paddingBottom: spacing.sm }]}>{NAME_NOT_EMAIL}</Text> : null}
              <View style={styles.hairline} />
              {/* The username has its own page: it has rules (once a month) and a live check. */}
              <Pressable accessibilityRole="button" accessibilityLabel={`Username, @${currentUser.handle}. Change it`} onPress={() => router.push('/change-handle')} style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}>
                <Text {...oneLine(TextScale.CARD)} style={[styles.rowLabel, styles.longLabel]}>Username</Text>
                <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.rowValue} numberOfLines={1}>@{currentUser.handle}</Text>
                <Ionicons name="chevron-forward" size={16} color={colors.textFaint} style={styles.chevron} />
              </Pressable>
              <View style={styles.hairline} />
              <View style={[styles.row, styles.bioRow]}>
                <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.rowLabel, styles.bioLabel]}>Bio</Text>
                <View style={styles.rowBox}>
                  <Field bare multiline minHeight={92} accessibilityLabel="Bio" placeholder="A line about your tennis" value={bio} onChangeText={setBio} maxLength={300} />
                </View>
              </View>
              <View style={styles.hairline} />
              <LocationField row value={location} onChange={changeTown} />
            </View>
            {showRating ? (
              <View style={styles.group}>
                <View style={styles.caps}><CapsLabel>Tennis</CapsLabel></View>
                <View style={styles.inset}>
                  {/* Your UTR or NTRP, right here: the number, the scale, and what it means. */}
                  <View style={styles.ratingBlock}>
                    <View style={[styles.row, styles.ratingRowRoomy]}>
                      <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.rowLabel}>Rating</Text>
                      <View style={styles.rowBox}>
                        <Field row accessibilityLabel={`${system} rating`} value={ratingText} onChangeText={setRatingText} placeholder={system === 'UTR' ? '6.0' : '3.5'} keyboardType="decimal-pad" selectTextOnFocus />
                      </View>
                      <View style={styles.system}>
                        <SegmentedControl<'NTRP' | 'UTR'> calm accessibilityLabel="Rating system" value={system} onChange={changeSystem} segments={[{ value: 'NTRP', label: 'NTRP' }, { value: 'UTR', label: 'UTR' }]} />
                      </View>
                    </View>
                    <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.level, !ratingEmpty && !ratingOk && styles.ratingBad]}>
                      {ratingOk ? ratingBand(system, roundRating(typed, scale.decimals)) : ratingEmpty ? 'Add yours: it shows on your profile.' : `Enter ${scale.min.toFixed(1)}–${scale.max.toFixed(1)}`}
                    </Text>
                  </View>
                  <Collapse open={proofShown}>
                    <View style={styles.hairline} />
                    <RatingProofField variant="row" value={proofLink} onChangeText={setProofLink} claim={claim} system={system} />
                  </Collapse>
                  <View style={styles.hairline} />
                  {/* Plays, hand, backhand, surface: opens straight on the edit steps' Your game (step 1), not About you, which repeats this page. */}
                  <Pressable accessibilityRole="button" accessibilityLabel="Game details" onPress={() => router.push({ pathname: '/onboarding', params: { from: 'edit', step: '1' } })} style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}>
                    <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.linkText}>Game details</Text>
                    <Ionicons name="chevron-forward" size={16} color={colors.textFaint} style={styles.chevron} />
                  </Pressable>
                </View>
              </View>
            ) : null}
          </View>
        )}
      </Screen>
    );
  }

  return (
    <Screen title="Edit profile" onBack={() => goBack('/profile')}>
      {!currentUser ? (
        <View style={{ paddingVertical: 60, alignItems: 'center' }}><CourtSpinner size={28} /></View>
      ) : (
        <View style={{ gap: 20 }}>
          {unsaved || checking ? <AskBeforeLeaving saved={leaving} saving={checking} /> : null}
          {/* Instagram's way (Oct 4, owner): a chosen photo saves at once, without Save changes.
              Only the photo: anything typed above still waits for Save changes. */}
          <ProfilePhotoPicker name={name} seed={photoSeed} value={avatarUrl} onChange={(uri) => {
            setAvatarUrl(uri);
            if (currentUser) actions.updateIdentity({ avatarUrl: uri });
          }} />
          <Field label="Name" value={name} onChangeText={setName} hint={hasEmail(name) ? NAME_NOT_EMAIL : undefined} />
          {/* The username has its own page: it has rules (once a month) and a live check. */}
          <View style={styles.wrap}>
            <Text style={styles.label}>Username</Text>
            <Press accessibilityRole="button" accessibilityLabel={`Username, @${currentUser.handle}. Change it`} onPress={() => router.push('/change-handle')} style={styles.box}>
              <Text style={styles.value} numberOfLines={1}>@{currentUser.handle}</Text>
              <Ionicons name="chevron-forward" size={16} color={colors.textFaint} />
            </Press>
          </View>
          {/* Your UTR or NTRP, right here: the scale, the number, and what it means. */}
          {prof ? (
            <View style={styles.wrap}>
              <Text style={styles.label}>Rating</Text>
              <View style={styles.ratingRow}>
                <View style={{ flex: 1 }}>
                  <SegmentedControl<'NTRP' | 'UTR'> calm value={system} onChange={changeSystem} segments={[{ value: 'NTRP', label: 'NTRP' }, { value: 'UTR', label: 'UTR' }]} />
                </View>
                <View style={styles.ratingBox}>
                  <Field label="" accessibilityLabel={`${system} rating`} value={ratingText} onChangeText={setRatingText} placeholder={system === 'UTR' ? '6.0' : '3.5'} keyboardType="decimal-pad" />
                </View>
              </View>
              <Text style={[styles.ratingNote, !ratingEmpty && !ratingOk && styles.ratingBad]}>
                {ratingOk ? ratingBand(system, roundRating(typed, scale.decimals)) : ratingEmpty ? 'Add yours: it shows on your profile.' : `Enter ${scale.min.toFixed(1)}–${scale.max.toFixed(1)}`}
              </Text>
              <Collapse open={proofShown}>
                <RatingProofField value={proofLink} onChangeText={setProofLink} claim={claim} system={system} />
              </Collapse>
            </View>
          ) : null}
          <Field label="Bio" value={bio} onChangeText={setBio} multiline />
          <LocationField value={location} onChange={changeTown} />
          <Button label="Save changes" disabled={badName(name) || (!ratingEmpty && !ratingOk) || !proofHolds} loading={checking} onPress={saveAll} />
        </View>
      )}
    </Screen>
  );
}

// Matches the text fields above it, so the row reads as one of them.
const styleDefinitions = StyleSheet.create({
  wrap: { gap: spacing.sm },
  label: { ...typography.smallStrong, color: colors.textMuted },
  box: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
  value: { flex: 1, fontSize: 15, color: colors.text },
  empty: { color: colors.textMuted },
  ratingRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  ratingBox: { width: 96 },
  ratingNote: { ...typography.small, color: colors.textMuted },
  ratingBad: { color: colors.danger },
  // The redraw (EDIT_PROFILE_V2): the sign-up redraw's inset lists, label-left rows on hairlines.
  page: { gap: setupLook.sectionGap, paddingBottom: spacing.lg },
  group: { gap: spacing.sm },
  caps: { paddingHorizontal: spacing.lg },
  inset: { ...setupLook.inset },
  // Labels 88 wide with no gap, as LocationField's own row draws Town, so every value starts on one line.
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 48, paddingHorizontal: spacing.lg },
  rowPressed: { backgroundColor: colors.surfaceAlt },
  rowLabel: { ...typography.body, color: colors.textMuted, width: 88 },
  // Username fills the label's column at the largest text: it shrinks a hair there rather than break in two, and stays clear of the @name.
  longLabel: { paddingRight: 6 },
  rowBox: { flex: 1, minWidth: 0 },
  rowValue: { flex: 1, ...typography.body, fontSize: 15, ...font('500'), color: colors.text },
  chevron: { marginLeft: spacing.sm },
  bioRow: { alignItems: 'flex-start', paddingTop: 6, paddingBottom: spacing.md },
  bioLabel: { paddingTop: 7 },
  hairline: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginLeft: spacing.lg },
  ratingBlock: { paddingBottom: spacing.md },
  // Dec 22 polish: the NTRP / UTR switch is as tall as the row, so it sat on the list's top edge: 8 above it.
  ratingRowRoomy: { paddingTop: spacing.sm },
  system: { width: 132, marginLeft: spacing.sm },
  level: { ...typography.small, color: colors.textMuted, paddingLeft: spacing.lg + 88, paddingRight: spacing.lg, marginTop: 2 },
  linkText: { flex: 1, ...typography.body, color: colors.text },
  save: { minWidth: 64, paddingHorizontal: 14, minHeight: buttonShape.smallHeight, borderRadius: buttonShape.smallRadius, ...buttonShape.curve, backgroundColor: colors.text, alignItems: 'center', justifyContent: 'center' },
  saveOff: { backgroundColor: colors.surfaceAlt },
  saveText: { ...typography.smallStrong, fontSize: buttonShape.smallLabel, color: colors.bg },
  saveTextOff: { color: colors.textMuted },
});
