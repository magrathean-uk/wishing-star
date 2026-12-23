import * as T from 'three';
import { expect, it } from 'vitest';
import { diffuseSky } from '../src/game/three/skylight.ts';

it('keeps the light of the sky diffuse, on the material and on its clear coat', () => {
  const chunk = T.ShaderChunk.lights_fragment_begin;
  // Importing the module changed the chunk that every standard material is built from. If three words it differently,
  // the sheen is back in the picture and this fails.
  expect(chunk).toContain('vec3 radiance = vec3( 0.0 );');
  expect(chunk).toContain('clearcoatRadiance += vec3( 0.0 );');
  expect(chunk).not.toMatch(/getIndirectLightRadiance\( reflect/);
  // the diffuse part stays
  expect(chunk).toContain('irradiance += getHemisphereLightIrradiance( hemisphereLights[ i ], geometryNormal );');
  expect(diffuseSky(chunk)).toBe(chunk);
});
