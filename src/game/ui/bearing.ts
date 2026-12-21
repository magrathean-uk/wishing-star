import type { Pt } from '../../core/types.ts';

/** Intersect the sight line to the destination with the safe part of the HUD.
 * Use the same projected point for angle and position, including during a
 * camera turn. No recent turn, hero heading or walking key can bias it. */
export function edgeBearing(p: Pt, width: number, height: number): Pt & { angle: number } {
  const cx = width / 2;
  const cy = height / 2;
  const dx = p.x - cx;
  const dy = p.y - cy;
  const scale = Math.min(
    dx ? (cx - 70) / Math.abs(dx) : Infinity,
    dy ? (cy - (dy < 0 ? 280 : 219)) / Math.abs(dy) : Infinity,
    1,
  );
  return { x: cx + dx * scale, y: cy + dy * scale, angle: Math.atan2(dy, dx) };
}
