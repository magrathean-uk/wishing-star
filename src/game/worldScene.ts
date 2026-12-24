// What the menus, the HUD and the checks may ask of the world, whichever view draws it. scenes/World.ts (Classic) and
// three/World3D.ts both implement this. Anything else that a menu needs from a world belongs here first.
import type Phaser from 'phaser';
import type { Game, Pt } from '../core/types.ts';
import type { Keys } from './input.ts';
import type { Arcade } from './three/arcade/index.ts';
import type { Cameo } from './three/cameo.ts';
import type { CameraRig } from './three/camera.ts';
import type { Chart } from './three/chart.ts';
import type { Figures } from './three/figures.ts';
import type { PhotoEntry } from './three/photo.ts';
import type { Portraits } from './three/portraits.ts';

export interface WorldScene extends Phaser.Scene {
  readonly g: Game;
  readonly keys: Keys;
  /** the UI scene sets this while a menu is open */
  menuOpen: boolean;
  /** swap in another save (Continue, Import, a new game) */
  setGame(g: Game): void;
  /** how far this frame is between the last step of the rules and the next, from 0 to 1 */
  readonly stepShare: number;
  /** a place in world pixels, on the screen; `rise` lifts it by so many tiles where the view has a height */
  toScreen(x: number, y: number, rise?: number): Pt;
  /** true while a camera follows close behind her: marks then go where guidePin says, clear of her head */
  readonly following: boolean;
  /** a place in tiles, on the screen, for a mark over it */
  guidePin(x: number, y: number, rise: number): Pt;
  /** the way to a place in tiles that is off the screen */
  edgePoint(x: number, y: number): Pt;
  /** where the view draws its own mark over the boss she fights, if it does */
  readonly bossPin: Pt | null;
  /** for the checks: time spent in our own code this frame, steps run, and what is drawn */
  readonly jsMs: number;
  readonly stepsRun: number;
  readonly ambientDensity?: number;
  counts(): { actors: number; things: number; fx: number };
}

/** The parts of the 3D view that menus draw with. The 3D world lends them while it runs; Classic has none. */
export interface ThreeParts {
  photo: PhotoEntry;
  bearing: CameraRig;
  portraits: Portraits;
  speaker: Cameo;
  figures: Figures;
  chart: Chart;
  arcade: Arcade;
}
type Registry = Pick<Phaser.Data.DataManager, 'get' | 'set' | 'remove'>;

export function threePart<K extends keyof ThreeParts>(
  registry: Registry | undefined,
  part: K,
): ThreeParts[K] | undefined {
  return registry?.get(`three-${part}`) as ThreeParts[K] | undefined;
}
/** Lend the parts to the menus. Answers with the way to take them back. */
export function lendThreeParts(registry: Registry, parts: ThreeParts): () => void {
  for (const [part, value] of Object.entries(parts)) registry.set(`three-${part}`, value);
  return () => {
    for (const part of Object.keys(parts)) registry.remove(`three-${part}`);
  };
}
