// Local routes from the three parked carts, in tiles relative to each axle pair.
// The story map owns the cart footprints and the two missing tiles on the main line.
import { Sculpture, vary } from './sculpt.ts';

type Point = readonly [x: number, z: number];
const oak = 0x694330,
  iron = 0x4e4948,
  top = 0xa69b8f;
export const RAIL_HEIGHT = 0.186;
export const HALF_GAUGE = 0.269;

// Begin straight through both axles. The upper two tracks turn into the
// actual mine entrances. The deep cart waits on a siding east of the break.
export function railPath(stop: string): Point[] {
  const path: Point[] = [[stop === 'mine' ? -1.76 : -1.41, 0]];
  if (stop === 'mine') {
    path.push([3.5, 0]);
    for (let i = 1; i <= 10; i++) {
      const a = (i * Math.PI) / 20;
      path.push([3.5 + 2 * Math.sin(a), 2 * Math.cos(a) - 2]);
    }
    path.push([5.5, -3.45]);
  } else {
    const siding = stop === 'ride';
    // Leave both axles on the straight and turn between the two rocks.
    const start = siding ? 1 : 0.75;
    path.push([start, 0]);
    for (let i = 1; i <= 10; i++) {
      const t = i / 10;
      path.push([start + (siding ? 2.86 : 2.26) * t, (siding ? 1 : 1.55) * t * t * (3 - 2 * t)]);
    }
    if (!siding) {
      path.push([11.5, 1.55]);
      for (let i = 1; i <= 10; i++) {
        const a = (i * Math.PI) / 20;
        path.push([11.5 + 1.62 * Math.sin(a), 1.55 + 1.62 * (1 - Math.cos(a))]);
      }
      path.push([13.12, 7.13]);
    }
  }
  return path;
}

/** Sleeper spacing follows distance around the bend. A pair of rails is
 * offset from the same path normal, so the width never changes on a turn. */
export function mineRails(stop: string): Sculpture {
  const m = new Sculpture();
  const points = railPath(stop);
  const edges = points.map(([x, z], i) => {
    const a = points[Math.max(0, i - 1)]!,
      b = points[Math.min(points.length - 1, i + 1)]!;
    const dx = b[0] - a[0],
      dz = b[1] - a[1],
      n = Math.hypot(dx, dz);
    const at = (side: number): Point => [x - (side * HALF_GAUGE * dz) / n, z + (side * HALF_GAUGE * dx) / n];
    return [at(-1), at(1)];
  });
  let next = 0.13,
    tie = 0;
  for (let i = 1; i < points.length; i++) {
    const [x, z] = points[i - 1]!,
      [u, v] = points[i]!;
    const dx = u - x,
      dz = v - z,
      d = Math.hypot(dx, dz);
    for (; next < d; next += 0.286) {
      const tx = x + (dx * next) / d,
        tz = z + (dz * next) / d;
      // Existing sleepers carry the switch at the join.
      if (stop === 'ride' && tz > 0.78) continue;
      m.box(vary(oak, tie++, 13, 0.29), tx, 0.042, tz, 0.148, 0.078, 0.924).rotation.y = -Math.atan2(dz, dx);
      for (const side of [-1, 1])
        m.box(iron, tx - (side * 0.333 * dz) / d, 0.088, tz + (side * 0.333 * dx) / d, 0.062, 0.034, 0.058);
    }
    next -= d;
    for (let j = 0; j < 2; j++) {
      const [ax, az] = edges[i - 1]![j]!,
        [bx, bz] = edges[i]![j]!;
      const l = Math.hypot(bx - ax, bz - az),
        angle = -Math.atan2(bz - az, bx - ax);
      const x = (ax + bx) / 2,
        z = (az + bz) / 2;
      m.box(0x685448, x, 0.121, z, l + 0.009, 0.108, 0.049).rotation.y = angle;
      // Lift the points clear of the existing main-line rail at the switch.
      const height = RAIL_HEIGHT + (stop === 'ride' && z > 0.36 ? 0.006 : 0);
      m.box(top, x, height - 0.013, z, l + 0.008, 0.026, 0.077).rotation.y = angle;
    }
  }
  // Leave clearance between the rear buffer and the rock or crystal behind it.
  const back = points[0]![0] + 0.28;
  for (const side of [-1, 1]) {
    m.box(iron, back - 0.1, 0.286, side * HALF_GAUGE, 0.126, 0.475, 0.112).rotation.z = -0.32;
    m.box(0xcfa06a, back + 0.143, 0.427, side * HALF_GAUGE, 0.067, 0.175, 0.154);
  }
  m.box(0x944633, back, 0.426, 0, 0.222, 0.172, 0.968);
  return m;
}
