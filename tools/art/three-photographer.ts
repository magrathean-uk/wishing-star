// Take photographs directly in the island renderer. There is no save
// writer or live profile in this page. Each picture starts from a fresh
// visit, advances the rules a fixed number of ticks and uses the photo lens.
import { setBuild, placeItem } from '../../src/core/build.ts';
import { rebuildArea } from '../../src/core/grid.ts';
import { NO_INPUT, step } from '../../src/core/step.ts';
import type { Game } from '../../src/core/types.ts';
import { visitState } from '../../src/game/three/visit.ts';
import { games, type Visit } from '../../src/game/viewMode.ts';
import { Screen } from '../../src/game/three/screen.ts';
import { Stage } from '../../src/game/three/stage.ts';
import type { Framing } from '../../src/game/three/camera.ts';

interface Scene {
  pose?: Partial<Framing>;
  ticks?: number;
  act?: number[];
  fire?: number[];
  prepare?: (g: Game) => void;
}

const views: Partial<Record<Visit, Scene>> = {
  bridge: {
    pose: { x: 79.62, z: 45.27, y: 0.78, width: 10.63, yaw: -36, pitch: 32 },
    prepare(g) {
      g.s.flags.site_north_bridge = 1;
      g.s.quests.ch3!.step = 2;
      Object.assign(g.s, { x: 79.12, y: 45.67, dir: 'down' });
      rebuildArea(g, 'island');
    },
  },
  forest: { pose: { x: 122.34, z: 36.68, y: 0.95, width: 9.48, pitch: 31, yaw: 19 }, fire: [54], ticks: 64 },
  train: { pose: { width: 10.1, yaw: 18, pitch: 28, y: 0.71 }, ticks: 362 },
  square: { pose: { width: 16.1, yaw: 13, pitch: 19, y: 3.71, x: 79.5, z: 58.73 } },
  home: { pose: { x: 74.51, z: 76.31, y: 1.437, width: 10.42, yaw: 13, pitch: 24 } },
  fishing: { pose: { x: 80.08, z: 46.12, y: 0.89, width: 6.3, pitch: 32, yaw: 12 }, act: [2], ticks: 73 },
  build: {
    pose: { x: 4.6, z: 3.07, y: 0.69, width: 10.8, yaw: 8, pitch: 34 },
    prepare(g) {
      setBuild(g, false);
      placeItem(g, 'chair', 3, 4);
      placeItem(g, 'lamp', 2, 4);
      placeItem(g, 'rug', 4, 3);
      g.s.dir = 'down';
    },
  },
  falls: { pose: { x: 106.39, z: 9.37, y: 1.16, width: 12.07, yaw: 3, pitch: 29 } },
  mine: { pose: { width: 10.05, x: 6.62, y: 0.76, z: 4.26, pitch: 24, yaw: 24 } },
  playground: { pose: { x: 24.5, y: 1.09, z: 65.67, width: 7.67, yaw: 13, pitch: 23 }, act: [2, 52], ticks: 81 },
  cavern: { pose: { x: 23.9, z: 13.4, y: 0.93, width: 10.53, yaw: 19, pitch: 27 }, fire: [57], ticks: 66 },
  hall: { pose: { x: 13.5, z: 9.66, y: 1.87, width: 16.21, yaw: 25, pitch: 24 }, fire: [57], ticks: 71 },
  lighthouse: { pose: { x: 4.6, y: 1.28, z: 3.74, width: 8.33, yaw: 19, pitch: 24 }, act: [2], ticks: 63 },
  greenhouse: {
    pose: { x: 14.49, y: 0.86, z: 2.77, width: 7.71, yaw: -24, pitch: 27 },
    prepare(g) {
      g.s.dir = 'left';
    },
  },
  school: {
    pose: { x: 7.87, y: 1.01, z: 2.59, width: 11.45, yaw: 12, pitch: 21 },
    prepare(g) {
      g.s.dir = 'down';
    },
  },
  cafe: {
    pose: { x: 4.26, y: 1.02, z: 2.96, width: 10.21, yaw: -17, pitch: 27 },
    prepare(g) {
      g.s.dir = 'down';
    },
  },
  lookout: { pose: { x: 4.69, y: 0.71, z: 2.77, width: 7.56, yaw: 20, pitch: 32 } },
  workshop: {
    pose: { x: 5.34, y: 1.17, z: 2.36, width: 12.46, yaw: 11, pitch: 23 },
    prepare(g) {
      g.s.dir = 'down';
    },
  },
  trail: { pose: { x: 24.57, y: 0.79, z: 28.55, width: 6.04, yaw: 45, pitch: 28 } },
  crater: { pose: { x: 150.98, y: 0.67, z: 97.79, width: 7.73, yaw: -87, pitch: 32 }, act: [34], ticks: 47 },
  treehouse: {
    pose: { x: 24.67, y: 2.61, z: 19.32, width: 15.28, yaw: 10, pitch: 24 },
    prepare(g) {
      Object.assign(g.s.flags, { site_treehouse: 1, site_treehouse_lights: 1 });
      g.s.quests.ch4!.step = 21;
      g.s.dir = 'down';
      rebuildArea(g, 'island');
    },
  },
  mill: { pose: { x: 153.5, y: 1.87, z: 57.3, width: 10.14, yaw: 15, pitch: 23 }, act: [1], ticks: 105 },
  treasure: {
    pose: { x: 69.56, y: 0.62, z: 114.36, width: 9.81, yaw: 19, pitch: 25 },
    prepare(g) {
      g.s.x = 68.82;
      g.s.y = 114.67;
      g.s.dir = 'right';
    },
  },
  fireworks: { pose: { x: 140.5, y: 2.92, z: 106.56, width: 16.9, yaw: 14, pitch: 17 }, act: [1, 54, 118], ticks: 402 },
  race: { ticks: 204 },
  claw: { act: [45], ticks: 126 },
  minecart: { ticks: 193 },
  snowball: { act: [270], ticks: 303 },
  keepy: { ticks: 66 },
  hide: { ticks: 70 },
  puddles: { ticks: 74 },
  targets: { act: [278], ticks: 288 },
};

