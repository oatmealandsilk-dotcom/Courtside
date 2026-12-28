import React, { useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Avatar } from './ui';
import { useTheme } from '@/theme/ThemeProvider';
import { colors, font } from '@/theme';
import { Press } from '@/components/Press';
/**
 * A round photo with a link under it that opens the computer's files. Your
 * profile uses it as it is; a group chat passes its own picture (`preview`)
 * and words (`label`), so the same picker serves both.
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
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState('');
  if (openRef) openRef.current = () => input.current?.click();
  return <View style={inline ? undefined : { alignItems: 'center', gap: 12, paddingVertical: 16 }}>
    <input ref={input} type="file" accept="image/*" style={{display:'none'}} onChange={event => {
      const file = event.target.files?.[0]; if (!file) return;
      if (!file.type.startsWith('image/')) { setError('Choose an image file.'); return; }
      const reader = new FileReader();
      // Cut the middle square so the circle shows the centre of the photo, not a stretched corner.
      reader.onload = () => {
        const img = new window.Image();
        img.onload = () => {
          const side = Math.min(img.width, img.height);
          const canvas = document.createElement('canvas');
          const out = Math.min(640, side);
          canvas.width = out; canvas.height = out;
          const ctx = canvas.getContext('2d');
          if (!ctx) { onChange(String(reader.result)); return; }
          ctx.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, out, out);
          onChange(canvas.toDataURL('image/jpeg', 0.88));
          setError('');
        };
        img.onerror = () => { onChange(String(reader.result)); setError(''); };
        img.src = String(reader.result);
      };
      reader.onerror = () => setError('This photo could not be opened.');
      reader.readAsDataURL(file); event.target.value = '';
    }}/>
    {inline
      ? <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel ?? label} onPress={() => input.current?.click()} style={({ pressed }) => pressed ? { opacity: 0.6 } : null}>{preview}</Pressable>
      : <Press accessibilityRole="button" accessibilityLabel={accessibilityLabel ?? label} onPress={() => input.current?.click()} style={{alignItems:'center',gap:12}}>
          {preview ?? <Avatar name={name} seed={seed} uri={value} size={88}/>}
          <Text style={{color:colors.brand,...font('600')}}>{label}</Text>
        </Press>}
    {!!error && <Text style={{color:colors.danger, ...(inline ? { paddingHorizontal: 16, paddingBottom: 12 } : null)}}>{error}</Text>}
  </View>;
}
