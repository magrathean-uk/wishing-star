// Coverage, bounds, budget and determinism checks for makeHouse. Pure data in, report out (no DOM, no GL).
import * as THREE from 'three';
import { content } from '../src/data/content.ts';
import { HOUSE_TYPES, makeHouse } from '../src/game/three/houses.ts';
import { DOOR_DX } from '../src/game/three/houses/common.ts';

export interface HouseCase {
  id: string;
  w: number;
  h: number;
  /** what the save has changed about it: the lit mine, the open hall or the shards on its gate */
  detail?: string;
}
export interface HouseReport {
  id: string;
  variant: number;
  winter: boolean;
  tris: number;
  meshes: number;
  ms: number;
  size: [number, number, number];
  over: number;
}

const houseCase = (id: string, detail?: string): HouseCase => {
  const { w = 1, h = 1 } = content.objects[id]!;
  return { id, w, h, detail };
};
/** Every id this module owns, with the footprint the rules give it. */
export const HOUSE_CASES: readonly HouseCase[] = HOUSE_TYPES.map((id) => houseCase(id));
/** The states of the two entrances that a save can change. */
export const HOUSE_STATES: readonly HouseCase[] = [
  houseCase('mine_mouth', 'lit'),
  houseCase('hall_gate', 'open'),
  ...[0, 1, 2, 3, 4, 5, 6].map((shards) => houseCase('hall_gate', String(shards))),
];
export const NOT_OURS: readonly string[] = [
  'oak',
  'pine',
  'slide',
  'swing_set',
  'well',
  'bush',
  'fence',
  'great_tree',
  'nope',
  '',
];

export const MAX_TRIS = 18000;
/** how far (world units) anything may poke past the footprint rectangle */
export const FOOT_TOL = 0.06;

function fingerprint(g: THREE.Group): string {
  let h = 2166136261;
  let n = 0;
  g.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const a = m.geometry.getAttribute('position');
    const c = m.geometry.getAttribute('color');
    for (let i = 0; i < a.array.length; i += 7) h = Math.imul(h ^ Math.round((a.array[i] as number) * 1000), 16777619);
    for (let i = 0; i < c.array.length; i += 11) h = Math.imul(h ^ Math.round((c.array[i] as number) * 1000), 16777619);
    n += a.count;
  });
  return `${h >>> 0}:${n}`;
}

export interface FaceIssues {
  /** visible z-fight pairs: co-planar, overlapping, facing the same way, shaded differently */
  same: number;
  /** same-way pairs below SAME_MIN: specks where butted boxes share a flush face, reported not failed */
  minor: number;
  /** the same, facing opposite ways (the reversed twin a DoubleSide material never needs) */
  reversed: number;
  /** triangles wholly covered by earlier co-planar triangles: duplicates, or a quad cut on the other diagonal */
  dup: number;
  /** triangles whose winding disagrees with their stored vertex normals (lit from the wrong side) */
  winding: number;
  /** a few triangle index pairs for the message */
  samples: string[];
}
/** co-planar tolerance (world units) */
export const PLANE_TOL = 0.0015;
/** least overlap area (world units squared) worth reporting as a visible fight: about a 4.5 cm square */
export const OVERLAP_MIN = 2e-3;
/** same-way overlap that fails the check; smaller flush joints between butted boxes are only counted in `minor` */
export const SAME_MIN = 0.02;
/** share of a triangle that earlier like-sized co-planar triangles cover before it counts as redundant (a quad cut on the other diagonal is covered 100%, half by each triangle) */
export const COVER_MIN = 0.97;
/** linear colour difference below which a z-fight cannot be seen */
export const COLOR_TOL = 0.02;
/** how far off the surface the visibility probe starts */
const PROBE = 0.004;

