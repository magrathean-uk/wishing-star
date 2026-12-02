// Package 90 (D111): lays the island railway. Reads the island map and the hand data in src/data/railway.ts, picks
// each station's stop, platform and sign beside its signpost, then lays each section of track with a path search
// that keeps to roads and bridges, goes round trees, houses, doors, build sites and the home plot, and turns as
// little as it can. Writes src/data/map/railway.json. Run after the map changes:
//   node tools/map/railway.ts [--png <file>]   (--png: a picture of the line over the map, for a look)
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROOF_ROWS, TERRAIN } from '../../src/core/grid.ts';
import { CLEAR_KEEPS, clearRects } from '../../src/core/train.ts';
import type { AreaDef, RailClear, RailSection, RailStation, Railway } from '../../src/core/types.ts';
import { objects } from '../../src/data/objects.ts';
import { SECTIONS, STATIONS } from '../../src/data/railway.ts';
import { PLOT_H, PLOT_W } from '../../src/core/bag.ts';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = join(ROOT, 'src/data/map/railway.json');
const DX = [1, 0, -1, 0];
const DY = [0, 1, 0, -1];
/** Cost of a quarter turn: high, so the line runs in long straights with few bends. */
const TURN = 10;
/** How far from its signpost a station may stand. */
const NEAR = 10;

/** Where the track may not go, and what each tile costs. */
export interface Ground {
  w: number;
  h: number;
  /** 1 blocked for every section */
  block: Uint8Array;
  /** the barrier id over a tile (a bridge), or '' */
  barrier: string[];
  cost: Float32Array;
}

export function ground(area: AreaDef): Ground {
  const w = area.w;
  const h = area.h;
  const block = new Uint8Array(w * h);
  const soft = new Uint8Array(w * h);
  /** the top row of a thing that stands up (its picture rises over the tile behind it) */
  const tall = new Uint8Array(w * h);
  const barrier: string[] = new Array(w * h).fill('');
  const cost = new Float32Array(w * h);
  const mark = (x: number, y: number, a: Uint8Array) => {
    if (x >= 0 && y >= 0 && x < w && y < h) a[y * w + x] = 1;
  };
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const t = TERRAIN[area.terrain[y]!.charAt(x)];
      if (t?.walk !== 1 || x < 1 || y < 1 || x >= w - 1 || y >= h - 1) block[y * w + x] = 1;
    }
  for (const o of area.objects) {
    const t = objects[o.type];
    if (!t) continue;
    // a grass tuft, a fern or a flat thing (the slinky over its gap) may lie under the rails at a price; anything
    // else stands in the way, also a thing that is not there yet (it may come)
    const loose = !t.solid && !t.interact && !t.node && (!o.if || !!t.flat);
    for (let dy = 0; dy < (t.h ?? 1); dy++)
      for (let dx = 0; dx < (t.w ?? 1); dx++) mark(o.x + dx, o.y + dy, loose ? soft : block);
    if (t.solid && !t.flat) {
      // a house's roof stands over rows behind it (where she cannot walk either); anything wide rises a row more
      const roof = ROOF_ROWS[o.type] ?? 0;
      for (let dx = 0; dx < (t.w ?? 1); dx++) {
        for (let dy = 1; dy <= roof; dy++) mark(o.x + dx, o.y - dy, block);
        mark(o.x + dx, o.y - roof, tall);
        if ((t.w ?? 1) >= 2) mark(o.x + dx, o.y - roof - 1, tall);
        // a building's walls and roof rise a whole row over the tile behind it: no rails there
        if ((t.w ?? 1) >= 3 && (t.h ?? 1) >= 3) mark(o.x + dx, o.y - roof - 1, block);
      }
    }
  }
  for (const d of area.doors) {
    mark(d.x, d.y, block);
    const dir = d.dir === 'up' ? 1 : d.dir === 'down' ? -1 : 0;
    mark(d.x, d.y + dir, block);
    mark(d.x, d.y + 2 * dir, block);
  }
  const bridges = new Set(area.barriers.filter((b) => b.art === 'broken_bridge' || b.art === 'water').map((b) => b.id));
  for (const b of area.barriers)
    for (let dy = 0; dy < b.rect.h; dy++)
      for (let dx = 0; dx < b.rect.w; dx++) {
        const k = (b.rect.y + dy) * w + b.rect.x + dx;
        if (!bridges.has(b.id)) block[k] = 1;
        else if (area.terrain[b.rect.y + dy]!.charAt(b.rect.x + dx) === 'b') {
          // the bridge's own deck (and a slinky lying over the gap) carries the rails
          barrier[k] = b.id;
          block[k] = 0;
        } else block[k] = 1;
      }
  for (const s of area.sites) {
    if (bridges.has(s.id)) continue;
    for (let dy = -1; dy <= s.rect.h; dy++)
      for (let dx = -1; dx <= s.rect.w; dx++) mark(s.rect.x + dx, s.rect.y + dy, block);
  }
  // her plot: she builds there; the rails keep a tile clear of its edge
  const plot = area.places.plot;
  if (plot)
    for (let dy = -2; dy <= PLOT_H + 1; dy++)
      for (let dx = -2; dx <= PLOT_W + 1; dx++) mark(plot.x + dx, plot.y + dy, block);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const k = y * w + x;
      const ch = area.terrain[y]!.charAt(x);
      let c = 'pkb'.includes(ch) ? 1 : ch === 'e' ? 1.5 : 'satfo'.includes(ch) ? 2.2 : 2.5;
      if (soft[k]) c += 4;
      // a lamp post or a tree stands up over the tile behind it: rails there look as if they run into it
      if (y + 1 < h && tall[(y + 1) * w + x]) c += 9;
      // keep a little off whatever stands beside the line, so tree tops and walls do not sit on the rails
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx;
          const yy = y + dy;
          if ((dx || dy) && xx >= 0 && yy >= 0 && xx < w && yy < h && block[yy * w + xx]) c += 0.35;
        }
      cost[k] = c;
    }
  return { w, h, block, barrier, cost };
}

