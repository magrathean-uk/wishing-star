// The map owns every passage, including the two-cell stair landings.
// Dress its impassable cliffs. The only parts on a path are floor details.
import * as T from 'three';
import { hash2 } from '../../core/cond.ts';
import { Fire } from './fire.ts';
import { granite } from './stone.ts';
import { runner, star } from './decoration.ts';
import type { Land } from './land.ts';
import type { LightPoint } from './lighting.ts';
import { bake, Sculpture, vary } from './sculpt.ts';
import { RoomWork } from './streaming.ts';

const joist = 0x6e422d,
  heartwood = 0xa77349,
  pitch = 0x35252a,
  iron = 0x37404b,
  bronze = 0xbe8340,
  brass = 0xf5c263;
const sides = [-1, 1];
const palettes: Record<string, number[]> = {
  mine1: [0x584343, 0x806457, 0xe3a85f, 0xffbd65],
  mine2: [0x294143, 0x41655d, 0x63dadf, 0x43e7ff],
  mine3: [0x39324a, 0x60476a, 0xa98dff, 0xaf79ff],
  cave: [0x284746, 0x457f76, 0x6bf6dc, 0x78f9ef],
  hall: [0x483847, 0x70555a, 0xe0a856, 0xff9541],
};
type Point = [number, number, number];

function lantern(m: Sculpture, lamps: LightPoint[], x: number, y: number, z: number, brightness = 7): void {
  m.post(0x362b27, x, y + 0.16, z, 0.16, 0.06);
  m.post(bronze, x, y - 0.18, z, 0.16, 0.068);
  m.point(iron, x, y + 0.247, z, 0.203, 0.158);
  m.ring(bronze, x, y + 0.337, z, 0.074);
  m.soft(0xffce6a, x, y, z, 0.205, 0.32, 0.205, true);
  for (const a of sides) for (const b of sides) m.post(iron, x + 0.101 * a, y, z + 0.101 * b, 0.018, 0.344);
  lamps.push({ x, y, z: z + 0.1, power: brightness, radius: 2.6, colour: 0xffa540 });
}

function cable(m: Sculpture, a: Point, b: Point, sag: number, r = 0.026): void {
  let start = a;
  for (let j = 1; j <= 8; j++) {
    const f = j / 8;
    const next: Point = [
      a[0] + (b[0] - a[0]) * f,
      a[1] + (b[1] - a[1]) * f - sag * 4 * f * (1 - f),
      a[2] + (b[2] - a[2]) * f,
    ];
    m.between(pitch, start, next, r);
    start = next;
  }
}

function chevron(m: Sculpture, x: number, y: number, z: number, up: boolean): void {
  for (const a of sides)
    m.box(0xffda86, x + a * 0.112, y, z, 0.316, 0.083, 0.056, true).rotation.z = (up ? -1 : 1) * a * 0.694;
}

function timber(m: Sculpture, x: number, z: number, w: number, h: number): void {
  for (const s of sides) {
    const ox = x + (s * w) / 2;
    m.box(joist, ox, h / 2 - 0.12, z, 0.263, h + 0.24, 0.28);
    m.box(heartwood, ox + s * 0.059, h / 2, z + 0.145, 0.053, h, 0.014);
    for (const y of [0.28, h - 0.67, h - 0.14]) {
      m.box(iron, ox, y, z, 0.281, 0.112, 0.306);
      m.post(bronze, ox, y, z + 0.159, 0.034, 0.061).rotation.x = Math.PI / 2;
    }
    m.between(joist, [ox, h - 0.735, z], [ox - s * 0.58, h, z], 0.185, true);
    m.box(pitch, ox, 0.105, z, 0.4, 0.21, 0.36);
  }
  m.box(joist, x, h + 0.082, z, w + 0.74, 0.282, 0.378);
  m.box(heartwood, x, h + 0.16, z + 0.19, w + 0.71, 0.031, 0.024);
  for (const s of sides) m.box(iron, x + s * (w / 2 + 0.102), h + 0.082, z, 0.133, 0.31, 0.41);
}

