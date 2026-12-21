// Short, interruptible things to do between walks. Use a separate hash for their
// timing and choices so looking at a neighbour never rolls the dice for loot.
import { hash2 } from './cond.ts';
import { solidAt } from './grid.ts';
import type { Game, Npc } from './types.ts';

type Moment = NonNullable<Npc['pastime']>;
const interesting =
  /^(?:flower_|sunflower|bush|seed_|cactus_pot|heeler_plant|plant_bench|green_pot|shell_|sea_glass|driftwood|stick_pile|post_parcel|feather|apple_crate|workbench|lone_flower)/;

function nearbyThing(g: Game, n: Npc, reach: number): number {
  const a = g.c.areas[n.area]!;
  const ids = g.rt.objAt[n.area]!;
  let best = -1;
  let distance = reach * reach;
  for (let y = Math.max(0, Math.floor(n.y - reach)); y <= Math.min(a.h - 1, n.y + reach); y++) {
    for (let x = Math.max(0, Math.floor(n.x - reach)); x <= Math.min(a.w - 1, n.x + reach); x++) {
      const d = (x + 0.5 - n.x) ** 2 + (y + 0.5 - n.y) ** 2;
      if (d < 0.5 || d > distance) continue;
      const i = ids[y * a.w + x]!;
      if (i < 0 || !interesting.test(a.objects[i]!.type)) continue;
      best = i;
      distance = d;
    }
  }
  return best;
}

/** Sometimes aim an existing stroll at the open tile beside a flower, a shell
 * or supplies. The usual occupancy and path checks still apply. */
export function strollGoal(g: Game, n: Npc): { x: number; y: number } | null {
  if (n.mark || hash2(n.k, g.rt.tick, 31) > 0.45) return null;
  const a = g.c.areas[n.area]!;
  const object = a.objects[nearbyThing(g, n, n.roam + 2)];
  if (!object) return null;
  const offset = Math.floor(hash2(g.rt.tick, n.k, 27) * 4);
  for (let i = 0; i < 4; i++) {
    const side = (offset + i) % 4;
    const x = object.x + (side === 0 ? 1 : side === 2 ? -1 : 0);
    const y = object.y + (side === 1 ? 1 : side === 3 ? -1 : 0);
    if (Math.abs(x + 0.5 - n.hx) > n.roam || Math.abs(y + 0.5 - n.hy) > n.roam) continue;
    if ((x === Math.floor(n.x) && y === Math.floor(n.y)) || solidAt(g, n.area, x, y)) continue;
    if ((g.s.x - x - 0.5) ** 2 + (g.s.y - y - 0.5) ** 2 < 2.6 ** 2) continue;
    return { x, y };
  }
  return null;
}

function freeTime(g: Game, n: Npc, d2: number): boolean {
  return (
    d2 > 2.6 ** 2 &&
    d2 < 21 ** 2 &&
    !n.hidden &&
    !n.guest &&
    !n.relocating &&
    !n.path &&
    !n.aside &&
    n.talkT <= 0 &&
    n.clip === 'idle' &&
    n.mark !== 2 &&
    !(n.mark && d2 < 36) &&
    g.rt.mode === 'play' &&
    !g.rt.train &&
    !g.rt.cut &&
    !g.rt.talk &&
    !g.rt.act &&
    !g.rt.fun &&
    g.c.chars[n.id]?.body === 'biped' &&
    g.c.chars[n.id]?.role !== 'fixed' &&
    n.id !== 'aunty'
  );
}

function neighbour(g: Game, n: Npc): Npc | undefined {
  let near: Npc | undefined,
    best = 4.6 ** 2;
  for (const m of g.rt.npcs) {
    if (m === n || m.pastime || m.area !== n.area) continue;
    const dx = m.x - n.x,
      dy = m.y - n.y;
    const d = dx * dx + dy * dy;
    if (d < 0.9 || d > best || !freeTime(g, m, (m.x - g.s.x) ** 2 + (m.y - g.s.y) ** 2)) continue;
    // No conversations through a wall or the back of a stall.
    let clear = true;
    for (let i = 1; i < 10; i++) {
      if (solidAt(g, n.area, Math.floor(n.x + (dx * i) / 10), Math.floor(n.y + (dy * i) / 10))) {
        clear = false;
        break;
      }
    }
    if (clear) {
      best = d;
      near = m;
    }
  }
  return near;
}

function begin(g: Game, n: Npc, p: Moment): void {
  n.pastime = p;
  n.nextIdle = g.rt.tick + p.duration + Math.floor(275 + hash2(n.k, g.rt.tick, g.s.day) * 460);
}

/** True while holding the spot. A chat is a pair, so approaching either friend ends it. */
export function stepPastime(g: Game, n: Npc, d2: number): boolean {
  const tick = g.rt.tick;
  const p = n.pastime;
  if (!p && n.nextIdle !== undefined && tick < n.nextIdle) return false;
  if (!freeTime(g, n, d2)) {
    n.pastime = undefined;
    return false;
  }
  if (p) {
    if (
      tick - p.start < p.duration &&
      (p.partner === undefined || g.rt.npcs.some((o) => o.k === p.partner && o.pastime?.partner === n.k)) &&
      (p.object === undefined || g.rt.live[n.area]?.[p.object])
    )
      return true;
    n.pastime = undefined;
    return false;
  }
  if (n.nextIdle === undefined) {
    n.nextIdle = tick + Math.floor(66 + hash2(n.k, g.s.day, 7) * 245);
    return false;
  }
  const pick = hash2(n.k, tick, g.s.day);
  if (pick < 0.63) {
    const m = neighbour(g, n);
    if (m) {
      const yaw = Math.atan2(m.x - n.x, m.y - n.y);
      const duration = 336;
      begin(g, n, { kind: 'chat', start: tick, duration, yaw, partner: m.k });
      begin(g, m, { kind: 'listen', start: tick, duration, yaw: yaw + Math.PI, partner: n.k });
      return true;
    }
  }
  const index = nearbyThing(g, n, 1.58);
  const thing = g.c.areas[n.area]!.objects[index];
  if (thing && pick < 0.82) {
    begin(g, n, {
      kind: 'tend',
      start: tick,
      duration: 196,
      yaw: Math.atan2(thing.x + 0.5 - n.x, thing.y + 0.5 - n.y),
      object: index,
    });
  } else if (pick > 0.82 && d2 < 7 ** 2) {
    begin(g, n, { kind: 'wave', start: tick, duration: 88, yaw: Math.atan2(g.s.x - n.x, g.s.y - n.y) });
  } else {
    const kind = pick < 0.42 ? 'stretch' : 'look';
    begin(g, n, {
      kind,
      start: tick,
      duration: kind === 'look' ? 143 : 202,
      yaw: (hash2(n.k, tick, 17) - 0.5) * Math.PI * 1.65,
    });
  }
  return true;
}
