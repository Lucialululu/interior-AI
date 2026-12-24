import * as THREE from 'three'
import { glslColor, lights, palette } from '../palette'
import { flowUniform } from '../fluid/Fluid'
import { config } from '../scene.config'
import { glslNoiseTextured } from '../../shaders/noise'
import { noiseTexture } from '../../shaders/noiseTexture'

/** Uniforms every card shares; updated once per frame. */
export function createSharedCardUniforms(scene: { value: THREE.Texture | null }) {
  const c = config.cards
  return {
    uNoise: { value: noiseTexture() },
    uScene: scene,
    uResolution: { value: new THREE.Vector2(1, 1) },
    uFlow: flowUniform,
    uRipple: { value: new THREE.Vector2(config.fluid.rippleFront, config.fluid.ripple) },
    uTime: { value: 0 },
    uBend: { value: 0 },
    uRadius: { value: c.cornerRadius },
    uThickness: { value: c.thickness },
    uBevel: { value: c.bevel },
    uDab: { value: c.dabSize },
    uWarp: { value: c.warp },
    uSee: { value: c.seeThrough },
    uRefract: { value: c.refract },
    uEdge: { value: c.edgeGlow },
    uDim: { value: c.dim },
    uDuotone: { value: c.duotone },
    uFogColor: { value: new THREE.Color(config.fog.color) },
  }
}
export type SharedCardUniforms = ReturnType<typeof createSharedCardUniforms>

