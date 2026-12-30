import React, { useId } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import Svg, { ClipPath, Defs, Image as SvgImage, Path, Text as SvgText } from 'react-native-svg';

import { Avatar, tintFor } from '@/components/ui';
import type { User } from '@/data/types';
import { faceAt } from '@/lib/smallCover';
import { colors, font, inkOn, radius } from '@/theme';
import { useThemedStyles } from '@/theme/ThemeProvider';

// The rules (who is in, names, mute, the unread badge, event lines, "Seen
// by") live in ./groupRules so the store can use them too; screens keep
// importing everything from here.
export {
  GROUP_CAP,
  MAX_PINNED_CHATS,
  MUTED_FOREVER,
  chatPhoto,
  eventText,
  findDirectChat,
  groupName,
  hasGroupControls,
  holdsHitSpot,
  isDirectChat,
  isGroupAdmin,
  isGroupChat,
  isMuted,
  isMutedFor,
  leaveGroupMessage,
  messageSummary,
  photoWords,
  nameList,
  removeMemberMessage,
  named,
  chatLockNote,
  groupLockNote,
  othersIn,
  seenByLabel,
  sharesReceipts,
  unreadChatCount,
} from './groupRules';

/**
 * A group's picture in the space one avatar takes: its own photo when it has
 * one; otherwise two smaller faces set corner to corner (iMessage's and
 * Instagram's group picture). The face behind has a bite taken out of it
 * where the front one sits, with a little room between, so the two read
 * apart on any ground (the inbox, the chat's washed header) with no ring
 * of a colour that might not match. It keeps its first initial, in the part
 * that shows. With one other person left it is just their face, and with
 * nobody else a plain people mark.
 *
 * `quiet` (every page, unless it says no): the faces take Avatar's quiet tones, and
 * two people are Instagram's group face, two equal faces corner to corner with
 * the front one ringed in the page colour.
 *
 * Three or more others are iMessage's group picture (Dec 28, owner: "make groupchat icons like Instagram and
 * imessages"): their faces, the first one biggest, in one round tile. Too small for that, it is the two faces.
 *
 * `grey` (Send to): faces with no photo are plain grey (Avatar's `grey`), the tile behind three or four in the page's colour with an edge.
 */
export function GroupAvatar({ people, size, photoUrl, name, quiet = true, grey = false }: { people: User[]; size: number; photoUrl?: string; name?: string; quiet?: boolean; grey?: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  const clipId = `gbite${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  if (photoUrl) return <Avatar name={name ?? 'Group'} seed={photoUrl} uri={photoUrl} size={size} quiet={quiet} />;
  if (people.length > 2 && size >= CLUSTER_MIN) return <Cluster people={people} size={size} grey={grey} />;
  const [a, b] = people;
  if (!a) {
    return (
      <View style={[styles.empty, { width: size, height: size }]}>
        <Ionicons name="people-outline" size={Math.round(size * 0.46)} color={colors.textMuted} />
      </View>
    );
  }
  if (!b) return <Avatar name={a.name} seed={a.avatarSeed} uri={a.avatarUrl} size={size} quiet={quiet} grey={grey} />;
  if (quiet) {
    const small = Math.round(size * 0.68);
    const ringW = 2;
    const type = Math.round(small * 0.36);
    // The back face's first letter sits up and to the left of its middle, in the part that shows.
    const at = small / 2 - small * 0.08;
    const box = type * 1.4;
    return (
      <View style={{ width: size, height: size }} accessible={false}>
        <View style={styles.back}>
          <Avatar name={b.name} seed={b.avatarSeed} uri={b.avatarUrl} size={small} plain quiet grey={grey} />
          {b.avatarUrl ? null : (
            <View style={{ position: 'absolute', left: at - box / 2, top: at - box / 2, width: box, height: box, alignItems: 'center', justifyContent: 'center' }}>
              <Text maxFontSizeMultiplier={1} style={{ ...font('500'), fontSize: type, color: colors.text }}>{Array.from(b.name.trim())[0]?.toUpperCase() ?? ''}</Text>
            </View>
          )}
        </View>
        <View style={[styles.front, { width: small, height: small, borderRadius: small / 2, padding: ringW, backgroundColor: colors.bg }]}>
          <Avatar name={a.name} seed={a.avatarSeed} uri={a.avatarUrl} size={small - ringW * 2} quiet grey={grey} />
        </View>
      </View>
    );
  }
  const small = Math.round(size * 0.66);
  const room = Math.max(1.5, size / 22);
  const shape = bitten(small / 2, size - small / 2, small / 2 + room);
  const letter = Array.from(b.name.trim())[0]?.toUpperCase() ?? '';
  const type = Math.round(small * 0.4);
  // The letter sits a little up and to the left of the back face's middle, clear of the bite.
  const at = small / 2 - small * 0.07;
  // Its ink by the same rule a single face's initials use (Avatar): dark on a light tint, so it reads on every one.
  const backFill = tintFor(b.avatarSeed);
  return (
    <View style={{ width: size, height: size }} accessible={false}>
      <Svg width={small} height={small} style={styles.back}>
        <Defs>
          <ClipPath id={clipId}><Path d={shape} /></ClipPath>
        </Defs>
        <Path d={shape} fill={backFill} />
        {b.avatarUrl ? (
          <SvgImage href={{ uri: faceAt(b.avatarUrl, small) }} x={0} y={0} width={small} height={small} preserveAspectRatio="xMidYMid slice" clipPath={`url(#${clipId})`} />
        ) : (
          <SvgText x={at} y={at + type * 0.36} fontSize={type} fontWeight="700" fontFamily={font('700').fontFamily} fill={inkOn(backFill)} textAnchor="middle">{letter}</SvgText>
        )}
      </Svg>
      <Avatar name={a.name} seed={a.avatarSeed} uri={a.avatarUrl} size={small} style={styles.front} />
    </View>
  );
}

