// What a title's length cannot say on its own, by hand (docs/mood-picker.md).
// Ids are TMDB's. Add to these lists rather than to the rule in pace.ts.

export interface Saga {
  name: string;
  /** Every film's minutes together, as the catalog held them on 2026-12-23. */
  minutes: number;
  /** The films in the order to watch them. */
  films: readonly string[];
}

/**
 * Three or more films that tell ONE story: their length is added up, and the
 * picker offers the next part instead of every part. The Lord of the Rings is
 * one, Fast & Furious and James Bond are not (Nils, 2026-12-23). A prequel that
 * stands alone (The Ballad of Songbirds & Snakes) is not a part.
 */
export const SAGAS: readonly Saga[] = [
  { name: "The Lord of the Rings", minutes: 559, films: ["120", "121", "122"] },
  { name: "The Hobbit", minutes: 474, films: ["49051", "57158", "122917"] },
  { name: "Harry Potter", minutes: 1178, films: ["671", "672", "673", "674", "675", "767", "12444", "12445"] },
  { name: "Fantastic Beasts", minutes: 409, films: ["259316", "338952", "338953"] },
  { name: "The Dark Knight", minutes: 457, films: ["272", "155", "49026"] },
  { name: "The Matrix", minutes: 551, films: ["603", "604", "605", "624860"] },
  { name: "Dune", minutes: 473, films: ["438631", "693134", "1170608"] },
  { name: "Back to the Future", minutes: 343, films: ["105", "165", "196"] },
  { name: "Star Wars", minutes: 1225, films: ["11", "1891", "1892", "1893", "1894", "1895", "140607", "181808", "181812"] },
  { name: "The Godfather", minutes: 539, films: ["238", "240", "242"] },
  { name: "The Hunger Games", minutes: 548, films: ["70160", "101299", "131631", "131634"] },
  { name: "Twilight", minutes: 609, films: ["8966", "18239", "24021", "50619", "50620"] },
  { name: "How to Train Your Dragon", minutes: 304, films: ["10191", "82702", "166428"] },
  { name: "Planet of the Apes", minutes: 520, films: ["61791", "119450", "281338", "653346"] },
  { name: "John Wick", minutes: 524, films: ["245891", "324552", "458156", "603692"] },
  { name: "Rebuild of Evangelion", minutes: 464, films: ["15137", "22843", "75629", "283566"] },
  { name: "Berserk: The Golden Age Arc", minutes: 284, films: ["113082", "118412", "144288"] },
  { name: "Godzilla (anime)", minutes: 281, films: ["449574", "492719", "536115"] },
  { name: "Rurouni Kenshin", minutes: 683, films: ["127533", "221731", "221732", "602063", "672322"] },
];

/** Shows that tell a new story each season: one season is the length. */
export const STORY_PER_SEASON: ReadonlySet<string> = new Set([
  "46648", // True Detective
  "1413", // American Horror Story
  "60622", // Fargo
  "111803", // The White Lotus
  "154385", // BEEF
  "39852", // The Sinner
  "105248", // Cyberpunk: Edgerunners
  "72597", // Manhunt
  "98201", // Cruel Summer
  "65784", // Slasher
  "67752", // Channel Zero
]);

/** Shows a provider tags as an anthology that tell one story all the same. */
export const NOT_AN_ANTHOLOGY: ReadonlySet<string> = new Set([
  "19885", // Sherlock
  "242054", // The Residence
]);
