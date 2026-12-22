// One rule for the action button, the gold marker and walking to a repair.
import { count, test } from './cond.ts';
import type { BuildSite, Game, MapObj, Pt } from './types.ts';

const repairs = new Set([
  'cart_track',
  'north_bridge',
  'east_bridge',
  'cave_bridge',
  'ford_bridge',
  'jetty_mend',
  'village_fence',
  'seesaw',
  'mill',
]);

/** Stand between the cart and the gap. The same reach applies before and after
 * repair, including when a tap brings the player in from the side. */
export const CART_REACH = 2.18;
export const CART_STEP = 0.67;

export function cartReady(g: Game, o: MapObj): boolean {
  // The deep cart is a game. The other two are stops on the shortcut unlocked by shard six.
  const f = g.s.flags;
  return o.d === 'ride' ? !!(f.site_cart_track || f.cart_done || f.minecart) : !!f.minecart;
}

export function openSite(g: Game, site: BuildSite): boolean {
  if (site.id === 'cart_track' && (g.s.flags.cart_done || g.s.flags.minecart)) return false;
  return !g.s.flags[site.flag] && test(g, site.if);
}

export function cartRepair(g: Game, o: MapObj): BuildSite | undefined {
  if (o.type !== 'minecart' || o.d !== 'ride' || cartReady(g, o)) return;
  return g.c.areas[g.s.area]!.sites.find((site) => site.id === 'cart_track' && openSite(g, site));
}

export function siteHint(g: Game, site: BuildSite): string {
  for (const id in site.needs) if (count(g, id) < site.needs[id]!) return 'needs';
  return repairs.has(site.id) ? 'fix' : 'build';
}

/** Stack names follow the item book (including words like glass and wool). */
export function siteSupplies(g: Game, site: BuildSite, missingOnly = false): string {
  const items: string[] = [];
  for (const id in site.needs) {
    const n = site.needs[id]! - (missingOnly ? count(g, id) : 0);
    if (n <= 0) continue;
    const item = g.c.items[id]!;
    items.push(`${n} ${n === 1 ? item.name : (item.names ?? item.name + 's')}`);
  }
  return items.join(', ');
}

// Work out the batches for the shortfall, including any partial last batch.
export function siteTip(g: Game, site: BuildSite): string {
  const missing = Object.keys(site.needs).filter((id) => count(g, id) < site.needs[id]!);
  if (!missing.length) return 'You have everything you need.';
  const id = missing[0]!;
  const r = g.c.recipes[id];
  if (missing.length > 1 || !r || r.out !== id || !g.s.recipes.includes(id))
    return 'Bring ' + siteSupplies(g, site, true) + ' here in your bag.';
  const short = site.needs[id]! - count(g, id);
  const batches = Math.ceil(short / r.n);
  const station = r.at === 'table' ? 'a crafting table' : 'a furnace';
  const times = batches === 1 ? '' : batches === 2 ? ' twice' : ` ${batches} times`;
  const supplies = Object.entries(r.in).map(([key, amount]) => {
    const item = g.c.items[key]!;
    const n = amount * batches;
    return `${n} ${n === 1 ? item.name : (item.names ?? item.name + 's')}`;
  });
  const item = g.c.items[id]!;
  const what = item.names ?? item.name + 's';
  return `Craft ${what}${times} at ${station}. Use ${supplies.join(' + ')}.`;
}

export function trackedSite(g: Game): BuildSite | undefined {
  const { s, c } = g;
  const id = s.tracked;
  const q = id && s.quests[id];
  if (!q || q.done) return;
  const step = c.quests[id]?.steps[q.step];
  if (step?.t !== 'site') return;
  return c.areas[s.area]!.sites.find((site) => site.id === step.site && openSite(g, site));
}

/** A large repair can be approached at either end. Keep the original hand-over
 * square too, including sites whose intended approach is away from the work. */
export function besideSite(g: Game, site: BuildSite, { x, y }: Pt = g.s): boolean {
  const { at, rect: r } = site;
  if (site.id === 'cart_track') return Math.hypot(x - r.x - r.w / 2, y - (r.y - 0.5 + CART_STEP)) <= CART_REACH;
  if (Math.abs(x - at.x - 0.5) < 1.6 && Math.abs(y - at.y - 0.5) < 1.6) return true;
  const dx = Math.max(r.x - x, 0, x - r.x - r.w);
  const dy = Math.max(r.y - y, 0, y - r.y - r.h);
  return dx * dx + dy * dy <= 1.2 * 1.2;
}