export function createCardMaterial(shared: SharedCardUniforms) {
  return new THREE.ShaderMaterial({
    // drawn with the see-through things so the spine is already on screen,
    // but written solid: the glass effect samples the shared scene copy
    transparent: true,
    blending: THREE.NoBlending,
    depthWrite: true,
    uniforms: {
      ...shared,
      uMap: { value: null as THREE.Texture | null },
      uCrop: { value: new THREE.Vector2(1, 1) },
      uSize: { value: new THREE.Vector2(1, 1) },
      uTint: { value: new THREE.Color() },
      /** 0 = clean photo, 1 = fully painted glass */
      uPaint: { value: 1 },
      /** 0 front .. 1 far behind */
      uFar: { value: 0 },
      /** 0 until the photo has loaded, then eases to 1 */
      uShow: { value: 0 },
      uSeed: { value: 0 },
      /** 0..1, eased while the pointer is over the card */
      uHover: { value: 0 },
      /** opacity; 0 shows the scene behind */
      uFade: { value: 1 },
      /** 0..1, a line of light reading the picture while it is being sorted */
      uScan: { value: 0 },
    },
    vertexShader: /* glsl */ `
      attribute vec2 aSide;
      attribute vec2 aOut;
      attribute vec4 aRing;
      uniform vec2 uSize;
      uniform float uRadius;
      uniform float uThickness;
      uniform float uBevel;
      uniform float uBend;
      varying vec2 vUv;
      varying vec3 vN;
      varying vec3 vView;
      varying float vFace;
      void main() {
        vec2 edge = aSide * (uSize * 0.5 - uRadius) + aOut * (uRadius - uBevel);
        vec2 p = edge * aRing.x + aOut * uBevel * aRing.y;
        float z = sign(aRing.z) * (uThickness * 0.5 - uBevel) + uBevel * aRing.z;
        // bow at speed
        z -= uBend * (p.y * p.y + 0.5 * p.x * p.x);
        vec3 n = normalize(vec3(aOut * aRing.y + vec2(uBend * p.x, 2.0 * uBend * p.y) * aRing.w, aRing.w + 1e-4));
        vUv = p / uSize + 0.5;
        vFace = abs(aRing.w);
        vN = normalize(normalMatrix * n);
        vec4 mv = modelViewMatrix * vec4(p, z, 1.0);
        vView = -mv.xyz;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      uniform sampler2D uScene;
      uniform sampler2D uFlow;
      uniform vec2 uRipple;
      uniform float uHover;
      uniform vec2 uResolution;
      uniform vec2 uCrop;
      uniform vec2 uSize;
      uniform vec3 uTint;
      uniform vec3 uFogColor;
      uniform float uPaint;
      uniform float uFar;
      uniform float uShow;
      uniform float uSeed;
      uniform float uFade;
      uniform float uScan;
      uniform float uTime;
      uniform float uDab;
      uniform float uWarp;
      uniform float uSee;
      uniform float uRefract;
      uniform float uEdge;
      uniform float uDim;
      uniform float uDuotone;
      varying vec2 vUv;
      varying vec3 vN;
      varying vec3 vView;
      varying float vFace;
      ${glslNoiseTextured}
      vec2 hash22(vec2 p) {
        vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
        q += dot(q, q.yzx + 33.33);
        return fract((q.xx + q.yz) * q.zy);
      }
      /* where the wet brush dabs around p pull their colour from; soft-edged */
      vec2 dab(vec2 p, float size) {
        vec2 g = p / size;
        vec2 cell = floor(g);
        vec2 sum = vec2(0.0);
        float total = 1e-5;
        for (int y = -1; y <= 1; y++)
          for (int x = -1; x <= 1; x++) {
            vec2 c = cell + vec2(float(x), float(y));
            vec2 h = hash22(c + uSeed);
            vec2 q = c + 0.5 + 0.42 * sin(uTime * 0.35 + 6.2831 * h);
            vec2 d = (g - q) * mat2(0.8, 0.6, -0.6, 0.8);
            float l = dot(d * vec2(0.85, 1.12), d * vec2(0.85, 1.12));
            float w = exp(-9.0 * l);
            sum += q * w;
            total += w;
          }
        return sum / total * size;
      }
      vec3 photo(vec2 uv, float lod) {
        return textureLod(uMap, clamp((uv - 0.5) * uCrop + 0.5, 0.002, 0.998), lod).rgb;
      }
      vec3 behind(vec2 uv, float lod) {
        return min(textureLod(uScene, uv, lod).rgb, vec3(4.0));
      }
      void main() {
        vec3 n = normalize(vN);
        vec3 v = normalize(vView);
        float facing = abs(dot(n, v));
        vec2 screen = gl_FragCoord.xy / uResolution;
        float k = 1.0 - (1.0 - uPaint) * uShow;

        // the pointer's wake pushes the picture like a wet surface; zero at rest
        vec2 flow = texture2D(uFlow, screen).xy;
        vec2 uvw = vUv - flow * mix(uRipple.x, uRipple.y, k);

        vec3 face = vec3(0.0);
        if (k < 0.002) {
          // at rest in front: the photo itself, untouched
          face = texture2D(uMap, clamp((uvw - 0.5) * uCrop + 0.5, 0.001, 0.999)).rgb;
        } else {
          vec2 p = uvw * uSize;
          float t = uTime * 0.12;
          // slow water: two scales of warp
          vec2 w1 = vec2(vnoise3(vec3(p * 1.1, t + uSeed)), vnoise3(vec3(p * 1.1 + 7.0, t + uSeed)));
          vec2 w2 = vec2(vnoise3(vec3(p * 4.0 + w1, t * 1.7)), vnoise3(vec3(p * 4.0 + 13.0 - w1, t * 1.7)));
          vec2 wet = p + (w1 * 0.75 + w2 * 0.25) * uWarp * k;
          // broad dabs with finer ones over them
          vec2 big = dab(wet + w2 * 0.08, uDab);
          vec2 small = dab(wet + w2 * 0.05 + 3.1, uDab * 0.36);
          float over = smoothstep(-0.15, 0.25, w1.x + w2.y * 0.6);
          vec2 q = mix(wet, mix(big, small - 3.1, over), smoothstep(0.0, 0.7, k));
          float lod = k * 4.5;
          vec3 paint = photo(q / uSize, lod);
          // pigment pools at the edge of a dab
          float pool = length(q - wet) / uDab;
          paint *= 1.0 - 0.35 * k * smoothstep(0.1, 0.6, pool);

          // the scene behind, bent by the wet surface
          vec2 bend = flow * 0.03 + (w1 * 0.5 + w2 * 0.6 + (q - wet) * 1.4) * uRefract;
          vec3 back = behind(screen + bend * vec2(uResolution.y / uResolution.x, 1.0), 1.0 + 2.0 * k);
          float lum = dot(paint, vec3(0.25, 0.6, 0.15));
          // painted photos move into the scene's colours: maroon shadows, teal or pink lights
          vec3 light = mix(${glslColor(lights.teal)}, ${glslColor(lights.pink)}, smoothstep(-0.02, 0.12, paint.r - paint.b));
          vec3 duo = mix(${glslColor(palette.maroon, 0.6)}, light, smoothstep(0.0, 0.6, lum)) * (0.35 + 0.9 * lum);
          paint = mix(paint, duo, uDuotone * k);
          // light parts of the photo hold on to the glass, dark parts let the scene through
          float hold = smoothstep(0.02, 0.75, lum) * (0.7 + 0.5 * w2.x);
          vec3 stain = mix(paint, uTint * (0.15 + lum), 0.3);
          vec3 glass = back * mix(1.5, 0.7, hold) + stain * mix(0.12, 0.55, hold) * mix(1.0, 0.45, uFar);
          face = mix(paint, glass, uSee * k);
          face *= mix(1.0, uDim, k);
          face = mix(uTint * 0.06 + back * 0.8, face, uShow);
        }

        if (uScan > 0.0) {
          float sweep = fract(uTime * 0.42 + uSeed) * 1.5 - 0.25;
          float d = vUv.y - 1.0 + sweep;
          float wake = smoothstep(0.32, 0.0, d) * step(0.0, d);
          float grid = 0.6 + 0.4 * step(0.5, fract(vUv.x * 60.0)) * step(0.5, fract(vUv.y * 80.0));
          face = mix(face, face * 0.55 + ${glslColor(lights.teal, 0.25)}, uScan * (1.0 - wake) * 0.6);
          face += (${glslColor(lights.pink, 1.6)} * exp(-abs(d) * 90.0) + ${glslColor(lights.teal, 0.35)} * wake * grid) * uScan;
        }

        // light caught just inside the border
        vec2 fromEdge = abs((vUv - 0.5) * uSize) - uSize * 0.5 + 0.17;
        float inset = -(length(max(fromEdge, 0.0)) + min(max(fromEdge.x, fromEdge.y), 0.0) - 0.17);

        // the edge: thick glass, picking up light and what is behind it
        float edge = 1.0 - smoothstep(0.55, 0.98, vFace);
        vec3 bent = behind(screen - n.xy * 0.07, 1.5);
        float sheen = pow(1.0 - facing, 2.0);
        vec3 key = normalize(vec3(-0.45, 0.75, 0.5));
        float spec = pow(max(dot(reflect(-v, n), key), 0.0), 18.0);
        vec3 tint = mix(uTint, ${glslColor(lights.teal, 1.3)}, 0.7);
        // the side wall is mostly clear; the light sits on the two bevels
        float bevel = smoothstep(0.05, 0.4, vFace) * (1.0 - smoothstep(0.75, 1.0, vFace));
        vec3 rim = bent * 1.15 + tint * uEdge * (1.0 + 0.9 * uHover) * (0.13 + 0.75 * bevel + 0.25 * sheen) + vec3(0.8, 0.9, 1.0) * spec * 1.1;
        // sheen sliding over the face as the card turns away
        face += tint * pow(1.0 - facing, 3.0) * 0.35 * k;
        face += tint * uEdge * exp(-max(inset, 0.0) * 26.0) * (0.4 + 0.5 * uHover) * k;
        face *= 1.0 + 0.22 * uHover * k;
        vec3 col = mix(face, rim, edge);
        col = mix(col, uFogColor, uFar * 0.4);

        // alpha marks clean photo (0) for the finishing pass, which then
        // leaves its colour alone; everything else in the scene writes 1
        float clean = (1.0 - smoothstep(0.0, 0.35, k)) * (1.0 - edge);
        clean *= 1.0 - uScan;
        if (uFade < 0.999) col = mix(behind(screen, 0.0), col, uFade);
        gl_FragColor = vec4(col, 1.0 - clean * uFade);
      }
    `,
  })
}
