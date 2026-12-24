import * as THREE from 'three'
import { glslColor, lights, palette } from '../palette'
import { config } from '../scene.config'
import { glslNoiseTextured } from '../../shaders/noise'
import { noiseTexture } from '../../shaders/noiseTexture'

/**
 * Clear glass bone with thin-film iridescence and a strong rim.
 * Built on MeshPhysicalMaterial (keeps PBR lighting, env reflections,
 * clearcoat, built-in iridescence) and extended via onBeforeCompile:
 *  - film thickness varies with world-space noise, view angle and cavity,
 *    so the colour slides through the palette across the form
 *  - baked cavity occlusion (vertex attribute aBone.r) darkens crevices
 *  - per-instance stretch of processes (aVar.x) for variation
 *  - a view-dependent two-colour rim
 */
export type BoneUniforms = {
  uNoise: { value: THREE.Data3DTexture }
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
  uPatchCool: { value: THREE.Color }
  uPatchWarm: { value: THREE.Color }
  uPatch: { value: number }
  uGlitter: { value: number }
  uSurface: { value: number }
}

/** Per-instance stretch of the processes; shared so the depth pass matches exactly. */
const stretch = /* glsl */ `#if BONE_INSTANCED
  // stretch transverse processes and spinous process per instance
  float sx = smoothstep(0.8, 2.4, abs(transformed.x));
  transformed.x *= 1.0 + aVar.x * sx;
  float sz = smoothstep(1.9, 3.7, transformed.z);
  transformed.z += aVar.y * sz * 0.6;
  transformed.y -= aVar.y * sz * 0.25;
#endif
`

/**
 * Depth only, drawn just before the glass, so hidden surfaces are rejected
 * before the expensive shading. transmission > 0 only sorts it into the same
 * pass as the glass; FrontSide keeps it out of the refraction buffer.
 */
export function createBoneDepthMaterial() {
  const mat = new THREE.MeshBasicMaterial({ colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 })
  Object.assign(mat, { transmission: 1 })
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\n#define BONE_INSTANCED 1\nattribute vec4 aVar;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + stretch)
    // the stock fragment shader does not compile with transmission set
    shader.fragmentShader = 'void main() { gl_FragColor = vec4(0.0); }'
  }
  mat.customProgramCacheKey = () => 'bone-depth'
  return mat
}

