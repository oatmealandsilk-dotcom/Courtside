import React, { useId } from 'react';
import Svg, { Circle, Defs, Ellipse, Path, RadialGradient, Stop } from 'react-native-svg';

/** A tennis ball lying on the court, its shadow on the ground beside it. The same in every theme, as the photo under it is. */
export const Ball = React.memo(function Ball({ size }: { size: number }) {
  // Its own id: a browser paints with the first of a name on the page, and one on a covered page paints nothing.
  const id = `ball${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  return (
    <Svg width={size * 1.2} height={size * 1.2} viewBox="0 0 48 48">
      <Defs>
        <RadialGradient id={id} cx="0.36" cy="0.3" r="0.8">
          <Stop offset="0" stopColor="#F1FA8C" />
          <Stop offset="0.55" stopColor="#D3E33F" />
          <Stop offset="1" stopColor="#93A21C" />
        </RadialGradient>
      </Defs>
      <Ellipse cx="27" cy="29" rx="19" ry="17.5" fill="#000000" opacity={0.18} />
      <Ellipse cx="26" cy="27.5" rx="19" ry="18.5" fill="#000000" opacity={0.2} />
      <Circle cx="24" cy="24" r="19.5" fill={`url(#${id})`} />
      <Path d="M9 13C19 18 19 31 10 37M39 12C29 18 29 31 38 36" fill="none" stroke="#FFFFFF" strokeWidth={2.2} strokeLinecap="round" opacity={0.9} />
    </Svg>
  );
});
