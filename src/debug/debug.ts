// A small test and debug surface on window.__game. The bots drive the game through real key events and read state here.
// It ships in every release: the browser checks need it on finished builds. No key opens it, but anyone at the browser
// console can use it, on the game open in that browser only.
import type Phaser from 'phaser';
import type { Cmd, Game } from '../core/types.ts';
import { art } from '../game/assets.ts';
import type { WorldScene } from '../game/worldScene.ts';
import { hdState } from './hdoverlay.ts';
import { hdWalk } from './hdwalk.ts';

export function installDebug(game: Phaser.Game): void {
  const world = () => game.scene.getScene('World') as WorldScene | undefined;
  const api = {
    game,
    /** the commit this build was made from (vite.config.ts writes it into the page), 'dev' on the dev server */
    build: document.querySelector<HTMLMetaElement>('meta[name="star-build"]')?.content ?? 'dev',
    get g(): Game | undefined {
      return world()?.g;
    },
    get scene(): string {
      return game.scene
        .getScenes(true)
        .map((s) => s.scene.key)
        .join(',');
    },
    cmd(c: Cmd): void {
      world()?.keys.send(c);
    },
    /** Gives items, sets flags, moves her and ends quests. On a real game the next autosave keeps the result. */
    debug(what: string, arg?: string | number): void {
      world()?.keys.send({ c: 'debug', what, arg });
    },
    perf(): {
      js: number;
      steps: number;
      ambientDensity: number;
      bytes: typeof art.bytes;
      actors: number;
      things: number;
      fx: number;
    } {
      const w = world();
      return {
        js: w?.jsMs ?? 0,
        steps: w?.stepsRun ?? 0,
        ambientDensity: w?.ambientDensity ?? 1,
        bytes: art.bytes,
        ...(w?.counts() ?? { actors: 0, things: 0, fx: 0 }),
      };
    },
    /** the HD walk (tools/hd/walk.ts) and the backtick cycle state: 0 off, 1 FPS, 2 FPS plus HD overlay */
    hd: {
      walk: (opts?: { cell?: number; raster?: boolean }) => hdWalk(game, opts),
      state: () => hdState(),
    },
    errors: [] as string[],
  };
  window.addEventListener('error', (e) => api.errors.push(String(e.message)));
  window.addEventListener('unhandledrejection', (e) => api.errors.push(String(e.reason)));
  (window as unknown as { __game: typeof api }).__game = api;
}
