import React, { useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import { Press } from '@/components/Press';
import { Avatar } from '@/components/ui';
import { MentionSuggestions } from '@/components/MentionSuggestions';
import { AttachButton, GifButton, AttachedPreview, type ReplyAttachment } from '@/components/ReplyMedia';
import { useMentionDraft } from '@/features/mentions/useMentionDraft';
import { isDesktopBrowser } from '@/lib/browserDevice';
import { cancelReply } from '@/lib/confirm';
import { useRevealOnFocus } from '@/lib/keyboardScroll';
import { Fold } from '@/components/ui/Fold';
import { colors, spacing, typography, TextScale } from '@/theme';
import { inputCorner } from '@/theme/look';
import { PRESS_DIM, PRESS_SHRINK } from '@/theme/press';
import { useThemedStyles } from '@/theme/ThemeProvider';

type Me = { name: string; seed: string; uri?: string };

/**
 * The reply box at the end of a thread (REPLYBOX_LOOK in ./replybox; thread-improved.png): after the last reply, a
 * strip with a hairline on top, your face and a round field ("Reply to Mira Okafor") with a photo button, as Threads
 * and Reddit have it. Typing in it opens it into the reply box the page has today: @ to tag (suggestions above it), the
 * photo or clip under the words, Cancel and Send under the field. It shares its words with the box under the question
 * (the page's draft), so they are one reply, never two.
 *
 * `me` is null for a guest: then there is no face, and a tap calls `onGuest` (the page's ask to join) instead of typing.
 */
export function EndReplyBox({ me, placeholder, label, draft, setDraft, media, setMedia, onSend, onGuest, afterReply, shown = true }: {
  me: Me | null;
  placeholder: string;
  label: string;
  draft: string;
  setDraft: (text: string) => void;
  media: ReplyAttachment | null;
  setMedia: (media: ReplyAttachment | null) => void;
  onSend: () => void;
  onGuest: () => void;
  /** Straight after a reply (not the empty note or Hidden replies): the hairline sits just under its buttons, as drawn. */
  afterReply: boolean;
  /**
   * False while the box under the question is open (it holds the words then): this one folds away, and back when
   * that one closes, rather than going and coming in a single frame (sweep Dec 15).
   */
  shown?: boolean;
}) {
  const styles = useThemedStyles(styleDefinitions);
  const input = useRef<TextInput>(null);
  const box = useRef<View>(null);
  const reveal = useRevealOnFocus();
  const tag = useMentionDraft(draft, setDraft, input);
  const [focused, setFocused] = useState(false);
  const canSend = !!draft.trim() || !!media;
  // Open (Cancel and Send showing) while it is typed in or holds a reply; a plain field otherwise.
  const open = !!me && (focused || canSend);

  const send = () => {
    if (!canSend) return;
    onSend();
    input.current?.blur();
  };

  return (
    // The strip is drawn over the room around it (see `strip`): the fold gives that room back as it opens, so at rest it
    // sits exactly where it did, and nothing of it is cut off while it moves.
    <Fold open={shown} gap={spacing.md} room={{ top: afterReply ? TUCK : 0, bottom: END_ROOM }} style={styles.edge}>
    <View ref={box} collapsable={false} style={styles.strip}>
      {open ? <MentionSuggestions candidates={tag.rows} onPick={tag.pick} maxHeight={176} /> : null}
      <View style={[styles.row, open && styles.rowOpen]}>
        {me ? <Avatar name={me.name} seed={me.seed} uri={me.uri} size={32} style={open ? styles.faceOpen : undefined} /> : null}
        <View style={styles.column}>
          {me ? (
            <View style={styles.field}>
              <View style={styles.words}>
                <TextInput
                  maxFontSizeMultiplier={TextScale.BODY}
                  ref={input}
                  keyboardType={Platform.OS === 'ios' ? 'twitter' : undefined}
                  onFocus={() => { setFocused(true); reveal(box.current ?? input.current); }}
                  onBlur={() => setFocused(false)}
                  accessibilityLabel={label}
                  placeholder={placeholder}
                  placeholderTextColor={colors.textFaint}
                  multiline
                  maxLength={10000}
                  value={draft}
                  onChangeText={setDraft}
                  onSelectionChange={tag.onSelectionChange}
                  style={styles.input}
                  // One line until there is more (a browser's text box is two lines tall otherwise).
                  {...(Platform.OS === 'web' ? ({ rows: 1 } as object) : {})}
                  // Enter sends on a computer; a phone's return is a new line, in its browser too.
                  blurOnSubmit={isDesktopBrowser() ? true : undefined}
                  onSubmitEditing={isDesktopBrowser() ? send : undefined}
                />
                {media ? <View style={styles.attached}><AttachedPreview media={media} onRemove={() => setMedia(null)} /></View> : null}
              </View>
              <View style={styles.photo}><GifButton onPick={setMedia} color={colors.textMuted} size={20} /><AttachButton onPick={setMedia} color={colors.textMuted} size={20} /></View>
            </View>
          ) : (
            // A guest: the same field, and a tap asks them to join (as the Reply button does).
            <Press accessibilityRole="button" accessibilityLabel={label} onPress={onGuest} style={styles.field}>
              <Text maxFontSizeMultiplier={TextScale.BODY} numberOfLines={1} style={[styles.input, styles.guestWords]}>{placeholder}</Text>
              <View style={styles.photo}><Ionicons name="image-outline" size={20} color={colors.textMuted} /></View>
            </Press>
          )}
          {/* Cancel and Send unfold under the field as it opens, and fold away as it closes (they popped in: sweep Dec 15). */}
          <Fold open={open} gap={spacing.sm}>
            <View style={styles.actions}>
              <Pressable accessibilityRole="button" onPress={() => cancelReply(canSend, () => { setDraft(''); setMedia(null); input.current?.blur(); })} hitSlop={8} style={({ pressed }) => pressed && { opacity: PRESS_DIM }}>
                <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.cancel}>Cancel</Text>
              </Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel="Post reply" disabled={!canSend} onPress={send} hitSlop={5} style={({ pressed }) => [styles.send, !canSend && styles.sendOff, pressed && { transform: [{ scale: PRESS_SHRINK }] }]}>
                <Ionicons name="arrow-up" size={18} color={canSend ? colors.brandInk : colors.textFaint} />
              </Pressable>
            </View>
          </Fold>
        </View>
      </View>
    </View>
    </Fold>
  );
}

