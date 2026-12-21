import * as T from 'three';
import { hash2 } from '../../../core/cond.ts';
import { painting, runner, star } from '../decoration.ts';
import { Sculpture, vary } from '../sculpt.ts';
import type { Animate, Mount } from './trades.ts';

const sky = 0x5486b1,
  meadow = 0x6c913d,
  rose = 0xcc4055,
  honey = 0xf6aa42,
  cream = 0xffeabf,
  teal = 0x277d79,
  ink = 0x16384a;
const gold = 0xe6ae50;
const scraps = [rose, honey, sky, teal, cream, meadow];
const tau = Math.PI * 2;

function cloud(m: Sculpture, x: number, y: number, z: number, r: number) {
  m.orb(0xf1eedb, x, y, z, r, r * 0.24, 0.033);
  m.orb(0xf8f5e8, x - 0.27 * r, y + 0.1 * r, z, r * 0.436, r * 0.483, 0.04);
  m.orb(0xf1eeee, x + 0.286 * r, y + 0.109 * r, z, r * 0.343, r * 0.347, 0.044);
}
function daisy(m: Sculpture, x: number, y: number, z: number, r: number, c: number) {
  for (let i = 0; i < 5; i++) {
    const a = (i * tau) / 5;
    m.orb(c, x + Math.sin(a) * 0.48 * r, y + Math.cos(a) * 0.48 * r, z, r * 0.346, r * 0.534, 0.024).rotation.z = -a;
  }
  m.orb(honey, x, y, z + 0.03, r * 0.332, r * 0.332, 0.021);
}

function kite(m: Sculpture) {
  const colour = [honey, rose, teal, cream];
  for (let j = 0; j < 4; j++) {
    const flag = new T.Shape();
    flag.moveTo(0, 0.076);
    flag.lineTo(j % 2 ? 0.399 : -0.399, 0.076);
    flag.lineTo(0, j > 1 ? -0.468 : 0.481);
    flag.closePath();
    const face = new T.Mesh(
      new T.ExtrudeGeometry(flag, { depth: 0.036, bevelEnabled: false }),
      new T.MeshStandardMaterial({ color: colour[j]! }),
    );
    m.add(face);
  }
  m.box(0xab7848, 0, 0, 0.05, 0.021, 0.933, 0.029);
  m.box(0xac7c4c, 0, 0.076, 0.05, 0.793, 0.021, 0.029);
  let start: [number, number, number] = [0, -0.469, 0];
  for (let i = 1; i <= 7; i++) {
    const end: [number, number, number] = [0.272 * Math.sin(i * 0.72), -0.469 - i * 0.097, 0];
    m.between(0x644231, start, end, 0.011);
    if (i % 2)
      for (const s of [-1, 1])
        m.point(colour[((i + 1) / 2) % 4]!, end[0] + s * 0.04, end[1], 0.014, 0.046, 0.082).rotation.z = s * 1.14;
    start = end;
  }
}

function postMark(p: Sculpture): void {
  const red = 0xaa2d31;
  p.box(ink, 0, 1.961, 0.128, 0.996, 0.628, 0.109);
  p.box(cream, 0, 1.971, 0.199, 0.886, 0.519, 0.078);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const w = 0.572 - 0.114 * i;
      p.soft(
        i === 1 ? 0xd58335 : gold,
        side * (0.478 + 0.45 * w),
        2.126 - i * 0.137,
        0.162,
        w,
        0.119,
        0.113,
      ).rotation.z = side * 0.214;
    }
    p.between(0x9d6225, [side * 0.438, 2.214, 0.235], [0, 1.911, 0.235], 0.014);
    p.between(0x9d6225, [side * 0.438, 1.709, 0.235], [side * 0.097, 1.961, 0.235], 0.012);
  }
  p.post(red, 0, 1.922, 0.26, 0.103, 0.039).rotation.x = Math.PI / 2;
  const mark = star(cream, 0.066);
  mark.position.set(0, 1.921, 0.297);
  p.add(mark);
}

