// Win the two encounters on the shipping rules. The browser driver can
// observe positions and cues but only the keyboard moves the hero.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium, webkit, type Page } from '@playwright/test';
import { preview } from 'vite';
import type { Game, Mob } from '../../src/core/types.ts';
import { SHIELD } from '../../src/core/bosses.ts';
import { STRIKE, WINDUP } from '../../src/core/mobs.ts';
import { RESULTS, quietPlayback } from './lib.ts';

declare const __game: {
  g?: Game;
  scene: string;
  errors: string[];
  game: { registry: { get(key: 'three-bearing'): { following: boolean; bearing: number } } };
};
const value = (arg: string) => {
  const i = process.argv.indexOf(arg);
  return i < 0 ? '' : process.argv[i + 1]!;
};
const arg = value('--url');
const apple = process.argv.includes('--webkit');
const server = arg
  ? null
  : await preview({ mode: 'three', build: { outDir: 'dist-3d' }, preview: { host: '127.0.0.1', port: 0 } });
const base = arg || server!.resolvedUrls!.local[0]!;
const out = join(RESULTS, 'three', apple ? 'duels-webkit' : 'duels');
await mkdir(out, { recursive: true });
const browser = apple
  ? await webkit.launch()
  : await chromium.launch({ channel: process.env.THREE_BROWSER, args: ['--enable-unsafe-swiftshader'] });
const opponents = { cavern: ['spider_jockey', 'jockey_beaten', 6], hall: ['creeper_king', 'king_calm', 9] } as const;