/** The station's run: the stop and two tiles each way along its axis. */
function runTiles(st: RailStation): [number, number][] {
  const out: [number, number][] = [];
  for (let i = -2; i <= 2; i++) out.push(st.axis === 'h' ? [st.x + i, st.y] : [st.x, st.y + i]);
  return out;
}

function pickStation(
  area: AreaDef,
  G: Ground,
  id: string,
  sign: string,
  taken: Uint8Array,
  near?: string,
): RailStation {
  const named = area.places[sign];
  const p = area.places[near ?? sign];
  if (!p || !named) throw new Error(`station ${id}: no place ${near ?? sign}`);
  const { w } = G;
  const free = (x: number, y: number) =>
    x >= 1 && y >= 1 && x < G.w - 1 && y < G.h - 1 && !G.block[y * w + x] && !G.barrier[y * w + x] && !taken[y * w + x];
  const road = (x: number, y: number) => 'pkbe'.includes(area.terrain[y]!.charAt(x));
  let best: RailStation | null = null;
  let bestS = Number.POSITIVE_INFINITY;
  for (let y = p.y - NEAR; y <= p.y + NEAR; y++)
    for (let x = p.x - NEAR; x <= p.x + NEAR; x++)
      for (const axis of ['h', 'v'] as const) {
        const ax = axis === 'h' ? 1 : 0;
        const ay = 1 - ax;
        let ok = true;
        let score = Math.hypot(x - p.x, y - p.y);
        for (let i = -3; i <= 3 && ok; i++) {
          if (!free(x + ax * i, y + ay * i)) ok = false;
          else if (!road(x + ax * i, y + ay * i)) score += 0.6;
        }
        if (!ok) continue;
        for (const side of [-1, 1]) {
          // the platform: three tiles beside the stop; the sign one past its end, off the road; a way onto it behind
          const ox = ay * side;
          const oy = ax * side;
          let fine = true;
          for (let i = -1; i <= 1 && fine; i++) if (!free(x + ax * i + ox, y + ay * i + oy)) fine = false;
          const sx = x + ax * 2 + ox;
          const sy = y + ay * 2 + oy;
          if (!fine || !free(sx, sy) || road(sx, sy) || !free(x + 2 * ox, y + 2 * oy)) continue;
          // the sign must not shut a way: the tiles round it stay walkable
          let open = 0;
          for (let k = 0; k < 4; k++) if (free(sx + DX[k]!, sy + DY[k]!)) open++;
          if (open < 3) continue;
          const s = score + (road(x + ox, y + oy) ? 0.5 : 0);
          if (s >= bestS) continue;
          bestS = s;
          const px0 = Math.min(x + ox - ax, x + ox + ax);
          const py0 = Math.min(y + oy - ay, y + oy + ay);
          best = {
            id,
            label: named.label ?? id,
            x,
            y,
            axis,
            px: x + ox + 0.5,
            py: y + oy + 0.5,
            plat: { x: px0, y: py0, w: ax ? 3 : 1, h: ax ? 1 : 3 },
            sx,
            sy,
          };
        }
      }
  if (!best) throw new Error(`station ${id}: no room near ${sign}`);
  return best;
}