function stairs(m: Sculpture, lamps: LightPoint[], x: number, z: number, level: number): void {
  const outside = level === 1;
  timber(m, x, z + 0.35, 2.5, 2.98);
  m.arch(pitch, x, 0, z + 0.103, 2.44, 3.36, 0.207);
  m.arch(outside ? 0xe7bd77 : 0x20182a, x, 0, z + 0.235, 2.18, 2.95, 0.066, outside);
  for (let i = 0; i < 6; i++) {
    const width = 2.02 - i * 0.096,
      elevation = 0.314 + i * 0.124;
    const py = 0.13 + i * 0.146,
      pz = z + 1.23 - i * 0.156;
    m.box(joist, x, py - 0.125, pz, width, elevation * 0.59, 0.255);
    m.box(i % 2 === 0 ? 0x9d6f50 : 0x83604a, x, py, pz, width + 0.031, 0.084, 0.285);
    m.box(bronze, x, py - 0.01, pz + 0.145, width - 0.036, 0.033, 0.018);
  }
  for (const side of sides) {
    m.between(joist, [x + side * 1.018, 0.758, z + 1.31], [x + side * 0.876, 1.78, z + 0.398], 0.075);
    m.post(iron, x + side * 1.018, 0.377, z + 1.317, 0.061, 0.78);
    m.orb(brass, x + side * 1.018, 0.827, z + 1.317, 0.079);
    const lx = x + side * 1.41;
    m.between(iron, [lx, 2.94, z + 0.41], [lx, 2.46, z + 0.66], 0.024);
    lantern(m, lamps, lx, 2.13, z + 0.66);
    if (!outside) {
      m.box(heartwood, x + side * 0.328, 1.84, z + 0.33, 0.108, 2.009, 0.123);
      for (let i = 0; i < 6 && side === 1; i++)
        m.post(heartwood, x, 1.148 + i * 0.293, z + 0.394, 0.045, 0.769).rotation.z = Math.PI / 2;
    }
  }
  cable(m, [x - 1.8, 3.09, z + 0.53], [x + 1.81, 3.1, z + 0.54], 0.19);
  m.soft(iron, x, 3.11, z + 0.574, 0.787, 0.58, 0.105);
  chevron(m, x, 3.11, z + 0.637, true);
  if (outside) lamps.push({ x, y: 1.77, z: z + 0.55, radius: 4.5, power: 9, colour: 0xffe8b8 });
}

function cellar(m: Sculpture, lamps: LightPoint[], x: number, z: number): void {
  m.box(pitch, x, 0.028, z, 2.12, 0.055, 1.816);
  for (let j = 0; j < 7; j++) {
    const k = j / 7;
    m.box(vary(0x3b2826, j, j, 0.55), x, 0.075, z + 0.753 - k * 1.773, 1.934, 0.075, 0.246);
    m.box(0x946947, x, 0.117, z + 0.677 - k * 1.775, 1.952, 0.031, 0.048);
  }
  for (const a of sides) {
    const lx = x + a * 1.056;
    for (const b of sides) {
      m.post(joist, lx, 0.5, z + b * 0.893, 0.115, 1.011);
      m.post(iron, lx, 0.914, z + b * 0.893, 0.125, 0.096);
    }
    m.box(joist, lx, 0.134, z, 0.246, 0.189, 2.03);
    m.box(heartwood, lx, 0.926, z, 0.196, 0.146, 2.061);
    cable(m, [lx, 0.714, z - 0.92], [lx, 0.71, z + 0.893], 0.165);
  }
  m.box(joist, x, 0.871, z - 0.896, 2.06, 0.134, 0.134);
  lantern(m, lamps, x - 1.061, 1.255, z - 0.902);
  m.box(0x362724, x, 0.968, z - 0.895, 0.804, 0.603, 0.193);
  chevron(m, x, 0.965, z - 0.769, false);
}