/** the intersection of two counter-clockwise convex polygons (Sutherland-Hodgman) */
function clipPoly(a: number[][], b: number[][]): number[][] {
  let out = a;
  for (let i = 0; i < b.length && out.length; i++) {
    const p = b[i];
    const q = b[(i + 1) % b.length];
    const side = (r: number[]) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
    const inp = out;
    out = [];
    for (let j = 0; j < inp.length; j++) {
      const c = inp[j];
      const d = inp[(j + 1) % inp.length];
      const sc = side(c);
      const sd = side(d);
      if (sc >= 0) out.push(c);
      if (sc >= 0 !== sd >= 0) {
        const t = sc / (sc - sd);
        out.push([c[0] + (d[0] - c[0]) * t, c[1] + (d[1] - c[1]) * t]);
      }
    }
  }
  return out;
}

interface Tri {
  i: number;
  p: THREE.Vector3[];
  c: number[][];
  /** unit normal with its sign folded so reversed twins share a bucket */
  n: THREE.Vector3;
  d: number;
  area: number;
  /** +1 when the winding faces along n, -1 when it faces against it */
  s: number;
}

/**
 * Z-fighting and lighting audit of one mesh, in world space. Triangles are bucketed by plane normal (sign folded),
 * swept by plane offset, then tested for real 2D overlap, so shared edges, split quads and faces that merely lie in
 * one plane never count. A pair is reported only when a camera could see it (open air above or below the overlap, as
 * DoubleSide draws both faces) and the two shade differently there; a triangle is reported as redundant when earlier
 * co-planar ones cover it, whichever diagonal the quad was cut on.
 */
