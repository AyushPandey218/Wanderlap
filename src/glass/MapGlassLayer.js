// Glass drawn inside the ride map's own WebGL context, as the map's last layer.
// The finished map frame is blitted GPU-side (no readback, no preserveDrawingBuffer),
// blurred at quarter resolution and composited under the page's panels.
// MapLibre marks its GL state dirty around custom layers, so state changes here are safe.
import { BLUR_FS, COMPOSITE_FS, MAX_PANELS, program, target } from "./GlassRenderer.js";

export class MapGlassLayer {
  constructor(host) {
    this.id = "glass";
    this.type = "custom";
    this.renderingMode = "2d";
    this.host = host; // the page GlassRenderer: owns the panel list
    this.rects = new Float32Array(MAX_PANELS * 4);
    this.props = new Float32Array(MAX_PANELS * 4);
    this.fade = new Float32Array(MAX_PANELS);
    this.alpha = new Float32Array(MAX_PANELS);
  }
  onAdd(map, gl) {
    this.map = map;
    this.gl = gl;
    this.blur = program(gl, BLUR_FS);
    this.composite = program(gl, COMPOSITE_FS);
    this.vao = gl.createVertexArray();
    gl.bindVertexArray(this.vao);
    this.vbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
  }
  onRemove(map, gl) {
    [this.blurA, this.blurB].forEach((t) => t && (gl.deleteTexture(t.tex), gl.deleteFramebuffer(t.fb)));
    gl.deleteVertexArray(this.vao);
    gl.deleteBuffer(this.vbo);
  }
  ensure(gl, w, h) {
    if (w === this.w && h === this.h) return;
    [this.blurA, this.blurB].forEach((t) => t && (gl.deleteTexture(t.tex), gl.deleteFramebuffer(t.fb)));
    this.w = w; this.h = h;
    this.blurA = target(gl, Math.ceil(w / 4), Math.ceil(h / 4));
    this.blurB = target(gl, Math.ceil(w / 4), Math.ceil(h / 4));
  }
  pass(gl, prog, out, bind) {
    gl.useProgram(prog.p);
    gl.bindFramebuffer(gl.FRAMEBUFFER, out.fb);
    gl.viewport(0, 0, out.w, out.h);
    bind(prog.u);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  render(gl) {
    if (!this.host || this.host.panels.size === 0) return;
    const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
    const canvas = this.map.getCanvas();
    const dpr = w / canvas.clientWidth;
    const n = this.host.collect(canvas.getBoundingClientRect(), dpr, this.rects, this.props, this.fade, this.alpha);
    if (!n) return;
    const fb = gl.getParameter(gl.FRAMEBUFFER_BINDING);
    this.ensure(gl, w, h);
    gl.bindVertexArray(this.vao);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.STENCIL_TEST);
    gl.disable(gl.CULL_FACE);
    gl.disable(gl.BLEND);
    gl.colorMask(true, true, true, true);
    // 1. GPU copy of the finished map frame straight to quarter resolution.
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, fb);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.blurA.fb);
    gl.blitFramebuffer(0, 0, w, h, 0, 0, this.blurA.w, this.blurA.h, gl.COLOR_BUFFER_BIT, gl.LINEAR);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
    gl.activeTexture(gl.TEXTURE0);
    // 2. One separable blur (wide taps). Few render-target switches: phone GPUs are tile-based.
    gl.bindTexture(gl.TEXTURE_2D, this.blurA.tex);
    this.pass(gl, this.blur, this.blurB, (u) => { gl.uniform1i(u.s, 0); gl.uniform2f(u.dir, 2.4 / this.blurA.w, 0); });
    gl.bindTexture(gl.TEXTURE_2D, this.blurB.tex);
    this.pass(gl, this.blur, this.blurA, (u) => { gl.uniform1i(u.s, 0); gl.uniform2f(u.dir, 0, 2.4 / this.blurA.h); });
    // 3. Panels blended over the map.
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.viewport(0, 0, w, h);
    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.blurA.tex);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.blurA.tex);
    const c = this.composite;
    gl.useProgram(c.p);
    gl.uniform1i(c.u.scene, 0);
    gl.uniform1i(c.u.blurred, 1);
    gl.uniform2f(c.u.res, w, h);
    gl.uniform1i(c.u.count, n);
    gl.uniform1f(c.u.showScene, 0);
    gl.uniform4fv(c.u.rects, this.rects);
    gl.uniform4fv(c.u.props, this.props);
    gl.uniform1fv(c.u.fadeAt, this.fade);
    gl.uniform1fv(c.u.alpha, this.alpha);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindVertexArray(null);
  }
}