function exit(m: Sculpture, lamps: LightPoint[], x: number, z: number, w: number): void {
  for (let i = 0; i < 5; i++) m.box(joist, x, 0.032 - i * 0.071, z - 0.52 + i * 0.352, w + 0.22, 0.145, 0.334);
  for (const s of sides) {
    const lx = x + s * (w * 0.5 + 0.17);
    m.post(joist, lx, 0.44, z - 0.32, 0.125, 1.081);
    m.post(iron, lx, 0.896, z - 0.32, 0.143, 0.14);
    lantern(m, lamps, lx, 1.185, z - 0.32, 4);
    for (const f of [0, 1])
      m.box(0xffcb65, x + s * 0.119, 0.117, z - 0.311 - f * 0.306, 0.343, 0.027, 0.091, true).rotation.y = s * 0.617;
  }
}

const hallPitch = 3.5;
const hallLampHeight = 1.53;

// The row of lamps lights the masonry and banners even outside the small
// pool of moving lights. Bake this once into the existing glow attribute.
function lampWash(geo: T.BufferGeometry): void {
  const p = geo.getAttribute('position');
  const glow = geo.getAttribute('glow');
  for (let i = 0; i < p.count; i++) {
    if (p.getZ(i) > 1.36 || p.getZ(i) < 0.72) continue;
    const col = Math.round(p.getX(i) / hallPitch);
    if (col < 1 || col === 4 || col > 7) continue;
    const dx = p.getX(i) - col * hallPitch;
    const dy = p.getY(i) - hallLampHeight;
    const dz = p.getZ(i) - 1.43;
    const wash = 0.16 * Math.max(0, 1 - (dx * dx + 0.92 * dy * dy + dz * dz) / 2.25) ** 3;
    glow.setXYZ(i, glow.getX(i) + wash, glow.getY(i) + wash * 0.37, glow.getZ(i) + wash * 0.075);
  }
}

function throneRoom(m: Sculpture, stone: Sculpture, lights: LightPoint[], fire: Fire): void {
  const carpet = runner(17.18, 3.36, 0x892131);
  carpet.rotation.y = Math.PI / 2;
  carpet.position.set(14, 0, 9.92);
  m.add(carpet);
  for (let i = 0; i < 8; i++) {
    const medallion = star(0xecac5e, 0.35, 6);
    medallion.rotation.x = -Math.PI / 2;
    medallion.position.set(14, 0.057, 2.615 + i * 2.09);
    m.add(medallion);
  }
  for (let j = 0; j < 10; j++)
    for (let i = 0; i < 17; i++)
      stone.box(
        vary(0x59484d, i, j, 0.29),
        i * 1.37 + (j % 2) * 0.684 + 2.65,
        0.258 + j * 0.492,
        0.306,
        1.35,
        0.474,
        1.264,
      );
  for (let i = 0; i <= 6; i++) {
    const x = (i + 1) * hallPitch;
    for (let j = 0; j < 6; j++) stone.box(0x784e3c, x, 0.395 + j * 0.85, 0.969, 0.892, 0.845, 0.433);
    for (const y of [1.93, 4.57, 4.9]) stone.box(0xa57f57, x, y, 0.977, 1.077, 0.163, 0.601);
    if (i === 3) continue;
    const banner = i % 2 ? 0x8f1a2a : 0x3e3057;
    m.box(banner, x, 3.467, 1.241, 1.162, 1.69, 0.1);
    m.box(banner, x, 2.155, 1.241, 1.162, 0.934, 0.1);
    m.box(banner, x, 1.724, 1.242, 0.812, 0.812, 0.097).rotation.z = Math.PI / 4;
    for (const s of sides) m.box(brass, x + s * 0.532, 3, 1.311, 0.042, 2.63, 0.018);
    m.post(bronze, x, 4.311, 1.32, 0.068, 1.61).rotation.z = Math.PI / 2;
    const sun = star(brass, 0.386, 5, true);
    sun.position.set(x, 3.24, 1.334);
    m.add(sun);
    lantern(m, lights, x, hallLampHeight, 1.52, 4.72);
  }
  for (const sign of sides)
    for (let i = 0; i < 5; i++) {
      const x = 14 + sign * 12.59,
        z = 3.29 + i * 3.09;
      stone.post(0x654e44, x, 0.65, z, 0.44, 1.33);
      for (const h of [0.235, 1.174, 1.47]) stone.post(0xc69860, x, h, z, 0.537, 0.166);
      m.curve(iron, x, 1.521, z, [0, 0, 0.291, 0, 0.566, 0.435, 0.481, 0.435, 0.164, 0.14, 0, 0.14]);
      const light = { x, y: 2.37, z, power: 11, radius: 3.33, colour: 0xff7126 };
      lights.push(light);
      fire.add(x, 1.884, z, 1.52, light);
      m.orb(0xe35319, x, 1.894, z, 0.482, 0.097, 0.482, true);
    }
}

