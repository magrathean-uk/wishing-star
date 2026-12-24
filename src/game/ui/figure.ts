// The four pages that show an animated, full-length character can use either renderer.
import { threeView } from '../viewMode.ts';
import { threePart } from '../worldScene.ts';
import { dressed, Puppet } from '../puppet.ts';
import type { UI } from '../scenes/UI.ts';
import { stageArtId } from '../stageArt.ts';
import type { ModelFigure } from '../three/figures.ts';

export type FigurePage = 'gear' | 'mirror' | 'friends' | 'journal';
export type MenuFigure = Puppet | ModelFigure;

export function menuFigure(ui: UI, id: string, tall: number, page: FigurePage): MenuFigure {
  const models = threeView ? threePart(ui.registry, 'figures') : undefined;
  if (models) return models.create(ui, id, tall, page);
  if (page === 'gear') return new Puppet(ui, dressed(id, !!ui.g.s.xmas), tall, true, 'menu');
  if (page === 'mirror') return new Puppet(ui, id, tall, true, 'stage');
  return new Puppet(ui, stageArtId(id), tall, true, page === 'friends' ? false : 'stage');
}
