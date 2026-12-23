// The two things the Discovery picker asks: what you are in the mood for, and
// how much time you have (docs/mood-picker.md). The values themselves, shared
// by the Worker that stores them, the app that shows them and the script that
// writes the judged moods.
//
// ⚠️ The ids are stored, on the server and on devices, and people's votes will
// be stored under them (docs/community-votes.md). Never rename or reuse one.
// What a person reads is the app's, in eight languages
// (mobile/src/lib/moodPace.ts), and may change any time.

/** Calm to intense, which is the order they are shown in. */
export const MOODS = ["calm", "cheer", "heart", "brain", "twist", "away", "suspense", "scare", "excite"] as const;
export type Mood = (typeof MOODS)[number];

/** Short to long. One title has several moods and exactly one pace. */
export const PACES = ["bite", "sitting", "weekend", "lost"] as const;
export type Pace = (typeof PACES)[number];

/** Who said so. A later automatic answer never replaces one from `community` or `hand`. */
export type MoodPaceSource = "auto" | "community" | "hand";

const MOOD_SET: ReadonlySet<string> = new Set(MOODS);
const PACE_SET: ReadonlySet<string> = new Set(PACES);

export const isMood = (v: unknown): v is Mood => typeof v === "string" && MOOD_SET.has(v);
export const isPace = (v: unknown): v is Pace => typeof v === "string" && PACE_SET.has(v);

/** The stored list ("scare,suspense") as moods. A value this build does not know is left out, never an error. */
export const parseMoods = (raw: string | null | undefined): Mood[] =>
  raw ? [...new Set(raw.split(",").filter(isMood))] : [];

/** The Worker's kept answer of GET /v1/catalog/mood-pace, in its `kv` table: whoever writes moods or paces in bulk drops it by this name. */
export const MOOD_PACE_JSON_KEY = "mood_pace_json";
