import React from 'react';
import Animated, { useAnimatedProps, type SharedValue } from 'react-native-reanimated';
import Svg, { G, Path } from 'react-native-svg';

import { DRAWN, type FlameStage } from './flameColor';
import { FLAME_SHAPES, flamePath } from './flameShape';

const APath = Animated.createAnimatedComponent(Path);

/** The box it is drawn in, in the flame's own units, and where its middle is in it. */
export const FLAME_BOX = { w: 240, h: 380, x: 120, y: 300 };

interface Beat { clock: SharedValue<number>; born: SharedValue<number>; grow: SharedValue<number> }

function Layer({ stage, inner = false, color, late, ph, wide, tall, amp, clock, born, grow }: Beat & {
  stage: FlameStage; inner?: boolean; color: string; late: number; ph: number; wide: number; tall: number; amp: number;
}) {
  const shape = inner ? FLAME_SHAPES[stage].i : FLAME_SHAPES[stage];
  const animatedProps = useAnimatedProps(() => ({ d: flamePath(shape, clock.value - late, grow.value, clock.value - born.value - late, ph, wide, tall, amp) }));
  return <APath animatedProps={animatedProps} fill={color} stroke={color} strokeWidth={7} strokeLinejoin="round" />;
}

/** A small flame that leaves a tip, goes up and is gone. `at`: where it leaves from; `turn`: its place in the round. */
function Lick({ color, x, y, size, turn, clock, grow }: Omit<Beat, 'born'> & { color: string; x: number; y: number; size: number; turn: number }) {
  const animatedProps = useAnimatedProps(() => {
    const u = (clock.value * 0.62 + turn) % 1;
    // Only while the flame stands tall.
    const s = Math.sin(Math.PI * Math.min(1, u * 1.05)) * size * Math.max(0, Math.min(1, grow.value * 4 - 3));
    const lx = x * (1 + u * 0.12) + Math.sin(clock.value * 4.4 + turn * 9) * 5;
    const ly = -(y + u * 46);
    const lean = Math.sin(clock.value * 4.4 + turn * 9 + 0.8) * 5;
    const f = (a: number, b: number) => `${(lx + a * s).toFixed(2)} ${(ly + b * s).toFixed(2)}`;
    return { d: `M${f(lean, -15)}C${f(3, -6)} ${f(8, -3)} ${f(8, 4)}C${f(8, 10)} ${f(4, 12)} ${f(0, 12)}C${f(-4, 12)} ${f(-8, 10)} ${f(-8, 4)}C${f(-8, -2)} ${f(-2, -6)} ${f(lean, -15)}Z`, opacity: s > 0.05 ? 1 : 0 };
  });
  return <APath animatedProps={animatedProps} fill={color} />;
}
const LICKS: Partial<Record<FlameStage, [number, number, number, number][]>> = {
  purple: [[-44, 128, 0.8, 0], [46, 134, 0.9, 0.5]],
  gold: [[-68, 126, 0.9, 0.1], [22, 196, 1.1, 0.45], [70, 126, 0.9, 0.78]],
};

/** The flame alone: flat layers, each a little behind the one under it. `clock` runs in seconds; `born` is when it lit; `grow` how tall it stands. */
export function DrawnFlame({ stage, scale, ...beat }: Beat & { stage: FlameStage; scale: number }) {
  const c = DRAWN[stage];
  const two = stage === 'purple' || stage === 'gold';
  return (
    <Svg width={FLAME_BOX.w * scale} height={FLAME_BOX.h * scale} viewBox={`0 0 ${FLAME_BOX.w} ${FLAME_BOX.h}`}>
      <G x={FLAME_BOX.x} y={FLAME_BOX.y}>
        {LICKS[stage]?.map(([x, y, size, turn]) => <Lick key={turn} color={c.body} x={x} y={y} size={size} turn={turn} clock={beat.clock} grow={beat.grow} />)}
        {c.back ? <Layer stage={stage} color={c.back} late={0.12} ph={1.5} wide={1.06} tall={1.1} amp={1.2} {...beat} /> : null}
        <Layer stage={stage} color={c.body} late={0} ph={0} wide={1} tall={1} amp={1} {...beat} />
        {two ? <Layer stage={stage} inner color={c.mid} late={0.05} ph={0.3} wide={1.06} tall={1.16} amp={0.9} {...beat} /> : null}
        <Layer stage={stage} inner color={two ? c.heart : c.mid} late={0.09} ph={0.5} wide={1} tall={1} amp={0.8} {...beat} />
      </G>
    </Svg>
  );
}
