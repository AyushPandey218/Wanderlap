// Shaders for the night street. They write display colours directly and share one set of uniforms,
// so fog, wetness and lightning change everywhere at once. Windows, lane markings and lamp light
// are computed rather than textured: nothing to download, and they stay sharp up close.
import { AdditiveBlending, BackSide, Color, LinearSRGBColorSpace, ShaderMaterial, Vector3 } from "three";

export const LAMP_EVERY = 32;
export const LAMP_SIDE = 6.4;
export const ROAD_HALF = 7;

const rgb = (hex) => new Color().setHex(hex, LinearSRGBColorSpace);
export const LOOKS = {
  clear: { fog: 0x0c1526, zenith: 0x02040a, glow: 0x33304a, density: 0.0042, wet: 0.12, rain: 0, snow: 0, stars: 1 },
  cloudy: { fog: 0x101827, zenith: 0x070b14, glow: 0x3a3444, density: 0.0055, wet: 0.2, rain: 0, snow: 0, stars: 0 },
  drizzle: { fog: 0x111b2c, zenith: 0x080d18, glow: 0x3d3648, density: 0.0062, wet: 0.75, rain: 0.35, snow: 0, stars: 0 },
  rain: { fog: 0x121d31, zenith: 0x070c18, glow: 0x443a50, density: 0.0068, wet: 1, rain: 0.8, snow: 0, stars: 0 },
  storm: { fog: 0x0f1828, zenith: 0x05080f, glow: 0x352f45, density: 0.0085, wet: 1, rain: 1, snow: 0, stars: 0 },
  snow: { fog: 0x222c3e, zenith: 0x121928, glow: 0x4a4656, density: 0.0088, wet: 0.35, rain: 0, snow: 1, stars: 0 },
};

export function createUniforms() {
  return {
    uTime: { value: 0 },
    uFog: { value: rgb(LOOKS.clear.fog) },
    uDensity: { value: LOOKS.clear.density },
    uZenith: { value: rgb(LOOKS.clear.zenith) },
    uGlow: { value: rgb(LOOKS.clear.glow) },
    uWet: { value: 0 },
    uSnow: { value: 0 },
    uStars: { value: 1 },
    uFlash: { value: 0 },
    uRider: { value: 0 },
    uEye: { value: new Vector3() },
    uPixel: { value: 1 },
  };
}
export function applyLook(uniforms, sky) {
  const look = LOOKS[sky] || LOOKS.clear;
  uniforms.uFog.value.setHex(look.fog, LinearSRGBColorSpace);
  uniforms.uZenith.value.setHex(look.zenith, LinearSRGBColorSpace);
  uniforms.uGlow.value.setHex(look.glow, LinearSRGBColorSpace);
  uniforms.uDensity.value = look.density;
  uniforms.uWet.value = look.wet;
  uniforms.uSnow.value = look.snow;
  uniforms.uStars.value = look.stars;
  return look;
}

const COMMON = /* glsl */ `
  uniform vec3 uFog; uniform float uDensity, uTime, uWet, uSnow, uFlash, uRider;
  float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
  vec3 fogged(vec3 c, float depth) { float f = uDensity * depth; return mix(c, uFog + uFlash * vec3(.16, .19, .27), 1. - exp(-f * f)); }
`;
const DEPTH_VERTEX = /* glsl */ `vec4 view = modelViewMatrix * vec4(position, 1.); vDepth = -view.z; gl_Position = projectionMatrix * view;`;