export function faceIssues(m: THREE.Mesh, keep = 3): FaceIssues {
  const out: FaceIssues = { same: 0, minor: 0, reversed: 0, dup: 0, winding: 0, samples: [] };
  const geo = m.geometry;
  const pos = geo.getAttribute('position');
  const nor = geo.getAttribute('normal');
  const col = geo.getAttribute('color');
  const idx = geo.index;
  if (!idx || !nor || !col) return out;
  const nmat = new THREE.Matrix3().getNormalMatrix(m.matrixWorld);
  const v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const e1 = new THREE.Vector3();
  const e2 = new THREE.Vector3();
  const sn = new THREE.Vector3();
  const tn = new THREE.Vector3();
  const tris: Tri[] = [];
  for (let t = 0; t < idx.count; t += 3) {
    const ids = [idx.array[t] as number, idx.array[t + 1] as number, idx.array[t + 2] as number];
    for (let j = 0; j < 3; j++) v[j].fromBufferAttribute(pos, ids[j]).applyMatrix4(m.matrixWorld);
    const n = new THREE.Vector3().crossVectors(e1.subVectors(v[1], v[0]), e2.subVectors(v[2], v[0]));
    const len = n.length();
    if (len < 1e-9) continue;
    n.divideScalar(len);
    sn.set(0, 0, 0);
    for (const id of ids) sn.add(tn.fromBufferAttribute(nor, id));
    sn.applyMatrix3(nmat);
    if (sn.dot(n) < 0) {
      out.winding++;
      if (out.samples.length < keep)
        out.samples.push(`wound #${t / 3} at (${v[0].toArray().map((q) => q.toFixed(2))})`);
    }
    const lead = Math.abs(n.x) > 1e-4 ? n.x : Math.abs(n.y) > 1e-4 ? n.y : n.z;
    const s = lead < 0 ? -1 : 1;
    n.multiplyScalar(s);
    tris.push({
      i: t / 3,
      p: v.map((q) => q.clone()),
      c: ids.map((id) => [col.getX(id), col.getY(id), col.getZ(id)]),
      n,
      d: n.dot(v[0]),
      area: len / 2,
      s,
    });
  }
  const soup = new Float64Array(tris.length * 9);
  tris.forEach((t, k) => {
    for (let j = 0; j < 3; j++) t.p[j].toArray(soup, k * 9 + j * 3);
  });
  // Can a camera far out along dir see the point just off the surface? DoubleSide draws back faces too: any hit occludes.
  const exposed = (o: THREE.Vector3, dir: THREE.Vector3): boolean => {
    const ox = o.x + dir.x * PROBE;
    const oy = o.y + dir.y * PROBE;
    const oz = o.z + dir.z * PROBE;
    for (let k = 0; k < tris.length; k++) {
      const b = k * 9;
      const ax = soup[b + 3] - soup[b];
      const ay = soup[b + 4] - soup[b + 1];
      const az = soup[b + 5] - soup[b + 2];
      const bx = soup[b + 6] - soup[b];
      const by = soup[b + 7] - soup[b + 1];
      const bz = soup[b + 8] - soup[b + 2];
      const hx = dir.y * bz - dir.z * by;
      const hy = dir.z * bx - dir.x * bz;
      const hz = dir.x * by - dir.y * bx;
      const det = ax * hx + ay * hy + az * hz;
      if (Math.abs(det) < 1e-12) continue;
      const sx = ox - soup[b];
      const sy = oy - soup[b + 1];
      const sz = oz - soup[b + 2];
      const uu = (sx * hx + sy * hy + sz * hz) / det;
      if (uu < 0 || uu > 1) continue;
      const qx = sy * az - sz * ay;
      const qy = sz * ax - sx * az;
      const qz = sx * ay - sy * ax;
      const vv = (dir.x * qx + dir.y * qy + dir.z * qz) / det;
      if (vv < 0 || uu + vv > 1) continue;
      if ((bx * qx + by * qy + bz * qz) / det > 0) return false;
    }
    return true;
  };
  const shade = (t: Tri, q: THREE.Vector3): number[] => {
    const a = e1.subVectors(t.p[1], t.p[0]);
    const b = e2.subVectors(t.p[2], t.p[0]);
    const r = tn.subVectors(q, t.p[0]);
    const aa = a.dot(a);
    const ab = a.dot(b);
    const bb = b.dot(b);
    const ra = r.dot(a);
    const rb = r.dot(b);
    const den = aa * bb - ab * ab;
    const y = (bb * ra - ab * rb) / den;
    const z = (aa * rb - ab * ra) / den;
    return [0, 1, 2].map((k) => (1 - y - z) * t.c[0][k] + y * t.c[1][k] + z * t.c[2][k]);
  };
  const buckets = new Map<string, Tri[]>();
  for (const t of tris) {
    const key = `${Math.round(t.n.x * 200)},${Math.round(t.n.y * 200)},${Math.round(t.n.z * 200)}`;
    let b = buckets.get(key);
    if (!b) buckets.set(key, (b = []));
    b.push(t);
  }
  const covered = new Map<Tri, number>();
  const note = (msg: string) => {
    if (out.samples.length < keep) out.samples.push(msg);
  };
  for (const b of buckets.values()) {
    if (b.length < 2) continue;
    b.sort((x, y) => x.d - y.d);
    for (let i = 0; i < b.length; i++)
      for (let j = i + 1; j < b.length && b[j].d - b[i].d < PLANE_TOL; j++) {
        const A = b[i];
        const B = b[j];
        if (A.n.dot(B.n) < 0.9999) continue;
        const u = Math.abs(A.n.x) < 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
        u.cross(A.n).normalize();
        const w = new THREE.Vector3().crossVectors(A.n, u);
        const flat = (t: Tri) => {
          const q = t.p.map((r) => [r.dot(u), r.dot(w)]);
          const a2 = (q[1][0] - q[0][0]) * (q[2][1] - q[0][1]) - (q[1][1] - q[0][1]) * (q[2][0] - q[0][0]);
          return a2 < 0 ? [q[0], q[2], q[1]] : q;
        };
        const poly = clipPoly(flat(A), flat(B));
        let a2 = 0;
        let cx = 0;
        let cy = 0;
        for (let k = 0; k < poly.length; k++) {
          const c = poly[k];
          const d = poly[(k + 1) % poly.length];
          const cr = c[0] * d[1] - d[0] * c[1];
          a2 += cr;
          cx += (c[0] + d[0]) * cr;
          cy += (c[1] + d[1]) * cr;
        }
        const ov = Math.abs(a2) / 2;
        if (ov < 1e-5) continue;
        // buried in or between solids (back to back faces of touching boxes, trim on a wall): never seen
        const mid = u
          .clone()
          .multiplyScalar(cx / (3 * a2))
          .addScaledVector(w, cy / (3 * a2))
          .addScaledVector(A.n, (A.d + B.d) / 2);
        if (!exposed(mid, A.n) && !exposed(mid, A.n.clone().negate())) continue;
        const sameWay = A.s === B.s;
        const ca = shade(A, mid);
        const cb = shade(B, mid);
        if (
          ov >= OVERLAP_MIN &&
          Math.max(Math.abs(ca[0] - cb[0]), Math.abs(ca[1] - cb[1]), Math.abs(ca[2] - cb[2])) > COLOR_TOL
        ) {
          if (sameWay && ov < SAME_MIN) out.minor++;
          else {
            if (sameWay) out.same++;
            else out.reversed++;
            note(
              `${sameWay ? 'same' : 'reversed'} #${A.i}/#${B.i} at (${mid.toArray().map((q) => q.toFixed(2))}) ov ${ov.toFixed(4)}`,
            );
          }
        }
        // B comes later in the mesh than A (ties by index): A's share of B counts towards B being redundant
        const [lo, hi] = A.i < B.i ? [A, B] : [B, A];
        // only a twin of like size, covering a good part of it, counts: a small face lying flush on a big one is trim, not a duplicate
        if (lo.area <= 2 * hi.area && hi.area <= 2 * lo.area && ov >= 0.4 * hi.area)
          covered.set(hi, (covered.get(hi) ?? 0) + ov);
      }
  }
  for (const [t, c] of covered)
    if (c >= COVER_MIN * t.area) {
      out.dup++;
      note(`dup #${t.i} at (${t.p[0].toArray().map((q) => q.toFixed(2))})`);
    }
  return out;
}

