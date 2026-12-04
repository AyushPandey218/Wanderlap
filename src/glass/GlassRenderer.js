// WebGL glass: panels refract and blur whatever is behind them.
// Page screens: a slow procedural backdrop drawn here. Ride screen: the map
// draws its own glass in its WebGL context (MapGlassLayer), so nothing is copied
// between canvases. Pipeline: scene -> 1/4-res two-pass blur -> composite with
// rounded-rect SDF refraction, chromatic edge, rim light and specular.

export const MAX_PANELS = 16;

export const QUAD_VS = `#version 300 es
in vec2 p; out vec2 uv;
void main(){ uv = p * 0.5 + 0.5; gl_Position = vec4(p, 0.0, 1.0); }`;

export const BACKDROP_FS = `#version 300 es
precision highp float;
in vec2 uv; out vec4 o; uniform float t; uniform vec2 res;
vec3 blob(vec2 c, float r, vec3 col, vec2 q){ float d = length((q - c) * vec2(res.x / res.y, 1.0)); return col * smoothstep(r, 0.0, d); }
void main(){
  vec2 q = uv;
  vec3 c = mix(vec3(0.016, 0.022, 0.036), vec3(0.036, 0.058, 0.110), q.y);
  c += blob(vec2(0.85 + 0.06 * sin(t * 0.11), 0.95 + 0.04 * cos(t * 0.07)), 0.80, vec3(0.10, 0.19, 0.36), q);
  c += blob(vec2(0.10 + 0.05 * cos(t * 0.09), 0.62 + 0.05 * sin(t * 0.13)), 0.55, vec3(0.05, 0.11, 0.24), q);
  c += blob(vec2(0.55 + 0.08 * sin(t * 0.05), 0.20 + 0.04 * sin(t * 0.08)), 0.50, vec3(0.07, 0.06, 0.18), q);
  c += blob(vec2(0.30 + 0.05 * sin(t * 0.06), 0.88), 0.35, vec3(0.04, 0.14, 0.22), q);
  o = vec4(c, 1.0);
}`;

export const COPY_FS = `#version 300 es
precision mediump float; in vec2 uv; out vec4 o; uniform sampler2D s; uniform float flipY;
void main(){ vec2 q = vec2(uv.x, mix(uv.y, 1.0 - uv.y, flipY)); o = texture(s, q); }`;

export const BLUR_FS = `#version 300 es
precision mediump float; in vec2 uv; out vec4 o; uniform sampler2D s; uniform vec2 dir;
void main(){
  vec4 c = texture(s, uv) * 0.227027;
  c += (texture(s, uv + dir * 1.384615) + texture(s, uv - dir * 1.384615)) * 0.316216;
  c += (texture(s, uv + dir * 3.230769) + texture(s, uv - dir * 3.230769)) * 0.070270;
  o = c;
}`;