/** A small binary heap of state indices keyed by cost. */
class Heap {
  private k: number[] = [];
  private v: number[] = [];
  get size(): number {
    return this.k.length;
  }
  push(key: number, val: number): void {
    const k = this.k;
    const v = this.v;
    let i = k.length;
    k.push(key);
    v.push(val);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (k[p]! <= key) break;
      k[i] = k[p]!;
      v[i] = v[p]!;
      i = p;
    }
    k[i] = key;
    v[i] = val;
  }
  pop(): number {
    const k = this.k;
    const v = this.v;
    const top = v[0]!;
    const lk = k.pop()!;
    const lv = v.pop()!;
    if (k.length) {
      let i = 0;
      for (;;) {
        const l = i * 2 + 1;
        if (l >= k.length) break;
        const r = l + 1;
        const c = r < k.length && k[r]! < k[l]! ? r : l;
        if (k[c]! >= lk) break;
        k[i] = k[c]!;
        v[i] = v[c]!;
        i = c;
      }
      k[i] = lk;
      v[i] = lv;
    }
    return top;
  }
}

/** Lays one section: from a run end of station a to a run end of station b, then on to b's stop. */
function lay(
  G: Ground,
  A: RailStation,
  B: RailStation,
  bridge: string | undefined,
  tracked: Uint8Array,
  stopAt: Uint8Array,
  /** a run end (its way out from the stop, 0 to 3) the track may not use at a or at b, or -1 */
  banA = -1,
  banB = -1,
): number[] {
  const { w, h } = G;
  const n = w * h * 4;
  const gc = new Float64Array(n).fill(Number.POSITIVE_INFINITY);
  const from = new Int32Array(n).fill(-1);
  const heap = new Heap();
  const ends = (st: RailStation): { x: number; y: number; out: number }[] =>
    st.axis === 'h'
      ? [
          { x: st.x + 2, y: st.y, out: 0 },
          { x: st.x - 2, y: st.y, out: 2 },
        ]
      : [
          { x: st.x, y: st.y + 2, out: 1 },
          { x: st.x, y: st.y - 2, out: 3 },
        ];
  const goal = new Map<number, number>();
  for (const e of ends(B)) if (e.out !== banB) goal.set((e.y * w + e.x) * 4 + ((e.out + 2) % 4), 1);
  const hx = B.x;
  const hy = B.y;
  for (const e of ends(A)) {
    if (e.out === banA) continue;
    const s = (e.y * w + e.x) * 4 + e.out;
    gc[s] = 0;
    heap.push(Math.abs(e.x - hx) + Math.abs(e.y - hy), s);
  }
  let found = -1;
  while (heap.size) {
    const s = heap.pop();
    if (goal.has(s)) {
      found = s;
      break;
    }
    const dir = s & 3;
    const k = s >> 2;
    const x = k % w;
    const y = (k - x) / w;
    const g0 = gc[s]!;
    for (const turn of [0, 1, 3]) {
      const nd = (dir + turn) % 4;
      const nx = x + DX[nd]!;
      const ny = y + DY[nd]!;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const nk = ny * w + nx;
      if (G.block[nk]) continue;
      const bar = G.barrier[nk];
      if (bar && bar !== bridge) continue;
      // the track bends at this tile (x, y): never on a bridge or in a station's straight run
      if (turn && (stopAt[k] || G.barrier[k])) continue;
      const c = G.cost[nk]! * (tracked[nk] ? 0.55 : 1) + (turn ? TURN : 0);
      const ns = nk * 4 + nd;
      const g1 = g0 + c;
      if (g1 >= gc[ns]!) continue;
      gc[ns] = g1;
      from[ns] = s;
      heap.push(g1 + (Math.abs(nx - hx) + Math.abs(ny - hy)) * 0.55, ns);
    }
  }
  if (found < 0) throw new Error(`no track from ${A.id} to ${B.id}`);
  const back: number[] = [];
  for (let s = found; s >= 0; s = from[s]!) back.push(s >> 2);
  back.reverse();
  // from a's stop out to the run end the search began at
  const first = back[0]!;
  const fx = first % w;
  const fy = (first - fx) / w;
  const path: number[] = [];
  const steps = Math.abs(fx - A.x) + Math.abs(fy - A.y);
  const sx = Math.sign(fx - A.x);
  const sy = Math.sign(fy - A.y);
  for (let i = 0; i < steps; i++) path.push(A.x + sx * i, A.y + sy * i);
  for (const k of back) path.push(k % w, (k - (k % w)) / w);
  // and on from b's run end to its stop
  const last = back[back.length - 1]!;
  const lx = last % w;
  const ly = (last - lx) / w;
  const n2 = Math.abs(lx - B.x) + Math.abs(ly - B.y);
  const tx = Math.sign(B.x - lx);
  const ty = Math.sign(B.y - ly);
  for (let i = 1; i <= n2; i++) path.push(lx + tx * i, ly + ty * i);
  return path;
}