/** The art hangs in the centre bay, replacing one light or window. */
export function crest(p: Sculpture, id: string, i: number): boolean {
  if (id === 'school_in' && i === 8) return true;
  if (id === 'post_in' && i === 6) {
    postMark(p);
    return true;
  }
  if (id === 'doll_in' && i === 6) {
    p.add(painting(0.49, 1.831, 0.126, 1.21, 0.942, false));
    for (const side of [-1, 1]) daisy(p, 0.49 + side * 0.766, 1.755, 0.189, 0.153, cream);
    return true;
  }
  if (i !== 4) return false;
  if (id === 'nook_in') {
    p.post(0x1e414e, 0, 1.771, 0.053, 0.562, 0.116).rotation.x = Math.PI / 2;
    p.ring(gold, 0, 1.771, 0.114, 0.536);
    p.orb(0xffd880, -0.061, 1.771, 0.14, 0.343, 0.343, 0.029, true);
    p.orb(0x1e414e, 0.067, 1.863, 0.177, 0.308, 0.307, 0.029);
    for (const [x, y] of [
      [0.096, 1.906],
      [0.264, 1.68],
      [-0.027, 1.74],
    ]) {
      const spark = star(gold, 0.064, 5, true);
      spark.position.set(x, y, 0.22);
      p.add(spark);
    }
  } else if (id === 'heeler_in') {
    for (let i = 0; i < 5; i++) {
      const r = 0.627 - i * 0.094;
      const arc = new T.Mesh(
        new T.TorusGeometry(r, 0.056, 6, 18, Math.PI),
        new T.MeshStandardMaterial({ color: [rose, honey, 0xffcb59, meadow, sky][i] }),
      );
      arc.position.set(0, 1.644, 0.133);
      p.add(arc);
    }
    for (const s of [-1, 1]) cloud(p, 0.492 * s, 1.645, 0.178, 0.336);
  } else if (id === 'peppa_in') {
    p.add(painting(0, 1.724, 0.106, 1.232, 0.922, false));
    for (const s of [-1, 1]) daisy(p, s * 0.767, 1.758, 0.185, 0.167, rose);
  } else if (id === 'bing_in') {
    const toy = new Sculpture();
    kite(toy);
    toy.position.set(0, 2.007, 0.329);
    toy.rotation.z = -0.374;
    p.add(toy);
  } else if (id === 'village_in') {
    p.post(0x61341e, 0, 2.059, 0.134, 0.389, 0.119).rotation.x = Math.PI / 2;
    p.ring(gold, 0, 2.059, 0.214, 0.368);
    const leaf = star(0xe6b249, 0.278, 4);
    leaf.position.set(0, 2.059, 0.235);
    p.add(leaf);
  } else return false;
  return true;
}

export function wallpaper(p: Sculpture, id: string, i: number, j: number, h: number): void {
  if (h < 1.24) return;
  if (id === 'post_in') {
    p.box(cream, 0, h - 0.302, 0.079, 1.009, 0.172, 0.017);
    for (let i = 0; i < 6; i++)
      p.box(i % 2 ? 0x97333a : ink, i / 6 - 0.413, h - 0.302, 0.096, 0.073, 0.171, 0.022).rotation.z = -0.424;
  } else if (id === 'nook_in') {
    for (let k = 0; k < 14; k++) {
      const x = hash2(i, k, 6) - 0.5,
        y = 0.91 + hash2(k, i, j) * (h - 1.174);
      if (k % 5) p.orb(0xdec18d, x, y, 0.045, 0.015, 0.016, 0.009);
      else {
        const cut = star(0xf6dba3, 0.041, 4, true);
        cut.position.set(x, y, 0.05);
        p.add(cut);
      }
    }
  } else if (id === 'heeler_in') {
    cloud(p, 0.063, 0.934 + 0.583 * (h - 1) + 0.15 * Math.sin(3.11 * i + j), 0.062, 0.315);
  } else if (id === 'peppa_in' || id === 'doll_in') {
    const c = id === 'peppa_in' ? 0xf4ad59 : 0xe28f98;
    for (let k = 0; k < 3; k++)
      for (let l = 0; l < 2; l++) {
        const y = 0.997 + 0.216 * (h - 1.21) * (k * 2 + l);
        if (y > h - 0.21) continue;
        p.box(c, l * 0.49 - 0.254, y, 0.048, 0.084, 0.084, 0.012).rotation.z = Math.PI / 4;
        p.orb(cream, l * 0.49 - 0.254, y, 0.051, 0.025, 0.026, 0.011);
      }
  } else if (id === 'vh3_in' && h > 2.5) {
    p.box(0x77402a, 0, 1.68, 0.094, 0.99, 0.105, 0.093).rotation.z = i % 2 ? 0.66 : -0.66;
  }
}

function readingRug(
  p: Sculpture,
  x: number,
  z: number,
  r: number,
  c: number,
  motif: 'flower' | 'stars' | 'tree',
): void {
  const m = new Sculpture();
  const layer = (c: number, h: number, radius: number) => {
    const circle = new T.Mesh(
      new T.CylinderGeometry(radius, radius, 0.009, 42),
      new T.MeshStandardMaterial({ color: c }),
    );
    circle.position.y = h;
    m.add(circle);
  };
  layer(0x50322a, 0.007, 1);
  layer(c, 0.014, 0.994);
  layer(cream, 0.021, 0.913);
  layer(c, 0.028, 0.888);
  for (let i = 0; i < 48; i++) {
    const a = (i * tau) / 48;
    m.box(i % 3 ? cream : honey, 0.961 * Math.sin(a), 0.022, 0.961 * Math.cos(a), 0.024, 0.006, 0.043).rotation.y = a;
  }
  for (let i = 0; i < 12; i++) {
    const a = (i * tau) / 12;
    const sticker = star(i % 2 ? cream : gold, 0.076, motif === 'stars' ? 5 : 4);
    sticker.position.set(0.749 * Math.sin(a), 0.044, 0.749 * Math.cos(a));
    sticker.rotation.x = -Math.PI / 2;
    m.add(sticker);
  }
  if (motif === 'flower') {
    for (let i = 0; i < 7; i++) {
      const a = (i * tau) / 7;
      m.orb(0xffcd91, 0.286 * Math.sin(a), 0.042, 0.286 * Math.cos(a), 0.141, 0.009, 0.293).rotation.y = a;
    }
    layer(honey, 0.053, 0.199);
  } else {
    const medallion = star(gold, 0.535, motif === 'stars' ? 8 : 5);
    medallion.rotation.x = -Math.PI * 0.5;
    medallion.position.set(0, 0.063, 0);
    m.add(medallion);
    layer(cream, 0.09, 0.146);
  }
  m.position.set(x, 0, z);
  m.scale.set(r, 1, r);
  p.add(m);
}

