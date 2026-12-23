// Studio scene with no game profile, saved progress or live network.
import * as T from 'three';
import { newGame } from '../../src/core/state.ts';
import { content } from '../../src/data/content.ts';
import { Portraits } from '../../src/game/three/portraits.ts';
import { starters } from '../../src/game/three/printsPack.ts';
import { ScenicPaint } from '../../src/game/three/sculpt.ts';
import { Surfaces } from '../../src/game/three/terrain.ts';
import '../../src/game/three/skylight.ts';

export async function shoot() {
  const loader = new T.LoadingManager();
  const ready = new Promise<void>((resolve, reject) => {
    loader.onLoad = resolve;
    loader.onError = () => reject(new Error('Missing portrait materials'));
  });
  const textures = new Surfaces(loader);
  await ready;
  const renderer = new T.WebGLRenderer({ antialias: true });
  const paint = new ScenicPaint(textures.foliage, textures.detail, textures.hedge);
  paint.breeze.value = 0;
  const photos = new Portraits(renderer, paint);
  const images: string[] = [];
  try {
    for (const hero of starters) {
      if (!content.heroes[hero]?.starter) throw Error('Unexpected starter hero');
      for (const xmas of [false, true]) {
        const g = newGame(content, { seed: 71, hero, xmas });
        const image = photos.capture(g, 'cottage', [hero, 'mum']);
        images.push(image.toDataURL().split(',')[1]!);
      }
    }
    return images;
  } finally {
    photos.clear();
    paint.dispose();
    textures.dispose();
    renderer.dispose();
  }
}