export function layRailway(area: AreaDef, lenient = false): Railway & { failed: number } {
  const G = ground(area);
  const taken = new Uint8Array(G.w * G.h);
  const stations: RailStation[] = [];
  for (const hint of STATIONS) {
    const st = pickStation(area, G, hint.id, hint.sign, taken, hint.near);
    // the platform, the sign and a tile round them are kept off other stations and every section's track
    for (let y = st.plat.y - 1; y <= st.plat.y + st.plat.h; y++)
      for (let x = st.plat.x - 1; x <= st.plat.x + st.plat.w; x++) taken[y * G.w + x] = 1;
    stations.push(st);
  }
  const block = G.block;
  for (const st of stations) {
    for (let y = st.plat.y; y < st.plat.y + st.plat.h; y++)
      for (let x = st.plat.x; x < st.plat.x + st.plat.w; x++) block[y * G.w + x] = 1;
    block[st.sy * G.w + st.sx] = 1;
  }
  // every station's straight run: the track goes straight through it, never bends on it
  const stopAt = new Uint8Array(G.w * G.h);
  const tracked = new Uint8Array(G.w * G.h);
  for (const st of stations)
    for (const [x, y] of runTiles(st)) {
      stopAt[y * G.w + x] = 1;
      tracked[y * G.w + x] = 1;
    }
  const byId = new Map(stations.map((s) => [s.id, s]));
  const sections: RailSection[] = [];
  let failed = 0;
  // a station with two sections takes them at opposite ends, so a train through it never has to turn back
  const degree = new Map<string, number>();
  for (const sec of SECTIONS) for (const id of [sec.a, sec.b]) degree.set(id, (degree.get(id) ?? 0) + 1);
  const used = new Map<string, number>();
  const ban = (id: string): number => ((degree.get(id) ?? 0) <= 2 ? (used.get(id) ?? -1) : -1);
  const way = (dx: number, dy: number): number => (dx > 0 ? 0 : dy > 0 ? 1 : dx < 0 ? 2 : 3);
  for (const sec of SECTIONS) {
    const A = byId.get(sec.a);
    const B = byId.get(sec.b);
    if (!A || !B) throw new Error(`section ${sec.a}-${sec.b}: unknown station`);
    let path: number[];
    try {
      path = lay(G, A, B, sec.bridge, tracked, stopAt, ban(A.id), ban(B.id));
    } catch (e) {
      if (!lenient) throw e;
      console.log(`  FAIL ${(e as Error).message}`);
      failed++;
      continue;
    }
    for (let i = 0; i < path.length; i += 2) tracked[path[i + 1]! * G.w + path[i]!] = 1;
    const m = path.length;
    used.set(A.id, way(path[2]! - path[0]!, path[3]! - path[1]!));
    used.set(B.id, way(path[m - 4]! - path[m - 2]!, path[m - 3]! - path[m - 1]!));
    const out: RailSection = { a: sec.a, b: sec.b, path };
    if (sec.needs) out.needs = sec.needs;
    if (sec.bridge) out.bridge = sec.bridge;
    sections.push(out);
  }
  return { stations, sections, clear: clearStations(area, stations, sections, lenient), failed };
}