function cluster(m: Sculpture, x: number, y: number, z: number, c: number, base: number): void {
  for (let k = 0; k < 4; k++) {
    const f = 1.61 * k,
      h = k === 0 ? 0.97 : 0.32 + 0.49 * hash2((x * 10) | 0, k, 2);
    const r = h * 0.181;
    const shard = m.curve(
      k === 0 ? c : base,
      x + Math.cos(f) * 0.204,
      y - 0.108,
      z + Math.sin(f) * 0.15,
      [0, 0, r, 0, r, h * 0.677, 0, h],
      5,
      k === 0,
    );
    shard.rotation.z = -Math.cos(f) * 0.7;
    shard.rotation.x = Math.sin(f) * 0.497;
  }
}

function* cliffs(land: Land, rock: Sculpture, glass: Sculpture, l: LightPoint[]) {
  const a = land.area,
    id = a.id;
  const [dark, middle, pale, lit] = palettes[id]!;
  const grotto = id === 'cave';
  const royal = id === 'hall';
  const level = id === 'mine1' ? 1 : id === 'mine2' ? 2 : 3;
  for (let j = -4; j < a.h + 3; j++) {
    for (let i = -5; i < a.w + 4; i++) {
      const cell = land.tile(i, j);
      if (cell !== 'v' && cell !== 'r') continue;
      const x = i + 0.49,
        z = j + 0.51;
      const front = land.tile(i, j + 1),
        back = land.tile(i, j - 1);
      const high = 'te'.includes(front);
      const sill = 'te'.includes(back);
      const edge = high || sill || 'te'.includes(land.tile(i - 1, j)) || 'te'.includes(land.tile(i + 1, j));
      const r = hash2(i, j, 4);
      const border = cell === 'v';
      const gap = a.doors.some((d) => Math.abs(d.x - i) < 2 && Math.abs(d.y - j) <= 2);
      const outside = Math.max(-i, -j, i - a.w + 1, j - a.h + 1, 0);
      const h = gap ? 0.74 : high ? 2.13 + 1.38 * r : sill ? 0.67 + 0.66 * r : 1.11 + 1.37 * r;
      const boulder = border || (!gap && (high || r < 0.245));
      if (outside > 1 && r < 0.64) continue;
      if (boulder && (!royal || j > 0 || j < -1)) {
        const s = outside > 1 ? 1.84 : edge ? 0.889 : 1.214;
        const seed = 10709 + 613 * j + i;
        const colour = vary(outside > 1 ? 0x211e29 : high || grotto ? middle : dark, i, j, 0.39);
        const block = granite(
          rock,
          seed,
          x,
          0.069,
          z,
          s * (0.88 + 0.49 * r),
          h * 1.103,
          s * 0.933,
          colour,
          false,
          grotto ? 0.61 : 0,
          edge ? 1 : 0,
        );
        block.rotation.z = (r - 0.5) * 0.39;
        if (high && !gap) {
          granite(
            rock,
            seed + 88,
            x + 0.203,
            h * 0.39,
            z + 0.316,
            0.791,
            h * 0.526,
            0.521,
            vary(dark, i, j, 0.43),
            false,
            grotto ? 0.67 : 0,
          );
        }
      }
      if (gap || !edge || royal) continue;
      const x1 = x + (land.tile(i - 1, j) === 't' ? -0.371 : land.tile(i + 1, j) === 't' ? 0.377 : 0);
      const z1 = z + (high ? 0.62 : sill ? -0.59 : 0);
      if (r < (grotto ? 0.43 : level === 1 ? 0.045 : level === 2 ? 0.095 : 0.165)) {
        const y = (high ? 0.94 : 0.466) + 0.378 * hash2(i, j, 68);
        cluster(glass, x1, y, z1, pale, middle);
        l.push({ x: x1, y: y + 0.54, z: z1 + 0.245, power: grotto ? 3 : 5.1, radius: 1.76, colour: lit });
      } else if (r < 0.614 && high) {
        const n = level === 1 ? 0xc78241 : level === 2 ? 0x6ab7ba : 0xada1cd;
        for (let u = 0; u < 6; u++) {
          const py = 0.19 + u * 0.182;
          rock.orb(
            vary(n, u, i, 0.24),
            x - 0.355 + 0.362 * Math.sin(1.64 * u + r),
            py,
            z + 0.745,
            0.112,
            0.095,
            0.069,
          ).rotation.z = u * 1.4;
        }
      }
      if (r > 0.31 && high && !grotto) {
        const lobe = hash2(i, j, 11);
        for (let k = 0; k < 4; k++) {
          const bx = x1 + 0.79 * Math.sin(k * 2.36 + lobe),
            bz = z1 + 0.4 + 0.151 * k;
          const rr = 0.085 + hash2(i + k, j, 63) * 0.131;
          granite(rock, 905 + k + i, bx, 0.09, bz, rr * 1.17, rr, rr, vary(dark, k, j, 0.5), false, 0, 0);
        }
      }
      if (r > 0.747 || grotto) {
        for (let k = 0; k < 3; k++) {
          const n = hash2(i + j, k, 11);
          const u = x1 + 0.46 * Math.sin(k * 2.132),
            v = z1 + 0.38 * Math.cos(k * 1.514);
          const height = land.ground(u, v);
          if (height > 1.2) continue;
          rock.orb(
            vary(middle, k, j, 0.472),
            u,
            height + 0.026,
            v,
            0.253 * n + 0.065,
            0.189 * n + 0.04,
            0.171 * n + 0.06,
          ).rotation.y = k * 2.145;
        }
      }
    }
    yield;
  }
}

