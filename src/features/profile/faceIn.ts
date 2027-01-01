import React from 'react';
import { StyleSheet, type StyleProp, type View, type ViewStyle } from 'react-native';

import { Avatar } from '@/components/ui';
import { openPhotoZoom, type ZoomedFace } from '@/features/profile/photoZoom';

/** Whose picture, and how wide the small one is. */
export type SmallFace = ZoomedFace & { size: number };

/** Whose picture is inside: the first Avatar drawn in `children`, however it is wrapped (a ring, an overlap's margin). */
export function faceIn(children: React.ReactNode): SmallFace | null {
  let found: SmallFace | null = null;
  React.Children.forEach(children, (child) => {
    if (found || !React.isValidElement(child)) return;
    const props = child.props as React.ComponentProps<typeof Avatar> & { children?: React.ReactNode };
    if (child.type !== Avatar) { found = faceIn(props.children); return; }
    const fill = StyleSheet.flatten(props.style as StyleProp<ViewStyle>)?.backgroundColor;
    found = { name: props.name, seed: props.seed, uri: props.uri, quiet: props.quiet, grey: props.grey, size: props.size ?? 40, fill: typeof fill === 'string' ? fill : undefined };
  });
  return found;
}

/** Grows `face` out of the middle of where `node` is on the screen, from its small picture's own size (a ring round it is not the picture). */
export function zoomFrom(node: View | null, small: SmallFace | null, spoken = false) {
  if (!node || !small) return;
  const { size, ...face } = small;
  node.measureInWindow((x, y, width, height) => {
    if (width > 0 && height > 0) openPhotoZoom({ ...face, from: { x: x + (width - size) / 2, y: y + (height - size) / 2, width: size, height: size }, spoken });
  });
}

/** What a face that can be held says to a screen reader, which has no hold of its own. */
export const SEE_BIGGER = [{ name: 'longpress', label: 'See the photo bigger' }];

/** The website: a held finger or mouse never selects the initials, nor brings up the browser's own menu for a picture. */
export const NO_SELECT = { userSelect: 'none', WebkitTouchCallout: 'none' } as unknown as ViewStyle;