/** The smallest picture that holds three or four faces you can still tell apart. */
const CLUSTER_MIN = 32;

/** Where each face sits in the round tile (its middle and its width, as parts of the tile's), for three and for four or more. */
const SPOTS: Record<3 | 4, { x: number; y: number; w: number }[]> = {
  3: [{ x: 0.34, y: 0.35, w: 0.46 }, { x: 0.75, y: 0.47, w: 0.38 }, { x: 0.48, y: 0.77, w: 0.34 }],
  4: [{ x: 0.33, y: 0.34, w: 0.43 }, { x: 0.73, y: 0.37, w: 0.34 }, { x: 0.65, y: 0.74, w: 0.33 }, { x: 0.32, y: 0.74, w: 0.29 }],
};

/** Up to four faces in one round tile, people with a photo first. Each keeps one initial: two would not read this small. */
function Cluster({ people, size, grey }: { people: User[]; size: number; grey: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  const spots = SPOTS[people.length > 3 ? 4 : 3];
  const shown = [...people.filter((u) => u.avatarUrl), ...people.filter((u) => !u.avatarUrl)].slice(0, spots.length);
  return (
    <View style={[styles.cluster, grey && styles.clusterGrey, { width: size, height: size, borderRadius: size / 2 }]} accessible={false}>
      {shown.map((u, i) => {
        const { x, y, w } = spots[i];
        const face = Math.round(size * w);
        return (
          <View key={u.id} style={[styles.spot, { left: Math.round(size * x - face / 2), top: Math.round(size * y - face / 2), width: face, height: face }]}>
            <Avatar name={u.name} seed={u.avatarSeed} uri={u.avatarUrl} size={face} plain quiet grey={grey} />
            {u.avatarUrl ? null : <View style={styles.initial}><Text maxFontSizeMultiplier={1} style={{ ...font('500'), fontSize: Math.round(face * 0.48), color: colors.text }}>{Array.from(u.name.trim())[0]?.toUpperCase() ?? ''}</Text></View>}
          </View>
        );
      })}
    </View>
  );
}

/**
 * The back face's outline: a circle of radius `r` (centred at r, r) with a
 * round bite of radius `bite` taken out around the front face's centre (at
 * `front`, `front`), as an SVG path: the long way round the circle between
 * the two points where they cross, then back along the bite.
 */
function bitten(r: number, front: number, bite: number): string {
  const d = Math.SQRT2 * (front - r);
  if (d >= r + bite) return `M0 ${r}A${r} ${r} 0 1 1 ${2 * r} ${r}A${r} ${r} 0 1 1 0 ${r}Z`;
  const along = (r * r - bite * bite + d * d) / (2 * d);
  const half = Math.sqrt(Math.max(0, r * r - along * along));
  const mid = r + along / Math.SQRT2;
  const off = half / Math.SQRT2;
  const p1 = `${(mid - off).toFixed(2)} ${(mid + off).toFixed(2)}`;
  const p2 = `${(mid + off).toFixed(2)} ${(mid - off).toFixed(2)}`;
  return `M${p1}A${r} ${r} 0 1 1 ${p2}A${bite.toFixed(2)} ${bite.toFixed(2)} 0 0 0 ${p1}Z`;
}

const styleDefinitions = StyleSheet.create({
  back: { position: 'absolute', left: 0, top: 0 },
  front: { position: 'absolute', right: 0, bottom: 0 },
  cluster: { backgroundColor: colors.surfaceAlt },
  clusterGrey: { backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.border },
  spot: { position: 'absolute' },
  initial: { position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  empty: { borderRadius: radius.pill, backgroundColor: colors.surfaceAlt, alignItems: 'center', justifyContent: 'center' },
});