async function win(page: Page, visit: keyof typeof opponents) {
  const [id, flag, hits] = opponents[visit];
  const read = () =>
    page.evaluate(
      ([id, flag]) => {
        const { rt, s } = __game.g!;
        const rig = __game.game.registry.get('three-bearing');
        const mobs = rt.mobs.filter((m) => !m.gone && m.area === s.area);
        return {
          tick: rt.tick,
          hp: s.hp,
          x: s.x,
          y: s.y,
          dir: s.dir,
          yaw: rig?.following ? rig.bearing : 0,
          won: !!s.flags[flag!],
          hits: s.counts['boss:' + id] ?? 0,
          boss: mobs.find((m) => m.id === id),
          mini: mobs.find((m) => m.id === 'mini_creeper'),
          fired: rt.shots.some((sh) => sh.hostile && sh.kind === 'arrow'),
          ring: rt.shots.some((sh) => sh.kind === 'ring'),
          mode: rt.mode,
          bow: rt.bowT,
          arrows: (s.pouch.arrow ?? 0) + s.bag.reduce((n, slot) => n + (slot?.id === 'arrow' ? slot.n : 0), 0),
          faints: s.counts.bossFaints ?? 0,
          errors: __game.errors,
        };
      },
      [id, flag],
    );
  await page.goto(new URL('?visit=' + visit, base).href);
  await page.waitForFunction(
    () =>
      '__game' in window &&
      __game.g?.rt.mobs.some((m) => !m.gone && (m.id === 'creeper_king' || m.id === 'spider_jockey')),
  );
  let held: string[] = [];
  const press = async (keys: string[]) => {
    for (const key of held) if (!keys.includes(key)) await page.keyboard.up(key);
    for (const key of keys) if (!held.includes(key)) await page.keyboard.down(key);
    held = keys;
  };
  const still = async (tag: string) => page.screenshot({ path: join(out, visit + '-' + tag + '.png') });
  const seen = new Set<string>();
  const parts = new Set<number>();
  const start = Date.now();
  let last = 0,
    left = false,
    strafe = 0,
    lastTap = -1;
  while (Date.now() - start < 180000) {
    const o = await read();
    assert.deepEqual(o.errors, []);
    const m = o.boss;
    if (o.won) {
      await press([]);
      assert.equal(o.hits, hits);
      assert.equal(parts.size, hits / 3);
      assert.equal(o.faints, 0);
      assert.ok(visit === 'hall' ? seen.has('ring') && seen.has('hide') : seen.has('jump') && seen.has('archer'));
      await page.waitForTimeout(750);
      await still('won');
      console.log(visit, 'won', o.hits, 'hits', o.faints, 'faints in', Math.round((Date.now() - start) / 1000), 's');
      return;
    }
    if (!m) {
      await page.waitForTimeout(150);
      continue;
    }
    const open = m.phase < SHIELD,
      part = m.phase % SHIELD;
    parts.add(part);
    if (o.hits !== last) {
      console.log(visit, 'hit', o.hits, 'hp', o.hp, 'at', o.x.toFixed(1), o.y.toFixed(1));
      last = o.hits;
    }
    const capture =
      o.tick > 75 && o.tick < 122
        ? 'arrive'
        : m.fuse > 0 && m.fuse < 2.2
          ? 'hide'
          : o.ring
            ? 'ring'
            : visit === 'cavern' && part === 0 && m.st === STRIKE
              ? 'jump'
              : o.fired
                ? 'archer'
                : o.mini
                  ? 'minions'
                  : open
                    ? 'strike' + part
                    : '';
    if (capture && !seen.has(capture)) {
      seen.add(capture);
      await still(capture);
    }
    const keys: string[] = [];
    const steer = (dx: number, dy: number, tol = 0.22) => {
      // Convert the desired step onto the live screen axes, then press
      // the closest of the eight keyboard directions.
      if (Math.abs(dx) <= tol && Math.abs(dy) <= tol) return;
      const a = Math.atan2(dy, dx) + o.yaw;
      const x = Math.cos(a),
        y = Math.sin(a);
      if (Math.abs(x) > 0.3827) keys.push(x < 0 ? 'ArrowLeft' : 'ArrowRight');
      if (Math.abs(y) > 0.3827) keys.push(y < 0 ? 'ArrowUp' : 'ArrowDown');
    };
    const towards = (x: number, y: number) => steer(x - o.x, y - o.y);
    let fire = false;
    // The crystal and the pillar east of the arena leave a one-tile
    // aisle. Get to the same side as the rider before firing through rock.
    const crossAisle = (target: Mob) => {
      if (visit !== 'cavern' || part !== 1) return false;
      const east = target.x >= 28;
      const side = east ? 28.65 : 26.46;
      if (!(east ? o.x < side - 0.18 : target.x < 27 && o.x > side + 0.18)) return false;
      if (east ? o.x < 25.86 : o.x > 29.35) return false;
      if (o.x > 26.73 && o.x < 28.27 && (o.y < 14 || o.y >= 17)) {
        steer(side - o.x, 0, 0.12);
      } else if (Math.abs(o.y - 15.5) > 0.178) steer(0, 15.5 - o.y, 0.12);
      else steer(side - o.x, 0, 0.12);
      return true;
    };
    const shoot = (target: Mob) => {
      const dx = target.x - o.x,
        dy = target.y - o.y,
        d = Math.hypot(dx, dy);
      if (d < 1.46) {
        keys.push('Space');
        return;
      }
      if (o.arrows <= 0) {
        steer(dx, dy);
        return;
      }
      const aim = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : dy < 0 ? 'up' : 'down';
      if (d > 5.2 || (d > 3.85 && aim !== o.dir)) steer(dx, dy, 0.49);
      if (d < 6.72 && (aim === o.dir || d < 3.86)) fire = true;
    };
    if (visit === 'hall') {
      if (open) shoot(m);
      else if (part === 0) {
        if (o.mini && Math.hypot(o.mini.x - o.x, o.mini.y - o.y) < 4.5) shoot(o.mini);
        else towards(13.5, 10.54);
      } else if (part === 1) towards(13.5, 11.9);
      else if (m.fuse > 0) towards(17.98, 10.02);
      else towards(13.5, 10.32);
    } else if (crossAisle(m)) {
      // Finish the crossing, even if the current opening is brief.
    } else if (open) {
      shoot(m);
    } else if (part === 0) {
      // Sidestep the circle, keeping the fight on the path south of the middle pillar.
      const attack = m.st === WINDUP || m.st === STRIKE;
      if (attack && !strafe) {
        left = o.x > 22;
        strafe = left ? 20.1 : 24.58;
      }
      if (!attack) strafe = 0;
      if (strafe) towards(strafe, 15.16);
      else if (o.tick > 120) towards(o.x, 15.16);
    } else {
      // Follow along the clear aisle, then sidestep each arrow.
      const d = Math.hypot(m.x - o.x, m.y - o.y);
      if (o.fired && d < 6.4) {
        if (o.y > 16.16) left = true;
        if (o.y < 14.84) left = false;
        steer(0, left ? -1 : 1);
      } else if (d > 3.58) steer(m.x - o.x, Math.max(14.82, m.y) - o.y, 0.46);
    }
    await press(keys);
    if (fire && o.bow <= 0 && o.tick - lastTap >= 12) {
      await page.keyboard.press('x', { delay: 43 });
      lastTap = o.tick;
    }
    await page.waitForTimeout(66);
  }
  await still('timeout');
  throw Error('Did not finish ' + visit + ' ' + JSON.stringify(await read()));
}
try {
  for (const visit of ['cavern', 'hall'] as const) {
    if (value('--only') && value('--only') !== visit) continue;
    const page = await browser.newPage({ viewport: { width: 1440, height: 810 } });
    await page.addInitScript(quietPlayback);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => {
      if (m.type() === 'error' || /INVALID_OPERATION|context lost|shader error/i.test(m.text())) errors.push(m.text());
    });
    await win(page, visit);
    assert.deepEqual(errors, []);
    await page.close();
  }
} finally {
  await browser.close();
  await server?.close();
}