function quilt(p: Sculpture, x: number, z: number, w: number, d: number): void {
  const dx = w / 6,
    dz = d / 4;
  p.box(ink, x, 0.008, z, w + 0.106, 0.015, d + 0.081);
  for (let j = 0; j < 4; j++)
    for (let i = 0; i < 6; i++) {
      const a = x + dx * (i - 2.5),
        b = z + dz * (j - 1.5);
      const k = (i + (j % 2) * 3 + j) % scraps.length;
      p.box(vary(scraps[k]!, i, j), a, 0.018, b, dx - 0.016, 0.012, dz - 0.015);
      if ((i + j) % 2) p.box(scraps[(k + 3) % 6]!, a, 0.029, b, dx * 0.385, 0.005, dz * 0.385).rotation.y = Math.PI / 4;
      for (const side of [-1, 1]) p.box(cream, a + side * 0.381 * dx, 0.028, b, 0.015, 0.008, dz * 0.49);
    }
}

function orrery(p: Sculpture, mount: Mount, motion: Animate): void {
  const x = 4.45,
    z = 1.857,
    y = 2.426;
  p.between(0x67432e, [x, 2.53, 1.077], [x, 2.645, z], 0.057, true);
  p.post(0xd3b580, x, 2.53, z, 0.021, 0.229);
  const mobile = new Sculpture();
  mobile.post(gold, 0, -0.184, 0, 0.019, 0.395);
  mobile.orb(0xffba3c, 0, -0.419, 0, 0.21, 0.209, 0.206, true);
  for (let k = 0; k < 5; k++) {
    const a = (k * tau) / 5;
    const r = 0.542 + 0.13 * k,
      drop = 0.39 + 0.376 * Math.sin(k * 1.578 + 0.46) ** 2;
    const dx = Math.sin(a) * r,
      dz = Math.cos(a) * r * 0.647;
    mobile.between(gold, [0, 0, 0], [dx, -0.04, dz], 0.013);
    mobile.post(0x7e5e34, dx, -drop / 2, dz, 0.008, drop);
    const size = [0.106, 0.163, 0.124, 0.094, 0.167][k]!;
    mobile.orb([rose, sky, meadow, teal, 0xd4883d][k]!, dx, -drop, dz, size);
    if (k === 4) mobile.ring(cream, dx, -drop, dz, 0.253).rotation.set(1.431, -0.247, 0.53);
    if (k === 1)
      for (let i = 0; i < 4; i++)
        mobile.orb(
          0x71b985,
          dx + 0.119 * Math.cos(i * 1.51),
          -drop + 0.038 * Math.cos(i * 2.85),
          dz + 0.121 * Math.sin(i * 1.51),
          0.066,
          0.074,
          0.065,
        );
  }
  const orbit = mount(mobile, 'Classroom planets', x, y, z);
  motion.push((t) => {
    orbit.rotation.y = 0.321 + 0.361 * t;
  });
}

export function textiles(p: Sculpture, id: string, mount: Mount, motion: Animate): void {
  const rug = (x: number, z: number, w: number, d: number, c: number) => {
    const mat = runner(w, d, c);
    mat.position.set(x, 0, z);
    p.add(mat);
  };
  switch (id) {
    case 'school_in':
      orrery(p, mount, motion);
      rug(8, 5.047, 1.496, 4.307, 0x2b6667);
      break;
    case 'post_in':
      rug(6.485, 5.62, 2.91, 1.728, 0x7b2833);
      break;
    case 'nook_in':
      readingRug(p, 4.918, 3.692, 1.767, 0x1c4758, 'stars');
      break;
    case 'heeler_in':
      quilt(p, 4.342, 3.345, 3.018, 2.157);
      break;
    case 'bing_in':
      readingRug(p, 5.348, 4.348, 1.798, 0x27756c, 'tree');
      break;
    case 'peppa_in':
      readingRug(p, 6.07, 3.911, 1.907, 0xab4154, 'flower');
      break;
    case 'doll_in':
      readingRug(p, 7.307, 4.248, 2.091, 0xa34869, 'flower');
      rug(2.719, 3.124, 2.091, 1.247, 0x4a7884);
      rug(11.168, 3.44, 1.944, 1.183, 0x8f5275);
      break;
    case 'village_in':
      rug(5.577, 4.297, 4.287, 2.526, 0x396449);
      break;
    case 'vh3_in':
      rug(5.838, 4.886, 3.626, 2.413, 0x914035);
      break;
  }
}
