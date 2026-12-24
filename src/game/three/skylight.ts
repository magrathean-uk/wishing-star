import { ShaderChunk } from 'three';

// Since three 0.188 a hemisphere light also reflects off every standard material, as a pale sheen over the whole
// picture. The island's colours and lamps were chosen without it, and the fast path in matte.ts has no such term, so
// scenery would change brightness whenever the game swaps the two. Light from the sky stays diffuse here.
const SHEEN =
  /getIndirectLightRadiance\( reflect\( - geometryViewDir, (?:radianceNormal|geometryClearcoatNormal) \), \w+, material\.\w+ \)/g;

/** The given light chunk without the reflections of the sky. */
export function diffuseSky(chunk: string): string {
  return chunk.replace(SHEEN, 'vec3( 0.0 )');
}

ShaderChunk.lights_fragment_begin = diffuseSky(ShaderChunk.lights_fragment_begin);
