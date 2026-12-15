// The static HD score table: every draw path, its score at the 1080, 1440 and 2160 drawing buffers with pass, amber
// or fail, the colour column for lossy WebP art, and a summary by group. One score for this, tools/hd/walk.ts and the
// in-game overlay: src/debug/hdscore.ts.
//   node tools/hd/score.ts [--out DIR] [--root REPO] [--check] [--write-allow]
// --out: where score.csv and summary.txt go (default test-results/hd). --check: exit 1 when a draw path fails at a
// buffer and is not on tools/hd/allow-fails.txt (today's fails), or a qualified 4K path falls below a pass.
// --write-allow: rewrite that list from today's tree. --root: score another copy of the repo (used by tests).
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { colourOf, detailFactor, type Mark, markOf, scoreAt, TIERS, type Tier } from '../../src/debug/hdscore.ts';
import { type TexelRow, texelRows } from './texel.mjs';

const ROOT = resolve(import.meta.dirname, '../..');
const ALLOW = resolve(import.meta.dirname, 'allow-fails.txt');
const argv = process.argv.slice(2);
const arg = (k: string, d: string) => (argv.includes(k) ? resolve(argv[argv.indexOf(k) + 1]!) : d);
const OUT = arg('--out', resolve(ROOT, 'test-results/hd'));
const REPO = arg('--root', ROOT);

/** The groups the owner reads, from the texel table's finer groups. */
export function groupOf(texelGroup: string): string {
  const map: Record<string, string> = {
    ground: 'ground',
    water: 'water',
    trees: 'trees',
    'ground foliage': 'underbrush',
    objects: 'objects',
    stones: 'objects',
    buildings: 'buildings',
    'buildings (unused atlas copy)': 'buildings',
    characters: 'characters',
    mobs: 'mobs',
    'UI: talk portraits': 'portraits',
    'cutscene backdrops': 'backdrops',
    'items and icons (world)': 'icons',
    'UI: icons': 'icons',
    'UI: menu puppets': 'menu puppets',
    'effects and held tools': 'effects',
  };
  const g = map[texelGroup];
  if (!g) throw new Error('unknown texel group: ' + texelGroup);
  return g;
}
const GROUPS = [
  'ground',
  'water',
  'trees',
  'underbrush',
  'objects',
  'buildings',
  'characters',
  'mobs',
  'portraits',
  'backdrops',
  'icons',
  'menu puppets',
  'effects',
];

interface Scored {
  row: TexelRow;
  group: string;
  id: string;
  s: Record<Tier, number>;
  m: Record<Tier, Mark>;
  colour: Record<Tier, number | null>;
}

/**
 * The r1080 a buffer of the given lines draws: the 2x sprite frame from its sprLines up (src/game/hdAtlas.ts), else
 * the outdoor ground's dense set above 1080 lines, else the 1x picture.
 */
export function rowR1080(row: TexelRow, lines: number): number {
  if (row.r1080spr !== undefined && row.sprLines !== undefined && lines >= row.sprLines) return row.r1080spr;
  return lines > 1080 && row.r1080hd !== undefined ? row.r1080hd : row.r1080;
}

const { rows } = await texelRows(REPO);
const scored: Scored[] = rows.map((row) => {
  const name = row.frame || row.key;
  // the texel table rounds r1080 to two places; the eye check scored from the same rounded value
  const s = {} as Record<Tier, number>;
  const m = {} as Record<Tier, Mark>;
  const colour = {} as Record<Tier, number | null>;
  for (const T of TIERS) {
    s[T] = scoreAt(rowR1080(row, T), T, name);
    m[T] = markOf(s[T], T);
    colour[T] = colourOf(s[T], row.file);
  }
  return { row, group: groupOf(row.group), id: [row.group, row.kind, row.key, row.frame].join('|'), s, m, colour };
});

