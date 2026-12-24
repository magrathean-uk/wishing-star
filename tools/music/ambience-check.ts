// Plays the region ambience and the music layers through a real Web Audio engine, offline and silent (D184): a
// headless browser renders every ambience bed for 8 seconds, then a region tune sparse and full, and compares the
// levels as the game mixes them (music at its default setting through the music bus, ambience through its own).
// Fails on any audio error, on clipping, on a silent bed, on a bed louder than the music it sits under, on a full
// layer that adds nothing, or on little sounds left alive after a bed has faded out.
//   node tools/music/ambience-check.ts --url http://127.0.0.1:<dev server port>/   (a Vite dev server of this repo)
import { chromium } from '@playwright/test';

const at = process.argv.indexOf('--url');
const url = (at < 0 ? undefined : process.argv[at + 1]) ?? 'http://127.0.0.1:5173/';
const browser = await chromium.launch({
  ...(process.env.WS_BUNDLED_BROWSER ? {} : { channel: 'chrome' as const }),
  headless: true,
  args: ['--mute-audio', '--autoplay-policy=no-user-gesture-required'],
});
const page = await browser.newPage();
const errors: string[] = [];
page.on('pageerror', (e) => errors.push(String(e)));
// Keep Phaser and Three out of the frame timings. Use the dev server origin
// so the real modules and their audio assets still load through Vite.
const testPage = new URL('?test=music', url).href;
await page.route(testPage, (route) => route.fulfill({ contentType: 'text/html', body: '<title>Audio test</title>' }));
await page.goto(testPage);
const r = await page.evaluate(async () => {
  const { AmbiencePlayer, BEDS } = await import('/src/game/ambience.ts' as string);
  const { MusicPlayer, FADE_PLACE } = await import('/src/game/musicplayer.ts' as string);
  const RATE = 48000;
  const rms = (d: Float32Array, a: number, b: number) => {
    let sq = 0;
    let pk = 0;
    for (let i = Math.floor(a * RATE); i < b * RATE; i++) {
      sq += d[i]! * d[i]!;
      pk = Math.max(pk, Math.abs(d[i]!));
    }
    return { rms: Math.sqrt(sq / ((b - a) * RATE)), pk };
  };
  const log: string[] = [];
  const beds: Record<string, { rms: number; pk: number; left: number }> = {};
  for (const id of Object.keys(BEDS)) {
    const LEN = 12;
    const ctx = new OfflineAudioContext(2, RATE * LEN, RATE);
    const p = new AmbiencePlayer(ctx, ctx.destination);
    p.want(id, 0.5);
    await p.beds[0].loaded;
    if (p.beds[0].procedural) log.push('Recording failed for ' + id);
    for (let k = 1; k < LEN * 20; k++) {
      void ctx.suspend(k / 20).then(() => {
        try {
          if (k === 180) p.want('', 1);
          p.tick();
        } catch (e) {
          log.push(`ERROR ${id} ${e}`);
        }
        void ctx.resume();
      });
    }
    const buf = await ctx.startRendering();
    const s = rms(buf.getChannelData(0), 1, 9);
    beds[id] = { ...s, left: p.spots + p.beds.length };
  }
  // the music: home sparse for 8 s, then the full layer brought in
  const LEN = 20;
  const ctx = new OfflineAudioContext(1, RATE * LEN, RATE);
  const p = new MusicPlayer(ctx, ctx.destination);
  if (!(await p.instruments.loaded)) throw new Error('Instrument bank failed to load');
  p.fresh = 0;
  p.want('home', FADE_PLACE);
  for (let k = 1; k < LEN * 20; k++) {
    void ctx.suspend(k / 20).then(() => {
      try {
        if (k === 160) p.layer(1);
        p.tick();
      } catch (e) {
        log.push(`ERROR music ${e}`);
      }
      void ctx.resume();
    });
  }
  const buf = await ctx.startRendering();
  const d = buf.getChannelData(0);
  return { log, beds, sparse: rms(d, 2, 8), full: rms(d, 13, 20) };
});
// main-thread cost per frame with a live audio context: the music alone (as before D184) and music with ambience,
// each for 15 seconds of animation frames while a region tune and the busiest bed (the crackling hearth) play
const cost = await page.evaluate(async () => {
  const { AmbiencePlayer } = await import('/src/game/ambience.ts' as string);
  const { MusicPlayer, FADE_PLACE } = await import('/src/game/musicplayer.ts' as string);
  const ctx = new AudioContext();
  await ctx.resume();
  const out = ctx.createGain();
  out.gain.value = 0;
  out.connect(ctx.destination);
  const measure = async (withAmb: boolean) => {
    const m = new MusicPlayer(ctx, out);
    await m.instruments.loaded;
    m.want('home', FADE_PLACE);
    const a = new AmbiencePlayer(ctx, out);
    if (withAmb) a.want('hearth');
    const ms: number[] = [];
    await new Promise<void>((done) => {
      const step = () => {
        const t0 = performance.now();
        m.tick();
        if (withAmb) a.tick();
        ms.push(performance.now() - t0);
        if (ms.length < 900) requestAnimationFrame(step);
        else done();
      };
      requestAnimationFrame(step);
    });
    m.want('', 0.1);
    a.want('', 0.1);
    ms.sort((x, y) => x - y);
    const mean = ms.reduce((x, y) => x + y, 0) / ms.length;
    return { mean, p95: ms[Math.floor(ms.length * 0.95)]!, max: ms[ms.length - 1]!, state: ctx.state };
  };
  const before = await measure(false);
  const after = await measure(true);
  await ctx.close();
  return { before, after };
});
console.log(
  `tick ms per frame (${cost.after.state}): music only mean ${cost.before.mean.toFixed(4)} p95 ${cost.before.p95.toFixed(3)} max ${cost.before.max.toFixed(2)}; with ambience mean ${cost.after.mean.toFixed(4)} p95 ${cost.after.p95.toFixed(3)} max ${cost.after.max.toFixed(2)}`,
);
// the game's default mix: music 0.6 x 0.5 on its bus, ambience 0.8 x 0.9 on its own
const music = r.sparse.rms * 0.3;
let ok = !errors.length && !r.log.length && r.full.rms > r.sparse.rms * 1.05 && r.full.pk < 0.9;
console.log(
  `music home: sparse rms ${r.sparse.rms.toFixed(4)}, full rms ${r.full.rms.toFixed(4)}, peak ${r.full.pk.toFixed(3)}`,
);
for (const [id, b] of Object.entries(r.beds)) {
  const amb = b.rms * 0.72;
  const ratio = amb / music;
  const bad = b.rms < 0.002 || b.pk > 0.9 || ratio > 1 || b.left > 0;
  if (bad) ok = false;
  console.log(
    `${bad ? 'BAD ' : ''}${id}: rms ${b.rms.toFixed(4)} peak ${b.pk.toFixed(3)} vs music ${ratio.toFixed(2)} left ${b.left}`,
  );
}
console.log(ok ? 'AMBIENCE BROWSER OK' : `AMBIENCE BROWSER BAD ${errors.join(' ')} ${r.log.join(' ')}`);
process.exitCode = ok ? 0 : 1;
await browser.close();
