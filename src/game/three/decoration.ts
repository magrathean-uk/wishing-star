import * as T from 'three';
import { Sculpture, vary } from './sculpt.ts';

const brass = 0xe6ad5e;
export function star(c: number, r: number, points = 5, lit = false): T.Mesh {
  const shape = new T.Shape();
  for (let i = 0; i < points * 2; i++) {
    const f = i % 2 ? 0.445 : 1;
    const a = (i * Math.PI) / points;
    const x = Math.sin(a) * r * f,
      y = Math.cos(a) * r * f;
    if (i) shape.lineTo(x, y);
    else shape.moveTo(x, y);
  }
  shape.closePath();
  const geo = new T.ExtrudeGeometry(shape, {
    depth: r * 0.054,
    bevelSegments: 1,
    bevelSize: r * 0.045,
    bevelThickness: r * 0.051,
  });
  return new T.Mesh(geo, new T.MeshStandardMaterial({ color: c, emissive: lit ? c : 0 }));
}

/** Crocheted diamonds, border stitches and knotted fringe. */
export function runner(w: number, d: number, colour: number, trim = 0xdca55c): Sculpture {
  const m = new Sculpture();
  const white = 0xffe9b9;
  m.box(0x53302c, 0, 0.009, 0, w, 0.018, d);
  m.box(colour, 0, 0.023, 0, w - 0.04, 0.012, d - 0.04);
  for (const side of [-1, 1]) {
    for (const distance of [0.071, 0.16]) {
      const width = distance < 0.1 ? 0.032 : 0.016;
      m.box(trim, side * (w / 2 - distance), 0.031, 0, width, 0.01, d - 0.1);
      m.box(trim, 0, 0.031, side * (d / 2 - distance), w - 0.1, 0.01, width);
    }
    for (let i = 0; i < Math.floor(w * 13); i++) {
      const dx = (i + 0.5) / Math.floor(w * 13) - 0.5;
      m.box(i % 3 ? trim : white, dx * w, 0.018, side * (d / 2 + 0.047), 0.027, 0.023, i % 2 ? 0.139 : 0.094);
    }
  }
  const size = Math.min(w, d);
  const n = Math.max(1, Math.floor(w / (size * 0.68)));
  for (let i = 0; i < n; i++) {
    const x = w * ((i + 0.5) / n - 0.5);
    const r = Math.min(size * 0.52, (w / n) * 0.48);
    for (let j = 0; j < 3; j++)
      m.box(
        [trim, colour, 0xefcf8a][j]!,
        x,
        0.036 + j * 0.003,
        0,
        r * (1 - j * 0.28),
        0.007,
        r * (1 - j * 0.28),
      ).rotation.y = Math.PI / 4;
    for (const s of [-1, 1]) m.box(trim, x, 0.035, s * r * 0.85, r * 0.16, 0.014, r * 0.16).rotation.y = Math.PI / 4;
  }
  return m;
}

export function flowerBox(
  m: Sculpture,
  x: number,
  y: number,
  z: number,
  w: number,
  count: number,
  winter = false,
): void {
  m.box(0x693b26, x, y, z, w, 0.21, 0.28);
  m.box(0x9c5a36, x, y + 0.096, z, w + 0.052, 0.048, 0.306);
  for (const s of [-1, 1]) m.box(0x463430, x + s * w * 0.35, y, z, 0.049, 0.24, 0.304);
  for (let i = 0; i < count; i++) {
    const u = x + w * ((i + 0.5) / count - 0.5);
    const rise = Math.sin(i * 12.3) * 0.084 + y + 0.247;
    m.orb(i % 2 ? 0x325339 : 0x416645, u, rise - 0.109, z, 0.114, 0.076, 0.135);
    m.orb(0x598145, u - 0.049, rise - 0.084, z + 0.057, 0.051, 0.118, 0.064).rotation.z = 0.7;
    m.orb(0x607543, u + 0.043, rise - 0.107, z + 0.093, 0.039, 0.098, 0.037).rotation.z = -0.53;
    const colour = winter ? 0xc22b32 : [0xef957c, 0xffd17a, 0xdf3851, 0xf6dddb][i % 4]!;
    if (winter) m.orb(0xeeedf4, u, rise - 0.062, z - 0.051, 0.129, 0.067, 0.082);
    m.orb(colour, u, rise, z + 0.093, 0.071, 0.06, 0.065);
    m.orb(0xf2c952, u, rise + 0.023, z + 0.15, 0.024);
  }
}