export function buildingMaterial(uniforms) {
  return new ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      attribute vec3 aFace; attribute vec2 aWall; varying vec3 vFace; varying vec2 vWall; varying float vDepth;
      void main() { vFace = aFace; vWall = aWall; ${DEPTH_VERTEX} }`,
    // aFace: seed, shade (0 = roof), closeness to the route. aWall: metres along the wall, height.
    fragmentShader: /* glsl */ `${COMMON}
      varying vec3 vFace; varying vec2 vWall; varying float vDepth;
      void main() {
        float seed = vFace.x, shade = vFace.y, close = vFace.z;
        vec3 stone = mix(vec3(.07, .085, .125), vec3(.125, .105, .1), hash(vec2(seed, 3.1)));
        vec3 c;
        if (shade <= 0.) c = mix(stone * .55, vec3(.3, .34, .42), uSnow * .7);
        else {
          c = stone * shade * (.85 + .15 * noise(vWall * .35 + seed));
          vec2 size = vec2(2.6 + 1.6 * hash(vec2(seed, 9.)), 3.2), cell = vWall / size, id = floor(cell), f = fract(cell), aa = fwidth(cell);
          vec2 pane = smoothstep(vec2(.24, .28) - aa, vec2(.24, .28) + aa, f) * (1. - smoothstep(vec2(.76, .8) - aa, vec2(.76, .8) + aa, f));
          float lit = step(.7 + .15 * hash(vec2(seed, 5.)), hash(id + seed * 17.)), level = .45 + .55 * hash(id * 1.7 + seed);
          vec3 lamp = mix(vec3(1., .72, .4), vec3(.62, .78, 1.), step(.72, hash(id + seed * 3.)));
          // Far away a window is smaller than a pixel: use the average instead of flickering.
          float blur = smoothstep(.35, 1., max(aa.x, aa.y));
          float upper = step(4., vWall.y);
          c += upper * mix(pane.x * pane.y * (lit * level * lamp * .8 + (1. - lit) * vec3(.012, .02, .035)), vec3(.09, .075, .055), blur);
          float bay = floor(vWall.x / 5.), shop = step(.5, hash(vec2(bay, seed * 7.))) * (1. - upper) * close;
          float glass = smoothstep(.3, .5, vWall.y) * (1. - smoothstep(2.7, 2.9, vWall.y)) * smoothstep(.04, .08, fract(vWall.x / 5.)) * (1. - smoothstep(.92, .96, fract(vWall.x / 5.)));
          vec3 sign = .5 + .5 * cos(6.283 * (hash(vec2(bay, seed)) + vec3(0., .33, .67)));
          c += shop * (glass * vec3(.62, .45, .27) * (.6 + .4 * noise(vWall * 1.4)) + smoothstep(3., 3.1, vWall.y) * (1. - smoothstep(3.6, 3.7, vWall.y)) * mix(sign, vec3(1., .8, .55), .35) * .85);
          c += close * vec3(.2, .125, .065) * exp(-vWall.y / 4.5);
        }
        c += uFlash * vec3(.28, .33, .45) * (shade * .7 + .3);
        gl_FragColor = vec4(fogged(c, vDepth), 1.);
      }`,
  });
}

export function roadMaterial(uniforms) {
  return new ShaderMaterial({
    uniforms,
    depthWrite: false,
    vertexShader: /* glsl */ `
      attribute vec2 aRoad; varying vec2 vRoad; varying float vDepth;
      void main() { vRoad = aRoad; ${DEPTH_VERTEX} }`,
    // aRoad: metres across from the middle, metres along the route.
    fragmentShader: /* glsl */ `${COMMON}
      varying vec2 vRoad; varying float vDepth;
      float band(float x, float at, float half_) { float aa = fwidth(x) + .001; return 1. - smoothstep(half_ - aa, half_ + aa, abs(x - at)); }
      void main() {
        float x = vRoad.x, s = vRoad.y, walk = smoothstep(4.55, 4.6, abs(x));
        float grain = noise(vRoad * vec2(9., 9.)), puddle = smoothstep(.42, .7, noise(vRoad * vec2(.55, .22) + 7.)) * (1. - walk);
        vec3 c = mix(vec3(.04, .046, .062), vec3(.092, .093, .106), walk) * (.86 + .28 * grain);
        c += walk * band(fract(s / 1.5), .5, .485) * -.012 + band(abs(x), 4.6, .07) * vec3(.07);
        float dash_ = band(mod(s, 9.), 3., 1.6);
        c = mix(c, vec3(.4, .41, .43), max(band(x, 0., .07) * dash_, band(abs(x), 4.1, .06)) * .7);
        c = mix(c, vec3(.36, .4, .48), uSnow * (.35 * walk + .55 * smoothstep(.45, .75, noise(vRoad * vec2(.9, .12))) + .25 * step(3.4, abs(x))) * .8);

        // Street lamps stand on alternate sides at known distances, so their light needs no lookup.
        float base = floor(s / ${LAMP_EVERY.toFixed(1)});
        vec3 warm = vec3(1., .66, .34), light = vec3(0.), mirror = vec3(0.);
        float ripple = (noise(vRoad * vec2(5., 1.6) + uTime * vec2(.4, 1.8)) - .5) * .9;
        for (float i = -1.; i <= 2.; i++) {
          float n = base + i, side = mod(n, 2.) < .5 ? 1. : -1.;
          vec2 d = vec2(x - side * ${(LAMP_SIDE - 2).toFixed(1)}, s - n * ${LAMP_EVERY.toFixed(1)});
          light += warm * exp(-dot(d, d) / 42.);
          // The reflection of a lamp on wet ground is a streak drawn out towards the viewer.
          mirror += warm * exp(-pow(d.x + ripple, 2.) * 2.6) * exp(-pow((d.y + 7.) / 9., 2.));
        }
        c += light * (.115 + .035 * grain);
        c += mirror * uWet * (.34 + .5 * puddle) * (1. - .55 * walk);
        float column = floor(x * 1.4 + ripple * .8), hue = hash(vec2(column, floor(s / 23.)));
        c += uWet * (1. - walk) * smoothstep(1.5, 4.5, abs(x)) * smoothstep(.55, 1., hue) * (.5 + .5 * cos(6.283 * (hue * 3. + vec3(0., .33, .67)))) * .075;
        c += uFog * uWet * (.25 + .7 * puddle);

        // Rings where drops land, close to the rider only.
        vec2 cell = vRoad * 3.4, id = floor(cell), f = fract(cell) - .5;
        float age = fract(uTime * 1.5 + hash(id) * 9.), ring = exp(-pow((length(f) - age * .42) * 26., 2.)) * (1. - age);
        c += ring * uWet * step(.6, uWet) * step(.45, hash(id + 4.)) * .13 * smoothstep(22., 6., vDepth);

        // The way ahead, in the map's route blue; what has been ridden stays dim.
        float ahead = smoothstep(0., 2., s - uRider), route = exp(-x * x * 5.) * .32 + band(x, 0., .1) * .5;
        c += vec3(.35, .69, 1.) * route * (.12 + .88 * ahead);
        // Headlight.
        vec2 beam = vec2(x, s - uRider - 9.);
        c += vec3(.8, .88, 1.) * exp(-dot(beam * vec2(.62, .2), beam * vec2(.62, .2))) * .2;
        c += uFlash * vec3(.2, .24, .33) * (1. + uWet);
        gl_FragColor = vec4(fogged(c, vDepth), 1.);
      }`,
  });
}

// Everything flat around the road: ground, side streets, parks, water.
export function flatMaterial(uniforms, hex, { sheen = 0 } = {}) {
  return new ShaderMaterial({
    uniforms: { ...uniforms, uColor: { value: rgb(hex) }, uSheen: { value: sheen } },
    depthWrite: false,
    vertexShader: /* glsl */ `varying vec2 vWorld; varying float vDepth; void main() { vWorld = (modelMatrix * vec4(position, 1.)).xz; ${DEPTH_VERTEX} }`,
    fragmentShader: /* glsl */ `${COMMON}
      uniform vec3 uColor; uniform float uSheen; varying vec2 vWorld; varying float vDepth;
      void main() {
        vec3 c = uColor * (.8 + .4 * noise(vWorld * .5));
        c += uSheen * vec3(.2, .24, .34) * pow(noise(vWorld * vec2(.18, .5) + uTime * .25), 4.);
        c = mix(c, vec3(.3, .34, .42), uSnow * .5 * (1. - uSheen)) + uFog * uWet * .3 + uFlash * vec3(.14, .17, .24);
        gl_FragColor = vec4(fogged(c, vDepth), 1.);
      }`,
  });
}

export function skyMaterial(uniforms) {
  return new ShaderMaterial({
    uniforms,
    side: BackSide,
    depthWrite: false,
    depthTest: false,
    vertexShader: /* glsl */ `varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: /* glsl */ `${COMMON}
      uniform vec3 uZenith, uGlow; uniform float uStars; varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        float up = max(d.y, 0.);
        vec3 c = mix(uFog, mix(uGlow, uZenith, smoothstep(.08, .55, up)), smoothstep(0., .1, up));
        float cloud = noise(d.xz / (up + .25) * 2.2 + uTime * .02) * .6 + noise(d.xz / (up + .25) * 5. - uTime * .015) * .4;
        c += (1. - uStars) * uGlow * smoothstep(.45, .9, cloud) * .35 * smoothstep(.02, .2, up);
        vec2 g = d.xz / (d.y + 1.) * 90.; vec2 id = floor(g);
        c += uStars * step(.965, hash(id)) * smoothstep(.22, 0., length(fract(g) - .5)) * hash(id + 2.) * smoothstep(.1, .4, up);
        c += uFlash * vec3(.35, .4, .55) * (.4 + .9 * cloud);
        gl_FragColor = vec4(c, 1.);
      }`,
  });
}

