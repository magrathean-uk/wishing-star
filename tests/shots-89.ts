// Package 89: headless pictures for the report. A guest in the cottage then following her outside; Koala's hug; a
// piggyback with Robin; the Journal's Quests page with a hint. Headless Chromium, muted (launch() in tools/bot/lib.ts).
// Run: node tests/shots-89.ts --url http://127.0.0.1:4289/ [--out <dir>]
import { copyFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Page } from '@playwright/test';
import {
  debug,
  Fails,
  gameErrors,
  holdXToSkip,
  launch,
  openTitle,
  ROOT,
  shot,
  sleep,
  startNewGame,
  startServer,
  tap,
  waitFor,
} from '../tools/bot/lib.ts';

const OUT = '89';
const oi = process.argv.indexOf('--out');
const KEEP = oi > 0 ? process.argv[oi + 1]! : resolve(ROOT, 'docs/phase2-notes/shots/89');

async function snap(page: Page, name: string): Promise<void> {
  const f = await shot(page, OUT, name);
  mkdirSync(KEEP, { recursive: true });
  copyFileSync(f, resolve(KEEP, `${name}.png`));
  console.log('  shot', name);
}

/** Story scenes, lines and cards are skipped until she is in plain play, steady for a moment. */
async function calm(page: Page): Promise<void> {
  let steady = 0;
  for (let i = 0; i < 80 && steady < 4; i++) {
    const st = await page.evaluate(() => {
      const rt = (window as any).__game.g.rt;
      return { cut: !!rt.cut, talk: !!rt.talk, card: !!rt.card, mode: rt.mode as string };
    });
    if (st.cut) {
      await holdXToSkip(page, 3000);
      await debug(page, 'skip');
      steady = 0;
    } else if (st.talk || st.card || st.mode !== 'play') {
      await debug(page, 'skip');
      steady = 0;
    } else steady++;
    await sleep(350);
  }
}

/** Stand beside someone in her area (on open ground to their left), facing them, and press Space through their line. */
async function talkTo(page: Page, id: string): Promise<boolean> {
  const ok = await page.evaluate((id) => {
    const g = (window as any).__game.g;
    const n = g.rt.npcs.find((x: any) => x.id === id);
    if (!n) return false;
    n.roam = 0;
    n.path = null;
    g.s.x = n.x - 1.1;
    g.s.y = n.y;
    g.rt.px = g.s.x;
    g.rt.py = g.s.y;
    g.s.dir = 'right';
    return true;
  }, id);
  if (!ok) return false;
  await sleep(250);
  await tap(page, 'Space');
  for (let i = 0; i < 12; i++) {
    const talking = await page.evaluate(() => !!(window as any).__game.g.rt.talk);
    if (!talking) break;
    await sleep(500);
    await tap(page, 'Space');
  }
  return true;
}

