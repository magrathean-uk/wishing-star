// Builds the foley audio sprite from the CC0 .ogg files in art/src/foley/ (offline, deterministic):
//   node tools/music/foley.ts           writes src/game/foley.mp3 and src/game/foleyIndex.json
//   node tools/music/foley.ts --check   rebuilds in memory, compares with the files on disk and checks the mp3
//
// Each clip in src/game/foleyPlan.ts is decoded by ffmpeg to mono 32 kHz, filtered, trimmed, faded and levelled in
// plain JS (same input, same bytes), laid end to end with silent gaps and encoded once as a mono CBR mp3. The index
// holds each clip's start and length in samples, so the game can play a clip with source.start(when, offset, length).
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CLIPS, type ClipDef, GAP, LEAD, SPRITE_RATE } from '../../src/game/foleyPlan.ts';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
export const SOUND_DIR = resolve(ROOT, 'art/src/foley');
export const MP3_PATH = resolve(ROOT, 'src/game/foley.mp3');
export const INDEX_PATH = resolve(ROOT, 'src/game/foleyIndex.json');
const FFMPEG = process.env.FFMPEG ?? 'ffmpeg';
export const BITRATE = 64;
/** no clip may peak above this after conditioning (about -1.9 dBFS): headroom for mp3 overshoot and layering */
export const CEIL = 0.8;
const WIN = Math.round(SPRITE_RATE * 0.12);

export interface SpriteIndex {
  v: 1;
  rate: number;
  bitrate: number;
  /** total samples in the sprite */
  samples: number;
  bytes: number;
  /** sha256 of the 16-bit PCM before encoding and of the mp3 file */
  pcm: string;
  mp3: string;
  /** id -> [start, length] in samples */
  clips: Record<string, [number, number]>;
}
export interface ClipStat {
  id: string;
  seconds: number;
  /** loudest 120 ms RMS (dBFS) and peak (dBFS) after conditioning */
  db: number;
  peakDb: number;
}
export interface Built {
  pcm: Int16Array;
  index: Omit<SpriteIndex, 'bytes' | 'mp3'>;
  stats: ClipStat[];
}

const sha = (b: Uint8Array): string => createHash('sha256').update(b).digest('hex');
const dB = (x: number): number => 20 * Math.log10(Math.max(x, 1e-9));

function ffmpeg(args: string[], input?: Uint8Array): Buffer {
  const r = spawnSync(FFMPEG, ['-hide_banner', '-loglevel', 'error', ...args], { input, maxBuffer: 1 << 28 });
  if (r.error || r.status !== 0) throw new Error(`ffmpeg ${args.join(' ')} failed: ${r.error ?? r.stderr}`);
  return r.stdout;
}

/** a file as mono float samples at the sprite rate (ffmpeg's decoder and resampler are deterministic) */
export function decode(path: string): Float64Array {
  const out = ffmpeg(['-i', path, '-ac', '1', '-ar', String(SPRITE_RATE), '-f', 'f32le', '-']);
  const f = new Float32Array(out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength));
  return Float64Array.from(f);
}

/** cubic Hermite resample: `rate` 0.85 gives a longer, lower copy */
function resample(x: Float64Array, rate: number): Float64Array {
  const n = Math.floor((x.length - 1) / rate);
  const y = new Float64Array(n);
  const at = (i: number): number => x[Math.min(x.length - 1, Math.max(0, i))]!;
  for (let k = 0; k < n; k++) {
    const p = k * rate;
    const i = Math.floor(p);
    const t = p - i;
    const a = at(i - 1);
    const b = at(i);
    const c = at(i + 1);
    const d = at(i + 2);
    y[k] = b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
  }
  return y;
}

