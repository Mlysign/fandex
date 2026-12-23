// How a mood and a pace are drawn, wherever they are: Discovery's picker
// (MoodPicker.tsx) and the ticket on a title's page (MoodTicket.tsx).
//
// Rendered on a server too, so only react-native-svg here.

import Svg, { Path } from 'react-native-svg';
import type { Mood, Pace } from '@/lib/moodPace';

/** One drawing a mood, in a 40 by 40 box. */
const GLYPH: Record<Mood, string[]> = {
  calm: ['M32 8C16 8 8 15 8 25c0 3 1 5 2 6 12 3 22-5 22-23z', 'M6 35c3-8 9-14 17-18'],
  cheer: ['M6 20a14 14 0 1 0 28 0a14 14 0 1 0-28 0', 'M11.5 21h17a8.5 8.5 0 0 1-17 0z', 'M12.5 15.5q2-2.5 4 0', 'M23.5 15.5q2-2.5 4 0'],
  heart: ['M20 34C10 27 5 21 5 14.5A7.5 7.5 0 0 1 20 12a7.5 7.5 0 0 1 15 2.5C35 21 30 27 20 34z'],
  brain: ['M15 28c0-4-5-6-5-12a10 10 0 0 1 20 0c0 6-5 8-5 12z', 'M16 32.5h8', 'M18 36h4', 'M20 28v-8', 'M16.5 17l3.5 3 3.5-3'],
  twist: ['M20 20a2 2 0 0 1 4 0a5 5 0 0 1-9 2a8 8 0 0 1 9-11a11 11 0 0 1 6 17a14 14 0 0 1-22-3a15 15 0 0 1 3-17'],
  away: ['M4 33l11-17 6 9 4-6 11 14z', 'M15 16V6', 'M15 6l8 3-8 3'],
  suspense: ['M4 20h7l3-10 5 21 5-17 3 6h9'],
  scare: ['M8 35V18a12 12 0 0 1 24 0v17l-4-3.5-4 3.5-4-3.5-4 3.5-4-3.5z', 'M15.5 17v3', 'M24.5 17v3', 'M17.5 26q2.5-2.5 5 0'],
  excite: ['M23 4L9 22h9l-2 14 15-19h-10z'],
};

export function MoodGlyph({ mood, size, tint, stroke = 2 }: { mood: Mood; size: number; tint: string; stroke?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 40 40">
      {GLYPH[mood].map((d) => <Path key={d} d={d} fill="none" stroke={tint} strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" />)}
    </Svg>
  );
}

/** How wide each circle is: the time grows, and so does the mark. */
export const PACE_DOT: Record<Pace, number> = { bite: 12, sitting: 19, weekend: 27, lost: 36 };
