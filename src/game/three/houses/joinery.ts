// Two endpoints let rafters, branches and their braces meet exactly at any orientation.
import type { Kit, Col, V3 } from './kit.ts';

export function span(k: Kit, a: V3, b: V3, width: number, colour: Col, depth = width): void {
  along(k, a, b, (length) => k.cbox(0, length / 2, 0, width, length, depth, colour, colour, 0));
}

export function pole(k: Kit, a: V3, b: V3, start: number, end: number, colour: Col, sides = 7): void {
  along(k, a, b, (length) => k.cyl(0, 0, 0, start, end, length, sides, colour));
}

function along(k: Kit, a: V3, b: V3, draw: (length: number) => void): void {
  const x = b[0] - a[0],
    y = b[1] - a[1],
    z = b[2] - a[2],
    length = Math.hypot(x, y, z);
  k.at(...a, Math.atan2(x, z), () => draw(length), Math.atan2(Math.hypot(x, z), y));
}
