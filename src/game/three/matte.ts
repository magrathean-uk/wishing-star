import type * as T from 'three';

// On integrated graphics light the matte scenery once per vertex. The
// sun and fill stay separate so a shadow only dims direct sunlight.
// Characters retain their normal skin, metal and glass shaders.
const terms = `
varying vec3 sunColour;
varying vec3 fillColour;
`;

// The vertex stage needs the light uniforms and their structures. Since three 0.188 the same chunk holds a reflection
// helper with derivatives, which exist in the fragment stage only. Nothing here calls it, so a stand-in lets it compile.
const vertexTerms = `
#define dFdx(v) (0. * (v))
#define dFdy(v) (0. * (v))
#include <lights_pars_begin>
#undef dFdx
#undef dFdy
`;

const vertexLight = `
  vec3 facing = normalize(transformedNormal);
  fillColour = ambientLightColor;
  sunColour = vec3(0.);
  #if NUM_HEMI_LIGHTS > 0
    fillColour += getHemisphereLightIrradiance(hemisphereLights[0],facing);
  #endif
  #if NUM_DIR_LIGHTS > 0
    sunColour = directionalLights[0].color * max(0., dot(facing,directionalLights[0].direction));
  #endif
  #if NUM_DIR_LIGHTS > 1
    fillColour += directionalLights[1].color * max(0., dot(facing,directionalLights[1].direction));
  #endif
  #if NUM_POINT_LIGHTS > 0
    #pragma unroll_loop_start
    for ( int i = 0; i < NUM_POINT_LIGHTS; i ++ ) {
      {
        vec3 delta = pointLights[ i ].position - mvPosition.xyz;
        float d2 = max(dot(delta,delta),0.05);
        float range = pointLights[ i ].distance;
        float ratio = range > 0. ? min(1., d2 / (range * range)) : 0.;
        float cosine = max(0.,dot(facing,delta)*inversesqrt(d2));
        fillColour += pointLights[ i ].color * (cosine * pow2(1. - ratio * ratio) / d2);
      }
    }
    #pragma unroll_loop_end
  #endif
  sunColour *= RECIPROCAL_PI;
  fillColour *= RECIPROCAL_PI;
`;

const fragmentLight = `
  float shade = 1.;
  #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
    if(receiveShadow){
      DirectionalLightShadow sun = directionalLightShadows[0];
      shade = getShadow(directionalShadowMap[0],sun.shadowMapSize,sun.shadowIntensity,sun.shadowBias,sun.shadowRadius,vDirectionalShadowCoord[0]);
    }
  #endif
  reflectedLight.directDiffuse = diffuseColor.rgb * (fillColour + sunColour * shade);
`;

// On a tablet or desktop the two paths live in one program. Switching
// the uniform costs no driver compilation during a busy part of a walk.
export function useMatteLighting(material: T.MeshStandardMaterial, adaptive?: { value: boolean }): void {
  const prepare = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  material.onBeforeCompile = function (shader, renderer) {
    prepare.call(this, shader, renderer);
    if (adaptive) {
      shader.uniforms.fastLight = adaptive;
      const varyings = terms + '\nuniform bool fastLight;\n';
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\n' + vertexTerms + varyings)
        .replace('#include <project_vertex>', '#include <project_vertex>\nif(fastLight){\n' + vertexLight + '\n}');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\n' + varyings)
        .replace(
          '#include <lights_fragment_begin>',
          'if(fastLight){\n' + fragmentLight + '\n}else{\n#include <lights_fragment_begin>',
        )
        .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n}');
      return;
    }
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\n' + vertexTerms + terms)
      .replace('#include <project_vertex>', '#include <project_vertex>\n' + vertexLight);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <lights_physical_pars_fragment>', '#undef STANDARD\n' + terms)
      .replace('#include <lights_physical_fragment>', fragmentLight)
      .replace('#include <lights_fragment_begin>', '')
      .replace('#include <lights_fragment_maps>', '')
      .replace('#include <lights_fragment_end>', '');
  };
  material.customProgramCacheKey = () => key + (adaptive ? '-adaptive' : '-matte');
}