export function sconce(m: Sculpture, x: number, y: number, z: number): void {
  m.box(0x362b2a, x, y - 0.065, z, 0.196, 0.387, 0.074);
  m.box(brass, x, y - 0.17, z + 0.107, 0.075, 0.058, 0.197);
  m.post(brass, x, y - 0.1, z + 0.218, 0.119, 0.071);
  m.orb(0xffcb76, x, y + 0.046, z + 0.218, 0.113, 0.21, 0.112, true);
  m.post(0x47352b, x, y + 0.213, z + 0.218, 0.115, 0.05);
  m.point(brass, x, y + 0.267, z + 0.218, 0.123, 0.085);
  for (const a of [-1, 1]) m.post(0x483830, x + a * 0.101, y + 0.064, z + 0.229, 0.013, 0.303);
}

export function books(m: Sculpture, x: number, y: number, z: number, w: number, h: number, seed: number): void {
  const n = Math.max(2, Math.floor(w * 7));
  for (let i = 0; i < n; i++) {
    const dx = x + w * ((i + 0.5) / n - 0.5);
    const colour = [0x874243, 0x37635c, 0x396e77, 0xa4612c, 0x693746, 0x363545][(i * 5 + seed) % 6]!;
    const rise = h * (0.64 + 0.162 * Math.sin(i * 6.21 + seed * 12.1) + 0.148 * Math.cos(i * 22.55 + seed));
    const volume = m.box(vary(colour, i, 15), dx, y + rise / 2, z, (w / n) * 0.91, rise, 0.247);
    if (i === n - 1) volume.rotation.z = -0.17;
    for (const t of [0.17, 0.84])
      m.box(
        brass,
        dx + (i === n - 1 ? (t - 0.5) * rise * 0.17 : 0),
        y + rise * t,
        z + 0.126,
        (w / n) * 0.86,
        0.016,
        0.011,
      );
  }
}

export function painting(x: number, y: number, z: number, w: number, h: number, night = true): Sculpture {
  const m = new Sculpture();
  m.position.set(x, y, z);
  m.box(0x5f3626, 0, 0, 0, w, h, 0.094);
  m.box(0xd6a854, 0, 0, 0.052, w - 0.083, h - 0.083, 0.026);
  m.box(night ? 0x203650 : 0x58a7c3, 0, 0, 0.068, w - 0.155, h - 0.154, 0.025);
  m.box(night ? 0x3b5f54 : 0x1a7d79, 0, -h * 0.232, 0.087, w - 0.167, h * 0.298, 0.015);
  m.orb(0xffdda0, w * 0.193, h * 0.152, 0.094, h * 0.131, h * 0.13, 0.013, night);
  for (let i = 0; i < 3; i++) {
    const dx = (i - 1) * w * 0.16;
    const mountain = m.box(i === 1 ? 0x606880 : 0x48597a, dx, -0.136 * h, 0.105, w * 0.232, h * 0.235, 0.011);
    mountain.rotation.z = 0.72;
  }
  for (let i = 0; i < 6; i++)
    m.orb(
      0xffdc89,
      Math.sin(i * 19.65) * w * 0.28,
      h * (0.14 + Math.sin(21 * i) * 0.141),
      0.116,
      0.018,
      0.018,
      0.007,
      night,
    );
  return m;
}
