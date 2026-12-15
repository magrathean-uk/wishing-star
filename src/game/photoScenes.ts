import type { PhotoScene } from '../core/types.ts';

/** Only persistent UI and item atlas pictures: these also work inside the cottage, far from the real landmark. */
export const PHOTO_SCENERY: Record<
  PhotoScene,
  { title: string; art: string; backdrop: boolean; sky: number; ground: number }
> = {
  cottage: { title: 'Our first day', art: 'bd_title', backdrop: true, sky: 0x395580, ground: 0xbed4e7 },
  jetty_photo: { title: 'By the jetty', art: 'boat', backdrop: false, sky: 0xc1efff, ground: 0x6dbbc8 },
  built_bench_photo: { title: 'On the hill', art: 'bench', backdrop: false, sky: 0xcbe7fb, ground: 0x91bb77 },
  great_tree: { title: 'Under the Great Tree', art: 'bd_party', backdrop: true, sky: 0x4e5489, ground: 0x759865 },
};
