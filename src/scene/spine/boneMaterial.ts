import * as THREE from 'three'
import { config } from '../scene.config'
import { glslNoise } from '../../shaders/noise'

/**
 * Dark glossy bone with thin-film iridescence and a strong rim.
 * Built on MeshPhysicalMaterial (keeps PBR lighting, env reflections,
 * clearcoat, built-in iridescence) and extended via onBeforeCompile:
 *  - film thickness varies with world-space noise, view angle and cavity,
 *    so the colour slides through teal / violet / magenta across the form
 *  - baked cavity occlusion (vertex attribute aBone.r) darkens crevices
 *  - per-instance stretch of processes (aVar.x) for variation
 *  - a view-dependent two-colour rim
 */
export type BoneUniforms = {
  uTime: { value: number }
  uFilmMin: { value: number }
  uFilmMax: { value: number }
  uFilmNoise: { value: number }
  uRimA: { value: THREE.Color }
  uRimB: { value: THREE.Color }
  uRimPower: { value: number }
  uRimStrength: { value: number }
  uCavity: { value: number }
  uBodyTint: { value: THREE.Color }
  uBump: { value: number }
}

export function createBoneMaterial(instanced: boolean) {
  const s = config.spine
  const uniforms: BoneUniforms = {
    uTime: { value: 0 },
    uFilmMin: { value: s.filmMin },
    uFilmMax: { value: s.filmMax },
    uFilmNoise: { value: s.filmNoise },
    uRimA: { value: new THREE.Color(s.rimColorA) },
    uRimB: { value: new THREE.Color(s.rimColorB) },
    uRimPower: { value: s.rimPower },
    uRimStrength: { value: s.rimStrength },
    uCavity: { value: s.cavity },
    uBodyTint: { value: new THREE.Color(s.bodyTint) },
    uBump: { value: s.bump },
  }

  const mat = new THREE.MeshPhysicalMaterial({
    color: s.color,
    roughness: s.roughness,
    metalness: s.metalness,
    clearcoat: s.clearcoat,
    clearcoatRoughness: s.clearcoatRoughness,
    iridescence: s.iridescence,
    iridescenceIOR: s.iridescenceIOR,
    iridescenceThicknessMinimum: s.filmMin,
    iridescenceThicknessMaximum: s.filmMax,
    envMapIntensity: s.envIntensity,
  })

  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms)
    shader.defines = { ...(shader.defines ?? {}), BONE_INSTANCED: instanced ? 1 : 0 }

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        /* glsl */ `#include <common>
attribute vec4 aBone;
#if BONE_INSTANCED
attribute vec4 aVar;
#endif
varying vec4 vBone;
varying vec3 vBoneWorld;
varying vec3 vBoneLocal;
`,
      )
      .replace(
        '#include <begin_vertex>',
        /* glsl */ `#include <begin_vertex>
vBone = aBone;
#if BONE_INSTANCED
  // stretch transverse processes and spinous process per instance
  float sx = smoothstep(0.8, 2.4, abs(transformed.x));
  transformed.x *= 1.0 + aVar.x * sx;
  float sz = smoothstep(1.9, 3.7, transformed.z);
  transformed.z += aVar.y * sz * 0.6;
  transformed.y -= aVar.y * sz * 0.25;
#endif
vBoneLocal = transformed;
`,
      )
      .replace(
        '#include <worldpos_vertex>',
        /* glsl */ `#include <worldpos_vertex>
{
  vec4 wp = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    wp = instanceMatrix * wp;
  #endif
  vBoneWorld = (modelMatrix * wp).xyz;
}
`,
      )

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `#include <common>
uniform float uTime;
uniform float uFilmMin;
uniform float uFilmMax;
uniform float uFilmNoise;
uniform vec3 uRimA;
uniform vec3 uRimB;
uniform float uRimPower;
uniform float uRimStrength;
uniform float uCavity;
uniform vec3 uBodyTint;
uniform float uBump;
varying vec4 vBone;
varying vec3 vBoneWorld;
varying vec3 vBoneLocal;
${glslNoise}
// screen-space bump (after Mikkelsen), so fine bone texture needs no mesh detail
vec3 bonePerturb(vec3 surfPos, vec3 surfNorm, float h) {
  vec2 dHdxy = vec2(dFdx(h), dFdy(h));
  vec3 vSigmaX = normalize(dFdx(surfPos));
  vec3 vSigmaY = normalize(dFdy(surfPos));
  vec3 vN = surfNorm;
  vec3 R1 = cross(vSigmaY, vN);
  vec3 R2 = cross(vN, vSigmaX);
  float fDet = dot(vSigmaX, R1);
  vec3 vGrad = sign(fDet) * (dHdxy.x * R1 + dHdxy.y * R2);
  return normalize(abs(fDet) * vN - vGrad);
}
`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        /* glsl */ `#include <normal_fragment_maps>
{
  vec3 q = vBoneLocal;
  float h = fbm3(q * 7.0) * 0.6 + vnoise3(q * 22.0) * 0.25;
  // pores: sharp little pits, more on the body
  float pore = smoothstep(0.5, 0.85, vnoise3(q * 38.0)) * (1.0 - vBone.g * 0.6);
  h -= pore * 0.5;
  float endR2 = length(q.xz / vec2(1.16, 1.0));
  float plate = smoothstep(0.38, 0.5, abs(q.y)) * (1.0 - smoothstep(0.62, 0.82, endR2));
  // trabecular, spongy texture on the endplates
  h += plate * (vnoise3(q * 60.0) * 0.6 + fbm3(q * 14.0) * 0.6);
  normal = bonePerturb(-vViewPosition, normal, h * uBump * (1.0 + plate * 1.5));
}
`,
      )
      .replace(
        '#include <color_fragment>',
        /* glsl */ `#include <color_fragment>
float boneAO = vBone.r;
// faint warm sheen on the body, darker processes
diffuseColor.rgb = mix(diffuseColor.rgb + uBodyTint * 0.35, diffuseColor.rgb, vBone.g);
`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        /* glsl */ `#include <roughnessmap_fragment>
float rn = fbm3(vBoneLocal * 2.4);
// endplate centres are matte, porous bone; rims and processes stay wet and glossy
float endR = length(vBoneLocal.xz / vec2(1.16, 1.0));
float endplate = smoothstep(0.38, 0.5, abs(vBoneLocal.y)) * (1.0 - smoothstep(0.62, 0.82, endR));
float boneMatte = endplate;
roughnessFactor = clamp(roughnessFactor * (0.75 + 0.6 * rn) + (1.0 - boneAO) * 0.35, 0.04, 1.0);
roughnessFactor = mix(roughnessFactor, 0.62, boneMatte);
`,
      )
      .replace(
        '#include <lights_physical_fragment>',
        /* glsl */ `#include <lights_physical_fragment>
#ifdef USE_IRIDESCENCE
{
  vec3 vdir = normalize(vViewPosition);
  float facing = clamp(dot(normal, vdir), 0.0, 1.0);
  float n = fbm3(vBoneLocal * uFilmNoise + vec3(0.0, uTime * 0.03, 0.0));
  float t = clamp(0.5 + 0.55 * n + 0.35 * (1.0 - facing) - 0.25 * (1.0 - boneAO), 0.0, 1.0);
  material.iridescenceThickness = mix(uFilmMin, uFilmMax, t);
  material.iridescence *= 1.0 - 0.6 * boneMatte;
}
#endif
`,
      )
      .replace(
        '#include <aomap_fragment>',
        /* glsl */ `#include <aomap_fragment>
{
  float occ = mix(1.0, boneAO, uCavity);
  reflectedLight.indirectDiffuse *= occ;
  reflectedLight.indirectSpecular *= occ * occ;
  reflectedLight.directSpecular *= mix(1.0, occ, 0.6);
}
`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        /* glsl */ `#include <emissivemap_fragment>
{
  vec3 vdir = normalize(vViewPosition);
  float fres = pow(1.0 - clamp(dot(normal, vdir), 0.0, 1.0), uRimPower);
  float side = smoothstep(-0.6, 0.6, normal.x + 0.35 * vnoise3(vBoneWorld * 0.8));
  vec3 rim = mix(uRimA, uRimB, side);
  totalEmissiveRadiance += rim * fres * uRimStrength * boneAO;
}
`,
      )
  }
  mat.customProgramCacheKey = () => `bone-${instanced ? 1 : 0}`

  /** Pull current config into material + uniforms. Call only when configMeta.version changes. */
  function sync() {
    const c = config.spine
    uniforms.uFilmMin.value = c.filmMin
    uniforms.uFilmMax.value = c.filmMax
    uniforms.uFilmNoise.value = c.filmNoise
    uniforms.uRimA.value.set(c.rimColorA)
    uniforms.uRimB.value.set(c.rimColorB)
    uniforms.uRimPower.value = c.rimPower
    uniforms.uRimStrength.value = c.rimStrength
    uniforms.uCavity.value = c.cavity
    uniforms.uBodyTint.value.set(c.bodyTint)
    uniforms.uBump.value = c.bump
    mat.iridescenceThicknessMinimum = c.filmMin
    mat.iridescenceThicknessMaximum = c.filmMax
    mat.color.set(c.color)
    mat.roughness = c.roughness
    mat.metalness = c.metalness
    mat.clearcoat = c.clearcoat
    mat.clearcoatRoughness = c.clearcoatRoughness
    mat.iridescence = c.iridescence
    mat.iridescenceIOR = c.iridescenceIOR
    mat.envMapIntensity = c.envIntensity
  }

  return { material: mat, uniforms, sync }
}
