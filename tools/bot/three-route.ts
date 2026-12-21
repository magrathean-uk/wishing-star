// Browser-side adapter for the existing quest solver. This is bundled by the
// test alone, never by the game. Keep the browser's save writer on its own game.
import { regionAt } from '../../src/core/grid.ts';
import { newGame } from '../../src/core/state.ts';
import type { Game } from '../../src/core/types.ts';
import { Bot } from '../check/planner.ts';

interface WorldView {
  draw(g: Game, alpha: number, dt: number, reduced: boolean): void;
  rig: { reset(): void };
  project(x: number, z: number): { x: number; y: number };
  players: { at(key: number): { position: { x: number; z: number } } | undefined };
  space?: { scenery: { missing: Set<string> } };
  counts(): { things: number; actors: number };
  renderer: { domElement: HTMLCanvasElement; info: { memory: { textures: number; geometries: number } } };
}
interface BrowserGame {
  g: Game;
  game: { loop: { sleep(): void }; scene: { getScene(name: string): { view: WorldView } } };
}
export function prepare(current: BrowserGame, winter: boolean, extra: boolean, interval: number, hero: string) {
  current.game.loop.sleep();
  const view = current.game.scene.getScene('World').view;
  const g = newGame(current.g.c, { hero, xmas: winter, seed: 20261225 });
  const s = g.s;
  const relevant = Object.keys(g.c.quests).filter((k) => extra || g.c.quests[k]!.kind === 'main');
  let until = 0;
  let area = '',
    shards = 0,
    quests = 0,
    lastX = 0,
    lastZ = 0,
    step = 0,
    lastEquip = '',
    region = '';
  const bot = new Bot(g, {
    run: extra ? 3 : 1,
    maxSteps: 60 * 60 * 60 * 14,
    collect: extra,
    stop: () => {
      if (s.ticks < until && s.area === area && shards === s.shards) return false;
      return true;
    },
  });
  const seen = new Set<string>();
  const missing = new Set<string>();
  const images = new Set<string>();
  let total = 0;
  return () => {
    const start = s.ticks;
    until = start + interval * 60;
    // Pause on the first sampled frame after a doorway, shard or elapsed interval.
    bot.run();
    if (bot.stuck) throw Error(bot.stuck);
    if (!bot.done && start === s.ticks && area === s.area && shards === s.shards)
      throw Error('No progress in ' + area + ' at ' + start);
    const now = relevant.filter((id) => s.quests[id]?.done).length;
    const nextRegion = g.c.areas[s.area]!.indoor
      ? s.area
      : regionAt(g.c.areas[s.area]!, Math.floor(s.x), Math.floor(s.y));
    const main = relevant.filter((id) => g.c.quests[id]!.kind === 'main' && s.quests[id]?.done).length;
    const gear = JSON.stringify(s.gear);
    const change = gear !== lastEquip;
    const reset = area !== s.area || Math.hypot(s.x - lastX, s.y - lastZ) > 1.65;
    if (reset) view.rig.reset();
    view.draw(g, 1, reset ? 0.07 : 0.14, false);
    const at = view.project(s.x, s.y);
    const counts = view.counts();
    const body = view.players.at(0);
    for (const type of view.space?.scenery.missing ?? []) missing.add(type);
    const live = g.rt.mode === 'play' && !g.rt.cut && !g.rt.train && !g.rt.fun;
    const distance = body ? Math.hypot(body.position.x - s.x, body.position.z - s.y) : Infinity;
    const problem =
      live &&
      (!Number.isFinite(at.x + at.y + distance) ||
        distance > 0.65 ||
        at.x < 0 ||
        at.x > 1920 ||
        at.y < 0 ||
        at.y > 1080);
    const newShard = shards < s.shards;
    const quest = now > quests;
    const first = !seen.has(s.area);
    const tag = problem
      ? 'offscreen-' + s.area
      : newShard
        ? 'shard-' + s.shards
        : bot.done
          ? 'end'
          : first
            ? 'area-' + s.area
            : region !== nextRegion && nextRegion
              ? 'land-' + nextRegion
              : change
                ? 'outfit-' + step
                : quest && main > total
                  ? 'chapter-' + main
                  : '';
    let image: string | null = null;
    if (tag && !images.has(tag)) {
      images.add(tag);
      image = view.renderer.domElement.toDataURL('image/webp', 0.88).split(',')[1]!;
    }
    seen.add(s.area);
    step++;
    total = main;
    area = s.area;
    region = nextRegion;
    shards = s.shards;
    quests = now;
    lastX = s.x;
    lastZ = s.y;
    lastEquip = gear;
    return {
      tag,
      image,
      row: {
        step,
        area,
        quests,
        main,
        required: relevant.length,
        shards,
        mode: g.rt.mode,
        region,
        tick: s.ticks,
        done: bot.done,
        x: s.x,
        y: s.y,
        screenX: at.x,
        screenY: at.y,
        problem,
        ...counts,
        ...view.renderer.info.memory,
        missing: [...missing],
      },
    };
  };
}
