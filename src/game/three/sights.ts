import { LOOK_SECONDS } from '../../core/lookout.ts';
import type { LookRt } from '../../core/types.ts';
import type { Framing } from './camera.ts';

// Match the four views to the things the child talks about on looking away.
// These are scene coordinates. The saved player stays in the room.
interface Sight extends Framing {
  label: string;
  sweep: number;
}
const sights: Record<string, Sight> = {
  telescope_bay: { label: 'Sandy Bay', x: 85.78, z: 111.82, y: 0.89, width: 18.6, yaw: 18, pitch: 29, sweep: 14 },
  lamp_window_sea: {
    label: 'The lighthouse',
    x: 92.37,
    z: 106.35,
    y: 2.32,
    width: 24.87,
    yaw: 159,
    pitch: 21,
    sweep: 9.2,
  },
  lamp_window_isle: { label: 'Home Meadow', x: 74.53, z: 75.57, y: 1.956, width: 18.43, yaw: 17, pitch: 26, sweep: 19 },
  telescope_hill: { label: 'The mine', x: 135.27, z: 10.94, y: 1.674, width: 20.14, yaw: 11, pitch: 29, sweep: 16 },
};
export const lensX = 1344,
  lensY = 540,
  lensRadius = 448;
export function sight(id: string): Sight {
  return sights[id] ?? sights.telescope_bay!;
}
export function throughGlass(view: LookRt, reduced: boolean): Framing {
  const target = sight(view.id);
  const u = reduced ? 0.5 : Math.min(1, view.t / LOOK_SECONDS);
  const t = u * u * (3 - 2 * u) - 0.5;
  const yaw = target.yaw + target.sweep * t;
  const width = target.width * (1 - 0.22 * t);
  const angle = (yaw * Math.PI) / 180;
  // Move along the image's right vector. The landmark stays inside the
  // engraved ring throughout the sweep, at every zoom and bearing.
  const dx = ((lensX - 960) * width) / 1920;
  return {
    x: target.x - Math.cos(angle) * dx,
    y: target.y,
    z: target.z + Math.sin(angle) * dx,
    yaw,
    pitch: target.pitch,
    width,
  };
}