export const COMPOSITE_FS = `#version 300 es
precision highp float;
in vec2 uv; out vec4 o;
uniform sampler2D scene, blurred;
uniform vec2 res; uniform int count; uniform float showScene;
uniform vec4 rects[${MAX_PANELS}];   // x, y (top-left, px), w, h
uniform vec4 props[${MAX_PANELS}];   // radius px, tint alpha, refraction px, highlight
uniform float fadeAt[${MAX_PANELS}]; // px y where the panel fades out (scroll area edge)
uniform float alpha[${MAX_PANELS}];  // panel opacity (page transitions)
float sdRound(vec2 p, vec2 b, float r){ vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
void main(){
  vec2 px = vec2(uv.x * res.x, (1.0 - uv.y) * res.y);
  vec4 base = showScene > 0.5 ? texture(scene, uv) : vec4(0.0);
  // Premultiplied accumulation, back to front, so overlapping panels (a tab
  // sliding over another, the tab bar over a card) blend instead of clipping.
  vec3 P = base.rgb * base.a; float A = base.a;
  float shadow = 0.0;
  for (int i = 0; i < ${MAX_PANELS}; i++) {
    if (i >= count) break;
    vec4 r = rects[i]; vec4 pr = props[i];
    vec2 c = r.xy + r.zw * 0.5;
    float d = sdRound(px - c, r.zw * 0.5, pr.x);
    if (d > 0.0) shadow = max(shadow, alpha[i] * 0.28 * exp(-d / 14.0) * smoothstep(-8.0, 30.0, (px.y - c.y) + r.w * 0.5));
  }
  P *= 1.0 - shadow; A = A + shadow * (1.0 - A);
  for (int i = 0; i < ${MAX_PANELS}; i++) {
    if (i >= count) break;
    vec4 r = rects[i]; vec4 pr = props[i];
    vec2 c = r.xy + r.zw * 0.5;
    float d = sdRound(px - c, r.zw * 0.5, pr.x);
    if (d > 0.0) continue;
    float aa = smoothstep(0.0, -1.2, d) * (1.0 - smoothstep(fadeAt[i] - 48.0, fadeAt[i], px.y)) * alpha[i];
    if (aa <= 0.001) continue;
    // Normal from the SDF gradient; refraction is strongest near the rim.
    float e = 1.0;
    vec2 n = normalize(vec2(sdRound(px - c + vec2(e, 0.0), r.zw * 0.5, pr.x) - sdRound(px - c - vec2(e, 0.0), r.zw * 0.5, pr.x),
                            sdRound(px - c + vec2(0.0, e), r.zw * 0.5, pr.x) - sdRound(px - c - vec2(0.0, e), r.zw * 0.5, pr.x)) + 1e-5);
    float edge = clamp(1.0 + d / 22.0, 0.0, 1.0);
    float bend = pow(edge, 2.5) * pr.z;
    vec2 off = -n * bend / res; off.y = -off.y;
    vec3 col;
    col.r = texture(blurred, uv + off * 1.08).r;
    col.g = texture(blurred, uv + off).g;
    col.b = texture(blurred, uv + off * 0.92).b;
    col = mix(col * 1.25 + 0.035, vec3(0.10, 0.14, 0.22), pr.y);
    float rim = smoothstep(-2.5, 0.0, d) * 0.7 + pow(edge, 5.0) * 0.28;
    float top = smoothstep(r.y + r.w * 0.6, r.y, px.y) * 0.10 * pr.w;
    float spec = pow(max(0.0, dot(n, normalize(vec2(-0.4, -1.0)))), 6.0) * pow(edge, 3.0) * 0.35 * pr.w;
    col += vec3(0.85, 0.92, 1.0) * (rim * 0.35 + top + spec);
    P = P * (1.0 - aa) + col * aa;
    A = A * (1.0 - aa) + aa;
  }
  o = A > 0.0001 ? vec4(P / A, A) : vec4(0.0);
}`;

function compile(gl, type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
  return s;
}
export function program(gl, fs) {
  const p = gl.createProgram();
  gl.attachShader(p, compile(gl, gl.VERTEX_SHADER, QUAD_VS));
  gl.attachShader(p, compile(gl, gl.FRAGMENT_SHADER, fs));
  gl.bindAttribLocation(p, 0, "p");
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  const u = new Proxy({}, { get: (c, k) => (k in c ? c[k] : (c[k] = gl.getUniformLocation(p, k))) });
  return { p, u };
}
export function target(gl, w, h) {
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]])
    gl.texParameteri(gl.TEXTURE_2D, k, v);
  const fb = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  return { tex, fb, w, h };
}

export function glassSupported() {
  try {
    const c = document.createElement("canvas");
    return !!c.getContext("webgl2");
  } catch {
    return false;
  }
}

// Every glass panel on screen. Renderers (page canvas or map layer) read from it.
export class GlassRegistry {
  constructor() {
    this.panels = new Set();
  }
  add(panel) {
    this.panels.add(panel);
    return () => this.panels.delete(panel);
  }
  // Panel rectangles in device pixels relative to `box`. Shared with MapGlassLayer.
  collect(box, dpr, rects, props, fade, alpha) {
    let n = 0;
    // Back to front: floating chrome (tab bar, banners) is drawn last, over cards.
    const list = [...this.panels].sort((a, b) => (a.z || 0) - (b.z || 0));
    for (const p of list) {
      if (n >= MAX_PANELS || !p.el || !p.el.isConnected) continue;
      const r = p.el.getBoundingClientRect();
      if (r.width < 1 || r.bottom < box.top || r.top > box.bottom) continue;
      p.scroller ??= p.el.closest("[data-glass-fade]") || false;
      let fadeAt = 1e6;
      if (p.scroller) {
        const sr = p.scroller.getBoundingClientRect();
        fadeAt = (sr.bottom - box.top - Number(p.scroller.dataset.glassFade)) * dpr;
        if ((r.top - box.top) * dpr > fadeAt) continue;
      }
      p.r ??= p.radius ?? (parseFloat(getComputedStyle(p.el).borderTopLeftRadius) || 20);
      // Opacity of the panel and of the screen it sits in, so glass fades with page transitions.
      p.layer ??= p.el.closest("[data-glass-alpha]") || false;
      const op = Number(getComputedStyle(p.el).opacity) * (p.layer ? Number(getComputedStyle(p.layer).opacity) : 1);
      if (op < 0.01) continue;
      alpha[n] = op;
      fade[n] = fadeAt;
      rects.set([(r.left - box.left) * dpr, (r.top - box.top) * dpr, r.width * dpr, r.height * dpr], n * 4);
      props.set([Math.min(p.r, r.height / 2, r.width / 2) * dpr, p.tint ?? 0.3, (p.refraction ?? 14) * dpr, p.highlight ?? 1], n * 4);
      n++;
    }
    return n;
  }
}

