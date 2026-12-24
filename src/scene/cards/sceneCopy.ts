import * as THREE from 'three'

/** The scene without cards, with a blur chain; also used to soften it behind an open picture. */
export const sceneUniform: { value: THREE.Texture | null } = { value: null }

/**
 * One copy of the scene as it looks before any card is drawn, at half size
 * with a blur chain (mipmaps), shared by every card for refraction. Much
 * cheaper than a transmission pass per card: two blits per frame.
 */
export class SceneCopy {
  private full: THREE.WebGLRenderTarget | null = null
  private half: THREE.WebGLRenderTarget | null = null
  readonly uniform = sceneUniform

  /** Call from onBeforeRender of something drawn after the spine and before the cards. */
  capture(renderer: THREE.WebGLRenderer) {
    const src = renderer.getRenderTarget()
    if (!src) return
    if (!this.full || !this.half || this.full.width !== src.width || this.full.height !== src.height) {
      this.dispose()
      const opts = { type: src.texture.type, depthBuffer: false }
      this.full = new THREE.WebGLRenderTarget(src.width, src.height, opts)
      this.half = new THREE.WebGLRenderTarget(src.width >> 1, src.height >> 1, {
        ...opts,
        generateMipmaps: true,
        minFilter: THREE.LinearMipmapLinearFilter,
      })
      renderer.initRenderTarget(this.full)
      renderer.initRenderTarget(this.half)
      this.uniform.value = this.half.texture
    }
    const gl = renderer.getContext() as WebGL2RenderingContext
    const { state, properties } = renderer
    const fb = (t: THREE.WebGLRenderTarget) => (properties.get(t) as { __webglFramebuffer: WebGLFramebuffer }).__webglFramebuffer
    const drawing = gl.getParameter(gl.DRAW_FRAMEBUFFER_BINDING) as WebGLFramebuffer
    const w = src.width
    const h = src.height
    // resolving antialiasing needs equal sizes, so: resolve, then shrink
    state.bindFramebuffer(gl.READ_FRAMEBUFFER, drawing)
    state.bindFramebuffer(gl.DRAW_FRAMEBUFFER, fb(this.full))
    gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST)
    state.bindFramebuffer(gl.READ_FRAMEBUFFER, fb(this.full))
    state.bindFramebuffer(gl.DRAW_FRAMEBUFFER, fb(this.half))
    gl.blitFramebuffer(0, 0, w, h, 0, 0, this.half.width, this.half.height, gl.COLOR_BUFFER_BIT, gl.LINEAR)
    state.bindTexture(gl.TEXTURE_2D, (properties.get(this.half.texture) as { __webglTexture: WebGLTexture }).__webglTexture)
    gl.generateMipmap(gl.TEXTURE_2D)
    state.bindFramebuffer(gl.READ_FRAMEBUFFER, drawing)
    state.bindFramebuffer(gl.DRAW_FRAMEBUFFER, drawing)
  }

  dispose() {
    this.full?.dispose()
    this.half?.dispose()
    this.full = this.half = null
    this.uniform.value = null
  }
}
