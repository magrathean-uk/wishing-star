// Use the same action as the button. A nearby pet or a different job must never
// turn "talk", "read" or "build" into a promise the button can't keep.
import { guideOf } from './guide.ts';
import { besideSite, siteTip, trackedSite } from './sites.ts';
import { besidePlace, placeSpot } from './spots.ts';
import { charName } from './talk.ts';
import type { Game } from './types.ts';

export function arrivalHint(g: Game, touch: boolean, postWaiting: boolean): string {
  const { s, rt } = g;
  const hint = rt.hint;
  const action = (what: string) => `${touch ? 'Tap ' + g.c.strings['hint:' + hint] : 'Press Space'} to ${what}.`;
  if (hint === 'talk' && rt.hintNpc !== undefined) {
    const n = rt.npcs.find((n) => n.k === rt.hintNpc);
    if (n && (n.mark === 1 || n.mark === 2)) return action('speak to ' + charName(g, n.id));
  }
  if (postWaiting && s.area === 'post_in') {
    if (hint === 'post') return action('open your post');
    return 'Face the counter and walk up to it to read your post.';
  }
  if (postWaiting && s.area === 'island' && Math.hypot(s.x - 93.5, s.y - 52.5) < 3)
    return 'Walk through the Post Office door to read your post.';
  if (hint === 'place') {
    const spot = placeSpot(g);
    if (spot && besidePlace(g, spot)) return action('put the ' + g.c.items[spot.item]!.name + ' in the gold ring');
  }
  if (hint === 'needs' || hint === 'build' || hint === 'fix') {
    const site = trackedSite(g);
    if (site && besideSite(g, site)) {
      if (hint === 'needs') return siteTip(g, site);
      return touch ? `Tap ${g.c.strings['hint:' + hint]} to finish ${site.name}.` : action(hint + ' ' + site.name);
    }
  }
  const target = rt.target;
  if (!target || !s.opts.helper || rt.den) return '';
  if (target.area !== s.area) {
    const door = guideOf(g).door;
    return door && Math.hypot(s.x - door.x - 0.5, s.y - door.y - 0.5) < 2 ? 'Walk through the marked doorway.' : '';
  }
  if (Math.hypot(s.x - target.x - 0.5, s.y - target.y - 0.5) > 2) return '';
  switch (hint) {
    case 'play':
      return action('start the game');
    case 'bed':
    case 'sleep':
      return action('go to sleep');
    case 'table':
    case 'furnace':
      return action('open the recipes');
    case 'pick':
    case 'pickup':
      return action('pick it up');
    case 'fish':
      return action('start fishing');
    default:
      return '';
  }
}
