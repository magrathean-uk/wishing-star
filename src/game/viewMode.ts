/** The public game always boots the normal story. Preview journeys have
 * separate save slots, even if served on the same origin. */
export const threeView = import.meta.env?.MODE === 'three';
export const journeys = ['bridge', 'forest', 'train', 'square', 'home', 'fishing', 'build'] as const;
export type Journey = (typeof journeys)[number];
const requested =
  threeView && typeof location !== 'undefined' ? new URLSearchParams(location.search).get('visit') : null;
export const visit = journeys.find((id) => id === requested) ?? null;
export const savePrefix = threeView ? (visit ? `ws_visit_${visit}_` : 'ws_3d_') : 'ws_';
