import * as T from 'three';

// Matte objects on the UHD 620 still need the island's light colours,
// shadows, normal detail and glowing windows. Use Three's diffuse lighting
// equations for them. Leave the hero, water, glass and metal on the regular
// material. Choose once before the first draw to avoid recompiling mid-walk.
const diffuse = T.ShaderChunk.lights_lambert_pars_fragment.replace('varying vec3 vViewPosition;', '#undef STANDARD');
const surface = T.ShaderChunk.lights_lambert_fragment.replace('= specularStrength;', '= 0.;');

export function useMatteLighting(material: T.MeshStandardMaterial): void {
  const prepare = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  material.onBeforeCompile = function (shader, renderer) {
    prepare.call(this, shader, renderer);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <lights_physical_pars_fragment>', diffuse)
      .replace('#include <lights_physical_fragment>', surface);
  };
  material.customProgramCacheKey = () => key + '-matte';
}