export function createBoneMaterial(instanced: boolean) {
  const s = config.spine
  const uniforms: BoneUniforms = {
    uNoise: { value: noiseTexture() },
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
    uPatchCool: { value: new THREE.Color(s.patchCool) },
    uPatchWarm: { value: new THREE.Color(s.patchWarm) },
    uPatch: { value: s.patchStrength },
    uGlitter: { value: s.glitter },
    uSurface: { value: s.surface },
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
    // one shared refraction pass for the whole spine; DoubleSide adds the
    // glass's own back surfaces to it, which is what gives it inner depth
    side: THREE.DoubleSide,
    transmission: s.transmission,
    ior: s.ior,
    thickness: s.thickness,
    dispersion: s.dispersion,
    attenuationColor: s.absorb,
    attenuationDistance: s.absorbDistance,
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
${stretch}vBoneLocal = transformed;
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
uniform vec3 uPatchCool;
uniform vec3 uPatchWarm;
uniform float uPatch;
uniform float uGlitter;
uniform float uSurface;
varying vec4 vBone;
varying vec3 vBoneWorld;
varying vec3 vBoneLocal;
${glslNoiseTextured}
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
#ifndef FLIP_SIDED // back surfaces are only seen refracted: skip fine bump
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
#endif
`,
      )
      .replace(
        '#include <color_fragment>',
        /* glsl */ `#include <color_fragment>
float boneAO = vBone.r;
// faint warm sheen on the body, darker processes
diffuseColor.rgb = mix(diffuseColor.rgb * mix(vec3(1.0), uBodyTint * 3.0, 0.25), diffuseColor.rgb, vBone.g);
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
roughnessFactor = mix(roughnessFactor, 0.3, boneMatte);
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
  // three-way rim palette driven by slow spatial noise: teal / slate / pink
  float rn2 = vnoise3(vBoneWorld * 0.55 + vec3(0.0, uTime * 0.02, 0.0)) * 0.5 + 0.5;
  vec3 slate = ${glslColor(palette.slate, 3)};
  vec3 rim = rn2 < 0.5 ? mix(uRimA, slate, smoothstep(0.15, 0.5, rn2)) : mix(slate, uRimB, smoothstep(0.5, 0.85, rn2));
  float edge = 1.0 - clamp(dot(normal, vdir), 0.0, 1.0);
  float drift = vnoise3(vBoneLocal * 1.7 + vec3(0.0, uTime * 0.06, 0.0));
  float drift2 = vnoise3(vBoneLocal * 2.3 + vec3(5.0, -uTime * 0.05, 2.0));
  // thin bright contour, broken up along its length
  float contour = smoothstep(0.74, 0.92, edge) * (0.45 + 0.55 * smoothstep(-0.3, 0.4, drift2));
  totalEmissiveRadiance += mix(rim, vec3(0.85, 0.92, 1.0), 0.35) * (fres * 0.6 + contour * 0.6) * uRimStrength * boneAO;

  // soft-edged film patches: cool where the form turns up, warm where it turns down
  float cool = smoothstep(0.8, 1.12, dot(normal, normalize(vec3(-0.6, 0.62, 0.5))) + drift * 0.38);
  float warm = smoothstep(0.74, 1.1, dot(normal, normalize(vec3(0.35, -0.72, 0.6))) + drift2 * 0.38);
  // warm light from below, cool from above, matching the coral
  float low = smoothstep(2.6, -2.6, vBoneWorld.y);
  // colour runs through each patch: slate edge, saturated middle, pale core
  float hueSlide = smoothstep(-0.18, 0.22, drift2 - drift * 0.6);
  vec3 coolCol = mix(slate, mix(uPatchCool, uPatchWarm, hueSlide * 0.9), smoothstep(0.1, 0.6, cool));
  vec3 warmCol = mix(slate, mix(uPatchWarm, uPatchCool, hueSlide * 0.75), smoothstep(0.1, 0.6, warm));
  vec3 film = coolCol * cool * mix(1.0, 0.5, low) + warmCol * warm * mix(0.65, 0.9, low);
  film += vec3(0.75, 0.85, 1.0) * (pow(cool, 6.0) * 0.16 + pow(warm, 6.0) * 0.08);
  float grain = 0.72 + 0.28 * vnoise3(vBoneLocal * 34.0);
  float process = 0.35 + 0.65 * smoothstep(0.0, 0.35, vBone.g);
  totalEmissiveRadiance += film * uPatch * uSurface * grain * process * boneAO;

  // bodies: granular, glittering bone
  float onBody = 1.0 - smoothstep(0.0, 0.3, vBone.g);
  vec3 cell = floor(vBoneLocal * 46.0);
  float seed = hash13(cell + 3.7);
  float twinkle = 0.6 + 0.4 * sin(seed * 60.0 + uTime * 0.7 + dot(vdir, vec3(19.0, 23.0, 7.0)));
  float speck = pow(hash13(cell), 5.0) * twinkle;
  float mottled = smoothstep(-0.35, 0.5, fbm3(vBoneLocal * 3.2));
  vec3 dustCol = mix(mix(uPatchCool, slate, 0.6), uPatchWarm, low);
  dustCol = mix(dustCol, ${glslColor(lights.pink)}, step(0.9, seed) * low);
  float lit = 0.25 + 0.75 * clamp(dot(normal, normalize(vec3(0.25, 0.3, 0.85))), 0.0, 1.0);
  totalEmissiveRadiance += dustCol * (0.07 + 1.3 * speck) * mottled * lit * onBody * uGlitter * uSurface * boneAO;
}
`,
      )
  }
  let build = 0
  mat.customProgramCacheKey = () => `bone-${instanced ? 1 : 0}-${build}`

  /**
   * Works around a Metal driver quirk (seen on M1 Pro, Chrome): the first
   * build of this shader in a fresh browser runs about 5x slower than an
   * identical second build, for as long as the page is open. Call once, a few
   * frames after the glass is first drawn.
   */
  function rebuild() {
    build++
    mat.needsUpdate = true
  }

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
    uniforms.uPatchCool.value.set(c.patchCool)
    uniforms.uPatchWarm.value.set(c.patchWarm)
    uniforms.uPatch.value = c.patchStrength
    uniforms.uGlitter.value = c.glitter
    uniforms.uSurface.value = c.surface
    mat.iridescenceThicknessMinimum = c.filmMin
    mat.iridescenceThicknessMaximum = c.filmMax
    mat.color.set(c.color)
    mat.roughness = c.roughness
    mat.metalness = c.metalness
    mat.transmission = c.transmission
    mat.ior = c.ior
    mat.thickness = c.thickness
    mat.dispersion = c.dispersion
    mat.attenuationColor.set(c.absorb)
    mat.attenuationDistance = c.absorbDistance
    mat.clearcoat = c.clearcoat
    mat.clearcoatRoughness = c.clearcoatRoughness
    mat.iridescence = c.iridescence
    mat.iridescenceIOR = c.iridescenceIOR
    mat.envMapIntensity = c.envIntensity
  }

  return { material: mat, uniforms, sync, rebuild }
}
