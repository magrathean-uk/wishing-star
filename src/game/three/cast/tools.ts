// Hand-held tools: swords, axes, pickaxes, spades, fishing rod, bow (and a bucket). Built once per kind and tier,
// shared by every actor, and freed with the last actor. Geometry: grip at the origin, long axis +Y, edge/face to +Z.
import type * as THREE from 'three';
import { MeshBuilder, mix, onLastRelease, shade } from './kit.ts';

export type ToolKind = 'sword' | 'axe' | 'pick' | 'spade' | 'rod' | 'bow' | 'bucket';
export interface ToolSpec {
  kind: ToolKind;
  tier: number;
  key: string;
}
export interface ToolGeo {
  matte: THREE.BufferGeometry;
  metal: THREE.BufferGeometry;
  glow: THREE.BufferGeometry | null;
  tris: number;
  /** length of the working part from the grip, for poses */
  reach: number;
}

const TIER_ID = ['wood', 'stone', 'iron', 'diamond'];
const cache = new Map<string, ToolGeo>();
const specs = new Map<string, ToolSpec | null>();
onLastRelease(() => {
  for (const t of cache.values()) {
    t.matte.dispose();
    t.metal.dispose();
    t.glow?.dispose();
  }
  cache.clear();
});

/** 'iron_sword' -> sword tier 3; 'fishing_rod' -> rod; 'bow'; unknown -> null. Memoised so pose() allocates nothing. */
export function parseTool(tool: string | null): ToolSpec | null {
  if (!tool) return null;
  const hit = specs.get(tool);
  if (hit !== undefined) return hit;
  let r: ToolSpec | null = null;
  const m = /^(wood|stone|iron|diamond)_(sword|axe|pick|spade)$/.exec(tool);
  if (m) {
    const tier = TIER_ID.indexOf(m[1]!) + 1;
    r = { kind: m[2] as ToolKind, tier, key: `${m[2]}${tier}` };
  } else if (tool === 'fishing_rod' || tool === 'rod') r = { kind: 'rod', tier: 1, key: 'rod1' };
  else if (tool === 'bow') r = { kind: 'bow', tier: 1, key: 'bow1' };
  else if (tool === 'bucket') r = { kind: 'bucket', tier: 1, key: 'bucket1' };
  if (specs.size < 64) specs.set(tool, r);
  return r;
}

interface Pal {
  head: number;
  edge: number;
  deep: number;
  wood: number;
  wrap: number;
  gem: number;
}
function pal(tier: number): Pal {
  switch (tier) {
    case 1:
      return { head: 0xb98d56, edge: 0xd6b27a, deep: 0x7a5530, wood: 0x8a5e34, wrap: 0x4a2e2a, gem: 0 };
    case 2:
      return { head: 0x8d8c86, edge: 0xb9b7ad, deep: 0x5b5a56, wood: 0x7c5430, wrap: 0x3d3a34, gem: 0 };
    case 3:
      return { head: 0x9aa3ad, edge: 0xdfe5ea, deep: 0x5e6670, wood: 0x6b4527, wrap: 0x2f3b4a, gem: 0 };
    default:
      return { head: 0x5ccfc6, edge: 0xc8fff4, deep: 0x2c8a8a, wood: 0x5f3d26, wrap: 0x1f4a52, gem: 0x9dfff0 };
  }
}
const BRASS = 0xb08a3c;
const BRASS_DK = 0x7e5f28;

function handle(b: MeshBuilder, y0: number, y1: number, r: number, p: Pal): void {
  b.limb([0, y0, 0], [0, y1, 0], r, r * 0.92, p.wood, { seg: 8, ao: 0.25, mot: 0.1 });
}
function grip(b: MeshBuilder, p: Pal, y0 = -0.09, y1 = 0.09): void {
  const n = 5;
  for (let i = 0; i < n; i++) {
    const y = y0 + ((y1 - y0) * (i + 0.5)) / n;
    b.ring([0, y, 0], 0.031, 0.007, i % 2 ? p.wrap : shade(p.wrap, 1.25), {
      rot: [Math.PI / 2, 0.25, 0],
      seg: 8,
      ao: 0.1,
    });
  }
}

