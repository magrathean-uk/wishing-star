// Compiled separately for the browser driver. Read the visible game's state,
// plan on a copy and return suggestions only. The driver uses the keyboard.
import { Bot } from '../check/planner.ts';
import type { Game, Input } from '../../src/core/types.ts';

export function route(reverse: boolean) {
  const app = (window as any).__game;
  const game = app.g as Game;
  const order = game.c.questOrder.slice();
  if (reverse) {
    const a = order.indexOf('ch1'),
      b = order.indexOf('ch2');
    if (a < 0 || b < 0) throw Error('Required chapters missing');
    [order[a], order[b]] = [order[b]!, order[a]!];
  }
  // The planner tests alternative facing directions. Keep that scratch field
  // off the actual hero. Never run its simulation, event pump or auto-play.
  const copy = { ...game, c: { ...game.c, questOrder: order }, s: { ...game.s }, rt: { ...game.rt }, ev: [] };
  const bot = new Bot(copy, { run: 3, maxSteps: Number.MAX_SAFE_INTEGER, noTravel: true });
  let task: ReturnType<Bot['decide']> = null;
  let talk: unknown, overlay: unknown, mini: unknown;
  let lastTick = -1;
  let decisions = 0;
  let lastMode = '';
  const world = app.game.scene.getScene('World');
  const ui = app.game.scene.getScene('UI');
  function poll(replan = false) {
    const { rt, s } = game;
    if (app.g !== game) throw Error('Route left its starting game');
    Object.assign(copy.s, s);
    Object.assign(copy.rt, rt);
    // A faint returns the hero to a different area. Recompute the route from
    // the bed instead of finishing the last combat manoeuvre in the cottage.
    if (replan || rt.card?.kind === 'carried') task = null;
    if (rt.talk && talk !== rt.talk) bot.nTalk++;
    if (rt.mini && rt.mini !== mini) bot.nMini++;
    if (ui.overlay && overlay !== ui.overlay) bot.nOpen++;
    talk = rt.talk;
    overlay = ui.overlay;
    mini = rt.mini;
    const mode =
      world.areaHold || !world.sys.isActive()
        ? 'transition'
        : overlay
          ? 'menu'
          : rt.talk
            ? 'talk'
            : rt.card
              ? 'card'
              : rt.mini
                ? 'mini'
                : rt.cut
                  ? 'cut'
                  : rt.mode;
    const main = game.c.questOrder
      .filter((id) => game.c.quests[id]?.kind === 'main' && s.quests[id])
      .map((id) => id + '=' + (s.quests[id]!.done ? 'ok' : s.quests[id]!.step + '.' + s.quests[id]!.n))
      .join(' ');
    const info = {
      main,
      mode,
      tick: s.ticks,
      x: +s.x.toFixed(2),
      y: +s.y.toFixed(2),
      area: s.area,
      dir: s.dir,
      day: s.day,
      time: Math.floor(s.time),
      hp: s.hp,
      shards: s.shards,
      crafted: s.counts.crafted ?? 0,
      post: !!s.flags.postgame,
      present: !!s.quests.sq_tree_present,
      pending: s.flags.finalePending,
      gotPhoto: !!s.photos.pictures.great_tree,
      phase: ui.overlay?.phase as string | undefined,
      mini: rt.mini?.game,
      hook: rt.fish?.st,
      ask: rt.ask,
      why: bot.why,
      hint: rt.hint,
      observed: [world.keys.input.mx, world.keys.input.my],
      decisions,
      error: '',
      input: null as Input | null,
      repeat: false,
    };
    if (mode === 'play' && !rt.train && !info.post && !info.pending) {
      if (lastTick === s.ticks && lastMode === 'play') info.repeat = true;
      else {
        bot.clear();
        for (let tries = 0; tries < 4; tries++) {
          if (!task) {
            task = bot.decide();
            decisions++;
          }
          if (!task) {
            info.error = bot.stuck ?? 'Planner stopped before the ending';
            break;
          }
          const result = task.next();
          if (!result.done) {
            info.input = bot.inp;
            break;
          }
          task = null;
          bot.clear();
        }
        info.why = bot.why;
        info.decisions = decisions;
      }
    }
    lastTick = s.ticks;
    lastMode = mode;
    return info;
  }
  return poll;
}
export type Status = ReturnType<ReturnType<typeof route>>;