/** RBJ second-order Butterworth filter */
function biquad(x: Float64Array, kind: 'lp' | 'hp', fc: number): Float64Array {
  const w = (2 * Math.PI * fc) / SPRITE_RATE;
  const cs = Math.cos(w);
  const al = Math.sin(w) / (2 * Math.SQRT1_2);
  const lp = kind === 'lp';
  const b0 = (lp ? 1 - cs : 1 + cs) / 2;
  const b1 = lp ? 1 - cs : -(1 + cs);
  const a0 = 1 + al;
  const [nb0, nb1, na1, na2] = [b0 / a0, b1 / a0, (-2 * cs) / a0, (1 - al) / a0];
  const y = new Float64Array(x.length);
  let x1 = 0;
  let x2 = 0;
  let y1 = 0;
  let y2 = 0;
  for (let i = 0; i < x.length; i++) {
    const v = x[i]!;
    const o = nb0 * v + nb1 * x1 + nb0 * x2 - na1 * y1 - na2 * y2;
    x2 = x1;
    x1 = v;
    y2 = y1;
    y1 = o;
    y[i] = o;
  }
  return y;
}

const peakOf = (x: Float64Array): number => {
  let p = 0;
  for (const v of x) p = Math.max(p, Math.abs(v));
  return p;
};

/** loudest 120 ms window (energy over the window, zeros past the end): the yardstick the ZzFX levels were read in */
export function loudest(x: Float64Array): number {
  let best = 0;
  const hop = Math.round(SPRITE_RATE * 0.01);
  for (let i = 0; i < Math.max(1, x.length); i += hop) {
    let q = 0;
    for (let j = i; j < Math.min(x.length, i + WIN); j++) q += x[j]! * x[j]!;
    best = Math.max(best, q / WIN);
  }
  return 10 * Math.log10(best + 1e-12);
}

/** one clip, ready for the sprite */
export function condition(def: ClipDef, raw: Float64Array): Float64Array {
  let x = raw;
  if (def.from !== undefined || def.to !== undefined) {
    x = x.slice(
      Math.round((def.from ?? 0) * SPRITE_RATE),
      def.to === undefined ? x.length : Math.round(def.to * SPRITE_RATE),
    );
  }
  if (def.rate && def.rate !== 1) x = resample(x, def.rate);
  if (def.hp) x = biquad(x, 'hp', def.hp);
  if (def.lp) x = biquad(x, 'lp', def.lp);
  // trim: from just before the first hit to where the tail falls under the threshold (or `max` after the hit)
  const peak = peakOf(x);
  if (peak === 0) throw new Error(`${def.id}: silent source ${def.src}`);
  let start = 0;
  while (Math.abs(x[start]!) < peak * 0.04) start++;
  start = Math.max(0, start - Math.round(SPRITE_RATE * 0.002));
  const w = Math.round(SPRITE_RATE * 0.004);
  const floor = peak * 10 ** ((def.tail ?? -46) / 20);
  let end = x.length;
  for (; end > start + w; end -= w) {
    let q = 0;
    for (let j = end - w; j < end; j++) q += x[j]! * x[j]!;
    if (Math.sqrt(q / w) > floor) break;
  }
  if (def.max) end = Math.min(end, start + Math.round(def.max * SPRITE_RATE));
  let y = x.slice(start, end);
  // fades: a hair in so no click, a raised-cosine out so no chop
  const fin = Math.min(y.length >> 2, Math.round(SPRITE_RATE * 0.0015));
  const fout = Math.min(y.length >> 1, Math.round(SPRITE_RATE * ((def.fade ?? 25) / 1000)));
  for (let i = 0; i < fin; i++) y[i] = y[i]! * (0.5 - 0.5 * Math.cos((Math.PI * i) / fin));
  for (let i = 0; i < fout; i++)
    y[y.length - 1 - i] = y[y.length - 1 - i]! * (0.5 - 0.5 * Math.cos((Math.PI * i) / fout));
  // level: to the target window RMS, but never over the ceiling
  let g = 10 ** ((def.db - loudest(y)) / 20);
  g = Math.min(g, CEIL / peakOf(y));
  y = y.map((v) => v * g);
  return y;
}