export class GlassRenderer {
  constructor(canvas, registry) {
    this.registry = registry;
    this.canvas = canvas;
    const gl = canvas.getContext("webgl2", { premultipliedAlpha: false, alpha: true, antialias: false });
    if (!gl) throw new Error("WebGL2 unavailable");
    this.gl = gl;
    this.backdrop = program(gl, BACKDROP_FS);
    this.copy = program(gl, COPY_FS);
    this.blur = program(gl, BLUR_FS);
    this.composite = program(gl, COMPOSITE_FS);
    const vbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this.rects = new Float32Array(MAX_PANELS * 4);
    this.props = new Float32Array(MAX_PANELS * 4);
    this.fade = new Float32Array(MAX_PANELS);
    this.alpha = new Float32Array(MAX_PANELS);
    this.start = performance.now();
    this.frame = this.frame.bind(this);
    this.raf = requestAnimationFrame(this.frame);
  }
  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.round(this.canvas.clientWidth * dpr));
    const h = Math.max(1, Math.round(this.canvas.clientHeight * dpr));
    if (w === this.w && h === this.h) return;
    const gl = this.gl;
    this.w = w; this.h = h; this.dpr = dpr;
    this.canvas.width = w; this.canvas.height = h;
    [this.scene, this.blurA, this.blurB].forEach((t) => t && (gl.deleteTexture(t.tex), gl.deleteFramebuffer(t.fb)));
    this.scene = target(gl, Math.ceil(w / 2), Math.ceil(h / 2));
    this.blurA = target(gl, Math.ceil(w / 4), Math.ceil(h / 4));
    this.blurB = target(gl, Math.ceil(w / 4), Math.ceil(h / 4));
  }
  pass(prog, out, bind) {
    const gl = this.gl;
    gl.useProgram(prog.p);
    gl.bindFramebuffer(gl.FRAMEBUFFER, out ? out.fb : null);
    gl.viewport(0, 0, out ? out.w : this.w, out ? out.h : this.h);
    bind(prog.u);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  tex(unit, tex) {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, tex);
  }
  frame() {
    this.raf = requestAnimationFrame(this.frame);
    if (document.hidden) return;
    const gl = this.gl;
    this.resize();
    const t = (performance.now() - this.start) / 1000;
    // 1. Scene: the slow procedural backdrop, at half resolution.
    this.pass(this.backdrop, this.scene, (u) => { gl.uniform1f(u.t, t); gl.uniform2f(u.res, this.w, this.h); });
    // 2. Quarter-res blur, two iterations.
    this.tex(0, this.scene.tex);
    this.pass(this.copy, this.blurA, (u) => { gl.uniform1i(u.s, 0); gl.uniform1f(u.flipY, 0); });
    for (let i = 0; i < 2; i++) {
      const k = 1.6 + i;
      this.tex(0, this.blurA.tex);
      this.pass(this.blur, this.blurB, (u) => { gl.uniform1i(u.s, 0); gl.uniform2f(u.dir, k / this.blurA.w, 0); });
      this.tex(0, this.blurB.tex);
      this.pass(this.blur, this.blurA, (u) => { gl.uniform1i(u.s, 0); gl.uniform2f(u.dir, 0, k / this.blurA.h); });
    }
    // 3. Panels.
    const n = this.registry.collect(this.canvas.getBoundingClientRect(), this.dpr, this.rects, this.props, this.fade, this.alpha);
    gl.clearColor(0, 0, 0, 0);
    this.tex(0, this.scene.tex);
    this.tex(1, this.blurA.tex);
    this.pass(this.composite, null, (u) => {
      gl.uniform1i(u.scene, 0); gl.uniform1i(u.blurred, 1);
      gl.uniform2f(u.res, this.w, this.h);
      gl.uniform1i(u.count, n);
      gl.uniform1f(u.showScene, 1);
      gl.uniform4fv(u.rects, this.rects);
      gl.uniform4fv(u.props, this.props);
      gl.uniform1fv(u.fadeAt, this.fade);
      gl.uniform1fv(u.alpha, this.alpha);
    });
  }
  destroy() {
    cancelAnimationFrame(this.raf);
    this.gl.getExtension("WEBGL_lose_context")?.loseContext();
  }
}
