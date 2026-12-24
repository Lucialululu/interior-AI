import * as THREE from 'three'
import { glslColor, lights } from '../palette'
import { flowUniform } from '../fluid/Fluid'
import { config } from '../scene.config'
import { glslNoise } from '../../shaders/noise'

/**
 * Coral discs as GL points. Each sprite is cut to the outline of a flat disc
 * at its own slowly turning angle, so colonies glint and never sit still,
 * while the lobe normal gives the mass a lit side and a shadow side.
 * Opaque with depth write: no sorting, no fog-like accumulation.
 */
export function createCoralMaterial() {
  const c = config.coral
  return new THREE.ShaderMaterial({
    uniforms: {
      uFlow: flowUniform,
      uCarry: { value: config.fluid.coral },
      uTime: { value: 0 },
      uPointSize: { value: c.pointSize },
      uPxScale: { value: 1000 },
      uMouse: { value: new THREE.Vector3(999, 999, 999) },
      uMousePush: { value: c.mousePush },
      uSway: { value: c.sway },
      uSwaySpeed: { value: c.swaySpeed },
      uDrag: { value: 0 },
      uLift: { value: 0 },
      uCoolDeep: { value: new THREE.Color(c.coolDeep) },
      uCoolLight: { value: new THREE.Color(c.coolLight) },
      uWarmDeep: { value: new THREE.Color(c.warmDeep) },
      uWarmLight: { value: new THREE.Color(c.warmLight) },
      uFleck: { value: new THREE.Color(c.fleck) },
      uBright: { value: c.brightness },
      uFogColor: { value: new THREE.Color(config.fog.color) },
      uFogDensity: { value: config.fog.density },
    },
    vertexShader: /* glsl */ `
      attribute vec4 aParams;
      attribute vec3 aNormal;
      uniform sampler2D uFlow;
      uniform float uCarry;
      uniform float uTime;
      uniform float uPointSize;
      uniform float uPxScale;
      uniform vec3 uMouse;
      uniform float uMousePush;
      uniform float uSway;
      uniform float uSwaySpeed;
      uniform float uDrag;
      uniform float uLift;
      uniform vec3 uCoolDeep;
      uniform vec3 uCoolLight;
      uniform vec3 uWarmDeep;
      uniform vec3 uWarmLight;
      uniform vec3 uFleck;
      uniform float uBright;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      varying vec3 vColor;
      varying vec3 vDisc;
      ${glslNoise}
      void main() {
        vec3 p = position;
        float size = aParams.x;
        float free = aParams.z;
        float drift = aParams.w;
        float seed = hash13(position * 13.7);
        float seed2 = hash13(position * 7.1 + 5.0);

        // loose discs: leave the colony, curl, shrink away
        if (drift > 0.0) {
          float ph = fract(uTime * 0.035 + drift * 7.13);
          vec3 dir = aNormal + vec3(vnoise3(p * 1.3 + ph * 2.0), 0.5 + vnoise3(p * 1.3 + 11.0 - ph * 2.0), vnoise3(p * 1.3 + 23.0 + ph));
          p += dir * ph * 1.5;
          size *= sin(ph * 3.14159);
          free = 1.0;
        }

        vec4 wp = modelMatrix * vec4(p, 1.0);

        // current: broad waves rolling through whole colonies, plus a small shiver
        float t = uTime * uSwaySpeed;
        vec3 q = wp.xyz * 0.55;
        vec3 current = vec3(
          vnoise3(q + vec3(t, 0.0, 0.0)),
          vnoise3(q + vec3(0.0, t, 4.0)) * 0.6,
          vnoise3(q + vec3(9.0, 0.0, t)));
        wp.xyz += current * uSway * free * 2.0;
        wp.xyz += vec3(sin(uTime * 1.1 + seed * 40.0), cos(uTime * 0.9 + seed2 * 40.0), 0.0) * 0.012 * free;

        // follow-through: free ends trail a turn of the spine and swing past when it stops
        float a = uDrag * free * free;
        float ca = cos(a);
        float sa = sin(a);
        wp.xz = mat2(ca, -sa, sa, ca) * wp.xz;
        wp.y -= uLift * free * free;

        // the mouse parts the discs gently (screen-plane falloff)
        vec3 dm = wp.xyz - uMouse;
        float fall = exp(-(dot(dm.xy, dm.xy) + dm.z * dm.z * 0.15) / 0.9);
        wp.xy += normalize(dm.xy + 1e-4) * fall * uMousePush * (0.3 + 0.7 * free) * (0.6 + 0.8 * seed);

        // carried along by the water the pointer stirs up
        // squeezed behind the front photo (at z 3.2), so nothing ever covers it
        float ahead = max(wp.z - 1.7, 0.0);
        wp.z -= ahead - 0.9 * (1.0 - exp(-ahead / 0.9));

        vec4 clip = projectionMatrix * viewMatrix * wp;
        vec2 flow = texture2D(uFlow, clip.xy / clip.w * 0.5 + 0.5).xy;
        wp.xy += flow * uCarry * (0.25 + 0.75 * free) * (0.5 + seed);

        vec4 mv = viewMatrix * wp;
        gl_Position = projectionMatrix * mv;
        gl_PointSize = max(1.0, size * uPointSize * uPxScale / -mv.z);

        // each disc faces its own way and turns slowly
        vec3 tumble = vec3(
          sin(seed * 50.0 + uTime * (0.25 + seed2 * 0.6)),
          cos(seed2 * 50.0 + uTime * (0.2 + seed * 0.5)),
          1.3);
        vDisc = normalize(tumble);

        // form light from the lobe normal
        vec3 n = normalize(mat3(modelMatrix) * aNormal);
        float form = clamp(dot(n, normalize(vec3(-0.35, 0.6, 0.7))) * 0.55 + 0.45, 0.0, 1.0);
        float facet = 0.5 + 0.5 * clamp(dot(vDisc, normalize(vec3(-0.5, 0.6, 0.6))), 0.0, 1.0);
        float glint = pow(clamp(dot(vDisc, normalize(vec3(0.35, 0.4, 0.85))), 0.0, 1.0), 40.0);

        // cool above, warm below, with a ragged border
        float low = smoothstep(1.5, -1.5, wp.y + vnoise3(wp.xyz * 0.6) * 1.5);
        float tone = aParams.y;
        vec3 col = mix(mix(uCoolDeep, uCoolLight, tone), mix(uWarmDeep, uWarmLight, tone), low);
        col = mix(col, uFleck, step(0.88 - 0.1 * low, seed2) * mix(0.25, 0.9, low));
        col = mix(col, ${glslColor(lights.slate)}, step(0.965, seed) * 0.6);
        col *= (0.07 + 1.1 * form * form) * facet * (0.55 + 0.7 * seed);
        col += (col + 0.08) * glint * 1.6 * form;
        col *= uBright;
        float fog = 1.0 - exp(-uFogDensity * uFogDensity * mv.z * mv.z);
        vColor = mix(col, uFogColor, fog);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      varying vec3 vDisc;
      void main() {
        vec2 q = gl_PointCoord * 2.0 - 1.0;
        q.y = -q.y;
        // where this pixel meets the tilted disc
        float z = -dot(q, vDisc.xy) / vDisc.z;
        float r2 = dot(q, q) + z * z;
        if (r2 > 1.0) discard;
        gl_FragColor = vec4(vColor * (0.88 + 0.3 * smoothstep(0.55, 0.95, r2)), 1.0);
      }
    `,
  })
}