/** every clip conditioned and laid out; deterministic for the same sources and ffmpeg */
export function build(): Built {
  const parts: Float64Array[] = [];
  const clips: Record<string, [number, number]> = {};
  const stats: ClipStat[] = [];
  const cache = new Map<string, Float64Array>();
  let pos = Math.round(LEAD * SPRITE_RATE);
  const gap = Math.round(GAP * SPRITE_RATE);
  for (const def of CLIPS) {
    if (clips[def.id]) throw new Error(`duplicate clip ${def.id}`);
    const path = resolve(SOUND_DIR, def.src);
    if (!existsSync(path)) throw new Error(`${def.id}: missing source ${def.src}`);
    let raw = cache.get(path);
    if (!raw) cache.set(path, (raw = decode(path)));
    const y = condition(def, raw);
    clips[def.id] = [pos, y.length];
    parts.push(y);
    stats.push({ id: def.id, seconds: y.length / SPRITE_RATE, db: loudest(y), peakDb: dB(peakOf(y)) });
    pos += y.length + gap;
  }
  const total = pos;
  const f = new Float64Array(total);
  let at = Math.round(LEAD * SPRITE_RATE);
  for (const y of parts) {
    f.set(y, at);
    at += y.length + gap;
  }
  const pcm = new Int16Array(total);
  for (let i = 0; i < total; i++) pcm[i] = Math.max(-32768, Math.min(32767, Math.round(f[i]! * 32767)));
  const digest = sha(new Uint8Array(pcm.buffer));
  return { pcm, stats, index: { v: 1, rate: SPRITE_RATE, bitrate: BITRATE, samples: total, pcm: digest, clips } };
}

/** mono CBR mp3, no tags except the Xing/LAME header that tells decoders the exact delay */
export function encode(pcm: Int16Array, out: string): void {
  ffmpeg(
    [
      '-y',
      '-f',
      's16le',
      '-ar',
      String(SPRITE_RATE),
      '-ac',
      '1',
      '-i',
      '-',
      '-c:a',
      'libmp3lame',
      '-b:a',
      `${BITRATE}k`,
      '-compression_level',
      '0',
      '-ac',
      '1',
      '-id3v2_version',
      '0',
      '-write_id3v1',
      '0',
      '-fflags',
      '+bitexact',
      '-flags:a',
      '+bitexact',
      '-f',
      'mp3',
      out,
    ],
    new Uint8Array(pcm.buffer, pcm.byteOffset, pcm.byteLength),
  );
}

export function formatIndex(i: SpriteIndex): string {
  const rows = Object.entries(i.clips).map(([k, v]) => `    ${JSON.stringify(k)}: [${v[0]}, ${v[1]}]`);
  const head = (['v', 'rate', 'bitrate', 'samples', 'bytes', 'pcm', 'mp3'] as const)
    .map((k) => `  ${JSON.stringify(k)}: ${JSON.stringify(i[k])}`)
    .join(',\n');
  return `{\n${head},\n  "clips": {\n${rows.join(',\n')}\n  }\n}\n`;
}

export interface Report {
  /** peak of the decoded mp3, dBFS */
  peakDb: number;
  /** samples the decoder's output differs from the PCM in length (0 when ffmpeg honours the LAME delay tag) */
  lengthDelta: number;
  /** best alignment lag (samples) between decoded mp3 and the PCM; 0 means index offsets are exact */
  lag: number;
  /** quietest and loudest clip after encoding, as dB difference from its pre-encode level */
  worstClipDelta: number;
  /** loudest sample in the gaps between clips (dBFS), away from the clip edges */
  gapDb: number;
  problems: string[];
}

