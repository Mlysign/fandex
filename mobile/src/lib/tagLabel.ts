// A tag's name as the app shows it: in title case.
//
// The providers spell tags their own way (TMDB's keywords are lower case, IGDB's
// and Open Library's mostly capitalised), so one screen read "Space" beside
// "dystopia". This evens it out where a tag's name is decided, on the device:
// the stored label is untouched, and a name chosen by hand in the taxonomy
// always wins over it (the callers ask the taxonomy first).
//
// It only ever raises a letter. A label a provider already capitalised comes
// back as it was, so running it twice changes nothing.

/** Short words that stay small inside a name: "Based on Novel or Book", "Coming of Age". */
const SMALL = new Set(['a', 'an', 'and', 'as', 'at', 'but', 'by', 'for', 'from', 'in', 'into', 'nor', 'of', 'on', 'or', 'the', 'to', 'via', 'vs', 'with']);

/** Short forms written in capitals, whatever the provider made of them ("World War Ii"). */
const UPPER = new Set([
  'ai', 'cia', 'dc', 'dna', 'fbi', 'fps', 'jrpg', 'kgb', 'lgbt', 'lgbtq', 'mcu', 'mmo', 'mmorpg', 'nasa', 'npc', 'nyc', 'pve', 'pvp',
  'rpg', 'rts', 'tv', 'ufo', 'uk', 'usa', 'ussr', 'vr', 'wwi', 'wwii', 'ii', 'iii', 'iv', 'vi', 'vii', 'viii', 'ix',
  '2d', '3d',
]);

const cache = new Map<string, string>();

function word(w: string, first: boolean): string {
  const lower = w.toLowerCase();
  // Letters with full stops between them are a short form too: "(a.i.)", "u.s.".
  if (UPPER.has(lower) || /^\(?([a-z]\.){2,}\)?$/i.test(w)) return w.toUpperCase();
  if (!first && SMALL.has(w)) return w;
  // The first letter, past an opening bracket or quote.
  for (let i = 0; i < w.length; i++) {
    const c = w[i];
    const up = c.toUpperCase();
    if (up === c.toLowerCase()) { if (c >= '0' && c <= '9') return w; continue; }
    return up === c ? w : w.slice(0, i) + up + w.slice(i + 1);
  }
  return w;
}

/** "near future" → "Near Future", "based on novel or book" → "Based on Novel or Book", "world war ii" → "World War II". */
export function tagTitle(label: string): string {
  const hit = cache.get(label);
  if (hit !== undefined) return hit;
  let first = true;
  const out = label.split(/([\s\-/]+)/).map((part, i) => {
    if (i % 2 === 1 || !part) return part;
    const made = word(part, first);
    first = false;
    return made;
  }).join('');
  cache.set(label, out);
  return out;
}
