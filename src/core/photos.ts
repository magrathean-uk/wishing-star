// A photograph remembers who was there, even after she changes hero at the mirror.
import type { Content, CottagePhotos, Game, GameState, PhotoScene, ScenicSpot } from './types.ts';

export const PHOTO_SCENES: readonly PhotoScene[] = ['cottage', 'jetty_photo', 'built_bench_photo', 'great_tree'];

export function scenicSpot(id?: string): id is ScenicSpot {
  return id === 'jetty_photo' || id === 'built_bench_photo';
}

export function photoCompanions(g: Game): string[] {
  const nearby = (a: { area: string; x: number; y: number }) =>
    a.area === g.s.area && Math.hypot(a.x - g.s.x, a.y - g.s.y) <= 5;
  const choices = new Set<string>();
  for (const n of g.rt.npcs) if (!n.hidden && n.id !== g.s.hero && g.s.met[n.id] && nearby(n)) choices.add(n.id);
  for (const a of g.s.animals) if (a.pet && (a.kind === 'cat' || a.kind === 'wolf') && nearby(a)) choices.add(a.kind);
  return [...choices];
}

/** Old group pictures kept the order of her picks in photo:<position>:<friend> flags. */
function oldGroup(c: Content, s: GameState): string[] {
  const friends: string[] = [];
  for (const flag of Object.keys(s.flags)) {
    const match = /^photo:([0-4]):(\w+)$/.exec(flag);
    if (match && s.flags[flag] && Object.hasOwn(c.chars, match[2]!)) friends[Number(match[1])] = match[2]!;
  }
  return friends.filter(Boolean);
}

export function restorePhotos(c: Content, s: GameState, raw?: CottagePhotos): CottagePhotos {
  const pictures: CottagePhotos['pictures'] = { cottage: [s.hero, 'mum'] };
  for (const scene of PHOTO_SCENES) {
    const cast = raw?.pictures?.[scene];
    if (!Array.isArray(cast) || typeof cast[0] !== 'string' || !Object.hasOwn(c.heroes, cast[0])) continue;
    const companions = cast
      .slice(1, scene === 'great_tree' ? 6 : 2)
      .filter(
        (id) =>
          typeof id === 'string' &&
          (Object.hasOwn(c.chars, id) || (scenicSpot(scene) && (id === 'cat' || id === 'wolf'))),
      );
    pictures[scene] = [cast[0], ...companions];
  }
  // The old hill bench also used the group picker. Only recover a legacy picture after the finale.
  if (!raw && s.flags.photo && (s.flags.postgame || s.flags['seen:finale'] || s.quests.finale?.done)) {
    const friends = oldGroup(c, s);
    if (friends.length) pictures.great_tree = [s.hero, ...friends];
  }
  const hung = raw?.hung;
  return { pictures, hung: hung && PHOTO_SCENES.includes(hung) && pictures[hung] ? hung : 'cottage' };
}

export function finishGroupPhoto(g: Game, friends: string[]): void {
  const picks = [...new Set(friends)].filter((id) => Object.hasOwn(g.c.chars, id)).slice(0, 5);
  for (const key in g.s.flags) if (key.startsWith('photo:')) delete g.s.flags[key];
  g.s.flags.photo = 1;
  g.s.counts.photo = picks.length;
  picks.forEach((id, i) => {
    g.s.flags[`photo:${i}:${id}`] = 1;
  });
  g.s.photos.pictures.great_tree = [g.s.hero, ...picks];
}

export function photoSaved(g: Game, hanging: boolean): void {
  g.rt.saveDue = true;
  if (hanging) g.rt.worldRev++;
  g.ev.push({ t: 'toast', kind: 'info', text: hanging ? 'photo_hung' : 'photo_kept' }, { t: 'sfx', id: 'pop' });
}
