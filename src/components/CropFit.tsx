import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { MediaCrop } from '@/data/types';
import { cropLayer, cropped } from '@/lib/crop';

/**
 * A clip's crop round its picture (lib/crop's layer), for a place whose shape is only known once it is laid out, as a card as
 * wide as its page. A place of a known shape needs none of this: the picture's own style says it (tileCropLayer). With
 * nothing to cut, the picture is drawn as it is and nothing is measured.
 */
export function CropFit({ crop, children }: { crop?: MediaCrop; children: React.ReactNode }) {
  const [shape, setShape] = useState(0);
  if (!cropped(crop)) return <>{children}</>;
  return (
    <View style={StyleSheet.absoluteFill} onLayout={(e) => { const { width, height } = e.nativeEvent.layout; if (width > 0 && height > 0) setShape(width / height); }}>
      {shape ? <View style={cropLayer(crop, shape)}>{children}</View> : null}
    </View>
  );
}