function sword(m: MeshBuilder, k: MeshBuilder, g: MeshBuilder | null, p: Pal, tier: number): void {
  // pommel, grip, guard, fuller'd blade with a clipped tip
  m.limb([0, -0.14, 0], [0, 0.1, 0], 0.024, 0.024, p.wood, { seg: 8 });
  grip(m, p, -0.1, 0.09);
  k.ell([0, -0.155, 0], [0.04, 0.035, 0.04], BRASS, { seg: 8 });
  k.box([0, 0.115, 0], [0.26, 0.04, 0.07], 0.016, BRASS, { ao: 0.1 });
  k.ell([0.13, 0.115, 0], [0.028, 0.03, 0.04], BRASS_DK, { seg: 6 });
  k.ell([-0.13, 0.115, 0], [0.028, 0.03, 0.04], BRASS_DK, { seg: 6 });
  const len = tier === 1 ? 0.62 : tier === 2 ? 0.68 : 0.74;
  const w = tier === 4 ? 0.05 : 0.042;
  // blade: two tapering boxes form a diamond-section edge
  k.box([0, 0.14 + len * 0.5, 0], [0.026, len, w * 2], 0.008, p.head, { ao: 0.05, mot: 0.1 });
  k.box([0, 0.14 + len * 0.5, w * 0.8], [0.012, len, 0.012], 0.005, p.edge, { ao: 0, mot: 0.04 });
  k.box([0, 0.14 + len * 0.5, 0.01], [0.03, len * 0.8, 0.01], 0.003, p.deep, { ao: 0, mot: 0.05 });
  k.cone([0, 0.14 + len + 0.045, 0], w, 0.09, p.head, { seg: 4, rot: [0, Math.PI / 4, 0], ao: 0.05 });
  k.box([0, 0.14 + len * 0.5, -w * 0.8], [0.012, len, 0.012], 0.005, p.deep, { ao: 0, mot: 0.04 });
  if (g) g.ell([0, 0.14 + len * 0.3, 0.04], [0.006, len * 0.18, 0.006], p.gem || 0xffffff, { seg: 5 });
  if (tier >= 3) k.ell([0, 0.115, 0.04], [0.016, 0.016, 0.014], tier === 4 ? 0x9dfff0 : 0x8c2f36, { seg: 6 });
}

function axe(m: MeshBuilder, k: MeshBuilder, p: Pal, tier: number): void {
  handle(m, -0.2, 0.62, 0.022, p);
  grip(m, p, -0.08, 0.1);
  m.ell([0, -0.21, 0], [0.032, 0.03, 0.032], p.wood, { seg: 8 });
  const hy = 0.54;
  // head: socket, poll, and a curved bit with a bright edge
  k.box([0, hy, 0], [0.06, 0.12, 0.07], 0.02, p.deep, { ao: 0.12 });
  k.box([0, hy + 0.0, -0.075], [0.055, 0.1, 0.08], 0.02, p.deep, { ao: 0.12 });
  k.box([0, hy, 0.085], [0.034, 0.2, 0.11], 0.012, p.head, { rot: [0.0, 0, 0], ao: 0.08, mot: 0.1 });
  k.box([0, hy, 0.15], [0.02, 0.27, 0.04], 0.01, p.edge, { ao: 0, mot: 0.05 });
  k.ell([0, hy + 0.14, 0.13], [0.018, 0.04, 0.045], p.head, { seg: 6 });
  k.ell([0, hy - 0.14, 0.13], [0.018, 0.04, 0.045], p.head, { seg: 6 });
  for (const y of [-0.045, 0.045])
    k.ring([0, hy + y, 0], 0.034, 0.007, tier === 1 ? p.wrap : BRASS, { rot: [Math.PI / 2, 0, 0], seg: 8 });
}

