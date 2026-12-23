// Package 90 (D111): headless proof shots of the island train. The line on the map (before and after the bridges),
// a station, the station list, the train pulling in, riding, getting off, and a part shut by a broken bridge before
// and after it is built. Also logs the frame times during the ride.
// Run: node tools/bot/train90.ts --url http://127.0.0.1:<port>/ --out <dir>
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Page } from '@playwright/test';
import { advanceToPlay, debug, launch, openTitle, sleep, startNewGame, tap, waitFor } from './lib.ts';

const args = process.argv.slice(2);
const arg = (k: string, d = '') => {
  const i = args.indexOf(k);
  return i >= 0 ? (args[i + 1] ?? d) : d;
};
const URL = arg('--url', 'http://127.0.0.1:4290/');
const OUT = resolve(arg('--out', 'test-results/90'));
mkdirSync(OUT, { recursive: true });

const pic = async (page: Page, name: string) => {
  await page.screenshot({ path: resolve(OUT, `${name}.png`) });
  console.log(`  shot ${name}.png`);
};
const rt = (page: Page) =>
  page.evaluate(() => {
    const g = (window as any).__game.g;
    const T = g.rt.train;
    return {
      mode: g.rt.mode as string,
      phase: (T?.phase ?? '') as string,
      d: (T?.d ?? 0) as number,
      len: (T?.len ?? 0) as number,
      x: g.s.x as number,
      y: g.s.y as number,
      ui: String((window as any).__game.scene),
    };
  });

/** Put her on a station's platform, at its end by the sign, facing the sign; flags as given; daytime. */
async function toStation(page: Page, id: string, flags: string[]): Promise<void> {
  await page.evaluate(
    ([sid, fl]) => {
      const g = (window as any).__game.g;
      for (const f of fl as string[]) g.s.flags[f] = 1;
      const st = g.c.railway.stations.find((s: any) => s.id === sid);
      const ax = st.axis === 'h' ? 1 : 0;
      const ay = 1 - ax;
      g.s.area = 'island';
      g.s.x = g.rt.px = st.sx - ax + 0.5;
      g.s.y = g.rt.py = st.sy - ay + 0.5;
      g.s.dir = ax ? 'right' : 'down';
      g.s.time = 0.35;
      g.rt.dirty = true;
      g.rt.spawnT = 1e9;
      for (const m of g.rt.mobs) m.gone = true;
    },
    [id, flags] as [string, string[]],
  );
  await sleep(1500);
}

/** Look at a tile: she stands there (the camera follows her). */
async function lookAt(page: Page, x: number, y: number, flags: Record<string, number>): Promise<void> {
  await page.evaluate(
    ([tx, ty, fl]) => {
      const g = (window as any).__game.g;
      for (const [f, v] of Object.entries(fl as Record<string, number>)) {
        if (v) g.s.flags[f] = 1;
        else delete g.s.flags[f];
      }
      g.s.x = g.rt.px = (tx as number) + 0.5;
      g.s.y = g.rt.py = (ty as number) + 0.5;
      g.rt.dirty = true;
    },
    [x, y, flags] as [number, number, Record<string, number>],
  );
  await sleep(1500);
}