const q = (v: unknown) => {
  const t = String(v ?? '');
  return /[",\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t;
};
const f2 = (v: number | null) => (v === null ? '' : v.toFixed(2));
const csv = [
  'group,texel_group,kind,key,frame,native,drawn_logical,space,count,detail_factor,score1080,mark1080,score1440,mark1440,score2160,mark2160,colour1080,colour1440,colour2160,file,code,note',
];
for (const r of scored)
  csv.push(
    [
      r.group,
      r.row.group,
      r.row.kind,
      r.row.key,
      r.row.frame,
      r.row.native,
      r.row.drawn,
      r.row.space,
      r.row.count,
      detailFactor(r.row.frame || r.row.key),
      f2(r.s[1080]),
      r.m[1080],
      f2(r.s[1440]),
      r.m[1440],
      f2(r.s[2160]),
      r.m[2160],
      f2(r.colour[1080]),
      f2(r.colour[1440]),
      f2(r.colour[2160]),
      r.row.file,
      r.row.code,
      r.row.note,
    ]
      .map(q)
      .join(','),
  );

const count = (list: Scored[], T: Tier) => {
  const c = { pass: 0, amber: 0, fail: 0 };
  for (const r of list) c[r.m[T]]++;
  return c;
};
const S: string[] = [];
S.push('HD score: texels per device pixel at the drawing buffer. Pass 1.0 (amber from 0.8) on 1080 lines,');
S.push('0.75 (amber from 0.5) on 1440 and 2160. Bridges x0.67. Colour = score / 2 for lossy WebP art.');
S.push('draw paths ' + scored.length);
for (const T of TIERS) {
  const c = count(scored, T);
  S.push(T + ': pass ' + c.pass + ', amber ' + c.amber + ', fail ' + c.fail);
}
S.push('');
S.push('group'.padEnd(14) + 'rows  1080 p/a/f    1440 p/a/f    2160 p/a/f    worst2160  median2160');
for (const g of GROUPS) {
  const list = scored.filter((r) => r.group === g);
  if (!list.length || list.some((r) => TIERS.some((tier) => !Number.isFinite(r.s[tier])))) {
    throw new Error(`Missing or invalid HD scores for ${g}`);
  }
  const v = list.map((r) => r.s[2160]).sort((a, b) => a - b);
  const pf = (T: Tier) => {
    const c = count(list, T);
    return (c.pass + '/' + c.amber + '/' + c.fail).padEnd(14);
  };
  S.push(
    g.padEnd(14) +
      String(list.length).padEnd(6) +
      pf(1080) +
      pf(1440) +
      pf(2160) +
      v[0]!.toFixed(2).padEnd(11) +
      v[Math.floor(v.length / 2)]!.toFixed(2),
  );
}

mkdirSync(OUT, { recursive: true });
writeFileSync(resolve(OUT, 'score.csv'), csv.join('\n') + '\n');
writeFileSync(resolve(OUT, 'summary.txt'), S.join('\n') + '\n');
console.log(S.join('\n'));
console.log('wrote ' + resolve(OUT, 'score.csv'));

const fails = scored.flatMap((r) =>
  TIERS.filter((T) => r.m[T] === 'fail').map((T) => T + '\t' + r.id.replace(/ \(\d+(?: icons)?\)/g, '')),
);
if (argv.includes('--write-allow')) {
  writeFileSync(
    ALLOW,
    '# Draw paths that fail the HD score today (tools/hd/score.ts --check). One line each: buffer lines, then\n' +
      '# texel group|kind|key|frame. Remove a line when its art is fixed; never add one to let a new soft texture in.\n' +
      [...new Set(fails)].sort().join('\n') +
      '\n',
  );
  console.log('allow list: ' + fails.length + ' fails written to ' + ALLOW);
}
if (argv.includes('--check')) {
  const allowed = new Set(
    readFileSync(ALLOW, 'utf8')
      .split('\n')
      .filter((l) => l && !l.startsWith('#')),
  );
  const fresh = [...new Set(fails)].filter((f) => !allowed.has(f));
  if (fresh.length) {
    console.log('HD CHECK FAIL: ' + fresh.length + ' draw path(s) fail and are not on tools/hd/allow-fails.txt');
    for (const f of fresh) console.log('  ' + f.replace('\t', ' '));
  }
  const below4kTarget = scored.filter((r) => r.row.require4kPass && r.m[2160] !== 'pass');
  if (below4kTarget.length) {
    console.log('HD CHECK FAIL: qualified 4K draw path(s) fall below the required passing mark');
    for (const r of below4kTarget) console.log('  ' + r.id + ' scores ' + r.s[2160].toFixed(2));
  }
  if (fresh.length || below4kTarget.length) process.exit(1);
  console.log('HD CHECK PASS: ' + fails.length + ' fails, all on the allow list');
}
