// The public guest game can use either renderer. Its slots are separate
// from the household, the class roster and the demo's practice visits.
export const previewBuild = import.meta.env?.MODE === 'three';
export const guestBuild = import.meta.env?.MODE === 'guest';
export const localOnly = guestBuild || previewBuild;
const query = typeof location === 'undefined' ? null : new URLSearchParams(location.search);
/** The iPad stress test (?soak, public guest game only): the game plays itself, in save slots of its own. */
export const soakRun = guestBuild && !!query?.has('soak');
const view = query?.get('view') ?? null;
export const viewPreference = view === '2d' || view === '3d' ? view : null;
export let threeView =
  previewBuild || (typeof window !== 'undefined' && import.meta.env?.MODE !== 'test' && viewPreference !== '2d');

/** Choose the original art before creating any scene if 3D is unavailable or too slow. */
export function useClassicView(): void {
  if (!previewBuild) threeView = false;
}
export const journeys = [
  'bridge',
  'forest',
  'train',
  'square',
  'home',
  'fishing',
  'build',
  'falls',
  'mine',
  'playground',
  'cavern',
  'hall',
] as const;
export type Journey = (typeof journeys)[number];
export const outings = [
  'lighthouse',
  'greenhouse',
  'school',
  'cafe',
  'lookout',
  'workshop',
  'trail',
  'crater',
  'treehouse',
  'mill',
  'treasure',
  'fireworks',
] as const;
export type Outing = (typeof outings)[number];
export const games = ['keepy', 'puddles', 'hide', 'race', 'claw', 'snowball', 'minecart', 'targets'] as const;
export type Practice = (typeof games)[number];
export type Visit = Journey | Outing | Practice;
const requested =
  previewBuild && typeof location !== 'undefined' ? new URLSearchParams(location.search).get('visit') : null;
export const practice = games.find((id) => id === requested) ?? null;
export const visit: Visit | null =
  practice ?? journeys.find((id) => id === requested) ?? outings.find((id) => id === requested) ?? null;
export const savePrefix = soakRun
  ? 'ws_soak_'
  : guestBuild
    ? 'ws_guest_'
    : previewBuild
      ? visit
        ? `ws_visit_${visit}_`
        : 'ws_3d_'
      : 'ws_';

/** Audio preferences travel with the 3D title. Seasonal choices belong to
 * each visit so a snowy postcard need not change the story's calendar. */
export const volumePrefix = previewBuild ? 'ws_3d_' : savePrefix;
export function visitSeason(id: Visit): 'on' | 'off' {
  return id === 'snowball' || id === 'train' || id === 'square' || id === 'home' || id === 'build' ? 'on' : 'off';
}
export function returnToTitle(): void {
  const url = new URL(location.href);
  url.searchParams.delete('visit');
  if (practice) {
    url.searchParams.set('games', practice);
    location.replace(url.href);
  } else location.assign(url.href);
}