/** How far (tiles) a thing that cannot just go may be moved off a station's ground. */
const MOVE_MAX = 6;

/** Every quoted word in the game's code and hand data: a map object named there (a quest's `clear` list, a landmark,
 * a person's spot) is never left out, only moved. */
function namedIds(): Set<string> {
  const out = new Set<string>();
  const walk = (dir: string) => {
    for (const f of readdirSync(dir, { withFileTypes: true })) {
      const p = join(dir, f.name);
      if (f.isDirectory()) walk(p);
      else if (f.name.endsWith('.ts'))
        for (const m of readFileSync(p, 'utf8').matchAll(/['"`]([A-Za-z0-9_]+)['"`]/g)) out.add(m[1]!);
    }
  };
  walk(join(ROOT, 'src'));
  return out;
}

/**
 * Package 91 (D113): keep each station's ground clear (clearRects in src/core/train.ts). A find (a shell, a flower,
 * a feather), a tuft or fern, or a tree, rock or bush to gather there is left out: there are plenty more. Anything
 * else (a lamp, a note, a thing a build puts up, anything the game names) moves to the nearest open tile off that
 * ground, off the road where it can, never onto track, a bridge, a door's way, a site or the plot, and never where it
 * would shut a way. Signposts, fences, hedges and buildings stay. `lenient` (a look with --png) leaves a thing with
 * nowhere to go where it is.
 */
export function clearStations(
  area: AreaDef,
  stations: RailStation[],
  sections: RailSection[],
  lenient = false,
): RailClear[] {
  const named = namedIds();
  const where = new Map<string, string>();
  const { w, h } = area;
  const clear = new Uint8Array(w * h);
  const used = new Uint8Array(w * h);
  const mark = (a: Uint8Array, x: number, y: number) => {
    if (x >= 0 && y >= 0 && x < w && y < h) a[y * w + x] = 1;
  };
  for (const st of stations)
    for (const r of clearRects(st))
      for (let y = r.y; y < r.y + r.h; y++)
        for (let x = r.x; x < r.x + r.w; x++) {
          mark(clear, x, y);
          where.set(`${x},${y}`, st.id);
        }
  for (const sec of sections) for (let i = 0; i < sec.path.length; i += 2) mark(used, sec.path[i]!, sec.path[i + 1]!);
  for (const o of area.objects) {
    const t = objects[o.type];
    for (let dy = 0; dy < (t?.h ?? 1); dy++) for (let dx = 0; dx < (t?.w ?? 1); dx++) mark(used, o.x + dx, o.y + dy);
  }
  for (const d of area.doors) {
    const dir = d.dir === 'up' ? 1 : d.dir === 'down' ? -1 : 0;
    for (let k = 0; k <= 2; k++) for (let s = -1; s <= 1; s++) mark(used, d.x + s, d.y + k * dir);
  }
  for (const s of area.sites)
    for (let dy = -1; dy <= s.rect.h; dy++)
      for (let dx = -1; dx <= s.rect.w; dx++) mark(used, s.rect.x + dx, s.rect.y + dy);
  for (const b of area.barriers)
    for (let dy = 0; dy < b.rect.h; dy++)
      for (let dx = 0; dx < b.rect.w; dx++) mark(used, b.rect.x + dx, b.rect.y + dy);
  const plot = area.places.plot;
  if (plot)
    for (let dy = -1; dy <= PLOT_H; dy++) for (let dx = -1; dx <= PLOT_W; dx++) mark(used, plot.x + dx, plot.y + dy);
  const walk = (x: number, y: number) =>
    x >= 1 && y >= 1 && x < w - 1 && y < h - 1 && TERRAIN[area.terrain[y]!.charAt(x)]?.walk === 1;
  const bridge = (x: number, y: number) => 'be'.includes(area.terrain[y]!.charAt(x));
  const road = (x: number, y: number) => 'pkbe'.includes(area.terrain[y]!.charAt(x));
  const out: RailClear[] = [];
  for (const o of area.objects) {
    const t = objects[o.type];
    const tw = t?.w ?? 1;
    const th = t?.h ?? 1;
    if (CLEAR_KEEPS.has(o.type) || tw > 1 || th > 1) continue;
    if (!clear[o.y * w + o.x]) continue;
    const find = !t?.solid && (t?.interact === 'pickup' || (!!t?.node && !t.node.tool));
    const tuft = !!t && !t.solid && !t.interact && !t.node;
    const gathered = !!t?.node?.tool && !t.interact;
    if ((find || tuft || gathered) && !o.if && !named.has(o.id)) {
      out.push({ id: o.id });
      continue;
    }
    // the nearest open tile off the clear ground; one that would leave fewer than 3 open sides is no good
    let best: [number, number] | null = null;
    let bestS = Number.POSITIVE_INFINITY;
    for (let y = o.y - MOVE_MAX; y <= o.y + MOVE_MAX; y++)
      for (let x = o.x - MOVE_MAX; x <= o.x + MOVE_MAX; x++) {
        if (!walk(x, y) || bridge(x, y) || clear[y * w + x] || used[y * w + x]) continue;
        let open = 0;
        for (let k = 0; k < 4; k++) {
          const nx = x + DX[k]!;
          const ny = y + DY[k]!;
          if (walk(nx, ny) && !used[ny * w + nx]) open++;
        }
        if (open < 3) continue;
        const s = Math.hypot(x - o.x, y - o.y) + (road(x, y) ? 2 : 0);
        if (s < bestS) {
          bestS = s;
          best = [x, y];
        }
      }
    if (!best) {
      const msg = `station ${where.get(`${o.x},${o.y}`)}: nowhere to move ${o.id}`;
      if (!lenient) throw new Error(msg);
      console.log(`  FAIL ${msg} (left where it is)`);
      continue;
    }
    used[best[1] * w + best[0]] = 1;
    out.push({ id: o.id, x: best[0], y: best[1] });
  }
  return out;
}

async function picture(area: AreaDef, rw: Railway, file: string): Promise<void> {
  const sharp = (await import('sharp')).default;
  const Z = 8;
  const W = area.w * Z;
  const H = area.h * Z;
  const px = Buffer.alloc(W * H * 3);
  const COL: Record<string, number[]> = {
    p: [217, 192, 138],
    k: [183, 176, 166],
    s: [240, 220, 154],
    b: [168, 121, 74],
    w: [95, 180, 255],
    W: [61, 134, 217],
    q: [111, 196, 255],
    c: [117, 111, 105],
    d: [76, 143, 74],
    G: [111, 176, 95],
    a: [106, 101, 106],
    m: [138, 106, 74],
    e: [189, 179, 160],
    t: [143, 143, 152],
  };
  const fill = (x0: number, y0: number, w: number, h: number, c: number[]) => {
    for (let y = y0; y < y0 + h; y++)
      for (let x = x0; x < x0 + w; x++) {
        if (x < 0 || y < 0 || x >= W || y >= H) continue;
        const i = (y * W + x) * 3;
        px[i] = c[0]!;
        px[i + 1] = c[1]!;
        px[i + 2] = c[2]!;
      }
  };
  for (let y = 0; y < area.h; y++)
    for (let x = 0; x < area.w; x++) fill(x * Z, y * Z, Z, Z, COL[area.terrain[y]!.charAt(x)] ?? [123, 201, 111]);
  for (const o of area.objects) {
    const t = objects[o.type];
    if (t?.solid) fill(o.x * Z + 2, o.y * Z + 2, (t.w ?? 1) * Z - 4, (t.h ?? 1) * Z - 4, [90, 40, 30]);
  }
  for (const sec of rw.sections)
    for (let i = 0; i < sec.path.length; i += 2)
      fill(sec.path[i]! * Z + 2, sec.path[i + 1]! * Z + 2, Z - 4, Z - 4, sec.needs ? [200, 60, 200] : [20, 20, 20]);
  for (const st of rw.stations) {
    fill(st.plat.x * Z, st.plat.y * Z, st.plat.w * Z, st.plat.h * Z, [255, 140, 0]);
    fill(st.sx * Z, st.sy * Z, Z, Z, [255, 0, 0]);
  }
  await sharp(px, { raw: { width: W, height: H, channels: 3 } })
    .png()
    .toFile(file);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const area = JSON.parse(readFileSync(join(ROOT, 'src/data/map/island.json'), 'utf8')) as AreaDef;
  // with --png a section that cannot be laid is drawn missing for a look, and nothing is written
  const { failed, ...rw } = layRailway(area, process.argv.includes('--png'));
  if (!failed) writeFileSync(OUT, `${JSON.stringify(rw)}\n`);
  for (const s of rw.stations)
    console.log(`  ${s.id.padEnd(7)} stop ${s.x},${s.y} ${s.axis}  sign ${s.sx},${s.sy}  ${s.label}`);
  for (const c of rw.clear ?? [])
    console.log(`  clear ${c.id}${c.x === undefined ? ' (left out)' : ` to ${c.x},${c.y}`}`);
  let total = 0;
  for (const s of rw.sections) {
    const n = s.path.length / 2 - 1;
    total += n;
    let turns = 0;
    for (let i = 4; i < s.path.length; i += 2) {
      const a = [s.path[i - 2]! - s.path[i - 4]!, s.path[i - 1]! - s.path[i - 3]!];
      const b = [s.path[i]! - s.path[i - 2]!, s.path[i + 1]! - s.path[i - 1]!];
      if (a[0] !== b[0] || a[1] !== b[1]) turns++;
    }
    console.log(
      `  ${`${s.a}-${s.b}`.padEnd(14)} ${String(n).padStart(3)} tiles ${String(turns).padStart(2)} bends ${s.needs ?? ''}`,
    );
  }
  console.log(
    failed
      ? `RAILWAY FAIL: ${failed} sections could not be laid (nothing written)`
      : `RAILWAY OK: ${rw.stations.length} stations, ${rw.sections.length} sections, ${total} tiles`,
  );
  const pi = process.argv.indexOf('--png');
  if (pi > 0 && process.argv[pi + 1]) await picture(area, rw, process.argv[pi + 1]!);
  if (failed) process.exit(1);
}