/** Synthetic meshes the audit must judge correctly, so a detector that goes blind cannot pass the houses silently. */
function auditSelfTest(): string[] {
  const bad: string[] = [];
  type Q = [number[], number[], number[], number[], number[]];
  const mesh = (quads: Q[], diag: number[] = []): THREE.Mesh => {
    const pos: number[] = [];
    const nor: number[] = [];
    const col: number[] = [];
    const idx: number[] = [];
    quads.forEach(([a, b, c, d, rgb], qi) => {
      const base = pos.length / 3;
      const n = new THREE.Vector3()
        .crossVectors(
          new THREE.Vector3(...b).sub(new THREE.Vector3(...a)),
          new THREE.Vector3(...d).sub(new THREE.Vector3(...a)),
        )
        .normalize();
      for (const p of [a, b, c, d]) {
        pos.push(...p);
        nor.push(n.x, n.y, n.z);
        col.push(...rgb);
      }
      idx.push(
        ...(diag[qi]
          ? [base + 1, base + 2, base + 3, base + 1, base + 3, base]
          : [base, base + 1, base + 2, base, base + 2, base + 3]),
      );
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    const m = new THREE.Mesh(g);
    m.updateMatrixWorld(true);
    return m;
  };
  const red = [1, 0, 0];
  const white = [1, 1, 1];
  // a 1 m sheet, facing +y
  const sheet = (rgb: number[], rev = false): Q => {
    const q: Q = [[0, 0, 0], [1, 0, 0], [1, 0, -1], [0, 0, -1], rgb];
    return rev ? [q[3], q[2], q[1], q[0], rgb] : q;
  };
  const expect = (name: string, m: THREE.Mesh, want: Partial<FaceIssues>) => {
    const got = faceIssues(m);
    for (const k of ['same', 'reversed', 'dup', 'winding'] as const)
      if (got[k] !== (want[k] ?? 0)) bad.push(`audit self-test "${name}": ${k} ${got[k]}, wanted ${want[k] ?? 0}`);
  };
  expect('one sheet', mesh([sheet(red)]), {});
  expect('reversed twin, other diagonal, other colour', mesh([sheet(red), sheet(white, true)]), {
    reversed: 4,
    dup: 2,
  });
  expect('same-way twin, other diagonal', mesh([sheet(red), sheet(white)], [0, 1]), { same: 4, dup: 2 });
  expect('same-way twin, same colour', mesh([sheet(red), sheet(red)]), { dup: 2 });
  const strip: Q = [[0, 0, 0], [0.25, 0, 0], [0.25, 0, -1], [0, 0, -1], white];
  expect('narrow trim lying flush on a sheet', mesh([sheet(red), strip]), { same: 3 });
  const tile = (x: number, rgb: number[]): Q => [[x, 0, 0], [x + 1, 0, 0], [x + 1, 0, -1], [x, 0, -1], rgb];
  expect('abutting sheets', mesh([tile(0, red), tile(1, white)]), {});
  // solids touching face to face are buried contact, not a fight; apart or open to the air they would be
  const cube = (x0: number, rgb: number[]): Q[] => {
    const out: Q[] = [];
    for (const [ax, sg] of [
      [0, 1],
      [0, -1],
      [1, 1],
      [1, -1],
      [2, 1],
      [2, -1],
    ] as const) {
      const n = [0, 0, 0];
      n[ax] = sg;
      const ua = (ax + 1) % 3;
      const va = (ax + 2) % 3;
      const at = (u: number, v: number): number[] => {
        const p = [0, 0, 0];
        p[ax] = sg > 0 ? 1 : 0;
        p[ua] = u;
        p[va] = v;
        p[0] += x0;
        return p;
      };
      out.push([at(0, 0), at(1, 0), at(1, 1), at(0, 1), rgb]);
    }
    return out;
  };
  expect('two touching solids', mesh([...cube(0, red), ...cube(1, white)]), {});
  return bad;
}

/** Throws with a readable list of problems, or returns one report row per id/variant/winter. `reduced` checks the
 * lighter recipe that every computer draws in the distance. The limits are the same for both. */
export function checkHouses(cases: readonly HouseCase[] = HOUSE_CASES, reduced = false): HouseReport[] {
  const problems: string[] = auditSelfTest();
  const rows: HouseReport[] = [];
  const mats = new Set<THREE.Material>();
  for (const id of NOT_OURS) if (makeHouse(id, 3, 3, 0, false) !== null) problems.push(`${id}: expected null`);
  for (const cs of cases) {
    const make = (variant: number, winter: boolean) =>
      makeHouse(cs.id, cs.w, cs.h, variant, winter, cs.detail, reduced);
    for (let variant = 0; variant < 3; variant++)
      for (const winter of [false, true]) {
        const tag = `${cs.id}${cs.detail ? ` ${cs.detail}` : ''} v${variant}${winter ? ' winter' : ''}${reduced ? ' reduced' : ''}`;
        const t0 = performance.now();
        const g = make(variant, winter);
        const ms = performance.now() - t0;
        if (!g) {
          problems.push(`${tag}: null`);
          continue;
        }
        if (g.position.lengthSq() !== 0 || g.rotation.x !== 0 || g.scale.x !== 1)
          problems.push(`${tag}: group not at identity`);
        let tris = 0;
        let meshes = 0;
        g.updateMatrixWorld(true);
        g.traverse((o) => {
          const m = o as THREE.Mesh;
          if (o === g) return;
          if (!m.isMesh) {
            problems.push(`${tag}: non-mesh child ${o.type}`);
            return;
          }
          meshes++;
          const mat = m.material as THREE.Material;
          if (Array.isArray(m.material)) problems.push(`${tag}: multi material`);
          if (!(mat instanceof THREE.MeshStandardMaterial) && !(mat instanceof THREE.MeshBasicMaterial))
            problems.push(`${tag}: bad material ${mat.type}`);
          if (mat.transparent || mat.alphaTest > 0) problems.push(`${tag}: transparent material`);
          if ((mat as THREE.MeshStandardMaterial).map) problems.push(`${tag}: material map`);
          mats.add(mat);
          const fi = faceIssues(m);
          if (fi.same + fi.reversed + fi.dup + fi.winding > 0)
            problems.push(
              `${tag}: ${fi.same} same-way and ${fi.reversed} reversed z-fighting pairs, ${fi.dup} redundant triangles, ${fi.winding} wound against their normals; ${fi.samples.join('; ')}`,
            );
          if (m.scale.x < 0 || m.scale.y < 0 || m.scale.z < 0) problems.push(`${tag}: negative scale`);
          const geo = m.geometry;
          const pos = geo.getAttribute('position');
          const nor = geo.getAttribute('normal');
          const col = geo.getAttribute('color');
          if (!nor || !col) problems.push(`${tag}: missing normal/color`);
          for (let i = 0; i < pos.array.length; i++)
            if (!Number.isFinite(pos.array[i] as number)) {
              problems.push(`${tag}: non-finite position`);
              break;
            }
          for (let i = 0; i < col.array.length; i++)
            if (!Number.isFinite(col.array[i] as number)) {
              problems.push(`${tag}: non-finite colour`);
              break;
            }
          const idx = geo.index;
          if (!idx) problems.push(`${tag}: not indexed`);
          else {
            for (let i = 0; i < idx.count; i++)
              if ((idx.array[i] as number) >= pos.count) {
                problems.push(`${tag}: index out of range`);
                break;
              }
            tris += idx.count / 3;
          }
        });
        if (meshes === 0 || meshes > 3) problems.push(`${tag}: ${meshes} meshes`);
        if (tris > MAX_TRIS) problems.push(`${tag}: ${tris} triangles over budget`);
        const bb = new THREE.Box3().setFromObject(g);
        const sz = bb.getSize(new THREE.Vector3());
        const over = Math.max(-bb.min.x - cs.w / 2, bb.max.x - cs.w / 2, -bb.min.z - cs.h / 2, bb.max.z - cs.h / 2);
        if (over > FOOT_TOL)
          problems.push(
            `${tag}: pokes ${over.toFixed(2)} past the ${cs.w}x${cs.h} footprint (x ${bb.min.x.toFixed(2)}..${bb.max.x.toFixed(2)}, z ${bb.min.z.toFixed(2)}..${bb.max.z.toFixed(2)})`,
          );
        if (bb.min.y < -0.02) problems.push(`${tag}: below the floor (${bb.min.y.toFixed(2)})`);
        if (bb.min.y > 0.05) problems.push(`${tag}: floating (${bb.min.y.toFixed(2)})`);
        if (sz.y < 1.5 || sz.y > 8.5) problems.push(`${tag}: odd height ${sz.y.toFixed(2)}`);
        if (cs.id in DOOR_DX && cs.w - 1 < DOOR_DX[cs.id]) problems.push(`${tag}: door offset outside footprint`);
        if (variant === 0 && !winter) {
          const again = make(0, false);
          if (!again || fingerprint(again) !== fingerprint(g)) problems.push(`${tag}: not deterministic`);
        }
        if (variant === 1 && make(4, winter) === null) problems.push(`${tag}: variant 4 should wrap`);
        rows.push({ id: cs.id, variant, winter, tris, meshes, ms, size: [sz.x, sz.y, sz.z], over });
      }
  }
  if (mats.size > 3) problems.push(`more than 3 shared materials in use (${mats.size})`);
  if (problems.length) throw new Error(`house checks failed:\n${problems.join('\n')}`);
  return rows;
}
