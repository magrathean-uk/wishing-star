// Synthetic iPad door crossings with actual Chrome touch events. Serve a built game and pass --url.
import { doorTarget, installSampler, take, judge, waitForSamples } from './flash.ts';
import { launch, startNewGame, advanceToPlay, debug, sleep, walkTo } from './lib.ts';
if (!process.argv.includes('--url') && !process.argv.includes('--hosted-dist'))
  throw Error('Pass --url or --hosted-dist');
if (process.argv.includes('--recover-assets') && !process.argv.includes('--fail-assets'))
  throw new Error('--recover-assets requires --fail-assets');
const transient = process.argv.includes('--transient-assets');
if (['--slow-assets', '--fail-assets', '--transient-assets'].filter((f) => process.argv.includes(f)).length > 1)
  throw new Error('choose one type of asset delay or failure');
const l = await launch('chromium', { touch: 'iPad Pro 11 landscape' });
const page = l.page;
const cdp = await l.ctx.newCDPSession(page);
const groundStatus = () =>
  page.evaluate(() => {
    const w = (window as any).__game.game.scene.getScene('World');
    const ground = w.ground,
      bounds = ground.bounds;
    if (!bounds) return { expected: 0, missing: [] as string[] };
    const missing: string[] = [];
    let expected = 0;
    for (let y = bounds.y0; y <= bounds.y1; y++)
      for (let x = bounds.x0; x <= bounds.x1; x++) {
        expected++;
        if (!ground.images.has(`${x}_${y}`)) missing.push(`${x}_${y}`);
      }
    return { expected, missing };
  });
const state = () =>
  page.evaluate(() => {
    const w = (window as any).__game;
    const s = w.g.s;
    const world = w.game.scene.getScene('World');
    return {
      area: s.area,
      x: s.x,
      y: s.y,
      dir: s.dir,
      hold: !!world.areaHold,
      doors: w.g.c.areas[s.area].doors,
    };
  });
