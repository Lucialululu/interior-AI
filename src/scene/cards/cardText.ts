import * as THREE from 'three'
import type { GalleryItem } from '../../gallery/source'

const W = 1024
const H = 224
const FAMILY = '"JetBrains Mono", monospace'

/** Resolves once the lettering font can be drawn to a canvas. */
export const fontsReady = Promise.all([document.fonts.load(`100 80px ${FAMILY}`), document.fonts.load(`300 30px ${FAMILY}`)])

/** Title and category drawn to a small texture: red = letters, green = soft shadow behind them. */
export class CardText {
  private canvas = document.createElement('canvas')
  readonly texture: THREE.CanvasTexture
  constructor() {
    this.canvas.width = W
    this.canvas.height = H
    this.texture = new THREE.CanvasTexture(this.canvas)
    this.texture.generateMipmaps = true
    this.texture.minFilter = THREE.LinearMipmapLinearFilter
    this.texture.anisotropy = 4
  }

  draw(item: Pick<GalleryItem, 'title' | 'category'>) {
    const g = this.canvas.getContext('2d')!
    g.globalCompositeOperation = 'source-over'
    g.fillStyle = '#000'
    g.fillRect(0, 0, W, H)
    g.globalCompositeOperation = 'lighter'
    const title = item.title.toUpperCase()
    let size = 82
    const setTitle = () => (g.font = `100 ${size}px ${FAMILY}`)
    setTitle()
    const room = W - 72
    const wide = g.measureText(title).width
    if (wide > room) {
      size *= room / wide
      setTitle()
    }
    for (const [color, blur] of [['#0f0', 18], ['#f00', 0]] as const) {
      g.shadowColor = blur ? '#0f0' : 'transparent'
      g.shadowBlur = blur
      g.fillStyle = color
      for (let i = 0; i < (blur ? 2 : 1); i++) {
        g.font = `300 27px ${FAMILY}`
        g.letterSpacing = '5px'
        g.fillText(item.category.toUpperCase(), 36, 62)
        g.letterSpacing = '0px'
        setTitle()
        g.fillText(title, 33, 154)
      }
    }
    this.texture.needsUpdate = true
  }
}

export const TEXT_ASPECT = W / H

/** Lettering that breaks into tall colour-split streaks as uBreak goes 0 -> 1. */
export function createTextMaterial(map: THREE.Texture) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    premultipliedAlpha: true,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    uniforms: {
      uText: { value: map },
      uBreak: { value: 1 },
      uSide: { value: 0 },
      uFade: { value: 1 },
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uText;
      uniform float uBreak;
      uniform float uSide;
      uniform float uFade;
      uniform float uTime;
      varying vec2 vUv;
      float h1(float n) { return fract(sin(n * 91.345) * 47453.5453); }
      vec2 letters(vec2 uv) {
        vec2 inside = step(vec2(0.0), uv) * step(uv, vec2(1.0));
        return texture2D(uText, uv).rg * inside.x * inside.y;
      }
      void main() {
        // each narrow column lets go at its own moment, sweeping across the line
        float cols = 150.0;
        float c = floor(vUv.x * cols);
        float r = h1(c);
        float sweep = uSide > 0.0 ? vUv.x : 1.0 - vUv.x;
        float b = smoothstep(0.0, 1.0, uBreak * 2.1 - (1.0 - sweep) * 0.7 - r * 0.4);

        // whole strips repeat a single slice of the letters, pulled tall
        float strip = floor(vUv.x * 34.0);
        float sr = h1(strip + 5.0);
        vec2 uv = vUv;
        float held = (strip + 0.5 + (fract(vUv.x * 34.0) - 0.5) * 0.25) / 34.0;
        uv.x = mix(uv.x, held + (sr - 0.5) * 0.03, b);
        uv.y = 0.42 + (uv.y - 0.42) / (1.0 + b * (0.5 + 2.2 * r)) + (sr - 0.5) * 0.12 * b;
        uv.y += sin(uTime * 1.3 + strip) * 0.012 * b;

        float split = 0.0012 + 0.012 * b;
        vec2 mid = letters(uv);
        // splits into the palette's pink and teal, which overlap to near white
        vec3 ink = min(letters(uv - vec2(split, 0.0)).r * vec3(0.95, 0.38, 0.5) + letters(uv + vec2(split, 0.0)).r * vec3(0.16, 0.6, 0.55), 1.0);
        float scan = mix(1.0, 0.45 + 0.55 * step(0.35, fract(vUv.x * cols)), b);
        float a = uFade * (1.0 - 0.75 * smoothstep(0.35, 1.0, uBreak));
        ink *= scan * a * vec3(0.96, 0.95, 1.0) * 1.25;
        float shade = clamp(mid.g * 1.1, 0.0, 0.7) * (1.0 - b) * a;
        float cover = max(max(ink.r, ink.g), ink.b);
        gl_FragColor = vec4(ink, clamp(max(cover, shade), 0.0, 1.0));
      }
    `,
  })
}
