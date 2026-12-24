import * as THREE from 'three'
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js'

const ROWS = 96
const PRESSURE_STEPS = 10

const vertexShader = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`
const pass = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>) =>
  new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms, depthTest: false, depthWrite: false, blending: THREE.NoBlending })

/**
 * Current fluid: xy = velocity in screen heights per second, z = light left
 * behind by the pointer. Share this object as a uniform; its value is swapped
 * every step. Exactly zero when nothing has moved for a while.
 */
export const flowUniform: { value: THREE.Texture | null } = { value: null }

/** A small 2D fluid over the screen, stirred by the pointer. */
export class Fluid {
  private a: THREE.WebGLRenderTarget
  private b: THREE.WebGLRenderTarget
  private p0: THREE.WebGLRenderTarget
  private p1: THREE.WebGLRenderTarget
  private div: THREE.WebGLRenderTarget
  private quad = new FullScreenQuad()
  private calm = Infinity
  private texel = { value: new THREE.Vector2() }

  private move = pass(
    /* glsl */ `
    uniform sampler2D uFlow;
    uniform vec2 uFrom;
    uniform vec2 uTo;
    uniform vec2 uPush;
    uniform float uAspect;
    uniform float uDt;
    uniform float uRadius;
    uniform float uDrag;
    uniform float uFade;
    varying vec2 vUv;
    void main() {
      vec2 back = texture2D(uFlow, vUv).xy * uDt / vec2(uAspect, 1.0);
      vec3 f = texture2D(uFlow, vUv - back).xyz;
      f.xy *= exp(-uDrag * uDt);
      f.z *= exp(-uFade * uDt);
      // stir along the whole stretch the pointer covered this frame
      vec2 k = vec2(uAspect, 1.0);
      vec2 p = vUv * k, a = uFrom * k, ab = uTo * k - a;
      float t = clamp(dot(p - a, ab) / max(dot(ab, ab), 1e-6), 0.0, 1.0);
      vec2 d = p - a - ab * t;
      float g = exp(-dot(d, d) / (uRadius * uRadius));
      float speed = length(uPush);
      f.xy += (uPush - f.xy) * g * min(1.0, speed) * 0.55;
      f.z = min(1.0, f.z + pow(g, 9.0) * min(1.0, speed * 0.4) * 14.0 * uDt); // a much finer line than the wake
      // settle to exactly nothing
      f.xy *= smoothstep(0.0, 0.012, length(f.xy));
      f.z = max(0.0, f.z - 0.02 * uDt);
      gl_FragColor = vec4(f, 1.0);
    }`,
    {
      uFlow: { value: null }, uFrom: { value: new THREE.Vector2() }, uTo: { value: new THREE.Vector2() }, uPush: { value: new THREE.Vector2() },
      uAspect: { value: 1 }, uDt: { value: 0 }, uRadius: { value: 0.1 }, uDrag: { value: 1 }, uFade: { value: 1 },
    },
  )
  private diverge = pass(
    /* glsl */ `
    uniform sampler2D uFlow;
    uniform vec2 uTexel;
    varying vec2 vUv;
    void main() {
      float x = texture2D(uFlow, vUv + vec2(uTexel.x, 0.0)).x - texture2D(uFlow, vUv - vec2(uTexel.x, 0.0)).x;
      float y = texture2D(uFlow, vUv + vec2(0.0, uTexel.y)).y - texture2D(uFlow, vUv - vec2(0.0, uTexel.y)).y;
      gl_FragColor = vec4(0.5 * (x + y), 0.0, 0.0, 1.0);
    }`,
    { uFlow: { value: null }, uTexel: this.texel },
  )
  private press = pass(
    /* glsl */ `
    uniform sampler2D uP;
    uniform sampler2D uDiv;
    uniform vec2 uTexel;
    varying vec2 vUv;
    void main() {
      float s = texture2D(uP, vUv + vec2(uTexel.x, 0.0)).x + texture2D(uP, vUv - vec2(uTexel.x, 0.0)).x
              + texture2D(uP, vUv + vec2(0.0, uTexel.y)).x + texture2D(uP, vUv - vec2(0.0, uTexel.y)).x;
      gl_FragColor = vec4((s - texture2D(uDiv, vUv).x) * 0.25, 0.0, 0.0, 1.0);
    }`,
    { uP: { value: null }, uDiv: { value: null }, uTexel: this.texel },
  )
  private project = pass(
    /* glsl */ `
    uniform sampler2D uFlow;
    uniform sampler2D uP;
    uniform vec2 uTexel;
    varying vec2 vUv;
    void main() {
      vec3 f = texture2D(uFlow, vUv).xyz;
      f.x -= 0.5 * (texture2D(uP, vUv + vec2(uTexel.x, 0.0)).x - texture2D(uP, vUv - vec2(uTexel.x, 0.0)).x);
      f.y -= 0.5 * (texture2D(uP, vUv + vec2(0.0, uTexel.y)).x - texture2D(uP, vUv - vec2(0.0, uTexel.y)).x);
      gl_FragColor = vec4(f, 1.0);
    }`,
    { uFlow: { value: null }, uP: { value: null }, uTexel: this.texel },
  )

  constructor() {
    const target = () => new THREE.WebGLRenderTarget(ROWS, ROWS, { type: THREE.HalfFloatType, depthBuffer: false })
    this.a = target()
    this.b = target()
    this.p0 = target()
    this.p1 = target()
    this.div = target()
    flowUniform.value = this.a.texture
  }

  private draw(gl: THREE.WebGLRenderer, m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget) {
    this.quad.material = m
    gl.setRenderTarget(to)
    this.quad.render(gl)
  }

  /** from/to in uv (0..1), push in screen heights per second. */
  step(
    gl: THREE.WebGLRenderer, dt: number, aspect: number,
    from: THREE.Vector2, to: THREE.Vector2, push: THREE.Vector2,
    settings: { radius: number; drag: number; fade: number },
  ) {
    const cols = Math.round(ROWS * Math.min(2.6, Math.max(0.5, aspect)))
    if (this.a.width !== cols) {
      for (const t of [this.a, this.b, this.p0, this.p1, this.div]) t.setSize(cols, ROWS)
      this.texel.value.set(1 / cols, 1 / ROWS)
      this.calm = Infinity
      this.clear(gl)
    }
    this.calm = push.lengthSq() > 1e-4 ? 0 : this.calm + dt
    if (this.calm > 6) {
      if (this.calm !== Infinity) this.clear(gl)
      this.calm = Infinity
      return
    }
    const u = this.move.uniforms
    u.uFlow.value = this.a.texture
    u.uFrom.value.copy(from)
    u.uTo.value.copy(to)
    u.uPush.value.copy(push)
    u.uAspect.value = aspect
    u.uDt.value = dt
    u.uRadius.value = settings.radius
    u.uDrag.value = settings.drag
    u.uFade.value = settings.fade
    this.draw(gl, this.move, this.b)

    this.diverge.uniforms.uFlow.value = this.b.texture
    this.draw(gl, this.diverge, this.div)
    this.press.uniforms.uDiv.value = this.div.texture
    for (let i = 0; i < PRESSURE_STEPS; i++) {
      this.press.uniforms.uP.value = this.p0.texture
      this.draw(gl, this.press, this.p1)
      const t = this.p0
      this.p0 = this.p1
      this.p1 = t
    }
    this.project.uniforms.uFlow.value = this.b.texture
    this.project.uniforms.uP.value = this.p0.texture
    this.draw(gl, this.project, this.a)
    gl.setRenderTarget(null)
    flowUniform.value = this.a.texture
  }

  private clear(gl: THREE.WebGLRenderer) {
    for (const t of [this.a, this.b, this.p0, this.p1]) {
      gl.setRenderTarget(t)
      gl.clear()
    }
    gl.setRenderTarget(null)
  }

  dispose() {
    for (const t of [this.a, this.b, this.p0, this.p1, this.div]) t.dispose()
    for (const m of [this.move, this.diverge, this.press, this.project]) m.dispose()
    this.quad.dispose()
  }
}