function pick(m: MeshBuilder, k: MeshBuilder, p: Pal, tier: number): void {
  handle(m, -0.2, 0.66, 0.022, p);
  grip(m, p, -0.08, 0.1);
  m.ell([0, -0.21, 0], [0.032, 0.03, 0.032], p.wood, { seg: 8 });
  const hy = 0.62;
  k.box([0, hy, 0], [0.075, 0.075, 0.1], 0.02, p.deep, { ao: 0.1 });
  // two curved tines fore and aft
  k.tube(
    [
      [0, hy, 0.04],
      [0, hy + 0.025, 0.17],
      [0, hy - 0.02, 0.29],
      [0, hy - 0.11, 0.36],
    ],
    [0.03, 0.026, 0.018, 0.004],
    p.head,
    { seg: 6, mot: 0.12 },
  );
  k.tube(
    [
      [0, hy, -0.04],
      [0, hy + 0.025, -0.17],
      [0, hy - 0.02, -0.29],
      [0, hy - 0.11, -0.36],
    ],
    [0.03, 0.026, 0.018, 0.004],
    p.head,
    { seg: 6, mot: 0.12 },
  );
  k.ring([0, hy - 0.05, 0], 0.036, 0.007, tier === 1 ? p.wrap : BRASS, { rot: [Math.PI / 2, 0, 0], seg: 8 });
}

function spade(m: MeshBuilder, k: MeshBuilder, p: Pal): void {
  handle(m, -0.1, 0.78, 0.021, p);
  grip(m, p, 0.62, 0.78);
  // T-grip
  m.limb([-0.08, 0.84, 0], [0.08, 0.84, 0], 0.02, 0.02, p.wood, { seg: 7 });
  k.ell([0, -0.17, 0.0], [0.09, 0.14, 0.014], p.head, { seg: 10, mot: 0.12 });
  k.box([0, -0.07, 0], [0.12, 0.09, 0.034], 0.012, p.deep, { ao: 0.1 });
  k.ell([0, -0.3, 0.0], [0.045, 0.05, 0.012], p.edge, { seg: 8, ao: 0, mot: 0.05 });
  k.box([0, -0.01, 0], [0.05, 0.1, 0.052], 0.016, BRASS_DK, { ao: 0.1 });
}

function rod(m: MeshBuilder, k: MeshBuilder, p: Pal): void {
  m.limb([0, -0.14, 0], [0, 0.13, 0], 0.026, 0.024, 0x5b3a25, { seg: 8 });
  grip(m, p, -0.1, 0.1);
  // tapering cane, slightly sprung
  m.tube(
    [
      [0, 0.13, 0],
      [0, 0.6, 0.02],
      [0, 1.05, 0.08],
      [0, 1.4, 0.19],
    ],
    [0.017, 0.013, 0.009, 0.004],
    0xa77b45,
    { seg: 6, mot: 0.12 },
  );
  // reel and line guides
  k.cyl([0.0, 0.0, 0.048], 0.034, 0.034, 0.036, BRASS, { rot: [0, 0, Math.PI / 2], seg: 12 });
  k.limb([0.0, 0.0, 0.048], [0.04, 0.0, 0.08], 0.006, 0.006, BRASS_DK, { seg: 5 });
  for (const [y, z] of [
    [0.45, 0.014],
    [0.85, 0.055],
    [1.2, 0.13],
  ] as const)
    k.ring([0, y, z + 0.012], 0.012, 0.0035, BRASS, { seg: 8 });
  k.ell([0, 1.4, 0.19], [0.009, 0.009, 0.009], 0xd9d2c4, { seg: 5 });
}

