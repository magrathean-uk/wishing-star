import type { Game } from '../core/types.ts';
import { cast } from '../core/talk.ts';

/** The school friends: they hide and throw snowballs when nobody else is the host. */
export const FRIENDS = ['robin', 'sam', 'alex', 'charlie'];
const PANDO_FRIENDS = ['sula', 'pando', 'coco'];
/** Who hides, by who she is playing with: a character she spoke to, or the game post she started at. */
export const HIDERS: Record<string, string[]> = {
  pando: PANDO_FRIENDS,
  pando_hide_post: PANDO_FRIENDS,
  robin: FRIENDS,
  joey_post: ['joey', 'joey', 'joey'],
  king_post: ['creeper', 'creeper', 'creeper'],
};
/** The hiding places, by the same host: a lawn, the bush by the treehouse, the King's rocky garden. */
export const SPOTS: Record<string, string[]> = {
  '': ['bush', 'slide', 'barrel', 'hay_bale', 'crate', 'log_hollow', 'sandbox', 'tree_stump', 'kennel', 'well'],
  joey_post: ['fern', 'log_hollow', 'bush', 'tree_stump', 'stick_pile', 'boulder', 'bush', 'hay_bale', 'fern'],
  king_post: ['boulder', 'cracked_rock', 'thorn_bush', 'crate', 'rim_rock', 'barrel', 'stalagmite', 'rock', 'bush'],
};
/** Who she races at each game post (a host she spoke to races her himself). */
export const RIVALS: Record<string, string> = {
  sheep_post: 'sheep',
  pond_race_post: 'duck',
  crater_race_post: 'creeper',
  heeler_race_post: 'bluey',
};
/** Drawn smaller or bigger than their art: the little creepers are little, and the small animals must be seen. */
export const SMALL: Record<string, number> = { creeper: 0.62, joey: 1.5, duck: 1.6, sheep: 1.15 };
/**
 * Package 88: the two friends who play Keepy Uppy with her, by who she is playing with: the friend she spoke to and
 * one more; at the game posts the Heelers.
 */
const KEEPY_PALS: Record<string, [string, string]> = {
  charlie: ['charlie', 'robin'],
  zoey: ['zoey', 'bingo'],
  home_keepy_post: ['bluey', 'bingo'],
};
/** Everyone else (Bandit asked her, or the Heelers' post): Bandit and Bluey. */
const KEEPY_HEELERS: [string, string] = ['bandit', 'bluey'];
/** Who steps in when both friends would be the same character. */
const KEEPY_SPARE = ['chilli', 'bingo', 'bandit'];

/** Pick a pair after resolving the chosen hero's stand-in. */
export function keepyFriends(g: Game, host: string): [string, string] {
  const [a, b] = KEEPY_PALS[host] ?? KEEPY_HEELERS;
  const one = cast(g, a);
  let two = cast(g, b);
  for (const alt of KEEPY_SPARE) if (two === one || two === g.s.hero) two = cast(g, alt);
  return [one, two];
}