const FIELD = 40;
// The page keeps 48 of room after its last line; the box takes most of it, so at the thread's end it sits just over the
// tab bar, as drawn.
const END_ROOM = spacing.xxxl - spacing.md;
// A reply ends with 16 of its own room under its buttons, and the page's 12 between parts: the hairline sits 6 under
// the buttons instead, as drawn.
const TUCK = 16 + spacing.md - 6;

const styleDefinitions = StyleSheet.create({
  // Edge to edge under the page's side padding, with the hairline across the whole width, as drawn (the fold round it
  // takes the page's side padding; END_ROOM under it and TUCK over it are its fold's room).
  edge: { marginHorizontal: -spacing.lg },
  strip: { gap: spacing.sm, paddingHorizontal: spacing.lg, paddingTop: 11, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  rowOpen: { alignItems: 'flex-start' },
  // Open, the face stays level with the field's first line.
  faceOpen: { marginTop: (FIELD - 32) / 2 },
  column: { flex: 1, gap: spacing.sm },
  field: { flexDirection: 'row', alignItems: 'flex-end', minHeight: FIELD, borderRadius: inputCorner(FIELD / 2), backgroundColor: colors.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border, paddingLeft: 14, paddingRight: 12 },
  words: { flex: 1, gap: 6 },
  // No browser focus ring: the cursor is the only sign the box is live (as today's reply box).
  input: { minHeight: FIELD, paddingTop: 10, paddingBottom: 10, color: colors.text, fontSize: 15, lineHeight: 20, letterSpacing: -0.2, textAlignVertical: 'top', ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : {}) },
  guestWords: { flex: 1, color: colors.textFaint },
  attached: { paddingBottom: 10 },
  photo: { height: FIELD, flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingLeft: spacing.sm },
  actions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 16 },
  cancel: { ...typography.smallStrong, color: colors.textMuted },
  send: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.brand },
  sendOff: { backgroundColor: colors.border },
});
