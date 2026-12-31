import React, { useEffect, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Avatar } from './ui';
import { CircleCrop } from './CircleCrop';
import { colors, font } from '@/theme';
import { useTheme } from '@/theme/ThemeProvider';
import { afterMenu } from '@/lib/confirm';
import { Press } from '@/components/Press';
/**
 * A round photo with a link under it that opens your photos. Your profile
 * uses it as it is; a group chat passes its own picture (`preview`) and
 * words (`label`), so the same picker serves both.
 */
export function ProfilePhotoPicker({ value, name, onChange, label = 'Change profile photo', accessibilityLabel, preview, seed = 'profile-photo-preview', inline = false, openRef }: {
  value?: string; name: string; onChange: (uri: string) => void;
  /** The link's words under the picture. */
  label?: string;
  /** What a screen reader says, when it should differ from the words shown (Edit profile's "Edit picture"). */
  accessibilityLabel?: string;
  /** Drawn in place of the default 88px avatar. */
  preview?: React.ReactNode;
  /** Whose picture it is (their avatarSeed), so a face with no photo wears their colour: your own on Edit profile (SELF_AVATAR_COLOR). */
  seed?: string;
  /** Only `preview`, as a full-width row (sign-up's "Add a profile photo"): no 88px face, no link under it, no padding. */
  inline?: boolean;
  /** Filled with the way to open the photos, for a button elsewhere on the page (sign-up's "Choose a photo"). */
  openRef?: React.MutableRefObject<(() => void) | null>;
}) {
  useTheme();
  const [error,setError] = useState('');
  const [cropping, setCropping] = useState<string | null>(null);
  // Whether the page is still here when the photos are asked for again after Cancel.
  const here = useRef(true);
  useEffect(() => { here.current = true; return () => { here.current = false; }; }, []);
  const choose = async () => {
    setError('');
    try { const result = await ImagePicker.launchImageLibraryAsync({mediaTypes:['images'],quality:0.9});
      // The phone's own cropper is a square; ours is the circle the picture is shown in.
      if (!result.canceled) setCropping(result.assets[0].uri);
    } catch { setError('Your photos couldn’t be opened. Try again in a moment.'); }
  };
  if (openRef) openRef.current = () => { void choose(); };
  return <View style={inline ? undefined : {alignItems:'center',gap:12,paddingVertical:16}}>
    {/* Back from the crop means the wrong photo: straight back into your photos to pick again, once the crop
        has gone. Asked for at once, the photos land on the closing crop and a phone shuts them instead,
        leaving the empty crop over a page that takes no taps. Not at all if the page has gone meanwhile. */}
    {cropping ? <CircleCrop uri={cropping} onDone={(uri) => { setCropping(null); onChange(uri); }} onCancel={() => { setCropping(null); afterMenu(() => { if (here.current) void choose(); }); }} /> : null}
    {inline
      ? <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel ?? label} onPress={() => { void choose(); }} style={({ pressed }) => pressed ? { opacity: 0.6 } : null}>{preview}</Pressable>
      : <Press accessibilityRole="button" accessibilityLabel={accessibilityLabel ?? label} style={{alignItems:'center',gap:12}} onPress={() => { void choose(); }}>{preview ?? <Avatar name={name} seed={seed} uri={value} size={88}/>}<Text style={{color:colors.brand,...font('600')}}>{label}</Text></Press>}
    {!!error && <Text style={{color:colors.danger, ...(inline ? { paddingHorizontal: 16, paddingBottom: 12 } : null)}}>{error}</Text>}
  </View>;
}
