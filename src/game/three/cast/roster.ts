// The roster: which design each cast id gets. Every named character is an original archetype (species, build,
// outfit, palette) invented here; ids we do not know get a stable design derived from the id, per body type.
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
  | { fam: 'ellie' }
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
  bandit: 2.2,
  chilli: 2.1,
  bingo: 1.5,
  mummy_pig: 2,
  daddy_pig: 2.2,
  george: 1.2,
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

/** Original designs. Nothing here copies a known character: species, palette, outfit and silhouette are all new. */
function named(id: string): Look | null {
  const B: BodyType = 'biped';
  switch (id) {
    // ---- friends and heroes
    case 'koala':
      return mk(id, B, {
        kind: 'koala',
        skin: 0x9a9ba6,
        skin2: 0xe9e2d6,
        top: 0x5c8a68,
        top2: 0xe3d6b4,
        bottom: 0x4a4a54,
        outfit: 'sweater',
        stitched: true,
        star: true,
        head: 1.45,
        w: 1.12,
        energy: 0.9,
      });
    case 'bluey':
      return mk(id, B, {
        kind: 'pup',
        skin: 0xd0a060,
        skin2: 0xf1e3c8,
        top: 0x2f7d7a,
        top2: 0xe4c26a,
        bottom: 0x3b4a58,
        outfit: 'overalls',
        scarf: 0xd9a441,
        tail: true,
        head: 1.3,
        energy: 1.3,
        star: true,
      });
    case 'bing':
      return mk(id, B, {
        kind: 'rabbit',
        skin: 0xb9a89b,
        skin2: 0xf0e6d8,
        top: 0x7a3f6a,
        top2: 0xe0b86a,
        bottom: 0x3a3340,
        outfit: 'sweater',
        tail: true,
        head: 1.35,
        energy: 1.2,
      });
    case 'flop':
      return mk(id, B, {
        kind: 'rabbit',
        skin: 0x8f929c,
        skin2: 0xe8e2d8,
        top: 0xd2a23c,
        bottom: 0x4a4e60,
        outfit: 'tunic',
        hat: 'beanie',
        hatCol: 0x4f7d86,
        tail: true,
        head: 1.4,
        hair: 'bald',
      });
    case 'peppa':
      return mk(id, B, {
        kind: 'pig',
        skin: 0xe6b9a8,
        skin2: 0xd88f8c,
        top: 0xd7a03a,
        top2: 0xfff1cf,
        bottom: 0x3c6e8f,
        outfit: 'overalls',
        hat: 'bandana',
        hatCol: 0x9b3b4a,
        tail: true,
        head: 1.3,
        energy: 1.2,
      });
    case 'woody':
      return mk(id, B, {
        kind: 'doll',
        skin: 0xcf9f72,
        hair: 'short',
        hairCol: 0x4a2f1c,
        top: 0xa4562f,
        top2: 0xe7d6a8,
        bottom: 0x4a5a3a,
        outfit: 'tunic',
        hat: 'cap',
        hatCol: 0x5f7a44,
        stitched: true,
        belt: 0x5a3a24,
        head: 1.25,
      });
    case 'buzz':
      return mk(id, B, {
        kind: 'robot',
        skin: 0x93a3ae,
        top: 0x56697a,
        top2: 0xd8b05a,
        bottom: 0x3b4854,
        outfit: 'armor',
        glow: 0xffc85a,
        star: true,
        head: 1.2,
        w: 1.1,
      });
    case 'jessie':
      return mk(id, B, {
        kind: 'doll',
        skin: 0xe1b48c,
        hair: 'pony',
        hairCol: 0x8a3a22,
        top: 0x4b6a8a,
        top2: 0xe7d6a8,
        bottom: 0x6e4a2e,
        outfit: 'dress',
        hat: 'bandana',
        hatCol: 0xb34a3a,
        stitched: true,
        head: 1.25,
      });
    case 'hello_kitty':
      return mk(id, B, {
        kind: 'cat',
        skin: 0xf0e6d8,
        skin2: 0xf7f0e6,
        top: 0x6a8a6a,
        top2: 0xe8d6a0,
        bottom: 0x4c5a4c,
        outfit: 'dress',
        hat: 'bonnet',
        hatCol: 0xc98a52,
        scarf: 0xd9a441,
        tail: true,
        head: 1.4,
      });
    case 'kuromi':
      return mk(id, B, {
        kind: 'rabbit',
        skin: 0xded8e6,
        skin2: 0xf3eef6,
        top: 0x3b2a4a,
        top2: 0xe6b84a,
        bottom: 0x2a2236,
        outfit: 'tunic',
        hat: 'hood',
        hatCol: 0x3b2a4a,
        star: true,
        tail: true,
        head: 1.35,
      });
    case 'gabby':
      return mk(id, B, {
        kind: 'doll',
        skin: 0xf1d3b8,
        hair: 'curly',
        hairCol: 0x9a5a2e,
        top: 0x2f6f75,
        top2: 0xf4ead0,
        bottom: 0x59463a,
        outfit: 'dress',
        stitched: true,
        head: 1.35,
      });
    case 'paddington':
      return mk(id, B, {
        kind: 'bear',
        skin: 0x8a5a36,
        skin2: 0xc9a077,
        top: 0x2f5d62,
        top2: 0xe0cf9e,
        bottom: 0x4a3a2a,
        outfit: 'coat',
        hat: 'brim',
        hatCol: 0x7a6a2a,
        pack: 0x8a5a3a,
        head: 1.3,
        w: 1.1,
      });
    case 'bob':
      return mk(id, B, {
        kind: 'sprite',
        skin: 0xa89ac4,
        skin2: 0xe8d7a0,
        top: 0x556b8a,
        bottom: 0x3a4660,
        outfit: 'overalls',
        glow: 0xffe08a,
        head: 1.5,
      });
    case 'bandit':
      return mk(id, B, {
        kind: 'pup',
        skin: 0x6f7b87,
        skin2: 0xe4d8c0,
        top: 0x8a5a3a,
        top2: 0xd8c8a0,
        bottom: 0x3e4a56,
        outfit: 'sweater',
        tail: true,
        glasses: true,
        w: 1.1,
        head: 1.15,
      });
    case 'chilli':
      return mk(id, B, {
        kind: 'pup',
        skin: 0xb4693b,
        skin2: 0xf0dfc0,
        top: 0x4a7a6a,
        top2: 0xe6d6a8,
        bottom: 0x3a4a44,
        outfit: 'dress',
        tail: true,
        head: 1.15,
      });
    case 'bingo':
      return mk(id, B, {
        kind: 'pup',
        skin: 0xc4805e,
        skin2: 0xf2e4cc,
        top: 0x8a4a5a,
        top2: 0xf0d89a,
        bottom: 0x3c4a5a,
        outfit: 'overalls',
        hat: 'bow',
        hatCol: 0x4f8a6a,
        tail: true,
        head: 1.35,
      });
    case 'mummy_pig':
      return mk(id, B, {
        kind: 'pig',
        skin: 0xe2ac9c,
        skin2: 0xd48888,
        top: 0x6f8a4a,
        top2: 0xf0e2b8,
        bottom: 0x5a4a3a,
        outfit: 'dress',
        hair: 'none',
        tail: true,
        head: 1.15,
      });
    case 'daddy_pig':
      return mk(id, B, {
        kind: 'pig',
        skin: 0xdba592,
        skin2: 0xce8280,
        top: 0x3a5a7a,
        top2: 0xd8c8a0,
        bottom: 0x4a4038,
        outfit: 'sweater',
        glasses: true,
        tail: true,
        w: 1.3,
        head: 1.1,
      });
    case 'george':
      return mk(id, B, {
        kind: 'pig',
        skin: 0xe6b9a8,
        skin2: 0xd88f8c,
        top: 0x6f9ab0,
        top2: 0xf0e2b8,
        bottom: 0x4a5a6a,
        outfit: 'overalls',
        hat: 'cap',
        hatCol: 0xc7803a,
        tail: true,
        head: 1.4,
      });
    case 'sula':
      return mk(id, B, {
        kind: 'rabbit',
        skin: 0xc2a07c,
        skin2: 0xf0e2c8,
        top: 0xb4543a,
        bottom: 0x4a3a30,
        outfit: 'tunic',
        scarf: 0xe3c46a,
        tail: true,
        head: 1.3,
      });
    case 'pando':
      return mk(id, B, {
        kind: 'bear',
        skin: 0xeee9df,
        skin2: 0x2d2a28,
        top: 0x38483a,
        top2: 0xe0c27a,
        bottom: 0x2d2a28,
        outfit: 'sweater',
        hat: 'bandana',
        hatCol: 0x7a3a3a,
        head: 1.35,
        w: 1.15,
      });
    case 'coco':
      return mk(id, B, {
        kind: 'doll',
        skin: 0xc59a76,
        hair: 'long',
        hairCol: 0x2a1a14,
        top: 0xc4673a,
        top2: 0xf0c84a,
        bottom: 0x4a3a50,
        outfit: 'dress',
        hat: 'bow',
        hatCol: 0xe0a83a,
        stitched: true,
        head: 1.2,
      });
    case 'mama_koala':
      return mk(id, B, {
        kind: 'koala',
        skin: 0x8e8f9a,
        skin2: 0xe6dfd2,
        top: 0x7a6a4a,
        top2: 0xe3d6b4,
        bottom: 0x4a4a54,
        outfit: 'sweater',
        scarf: 0x9a4a4a,
        head: 1.25,
        w: 1.15,
      });
    case 'rex':
      return mk(id, B, {
        kind: 'dino',
        skin: 0x8a9a4a,
        skin2: 0xe6a640,
        top: 0x8a9a4a,
        bottom: 0x8a9a4a,
        outfit: 'bare',
        tail: true,
        head: 1.2,
        w: 1.1,
        hunch: 0.12,
      });
    case 'potato':
      return mk(id, B, {
        kind: 'spud',
        skin: 0xa8794a,
        top: 0x6a7a4a,
        bottom: 0x4a3a2a,
        outfit: 'tunic',
        hat: 'brim',
        hatCol: 0x4a3a2a,
        head: 1.1,
        w: 1.2,
      });
    case 'bo_peep':
      return mk(id, B, {
        kind: 'human',
        skin: 0xf0cfb2,
        hair: 'long',
        hairCol: 0xb87a3a,
        top: 0xb9c6d4,
        top2: 0xf4ead0,
        bottom: 0x6a7f9a,
        outfit: 'dress',
        hat: 'bonnet',
        hatCol: 0xe9dcc0,
        head: 1.12,
      });
    case 'alien':
      return mk(id, B, {
        kind: 'sprite',
        skin: 0xd88a78,
        skin2: 0xf0c07a,
        top: 0x58729a,
        bottom: 0x3a4a68,
        outfit: 'tunic',
        glow: 0xffd45c,
        head: 1.6,
      });
    case 'forky':
      return mk(id, B, {
        kind: 'doll',
        skin: 0xe6d9bc,
        top: 0x8a7a5a,
        bottom: 0x6a5a3a,
        outfit: 'rags',
        stitched: true,
        hair: 'none',
        w: 0.7,
        head: 1.4,
      });
    case 'mimmy':
      return mk(id, B, {
        kind: 'cat',
        skin: 0xf1e1d0,
        skin2: 0xf8f0e4,
        top: 0x8aa7c7,
        top2: 0xf0e0b0,
        bottom: 0x5a6a8a,
        outfit: 'dress',
        hat: 'bow',
        hatCol: 0xe3a23f,
        tail: true,
        head: 1.4,
      });
    case 'baku':
      return mk(id, B, {
        kind: 'tapir',
        skin: 0x6c6c7a,
        skin2: 0xe8e2d4,
        top: 0x6a5aa0,
        top2: 0xe0c27a,
        bottom: 0x3a3650,
        outfit: 'tunic',
        star: true,
        tail: true,
        head: 1.25,
      });
    case 'pandy':
      return mk(id, B, {
        kind: 'bear',
        skin: 0xe9e3d6,
        skin2: 0x3a3430,
        top: 0x7a4a5a,
        top2: 0xe0cf9e,
        bottom: 0x3a3430,
        outfit: 'dress',
        hat: 'bow',
        hatCol: 0xd0a24a,
        head: 1.35,
      });
    case 'cakey':
      return mk(id, B, {
        kind: 'sprite',
        skin: 0xf0d6c0,
        skin2: 0xc4623a,
        top: 0xf2ead8,
        top2: 0xd9a8a0,
        bottom: 0xc7a46a,
        outfit: 'apron',
        hat: 'bonnet',
        hatCol: 0xf6efe0,
        glow: 0xff9a7a,
        head: 1.5,
      });
    case 'mercat':
      return mk(id, B, {
        kind: 'cat',
        skin: 0xb8c4c8,
        skin2: 0xeef2f0,
        top: 0x2f7a86,
        top2: 0xd8e4d8,
        bottom: 0x2a4a58,
        outfit: 'tunic',
        cape: 0x3a7a86,
        tail: true,
        head: 1.25,
      });
    case 'dj_catnip':
      return mk(id, B, {
        kind: 'cat',
        skin: 0x4a4a58,
        skin2: 0xe8e0d0,
        top: 0xb04a6a,
        top2: 0xe8c86a,
        bottom: 0x2a2a36,
        outfit: 'coat',
        hat: 'cap',
        hatCol: 0x2a2a36,
        glasses: true,
        scarf: 0xe8c86a,
        tail: true,
        head: 1.25,
      });
    case 'kitty_fairy':
      return mk(id, B, {
        kind: 'cat',
        skin: 0xf1e8f0,
        skin2: 0xfaf4fa,
        top: 0x9a8ac8,
        top2: 0xf0e6a0,
        bottom: 0x6a5a98,
        outfit: 'dress',
        hat: 'bow',
        hatCol: 0xf0c4d8,
        star: true,
        cape: 0xb8a8e0,
        tail: true,
        head: 1.4,
      });
    // ---- the town
    case 'mum':
      return mk(id, B, {
        kind: 'human',
        skin: 0xe2b08a,
        hair: 'long',
        hairCol: 0x7a5232,
        top: 0x3a7a78,
        top2: 0xe6d6a8,
        bottom: 0x3a4a5a,
        outfit: 'coat',
        head: 1.05,
      });
    case 'dad':
      return mk(id, B, {
        kind: 'human',
        skin: 0xd7a07a,
        hair: 'short',
        hairCol: 0x3a2a20,
        beard: 0x3a2a20,
        top: 0x4a5a7a,
        top2: 0xd8c8a0,
        bottom: 0x4a4038,
        outfit: 'sweater',
        w: 1.15,
        head: 1.0,
      });
    case 'grandad':
      return mk(id, B, {
        kind: 'human',
        skin: 0xd9b090,
        hair: 'bald',
        hairCol: 0xe8e4de,
        beard: 0xe8e4de,
        top: 0x6a5a3a,
        top2: 0xd8c8a0,
        bottom: 0x44403a,
        outfit: 'sweater',
        glasses: true,
        w: 1.1,
        hunch: 0.1,
        gait: 1.5,
        head: 1.0,
      });
    case 'granny':
      return mk(id, B, {
        kind: 'human',
        skin: 0xe6c2a2,
        hair: 'bun',
        hairCol: 0xd8d4d0,
        top: 0x8a4a5a,
        top2: 0xf0e2c4,
        bottom: 0x5a4a50,
        outfit: 'dress',
        glasses: true,
        hunch: 0.08,
        gait: 1.5,
        head: 1.0,
      });
    case 'nanny':
      return mk(id, B, {
        kind: 'human',
        skin: 0xdcb08c,
        hair: 'bun',
        hairCol: 0xc8c4c0,
        top: 0x4a7a5a,
        top2: 0xf0e2c4,
        bottom: 0x4a5a4a,
        outfit: 'apron',
        gait: 1.6,
        head: 1.0,
      });
    case 'aunty':
      return mk(id, B, {
        kind: 'human',
        skin: 0xc78f6a,
        hair: 'curly',
        hairCol: 0x2a1a14,
        top: 0xc4793a,
        top2: 0xf0e0b0,
        bottom: 0x4a3a44,
        outfit: 'dress',
        scarf: 0x3a7a78,
        head: 1.05,
      });
    case 'teacher':
      return mk(id, B, {
        kind: 'human',
        skin: 0xe0b896,
        hair: 'bun',
        hairCol: 0x4a3322,
        top: 0x4a4a62,
        top2: 0xe8dcc0,
        bottom: 0x3a3a4a,
        outfit: 'coat',
        glasses: true,
        belt: 0x4a3a2a,
        head: 1.0,
      });
    case 'robin':
      return mk(id, B, {
        kind: 'human',
        skin: 0xdba682,
        hair: 'wild',
        hairCol: 0x6a3a1e,
        top: 0xb4533a,
        top2: 0xe8d6a8,
        bottom: 0x3a4a5a,
        outfit: 'sweater',
        hat: 'beanie',
        hatCol: 0x4a6a8a,
        head: 1.15,
      });
    case 'sam':
      return mk(id, B, {
        kind: 'human',
        skin: 0xb98363,
        hair: 'curly',
        hairCol: 0x1e140f,
        top: 0xd0a23a,
        top2: 0xf0e4c0,
        bottom: 0x3a4a6a,
        outfit: 'overalls',
        head: 1.15,
      });
    case 'alex':
      return mk(id, B, {
        kind: 'human',
        skin: 0xeac2a0,
        hair: 'short',
        hairCol: 0xa8743a,
        top: 0x4a8a6a,
        top2: 0xe0d8b0,
        bottom: 0x4a4a58,
        outfit: 'coat',
        scarf: 0xb04a4a,
        head: 1.15,
      });
    case 'charlie':
      return mk(id, B, {
        kind: 'human',
        skin: 0xf0cdb0,
        hair: 'bob',
        hairCol: 0x2a1c16,
        top: 0x7a5ab0,
        top2: 0xece0c0,
        bottom: 0x3a3a52,
        outfit: 'tunic',
        hat: 'cap',
        hatCol: 0xc84a4a,
        head: 1.15,
      });
    case 'rumi':
      return mk(id, B, {
        kind: 'human',
        skin: 0xc99a74,
        hair: 'long',
        hairCol: 0x1c1410,
        top: 0x9a3a5a,
        top2: 0xf0d88a,
        bottom: 0x2a3a4a,
        outfit: 'coat',
        star: true,
        head: 1.08,
      });
    case 'mira':
      return mk(id, B, {
        kind: 'human',
        skin: 0xe8bf9c,
        hair: 'pony',
        hairCol: 0x9a5a2a,
        top: 0x2f6a8a,
        top2: 0xe8dcb4,
        bottom: 0x3a3a48,
        outfit: 'tunic',
        belt: 0x6a4a2a,
        head: 1.08,
      });
    case 'zoey':
      return mk(id, B, {
        kind: 'human',
        skin: 0xd1a07a,
        hair: 'bob',
        hairCol: 0x5a2e1e,
        top: 0xc4a43a,
        top2: 0xf0e4c0,
        bottom: 0x3a4a5a,
        outfit: 'sweater',
        hat: 'beanie',
        hatCol: 0x8a3a4a,
        head: 1.12,
      });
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
    case 'joey':
      return mk(id, B, {
        kind: 'pup',
        skin: 0xb89066,
        skin2: 0xf0e0c0,
        top: 0xb89066,
        bottom: 0xb89066,
        outfit: 'bare',
        tail: true,
        head: 1.5,
        energy: 1.4,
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
  if (id === 'ellie') return { fam: 'ellie' };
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
