// Where things are along a ride. The game's route is a polyline of tile centres; here the corners are rounded (a
// quarter circle of radius 0.5 round the tile corner, the same bend the track is laid in) so wheels, bodies and seats
// follow the rails exactly. `place` mirrors core/train.ts consistPoint (turn-backs at stations, straight rails past a
// stop) but returns the travel direction on the smoothed line.
export interface Pt {
  x: number;
  z: number;
  /** unit direction of travel along the route here */
  dx: number;
  dz: number;
}

export interface Lane {
  /** tile centres x, z, flat; the route may be preceded by `pre` tiles of approach and followed by more */
  pts: number[];
  /** number of tiles in `pts` */
  n: number;
  /** tiles of approach before the route's own first tile */
  pre: number;
}

export interface Consist {
  rev: number[];
}

const HALF_PI = Math.PI / 2;

/** The point `s` tiles along the lane (0 = lane's first tile centre), carrying straight on past either end. */
export function sample(L: Lane, s: number, out: Pt): void {
  const p = L.pts;
  const n = L.n;
  if (n < 2) {
    out.x = p[0] ?? 0;
    out.z = p[1] ?? 0;
    out.dx = 0;
    out.dz = 1;
    return;
  }
  if (s <= 0) {
    const dx = p[2]! - p[0]!;
    const dz = p[3]! - p[1]!;
    out.x = p[0]! + dx * s;
    out.z = p[1]! + dz * s;
    out.dx = dx;
    out.dz = dz;
    return;
  }
  if (s >= n - 1) {
    const i = n - 1;
    const dx = p[i * 2]! - p[i * 2 - 2]!;
    const dz = p[i * 2 + 1]! - p[i * 2 - 1]!;
    out.x = p[i * 2]! + dx * (s - i);
    out.z = p[i * 2 + 1]! + dz * (s - i);
    out.dx = dx;
    out.dz = dz;
    return;
  }
  const i = Math.floor(s + 0.5);
  const u = s - i;
  const cx = p[i * 2]!;
  const cz = p[i * 2 + 1]!;
  const ox = i < n - 1 ? p[i * 2 + 2]! - cx : cx - p[i * 2 - 2]!;
  const oz = i < n - 1 ? p[i * 2 + 3]! - cz : cz - p[i * 2 - 1]!;
  const ix = i > 0 ? cx - p[i * 2 - 2]! : ox;
  const iz = i > 0 ? cz - p[i * 2 - 1]! : oz;
  if (ix * ox + iz * oz !== 0) {
    // straight (or a turn straight back, which the stations do): the side the point is on decides the direction
    const sx = u < 0 ? ix : ox;
    const sz = u < 0 ? iz : oz;
    out.x = cx + sx * u;
    out.z = cz + sz * u;
    out.dx = sx;
    out.dz = sz;
    return;
  }
  const ax = cx - ix * 0.5 + ox * 0.5;
  const az = cz - iz * 0.5 + oz * 0.5;
  const th = (u + 0.5) * HALF_PI;
  const c = Math.cos(th);
  const sn = Math.sin(th);
  out.x = ax + 0.5 * (-ox * c + ix * sn);
  out.z = az + 0.5 * (-oz * c + iz * sn);
  out.dx = ix * c + ox * sn;
  out.dz = iz * c + oz * sn;
}

/**
 * Where a part of the consist is: `o` tiles ahead of the hero's seat (`d` along the route) in the vehicle's own
 * forward sense. Written into `out`; `out.dx/dz` is the direction of travel there. Returns the number of turn-backs
 * already passed (odd: the consist is running backwards).
 */
export function place(L: Lane, C: Consist, d: number, o: number, out: Pt): number {
  let flips = 0;
  let prev = Number.NEGATIVE_INFINITY;
  let next = Number.POSITIVE_INFINITY;
  for (const r of C.rev) {
    if (d >= r) {
      flips++;
      if (r > prev) prev = r;
    } else if (r < next) next = r;
  }
  const off = flips % 2 ? -o : o;
  const e = d + off;
  const r = off > 0 && e > next ? next : off < 0 && e < prev ? prev : Number.NaN;
  if (Number.isNaN(r)) {
    sample(L, e + L.pre, out);
    const l = Math.hypot(out.dx, out.dz) || 1;
    out.dx /= l;
    out.dz /= l;
    return flips;
  }
  // straight rails past the stop, on from the turn the way the train came in
  const j = r + L.pre;
  const p = L.pts;
  let ux = p[j * 2]! - p[j * 2 - 2]!;
  let uz = p[j * 2 + 1]! - p[j * 2 - 1]!;
  const l = Math.hypot(ux, uz) || 1;
  ux /= l;
  uz /= l;
  const k = Math.abs(e - r);
  out.x = p[j * 2]! + ux * k;
  out.z = p[j * 2 + 1]! + uz * k;
  out.dx = off > 0 ? ux : -ux;
  out.dz = off > 0 ? uz : -uz;
  return flips;
}
