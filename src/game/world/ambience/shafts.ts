import { darkness } from '../../../core/cond.ts';
import type { Game } from '../../../core/types.ts';
import type { AmbientContext, AmbientModule, AmbientServices } from './director.ts';

interface Anchor {
  x: number;
  y: number;
}

const TILE = 64;

// These positions are the window_wall and window_round cuts baked into the named rooms in tools/map/bake.ts.
const WINDOWS: Record<string, number[]> = {
  cottage: [3.5, 10.5, 14.2],
  workshop_in: [2.5, 8],
  heeler_in: [3.5, 8.5],
  peppa_in: [3.5, 8.5],
  bing_in: [4.5],
  cafe_in: [8.5, 12.5, 15.5],
  doll_in: [3.5, 11.5],
  post_in: [11.5],
  nook_in: [5.5],
  school_in: [3.5, 5.3, 11.7],
  lighthouse_in: [5],
  keeper_in: [5.5],
  tree_in: [4.5],
};

function visible(c: AmbientContext, anchor: Anchor): boolean {
  const view = c.camera.worldView;
  return (
    anchor.x >= view.left - 160 &&
    anchor.x <= view.right + 160 &&
    anchor.y >= view.top - 260 &&
    anchor.y <= view.bottom + 80
  );
}

/** Daylight through authored windows and entrances to dark places. Woodland has none (D224). */
export function createShafts(services: AmbientServices): AmbientModule {
  const pool = services.pool(27);
  const anchors: Anchor[] = [];
  let clock = 0;

  function enter(game: Game): void {
    anchors.length = 0;
    clock = 0;
    const area = game.c.areas[game.s.area];
    if (!area) return;

    for (const x of WINDOWS[area.id] ?? []) anchors.push({ x: x * TILE, y: TILE * 0.5 });
    for (const object of area.objects ?? []) {
      if (object.type.includes('window')) anchors.push({ x: (object.x + 0.5) * TILE, y: (object.y + 0.5) * TILE });
    }
    if (area.dark) {
      for (const door of area.doors ?? []) {
        if (
          !game.c.areas[door.to]?.indoor &&
          !game.c.areas[door.to]?.dark &&
          !anchors.some((a) => Math.abs(a.x / TILE - door.x) < 2 && Math.abs(a.y / TILE - door.y) < 2)
        )
          anchors.push({ x: (door.x + 0.5) * TILE, y: (door.y + 0.5) * TILE });
      }
    }
    // G, 3 Dec 2026 (D224): no sunrays in woodland. The clearing shafts beside trees looked strange at high effects.
    if (anchors.length) pool.warm();
  }

  return {
    enter,
    update(c) {
      if (c.stage || !anchors.length) return;
      const daylight = 1 - darkness(c.game.s.time);
      if (daylight <= 0) return;
      if (c.dt > 0) clock += Math.min(c.dt, 0.1);
      let drawn = 0;
      const limit = Math.max(1, Math.floor(3 * c.density));
      for (const anchor of anchors) {
        if (!visible(c, anchor)) continue;
        const area = c.game.c.areas[c.game.s.area];
        // Cottage expansions conceal their baked window cuts until the matching wall opens.
        if (
          c.indoor &&
          area?.barriers?.some(
            (barrier) =>
              !c.game.s.flags?.[barrier.flag] &&
              anchor.x >= barrier.rect.x * TILE &&
              anchor.x < (barrier.rect.x + barrier.rect.w) * TILE,
          )
        )
          continue;
        const shaft = pool.take(c.indoor ? 'soft' : 'shaft');
        if (!shaft) break;
        // The soft indoor glow starts below the window and stays within the room.
        const pulse = c.tier === 'still' ? 0.7 : 0.7 + 0.25 * Math.sin((clock * Math.PI) / 3 + drawn);
        shaft
          .setPosition(anchor.x, anchor.y + 105)
          .setScale(c.indoor ? 2 : 4.2, c.indoor ? 5 : 7)
          .setAngle(-13 + Math.min(8, c.game.s.time / 100))
          .setAlpha(pulse * daylight * (c.indoor ? 0.3 : 1))
          .setTint(c.indoor ? 0xffdc9d : 0xfff0be)
          .setBlendMode('ADD')
          .setDepth(90030);

        if (c.tier === 'full') {
          const count = Math.floor(8 * c.density);
          for (let i = 0; i < count; i++) {
            const mote = pool.take('dot');
            if (!mote) break;
            const phase = clock * 0.35 + i * 2.4 + drawn;
            mote
              .setPosition(
                anchor.x + Math.sin(phase) * 24 + (c.indoor ? 0 : 20),
                anchor.y + 45 + ((i * 23 + clock * 7) % (c.indoor ? 90 : 150)),
              )
              .setScale(0.08)
              .setAlpha(0.25 * daylight)
              .setTint(0xffe5ac)
              .setBlendMode('ADD')
              .setDepth(90031);
          }
        }
        drawn++;
        if (drawn >= limit) break;
      }
    },
  };
}