async function stick(dx: number, dy: number, ms: number) {
  const vp = page.viewportSize()!;
  const x = vp.width * 0.18,
    y = vp.height * 0.62;
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ x, y, id: 1 }],
  });
  for (let i = 1; i <= 5; i++) {
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ x: x + (dx * i) / 5, y: y + (dy * i) / 5, id: 1 }],
    });
    await sleep(16);
  }
  await sleep(ms);
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchEnd',
    touchPoints: [],
  });
}
const target = await doorTarget();
try {
  if (process.argv.includes('--reduced')) await page.emulateMedia({ reducedMotion: 'reduce' });
  await target.open(page);
  await startNewGame(page);
  await advanceToPlay(page);
  await page.touchscreen.tap(20, 20);
  await sleep(300);
  let failed = 0;
  const rejected = new Set<string>();
  if (transient) {
    await page.route(/\/assets\/(atlas\/area|ground)\//, async (route) => {
      const path = new URL(route.request().url()).pathname;
      if (rejected.has(path)) return route.continue();
      rejected.add(path);
      await route.abort();
    });
  }
  if (process.argv.includes('--fail-assets') || process.argv.includes('--slow-assets')) {
    await page.route(/\/assets\/(atlas|ground)\//, async (route) => {
      failed++;
      if (process.argv.includes('--slow-assets')) {
        await sleep(1500);
        await route.continue();
      } else {
        console.log('ABORTED ASSET', new URL(route.request().url()).pathname);
        await route.abort();
      }
    });
  }
  await debug(page, 'tp', 'bed_side');
  await sleep(1000);
  await walkTo(page, 6.5, 8.1, 0.3, 20000);
  console.log('START', JSON.stringify(await state()));
  let visualFailure = false;
  if (process.argv.includes('--sample')) await installSampler(page);
  const cyclesIndex = process.argv.indexOf('--cycles');
  const cycles = cyclesIndex < 0 ? 1 : Number(process.argv[cyclesIndex + 1]);
  if (!Number.isInteger(cycles) || cycles < 1 || cycles > 10) throw new Error('cycles must be 1 to 10');
  for (let cycle = 0; cycle < cycles; cycle++)
    for (const destination of ['island', 'cottage']) {
      console.log('REVERSE START WALL', destination, Date.now());
      if (process.argv.includes('--sample')) {
        await sleep(200);
        await take(page);
        await sleep(300);
      }
      for (let i = 0; i < 50; i++) {
        const s = await state();
        if (s.area === destination) break;
        const d = s.doors.find((v: any) => v.to === destination);
        if (!d) throw new Error('door missing');
        const dx = d.x + 0.5 - s.x;
        // Align on the door, then move through it; both doors face along the vertical axis.
        if (Math.abs(dx) > 0.28) await stick(Math.sign(dx) * 70, 0, 30);
        else await stick(0, (destination === 'island' ? 1 : -1) * 70, 200);
      }
      const waitStarted = Date.now();
      await page.waitForFunction(() => !(window as any).__game.game.scene.getScene('World').areaHold, null, {
        timeout: 15000,
      });
      console.log('HOLD WAIT MS', Date.now() - waitStarted);
      console.log('SETTLED WALL', destination, Date.now());
      const s = await state();
      console.log('ARRIVED', destination, JSON.stringify(s));
      const ground = await groundStatus();
      console.log('GROUND AT ARRIVAL', JSON.stringify(ground));
      if (process.argv.includes('--sample') && (!ground.expected || ground.missing.length)) visualFailure = true;
      if (s.area !== destination || s.hold) throw new Error(`crossing ${destination} failed`);
      if (process.argv.includes('--sample')) {
        const settled = await waitForSamples(page, destination);
        const frames = await take(page);
        const result = judge(`touch to ${destination}`, frames, destination);
        console.log('VISUAL GATE', JSON.stringify(result), 'fallback frames', frames.filter((f) => f.fallback).length);
        visualFailure ||= !settled || !result.pass;
      }
      if (destination === 'island' && process.argv.includes('--fail-assets')) {
        console.log('GROUND DURING FAILURE', JSON.stringify(await groundStatus()));
      }
      if (destination === 'island' && process.argv.includes('--recover-assets')) {
        await page.unroute(/\/assets\/(atlas|ground)\//);
        await page.waitForFunction(
          () => {
            const world = (window as any).__game.game.scene.getScene('World');
            const s = world.g.s;
            if (world.areaRepair || world.areaStreaming.activeKey !== world.areaScope(s.area, s.x, s.y)) return false;
            const ground = world.ground,
              b = ground.bounds;
            if (!b) return false;
            for (let y = b.y0; y <= b.y1; y++)
              for (let x = b.x0; x <= b.x1; x++) if (!ground.images.has(`${x}_${y}`)) return false;
            return true;
          },
          null,
          { timeout: 20000 },
        );
        console.log('GROUND RECOVERED', JSON.stringify(await groundStatus()));
        const objects = await page.evaluate(() => {
          const world = (window as any).__game.game.scene.getScene('World');
          const view = world.cameras.main.worldView;
          const visible = [...world.things.objs.values()]
            .map((t) => t.img)
            .filter((img) => {
              if (!img.visible || img.alpha <= 0) return false;
              const box = img.getBounds();
              return box.right > view.left && box.left < view.right && box.bottom > view.top && box.top < view.bottom;
            });
          return {
            count: visible.length,
            standIns: visible
              .map((img) => img.texture.key)
              .filter((key) => key.startsWith('__') || key.startsWith('ph_')),
          };
        });
        console.log('VISIBLE OBJECTS AFTER RECOVERY', JSON.stringify(objects));
        if (!objects.count || objects.standIns.length) throw Error('Missing object art after recovery');
      }
      const rapid = process.argv.includes('--rapid');
      await stick(0, (destination === 'island' ? 1 : -1) * 70, rapid ? 100 : 450);
      await sleep(rapid ? 50 : 700);
      const moved = await state();
      console.log('MOVED', JSON.stringify(moved));
      console.log(
        'RESOURCES',
        JSON.stringify(
          await page.evaluate(() => ({
            textures: (window as any).__game.game.textures.getTextureKeys().length,
            resources: performance.getEntriesByType('resource').length,
            heap: (performance as any).memory?.usedJSHeapSize ?? null,
          })),
        ),
      );
      if (moved.area !== destination || Math.hypot(moved.x - s.x, moved.y - s.y) < 0.05)
        throw new Error('movement did not resume');
    }
  if (transient) {
    const ground = [...rejected].filter((p) => p.includes('/ground/')).length;
    const atlas = rejected.size - ground;
    console.log('Failed first requests', { ground, atlas });
    if (!ground || !atlas) throw Error('Missing ground or atlas failure');
  }
  if (visualFailure) throw new Error('visual gate failed');
  if (!process.argv.includes('--sample')) console.log('Control and recovery evidence only. No visual pass recorded.');
  if (process.argv.includes('--fail-assets') || process.argv.includes('--slow-assets')) {
    console.log('INTERCEPTED ASSET REQUESTS', failed);
    if (!failed) throw new Error('no asset request was intercepted');
  }
} finally {
  await l.close();
  await target.stop();
}
