import type { Game, MapObj } from '../../../core/types.ts';
import { objLive } from '../../../core/grid.ts';
import type { AmbientModule, AmbientServices } from '../ambience/director.ts';

const TILE = 64;
const PARTICLE_LIFE = 0.48;
const NUDGE_LIFE = 0.07;

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  leaf: boolean;
}

/** Read the same saved hit count used by gathering, including after restoring a game. */
function damagedRock(game: Game, object: MapObj): number {
  const node = game.c.objects[object.type]?.node;
  const hits = game.s.flags['hit:' + object.id] ?? 0;
  if (node?.tool !== 'pick' || hits <= 0 || !objLive(game, object) || game.s.nodes[object.id] !== undefined) return 0;
  return Math.min(3, Math.max(1, Math.ceil((hits / node.hits) * 3)));
}

export function createMining(services: AmbientServices): AmbientModule {
  // A single damage decal and at most four particles are visible at any time.
  const pool = services.pool(5);
  const particles: Particle[] = Array.from({ length: 4 }, () => ({
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    age: PARTICLE_LIFE,
    leaf: false,
  }));
  let damaged: MapObj | undefined;
  let area = '';
  let nudgeAge = NUDGE_LIFE;
  let nudgeX = 0;
  let nudgeY = 0;

  function enter(game: Game): void {
    area = game.s.area;
    damaged = game.c.areas[area]?.objects?.find((object) => damagedRock(game, object) > 0);
    nudgeAge = NUDGE_LIFE;
    for (const particle of particles) particle.age = PARTICLE_LIFE;
  }

  return {
    enter,
    event(event, game) {
      if (event.t !== 'fx' || event.id !== 'hit' || event.n === undefined) return;
      const object = game.c.areas[game.s.area]?.objects[event.n];
      const node = object && game.c.objects[object.type]?.node;
      if (!object || object.type !== event.item || (node?.tool !== 'pick' && node?.tool !== 'axe')) return;
      if (area !== game.s.area) enter(game);
      if (node.tool === 'pick') damaged = damagedRock(game, object) ? object : undefined;
      pool.warm();
      const isLeaf = node.tool === 'axe';
      for (let i = 0; i < particles.length; i++) {
        const particle = particles[i]!;
        particle.x = event.x * TILE;
        particle.y = event.y * TILE - 12;
        particle.vx = (i - 1.5) * (isLeaf ? 25 : 48);
        particle.vy = -35 - (i % 2) * 20;
        particle.age = i === 3 && isLeaf ? PARTICLE_LIFE : 0;
        particle.leaf = isLeaf;
      }
      const direction = game.s.dir;
      nudgeX = direction === 'left' ? 3 : direction === 'right' ? -3 : 0;
      nudgeY = direction === 'up' ? 3 : direction === 'down' ? -3 : 0;
      nudgeAge = 0;
    },
    cameraNudge(out) {
      if (nudgeAge >= NUDGE_LIFE) return;
      const strength = 1 - nudgeAge / NUDGE_LIFE;
      out.x += nudgeX * strength;
      out.y += nudgeY * strength;
    },
    update(context) {
      if (area !== context.game.s.area) enter(context.game);
      const dt = Math.max(0, Math.min(context.dt, 0.1));
      nudgeAge = Math.min(NUDGE_LIFE, nudgeAge + dt);
      if (context.stage) return;
      if (damaged) {
        const stage = damagedRock(context.game, damaged);
        if (!stage) damaged = undefined;
        else {
          pool.warm();
          const image = pool.take(`crack${stage}`);
          const type = context.game.c.objects[damaged.type]!;
          image
            ?.setPosition((damaged.x + (type.w ?? 1) / 2) * TILE, (damaged.y + (type.h ?? 1) / 2) * TILE)
            .setScale(Math.min(2, Math.max(type.w ?? 1, type.h ?? 1)))
            .setAlpha(0.65)
            .setTint(0x5c5043)
            .setBlendMode('NORMAL')
            .setDepth((damaged.y + (type.h ?? 1)) * TILE + 2);
        }
      }
      if (context.tier === 'still') {
        for (const particle of particles) particle.age = PARTICLE_LIFE;
        return;
      }
      for (const particle of particles) {
        particle.age = Math.min(PARTICLE_LIFE, particle.age + dt);
        if (particle.age >= PARTICLE_LIFE) continue;
        const image = pool.take(particle.leaf ? 'leaf' : 'streak');
        if (!image) break;
        const age = particle.age;
        image
          .setPosition(particle.x + particle.vx * age, particle.y + particle.vy * age + 75 * age * age)
          .setScale(particle.leaf ? 0.18 : 0.22)
          .setAlpha((1 - age / PARTICLE_LIFE) * 0.65)
          .setTint(particle.leaf ? 0x91b66c : 0xffe0a0)
          .setBlendMode(particle.leaf ? 'NORMAL' : 'ADD')
          .setDepth(particle.y + 45);
      }
    },
  };
}
