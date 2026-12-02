import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { type PortraitAtlasSize, portraitAtlasMatchesSize } from '../../src/game/stageArt.ts';

export async function portraitAtlasOnDisk(directory: string, page: string): Promise<boolean> {
  try {
    const atlas = JSON.parse(readFileSync(join(directory, `${page}.json`), 'utf8')) as PortraitAtlasSize;
    const image = await sharp(join(directory, `${page}.webp`)).metadata();
    return portraitAtlasMatchesSize(atlas, image.width, image.height);
  } catch {
    return false;
  }
}