let screen: Screen;

export async function prepare() {
  const canvas = document.createElement('canvas');
  canvas.width = 1280;
  canvas.height = 720;
  document.body.appendChild(canvas);
  screen = new Screen(canvas);
  // Screen preloads through a private manager. The global loader never
  // receives those events. Only photograph complete, decoded surfaces.
  await screen.ready;
  for (const [name, texture] of Object.entries(screen.textures)) {
    if (!texture.image?.width) throw new Error('Missing postcard material ' + name);
  }
}

export function picture(id: Visit): string {
  const view = new Stage(screen);
  try {
    const g = visitState(id);
    const opt = views[id] ?? {};
    const practice = games.some((k) => k === id);
    opt.prepare?.(g);
    const ticks = opt.ticks ?? 43;
    view.draw(g, 1, 0, false);
    let dt = 0;
    for (let tick = 1; tick <= ticks; tick++) {
      const act = !!opt.act?.includes(tick) || (practice && tick === 21);
      g.ev.length = 0;
      step(g, {
        ...NO_INPUT,
        mx: id === 'race' && tick > 165 ? 1 : 0,
        act,
        hold: act,
        fire: !!opt.fire?.includes(tick),
      });
      for (const e of g.ev) view.event(g, e);
      dt += 1 / 60;
      if (tick % 10 === 0 || tick === ticks) {
        view.draw(g, 1, dt, false);
        dt = 0;
      }
    }
    const canvas = practice ? screen.renderer.domElement : view.still(g, { ...view.frame(), ...opt.pose }, false);
    return canvas.toDataURL('image/png').split(',')[1]!;
  } finally {
    view.dispose();
  }
}

export function close() {
  screen.dispose();
}