async function main(): Promise<void> {
  const server = await startServer();
  const fails = new Fails();
  const run = await launch('chromium', { label: 'Test run: guests and hugs', width: 1280, height: 720 });
  const page = run.page;
  try {
    await openTitle(page, server.url);
    await startNewGame(page, 'ellie');
    await calm(page);
    await page.evaluate(() => {
      const g = (window as any).__game.g;
      g.s.time = 60;
      g.rt.spawnT = 1e9;
      g.rt.mobs.length = 0;
    });

    // 1. a guest comes to stay: the morning card, then beside her in the cottage, then following her outside
    await debug(page, 'tp', 'bed_side');
    await waitFor(page, () => (window as any).__game.g.s.area === 'cottage', 'the cottage');
    await page.evaluate(() => {
      const g = (window as any).__game.g;
      g.s.met.bingo = 1;
      g.s.stay = { who: 'bingo', day: g.s.day };
      g.s.y += 1.5;
      g.rt.py = g.s.y;
      g.rt.dirty = true;
      g.ev.push({ t: 'arrive', who: 'bingo' });
    });
    await sleep(1200);
    await snap(page, '1a-guest-card');
    await sleep(5200);
    await snap(page, '1b-guest-in-cottage');
    // Space beside her guest: their first talk of the day is a hug (a guest without their own act high fives)
    await tap(page, 'Space');
    for (let i = 0; i < 8 && (await page.evaluate(() => !!(window as any).__game.g.rt.talk)); i++) {
      await sleep(500);
      await tap(page, 'Space');
    }
    await sleep(700);
    await snap(page, '1c-guest-hug');
    await sleep(2500);
    await calm(page);
    // out of the door: she walks down to it and through
    const door = await page.evaluate(() => {
      const g = (window as any).__game.g;
      return g.c.areas.cottage.doors[0];
    });
    await page.evaluate((d: any) => {
      const g = (window as any).__game.g;
      g.s.x = d.x + 0.5;
      g.s.y = d.y - 1.2;
      g.rt.px = g.s.x;
      g.rt.py = g.s.y;
    }, door);
    await page.keyboard.down('ArrowDown');
    await waitFor(page, () => (window as any).__game.g.s.area === 'island', 'outside', 6000);
    await sleep(400);
    await page.keyboard.up('ArrowDown');
    await page.keyboard.down('ArrowRight');
    await sleep(900);
    await page.keyboard.up('ArrowRight');
    await page.keyboard.down('ArrowDown');
    await sleep(700);
    await page.keyboard.up('ArrowDown');
    await sleep(150);
    await snap(page, '1d-guest-following');
    await sleep(1200);
    await snap(page, '1e-guest-caught-up');
    const guest = await page.evaluate(() => {
      const g = (window as any).__game.g;
      const n = g.rt.npcs.find((x: any) => x.guest);
      return n ? { area: n.area, d: Math.hypot(n.x - g.s.x, n.y - g.s.y) } : null;
    });
    console.log('  guest outside', JSON.stringify(guest));
    if (guest?.area !== 'island' || guest.d > 2.5) fails.add('the guest did not follow her outside');
    await page.evaluate(() => {
      const g = (window as any).__game.g;
      g.s.stay = null;
      g.rt.dirty = true;
    });
    await sleep(300);

    // 2. Koala's hug (Koala lives at home on day 1)
    const koala = await page.evaluate(() => {
      const g = (window as any).__game.g;
      return g.rt.npcs.some((x: any) => x.id === 'koala');
    });
    if (!koala) await debug(page, 'tp', 'mum_garden');
    await sleep(300);
    if (!(await talkTo(page, 'koala'))) fails.add('Koala is not here');
    for (const [ms, name] of [
      [150, '2a-koala-hug-start'],
      [450, '2b-koala-hug-held'],
      [700, '2c-koala-hug-rock'],
    ] as const) {
      await sleep(ms);
      await snap(page, name);
    }
    await sleep(1500);

    // 3. a piggyback with Robin
    await page.evaluate(() => {
      const g = (window as any).__game.g;
      g.s.shards = Math.max(g.s.shards, 2);
      g.s.home.robin = 1;
    });
    await debug(page, 'tp', 'robin');
    await sleep(500);
    if (!(await talkTo(page, 'robin'))) fails.add('Robin is not here');
    for (const [ms, name] of [
      [250, '3a-piggy-hop-on'],
      [500, '3b-piggy-carried'],
      [500, '3c-piggy-walking'],
      [600, '3d-piggy-hop-off'],
    ] as const) {
      await sleep(ms);
      await snap(page, name);
    }
    await sleep(1500);

    // 4. the Journal's Quests page with a hint: a few quests going and a few finished
    await calm(page);
    const qs = await page.evaluate(() => {
      const g = (window as any).__game.g;
      return (g.c.questOrder as string[]).filter((id) => g.c.quests[id].kind === 'side' && !g.s.quests[id]).slice(0, 5);
    });
    for (const id of qs.slice(0, 2)) await debug(page, 'finish', id);
    for (const id of qs.slice(2)) await debug(page, 'quest', id);
    await calm(page);
    await tap(page, 'KeyK');
    await sleep(700);
    await snap(page, '4a-journal-quests');
    await tap(page, 'ArrowDown');
    await sleep(250);
    await tap(page, 'Space');
    await sleep(600);
    await snap(page, '4b-journal-quest-hint');
    await tap(page, 'KeyX');
    await tap(page, 'KeyX');
    const errs = await gameErrors(page);
    if (errs.length) fails.add('errors: ' + errs.join(' | '));
  } catch (e) {
    fails.add(String(e));
    await snap(page, 'zz-fail').catch(() => undefined);
  } finally {
    await run.close();
    server.stop();
  }
  console.log(fails.ok ? 'SHOTS 89 OK' : `SHOTS 89 FAIL (${fails.list.length})`);
  process.exit(fails.ok ? 0 : 1);
}

void main();