async function main(): Promise<void> {
  const L = await launch('chromium', { width: 1920, height: 1080 });
  const page = L.page;
  const fails: string[] = [];
  try {
    await openTitle(page, URL);
    await startNewGame(page, 'ellie');
    await advanceToPlay(page, 120000);
    await page.evaluate(() => {
      const g = (window as any).__game.g;
      for (const id in g.s.quests) g.s.quests[id].done = true;
      g.s.tracked = '';
      // the whole island found, so the map shows it
      for (const id in g.c.regions) g.s.places[id] = 1;
    });
    // out onto the island (she starts in the cottage)
    await debug(page, 'tp', 'sign_home');
    await sleep(1500);
    // a part shut by a broken bridge (the north bridge, Square to Peppa's Hill), then built
    await lookAt(page, 79, 50, { site_north_bridge: 0 });
    await pic(page, '01-closed-north-bridge');
    await lookAt(page, 79, 50, { site_north_bridge: 1 });
    await pic(page, '02-open-north-bridge');
    // the map: some of the line shut, then all of it open
    await page.evaluate(() => {
      const g = (window as any).__game.g;
      for (const f of ['site_east_bridge', 'slinky_bridge', 'site_footbridge', 'site_raft']) delete g.s.flags[f];
    });
    await tap(page, 'KeyM', 60, 900);
    await pic(page, '03-map-line-part-shut');
    await tap(page, 'KeyM', 60, 600);
    await page.evaluate(() => {
      const g = (window as any).__game.g;
      for (const f of ['site_north_bridge', 'site_east_bridge', 'slinky_bridge', 'site_footbridge', 'site_raft'])
        g.s.flags[f] = 1;
      g.rt.dirty = true;
    });
    await sleep(500);
    await tap(page, 'KeyM', 60, 900);
    await pic(page, '04-map-line-all-open');
    await tap(page, 'KeyM', 60, 600);
    // a station, and Space at its sign: the station list
    await toStation(page, 'home', []);
    await pic(page, '05-station-home');
    await tap(page, 'Space', 60, 900);
    let st = await rt(page);
    if (!st.ui.includes('UI')) fails.push('no UI scene');
    await pic(page, '06-station-picker');
    // choose Sandy Bay: walk the list to it
    for (let i = 0; i < 8; i++) {
      const label = await page.evaluate(() => {
        const ui = (window as any).__game.game.scene.getScene('UI');
        const m = ui?.overlay;
        return m?.stops ? (m.stops[m.sel] as string) : '';
      });
      if (label === 'bay' || label === '') break;
      await tap(page, 'ArrowRight', 60, 250);
    }
    await tap(page, 'Space', 60, 300);
    st = await rt(page);
    if (st.phase !== 'in') fails.push(`after the pick the train is "${st.phase}", not pulling in`);
    await sleep(900);
    await pic(page, '07-train-pulls-in');
    await waitFor(page, () => (window as any).__game.g.rt.train?.phase === 'on', 'climbing in', 5000);
    await sleep(250);
    await pic(page, '08-boarding');
    await waitFor(page, () => (window as any).__game.g.rt.train?.phase === 'ride', 'riding', 5000);
    // frame times while the island scrolls past
    const times: number[] = await page.evaluate(
      () =>
        new Promise<number[]>((done) => {
          const out: number[] = [];
          let last = performance.now();
          const tick = () => {
            const now = performance.now();
            out.push(now - last);
            last = now;
            if (out.length < 240) requestAnimationFrame(tick);
            else done(out);
          };
          requestAnimationFrame(tick);
        }),
    );
    const sorted = [...times].sort((a, b) => a - b);
    const js = await page.evaluate(() => (window as any).__game.perf().js as number);
    console.log(
      `  ride frames: median ${sorted[sorted.length >> 1]!.toFixed(1)} ms, 95th ${sorted[Math.floor(sorted.length * 0.95)]!.toFixed(1)} ms, our code ${js.toFixed(2)} ms`,
    );
    await pic(page, '09-riding');
    await sleep(2500);
    await pic(page, '10-riding-later');
    // (a slow machine can draw past the short moment of climbing out: then she is off already)
    await waitFor(
      page,
      () => {
        const { train } = (window as any).__game.g.rt;
        return !train || train.phase === 'off';
      },
      'climbing out',
      30000,
    );
    await sleep(200);
    await pic(page, '11-getting-off');
    await waitFor(page, () => !(window as any).__game.g.rt.train, 'off the train', 5000);
    await sleep(500);
    await pic(page, '12-off-at-bay');
    st = await rt(page);
    if (st.mode !== 'play') fails.push(`after the ride the mode is ${st.mode}`);
    // a long ride, skipped with held X
    await toStation(page, 'bay', []);
    await tap(page, 'Space', 60, 900);
    await tap(page, 'Space', 60, 300);
    await waitFor(page, () => (window as any).__game.g.rt.train?.phase === 'ride', 'riding', 6000);
    await sleep(1000);
    await page.keyboard.down('KeyX');
    await sleep(400);
    await pic(page, '13-hold-x-to-skip');
    await sleep(900);
    await page.keyboard.up('KeyX');
    await waitFor(page, () => !(window as any).__game.g.rt.train, 'skipped to the end', 4000);
    await sleep(400);
    await pic(page, '14-skipped-off');
    const errs = await page.evaluate(() => (window as any).__game.errors as string[]);
    if (errs.length) fails.push(`page errors: ${errs.join(' | ')}`);
  } catch (e) {
    fails.push(String(e));
    await pic(page, 'zz-failure').catch(() => undefined);
  } finally {
    await L.close();
  }
  if (fails.length) {
    console.log(`TRAIN90 FAIL\n  ${fails.join('\n  ')}`);
    process.exit(1);
  }
  console.log('TRAIN90 OK');
}

await main();
