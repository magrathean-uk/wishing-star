// Natural heights, rig types and fallback looks for the cast. The character
// builders use the game's turnaround art for the named actors.
import type { BodyType } from '../../../core/types.ts';
import { hash32, rng } from './kit.ts';
import type { Look, Outfit, Hat, HairStyle } from './people.ts';
import {
  type BirdLook,
  type BlobLook,
  type QuadLook,
  type QuadSpecies,
  type SpiderLook,
  birdPreset,
  quadPreset,
} from './beasts.ts';

export type Spec =
  | { fam: 'biped'; look: Look }
  | { fam: 'quad'; look: QuadLook }
  | { fam: 'bird'; look: BirdLook }
  | { fam: 'blob'; look: BlobLook }
  | { fam: 'spider'; look: SpiderLook };

/** On-screen heights from the character data (tiles), used to size natural heights. */
const TALL: Record<string, number> = {
  ellie: 1.75,
  koala: 1.3,
  bluey: 1.7,
  bing: 1.5,
  flop: 1.15,
  peppa: 1.6,
  woody: 2.2,
  buzz: 2,
  jessie: 2.1,
  hello_kitty: 1.6,
  kuromi: 1.6,
  gabby: 1.8,
  paddington: 1.8,
  bob: 1.35,
  kevin: 1.8,
  stuart: 1.5,
  minion_d: 1.6,
  minion_e: 1.4,
  trader: 2,
  bandit: 2.2,
  chilli: 2.1,
  bingo: 1.5,
  mummy_pig: 2,
  daddy_pig: 2.2,
  george: 1.3,
  sula: 1.5,
  pando: 1.5,
  coco: 1.7,
  mama_koala: 1.9,
  rex: 2.2,
  hamm: 1.2,
  slinky: 1.1,
  potato: 1.5,
  bo_peep: 2.1,
  alien: 1.3,
  forky: 1.2,
  bullseye: 1.8,
  mimmy: 1.6,
  baku: 1.3,
  pandy: 1.4,
  cakey: 1.2,
  mercat: 1.6,
  dj_catnip: 1.6,
  kitty_fairy: 1.3,
  mum: 2.05,
  dad: 2.1,
  grandad: 2.05,
  grandad_xmas: 2.05,
  granny: 1.95,
  nanny: 1.95,
  aunty: 1.9,
  teacher: 2,
  robin: 1.75,
  sam: 1.7,
  alex: 1.7,
  charlie: 1.7,
  villager_1: 2,
  villager_2: 2,
  villager_3: 2,
  villager_trader: 2,
  wandering_trader: 2,
  golem: 2.9,
  creeper_king: 3.2,
  rumi: 1.9,
  mira: 2,
  zoey: 1.8,
  zombie: 2,
  creeper: 1.8,
  skeleton: 2,
  jockey_archer: 2.25,
  spider: 1.1,
  enderman: 3,
  mini_creeper: 1.2,
  spider_jockey: 2.6,
  chicken: 1,
  pig: 1.2,
  cow: 1.5,
  sheep: 1.3,
  joey: 0.9,
  duck: 0.9,
  wolf: 1.2,
  cat: 1,
  llama: 1.8,
};

/** Natural height (metres) of the model built for an id; Ellie is 1.65. */
export function heightFor(id: string, body: BodyType): number {
  const t = TALL[id];
  switch (body) {
    case 'biped': {
      if (id === 'ellie') return 1.65;
      if (t === undefined) return 1.5 + (hash32(id) % 40) / 100;
      return Math.min(1.95, Math.max(0.85, t * 0.86));
    }
    case 'quad':
      return t === undefined ? 0.9 : t * 0.62;
    case 'bird':
      return t === undefined ? 0.55 : t * 0.5;
    case 'blob':
      return t === undefined ? 1.2 : t * 0.9;
    default:
      return t === undefined ? 0.7 : Math.min(0.95, t * 0.62);
  }
}

const j = (c: number, k: number): number => {
  const r = ((c >> 16) & 255) * k;
  const g = ((c >> 8) & 255) * k;
  const b = (c & 255) * k;
  return (Math.min(255, r) << 16) | (Math.min(255, g) << 8) | Math.min(255, b);
};

type P = Partial<Look> & Pick<Look, 'kind' | 'skin' | 'top' | 'bottom'>;
const mk = (id: string, body: BodyType, p: P): Look => ({
  H: heightFor(id, body),
  seed: (hash32(id) % 1000) / 1000,
  ...p,
});

