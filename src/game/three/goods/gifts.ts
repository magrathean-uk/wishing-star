import { star } from '../decoration.ts';
import { Sculpture } from '../sculpt.ts';

const red = 0xbe2939,
  sky = 0x316d92,
  gold = 0xffbe4a,
  wool = 0xffdfac,
  brown = 0x963a1e,
  ink = 0x201a27;
const discs: Record<string, number> = {
  disc_gum: 0x539753,
  disc_cave: 0x8153bc,
  disc_forest: 0xd77631,
  disc_star: gold,
  disc_water: 0x4caad3,
};
function jumper(m: Sculpture, c: number, z: number) {
  m.soft(c, 0, 0, z, 0.438, 0.44, 0.125);
  for (const i of [-1, 1]) {
    m.soft(c, 0.27 * i, 0.009, z, 0.162, 0.407, 0.152).rotation.z = i * 0.47;
    m.soft(wool, 0.348 * i, -0.15, z, 0.178, 0.069, 0.177).rotation.z = i * 0.47;
  }
  m.soft(wool, 0, -0.204, z, 0.451, 0.054, 0.136);
  m.soft(wool, 0, 0.212, z, 0.221, 0.065, 0.135);
  m.add(star(wool, 0.103).translateZ(z + 0.065));
}
function toy(m: Sculpture, id: string) {
  const joey = id === 'lost_joey';
  const fur = joey ? 0xb36a38 : id === 'toy_bunny' ? 0xa276ba : 0xeed2af;
  const inner = joey ? wool : 0xeb99a7;
  for (const s of [-1, 1]) {
    const h = joey ? 0.153 : 0.21;
    const ear = new Sculpture();
    ear.orb(fur, 0, 0, 0, 0.077, h, 0.054);
    ear.orb(inner, 0, 0, 0.045, 0.052, h * 0.78, 0.011);
    ear.rotation.z = -s * (joey ? 0.461 : 0.237);
    ear.position.set(0.116 * s, 0.412, 0);
    m.add(ear);
    m.orb(fur, 0.138 * s, -0.257, 0.063, 0.09, 0.068, 0.136);
    m.orb(fur, 0.166 * s, -0.093, 0.016, 0.059, 0.142, 0.068).rotation.z = s * 0.42;
    m.orb(ink, 0.077 * s, 0.171, 0.151, 0.024);
    m.orb(0xffffff, 0.073 * s, 0.181, 0.175, 0.006);
  }
  m.orb(fur, 0, -0.114, 0, 0.161, 0.196, 0.129);
  m.orb(wool, 0, -0.129, 0.072, 0.128, 0.147, 0.071);
  m.orb(fur, 0, 0.144, 0, 0.213, 0.191, 0.169);
  const d = joey ? 0.145 : 0.076;
  m.orb(wool, 0, 0.085, 0.136, 0.102, 0.074, d);
  m.orb(joey ? ink : 0xd77679, 0, 0.112, 0.13 + d, 0.037, 0.023, 0.027);
  m.orb(id === 'hoppity' ? red : sky, 0, -0.014, 0.015, 0.192, 0.043, 0.143);
  if (joey) m.between(fur, [0, -0.222, -0.076], [0.141, -0.286, -0.293], 0.059);
  else m.orb(wool, 0, -0.143, -0.11, 0.083);
}
export function gift(id: string): Sculpture | null {
  const m = new Sculpture();
  if (discs[id]) {
    m.post(ink, 0, 0, 0, 0.355, 0.056);
    for (let j = 0; j < 5; j++)
      m.ring(0x524955, 0, 0.025, 0, 0.154 + j * 0.043).scale.set(0.154 + j * 0.043, 0.154 + j * 0.043, 0.056);
    m.children.slice(1).forEach((p) => {
      p.rotation.x = Math.PI / 2;
    });
    m.post(discs[id]!, 0, 0.028, 0, 0.124, 0.013);
    m.add(
      star(0xfff1aa, 0.101)
        .rotateX(-Math.PI / 2)
        .translateZ(0.037),
    );
    m.post(ink, 0, 0.038, 0, 0.024, 0.021);
    m.rotation.x = 1.29;
  } else
    switch (id) {
      case 'wellies':
        for (const s of [-1, 1]) {
          const x = s * 0.145;
          m.post(0xe2a82c, x, 0.26, 0, 0.123, 0.404);
          m.post(0xb1282c, x, 0.467, 0, 0.134, 0.058);
          m.post(ink, x, 0.497, 0, 0.103, 0.011);
          m.orb(0xffbf3d, x, 0.109, 0.133, 0.13, 0.099, 0.227);
          m.soft(ink, x, 0.051, 0.11, 0.251, 0.068, 0.447);
        }
        break;
      case 'toy_bunny':
      case 'hoppity':
      case 'lost_joey':
        toy(m, id);
        break;
      case 'jumpers':
        jumper(m, sky, -0.189);
        jumper(m, red, 0.117);
        break;
      case 'ticket':
        m.soft(red, 0, 0, 0, 0.657, 0.331, 0.044);
        m.box(gold, 0, 0, 0.023, 0.607, 0.284, 0.022);
        m.box(red, 0, 0, 0.035, 0.581, 0.257, 0.013);
        for (const s of [-1, 1]) {
          for (let i = -2; i < 3; i++) m.box(wool, s * 0.193, 0.051 * i, 0.043, 0.011, 0.033, 0.014);
          m.box(wool, s * 0.239, 0, 0.042, 0.018, 0.182, 0.014);
        }
        m.add(star(gold, 0.104).translateZ(0.045));
        m.rotation.z = 0.236;
        break;
      case 'sticker_book':
        m.soft(0x2a4259, 0, 0, 0, 0.502, 0.654, 0.132);
        m.soft(wool, 0.011, 0, 0, 0.501, 0.607, 0.086);
        m.soft(sky, 0, 0, 0.058, 0.52, 0.642, 0.032);
        m.soft(red, -0.199, 0, 0.047, 0.073, 0.668, 0.112);
        m.add(star(gold, 0.157).translateZ(0.082));
        m.box(0xf4c974, 0.061, -0.342, 0.029, 0.082, 0.107, 0.014);
        break;
      case 'dads_map':
      case 'bridge_plan': {
        const map = id === 'dads_map',
          c = map ? wool : sky;
        m.box(c, 0, 0, 0, 0.642, 0.531, 0.036);
        for (const s of [-1, 1]) m.post(c, s * 0.323, 0, 0, 0.054, 0.551);
        if (map) {
          m.orb(0x69a889, -0.046, 0.007, 0.023, 0.178, 0.213, 0.014);
          for (let i = 0; i < 8; i++) m.orb(brown, 0.076 * Math.sin(i * 0.636), -0.151 + i * 0.039, 0.045, 0.013);
          m.add(star(red, 0.063).translateY(0.116).translateX(-0.11).translateZ(0.048));
        } else {
          m.box(wool, 0, 0.037, 0.025, 0.47, 0.018, 0.013);
          for (const s of [-1, 1]) m.box(wool, s * 0.198, -0.034, 0.025, 0.021, 0.208, 0.013);
          m.between(wool, [-0.206, 0.043, 0.026], [0, 0.137, 0.026], 0.011);
          m.between(wool, [0.206, 0.043, 0.026], [0, 0.137, 0.026], 0.011);
        }
        break;
      }
      case 'balloon':
        m.orb(0xdb202e, 0, 0.266, 0, 0.254, 0.297, 0.251);
        m.orb(0xffaf93, -0.136, 0.398, 0.184, 0.032, 0.058, 0.021).rotation.z = -0.49;
        m.point(red, 0, -0.03, 0, 0.059, 0.088);
        for (let i = 0; i < 7; i++)
          m.between(
            wool,
            [0.044 * Math.sin(i), -0.062 - i * 0.051, 0],
            [0.044 * Math.sin(i + 1), -0.113 - i * 0.051, 0],
            0.009,
          );
        break;
      case 'ukulele':
        m.orb(brown, 0, -0.208, 0, 0.198, 0.182, 0.085);
        m.orb(0xc3672f, 0, -0.039, 0, 0.156, 0.134, 0.077);
        m.soft(0x4b2a1d, 0, 0.211, 0, 0.082, 0.502, 0.057);
        m.soft(brown, 0, 0.433, 0, 0.123, 0.151, 0.067);
        m.orb(ink, 0, -0.135, 0.081, 0.061, 0.066, 0.012);
        for (const x of [-1.5, -0.5, 0.5, 1.5]) {
          m.post(wool, 0.015 * x, 0.093, 0.087, 0.0032, 0.677);
          m.orb(gold, 0.079 * Math.sign(x), 0.422 + 0.057 * (Math.abs(x) - 1), 0.013, 0.022);
        }
        m.box(brown, 0, -0.256, 0.086, 0.117, 0.035, 0.027);
        m.rotation.z = -0.638;
        break;
      case 'potato_ears':
      case 'potato_eyes':
      case 'potato_arms':
        for (const s of [-1, 1]) {
          if (id === 'potato_ears') {
            m.orb(0xf07b5c, s * 0.166, 0, 0, 0.134, 0.21, 0.073);
            m.orb(0xb84644, s * 0.166, 0, 0.061, 0.09, 0.144, 0.026);
          } else if (id === 'potato_eyes') {
            m.orb(0xfff7e6, s * 0.139, 0, 0, 0.132, 0.157, 0.11);
            m.orb(ink, s * 0.1, 0, 0.097, 0.054, 0.074, 0.028);
            m.orb(0xffffff, s * 0.1 - 0.018, 0.033, 0.123, 0.019);
          } else {
            m.between(wool, [s * 0.052, 0, 0], [s * 0.198, 0.057, 0], 0.061);
            m.between(wool, [s * 0.198, 0.057, 0], [s * 0.27, 0.168, 0], 0.061);
            m.orb(0xffedcf, s * 0.284, 0.208, 0, 0.091);
          }
        }
        break;
      case 'potato_hat':
        m.post(ink, 0, 0, 0, 0.389, 0.057);
        m.orb(ink, 0, 0.053, 0, 0.273, 0.244, 0.257);
        m.post(red, 0, 0.076, 0, 0.278, 0.087);
        break;
      case 'potato_nose':
        m.orb(0xe86b24, 0, 0, 0, 0.23, 0.217, 0.322);
        m.orb(0xff9653, -0.044, 0.08, 0.246, 0.084, 0.067, 0.063);
        break;
      default:
        return null;
    }
  return m;
}