/** decode the mp3 again and compare with the PCM that went in */
export function verify(mp3Path: string, built: Built): Report {
  const out = ffmpeg(['-i', mp3Path, '-ac', '1', '-ar', String(SPRITE_RATE), '-f', 'f32le', '-']);
  const dec = new Float32Array(out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength));
  const src = built.pcm;
  const problems: string[] = [];
  const lengthDelta = dec.length - src.length;
  // alignment: cross-correlate the first clip's span
  const [s0, l0] = Object.values(built.index.clips)[0]!;
  let lag = 0;
  let best = -Infinity;
  for (let d = -2400; d <= 2400; d += 1) {
    let acc = 0;
    for (let i = s0; i < s0 + Math.min(l0, 4000); i += 2) acc += (src[i]! / 32768) * (dec[i + d] ?? 0);
    if (acc > best) {
      best = acc;
      lag = d;
    }
  }
  let peak = 0;
  for (const v of dec) peak = Math.max(peak, Math.abs(v));
  const peakDb = dB(peak);
  if (peak > 0.95) problems.push(`decoded peak ${peakDb.toFixed(2)} dBFS is too close to clipping`);
  if (lag !== 0) problems.push(`decoded mp3 is ${lag} samples off the PCM: the index would be misaligned`);
  let worst = 0;
  const ids = Object.keys(built.index.clips);
  const entries = Object.values(built.index.clips);
  entries.forEach(([s, l], k) => {
    let a = 0;
    let b = 0;
    for (let i = s; i < s + l; i++) {
      a += (src[i]! / 32768) ** 2;
      b += (dec[i + lag] ?? 0) ** 2;
    }
    const d = 10 * Math.log10((b + 1e-12) / (a + 1e-12));
    if (Math.abs(d) > Math.abs(worst)) worst = d;
    if (Math.abs(d) > 1.5) problems.push(`${ids[k]} changed ${d.toFixed(2)} dB through the encoder`);
  });
  let gap = 0;
  const guard = Math.round(SPRITE_RATE * 0.07);
  for (let k = 0; k + 1 < entries.length; k++) {
    const from = entries[k]![0] + entries[k]![1] + guard;
    const to = entries[k + 1]![0] - guard;
    for (let i = from; i < to; i++) gap = Math.max(gap, Math.abs(dec[i + lag] ?? 0));
  }
  const gapDb = dB(gap);
  if (gapDb > -50) problems.push(`gaps between clips are not silent (${gapDb.toFixed(1)} dBFS)`);
  return { peakDb, lengthDelta, lag, worstClipDelta: worst, gapDb, problems };
}

function main(): void {
  const check = process.argv.includes('--check');
  const built = build();
  if (check) {
    const disk = JSON.parse(readFileSync(INDEX_PATH, 'utf8')) as SpriteIndex;
    const bad: string[] = [];
    if (JSON.stringify(disk.clips) !== JSON.stringify(built.index.clips))
      bad.push('clip layout differs from foleyIndex.json');
    if (disk.pcm !== built.index.pcm) bad.push('PCM hash differs (sources or processing changed)');
    if (sha(readFileSync(MP3_PATH)) !== disk.mp3) bad.push('foley.mp3 does not match the hash in foleyIndex.json');
    const rep = verify(MP3_PATH, built);
    bad.push(...rep.problems);
    console.log(JSON.stringify(rep));
    if (bad.length) {
      console.error(bad.join('\n'));
      process.exit(1);
    }
    console.log('foley sprite is current');
    return;
  }
  encode(built.pcm, MP3_PATH);
  const mp3 = readFileSync(MP3_PATH);
  const index: SpriteIndex = { ...built.index, bytes: mp3.length, mp3: sha(mp3) };
  writeFileSync(INDEX_PATH, formatIndex(index));
  const rep = verify(MP3_PATH, built);
  for (const s of built.stats)
    console.log(
      `${s.id.padEnd(16)} ${s.seconds.toFixed(3)}s  ${s.db.toFixed(1)} dB rms120  ${s.peakDb.toFixed(1)} dB peak`,
    );
  console.log(`${CLIPS.length} clips, ${(index.samples / SPRITE_RATE).toFixed(1)} s, ${mp3.length} bytes`);
  console.log(JSON.stringify(rep));
  if (rep.problems.length) {
    console.error(rep.problems.join('\n'));
    process.exit(1);
  }
}

if (import.meta.main) main();