/** Base proportions for the block villagers and creatures. Other named actors have dedicated builders. */
function named(id: string): Look | null {
  const B: BodyType = 'biped';
  switch (id) {
    case 'villager_1':
      return mk(id, B, {
        kind: 'human',
        skin: 0xd8a47c,
        hair: 'short',
        hairCol: 0x4a3322,
        top: 0x7a5a3a,
        top2: 0xd8c8a0,
        bottom: 0x4a4034,
        outfit: 'robe',
        hat: 'hood',
        hatCol: 0x7a5a3a,
        w: 1.1,
      });
    case 'villager_2':
      return mk(id, B, {
        kind: 'human',
        skin: 0xc79672,
        hair: 'bun',
        hairCol: 0x2a2018,
        top: 0x5a7a5a,
        top2: 0xd8c8a0,
        bottom: 0x44503e,
        outfit: 'apron',
        hat: 'bonnet',
        hatCol: 0xe6dcc4,
      });
    case 'villager_3':
      return mk(id, B, {
        kind: 'human',
        skin: 0xe0b890,
        hair: 'none',
        top: 0x8a4a3a,
        top2: 0xd8c8a0,
        bottom: 0x4a3a30,
        outfit: 'robe',
        beard: 0x6a5a4a,
        w: 1.2,
      });
    case 'villager_trader':
      return mk(id, B, {
        kind: 'human',
        skin: 0xd09a76,
        hair: 'short',
        hairCol: 0x3a2a20,
        top: 0x3a6a7a,
        top2: 0xe0c27a,
        bottom: 0x3a4a52,
        outfit: 'robe',
        hat: 'brim',
        hatCol: 0x8a6a3a,
        pack: 0x7a5a3a,
        belt: 0x5a3a24,
      });
    case 'wandering_trader':
      return mk(id, B, {
        kind: 'human',
        skin: 0xcf9a74,
        hair: 'none',
        hairCol: 0x3a2a20,
        beard: 0x5a4a3a,
        top: 0x2f5a8a,
        top2: 0xe6c86a,
        bottom: 0x3a3a50,
        outfit: 'robe',
        hat: 'hood',
        hatCol: 0x2f5a8a,
        pack: 0x8a6a3a,
        cape: 0xa04a3a,
        star: true,
        w: 1.1,
      });
    // ---- mobs that walk on two legs
    case 'zombie':
      return mk(id, B, {
        kind: 'human',
        skin: 0x9dc57c,
        hair: 'wild',
        hairCol: 0x702a38,
        hat: 'bandana',
        hatCol: 0xbd5134,
        top: 0x4a6a7a,
        top2: 0x3a4a52,
        bottom: 0x3b3f5a,
        outfit: 'rags',
        armFwd: 1.35,
        hunch: 0.16,
        gait: 1.25,
        head: 1.05,
        eye: 0xd8d27a,
      });
    case 'jockey_archer':
    case 'skeleton':
      return mk(id, B, {
        kind: 'skull',
        hat: id === 'jockey_archer' ? 'rider' : 'none',
        skin: 0xe6dcc2,
        top: 0xd6cbb0,
        bottom: 0xd6cbb0,
        outfit: 'bare',
        glow: 0x9ad8c8,
        head: 1.1,
        gait: 1.7,
        hunch: 0.06,
      });
    case 'enderman':
      return mk(id, B, {
        kind: 'shade',
        skin: 0x201a30,
        top: 0x1a1428,
        bottom: 0x1a1428,
        outfit: 'bare',
        glow: 0xc58cff,
        head: 0.9,
        gait: 1.2,
        hunch: 0.04,
      });
    case 'golem':
      return mk(id, B, {
        kind: 'golem',
        skin: 0x8f8f86,
        top: 0x8f8f86,
        bottom: 0x7a7a72,
        outfit: 'bare',
        glow: 0xffb35a,
        w: 1.2,
        head: 1.0,
        gait: 1.0,
        energy: 0.6,
      });
    default:
      return null;
  }
}

const SKINS = [0xf0cdb0, 0xe2b08a, 0xd0a07a, 0xb98363, 0x9a6a4a, 0xe8bf9c];
const HAIRS = [0x2a1c16, 0x4a3322, 0x6a3a1e, 0x8a5a2a, 0xb87a3a, 0xc8c4c0, 0x1c1410];
const TOPS = [0x8a4a3a, 0x3a6a7a, 0x4a7a5a, 0x6a5a9a, 0xb4793a, 0x2f5a8a, 0x8a3a5a, 0x5a6a3a];
const BOTTOMS = [0x3a4a5a, 0x4a4038, 0x3a3a50, 0x44503e, 0x5a4a3a];
const STYLES: HairStyle[] = ['short', 'bob', 'long', 'bun', 'curly', 'pony', 'wild'];
const OUTFITS: Outfit[] = ['coat', 'sweater', 'tunic', 'dress', 'apron', 'overalls', 'robe'];
const HATS: Hat[] = ['none', 'none', 'beanie', 'cap', 'brim', 'bonnet', 'bandana'];