// Rain and snow fill a box around the camera. Every particle keeps its place in the world and wraps
// at the edges of the box, so riding through it looks right without simulating anything on the CPU.
const FALLING = /* glsl */ `
  uniform vec3 uEye; uniform float uTime, uPixel;
  const vec3 BOX = vec3(30., 18., 30.);
  vec3 falling(vec3 seed, vec3 velocity) { return uEye + mod(seed * BOX + velocity * uTime - uEye, BOX) - BOX * .5; }
`;
export function rainMaterial(uniforms) {
  return new ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    vertexShader: /* glsl */ `${FALLING}
      attribute float aEnd; varying float vAlpha;
      void main() {
        vec3 v = vec3(1.6, -15. - 4. * fract(position.x * 37.), .8), p = falling(position, v);
        float d = distance(p, uEye);
        p += v * .034 * aEnd;
        vAlpha = (1. - aEnd * .85) * smoothstep(1., 3., d) * smoothstep(15., 7., d);
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
      }`,
    fragmentShader: /* glsl */ `varying float vAlpha; uniform float uFlash; void main() { gl_FragColor = vec4(vec3(.62, .74, .95) * (.34 + uFlash), vAlpha); }`,
  });
}
export function snowMaterial(uniforms) {
  return new ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `${FALLING}
      varying float vAlpha;
      void main() {
        vec3 p = falling(position, vec3(.5, -1.3 - .7 * fract(position.x * 37.), .2));
        p.x += sin(uTime * .9 + position.y * 40.) * .35;
        float d = distance(p, uEye);
        vAlpha = smoothstep(.8, 2.5, d) * smoothstep(15., 8., d) * .85;
        vec4 view = viewMatrix * vec4(p, 1.);
        gl_Position = projectionMatrix * view;
        gl_PointSize = uPixel * (28. + 26. * fract(position.z * 53.)) / -view.z;
      }`,
    fragmentShader: /* glsl */ `varying float vAlpha; void main() { float a = smoothstep(.5, .1, length(gl_PointCoord - .5)); gl_FragColor = vec4(.86, .9, 1., a * vAlpha); }`,
  });
}