function supports(land: Land, m: Sculpture, lights: LightPoint[], level: number): void {
  const a = land.area;
  // Select the north face of long, straight tunnel walls. Never lay a rail
  // through another object or suggest the decorative rails can be ridden.
  for (let z = 1; z < a.h - 1; z++)
    for (let x = 2; x < a.w - 1; x++) {
      if (!a.terrain[z - 1]!.startsWith('rrr', x - 1) || !a.terrain[z]!.startsWith('ttt', x - 1)) continue;
      if (a.doors.some((d) => Math.abs(d.x - x) < 4 && Math.abs(d.y - z) < 3)) continue;
      const f = x + 0.49;
      timber(m, f, z - 0.051, 2.651, 2.24);
      cable(m, [f - 1.39, 2.36, z + 0.186], [f + 1.393, 2.43, z + 0.186], 0.244);
      const right = hash2(x, z, 4) > 0.5 ? 1 : -1;
      lantern(m, lights, f + right * 0.921, 1.858, z + 0.288, 7.6);
      for (let j = 0; j < 4; j++) {
        const angle = j * 0.5;
        m.ring(iron, f - right * 0.938, 2.24 - j * 0.135, z + 0.112 + angle * 0.081, 0.085).rotation.y = angle;
      }
      x += level === 1 ? 6 : 8;
    }
  const railZ = level === 1 ? 3.71 : 5.81;
  if (level === 2) return;
  const offset = level === 1 ? 0 : 2;
  for (let i = 0; i < 9; i++) {
    const x = 2.329 + offset + i * 0.481;
    const dz = railZ + (i - 4) * 0.047;
    m.box(vary(joist, i, level, 0.376), x, 0.021, dz, 0.167, 0.048, 1.617).rotation.y = i === 0 ? 0.33 : -0.1;
    for (const side of sides) {
      m.box(iron, x, 0.071, dz + side * 0.556, 0.51, 0.071, 0.058).rotation.y = -0.096;
      m.box(0xa59875, x, 0.114, dz + side * 0.556, 0.503, 0.018, 0.061).rotation.y = -0.096;
    }
  }
}