function generic(id: string, body: BodyType): Look {
  const R = rng(hash32(id));
  const pick = <T>(a: T[]): T => a[Math.floor(R() * a.length)]!;
  return mk(id, body, {
    kind: 'human',
    skin: pick(SKINS),
    hair: pick(STYLES),
    hairCol: pick(HAIRS),
    top: pick(TOPS),
    top2: 0xe6d8b0,
    bottom: pick(BOTTOMS),
    outfit: pick(OUTFITS),
    hat: pick(HATS),
    hatCol: pick(TOPS),
    glasses: R() < 0.2,
    head: 1.05 + R() * 0.15,
    seed: R(),
  });
}

function quadFor(id: string): QuadLook {
  const seed = (hash32(id) % 1000) / 1000;
  const sp: Record<string, QuadSpecies> = {
    pig: 'pig',
    cow: 'cow',
    sheep: 'sheep',
    wolf: 'wolf',
    cat: 'cat',
    llama: 'llama',
    hamm: 'coinpig',
    slinky: 'springdog',
    bullseye: 'horse',
    horse: 'horse',
    dog: 'dog',
    fox: 'fox',
    goat: 'goat',
  };
  const s = sp[id];
  if (s) {
    const q = quadPreset(s, seed);
    const T = TALL[id];
    if (T !== undefined) {
      const k = (T * 0.62) / (q.legH + q.r * 1.8 + q.neck * 0.5);
      return { ...q, len: q.len * k, r: q.r * k, legH: q.legH * k, neck: q.neck * k };
    }
    return q;
  }
  const opts: QuadSpecies[] = ['dog', 'fox', 'goat', 'cat', 'wolf'];
  return quadPreset(opts[hash32(id) % opts.length]!, seed);
}

export function specFor(id: string, body: BodyType, hero: boolean): Spec {
  const seed = (hash32(id) % 1000) / 1000;
  switch (body) {
    case 'quad':
      return { fam: 'quad', look: quadFor(id) };
    case 'bird': {
      const kinds: BirdLook['kind'][] = ['chicken', 'duck', 'finch', 'owl', 'goose'];
      const k: BirdLook['kind'] =
        id === 'chicken' ? 'chicken' : id === 'duck' ? 'duck' : kinds[hash32(id) % kinds.length]!;
      const b = birdPreset(k, seed);
      const T = TALL[id];
      return { fam: 'bird', look: T ? { ...b, size: b.size * Math.max(0.7, T / 1) } : b };
    }
    case 'blob': {
      const H = heightFor(id, 'blob');
      if (id === 'creeper_king')
        return { fam: 'blob', look: { kind: 'king', H, body: 0x849143, body2: 0x87bc51, glow: 0xffa24a, seed } };
      if (id === 'creeper' || id === 'mini_creeper')
        return { fam: 'blob', look: { kind: 'moss', H, body: 0x6a7a42, body2: 0x4f7a34, glow: 0xffa24a, seed } };
      const ks: BlobLook['kind'][] = ['gloop', 'shroom', 'moss'];
      const kind = ks[hash32(id) % 3]!;
      const cols = [0x6aa8a0, 0xc2605a, 0x7a9ad0, 0xb48ad0];
      const c = cols[hash32(id + 'c') % cols.length]!;
      return {
        fam: 'blob',
        look: {
          kind,
          H,
          body: kind === 'moss' ? 0x6a7a42 : c,
          body2: kind === 'gloop' ? j(c, 1.3) : 0x4f7a34,
          glow: 0xffa24a,
          seed,
        },
      };
    }
    case 'spider': {
      const jockey = id === 'spider_jockey';
      return {
        fam: 'spider',
        look: {
          H: heightFor(id, 'spider') * (jockey ? 1.1 : 1),
          body: jockey ? 0x49436a : 0x59404a,
          body2: jockey ? 0x8466aa : 0x9d4d41,
          eye: jockey ? 0xffb84a : 0xff6a3a,
          seed,
          rider: jockey,
          legSpread: 1.0,
        },
      };
    }
    default: {
      const look = named(id) ?? generic(id, 'biped');
      if (hero)
        return {
          fam: 'biped',
          look: { ...look, hq: true, star: look.star ?? true, energy: (look.energy ?? 1) * 1.05 },
        };
      return { fam: 'biped', look };
    }
  }
}