function bow(m: MeshBuilder, k: MeshBuilder, p: Pal): void {
  // riser wrapped at the grip, two recurved limbs and a thin string behind
  m.limb([0, -0.12, 0], [0, 0.12, 0], 0.03, 0.03, 0x5b3a25, { seg: 8 });
  grip(m, p, -0.09, 0.09);
  const up: [number, number, number][] = [
    [0, 0.12, 0],
    [0, 0.31, 0.022],
    [0, 0.49, -0.005],
    [0, 0.727, -0.138],
    [0, 0.86, -0.162],
  ];
  const dn: [number, number, number][] = up.map((v) => [0, -v[1], v[2]]);
  const r = [0.026, 0.022, 0.018, 0.013, 0.008];
  m.tube(up, r, p.wood === 0x8a5e34 ? 0x9a6b3c : 0x7a5230, { seg: 6, mot: 0.1 });
  m.tube(dn, r, p.wood === 0x8a5e34 ? 0x9a6b3c : 0x7a5230, { seg: 6, mot: 0.1 });
  for (const d of [-1, 1]) {
    k.ell([0, d * 0.86, -0.162], [0.014, 0.023, 0.014], BRASS, { seg: 7 });
    k.limb([0, d * 0.728, -0.138], [0, d * 0.86, -0.162], 0.014, 0.009, 0xffc86b, { seg: 7 });
    k.ell([0, d * 0.14, 0.004], [0.031, 0.025, 0.033], 0xdfaa48, { seg: 7 });
  }
}

function bucket(m: MeshBuilder, k: MeshBuilder): void {
  m.lathe(
    [0, -0.2, 0],
    [
      [0.001, 0],
      [0.11, 0],
      [0.14, 0.02],
      [0.17, 0.2],
      [0.158, 0.205],
      [0.15, 0.04],
      [0.001, 0.03],
    ],
    0x8a5e34,
    { seg: 14 },
  );
  k.ring([0, -0.07, 0], 0.158, 0.008, 0x6e7378, { rot: [Math.PI / 2, 0, 0], seg: 14 });
  k.ring([0, 0.06, 0], 0.168, 0.008, 0x6e7378, { rot: [Math.PI / 2, 0, 0], seg: 14 });
  k.ring([0, 0.05, 0], 0.17, 0.008, 0x8d949a, { rot: [0, 0, 0], seg: 14 });
}

export function toolGeo(spec: ToolSpec): ToolGeo {
  const hit = cache.get(spec.key);
  if (hit) return hit;
  const p = pal(spec.tier);
  const m = new MeshBuilder();
  const k = new MeshBuilder();
  const g = spec.tier === 4 && spec.kind === 'sword' ? new MeshBuilder() : null;
  let reach = 0.8;
  switch (spec.kind) {
    case 'sword':
      sword(m, k, g, p, spec.tier);
      reach = 0.9;
      break;
    case 'axe':
      axe(m, k, p, spec.tier);
      reach = 0.7;
      break;
    case 'pick':
      pick(m, k, p, spec.tier);
      reach = 0.8;
      break;
    case 'spade':
      spade(m, k, p);
      reach = 0.9;
      break;
    case 'rod':
      rod(m, k, p);
      reach = 1.4;
      break;
    case 'bow':
      bow(m, k, p);
      reach = 0.95;
      break;
    default:
      bucket(m, k);
      reach = 0.3;
  }
  if (spec.tier >= 2 && spec.kind !== 'bow' && spec.kind !== 'rod' && spec.kind !== 'bucket') {
    // a touch of verdigris/wear on the working edges would be noise; keep the palette clean
    void mix;
  }
  const out: ToolGeo = {
    matte: m.build(`tool.${spec.key}.matte`),
    metal: k.build(`tool.${spec.key}.metal`),
    glow: g ? g.build(`tool.${spec.key}.glow`) : null,
    tris: m.tris + k.tris + (g?.tris ?? 0),
    reach,
  };
  if (cache.size < 40) cache.set(spec.key, out);
  return out;
}

/**
 * Mount orientation of each tool in the right hand (relative to the forearm frame; see rig notes in biped.ts).
 * Returns [rx, ry, rz] and the grip offset along the forearm.
 */
export const MOUNT: Record<ToolKind, [number, number, number]> = {
  sword: [1.25, 0, 0],
  axe: [1.15, 0, 0],
  pick: [1.15, 0, 0],
  spade: [1.45, 0, 0],
  rod: [0.95, 0, 0],
  bow: [1.5, 0, 0],
  bucket: [1.5708, 0, 0],
};
