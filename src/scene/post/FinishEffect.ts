import { Effect } from 'postprocessing'
import * as THREE from 'three'
import { flowUniform } from '../fluid/Fluid'
import { glslColor, lights } from '../palette'

/**
 * The film look in one pass: colour split, tone mapping, saturation, vignette
 * and grain. Pixels whose alpha is 0 are clean photo (see cardMaterial) and
 * skip all of it, bloom included, so the front picture keeps its true colour.
 * Must run in the same pass as bloom, directly after it.
 */
const fragment = /* glsl */ `
uniform vec2 split;
uniform float exposure;
uniform float saturation;
uniform vec2 vignette;
uniform float grain;
uniform sampler2D flow;
uniform float trail;

vec3 film(vec3 c) {
  c *= exposure / 0.6;
  c = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777) * c;
  vec3 a = c * (c + 0.0245786) - 0.000090537;
  vec3 b = c * (0.983729 * c + 0.4329510) + 0.238081;
  c = a / b;
  c = mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602) * c;
  return clamp(c, 0.0, 1.0);
}
float grainHash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  vec4 base = texture2D(inputBuffer, uv);
  float clean = 1.0 - clamp(base.a, 0.0, 1.0);
  vec3 bloom = max(inputColor.rgb - base.rgb, 0.0);
  vec2 fromCentre = uv - 0.5;
  vec2 off = split * smoothstep(0.1, 0.7, length(fromCentre)) * (1.0 - clean);
  vec3 col = vec3(texture2D(inputBuffer, uv + off).r, base.g, texture2D(inputBuffer, uv - off).b) + bloom;

  // faint light left in the water, teal one way and pink the other
  vec4 water = texture2D(flow, uv);
  float turn = smoothstep(-0.7, 0.7, water.x - water.y);
  col += mix(${glslColor(lights.pink)}, ${glslColor(lights.teal)}, turn) * water.z * water.z * trail;

  col = film(col);
  col = mix(vec3(dot(col, vec3(0.2126, 0.7152, 0.0722))), col, saturation);
  col *= mix(1.0, smoothstep(0.85, vignette.x * 0.8, length(fromCentre) * (vignette.y + vignette.x)), 1.0);
  float g = grainHash(floor(uv * resolution) + fract(time) * 71.0) - 0.5;
  col += g * grain * (0.35 * sqrt(max(col, 0.0)) + 0.01);

  outputColor = vec4(mix(max(col, 0.0), clamp(base.rgb, 0.0, 1.0), clean), 1.0);
}
`

export class FinishEffect extends Effect {
  constructor() {
    super('FinishEffect', fragment, {
      uniforms: new Map<string, THREE.Uniform>([
        ['split', new THREE.Uniform(new THREE.Vector2())],
        ['exposure', new THREE.Uniform(1)],
        ['saturation', new THREE.Uniform(1)],
        ['vignette', new THREE.Uniform(new THREE.Vector2(0.28, 0.72))],
        ['flow', flowUniform as THREE.Uniform],
        ['trail', new THREE.Uniform(0.1)],
        ['grain', new THREE.Uniform(0.1)],
      ]),
    })
  }
}