export class Underground {
  readonly lights: LightPoint[] = [];
  readonly root = new T.Group();
  private fire?: Fire;
  private readonly dust: T.Points<T.BufferGeometry, T.PointsMaterial>;
  private readonly surfaces: T.BufferGeometry[] = [];
  constructor(land: Land, material: T.Material, pending?: RoomWork) {
    const a = land.area;
    const c = palettes[a.id]![3]!;
    const p = new Float32Array(Math.max(225, Math.floor(a.w * a.h * 0.64)) * 3);
    for (let i = 0; i < p.length; i += 3) {
      p[i] = hash2(i, 4, 5) * a.w;
      p[i + 1] = hash2(i, 5, 3) * 3;
      p[i + 2] = hash2(i, 5, 9) * a.h;
    }
    const motes = new T.BufferGeometry();
    motes.setAttribute('position', new T.BufferAttribute(p, 3));
    const dust = new T.PointsMaterial({
      size: 1.62,
      color: c,
      opacity: 0.67,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
    });
    dust.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
        diffuseColor.a*=1.-smoothstep(0.21,0.496,length(gl_PointCoord-.5));`,
      );
    };
    this.dust = new T.Points(motes, dust);
    const work = pending ?? new RoomWork();
    work.add(this.dress(land, material));
    if (!pending) work.advance();
  }

  private *dress(land: Land, material: T.Material) {
    const a = land.area;
    const m = new Sculpture(),
      rock = new Sculpture(),
      glass = new Sculpture();
    const l = this.lights;
    yield* cliffs(land, rock, glass, l);
    const level = a.id === 'mine1' ? 1 : a.id === 'mine2' ? 2 : 3;
    if (a.id === 'hall') {
      this.fire = new Fire();
      throneRoom(m, rock, l, this.fire);
      this.fire.bake();
      this.root.add(this.fire.root);
    } else if (a.id !== 'cave') supports(land, m, l, level);
    for (const d of a.doors) {
      if (a.doors.some((p) => p.y === d.y && p.x === d.x - 1)) continue;
      const w = a.doors.filter((p) => p.y === d.y && p.to === d.to).length;
      const x = d.x + w * 0.5;
      if (d.y === a.h - 1) exit(m, l, x, d.y + 0.5, w);
      else if (d.y < a.h / 2) stairs(m, l, x, d.y, level);
      else cellar(m, l, x, d.y);
    }
    // A low, dark skirt closes the hollow between the map and rock rim.
    for (const s of sides) {
      rock.box(0x181622, a.w / 2, -0.6, a.h / 2 + s * (a.h / 2 + 6), a.w + 24, 1.099, 12.21);
      rock.box(0x181622, a.w / 2 + s * (a.w / 2 + 6), -0.6, a.h / 2, 12.21, 1.099, a.h);
    }
    for (const [parts, surface] of [
      [rock, -2],
      [m, -1],
      [glass, 0],
    ] as const) {
      if (!parts.children.length) continue;
      yield;
      const geo = bake(parts, surface);
      if (a.id === 'hall' && parts !== glass) lampWash(geo);
      this.surfaces.push(geo);
      const mesh = new T.Mesh(geo, material);
      mesh.castShadow = mesh.receiveShadow = true;
      this.root.add(mesh);
    }
    this.root.add(this.dust);
  }
  update(t: number, reduced: boolean, following = false): void {
    this.fire?.update(t, reduced);
    this.dust.material.size = following ? 0.055 : 1.62;
    this.dust.visible = !reduced;
    this.dust.position.set(Math.sin(t * 0.79) * 0.24, Math.cos(t * 0.51) * 0.56, Math.sin(t * 0.38) * 0.39);
  }
  dispose(): void {
    for (const geo of this.surfaces) geo.dispose();
    this.fire?.dispose();
    this.dust.geometry.dispose();
    this.dust.material.dispose();
    this.root.clear();
  }
}
