import type { ImageSourcePropType } from 'react-native';

/** Robert's own photos (his photo bank, whole and uncropped). The first is the welcome's, whole screen; the rest are the example group's memories. */
export const HELLO: ImageSourcePropType = require('../../../assets/groups/hello.webp');

export const EXAMPLE_MEMORIES: { photo: ImageSourcePropType; words: string; when: string; /** The week of the eight it was in, from 0. */ week: number }[] = [
  { photo: require('../../../assets/groups/first-hit.webp'), words: 'The first hit', when: 'Week 1, Tuesday', week: 0 },
  { photo: require('../../../assets/groups/doubles.webp'), words: 'Doubles, finally', when: 'Week 3, Saturday', week: 2 },
  { photo: require('../../../assets/groups/water-break.webp'), words: 'The longest water break', when: 'Week 5, Thursday', week: 4 },
  { photo: require('../../../assets/groups/stretch.webp'), words: 'How did that go in', when: 'Week 6, Sunday', week: 5 },
  { photo: require('../../../assets/groups/legendary.webp'), words: 'The legendary one', when: 'Week 8, Saturday', week: 7 },
];
