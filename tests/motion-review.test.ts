// Visual exceptions apply only to the exact reviewed sequence. Changing
// timing, source frames or a packed page requires a fresh visual decision.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import reviews from '../art/qa/motion-ok.json' with { type: 'json' };

it('ties each visual motion review to the source and shipped frames', () => {
  const index = JSON.parse(readFileSync('public/assets/chars/index.json', 'utf8'));
  for (const [id, clips] of Object.entries(reviews))
    for (const [name, reason] of Object.entries(clips)) {
      const [clip, facing] = name.split('_');
      const set = index.sets[id];
      const sequence: string[] = set.clips[clip!][facing!];
      const hash = createHash('sha256').update(JSON.stringify([set.timing[clip!], sequence]));
      for (const frame of sequence) hash.update(readFileSync('art/src/chars/' + frame + '.png'));
      for (const file of index.groups[set.group])
        for (const ext of ['.json', '.webp']) hash.update(readFileSync('public/assets/chars/' + file + ext));
      expect(reason, id + ' ' + name + ' needs a fresh review').toContain('SHA256 ' + hash.digest('hex'));
    }
});
